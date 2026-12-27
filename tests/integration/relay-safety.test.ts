// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { createD1BillingStore, createInMemoryBillingStore, type BillingDeviceStore, type DeviceRecord } from "../../apps/web/src/server/billing-store.ts";
import { UserPoolDO, type UserPoolEnv } from "../../apps/web/src/server/user-pool-do.ts";
import { createStripeCheckoutSession, ensureStripeCustomer, getOrCreateCheckout, handleStripeWebhookEvent } from "../../apps/web/src/server/stripe.ts";
import { createSqliteD1Shim, createMockWebSocketPair, generateTestApnsKeyPair, type MockWebSocket } from "../support/relay-runtime.ts";

const device = (id: string, accountId = "user", hostId: string | null = null): DeviceRecord => ({
  id, accountId, name: id, kind: hostId ? "mac" : "ios", hostId, tokenHash: `hash_${id}`,
  apnsToken: null, apnsEnvironment: null, lastSeenAtMs: 100, createdAtMs: 100, revokedAtMs: null,
});
async function relayHarness(extra: Partial<UserPoolEnv> = {}) {
  const store = createInMemoryBillingStore();
  await store.upsertSubscription({ accountId: "user", plan: "pro", status: "active", updatedAtMs: 100 });
  for (const d of [device("host1", "user", "mac1"), device("host2", "user", "mac2"), device("phone")]) await store.insertDevice(d);
  const sockets: MockWebSocket[] = [], pending: Promise<unknown>[] = [];
  const relay = new UserPoolDO({ waitUntil(p) { pending.push(p); } }, {
    __billingStore: store, __nowMs: () => 100,
    __createWebSocketPair() { const pair = createMockWebSocketPair(); sockets.push(pair[0]); return pair; },
    __createUpgradeResponse() { return new Response(null, { status: 200 }); },
    ...extra,
  });
  const request = (path: string, id = "phone", init?: RequestInit) => relay.fetch(new Request(`https://vapor.town${path}`, {
    ...init, headers: { "x-vapor-account-id": "user", "x-vapor-device-id": id, ...(init?.headers ?? {}) },
  }));
  for (const [id, host] of [["host1", "mac1"], ["host2", "mac2"]] as const) {
    await request(`/api/relay/agent/ws?host_id=${host}`, id, { headers: { upgrade: "websocket", "x-vapor-host-id": host } });
  }
  const flush = async () => { let n = 0; while (n < pending.length) { const batch = pending.slice(n); n = pending.length; await Promise.all(batch); } };
  return { store, sockets, relay, request, flush };
}

// spec[verify session.title.automatic]
it("rejects legacy session edits before reading the request body or contacting an older host", async () => {
  const { relay, sockets, flush } = await relayHarness();
  const host = sockets[0]!;
  const sent: unknown[] = [];
  host.addEventListener("message", event => {
    const rpc = JSON.parse(String(event.data));
    if (rpc.type !== "rpc_request") return;
    sent.push(rpc.path);
    host.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { id: "a/b" } }));
  });
  host.send(JSON.stringify({ type: "host_hello", version: "0.7.24", tasks: [{ id: "a/b", title: "Automatic" }] }));
  await flush();
  const headers = { "x-vapor-account-id": "user", "x-vapor-device-id": "phone" };
  for (const query of ["", "?host_id=mac1", "?hostId=mac1", "?host_id=offline"]) {
    for (const body of ['{"title":"Private edit"}', '{"title":null}', "{}", "{"]) {
      const req = new Request("https://vapor.town/api/relay/v1/tasks/a%2Fb/rename" + query, { method: "POST", headers, body });
      const response = await relay.fetch(req);
      assert.equal(response.status, 404);
      assert.equal(req.bodyUsed, false);
      assert.equal((await response.text()).includes("Private edit"), false);
    }
  }
  assert.deepEqual(sent, []);
});

it("keeps registered host sockets intact when an upgrade lacks a matching host", async () => {
  const { request, sockets } = await relayHarness();
  assert.equal(sockets.length, 2);
  for (const query of ["", "?hostId=mac2", "?hostId=mac1&host_id=mac1"]) {
    const response = await request(`/api/relay/agent/ws${query}`, "host1", { headers: { upgrade: "websocket", "x-vapor-host-id": "mac1" } });
    assert.equal(response.status, 403);
  }
  assert.equal((await request("/api/relay/agent/ws?host_id=mac1", "host1", { headers: { upgrade: "websocket" } })).status, 403);
  assert.equal(sockets.length, 2);
});

