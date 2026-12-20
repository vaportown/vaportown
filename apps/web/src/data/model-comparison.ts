// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { REVIEWED_RUNS, REVIEW_URL } from "./model-snapshot";
import { TRAIL_CHECK, TRAIL_MONTH } from "./product";
import type { CodingHarnessId } from "./harnesses";
export { HARNESS_META, type CodingHarnessId } from "./harnesses";
export type HarnessFilterId = "all" | CodingHarnessId;
export type ComparisonCostMetric = "benchmark" | "warmTurn";
export type ComparisonSortKey = "score" | "benchmarkCost" | "warmTurnCost";

export interface CodingModelRecord {
  readonly slug: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly vendor: "Anthropic" | "OpenAI" | "Google";
  readonly harnessId: CodingHarnessId;
  readonly harnessLabel: "Claude Code" | "Codex" | "Antigravity";
  readonly releaseDate: string;
  readonly terminalBenchPct: number;
  readonly terminalBenchCi95: number;
  readonly terminalBenchVersion: "4.0" | "4.1";
  readonly originalVersion: "4.0" | "4.1";
  readonly originalSuccesses: number;
  readonly gradeUrl: string;
  readonly pricedTrials: number;
  readonly terminalBenchEffort: "high" | "xhigh" | "max";
  readonly terminalBenchTrials: number;
  readonly successes: number;
  readonly totalCostUsd: number;
  readonly solvedInFive: number;
  readonly agentVersion: string;
  readonly costPerAttemptUsd: number;
  readonly outputTokensPerAttempt: number;
  readonly mirrorCodePct: number | null;
  readonly inputUsdPerM: number;
  readonly cacheReadUsdPerM: number;
  readonly outputUsdPerM: number;
  readonly maxInputTokens: number;
  readonly planNote: string;
  /** Verified native CLI command, or null when availability depends on `agy models`. */
  readonly cliCommand: string | null;
  readonly vaporCommand: string | null;
  readonly pricingGuideSlug: string;
  readonly aichartsUrl: string;
  readonly terminalBenchSourceUrl: string;
  readonly labelOffset: readonly [dx: number, dy: number];
}

export interface HarnessSetupGuide {
  readonly id: CodingHarnessId | "routing";
  readonly label: string;
  readonly summary: string;
  readonly prerequisite: string;
  readonly codeTitle: string;
  readonly code: string;
  readonly boundaryNote: string;
  readonly pricingGuideSlug: string | null;
}

export { COMPARISON_SNAPSHOT_DATE } from "./model-nav";

export const BENCHMARK_PROBLEMS = 66;

export const MODELS_INDEX_TITLE = "Coding models for Claude Code, Codex, and Antigravity";

export const WARM_TURN_INPUT_TOKENS = 100_000;
export const WARM_TURN_CACHE_HIT_RATIO = 0.9;
export const WARM_TURN_OUTPUT_TOKENS = 1_000;

export const COMPARISON_SOURCES: readonly (readonly [label: string, href: string, note: string])[] = [
  [
    "Terminal-Bench leaderboard (Apache-2.0)",
    "https://github.com/harbor-framework/terminal-bench/tree/main/leaderboard",
    "Each setup attempted 66 problems five times in a provider CLI. Each row links to its submission and 4.1 grade.",
  ],
  [
    "Epoch AI Capabilities & benchmarking (CC BY 4.0)",
    "https://epoch.ai/benchmarks",
    "Standalone MirrorCode scores testing each model without an agent loop.",
  ],
  [
    "LiteLLM model price list (MIT)",
    "https://github.com/BerriAI/litellm/blob/main/model_prices_and_context_window.json",
    "Standard API list rates per million input, cached input, and output tokens.",
  ],
  [
    "aicharts release data",
    REVIEW_URL,
    "The dated catalog connects each submission to its grade, token prices, and MirrorCode results.",
  ],
  [
    "Terminal-Bench 4.1 grades",
    "https://www.tbench.ai/news/terminal-bench-4-1",
    "The publisher rescored earlier attempts. The original submission keeps its agent version and effort.",
  ],
];

