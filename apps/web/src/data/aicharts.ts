// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The snapshot and the calculator have different coverage. Never guess an ID
// for a model or substitute a newer release on a tagged link.
export const COMPARISON_MODELS = [
  "gpt-6-3-astra", "claude-fable-5-2", "claude-opus-5-5", "gemini-4-carbon",
  "claude-sonnet-5-5", "gpt-6-2-sol", "gemini-4-neon", "gemini-4-hydrogen",
  "gemini-4-argon", "gpt-6-1-terra", "claude-haiku-5-5", "gpt-6-luna",
] as const;
export const CALCULATOR_MODELS = [
  "claude-opus-5-5", "claude-fable-5-2", "gpt-6-2-sol", "gpt-6-2-astra", "gemini-4-neon", "gemini-4-carbon",
] as const;

export const PLACEMENTS = ["model", "pair", "study"] as const;
export const BENCHMARK_ACTIONS = ["rates_opened", "calculator_opened", "workload_edited", "command_copied"] as const;
export const SNAPSHOT = "2026-12-20";

type ComparisonModel = typeof COMPARISON_MODELS[number];
type CalculatorModel = typeof CALCULATOR_MODELS[number];
export type Landing =
  | { model: ComparisonModel; other: ComparisonModel; placement: "pair" | "study" }
  | { model: CalculatorModel; other?: never; placement: typeof PLACEMENTS[number] };

export type BenchmarkAction = typeof BENCHMARK_ACTIONS[number];

export function calculatorModel(id: string) {
  return CALCULATOR_MODELS.find(slug => slug === id.replaceAll(".", "-"));
}

function placement(query: URLSearchParams) {
  if (query.getAll("from").length !== 1 || query.get("from") !== "aicharts" ||
      query.getAll("placement").length !== 1) return;
  return PLACEMENTS.find(value => value === query.get("placement"));
}

export function calculatorSelection(search: string) {
  const params = new URLSearchParams(search);
  const values = params.getAll("model");
  const model = values.length === 1 && !params.has("vs")
    ? CALCULATOR_MODELS.find(slug => slug === values[0]) : undefined;
  const source = placement(params);
  const requested = params.has("model") || params.getAll("from").includes("aicharts");
  const landing: Landing | undefined = model && source ? { placement: source, model } : undefined;
  return { model, invalid: requested && !model, landing };
}

export function rateSelection(search: string, first: string, second: string, metric: string) {
  const params = new URLSearchParams(search);
  const source = placement(params);
  const model = COMPARISON_MODELS.find(slug => slug === first);
  const other = COMPARISON_MODELS.find(slug => slug === second);
  const matches = ["model", "vs", "metric"].every(key => params.getAll(key).length === 1) &&
    params.get("model") === first && params.get("vs") === second && first !== second &&
    params.get("metric") === "warmTurn" && metric === "warmTurn";
  const landing: Landing | undefined = matches && model && other && (source === "pair" || source === "study")
    ? { placement: source, model, other } : undefined;
  return { landing, invalid: params.getAll("from").includes("aicharts") && !landing };
}

export function studyLink(first: string, other: string) {
  return `https://aicharts.io/studies/${SNAPSHOT}/retry-or-switch?` +
    new URLSearchParams({ first, other }) + "#compare-attempts";
}
