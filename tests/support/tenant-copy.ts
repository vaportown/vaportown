// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { UserD1DatabasePort, UserD1PreparedStatementPort } from "@vaportown/contracts";
import { storedBlobReferences, validatePluginTableSpec } from "../../packages/domain/src/sync-engine.ts";
import { createUserD1Store, type UserSyncQuotaRow } from "../../packages/adapters/src/user-d1-store.ts";
import type { TenantCopyInput } from "../../packages/adapters/src/tenant-copy.ts";

export const owner = { accountId: "fixture", databaseId: "00000000-0000-4000-8000-000000000003" };
export const value = Buffer.from('"disposable json"');
export const hash = createHash("sha256").update(value).digest("hex");
export function ledger(headSeq: number): UserSyncQuotaRow {
  return { accountId: owner.accountId, d1DatabaseId: owner.databaseId, headSeq,
    monthlyWriteOps: 4, watermarkSeq: 0, r2Bytes: value.length + 15, d1Bytes: 9234,
    monthlyBlobPuts: 2, quotaPeriodYm: "2026-12", updatedAtMs: 30 };
}

// Like the HTTPS D1 adapter, all binds cross a string-only boundary.
export function tenant() {
  const raw = new DatabaseSync(":memory:");
  const gate = { before: () => {}, after: () => {}, batches: 0, physicalBytes: null as number | null };
  const queries = new WeakMap<UserD1PreparedStatementPort, { query: string; args: string[] }>();
  function stmt(query: string, args: string[] = []): UserD1PreparedStatementPort {
    const s: UserD1PreparedStatementPort = {
      bind(...values) {
        assert.ok(values.length <= 100);
        for (const v of values) assert.ok(typeof v === "string" || typeof v === "number");
        return stmt(query, values.map(String));
      },
      async first<T>(col?: string) {
        const row = raw.prepare(query).get(...args);
        return (col ? row?.[col] ?? null : row ?? null) as T | null;
      },
      async run<T>() {
        const meta = raw.prepare(query).run(...args);
        return { results: [], success: true, meta: { changes: Number(meta.changes) } };
      },
      async all<T>() {
        const results = raw.prepare(query).all(...args) as T[];
        assert.ok(Buffer.byteLength(JSON.stringify(results)) < (1 << 20));
        return { results, success: true, meta: {
          size_after: gate.physicalBytes ?? Number(raw.prepare("PRAGMA page_count").get()!.page_count) * 4096,
        } };
      },
    };
    queries.set(s, { query, args });
    return s;
  }
  const db: UserD1DatabasePort = {
    prepare: stmt,
    async batch<T>(jobs: readonly UserD1PreparedStatementPort[]) {
      const requests = jobs.map(j => queries.get(j)!);
      assert.ok(Buffer.byteLength(JSON.stringify(requests)) < (1 << 20));
      gate.batches++;
      gate.before();
      raw.exec("BEGIN IMMEDIATE");
      const out = [];
      try {
        for (const job of jobs) out.push(await job.run<T>());
        raw.exec("COMMIT");
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
      gate.after();
      return out;
    },
  };
  return { raw, db, gate, close: () => raw.close() };
}

export function pass(source: UserD1DatabasePort, target: UserD1DatabasePort,
    migrationId = "snapshot", overrides: Partial<TenantCopyInput> = {}): TenantCopyInput {
  return { ...owner, source, target, migrationId, pageSize: 2, validatePluginTableSpec,
    storedBlobReferences, assertFrozen: async () => {},
    verifyBlob: async ref => ref.accountId === owner.accountId && ref.generation === "g1" &&
      ref.mime === "application/json" && ref.bytes === value.length && ref.sha256 === hash,
    ...overrides };
}

export async function seed(t: ReturnType<typeof tenant>) {
  const store = createUserD1Store(t.db);
  await store.ensureSchema();
  const spec = { namespace: "plugin:demo", table: "items", columns: [
    { name: "title", type: "TEXT", nullable: false },
    { name: "rank", type: "INTEGER" }, { name: "price", type: "REAL" }, { name: "data", type: "BLOB" },
  ], indexes: [{ name: "by_title", columns: ["title"], unique: true }] } as const;
  const rows = ["a", "b", "gone", "🌇", "Ω"].map((pk, i) => {
    const deleted = pk === "gone";
    const hlc = "1900000000000000" + i + "-0123456789abcdef";
    const envelope = deleted ? {} : { title: pk, rank: i, price: 2.08,
      attachment: { _vapor_blob: { sha256: hash, bytes: value.length, mime: "application/json" } } };
    return { namespace: spec.namespace, table: spec.table, pk, hlc, envelope, fence: 4, colHlcs: { title: hlc },
      updatedSeq: i + 1, deleted, bytes: JSON.stringify(envelope).length };
  });
  await store.commitSyncBatch({ ledger: ledger(5), schemaMigrations: [spec], entities: rows,
    changes: rows.map(r => ({ ...r, serverSeq: r.updatedSeq, op: r.deleted ? "delete" : "upsert" })),
    deviceId: "reader", ackedSeq: 3, nowMs: 1 });
  t.raw.exec(`UPDATE "p:plugin:demo:items" SET data=X'00FF0100',rank=9223372036854775807 WHERE _pk='a';
    INSERT INTO _vapor_blobs_meta VALUES ('${hash}',${value.length},'application/json','g1',4);
    INSERT INTO _vapor_blob_state VALUES ('${hash}','g1',${value.length},1,1,12,NULL,0,4);
    INSERT INTO _vapor_blob_refs VALUES ('${hash}',4,2,5);
    INSERT INTO _vapor_blob_cleanup VALUES ('legacy',2);
    INSERT INTO _vapor_blobs_meta VALUES ('${"b".repeat(64)}',5,'image/png','old',2);
    INSERT INTO _vapor_blob_refs VALUES ('${"b".repeat(64)}',0,2,0);
    INSERT INTO _vapor_blob_state VALUES ('${"b".repeat(64)}','old',5,0,0,22,23,0,0);
    INSERT INTO _vapor_blob_state VALUES ('${"b".repeat(64)}','new',5,0,0,22,23,0,0);
    INSERT INTO _vapor_blob_repairs VALUES ('${"b".repeat(64)}','old','new');
    INSERT INTO _vapor_blob_state VALUES ('${"c".repeat(64)}','retiring',3,1,1,0,0,1,0);`);
  return { spec, rows };
}

export async function seedWide(t: ReturnType<typeof tenant>) {
  const columns = Array.from({length:64}, (_,i) => ({name:"field"+i,type:"TEXT" as const}));
  const rows = ["a", "b"].map((pk, i) => {
    const hlc = "1900000000000000" + (i + 6) + "-0123456789abcdef";
    const envelope = {field63: i ? "w" : "z"};
    return { namespace:"plugin:demo" as const, table:"wide", pk, hlc, envelope, fence:4, colHlcs:{field63:hlc},
      updatedSeq:i+6, deleted:false, bytes:JSON.stringify(envelope).length };
  });
  await createUserD1Store(t.db).commitSyncBatch({ledger:ledger(7),entities:rows,
    changes: rows.map(r => ({ ...r, serverSeq:r.updatedSeq, op:"upsert" })),
    schemaMigrations:[{namespace:"plugin:demo",table:"wide",columns}],
    deviceId:"",ackedSeq:0,nowMs:20});
  t.raw.exec(`UPDATE "p:plugin:demo:items" SET data=zeroblob(140000) WHERE _pk!='a'`);
}
