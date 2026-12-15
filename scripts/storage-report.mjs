#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Operator storage report: bytes and row counts per account in the synced
 * tenant databases, and bytes and object counts of their blobs.
 *
 * It reads sizes and counts only. Every tenant statement returns COUNT(*),
 * SUM of byte lengths, or SUM of stored size columns, grouped by a fixed list
 * of class names. docs/storage-report.md describes what it reads, what it
 * never reads, and what a run costs.
 *
 * Modes:
 *   --dry-run                  Fixture accounts in memory (node:sqlite); no credentials, no network.
 *   --print-plan               Prints the exact SQL and wrangler arguments of each call; runs nothing.
 *   --control-db <name or id>  One page of accounts through `wrangler d1 execute --remote`.
 *   --account <id>             With --control-db: one account, labelled by its id. Use only for an
 *                              account whose owner asked, or a test account.
 *   --merge <page.json> ...    Combines saved working pages into the shareable aggregate.
 *
 * Output: the shareable aggregate on stdout (text, or JSON with --json). The
 * per-account page is a local working file, written only with --out, mode
 * 0600, never over an existing file, and never inside this checkout.
 */

import {
  STORAGE_MAX_WINDOW,
  STORAGE_TENANT_ID_RE,
  USER_D1_SCHEMA_STATEMENTS,
  StorageAccountFailure,
  StorageBudgetExceeded,
  classifyStorageFailure,
  controlAccountStatement,
  controlPageStatement,
  createRunLabeller,
  fixedStatements,
  measureTenant,
  parseTarget,
  storageCount,
  windowCall,
  WINDOWED_TABLES,
} from '../packages/adapters/src/index.ts';
import {
  SYNC_D1_MAX_BYTES,
  SYNC_R2_MAX_BYTES,
  assertStorageAggregate,
  assertStorageReportPage,
} from '../packages/contracts/src/index.ts';
import {
  aggregateStorage,
  buildAccountReport,
  formatQuotaPeriodYm,
  summarizeStorage,
} from '../packages/domain/src/index.ts';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, readFile, realpath, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WRANGLER_ENTRY = resolve(ROOT, 'node_modules/wrangler/bin/wrangler.js');

export const STORAGE_REPORT_DEFAULTS = Object.freeze({
  limit: 25,
  maxLimit: 200,
  window: 20_000,
  maxWindow: STORAGE_MAX_WINDOW,
  maxRows: 5_000_000,
  maxMs: 600_000,
});

const SELECT_ONLY_RE = /^\s*SELECT\b[^;]*$/i;
const CONTROL_DB_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

function assertReadStatements(statements) {
  for (const sql of statements) {
    if (!SELECT_ONLY_RE.test(sql)) throw new Error('Storage report sends single SELECT statements only.');
  }
}

/**
 * Run one bounded page of the report. Accounts are read one at a time, never in
 * parallel, and no Durable Object is involved: the report talks to D1 only.
 * A failed account stops the page before it; `skipCursor` passes over it.
 */
