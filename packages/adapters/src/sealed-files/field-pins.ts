// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { committedGraph, type Catalog } from "./catalog";
import { requireFile, type SealedStorage } from "./types";
import { hash, hashes } from "./wire";

/** Compute holders from authenticated field identities and log positions.
 * The caller owns the SQL for the field, its version, and its changelog.
 * The handle is valid only inside the callback's synchronous transaction. */
export interface FieldPins {
  replace(holder: string, before: readonly string[], after: readonly string[], copyFrom?: string): void;
}

function held(db: Catalog, holder: string): string[] {
  return db.rows<{root: string}>(`SELECT t.root FROM sf_field_pin p JOIN sf_transfer t ON p.id=t.id
    WHERE p.groupId=? AND p.holder=? ORDER BY t.root`, db.actor.groupId, holder).map((row) => row.root);
}

function equal(before: readonly string[], after: readonly string[]): boolean {
  return before.length === after.length && before.every((root, index) => after[index] === root);
}

/** Check the exact retained generation before acknowledging or replaying a
 * signed attachment. Use the journal transaction's snapshot on both paths. */
export function verifyPins(storage: SealedStorage, groupId: string, holder: unknown, roots: string[]): void {
  requireFile(Array.isArray(roots) && typeof holder === "string", "storage");
  if (!roots.length) return;
  const rows = storage.sql.exec(`SELECT t.root FROM sf_field_pin p
    JOIN sf_transfer t ON t.id=p.id AND t.groupId=p.groupId
    WHERE p.groupId=? AND p.holder=? AND ${committedGraph} ORDER BY t.root`,
    groupId, holder).toArray();
  requireFile(rows.length === roots.length && rows.every((row, i) => row.root === roots[i]), "storage");
}

// Each immutable field version identifies its own complete set of roots.
// Advancing the epoch can copy an unchanged version to another retained row.
// An unrelated historical root cannot acquire its first pin by this path.
function replace(db: Catalog, holder: string, before: string[], after: string[], copyFrom?: string): void {
  const { groupId, epoch } = db.actor;
  requireFile(equal(held(db, holder), before), "conflict");
  if (equal(before, after)) return;
  const copied = copyFrom !== undefined && equal(held(db, hash(copyFrom)), after);
  const rows = db.rows<{ root: string; epoch: string }>(
    `SELECT t.root,t.epoch FROM sf_transfer t
      WHERE t.groupId=? AND ${committedGraph}
      AND t.root IN (SELECT value FROM json_each(?))`, groupId, JSON.stringify(after));
  requireFile(rows.length === after.length, "missing");
  requireFile(rows.every((row) => row.epoch === epoch || before.includes(row.root) || copied), "denied");
  if (before.length) {
    db.changePins(-1, before.length, "DELETE FROM sf_field_pin WHERE groupId=? AND holder=?", groupId, holder);
  }
  if (after.length) {
    db.changePins(1, after.length, `INSERT INTO sf_field_pin(groupId,holder,id)
      SELECT groupId,?,id FROM sf_transfer WHERE groupId=? AND state='committed'
        AND root IN (SELECT value FROM json_each(?))`, holder, groupId, JSON.stringify(after));
  }
}

export function withFieldPins<T>(db: Catalog, write: (pins: FieldPins) => T): T {
  db.charge("pin");
  return db.transaction(() => {
    let active = true;
    let failed = false;
    const pins: FieldPins = {
      replace(holder, before, after, copyFrom) {
        requireFile(active, "denied");
        requireFile(!failed, "conflict");
        failed = true;
        replace(db, hash(holder), hashes(before, true), hashes(after, true), copyFrom);
        failed = false;
      },
    };
    try {
      const result = write(Object.freeze(pins));
      requireFile(!failed, "conflict");
      requireFile(typeof (result as { then?: unknown } | null)?.then !== "function");
      requireFile(db.scope.authorize(db.actor) === true, "denied");
      return result;
    } finally {
      active = false;
    }
  });
}
