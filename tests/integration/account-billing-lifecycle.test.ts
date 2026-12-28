// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { createD1BillingStore } from "../../apps/web/src/server/billing-store.ts";
import { ROUTE_SCHEMA } from "../../packages/adapters/src/tenant-move.ts";
import type { SyncStorage } from "../../apps/web/src/server/sync-maintenance.ts";
import { createInMemoryUserBlobStore } from "@vaportown/adapters";
import type { D1ProvisionerPort, MagicLinkIntent } from "@vaportown/contracts";
import { ENTERPRISE_RESEND_DELAY_MS } from "@vaportown/domain";
import worker, { UserPoolDO, type WorkerEnv } from "../../apps/web/src/worker.ts";
import { computeStripeSignatureHmac } from "../../apps/web/src/server/stripe.ts";
import { createMockWebSocketPair, createSqliteD1Shim, type MockWebSocket } from "../support/relay-runtime.ts";

const ORIGIN = "https://vapor.town";
const MONTHLY = "price_monthly_test";
const ANNUAL = "price_annual_test";
const WEBHOOK_SECRET = "whsec_lifecycle_test";

interface Call { readonly url: string; readonly method: string; readonly body: string }

const CALENDAR = new URL("https://calendar.app.google/syntheticOnly");

function assertNoBookingLink(payload: unknown) {
  const serialized = JSON.stringify(payload);
  // Catch the fixture's booking ID even in encoded Stripe form fields or nested links.
  assert.doesNotMatch(serialized, /syntheticOnly/);
  for (const [href] of serialized.matchAll(/https?:\/\/[^"<>\s\\]+/gu)) {
    assert.notEqual(new URL(href).hostname, CALENDAR.hostname);
  }
}

interface Mail {
  from: string | { name: string; email: string };
  to: string;
  subject: string;
  text: string;
  html: string;
}

function harness(opts: { annual?: boolean; posthogPersonKey?: boolean; enterprise?: boolean; storage?: SyncStorage } = {}) {
  const { db, d1 } = createSqliteD1Shim();
  let now = 1_800_000_000_000;
  const calls: Call[] = [];
  const posthog: Array<Record<string, unknown>> = [];
  const sessions = new Map<string, Record<string, unknown>>();
  const stripeSubs = new Map<string, Record<string, unknown>>();
  let failCancels = 0;
  /** While set, Stripe subscription cancellations wait for it (to stage races). */
  let cancelGate: Promise<void> | null = null;
  /** Session ids that complete (start a subscription) when someone tries to expire them. */
  const completeOnExpire = new Set<string>();
  let nameLookup: string | null = null;
  let nameLookupFails = false;
  /** The account's own Stripe customer, as Stripe holds it. */
  let customer: Record<string, unknown> | null = null;
  /** Paid invoices by id, and the refunds issued against them. */
  const invoices = new Map<string, Record<string, unknown>>();
  const refunds: Array<Record<string, string>> = [];
  let failRefunds = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url, method, body });
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
    if (url === "https://us.i.posthog.com/batch/") { posthog.push(JSON.parse(body)); return json({ status: 1 }); }
    if (url.startsWith("https://us.posthog.com/api/projects/42/persons/?distinct_id=")) return json({ results: [{ id: "person-uuid" }] });
    if (url.startsWith("https://us.posthog.com/api/projects/42/persons/person-uuid/")) return new Response(null, { status: 204 });
    if (url.endsWith("/v1/customers/cus_life")) {
      if (!customer) return json({ error: { message: "No such customer" } }, 404);
      if (method === "POST") {
        const metadata = { ...(customer["metadata"] as Record<string, string>) };
        for (const [k, v] of new URLSearchParams(body)) {
          const m = k.match(/^metadata\[(\w+)\]$/);
          if (m && v === "") delete metadata[m[1]!]; // Stripe removes a key set to ""
          else if (m) metadata[m[1]!] = v;
        }
        customer = { ...customer, metadata };
      }
      return json(customer);
    }
    const invoice = url.match(/\/v1\/invoices\/(in_\w+)$/);
    if (invoice) return invoices.has(invoice[1]!) ? json(invoices.get(invoice[1]!)) : json({ error: { message: "No such invoice" } }, 404);
    const invoicePayments = url.match(/\/v1\/invoice_payments\?invoice=(in_\w+)/);
    if (invoicePayments) {
      // Basil-shaped invoices carry their payment here; legacy ones have none.
      const inv = invoices.get(invoicePayments[1]!);
      const payment = inv?.["basilPayment"];
      return json({ data: payment ? [{ id: `inpay_${invoicePayments[1]}`, status: "paid", payment }] : [] });
    }
    if (url.endsWith("/v1/refunds") && method === "POST") {
      if (failRefunds > 0) { failRefunds--; return json({ error: { message: "Stripe unavailable" } }, 500); }
      refunds.push(Object.fromEntries(new URLSearchParams(body)));
      return json({ id: `re_${refunds.length}`, status: "succeeded" });
    }
    const expire = url.match(/\/v1\/checkout\/sessions\/(cs_\d+)\/expire$/);
    if (expire) {
      if (completeOnExpire.has(expire[1]!)) {
        // Stripe completed the session first: the expire call fails and a subscription exists.
        const done = { ...sessions.get(expire[1]!)!, status: "complete", subscription: "sub_late" };
        sessions.set(expire[1]!, done);
        stripeSubs.set("sub_late", { id: "sub_late", customer: "cus_life", status: "active", latest_invoice: "in_late", items: { data: [{ price: { id: MONTHLY } }] }, metadata: { account_id: String(done["accountId"] ?? "") } });
        invoices.set("in_late", { id: "in_late", status: "paid", amount_paid: 1000, payment_intent: "pi_late" });
        return json({ error: { message: "This Checkout Session is already complete." } }, 400);
      }
      const s = { ...sessions.get(expire[1]!)!, status: "expired" }; sessions.set(expire[1]!, s); return json(s);
    }
    const getSession = url.match(/\/v1\/checkout\/sessions\/(cs_\d+)$/);
    if (getSession) return json(sessions.get(getSession[1]!));
    if (url.includes("/v1/subscriptions?customer=cus_life")) return json({ data: [...stripeSubs.values()] });
    const sub = url.match(/\/v1\/subscriptions\/(sub_\w+)$/);
    if (sub && method === "DELETE") {
      if (cancelGate) await cancelGate;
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
    async confirmDatabaseAbsent(_accountId, databaseId) { return deprovisioned.includes(databaseId); },
    async findDatabaseId() { if (nameLookupFails) throw new Error("Failed to look up tenant database (500)."); return nameLookup; },
  };
  const pending: Promise<unknown>[] = [];
  const ctx = { ...(opts.storage ? {storage:opts.storage} : {}), waitUntil(p: Promise<unknown>) { pending.push(p); } };
  const sockets: MockWebSocket[] = [];
  const objects = new Map<string, UserPoolDO>();
  const emails: Mail[] = [];
  let failBooking = false;
  const booking = opts.enterprise ? {
    ENTERPRISE_BOOKING_URL: CALENDAR.href,
    EMAIL_FROM: "auth@vapor.town",
    SEND_EMAIL: { async send(input: unknown) {
      const message = input as Mail;
      emails.push(message);
      if (failBooking && typeof message.from === "object") throw new Error(`Provider failed to deliver ${CALENDAR}`);
    } },
  } : {};
  const env: WorkerEnv = {
    DB: d1, APP_ORIGIN: ORIGIN, EMAIL_FROM: "auth@vapor.town", AUTH_MODE: "dev", ...booking,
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
          DB: d1, STRIPE_SECRET_KEY: "sk_test_life", STRIPE_PRICE_ID: MONTHLY, ...booking,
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
  // Browser-like requests: same-origin JSON, as the pages send them.
  const request = (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if ((init.method ?? "GET") !== "GET") {
      if (!headers.has("origin")) headers.set("origin", ORIGIN);
      if (!headers.has("content-type")) headers.set("content-type", "application/json");
    }
    return worker.fetch(new Request(`${ORIGIN}${path}`, { ...init, headers }), env, ctx);
  };
  const signIn = async (email: string, intent?: MagicLinkIntent) => {
    const magic = await (await request("/api/auth/magic-link", { method: "POST", body: JSON.stringify({ email, intent }) })).json() as { devPreview: { token: string } };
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
  // Model a checkout that was already open when the sale ended.
  const seedLegacy = async (accountId: string) => {
    const store = createD1BillingStore(d1);
    customer = { id: "cus_life", metadata: { account_id: accountId } };
    await store.upsertSubscription({ accountId, stripeCustomerId: "cus_life", updatedAtMs: now });
    sessions.set("cs_1", { id: "cs_1", customer: "cus_life", status: "open", accountId });
    await store.saveCheckoutAttempt({ accountId, generation: 1, sessionId: "cs_1", url: null });
  };
  const checkout = async (cookie: string, plan: "monthly" | "annual" = "monthly", priceId = plan === "annual" ? ANNUAL : MONTHLY) => {
    const { user } = await (await request("/api/auth/session", { headers: { cookie } })).json() as { user: { id: string; email: string } };
    return env.USER_POOL_DO!.get(env.USER_POOL_DO!.idFromName(user.id)).fetch(new Request("https://relay.internal/internal/checkout", {
      method: "POST", headers: { "content-type": "application/json", "x-vapor-account-id": user.id, "x-vapor-app-origin": ORIGIN },
      body: JSON.stringify({ email: user.email, plan, priceId }),
    }));
  };
  return {
    db, env, calls, sockets, stripeSubs, blobs, deprovisioned, request, signIn, checkout, seedLegacy, webhook, flush, events,
    emails,
    bookings: () => emails.filter((mail) => typeof mail.from === "object"),
    failBookingEmail(value: boolean) { failBooking = value; },
    advance(ms: number) { now += ms; }, get now() { return now; },
    failNextCancels(n: number) { failCancels = n; },
    get customer() { return customer; },
    invoices,
    refunds,
    failNextRefunds(n: number) { failRefunds = n; },
    sessions,
    completeOnExpire,
    objects,
    holdCancels() { let release!: () => void; cancelGate = new Promise<void>((r) => { release = r; }); return () => { cancelGate = null; release(); }; },
    setNameLookup(id: string | null) { nameLookup = id; },
    failNameLookup() { nameLookupFails = true; },
  };
}

describe("Legacy payments and account deletion", () => {
  // spec[verify identity.delete.effects]
  it("erases both copies, pending work, and only this account's objects during an interrupted switch", async ctx => {
    const local = new DatabaseSync(":memory:");
    let pending=true;
    let attempts=0;
    const storage = {
      sql: {exec(sql:string,...args:(string|number)[]) {
        const rows=local.prepare(sql).all(...args);
        return {toArray:()=>rows};
      }},
      transactionSync<T>(run:()=>T) {return run();},
      async getAlarm() { return pending ? 100 : null; },
      async setAlarm() { pending = true; },
      async deleteAlarm(){pending=false;},
      async deleteAll(){
        const tables=local.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
        for(const row of tables) local.exec('DROP TABLE "' + String(row.name).replaceAll('"','""') + '"');
        if (++attempts === 1) throw new Error("lost local deletion response");
      },
    };
    const t=harness({storage});
    ctx.after(()=>{local.close();t.db.close();});
    const email="deleting-copy@example.test";
    const {cookie,userId}=await t.signIn(email);
    const id="11111111-2222-4333-8444-555555555555";
    const generation="11111111-2222-4333-8444-666666666666";
    t.db.prepare("INSERT INTO user_sync_databases(account_id,database_id) VALUES (?,?)")
      .run(userId,"sql1:paused:"+id+":"+generation);
    local.exec(ROUTE_SCHEMA);
    local.prepare("INSERT INTO _vapor_route(slot,account_id,database_id,generation,phase) VALUES(1,?,?,?,'staging')")
      .run(userId,id,generation);
    local.exec("CREATE TABLE _vapor_copy(c TEXT); INSERT INTO _vapor_copy VALUES('partial');");
    const key="a".repeat(64)+"/generation";
    await t.blobs.put(userId,key,new Uint8Array([1]),"text/plain");
    await t.blobs.put("other",key,new Uint8Array([2]),"text/plain");
    const erase = () => t.request("/api/account",{method:"DELETE",headers:{cookie},body:JSON.stringify({confirm:email})});
    // A name lookup can be empty before the first deletion or after a lost
    // reply. Keep both copies and the route until absence by UUID is proven.
    assert.equal((await erase()).ok, false);
    assert.equal(pending, true);
    assert.equal(local.prepare("SELECT count(*) n FROM _vapor_copy").get()!.n, 1);
    assert.deepEqual((await t.blobs.get(userId,key))?.bytes,new Uint8Array([1]));
    assert.deepEqual(t.deprovisioned, []);
    assert.ok(t.db.prepare("SELECT account_id FROM user_sync_databases WHERE account_id=?").get(userId));
    t.setNameLookup(id);
    assert.equal((await erase()).ok, false);
    assert.deepEqual(t.deprovisioned, [id]);
    t.setNameLookup(null);
    const deleted=await erase();
    assert.equal(deleted.status,200);
    assert.equal(pending,false);
    assert.equal(local.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get()!.n,0);
    assert.deepEqual(t.deprovisioned,[id]);
    assert.equal(await t.blobs.get(userId,key),null);
    assert.deepEqual((await t.blobs.get("other",key))?.bytes,new Uint8Array([2]));
    assert.equal(t.db.prepare("SELECT account_id FROM user_sync_databases WHERE account_id=?").get(userId),undefined);
  });

  // spec[verify identity.delete.effects]
  it("stops deletion when a linked subscription has an unknown price until Stripe confirms it ended", async ctx => {
    const t = harness();
    ctx.after(() => t.db.close());
    const email = "linked-price@example.test";
    const { cookie, userId } = await t.signIn(email);
    await t.seedLegacy(userId);
    const sub = { id: "sub_linked", customer: "cus_life", status: "active", metadata: { account_id: userId } };
    const update = async (price: string) => {
      t.stripeSubs.set(sub.id, { ...sub, items: { data: [{ price: { id: price } }] } });
      assert.equal((await t.webhook("customer.subscription.updated", sub)).status, 200);
    };
    await update(MONTHLY);
    await update("price_unknown");
    const erase = () => t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: email }) });
    const failure = await erase();
    assert.equal(failure.status, 503);
    assert.equal((await failure.json() as { error: { step: string } }).error.step, "billing");
    assert.equal(t.db.prepare("SELECT plan FROM subscriptions WHERE account_id=?").get(userId)?.["plan"], "free");
    assert.equal((t.customer!["metadata"] as Record<string, string>)["vapor_deleted_at"], undefined);
    t.stripeSubs.get(sub.id)!["status"] = "canceled";
    assert.equal((await erase()).status, 200);
    assert.equal(t.calls.some(call => call.method === "DELETE" && call.url.endsWith("/subscriptions/sub_linked")), false);
  });

  // spec[verify identity.delete.effects]
  it("keeps an account when its completed checkout has no confirmed end and an unrecognized price", async ctx => {
    const t = harness();
    ctx.after(() => t.db.close());
    const email = "completed-price@example.test";
    const { cookie, userId } = await t.signIn(email);
    await t.seedLegacy(userId);
    const sub = { id: "sub_unknown", customer: "cus_life", status: "active", metadata: { account_id: userId },
      items: { data: [{ price: { id: "price_unknown" } }] } };
    const session = Object.assign(t.sessions.get("cs_1")!, { status: "complete", subscription: sub.id });
    t.stripeSubs.set(sub.id, sub);
    assert.equal((await t.webhook("checkout.session.completed", session)).status, 200);
    assert.equal(t.db.prepare("SELECT stripe_subscription_id FROM subscriptions WHERE account_id=?").get(userId)?.["stripe_subscription_id"], null);
    const erase = () => t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: email }) });
    assert.equal((await erase()).status, 503);
    t.stripeSubs.delete(sub.id);
    assert.equal((await erase()).status, 503, "the list must account for the completed checkout");
    t.stripeSubs.set(sub.id, { ...sub, status: "canceled" });
    assert.equal((await erase()).status, 200);
    assert.equal(t.calls.some(call => call.method === "DELETE" && call.url.endsWith("/subscriptions/sub_unknown")), false);
  });

  it("deletes an account completely, retries safely after a Stripe failure, and ignores late webhooks", async () => {
    const t = harness({ posthogPersonKey: true });
    try {
      const { cookie, userId } = await t.signIn("leaving@example.test");
      await t.seedLegacy(userId);
      t.stripeSubs.set("sub_live", { id: "sub_live", customer: "cus_life", status: "active", items: { data: [{ price: { id: MONTHLY } }] }, metadata: { account_id: userId } });
      await t.webhook("customer.subscription.created", { id: "sub_live", customer: "cus_life" });
      // Another product sold from the same Stripe account.
      t.stripeSubs.set("sub_side", { id: "sub_side", customer: "cus_life", status: "active", items: { data: [{ price: { id: "price_other_product" } }] } });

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
      const failedBody = (await failed.json()) as { error: { step: string; message: string } };
      assert.equal(failedBody.error.step, "billing");
      assert.match(failedBody.error.message, /stopped before anything else was removed/);
      assert.equal((t.customer!["metadata"] as Record<string, string>)["vapor_deleted_at"], undefined, "a stopped deletion leaves no mark");
      assert.ok(t.db.prepare("SELECT 1 FROM users WHERE id = ?").get(userId), "nothing is deleted while billing can still charge");
      assert.equal(socket.closed, false);

      const deleted = await t.request("/api/account", { method: "DELETE", headers: bearer, body: JSON.stringify({ confirm: "leaving@example.test" }) });
      assert.equal(deleted.status, 200);
      assert.deepEqual(await deleted.json(), { ok: true });
      assert.match(deleted.headers.get("set-cookie") ?? "", /Max-Age=0/);
      assert.equal(t.stripeSubs.get("sub_live")!["status"], "canceled");
      // The open Checkout was closed before any subscription was canceled.
      const expireAt = t.calls.findIndex((c) => c.url.endsWith("/v1/checkout/sessions/cs_1/expire"));
      const cancelAt = t.calls.findIndex((c) => c.method === "DELETE" && c.url.endsWith("/v1/subscriptions/sub_live"));
      assert.ok(expireAt >= 0 && expireAt < cancelAt, "checkout expired before cancellation");
      // The customer carries the deletion mark before anything is canceled.
      const markAt = t.calls.findIndex((c) => c.method === "POST" && c.url.endsWith("/v1/customers/cus_life") && c.body.includes("vapor_deleted_at"));
      assert.ok(markAt >= 0 && markAt < expireAt, "customer marked first");
      assert.match(String((t.customer!["metadata"] as Record<string, string>)["vapor_deleted_at"]), /^\d+$/);
      assert.equal(t.stripeSubs.get("sub_side")!["status"], "active", "other products are not canceled");
      assert.equal(t.sessions.get("cs_1")!["status"], "expired");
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
      const res = await worker.fetch(new Request(`${ORIGIN}/api/auth/magic-link`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ email: "quiet@example.test" }) }), envNoToken, { waitUntil: (p) => ctxPending.push(p) });
      const magic = await res.json() as { devPreview: { token: string } };
      await worker.fetch(new Request(`${ORIGIN}/api/auth/verify`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ token: magic.devPreview.token }) }), envNoToken, { waitUntil: (p) => ctxPending.push(p) });
      await Promise.all(ctxPending);
      assert.equal(t.calls.filter((c) => c.url.includes("posthog")).length, 0);
      const killSwitch = { ...t.env, TELEMETRY_ENABLED: "false" };
      const magic2 = await (await worker.fetch(new Request(`${ORIGIN}/api/auth/magic-link`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ email: "quiet2@example.test" }) }), killSwitch)).json() as { devPreview: { token: string } };
      await worker.fetch(new Request(`${ORIGIN}/api/auth/verify`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ token: magic2.devPreview.token }) }), killSwitch, { waitUntil: (p) => ctxPending.push(p) });
      await Promise.all(ctxPending);
      assert.equal(t.calls.filter((c) => c.url.includes("posthog")).length, 0);
    } finally { t.db.close(); }
  });

  it("cancels a checkout that completes while the account is being deleted, and any late Vapor subscription", async () => {
    const t = harness();
    try {
      const { cookie, userId } = await t.signIn("race@example.test");
      await t.seedLegacy(userId);
      // Stripe completes cs_1 just as deletion tries to expire it.
      t.completeOnExpire.add("cs_1");
      const res = await t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: "race@example.test" }) });
      assert.equal(res.status, 200);
      assert.equal(t.stripeSubs.get("sub_late")!["status"], "canceled", "the subscription the checkout started is canceled");

      // A Vapor subscription Stripe reports later for the deleted account is canceled too.
      t.advance(60_000);
      t.stripeSubs.set("sub_ghost", { id: "sub_ghost", customer: "cus_life", status: "active", created: Math.floor(t.now / 1000), latest_invoice: "in_ghost", items: { data: [{ price: { id: MONTHLY } }] }, metadata: { account_id: userId } });
      // API 2025-03-31.basil: the invoice has no payment_intent or charge field.
      t.invoices.set("in_ghost", { id: "in_ghost", status: "paid", amount_paid: 1000, basilPayment: { type: "payment_intent", payment_intent: "pi_ghost" } });
      assert.equal((await t.webhook("customer.subscription.created", { id: "sub_ghost", customer: "cus_life", metadata: { account_id: userId } })).status, 200);
      assert.equal(t.stripeSubs.get("sub_ghost")!["status"], "canceled");
      assert.ok(t.calls.some((c) => c.method === "DELETE" && c.url.endsWith("/v1/subscriptions/sub_ghost")));
      assert.deepEqual(t.refunds.map((r) => r["payment_intent"]), ["pi_ghost"], "what it collected is refunded");
      const refundAt = t.calls.findIndex((c) => c.url.endsWith("/v1/refunds"));
      const ghostCancelAt = t.calls.findIndex((c) => c.method === "DELETE" && c.url.endsWith("/v1/subscriptions/sub_ghost"));
      assert.ok(refundAt >= 0 && refundAt < ghostCancelAt, "refund before cancel");
      // The subscription the deletion itself canceled ran before the mark: its charges stand.
      await t.webhook("customer.subscription.deleted", { id: "sub_late", customer: "cus_life", metadata: { account_id: userId } });
      assert.equal(t.refunds.length, 1);
      // Other products on the same Stripe account are never touched.
      t.stripeSubs.set("sub_other", { id: "sub_other", customer: "cus_life", status: "active", items: { data: [{ price: { id: "price_other_product" } }] }, metadata: { account_id: userId } });
      await t.webhook("customer.subscription.created", { id: "sub_other", customer: "cus_life", metadata: { account_id: userId } });
      assert.equal(t.stripeSubs.get("sub_other")!["status"], "active");
      assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM subscriptions").get()!["n"], 0);
    } finally { t.db.close(); }
  });

  it("keeps all features available after cancellation without calling Stripe", async ctx => {
    const t = harness();
    ctx.after(() => t.db.close());
    const { cookie, userId } = await t.signIn("lapsed@example.test");
    t.db.prepare("INSERT INTO subscriptions (account_id, plan, status, updated_at_ms) VALUES (?, 'pro', 'canceled', 1)").run(userId);
    const res = await t.request("/api/billing/status", { headers: { cookie } });
    const body = await res.json() as { plan: string; active: boolean; plans: unknown[] };
    assert.deepEqual(body.plans, []);
    assert.equal(body.active, true);
    assert.equal(body.plan, "free");
    assert.equal(t.calls.some(call => call.url.startsWith("https://api.stripe.com/")), false);
  });

  it("finds an unregistered tenant database by name and blocks sync writes queued behind deletion", async () => {
    const t = harness();
    try {
      const { cookie, userId } = await t.signIn("queued@example.test");
      t.db.prepare("INSERT INTO subscriptions (account_id, plan, status, stripe_customer_id, stripe_subscription_id, updated_at_ms) VALUES (?, 'pro', 'active', 'cus_life', 'sub_q', 1)").run(userId);
      t.stripeSubs.set("sub_q", { id: "sub_q", customer: "cus_life", status: "active", items: { data: [{ price: { id: MONTHLY } }] } });
      t.setNameLookup("tenant-by-name");
      // Hold Stripe so a sync push can queue behind the running deletion.
      const release = t.holdCancels();
      const deletion = t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: "queued@example.test" }) });
      while (!t.calls.some((c) => c.method === "DELETE" && c.url.endsWith("/v1/subscriptions/sub_q"))) await new Promise((r) => setImmediate(r));
      const relay = t.objects.get(userId)!;
      const push = relay.fetch(new Request("https://vapor.town/api/relay/v1/sync/push", {
        method: "POST",
        headers: { "content-type": "application/json", "x-vapor-account-id": userId, "x-vapor-device-id": "dev_q" },
        body: JSON.stringify({ deviceId: "dev_q", ops: [] }),
      }));
      release();
      assert.equal((await deletion).status, 200);
      const pushed = await push;
      assert.equal(pushed.status, 410, "a write queued before deletion finished is refused");
      assert.equal(((await pushed.json()) as { error: { code: string } }).error.code, "ACCOUNT_DELETED");
      assert.deepEqual(t.deprovisioned, ["tenant-by-name"]);
    } finally { t.db.close(); }
  });

  it("leaves a subscription alone when its account row is missing without a deletion mark", async () => {
    const t = harness();
    const warnings: string[] = [];
    const warn = console.warn;
    console.warn = (line: unknown) => { warnings.push(String(line)); };
    try {
      const { cookie, userId } = await t.signIn("unmarked@example.test");
      await t.seedLegacy(userId);
      // The row vanished some other way (restore, manual repair): no evidence of a deletion.
      t.db.prepare("DELETE FROM users WHERE id = ?").run(userId);
      t.stripeSubs.set("sub_keep", { id: "sub_keep", customer: "cus_life", status: "active", latest_invoice: "in_keep", items: { data: [{ price: { id: MONTHLY } }] }, metadata: { account_id: userId } });
      t.invoices.set("in_keep", { id: "in_keep", status: "paid", amount_paid: 1000, payment_intent: "pi_keep" });
      const res = await t.webhook("customer.subscription.created", { id: "sub_keep", customer: "cus_life", metadata: { account_id: userId } });
      assert.equal(res.status, 200);
      assert.equal(t.stripeSubs.get("sub_keep")!["status"], "active");
      assert.equal(t.refunds.length, 0);
      assert.ok(warnings.some((w) => w.includes("stripe_webhook_account_missing")));
      assert.ok(!warnings.some((w) => w.includes("unmarked@")), "no email in logs");
    } finally { console.warn = warn; t.db.close(); }
  });

  it("refuses a checkout that was queued behind the account's deletion", async () => {
    const t = harness();
    try {
      const { cookie, userId } = await t.signIn("queued-checkout@example.test");
      await t.seedLegacy(userId);
      assert.equal((await t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: "queued-checkout@example.test" }) })).status, 200);
      const sessionsBefore = t.sessions.size;
      const late = await t.objects.get(userId)!.fetch(new Request("https://relay.internal/internal/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", "x-vapor-account-id": userId },
        body: JSON.stringify({ email: "queued-checkout@example.test", plan: "monthly", priceId: MONTHLY }),
      }));
      assert.equal(late.status, 410);
      assert.equal(t.sessions.size, sessionsBefore, "no new Checkout Session");
    } finally { t.db.close(); }
  });

  it("keeps the retired checkout route closed and omits trial offers for older clients", async () => {
    const t = harness();
    try {
      const { cookie } = await t.signIn("brand-new@example.test");
      for (const body of ["{}", JSON.stringify({ plan: "monthly" }), JSON.stringify({ plan: "annual" }), "not json"]) {
        const refused = await t.request("/api/billing/checkout", { method: "POST", headers: { cookie }, body });
        assert.equal(refused.status, 410);
        assert.equal(((await refused.json()) as { error: { code: string } }).error.code, "NOT_FOR_SALE");
      }
      const status = await (await t.request("/api/billing/status", { headers: { cookie } })).json() as Record<string, unknown>;
      assert.equal(status["active"], true);
      assert.equal(status["trialEligible"], false, "an old copy of the account page offers a trial when this is true");
      assert.equal(t.sessions.size, 0);
      assert.deepEqual(t.calls.filter((c) => c.url.startsWith("https://api.stripe.com/") && (c.method !== "GET" || !c.url.includes("/v1/prices/"))), []);
    } finally { t.db.close(); }
  });

  it("still deletes an account that never synced when the database listing fails", async () => {
    const t = harness();
    const warnings: string[] = [];
    const warn = console.warn;
    console.warn = (line: unknown) => { warnings.push(String(line)); };
    try {
      const { cookie, userId } = await t.signIn("never-synced@example.test");
      t.failNameLookup();
      const res = await t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: "never-synced@example.test" }) });
      assert.equal(res.status, 200);
      assert.equal(t.db.prepare("SELECT 1 FROM users WHERE id = ?").get(userId), undefined);
      assert.ok(warnings.some((w) => w.includes("account_delete_db_lookup_failed")));
    } finally { console.warn = warn; t.db.close(); }
  });

  it("retries a failed refund on redelivery, also after the subscription ended, and reads legacy invoices", async () => {
    const t = harness();
    try {
      const { cookie, userId } = await t.signIn("redeliver@example.test");
      await t.seedLegacy(userId);
      assert.equal((await t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: "redeliver@example.test" }) })).status, 200);
      t.advance(1000);
      // Pre-basil shape: the payment sits on the invoice itself.
      t.stripeSubs.set("sub_after", { id: "sub_after", customer: "cus_life", status: "active", created: Math.floor(t.now / 1000), latest_invoice: "in_after", items: { data: [{ price: { id: MONTHLY } }] }, metadata: { account_id: userId } });
      t.invoices.set("in_after", { id: "in_after", status: "paid", amount_paid: 1000, charge: "ch_after" });
      t.failNextRefunds(1);
      // The runtime turns the thrown error into a 5xx, so Stripe redelivers.
      const first = await t.webhook("customer.subscription.created", { id: "sub_after", customer: "cus_life", metadata: { account_id: userId } }).then((r) => r.status, () => 500);
      assert.notEqual(first, 200, "a failed refund fails the delivery so Stripe retries it");
      assert.equal(t.stripeSubs.get("sub_after")!["status"], "active", "nothing canceled before the refund");
      // Meanwhile the subscription ends some other way; the redelivery still refunds.
      t.stripeSubs.set("sub_after", { ...t.stripeSubs.get("sub_after")!, status: "canceled" });
      assert.equal((await t.webhook("customer.subscription.created", { id: "sub_after", customer: "cus_life", metadata: { account_id: userId } })).status, 200);
      assert.deepEqual(t.refunds.map((r) => r["charge"]), ["ch_after"]);
      assert.ok(!t.calls.some((c) => c.method === "DELETE" && c.url.endsWith("/v1/subscriptions/sub_after")), "an ended subscription is not canceled again");
    } finally { t.db.close(); }
  });

});

