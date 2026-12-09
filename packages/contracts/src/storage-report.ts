// Storage report: the shape an operator sees. Every field is a number, a class
// name from the fixed lists below, or an opaque account label. Nothing here can
// carry a stored value, a key, a name, or an address.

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

/** Where a row class is stored in the tenant database. */
export const STORAGE_ROW_STORES = ["entities", "changelog"] as const;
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
  readonly d1Bytes: number;
  readonly ledgerD1Bytes: number;
  readonly ledgerR2Bytes: number;
  readonly writesThisMonth: number;
  readonly blobPutsThisMonth: number;
  readonly tombstones: number;
  readonly classes: readonly StorageClassFigure[];
}

export interface StorageAccountReport {
  readonly label: StorageAccountLabel;
  /** Tenant database file size as D1 reports it, or the ledger's figure when D1 does not. */
  readonly d1Bytes: number;
  readonly d1CapBytes: number;
  readonly d1CapShare: number;
  /** Bytes of all row, relay, and changelog classes; the rest of d1Bytes is indexes and page overhead. */
  readonly d1PayloadBytes: number;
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
  readonly accounts: number;
  readonly median: number;
  readonly p90: number;
  readonly p99: number;
  readonly max: number;
}

export interface StorageCapCounts {
  readonly over50: number;
  readonly over80: number;
  readonly over100: number;
}

export interface StorageReportSummary {
  readonly accounts: number;
  readonly failedAccounts: number;
  readonly totals: {
    readonly d1Bytes: number;
    readonly d1PayloadBytes: number;
    readonly r2Bytes: number;
    readonly r2Objects: number;
    readonly writesThisMonth: number;
    readonly classes: readonly StorageClassFigure[];
  };
  readonly d1Bytes: StorageDistribution;
  readonly r2Bytes: StorageDistribution;
  readonly d1Cap: StorageCapCounts;
  readonly r2Cap: StorageCapCounts;
  readonly largestClasses: readonly StorageClassName[];
}

export interface StorageReportPage {
  readonly format: "vapor-storage-report/1";
  readonly accounts: readonly StorageAccountReport[];
  readonly failedAccounts: number;
  /** Opaque resume point (a control-database row number), or null when the run reached the end. */
  readonly nextCursor: number | null;
  readonly stoppedBy: "end" | "account-limit" | "row-budget" | "time-budget" | "single-account";
  readonly cost: {
    readonly tenantStatements: number;
    readonly tenantRowsRead: number;
    readonly controlRowsRead: number;
  };
  readonly summary: StorageReportSummary;
}

const LABEL_RE = /^(acct-[0-9a-f]{16}|[a-z0-9_-]{1,54})$/;
const CLASS_SET = new Set<string>(STORAGE_CLASS_NAMES);

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * Refuse any page that holds something other than numbers, fixed class names, and
 * labels. The report writer runs this before it prints or saves a page.
 */
export function assertStorageReportPage(value: unknown): asserts value is StorageReportPage {
  const fail = (where: string): never => { throw new TypeError(`Storage report shape refused at ${where}.`); };
  const walk = (node: unknown, path: string): void => {
    if (node === null || isCount(node)) return;
    if (typeof node === "string") {
      const key = path.slice(path.lastIndexOf(".") + 1);
      if (key === "label" && LABEL_RE.test(node)) return;
      if (key === "format" && node === "vapor-storage-report/1") return;
      if (key === "stoppedBy" && ["end", "account-limit", "row-budget", "time-budget", "single-account"].includes(node)) return;
      if ((key === "class" || /^largestClasses\[\d+\]$/.test(key)) && CLASS_SET.has(node)) return;
      fail(path);
    }
    if (Array.isArray(node)) { node.forEach((item, i) => walk(item, `${path}[${i}]`)); return; }
    if (typeof node === "object") {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) walk(v, `${path}.${k}`);
      return;
    }
    fail(path);
  };
  walk(value, "page");
}
