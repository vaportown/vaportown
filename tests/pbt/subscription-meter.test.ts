// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { usageStudy } from "../../apps/web/src/data/blog/subscription-study.js";
import { meterFields, readMeter, thirtyDays, weeklyProjection } from "../../apps/web/src/data/blog/weekly-meter.js";
import { computeAgentCostEstimate } from "../../apps/web/src/data/tools/catalog.js";

const { claude, codex, google, benchmark } = usageStudy;
const initial = meterFields(google.primary[1]);

it("keeps the full meter separate from a partial observation and a monthly estimate", () => {
  const short = weeklyProjection(google.primary[1]);
  assert.equal(short.points, 4.2);
  assert.equal(short.factor.toFixed(2), "23.81");
  assert.equal(short.perPoint.toFixed(2), "19.75");
  assert.equal(short.fullUsd.toFixed(2), "1975.24");
  assert.equal(short.monthUsd.toFixed(2), "8465.31");
  const longer = readMeter({ ...initial, end: "8.48", apiUsd: "124.44" }, false);
  assert.ok(longer.result);
  assert.equal(longer.result.monthUsd.toFixed(2), (short.monthUsd * 0.75).toFixed(2));
  assert.equal(weeklyProjection(google.primary[0]).monthUsd.toFixed(2), "8576.87");
  assert.equal(weeklyProjection(google.other).perPoint.toFixed(2), "3.36");
  assert.equal(weeklyProjection(claude.fable).fullUsd, 514);
  assert.equal(weeklyProjection(claude.mixed).monthUsd.toFixed(0), "8897");
  assert.equal(thirtyDays(claude.pool.apiUsd * 200 / claude.pool.feeUsd).toFixed(0), "9101");
});

it("counts one shared Codex reset once and preserves the endpoints used for the projections", () => {
  const shared = codex.windows.flatMap(row => row.shared);
  const solo = codex.windows.reduce((n, row) => n + row.solo, 0);
  assert.equal(solo + shared.length, 10);
  assert.equal(solo + shared.reduce((n, row) => n + row.subscriptions, 0), 12);
  assert.equal(codex.completedWindows - solo - shared.length, 6);
  assert.deepEqual(codex.windows.map(row => row.apiUsd.map(n => Math.round(thirtyDays(n)))),
    [[9656, 12351], [7466, 8884], [6077, 7809], [4791]]);
  assert.deepEqual(benchmark.rows.map(row => row.api), [11726, 2460, 10436, 3477, 4484, 3538]);
});

it("reproduces the paired Astra receipts with the request calculator", () => {
  const input = {
    modelId: "gpt-6.2-astra", activeDaysPerMonth: 1, turnsPerDay: 1,
    cacheSeedSharePct: 0, contextTokensPerTurn: 100000, outputTokensPerTurn: 1000,
  };
  for (const [cacheHitPct, microfuel] of [[0, 84000000], [99.2, 8608000]] as const) {
    const cost = computeAgentCostEstimate({ ...input, cacheHitPct });
    assert.equal(Math.round(cost.blendedTurnFuel * 1e6), microfuel);
  }
});

it("distinguishes no observation from zero and refuses an interruption or a reversed reading", () => {
  assert.equal(readMeter({ ...initial, apiUsd: "0" }, false).result?.monthUsd, 0);
  assert.equal(readMeter({ ...initial, apiUsd: "0.00000001" }, false).result?.points, 4.2);
  for (const invalid of ["", "   ", "x", "NaN", "Infinity", "-1", "1,2", "3e4", "0x10", "1.".repeat(3)]) {
    for (const field of ["start", "end", "apiUsd", "feeUsd"]) {
      assert.equal(readMeter({ ...initial, [field]: invalid }, false).field, field);
    }
  }
  for (const change of [{ start: "4.28" }, { end: "0" }, { end: "100.01" },
    { end: "4.281" }, { feeUsd: "0" }, { feeUsd: "1.005" }, { apiUsd: "1.000000001" },
    { apiUsd: "1".repeat(400) }, { apiUsd: "100000000000", start: "0", end: "0.01" }]) {
    assert.ok(readMeter({ ...initial, ...change }, false).error);
  }
  assert.equal(readMeter(initial, true).result, undefined);
  assert.ok(readMeter(initial, false).result);
});

it("reconstructs any interval in basis points and scales the estimate by the observed fraction", () => {
  fc.assert(fc.property(
    fc.integer({ min: 0, max: 9999 }), fc.integer({ min: 1, max: 10000 }),
    fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: 1, max: 1_000_000 }),
    (start, width, cents, feeCents) => {
      const end = Math.min(10000, start + width);
      const sample = { start: start / 100, end: end / 100, apiUsd: cents / 100, feeUsd: feeCents / 100 };
      const fields = meterFields(sample);
      const { result } = readMeter(fields, false);
      assert.ok(result);
      assert.equal(result.points, (end - start) / 100);
      assert.equal(Math.round(result.fullUsd * (end - start) / 100), cents);
      assert.equal(Math.round(result.multiple * feeCents * (end - start) * 7 / 300000), cents);
      assert.ok(readMeter({ ...fields, start: fields.end, end: fields.start }, false).error);
      assert.ok(readMeter(fields, true).error);
    },
  ));
});
