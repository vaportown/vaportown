// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TRAIL_CHECK, TRAIL_MONTH } from "./product";

export type CodingHarnessId = "claude-code" | "codex" | "antigravity";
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
  readonly terminalBenchEffort: "high" | "xhigh" | "max";
  readonly terminalBenchTrials: number;
  readonly successes: number;
  readonly totalCostUsd: number;
  readonly solvedInFive: number;
  readonly agentVersion: string;
  readonly costPerProblemUsd: number;
  readonly outputTokensPerProblem: number;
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
const SUBMISSIONS = "https://github.com/harbor-framework/terminal-bench/blob/8d13a232511b6eb7ce4e2b68ec0decd53df72cc5/leaderboard/submissions";

export const MODELS_INDEX_TITLE = "Coding models for Claude Code, Codex, and Antigravity";

export const WARM_TURN_INPUT_TOKENS = 100_000;
export const WARM_TURN_CACHE_HIT_RATIO = 0.9;
export const WARM_TURN_OUTPUT_TOKENS = 1_000;

export const COMPARISON_SOURCES: readonly (readonly [label: string, href: string, note: string])[] = [
  [
    "Terminal-Bench leaderboard (Apache-2.0)",
    "https://github.com/harbor-framework/terminal-bench/tree/main/leaderboard",
    "66 terminal problems, at least five trials per problem (330 trials), submitted in each provider's coding CLI.",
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
    "aicharts release dataset",
    "https://aicharts.io/api/releases",
    "Aggregates the three sources into one JSON catalog refreshed five times daily.",
  ],
];

export const HARNESS_META: Record<
  CodingHarnessId,
  {
    readonly label: "Claude Code" | "Codex" | "Antigravity";
    readonly binary: "claude" | "codex" | "agy";
    readonly vendor: "Anthropic" | "OpenAI" | "Google";
    readonly shape: "circle" | "square" | "diamond";
    readonly token: string;
  }
> = {
  "claude-code": {
    label: "Claude Code",
    binary: "claude",
    vendor: "Anthropic",
    shape: "circle",
    token: "var(--accent)",
  },
  codex: {
    label: "Codex",
    binary: "codex",
    vendor: "OpenAI",
    shape: "square",
    token: "var(--ok)",
  },
  antigravity: {
    label: "Antigravity",
    binary: "agy",
    vendor: "Google",
    shape: "diamond",
    token: "var(--code-ink-on-light)",
  },
};

