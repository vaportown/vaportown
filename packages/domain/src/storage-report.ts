// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  STORAGE_CLASS_NAMES,
  type StorageAccountMeasure,
  type StorageAccountReport,
  type StorageAggregate,
  type StorageCapCounts,
  type StorageClassFigure,
  type StorageClassName,
  type StorageDistribution,
  type StorageReportSummary,
  type StorageShared,
  type StorageSharedClass,
  type StorageSharedTotal,
  type StorageSharedDistribution,
} from "@vaportown/contracts";

const CLASS_ORDER = new Map(STORAGE_CLASS_NAMES.map((name, i) => [name, i]));

function sortClasses(classes: Iterable<StorageClassFigure>): StorageClassFigure[] {
  return [...classes].sort((a, b) => CLASS_ORDER.get(a.class)! - CLASS_ORDER.get(b.class)!);
}

/** Add figures of the same class together; drop empty classes. */
export function mergeClassFigures(lists: Iterable<readonly StorageClassFigure[]>): StorageClassFigure[] {
  const out = new Map<StorageClassName, { count: number; bytes: number }>();
  for (const list of lists) {
    for (const fig of list) {
      const acc = out.get(fig.class) ?? { count: 0, bytes: 0 };
      acc.count += fig.count;
      acc.bytes += fig.bytes;
      out.set(fig.class, acc);
    }
  }
  return sortClasses([...out].filter(([, v]) => v.count > 0 || v.bytes > 0)
    .map(([cls, v]) => ({ class: cls, count: v.count, bytes: v.bytes })));
}

/** The `n` classes with the most bytes, largest first; ties keep the fixed class order. */
export function largestClasses(classes: readonly StorageClassFigure[], n = 3): StorageClassName[] {
  return sortClasses(classes.filter(c => c.bytes > 0))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, n)
    .map(c => c.class);
}

const isBlobClass = (name: StorageClassName) => name.startsWith("blobs.");
const isProjectedClass = (name: StorageClassName) => name.startsWith("projected:");

function share(bytes: number, cap: number): number {
  return cap > 0 ? Math.round((bytes / cap) * 1e6) / 1e6 : 0;
}

export function buildAccountReport(
  m: StorageAccountMeasure,
  caps: { readonly d1CapBytes: number; readonly r2CapBytes: number },
): StorageAccountReport {
  const classes = mergeClassFigures([m.classes]);
  const d1Classes = classes.filter(c => !isBlobClass(c.class) && !isProjectedClass(c.class));
  const blobClasses = classes.filter(c => isBlobClass(c.class));
  const r2Bytes = blobClasses.reduce((s, c) => s + c.bytes, 0);
  const d1PayloadBytes = d1Classes.reduce((s, c) => s + c.bytes, 0);
  return {
    label: m.label,
    d1Bytes: m.d1Bytes,
    d1CapBytes: caps.d1CapBytes,
    d1CapShare: share(m.d1Bytes, caps.d1CapBytes),
    d1PayloadBytes,
    d1GapBytes: Math.max(0, m.d1Bytes - d1PayloadBytes),
    projectedBytes: classes.filter(c => isProjectedClass(c.class)).reduce((s, c) => s + c.bytes, 0),
    r2Bytes,
    r2Objects: blobClasses.reduce((s, c) => s + c.count, 0),
    r2CapBytes: caps.r2CapBytes,
    r2CapShare: share(r2Bytes, caps.r2CapBytes),
    ledgerD1Bytes: m.ledgerD1Bytes,
    ledgerR2Bytes: m.ledgerR2Bytes,
    writesThisMonth: m.writesThisMonth,
    blobPutsThisMonth: m.blobPutsThisMonth,
    tombstones: m.tombstones,
    classes,
    largestClasses: largestClasses(classes.filter(c => !isProjectedClass(c.class))),
  };
}

/** Nearest-rank percentile of `values` (0 when empty). */
export function nearestRank(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)));
  return sorted[rank - 1]!;
}

export function distribution(values: readonly number[]): StorageDistribution {
  return {
    accounts: values.length,
    median: nearestRank(values, 50),
    p90: nearestRank(values, 90),
    p99: nearestRank(values, 99),
    max: values.length ? Math.max(...values) : 0,
  };
}

/** Accounts strictly over 50%, strictly over 80%, and at or over 100% of the cap. */
export function capCounts(shares: readonly number[]): StorageCapCounts {
  return {
    over50: shares.filter(s => s > 0.5).length,
    over80: shares.filter(s => s > 0.8).length,
    over100: shares.filter(s => s >= 1).length,
  };
}

