// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { it } from "node:test";
import { strict as assert } from "node:assert";
import fc from "fast-check";
import { estimate, loads } from "../../scripts/estimate-sync-cost.mjs";
import { limits } from "../../apps/web/src/server/sync-admission.ts";
import { SYNC_D1_MAX_BYTES, SYNC_R2_MAX_BYTES } from "../../packages/contracts/src/index.ts";

it("charges the paid minimum and duration overage once for the entire deployment", () => {
  const one = estimate({ accounts: 1, profile: "connected" });
  assert.equal(one.provider, 5);
  assert.equal(one.liveGbSeconds, 342835.2);
  assert.equal(one.processing, .66);
  const two = estimate({ accounts: 2, profile: "connected" });
  assert.equal(two.charges.doDuration, 12.5);
  assert.equal(two.provider, 17.5);
  assert.equal(two.perPayer, .59);
  assert.equal(estimate({ accounts: 2 }).perPayer, 6.84);
  assert.equal(estimate({ accounts: 2, paying: 1, profile: "connected" }).contribution, -8.16);
  assert.equal(estimate({ accounts: 2, paying: 0 }).perPayer, null);
  assert.equal(estimate({ accounts: 1, profile: "busy" }).charges.r2, .0185);
});

it("keeps the capacity scenarios tied to the SQL, R2, request and verification limits", () => {
  for (const load of Object.values(loads)) assert.ok(load.admissionWrites >= 3 * load.liveMessages);
  for (const load of [loads.busy, loads.stress]) {
    assert.equal(load.sqlBytes, SYNC_D1_MAX_BYTES);
    assert.equal(load.r2Bytes, SYNC_R2_MAX_BYTES);
    assert.equal(load.http, limits.requests);
    assert.equal(load.classA + load.classB, limits.blobRequests + limits.blobChecks);
    assert.equal(load.writes, limits.writeRows);
    assert.equal(load.reads, limits.readRows);
  }
  for (const bad of [{ activeHours: -1 }, { activeHours: 745 }, { paying: 3, accounts: 2 }, { profile: "constructor" }]) {
    assert.throws(() => estimate(bad));
  }
});

it("never charges for sleeping time or repeats the minimum with each extra payer", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 20000 }), fc.integer({ min: 0, max: 743 }),
    fc.constantFrom("d1", "native"), fc.constantFrom(...Object.keys(loads)), (accounts, activeHours, backend, profile) => {
      const input = { accounts, activeHours, backend, profile };
      const a = estimate(input);
      assert.ok(a.provider >= 5);
      assert.ok(estimate({ ...input, activeHours: activeHours + 1 }).provider >= a.provider);
      assert.equal(estimate({ ...input, activeHours: 0 }).charges.doDuration, 0);
      assert.equal(estimate({ ...input, priceCents: 2000 }).provider, a.provider);
      assert.equal(estimate({ ...input, paying: 0 }).provider, a.provider);
      assert.equal(estimate({ ...input, backend: "native" }).charges.r2, a.charges.r2);
    }));
});
