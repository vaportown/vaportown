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

// A single live SQL connection can reuse the prefix proved by its last
// committed push. Never persist the proof or share it across connections.
// total_changes() covers local writes, data_version covers other connections.
type Sql = SealedStorage["sql"];
// Renaming a prepared table into place can preserve both counters and the
// primary key. Check which table owns the name, using a rowid seek on reuse.
const identify = `SELECT total_changes() AS edits,data_version AS version,
    s.rowid AS catalog,s.rootpage AS page
  FROM sqlite_schema s,pragma_data_version
  WHERE s.type='table' AND s.name='sj_item'`;
function position(sql: Sql, group: string, seq: number, catalog?: number) {
  const known = catalog === undefined ? undefined
    : sql.exec(identify + " AND s.rowid=? LIMIT 1", catalog).toArray()[0];
  const row = known ?? sql.exec(identify + " LIMIT 1").toArray()[0];
  requireFile(sequence(row?.edits) && sequence(row?.version) && sequence(row?.catalog)
    && sequence(row?.page) && row.page > 0, "storage");
  return {group, seq, edits: row.edits, version: row.version, catalog: row.catalog, page: row.page};
}
const verified = new WeakMap<Sql, ReturnType<typeof position>>();

function checkPrefix(sql: Sql, group: string, seq: number) {
  const prior = verified.get(sql);
  const observed = position(sql, group, seq, prior?.catalog);
  if (prior?.group === group && prior.seq === seq && prior.edits === observed.edits
      && prior.version === observed.version && prior.catalog === observed.catalog
      && prior.page === observed.page) return observed;
  // The last row can belong to a different author. On a cold or changed
  // connection prove all the distinct integer keys fill [1, seq]. An
  // unfiltered count can use the narrow index without reading the packets.
  const inventory = sql.exec(`SELECT (SELECT seq FROM sj_item ORDER BY seq LIMIT 1) AS first,
    (SELECT count(*) FROM sj_item) AS entries`).toArray()[0];
  requireFile(inventory?.first === 1 && inventory.entries === seq, "storage");
  return observed;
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
    // A row-only restore can lose both the primary key and the slot check.
    const heads = db.exec("SELECT slot,group_id,seq,bytes FROM sj_head LIMIT 2").toArray();
    const head = heads[0];
    requireFile(heads.length <= 1 && (!head || head.slot === 1), "storage");
    // The endpoint and count prove coverage only if seq is the integer
    // rowid. pk=1 also describes a composite key's first column. That key,
    // INTEGER PRIMARY KEY DESC, and WITHOUT ROWID use a separate pk index.
    const last = db.exec(`SELECT (SELECT seq FROM sj_item ORDER BY seq DESC LIMIT 1) AS seq
      FROM pragma_table_info('sj_item') WHERE name='seq' AND type='INTEGER' AND pk=1
      AND NOT EXISTS (SELECT 1 FROM pragma_index_list('sj_item') WHERE origin='pk') LIMIT 1`).toArray()[0];
    requireFile(last, "storage");
    if (!head) {
      requireFile(last.seq === null, "storage");
      return {seq: 0, bytes: 0};
    }
    requireFile(grant.groupId === head.group_id && sequence(head.seq) && head.seq > 0 && sequence(head.bytes)
      && head.seq === last.seq, "storage");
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
    const db = this.storage.sql;
    const {reply, prefix} = this.files.withFieldPins((pins) => {
      const grant = this.policy.current();
      requireFile(grant.groupId === before.groupId && grant.author === before.author
        && grant.generation === before.generation && grant.head === before.head
        && grant.epoch === before.epoch && grant.signKey.every((b, i) => b === before.signKey[i]), "denied");
      const head = this.readHead(grant);
      const checked = head.seq ? checkPrefix(db, grant.groupId, head.seq) : undefined;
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
      const prefix = checked?.seq === seq ? checked : position(db, grant.groupId, seq, checked?.catalog);
      return {reply: bound({...this.header(grant, seq), receipts}), prefix};
    });
    verified.set(db, prefix);
    return reply;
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