export function summarizeStorage(
  accounts: readonly StorageAccountReport[],
  failedAccounts = 0,
): StorageReportSummary {
  const classes = mergeClassFigures(accounts.map(a => a.classes));
  const sum = (pick: (a: StorageAccountReport) => number) => accounts.reduce((s, a) => s + pick(a), 0);
  return {
    accounts: accounts.length,
    failedAccounts,
    totals: {
      d1Bytes: sum(a => a.d1Bytes),
      d1PayloadBytes: sum(a => a.d1PayloadBytes),
      d1GapBytes: sum(a => a.d1GapBytes),
      projectedBytes: sum(a => a.projectedBytes),
      r2Bytes: sum(a => a.r2Bytes),
      r2Objects: sum(a => a.r2Objects),
      writesThisMonth: sum(a => a.writesThisMonth),
      classes,
    },
    d1Bytes: distribution(accounts.map(a => a.d1Bytes)),
    r2Bytes: distribution(accounts.map(a => a.r2Bytes)),
    d1Cap: capCounts(accounts.map(a => a.d1CapShare)),
    r2Cap: capCounts(accounts.map(a => a.r2CapShare)),
    largestClasses: largestClasses(classes.filter(c => !isProjectedClass(c.class))),
  };
}

/** Smallest number of accounts behind any figure in a shared aggregate. */
export const STORAGE_MIN_GROUP = 5;

/** Round to two significant digits. */
export function roundShared(n: number): number {
  return n === 0 ? 0 : Number(n.toPrecision(2));
}

/** Accounts at or above the nearest-rank position of percentile `p` among `n`. */
export function accountsAtOrAbove(n: number, p: number): number {
  if (n === 0) return 0;
  return n - Math.min(n, Math.max(1, Math.ceil((p / 100) * n))) + 1;
}

/**
 * A percentile fit to share: rounded, and null unless at least `minGroup`
 * accounts lie at or above it, so it never stands for one account.
 */
export function sharedPercentile(values: readonly number[], p: number, minGroup = STORAGE_MIN_GROUP): StorageShared {
  if (values.length < minGroup || accountsAtOrAbove(values.length, p) < minGroup) return null;
  return roundShared(nearestRank(values, p));
}

/** Round down to two significant digits, for "at least" totals. */
export function roundDownShared(n: number): number {
  if (n <= 0) return 0;
  const step = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.floor(n / step) * step;
}

/**
 * Whether a figure made of these per-account contributions may be shared: at
 * least `minGroup` accounts contribute, none contributes more than half, and
 * the two largest together contribute at most three quarters (so the
 * second-largest holder cannot subtract their own figure to find the largest).
 */
export function shareableFigure(contributions: readonly number[], minGroup = STORAGE_MIN_GROUP): boolean {
  const parts = contributions.filter(c => c > 0).sort((a, b) => b - a);
  const total = parts.reduce((s, c) => s + c, 0);
  return parts.length >= minGroup && parts[0]! * 2 <= total && (parts[0]! + parts[1]!) * 4 <= total * 3;
}

/**
 * Figures tied to each other by an identity of the tenant schema. If any one
 * of a set is hidden, every figure of the set is hidden, so none can be
 * recomputed from the others.
 *
 * - The `relay.blob_index` count is the rows of `_vapor_blobs_meta` (one per
 *   referenced or unreferenced blob), `_vapor_blob_refs` (one per referenced
 *   blob) and `_vapor_blob_cleanup` (one per queued cleanup); its bytes grow
 *   with those rows. So it is linked to the counts of every `blobs.*` class.
 * - `projected:X` is the live rows of `entities:X` in tables with a plugin
 *   schema, and its bytes are part of the entities bytes: both figures of both.
 *
 * Not identities, and so not linked: `changelog:X` against `entities:X` (the
 * changelog is pruned by device acknowledgement), and the `relay.plugin_schemas`
 * count against the projected classes (a schema row need not have live rows).
 * `relay.ledger` holds one row per account, so its count is its holders.
 * Totals are handled by their groups: a hidden part makes the total a lower bound.
 */
function linkedFigures(name: StorageClassName): { link: string; bytes: boolean; count: boolean } | null {
  if (name === "relay.blob_index") return { link: "blob-rows", bytes: true, count: true };
  if (name.startsWith("blobs.")) return { link: "blob-rows", bytes: false, count: true };
  if (name.startsWith("entities:")) return { link: `rows:${name.slice("entities:".length)}`, bytes: true, count: true };
  if (name.startsWith("projected:")) return { link: `rows:${name.slice("projected:".length)}`, bytes: true, count: true };
  return null;
}

const BYTE_GROUPS = {
  payload: (name: StorageClassName) => name.startsWith("entities:") || name.startsWith("changelog:") || name.startsWith("relay."),
  projected: (name: StorageClassName) => name.startsWith("projected:"),
  blobs: (name: StorageClassName) => name.startsWith("blobs."),
} as const;

/**
 * The shareable form of a set of account reports.
 *
 * - Every figure is rounded to two significant digits.
 * - A figure (a total, a class line, a count) is printed only when at least
 *   `minGroup` accounts contribute and none contributes more than half of it.
 * - A class that fewer than `minGroup` accounts hold is left out.
 * - When any class of a group is not printed in full, the group's total is
 *   `{ atLeast }` of the printed classes, so nothing is recovered by subtraction.
 * - No maximum; a percentile only when `minGroup` accounts lie at or above it.
 */
