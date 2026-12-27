// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import {
  DEVICE_TOKEN_IDLE_TTL_MS,
  isDeviceTokenLive,
} from "../../apps/web/src/server/billing-store.ts";
import {
  DELETED_ACCOUNT_METADATA_KEY,
  PAST_DUE_EVENT_MAX_AGE_MS,
  isDeletedAccountCustomer,
  pastDueStartMs,
  startedAfterDeletionMark,
} from "../../apps/web/src/server/stripe.ts";
import { buildServerEventBatch } from "../../apps/web/src/server/posthog-capture.ts";

it("expires an idle device at 90 days and a revoked device immediately", () => {
  const device = { lastSeenAtMs: 1_700_000_000_000, revokedAtMs: null };
  const deadline = device.lastSeenAtMs + 90 * 24 * 60 * 60 * 1000;
  assert.equal(isDeviceTokenLive(device, deadline - 1), true);
  assert.equal(isDeviceTokenLive(device, deadline), false);
  assert.equal(isDeviceTokenLive({ ...device, lastSeenAtMs: deadline }, deadline), true);
  assert.equal(isDeviceTokenLive({ ...device, revokedAtMs: deadline - 2 }, deadline - 2), false);
});

it("device tokens expire after 90 idle days and on revocation", () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 2e12 }), fc.integer({ min: 0, max: 2e10 }), fc.option(fc.nat(), { nil: null }), (lastSeenAtMs, idle, revokedAtMs) => {
    assert.equal(isDeviceTokenLive({ lastSeenAtMs, revokedAtMs }, lastSeenAtMs + idle), revokedAtMs === null && idle < DEVICE_TOKEN_IDLE_TTL_MS);
  }), { numRuns: 500 });
});

// spec[verify telemetry.proxy.server-events]
it("server analytics events carry only enumerated properties and never an email", () => {
  fc.assert(fc.property(
    fc.constantFrom("auth_signed_in", "device_paired", "account_deleted", "subscription_activated"),
    fc.dictionary(fc.string({ maxLength: 8 }), fc.oneof(fc.string(), fc.emailAddress(), fc.constantFrom("passkey", "ios", "year"))),
    fc.oneof(fc.string({ minLength: 1 }), fc.emailAddress(), fc.uuid().map(uuid => "acct_" + uuid.replaceAll("-", ""))),
    (event, props, distinctId) => {
      const batch = buildServerEventBatch("phc_x", event as never, distinctId, props, 0, "u");
      if (!/^acct_[0-9a-f]{32}$/.test(distinctId)) { assert.equal(batch, null); return; }
      const sent = (batch!["batch"] as Array<{ properties: Record<string, unknown> }>)[0]!.properties;
      for (const [key, value] of Object.entries(sent)) {
        if (["source", "schema_v", "$geoip_disable", "$lib"].includes(key)) continue;
        assert.ok(["method", "kind", "interval"].includes(key), key);
        assert.ok(!String(value).includes("@"));
      }
      assert.equal(sent["$geoip_disable"], true);
    }), { numRuns: 300 });
});

it("past_due grace starts at the event time, never more than an hour back or in the future", () => {
  fc.assert(
    fc.property(fc.integer({ min: 1_600_000_000_000, max: 2_000_000_000_000 }), fc.integer({ min: -10 * 86_400, max: 10 * 86_400 }), (nowMs, offsetSecs) => {
      const created = Math.floor(nowMs / 1000) + offsetSecs;
      const start = pastDueStartMs(created, nowMs);
      assert.ok(start <= nowMs);
      assert.ok(start >= nowMs - PAST_DUE_EVENT_MAX_AGE_MS);
      if (created * 1000 <= nowMs && created * 1000 >= nowMs - PAST_DUE_EVENT_MAX_AGE_MS) assert.equal(start, created * 1000);
    }),
    { numRuns: 500 },
  );
  assert.equal(pastDueStartMs(Number.NaN, 5_000_000), 5_000_000);
});

it("only a deletion mark for the same account counts as evidence", () => {
  fc.assert(
    fc.property(fc.string(), fc.string(), fc.option(fc.string()), fc.boolean(), (accountId, metaAccount, mark, deleted) => {
      const customer = { deleted, metadata: { account_id: metaAccount, ...(mark === null ? {} : { [DELETED_ACCOUNT_METADATA_KEY]: mark }) } };
      const evidence = isDeletedAccountCustomer(customer, accountId);
      assert.equal(evidence, !deleted && accountId !== "" && metaAccount === accountId && mark !== null && /^\d+$/.test(mark));
    }),
    { numRuns: 500 },
  );
  // The counterexample CI found (seed -1055447198): empty ids on both sides are not a match.
  assert.equal(isDeletedAccountCustomer({ metadata: { account_id: "", [DELETED_ACCOUNT_METADATA_KEY]: "0" } }, ""), false);
  assert.equal(isDeletedAccountCustomer({ metadata: { account_id: "acct_1", [DELETED_ACCOUNT_METADATA_KEY]: "0" } }, "acct_1"), true);
});

it("refunds only subscriptions created at or after the deletion mark", () => {
  fc.assert(
    fc.property(fc.integer({ min: 1_600_000_000_000, max: 2_000_000_000_000 }), fc.integer({ min: -86_400, max: 86_400 }), (markMs, offsetSecs) => {
      const created = Math.floor(markMs / 1000) + offsetSecs;
      const customer = { metadata: { [DELETED_ACCOUNT_METADATA_KEY]: String(markMs) } };
      assert.equal(startedAfterDeletionMark({ created }, customer), offsetSecs >= 0);
      assert.equal(startedAfterDeletionMark({ created }, { metadata: {} }), false);
      assert.equal(startedAfterDeletionMark({}, customer), false);
    }),
    { numRuns: 500 },
  );
});