it("allows a host catalog probe to finish while preserving the ordinary RPC deadline", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const relay = await relayHarness();
  const host = relay.sockets[0]!;
  const dispatched = Promise.withResolvers<void>();
  let count = 0;
  let completedPreviewId = "";
  host.addEventListener("message", event => {
    const rpc = JSON.parse(String(event.data));
    if (rpc.type !== "rpc_request") return;
    if (rpc.body?.project === "reply") completedPreviewId = rpc.request_id;
    if (++count === 3) dispatched.resolve();
  });

  const requestPreview = (project: string) => relay.request("/api/relay/v1/routing/preview?host_id=mac1", "phone", {
    method: "POST",
    body: JSON.stringify({ project, cwd: "/work", work_class: "complex" }),
  });
  const ordinary = relay.request("/api/relay/v1/routing/preferences?host_id=mac1");
  const completed = requestPreview("reply");
  const silent = requestPreview("silent");
  await dispatched.promise;

  t.mock.timers.tick(15_000);
  assert.equal((await ordinary).status, 504);
  t.mock.timers.tick(8_000);
  host.send(JSON.stringify({ type: "rpc_response", request_id: completedPreviewId, status: 200, body: { available: true } }));
  assert.deepEqual(await (await completed).json(), { available: true });
  t.mock.timers.tick(7_000);
  const expired = await silent;
  assert.equal(expired.status, 504);
  assert.match(await expired.text(), /timed out after 30000ms/);
});

it("reads model capabilities without forwarding private host diagnostics", async () => {
  const relay = await relayHarness();
  const host = relay.sockets[0]!;
  host.addEventListener("message", event => {
    const rpc = JSON.parse(String(event.data));
    if (rpc.type !== "rpc_request") return;
    assert.equal(rpc.path, "/v2/meta");
    host.send(JSON.stringify({
      type: "rpc_response", request_id: rpc.request_id, status: 200,
      body: {
        host: "mac1", version: "0.7.12",
        features: [{ name: "dispatch-model-selection", diagnostics: "private" }],
        routingScopedFallback: "local diagnostic", private_host_field: "private",
      },
    }));
  });
  const response = await relay.request("/api/relay/v2/meta?host_id=mac1");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    host: "mac1", version: "0.7.12", features: [{ name: "dispatch-model-selection", levels: [] }],
  });
});

it("keeps failed and malformed host diagnostics off the paired capability route", async () => {
  const relay = await relayHarness();
  const host = relay.sockets[0]!;
  let status = 500;
  let body: unknown = { error: "private host diagnostics", another: "private" };
  host.addEventListener("message", event => {
    const rpc = JSON.parse(String(event.data));
    if (rpc.type === "rpc_request") host.send(JSON.stringify({
      type: "rpc_response", request_id: rpc.request_id, status, body,
    }));
  });
  for (const reply of [[500, body, 500], [404, body, 404], [200, null, 502], [200, "malformed", 502]] as const) {
    [status, body] = [reply[0], reply[1]];
    const response = await relay.request("/api/relay/v2/meta?host_id=mac1");
    assert.equal(response.status, reply[2]);
    assert.doesNotMatch(await response.text(), /private|malformed/);
  }
});

for (const capture of [undefined, { kind: "text", data: "YWJj" }]) {
  it("forwards one model selection " + (capture ? "with a file" : "without a file") + " only to the named host", async t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const relay = await relayHarness();
    const body = { ...(capture ? { capture } : {}), host_id: "mac1", prompt: "    code\n", route: { choice: "sonnet", ultra: true } };
    const [first, second] = relay.sockets;
    const seen = Promise.withResolvers<void>();
    const received: Array<{ request_id: string; method: string; path: string; body: unknown }> = [];
    let sentToOther = false;
    second!.addEventListener("message", event => {
      if (JSON.parse(String(event.data)).type === "rpc_request") sentToOther = true;
    });
    first!.addEventListener("message", event => {
      const rpc = JSON.parse(String(event.data));
      if (rpc.type === "rpc_request") {
        received.push(rpc);
        seen.resolve();
      }
    });
    const pending = relay.request("/api/relay/v2/dispatch?host_id=mac1", "phone", {
      method: "POST", body: JSON.stringify(body),
    });
    await seen.promise;
    const rpc = received[0]!;
    assert.equal(rpc.method, "POST");
    assert.equal(rpc.path, "/v2/dispatch");
    assert.deepEqual(rpc.body, body);
    t.mock.timers.tick(16_000);
    const refusal = { error: "This host cannot start Ultra." };
    first!.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 422, body: refusal }));
    const response = await pending;
    assert.equal(response.status, 422);
    assert.deepEqual(await response.json(), refusal);
    assert.equal(received.length, 1);
    assert.equal(sentToOther, false);
  });
}

