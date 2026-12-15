// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { requireFile, type SealedStorage } from "../sealed-files/types";
import { verifyPins } from "../sealed-files/field-pins";
import type { SealedFileStore } from "../sealed-files/store";
import type { GroupGrant } from "../sealed-groups/types";
import { exact, LIMIT, PAGE, verifyBatch, ZERO, type Item } from "./wire";

const schema = [
  `CREATE TABLE IF NOT EXISTS sj_item (
    seq INTEGER PRIMARY KEY, author TEXT NOT NULL, ictr INTEGER NOT NULL, digest TEXT NOT NULL,
    packet TEXT NOT NULL, stamp TEXT NOT NULL UNIQUE, UNIQUE(author,ictr))`,
  `CREATE TABLE IF NOT EXISTS sj_head (
    slot INTEGER PRIMARY KEY CHECK(slot=1), group_id TEXT NOT NULL,
    seq INTEGER NOT NULL, bytes INTEGER NOT NULL)`,
];

export interface JournalPolicy {
  /** Re-read live membership and the exact group head in this transaction. */
  current(): GroupGrant;
  nowMs(): number;
  /** Must include co-located SQL, history, indexes, and staging headroom. */
  fits(totalJournalBytes: number): boolean;
}

function sequence(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

function bound<T>(reply: T): T {
  requireFile(JSON.stringify(reply).length <= LIMIT, "storage");
  return reply;
}

/** One immutable signed stream per personal group. A change of membership
 * can unmask an earlier winner. Retain each version and its own file roots.
 * The pilot stops new edits at capacity and keeps recovery reads available. */
export class SealedJournal {
  constructor(
    private readonly storage: SealedStorage, private readonly files: SealedFileStore,
    private readonly policy: JournalPolicy,
  ) {
    this.files.assertCatalog(storage);
  }

  private readHead(grant: GroupGrant) {
    this.files.assertCatalog(this.storage, grant);
    requireFile(grant.legacyOff === true, "denied");
    const db = this.storage.sql;
    for (const statement of schema) db.exec(statement);
    const head = db.exec("SELECT group_id,seq,bytes FROM sj_head WHERE slot=1").toArray()[0];
    const last = db.exec("SELECT seq FROM sj_item ORDER BY seq DESC LIMIT 1").toArray()[0];
    if (!head) {
      requireFile(!last, "storage");
      return {seq: 0, bytes: 0};
    }
    requireFile(grant.groupId === head.group_id && sequence(head.seq) && sequence(head.bytes)
      && head.seq === last?.seq, "storage");
    return {seq: head.seq, bytes: head.bytes};
  }

  private header(grant: GroupGrant, seq: number) {
    const time = this.policy.nowMs();
    requireFile(sequence(time) && time <= 9_999_999_999_999, "storage");
    return {group_id: grant.groupId, head: grant.head, head_seq: seq, relay_time_ms: time};
  }

  async push(value: unknown) {
    const before = this.policy.current();
    const batch = await verifyBatch(value, before);
    return this.files.withFieldPins((pins) => {
      const grant = this.policy.current();
      requireFile(grant.groupId === before.groupId && grant.author === before.author
        && grant.generation === before.generation && grant.head === before.head
        && grant.epoch === before.epoch && grant.signKey.every((b, i) => b === before.signKey[i]), "denied");
      const db = this.storage.sql;
      const head = this.readHead(grant);
      let {seq, bytes} = head;
      const last = db.exec("SELECT ictr,digest FROM sj_item WHERE author=? ORDER BY ictr DESC LIMIT 1",
        grant.author).toArray()[0];
      const tail = last?.ictr ?? 0;
      const digest = last?.digest ?? ZERO;
      requireFile(sequence(tail) && typeof digest === "string", "storage");
      let counter = tail;
      let prev = digest;
      const receipts = batch.map(({item, hash, packet}) => {
        const {ictr, field} = item;
        if (ictr <= counter) {
          const prior = db.exec("SELECT seq,digest,packet FROM sj_item WHERE author=? AND ictr=?",
            grant.author, ictr).toArray()[0];
          requireFile(prior && prior.digest === hash && prior.packet === packet && sequence(prior.seq), "conflict");
          verifyPins(this.storage, grant.groupId, hash, field.blob_refs);
          return {ictr, hash, server_seq: prior.seq};
        }
        requireFile(ictr === counter + 1 && item.prev === prev, "conflict");
        seq++;
        bytes += packet.length;
        requireFile(sequence(seq) && sequence(bytes), "quota");
        if (field.blob_refs.length) pins.replace(hash, [], field.blob_refs);
        // Mirrors the exact unique key on the native replica. A reused stamp
        // cannot wedge subsequent pages for an otherwise healthy group.
        const stamp = JSON.stringify([field.namespace, field.table_name, field.pk, field.col_name, field.col_hlc]);
        const inserted = db.exec(`INSERT INTO sj_item(seq,author,ictr,digest,packet,stamp)
          VALUES(?,?,?,?,?,?) ON CONFLICT(stamp) DO NOTHING RETURNING seq`,
          seq, grant.author, ictr, hash, packet, stamp).toArray();
        requireFile(inserted.length === 1, "conflict");
        counter = ictr;
        prev = hash;
        return {ictr, hash, server_seq: seq};
      });
      if (head.seq !== seq) {
        db.exec(`INSERT INTO sj_head(slot,group_id,seq,bytes) VALUES(1,?,?,?)
          ON CONFLICT(slot) DO UPDATE SET seq=excluded.seq,bytes=excluded.bytes`, grant.groupId, seq, bytes);
        requireFile(this.policy.fits(bytes) === true, "quota");
      }
      return bound({...this.header(grant, seq), receipts});
    });
  }

  pull(value: unknown) {
    exact(value, ["since_seq", "limit"]);
    const {since_seq, limit} = value;
    requireFile(sequence(since_seq) && sequence(limit) && limit >= 1 && limit <= PAGE);
    return this.storage.transactionSync(() => {
      const grant = this.policy.current();
      const {seq} = this.readHead(grant);
      requireFile(since_seq <= seq, "conflict");
      const rows = this.storage.sql.exec("SELECT seq,digest,packet FROM sj_item WHERE seq>? ORDER BY seq LIMIT ?",
        since_seq, limit).toArray();
      requireFile(rows.length === Math.min(limit, seq - since_seq), "storage");
      const changes = rows.map(({seq: server_seq, digest, packet}, i) => {
        requireFile(server_seq === since_seq + i + 1 && typeof packet === "string", "storage");
        // Receivers verify every signature, predecessor, freeze, and AEAD tag
        // before advancing their cursor. The relay has no column key.
        const item = JSON.parse(packet) as Item;
        verifyPins(this.storage, grant.groupId, digest, item.field.blob_refs);
        return {server_seq, item};
      });
      return bound({...this.header(grant, seq), changes});
    });
  }
}