// Keep launch commands and plans local. scripts/model-snapshot.mjs validates the
// source of every benchmark result and rate against a single pinned review.
const runs: readonly Omit<CodingModelRecord, "terminalBenchPct" | "costPerAttemptUsd">[] = [
  {
    ...REVIEWED_RUNS["gpt-6-3-astra"],
    shortLabel: "GPT-6.3 Astra",
    vendor: "OpenAI",
    harnessId: "codex",
    planNote: "ChatGPT Plus or Pro (limits vary by tier)",
    cliCommand: "codex -m gpt-6.3-astra",
    vaporCommand: "vapor codex -m gpt-6.3-astra",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
    labelOffset: [10, -10],
  },
  {
    ...REVIEWED_RUNS["claude-fable-5-2"],
    shortLabel: "Fable 5.2",
    vendor: "Anthropic",
    harnessId: "claude-code",
    planNote: "Eligible Claude plans (weekly share)",
    cliCommand: "claude --model fable",
    vaporCommand: "vapor claude --model fable",
    pricingGuideSlug: "claude-code-pricing-and-token-rates",
    labelOffset: [-10, -12],
  },
  {
    ...REVIEWED_RUNS["claude-opus-5-5"],
    shortLabel: "Opus 5.5",
    vendor: "Anthropic",
    harnessId: "claude-code",
    planNote: "Claude Pro, Max, or Ultra",
    cliCommand: "claude --model opus",
    vaporCommand: "vapor claude --model opus",
    pricingGuideSlug: "claude-opus-and-sonnet-api-pricing",
    labelOffset: [10, -8],
  },
  {
    ...REVIEWED_RUNS["gemini-4-carbon"],
    shortLabel: "Gemini 4 Carbon",
    vendor: "Google",
    harnessId: "antigravity",
    planNote: "Google AI Pro or Ultra (grouped limits)",
    cliCommand: "agy --model gemini-4-carbon-high",
    vaporCommand: "vapor agy --model gemini-4-carbon-high",
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
    labelOffset: [-10, 16],
  },
  {
    ...REVIEWED_RUNS["claude-sonnet-5-5"],
    shortLabel: "Sonnet 5.5",
    vendor: "Anthropic",
    harnessId: "claude-code",
    planNote: "Claude Pro, Max, or Ultra",
    cliCommand: "claude --model sonnet",
    vaporCommand: "vapor claude --model sonnet",
    pricingGuideSlug: "claude-opus-and-sonnet-api-pricing",
    labelOffset: [-10, 16],
  },
  {
    ...REVIEWED_RUNS["gpt-6-2-sol"],
    shortLabel: "GPT-6.2 Sol",
    vendor: "OpenAI",
    harnessId: "codex",
    planNote: "ChatGPT Plus or Pro (shared allowance)",
    cliCommand: "codex -m gpt-6.2-sol",
    vaporCommand: "vapor codex -m gpt-6.2-sol",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
    labelOffset: [-10, -10],
  },
  {
    ...REVIEWED_RUNS["gemini-4-neon"],
    shortLabel: "Gemini 4 Neon",
    vendor: "Google",
    harnessId: "antigravity",
    planNote: "Google AI Pro or Ultra (grouped limits)",
    cliCommand: "agy --model gemini-4-neon-xhigh",
    vaporCommand: "vapor agy --model gemini-4-neon-xhigh",
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
    labelOffset: [10, 14],
  },
  {
    ...REVIEWED_RUNS["gemini-4-hydrogen"],
    shortLabel: "Hydrogen",
    vendor: "Google",
    harnessId: "antigravity",
    planNote: "Google AI Pro or Ultra (grouped limits)",
    cliCommand: "agy --model gemini-4-hydrogen-high",
    vaporCommand: "vapor agy --model gemini-4-hydrogen-high",
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
    labelOffset: [-10, -8],
  },
  {
    ...REVIEWED_RUNS["gemini-4-argon"],
    shortLabel: "Argon",
    vendor: "Google",
    harnessId: "antigravity",
    planNote: "Google AI Pro or Ultra (check agy models)",
    cliCommand: null,
    vaporCommand: null,
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
    labelOffset: [10, 14],
  },
  {
    ...REVIEWED_RUNS["gpt-6-1-terra"],
    shortLabel: "GPT-6.1 Terra",
    vendor: "OpenAI",
    harnessId: "codex",
    planNote: "ChatGPT Plus or Pro (shared allowance)",
    cliCommand: "codex -m gpt-6.1-terra",
    vaporCommand: "vapor codex -m gpt-6.1-terra",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
    labelOffset: [10, 14],
  },
  {
    ...REVIEWED_RUNS["claude-haiku-5-5"],
    shortLabel: "Haiku 5.5",
    vendor: "Anthropic",
    harnessId: "claude-code",
    planNote: "Claude Pro, Max, or Ultra",
    cliCommand: "claude --model claude-haiku-5-5",
    vaporCommand: "vapor claude --model claude-haiku-5-5",
    pricingGuideSlug: "claude-code-pricing-and-token-rates",
    labelOffset: [10, 4],
  },
  {
    ...REVIEWED_RUNS["gpt-6-luna"],
    shortLabel: "GPT-6 Luna",
    vendor: "OpenAI",
    harnessId: "codex",
    planNote: "ChatGPT Plus or Pro (shared allowance)",
    cliCommand: "codex -m gpt-6-luna",
    vaporCommand: "vapor codex -m gpt-6-luna",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
    labelOffset: [10, -8],
  },
];