// spec[ref library.capture.prompt-links+2]
it("carries the composer signal only for a live device and a specific Mac", async () => {
  const h = await relayHarness({ __rpcTimeoutMs: 2000 });
  const sent: unknown[] = [];
  for (const [index, socket] of h.sockets.entries()) {
    socket.send(JSON.stringify({ type: "host_hello", accounts: [], projects: [], tasks: [] }));
    socket.addEventListener("message", event => {
      const rpc = JSON.parse(String(event.data));
      if (rpc.type !== "rpc_request") return;
      sent.push([index, rpc.path, rpc.body]);
      socket.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: {} }));
    });
  }
  await h.flush();
  const prompt = { host_id: "mac2", prompt: "Read https://example.org" };
  const model = { ...prompt, route: { choice: "auto", ultra: false } };
  const v1 = "/api/relay/v1/dispatch?prompt_author=person";
  const v2 = "/api/relay/v2/dispatch?host_id=mac2";
  const author = { "x-vapor-prompt-author": "person" };
  const send = (path: string, body: unknown, headers = {}, id = "phone") =>
    h.request(path, id, { method: "POST", headers, body: JSON.stringify(body) });
  assert.equal((await send(v1, prompt)).status, 200);
  assert.equal((await send(v2, model, author)).status, 200);
  assert.equal((await send(v2, model)).status, 200);
  const file = { ...model, capture: { kind: "text", data: "YWJj" } };
  assert.equal((await send(v2, file, author)).status, 200);
  assert.equal((await send(v1, { prompt: "No host" })).status, 400);
  assert.equal((await send(v1 + "&host_id=mac1", prompt)).status, 400);
  assert.equal((await send(v1 + "&prompt_author=person", prompt)).status, 400);
  assert.equal((await send(v1, { ...prompt, hostId: "mac1" })).status, 400);
  assert.equal((await send(v2, { ...model, host_id: "mac1" }, author)).status, 400);
  await h.store.insertDevice({ ...device("cli"), kind: "cli" });
  assert.equal((await send(v2, model, author, "cli")).status, 403);
  await h.store.revokeDevice("phone", "user", 101);
  assert.equal((await send(v2, model, author)).status, 403);
  assert.deepEqual(sent, [
    [1, "/v1/dispatch?prompt_author=person", prompt], [1, "/v2/dispatch?prompt_author=person", model],
    [1, "/v2/dispatch", model], [1, "/v2/dispatch", file],
  ]);
});

it("requires a current host version before forwarding a pool replacement", async () => {
  const relay = await relayHarness();
  const host = relay.sockets[0]!;
  const requests: unknown[] = [];
  host.addEventListener("message", event => {
    const frame = JSON.parse(String(event.data));
    if (frame.type === "rpc_request") requests.push(frame);
  });
  const change = { host: "mac1", pool_id: "guide", request_id: "replace-weights", expected_revision: 2, daily_microfuel: 20, weights: { config_dir: 1 } };
  for (const version of ["0.7.1", "0.7.2-rc.1", "invalid", undefined]) {
    host.send(JSON.stringify({ type: "host_hello", version: "0.7.2" }));
    host.send(JSON.stringify({ type: "host_hello", version }));
    await relay.flush();
    const refused = await relay.request("/api/relay/v1/fuel-pools/commands?host_id=mac1", "phone", {
      method: "POST", body: JSON.stringify(change),
    });
    assert.equal(refused.status, 409);
    assert.deepEqual(await refused.json(), {
      error: {
        code: "HOST_UPDATE_REQUIRED",
        message: "Choose a host that supports remote fuel pools.",
      },
    });
  }
  assert.deepEqual(requests, []);
});

