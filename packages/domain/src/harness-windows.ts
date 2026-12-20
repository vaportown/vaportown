// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Public per-harness quota windows for /blog/subscription-yield-measured-locally.
 *
 * `trail quota-windows` reports, for every usage meter reading series that
 * shares a reset, the API-priced usage Trail could tie to that harness. Trail
 * keys each harness with a SHA-256 of its provider login. Those keys are
 * guessable from a login name, so they stay in private state on the machine
 * that ran the sessions. This module turns them into stable letters
 * ("Claude A", "Codex B") and keeps every derived value out of the public file.
 *
 * Pure and deterministic: the caller supplies the Trail output, the private
 * label table, and the previously published dataset.
 */

export const HARNESS_WINDOWS_SCHEMA = "vaportown.harness-windows.v1";
export const HARNESS_LABELS_SCHEMA = "vaportown.harness-labels.v1";

/**
 * Minimum fully attributed meter movement before a window gets a full-window
 * estimate. Claude Code and Codex report usage in whole percentage points, so
 * every run of fully attributed spans can be off by up to one point at each
 * end. At 20 points that rounding stays near 5 to 10% of the sample, and the
 * extrapolation multiplies the observed dollars by at most five. Below it, a
 * one-point rounding step or a single expensive call can move the estimate by
 * a fifth or more.
 */
export const QUALIFYING_MOVEMENT_PP = 20;

/** Only weekly meters are published: one row per harness, meter, and week keeps the file bounded. */
const WEEKLY_BUCKET = /^(?:weekly|group-([a-z0-9][a-z0-9.-]*)-weekly)$/;

const PROVIDERS: Readonly<Record<string, string>> = { anthropic: "Claude", openai: "Codex", google: "Antigravity" };

const PLANS: Readonly<Record<string, readonly [string, number]>> = {
  max_20x: ["Claude Ultra", 200],
  max_5x: ["Claude Max 5x", 100],
  promax: ["ChatGPT Pro 200", 200],
  prolite: ["ChatGPT Pro 100", 100],
};

export interface TrailQuotaModel {
  readonly provider: string;
  readonly model: string;
  readonly calls: number;
  readonly priced_calls: number;
  readonly fuel: number;
}

export interface TrailQuotaWindow {
  readonly provider: string;
  readonly account: string;
  readonly bucket: string;
  readonly plan: string;
  readonly reset: number;
  readonly first_at: number;
  readonly first_used: number;
  readonly last_at: number;
  readonly last_used: number;
  readonly readings: number;
  readonly models: readonly TrailQuotaModel[];
  readonly priced_fuel: number;
  readonly calls: number;
  readonly priced_calls: number;
  readonly unbound_calls: number;
  readonly complete_spans: number;
  readonly complete_movement_pp: number;
  readonly complete_priced_fuel: number;
}

export interface TrailQuotaWindows {
  readonly basis: string;
  readonly reset_drift_secs: number;
  readonly windows: readonly TrailQuotaWindow[];
}

export interface HarnessLabel {
  readonly provider: string;
  readonly key: string;
  readonly label: string;
}

export interface HarnessLabels {
  readonly schema: typeof HARNESS_LABELS_SCHEMA;
  readonly harnesses: readonly HarnessLabel[];
}

export type HarnessEstimateStatus = "qualifies" | "short" | "mixed-models";

export interface HarnessWindowModel {
  readonly model: string;
  readonly calls: number;
  /** Share of the window's priced dollars, 0 to 1. Unpriced models have 0. */
  readonly share: number;
}

export interface HarnessWindow {
  readonly harness: string;
  readonly provider: string;
  /** "weekly" for the overall weekly meter, or "<group> weekly" for a model group such as Fable. */
  readonly meter: string;
  readonly plan: string;
  readonly feeUsd: number | null;
  /** UTC dates of the first and last meter reading. */
  readonly start: string;
  readonly end: string;
  /** Reset time, rounded to the UTC hour. */
  readonly resetsAt: string;
  /** True while the window had not reset at the latest reading in the run. */
  readonly open: boolean;
  readonly usedStart: number;
  readonly usedEnd: number;
  readonly movementPp: number;
  /** Priced usage tied to this harness. A lower bound while other calls lack a harness. */
  readonly floorUsd: number;
  readonly calls: number;
  readonly pricedCalls: number;
  /** Calls to the same provider during the window that Trail could not tie to any harness. */
  readonly unattributedCalls: number;
  /** Meter movement and priced dollars in spans where every call has a known harness. */
  readonly cleanMovementPp: number;
  readonly cleanUsd: number;
  /** cleanMovementPp / movementPp, 0 to 1, or null with no movement. */
  readonly cleanShare: number | null;
  /** API dollars for a full window (0 to 100%), or null unless the estimate qualifies. */
  readonly estimateUsd: number | null;
  readonly estimate: HarnessEstimateStatus;
  /** Date of the standard API rate table. */
  readonly rates: string;
  readonly models: readonly HarnessWindowModel[];
}

