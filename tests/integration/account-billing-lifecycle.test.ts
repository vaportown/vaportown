import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInMemoryUserBlobStore } from "@vaportown/adapters";
import type { D1ProvisionerPort } from "@vaportown/contracts";
import worker, { UserPoolDO, type WorkerEnv } from "../../apps/web/src/worker.ts";
import { computeStripeSignatureHmac, resetStripePriceCache } from "../../apps/web/src/server/stripe.ts";
import { createMockWebSocketPair, createSqliteD1Shim, type MockWebSocket } from "../support/relay-runtime.ts";

const ORIGIN = "https://vapor.town";
const MONTHLY = "price_monthly_test";
const ANNUAL = "price_annual_test";
const WEBHOOK_SECRET = "whsec_lifecycle_test";

interface Call { readonly url: string; readonly method: string; readonly body: string }

function harness(opts: { annual?: boolean; posthogPersonKey?: boolean } = {}) {
  resetStripePriceCache();
  const { db, d1 } = createSqliteD1Shim();
  let now = 1_800_000_000_000;
  const calls: Call[] = [];
  const posthog: Array<Record<string, unknown>> = [];
  const sessions = new Map<string, Record<string, unknown>>();
  const stripeSubs = new Map<string, Record<string, unknown>>();
  let failCancels = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url, method, body });
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (url === "https://us.i.posthog.com/batch/") { posthog.push(JSON.parse(body)); return json({ status: 1 }); }
    if (url.startsWith("https://us.posthog.com/api/projects/42/persons/?distinct_id=")) return json({ results: [{ id: "person-uuid" }] });
    if (url.startsWith("https://us.posthog.com/api/projects/42/persons/person-uuid/")) return new Response(null, { status: 204 });
    if (url.endsWith(`/v1/prices/${MONTHLY}`)) return json({ active: true, currency: "usd", unit_amount: 1000, recurring: { interval: "month", interval_count: 1 } });
    if (url.endsWith(`/v1/prices/${ANNUAL}`)) return json({ active: true, currency: "usd", unit_amount: 9600, recurring: { interval: "year", interval_count: 1 } });
    if (url.endsWith("/v1/customers")) return json({ id: "cus_life" });
    if (url.endsWith("/v1/checkout/sessions") && method === "POST") {
      const id = `cs_${sessions.size + 1}`;
      const params = new URLSearchParams(body);
      const session = { id, customer: "cus_life", status: "open", url: `https://checkout.stripe.com/${id}`, metadata: { plan: params.get("metadata[plan]") }, price: params.get("line_items[0][price]") };
      sessions.set(id, session);
      return json(session);
    }
    const expire = url.match(/\/v1\/checkout\/sessions\/(cs_\d+)\/expire$/);
    if (expire) { const s = { ...sessions.get(expire[1]!)!, status: "expired" }; sessions.set(expire[1]!, s); return json(s); }
    const getSession = url.match(/\/v1\/checkout\/sessions\/(cs_\d+)$/);
    if (getSession) return json(sessions.get(getSession[1]!));
    if (url.includes("/v1/subscriptions?customer=cus_life")) return json({ data: [...stripeSubs.values()] });
    const sub = url.match(/\/v1\/subscriptions\/(sub_\w+)$/);
    if (sub && method === "DELETE") {
      if (failCancels > 0) { failCancels--; return json({ error: { message: "Stripe unavailable" } }, 500); }
      stripeSubs.set(sub[1]!, { ...stripeSubs.get(sub[1]!)!, status: "canceled" });
      return json(stripeSubs.get(sub[1]!));
    }
    if (sub) return json(stripeSubs.get(sub[1]!) ?? {}, stripeSubs.has(sub[1]!) ? 200 : 404);
    return new Response("not found", { status: 404 });
  };
  const deprovisioned: string[] = [];
  const blobs = createInMemoryUserBlobStore();
  const provisioner: D1ProvisionerPort = {
    async provision() { throw new Error("not used"); },
    async deprovision(_accountId, databaseId) { deprovisioned.push(databaseId); },
  };
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil(p: Promise<unknown>) { pending.push(p); } };
  const sockets: MockWebSocket[] = [];
  const objects = new Map<string, UserPoolDO>();
  const env: WorkerEnv = {
    DB: d1, APP_ORIGIN: ORIGIN, EMAIL_FROM: "auth@vapor.town", AUTH_MODE: "dev",
    STRIPE_SECRET_KEY: "sk_test_life", STRIPE_PRICE_ID: MONTHLY, STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    ...(opts.annual === false ? {} : { STRIPE_PRICE_ID_ANNUAL: ANNUAL }),
    POSTHOG_TOKEN: "phc_test",
    ...(opts.posthogPersonKey ? { POSTHOG_PERSONAL_API_KEY: "phx_test", POSTHOG_PROJECT_ID: "42" } : {}),
    __fetchImpl: fetchImpl, __clock: { nowMs: () => now },
    USER_POOL_DO: {
      idFromName(name) { return name; },
      get(id) {
        const key = String(id);
        if (!objects.has(key)) objects.set(key, new UserPoolDO(ctx, {
          DB: d1, STRIPE_SECRET_KEY: "sk_test_life", STRIPE_PRICE_ID: MONTHLY,
          ...(opts.annual === false ? {} : { STRIPE_PRICE_ID_ANNUAL: ANNUAL }),
          APP_ORIGIN: ORIGIN, POSTHOG_TOKEN: "phc_test", __fetchImpl: fetchImpl, __nowMs: () => now,
          __blobStore: blobs, __d1Provisioner: provisioner,
          __createWebSocketPair() { const pair = createMockWebSocketPair(); sockets.push(pair[1]); return pair; },
          __createUpgradeResponse() { return new Response(null, { status: 200 }); },
        }));
        return objects.get(key)!;
      },
    },
  };
  const request = (path: string, init: RequestInit = {}) => worker.fetch(new Request(`${ORIGIN}${path}`, init), env, ctx);
  const signIn = async (email: string) => {
    const magic = await (await request("/api/auth/magic-link", { method: "POST", body: JSON.stringify({ email }) })).json() as { devPreview: { token: string } };
    const res = await request("/api/auth/verify", { method: "POST", body: JSON.stringify({ token: magic.devPreview.token }) });
    return { cookie: res.headers.get("set-cookie")!.split(";")[0]!, userId: ((await res.json()) as { user: { id: string } }).user.id };
  };
  const webhook = async (type: string, object: Record<string, unknown>) => {
    const raw = JSON.stringify({ id: `evt_${calls.length}`, created: Math.floor(now / 1000), type, data: { object } });
    const ts = Math.floor(now / 1000);
    return request("/api/billing/webhook", { method: "POST", headers: { "stripe-signature": `t=${ts},v1=${await computeStripeSignatureHmac(`${ts}.${raw}`, WEBHOOK_SECRET)}` }, body: raw });
  };
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const events = () => posthog.flatMap((b) => (b["batch"] as Array<Record<string, unknown>>));
  return {
    db, env, calls, sockets, stripeSubs, blobs, deprovisioned, request, signIn, webhook, flush, events,
    advance(ms: number) { now += ms; }, get now() { return now; },
    failNextCancels(n: number) { failCancels = n; },
  };
}