export const CODING_MODELS: readonly CodingModelRecord[] = runs.map(run => ({
  ...run,
  terminalBenchPct: 100 * run.successes / run.terminalBenchTrials,
  costPerAttemptUsd: run.totalCostUsd / run.terminalBenchTrials,
}));

export function hasTrialPrices(model: CodingModelRecord): boolean {
  return model.pricedTrials === model.terminalBenchTrials;
}

export function priceCoverage(model: CodingModelRecord): string {
  return `${model.pricedTrials}/${model.terminalBenchTrials}`;
}

export function gradeHistory(model: CodingModelRecord): string {
  return model.originalVersion === model.terminalBenchVersion
    ? `${model.successes} passes on ${model.terminalBenchVersion}`
    : `${model.originalSuccesses} on ${model.originalVersion} → ${model.successes} on ${model.terminalBenchVersion}`;
}

export function costPerPass(model: CodingModelRecord): number {
  return model.totalCostUsd / model.successes;
}

export const MODELS_INDEX_LEAD =
  `Compare ${CODING_MODELS.length} selected setups by Terminal-Bench 4.1 pass rate and API rates. Pick two to check token prices and copy a launch command.`;

export interface DecisionPattern {
  readonly heading: string;
  readonly summary: string;
  readonly linkLabel: string;
  readonly linkHref: string;
}

