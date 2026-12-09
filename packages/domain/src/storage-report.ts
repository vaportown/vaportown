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

/**
 * The shareable form of a set of account reports. Figures are rounded to two
 * significant digits; a figure that fewer than `minGroup` accounts contribute
 * to is null; a class that fewer than `minGroup` accounts hold is left out;
 * no maximum is given, and a percentile only when `minGroup` accounts lie at
 * or above it. Totals are kept, though one account can dominate a total.
 */
export function aggregateStorage(
  accounts: readonly StorageAccountReport[],
  failedAccounts = 0,
  minGroup = STORAGE_MIN_GROUP,
): StorageAggregate {
  const enough = accounts.length >= minGroup;
  const shared = (n: number): StorageShared => (enough ? roundShared(n) : null);
  const sum = (pick: (a: StorageAccountReport) => number) => shared(accounts.reduce((s, a) => s + pick(a), 0));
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
  const classes: StorageSharedClass[] = [];
  if (enough) {
    for (const name of STORAGE_CLASS_NAMES) {
      const holders = accounts.map(a => a.classes.find(c => c.class === name)).filter((c): c is StorageClassFigure => !!c && c.count > 0);
      if (holders.length < minGroup) continue;
      classes.push({
        class: name,
        accounts: roundShared(holders.length),
        count: roundShared(holders.reduce((s, c) => s + c.count, 0)),
        bytes: roundShared(holders.reduce((s, c) => s + c.bytes, 0)),
      });
    }
  }
  return {
    format: "vapor-storage-aggregate/1",
    minGroup,
    accounts: roundShared(accounts.length),
    failedAccounts: roundShared(failedAccounts),
    totals: {
      d1Bytes: sum(a => a.d1Bytes),
      d1PayloadBytes: sum(a => a.d1PayloadBytes),
      d1GapBytes: sum(a => a.d1GapBytes),
      projectedBytes: sum(a => a.projectedBytes),
      r2Bytes: sum(a => a.r2Bytes),
      r2Objects: sum(a => a.r2Objects),
      writesThisMonth: sum(a => a.writesThisMonth),
    },
    classes,
    d1Bytes: dist(accounts.map(a => a.d1Bytes)),
    d1GapBytes: dist(accounts.map(a => a.d1GapBytes)),
    r2Bytes: dist(accounts.map(a => a.r2Bytes)),
    d1Cap: caps(accounts.map(a => a.d1CapShare)),
    r2Cap: caps(accounts.map(a => a.r2CapShare)),
  };
}
