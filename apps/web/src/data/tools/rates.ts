// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Standard text prices in USD per million tokens. Keep missing prices distinct
// from zero. scripts/content-examples.mjs compares each row to Trail's release.
interface Rates {
  readonly freshInputPerM: number;
  readonly cacheReadPerM: number;
  readonly cacheWritePerM: number | null;
  readonly outputPerM: number;
}

export interface AgentRateModel extends Rates {
  readonly id: string;
  readonly label: string;
  readonly vendor: "Anthropic" | "OpenAI" | "Google";
  readonly harness: string;
  readonly tier: (Rates & { readonly above: number }) | null;
}

export const AGENT_RATE_MODELS: readonly AgentRateModel[] = [
  {
    id: "claude-opus-5-5", label: "Claude Opus 5.5", vendor: "Anthropic", harness: "Claude Code",
    freshInputPerM: 4, cacheReadPerM: 0.2, cacheWritePerM: 5, outputPerM: 20,
    tier: null,
  },
  {
    id: "claude-fable-5-2", label: "Claude Fable 5.2", vendor: "Anthropic", harness: "Claude Code",
    freshInputPerM: 8, cacheReadPerM: 0.2, cacheWritePerM: 10, outputPerM: 40,
    tier: null,
  },
  {
    id: "gpt-6.2-sol", label: "GPT-6.2 Sol", vendor: "OpenAI", harness: "Codex CLI",
    freshInputPerM: 2, cacheReadPerM: 0.1, cacheWritePerM: 2.5, outputPerM: 10,
    tier: { above: 272000, freshInputPerM: 4, cacheReadPerM: 0.2, cacheWritePerM: 5, outputPerM: 15 },
  },
  {
    id: "gpt-6.2-astra", label: "GPT-6.2 Astra", vendor: "OpenAI", harness: "Codex CLI",
    freshInputPerM: 8, cacheReadPerM: 0.4, cacheWritePerM: 10, outputPerM: 40,
    tier: { above: 272000, freshInputPerM: 16, cacheReadPerM: 0.8, cacheWritePerM: 20, outputPerM: 60 },
  },
  {
    id: "gemini-4-neon", label: "Gemini 4 Neon", vendor: "Google", harness: "Antigravity",
    freshInputPerM: 3, cacheReadPerM: 0.15, cacheWritePerM: null, outputPerM: 15,
    tier: null,
  },
  {
    id: "gemini-4-carbon", label: "Gemini 4 Carbon", vendor: "Google", harness: "Antigravity",
    freshInputPerM: 4, cacheReadPerM: 0.2, cacheWritePerM: null, outputPerM: 20,
    tier: null,
  },
];

export function ratesFor(model: AgentRateModel, context: number): Rates {
  return model.tier && context > model.tier.above ? model.tier : model;
}

export function rateTierLabel(model: AgentRateModel): string {
  const tier = model.tier;
  if (!tier) return "One rate in this snapshot";
  return `Above ${tier.above.toLocaleString("en-US")} input tokens, ${tier.freshInputPerM / model.freshInputPerM}× input and cache rates, ${tier.outputPerM / model.outputPerM}× output`;
}

// December 3, 2026. Each row assumes full use of the study's measured limits.
export const TRAIL_BENCHMARKS = [
  { plan: "Claude Ultra", model: "claude-opus-5-5", fee: 200, api: 11726 },
  { plan: "Claude Ultra", model: "claude-fable-5-2", fee: 200, api: 2460 },
  { plan: "Google AI Ultra 20x", model: "gemini-4-neon", fee: 200, api: 10436 },
  { plan: "Google AI Ultra 20x", model: "gemini-4-carbon", fee: 200, api: 3477 },
  { plan: "ChatGPT Pro 200", model: "gpt-6.2-sol", fee: 200, api: 4484 },
  { plan: "ChatGPT Pro 200", model: "gpt-6.2-astra", fee: 200, api: 3538 },
];