describe("iPhone beta requests on the verified account", () => {
  const route = "/api/iphone-beta";
  const email = "tester@example.test";
  const post = (cookie: string, userId: string, requestedAtMs?: number) => ({
    method: "POST", headers: { cookie },
    body: JSON.stringify(requestedAtMs === undefined
      ? { userId, action: "request" } : { userId, action: "withdraw", requestedAtMs }),
  });

  // spec[verify identity.delete.effects]
  it("returns from email without opting in, accepts one free request, and removes it on withdrawal or deletion", async () => {
    const t = harness({ enterprise: true });
    try {
      const magic = await (await t.request("/api/auth/magic-link", {
        method: "POST", body: JSON.stringify({ email, intent: "iphone_beta" }),
      })).json() as { devPreview: { token: string } };
      const verified = await t.request("/api/auth/verify", {
        method: "POST", body: JSON.stringify({ token: magic.devPreview.token, intent: "enterprise" }),
      });
      const cookie = verified.headers.get("set-cookie")!.split(";")[0]!;
      const body = await verified.json() as { user: { id: string }; intent: string };
      const userId = body.user.id;
      assert.equal(body.intent, "iphone_beta");
      assert.equal(t.db.prepare("SELECT * FROM enterprise_calls").get(), undefined);
      await t.flush();
      assert.ok(t.calls.every((call) => new URL(call.url).origin === "https://us.i.posthog.com"));
      const signInCalls = t.calls.length;
      const status = () => t.request(route, { headers: { cookie, "x-vapor-user-id": userId } });
      const initial = await status();
      assert.match(initial.headers.get("cache-control") ?? "", /no-store/);
      assert.deepEqual(await initial.json(), { userId, requestedAtMs: null });
      const first = t.now;
      const request = () => t.request(route, post(cookie, userId));
      assert.deepEqual(await (await request()).json(), { userId, requestedAtMs: first });
      t.advance(1000);
      assert.deepEqual(await (await request()).json(), { userId, requestedAtMs: first });
      const withdraw = () => t.request(route, post(cookie, userId, first));
      assert.deepEqual(await (await withdraw()).json(), { userId, requestedAtMs: null });
      assert.deepEqual(await (await withdraw()).json(), { userId, requestedAtMs: null });
      assert.equal(t.db.prepare("SELECT * FROM iphone_beta_requests").get(), undefined);
      assert.equal((await request()).status, 200);
      assert.deepEqual(await (await withdraw()).json(), { userId, requestedAtMs: t.now });
      assert.deepEqual(await (await status()).json(), { userId, requestedAtMs: t.now });
      await t.flush();
      assert.equal(t.emails.length, 1, "only the original sign-in message");
      assert.equal(t.calls.length, signInCalls, "beta requests make no external calls");
      assert.equal((await t.request("/api/account", {
        method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: email }),
      })).status, 200);
      assert.equal((await request()).status, 401);
      assert.equal(t.db.prepare("SELECT * FROM iphone_beta_requests").get(), undefined);
      await t.flush();
    } finally { t.db.close(); }
  });

  it("rejects a switched session, bearer token, cross-site action, supplied email and revoked session", async () => {
    const t = harness();
    try {
      const { cookie, userId } = await t.signIn(email);
      const other = await t.signIn("other@example.test");
      const action = post(cookie, userId);
      assert.equal((await t.request(route)).status, 401);
      assert.equal((await t.request(route, { headers: { cookie } })).status, 409);
      const switched = await t.request(route, { headers: { cookie: other.cookie, "x-vapor-user-id": userId } });
      assert.equal(switched.status, 409);
      assert.doesNotMatch(await switched.text(), /requestedAtMs/);
      assert.equal((await t.request(route, post(other.cookie, userId))).status, 409);
      assert.equal((await t.request(route, { ...action, headers: { authorization: "Bearer fixture" } })).status, 401);
      assert.equal((await t.request(route, { ...action, headers: { cookie, authorization: "Bearer fixture" } })).status, 401);
      assert.equal((await t.request(route, { ...action, headers: { cookie, origin: "https://foreign.example", authorization: "Bearer fixture" } })).status, 403);
      assert.equal((await t.request(route, { ...action, headers: { cookie, "content-type": "text/plain" } })).status, 403);
      assert.equal((await t.request(route, { ...action, body: JSON.stringify({ userId, action: "request", email }) })).status, 400);
      assert.equal(t.db.prepare("SELECT * FROM iphone_beta_requests").get(), undefined);
      t.db.exec("UPDATE sessions SET revoked_at_ms=5");
      assert.equal((await t.request(route, action)).status, 401);
      t.db.exec("DROP TABLE iphone_beta_requests");
      const next = await t.signIn(email);
      assert.equal((await t.request(route, post(next.cookie, userId))).status, 503);
      assert.equal((await t.request("/api/auth/session", { headers: { cookie: next.cookie } })).status, 200);
      await t.flush();
    } finally { t.db.close(); }
  });
});