it("atomically redeems approved device codes under duplicate polls and rolls back failed inserts", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    db.exec("INSERT INTO users VALUES ('user', 'person@example.test', 1, 1)");
    const store = createD1BillingStore(d1);
    const code = { deviceCodeHash: "code", userCode: "ABCD-EFGH", deviceName: "Phone", deviceKind: "ios", hostId: null, accountId: "user", status: "approved" as const, createdAtMs: 1, expiresAtMs: 1000 };
    await store.insertDeviceAuthCode(code);
    db.exec("CREATE TRIGGER reject_device BEFORE INSERT ON devices BEGIN SELECT RAISE(ABORT, 'injected storage fault'); END");
    await assert.rejects(store.redeemDeviceAuthCode("code", "dev-fail", "tok-fail", 100));
    assert.equal((await store.getDeviceAuthCodeByHash("code"))?.status, "approved");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM devices").get()!.n, 0);
    db.exec("DROP TRIGGER reject_device");
    const outcomes = await Promise.all([store.redeemDeviceAuthCode("code", "dev-a", "tok-a", 100), store.redeemDeviceAuthCode("code", "dev-b", "tok-b", 100)]);
    assert.equal(outcomes.filter((x) => x.ok).length, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM devices").get()!.n, 1);
    await store.insertDeviceAuthCode({ ...code, deviceCodeHash: "expiry", userCode: "JKLM-NPQR" });
    assert.deepEqual(await store.redeemDeviceAuthCode("expiry", "expired", "tok-expired", 1000), { ok: false, reason: "EXPIRED" });
  } finally { db.close(); }
});

it("rebinds a push token atomically across users and cannot steal it with a foreign device id", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    db.exec("INSERT INTO users VALUES ('user', 'one@example.test', 1, 1), ('other', 'two@example.test', 1, 1)");
    const store = createD1BillingStore(d1);
    await store.insertDevice(device("old")); await store.insertDevice(device("new", "other"));
    const token = "a".repeat(64);
    assert.equal(await store.updateDevicePushToken("old", "user", token, "production", 100), true);
    assert.equal(await store.updateDevicePushToken("new", "other", token, "production", 101), true);
    assert.equal((await store.listPushDevicesByAccount("user")).length, 0);
    assert.equal((await store.listPushDevicesByAccount("other")).length, 1);
    assert.equal(await store.updateDevicePushToken("old", "other", token, "production", 102), false);
    assert.equal((await store.listPushDevicesByAccount("other")).length, 1);
    await store.updateDevicePushToken("new", "other", "b".repeat(64), "production", 103);
    await store.clearDevicePushTokenIfMatch("new", token, "production");
    assert.equal((await store.getDeviceById("new"))!.apnsToken, "b".repeat(64), "late rejection of an old APNs token cannot erase a newly registered token");
    await store.revokeDevice("new", "other", 104);
    assert.equal((await store.listPushDevicesByAccount("other")).length, 0);
  } finally { db.close(); }
});

it("pins canonical flat events, bare arrays, RPC sender ownership and status handling", async () => {
  const h = await relayHarness(); const [host1, host2] = h.sockets;
  host1!.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "a", config_dir: "/private/auth", access_token: "secret" }], tasks: [{ id: "t", state: "working" }], projects: [{ id: "p", path: "/work/p" }] }));
  host2!.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "b" }], tasks: [] }));
  await h.flush();
  await h.request("/api/relay/v1/events", "phone", { headers: { upgrade: "websocket" } });
  const event = JSON.parse(h.sockets[2]!.peer!.sent[0]!);
  assert.equal(event.type, "snapshot"); assert.equal(event.snapshot, undefined); assert.equal(event.accounts.length, 2);
  assert.equal(JSON.stringify(event).includes("/private/auth"), false); assert.equal(JSON.stringify(event).includes("secret"), false);
  const hosts = await (await h.request("/api/relay/v1/hosts")).json() as Array<Record<string, unknown>>;
  assert.equal(hosts[0]!.name, "mac1"); assert.equal(hosts[0]!.active_tasks, 1);
  for (const path of ["tasks", "projects"]) assert.equal(Array.isArray(await (await h.request(`/api/relay/v1/${path}`)).json()), true);
  const health = await (await h.request("/api/relay/v1/health")).json() as Record<string, unknown>;
  assert.equal(health.status, "ok"); assert.equal(typeof health.version, "string");
  host1!.send(JSON.stringify({ type: "pool_event", event: { type: "task_updated", id: "t", state: "waiting", host_id: "spoof" } }));
  await h.flush();
  assert.equal((await (await h.request("/api/relay/v1/tasks")).json() as Array<Record<string, unknown>>)[0]!.state, "waiting");
  let rpc!: Record<string, unknown>, signal!: () => void;
  const seen = new Promise<void>((resolve) => { signal = resolve; });
  host1!.addEventListener("message", (ev) => { rpc = JSON.parse(String(ev.data)); signal(); });
  let resolved = false;
  const request = h.request("/api/relay/v1/tasks/t/focus", "phone", { method: "POST" }).then((r) => { resolved = true; return r; });
  await seen;
  host2!.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { forged: true } }));
  await h.flush(); assert.equal(resolved, false);
  host1!.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 204, body: { ignored: true } }));
  await h.flush(); assert.equal((await request).status, 204); assert.equal(await (await request).text(), "");
  assert.equal((await h.request("/api/relay/v1/tasks/missing/focus", "phone", { method: "POST" })).status, 503);
  assert.equal((await h.request("/api/relay/v1/health", "phone", { headers: { "x-vapor-account-id": "other" } })).status, 403);
});

