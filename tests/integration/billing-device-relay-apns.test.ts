// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSqliteD1Shim, createMockWebSocketPair, generateTestApnsKeyPair, type MockWebSocket } from "../support/relay-runtime.ts";
import worker, { UserPoolDO, type WorkerEnv } from "../../apps/web/src/worker.ts";
import {
  buildPushForPoolEvent,
  getApnsJwt,
  sendApnsPush,
  type ApnsConfig,
  type ApnsJwtCacheEntry,
} from "../../apps/web/src/server/apns.ts";
import {
  computeStripeSignatureHmac,
  resetStripePriceCache,
  verifyStripeWebhookSignature,
} from "../../apps/web/src/server/stripe.ts";
import type {
  DurableObjectNamespaceLike,
} from "../../apps/web/src/server/user-pool-do.ts";

async function signInTestUser(
  env: WorkerEnv,
  email: string,
): Promise<{ cookie: string; userId: string }> {
  const reqRes = await worker.fetch(
    new Request("https://vapor.town/api/auth/magic-link", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://vapor.town" },
      body: JSON.stringify({ email }),
    }),
    env,
  );
  assert.equal(reqRes.status, 200);
  const reqBody = (await reqRes.json()) as {
    devPreview?: { token: string };
  };
  assert.ok(reqBody.devPreview?.token);

  const verifyRes = await worker.fetch(
    new Request("https://vapor.town/api/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://vapor.town" },
      body: JSON.stringify({ token: reqBody.devPreview.token }),
    }),
    env,
  );
  assert.equal(verifyRes.status, 200);
  const setCookie = verifyRes.headers.get("set-cookie");
  assert.ok(setCookie);
  const verifyBody = (await verifyRes.json()) as { user: { id: string } };
  return { cookie: setCookie.split(";")[0]!, userId: verifyBody.user.id };
}