export interface HarnessWeek {
  /** Monday (UTC) of the week in which the window's last reading falls. */
  readonly week: string;
  readonly provider: string;
  /** Overall weekly meters only: model group meters count the same calls again. */
  readonly windows: number;
  readonly harnesses: number;
  readonly floorUsd: number;
  readonly movementPp: number;
  readonly cleanMovementPp: number;
  readonly cleanShare: number | null;
  readonly qualifying: number;
  /** Median full-window estimate over qualifying overall weekly meters. */
  readonly medianEstimateUsd: number | null;
}

export interface HarnessWindowsDataset {
  readonly schema: typeof HARNESS_WINDOWS_SCHEMA;
  readonly asOf: string | null;
  readonly qualifyingMovementPp: number;
  readonly windows: readonly HarnessWindow[];
  readonly weeks: readonly HarnessWeek[];
}

export const EMPTY_HARNESS_WINDOWS: HarnessWindowsDataset = {
  schema: HARNESS_WINDOWS_SCHEMA, asOf: null, qualifyingMovementPp: QUALIFYING_MOVEMENT_PP, windows: [], weeks: [],
};

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const natural = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const percent = (value: unknown): value is number => finite(value) && value >= 0 && value <= 100;
const text = (value: unknown, pattern: RegExp): value is string => typeof value === "string" && pattern.test(value);

/** Validate Trail's output at the boundary; refuse rather than publish a misread field. */
export function parseTrailQuotaWindows(raw: unknown): TrailQuotaWindows {
  const doc = raw as Record<string, unknown> | null;
  if (!doc || typeof doc !== "object" || !text(doc.basis, /^models\.dev\/\d{4}-\d{2}-\d{2}\/[a-z0-9.-]+$/) ||
      !natural(doc.reset_drift_secs) || !Array.isArray(doc.windows)) {
    throw new Error("trail quota-windows returned an unexpected document.");
  }
  doc.windows.forEach((value: unknown, index: number) => {
    const w = value as Record<string, unknown>;
    const ok = w && typeof w === "object" &&
      text(w.provider, /^[a-z]+$/) && text(w.account, /^[a-f0-9]{64}$/) && text(w.bucket, /^[a-z0-9.-]+$/) &&
      text(w.plan, /^[a-z0-9_]{0,32}$/) && [w.reset, w.first_at, w.last_at].every(natural) &&
      percent(w.first_used) && percent(w.last_used) && [w.readings, w.calls, w.priced_calls, w.unbound_calls, w.complete_spans].every(natural) &&
      finite(w.priced_fuel) && (w.priced_fuel as number) >= 0 && finite(w.complete_priced_fuel) && (w.complete_priced_fuel as number) >= 0 &&
      finite(w.complete_movement_pp) && (w.complete_movement_pp as number) >= 0 &&
      (w.priced_calls as number) <= (w.calls as number) && (w.first_at as number) <= (w.last_at as number) &&
      Array.isArray(w.models) && w.models.every((m: Record<string, unknown>) => m && typeof m === "object" &&
        text(m.model, /^[A-Za-z0-9._:/-]{1,80}$/) && natural(m.calls) && natural(m.priced_calls) && finite(m.fuel) && (m.fuel as number) >= 0);
    if (!ok) throw new Error(`trail quota-windows returned an unexpected window at index ${index}.`);
  });
  return doc as unknown as TrailQuotaWindows;
}

export function parseHarnessLabels(raw: unknown): HarnessLabels {
  const doc = raw as Record<string, unknown> | null;
  if (!doc || doc.schema !== HARNESS_LABELS_SCHEMA || !Array.isArray(doc.harnesses)) throw new Error("Unexpected harness label file.");
  const seen = new Set<string>();
  for (const row of doc.harnesses as Record<string, unknown>[]) {
    if (!row || !text(row.provider, /^[a-z]+$/) || !text(row.key, /^[a-f0-9]{64}$/) || typeof row.label !== "string" ||
        seen.has(row.provider + ":" + row.key) || seen.has("label:" + row.label)) {
      throw new Error("Unexpected or duplicate row in the harness label file.");
    }
    seen.add(row.provider + ":" + row.key);
    seen.add("label:" + row.label);
  }
  return doc as unknown as HarnessLabels;
}

