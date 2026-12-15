// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  requireFile, storageFailure, type Charge, type Identity, type Retirement,
  type SealedScope, type SealedStorage,
} from "./types";
import { count, identity } from "./wire";

export const DAY = 86_400_000;
export const STAGING = DAY;
export const RETENTION = 30 * DAY;

// The commit transaction verified the immutable edges and every ready object.
// A partial restore can lose descriptors while retaining every ready row.
// Check the reservation totals in one pass at publication and replay.
export const committedGraph = `t.state='committed' AND t.objects>=3
  AND t.parents>=2 AND t.edges=t.objects-1
  AND EXISTS(SELECT 1 FROM sf_object o WHERE o.id=t.id AND o.hash=t.root
    AND json_array_length(o.refs)=t.parents-1)
  AND EXISTS(SELECT count(*) FROM sf_object o WHERE o.id=t.id
    HAVING count(*)=t.objects AND sum(o.ready)=t.objects AND sum(o.bytes)=t.bytes
      AND sum(o.links>0)=t.parents AND sum(o.links)=t.edges
      AND count(*)=sum(o.links=json_array_length(o.refs)))`;

export interface Transfer {
  id: string;
  transfer: string;
  groupId: string;
  epoch: string;
  deviceId: string;
  registration: string;
  state: "staging" | "committed" | "retired" | "purging";
  root: string | null;
  witness: string | null;
  expires: number;
  bytes: number;
  objects: number;
  parents: number;
  edges: number;
  pins: number;
}

export interface Stored {
  id: string;
  hash: string;
  bytes: number;
  refs: string;
  links: number;
  ready: number;
  lease: string | null;
  deadline: number;
  pending: number;
  uncertain: number;
}

// id is a fresh storage generation. Hashes are scoped to a generation so a
// delayed R2 delete cannot target the replacement of an expired upload.
const ownerSchema = `CREATE TABLE IF NOT EXISTS sf_owner (
    slot INTEGER PRIMARY KEY CHECK(slot=1), account TEXT NOT NULL,
    bytes INTEGER NOT NULL DEFAULT 0 CHECK(bytes>=0),
    staged INTEGER NOT NULL DEFAULT 0 CHECK(staged>=0 AND staged<=bytes))`;
const schema = [
  `CREATE TABLE IF NOT EXISTS sf_transfer (
    id TEXT PRIMARY KEY, transfer TEXT NOT NULL, groupId TEXT NOT NULL, epoch TEXT NOT NULL,
    deviceId TEXT NOT NULL, registration TEXT NOT NULL, expires INTEGER NOT NULL,
    state TEXT NOT NULL CHECK(state IN ('staging','committed','retired','purging')),
    root TEXT, witness TEXT, pins INTEGER NOT NULL DEFAULT 0 CHECK(pins BETWEEN 0 AND 9007199254740991),
    bytes INTEGER NOT NULL DEFAULT 0, objects INTEGER NOT NULL DEFAULT 0,
    parents INTEGER NOT NULL DEFAULT 0, edges INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID`,
  "CREATE UNIQUE INDEX IF NOT EXISTS sf_active ON sf_transfer(transfer) WHERE state!='purging'",
  "CREATE UNIQUE INDEX IF NOT EXISTS sf_root ON sf_transfer(root) WHERE root IS NOT NULL",
  "CREATE INDEX IF NOT EXISTS sf_due ON sf_transfer(groupId,epoch,expires,id) WHERE state='retired'",
  "CREATE INDEX IF NOT EXISTS sf_cleanup ON sf_transfer(groupId,state,expires,id)",
  `CREATE TABLE IF NOT EXISTS sf_retired_scan (
    groupId TEXT NOT NULL, epoch TEXT NOT NULL, expires INTEGER NOT NULL, id TEXT NOT NULL,
    PRIMARY KEY(groupId,epoch)) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS sf_object (
    id TEXT NOT NULL REFERENCES sf_transfer(id), hash TEXT NOT NULL,
    bytes INTEGER NOT NULL CHECK(bytes BETWEEN 28 AND 1048604), refs TEXT NOT NULL,
    links INTEGER NOT NULL CHECK(links BETWEEN 0 AND 64),
    ready INTEGER NOT NULL DEFAULT 0 CHECK(ready IN (0,1)),
    pending INTEGER NOT NULL DEFAULT 0 CHECK(pending>=0),
    uncertain INTEGER NOT NULL DEFAULT 0 CHECK(uncertain IN (0,1)),
    lease TEXT, deadline INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(id,hash)) WITHOUT ROWID`,
  "CREATE INDEX IF NOT EXISTS sf_address ON sf_object(hash,id) WHERE ready=1",
  `CREATE TABLE IF NOT EXISTS sf_pin (
    id TEXT NOT NULL REFERENCES sf_transfer(id), holder TEXT NOT NULL, token TEXT NOT NULL,
    device TEXT NOT NULL, registration TEXT NOT NULL, PRIMARY KEY(id,holder)) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS sf_field_pin (
    groupId TEXT NOT NULL, holder TEXT NOT NULL, id TEXT NOT NULL REFERENCES sf_transfer(id),
    PRIMARY KEY(groupId,holder,id)) WITHOUT ROWID`,
  "CREATE INDEX IF NOT EXISTS sf_field_generation ON sf_field_pin(id)",
  `CREATE TABLE IF NOT EXISTS sf_tombstone (
    transfer TEXT PRIMARY KEY, root TEXT NOT NULL UNIQUE, witness TEXT NOT NULL UNIQUE,
    groupId TEXT NOT NULL, epoch TEXT NOT NULL) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS sf_late (
    id TEXT NOT NULL, hash TEXT NOT NULL, groupId TEXT NOT NULL, epoch TEXT NOT NULL,
    due INTEGER NOT NULL, pending INTEGER NOT NULL CHECK(pending>=0),
    uncertain INTEGER NOT NULL CHECK(uncertain IN (0,1)),
    delay INTEGER NOT NULL DEFAULT 0 CHECK(delay>=0), PRIMARY KEY(id,hash)) WITHOUT ROWID`,
  "CREATE INDEX IF NOT EXISTS sf_late_due ON sf_late(groupId,due)",
];

