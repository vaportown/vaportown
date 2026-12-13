// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { computeAgentCostEstimate } from "../../apps/web/src/data/tools/catalog";

function cost(modelId: string, context: number, hit = 0, seed = 0) {
  return computeAgentCostEstimate({
    modelId,
    turnsPerDay: 1,
    activeDaysPerMonth: 1,
    contextTokensPerTurn: context,
    outputTokensPerTurn: 1_000,
    cacheHitPct: hit,
    cacheSeedSharePct: seed,
  });
}

it("reproduces the Opus pricing article with mutually exclusive token counts", () => {
  const sample = cost("claude-opus-5-5", 100_000, 90, 5);
  assert.equal(sample.blendedTurnUsd.toFixed(3), "0.083");
  assert.equal(sample.coldTurnUsd.toFixed(3), "0.420");
  assert.equal(sample.blendedTurnFuel.toFixed(1), "8.3");
});

it("changes both input and output rates only above the published GPT tier", () => {
  for (const size of [271_999, 272_000, 272_001]) {
    const result = cost("gpt-6.2-sol", size);
    const expected = size > 272_000 ? (size * 4 + 15_000) : (size * 2 + 10_000);
    assert.equal(Math.round(result.blendedTurnUsd * 1_000_000), expected);
  }
});

it("uses the published base rate for untiered models and treats unsupported cache writes as fresh input", () => {
  fc.assert(fc.property(fc.integer({ min: 200_001, max: 1_000_000 }), (context) => {
    const opus = cost("claude-opus-5-5", context);
    assert.equal(Math.round(opus.coldTurnUsd * 1_000_000), context * 4 + 20_000);
    const neon = cost("gemini-4-neon", context, 70, 15);
    assert.equal(neon.blendedTurnUsd, cost("gemini-4-neon", context, 70).blendedTurnUsd);
    assert.equal(neon.isLongContext, false);
  }));
});
