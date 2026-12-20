// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  BENCHMARK_PROBLEMS, CODING_MODELS, COMPARISON_SOURCES, WARM_TURN_INPUT_TOKENS,
  WARM_TURN_CACHE_HIT_RATIO, WARM_TURN_OUTPUT_TOKENS, computeWarmTurnUsd, costPerPass,
} from "./model-comparison";
import { COMPARISON_SNAPSHOT_DATE, MODEL_DOWNLOADS } from "./model-nav";

// Build-time only. Keep the same column names, units and precision in both files.
const rounded = (number: number) => Number(number.toFixed(6));
const rows = CODING_MODELS.map(m => ({
  snapshot: COMPARISON_SNAPSHOT_DATE,
  slug: m.slug,
  model: m.name,
  provider: m.vendor,
  agent: m.harnessLabel,
  agent_version: m.agentVersion,
  effort: m.terminalBenchEffort,
  terminal_bench_version: m.terminalBenchVersion,
  problems: BENCHMARK_PROBLEMS,
  trials: m.terminalBenchTrials,
  passes: m.successes,
  pass_rate_pct: rounded(m.terminalBenchPct),
  ci95_half_width_points: m.terminalBenchCi95,
  problems_solved_in_five: m.solvedInFive,
  total_usd: m.totalCostUsd,
  usd_per_trial: rounded(m.totalCostUsd / m.terminalBenchTrials),
  usd_per_pass: rounded(costPerPass(m)),
  input_usd_per_million: m.inputUsdPerM,
  cached_input_usd_per_million: m.cacheReadUsdPerM,
  output_usd_per_million: m.outputUsdPerM,
  warm_input_tokens: WARM_TURN_INPUT_TOKENS,
  warm_cached_tokens: WARM_TURN_INPUT_TOKENS * WARM_TURN_CACHE_HIT_RATIO,
  warm_output_tokens: WARM_TURN_OUTPUT_TOKENS,
  warm_turn_usd: rounded(computeWarmTurnUsd(m)),
  submission_url: m.terminalBenchSourceUrl,
  model_url: m.aichartsUrl,
  original_grade: m.originalVersion,
  original_passes: m.originalSuccesses,
  priced_trials: m.pricedTrials,
  price_coverage: m.pricedTrials === m.terminalBenchTrials ? "complete" : "partial",
  grade_url: m.gradeUrl,
}));

const sources = COMPARISON_SOURCES.map(([label, url]) => ({ label, url }));
const description = "Each coding agent ran 66 Terminal-Bench problems five times. The 4.1 grade includes rescored attempts. Cost per pass divides the reported total, including failures, by passes. Partial price coverage prevents independent verification of that total. A warm turn estimates a separate request at standard API rates.";

export function modelDatasetJsonLd(origin: string) {
  const url = origin + "/models";
  return {
    "@type": "Dataset",
    "@id": url + "#terminal-bench",
    name: "Coding models in Claude Code, Codex, and Antigravity on Terminal-Bench",
    description,
    url,
    dateModified: COMPARISON_SNAPSHOT_DATE,
    creator: { "@id": origin + "/#organization" },
    measurementTechnique: "Terminal-Bench 4.1 grades paired with original submissions by agent, version, and effort",
    variableMeasured: ["Pass rate", "Successful trials", "Trials with visible prices", "Problems solved in five attempts", "USD per trial", "USD per pass", "USD per warm turn"],
    isBasedOn: sources.map(source => source.url),
    distribution: MODEL_DOWNLOADS.map(file => ({
      "@type": "DataDownload",
      encodingFormat: file.type,
      contentUrl: origin + file.path,
    })),
  };
}

function csvCell(value: number | string): string {
  if (typeof value === "number") return String(value);
  // Fail the build if a future display name would become a spreadsheet formula.
  if (/^\s*[=+@-]/.test(value)) throw new Error("Unsafe coding model field");
  return '"' + value.replaceAll('"', '""') + '"';
}

export function modelDatasetFile(format: typeof MODEL_DOWNLOADS[number]["label"]) {
  if (format === "JSON") return JSON.stringify({ description, sources, rows }, null, 2) + "\n";
  return [
    Object.keys(rows[0]!).join(","),
    ...rows.map(row => Object.values(row).map(csvCell).join(",")),
  ].join("\r\n") + "\r\n";
}
