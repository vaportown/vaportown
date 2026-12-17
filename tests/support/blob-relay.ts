// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createCloudflareD1ProvisionerAdapter, createInMemoryUserBlobStore } from "../../packages/adapters/src/index.ts";
import type { SyncOp, UserBlobStorePort } from "../../packages/contracts/src/index.ts";
import { formatHlc } from "../../packages/domain/src/index.ts";
import { D1_MAX_BOUND_PARAMS } from "../../packages/db/src/index.ts";
import { createD1BillingStore } from "../../apps/web/src/server/billing-store.ts";
import { UserPoolDO } from "../../apps/web/src/server/user-pool-do.ts";
import { createSqliteD1Shim } from "./relay-runtime.ts";

export const day = 86_400_000;
export const sample = JSON.stringify("x".repeat(8500));
export const sha = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");
export const digest = sha(sample);
export const ref = { _vapor_blob: { sha256: digest, bytes: sample.length, mime: "application/json" } };

export function note(localSeq: number, value: unknown = ref, key = "a".repeat(64)): SyncOp {
  return {
    namespace: "core", table: "core_record_facets", pk: JSON.stringify(["project", key, "example.note"]),
    localSeq, op: "upsert", hlc: formatHlc({ ms: Date.UTC(2030, 0, 1) + localSeq, counter: 0, device: "0000000000000001" }),
    fence: 0, envelope: { value }, changedCols: { value },
  };
}

// Exercise the HTTP adapter's string bindings and batch boundaries. No socket,
// subscription provider or Cloudflare account is involved.
export async function blobRelay(trial = false) {
  const control = createSqliteD1Shim();
  const db = new DatabaseSync(":memory:");
  const local = new DatabaseSync(":memory:");
  const accountId = "fixture";
  const databaseId = "11111111-2222-3333-4444-555555555555";
  const billing = createD1BillingStore(control.d1);
  control.db.exec("INSERT INTO users VALUES ('fixture','fixture@example.test',1,1)");
  const state = {
    now: Date.UTC(2030, 0, 1), due: null as number | null, failPut: false, failDelete: false,
    corrupt: false, failBefore: "", failAfter: "", calls: 0, reads: 0, writes: 0, deleted: [] as string[],
    rateLimit: null as string | null,
    physicalBytes: null as number | null, omitSizes: false as boolean | "batch", trial,
  };
  const subscription = (active: boolean) => billing.upsertSubscription({
    accountId, plan: active ? "pro" : "free", status: active ? "active" : "canceled", updatedAtMs: state.now,
  });
  await subscription(true);
  const storage = {
    transactionSync<T>(run: () => T) {
      local.exec("BEGIN IMMEDIATE");
      try {
        const result = run();
        local.exec("COMMIT");
        return result;
      } catch (error) {
        local.exec("ROLLBACK");
        throw error;
      }
    },
    sql: {
      get databaseSize() { return Number(local.prepare("PRAGMA page_count").get()!.page_count) * 4096; },
      exec(statement: string, ...args: (string | number)[]) {
      const rows = local.prepare(statement).all(...args);
      return { toArray: () => rows, rowsRead: rows.length, rowsWritten: 0 };
    } },
    getAlarm: async () => state.due,
    setAlarm: async (due: number) => { state.due = due; },
  };
  const provisioner = createCloudflareD1ProvisionerAdapter({
    cfAccountId: "0".repeat(32), cfApiToken: "synthetic",
    fetchImpl: async (url, init) => {
      const { name, batch } = JSON.parse(String(init?.body)) as { name?: string; batch: { sql: string; params: string[] }[] };
      state.calls++;
      if (state.rateLimit !== null) return new Response("private diagnostic", {
        status: 429, headers: { "retry-after": state.rateLimit },
      });
      if (name) return Response.json({ success: true, result: { name, uuid: databaseId } });
      assert.ok(String(url).endsWith("/query"));
      assert.ok(batch.every(q => q.params.length <= D1_MAX_BOUND_PARAMS));
      if (state.failBefore && batch.some(q => q.sql.includes(state.failBefore))) {
        state.failBefore = "";
        throw new Error("interrupted before transaction");
      }
      db.exec("SAVEPOINT relay_statement");
      let committed = false;
      try {
        const result = batch.map(({ sql, params }) => ({
          results: db.prepare(sql).all(...params),
          success: true,
          meta: state.omitSizes === true || (state.omitSizes === "batch" && batch.length > 1) ? {} : {
            size_after: state.physicalBytes ?? Number(db.prepare("PRAGMA page_count").get()!.page_count) * 4096,
          },
        }));
        db.exec("RELEASE relay_statement");
        committed = true;
        if (state.failAfter && batch.some(q => q.sql.includes(state.failAfter))) {
          state.failAfter = "";
          throw new Error("interrupted after commit");
        }
        return Response.json({ success: true, result });
      } catch (error) {
        if (!committed) db.exec("ROLLBACK TO relay_statement; RELEASE relay_statement");
        throw error;
      }
    },
  });
  const mem = createInMemoryUserBlobStore();
  const blobs: UserBlobStorePort = {
    ...mem,
    async put(...args) {
      if (state.failPut) throw new Error("interrupted PUT");
      state.writes++;
      await mem.put(...args);
    },
    async get(...args) {
      state.reads++;
      const hit = await mem.get(...args);
      if (hit && state.corrupt && hit.bytes.length) hit.bytes[0] = hit.bytes[0]! ^ 1;
      return hit;
    },
    async delete(account, key) {
      state.deleted.push(key);
      await mem.delete(account, key);
      if (state.failDelete) throw new Error("interrupted DELETE");
    },
  };
  const create = () => new UserPoolDO({ storage }, {
    SYNC_SQL_TRIAL: state.trial ? "enabled" : "",
    DB: control.d1, __nowMs: () => state.now, __d1Provisioner: provisioner, __blobStore: blobs,
  });
  let object = create();
  const request = (path: string, device: string, init: RequestInit = {}) =>
    object.fetch(new Request("https://fixture.invalid/api/relay/v1/" + path, {
      ...init, headers: { "x-vapor-account-id": accountId, "x-vapor-device-id": device, ...init.headers },
    }));
  return {
    db, control: control.db, local, state, subscription, blobs, mem,
    storage, controlDb: control.d1, accountId, databaseId, provisioner,
    tenantPort: async () => (await provisioner.provision(accountId, databaseId)).db,
    restart() { object = create(); },
    async fire() {
      assert.notEqual(state.due, null, "cleanup alarm should be pending");
      state.now = Math.max(state.now, state.due!);
      state.due = null;
      await object.alarm();
    },
    put: (body = sample, mime = "application/json", hash = sha(body)) =>
      request("blobs/" + hash, "one", { method: "PUT", body, headers: { "content-type": mime } }),
    get: (hash = digest) => request("blobs/" + hash, "two"),
    push: (ops: SyncOp[]) => request("sync/push", "one", { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify({ deviceId: "one", ops }) }),
    migrate: (spec: unknown) => request("sync/push", "one", { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify({ ops: [], schemaMigrations: [spec] }) }),
    pull: (seq: number, device = "one") => request("sync/pull?sinceSeq=" + seq + "&limit=40", device),
    ledger: () => JSON.parse(String(db.prepare("SELECT state FROM _vapor_ledger").get()!.state)),
    count: (table: string) => db.prepare("SELECT count(*) AS n FROM _vapor_" + table).get()!.n,
    close() { db.close(); local.close(); control.db.close(); },
  };
}
