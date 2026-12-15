// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Catalog, STAGING, type Stored, type Transfer } from "./catalog";
import { requireFile, type Commit, type Upload } from "./types";
import { BLOCKS, FANOUT, MAX_FILE, OBJECTS, OVERHEAD, PAGE_BYTES, complete, count } from "./wire";

function requested(db: Catalog, id: string, hashes: readonly string[]): Map<string, Stored> {
  const rows = db.rows<Stored>(
    "SELECT * FROM sf_object WHERE id=? AND hash IN (SELECT value FROM json_each(?))",
    id, JSON.stringify(hashes),
  );
  return new Map(rows.map((row) => [row.hash, row]));
}

export function missing(db: Catalog, transfer: string, hashes: string[]): string[] {
  return db.transaction((now) => {
    const current = db.active(transfer);
    if (!current) return hashes;
    requireFile(current.state !== "retired", "conflict");
    requireFile(current.state !== "staging" || current.expires > now, "expired");
    const present = requested(db, current.id, hashes);
    return hashes.filter((hash) => present.get(hash)?.ready !== 1);
  });
}

export interface Reservation {
  readonly generation: string;
  readonly missing: string[];
  readonly expiresAt: number | null;
}

// The transfer is the quota and publication unit. Replaying an earlier batch
// cannot change its descriptors or extend an upload's original deadline.
export function reserve(db: Catalog, transfer: string, objects: Upload[]): Reservation {
  return db.transaction((now) => {
    const actor = db.actor;
    let current = db.active(transfer);
    if (!current) {
      requireFile(!db.one("SELECT 1 FROM sf_tombstone WHERE transfer=?", transfer), "conflict");
      const id = crypto.randomUUID();
      db.exec(`INSERT INTO sf_transfer(id,transfer,groupId,epoch,deviceId,registration,expires,state)
               VALUES(?,?,?,?,?,?,?,'staging')`,
        id, transfer, actor.groupId, actor.epoch, actor.deviceId, actor.generation, now + STAGING);
      current = db.active(transfer)!;
    }
    requireFile(current.state !== "retired", "conflict");
    requireFile(current.state !== "staging" || current.expires > now, "expired");
    const hashes = objects.map(({hash}) => hash);
    const present = requested(db, current.id, hashes);
    let bytes = 0, edges = 0, parents = 0;
    const additions = objects.filter((obj) => {
      const old = present.get(obj.hash);
      if (old) {
        requireFile(old.bytes === obj.bytes && old.refs === JSON.stringify(obj.refs), "conflict");
        return false;
      }
      bytes += obj.bytes;
      edges += obj.refs.length;
      if (obj.refs.length) parents++;
      return true;
    });
    if (additions.length) {
      requireFile(current.state === "staging", "conflict");
      const limits = db.scope;
      const totals = db.one<{bytes: number; staged: number}>("SELECT bytes,staged FROM sf_owner WHERE slot=1")!;
      requireFile(bytes <= count(limits.maxStoredBytes, Number.MAX_SAFE_INTEGER, 0) - totals.bytes
        && bytes <= count(limits.maxStagedBytes, Number.MAX_SAFE_INTEGER, 0) - totals.staged, "quota");
      requireFile(current.bytes + bytes <= MAX_FILE + BLOCKS * OVERHEAD + (FANOUT + 1) * PAGE_BYTES
        && current.objects + additions.length <= OBJECTS && current.edges + edges <= OBJECTS - 1
        && current.parents + parents <= FANOUT + 1, "quota");
      // One bound JSON batch avoids a parameter per digest or descriptor.
      db.exec(`INSERT INTO sf_object(id,hash,bytes,refs,links)
               SELECT ?,json_extract(value,'$.hash'),json_extract(value,'$.bytes'),
                      json_extract(value,'$.refs'),json_array_length(value,'$.refs')
               FROM json_each(?)`, current.id, JSON.stringify(additions));
      db.exec(`UPDATE sf_transfer SET bytes=bytes+?,objects=objects+?,parents=parents+?,edges=edges+?
               WHERE id=?`, bytes, additions.length, parents, edges, current.id);
      db.exec("UPDATE sf_owner SET staged=staged+?,bytes=bytes+? WHERE slot=1", bytes, bytes);
    }
    return { generation: current.id, missing: hashes.filter((hash) => present.get(hash)?.ready !== 1),
      expiresAt: current.state === "staging" ? current.expires : null };
  });
}

