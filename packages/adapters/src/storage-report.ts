// Operator storage report over the per-account tenant databases.
//
// Every tenant statement here returns counts and byte lengths only. A value
// column may appear in a select list only as `length(CAST(col AS BLOB))`, and
// namespace and table names only inside the fixed class mapping, which yields
// string literals. tests/integration/storage-report.test.ts parses every
// statement and fails if one selects a value column.

import {
  STORAGE_CLASS_NAMES,
  STORAGE_ROW_CLASSES,
  type StorageAccountMeasure,
  type StorageClassFigure,
  type StorageClassName,
  type StorageRowClass,
  type StorageRowStore,
} from "@vaportown/contracts";

/** One statement's result: rows plus what the database reported about the run. */
export interface StorageSqlResult {
  readonly rows: readonly Record<string, unknown>[];
  /** Database file size after the statement (D1 `meta.size_after`), when reported. */
  readonly sizeAfter: number | null;
  /** Rows the database read (D1 `meta.rows_read`), when reported. */
  readonly rowsRead: number | null;
}

/** Runs statements against one database, read-only, and returns one result per statement. */
export type StorageSqlRunner = (statements: readonly string[]) => Promise<readonly StorageSqlResult[]>;

export interface StorageTenantRef {
  readonly accountId: string;
  readonly databaseId: string;
}

const ROW_CLASS_TABLES: Readonly<Record<StorageRowClass, readonly [string, string | null] | null>> = {
  "core.tasks": ["core", "core_tasks"],
  "core.record_facets": ["core", "core_record_facets"],
  "core.plugins": ["core", "core_plugins"],
  "core.other": ["core", null],
  "forum.threads": ["plugin:forum", "threads"],
  "forum.posts": ["plugin:forum", "posts"],
  "forum.tasks": ["plugin:forum", "tasks"],
  "forum.questions": ["plugin:forum", "questions"],
  "forum.decisions": ["plugin:forum", "decisions"],
  "forum.other": ["plugin:forum", null],
  "plugin.other": null,
};

/** The fixed (namespace, table) to class mapping as SQL; every branch yields a literal. */
export function rowClassCase(store: StorageRowStore): string {
  const branches = STORAGE_ROW_CLASSES.flatMap(cls => {
    const match = ROW_CLASS_TABLES[cls];
    if (!match) return [];
    const [ns, table] = match;
    const cond = table === null ? `namespace = '${ns}'` : `namespace = '${ns}' AND table_name = '${table}'`;
    return [`WHEN ${cond} THEN '${store}:${cls}'`];
  });
  return `CASE ${branches.join(" ")} ELSE '${store}:plugin.other' END`;
}

const len = (col: string) => `length(CAST(${col} AS BLOB))`;
const sizeSum = (cols: readonly string[], intColumns: number) =>
  `COALESCE(SUM(${cols.map(len).join(" + ")} + ${intColumns * 8}), 0)`;

type Window = { readonly lo: number; readonly hi: number };
const inWindow = (w: Window, alias = "") => `${alias}rowid > ${w.lo} AND ${alias}rowid <= ${w.hi}`;

/** Tables read in rowid windows, so no single statement scans more than one window. */
export const WINDOWED_TABLES = [
  "_vapor_entities",
  "_vapor_changelog",
  "_vapor_blobs_meta",
  "_vapor_blob_refs",
  "_vapor_blob_cleanup",
] as const;
type WindowedTable = (typeof WINDOWED_TABLES)[number];

export function maxRowidStatement(): string {
  return `SELECT ${WINDOWED_TABLES.map(t => `(SELECT COALESCE(MAX(rowid), 0) FROM ${t}) AS ${t.slice(1)}_max`).join(", ")}`;
}

