// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { createCloudflareD1ProvisionerAdapter, TenantRateLimit } from "../../packages/adapters/src/index.ts";

const account = "test_account";
const uuid = "11111111-2222-4333-8444-555555555555";
const tenant = { uuid, name: "vapor-u-test_account" };
const success = (result: unknown) => ({ success: true, result, errors: [], messages: [] });
const statement = { success: true, results: [{ n: 4 }], meta: { size_after: 4096, rows_read: 1 } };
const invalid = { message: "private provider detail" };
const adapter = (fetchImpl: typeof fetch) => createCloudflareD1ProvisionerAdapter({
  cfAccountId: "0".repeat(32), cfApiToken: "synthetic", fetchImpl,
});

async function batch(reply: unknown) {
  const { db } = await adapter(async () => Response.json(reply)).provision(account, uuid);
  return db.batch([db.prepare("SELECT 4 AS n")]);
}

it("refuses false success strings and null query results before acknowledging a batch", async () => {
  for (const reply of [
    { success: "false", result: [{ success: "false" }] },
    success([{ success: true, results: null }]),
    { ...success([statement]), success: "false" },
    success([{ ...statement, success: "false" }]),
    { ...success([statement]), errors: [invalid] },
    { ...success([statement]), errors: {} },
    success([{ ...statement, errors: [invalid] }]),
    success([{ ...statement, error: "private provider detail" }]),
    success([{ ...statement, results: [null] }]),
    success([{ ...statement, results: [[]] }]),
    success([{ ...statement, results: ["row"] }]),
    success([{ ...statement, meta: null }]),
    success([{ ...statement, meta: [] }]),
    success([{ ...statement, meta: { size_after: "4096" } }]),
    success([{ ...statement, meta: { rows_written: -1 } }]),
    success([{ ...statement, meta: { changed_db: "false" } }]),
    success([{ ...statement, meta: { timings: { sql_duration_ms: "slow" } } }]),
    success([statement, statement]), success([null]), success([]), {}, null,
  ]) {
    await assert.rejects(batch(reply), /^Error: Cloudflare D1 batch failed \(200\)\.$/);
  }
});

it("admits object rows, empty writes, optional metadata, signed rowids and exact booleans", async () => {
  assert.deepEqual(await batch(success([statement])), [statement]);
  assert.deepEqual(await batch(success([{ success: true, results: [] }])), [{ success: true, results: [], meta: {} }]);
  const write = { success: true, results: [], meta: { last_row_id: -1, changes: 1, duration: 0.25, changed_db: true } };
  assert.deepEqual(await batch(success([write])), [write]);
  await assert.rejects(batch({ success: false, errors: [{ message: "UNIQUE constraint failed: private" }] }),
    /^Error: Tenant schema constraint violation\.$/);
  await fc.assert(fc.asyncProperty(fc.jsonValue().filter(val => val !== true), async bogus => {
    await assert.rejects(batch({ ...success([statement]), success: bogus }));
    await assert.rejects(batch(success([{ ...statement, success: bogus }])));
  }), { numRuns: 50 });
});

it("requires the exact tenant name and a canonical UUID from create and list responses", async () => {
  const created = adapter(async () => Response.json(success(tenant)));
  assert.equal((await created.provision(account)).databaseId, uuid);
  for (const wrong of [{ ...tenant, uuid: "unknown" }, { ...tenant, uuid: uuid + "/query" }, { ...tenant, uuid: 4 }]) {
    await assert.rejects(adapter(async () => Response.json(success(wrong))).provision(account));
    await assert.rejects(adapter(async () => Response.json(success([wrong]))).findDatabaseId!(account));
  }
  for (const result of [null, { ...tenant, name: tenant.name + "-other" }, { uuid }]) {
    await assert.rejects(adapter(async () => Response.json(success(result))).provision(account));
  }
  for (const bad of [{ success: "false" }, { success: 1 }, { errors: [invalid] }]) {
    await assert.rejects(adapter(async () => Response.json({ ...success(tenant), ...bad })).provision(account));
    await assert.rejects(adapter(async () => Response.json({ ...success([tenant]), ...bad })).findDatabaseId!(account));
  }
  for (const result of [null, {}, [null], [tenant, { ...tenant, uuid: crypto.randomUUID() }]]) {
    await assert.rejects(adapter(async () => Response.json(success(result))).findDatabaseId!(account));
  }
  for (const result_info of [null, { page: 2 }, { count: "1" }, { per_page: null }, { total_count: -1 }]) {
    await assert.rejects(adapter(async () => Response.json({ ...success([tenant]), result_info })).findDatabaseId!(account));
  }
});

