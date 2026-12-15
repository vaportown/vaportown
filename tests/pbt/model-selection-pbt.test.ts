// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import {
  CODING_MODELS, filterAndSortModels, formatPct, formatShortUsd, formatWarmTurnUsd, metricCostUsd,
} from "../../apps/web/src/data/model-comparison";
import { chartTargets, TARGET_SIZE } from "../../apps/web/src/lib/model-chart";
import {
  chooseModel, comparisonNote, comparisonParams, readComparison,
} from "../../apps/web/src/lib/model-selection";

const filters = ["all", "claude-code", "codex", "antigravity"] as const;
const metrics = ["benchmark", "warmTurn"] as const;
const slugs = CODING_MODELS.map(m => m.slug);

it("preserves distinct model choices, swaps columns and fills gaps in score order", () => {
  for (const harness of filters) {
    const cohort = filterAndSortModels(harness, "score");
    assert.ok(cohort.length >= 2);
    assert.deepEqual(readComparison({ harness }).pair, cohort.slice(0, 2));
    for (const left of CODING_MODELS) {
      for (const right of CODING_MODELS) {
        const { pair } = readComparison({ harness, model: left.slug, vs: right.slug });
        assert.notEqual(...pair);
        assert.ok(pair.every(m => cohort.includes(m)));
        assert.equal(pair[0], cohort.includes(left) ? left : cohort.find(m => m !== right));
        assert.equal(pair[1], cohort.includes(right) && left !== right ? right : cohort.find(m => m !== pair[0]));
        for (const column of [0, 1] as const) {
          const swapped = chooseModel(pair, column, pair[1 - column]!);
          assert.deepEqual(swapped, [pair[1], pair[0]]);
          for (const model of cohort) {
            const chosen = chooseModel(pair, column, model);
            assert.equal(chosen[column], model);
            assert.notEqual(...chosen);
            if (model !== pair[1 - column]) assert.equal(chosen[1 - column], pair[1 - column]);
          }
        }
      }
    }
  }
});

it("normalizes incomplete, stale and malformed comparisons to safe, stable bookmarks", () => {
  const invalid = fc.oneof(fc.jsonValue(), fc.constantFrom("__proto__", "constructor", "toString"));
  const slug = fc.oneof(fc.constantFrom(...slugs), invalid);
  fc.assert(fc.property(slug, slug, fc.oneof(fc.constantFrom(...filters), invalid),
    fc.oneof(fc.constantFrom(...metrics), invalid), (model, vs, harness, metric) => {
      const current = readComparison({ model, vs, harness, metric, token: "private" });
      const params = comparisonParams(current);
      assert.ok(filters.includes(current.harness));
      assert.ok(metrics.includes(current.metric));
      assert.ok(slugs.includes(params.model) && slugs.includes(params.vs));
      assert.notEqual(params.model, params.vs);
      assert.ok(!("token" in params));
      assert.deepEqual(readComparison(Object.fromEntries(new URLSearchParams(params))), current);
    }));
});

it("compares the displayed precision and flags mixed benchmark versions", () => {
  for (const first of CODING_MODELS) for (const second of CODING_MODELS) {
    if (first === second) continue;
    for (const metric of metrics) {
      const note = comparisonNote({ harness: "all", metric, pair: [first, second] });
      if (first.terminalBenchVersion !== second.terminalBenchVersion) {
        assert.match(note, /different versions/);
        assert.doesNotMatch(note, /higher|lower/);
        continue;
      }
      const score = (value: number) => parseFloat(formatPct(value));
      const delta = score(first.terminalBenchPct) - score(second.terminalBenchPct);
      assert.ok(note.includes(Math.abs(delta).toFixed(1)) && note.includes(delta > 0 ? "higher" : "lower"), note);
      const format = metric === "benchmark" ? formatShortUsd : formatWarmTurnUsd;
      const price = (value: number) => Number(format(value).slice(1));
      const cost = price(metricCostUsd(first, metric)) - price(metricCostUsd(second, metric));
      assert.ok(note.includes(cost === 0 ? "the same" : `${format(Math.abs(cost))} ${cost > 0 ? "more" : "less"}`), note);
    }
  }
});

it("keeps every plotted value at its measured position and separates overlapping tap targets", () => {
  const position = fc.record({ x: fc.integer({ min: 0, max: 100 }), y: fc.integer({ min: 0, max: 80 }) });
  fc.assert(fc.property(fc.array(position, { minLength: 2, maxLength: CODING_MODELS.length }), locations => {
    const points = locations.map(({ x, y }, i) => ({ x, y, model: CODING_MODELS[i]! }));
    const targets = chartTargets(points);
    assert.equal(targets.flatMap(t => t.points).length, points.length);
    for (const [i, p] of points.entries()) {
      assert.equal(p.x, locations[i]!.x);
      assert.equal(p.y, locations[i]!.y);
      assert.equal(targets.filter(t => t.points.includes(p)).length, 1);
    }
    for (const a of targets) for (const b of targets) {
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= TARGET_SIZE);
    }
  }));
});
