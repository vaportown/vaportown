// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The per-harness part of /blog/subscription-yield-measured-locally. Every
// number comes from the dataset that `npm run buildlog:sync-windows` writes, so
// the text fills in as Trail ties more calls to a harness. Keep wording true
// for an empty, partial, and qualifying dataset; the tests render all three.

import type { HarnessWindow, HarnessWindowsDataset } from "@vaportown/domain";
import { thirtyDays, usd } from "./weekly-meter";

export interface BenchmarkRow {
  readonly plan: string;
  readonly model: string;
  readonly fee: number;
  readonly api: number;
}

const PROVIDERS = ["Claude", "Codex", "Antigravity"] as const;
// A model this share of a window's priced dollars or more names the window's model.
const DOMINANT_SHARE = 0.9;

const dateLabel = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const longDate = (date: string) => dateLabel.format(new Date(date + "T00:00:00Z"));
const short = (date: string) => shortDate.format(new Date(date + "T00:00:00Z"));
const span = (w: HarnessWindow) => w.start === w.end ? short(w.start)
  : w.start.slice(0, 7) === w.end.slice(0, 7) ? `${short(w.start)} to ${Number(w.end.slice(8))}` : `${short(w.start)} to ${short(w.end)}`;
const pct = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
const share = (value: number | null) => (value === null ? "none" : `${Math.round(value * 100)}%`);
const groupName = (meter: string) => meter[0]!.toUpperCase() + meter.slice(1, -" weekly".length);
const meterCell = (meter: string) => (meter === "weekly" ? "Weekly, all models" : `Weekly, ${groupName(meter)}`);
const meterPhrase = (meter: string) => (meter === "weekly" ? "weekly meter" : `weekly ${groupName(meter)} meter`);
const count = (n: number, one: string, many = one + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const list = (items: readonly string[]) =>
  items.length <= 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;

function latestWeekly(dataset: HarnessWindowsDataset): HarnessWindow[] {
  const latest = new Map<string, HarnessWindow>();
  for (const w of dataset.windows) {
    if (w.meter !== "weekly") continue;
    const prior = latest.get(w.harness);
    if (!prior || w.resetsAt > prior.resetsAt) latest.set(w.harness, w);
  }
  return [...latest.values()];
}

export function qualifyingWindows(dataset: HarnessWindowsDataset): HarnessWindow[] {
  return dataset.windows.filter(w => w.estimateUsd !== null);
}

/** Windows whose meter went from 0% to 100%: the priced total is a lower bound for a full meter. */
export function fullMeters(dataset: HarnessWindowsDataset): HarnessWindow[] {
  return dataset.windows.filter(w => w.meter === "weekly" && w.usedStart === 0 && w.usedEnd === 100);
}

export function harnessOpening(dataset: HarnessWindowsDataset): string {
  const stamp = dataset.asOf
    ? `**Data as of ${longDate(dataset.asOf)}.** Each buildlog run refreshes the tables from local logs.`
    : "**No data yet.** The first buildlog run with a supported Trail fills in the tables.";
  const full = fullMeters(dataset);
  const qualifying = qualifyingWindows(dataset);
  const lines = [`How much would the work behind a full weekly usage meter cost at API prices? This page answers that for our own Claude Code, Codex, and Antigravity harnesses. A harness is one AI subscription profile signed in on a machine. Each one keeps a letter, such as Claude A or Codex B, so you can follow it from week to week. ${stamp}`];
  if (full.length) {
    const top = [...full].sort((a, b) => b.floorUsd - a.floorUsd)[0]!;
    const empty = full.filter(w => w.calls === 0).length;
    lines.push(top.floorUsd > 0
      ? `Of the published weekly meters, ${full.length} went from 0% to 100%. The largest priced total tied to one harness was **${usd(top.floorUsd)}**, for ${top.harness} on ${top.plan} from ${span(top)}. Each total is a lower bound, because many calls in the same weeks have no known harness yet.${empty ? ` Trail tied no calls to ${empty} of those meters.` : ""}`
      : `Of the published weekly meters, ${full.length} went from 0% to 100%, and Trail tied no priced calls to any of them.`);
  }
  lines.push(qualifying.length
    ? `${qualifying.length === 1 ? "One window" : `${qualifying.length} windows`} had at least ${dataset.qualifyingMovementPp} percentage points of meter movement in which every call had a known harness. For those, we estimate the API price of a full meter in [Full-window estimates](#full-window-estimates).`
    : `No window has ${dataset.qualifyingMovementPp} percentage points of meter movement in which every call has a known harness, so the page gives lower bounds only. Estimates appear in [Full-window estimates](#full-window-estimates) once a window qualifies.`);
  return lines.join("\n\n");
}

export function latestSection(dataset: HarnessWindowsDataset): string {
  const rows = latestWeekly(dataset).sort((a, b) => PROVIDERS.indexOf(a.provider as never) - PROVIDERS.indexOf(b.provider as never) ||
    a.harness.length - b.harness.length || a.harness.localeCompare(b.harness));
  const missing = PROVIDERS.filter(provider => !rows.some(w => w.provider === provider));
  if (!rows.length) {
    return "No weekly windows are published yet. The table fills in after a buildlog run with a Trail that has the `quota-windows` command.";
  }
  return [
    "Each row is the most recent weekly meter for all models on one harness. **Used** is the meter reading at the first and last observation. **At least** is the API price of the calls tied to that harness between those readings. **Measured** is the share of the meter movement in which every call to the provider had a known harness.",
    "| Harness | Plan | Dates | Used | At least | Measured |\n| --- | --- | --- | --- | ---: | ---: |\n" +
      rows.map(w => `| ${w.harness} | ${w.plan} | ${span(w)}${w.open ? " (open)" : ""} | ${pct(w.usedStart)} to ${pct(w.usedEnd)} | ${usd(w.floorUsd)} | ${share(w.cleanShare)} |`).join("\n"),
    "An open window had not reset at the last reading, so the next run can raise its numbers. A plan can change between windows; the letter stays with the harness." +
      (missing.length ? ` No weekly windows are published yet for ${list(missing)}.` : ""),
  ].join("\n\n");
}

export function weeksSection(dataset: HarnessWindowsDataset): string {
  if (!dataset.weeks.length) return "Weekly totals appear after the first published window.";
  return [
    "Weeks start on Monday (UTC) and hold every overall weekly meter whose last reading falls in them. Model group meters, such as Fable, count the same calls again, so they stay out of these totals.",
    "| Week of | Provider | Harnesses | At least | Measured movement |\n| --- | --- | ---: | ---: | ---: |\n" +
      dataset.weeks.map(w => `| ${short(w.week)} | ${w.provider} | ${w.harnesses} | ${usd(w.floorUsd)} | ${w.cleanMovementPp} of ${w.movementPp} points (${share(w.cleanShare)}) |`).join("\n"),
    "A rising **At least** column can mean more work or better attribution. Read it with the measured movement beside it.",
  ].join("\n\n");
}

function groupsOf(dataset: HarnessWindowsDataset): Set<string> {
  return new Set(dataset.windows.filter(w => w.meter !== "weekly").map(w => w.meter.slice(0, -" weekly".length)));
}

/** Overall weekly estimates whose dominant model also has a group meter of its own. */
function capped(dataset: HarnessWindowsDataset, windows: readonly HarnessWindow[]) {
  const groups = groupsOf(dataset);
  return windows.flatMap(w => {
    const top = w.models[0];
    const group = w.meter === "weekly" && top && top.share >= DOMINANT_SHARE ? [...groups].find(g => top.model.includes(g)) : undefined;
    return group ? [{ w, group }] : [];
  });
}

function benchmarkFor(w: HarnessWindow, rows: readonly BenchmarkRow[], groups: ReadonlySet<string>) {
  const top = w.models[0];
  if (!top || top.share < DOMINANT_SHARE) return null;
  // A model with its own group meter fills that meter first, so compare it through the group meter.
  if (w.meter === "weekly" && [...groups].some(group => top.model.includes(group))) return null;
  return rows.find(row => row.model === top.model) ?? null;
}

export function estimatesSection(dataset: HarnessWindowsDataset): string {
  const qualifying = qualifyingWindows(dataset);
  const intro = `A full-window estimate divides the priced dollars by the meter movement in spans where every call had a known harness, then scales to 100 points. We publish one only when those spans cover at least **${dataset.qualifyingMovementPp} percentage points**. Claude Code and Codex report whole points, so a shorter sample can move the estimate by a fifth from rounding alone. A model group meter, such as Fable, qualifies only when every priced call in the window used that group.`;
  if (!qualifying.length) {
    return `${intro}\n\nNo window qualifies yet. The [weekly totals](#harness-weeks) show how much movement is measured so far.`;
  }
  return [
    intro,
    "| Harness | Meter | Dates | Measured | Priced in sample | Full meter | 30 days at full use |\n| --- | --- | --- | ---: | ---: | ---: | ---: |\n" +
      qualifying.map(w => `| ${w.harness} | ${meterCell(w.meter)} | ${span(w)} | ${w.cleanMovementPp} points | ${usd(w.cleanUsd, 2)} | ${usd(w.estimateUsd!)} | ${usd(thirtyDays(w.estimateUsd!))}${w.feeUsd ? ` (${(thirtyDays(w.estimateUsd!) / w.feeUsd).toFixed(1)}× the ${usd(w.feeUsd)} fee)` : ""} |`).join("\n"),
    "The 30-day figure multiplies a full meter by 30 ÷ 7. It assumes the same work every week and a meter that fills each week." +
      capped(dataset, qualifying).map(({ w, group }) => ` ${w.harness}’s all-models estimate prices a week of ${groupName(group + " weekly")} alone. ${groupName(group + " weekly")} also counts against its own meter, which limits how much of a week Fable can use.`).join(""),
  ].join("\n\n");
}

/** Prose for the SemiAnalysis comparison; no table, so the benchmark table stays the last on the page. */
export function benchmarkComparison(dataset: HarnessWindowsDataset, rows: readonly BenchmarkRow[], label: (model: string) => string): string {
  const groups = groupsOf(dataset);
  const pairs = qualifyingWindows(dataset).flatMap(w => {
    const row = benchmarkFor(w, rows, groups);
    return row ? [{ w, row, month: thirtyDays(w.estimateUsd!) }] : [];
  });
  if (!pairs.length) {
    return "**Per-harness estimates.** No qualifying window used one benchmarked model for at least 90% of its priced dollars, so the live data has no row to compare yet.";
  }
  return "**Per-harness estimates.** " + pairs.map(({ w, row, month }) =>
    `${w.harness}’s ${meterPhrase(w.meter)} (${span(w)}) used ${label(row.model)} for ${Math.round(w.models[0]!.share * 100)}% of its priced dollars. A full meter projects to ${usd(month)} over 30 days, ${(month / row.api).toFixed(2)} times the ${usd(row.api)} SemiAnalysis estimate.`,
  ).join(" ");
}
