// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { enterpriseCalls } from "@vaportown/adapters";
import { parseEnterpriseAction } from "@vaportown/contracts";
import {
  ENTERPRISE_REQUEST_TTL_MS,
  ENTERPRISE_RESEND_DELAY_MS,
  enterpriseStatus,
  isBookingUrl,
  renderEnterpriseEmail,
} from "@vaportown/domain";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

it("admits only a single HTTPS calendar short-link segment and quotes link attributes", () => {
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  const id = fc.array(fc.constantFrom(...alphabet), { minLength: 8, maxLength: 128 }).map((a) => a.join(""));
  fc.assert(fc.property(id, fc.string(), (path, suffix) => {
    const safe = `https://calendar.app.google/${path}`;
    assert.equal(isBookingUrl(safe), true);
    assert.equal(isBookingUrl(`${safe}?${suffix}`), false);
    assert.equal(isBookingUrl(`${safe}/${suffix}`), false);
    assert.equal(isBookingUrl(`https://calendar.app.google@evil.example/${path}`), false);
    assert.equal(isBookingUrl(safe.replace("https:", "http:")), false);
    const message = renderEnterpriseEmail({ from: "sender@example.test", to: "recipient@example.test",
      bookingUrl: `${safe}" onclick="<script>${suffix}` });
    assert.ok(!message.html.includes('" onclick="'));
    assert.ok(!message.html.includes("<script>"));
  }));
});

it("ignores supplied identity, address, and eligibility, and requires versioned cancellation and resend", () => {
  fc.assert(fc.property(fc.jsonValue(), fc.string(), (version, input) => {
    const body = { accountId: input, active: true, to: input, bookingUrl: input, requestedAtMs: version, attemptedAtMs: version };
    assert.deepEqual(parseEnterpriseAction({ ...body, action: "request" }), { action: "request" });
    assert.deepEqual(parseEnterpriseAction({ ...body, action: "cancel" }),
      Number.isSafeInteger(version) ? { action: "cancel", requestedAtMs: version } : null);
    assert.deepEqual(parseEnterpriseAction({ ...body, action: "resend" }),
      Number.isSafeInteger(version) ? { action: "resend", attemptedAtMs: version } : null);
    if (!["request", "cancel", "resend"].includes(input)) assert.equal(parseEnterpriseAction({ ...body, action: input }), null);
  }));
});

it("expires only pending requests and offers explicit retry at the exact cooldown boundary", () => {
  const start = 1_800_000_000_000;
  fc.assert(fc.property(fc.integer({ min: -5, max: 5 }), fc.constantFrom(...["sent", "sending", "failed"] as const),
    (offset, state) => {
      const waiting = enterpriseStatus({ state: "waiting", requestedAtMs: start, attemptedAtMs: null }, start + ENTERPRISE_REQUEST_TTL_MS + offset);
      assert.equal(waiting.state, offset < 0 ? "waiting" : "idle");
      const delivery = enterpriseStatus({ state, requestedAtMs: start, attemptedAtMs: start }, start + ENTERPRISE_RESEND_DELAY_MS + offset);
      assert.equal(delivery.state, state === "sending" && offset >= 0 ? "failed" : state);
      assert.ok("canResend" in delivery);
      assert.equal(delivery.canResend, offset >= 0);
    }));
});

it("D1 accepts one claim per attempt and ignores stale cancellation or completion", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    db.exec("INSERT INTO users VALUES ('owner', 'owner@example.test', 1, 1)");
    const calls = enterpriseCalls(d1, "owner");
    await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 1_000_000_000 }), fc.boolean(), async (at, sent) => {
      db.exec("DELETE FROM enterprise_calls");
      await calls.request(at, at - ENTERPRISE_REQUEST_TTL_MS);
      const pending = await calls.read();
      assert.ok(pending);
      await calls.cancel(at - 1);
      await calls.request(at + 1, at + 1 - ENTERPRISE_REQUEST_TTL_MS);
      assert.equal((await calls.read())?.requestedAtMs, at);
      const claims = await Promise.all([calls.claim(pending, at), calls.claim(pending, at + 1)]);
      assert.equal(claims.filter(Boolean).length, 1);
      const row = await calls.read();
      assert.ok(row && row.attemptedAtMs !== null);
      await calls.finish(row.attemptedAtMs - 1, true);
      await calls.cancel(at);
      assert.equal((await calls.read())?.state, "sending");
      await calls.finish(row.attemptedAtMs, sent);
      await calls.finish(row.attemptedAtMs, !sent);
      assert.equal((await calls.read())?.state, sent ? "sent" : "failed");
      assert.equal(await enterpriseCalls(d1, "unknown").read(), null);
    }), { numRuns: 30 });
  } finally { db.close(); }
});