it("revokes existing agent/client sockets and checks plan as well as subscription status", async () => {
  const h = await relayHarness();
  await h.request("/api/relay/v1/events", "phone", { headers: { upgrade: "websocket" } });
  await h.store.revokeDevice("phone", "user", 101);
  await h.relay.fetch(new Request("https://relay.internal/internal/revalidate", { method: "POST", headers: { "x-vapor-account-id": "user" } }));
  assert.equal(h.sockets[2]!.closed, true); assert.equal(h.sockets[0]!.closed, false);
  await h.store.upsertSubscription({ accountId: "user", plan: "free", status: "active", updatedAtMs: 102 });
  await h.relay.fetch(new Request("https://relay.internal/internal/revalidate", { method: "POST", headers: { "x-vapor-account-id": "user" } }));
  assert.equal(h.sockets[0]!.closed, true); assert.equal(h.sockets[1]!.closed, true);
});

it("serializes same-second Stripe reconciliation and retries old events against current truth", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    db.exec("INSERT INTO users VALUES ('user', 'one@example.test', 1, 1)");
    const store = createD1BillingStore(d1);
    await store.upsertSubscription({ accountId: "user", stripeCustomerId: "cus", updatedAtMs: 1 });
    let status = "active", calls = 0, release!: () => void, signal!: () => void;
    const started = new Promise<void>((r) => { signal = r; });
    const blocked = new Promise<void>((r) => { release = r; });
    const canonicalFetch: typeof fetch = async () => {
      const snapshot = { id: "sub", customer: "cus", status, items: { data: [{ price: { id: "price_pro" } }] } };
      if (++calls === 1) { signal(); await blocked; }
      return new Response(JSON.stringify(snapshot));
    };
    const relay = new UserPoolDO({}, { DB: d1, STRIPE_SECRET_KEY: "test", STRIPE_PRICE_ID: "price_pro", __fetchImpl: canonicalFetch });
    const reconcile = (id: string, type = "customer.subscription.updated") => relay.fetch(new Request("https://relay.internal/internal/reconcile", { method: "POST", headers: { "x-vapor-account-id": "user" }, body: JSON.stringify({ id, created: 1000, type, data: { object: { id: "sub", customer: "cus" } } }) }));
    const first = reconcile("evt_zzz"); await started;
    status = "canceled"; const second = reconcile("evt_aaa", "customer.subscription.deleted");
    release(); await Promise.all([first, second]);
    assert.equal((await store.getSubscriptionByAccountId("user"))!.status, "canceled");
    await reconcile("evt_zzz");
    assert.equal((await store.getSubscriptionByAccountId("user"))!.plan, "free");
    assert.equal(calls, 3);
    // Unrelated products and mismatched customer metadata do not admit entitlement.
    const unrelated: typeof fetch = async (input) => new Response(JSON.stringify(String(input).endsWith("/sub") ? { id: "sub", customer: "cus", status: "canceled", items: { data: [{ price: { id: "price_pro" } }] } } : { id: "other-sub", customer: "cus", status: "active", items: { data: [{ price: { id: "other-price" } }] } }));
    await handleStripeWebhookEvent({ id: "evt", created: 1000, type: "customer.subscription.updated", data: { object: { id: "other-sub", customer: "cus" } } }, store, 1000, { secretKey: "test", priceIds: { monthly: "price_pro", annual: null }, fetchImpl: unrelated });
    assert.equal((await store.getSubscriptionByAccountId("user"))!.plan, "free");
  } finally { db.close(); }
});

