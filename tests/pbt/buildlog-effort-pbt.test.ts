// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogPromptEvent, BuildlogTrailReceipt } from "@vaportown/contracts";
import {
  PROMPT_LENGTH_BANDS,
  buildlogDayProfiles,
  promptEffortPoints,
  quantile,
  spearman,
  summarizePromptEffort,
} from "../../packages/domain/src/buildlog-effort.js";

const START = Date.parse("2026-12-04T12:00:00-04:00");
const provider = fc.constantFrom("antigravity", "codex", "claude") as fc.Arbitrary<"antigravity" | "codex" | "claude">;

const capture = fc.array(
  fc.record({
    words: fc.integer({ min: 0, max: 1200 }),
    offsetMs: fc.integer({ min: 0, max: 4 * 86_400_000 }),
    turnSec: fc.option(fc.integer({ min: 0, max: 20_000 }), { nil: undefined }),
    provider,
    receipt: fc.option(fc.record({
      calls: fc.nat(300), workerCalls: fc.nat(20), toolCalls: fc.nat(500),
      microfuel: fc.option(fc.nat(50_000_000), { nil: null }),
    }), { nil: undefined }),
  }),
  { maxLength: 40 },
).map(rows => {
  const events: BuildlogPromptEvent[] = rows.map((row, i) => ({
    id: `s:${START + row.offsetMs}:${i}`, sessionKey: "s", timestamp: "", timestampMs: START + row.offsetMs,
    words: row.words, chars: row.words * 5, provider: row.provider, turnDurationSec: row.turnSec,
  }));
  const receipts: BuildlogTrailReceipt[] = rows.flatMap((row, i) => row.receipt ? [{
    promptId: events[i]!.id, calls: row.receipt.calls, workerCalls: row.receipt.workerCalls, pricedCalls: row.receipt.calls,
    microfuel: row.receipt.microfuel, tokenRecords: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0,
    toolCalls: row.receipt.toolCalls, timedTools: 0, toolMs: 0,
  }] : []);
  return { events, receipts };
});

describe("prompt effort", () => {
  it("bands partition every prompt exactly once", () => {
    fc.assert(fc.property(capture, ({ events, receipts }) => {
      const summary = summarizePromptEffort(events, receipts);
      assert.equal(summary.bands.length, PROMPT_LENGTH_BANDS.length);
      assert.equal(summary.bands.reduce((sum, band) => sum + band.prompts, 0), events.filter(e => e.words > 0).length);
      for (const band of summary.bands) assert.ok(band.workerShare >= 0 && band.workerShare <= 1);
    }));
  });

  it("joins receipts by prompt id and never invents fuel", () => {
    fc.assert(fc.property(capture, ({ events, receipts }) => {
      const points = promptEffortPoints(events, receipts);
      const byId = new Map(receipts.map(r => [r.promptId, r]));
      points.forEach((point, i) => {
        const receipt = byId.get(events[i]!.id);
        assert.equal(point.fuel, receipt && receipt.microfuel !== null ? receipt.microfuel / 1e6 : null);
        assert.equal(point.modelCalls, receipt ? receipt.calls : null);
      });
    }));
  });

  it("quantile lies within the data and the median is order-free", () => {
    fc.assert(fc.property(fc.array(fc.double({ min: -1e6, max: 1e6, noNaN: true }), { minLength: 1, maxLength: 50 }), fc.double({ min: 0, max: 1, noNaN: true }), (values, q) => {
      const v = quantile(values, q)!;
      assert.ok(v >= Math.min(...values) - 1e-9 && v <= Math.max(...values) + 1e-9);
      assert.equal(quantile([...values].reverse(), 0.5), quantile(values, 0.5));
    }));
    assert.equal(quantile([], 0.5), null);
  });

  it("spearman is bounded, symmetric, and 1 for any increasing transform", () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.integer(), fc.integer()), { minLength: 3, maxLength: 40 }), pairs => {
      const x = pairs.map(p => p[0]), y = pairs.map(p => p[1]);
      const rho = spearman(x, y);
      if (rho !== null) {
        assert.ok(rho >= -1 - 1e-9 && rho <= 1 + 1e-9);
        assert.ok(Math.abs(rho - spearman(y, x)!) < 1e-9);
      }
      const distinct = [...new Set(x)];
      if (distinct.length >= 3) assert.ok(Math.abs(spearman(distinct, distinct.map(v => v * 3 + 7))! - 1) < 1e-9);
    }));
  });
});

