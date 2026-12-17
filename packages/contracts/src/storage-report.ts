// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Storage report: the shapes an operator sees. Every field is a number, null
// (a suppressed figure), a class name or category from the fixed lists below,
// or an opaque account label. Nothing here can carry a stored value, a key, a
// name, or an address.

/** Classes of synced rows, derived from (namespace, table) by a fixed mapping. */
export const STORAGE_ROW_CLASSES = [
  "core.tasks",
  "core.record_facets",
  "core.plugins",
  "core.other",
  "forum.threads",
  "forum.posts",
  "forum.tasks",
  "forum.questions",
  "forum.decisions",
  "forum.other",
  "plugin.other",
] as const;
export type StorageRowClass = (typeof STORAGE_ROW_CLASSES)[number];

/**
 * Where a row class is stored in the tenant database. `projected` is an
 * estimate: the envelope bytes of live rows whose table has a registered plugin
 * schema, an upper bound on the copy the relay keeps in projection tables.
 */
export const STORAGE_ROW_STORES = ["entities", "changelog", "projected"] as const;
export type StorageRowStore = (typeof STORAGE_ROW_STORES)[number];

/** The relay's own bookkeeping tables in the tenant database. */
export const STORAGE_RELAY_CLASSES = [
  "relay.blob_index",
  "relay.devices",
  "relay.plugin_schemas",
  "relay.ledger",
] as const;
export type StorageRelayClass = (typeof STORAGE_RELAY_CLASSES)[number];

/** Blob objects by state, from the tenant database's blob index. */
export const STORAGE_BLOB_CLASSES = [
  "blobs.referenced",
  "blobs.unreferenced",
  "blobs.cleanup_queued",
] as const;
export type StorageBlobClass = (typeof STORAGE_BLOB_CLASSES)[number];

export type StorageClassName =
  | `${StorageRowStore}:${StorageRowClass}`
  | StorageRelayClass
  | StorageBlobClass;

export const STORAGE_CLASS_NAMES: readonly StorageClassName[] = [
  ...STORAGE_ROW_STORES.flatMap(store => STORAGE_ROW_CLASSES.map(cls => `${store}:${cls}` as const)),
  ...STORAGE_RELAY_CLASSES,
  ...STORAGE_BLOB_CLASSES,
];

/**
 * Why an account could not be read. Chosen by the report from fixed signals;
 * no text from wrangler, Cloudflare, or SQLite is ever kept.
 */
export const STORAGE_FAILURE_CATEGORIES = [
  "auth",
  "rate-limit",
  "not-found",
  "no-schema",
  "timeout",
  "shape",
  "other",
] as const;
export type StorageFailureCategory = (typeof STORAGE_FAILURE_CATEGORIES)[number];

/** `acct-` and 16 hex digits of a per-run keyed digest, or the id the operator asked for. */
export type StorageAccountLabel = string;

export interface StorageClassFigure {
  readonly class: StorageClassName;
  /** Rows in the tenant database, or objects for blob classes. */
  readonly count: number;
  /** UTF-8 bytes of text columns plus 8 per integer column; blob classes: object bytes. */
  readonly bytes: number;
}

/** Measured figures for one account, before shares and rankings are derived. */
export interface StorageAccountMeasure {
  readonly label: StorageAccountLabel;
  readonly tombstones: number;
  readonly classes: readonly StorageClassFigure[];
  readonly d1Bytes: number;
  readonly blobPutsThisMonth: number;
  readonly ledgerD1Bytes: number;
  readonly ledgerR2Bytes: number;
  readonly writesThisMonth: number;
}

export interface StorageAccountReport {
  readonly label: StorageAccountLabel;
  /** Tenant database file size as D1 reports it, or the ledger's figure when D1 does not. */
  readonly d1Bytes: number;
  readonly d1CapBytes: number;
  readonly d1CapShare: number;
  /** Bytes of the entity, changelog, and relay classes. */
  readonly d1PayloadBytes: number;
  /** d1Bytes minus d1PayloadBytes: indexes, plugin projection tables, and free pages. */
  readonly d1GapBytes: number;
  /** Estimated bytes of the plugin projection copy (sum of the `projected:` classes). */
  readonly projectedBytes: number;
  readonly r2Bytes: number;
  readonly r2Objects: number;
  readonly r2CapBytes: number;
  readonly r2CapShare: number;
  /** The relay's own quota ledger, for comparison with the measured figures. */
  readonly ledgerD1Bytes: number;
  readonly ledgerR2Bytes: number;
  readonly writesThisMonth: number;
  readonly blobPutsThisMonth: number;
  readonly tombstones: number;
  readonly classes: readonly StorageClassFigure[];
  /** The three classes with the most bytes, largest first. */
  readonly largestClasses: readonly StorageClassName[];
}

export interface StorageDistribution {
  readonly p99: number;
  readonly median: number;
  readonly accounts: number;
  readonly max: number;
  readonly p90: number;
}

export interface StorageCapCounts {
  readonly over50: number;
  readonly over80: number;
  readonly over100: number;
}

export interface StorageReportSummary {
  readonly largestClasses: readonly StorageClassName[];
  readonly failedAccounts: number;
  readonly d1Bytes: StorageDistribution;
  readonly totals: {
    readonly d1Bytes: number;
    readonly d1PayloadBytes: number;
    readonly d1GapBytes: number;
    readonly projectedBytes: number;
    readonly r2Bytes: number;
    readonly r2Objects: number;
    readonly writesThisMonth: number;
    readonly classes: readonly StorageClassFigure[];
  };
  readonly d1Cap: StorageCapCounts;
  readonly r2Bytes: StorageDistribution;
  readonly accounts: number;
  readonly r2Cap: StorageCapCounts;
}