it("uses stable customer and checkout idempotency keys for duplicate requests", async () => {
  const keys: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => { keys.push(new Headers(init?.headers).get("idempotency-key") ?? ""); return new Response(JSON.stringify(String(input).endsWith("/customers") ? { id: "cus" } : { id: "cs", url: "https://checkout.stripe.com/session" })); };
  const store = createInMemoryBillingStore();
  await Promise.all([1, 2].map(() => ensureStripeCustomer({ secretKey: "test", store, accountId: "user", email: "one@example.test", nowMs: 1, fetchImpl })));
  assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
  keys.length = 0;
  await Promise.all([1, 2].map(() => createStripeCheckoutSession({ secretKey: "test", priceId: "price", customerId: "cus", accountId: "user", appOrigin: "https://vapor.town", fetchImpl })));
  assert.ok(keys[0]); assert.equal(keys[0], keys[1]);
});

it("keeps a replacement paid subscription active after delayed cancellation of its predecessor", async () => {
  const store = createInMemoryBillingStore();
  await store.upsertSubscription({ accountId: "user", stripeCustomerId: "cus", stripeSubscriptionId: "sub-new", status: "active", plan: "pro", updatedAtMs: 1 });
  const fetchImpl: typeof fetch = async (input) => new Response(JSON.stringify({ id: String(input).endsWith("sub-old") ? "sub-old" : "sub-new", customer: "cus", status: String(input).endsWith("sub-old") ? "canceled" : "active", items: { data: [{ price: { id: "price" } }] } }));
  await handleStripeWebhookEvent({ id: "evt-old", created: 100, type: "customer.subscription.deleted", data: { object: { id: "sub-old", customer: "cus" } } }, store, 100, { secretKey: "test", priceIds: { monthly: "price", annual: null }, fetchImpl });
  assert.equal((await store.getSubscriptionByAccountId("user"))?.stripeSubscriptionId, "sub-new");
  assert.equal((await store.getSubscriptionByAccountId("user"))?.plan, "pro");
});

it("persists checkout intent across uncertain responses, reuses open sessions, and recovers expired sessions", async () => {
  const store = createInMemoryBillingStore();
  await store.upsertSubscription({ accountId: "user", stripeCustomerId: "cus", updatedAtMs: 1 });
  const keys: string[] = []; let mode = "uncertain";
  const fetchImpl: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/checkout/sessions")) {
      keys.push(new Headers(init?.headers).get("idempotency-key")!);
      if (mode === "uncertain") { mode = "open"; throw new Error("response lost after Stripe accepted create"); }
      return new Response(JSON.stringify({ id: `cs-${keys.at(-1)}`, url: `https://checkout.stripe.com/${keys.at(-1)}` }));
    }
    return new Response(JSON.stringify({ customer: "cus", status: mode,
      metadata: { plan: "monthly", price_id: "price" }, url: "https://checkout.stripe.com/reused" }));
  };
  const opts = { secretKey: "test", priceIds: { monthly: "price", annual: null }, plan: "monthly" as const, accountId: "user", email: "one@example.test", appOrigin: "https://vapor.town", store, nowMs: 1000, fetchImpl };
  await assert.rejects(getOrCreateCheckout(opts));
  assert.equal((await store.getCheckoutAttempt("user"))?.sessionId, null);
  assert.equal((await getOrCreateCheckout(opts)).status, 200);
  assert.equal(keys[0], keys[1], "uncertain create must retry exactly the same key");
  assert.equal((await (await getOrCreateCheckout(opts)).json() as {url: string}).url, "https://checkout.stripe.com/reused");
  assert.equal(keys.length, 2, "open session must be reused");
  mode = "expired"; await getOrCreateCheckout(opts);
  assert.notEqual(keys[1], keys[2], "expired checkout must advance its persisted generation");
});

