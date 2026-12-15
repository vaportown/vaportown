// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Catalog, DAY, RETENTION, type Transfer } from "./catalog";
import { requireFile, type Retirement } from "./types";

interface Pin {
  readonly device: string;
  readonly registration: string;
  readonly token: string;
}

function current(db: Catalog, root: string): Transfer {
  const t = db.one<Transfer>(
    "SELECT * FROM sf_transfer WHERE root=? AND groupId=? AND epoch=?",
    root, db.actor.groupId, db.actor.epoch);
  requireFile(t && t.state === "committed", "missing");
  return t;
}

function existing(db: Catalog, id: string, holder: string): Pin | undefined {
  const pin = db.one<Pin>("SELECT * FROM sf_pin WHERE id=? AND holder=?", id, holder);
  if (pin) {
    requireFile(pin.device === db.actor.deviceId && pin.registration === db.actor.generation, "denied");
  }
  return pin;
}

export function pin(db: Catalog, root: string, holder: string): string {
  return db.transaction(() => {
    const { id } = current(db, root);
    const prior = existing(db, id, holder);
    if (prior) return prior.token;
    requireFile(!db.one("SELECT 1 FROM sf_pin WHERE id=? LIMIT 1 OFFSET 511", id), "quota");
    const token = crypto.randomUUID().replaceAll("-", "");
    db.changePins(1, 1, "INSERT INTO sf_pin(id,holder,token,device,registration) VALUES(?,?,?,?,?)",
      id, holder, token, db.actor.deviceId, db.actor.generation);
    return token;
  });
}

export function unpin(db: Catalog, root: string, holder: string, token: string): boolean {
  return db.transaction(() => {
    const { id } = current(db, root);
    if (existing(db, id, holder)?.token !== token) return false;
    db.changePins(-1, 1, "DELETE FROM sf_pin WHERE id=? AND holder=? AND token=?", id, holder, token);
    return true;
  });
}

// spec[impl files.delete.person-or-rule]
// A released pin by itself is never a deletion. Preserve the tombstone beyond
// physical deletion so a replay cannot restore an old transfer or witness.
export function retire(db: Catalog, receipt: Retirement): void {
  db.transaction((now) => {
    requireFile(db.retirement(receipt, "retire"), "denied");
    const { transfer, root, witness } = receipt;
    const prior = db.one<Retirement & { groupId: string; epoch: string }>(
      "SELECT * FROM sf_tombstone WHERE transfer=?", transfer);
    if (prior) {
      requireFile(prior.root === root && prior.witness === witness
        && prior.groupId === db.actor.groupId && prior.epoch === db.actor.epoch, "conflict");
      return;
    }
    const row = current(db, root);
    requireFile(row.transfer === transfer && !db.pinned(row), "conflict");
    requireFile(!db.one("SELECT 1 FROM sf_tombstone WHERE witness=?", witness), "conflict");
    db.exec("INSERT INTO sf_tombstone(transfer,root,witness,groupId,epoch) VALUES(?,?,?,?,?)",
      transfer, root, witness, db.actor.groupId, db.actor.epoch);
    db.exec("UPDATE sf_transfer SET state='retired',witness=?,expires=? WHERE id=?",
      witness, now + RETENTION, row.id);
  });
}

export interface Job { readonly id: string; readonly hash: string }

function due(db: Catalog, state: "purging" | "staging" | "retired", now: number): Transfer[] {
  const { groupId, epoch } = db.actor;
  const cursor = state === "retired" ? db.one<{expires: number; id: string}>(
    "SELECT expires,id FROM sf_retired_scan WHERE groupId=? AND epoch=?", groupId, epoch) : undefined;
  // An abandoned stage can outlive its writer's epoch. Only stages and
  // irrevocable purge intents cross epochs. Retirements await fresh approval.
  const rows = state === "retired"
    ? db.rows<Transfer>(`SELECT * FROM sf_transfer
        WHERE groupId=? AND epoch=? AND state='retired' AND expires<=? AND (expires,id)>(?,?)
        ORDER BY expires,id LIMIT 64`, groupId, epoch, now, cursor?.expires ?? -1, cursor?.id ?? "")
    : db.rows<Transfer>(`SELECT * FROM sf_transfer
        WHERE groupId=? AND state=? AND expires<=? ORDER BY expires,id LIMIT 64`, groupId, state, now);
  if (state === "retired") {
    // Deferred approvals at the front of the index cannot prevent the next
    // batch from reaching a later, independently approved deletion.
    if (rows.length === 64) {
      const last = rows[63]!;
      db.exec(`INSERT INTO sf_retired_scan(groupId,epoch,expires,id) VALUES(?,?,?,?)
        ON CONFLICT(groupId,epoch) DO UPDATE SET expires=excluded.expires,id=excluded.id`,
        groupId, epoch, last.expires, last.id);
    } else if (cursor) {
      db.exec("DELETE FROM sf_retired_scan WHERE groupId=? AND epoch=?", groupId, epoch);
    }
  }
  return rows;
}