export type StorageStopReason =
  | "account-limit"
  | "failure"
  | "end"
  | "row-budget"
  | "time-budget"
  | "single-account";

/**
 * One invocation's working file. It holds per-account figures and stays on the
 * operator's machine; only a StorageAggregate is shared.
 */
export interface StorageReportPage {
  readonly format: "vapor-storage-report/2";
  readonly accounts: readonly StorageAccountReport[];
  readonly failedAccounts: number;
  /** The failure that stopped the page, if one did. */
  readonly failure: StorageFailureCategory | null;
  /** Private working pages need their starting cursor for a contiguous merge. */
  readonly startCursor?: number;
  /** Opaque resume point (a control-database row number), or null when the run reached the end. */
  readonly nextCursor: number | null;
  /** When a failure stopped the page: the cursor that skips the failed account. */
  readonly skipCursor: number | null;
  readonly stoppedBy: StorageStopReason;
  readonly cost: {
    readonly calls: number;
    readonly tenantStatements: number;
    readonly tenantRowsRead: number;
    readonly controlRowsRead: number;
  };
  readonly summary: StorageReportSummary;
}

/** A figure, or null where it is suppressed. */
export type StorageShared = number | null;

/**
 * A total: exact, or `{ atLeast }` (the sum of the printed parts, rounded down)
 * when a part is suppressed, so no part can be recovered by subtraction; null
 * when the total itself is suppressed.
 */
export type StorageSharedTotal = number | { readonly atLeast: number } | null;

/**
 * Shared percentiles. There is no maximum, and a percentile is null unless at
 * least `minGroup` accounts lie at or above its rank.
 */
export interface StorageSharedDistribution {
  readonly median: StorageShared;
  readonly p90: StorageShared;
  readonly p99: StorageShared;
}

export interface StorageSharedClass {
  readonly bytes: StorageShared;
  readonly accounts: StorageShared;
  readonly class: StorageClassName;
  readonly count: StorageShared;
}

/**
 * The shareable form: totals, class totals, and distributions, every figure
 * rounded to two significant digits. A figure is printed only when at least
 * `minGroup` accounts contribute to it and no one account contributes more
 * than half of it; otherwise it is null.
 */
export interface StorageAggregate {
  readonly failedAccounts: StorageShared;
  readonly r2Cap: { readonly over50: StorageShared; readonly over80: StorageShared; readonly over100: StorageShared };
  readonly d1Cap: { readonly over50: StorageShared; readonly over80: StorageShared; readonly over100: StorageShared };
  readonly d1GapBytes: StorageSharedDistribution;
  readonly minGroup: number;
  readonly accounts: StorageShared;
  readonly format: "vapor-storage-aggregate/1";
  readonly totals: {
    readonly d1Bytes: StorageSharedTotal;
    readonly d1PayloadBytes: StorageSharedTotal;
    readonly d1GapBytes: StorageSharedTotal;
    readonly projectedBytes: StorageSharedTotal;
    readonly r2Bytes: StorageSharedTotal;
    readonly r2Objects: StorageSharedTotal;
    readonly writesThisMonth: StorageSharedTotal;
  };
  readonly classes: readonly StorageSharedClass[];
  readonly r2Bytes: StorageSharedDistribution;
  readonly d1Bytes: StorageSharedDistribution;
}

const DIGEST_LABEL_RE = /^acct-[0-9a-f]{16}$/;
const ID_LABEL_RE = /^[a-z0-9_-]{1,54}$/;
const CLASS_SET = new Set<string>(STORAGE_CLASS_NAMES);
const FAILURE_SET = new Set<string>(STORAGE_FAILURE_CATEGORIES);
const STOP_SET = new Set(["end", "account-limit", "row-budget", "time-budget", "failure", "single-account"]);

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function walkShape(value: unknown, allowString: (key: string, text: string) => boolean): void {
  const fail = (where: string): never => { throw new TypeError(`Storage report shape refused at ${where}.`); };
  const walk = (node: unknown, path: string): void => {
    if (node === null || isCount(node)) return;
    if (typeof node === "string") {
      const key = path.slice(path.lastIndexOf(".") + 1).replace(/\[\d+\]$/, "");
      if (allowString(key, node)) return;
      fail(path);
    }
    if (Array.isArray(node)) { node.forEach((item, i) => walk(item, `${path}[${i}]`)); return; }
    if (typeof node === "object") {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) walk(v, `${path}.${k}`);
      return;
    }
    fail(path);
  };
  walk(value, "root");
}

/**
 * Refuse any page that holds something other than numbers, fixed class names,
 * fixed categories, and labels. The report runs this before it prints or saves.
 */
export function assertStorageReportPage(value: unknown): asserts value is StorageReportPage {
  const single = (value as { stoppedBy?: unknown } | null)?.stoppedBy === "single-account";
  walkShape(value, (key, text) => {
    if (key === "label") return DIGEST_LABEL_RE.test(text) || (single && ID_LABEL_RE.test(text));
    if (key === "format") return text === "vapor-storage-report/2";
    if (key === "stoppedBy") return STOP_SET.has(text);
    if (key === "failure") return FAILURE_SET.has(text);
    if (key === "class" || key === "largestClasses") return CLASS_SET.has(text);
    return false;
  });
}

/** Refuse any aggregate that holds something other than numbers, nulls, and fixed class names. */
export function assertStorageAggregate(value: unknown): asserts value is StorageAggregate {
  walkShape(value, (key, text) =>
    (key === "format" && text === "vapor-storage-aggregate/1") || (key === "class" && CLASS_SET.has(text)));
}