export async function runStorageReport(opts) {
  const limit = Math.min(opts.limit ?? STORAGE_REPORT_DEFAULTS.limit, STORAGE_REPORT_DEFAULTS.maxLimit);
  const window = opts.window ?? STORAGE_REPORT_DEFAULTS.window;
  if (!Number.isSafeInteger(window) || window < 1 || window > STORAGE_MAX_WINDOW) throw new Error('Invalid window.');
  const caps = { d1CapBytes: opts.d1CapBytes ?? SYNC_D1_MAX_BYTES, r2CapBytes: opts.r2CapBytes ?? SYNC_R2_MAX_BYTES };
  const budget = {
    rowsLeft: opts.maxRows ?? STORAGE_REPORT_DEFAULTS.maxRows,
    deadlineMs: opts.nowMs() + (opts.maxMs ?? STORAGE_REPORT_DEFAULTS.maxMs),
    nowMs: opts.nowMs,
  };
  const cost = { calls: 0, tenantStatements: 0, tenantRowsRead: 0, controlRowsRead: 0 };
  const single = opts.accountId !== undefined;
  const label = single ? async (id) => id : (opts.label ?? await createRunLabeller());
  const periodYm = opts.periodYm ?? formatQuotaPeriodYm(opts.nowMs());

  const statement = single ? controlAccountStatement(opts.accountId) : controlPageStatement(opts.cursor ?? 0, limit);
  async function directory() {
    cost.calls += 1;
    try {
      const [page] = await opts.control([statement]);
      if (!Array.isArray(page?.rows)) throw new StorageAccountFailure('shape');
      cost.controlRowsRead += Math.max(page.rows.length, page.rowsRead ?? 0);
      return page.rows.map(row => ({
        seq: storageCount(row.seq),
        accountId: String(row.account_id),
        databaseId: String(row.database_id),
      }));
    } catch (err) {
      throw new Error(`The control database could not be read (${classifyStorageFailure(err)}).`);
    }
  }
  const registrations = await directory();
  if (single && registrations.length === 0) throw new Error('No tenant database is registered for that account.');

  // A move can leave a frozen copy on either backend, even after rollback.
  // Check the lookahead too. D1 alone cannot account for both copies.
  if (registrations.some(({ databaseId }) => {
    try { return parseTarget(databaseId) !== null; }
    catch { return true; }
  })) {
    throw new Error('Storage report incomplete. A tagged registration requires both D1 and actor storage measurements.');
  }

  const more = !single && registrations.length > limit;
  const batch = registrations.slice(0, single ? 1 : limit);
  const accounts = [];
  let lastSeq = null;
  let failure = null;
  let skipCursor = null;
  let stoppedBy = single ? 'single-account' : more ? 'account-limit' : 'end';

  for (const reg of batch) {
    try {
      if (!STORAGE_TENANT_ID_RE.test(reg.databaseId)) throw new StorageAccountFailure('shape');
      const measure = await measureTenant(opts.tenant({ accountId: reg.accountId, databaseId: reg.databaseId }), {
        label: await label(reg.accountId), window, periodYm, budget, cost,
      });
      accounts.push(buildAccountReport(measure, caps));
    } catch (err) {
      if (err instanceof StorageBudgetExceeded) {
        if (accounts.length === 0) {
          throw new Error(`The next account needs more than the ${err.budget}. Raise it and run again from the same cursor.`);
        }
        stoppedBy = err.budget;
        break;
      }
      failure = classifyStorageFailure(err);
      if (accounts.length === 0 && (failure === 'auth' || failure === 'rate-limit')) {
        throw new Error(`The first account of the page failed (${failure}); nothing was reported.`);
      }
      stoppedBy = 'failure';
      skipCursor = reg.seq;
      break;
    }
    lastSeq = reg.seq;
  }

  if (opts.controlDb && accounts.length && JSON.stringify(registrations) !== JSON.stringify(await directory())) {
    throw new Error('Storage report incomplete. The directory changed during measurement. Retry from the same cursor.');
  }
  const finished = stoppedBy === 'end' || stoppedBy === 'single-account';
  const failed = failure ? 1 : 0;
  const result = {
    format: 'vapor-storage-report/2',
    accounts,
    failedAccounts: failed,
    failure,
    startCursor: opts.cursor ?? 0,
    nextCursor: finished ? null : lastSeq ?? opts.cursor ?? 0,
    skipCursor,
    stoppedBy,
    cost,
    summary: summarizeStorage(accounts, failed),
  };
  assertStorageReportPage(result);
  return result;
}

/**
 * Combine saved working pages. Refuses single-account pages and any page whose
 * labels are not per-run digests. Labels from different runs never match.
 */