export function windowStatements(table: WindowedTable, w: Window): string[] {
  switch (table) {
    case "_vapor_entities":
      return [`SELECT ${rowClassCase("entities")} AS class, COUNT(*) AS count, ` +
        `${sizeSum(["namespace", "table_name", "pk", "hlc", "col_hlcs_json", "envelope_json"], 4)} AS bytes, ` +
        `COALESCE(SUM(deleted), 0) AS tombstones FROM _vapor_entities WHERE ${inWindow(w)} GROUP BY 1`];
    case "_vapor_changelog":
      return [`SELECT ${rowClassCase("changelog")} AS class, COUNT(*) AS count, ` +
        `${sizeSum(["namespace", "table_name", "pk", "op", "hlc", "col_hlcs_json", "envelope_json"], 2)} AS bytes ` +
        `FROM _vapor_changelog WHERE ${inWindow(w)} GROUP BY 1`];
    case "_vapor_blobs_meta":
      return [
        `SELECT CASE WHEN r.refs > 0 THEN 'blobs.referenced' ELSE 'blobs.unreferenced' END AS class, ` +
          `COUNT(*) AS count, COALESCE(SUM(m.bytes), 0) AS bytes FROM _vapor_blobs_meta m ` +
          `LEFT JOIN _vapor_blob_refs r ON r.sha256 = m.sha256 WHERE ${inWindow(w, "m.")} GROUP BY 1`,
        `SELECT 'relay.blob_index' AS class, COUNT(*) AS count, ` +
          `${sizeSum(["sha256", "mime", "generation"], 2)} AS bytes FROM _vapor_blobs_meta WHERE ${inWindow(w)}`,
      ];
    case "_vapor_blob_refs":
      return [`SELECT 'relay.blob_index' AS class, COUNT(*) AS count, ${sizeSum(["sha256"], 3)} AS bytes ` +
        `FROM _vapor_blob_refs WHERE ${inWindow(w)}`];
    case "_vapor_blob_cleanup":
      return [
        `SELECT 'blobs.cleanup_queued' AS class, COUNT(*) AS count, COALESCE(SUM(bytes), 0) AS bytes ` +
          `FROM _vapor_blob_cleanup WHERE ${inWindow(w)}`,
        `SELECT 'relay.blob_index' AS class, COUNT(*) AS count, ${sizeSum(["object_key"], 1)} AS bytes ` +
          `FROM _vapor_blob_cleanup WHERE ${inWindow(w)}`,
      ];
  }
}

const PERIOD_RE = /^[0-9]{4}-[0-9]{2}$/;

/** Small relay tables (one row, or one per device or plugin table), read whole. */
export function fixedStatements(periodYm: string): string[] {
  if (!PERIOD_RE.test(periodYm)) throw new Error("Invalid quota period.");
  const ledgerNumber = (field: string, as: string) =>
    `CAST(COALESCE(json_extract(state, '$.${field}'), 0) AS INTEGER) AS ${as}`;
  return [
    `SELECT 'relay.devices' AS class, COUNT(*) AS count, ${sizeSum(["device_id"], 2)} AS bytes FROM _vapor_device_cursors`,
    `SELECT 'relay.plugin_schemas' AS class, COUNT(*) AS count, ` +
      `${sizeSum(["namespace", "table_name", "spec_json"], 1)} AS bytes FROM _vapor_plugin_schemas`,
    `SELECT 'relay.ledger' AS class, COUNT(*) AS count, ${sizeSum(["state"], 1)} AS bytes FROM _vapor_ledger`,
    `SELECT ${ledgerNumber("d1Bytes", "ledger_d1_bytes")}, ${ledgerNumber("r2Bytes", "ledger_r2_bytes")}, ` +
      `${ledgerNumber("monthlyWriteOps", "monthly_write_ops")}, ${ledgerNumber("monthlyBlobPuts", "monthly_blob_puts")} ` +
      `FROM _vapor_ledger WHERE id = 1`,
    `SELECT COUNT(*) AS current_period FROM _vapor_ledger WHERE id = 1 AND json_extract(state, '$.quotaPeriodYm') = '${periodYm}'`,
  ];
}

/** Every statement shape the report can send to a tenant database, for the column test. */
export function allTenantStatements(): string[] {
  const w = { lo: 0, hi: 1000 };
  return [maxRowidStatement(), ...fixedStatements("2026-01"), ...WINDOWED_TABLES.flatMap(t => windowStatements(t, w))];
}

/** The control database query: one page of tenant registrations after an opaque row number. */
export function controlPageStatement(cursor: number, limit: number): string {
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new Error("Invalid cursor.");
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error("Invalid limit.");
  return `SELECT rowid AS seq, account_id, database_id FROM user_sync_databases WHERE rowid > ${cursor} ORDER BY rowid LIMIT ${limit + 1}`;
}

const ACCOUNT_ID_RE = /^[a-z0-9_-]{1,54}$/;

export function controlAccountStatement(accountId: string): string {
  if (!ACCOUNT_ID_RE.test(accountId)) throw new Error("Invalid account id.");
  return `SELECT rowid AS seq, account_id, database_id FROM user_sync_databases WHERE account_id = '${accountId}' LIMIT 1`;
}

const CLASS_SET = new Set<string>(STORAGE_CLASS_NAMES);
const NUMERIC_KEYS = new Set([
  "count", "bytes", "tombstones", "ledger_d1_bytes", "ledger_r2_bytes", "monthly_write_ops",
  "monthly_blob_puts", "current_period", ...WINDOWED_TABLES.map(t => `${t.slice(1)}_max`),
]);

export function storageCount(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === "bigint" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) throw new TypeError("Storage report expected a count.");
  return n;
}

