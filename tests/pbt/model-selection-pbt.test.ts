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
  const ref = CODING_MODELS[0]!;
  for (const alternate of [{ terminalBenchVersion: "4.0" as const }, { terminalBenchTrials: 329 }]) {
    const note = comparisonNote({ harness: "all", metric: "benchmark", pair: [ref, { ...ref, ...alternate }] });
    assert.match(note, /different versions|330 attempts/);
    assert.doesNotMatch(note, /higher|lower|more|less/);
  }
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
      if (delta === 0) assert.match(note, /matched the pass rate/);
      else assert.ok(note.includes(Math.abs(delta).toFixed(1)) && note.includes(delta > 0 ? "higher" : "lower"), note);
      if (metric === "benchmark" && [first, second].some(m => m.pricedTrials !== m.terminalBenchTrials)) {
        assert.match(note, /partial trial prices/);
        assert.doesNotMatch(note, /more|less|the same/);
        continue;
      }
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

import {
  calculatorModel, calculatorSelection, CALCULATOR_MODELS, COMPARISON_MODELS, rateSelection, studyLink,
} from "../../apps/web/src/data/aicharts";
import { AGENT_RATE_MODELS } from "../../apps/web/src/data/tools/rates";

it("resolves every aicharts pair in order and every calculator model to its own price row", () => {
  assert.deepEqual([...COMPARISON_MODELS].sort(), CODING_MODELS.map(m => m.slug).sort());
  assert.deepEqual([...CALCULATOR_MODELS].sort(), AGENT_RATE_MODELS.map(m => calculatorModel(m.id)).sort());
  for (const model of CALCULATOR_MODELS) {
    const search = "?from=aicharts&placement=model&model=" + model;
    assert.deepEqual(calculatorSelection(search), {
      model, invalid: false, landing: { placement: "model", model },
    });
    assert.equal(calculatorSelection("?model=" + model).landing, undefined);
    assert.equal(calculatorSelection(search + "&model=" + model).invalid, true);
  }
  for (const first of CODING_MODELS) for (const second of CODING_MODELS) {
    if (first === second) continue;
    const model = first.slug, vs = second.slug, metric = "warmTurn";
    const search = new URLSearchParams({ from: "aicharts", placement: "pair", model, vs, metric });
    const selected = readComparison(Object.fromEntries(search));
    assert.deepEqual(selected.pair, [first, second]);
    assert.deepEqual(rateSelection("?" + search, model, vs, selected.metric),
      { invalid: false, landing: { placement: "pair", model, other: vs } });
    const link = new URL(studyLink(model, vs));
    assert.deepEqual(Object.fromEntries(link.searchParams), { first: model, other: vs });
    assert.equal(link.pathname, "/studies/2026-12-20/retry-or-switch");
    assert.equal(rateSelection("?" + search + "&vs=" + vs, model, vs, metric).landing, undefined);
    assert.equal(rateSelection("?" + search, vs, model, metric).landing, undefined);
    assert.equal(rateSelection("?" + search, model, vs, "benchmark").landing, undefined);
  }
});

it("never counts a fallback, duplicate, or free text as a match", () => {
  fc.assert(fc.property(fc.string(), value => {
    const params = new URLSearchParams({ from: "aicharts", placement: "model", model: value });
    const result = calculatorSelection(params.toString());
    assert.equal(result.invalid, !CALCULATOR_MODELS.some(id => id === value));
    if (result.landing) assert.equal(result.landing.model, value);
    params.append("model", "claude-opus-5-5");
    assert.equal(calculatorSelection(params.toString()).landing, undefined);
    assert.equal(rateSelection(params.toString(), value, value, "warmTurn").landing, undefined);
  }));
});