// Compute rates from counts and totals so we round once, at display precision.
const runs: readonly Omit<CodingModelRecord, "terminalBenchPct" | "costPerProblemUsd">[] = [
  {
    slug: "gpt-6-3-astra",
    name: "GPT-6.3 Astra",
    shortLabel: "GPT-6.3 Astra",
    vendor: "OpenAI",
    harnessId: "codex",
    harnessLabel: "Codex",
    releaseDate: "2026-12-11",
    terminalBenchCi95: 2.1,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "max",
    terminalBenchTrials: 330,
    successes: 225,
    totalCostUsd: 1653.02,
    solvedInFive: 49,
    agentVersion: "0.177.1",
    outputTokensPerProblem: 49_516,
    mirrorCodePct: null,
    inputUsdPerM: 8,
    cacheReadUsdPerM: 0.4,
    outputUsdPerM: 40,
    maxInputTokens: 922_000,
    planNote: "ChatGPT Plus or Pro (limits vary by tier)",
    cliCommand: "codex -m gpt-6.3-astra",
    vaporCommand: "vapor codex -m gpt-6.3-astra",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
    aichartsUrl: "https://aicharts.io/models/gpt-6-3-astra",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-12-12-4-1-0-openai-gpt-6-3-astra-max-codex.json",
    labelOffset: [10, -10],
  },
  {
    slug: "claude-fable-5-2",
    name: "Claude Fable 5.2",
    shortLabel: "Fable 5.2",
    vendor: "Anthropic",
    harnessId: "claude-code",
    harnessLabel: "Claude Code",
    releaseDate: "2026-11-09",
    terminalBenchCi95: 2.85,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "max",
    terminalBenchTrials: 330,
    successes: 217,
    totalCostUsd: 16492.76,
    solvedInFive: 52,
    agentVersion: "2.1.321",
    outputTokensPerProblem: 491_352,
    mirrorCodePct: 98.9,
    inputUsdPerM: 8,
    cacheReadUsdPerM: 0.2,
    outputUsdPerM: 40,
    maxInputTokens: 1_000_000,
    planNote: "Eligible Claude plans (weekly share)",
    cliCommand: "claude --model fable",
    vaporCommand: "vapor claude --model fable",
    pricingGuideSlug: "claude-code-pricing-and-token-rates",
    aichartsUrl: "https://aicharts.io/models/claude-fable-5-2",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-11-10-anthropic-claude-fable-5-2-max-claude-code.json",
    labelOffset: [-10, -12],
  },
  {
    slug: "claude-opus-5-5",
    name: "Claude Opus 5.5",
    shortLabel: "Opus 5.5",
    vendor: "Anthropic",
    harnessId: "claude-code",
    harnessLabel: "Claude Code",
    releaseDate: "2026-09-22",
    terminalBenchCi95: 3.11,
    terminalBenchVersion: "4.0",
    terminalBenchEffort: "max",
    terminalBenchTrials: 330,
    successes: 214,
    totalCostUsd: 4718.65,
    solvedInFive: 52,
    agentVersion: "2.1.284",
    outputTokensPerProblem: 269_135,
    mirrorCodePct: 95.6,
    inputUsdPerM: 4,
    cacheReadUsdPerM: 0.2,
    outputUsdPerM: 20,
    maxInputTokens: 1_000_000,
    planNote: "Claude Pro, Max, or Ultra",
    cliCommand: "claude --model opus",
    vaporCommand: "vapor claude --model opus",
    pricingGuideSlug: "claude-opus-and-sonnet-api-pricing",
    aichartsUrl: "https://aicharts.io/models/claude-opus-5-5",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-09-30-anthropic-claude-opus-5-5-max-claude-code.json",
    labelOffset: [10, -8],
  },
  {
    slug: "gemini-4-carbon",
    name: "Gemini 4 Carbon",
    shortLabel: "Gemini 4 Carbon",
    vendor: "Google",
    harnessId: "antigravity",
    harnessLabel: "Antigravity",
    releaseDate: "2026-10-28",
    terminalBenchCi95: 3.23,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "high",
    terminalBenchTrials: 330,
    successes: 213,
    totalCostUsd: 1358.25,
    solvedInFive: 52,
    agentVersion: "1.5.7",
    outputTokensPerProblem: 166_082,
    mirrorCodePct: null,
    inputUsdPerM: 4,
    cacheReadUsdPerM: 0.2,
    outputUsdPerM: 20,
    maxInputTokens: 1_048_576,
    planNote: "Google AI Pro or Ultra (grouped limits)",
    cliCommand: "agy --model gemini-4-carbon-high",
    vaporCommand: "vapor agy --model gemini-4-carbon-high",
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
    aichartsUrl: "https://aicharts.io/models/gemini-4-carbon",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-11-14-4-1-0-gemini-gemini-4-carbon-high-antigravity-cli.json",
    labelOffset: [-10, 16],
  },
  {
    slug: "claude-sonnet-5-5",
    name: "Claude Sonnet 5.5",
    shortLabel: "Sonnet 5.5",
    vendor: "Anthropic",
    harnessId: "claude-code",
    harnessLabel: "Claude Code",
    releaseDate: "2026-09-28",
    terminalBenchCi95: 2.94,
    terminalBenchVersion: "4.0",
    terminalBenchEffort: "max",
    terminalBenchTrials: 330,
    successes: 204,
    totalCostUsd: 7333.64,
    solvedInFive: 51,
    agentVersion: "2.1.284",
    outputTokensPerProblem: 565_388,
    mirrorCodePct: 97.8,
    inputUsdPerM: 2,
    cacheReadUsdPerM: 0.1,
    outputUsdPerM: 10,
    maxInputTokens: 1_000_000,
    planNote: "Claude Pro, Max, or Ultra",
    cliCommand: "claude --model sonnet",
    vaporCommand: "vapor claude --model sonnet",
    pricingGuideSlug: "claude-opus-and-sonnet-api-pricing",
    aichartsUrl: "https://aicharts.io/models/claude-sonnet-5-5",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-09-30-anthropic-claude-sonnet-5-5-max-claude-code.json",
    labelOffset: [-10, 16],
  },
  {
    slug: "gpt-6-2-sol",
    name: "GPT-6.2 Sol",
    shortLabel: "GPT-6.2 Sol",
    vendor: "OpenAI",
    harnessId: "codex",
    harnessLabel: "Codex",
    releaseDate: "2026-11-17",
    terminalBenchCi95: 2.75,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "max",
    terminalBenchTrials: 330,
    successes: 203,
    totalCostUsd: 349.16,
    solvedInFive: 48,
    agentVersion: "0.169.0",
    outputTokensPerProblem: 48_561,
    mirrorCodePct: 70.0,
    inputUsdPerM: 2,
    cacheReadUsdPerM: 0.1,
    outputUsdPerM: 10,
    maxInputTokens: 922_000,
    planNote: "ChatGPT Plus or Pro (shared allowance)",
    cliCommand: "codex -m gpt-6.2-sol",
    vaporCommand: "vapor codex -m gpt-6.2-sol",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
    aichartsUrl: "https://aicharts.io/models/gpt-6-2-sol",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-11-17-4-1-0-gpt-6-2-sol-max-codex.json",
    labelOffset: [-10, -10],
  },
  {
    slug: "gemini-4-neon",
    name: "Gemini 4 Neon",
    shortLabel: "Gemini 4 Neon",
    vendor: "Google",
    harnessId: "antigravity",
    harnessLabel: "Antigravity",
    releaseDate: "2026-11-18",
    terminalBenchCi95: 2.85,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "xhigh",
    terminalBenchTrials: 330,
    successes: 202,
    totalCostUsd: 1922.24,
    solvedInFive: 50,
    agentVersion: "1.5.12",
    outputTokensPerProblem: 173_583,
    mirrorCodePct: 61.1,
    inputUsdPerM: 3,
    cacheReadUsdPerM: 0.15,
    outputUsdPerM: 15,
    maxInputTokens: 1_048_576,
    planNote: "Google AI Pro or Ultra (grouped limits)",
    cliCommand: "agy --model gemini-4-neon-xhigh",
    vaporCommand: "vapor agy --model gemini-4-neon-xhigh",
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
    aichartsUrl: "https://aicharts.io/models/gemini-4-neon",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-11-20-4-1-0-gemini-gemini-4-neon-xhigh-antigravity-cli.json",
    labelOffset: [10, 14],
  },
  {
    slug: "gemini-4-hydrogen",
    name: "Gemini 4 Hydrogen",
    shortLabel: "Hydrogen",
    vendor: "Google",
    harnessId: "antigravity",
    harnessLabel: "Antigravity",
    releaseDate: "2026-11-12",
    terminalBenchCi95: 2.97,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "high",
    terminalBenchTrials: 330,
    successes: 186,
    totalCostUsd: 784.24,
    solvedInFive: 46,
    agentVersion: "1.5.7",
    outputTokensPerProblem: 119_482,
    mirrorCodePct: null,
    inputUsdPerM: 1.5,
    cacheReadUsdPerM: 0.075,
    outputUsdPerM: 7.5,
    maxInputTokens: 1_048_576,
    planNote: "Google AI Pro or Ultra (grouped limits)",
    cliCommand: "agy --model gemini-4-hydrogen-high",
    vaporCommand: "vapor agy --model gemini-4-hydrogen-high",
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
    aichartsUrl: "https://aicharts.io/models/gemini-4-hydrogen",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-11-13-4-1-0-gemini-gemini-4-hydrogen-high-antigravity-cli.json",
    labelOffset: [-10, -8],
  },
  {
    slug: "gemini-4-argon",
    name: "Gemini 4 Argon",
    shortLabel: "Argon",
    vendor: "Google",
    harnessId: "antigravity",
    harnessLabel: "Antigravity",
    releaseDate: "2026-09-30",
    terminalBenchCi95: 2.85,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "high",
    terminalBenchTrials: 330,
    successes: 183,
    totalCostUsd: 1108.98,
    solvedInFive: 43,
    agentVersion: "1.5.2",
    outputTokensPerProblem: 162_988,
    mirrorCodePct: 58.9,
    inputUsdPerM: 4,
    cacheReadUsdPerM: 0.2,
    outputUsdPerM: 20,
    maxInputTokens: 1_048_576,
    planNote: "Google AI Pro or Ultra (check agy models)",
    cliCommand: null,
    vaporCommand: null,
    pricingGuideSlug: "google-gemini-api-and-ai-ultra-pricing",
    aichartsUrl: "https://aicharts.io/models/gemini-4-argon",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-11-13-4-1-0-gemini-4-argon-high-antigravity-cli-regrade.json",
    labelOffset: [10, 14],
  },
  {
    slug: "gpt-6-1-terra",
    name: "GPT-6.1 Terra",
    shortLabel: "GPT-6.1 Terra",
    vendor: "OpenAI",
    harnessId: "codex",
    harnessLabel: "Codex",
    releaseDate: "2026-10-26",
    terminalBenchCi95: 3.09,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "max",
    terminalBenchTrials: 330,
    successes: 176,
    totalCostUsd: 874.44,
    solvedInFive: 44,
    agentVersion: "0.164.0",
    outputTokensPerProblem: 100_138,
    mirrorCodePct: 76.7,
    inputUsdPerM: 1,
    cacheReadUsdPerM: 0.05,
    outputUsdPerM: 5,
    maxInputTokens: 922_000,
    planNote: "ChatGPT Plus or Pro (shared allowance)",
    cliCommand: "codex -m gpt-6.1-terra",
    vaporCommand: "vapor codex -m gpt-6.1-terra",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
    aichartsUrl: "https://aicharts.io/models/gpt-6-1-terra",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-11-12-4-1-0-gpt-6-1-terra-max-codex-regrade.json",
    labelOffset: [10, 14],
  },
  {
    slug: "claude-haiku-5-5",
    name: "Claude Haiku 5.5",
    shortLabel: "Haiku 5.5",
    vendor: "Anthropic",
    harnessId: "claude-code",
    harnessLabel: "Claude Code",
    releaseDate: "2026-10-07",
    terminalBenchCi95: 3.61,
    terminalBenchVersion: "4.1",
    terminalBenchEffort: "max",
    terminalBenchTrials: 330,
    successes: 132,
    totalCostUsd: 952.47,
    solvedInFive: 40,
    agentVersion: "2.1.311",
    outputTokensPerProblem: 386_483,
    mirrorCodePct: 78.9,
    inputUsdPerM: 0.1,
    cacheReadUsdPerM: 0.01,
    outputUsdPerM: 0.5,
    maxInputTokens: 1_000_000,
    planNote: "Claude Pro, Max, or Ultra",
    cliCommand: "claude --model claude-haiku-5-5",
    vaporCommand: "vapor claude --model claude-haiku-5-5",
    pricingGuideSlug: "claude-code-pricing-and-token-rates",
    aichartsUrl: "https://aicharts.io/models/claude-haiku-5-5",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-11-12-4-1-0-haiku-5-5-max-claude-code-regrade.json",
    labelOffset: [10, 4],
  },
  {
    slug: "gpt-6-luna",
    name: "GPT-6 Luna",
    shortLabel: "GPT-6 Luna",
    vendor: "OpenAI",
    harnessId: "codex",
    harnessLabel: "Codex",
    releaseDate: "2026-09-22",
    terminalBenchCi95: 2.72,
    terminalBenchVersion: "4.0",
    terminalBenchEffort: "max",
    terminalBenchTrials: 330,
    successes: 54,
    totalCostUsd: 72.14,
    solvedInFive: 20,
    agentVersion: "0.159.0",
    outputTokensPerProblem: 137_851,
    mirrorCodePct: 26.7,
    inputUsdPerM: 0.1,
    cacheReadUsdPerM: 0.01,
    outputUsdPerM: 0.5,
    maxInputTokens: 922_000,
    planNote: "ChatGPT Plus or Pro (shared allowance)",
    cliCommand: "codex -m gpt-6-luna",
    vaporCommand: "vapor codex -m gpt-6-luna",
    pricingGuideSlug: "openai-codex-and-gpt-api-pricing",
    aichartsUrl: "https://aicharts.io/models/gpt-6-luna",
    terminalBenchSourceUrl: SUBMISSIONS + "/2026-09-30-openai-gpt-6-luna-max-codex.json",
    labelOffset: [10, -8],
  },
];