describe("Enterprise booking on the verified account", () => {
  const route = "/api/account/enterprise";
  const email = "owner@example.test";
  const post = (cookie: string, accountId: string, fields: Record<string, unknown> = {}) => ({
    method: "POST", headers: { cookie }, body: JSON.stringify({ accountId, action: "request", ...fields }),
  });
  it("sends the requested link once on verification without a purchase", async () => {
    const t = harness({ enterprise: true });
    try {
      const magic = await (await t.request("/api/auth/magic-link", {
        method: "POST", body: JSON.stringify({ email, intent: "enterprise" }),
      })).json() as { devPreview: { token: string } };
      assert.equal(t.emails.length, 1);
      const verification = t.emails[0]!;
      assert.match(verification.subject, /request a call/i);
      for (const body of [verification.text, verification.html]) {
        assert.match(body, /team support or the Vapor license/i);
        assert.doesNotMatch(body, /commercial licensing/i);
        assert.doesNotMatch(body, /Vapor Pro|subscription/);
      }
      assertNoBookingLink([magic, t.emails]);
      assert.equal(t.db.prepare("SELECT * FROM enterprise_calls").get(), undefined);
      assert.equal((await t.request(route)).status, 401);
      const verify = () => t.request("/api/auth/verify", {
        method: "POST", body: JSON.stringify({ token: magic.devPreview.token, intent: "account" }),
      });
      const verified = await verify();
      const cookie = verified.headers.get("set-cookie")!.split(";")[0]!;
      const body = await verified.json() as { user: { id: string }; intent: string };
      assert.equal(body.intent, "enterprise");
      assert.equal((await verify()).ok, false);
      await t.request(route, post(cookie, body.user.id));
      await t.flush();
      assert.equal(t.bookings().length, 1);
      const message = t.bookings()[0]!;
      assert.deepEqual(message.from, { email: "auth@vapor.town", name: "Ben Guo" });
      assert.equal(message.to, email);
      for (const body of [message.text, message.html]) {
        assert.match(body, /team support or the Vapor license/i);
        assert.doesNotMatch(body, /commercial licensing/i);
      }
      const textLinks = message.text.split(/\s+/u).filter((word) => URL.canParse(word));
      const htmlLinks = Array.from(message.html.matchAll(/\shref="([^"]+)"/gu), (match) => match[1]!);
      for (const links of [textLinks, htmlLinks]) {
        assert.deepEqual(links.map((link) => new URL(link).href), [CALENDAR.href]);
      }
      const sent = await (await t.request(route, { headers: { cookie } })).json();
      assert.deepEqual(sent, { state: "sent", attemptedAtMs: t.now, canResend: false });
      const health = await (await t.request("/api/health")).json() as { enterpriseBookingReady: boolean };
      assert.equal(health.enterpriseBookingReady, true);
      assertNoBookingLink([body, sent, health, t.events(), t.calls]);
      const deletion = await t.request("/api/account", { method: "DELETE", headers: { cookie }, body: JSON.stringify({ confirm: email }) });
      assert.equal(deletion.status, 200);
      await t.flush();
      assert.equal(t.db.prepare("SELECT * FROM enterprise_calls").get(), undefined);
    } finally { t.db.close(); }
  });

  it("only a matching authenticated account can opt in", async () => {
    const t = harness({ enterprise: true });
    try {
      const { cookie, userId } = await t.signIn(email, "account");
      assert.equal(t.bookings().length, 0);
      const readonly = await t.request(route + "?action=request&checkout=success", { headers: { cookie } });
      assert.deepEqual(await readonly.json(), { state: "idle" });
      const other = await t.signIn("other@example.test");
      assert.equal((await t.request(route, post(other.cookie, userId))).status, 400);
      const forged = { ...post(cookie, userId), headers: { cookie, origin: "https://other.example", authorization: "Bearer ignored" } };
      assert.equal((await t.request(route, forged)).status, 403);
      assert.equal((await t.request(route, post(cookie, userId, { action: "send" }))).status, 400);
      assert.equal(t.bookings().length, 0);
      await Promise.all(Array.from({ length: 3 }, () => t.request(route, post(cookie, userId, { email: "other@example.test" }))));
      assert.deepEqual(t.bookings().map((message) => message.to), [email]);
      assert.deepEqual(await (await t.request(route, { headers: { cookie: other.cookie } })).json(), { state: "idle" });
    } finally { t.db.close(); }
  });

  it("lets a verified owner explicitly retry a failed delivery once after cooldown", async () => {
    const t = harness({ enterprise: true });
    try {
      const { cookie, userId } = await t.signIn(email);
      const checkoutCount = t.sessions.size;
      t.failBookingEmail(true);
      await t.signIn(email, "enterprise");
      assert.equal(t.sessions.size, checkoutCount);
      const failed = await (await t.request(route, { headers: { cookie } })).json();
      const attemptedAtMs = t.now;
      assert.deepEqual(failed, { state: "failed", attemptedAtMs, canResend: false });
      const retry = () => t.request(route, post(cookie, userId, { action: "resend", attemptedAtMs }));
      await retry();
      await t.request(route, post(cookie, userId));
      t.advance(ENTERPRISE_RESEND_DELAY_MS);
      await t.flush();
      assert.equal(t.bookings().length, 1);
      t.failBookingEmail(false);
      await Promise.all([retry(), retry()]);
      t.advance(ENTERPRISE_RESEND_DELAY_MS);
      assert.deepEqual(await (await retry()).json(), {
        state: "sent", attemptedAtMs: attemptedAtMs + ENTERPRISE_RESEND_DELAY_MS, canResend: true,
      });
      assert.equal(t.bookings().length, 2);
    } finally { t.db.close(); }
  });

  it("never accepts a client-supplied intent at verification", async () => {
    const t = harness({ enterprise: true });
    try {
      const magic = await (await t.request("/api/auth/magic-link", {
        method: "POST", body: JSON.stringify({ email }),
      })).json() as { devPreview: { token: string } };
      const verified = await t.request("/api/auth/verify", {
        method: "POST", body: JSON.stringify({ token: magic.devPreview.token, intent: "enterprise" }),
      });
      const cookie = verified.headers.get("set-cookie")!.split(";")[0]!;
      const userId = ((await verified.json()) as { user: { id: string } }).user.id;
      assert.deepEqual(await (await t.request(route, { headers: { cookie } })).json(), { state: "idle" });
      await t.request(route, post(cookie, userId));
      assert.equal(t.bookings().length, 1);
    } finally { t.db.close(); }
  });

  it("fails closed without the private URL and keeps ordinary account sign-in available", async () => {
    const t = harness();
    try {
      assert.equal((await t.request("/api/auth/magic-link", {
        method: "POST", body: JSON.stringify({ email, intent: "enterprise" }),
      })).status, 503);
      const { cookie, userId } = await t.signIn(email, "account");
      assert.equal((await t.request(route, post(cookie, userId))).status, 503);
      assert.equal(t.db.prepare("SELECT * FROM enterprise_calls").get(), undefined);
    } finally { t.db.close(); }
  });
});

