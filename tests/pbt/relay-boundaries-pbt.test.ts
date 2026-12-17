// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { buildPushForPoolEvent } from "../../apps/web/src/server/apns.ts";
import { validAuthReturn } from "../../apps/web/src/lib/auth-return.ts";
import { agentHostId, forumHostQuery, parseHarnessAction, redactRelayValue } from "../../apps/web/src/server/user-pool-do.ts";
import { isSubscriptionActive, toPublicDeviceView } from "../../apps/web/src/server/billing-store.ts";
import { computeStripeSignatureHmac, verifyStripeWebhookSignature } from "../../apps/web/src/server/stripe.ts";

it("accepts one exact host identifier under either supported spelling", () => {
  fc.assert(fc.property(
    fc.constantFrom("hostId", "host_id"),
    fc.stringMatching(/^[a-zA-Z0-9_.-]{1,60}$/),
    fc.string(),
    (key, host, other) => {
      const params = new URLSearchParams({ [key]: host, hostName: other });
      assert.equal(agentHostId(params, host), host);
      assert.equal(agentHostId(params, null), null);
      assert.equal(agentHostId(new URLSearchParams({ [key]: ` ${host}` }), host), null);
      assert.equal(agentHostId(params, other), other === host ? host : null);
      for (const alias of ["hostId", "host_id"]) {
        const repeated = new URLSearchParams(params);
        repeated.append(alias, other);
        assert.equal(agentHostId(repeated, host), null);
      }
    },
  ), { numRuns: 100 });
});

it("routes harness actions only when the host appears once across query and body", () => {
  fc.assert(fc.property(
    fc.constantFrom("hostId", "host_id"),
    fc.constantFrom("hold" as const, "unhold" as const, "claim-reset" as const, "remove" as const),
    fc.stringMatching(/^[a-zA-Z0-9_.:+-]{1,200}$/),
    fc.string(),
    (key, action, host, other) => {
      const empty = new URLSearchParams();
      const params = new URLSearchParams({ [key]: host });
      const reason = action === "hold" ? { reason: other } : {};
      assert.equal(parseHarnessAction(action, params, JSON.stringify(reason))?.host, host);
      assert.equal(parseHarnessAction(action, empty, JSON.stringify({ ...reason, [key]: host }))?.host, host);
      assert.equal(parseHarnessAction(action, empty, "")?.host, null);
      for (const alias of ["hostId", "host_id"]) {
        const repeated = new URLSearchParams(params);
        repeated.append(alias, other);
        assert.equal(parseHarnessAction(action, repeated, ""), null);
        assert.equal(parseHarnessAction(action, params, JSON.stringify({ [alias]: other })), null);
      }
      for (const invalid of ["", " " + host, host + "\n", host + "\0", host.padEnd(257, "a")]) {
        assert.equal(parseHarnessAction(action, empty, JSON.stringify({ [key]: invalid })), null);
        assert.equal(parseHarnessAction(action, new URLSearchParams({ [key]: invalid }), ""), null);
      }
    },
  ), { numRuns: 100 });
});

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
    if (safe) assert.ok(/^\/account(?:\?(?:enterprise|ios)=1)?$/.test(safe) || /^\/pricing\?checkout=resume(?:&plan=(?:annual|monthly))?$/.test(safe) || /^\/device\?code=[A-Z2-9]{4}-[A-Z2-9]{4}(?:&client=ios)?$/.test(safe));
  }), { numRuns: 200 });
  for (const plan of ["annual", "monthly"]) {
    const path = `/pricing?checkout=resume&plan=${plan}`;
    assert.equal(validAuthReturn(path), path);
    assert.equal(validAuthReturn(`${path}&next=//evil.test`), null);
  }
  for (const path of ["/account?enterprise=1", "/account?ios=1", "/device?code=ABCD-EFGH&client=ios"]) assert.equal(validAuthReturn(path), path);
  fc.assert(fc.property(fc.constantFrom("ios", "IOS", "iOS", "ios[]", "%69os"), fc.constantFrom("1", "01", "true", "%31"),
    fc.constantFrom("", "&ios=1", "&next=//evil.test", "#other"), (name, value, suffix) => {
      const path = `/account?${name}=${value}${suffix}`;
      assert.equal(validAuthReturn(path), path === "/account?ios=1" ? path : null);
    }));
  for (const bad of ["//evil.test", "https://evil.test", "/admin", "/device?code=ABCD-EFGH&next=//evil.test", "/pricing?checkout=resume&plan=trial", "/account?enterprise=1&next=/admin", "/account?ios=1&next=/admin", "/account?ios=2"]) assert.equal(validAuthReturn(bad), null);
});

// spec[verify notification.push.no-agent-text]
it("changing private fields cannot change a session alert or its destination", () => {
  fc.assert(fc.property(
    fc.constantFrom("waiting", "exited", "failed"),
    fc.constantFrom("question", "auth", "permission", "limit", "error", "unknown"),
    fc.string(), fc.boolean(),
    (state, kind, text, nested) => {
      const render = (extra: Record<string, unknown>) => {
        const task = { id: "s", state, attention: { kind }, ...extra };
        return buildPushForPoolEvent({ type: "task_updated", ...(nested ? { task } : task) }, "h", "Office");
      };
      const original = render({});
      assert.ok(original);
      assert.deepEqual(render({
        title: text, name: text, prompt: text, message: text, headline: text, summary: text, cwd: text,
        host_name: text, host_id: text, attention: { kind, message: text }, approval: { rationale: text },
        showAgentText: true, includePreview: true, private: true,
      }), original);
    },
  ), { numRuns: 100 });
});
