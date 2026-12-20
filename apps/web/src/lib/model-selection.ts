// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  filterAndSortModels,
  formatShortUsd,
  hasTrialPrices, priceCoverage,
  formatWarmTurnUsd,
  HARNESS_META,
  metricCostUsd,
  type CodingModelRecord,
  type ComparisonCostMetric,
  type HarnessFilterId,
} from "../data/model-comparison";

export type ModelPair = readonly [CodingModelRecord, CodingModelRecord];

export interface ModelComparison {
  pair: ModelPair;
  harness: HarnessFilterId;
  metric: ComparisonCostMetric;
}

// Resolve bookmarks and filter changes against the same score-ordered cohort.
// Preserve either valid column before filling an empty one with the next best score.
export function readComparison(search: Record<string, unknown>): ModelComparison {
  const harness = typeof search.harness === "string" && Object.hasOwn(HARNESS_META, search.harness)
    ? search.harness as HarnessFilterId : "all";
  const metric = search.metric === "warmTurn" ? "warmTurn" : "benchmark";
  const cohort = filterAndSortModels(harness, "score");
  const left = cohort.find(m => m.slug === search.model);
  const right = cohort.find(m => m.slug === search.vs && m !== left);
  const first = left ?? cohort.find(m => m !== right)!;
  const second = right ?? cohort.find(m => m !== first)!;
  return { harness, metric, pair: [first, second] };
}

export function comparisonParams({ pair, metric, harness }: ModelComparison) {
  return {
    model: pair[0].slug, vs: pair[1].slug,
    ...(harness === "all" ? {} : { harness }),
    ...(metric === "benchmark" ? {} : { metric }),
  };
}

export function chooseModel(pair: ModelPair, column: 0 | 1, model: CodingModelRecord): ModelPair {
  if (model === pair[1 - column]) return [pair[1], pair[0]];
  return column === 0 ? [model, pair[1]] : [pair[0], model];
}

export function comparisonNote({ pair: [first, second], metric }: ModelComparison) {
  if (first.terminalBenchVersion !== second.terminalBenchVersion) {
    return "These runs use different versions of Terminal-Bench. The scores cover different test conditions.";
  }
  if (first.terminalBenchTrials !== second.terminalBenchTrials || first.terminalBenchTrials !== 330) {
    return "These runs lack a shared set of 330 attempts. Check the individual results.";
  }
  // Use the precision shown in the columns so a reader can reproduce the difference.
  const tenths = (m: CodingModelRecord) => Math.round(m.terminalBenchPct * 10 + 1e-9);
  const points = (tenths(first) - tenths(second)) / 10;
  const scale = metric === "benchmark" ? 100 : 1000;
  const price = (m: CodingModelRecord) => Math.round(metricCostUsd(m, metric) * scale + 1e-9);
  const cost = (price(first) - price(second)) / scale;
  const score = !points ? "matched the pass rate" :
    `scored ${Math.abs(points).toFixed(1)} ${Math.abs(points) === 1 ? "point" : "points"} ${points > 0 ? "higher" : "lower"}`;
  const amount = metric === "benchmark" ? formatShortUsd(Math.abs(cost)) : formatWarmTurnUsd(Math.abs(cost));
  const difference = !cost ? "the same" : `${amount} ${cost > 0 ? "more" : "less"}`;
  if (metric === "benchmark" && ![first, second].every(hasTrialPrices)) {
    const missing = [first, second].filter(m => !hasTrialPrices(m)).map(m => `${m.shortLabel} ${priceCoverage(m)}`);
    return `${first.name} ${score}. The board reports means with partial trial prices (${missing.join(", ")}). Compare a warm turn for a fixed workload.`;
  }
  const spend = metric === "benchmark" ? `cost ${difference} per attempt` : `would cost ${difference} per warm turn`;
  return `${first.name} ${score} and ${spend}.`;
}
