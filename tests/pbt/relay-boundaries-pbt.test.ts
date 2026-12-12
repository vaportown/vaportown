// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { validAuthReturn } from "../../apps/web/src/lib/auth-return.ts";
import { forumHostQuery, redactRelayValue } from "../../apps/web/src/server/user-pool-do.ts";
import { isSubscriptionActive, toPublicDeviceView } from "../../apps/web/src/server/billing-store.ts";
import { computeStripeSignatureHmac, verifyStripeWebhookSignature } from "../../apps/web/src/server/stripe.ts";

// spec[verify forum.view.documents]
it("preserves the Forum post and decimal byte offset only for unambiguous thread reads", () => {
  fc.assert(fc.property(fc.string({ minLength: 1 }), fc.stringMatching(/^[A-Za-z0-9_-]{1,128}$/),
    fc.bigInt({ min: 0n, max: (1n << 64n) - 1n }), (project, post, value) => {
      const offset = value.toString();
      const params = new URLSearchParams({ project, thread: "t", host_id: "one", post, offset, unrelated: "omit" });
      const baseline = new URLSearchParams({ project, thread: "t" });
      assert.equal(forumHostQuery(params, false)?.toString(), baseline.toString());
      const page = new URLSearchParams({ project, thread: "t", post, offset });
      assert.equal(forumHostQuery(params, true)?.toString(), page.toString());
      for (const key of ["project", "thread", "host_id", "hostId", "post", "offset"]) {
        const ambiguous = new URLSearchParams(params);
        ambiguous.append(key, "other");
        assert.equal(forumHostQuery(ambiguous, true), null);
      }
    }));
});

it("recursively strips private auth fields without changing public JSON and is idempotent", () => {
  fc.assert(fc.property(fc.jsonValue(), (value) => {
    const input = { config_dir: "/private/auth", payload: value, nested: [{ access_token: "private", refresh_token: "private", authorization: "private", token_hash: "private", status: "ready" }] };
    const before = JSON.stringify(input);
    const clean = redactRelayValue(input);
    const walk = (item: unknown): void => {
      if (!item || typeof item !== "object") return;
      for (const [key, val] of Object.entries(item)) {
        assert.equal(["config_dir", "access_token", "refresh_token", "authorization", "token_hash"].includes(key.toLowerCase()), false);
        walk(val);
      }
    };
    walk(clean); assert.deepEqual(redactRelayValue(clean), clean); assert.equal(JSON.stringify(input), before);
  }), { numRuns: 150 });
});

it("subscription status admits only the explicitly supported active states", () => {
  fc.assert(fc.property(fc.string(), (status) => {
    assert.equal(isSubscriptionActive(status), status === "active" || status === "trialing");
  }), { numRuns: 200 });
});

it("public device views never expose bearer or APNs credential material", () => {
  fc.assert(fc.property(fc.string(), fc.string(), (tokenHash, apnsToken) => {
    const view = toPublicDeviceView({ id: "id", accountId: "owner", name: "Phone", kind: "ios", hostId: null, tokenHash, apnsToken, apnsEnvironment: "sandbox", lastSeenAtMs: 1, createdAtMs: 1, revokedAtMs: null });
    assert.deepEqual(Object.keys(view).sort(), ["id", "name", "kind", "hostId", "hasPushToken", "apnsEnvironment", "lastSeenAtMs", "createdAtMs"].sort());
    assert.equal(view.hasPushToken, Boolean(apnsToken));
  }), { numRuns: 150 });
});

it("signed webhook bytes cannot be replaced by arbitrary alternate payloads", async () => {
  await fc.assert(fc.asyncProperty(fc.string(), fc.string(), async (body, suffix) => {
    const secret = "fixture-signing-key", now = 1750000000;
    const sig = await computeStripeSignatureHmac(`${now}.${body}`, secret);
    assert.equal(await verifyStripeWebhookSignature(body, `t=${now},v1=${sig}`, secret, now), true);
    assert.equal(await verifyStripeWebhookSignature(body + suffix + "!", `t=${now},v1=${sig}`, secret, now), false);
    assert.equal(await verifyStripeWebhookSignature(body, `t=${now},v1=${sig}`, secret, now + 301), false);
  }), { numRuns: 75 });
});

it("auth return destinations cannot become external or arbitrary routes", () => {
  fc.assert(fc.property(fc.string(), (path) => {
    const safe = validAuthReturn(path);
    if (safe) assert.ok(/^\/account(?:\?enterprise=1)?$/.test(safe) || /^\/pricing\?checkout=resume(?:&plan=(?:annual|monthly))?$/.test(safe) || /^\/device\?code=[A-Z2-9]{4}-[A-Z2-9]{4}(?:&client=ios)?$/.test(safe));
  }), { numRuns: 200 });
  for (const plan of ["annual", "monthly"]) {
    const path = `/pricing?checkout=resume&plan=${plan}`;
    assert.equal(validAuthReturn(path), path);
    assert.equal(validAuthReturn(`${path}&next=//evil.test`), null);
  }
  for (const path of ["/account?enterprise=1", "/device?code=ABCD-EFGH&client=ios"]) assert.equal(validAuthReturn(path), path);
  for (const bad of ["//evil.test", "https://evil.test", "/admin", "/device?code=ABCD-EFGH&next=//evil.test", "/pricing?checkout=resume&plan=trial", "/account?enterprise=1&next=/admin"]) assert.equal(validAuthReturn(bad), null);
});