/** Refuse any tenant row that holds something other than counts and fixed class names. */
export function checkTenantRow(row: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(row)) {
    if (key === "class") {
      if (typeof value !== "string" || !CLASS_SET.has(value)) throw new TypeError("Storage report refused a class name.");
    } else if (NUMERIC_KEYS.has(key)) {
      storageCount(value);
    } else {
      throw new TypeError("Storage report refused a column.");
    }
  }
}

export class StorageBudgetExceeded extends Error {
  constructor(readonly budget: "row-budget" | "time-budget") {
    super(`Storage report stopped by its ${budget}.`);
  }
}

export interface StorageBudget {
  /** Rows still allowed this invocation; decremented as tenants are read. */
  rowsLeft: number;
  readonly deadlineMs: number;
  readonly nowMs: () => number;
}

export interface StorageCost {
  tenantStatements: number;
  tenantRowsRead: number;
  controlRowsRead: number;
}

/** Measure one tenant database through `run`, in rowid windows, within `budget`. */
export async function measureTenant(
  run: StorageSqlRunner,
  opts: { readonly label: string; readonly window: number; readonly periodYm: string; readonly budget: StorageBudget; readonly cost: StorageCost },
): Promise<StorageAccountMeasure> {
  const { budget, cost } = opts;
  if (!Number.isSafeInteger(opts.window) || opts.window < 1) throw new Error("Invalid window.");
  let sizeAfter: number | null = null;
  let rowsSpent = 0;

  const exec = async (statements: readonly string[]) => {
    if (budget.nowMs() > budget.deadlineMs) throw new StorageBudgetExceeded("time-budget");
    const results = await run(statements);
    if (results.length !== statements.length) throw new Error("Storage report result count mismatch.");
    cost.tenantStatements += statements.length;
    for (const r of results) {
      for (const row of r.rows) checkTenantRow(row);
      if (typeof r.sizeAfter === "number" && Number.isFinite(r.sizeAfter)) sizeAfter = Math.max(sizeAfter ?? 0, r.sizeAfter);
      const counted = r.rows.reduce((s, row) => s + storageCount(row["count"]), 0);
      const read = Math.max(counted, r.rowsRead ?? 0);
      rowsSpent += read;
      cost.tenantRowsRead += read;
    }
    if (rowsSpent > budget.rowsLeft) throw new StorageBudgetExceeded("row-budget");
    return results;
  };

  const [maxes, ...fixed] = await exec([maxRowidStatement(), ...fixedStatements(opts.periodYm)]);
  const maxRow = maxes!.rows[0] ?? {};
  const figures: StorageClassFigure[] = [];
  let tombstones = 0;
  const take = (rows: readonly Record<string, unknown>[]) => {
    for (const row of rows) {
      if (typeof row["class"] !== "string") continue;
      figures.push({ class: row["class"] as StorageClassName, count: storageCount(row["count"]), bytes: storageCount(row["bytes"]) });
      tombstones += storageCount(row["tombstones"]);
    }
  };
  for (const r of fixed.slice(0, 3)) take(r.rows);
  const ledger = fixed[3]!.rows[0] ?? {};
  const current = storageCount(fixed[4]!.rows[0]?.["current_period"]) > 0;

  const limits = WINDOWED_TABLES.map(t => [t, storageCount(maxRow[`${t.slice(1)}_max`])] as const);
  for (let lo = 0; limits.some(([, max]) => lo < max); lo += opts.window) {
    const w = { lo, hi: lo + opts.window };
    const statements = limits.filter(([, max]) => lo < max).flatMap(([t]) => windowStatements(t, w));
    for (const r of await exec(statements)) take(r.rows);
  }

  budget.rowsLeft -= rowsSpent;
  const ledgerD1Bytes = storageCount(ledger["ledger_d1_bytes"]);
  return {
    label: opts.label,
    d1Bytes: sizeAfter ?? ledgerD1Bytes,
    ledgerD1Bytes,
    ledgerR2Bytes: storageCount(ledger["ledger_r2_bytes"]),
    writesThisMonth: current ? storageCount(ledger["monthly_write_ops"]) : 0,
    blobPutsThisMonth: current ? storageCount(ledger["monthly_blob_puts"]) : 0,
    tombstones,
    classes: figures,
  };
}

/** A per-run labeller: HMAC-SHA-256 of the account id under a key that lives only in memory. */
export async function createRunLabeller(key?: Uint8Array<ArrayBuffer>): Promise<(accountId: string) => Promise<string>> {
  const raw = key ?? crypto.getRandomValues(new Uint8Array(32));
  const hmac = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return async accountId => {
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", hmac, new TextEncoder().encode(accountId)));
    return `acct-${Array.from(mac.slice(0, 8), b => b.toString(16).padStart(2, "0")).join("")}`;
  };
}
