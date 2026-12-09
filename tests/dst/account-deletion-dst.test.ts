// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "node:test";
import { runAccountDeletion } from "../../apps/web/src/server/account-deletion.ts";
import {
  PAST_DUE_GRACE_MS,
  createInMemoryBillingStore,
  isDeviceTokenLive,
  isEntitled,
} from "../../apps/web/src/server/billing-store.ts";

/**
 * Seeded account deletion with faults injected before and after every step's
 * effect (a lost acknowledgement), interleaved with late billing webhooks,
 * clock jumps across the past_due grace window, and a Stripe Checkout that the
 * customer may complete at any moment, including mid-deletion. Invariants
 * hold on every tick and repeated deletion converges.
 */
async function replay(seed: number): Promise<string> {
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state; };
  const store = createInMemoryBillingStore();
  const account = "acct_dst";
  let now = 1_000_000;
  let stripeChargeable = true, accountRow = true, syncData = true, sockets = 2;
  let checkout: "none" | "open" | "complete" | "expired" = "none";
  let webhookPending = false;
  /** The Stripe customer's deletion mark, set first in the billing step. */
  let marked = false;
  // Stripe's side: the customer may pay an open Checkout at any time.
  const maybeCompleteCheckout = () => {
    if (checkout === "open" && random() % 3 === 0) { checkout = "complete"; stripeChargeable = true; webhookPending = true; }
  };
  const processWebhook = async () => {
    if (!webhookPending) return;
    webhookPending = false;
    if (accountRow && (await store.accountExists(account))) {
      // Reconciliation re-reads Stripe, so it records Stripe's current state.
      await store.upsertSubscription({ accountId: account, plan: stripeChargeable ? "pro" : "free", status: stripeChargeable ? "active" : "canceled", updatedAtMs: now });
    } else if (marked) {
      stripeChargeable = false; // only a marked customer's subscription is canceled
    }
  };
  for (let i = 0; i < 3; i++) {
    await store.insertDevice({ id: `dev_${i}`, accountId: account, name: "d", kind: "ios", hostId: null, tokenHash: `h${i}`,
      apnsToken: null, apnsEnvironment: null, lastSeenAtMs: now, createdAtMs: now, revokedAtMs: null });
  }
  await store.upsertSubscription({ accountId: account, plan: "pro", status: "past_due", pastDueSinceMs: now, stripeCustomerId: "cus", stripeSubscriptionId: "sub", updatedAtMs: now });
  const trace: unknown[] = [];
  const faulty = async (effect: () => Promise<void> | void) => {
    maybeCompleteCheckout();
    const roll = random() % 6;
    if (roll === 0) throw new Error("seeded fault before commit");
    await effect();
    if (roll === 1) throw new Error("seeded fault after commit (lost ack)");
  };
  let completed = false;
  for (let tick = 0; tick < 60 && !completed; tick++) {
    const action = random() % 6;
    if (action === 0) {
      now += (random() % 3) * (PAST_DUE_GRACE_MS / 2);
    } else if (action === 1 && webhookPending) {
      await processWebhook();
    } else if (action === 1 && accountRow && (await store.accountExists(account))) {
      // A webhook reconciliation for a live account may still write billing state.
      await store.upsertSubscription({ accountId: account, status: stripeChargeable ? "past_due" : "canceled", updatedAtMs: now });
    } else if (action === 4) {
      maybeCompleteCheckout();
    } else if (action === 5 && accountRow && checkout !== "open") {
      checkout = "open";
    } else {
      const result = await runAccountDeletion({
        cancelBilling: () => faulty(async () => {
          // Mark the customer, expire an open Checkout; a completed one is canceled with the rest.
          marked = true;
          if (checkout === "open") checkout = "expired";
          stripeChargeable = false;
          // Mirrors the DO: local billing state is only updated while a row exists.
          if (await store.getSubscriptionByAccountId(account)) {
            await store.upsertSubscription({ accountId: account, plan: "free", status: "canceled", updatedAtMs: now });
          }
        }),
        revokeDevices: () => faulty(async () => { await store.revokeAllDevices(account, now); }),
        closeSockets: () => faulty(() => { sockets = 0; }),
        deleteSyncData: () => faulty(() => { syncData = false; }),
        deleteAccountRows: async () => {
          await faulty(() => { accountRow = false; store.forgetAccount(account); });
          return true;
        },
      });
      if (result.ok) completed = true;
      else {
        // Ordering invariant: a failure at step N means steps after N had no effect yet on a first pass.
        if (result.failedStep === "billing" && stripeChargeable) assert.equal(accountRow, true, `seed=${seed}`);
      }
    }
    const sub = await store.getSubscriptionByAccountId(account);
    const devices = await store.listActiveDevicesByAccount(account);
    if (!accountRow) {
      assert.ok(!stripeChargeable || webhookPending, `seed=${seed} tick=${tick}: deleted account chargeable with no pending cancellation`);
      assert.notEqual(checkout, "open", `seed=${seed} tick=${tick}: open checkout outlived the account`);
      assert.equal(syncData, false, `seed=${seed} tick=${tick}: sync data outlived the account`);
      assert.equal(sockets, 0, `seed=${seed} tick=${tick}: socket outlived the account`);
      assert.equal(sub, null, `seed=${seed} tick=${tick}: billing row outlived the account`);
      assert.equal(devices.length, 0);
    }
    if (!stripeChargeable && !webhookPending) assert.equal(isEntitled(sub, now), false, `seed=${seed} tick=${tick}: entitlement after cancellation`);
    if (sub?.status === "past_due" && sub.plan === "pro") {
      assert.equal(isEntitled(sub, now), now < (sub.pastDueSinceMs ?? -Infinity) + PAST_DUE_GRACE_MS);
    }
    if (sockets === 0) assert.equal(devices.some((d) => isDeviceTokenLive(d, now)), false, `seed=${seed} tick=${tick}: sockets closed before tokens were revoked`);
    trace.push({ tick, now, stripeChargeable, accountRow, syncData, sockets, sub, devices: devices.length, checkout, webhookPending });
  }
  // Deletion always converges when retried without faults.
  if (accountRow) {
    const result = await runAccountDeletion({
      cancelBilling: async () => { marked = true; if (checkout === "open") checkout = "expired"; stripeChargeable = false; },
      revokeDevices: async () => { await store.revokeAllDevices(account, now); },
      closeSockets: async () => { sockets = 0; },
      deleteSyncData: async () => { syncData = false; },
      deleteAccountRows: async () => { accountRow = false; store.forgetAccount(account); return true; },
    });
    assert.equal(result.ok, true);
  }
  await processWebhook();
  assert.equal(accountRow || stripeChargeable || syncData || sockets > 0, false, `seed=${seed}: deletion did not converge`);
  return createHash("sha256").update(JSON.stringify(trace)).digest("hex");
}

it("account deletion converges under seeded faults, lost acknowledgements, late webhooks and checkout races", async () => {
  const seeds = process.env.DST_SEED ? [Number(process.env.DST_SEED)] : Array.from({ length: 60 }, (_, i) => 1701 + i);
  for (const seed of seeds) assert.equal(await replay(seed), await replay(seed), `non-deterministic seed ${seed}`);
});