export function mergeStorageReportPages(pages) {
  for (const p of pages) {
    assertStorageReportPage(p);
    if (p.stoppedBy === 'single-account' || p.accounts.some(a => !/^acct-[0-9a-f]{16}$/.test(a.label))) {
      throw new Error('A page made with --account cannot be merged.');
    }
  }
  // Older reports classified tagged registrations as malformed UUIDs.
  // Missing pages could hide the failure, and the shareable aggregate
  // suppresses small failure counts. Check every transition before merging.
  function incomplete() {
    throw new Error('Storage report incomplete. Check registrations and supply consecutive pages from cursor zero to the end.');
  }
  if (pages[0]?.startCursor !== 0) incomplete();
  let failed = 0;
  for (const [i, p] of pages.entries()) {
    if (p.failure === 'shape' || !Number.isSafeInteger(p.startCursor)) incomplete();
    const next = pages[i + 1];
    if (!next) {
      if (p.stoppedBy !== 'end' || p.nextCursor !== null || p.failure !== null) incomplete();
      failed += p.failedAccounts;
      break;
    }
    if (p.stoppedBy === 'end' || !Number.isSafeInteger(p.nextCursor) ||
        p.nextCursor < p.startCursor + p.accounts.length) incomplete();
    if (p.stoppedBy === 'failure') {
      if (!p.failure || !Number.isSafeInteger(p.skipCursor) || p.skipCursor <= p.nextCursor) incomplete();
      if (next.startCursor === p.skipCursor) {
        failed++;
        continue;
      }
      // Retrying from nextCursor can recover the failed account.
    } else if (p.failure !== null || p.nextCursor === p.startCursor) incomplete();
    if (next.startCursor !== p.nextCursor) incomplete();
  }
  const accounts = pages.flatMap(p => p.accounts);
  const last = pages.at(-1);
  const merged = {
    format: 'vapor-storage-report/2',
    accounts,
    failedAccounts: failed,
    failure: last?.failure ?? null,
    startCursor: 0,
    nextCursor: last?.nextCursor ?? null,
    skipCursor: last?.skipCursor ?? null,
    stoppedBy: last?.stoppedBy ?? 'end',
    cost: {
      calls: pages.reduce((s, p) => s + p.cost.calls, 0),
      tenantStatements: pages.reduce((s, p) => s + p.cost.tenantStatements, 0),
      tenantRowsRead: pages.reduce((s, p) => s + p.cost.tenantRowsRead, 0),
      controlRowsRead: pages.reduce((s, p) => s + p.cost.controlRowsRead, 0),
    },
    summary: summarizeStorage(accounts, failed),
  };
  assertStorageReportPage(merged);
  return merged;
}

/** The shareable form of a working page. */
export function shareablePage(page) {
  const aggregate = aggregateStorage(page.accounts, page.failedAccounts);
  assertStorageAggregate(aggregate);
  return aggregate;
}

// --- Transports ---------------------------------------------------------------

/** The wrangler argument list for one call, without validation; see wranglerArgs. */
function wranglerArgv(database, statements) {
  return [WRANGLER_ENTRY, 'd1', 'execute', database, '--remote', '--json', '--command', statements.join(';\n')];
}

/**
 * Arguments for one read through wrangler's own entry script (run by this Node).
 * `kind` is 'tenant' (a strict UUID) or 'control' (a name or id).
 */
export function wranglerArgs(kind, database, statements) {
  const ok = kind === 'tenant' ? STORAGE_TENANT_ID_RE.test(database) : CONTROL_DB_RE.test(database);
  if (!ok) throw new Error(`Invalid ${kind} database reference.`);
  assertReadStatements(statements);
  return wranglerArgv(database, statements);
}

/** Parse `wrangler d1 execute --json` output: one D1 result per statement. */
export function parseWranglerJson(stdout, expected) {
  let parsed;
  try { parsed = JSON.parse(stdout); } catch { throw new StorageAccountFailure('shape'); }
  if (!Array.isArray(parsed) || parsed.length !== expected || parsed.some(r => !r || r.success !== true || !Array.isArray(r.results))) {
    throw new StorageAccountFailure('shape');
  }
  return parsed.map(r => ({
    rows: r.results,
    sizeAfter: typeof r.meta?.size_after === 'number' ? r.meta.size_after : null,
    rowsRead: typeof r.meta?.rows_read === 'number' ? r.meta.rows_read : null,
  }));
}

