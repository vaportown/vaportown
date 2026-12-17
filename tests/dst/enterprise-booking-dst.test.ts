// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { enterpriseCalls } from "@vaportown/adapters";
import type { EnterpriseAction } from "@vaportown/contracts";
import { ENTERPRISE_RESEND_DELAY_MS, enterpriseStatus } from "@vaportown/domain";
import { PAST_DUE_GRACE_MS, createD1BillingStore } from "../../apps/web/src/server/billing-store.ts";
import { updateEnterpriseCall } from "../../apps/web/src/server/enterprise.ts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

// spec[verify vapor-pro.active.grace]
async function replay(seed: number) {
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state; };
  const { db, d1 } = createSqliteD1Shim();
  const account = "owner";
  const calls = enterpriseCalls(d1, account);
  const store = createD1BillingStore(d1);
  let now = 1_800_000_000_000;
  const trace = [];
  let sends = 0;
  let failAfterSend = false;
  const env = {
    DB: d1, EMAIL_FROM: "sender@example.test", ENTERPRISE_BOOKING_URL: "https://calendar.app.google/fixtureOnly",
    SEND_EMAIL: { async send(input: unknown) {
      assert.equal((input as { to: string }).to, "owner@example.test");
      sends++;
      if (failAfterSend) throw new Error("Acknowledgement lost");
    } },
  };
  try {
    db.exec("INSERT INTO users VALUES ('owner', 'owner@example.test', 1, 1)");
    await updateEnterpriseCall(env, account, { action: "request" }, now);
    assert.equal(sends, 0);
    // Simulate a worker stopping after a durable send claim. Lost acknowledgements
    // must never let a webhook send a second copy without the customer's consent.
    if (random() % 2) await calls.claim((await calls.read())!, now);
    for (let tick = 0; tick < 14; tick++) {
      now += Math.floor(ENTERPRISE_RESEND_DELAY_MS / 2) + 1;
      const stage = random() % 5;
      const status = ["active", "trialing", "past_due", "past_due", "canceled"][stage]!;
      const plan = random() % 4 === 0 ? "free" : "pro";
      const eligible = plan === "pro" && stage <= 2;
      await store.upsertSubscription({
        accountId: account, plan, status, updatedAtMs: now,
        pastDueSinceMs: status === "past_due" ? now - PAST_DUE_GRACE_MS + (stage === 2 ? 1 : 0) : null,
      });
      const before = enterpriseStatus(await calls.read(), now);
      const explicit = "canResend" in before && before.canResend && random() % 3 !== 0;
      const action: EnterpriseAction = explicit
        ? { action: "resend", attemptedAtMs: before.attemptedAtMs }
        : { action: "request" };
      const allowed = eligible && (before.state === "waiting" || explicit);
      failAfterSend = random() % 3 === 1;
      const previous = sends;
      const race = [action, null, action, null];
      await Promise.all(race.map((input) => updateEnterpriseCall(env, account, input, now)));
      const after = enterpriseStatus(await calls.read(), now);
      assert.equal(sends - previous, Number(allowed), `unexpected delivery seed=${seed} tick=${tick}`);
      if (allowed) assert.equal(after.state, failAfterSend ? "failed" : "sent");
      else assert.deepEqual(after, before);
      trace.push([stage, plan, after.state, sends]);
    }
    return trace;
  } finally { db.close(); }
}

it("replays duplicate webhook races, expired grace, interrupted claims, and lost mail acknowledgements", async () => {
  const seeds = process.env.DST_SEED ? [Number(process.env.DST_SEED)] : Array.from({ length: 18 }, (_, i) => 1701 + i);
  for (const seed of seeds) assert.deepEqual(await replay(seed), await replay(seed), `seed=${seed}`);
});