describe("known values", () => {
  it("quantile interpolates and spearman averages tied ranks", () => {
    assert.equal(quantile([4, 1, 3, 2], 0.5), 2.5);
    assert.equal(quantile([10, 20, 30, 40, 50], 0.9), 46);
    // x ranks [1, 2.5, 2.5, 4]; y ranks [1, 2, 3, 4]; rho = 4.5 / sqrt(4.5 * 5)
    assert.ok(Math.abs(spearman([1, 2, 2, 3], [1, 2, 3, 4])! - 4.5 / Math.sqrt(22.5)) < 1e-12);
    assert.equal(spearman([1, 1, 1], [1, 2, 3]), null);
  });

  it("converts microfuel to fuel and buckets days at the display offset", () => {
    const at = Date.parse("2026-12-05T02:00:00Z");
    const events: BuildlogPromptEvent[] = [{ id: "p", sessionKey: "s", timestamp: "", timestampMs: at, words: 1, chars: 3, turnDurationSec: 90 }];
    const receipts: BuildlogTrailReceipt[] = [{ promptId: "p", calls: 2, workerCalls: 0, pricedCalls: 2, microfuel: 2_500_000, tokenRecords: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, toolCalls: 3, timedTools: 0, toolMs: 0 }];
    const [point] = promptEffortPoints(events, receipts);
    assert.equal(point!.fuel, 2.5);
    assert.equal(point!.turnMinutes, 1.5);
    assert.equal(point!.provider, "antigravity");
    assert.equal(buildlogDayProfiles([], [point!], -240)[0]!.date, "2026-12-04");
    assert.equal(buildlogDayProfiles([], [point!], 0)[0]!.date, "2026-12-05");
    assert.equal(summarizePromptEffort(events, receipts).bands[0]!.prompts, 1);
  });
});

describe("day profiles", () => {
  it("conserve commits, prompts and fuel across local days", () => {
    const commits = fc.array(fc.record({
      repo: fc.constantFrom("vapor", "vaportown", "vapor-mac"),
      timestampMs: fc.integer({ min: START, max: START + 4 * 86_400_000 }),
      insertions: fc.nat(5000), deletions: fc.nat(5000),
    }), { maxLength: 40 });
    fc.assert(fc.property(capture, commits, fc.integer({ min: -720, max: 840 }), ({ events, receipts }, rows, offset) => {
      const points = promptEffortPoints(events, receipts);
      const days = buildlogDayProfiles(rows, points, offset);
      assert.deepEqual(days.map(d => d.date), [...days.map(d => d.date)].sort());
      assert.equal(new Set(days.map(d => d.date)).size, days.length);
      assert.equal(days.reduce((s, d) => s + d.commits, 0), rows.length);
      assert.equal(days.reduce((s, d) => s + d.prompts, 0), points.filter(p => p.words > 0).length);
      assert.equal(days.reduce((s, d) => s + d.changedLines, 0), rows.reduce((s, c) => s + c.insertions + c.deletions, 0));
      const fuel = points.reduce((s, p) => s + (p.fuel ?? 0), 0);
      assert.ok(Math.abs(days.reduce((s, d) => s + d.fuel, 0) - fuel) < 1e-6);
      for (const day of days) assert.equal(day.providers.antigravity + day.providers.codex + day.providers.claude, day.prompts);
    }));
  });
});