export function aggregateStorage(
  accounts: readonly StorageAccountReport[],
  failedAccounts = 0,
  minGroup = STORAGE_MIN_GROUP,
): StorageAggregate {
  const enough = accounts.length >= minGroup;
  const figure = (contributions: number[]): StorageShared => {
    if (!enough) return null;
    const total = contributions.reduce((s, c) => s + c, 0);
    if (total === 0) return 0;
    return shareableFigure(contributions, minGroup) ? roundShared(total) : null;
  };
  const dist = (values: number[]): StorageSharedDistribution => ({
    median: sharedPercentile(values, 50, minGroup),
    p90: sharedPercentile(values, 90, minGroup),
    p99: sharedPercentile(values, 99, minGroup),
  });
  const bucket = (n: number): StorageShared => (!enough ? null : n === 0 ? 0 : n < minGroup ? null : roundShared(n));
  const caps = (shares: number[]) => {
    const c = capCounts(shares);
    return { over50: bucket(c.over50), over80: bucket(c.over80), over100: bucket(c.over100) };
  };
  const perAccount = (name: StorageClassName, pick: (c: StorageClassFigure) => number) =>
    accounts.map(a => { const c = a.classes.find(x => x.class === name); return c ? pick(c) : 0; });

  // First pass: each class on its own.
  type Line = { name: StorageClassName; holders: number; listed: boolean; bytes: StorageShared; count: StorageShared; exactBytes: number; exactCount: number };
  const lines: Line[] = [];
  for (const name of STORAGE_CLASS_NAMES) {
    const bytes = perAccount(name, c => c.bytes);
    const counts = perAccount(name, c => c.count);
    const holders = counts.filter(c => c > 0).length;
    if (holders === 0) continue;
    const listed = enough && holders >= minGroup;
    lines.push({
      name, holders, listed,
      bytes: listed ? figure(bytes) : null,
      count: listed ? figure(counts) : null,
      exactBytes: bytes.reduce((s, v) => s + v, 0),
      exactCount: counts.reduce((s, v) => s + v, 0),
    });
  }
  // Second pass: a hidden figure hides every figure linked to it by an identity.
  const brokenLinks = new Set<string>();
  for (const l of lines) {
    const k = linkedFigures(l.name);
    if (k && ((k.bytes && l.bytes === null) || (k.count && l.count === null))) brokenLinks.add(k.link);
  }
  for (const l of lines) {
    const k = linkedFigures(l.name);
    if (!k || !brokenLinks.has(k.link)) continue;
    if (k.bytes) l.bytes = null;
    if (k.count) l.count = null;
  }

  const classes: StorageSharedClass[] = [];
  // Per group: whether every class held by anyone is printed in full, and the exact sum of what is printed.
  const groups = new Map<string, { complete: boolean; printed: number }>();
  const note = (group: string, full: boolean, value: number) => {
    const g = groups.get(group) ?? { complete: true, printed: 0 };
    g.complete &&= full;
    g.printed += full ? value : 0;
    groups.set(group, g);
  };
  for (const l of lines) {
    if (l.listed) classes.push({ class: l.name, accounts: roundShared(l.holders), count: l.count, bytes: l.bytes });
    for (const [group, inGroup] of Object.entries(BYTE_GROUPS)) {
      if (inGroup(l.name)) note(group, l.bytes !== null, l.exactBytes);
    }
    if (BYTE_GROUPS.blobs(l.name)) note("blobObjects", l.count !== null, l.exactCount);
  }
  const groupTotal = (group: string, exact: number[]): StorageSharedTotal => {
    if (!enough) return null;
    const g = groups.get(group);
    if (!g || g.complete) return figure(exact);
    return { atLeast: roundDownShared(g.printed) };
  };

  const payload = groupTotal("payload", accounts.map(a => a.d1PayloadBytes));
  const gap = figure(accounts.map(a => a.d1GapBytes));
  // The file size is rows plus the rest; it stays exact only when both parts are.
  const d1Exact = accounts.map(a => a.d1Bytes);
  let d1: StorageSharedTotal = figure(d1Exact);
  if (enough && (typeof payload !== "number" || gap === null)) {
    const lower = (typeof payload === "number" ? payload : payload?.atLeast ?? 0) + (gap ?? 0);
    d1 = { atLeast: roundDownShared(lower) };
  }

  return {
    format: "vapor-storage-aggregate/1",
    minGroup,
    accounts: roundShared(accounts.length),
    failedAccounts: roundShared(failedAccounts),
    totals: {
      d1Bytes: d1,
      d1PayloadBytes: payload,
      d1GapBytes: gap,
      projectedBytes: groupTotal("projected", accounts.map(a => a.projectedBytes)),
      r2Bytes: groupTotal("blobs", accounts.map(a => a.r2Bytes)),
      r2Objects: groupTotal("blobObjects", accounts.map(a => a.r2Objects)),
      writesThisMonth: figure(accounts.map(a => a.writesThisMonth)),
    },
    classes,
    d1Bytes: dist(d1Exact),
    d1GapBytes: dist(accounts.map(a => a.d1GapBytes)),
    r2Bytes: dist(accounts.map(a => a.r2Bytes)),
    d1Cap: caps(accounts.map(a => a.d1CapShare)),
    r2Cap: caps(accounts.map(a => a.r2CapShare)),
  };
}