export function begin(db: Catalog, transfer: string, hash: string, bytes: number) {
  return db.transaction((now) => {
    const current = db.active(transfer);
    requireFile(current && current.state !== "retired", "missing");
    requireFile(current.state !== "staging" || current.expires > now, "expired");
    const row = db.one<Stored>("SELECT * FROM sf_object WHERE id=? AND hash=?", current.id, hash);
    requireFile(row, "missing");
    requireFile(row.bytes === bytes);
    if (row.ready === 1) return null;
    requireFile(current.state === "staging", "conflict");
    requireFile(!row.lease || row.deadline <= now, "busy");
    requireFile(row.pending < FANOUT, "busy");
    const lease = crypto.randomUUID();
    db.exec("UPDATE sf_object SET lease=?,deadline=?,pending=pending+1 WHERE id=? AND hash=?",
      lease, now + 300_000, row.id, hash);
    return { id: row.id, lease, hash };
  });
}

export type Attempt = NonNullable<ReturnType<typeof begin>>;

export function finish(db: Catalog, attempt: Attempt, saved: boolean, uncertain = false): void {
  const result = db.transaction((now) => {
    const current = db.one<Transfer>("SELECT * FROM sf_transfer WHERE id=?", attempt.id);
    if (current) db.owned(current);
    // A rejected promise has no second callback. Remember ambiguity without
    // consuming a slot for every failed attempt at the same immutable key.
    const found = db.one<Pick<Stored, "pending" | "uncertain">>(`UPDATE sf_object
      SET pending=pending-1,uncertain=max(uncertain,?)
      WHERE id=? AND hash=? AND pending>0 RETURNING pending,uncertain`,
      Number(uncertain), attempt.id, attempt.hash);
    if (found && current?.state === "purging") {
      // R2 may already have deleted this key while its SQL receipt is in
      // flight. Do not let a completed write hide in that interval.
      db.exec(`INSERT INTO sf_late(id,hash,groupId,epoch,due,pending,uncertain) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(id,hash) DO UPDATE SET due=excluded.due,delay=0,
          pending=excluded.pending,uncertain=excluded.uncertain`,
        attempt.id, attempt.hash, db.actor.groupId, db.actor.epoch, now, found.pending, found.uncertain);
    } else if (!found) {
      db.exec(`UPDATE sf_late SET pending=pending-1,uncertain=max(uncertain,?),due=?,delay=0
        WHERE id=? AND hash=? AND groupId=? AND epoch=? AND pending>0`,
        Number(uncertain), now, attempt.id, attempt.hash, db.actor.groupId, db.actor.epoch);
    }
    if (current?.state !== "staging" || current.expires <= now) return "expired";
    const row = db.one(`UPDATE sf_object SET ready=?,lease=NULL,deadline=0
      WHERE id=? AND hash=? AND lease=? RETURNING hash`,
      saved ? 1 : 0, attempt.id, attempt.hash, attempt.lease);
    return row ? null : "conflict";
  });
  if (result) requireFile(false, result);
}

// spec[impl files.sync.encrypted-blocks+2]
export function commit(db: Catalog, { transfer, root }: Commit): Commit {
  return db.transaction((now) => {
    const current = db.active(transfer);
    requireFile(current, "missing");
    if (current.state === "committed") {
      requireFile(current.root === root, "conflict");
      db.requireCommitted(current.id);
      return { transfer, root };
    }
    requireFile(current.state === "staging", "conflict");
    requireFile(current.expires > now, "expired");
    requireFile(!db.one("SELECT 1 FROM sf_tombstone WHERE root=?", root), "conflict");
    const rows = db.rows<Stored>("SELECT * FROM sf_object WHERE id=?", current.id);
    requireFile(rows.length === current.objects, "incomplete");
    complete(rows.map((row) => {
      const refs = JSON.parse(row.refs) as string[];
      requireFile(row.links === refs.length, "storage");
      return {...row, refs};
    }), root);
    // A read by address must resolve to the same authenticated edge set even
    // if another transfer provides identical bytes with different metadata.
    requireFile(!db.one(`SELECT 1 FROM sf_object own
      JOIN sf_object peer ON peer.hash=own.hash AND peer.ready=1 AND peer.id<>own.id
      JOIN sf_transfer t ON t.id=peer.id
      WHERE own.id=? AND t.groupId=? AND t.epoch=? AND t.state='committed'
        AND (own.refs<>peer.refs OR own.bytes<>peer.bytes) LIMIT 1`,
      current.id, current.groupId, current.epoch), "conflict");
    db.exec("UPDATE sf_transfer SET state='committed',root=?,expires=0 WHERE id=?", root, current.id);
    db.requireCommitted(current.id);
    db.exec("UPDATE sf_owner SET staged=staged-? WHERE slot=1", current.bytes);
    return { transfer, root };
  });
}