it("rechecks the owner of unqualified harness actions after the device lookup", async () => {
  const h = await relayHarness();
  const [first, second] = h.sockets as [MockWebSocket, MockWebSocket];
  const hello = JSON.stringify({ type: "host_hello", accounts: [{ id: "same" }] });
  first.send(hello);
  await h.flush();
  let sent = 0;
  for (const socket of h.sockets) {
    socket.addEventListener("message", (event) => {
      const rpc = JSON.parse(String(event.data));
      if (rpc.type !== "rpc_request") return;
      sent++;
      socket.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { ok: true } }));
    });
  }

  let resume!: () => void, signal!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; });
  const selected = new Promise<void>(resolve => { signal = resolve; });
  const getDevice = h.store.getDeviceById.bind(h.store);
  let lookups = 0;
  h.store.getDeviceById = async (id) => {
    // The first read checks all attached sockets. The second authorizes the selected Mac.
    if (id === "host1" && ++lookups === 2) {
      signal();
      await pending;
    }
    return getDevice(id);
  };
  const path = "/api/relay/v1/accounts/same/unhold";
  const sending = h.request(path, "phone", { method: "POST" });
  await selected;
  second.send(hello);
  await h.flush();
  resume();
  assert.equal((await sending).status, 503);
  assert.equal(sent, 0);
  assert.equal((await h.request(path + "?host_id=mac1", "phone", { method: "POST" })).status, 200);
  assert.equal(sent, 1);
});

it("preserves opaque paired host identifiers for harness actions", async () => {
  const h = await relayHarness();
  const id = "studio+1";
  await h.store.insertDevice(device("studio", "user", id));
  const options = { headers: { upgrade: "websocket", "x-vapor-host-id": id } };
  assert.equal((await h.request("/api/relay/agent/ws?hostId=studio%2B1", "studio", options)).status, 200);
  const studio = h.sockets[2]!;
  const received: string[] = [];
  studio.addEventListener("message", (event) => {
    const rpc = JSON.parse(String(event.data));
    if (rpc.type !== "rpc_request") return;
    received.push(rpc.path);
    studio.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { ok: true } }));
  });
  studio.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "same" }] }));
  await h.flush();
  const path = "/api/relay/v1/accounts/same/unhold";
  assert.equal((await h.request(path + "?host_id=studio%2B1", "phone", { method: "POST" })).status, 200);
  assert.equal((await h.request(path, "phone", { method: "POST", body: JSON.stringify({ hostId: id }) })).status, 200);
  assert.deepEqual(received, ["/v1/accounts/same/unhold", "/v1/accounts/same/unhold"]);
});

it("scopes harness actions to one exact host and never guesses after a malformed selection", async () => {
  const h = await relayHarness();
  const sent: { host: number; method: string; path: string; body: unknown }[] = [];
  for (const [index, socket] of h.sockets.entries()) {
    socket.addEventListener("message", (ev) => {
      const rpc = JSON.parse(String(ev.data));
      if (rpc.type !== "rpc_request") return;
      sent.push({ host: index, method: rpc.method, path: rpc.path, body: rpc.body });
      socket.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { ok: true } }));
    });
    socket.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "same" }, { id: "codex:" + index }] }));
  }
  await h.flush();

  const act = (target: string, method: string, body?: string) =>
    h.request("/api/relay/v1/accounts/" + target, "phone", { method, ...(body ? { body } : {}) });

  for (const [route, method] of [["", "DELETE"], ["/hold", "POST"], ["/unhold", "POST"], ["/claim-reset", "POST"]] as const) {
    const target = "codex%3A0" + route;
    for (const query of ["host_id=", "host_id=%20mac1", "hostId=mac1%20", "hostId=mac1&host_id=mac2",
      "host_id=mac1&host_id=mac1", "hostId=mac1&hostId=", "host_id=mac1%00", "host=mac2"]) {
      assert.equal((await act(target + "?" + query, method)).status, 400, route + "?" + query);
    }
    for (const body of ['{"host_id":null}', '{"hostId":5}', '{"hostId":" mac1"}', '{"host_id":""}',
      '{"hostId":"mac2","host_id":"mac1"}', '{"host_id":"mac1","host_id":"mac2"}', '{"host\\u0049d":"mac1","hostId":"mac1"}']) {
      assert.equal((await act(target, method, body)).status, 400, route + body);
    }
    assert.equal((await act(target + "?host_id=mac2", method, '{"hostId":"mac2"}')).status, 400);
    assert.equal((await act(target + "?host_id=mac2", method, '{"host_id":"mac1"}')).status, 400);
    assert.equal((await act(target + "?host_id=offline", method)).status, 503);
    assert.equal((await act("bad%ZZ" + route, method)).status, 400);
  }
  assert.equal((await act("same?host_id=mac1&force=true&force=false", "DELETE")).status, 400);
  assert.equal((await act("same?host_id=mac1&force=true", "DELETE", '{"force":false}')).status, 400);
  for (const rawTime of ["1e-500", "1700000000.00000000000000001", "-0"]) {
    assert.equal((await act("same/hold?host_id=mac1", "POST", '{"until_secs":' + rawTime + '}')).status, 400, rawTime);
  }
  for (const until_secs of [-1, 0.5, "later", Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal((await act("same/hold?host_id=mac1", "POST", JSON.stringify({ until_secs }))).status, 400);
  }
  assert.equal((await act("same/hold?host_id=mac1", "POST", "x".repeat(8193))).status, 413);
  assert.deepEqual(sent, []);

  const reason = 'Paused: "hostId": pending';
  assert.equal((await act("same/hold?hostId=mac2", "POST", JSON.stringify({ reason, until_secs: 1700000000 }))).status, 200);
  assert.equal((await act("same/unhold", "POST", '{"host_id":"mac1"}')).status, 200);
  assert.equal((await act("same/claim-reset?host_id=mac2&by=person", "POST")).status, 200);
  assert.equal((await act("codex%3A0", "DELETE")).status, 200);
  assert.equal((await act("same?force=true&host_id=mac2", "DELETE")).status, 200);
  assert.deepEqual(sent, [
    { host: 1, method: "POST", path: "/v1/accounts/same/hold", body: { reason, until_secs: 1700000000 } },
    { host: 0, method: "POST", path: "/v1/accounts/same/unhold", body: { host_id: "mac1" } },
    { host: 1, method: "POST", path: "/v1/accounts/same/claim-reset", body: null },
    { host: 0, method: "DELETE", path: "/v1/accounts/codex%3A0", body: null },
    { host: 1, method: "DELETE", path: "/v1/accounts/same?force=true", body: null },
  ]);
  await h.store.revokeDevice("host2", "user", 101);
  assert.equal((await act("same?host_id=mac2&force=true", "DELETE")).status, 503);
  assert.equal(sent.length, 5);
});

