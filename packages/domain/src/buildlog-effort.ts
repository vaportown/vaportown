// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { BuildlogCommit, BuildlogPromptEvent, BuildlogProvider, BuildlogTrailReceipt } from "@vaportown/contracts";

/**
 * How much agent work followed each human prompt, and how the work changed
 * day by day. Pure functions over the published capture: prompt events carry
 * word counts and observed turn spans; Trail receipts carry model calls,
 * worker calls, tool calls and fuel for the same prompt id.
 */

export interface PromptEffortPoint {
  readonly promptId: string;
  readonly provider: BuildlogProvider;
  readonly timestampMs: number;
  readonly words: number;
  /** Observed turn span in minutes (prompt to last model event), or null. */
  readonly turnMinutes: number | null;
  readonly toolCalls: number | null;
  readonly modelCalls: number | null;
  readonly workerCalls: number | null;
  /** Fuel (1 fuel = USD 0.01) at reference prices, or null when unpriced. */
  readonly fuel: number | null;
}

export interface PromptLengthBand {
  readonly label: string;
  readonly minWords: number;
  /** Inclusive upper bound; Infinity for the open top band. */
  readonly maxWords: number;
  readonly prompts: number;
  readonly medianTurnMinutes: number | null;
  readonly medianToolCalls: number | null;
  readonly medianModelCalls: number | null;
  readonly medianFuel: number | null;
  /** Share of prompts in the band whose turn launched at least one worker call. */
  readonly workerShare: number;
}

export interface PromptEffortSummary {
  readonly points: readonly PromptEffortPoint[];
  readonly bands: readonly PromptLengthBand[];
  /** Spearman rank correlation of prompt words against each measure. */
  readonly correlation: {
    readonly turnMinutes: number | null;
    readonly toolCalls: number | null;
    readonly fuel: number | null;
  };
}

export const PROMPT_LENGTH_BANDS: readonly { readonly label: string; readonly min: number; readonly max: number }[] = [
  { label: "1 word", min: 1, max: 1 },
  { label: "2–15 words", min: 2, max: 15 },
  { label: "16–40", min: 16, max: 40 },
  { label: "41–100", min: 41, max: 100 },
  { label: "101–250", min: 101, max: 250 },
  { label: "251+", min: 251, max: Number.POSITIVE_INFINITY },
];

/** Linear-interpolated quantile of finite values; null for an empty list. */
export function quantile(values: readonly number[], q: number): number | null {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * Math.min(1, Math.max(0, q));
  const lower = Math.floor(position), upper = Math.ceil(position);
  return sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower);
}

function ranks(values: readonly number[]): number[] {
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const result = new Array<number>(values.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]!.value === order[i]!.value) j++;
    const rank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) result[order[k]!.index] = rank;
    i = j + 1;
  }
  return result;
}

/** Spearman rank correlation (average ranks for ties); null when undefined. */
export function spearman(x: readonly number[], y: readonly number[]): number | null {
  if (x.length !== y.length || x.length < 3) return null;
  const rx = ranks(x), ry = ranks(y);
  const n = rx.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n, my = ry.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sx = 0, sy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (rx[i]! - mx) * (ry[i]! - my);
    sx += (rx[i]! - mx) ** 2;
    sy += (ry[i]! - my) ** 2;
  }
  return sx === 0 || sy === 0 ? null : sxy / Math.sqrt(sx * sy);
}

export function promptEffortPoints(
  events: readonly BuildlogPromptEvent[],
  receipts: readonly BuildlogTrailReceipt[],
): PromptEffortPoint[] {
  const byPrompt = new Map(receipts.map(receipt => [receipt.promptId, receipt]));
  return events.map(event => {
    const receipt = byPrompt.get(event.id);
    return {
      promptId: event.id,
      provider: event.provider ?? "antigravity",
      timestampMs: event.timestampMs,
      words: event.words,
      turnMinutes: typeof event.turnDurationSec === "number" ? event.turnDurationSec / 60 : null,
      toolCalls: receipt ? receipt.toolCalls : event.toolCalls ?? null,
      modelCalls: receipt ? receipt.calls : null,
      workerCalls: receipt ? receipt.workerCalls : null,
      fuel: receipt && receipt.microfuel !== null ? receipt.microfuel / 1_000_000 : null,
    };
  });
}