/** A, B, ..., Z, AA, AB, ... */
export function harnessLetter(index: number): string {
  let n = index + 1, out = "";
  while (n > 0) { const r = (n - 1) % 26; out = String.fromCharCode(65 + r) + out; n = Math.floor((n - 1) / 26); }
  return out;
}

/**
 * Give every new harness the next letter for its provider, in the order Trail
 * first saw it. Existing labels never change, so a plan change keeps its label.
 */
export function assignHarnessLabels(labels: HarnessLabels, input: TrailQuotaWindows): HarnessLabels {
  const known = new Set(labels.harnesses.map(row => row.provider + ":" + row.key));
  const firstSeen = new Map<string, { provider: string; key: string; at: number; reset: number }>();
  for (const w of input.windows) {
    if (!PROVIDERS[w.provider] || known.has(w.provider + ":" + w.account)) continue;
    const id = w.provider + ":" + w.account;
    const prior = firstSeen.get(id);
    if (!prior || w.first_at < prior.at || (w.first_at === prior.at && w.reset < prior.reset)) {
      firstSeen.set(id, { provider: w.provider, key: w.account, at: w.first_at, reset: w.reset });
    }
  }
  const added = [...firstSeen.values()].sort((a, b) => a.at - b.at || a.reset - b.reset || (a.key < b.key ? -1 : 1));
  const harnesses = [...labels.harnesses];
  for (const row of added) {
    const used = harnesses.filter(h => h.provider === row.provider).length;
    harnesses.push({ provider: row.provider, key: row.key, label: `${PROVIDERS[row.provider]} ${harnessLetter(used)}` });
  }
  return { schema: HARNESS_LABELS_SCHEMA, harnesses };
}

const cents = (fuel: number) => Math.round(fuel) / 100;
const ratio = (value: number) => Math.round(value * 1000) / 1000;
const day = (secs: number) => new Date(secs * 1000).toISOString().slice(0, 10);
const hour = (secs: number) => new Date(Math.round(secs / 3600) * 3600 * 1000).toISOString().slice(0, 13) + ":00Z";

function meterName(bucket: string): { meter: string; group: string | null } | null {
  const match = WEEKLY_BUCKET.exec(bucket);
  if (!match) return null;
  return match[1] ? { meter: `${match[1]} weekly`, group: match[1] } : { meter: "weekly", group: null };
}

function projectWindow(w: TrailQuotaWindow, label: string, rates: string, latest: number): HarnessWindow | null {
  const meter = meterName(w.bucket);
  if (!meter) return null;
  const movementPp = Math.max(0, Math.round((w.last_used - w.first_used) * 100) / 100);
  if (movementPp === 0 && w.calls === 0) return null;
  const cleanMovementPp = Math.min(movementPp, Math.round(w.complete_movement_pp * 100) / 100);
  // A model group meter moves only for that group's models. complete_priced_fuel
  // covers every model, so the ratio fits only when no other model was priced.
  const otherModels = meter.group !== null && w.models.some(m => m.fuel > 0 && !m.model.includes(meter.group!));
  const estimate: HarnessEstimateStatus = cleanMovementPp < QUALIFYING_MOVEMENT_PP ? "short" : otherModels ? "mixed-models" : "qualifies";
  const plan = PLANS[w.plan];
  const pricedTotal = w.models.reduce((sum, m) => sum + m.fuel, 0);
  return {
    harness: label,
    provider: PROVIDERS[w.provider]!,
    meter: meter.meter,
    plan: plan ? plan[0] : w.plan || "unknown",
    feeUsd: plan ? plan[1] : null,
    start: day(w.first_at),
    end: day(w.last_at),
    resetsAt: hour(w.reset),
    open: w.reset > latest,
    usedStart: w.first_used,
    usedEnd: w.last_used,
    movementPp,
    floorUsd: cents(w.priced_fuel),
    calls: w.calls,
    pricedCalls: w.priced_calls,
    unattributedCalls: w.unbound_calls,
    cleanMovementPp,
    cleanUsd: cents(w.complete_priced_fuel),
    cleanShare: movementPp > 0 ? ratio(cleanMovementPp / movementPp) : null,
    estimateUsd: estimate === "qualifies" ? cents(w.complete_priced_fuel / cleanMovementPp * 100) : null,
    estimate,
    rates,
    models: [...w.models]
      .sort((a, b) => b.fuel - a.fuel || b.calls - a.calls || (a.model < b.model ? -1 : 1))
      .map(m => ({ model: m.model, calls: m.calls, share: pricedTotal > 0 ? ratio(m.fuel / pricedTotal) : 0 })),
  };
}