// spec[verify identity.free.no-sales]
// spec[verify field.boards.local]
describe("Free accounts and retired board uploads", () => {
  it("rejects both checkout URLs, the queued operation, and new saves even with prices configured", async ctx => {
    const t = harness();
    ctx.after(() => t.db.close());
    const { cookie, userId } = await t.signIn("free@example.test");
    const headers = { cookie, "x-vapor-user-id": userId };
    const body = JSON.stringify({ plan: "monthly", amountCents: 1000, currency: "usd" });
    for (const path of ["/api/field/checkout", "/api/billing/checkout", "/api/field"]) {
      assert.equal((await t.request(path, { method: "POST", headers, body })).status, 410, path);
    }
    assert.equal((await t.checkout(cookie)).status, 410);
    assert.deepEqual(await (await t.request("/api/billing/plans")).json(), { ok: true, plans: [] });
    assert.equal(t.calls.some(call => call.url.startsWith("https://api.stripe.com/")), false);
    assert.equal(t.db.prepare("SELECT count(*) AS n FROM hosted_field_boards").get()?.["n"], 0);
  });

  it("allows only the owner to download and delete a prior board after an interrupted request", async ctx => {
    const t = harness();
    ctx.after(() => t.db.close());
    const { cookie, userId } = await t.signIn("owner@example.test");
    const headers = { cookie, "x-vapor-user-id": userId };
    const id = "a48abb19-2eb2-4cd4-8b4f-fd0278516501";
    const entries = [{ kind: "note", at: 10, topic: "retry", text: "Wait.", file: null, source: null }];
    t.db.prepare("INSERT INTO hosted_field_boards VALUES (?,?,?,2,12,?)").run(userId, id, "Retry", JSON.stringify(entries));
    const status = async () => (await t.request("/api/billing/status", { headers })).json();
    assert.equal((await status()).hasArchive, true);
    const list = async () => (await t.request("/api/field", { headers })).json();
    const remove = (version: number) => t.request("/api/field", { method: "DELETE", headers, body: JSON.stringify({ id, version }) });
    assert.equal((await t.request("/api/field")).status, 401);
    const other = await t.signIn("other@example.test");
    assert.equal((await t.request("/api/field", { headers: { ...headers, cookie: other.cookie } })).status, 403);
    assert.equal((await remove(1)).status, 409);
    assert.deepEqual(await list(), { ok: true, userId, boards: [{ id, name: "Retry", version: 2, updatedAtMs: 12, entries }] });
    await remove(2);
    assert.equal((await remove(2)).status, 409);
    assert.deepEqual(await list(), { ok: true, userId, boards: [] });
    assert.equal((await status()).hasArchive, false);
  });
});