/** Native SQL only. Never await network work inside a catalog transaction. */
export class Catalog {
  readonly actor: Identity;
  private initialized = false;

  constructor(private readonly storage: SealedStorage, readonly scope: SealedScope) {
    this.actor = identity(scope);
  }

  exec(query: string, ...bindings: (string | number)[]): void {
    this.storage.sql.exec(query, ...bindings);
  }

  rows<T>(query: string, ...bindings: (string | number)[]): T[] {
    return this.storage.sql.exec(query, ...bindings).toArray() as T[];
  }

  one<T>(query: string, ...bindings: (string | number)[]): T | undefined {
    return this.rows<T>(query, ...bindings)[0];
  }

  transaction<T>(apply: (now: number) => T): T {
    try {
      const result = this.storage.transactionSync(() => {
        requireFile(this.scope.authorize(this.actor) === true, "denied");
        const now = count(this.scope.nowMs(), Number.MAX_SAFE_INTEGER - RETENTION, 0);
        if (!this.initialized) this.exec(ownerSchema);
        const owner = this.one<{account: string; bytes: number; staged: number}>(
          "SELECT account,bytes,staged FROM sf_owner WHERE slot=1");
        if (!owner) {
          requireFile(!this.initialized, "storage");
          // The owner commits with the schema. Recreating missing tables in
          // an initialized catalog could turn lost pins into permission to purge.
          for (const statement of schema) this.exec(statement);
          // A partial restore must never reset a quota or change ownership.
          requireFile(!this.one(`SELECT 1 WHERE EXISTS(SELECT 1 FROM sf_transfer)
            OR EXISTS(SELECT 1 FROM sf_object) OR EXISTS(SELECT 1 FROM sf_field_pin)
            OR EXISTS(SELECT 1 FROM sf_pin) OR EXISTS(SELECT 1 FROM sf_tombstone)
            OR EXISTS(SELECT 1 FROM sf_late) OR EXISTS(SELECT 1 FROM sf_retired_scan)`), "storage");
          this.exec("INSERT INTO sf_owner(slot,account) VALUES(1,?)", this.actor.accountId);
        } else {
          requireFile(Number.isSafeInteger(owner.bytes) && Number.isSafeInteger(owner.staged)
            && owner.bytes >= owner.staged && owner.staged >= 0, "storage");
          requireFile(owner.account === this.actor.accountId, "denied");
        }
        return apply(now);
      });
      this.initialized = true;
      return result;
    } catch (error) {
      return storageFailure(error);
    }
  }

  /** A failed lookup or rejected write must not roll its traffic debit back. */
  charge(operation: Charge["operation"], operations = 1, bytes = 0): void {
    count(bytes, Number.MAX_SAFE_INTEGER, 0);
    this.transaction(() => {
      requireFile(this.scope.charge({ operation, operations, bytes }) === true, "quota");
    });
  }

  owned(actor: Transfer): void {
    const current = this.actor;
    requireFile(actor.groupId === current.groupId && actor.epoch === current.epoch
      && actor.deviceId === current.deviceId && actor.registration === current.generation, "denied");
  }

  active(transfer: string): Transfer | undefined {
    const row = this.one<Transfer>("SELECT * FROM sf_transfer WHERE transfer=? AND state!='purging'", transfer);
    if (row) this.owned(row);
    return row;
  }

  physical(id: string, hash: string): string {
    return `users/${this.actor.accountId}/sealed/${id}/${hash}`;
  }

  requireCommitted(id: string): void {
    requireFile(this.one(`SELECT 1 FROM sf_transfer t WHERE t.id=? AND ${committedGraph}`, id), "storage");
  }

  // Keep the count on the generation in the same transaction as each pin
  // change. Recounting surviving links could erase evidence of a lost row.
  changePins(delta: 1 | -1, expected: number, statement: string, ...args: string[]): void {
    const links = this.rows<{id: string}>(statement + " RETURNING id", ...args);
    requireFile(links.length === expected, "storage");
    if (!links.length) return;
    const changed = this.rows(`UPDATE sf_transfer SET pins=pins+?
      WHERE groupId=? AND state='committed' AND id IN (SELECT value FROM json_each(?))
      RETURNING id`, delta, this.actor.groupId, JSON.stringify(links.map(link => link.id)));
    requireFile(changed.length === expected, "storage");
  }

  pinned(row: Transfer): boolean {
    // Both independent checks must allow retirement, including after a
    // partial restore. Indexed probes keep cleanup bounded for busy files.
    const held = !!this.one("SELECT 1 FROM sf_pin WHERE id=? UNION ALL SELECT 1 FROM sf_field_pin WHERE id=? LIMIT 1",
      row.id, row.id);
    requireFile(Number.isSafeInteger(row.pins) && row.pins >= 0 && held === (row.pins > 0), "storage");
    return held;
  }

  retirement(receipt: Retirement, step: "retire" | "collect"): boolean {
    return this.scope.retirementAllowed?.(this.actor, Object.freeze(receipt), step) === true;
  }
}