describe("annual plans, trials, server events and account deletion", () => {
  it("offers the annual plan only when its price is configured, and switches open checkouts between plans", async () => {
    const off = harness({ annual: false });
    try {
      const { cookie } = await off.signIn("monthly-only@example.test");
      const status = await (await off.request("/api/billing/status", { headers: { cookie } })).json() as { plans: Array<{ id: string }> };
      assert.deepEqual(status.plans.map((p) => p.id), ["monthly"]);
      const annual = await off.request("/api/billing/checkout", { method: "POST", headers: { cookie }, body: JSON.stringify({ plan: "annual" }) });
      assert.equal(annual.status, 400);
      assert.equal(((await annual.json()) as { error: { code: string } }).error.code, "PLAN_UNAVAILABLE");
    } finally { off.db.close(); }

    const t = harness();
    try {
      const { cookie } = await t.signIn("annual@example.test");
      const checkout = async (plan: string) => (await (await t.request("/api/billing/checkout", { method: "POST", headers: { cookie }, body: JSON.stringify({ plan }) })).json()) as { url: string };
      const annual = await checkout("annual");
      assert.equal(annual.url, "https://checkout.stripe.com/cs_1");
      const created = t.calls.filter((c) => c.url.endsWith("/v1/checkout/sessions") && c.method === "POST");
      assert.equal(new URLSearchParams(created[0]!.body).get("line_items[0][price]"), ANNUAL);
      assert.equal((await checkout("annual")).url, "https://checkout.stripe.com/cs_1", "same plan reuses the open session");
      const monthly = await checkout("monthly");
      assert.equal(monthly.url, "https://checkout.stripe.com/cs_2");
      assert.ok(t.calls.some((c) => c.url.endsWith("/v1/checkout/sessions/cs_1/expire")), "the annual session is expired first");
      const second = t.calls.filter((c) => c.url.endsWith("/v1/checkout/sessions") && c.method === "POST")[1]!;
      assert.equal(new URLSearchParams(second.body).get("line_items[0][price]"), MONTHLY);
    } finally { t.db.close(); }
  });

  it("starts one trial per account, recognizes annual subscriptions, and emits keyed server events without email", async () => {
    const t = harness();
    try {
      const { cookie, userId } = await t.signIn("trial@example.test");
      await t.request("/api/billing/checkout", { method: "POST", headers: { cookie }, body: JSON.stringify({ plan: "annual" }) });
      const trialEnd = Math.floor(t.now / 1000) + 30 * 86_400;
      t.stripeSubs.set("sub_trial", { id: "sub_trial", customer: "cus_life", status: "trialing", trial_start: Math.floor(t.now / 1000), trial_end: trialEnd, items: { data: [{ price: { id: ANNUAL } }] }, metadata: { account_id: userId } });
      assert.equal((await t.webhook("customer.subscription.created", { id: "sub_trial", customer: "cus_life" })).status, 200);
      const trialing = await (await t.request("/api/billing/status", { headers: { cookie } })).json() as Record<string, unknown>;
      assert.equal(trialing["active"], true);
      assert.equal(trialing["status"], "trialing");
      assert.equal(trialing["interval"], "year");
      assert.equal(trialing["trialEndsAtMs"], trialEnd * 1000);
      assert.equal(trialing["trialEligible"], false);

      t.stripeSubs.set("sub_trial", { ...t.stripeSubs.get("sub_trial")!, status: "canceled" });
      await t.webhook("customer.subscription.deleted", { id: "sub_trial", customer: "cus_life" });
      const canceled = await (await t.request("/api/billing/status", { headers: { cookie } })).json() as Record<string, unknown>;
      assert.equal(canceled["active"], false);
      assert.equal(canceled["trialEligible"], false, "a canceled trial is never offered again");

      t.advance(60 * 60 * 1000);
      await t.request("/api/billing/checkout", { method: "POST", headers: { cookie }, body: JSON.stringify({ plan: "monthly" }) });
      const last = t.calls.filter((c) => c.url.endsWith("/v1/checkout/sessions") && c.method === "POST").at(-1)!;
      assert.equal(new URLSearchParams(last.body).get("subscription_data[trial_period_days]"), null);

      await t.flush();
      const names = t.events().map((e) => e["event"]);
      for (const name of ["account_created", "auth_signed_in", "trial_started", "subscription_canceled"]) assert.ok(names.includes(name), name);
      for (const e of t.events()) {
        assert.equal(e["distinct_id"], userId);
        assert.ok(!JSON.stringify(e).includes("@"), "no email in analytics");
        assert.equal((e["properties"] as Record<string, unknown>)["$geoip_disable"], true);
      }
      assert.deepEqual(t.events().find((e) => e["event"] === "trial_started")!["properties"], { interval: "year", source: "server", schema_v: 1, $geoip_disable: true, $lib: "vaportown-server" });
    } finally { t.db.close(); }
  });

  it("deletes an account completely, retries safely after a Stripe failure, and ignores late webhooks", async () => {
    const t = harness({ posthogPersonKey: true });
    try {
      const { cookie, userId } = await t.signIn("leaving@example.test");
      await t.request("/api/billing/checkout", { method: "POST", headers: { cookie } });
      t.stripeSubs.set("sub_live", { id: "sub_live", customer: "cus_life", status: "active", items: { data: [{ price: { id: MONTHLY } }] }, metadata: { account_id: userId } });
      await t.webhook("customer.subscription.created", { id: "sub_live", customer: "cus_life" });

      // Pair a device and open a relay socket with it.
      const start = await (await t.request("/api/device/start", { method: "POST", body: JSON.stringify({ deviceName: "Phone", kind: "ios" }) })).json() as { userCode: string; deviceCode: string };
      await t.request("/api/device/approve", { method: "POST", headers: { cookie }, body: JSON.stringify({ userCode: start.userCode }) });
      const paired = await (await t.request("/api/device/poll", { method: "POST", body: JSON.stringify({ deviceCode: start.deviceCode }) })).json() as { token: string };
      const bearer = { authorization: `Bearer ${paired.token}` };
      assert.equal((await t.request("/api/relay/v1/events", { headers: { ...bearer, upgrade: "websocket" } })).status, 200);
      const socket = t.sockets.at(-1)!;
      assert.equal(socket.closed, false);

      // Per-account sync data exists.
      t.db.prepare("INSERT INTO user_sync_databases (account_id, database_id) VALUES (?, 'tenant-db-1')").run(userId);
      await t.blobs.put(userId, "a".repeat(64), new Uint8Array([1]), "text/plain");
      await t.blobs.put("someone-else", "b".repeat(64), new Uint8Array([2]), "text/plain");

      const wrong = await t.request("/api/account", { method: "DELETE", headers: bearer, body: JSON.stringify({ confirm: "other@example.test" }) });
      assert.equal(wrong.status, 400);

      t.failNextCancels(1);
      const failed = await t.request("/api/account", { method: "DELETE", headers: bearer, body: JSON.stringify({ confirm: "Leaving@Example.test" }) });
      assert.equal(failed.status, 503);
      assert.equal(((await failed.json()) as { error: { step: string } }).error.step, "billing");
      assert.ok(t.db.prepare("SELECT 1 FROM users WHERE id = ?").get(userId), "nothing is deleted while billing can still charge");
      assert.equal(socket.closed, false);

      const deleted = await t.request("/api/account", { method: "DELETE", headers: bearer, body: JSON.stringify({ confirm: "leaving@example.test" }) });
      assert.equal(deleted.status, 200);
      assert.deepEqual(await deleted.json(), { ok: true });
      assert.match(deleted.headers.get("set-cookie") ?? "", /Max-Age=0/);
      assert.equal(t.stripeSubs.get("sub_live")!["status"], "canceled");
      assert.equal(socket.closed, true);
      assert.deepEqual(t.deprovisioned, ["tenant-db-1"]);
      assert.equal(await t.blobs.head(userId, "a".repeat(64)), null);
      assert.ok(await t.blobs.head("someone-else", "b".repeat(64)));
      for (const table of ["users", "sessions", "subscriptions", "devices", "device_auth_codes", "checkout_attempts", "user_sync_databases"]) {
        const column = table === "users" ? "id" : "account_id";
        assert.equal(t.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).get(userId)!["n"], 0, table);
      }
      assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM magic_links WHERE email = ?").get("leaving@example.test")!["n"], 0);

      // Old credentials stop working; a retry cannot authenticate any more.
      assert.equal((await t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: "leaving@example.test" }) })).status, 401);
      assert.equal((await t.request("/api/relay/v1/health", { headers: bearer })).status, 401);

      // A late Stripe webhook never re-creates billing rows for the deleted account.
      const late = await t.webhook("customer.subscription.updated", { id: "sub_live", customer: "cus_life" });
      assert.equal(late.status, 200);
      assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM subscriptions").get()!["n"], 0);

      await t.flush();
      assert.ok(t.calls.some((c) => c.method === "DELETE" && c.url.startsWith("https://us.posthog.com/api/projects/42/persons/person-uuid/")));
      const deletion = t.events().find((e) => e["event"] === "account_deleted")!;
      assert.equal(deletion["distinct_id"], userId);
      assert.equal((deletion["properties"] as Record<string, unknown>)["$process_person_profile"], false);
      const personDelete = t.calls.findIndex((c) => c.method === "DELETE" && c.url.includes("/persons/person-uuid/"));
      const deletedEvent = t.calls.findIndex((c) => c.url === "https://us.i.posthog.com/batch/" && c.body.includes("account_deleted"));
      assert.ok(personDelete < deletedEvent, "the person is deleted before the deletion event is recorded");
    } finally { t.db.close(); }
  });

  it("sends no analytics without a PostHog token and skips person deletion without an API key", async () => {
    const t = harness();
    try {
      const envNoToken = { ...t.env, POSTHOG_TOKEN: "" };
      const ctxPending: Promise<unknown>[] = [];
      const res = await worker.fetch(new Request(`${ORIGIN}/api/auth/magic-link`, { method: "POST", body: JSON.stringify({ email: "quiet@example.test" }) }), envNoToken, { waitUntil: (p) => ctxPending.push(p) });
      const magic = await res.json() as { devPreview: { token: string } };
      await worker.fetch(new Request(`${ORIGIN}/api/auth/verify`, { method: "POST", body: JSON.stringify({ token: magic.devPreview.token }) }), envNoToken, { waitUntil: (p) => ctxPending.push(p) });
      await Promise.all(ctxPending);
      assert.equal(t.calls.filter((c) => c.url.includes("posthog")).length, 0);
      const killSwitch = { ...t.env, TELEMETRY_ENABLED: "false" };
      const magic2 = await (await worker.fetch(new Request(`${ORIGIN}/api/auth/magic-link`, { method: "POST", body: JSON.stringify({ email: "quiet2@example.test" }) }), killSwitch)).json() as { devPreview: { token: string } };
      await worker.fetch(new Request(`${ORIGIN}/api/auth/verify`, { method: "POST", body: JSON.stringify({ token: magic2.devPreview.token }) }), killSwitch, { waitUntil: (p) => ctxPending.push(p) });
      await Promise.all(ctxPending);
      assert.equal(t.calls.filter((c) => c.url.includes("posthog")).length, 0);
    } finally { t.db.close(); }
  });
});
