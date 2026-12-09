import {
  STORAGE_CLASS_NAMES,
  type StorageAccountMeasure,
  type StorageAccountReport,
  type StorageCapCounts,
  type StorageClassFigure,
  type StorageClassName,
  type StorageDistribution,
  type StorageReportSummary,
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

function share(bytes: number, cap: number): number {
  return cap > 0 ? Math.round((bytes / cap) * 1e6) / 1e6 : 0;
}

export function buildAccountReport(
  m: StorageAccountMeasure,
  caps: { readonly d1CapBytes: number; readonly r2CapBytes: number },
): StorageAccountReport {
  const classes = mergeClassFigures([m.classes]);
  const d1Classes = classes.filter(c => !isBlobClass(c.class));
  const blobClasses = classes.filter(c => isBlobClass(c.class));
  const r2Bytes = blobClasses.reduce((s, c) => s + c.bytes, 0);
  return {
    label: m.label,
    d1Bytes: m.d1Bytes,
    d1CapBytes: caps.d1CapBytes,
    d1CapShare: share(m.d1Bytes, caps.d1CapBytes),
    d1PayloadBytes: d1Classes.reduce((s, c) => s + c.bytes, 0),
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
    largestClasses: largestClasses(classes),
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
      r2Bytes: sum(a => a.r2Bytes),
      r2Objects: sum(a => a.r2Objects),
      writesThisMonth: sum(a => a.writesThisMonth),
      classes,
    },
    d1Bytes: distribution(accounts.map(a => a.d1Bytes)),
    r2Bytes: distribution(accounts.map(a => a.r2Bytes)),
    d1Cap: capCounts(accounts.map(a => a.d1CapShare)),
    r2Cap: capCounts(accounts.map(a => a.r2CapShare)),
    largestClasses: largestClasses(classes),
  };
}