function mondayOf(date: string): string {
  const t = Date.parse(date + "T00:00:00Z");
  const dow = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - dow * 86_400_000).toISOString().slice(0, 10);
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : Math.round((sorted[mid - 1]! + sorted[mid]!) * 50) / 100;
}

export function summarizeHarnessWeeks(windows: readonly HarnessWindow[]): HarnessWeek[] {
  const groups = new Map<string, HarnessWindow[]>();
  for (const w of windows) {
    if (w.meter !== "weekly") continue;
    const key = mondayOf(w.end) + "|" + w.provider;
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([key, rows]) => {
    const [week, provider] = key.split("|") as [string, string];
    const movementPp = Math.round(rows.reduce((s, w) => s + w.movementPp, 0) * 100) / 100;
    const cleanMovementPp = Math.round(rows.reduce((s, w) => s + w.cleanMovementPp, 0) * 100) / 100;
    const estimates = rows.flatMap(w => (w.estimateUsd === null ? [] : [w.estimateUsd]));
    return {
      week, provider,
      windows: rows.length,
      harnesses: new Set(rows.map(w => w.harness)).size,
      floorUsd: Math.round(rows.reduce((s, w) => s + w.floorUsd * 100, 0)) / 100,
      movementPp, cleanMovementPp,
      cleanShare: movementPp > 0 ? ratio(cleanMovementPp / movementPp) : null,
      qualifying: estimates.length,
      medianEstimateUsd: median(estimates),
    };
  });
}

const order = (a: HarnessWindow, b: HarnessWindow) =>
  a.provider.localeCompare(b.provider) || a.harness.length - b.harness.length || a.harness.localeCompare(b.harness) ||
  a.meter.localeCompare(b.meter) || a.resetsAt.localeCompare(b.resetsAt);

/**
 * Merge a Trail run into the published dataset. A window keeps its place after
 * it ages out of the `--since` range; a window with the same harness and meter
 * whose reset falls within Trail's reset drift replaces it.
 */
export function mergeHarnessWindows(
  previous: HarnessWindowsDataset,
  input: TrailQuotaWindows,
  labels: HarnessLabels,
): HarnessWindowsDataset {
  const byKey = new Map(labels.harnesses.map(row => [row.provider + ":" + row.key, row.label]));
  const rates = input.basis.split("/")[1]!;
  const latest = input.windows.reduce((max, w) => Math.max(max, w.last_at), 0);
  const incoming: HarnessWindow[] = [];
  for (const w of input.windows) {
    if (!PROVIDERS[w.provider]) continue;
    const label = byKey.get(w.provider + ":" + w.account);
    if (!label) throw new Error("A harness in the Trail output has no label. Assign labels before merging.");
    const row = projectWindow(w, label, rates, latest);
    if (row) incoming.push(row);
  }
  const tolerance = (input.reset_drift_secs + 3600) * 1000;
  const same = (a: HarnessWindow, b: HarnessWindow) => a.harness === b.harness && a.meter === b.meter &&
    Math.abs(Date.parse(a.resetsAt.replace("Z", ":00Z")) - Date.parse(b.resetsAt.replace("Z", ":00Z"))) <= tolerance;
  const kept = previous.windows.filter(old => !incoming.some(next => same(old, next)));
  const windows = [...kept, ...incoming].sort(order);
  const asOf = windows.reduce<string | null>((max, w) => (max === null || w.end > max ? w.end : max), null);
  const dataset: HarnessWindowsDataset = {
    schema: HARNESS_WINDOWS_SCHEMA, asOf, qualifyingMovementPp: QUALIFYING_MOVEMENT_PP,
    windows, weeks: summarizeHarnessWeeks(windows),
  };
  assertAnonymous(dataset, labels);
  return dataset;
}

/** Refuse to publish anything that carries a harness key or a 64-hex digest. */
export function assertAnonymous(dataset: HarnessWindowsDataset, labels?: HarnessLabels): void {
  const bytes = JSON.stringify(dataset);
  if (/[A-Fa-f0-9]{64}/.test(bytes)) throw new Error("The public harness dataset contains a 64-character hex string.");
  for (const row of labels?.harnesses ?? []) {
    if (bytes.includes(row.key.slice(0, 12))) throw new Error("The public harness dataset contains part of a harness key.");
  }
}

export function parseHarnessWindowsDataset(raw: unknown): HarnessWindowsDataset {
  const doc = raw as Record<string, unknown> | null;
  if (!doc || doc.schema !== HARNESS_WINDOWS_SCHEMA || !Array.isArray(doc.windows) || !Array.isArray(doc.weeks)) {
    throw new Error("Unexpected public harness dataset.");
  }
  return doc as unknown as HarnessWindowsDataset;
}