export const CODING_MODELS: readonly CodingModelRecord[] = runs.map(run => ({
  ...run,
  terminalBenchPct: 100 * run.successes / run.terminalBenchTrials,
  costPerProblemUsd: Math.round(run.totalCostUsd * 100 / run.terminalBenchTrials) / 100,
}));

export function costPerPass(model: CodingModelRecord): number {
  return model.totalCostUsd / model.successes;
}

export const MODELS_INDEX_LEAD =
  `Compare Terminal-Bench pass rates and API costs for ${CODING_MODELS.length} models. Pick two to check token prices and copy a launch command.`;

export interface DecisionPattern {
  readonly heading: string;
  readonly summary: string;
  readonly linkLabel: string;
  readonly linkHref: string;
}

export const MODEL_DECISION_PATTERNS: readonly DecisionPattern[] = [
  {
    heading: "Highest benchmark score",
    summary:
      "GPT-6.3 Astra leads Terminal-Bench at 68.2% ($5.01 per problem in Codex). Claude Fable 5.2 hits 65.8% ($49.98 per problem) and 98.9% on MirrorCode.",
    linkLabel: "Compare Astra and Fable on aicharts",
    linkHref: "https://aicharts.io/compare/gpt-6-3-astra-vs-claude-fable-5-2",
  },
  {
    heading: "Lowest spend near the top",
    summary:
      "GPT-6.2 Sol passes 61.5% of Terminal-Bench for $1.06 per problem (48.6k output tokens). Gemini 4 Carbon reaches 64.5% at $4.12 in Antigravity.",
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
  return metric === "benchmark" ? model.costPerProblemUsd : computeWarmTurnUsd(model);
}

/**
 * Returns models on the cost-vs-Terminal-Bench Pareto frontier for the given
 * cohort and cost axis, ordered from lowest cost to highest score.
 */
export function computeCostFrontier(
  models: readonly CodingModelRecord[],
  metric: ComparisonCostMetric,
): CodingModelRecord[] {
  const sorted = [...models].sort(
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
      return a.costPerProblemUsd - b.costPerProblemUsd || b.terminalBenchPct - a.terminalBenchPct;
    }
    if (sortBy === "warmTurnCost") {
      return computeWarmTurnUsd(a) - computeWarmTurnUsd(b) || b.terminalBenchPct - a.terminalBenchPct;
    }
    return b.terminalBenchPct - a.terminalBenchPct || a.costPerProblemUsd - b.costPerProblemUsd;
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