// spec[impl files.cache.eviction-not-deletion]
// Claim an entire generation before any network call. Once claimed it can
// never be re-pinned or published. A retry can reserve a fresh stage with the
// same transfer ID. Its immutable R2 keys are disjoint from this batch.
export function claim(db: Catalog, limit: number): Job[] {
  return db.transaction((now) => {
    const jobs: Job[] = [];
    for (const phase of ["purging", "staging", "retired"] as const) {
      for (const row of due(db, phase, now)) {
        if (db.pinned(row)) continue;
        if (row.state === "retired") {
          if (!row.root || !row.witness || !db.retirement({
            root: row.root, transfer: row.transfer, witness: row.witness,
          }, "collect")) continue;
        }
        if (row.state !== "purging") {
          db.exec("UPDATE sf_transfer SET state='purging' WHERE id=?", row.id);
        }
        jobs.push(...db.rows<Job>(
          "SELECT id,hash FROM sf_object WHERE id=? ORDER BY hash LIMIT ?", row.id, limit - jobs.length));
        if (jobs.length === limit) return jobs;
      }
    }
    return jobs;
  });
}

export function removed(db: Catalog, job: Job): number {
  return db.transaction((now) => {
    const { groupId } = db.actor;
    const row = db.one<Transfer>(
      "SELECT * FROM sf_transfer WHERE id=? AND groupId=? AND state='purging'", job.id, groupId);
    if (!row) return 0;
    const object = db.one<{ bytes: number; pending: number; uncertain: number }>(
      "DELETE FROM sf_object WHERE id=? AND hash=? RETURNING bytes,pending,uncertain", job.id, job.hash);
    if (!object) return 0;
    if (object.pending > 0 || object.uncertain) {
      // An unacknowledged put can finish after delete. Keep its exact address
      // as a retry obligation. No guessed key, bucket scan, or new generation.
      db.exec("INSERT OR IGNORE INTO sf_late(id,hash,groupId,epoch,due,pending,uncertain) VALUES(?,?,?,?,?,?,?)",
        job.id, job.hash, groupId, row.epoch, now, object.pending, object.uncertain);
    }
    db.exec("UPDATE sf_owner SET bytes=bytes-?,staged=staged-? WHERE slot=1",
      object.bytes, row.root === null ? object.bytes : 0);
    if (row.objects === 1) db.exec("DELETE FROM sf_transfer WHERE id=?", job.id);
    else db.exec("UPDATE sf_transfer SET objects=objects-1,bytes=bytes-? WHERE id=?", object.bytes, job.id);
    return 1;
  });
}

interface LateJob extends Job {
  readonly pending: number;
  readonly uncertain: number;
  readonly delay: number;
}

export function late(db: Catalog, limit: number): LateJob[] {
  return db.transaction((now) => db.rows<LateJob>(
    "SELECT id,hash,pending,uncertain,delay FROM sf_late WHERE groupId=? AND due<=? ORDER BY due LIMIT ?",
    db.actor.groupId, now, limit));
}

export function retried(db: Catalog, job: LateJob): void {
  db.transaction((now) => {
    if (!job.pending && !job.uncertain) {
      db.exec("DELETE FROM sf_late WHERE id=? AND hash=? AND pending=0 AND uncertain=0", job.id, job.hash);
      return;
    }
    // A missing key cannot rule out a future arrival. Back off up to 30 days
    // between probes. A concurrent callback wakes the key immediately and
    // changes pending, so this older probe cannot defer that cleanup.
    const delay = Math.min(30 * DAY, Math.max(DAY, 2 * job.delay));
    db.exec("UPDATE sf_late SET due=?,delay=? WHERE id=? AND hash=? AND pending=? AND delay=?",
      now + delay, delay, job.id, job.hash, job.pending, job.delay);
  });
}