const scoreFor = (slug: string) => formatPct(CODING_MODELS.find(model => model.slug === slug)!.terminalBenchPct);
export const MODEL_DECISION_PATTERNS: readonly DecisionPattern[] = [
  {
    heading: "Highest pass rate in this group",
    summary:
      `GPT-6.3 Astra passed ${scoreFor("gpt-6-3-astra")} of attempts in Codex. Claude Fable 5.2 and Opus 5.5 tied at ${scoreFor("claude-fable-5-2")} in Claude Code. Check which problems each setup passed.`,
    linkLabel: "Compare Astra and Fable on aicharts",
    linkHref: "https://aicharts.io/compare/gpt-6-3-astra-vs-claude-fable-5-2",
  },
  {
    heading: "When few trial prices are visible",
    summary:
      `Sol passed ${scoreFor("gpt-6-2-sol")} of attempts and Carbon passed ${scoreFor("gemini-4-carbon")}. Only ${priceCoverage(CODING_MODELS.find(model => model.slug === "gpt-6-2-sol")!)} Sol trials show prices. Use your token counts to compare costs.`,
    linkLabel: "Compare Sol and Carbon on aicharts",
    linkHref: "https://aicharts.io/compare/gpt-6-2-sol-vs-gemini-4-carbon",
  },
  {
    heading: "One subscription vs. Vapor",
    summary:
      "If you rarely hit a limit, choose a model in your CLI. Vapor can track spend across Claude Code, Codex, and Antigravity. It can also switch harnesses in the same pane.",
    linkLabel: "Compare Vapor with running CLIs directly",
    linkHref: "/compare",
  },
];

export const HARNESS_SETUP_GUIDES: readonly HarnessSetupGuide[] = [
  {
    id: "claude-code",
    label: "Claude Code",
    summary:
      "Pass an alias (fable, opus, or sonnet) or a full model name to `--model`. Add `--effort` to choose low, medium, high, xhigh, or max reasoning depth.",
    prerequisite:
      "Requires Claude Code installed and signed in, plus Vapor if you launch with `vapor claude`.",
    codeTitle: "claude-model-setup.sh",
    code: `# Launch directly with Claude Code
claude --model opus --effort high

# Launch through Vapor so another ready harness can take over at a limit
vapor claude --model opus --effort high`,
    boundaryNote:
      "Claude Fable 5.2 uses a weekly share on eligible Claude plans. Claude Pro, Max, and Ultra allowances differ by billing window; check your plan meter before long runs.",
    pricingGuideSlug: "claude-code-pricing-and-token-rates",
  },
  {
    id: "codex",
    label: "Codex",
    summary:
      "Pass a model ID with `-m` or `--model` for an interactive session. The same flags work with `codex exec` for non-interactive runs.",
    prerequisite:
      "Requires Codex CLI installed and signed in, plus Vapor if you launch with `vapor codex`.",
    codeTitle: "codex-model-setup.sh",
    code: `# Launch directly with Codex
codex -m gpt-6.2-sol

# Launch a flagship run through Vapor in the same pane
vapor codex -m gpt-6.3-astra`,
    boundaryNote:
      "ChatGPT and Codex can draw on a shared allowance. On the OpenAI API, prompts above 272,000 input tokens on GPT-6.2 models double input and cache prices.",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
  },
  {
    id: "antigravity",
    label: "Antigravity",
    summary:
      "Run `agy models` to list the model and effort IDs on your sign-in, including Gemini 4 variants and any available Claude models. Pass one ID to `--model`.",
    prerequisite: "Requires Antigravity CLI (`agy`) installed and signed in.",
    codeTitle: "agy-model-setup.sh",
    code: `# List available model and effort IDs on your sign-in
agy models

# Launch directly or select a configured sign-in through Vapor
agy --model gemini-4-carbon-high
vapor agy --model gemini-4-neon-xhigh`,
    boundaryNote:
      "Start with `vapor agy`. If Gemini hits a limit, Vapor can try one turn on Claude Opus in the same conversation. Run `agy usage` to check both windows for the Claude and GPT group.",
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
  },
  {
    id: "routing",
    label: "Vapor routing",
    summary:
      "Set which model families Vapor prefers for each work class on this host, preview the resolved order, and inspect monthly spend from local session transcripts.",
    prerequisite: "Requires Vapor CLI installed with one or more imported harnesses.",
    codeTitle: "vapor-routing-and-trail.sh",
    code: `# Inspect, preview, or configure model family order on this host
vapor routing show
vapor routing preview taste
vapor routing setup

# Price recorded local sessions across Claude Code, Codex, and Antigravity
${TRAIL_CHECK}
${TRAIL_MONTH}`,
    boundaryNote:
      "Host settings from `vapor routing` preview against the models offered by configured harnesses. Vapor Trail prices local logs at reference API rates rather than vendor invoices.",
    pricingGuideSlug: null,
  },
];