it("rejects ambiguous task/account/project ownership without sending a mutation to the first host", async () => {
  const h = await relayHarness();
  for (const socket of h.sockets) socket.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "same" }], tasks: [{ id: "same-task" }], projects: [{ name: "same-project" }] }));
  await h.flush();
  const before = h.sockets.map((socket) => socket.peer!.sent.length);
  for (const [path, method, body] of [["/api/relay/v1/accounts/same", "DELETE", null], ["/api/relay/v1/tasks/same-task/focus", "POST", null], ["/api/relay/v1/dispatch", "POST", JSON.stringify({ project: "same-project" })]]) {
    const response = await h.request(path!, "phone", { method: method!, ...(body ? { body } : {}) });
    assert.ok([409, 503].includes(response.status));
  }
  assert.deepEqual(h.sockets.map((socket) => socket.peer!.sent.length), before);
});

it("keeps RPC responses flowing while an APNs delivery remains pending", async () => {
  const { pem } = await generateTestApnsKeyPair();
  let started!: () => void, release!: () => void;
  const pushStarted = new Promise<void>((resolve) => { started = resolve; });
  const pushPending = new Promise<void>((resolve) => { release = resolve; });
  const h = await relayHarness({ APNS_KEY_P8: pem, APNS_KEY_ID: "KEY1234567", APNS_TEAM_ID: "TEAM123456", APNS_BUNDLE_ID: "town.vapor.ios",
    __fetchImpl: async () => { started(); await pushPending; return new Response(null, { status: 200 }); },
  });
  const host = h.sockets[0]!;
  await h.store.updateDevicePushToken("phone", "user", "a".repeat(64), "production", 100);
  host.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "a" }], tasks: [{ id: "task" }] }));
  await h.flush();
  host.addEventListener("message", (event) => {
    const rpc = JSON.parse(String(event.data));
    if (rpc.type === "rpc_request") host.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { focused: true } }));
  });
  try {
    host.send(JSON.stringify({ type: "pool_event", event: { type: "limit_hit", account_id: "a", provider: "claude" } }));
    await pushStarted;
    const response = await h.request("/api/relay/v1/tasks/task/focus", "phone", { method: "POST" });
    assert.equal(response.status, 200); assert.deepEqual(await response.json(), { focused: true });
  } finally { release(); await h.flush(); }
});