describe("AUTH_MODE fix + Stripe billing + Device Auth + Cloud Relay + APNs", () => {
  it("treats both AUTH_MODE=live and AUTH_MODE=production as live", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      for (const mode of ["live", "production"]) {
        const res = await worker.fetch(
          new Request("https://vapor.town/api/auth/session"),
          {
            DB: d1,
            APP_ORIGIN: "https://vapor.town",
            EMAIL_FROM: "auth@vapor.town",
            AUTH_MODE: mode,
          },
        );
        assert.equal(res.status, 200);
        const body = (await res.json()) as { authMode: string };
        assert.equal(body.authMode, "live");
      }
    } finally {
      db.close();
    }
  });

  it("verifies Stripe webhook HMAC-SHA256 signatures with tolerance and key rotation", async () => {
    const secret = "test_stripe_webhook_signing_secret_001";
    const payload = JSON.stringify({ id: "evt_1", type: "invoice.paid" });
    const nowSecs = 1_750_000_000;

    const validHmac = await computeStripeSignatureHmac(`${nowSecs}.${payload}`, secret);
    const header = `t=${nowSecs},v1=deadbeef,v1=${validHmac}`;

    assert.equal(
      await verifyStripeWebhookSignature(payload, header, secret, nowSecs + 120),
      true,
    );
    // Tampered payload rejected
    assert.equal(
      await verifyStripeWebhookSignature(payload + " ", header, secret, nowSecs),
      false,
    );
    // Expired (> 5 min tolerance) rejected
    assert.equal(
      await verifyStripeWebhookSignature(payload, header, secret, nowSecs + 301),
      false,
    );
    // Wrong secret rejected
    assert.equal(
      await verifyStripeWebhookSignature(payload, header, "wrong_secret", nowSecs),
      false,
    );
  });

  it("runs Stripe checkout, portal, and webhook state transitions end-to-end", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      resetStripePriceCache();
      const allStripeCalls: Array<{ url: string; body: string; method: string }> = [];
      // Price reads are cached lookups; the assertions below count state-changing calls.
      const stripeCalls = new Proxy(allStripeCalls, { get(target, prop) {
        // Price reads and the read-only trial history lookup are excluded too.
        const filtered = target.filter((c) => !c.url.includes("/v1/prices/") && !c.url.includes("/v1/customers?email=") && !c.url.includes("/v1/subscriptions?customer="));
        const value = Reflect.get(filtered, prop);
        return typeof value === "function" ? value.bind(filtered) : value;
      } });
      let stripeCurrent: Record<string, unknown> = { id: "sub_test_123", customer: "cus_test_123", status: "active", items: { data: [{ price: { id: "price_vapor_pro_monthly" } }] } };
      let clockMs = Date.now();
      const mockFetch: typeof fetch = async (input, init) => {
        const url = String(input);
        const body = typeof init?.body === "string" ? init.body : "";
        allStripeCalls.push({ url, body, method: init?.method ?? "GET" });

        if (url.endsWith("/v1/prices/price_vapor_pro_monthly")) {
          return new Response(JSON.stringify({ id: "price_vapor_pro_monthly", active: true, currency: "usd", unit_amount: 1000, recurring: { interval: "month", interval_count: 1 } }));
        }
        if (url.endsWith("/v1/prices/price_vapor_pro_annual")) {
          return new Response(JSON.stringify({ id: "price_vapor_pro_annual", active: true, currency: "usd", unit_amount: 9600, recurring: { interval: "year", interval_count: 1 } }));
        }
        if (url.endsWith("/v1/subscriptions/sub_test_123")) {
          return new Response(JSON.stringify(stripeCurrent));
        }
        if (url.includes("/v1/customers?email=")) return new Response(JSON.stringify({ data: [] }));
        if (url.endsWith("/v1/customers")) {
          return new Response(JSON.stringify({ id: "cus_test_123" }), { status: 200 });
        }
        if (url.endsWith("/v1/checkout/sessions/cs_test_123")) {
          return new Response(JSON.stringify({ id: "cs_test_123", customer: "cus_test_123", status: "open",
            metadata: { plan: "monthly", price_id: "price_vapor_pro_monthly" }, url: "https://checkout.stripe.com/c/pay/cs_test_123" }));
        }
        if (url.endsWith("/v1/checkout/sessions")) {
          return new Response(
            JSON.stringify({
              id: "cs_test_123",
              url: "https://checkout.stripe.com/c/pay/cs_test_123",
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/v1/billing_portal/sessions")) {
          return new Response(
            JSON.stringify({
              id: "bps_test_123",
              url: "https://billing.stripe.com/p/session/bps_test_123",
            }),
            { status: 200 },
          );
        }
        return new Response("Not Found", { status: 404 });
      };

      const webhookSecret = "test_webhook_secret_for_integration";
      const billingObjects = new Map<string, UserPoolDO>();
      const env: WorkerEnv = {
        DB: d1,
        APP_ORIGIN: "https://vapor.town",
        EMAIL_FROM: "auth@vapor.town",
        AUTH_MODE: "dev",
        USER_POOL_DO: {
          idFromName(name) { return name; },
          get(id) {
            if (!billingObjects.has(String(id))) billingObjects.set(String(id), new UserPoolDO({}, {
              DB: d1, STRIPE_SECRET_KEY: "sk_test_mock_key_value", STRIPE_PRICE_ID: "price_vapor_pro_monthly", STRIPE_PRICE_ID_ANNUAL: "price_vapor_pro_annual", APP_ORIGIN: "https://vapor.town", __fetchImpl: mockFetch, __nowMs: () => clockMs,
            }));
            return billingObjects.get(String(id))!;
          },
        },
        STRIPE_SECRET_KEY: "sk_test_mock_key_value",
        STRIPE_WEBHOOK_SECRET: webhookSecret,
        STRIPE_PRICE_ID: "price_vapor_pro_monthly",
        STRIPE_PRICE_ID_ANNUAL: "price_vapor_pro_annual",
        STRIPE_PORTAL_CONFIG_ID: "bpc_test_config",
        __fetchImpl: mockFetch,
        __clock: { nowMs: () => clockMs },
      };

      const { cookie, userId } = await signInTestUser(env, "pro@vapor.town");

      // Initial billing status is free/inactive
      const status1 = await worker.fetch(
        new Request("https://vapor.town/api/billing/status", {
          headers: { cookie },
        }),
        env,
      );
      assert.equal(status1.status, 200);
      assert.deepEqual(await status1.json(), {
        plan: "free",
        status: "inactive",
        active: false,
        currentPeriodEndMs: null,
        cancelAtPeriodEnd: false,
        priceMonthlyUsd: 10,
        configured: true,
        trialEligible: false,
        trialEndsAtMs: null,
        interval: null,
        graceEndsAtMs: null,
        plans: [
          { id: "monthly", interval: "month", amountCents: 1000, currency: "usd" },
          { id: "annual", interval: "year", amountCents: 9600, currency: "usd" },
        ],
      });
      // Prices are cached: a second status read does not call Stripe again.
      const priceReads = allStripeCalls.length;
      await worker.fetch(new Request("https://vapor.town/api/billing/status", { headers: { cookie } }), env);
      assert.equal(allStripeCalls.length, priceReads);

      // Older clients cannot start a checkout without confirming a quote.
      const refused = await worker.fetch(new Request("https://vapor.town/api/billing/checkout", {
        method: "POST", headers: { cookie, origin: "https://vapor.town", "content-type": "application/json" }, body: "{}",
      }), env);
      assert.equal(refused.status, 410);
      assert.equal(stripeCalls.length, 0);
      const openCheckout = () => env.USER_POOL_DO!.get(env.USER_POOL_DO!.idFromName(userId)).fetch(new Request("https://relay.internal/internal/checkout", {
        method: "POST", headers: { "content-type": "application/json", "x-vapor-account-id": userId },
        body: JSON.stringify({ email: "pro@vapor.town", plan: "monthly", priceId: "price_vapor_pro_monthly" }),
      }));
      // Create checkout session -> creates customer + checkout session
      const checkout1 = await openCheckout();
      assert.equal(checkout1.status, 200);
      const checkoutBody = (await checkout1.json()) as { ok: boolean; url: string };
      assert.equal(checkoutBody.ok, true);
      assert.equal(checkoutBody.url, "https://checkout.stripe.com/c/pay/cs_test_123");
      assert.equal(stripeCalls.length, 2);
      assert.ok(stripeCalls[1]!.body.includes("mode=subscription"));
      assert.ok(stripeCalls[1]!.body.includes("price_vapor_pro_monthly"));
      assert.ok(stripeCalls[1]!.body.includes("allow_promotion_codes=true"));
      // spec[verify vapor-pro.trial.once]
      const checkoutParams = new URLSearchParams(stripeCalls[1]!.body);
      assert.equal(checkoutParams.get("subscription_data[trial_period_days]"), "30");
      assert.equal(checkoutParams.get("payment_method_collection"), "always");
      assert.equal(checkoutParams.get("payment_method_types[0]"), "card");
      assert.equal(checkoutParams.has("payment_method_types[1]"), false);
      assert.equal(checkoutParams.get("metadata[plan]"), "monthly");

      // Second checkout reuses existing customer
      const checkout2 = await openCheckout();
      assert.equal(checkout2.status, 200);
      assert.equal(stripeCalls.length, 3); // no second /v1/customers call

      // Portal session works once customer exists
      const portalRes = await worker.fetch(
        new Request("https://vapor.town/api/billing/portal", {
          method: "POST",
          headers: { cookie, "content-type": "application/json", origin: "https://vapor.town" },
          body: "{}",
        }),
        env,
      );
      assert.equal(portalRes.status, 200);
      const portalBody = (await portalRes.json()) as { ok: boolean; url: string };
      assert.equal(portalBody.url, "https://billing.stripe.com/p/session/bps_test_123");
      assert.ok(stripeCalls[3]!.body.includes("configuration=bpc_test_config"));

      // Helper to send signed webhook
      let webhookNumber = 0;
      const sendWebhook = async (event: Record<string, unknown>) => {
        const obj = (event["data"] as { object: Record<string, unknown> }).object;
        if (String(event["type"]).startsWith("customer.subscription.")) stripeCurrent = { ...stripeCurrent, ...obj };
        if (event["type"] === "invoice.payment_failed") stripeCurrent = { ...stripeCurrent, status: "past_due" };
        if (event["type"] === "invoice.paid") stripeCurrent = { ...stripeCurrent, status: "active" };
        const raw = JSON.stringify({ id: `evt_${++webhookNumber}`, created: Math.floor(clockMs / 1000), ...event });
        const ts = Math.floor(clockMs / 1000);
        const sig = await computeStripeSignatureHmac(`${ts}.${raw}`, webhookSecret);
        return worker.fetch(
          new Request("https://vapor.town/api/billing/webhook", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "stripe-signature": `t=${ts},v1=${sig}`,
            },
            body: raw,
          }),
          env,
        );
      };

      // Bad signature -> 400
      const badWh = await worker.fetch(
        new Request("https://vapor.town/api/billing/webhook", {
          method: "POST",
          headers: { "stripe-signature": "t=123,v1=bad" },
          body: "{}",
        }),
        env,
      );
      assert.equal(badWh.status, 400);

      // checkout.session.completed -> active pro
      const wh1 = await sendWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            customer: "cus_test_123",
            subscription: "sub_test_123",
            client_reference_id: userId,
            payment_status: "paid",
          },
        },
      });
      assert.equal(wh1.status, 200);

      const status2 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as { active: boolean; plan: string; status: string };
      assert.equal(status2.active, true);
      assert.equal(status2.plan, "pro");
      assert.equal(status2.status, "active");

      // customer.subscription.updated with cancel_at_period_end
      const periodEndSecs = 1_800_000_000;
      await sendWebhook({
        type: "customer.subscription.updated",
        data: {
          object: {
            id: "sub_test_123",
            customer: "cus_test_123",
            status: "active",
            current_period_end: periodEndSecs,
            cancel_at_period_end: true,
          },
        },
      });
      const status3 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as {
        active: boolean;
        currentPeriodEndMs: number;
        cancelAtPeriodEnd: boolean;
      };
      assert.equal(status3.active, true);
      assert.equal(status3.currentPeriodEndMs, periodEndSecs * 1000);
      assert.equal(status3.cancelAtPeriodEnd, true);

      // invoice.payment_failed -> past_due. Stripe sent it 30 minutes before we processed it
      // (retries); the grace period counts from Stripe's event time.
      const failedAtSecs = Math.floor(clockMs / 1000) - 30 * 60;
      await sendWebhook({
        created: failedAtSecs,
        type: "invoice.payment_failed",
        data: {
          object: { customer: "cus_test_123", subscription: "sub_test_123" },
        },
      });
      const status4 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as { active: boolean; status: string; graceEndsAtMs: number | null };
      // A failed renewal keeps Vapor Pro for a 7-day grace period.
      assert.equal(status4.active, true);
      assert.equal(status4.status, "past_due");
      assert.equal(status4.graceEndsAtMs, failedAtSecs * 1000 + 7 * 24 * 60 * 60 * 1000);
      // A repeated past_due webhook does not restart the grace period.
      clockMs += 24 * 60 * 60 * 1000;
      await sendWebhook({ type: "invoice.payment_failed", data: { object: { customer: "cus_test_123", subscription: "sub_test_123" } } });
      const status4b = (await (await worker.fetch(new Request("https://vapor.town/api/billing/status", { headers: { cookie } }), env)).json()) as { graceEndsAtMs: number };
      assert.equal(status4b.graceEndsAtMs, status4.graceEndsAtMs);
      clockMs = status4.graceEndsAtMs! + 1;
      const status4c = (await (await worker.fetch(new Request("https://vapor.town/api/billing/status", { headers: { cookie } }), env)).json()) as { active: boolean };
      assert.equal(status4c.active, false);

      // invoice.paid -> active again
      await sendWebhook({
        type: "invoice.paid",
        data: {
          object: {
            customer: "cus_test_123",
            subscription: "sub_test_123",
            lines: { data: [{ period: { end: periodEndSecs + 2_592_000 } }] },
          },
        },
      });
      const status5 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as { active: boolean; status: string; graceEndsAtMs: number | null; trialEligible: boolean; interval: string };
      assert.equal(status5.active, true);
      assert.equal(status5.status, "active");
      assert.equal(status5.graceEndsAtMs, null);
      assert.equal(status5.interval, "month");
      assert.equal(status5.trialEligible, false);

      // customer.subscription.deleted -> canceled (inactive)
      await sendWebhook({
        type: "customer.subscription.deleted",
        data: {
          object: { id: "sub_test_123", customer: "cus_test_123", status: "canceled" },
        },
      });
      const status6 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as { active: boolean; status: string; plan: string };
      assert.equal(status6.active, false);
      assert.equal(status6.status, "canceled");
      assert.equal(status6.plan, "free");
    } finally {
      db.close();
    }
  });

  it("runs device auth flow (start -> approve -> poll -> push-token -> revoke) and enforces subscription gating", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const doInstances = new Map<string, UserPoolDO>();
      const userPoolNamespace: DurableObjectNamespaceLike = {
        idFromName(name: string) {
          return name;
        },
        get(id: unknown) {
          const key = String(id);
          let instance = doInstances.get(key);
          if (!instance) {
            instance = new UserPoolDO({}, { DB: d1 });
            doInstances.set(key, instance);
          }
          return instance;
        },
      };

      const env: WorkerEnv = {
        DB: d1,
        USER_POOL_DO: userPoolNamespace,
        APP_ORIGIN: "https://vapor.town",
        EMAIL_FROM: "auth@vapor.town",
        AUTH_MODE: "dev",
        RELAY_REQUIRE_SUBSCRIPTION: "true",
      };

      const { cookie, userId } = await signInTestUser(env, "relay@vapor.town");

      // 1. Start device auth
      const startRes = await worker.fetch(
        new Request("https://vapor.town/api/device/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            deviceName: "Ben's iPhone",
            kind: "ios",
          }),
        }),
        env,
      );
      assert.equal(startRes.status, 200);
      const started = (await startRes.json()) as {
        ok: boolean;
        deviceCode: string;
        userCode: string;
        verificationUrl: string;
        expiresAtMs: number;
        intervalSecs: number;
      };
      assert.equal(started.ok, true);
      assert.match(started.userCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      assert.equal(
        started.verificationUrl,
        `https://vapor.town/device?code=${started.userCode}`,
      );
      assert.equal(started.intervalSecs, 3);

      // 2. Poll before approval -> pending
      const pollPending = await worker.fetch(
        new Request("https://vapor.town/api/device/poll", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deviceCode: started.deviceCode }),
        }),
        env,
      );
      assert.equal(pollPending.status, 200);
      assert.deepEqual(await pollPending.json(), { ok: true, status: "pending" });

      // 3. Approve requires browser session
      const approveUnauth = await worker.fetch(
        new Request("https://vapor.town/api/device/approve", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ userCode: started.userCode }),
        }),
        env,
      );
      assert.equal(approveUnauth.status, 401);

      const approve = (userCode: string) => worker.fetch(
        new Request("https://vapor.town/api/device/approve", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "https://vapor.town", cookie },
          body: JSON.stringify({ userCode }),
        }),
        env,
      );
      // The user enters eight characters. The printed hyphen is a separator.
      const compact = started.userCode.replace("-", "");
      for (const code of [compact.slice(1), compact + "A"]) {
        const invalid = await approve(code);
        assert.equal(invalid.status, 400);
        assert.equal((await invalid.json() as { error: { code: string } }).error.code, "INVALID_USER_CODE");
      }
      const approveOk = await approve(started.userCode);
      assert.equal(approveOk.status, 200);

      // 4. Poll after approval -> mints vpt_ token atomically
      const pollApproved = await worker.fetch(
        new Request("https://vapor.town/api/device/poll", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deviceCode: started.deviceCode }),
        }),
        env,
      );
      assert.equal(pollApproved.status, 200);
      const approvedBody = (await pollApproved.json()) as {
        ok: boolean;
        status: string;
        token: string;
        device: { id: string; name: string; kind: string };
        user: { id: string; email: string };
        subscription: { active: boolean; plan: string; status: string };
      };
      assert.equal(approvedBody.status, "approved");
      assert.ok(approvedBody.token.startsWith("vpt_"));
      assert.equal(approvedBody.user.id, userId);
      assert.equal(approvedBody.subscription.active, false);

      // Re-polling same deviceCode must fail (atomic single consume)
      const pollAgain = await worker.fetch(
        new Request("https://vapor.town/api/device/poll", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deviceCode: started.deviceCode }),
        }),
        env,
      );
      assert.equal(pollAgain.status, 410);

      const bearer = `Bearer ${approvedBody.token}`;

      // spec[verify vapor-pro.hosted.required+2]
      // 5. Push alerts are Vapor Pro: registering a push token without it is refused.
      const pushBlocked = await worker.fetch(
        new Request("https://vapor.town/api/devices/push-token", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: bearer },
          body: JSON.stringify({ apnsToken: "a".repeat(64), environment: "sandbox" }),
        }),
        env,
      );
      assert.equal(pushBlocked.status, 402);
      const pushBlockedBody = (await pushBlocked.json()) as { error: { code: string; storefrontSafe: boolean; upgradeUrl: string } };
      assert.equal(pushBlockedBody.error.code, "SUBSCRIPTION_REQUIRED");
      assert.equal(pushBlockedBody.error.storefrontSafe, true);
      assert.equal(pushBlockedBody.error.upgradeUrl, "https://vapor.town/pricing");

      // 6. List devices never exposes token_hash or raw token
      const listRes = await worker.fetch(
        new Request("https://vapor.town/api/devices", {
          headers: { authorization: bearer },
        }),
        env,
      );
      assert.equal(listRes.status, 200);
      const listText = await listRes.text();
      assert.ok(!listText.includes("tokenHash"));
      assert.ok(!listText.includes("token_hash"));
      const listBody = JSON.parse(listText) as {
        devices: Array<{ id: string; hasPushToken: boolean; apnsEnvironment: string }>;
      };
      assert.equal(listBody.devices.length, 1);
      assert.equal(listBody.devices[0]!.hasPushToken, false);

      // 7. Relay gated with 402 SUBSCRIPTION_REQUIRED when inactive
      const relayBlocked = await worker.fetch(
        new Request("https://vapor.town/api/relay/v1/health", {
          headers: { authorization: bearer },
        }),
        env,
      );
      assert.equal(relayBlocked.status, 402);
      const blockedBody = (await relayBlocked.json()) as {
        ok: boolean;
        error: { code: string; upgradeUrl: string };
      };
      assert.equal(blockedBody.error.code, "SUBSCRIPTION_REQUIRED");
      assert.equal(blockedBody.error.upgradeUrl, "https://vapor.town/pricing");

      // Activate subscription directly in D1 -> relay succeeds!
      db.prepare(
        `INSERT INTO subscriptions (account_id, plan, status, cancel_at_period_end, updated_at_ms)
         VALUES (?, 'pro', 'active', 0, ?)`,
      ).run(userId, Date.now());

      const relayOk = await worker.fetch(
        new Request("https://vapor.town/api/relay/v1/health", {
          headers: { authorization: bearer },
        }),
        env,
      );
      assert.equal(relayOk.status, 200);
      const relayHealth = (await relayOk.json()) as { ok: boolean; relay: boolean };
      assert.equal(relayHealth.ok, true);
      assert.equal(relayHealth.relay, true);

      // 7b. With Vapor Pro, register an APNs push token
      const badPush = await worker.fetch(
        new Request("https://vapor.town/api/devices/push-token", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: bearer },
          body: JSON.stringify({ apnsToken: "not-hex!" }),
        }),
        env,
      );
      assert.equal(badPush.status, 400);

      const okPush = await worker.fetch(
        new Request("https://vapor.town/api/devices/push-token", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: bearer },
          body: JSON.stringify({
            apnsToken: "a".repeat(64),
            environment: "sandbox",
          }),
        }),
        env,
      );
      assert.equal(okPush.status, 200);


      // 7c. Bearer tokens expire after 90 idle days; use refreshes last_seen at most hourly.
      const lastSeen = () => (db.prepare("SELECT last_seen_at_ms AS v FROM devices WHERE id = ?").get(approvedBody.device.id) as { v: number }).v;
      const setLastSeen = (ms: number) => db.prepare("UPDATE devices SET last_seen_at_ms = ? WHERE id = ?").run(ms, approvedBody.device.id);
      const health = () => worker.fetch(new Request("https://vapor.town/api/relay/v1/health", { headers: { authorization: bearer } }), env);
      const recent = Date.now() - 30 * 60 * 1000;
      setLastSeen(recent);
      assert.equal((await health()).status, 200);
      assert.equal(lastSeen(), recent, "a use within the hour must not write last_seen");
      setLastSeen(Date.now() - 2 * 60 * 60 * 1000);
      assert.equal((await health()).status, 200);
      assert.ok(lastSeen() > Date.now() - 60_000, "a use after an hour refreshes last_seen");
      setLastSeen(Date.now() - 89 * 24 * 60 * 60 * 1000);
      assert.equal((await health()).status, 200);
      setLastSeen(Date.now() - 91 * 24 * 60 * 60 * 1000);
      for (const res of [
        await health(),
        await worker.fetch(new Request("https://vapor.town/api/devices", { headers: { authorization: bearer } }), env),
        await worker.fetch(new Request("https://vapor.town/api/billing/status", { headers: { authorization: bearer } }), env),
        await worker.fetch(new Request("https://vapor.town/api/relay/v1/events", { headers: { authorization: bearer, upgrade: "websocket" } }), env),
      ]) {
        assert.equal(res.status, 401);
        assert.equal(((await res.json()) as { error: { code: string } }).error.code, "DEVICE_TOKEN_EXPIRED");
      }
      // An expired token is not refreshed by being presented, and the session list hides it.
      assert.ok(lastSeen() < Date.now() - 90 * 24 * 60 * 60 * 1000);
      const sessionList = (await (await worker.fetch(new Request("https://vapor.town/api/devices", { headers: { cookie } }), env)).json()) as { devices: unknown[] };
      assert.equal(sessionList.devices.length, 0);
      setLastSeen(Date.now());

      // 8. Revoke device -> Bearer token immediately returns 401
      const revokeRes = await worker.fetch(
        new Request(`https://vapor.town/api/devices/${approvedBody.device.id}`, {
          method: "DELETE",
          headers: { cookie, "content-type": "application/json", origin: "https://vapor.town" },
          body: "{}",
        }),
        env,
      );
      assert.equal(revokeRes.status, 200);

      const afterRevoke = await worker.fetch(
        new Request("https://vapor.town/api/relay/v1/health", {
          headers: { authorization: bearer },
        }),
        env,
      );
      assert.equal(afterRevoke.status, 401);
    } finally {
      db.close();
    }
  });

  it("relays multi-host snapshots, PoolEvents, RPC mutations, and cooldown-deduped APNs pushes in UserPoolDO", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const { pem, publicKey } = await generateTestApnsKeyPair();
      const nowMsRef = { value: 1_750_000_000_000 };

      // Seed a user + iOS device with APNs token
      const accountId = "acc_relay_test";
      db.prepare(
        "INSERT INTO users (id, email, created_at_ms, updated_at_ms) VALUES (?, ?, ?, ?)",
      ).run(accountId, "ios@vapor.town", nowMsRef.value, nowMsRef.value);
      db.prepare(
        `INSERT INTO devices (id, account_id, name, kind, host_id, token_hash, apns_token, apns_environment, last_seen_at_ms, created_at_ms, revoked_at_ms)
         VALUES (?, ?, ?, 'ios', NULL, ?, ?, 'production', ?, ?, NULL)`,
      ).run(
        "dev_ios_1",
        accountId,
        "Ben iPhone",
        "hash_ios_1",
        "b".repeat(64),
        nowMsRef.value,
        nowMsRef.value,
      );

      db.prepare("INSERT INTO subscriptions (account_id, plan, status, updated_at_ms) VALUES (?, 'pro', 'active', ?)").run(accountId, nowMsRef.value);
      for (const [id, hostId] of [["dev_host_1", "mac-studio"], ["dev_host_2", "macbook"]]) {
        db.prepare("INSERT INTO devices (id, account_id, name, kind, host_id, token_hash, last_seen_at_ms, created_at_ms) VALUES (?, ?, ?, 'mac', ?, ?, ?, ?)")
          .run(id!, accountId, id!, hostId!, id!, nowMsRef.value, nowMsRef.value);
      }

      const apnsCalls: Array<{
        url: string;
        headers: Record<string, string>;
        body: Record<string, unknown>;
      }> = [];
      const mockApnsFetch: typeof fetch = async (input, init) => {
        const headersObj: Record<string, string> = {};
        if (init?.headers) {
          new Headers(init.headers).forEach((v, k) => {
            headersObj[k] = v;
          });
        }
        apnsCalls.push({
          url: String(input),
          headers: headersObj,
          body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        });
        return new Response("", { status: 200, headers: { "apns-id": "apns-uuid-1" } });
      };

      const pendingWaitUntils: Promise<unknown>[] = [];
      const flushWaitUntil = async () => { let done = 0; while (done < pendingWaitUntils.length) { const next = pendingWaitUntils.slice(done); done = pendingWaitUntils.length; await Promise.all(next); } };
      const capturedClients: MockWebSocket[] = [];
      const poolDo = new UserPoolDO(
        {
          waitUntil(p) {
            pendingWaitUntils.push(p);
          },
        },
        {
          DB: d1,
          APNS_KEY_P8: pem,
          APNS_KEY_ID: "KEY1234567",
          APNS_TEAM_ID: "TEAM123456",
          APNS_BUNDLE_ID: "town.vapor.ios",
          __fetchImpl: mockApnsFetch,
          __createWebSocketPair: () => {
            const pair = createMockWebSocketPair();
            capturedClients.push(pair[0]);
            return pair;
          },
          __createUpgradeResponse: () => new Response(null, { status: 200 }),
          __nowMs: () => nowMsRef.value,
          __pushCooldownMs: 60_000,
        },
      );

      // Connect two host agents
      await poolDo.fetch(
        new Request(
          "https://vapor.town/api/relay/agent/ws?hostId=mac-studio&hostName=Mac%20Studio",
          {
            headers: {
              upgrade: "websocket",
              "x-vapor-account-id": accountId,
              "x-vapor-device-id": "dev_host_1",
              "x-vapor-host-id": "mac-studio",
            },
          },
        ),
      );
      const host1Ws = capturedClients[0]!;

      await poolDo.fetch(
        new Request(
          "https://vapor.town/api/relay/agent/ws?hostId=macbook&hostName=MacBook%20Air",
          {
            headers: {
              upgrade: "websocket",
              "x-vapor-account-id": accountId,
              "x-vapor-device-id": "dev_host_2",
              "x-vapor-host-id": "macbook",
            },
          },
        ),
      );
      const host2Ws = capturedClients[1]!;

      // Agents send host_hello
      host1Ws.send(
        JSON.stringify({
          type: "host_hello",
          version: "0.2.5",
          accounts: [{ id: "claude-a", provider: "claude", status: "ready" }],
          leases: [{ id: "lease-1", account_id: "claude-a" }],
          tasks: [{ id: "task-1", title: "Build iOS", status: "running" }],
          projects: [{ id: "proj-1", name: "vaportown", path: "/Users/bg/src/vaportown" }],
        }),
      );
      host2Ws.send(
        JSON.stringify({
          type: "host_hello",
          version: "0.2.5",
          accounts: [{ id: "codex-b", provider: "codex", status: "ready" }],
          leases: [],
          tasks: [{ id: "task-2", title: "Fix relay", status: "running" }],
          projects: [{ id: "proj-2", name: "vapor", path: "/Users/bg/src/vapor" }],
        }),
      );

      await flushWaitUntil();
      // Connect client WS -> immediately receives merged snapshot PoolEvent
      const clientMessages: Record<string, unknown>[] = [];
      await poolDo.fetch(
        new Request("https://vapor.town/api/relay/v1/events", {
          headers: { upgrade: "websocket", "x-vapor-account-id": accountId, "x-vapor-device-id": "dev_ios_1" },
        }),
      );
      const clientWs = capturedClients[2]!;
      // Capture initial snapshot sent to clientWs (via peer server -> clientWs)
      // Since clientWs received message synchronously during fetch before listener was attached,
      // check server's sent array directly:
      assert.ok(clientWs.peer!.sent.length >= 1);
      const initialEvent = JSON.parse(clientWs.peer!.sent[0]!) as {
        type: string;
        accounts: unknown[]; leases: unknown[]; generated_at_secs: number;
      };
      assert.equal(initialEvent.type, "snapshot");
      assert.equal(initialEvent.accounts.length, 2);
      assert.equal(initialEvent.leases.length, 1);

      clientWs.addEventListener("message", (ev) => {
        clientMessages.push(JSON.parse(String(ev.data)) as Record<string, unknown>);
      });

      // Verify merged REST endpoints
      const hostsBody = (await (
        await poolDo.fetch(new Request("https://vapor.town/api/relay/v1/hosts"))
      ).json()) as Array<{ host_id: string }>;
      assert.equal(hostsBody.length, 2);

      const tasksBody = (await (
        await poolDo.fetch(new Request("https://vapor.town/api/relay/v1/tasks"))
      ).json()) as Array<{ id: string; host_id: string }>;
      assert.equal(tasksBody.length, 2);
      assert.equal(
        tasksBody.find((t) => t.id === "task-2")?.host_id,
        "macbook",
      );

      const projectsBody = (await (
        await poolDo.fetch(new Request("https://vapor.town/api/relay/v1/projects"))
      ).json()) as Array<{ id: string; host_id: string }>;
      assert.equal(projectsBody.length, 2);

      // Verify RPC routing to owning host (task-2 lives on macbook -> host2Ws)
      const host2RpcReceived: Record<string, unknown>[] = [];
      host2Ws.addEventListener("message", (ev) => {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        if (msg["type"] === "rpc_request") {
          host2RpcReceived.push(msg);
          host2Ws.send(
            JSON.stringify({
              type: "rpc_response",
              request_id: msg["request_id"],
              status: 200,
              body: { ok: true, focused: "task-2" },
            }),
          );
        }
      });

      const focusRes = await poolDo.fetch(
        new Request("https://vapor.town/api/relay/v1/tasks/task-2/focus", {
          method: "POST",
        }),
      );
      assert.equal(focusRes.status, 200);
      assert.deepEqual(await focusRes.json(), { ok: true, focused: "task-2" });
      assert.equal(host2RpcReceived.length, 1);
      assert.equal(host2RpcReceived[0]!["path"], "/v1/tasks/task-2/focus");

      // Send pool_event limit_hit -> fans out to client WS & dispatches APNs push
      host1Ws.send(
        JSON.stringify({
          type: "pool_event",
          event: {
            type: "limit_hit",
            account_id: "claude-a",
            provider: "claude",
          },
        }),
      );
      await flushWaitUntil();

      assert.equal(clientMessages.length, 1);
      assert.equal(clientMessages[0]!["type"], "limit_hit");
      assert.equal(apnsCalls.length, 1);
      assert.equal(
        apnsCalls[0]!.url,
        `https://api.push.apple.com/3/device/${"b".repeat(64)}`,
      );
      assert.equal(apnsCalls[0]!.headers["apns-topic"], "town.vapor.ios");
      assert.equal(apnsCalls[0]!.headers["apns-push-type"], "alert");
      assert.equal(apnsCalls[0]!.headers["apns-priority"], "10");

      // Verify the ES256 JWT signature cryptographically using our generated P-256 public key
      const authHeader = apnsCalls[0]!.headers["authorization"]!;
      assert.ok(authHeader.startsWith("bearer "));
      const jwt = authHeader.slice("bearer ".length);
      const [hPart, pPart, sPart] = jwt.split(".");
      assert.ok(hPart && pPart && sPart);
      const sigBytes = Buffer.from(sPart, "base64url");
      const verified = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        publicKey,
        sigBytes,
        new TextEncoder().encode(`${hPart}.${pPart}`),
      );
      assert.equal(verified, true);

      // Duplicate limit_hit within 60s cooldown must NOT trigger a second APNs push
      host1Ws.send(
        JSON.stringify({
          type: "pool_event",
          event: {
            type: "limit_hit",
            account_id: "claude-a",
            provider: "claude",
          },
        }),
      );
      await flushWaitUntil();
      assert.equal(apnsCalls.length, 1);

      // task_updated (waiting) triggers APNs push, while running does not
      host1Ws.send(
        JSON.stringify({
          type: "pool_event",
          event: {
            type: "task_updated",
            task: { id: "task-1", title: "Build iOS", status: "running" },
          },
        }),
      );
      host1Ws.send(
        JSON.stringify({
          type: "pool_event",
          event: {
            type: "task_updated",
            task: { id: "task-1", status: "waiting", title: "Private title", prompt: "Private request",
              message: "Private reply", attention: { kind: "question", message: "Private choice" },
              host_id: "spoof", host_name: "spoof", showAgentText: true },
          },
        }),
      );
      await flushWaitUntil();
      assert.equal(apnsCalls.length, 2);

      // spec[verify notification.push.no-agent-text]
      const waiting = apnsCalls[1]!.body;
      const aps = waiting["aps"] as Record<string, unknown>;
      assert.doesNotMatch(JSON.stringify(waiting), /Private|spoof/);
      assert.deepEqual(aps["alert"], {
        title: "Session needs you", subtitle: "Mac Studio", body: "Open Sessions to review a question.",
      });
      assert.equal(aps["category"], "VAPOR_TASK");
      assert.deepEqual(waiting["vapor"], {
        eventType: "task_updated", hostId: "mac-studio", taskId: "task-1", status: "waiting",
      });

      host2Ws.send(JSON.stringify({ type: "pool_event", event: {
        type: "task_updated", id: "task-1", state: "waiting", prompt: "Private instructions",
      } }));
      await flushWaitUntil();
      assert.equal(apnsCalls.length, 3);
      const secondMac = apnsCalls[2]!.body;
      const otherAps = secondMac["aps"] as Record<string, unknown>;
      assert.notEqual(aps["thread-id"], otherAps["thread-id"], "A session ID is local to one Mac.");
      assert.doesNotMatch(JSON.stringify(secondMac), /Private|Mac Studio/);
      assert.equal((otherAps["alert"] as Record<string, unknown>)["subtitle"], "MacBook Air");
      assert.equal((secondMac["vapor"] as Record<string, unknown>)["hostId"], "macbook");

      // Open host sockets count as use: their last_seen is refreshed at most hourly.
      const lastSeen = (id: string) => (db.prepare("SELECT last_seen_at_ms AS v FROM devices WHERE id = ?").get(id) as { v: number }).v;
      nowMsRef.value += 2 * 60 * 60 * 1000;
      host1Ws.send(JSON.stringify({ type: "pool_event", event: { type: "task_updated", task: { id: "task-1", title: "Build iOS", status: "running" } } }));
      await flushWaitUntil();
      assert.equal(lastSeen("dev_host_1"), nowMsRef.value);

      // A phone idle for over 90 days gets no pushes; an idle host socket is closed.
      const ninetyOneDaysAgo = nowMsRef.value - 91 * 24 * 60 * 60 * 1000;
      db.prepare("UPDATE devices SET last_seen_at_ms = ? WHERE id IN ('dev_ios_1', 'dev_host_2')").run(ninetyOneDaysAgo);
      host1Ws.send(JSON.stringify({ type: "pool_event", event: { type: "task_updated", task: { id: "task-2", title: "Ship", status: "waiting" } } }));
      await flushWaitUntil();
      assert.equal(apnsCalls.length, 3, "no push to an expired device token");
      assert.equal(host2Ws.closed, true, "expired host token loses its relay socket");
      assert.equal(host1Ws.closed, false);

      // A revoked phone receives nothing even if it has a fresh token.
      db.prepare("UPDATE devices SET last_seen_at_ms = ?, revoked_at_ms = ? WHERE id = 'dev_ios_1'").run(nowMsRef.value, nowMsRef.value);
      host1Ws.send(JSON.stringify({ type: "pool_event", event: { type: "task_updated", id: "task-4", state: "failed" } }));
      await flushWaitUntil();
      assert.equal(apnsCalls.length, 3, "no push to a revoked phone");
      db.prepare("UPDATE devices SET revoked_at_ms = NULL WHERE id = 'dev_ios_1'").run();

      // Without Vapor Pro, alerts stop even for live devices.
      db.prepare("UPDATE devices SET last_seen_at_ms = ? WHERE id = 'dev_ios_1'").run(nowMsRef.value);
      db.prepare("UPDATE subscriptions SET status = 'canceled', plan = 'free' WHERE account_id = ?").run(accountId);
      host1Ws.send(JSON.stringify({ type: "pool_event", event: { type: "task_updated", task: { id: "task-3", title: "Ship", status: "waiting" } } }));
      await flushWaitUntil();
      assert.equal(apnsCalls.length, 3, "no push without entitlement");
    } finally {
      db.close();
    }
  });

  // spec[verify notification.push.no-agent-text] spec[verify notification.browser.private]
  it("uses session state and known reasons without exposing the conversation", () => {
    const base = { id: "one", state: "waiting", title: "Private title", name: "Private alias",
      prompt: "Private prompt", headline: "Private headline", message: "Private message", project: "Private project" };
    const push = (task: Record<string, unknown>) => buildPushForPoolEvent({ type: "task_updated", task }, "one", "Studio");
    for (const [state, title] of [["waiting", "Session needs you"], ["failed", "Session failed"], ["exited", "Session ended"]]) {
      const event = push({ ...base, state });
      assert.ok(event);
      assert.equal(event.notification.title, title);
      assert.doesNotMatch(JSON.stringify(event.notification), /Private|Task /);
    }
    for (const kind of ["question", "auth", "permission", "limit", "error", "Private reason", "__proto__"]) {
      const event = push({ ...base, attention: { kind, message: "Private message" } });
      assert.ok(event);
      assert.match(event.notification.body, /^Open Sessions/);
      assert.doesNotMatch(JSON.stringify(event.notification), /Private|__proto__/);
    }
    const question = push({ ...base, attention: { kind: "question" } });
    assert.equal(question?.notification.body, "Open Sessions to review a question.");
    assert.equal(push({ ...base, state: "working" }), null);
    assert.equal(push({ ...base, state: "idle" }), null);
    const anonymous = push({ state: "waiting", message: "Private" });
    assert.ok(anonymous);
    assert.equal(anonymous.notification.vapor?.["taskId"], undefined, "Do not invent a session destination.");
    for (const id of ["s".repeat(257), "Private prompt", "s\nx"]) {
      assert.equal(push({ ...base, id })?.notification.vapor?.["taskId"], undefined);
    }
    const pair = (host: string, id: string) => buildPushForPoolEvent({ type: "task_updated", id, state: "waiting" }, host, "Studio")!;
    assert.notEqual(pair("one:two", "three").dedupeKey, pair("one", "two:three").dedupeKey);
    assert.notEqual(pair("one-two", "three").notification.threadId, pair("one", "two-three").notification.threadId);
  });

  // spec[verify notification.push.no-agent-text]
  it("keeps event labels out of Pool alerts and preserves provider and host context", () => {
    for (const type of ["handoff_committed", "limit_hit", "reset_eligible"]) {
      const event = buildPushForPoolEvent({ type, provider: "Private provider", account_id: "Private label",
        from_account: "Private source", to_account: "Private destination", reason: "Private reason" }, "mac", "Studio");
      assert.ok(event);
      assert.equal(event.notification.subtitle, "Studio");
      assert.equal(event.notification.vapor?.["hostId"], "mac");
      assert.doesNotMatch(JSON.stringify(event.notification), /Private/);
    }
    const event = buildPushForPoolEvent({ type: "limit_hit", provider: "claude", account_id: "Private" }, "mac", "Studio");
    assert.match(event!.notification.title, /Claude Code/);
    assert.equal(event!.notification.body, "Open Vapor to check available logins.");
    const reset = buildPushForPoolEvent({ type: "reset_eligible" }, "mac", "Studio");
    assert.equal(reset?.notification.title, "Usage reset available");
    assert.equal(reset?.notification.body, "Open Vapor to review the reset.");
    for (const [to_provider, login] of [["codex", "Codex login"], ["Private provider", "login"]]) {
      const handoff = buildPushForPoolEvent({ type: "handoff_committed", to_provider }, "mac", "Studio");
      assert.equal(handoff?.notification.title, "Vapor switched logins");
      assert.equal(handoff?.notification.body, `Open Vapor to check the ${login} in use.`);
    }
  });

  it("caches APNs ES256 JWT for 50 minutes and selects sandbox vs production endpoint", async () => {
    const { pem } = await generateTestApnsKeyPair();
    const config: ApnsConfig = {
      keyP8: pem,
      keyId: "ABC1234567",
      teamId: "XYZ9876543",
      bundleId: "town.vapor.ios",
    };
    const cacheHolder: { current: ApnsJwtCacheEntry | null } = { current: null };

    const jwt1 = await getApnsJwt(config, 1_750_000_000, cacheHolder);
    const jwt2 = await getApnsJwt(config, 1_750_000_000 + 2900, cacheHolder);
    assert.equal(jwt1, jwt2, "JWT should be cached within 50 minutes");

    const jwt3 = await getApnsJwt(config, 1_750_000_000 + 3001, cacheHolder);
    assert.notEqual(jwt1, jwt3, "JWT should refresh after 50 minutes");

    const taskId = "s".repeat(256);
    const ended = buildPushForPoolEvent({ type: "task_updated", id: taskId, state: "exited" }, "mac", "Mac");
    assert.ok(ended);
    let calledUrl = "";
    const res = await sendApnsPush(
      config,
      { apnsToken: "c".repeat(64), environment: "sandbox" },
      ended.notification,
      {
        fetchImpl: async (input, init) => {
          calledUrl = String(input);
          const payload = JSON.parse(String(init?.body)) as { vapor: { taskId: string } };
          assert.equal(payload.vapor.taskId, taskId, "The session ID must reach the phone intact.");
          return new Response("", { status: 200 });
        },
        nowSecs: 1_750_000_000,
        cacheHolder,
      },
    );
    assert.equal(res.ok, true);
    assert.equal(
      calledUrl,
      `https://api.sandbox.push.apple.com/3/device/${"c".repeat(64)}`,
    );

    assert.ok(buildPushForPoolEvent({ type: "reset_eligible", account_id: "a1" }, "h1", "Mac"));
    assert.ok(buildPushForPoolEvent({ type: "handoff_committed", from: "a1", to: "a2" }, "h1", "Mac"));
    assert.equal(buildPushForPoolEvent({ type: "snapshot" }, "h1", "Mac"), null);
  });
});