/**
 * The fixed category of a failed wrangler call. Its output is matched here only
 * to pick the category and is then dropped; none of it is printed or saved.
 */
export function wranglerFailureCategory(err) {
  if (err?.killed || err?.signal) return 'timeout';
  const text = `${err?.stderr ?? ''}\n${err?.stdout ?? ''}`;
  if (/\b(429|10429|971)\b|rate.?limit|too many requests/i.test(text)) return 'rate-limit';
  if (/\b(401|403|10000|9106|9109)\b|authenticat|not authorized|unauthorized|forbidden|login/i.test(text)) return 'auth';
  if (/no such table/i.test(text)) return 'no-schema';
  if (/\b(404|7404|7403)\b|not found|could(?:n't| not) find/i.test(text)) return 'not-found';
  return 'other';
}

/** The child environment: the operator's own, with wrangler's telemetry off. */
export function wranglerEnv(base = process.env) {
  return { ...base, WRANGLER_SEND_METRICS: 'false' };
}

/** A read runner over `wrangler d1 execute --remote`, with the operator's wrangler credentials. */
export function wranglerRunner(kind, database, run = execFileAsync) {
  return async (statements) => {
    const args = wranglerArgs(kind, database, statements);
    let stdout;
    try {
      ({ stdout } = await run(process.execPath, args, {
        cwd: ROOT, env: wranglerEnv(), maxBuffer: 16 * 1024 * 1024, timeout: 120_000,
      }));
    } catch (err) {
      throw new StorageAccountFailure(wranglerFailureCategory(err));
    }
    return parseWranglerJson(String(stdout), statements.length);
  };
}

/** A read runner over an in-process SQLite database, switched to query-only first. */
export function sqliteRunner(db) {
  db.exec('PRAGMA query_only = ON');
  return async (statements) => {
    assertReadStatements(statements);
    return statements.map(sql => ({
      rows: db.prepare(sql).all(),
      sizeAfter: Number(db.prepare('PRAGMA page_count').get().page_count) * Number(db.prepare('PRAGMA page_size').get().page_size),
      rowsRead: null,
    }));
  };
}

/** Every call a run makes, as the exact argument list wrangler would get. Runs nothing. */
export function storageReportPlan(opts) {
  const control = opts.controlDb ?? '<control database name or id>';
  const tenant = '<database_id of the registration>';
  const window = opts.window ?? STORAGE_REPORT_DEFAULTS.window;
  const limit = Math.min(opts.limit ?? STORAGE_REPORT_DEFAULTS.limit, STORAGE_REPORT_DEFAULTS.maxLimit);
  const periodYm = opts.periodYm ?? formatQuotaPeriodYm(Date.now());
  const controlSql = opts.accountId !== undefined ? controlAccountStatement(opts.accountId) : controlPageStatement(opts.cursor ?? 0, limit);
  const first = windowCall(new Map(WINDOWED_TABLES.map(t => [t, 0])), window).statements;
  const calls = [
    { call: 'control: before each page and again before returning any measured accounts', argv: [process.execPath, ...wranglerArgv(control, [controlSql])] },
    { call: 'tenant: fixed statements, once per account', argv: [process.execPath, ...wranglerArgv(tenant, fixedStatements(periodYm))] },
    {
      call: `tenant: first window, then again with each "rowid > 0" set to the last key of the previous window, for each table that returned ${window} keys`,
      argv: [process.execPath, ...wranglerArgv(tenant, first)],
    },
  ];
  for (const c of calls) assertReadStatements(c.argv.at(-1).split(';\n'));
  return calls;
}

export function renderPlan(calls) {
  return [`# every call runs with the operator's environment plus WRANGLER_SEND_METRICS=false, a 120-second timeout, and cwd ${ROOT}`, ...calls.map(c => [
    `# ${c.call}`,
    `argv: ${JSON.stringify(c.argv)}`,
    'sql:',
    ...c.argv.at(-1).split(';\n').map(sql => `  ${sql};`),
  ].join('\n'))].join('\n\n');
}

// --- Saved pages --------------------------------------------------------------

/** The first directory at or above `dir` that holds `.git` (a folder, or a worktree's file), or null. */
export async function enclosingWorkTree(dir) {
  for (let d = dir; ; d = dirname(d)) {
    try { await lstat(join(d, '.git')); return d; } catch { /* keep walking */ }
    if (dirname(d) === d) return null;
  }
}

/**
 * Save a working page: mode 0600, never over an existing file, and never
 * inside any git work tree (this checkout, another clone, or a linked
 * worktree), checked after resolving symlinks.
 */
export async function savePage(path, data) {
  const target = resolve(path);
  const parent = await realpath(dirname(target));
  if (await enclosingWorkTree(parent)) {
    throw new Error('Refusing to write a storage report inside a git work tree. Write it under a private folder in your home directory.');
  }
  await writeFile(target, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
}

// --- Local fixtures -----------------------------------------------------------

/**
 * Build a control database and tenant databases in memory, with the relay's
 * own tenant schema. Values are made up and the report never reads them.
 */
export function createLocalStorageFixture(accounts) {
  const control = new DatabaseSync(':memory:');
  control.exec('CREATE TABLE user_sync_databases (account_id TEXT PRIMARY KEY NOT NULL, database_id TEXT UNIQUE NOT NULL)');
  const tenants = new Map();
  for (const spec of accounts) {
    const databaseId = spec.databaseId ?? randomUUID();
    control.prepare('INSERT INTO user_sync_databases (account_id, database_id) VALUES (?, ?)').run(spec.accountId, databaseId);
    const db = new DatabaseSync(':memory:');
    if (spec.schema !== false) for (const sql of USER_D1_SCHEMA_STATEMENTS) db.exec(sql);
    let seq = spec.firstSeq ?? 0;
    for (const row of spec.entities ?? []) {
      seq += 1;
      db.prepare(`INSERT INTO _vapor_entities (namespace, table_name, pk, hlc, fence, deleted, col_hlcs_json, envelope_json, bytes, updated_seq)
        VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`).run(row.namespace, row.table, row.pk, row.hlc, row.deleted ? 1 : 0,
        row.colHlcs, row.envelope, row.bytes ?? 0, seq);
      if (row.changelog !== false) {
        db.prepare(`INSERT INTO _vapor_changelog (server_seq, namespace, table_name, pk, op, hlc, fence, col_hlcs_json, envelope_json)
          VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`).run(seq, row.namespace, row.table, row.pk, row.deleted ? 'delete' : 'upsert',
          row.hlc, row.colHlcs, row.envelope);
      }
    }
    for (const change of spec.changelogOnly ?? []) {
      db.prepare(`INSERT INTO _vapor_changelog (server_seq, namespace, table_name, pk, op, hlc, fence, col_hlcs_json, envelope_json)
        VALUES (?, ?, ?, ?, 'upsert', ?, 0, ?, ?)`).run(change.seq, change.namespace, change.table, change.pk, change.hlc, change.colHlcs, change.envelope);
    }
    for (const proj of spec.projections ?? []) {
      db.prepare('INSERT INTO _vapor_plugin_schemas (namespace, table_name, spec_json, updated_at_ms) VALUES (?, ?, ?, 0)')
        .run(proj.namespace, proj.table, JSON.stringify({ namespace: proj.namespace, table: proj.table, columns: [{ name: 'body', type: 'TEXT' }] }));
      const physical = `"p:${proj.namespace}:${proj.table}"`;
      db.exec(`CREATE TABLE IF NOT EXISTS ${physical} (_pk TEXT PRIMARY KEY, "body" TEXT)`);
      db.exec(`INSERT INTO ${physical} (_pk, body) SELECT pk, json_extract(envelope_json, '$.body') FROM _vapor_entities
        WHERE namespace = '${proj.namespace}' AND table_name = '${proj.table}' AND deleted = 0`);
    }
    for (const blob of spec.blobs ?? []) {
      db.prepare('INSERT INTO _vapor_blobs_meta (sha256, bytes, mime, generation, created_at_ms) VALUES (?, ?, ?, ?, 0)')
        .run(blob.sha256, blob.bytes, blob.mime, blob.generation);
      if (blob.refs !== undefined) {
        db.prepare('INSERT INTO _vapor_blob_refs (sha256, refs, changed_ms, changed_seq) VALUES (?, ?, 0, 0)').run(blob.sha256, blob.refs);
      }
    }
    for (const queued of spec.cleanup ?? []) {
      db.prepare('INSERT INTO _vapor_blob_cleanup (object_key, bytes) VALUES (?, ?)').run(queued.objectKey, queued.bytes);
    }
    for (const device of spec.devices ?? []) {
      db.prepare('INSERT INTO _vapor_device_cursors (device_id, acked_seq, updated_at_ms) VALUES (?, 0, 0)').run(device);
    }
    if (spec.ledger) db.prepare('INSERT INTO _vapor_ledger (id, state) VALUES (1, ?)').run(JSON.stringify(spec.ledger));
    tenants.set(databaseId, db);
  }
  return {
    /** The fixture's tenant databases, for tests that change one between calls. */
    databases: tenants,
    control: sqliteRunner(control),
    tenant: ({ databaseId }) => {
      const db = tenants.get(databaseId);
      if (!db) throw new StorageAccountFailure('not-found');
      return sqliteRunner(db);
    },
  };
}

/** The dry run's fixture accounts: twelve of varied size, one empty, one over the blob cap. */
export function dryRunAccounts(nowMs = Date.now()) {
  const hlc = (n) => `${String(1_765_000_000_000 + n).padStart(13, '0')}0000-${'0'.repeat(15)}1`;
  const row = (namespace, table, n, size) => ({
    namespace, table, pk: `fixture-${n}`, hlc: hlc(n), colHlcs: JSON.stringify({ body: hlc(n) }),
    envelope: JSON.stringify({ body: 'x'.repeat(size) }),
  });
  const period = formatQuotaPeriodYm(nowMs);
  const accounts = [{ accountId: 'fixture-empty' }];
  for (let i = 1; i <= 10; i++) {
    accounts.push({
      accountId: `fixture-${i}`,
      entities: [
        ...Array.from({ length: 20 * i }, (_, n) => row('core', 'core_tasks', n, 200 + 30 * i)),
        ...Array.from({ length: 8 * i }, (_, n) => row('plugin:forum', 'posts', 10_000 + n, 900)),
      ],
      projections: [{ namespace: 'plugin:forum', table: 'posts' }],
      devices: ['fixture-device-a', 'fixture-device-b'],
      ledger: { d1Bytes: 0, r2Bytes: 4096 * i, monthlyWriteOps: 30 * i, monthlyBlobPuts: i, quotaPeriodYm: period },
      blobs: Array.from({ length: i }, (_, n) => ({ sha256: n.toString(16).padStart(64, 'a'), bytes: 4096, mime: 'image/png', generation: 'g1', refs: 1 })),
    });
  }
  accounts.push({
    accountId: 'fixture-over-cap',
    entities: Array.from({ length: 10 }, (_, n) => row('plugin:forum', 'threads', 200 + n, 800)),
    ledger: { d1Bytes: 0, r2Bytes: 11 * 1024 ** 3, monthlyWriteOps: 10, monthlyBlobPuts: 2, quotaPeriodYm: period },
    blobs: [
      { sha256: 'b'.repeat(64), bytes: 6 * 1024 ** 3, mime: 'audio/ogg', generation: 'g1', refs: 2 },
      { sha256: 'c'.repeat(64), bytes: 5 * 1024 ** 3, mime: 'audio/ogg', generation: 'g1', refs: 0 },
    ],
  });
  return accounts;
}

// --- Output -------------------------------------------------------------------

const MiB = 1024 * 1024;
const units = [['GiB', 1024 ** 3], ['MiB', MiB], ['KiB', 1024], ['B', 1]];
/** Bytes with two significant digits, the precision the aggregate has. */
const fmtBytes2 = (n) => {
  if (n === 0) return '0 B';
  const [name, size] = units.find(([, u]) => n >= u) ?? units.at(-1);
  return `${Number((n / size).toPrecision(2))} ${name}`;
};
const fmtTotal = (v, fmt) => v === null ? 'suppressed' : typeof v === 'object' ? `at least ${fmt(v.atLeast)}` : fmt(v);
const fmtShared = (n) => n === null ? 'suppressed' : fmtBytes2(n);
const fmtCount = (n) => n === null ? 'suppressed' : String(n);
const fmtBytes = (n) => n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} GiB`
  : n >= MiB ? `${(n / MiB).toFixed(2)} MiB` : `${(n / 1024).toFixed(1)} KiB`;
const fmtShare = (s) => `${(s * 100).toFixed(1)}%`;

/** The shareable aggregate as text. Nothing per run or per page is printed here. */
export function renderAggregateText(agg) {
  const dist = (d) => `median ${fmtShared(d.median)}, p90 ${fmtShared(d.p90)}, p99 ${fmtShared(d.p99)}`;
  const caps = (c) => `>50% ${fmtCount(c.over50)}, >80% ${fmtCount(c.over80)}, at or over 100% ${fmtCount(c.over100)}`;
  const t = agg.totals;
  const lines = [
    `Accounts: ${agg.accounts}; failed: ${agg.failedAccounts}. Two significant digits. A figure needs ${agg.minGroup} accounts, no account over half of it, and the top two at most three quarters; a percentile needs ${agg.minGroup} accounts at or above it; no maximum.`,
    `Totals: D1 ${fmtTotal(t.d1Bytes, fmtBytes2)} (rows ${fmtTotal(t.d1PayloadBytes, fmtBytes2)}, indexes, projections, and free pages ${fmtTotal(t.d1GapBytes, fmtBytes2)}, estimated projections ${fmtTotal(t.projectedBytes, fmtBytes2)}); blobs ${fmtTotal(t.r2Bytes, fmtBytes2)} in ${fmtTotal(t.r2Objects, String)} objects; ${fmtTotal(t.writesThisMonth, String)} writes this month`,
    `D1 per account: ${dist(agg.d1Bytes)}`,
    `D1 not in rows per account: ${dist(agg.d1GapBytes)}`,
    `Blobs per account: ${dist(agg.r2Bytes)}`,
    `Over the D1 cap: ${caps(agg.d1Cap)}`,
    `Over the blob cap: ${caps(agg.r2Cap)}`,
    '',
    `Classes held by at least ${agg.minGroup} accounts:`,
    ...agg.classes.map(c => `  ${c.class.padEnd(32)} ${String(c.accounts).padStart(5)} accounts ${fmtCount(c.count).padStart(10)} items ${fmtShared(c.bytes).padStart(10)}`),
  ];
  return lines.join('\n');
}

/** Per-page facts for the operator (stderr): exact, so never part of the shared text. */
export function renderOperatorFooter(page) {
  return [
    `Stopped by: ${page.stoppedBy}${page.failure ? ` (${page.failure})` : ''}; next cursor: ${page.nextCursor ?? 'none'}${page.skipCursor !== null ? `; cursor that skips the failed account: ${page.skipCursor}` : ''}`,
    `Cost: ${page.cost.calls} calls, ${page.cost.tenantStatements} tenant statements, ${page.cost.tenantRowsRead} tenant rows read, ${page.cost.controlRowsRead} control rows read`,
  ].join('\n');
}

/** One account's figures, for --account. */
export function renderAccountText(page) {
  return page.accounts.map(a => [
    `${a.label}: D1 ${fmtBytes(a.d1Bytes)} (${fmtShare(a.d1CapShare)} of the cap), rows ${fmtBytes(a.d1PayloadBytes)}, indexes, projections, and free pages ${fmtBytes(a.d1GapBytes)}, estimated projections ${fmtBytes(a.projectedBytes)}`,
    `blobs ${fmtBytes(a.r2Bytes)} in ${a.r2Objects} objects (${fmtShare(a.r2CapShare)} of the cap); ledger D1 ${fmtBytes(a.ledgerD1Bytes)}, ledger blobs ${fmtBytes(a.ledgerR2Bytes)}; ${a.writesThisMonth} writes and ${a.blobPutsThisMonth} blob puts this month; ${a.tombstones} tombstones`,
    ...a.classes.map(c => `  ${c.class.padEnd(32)} ${String(c.count).padStart(9)} ${fmtBytes(c.bytes).padStart(12)}`),
  ].join('\n')).join('\n\n');
}

// --- Command line -------------------------------------------------------------

export function parseArgs(argv) {
  const opts = { merge: [] };
  const intArg = (name, value, min, max = Number.MAX_SAFE_INTEGER) => {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error(`${name} must be an integer from ${min} to ${max}.`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${arg} needs a value.`); return v; };
    switch (arg) {
      case '--dry-run': opts.dryRun = true; break;
      case '--print-plan': opts.printPlan = true; break;
      case '--json': opts.json = true; break;
      case '--control-db': opts.controlDb = next(); break;
      case '--account': opts.accountId = next(); break;
      case '--cursor': opts.cursor = intArg(arg, next(), 0); break;
      case '--limit': opts.limit = intArg(arg, next(), 1, STORAGE_REPORT_DEFAULTS.maxLimit); break;
      case '--window': opts.window = intArg(arg, next(), 1, STORAGE_MAX_WINDOW); break;
      case '--max-rows': opts.maxRows = intArg(arg, next(), 1); break;
      case '--max-seconds': opts.maxMs = intArg(arg, next(), 1) * 1000; break;
      case '--out': opts.out = next(); break;
      case '--merge': while (argv[i + 1] && !argv[i + 1].startsWith('--')) opts.merge.push(argv[++i]); break;
      default: throw new Error(`Unknown argument ${arg}.`);
    }
  }
  if (opts.controlDb !== undefined && !CONTROL_DB_RE.test(opts.controlDb)) throw new Error('Invalid --control-db.');
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.printPlan) {
    process.stdout.write(`${renderPlan(storageReportPlan(opts))}\n`);
    return;
  }
  let page;
  if (opts.merge.length) {
    page = mergeStorageReportPages(await Promise.all(opts.merge.map(async f => JSON.parse(await readFile(f, 'utf8')))));
  } else if (opts.dryRun) {
    const fixture = createLocalStorageFixture(dryRunAccounts());
    page = await runStorageReport({ ...opts, ...fixture, nowMs: () => Date.now() });
  } else if (opts.controlDb) {
    page = await runStorageReport({
      ...opts,
      control: wranglerRunner('control', opts.controlDb),
      tenant: ({ databaseId }) => wranglerRunner('tenant', databaseId),
      nowMs: () => Date.now(),
    });
  } else {
    throw new Error('Pass --dry-run, --print-plan, --control-db <name or id>, or --merge <page.json> ...');
  }
  if (opts.out) await savePage(opts.out, page);
  if (page.stoppedBy === 'single-account') {
    process.stdout.write(opts.json ? `${JSON.stringify(page, null, 2)}\n` : `${renderAccountText(page)}\n`);
  } else {
    const aggregate = shareablePage(page);
    process.stdout.write(opts.json ? `${JSON.stringify(aggregate, null, 2)}\n` : `${renderAggregateText(aggregate)}\n`);
  }
  if (!opts.merge.length) process.stderr.write(`${renderOperatorFooter(page)}\n`);
  if (page.stoppedBy === 'failure') process.exitCode = 2;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