/**
 * Estimates one warm follow-up turn with 100,000 input tokens (90% cache read,
 * 10% fresh input) and 1,000 output tokens at standard base API rates.
 */
export function computeWarmTurnUsd(model: CodingModelRecord): number {
  const cachedInput = WARM_TURN_INPUT_TOKENS * WARM_TURN_CACHE_HIT_RATIO;
  const freshInput = WARM_TURN_INPUT_TOKENS - cachedInput;
  return (
    (freshInput / 1_000_000) * model.inputUsdPerM +
    (cachedInput / 1_000_000) * model.cacheReadUsdPerM +
    (WARM_TURN_OUTPUT_TOKENS / 1_000_000) * model.outputUsdPerM
  );
}

export function metricCostUsd(
  model: CodingModelRecord,
  metric: ComparisonCostMetric,
): number {
  return metric === "benchmark" ? model.costPerAttemptUsd : computeWarmTurnUsd(model);
}

/**
 * Returns models on the cost-vs-Terminal-Bench Pareto frontier for the given
 * cohort and cost axis, ordered from lowest cost to highest score.
 */
export function computeCostFrontier(
  models: readonly CodingModelRecord[],
  metric: ComparisonCostMetric,
): CodingModelRecord[] {
  // A board mean with missing trial prices can be plotted, but it must
  // neither set the cost frontier nor disqualify a complete result.
  const sorted = models.filter(m => metric !== "benchmark" || hasTrialPrices(m)).sort(
    (a, b) =>
      metricCostUsd(a, metric) - metricCostUsd(b, metric) ||
      b.terminalBenchPct - a.terminalBenchPct,
  );
  const frontier: CodingModelRecord[] = [];
  let bestScore = -Infinity;
  for (const model of sorted) {
    if (model.terminalBenchPct > bestScore + 1e-9) {
      frontier.push(model);
      bestScore = model.terminalBenchPct;
    }
  }
  return frontier;
}

export function filterAndSortModels(
  harness: HarnessFilterId,
  sortBy: ComparisonSortKey,
): CodingModelRecord[] {
  const filtered =
    harness === "all"
      ? [...CODING_MODELS]
      : CODING_MODELS.filter((m) => m.harnessId === harness);
  return filtered.sort((a, b) => {
    if (sortBy === "benchmarkCost") {
      return a.costPerAttemptUsd - b.costPerAttemptUsd || b.terminalBenchPct - a.terminalBenchPct;
    }
    if (sortBy === "warmTurnCost") {
      return computeWarmTurnUsd(a) - computeWarmTurnUsd(b) || b.terminalBenchPct - a.terminalBenchPct;
    }
    return b.terminalBenchPct - a.terminalBenchPct;
  });
}

export function formatPct(value: number): string {
  return `${(Math.round((value + 1e-9) * 10) / 10).toFixed(1)}%`;
}

export function formatShortUsd(value: number): string {
  if (value < 0.1) return `$${(Math.round((value + 1e-12) * 1000) / 1000).toFixed(3)}`;
  return `$${(Math.round((value + 1e-12) * 100) / 100).toFixed(2)}`;
}

export function formatWarmTurnUsd(value: number): string {
  return `$${(Math.round((value + 1e-12) * 1000) / 1000).toFixed(3)}`;
}

export function formatApiPerM(value: number): string {
  if (Number.isInteger(value)) return `$${value}`;
  return value < 0.1 ? `$${value.toFixed(3).replace(/0$/, "")}` : `$${value.toFixed(2)}`;
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  return `${(tokens / 1_000).toFixed(1)}k`;
}
