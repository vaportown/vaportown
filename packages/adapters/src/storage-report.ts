// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Operator storage report over the per-account tenant databases.
//
// Every tenant statement here returns counts and summed byte lengths only. A
// value column appears only as `length(CAST(col AS BLOB))` inside SUM, in the
// fixed class mapping (which yields literals), or in an equality join between
// two of the relay's own tables. tests/fixtures/storage-report-statements.sql
// holds the exact text, and tests/integration/storage-report.test.ts checks
// each statement's structure.

import {
  STORAGE_CLASS_NAMES,
  STORAGE_ROW_CLASSES,
  type StorageAccountMeasure,
  type StorageClassFigure,
  type StorageClassName,
  type StorageFailureCategory,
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
export function rowClassCase(store: StorageRowStore, alias = ""): string {
  const branches = STORAGE_ROW_CLASSES.flatMap(cls => {
    const match = ROW_CLASS_TABLES[cls];
    if (!match) return [];
    const [ns, table] = match;
    const cond = table === null
      ? `${alias}namespace = '${ns}'`
      : `${alias}namespace = '${ns}' AND ${alias}table_name = '${table}'`;
    return [`WHEN ${cond} THEN '${store}:${cls}'`];
  });
  return `CASE ${branches.join(" ")} ELSE '${store}:plugin.other' END`;
}

const len = (col: string) => `length(CAST(${col} AS BLOB))`;
const sizeSum = (cols: readonly string[], intColumns: number) =>
  `COALESCE(SUM(${cols.map(len).join(" + ")} + ${intColumns * 8}), 0)`;

/** Tables read in windows of keys, so no single statement scans more than one window. */
export const WINDOWED_TABLES = [
  "_vapor_entities",
  "_vapor_changelog",
  "_vapor_blobs_meta",
  "_vapor_blob_refs",
  "_vapor_blob_cleanup",
] as const;
export type WindowedTable = (typeof WINDOWED_TABLES)[number];

/** The largest window one statement may scan. */
export const STORAGE_MAX_WINDOW = 100_000;

/**
 * The next window of a table: the `size` smallest keys above `after`. Keys are
 * rowids, so a pruned table (the changelog) costs one window per `size` rows
 * that exist, not per `size` key values.
 */
export interface KeyWindow { readonly after: number; readonly size: number }

function checkWindow(w: KeyWindow): void {
  if (!Number.isSafeInteger(w.after) || w.after < 0) throw new Error("Invalid window start.");
  if (!Number.isSafeInteger(w.size) || w.size < 1 || w.size > STORAGE_MAX_WINDOW) throw new Error("Invalid window size.");
}

const windowKeys = (table: WindowedTable, w: KeyWindow) =>
  `SELECT rowid AS k FROM ${table} WHERE rowid > ${w.after} ORDER BY rowid LIMIT ${w.size}`;

const inWindow = (table: WindowedTable, w: KeyWindow, alias = "") =>
  `${alias}rowid > ${w.after} AND ${alias}rowid <= (SELECT COALESCE(MAX(k), 0) FROM (${windowKeys(table, w)}))`;

/**
 * One window of one table as a single statement: the aggregate rows of its
 * classes, then one row (class NULL) with how many keys the window holds and
 * its last key. One statement reads one snapshot, so every part sees the same
 * window even while the account syncs. The last key never leaves the report.
 */
export function windowStatement(table: WindowedTable, w: KeyWindow): string {
  checkWindow(w);
  const part = (cls: string, count: string, bytes: string, tombstones: string, from: string, where: string, group = "") =>
    `SELECT ${cls} AS class, ${count} AS count, ${bytes} AS bytes, ${tombstones} AS tombstones, 0 AS taken, 0 AS last_key ` +
    `FROM ${from} WHERE ${where}${group}`;
  const end = `SELECT NULL AS class, 0 AS count, 0 AS bytes, 0 AS tombstones, COUNT(*) AS taken, COALESCE(MAX(k), 0) AS last_key ` +
    `FROM (${windowKeys(table, w)})`;
  let parts: string[];
  switch (table) {
    case "_vapor_entities":
      parts = [
        part(rowClassCase("entities"), "COUNT(*)",
          sizeSum(["namespace", "table_name", "pk", "hlc", "col_hlcs_json", "envelope_json"], 4),
          "COALESCE(SUM(deleted), 0)", "_vapor_entities", inWindow(table, w), " GROUP BY 1"),
        part(rowClassCase("projected", "e."), "COUNT(*)", `COALESCE(SUM(${len("e.envelope_json")}), 0)`, "0",
          "_vapor_entities e JOIN _vapor_plugin_schemas s ON s.namespace = e.namespace AND s.table_name = e.table_name",
          `e.deleted = 0 AND ${inWindow(table, w, "e.")}`, " GROUP BY 1"),
      ];
      break;
    case "_vapor_changelog":
      parts = [part(rowClassCase("changelog"), "COUNT(*)",
        sizeSum(["namespace", "table_name", "pk", "op", "hlc", "col_hlcs_json", "envelope_json"], 2), "0",
        "_vapor_changelog", inWindow(table, w), " GROUP BY 1")];
      break;
    case "_vapor_blobs_meta":
      parts = [
        part("CASE WHEN r.refs > 0 THEN 'blobs.referenced' ELSE 'blobs.unreferenced' END", "COUNT(*)", "COALESCE(SUM(m.bytes), 0)", "0",
          "_vapor_blobs_meta m LEFT JOIN _vapor_blob_refs r ON r.sha256 = m.sha256", inWindow(table, w, "m."), " GROUP BY 1"),
        part("'relay.blob_index'", "COUNT(*)", sizeSum(["sha256", "mime", "generation"], 2), "0", "_vapor_blobs_meta", inWindow(table, w)),
      ];
      break;
    case "_vapor_blob_refs":
      parts = [part("'relay.blob_index'", "COUNT(*)", sizeSum(["sha256"], 3), "0", "_vapor_blob_refs", inWindow(table, w))];
      break;
    case "_vapor_blob_cleanup":
      parts = [
        part("'blobs.cleanup_queued'", "COUNT(*)", "COALESCE(SUM(bytes), 0)", "0", "_vapor_blob_cleanup", inWindow(table, w)),
        part("'relay.blob_index'", "COUNT(*)", sizeSum(["object_key"], 1), "0", "_vapor_blob_cleanup", inWindow(table, w)),
      ];
      break;
  }
  return [...parts, end].join(" UNION ALL ");
}

/** One call: one statement per table that still has rows, in table order. */
export function windowCall(open: ReadonlyMap<WindowedTable, number>, size: number): { statements: string[]; tables: WindowedTable[] } {
  const tables = WINDOWED_TABLES.filter(t => open.has(t));
  return { statements: tables.map(t => windowStatement(t, { after: open.get(t)!, size })), tables };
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

/** Every statement the report sends to a tenant database, with the window shown as the first one. */
export function allTenantStatements(periodYm = "2026-01", size = 20_000): string[] {
  return [
    ...fixedStatements(periodYm),
    ...windowCall(new Map(WINDOWED_TABLES.map(t => [t, 0] as const)), size).statements,
  ];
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
  "monthly_blob_puts", "current_period", "taken", "last_key",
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
      if (value !== null && (typeof value !== "string" || !CLASS_SET.has(value))) throw new TypeError("Storage report refused a class name.");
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

/** An account that could not be read, with a fixed category and no other text. */
export class StorageAccountFailure extends Error {
  constructor(readonly category: StorageFailureCategory) {
    super(`Storage report could not read an account (${category}).`);
  }
}

/**
 * The fixed category of an error from a runner or from the report's own checks.
 * A message is matched only to choose the category; no part of it is kept.
 */
export function classifyStorageFailure(err: unknown): StorageFailureCategory {
  if (err instanceof StorageAccountFailure) return err.category;
  if (err instanceof TypeError) return "shape";
  const text = err instanceof Error ? err.message : "";
  if (/no such table/i.test(text)) return "no-schema";
  return "other";
}

export interface StorageBudget {
  /** Rows still allowed this invocation; reduced by every call, failed accounts included. */
  rowsLeft: number;
  readonly deadlineMs: number;
  readonly nowMs: () => number;
}

export interface StorageCost {
  calls: number;
  tenantStatements: number;
  tenantRowsRead: number;
  controlRowsRead: number;
}

/** Measure one tenant database through `run`, a window of keys at a time, within `budget`. */
export async function measureTenant(
  run: StorageSqlRunner,
  opts: { readonly label: string; readonly window: number; readonly periodYm: string; readonly budget: StorageBudget; readonly cost: StorageCost },
): Promise<StorageAccountMeasure> {
  const { budget, cost } = opts;
  if (!Number.isSafeInteger(opts.window) || opts.window < 1 || opts.window > STORAGE_MAX_WINDOW) throw new Error("Invalid window.");
  let sizeAfter: number | null = null;

  const exec = async (statements: readonly string[]) => {
    if (budget.nowMs() > budget.deadlineMs) throw new StorageBudgetExceeded("time-budget");
    cost.calls += 1;
    const results = await run(statements);
    if (results.length !== statements.length) throw new StorageAccountFailure("shape");
    cost.tenantStatements += statements.length;
    let read = 0;
    for (const r of results) {
      for (const row of r.rows) checkTenantRow(row);
      if (typeof r.sizeAfter === "number" && Number.isFinite(r.sizeAfter)) sizeAfter = Math.max(sizeAfter ?? 0, r.sizeAfter);
      const counted = r.rows.reduce((s, row) => s + storageCount(row["count"]) + storageCount(row["taken"]), 0);
      read += Math.max(counted, r.rowsRead ?? 0);
    }
    cost.tenantRowsRead += read;
    budget.rowsLeft -= read;
    if (budget.rowsLeft < 0) throw new StorageBudgetExceeded("row-budget");
    return results;
  };

  const figures: StorageClassFigure[] = [];
  let tombstones = 0;
  const take = (rows: readonly Record<string, unknown>[]) => {
    for (const row of rows) {
      if (typeof row["class"] !== "string") continue;
      figures.push({ class: row["class"] as StorageClassName, count: storageCount(row["count"]), bytes: storageCount(row["bytes"]) });
      tombstones += storageCount(row["tombstones"]);
    }
  };

  const fixed = await exec(fixedStatements(opts.periodYm));
  for (const r of fixed.slice(0, 3)) take(r.rows);
  const ledger = fixed[3]!.rows[0] ?? {};
  const current = storageCount(fixed[4]!.rows[0]?.["current_period"]) > 0;

  // Every table starts below its smallest key and moves to the last key read.
  const open = new Map<WindowedTable, number>(WINDOWED_TABLES.map(t => [t, 0]));
  while (open.size) {
    const { statements, tables } = windowCall(open, opts.window);
    const results = await exec(statements);
    tables.forEach((table, i) => {
      const rows = results[i]!.rows;
      take(rows);
      const end = rows.find(r => r["class"] === null);
      if (!end) throw new StorageAccountFailure("shape");
      const taken = storageCount(end["taken"]);
      const last = storageCount(end["last_key"]);
      if (taken < opts.window || last <= open.get(table)!) open.delete(table);
      else open.set(table, last);
    });
  }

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

/** Tenant database ids are Cloudflare UUIDs written by the provisioner. */
export const STORAGE_TENANT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