function measuredPairs(points: readonly PromptEffortPoint[], pick: (p: PromptEffortPoint) => number | null) {
  const x: number[] = [], y: number[] = [];
  for (const point of points) {
    const value = pick(point);
    if (value !== null) { x.push(point.words); y.push(value); }
  }
  return spearman(x, y);
}

/** Median of a measure over prompts whose word count is within [min, max]. */
export function medianEffort(
  points: readonly PromptEffortPoint[], min: number, max: number,
  pick: (point: PromptEffortPoint) => number | null,
): { readonly prompts: number; readonly median: number | null } {
  const inRange = points.filter(point => point.words >= min && point.words <= max);
  return { prompts: inRange.length, median: quantile(inRange.flatMap(point => { const v = pick(point); return v === null ? [] : [v]; }), 0.5) };
}

export function summarizePromptEffort(
  events: readonly BuildlogPromptEvent[],
  receipts: readonly BuildlogTrailReceipt[],
): PromptEffortSummary {
  const points = promptEffortPoints(events, receipts).filter(point => point.words > 0);
  const median = (values: (number | null)[]) => quantile(values.filter((v): v is number => v !== null), 0.5);
  const bands = PROMPT_LENGTH_BANDS.map(({ label, min, max }) => {
    const inBand = points.filter(point => point.words >= min && point.words <= max);
    return {
      label,
      minWords: min,
      maxWords: max,
      prompts: inBand.length,
      medianTurnMinutes: median(inBand.map(p => p.turnMinutes)),
      medianToolCalls: median(inBand.map(p => p.toolCalls)),
      medianModelCalls: median(inBand.map(p => p.modelCalls)),
      medianFuel: median(inBand.map(p => p.fuel)),
      workerShare: inBand.length ? inBand.filter(p => (p.workerCalls ?? 0) > 0).length / inBand.length : 0,
    };
  });
  return {
    points,
    bands,
    correlation: {
      turnMinutes: measuredPairs(points, p => p.turnMinutes),
      toolCalls: measuredPairs(points, p => p.toolCalls),
      fuel: measuredPairs(points, p => p.fuel),
    },
  };
}

export interface BuildlogDayProfile {
  /** Local calendar date, YYYY-MM-DD, at the capture's display offset. */
  readonly date: string;
  readonly commits: number;
  readonly changedLines: number;
  readonly repos: number;
  readonly prompts: number;
  readonly medianWords: number | null;
  readonly p90Words: number | null;
  readonly medianTurnMinutes: number | null;
  readonly fuel: number;
  readonly providers: Readonly<Record<BuildlogProvider, number>>;
}

function localDay(ms: number, offsetMinutes: number): string {
  return new Date(ms + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

/**
 * One row per local day that has a commit or a prompt, in date order. Every
 * commit, prompt and unit of fuel lands in exactly one day.
 */
export function buildlogDayProfiles(
  commits: readonly Pick<BuildlogCommit, "repo" | "timestampMs" | "insertions" | "deletions">[],
  points: readonly PromptEffortPoint[],
  offsetMinutes: number,
): BuildlogDayProfile[] {
  const dates = new Set<string>();
  for (const commit of commits) dates.add(localDay(commit.timestampMs, offsetMinutes));
  for (const point of points) dates.add(localDay(point.timestampMs, offsetMinutes));
  return [...dates].sort().map(date => {
    const dayCommits = commits.filter(c => localDay(c.timestampMs, offsetMinutes) === date);
    const dayPoints = points.filter(p => localDay(p.timestampMs, offsetMinutes) === date);
    const humanDayPoints = dayPoints.filter(p => p.words > 0);
    const words = humanDayPoints.map(p => p.words);
    const turns = humanDayPoints.flatMap(p => (p.turnMinutes === null ? [] : [p.turnMinutes]));
    const providers: Record<BuildlogProvider, number> = { antigravity: 0, codex: 0, claude: 0 };
    for (const point of humanDayPoints) providers[point.provider] += 1;
    return {
      date,
      commits: dayCommits.length,
      changedLines: dayCommits.reduce((sum, c) => sum + c.insertions + c.deletions, 0),
      repos: new Set(dayCommits.map(c => c.repo)).size,
      prompts: humanDayPoints.length,
      medianWords: quantile(words, 0.5),
      p90Words: quantile(words, 0.9),
      medianTurnMinutes: quantile(turns, 0.5),
      fuel: dayPoints.reduce((sum, p) => sum + (p.fuel ?? 0), 0),
      providers,
    };
  });
}