it("follows Cloudflare's total_count and per_page when the name filter returns substring matches", async () => {
  const api = adapter(async url => {
    const page = Number(new URL(String(url)).searchParams.get("page"));
    const result = page === 1 ? [{ ...tenant, name: tenant.name + "-copy" }] : [tenant];
    return Response.json({ ...success(result), result_info: { page, per_page: 1, count: 1, total_count: 2 } });
  });
  assert.equal(await api.findDatabaseId!(account), uuid);
});

it("reconciles an unsuccessful create only with a validated exact-name listing", async () => {
  const lookup = (reply: unknown) => adapter(async (_url, init) => init?.method === "POST"
    ? Response.json({ success: false, result: null, errors: [invalid] }, { status: 409 })
    : Response.json(reply)).provision(account);
  assert.equal((await lookup(success([tenant]))).databaseId, uuid);
  for (const bad of [
    { ...success([tenant]), success: "false" }, { ...success([tenant]), errors: [invalid] },
    success([{ ...tenant, uuid: "bad" }]), success([{ ...tenant, name: tenant.name + "-copy" }]),
  ]) await assert.rejects(lookup(bad));
});

it("rejects invalid remote identifiers before a request but supports local simulated tenants", async () => {
  let calls = 0;
  const api = adapter(async () => { calls++; return Response.json(success(tenant)); });
  for (const id of ["", " ", "local", "bad/id", "../elsewhere", uuid + "?a", uuid + " ", "z".repeat(36)]) {
    await assert.rejects(api.provision(account, id));
    await assert.rejects(api.deprovision!(account, id));
  }
  assert.equal(calls, 0);
  const local = createCloudflareD1ProvisionerAdapter({
    localDatabaseFactory: () => ({ prepare() { throw new Error("unused"); }, batch: async () => [] }),
  });
  assert.equal((await local.provision(account, "local")).databaseId, "local");
  await local.deprovision!(account, "local");
});

const missing = { success: false, errors: [{ code: 7404, message: "Database not found" }], result: null };
it("requires evidence from the identified database before forgetting a trial copy", async () => {
  const unloaded = createCloudflareD1ProvisionerAdapter();
  assert.equal(await unloaded.confirmDatabaseAbsent!(account, uuid), false);
  const confirm = (response: Response) => adapter(async (url, init) => {
    assert.ok(String(url).endsWith("/d1/database/" + uuid));
    assert.equal(init?.method, "GET");
    return response;
  }).confirmDatabaseAbsent!(account, uuid);
  assert.equal(await confirm(Response.json(missing, { status: 404 })), true);
  assert.equal(await confirm(Response.json(success(tenant))), false);
  assert.equal(await confirm(Response.json(success({ ...tenant, name: "renamed" }))), false);
  assert.equal(await confirm(new Response(null, { status: 404 })), false);
  await fc.assert(fc.asyncProperty(
    fc.jsonValue().filter(code => code !== 7404),
    fc.integer({ min: 400, max: 599 }).filter(status => status !== 404 && status !== 429),
    async (code, status) => {
      const other = { ...missing, errors: [{ code }] };
      assert.equal(await confirm(Response.json(other, { status: 404 })), false);
      assert.equal(await confirm(Response.json(missing, { status })), false);
    },
  ), { numRuns: 100 });
  for (const wrong of [
    { ...missing, success: true }, { ...missing, result: tenant },
    { ...missing, errors: [{ code: 7403 }] }, { ...missing, errors: [{ code: "7404" }] },
    { ...missing, errors: [...missing.errors, invalid] }, { ...missing, error: invalid },
  ]) assert.equal(await confirm(Response.json(wrong, { status: 404 })), false);
  await assert.rejects(confirm(new Response(null, { status: 429 })), TenantRateLimit);
  await assert.rejects(adapter(async () => { throw Error("unexpected fetch"); })
    .confirmDatabaseAbsent!(account, "invalid"), /Invalid tenant database id/);
});

it("requires an explicit deletion acknowledgement or an already absent tenant", async () => {
  const remove = (response: Response) => adapter(async () => response).deprovision!(account, uuid);
  await remove(Response.json(success(null)));
  await remove(Response.json(missing, { status: 404 }));
  await assert.rejects(remove(new Response(null, { status: 404 })), /Failed to delete tenant database/);
  for (const reply of [
    { ...success(null), success: "false" }, { ...success(null), errors: [invalid] },
    { success: false }, { success: true }, success(tenant), {}, null,
  ]) await assert.rejects(remove(Response.json(reply)), /Failed to delete tenant database/);
  await assert.rejects(remove(new Response("invalid")), /Failed to delete tenant database/);
  await assert.rejects(remove(new Response(null, { status: 429 })), TenantRateLimit);
});
