#!/usr/bin/env node
/**
 * Operator storage report: bytes and row counts per account in the synced
 * tenant databases, and bytes and object counts of their blobs.
 *
 * It reads sizes and counts only. Every tenant statement returns COUNT(*),
 * SUM of byte lengths, or SUM of stored size columns, grouped by a fixed list
 * of class names. Accounts appear under a keyed digest that changes every run.
 *
 * Modes:
 *   --dry-run
 *     Builds fixture accounts in memory (node:sqlite) and reports on them.
 *     Needs no credentials and reaches no network.
 *
 *   --control-db <name or id> [--cursor N] [--limit N]
 *     Reads one page of tenant registrations from the control database, then
 *     each tenant database in turn through `wrangler d1 execute --remote`,
 *     with the operator's own wrangler login. Prints the next cursor.
 *
 *   --control-db <name or id> --account <id>
 *     Reports one account, labelled by its id.
 *
 *   --merge <page.json> [<page.json> ...]
 *     Combines saved pages into one summary.
 *
 * Budgets: --max-rows (rows read, default 5,000,000), --max-seconds (default
 * 600), --window (rows per statement per table, default 20,000).
 * Output: a text summary, or the page as JSON with --json; --out <file> also
 * saves the JSON page.
 */

import {
  USER_D1_SCHEMA_STATEMENTS,
  createRunLabeller,
  controlAccountStatement,
  controlPageStatement,
  measureTenant,
  storageCount,
  StorageBudgetExceeded,
} from '../packages/adapters/src/index.ts';
import {
  SYNC_D1_MAX_BYTES,
  SYNC_R2_MAX_BYTES,
  assertStorageReportPage,
} from '../packages/contracts/src/index.ts';
import { buildAccountReport, formatQuotaPeriodYm, summarizeStorage } from '../packages/domain/src/index.ts';
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export const STORAGE_REPORT_DEFAULTS = Object.freeze({
  limit: 25,
  maxLimit: 200,
  window: 20_000,
  maxRows: 5_000_000,
  maxMs: 600_000,
});

const SELECT_ONLY_RE = /^\s*SELECT\b[^;]*$/i;

function assertReadStatements(statements) {
  for (const sql of statements) {
    if (!SELECT_ONLY_RE.test(sql)) throw new Error('Storage report sends single SELECT statements only.');
  }
}

/**
 * Run one bounded page of the report. Accounts are read one at a time, never in
 * parallel, and no Durable Object is involved: the report talks to D1 only.
 */
export async function runStorageReport(opts) {
  const limit = Math.min(opts.limit ?? STORAGE_REPORT_DEFAULTS.limit, STORAGE_REPORT_DEFAULTS.maxLimit);
  const window = opts.window ?? STORAGE_REPORT_DEFAULTS.window;
  const caps = { d1CapBytes: opts.d1CapBytes ?? SYNC_D1_MAX_BYTES, r2CapBytes: opts.r2CapBytes ?? SYNC_R2_MAX_BYTES };
  const budget = {
    rowsLeft: opts.maxRows ?? STORAGE_REPORT_DEFAULTS.maxRows,
    deadlineMs: opts.nowMs() + (opts.maxMs ?? STORAGE_REPORT_DEFAULTS.maxMs),
    nowMs: opts.nowMs,
  };
  const cost = { tenantStatements: 0, tenantRowsRead: 0, controlRowsRead: 0 };
  const single = opts.accountId !== undefined;
  const label = single ? async (id) => id : (opts.label ?? await createRunLabeller());
  const periodYm = opts.periodYm ?? formatQuotaPeriodYm(opts.nowMs());

  const statement = single ? controlAccountStatement(opts.accountId) : controlPageStatement(opts.cursor ?? 0, limit);
  const [page] = await opts.control([statement]);
  const registrations = (page?.rows ?? []).map(row => ({
    seq: storageCount(row.seq),
    accountId: String(row.account_id),
    databaseId: String(row.database_id),
  }));
  cost.controlRowsRead += Math.max(registrations.length, page?.rowsRead ?? 0);
  if (single && registrations.length === 0) throw new Error('No tenant database is registered for that account.');

  const more = !single && registrations.length > limit;
  const batch = registrations.slice(0, single ? 1 : limit);
  const accounts = [];
  let failed = 0;
  let lastSeq = null;
  let stoppedBy = single ? 'single-account' : more ? 'account-limit' : 'end';

  for (const reg of batch) {
    try {
      const measure = await measureTenant(opts.tenant({ accountId: reg.accountId, databaseId: reg.databaseId }), {
        label: await label(reg.accountId), window, periodYm, budget, cost,
      });
      accounts.push(buildAccountReport(measure, caps));
    } catch (err) {
      if (err instanceof StorageBudgetExceeded) {
        if (accounts.length === 0 && failed === 0) {
          throw new Error(`The next account needs more than the ${err.budget}. Raise it and run again from the same cursor.`);
        }
        stoppedBy = err.budget;
        break;
      }
      // A failed account is counted, never described, so the output stays numbers only.
      failed += 1;
      opts.onAccountError?.(err);
    }
    lastSeq = reg.seq;
  }

  const finished = stoppedBy === 'end' || stoppedBy === 'single-account';
  const result = {
    format: 'vapor-storage-report/1',
    accounts,
    failedAccounts: failed,
    nextCursor: finished ? null : lastSeq ?? opts.cursor ?? 0,
    stoppedBy,
    cost,
    summary: summarizeStorage(accounts, failed),
  };
  assertStorageReportPage(result);
  return result;
}

/** Combine saved pages. Labels from different runs never match, so accounts are not joined. */
export function mergeStorageReportPages(pages) {
  for (const p of pages) assertStorageReportPage(p);
  const accounts = pages.flatMap(p => p.accounts);
  const failed = pages.reduce((s, p) => s + p.failedAccounts, 0);
  const last = pages.at(-1);
  const merged = {
    format: 'vapor-storage-report/1',
    accounts,
    failedAccounts: failed,
    nextCursor: last?.nextCursor ?? null,
    stoppedBy: last?.stoppedBy ?? 'end',
    cost: {
      tenantStatements: pages.reduce((s, p) => s + p.cost.tenantStatements, 0),
      tenantRowsRead: pages.reduce((s, p) => s + p.cost.tenantRowsRead, 0),
      controlRowsRead: pages.reduce((s, p) => s + p.cost.controlRowsRead, 0),
    },
    summary: summarizeStorage(accounts, failed),
  };
  assertStorageReportPage(merged);
  return merged;
}

// --- Transports ---------------------------------------------------------------

const DATABASE_REF_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Arguments for one read through wrangler; exported so tests can check them without running it. */
export function wranglerArgs(database, statements) {
  if (!DATABASE_REF_RE.test(database)) throw new Error('Invalid database name or id.');
  assertReadStatements(statements);
  return ['--no-install', 'wrangler', 'd1', 'execute', database, '--remote', '--json', '--command', statements.join(';\n')];
}

/** Parse `wrangler d1 execute --json` output: one D1 result per statement. */
export function parseWranglerJson(stdout, expected) {
  let parsed;
  try { parsed = JSON.parse(stdout); } catch { throw new Error('wrangler printed no JSON.'); }
  if (!Array.isArray(parsed) || parsed.length !== expected || parsed.some(r => !r || r.success !== true || !Array.isArray(r.results))) {
    throw new Error('wrangler returned an unexpected result.');
  }
  return parsed.map(r => ({
    rows: r.results,
    sizeAfter: typeof r.meta?.size_after === 'number' ? r.meta.size_after : null,
    rowsRead: typeof r.meta?.rows_read === 'number' ? r.meta.rows_read : null,
  }));
}

/** A read runner over `wrangler d1 execute --remote`, with the operator's wrangler login. */
export function wranglerRunner(database, run = execFileAsync) {
  return async (statements) => {
    let stdout;
    try {
      ({ stdout } = await run('npx', wranglerArgs(database, statements), {
        cwd: ROOT, maxBuffer: 16 * 1024 * 1024, timeout: 120_000,
      }));
    } catch (err) {
      // wrangler's own output is not repeated here: the report prints numbers only.
      throw new Error(`wrangler d1 execute failed (exit ${err?.code ?? 'unknown'}). Check \`npx wrangler whoami\`.`);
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

// --- Local fixtures -----------------------------------------------------------

/**
 * Build a control database and tenant databases in memory, with the relay's
 * own tenant schema. Each account spec lists rows by namespace and table;
 * values are made up and the report never reads them.
 */
export function createLocalStorageFixture(accounts) {
  const control = new DatabaseSync(':memory:');
  control.exec('CREATE TABLE user_sync_databases (account_id TEXT PRIMARY KEY NOT NULL, database_id TEXT UNIQUE NOT NULL)');
  const tenants = new Map();
  for (const spec of accounts) {
    const databaseId = `local-${spec.accountId}`;
    control.prepare('INSERT INTO user_sync_databases (account_id, database_id) VALUES (?, ?)').run(spec.accountId, databaseId);
    const db = new DatabaseSync(':memory:');
    for (const sql of USER_D1_SCHEMA_STATEMENTS) db.exec(sql);
    let seq = 0;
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
    control: sqliteRunner(control),
    tenant: ({ databaseId }) => {
      const db = tenants.get(databaseId);
      if (!db) throw new Error('No such fixture tenant.');
      return sqliteRunner(db);
    },
  };
}

/** The dry-run's fixture accounts: an empty one, a small one, one with blobs over the blob cap. */
export function dryRunAccounts() {
  const hlc = (n) => `${String(1_765_000_000_000 + n).padStart(13, '0')}0000-${'0'.repeat(15)}1`;
  const row = (namespace, table, n, size) => ({
    namespace, table, pk: `fixture-${n}`, hlc: hlc(n), colHlcs: JSON.stringify({ body: hlc(n) }),
    envelope: JSON.stringify({ body: 'x'.repeat(size) }),
  });
  const period = formatQuotaPeriodYm(Date.now());
  return [
    { accountId: 'fixture-empty' },
    {
      accountId: 'fixture-small',
      entities: [
        ...Array.from({ length: 40 }, (_, n) => row('core', 'core_tasks', n, 300)),
        ...Array.from({ length: 25 }, (_, n) => row('plugin:forum', 'posts', 100 + n, 1200)),
      ],
      devices: ['fixture-device-a', 'fixture-device-b'],
      ledger: { d1Bytes: 0, r2Bytes: 4096, monthlyWriteOps: 65, monthlyBlobPuts: 1, quotaPeriodYm: period },
      blobs: [{ sha256: 'a'.repeat(64), bytes: 4096, mime: 'image/png', generation: 'g1', refs: 1 }],
    },
    {
      accountId: 'fixture-over-cap',
      entities: Array.from({ length: 10 }, (_, n) => row('plugin:forum', 'threads', 200 + n, 800)),
      ledger: { d1Bytes: 0, r2Bytes: 11 * 1024 ** 3, monthlyWriteOps: 10, monthlyBlobPuts: 2, quotaPeriodYm: period },
      blobs: [
        { sha256: 'b'.repeat(64), bytes: 6 * 1024 ** 3, mime: 'audio/ogg', generation: 'g1', refs: 2 },
        { sha256: 'c'.repeat(64), bytes: 5 * 1024 ** 3, mime: 'audio/ogg', generation: 'g1', refs: 0 },
      ],
    },
  ];
}

// --- Output -------------------------------------------------------------------

const MiB = 1024 * 1024;
const fmtBytes = (n) => n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} GiB`
  : n >= MiB ? `${(n / MiB).toFixed(2)} MiB` : `${(n / 1024).toFixed(1)} KiB`;
const fmtShare = (s) => `${(s * 100).toFixed(1)}%`;

export function renderStorageReportText(page) {
  const s = page.summary;
  const lines = [
    `Accounts reported: ${s.accounts}; failed: ${s.failedAccounts}; stopped by: ${page.stoppedBy}; next cursor: ${page.nextCursor ?? 'none'}`,
    `Cost: ${page.cost.tenantStatements} tenant statements, ${page.cost.tenantRowsRead} tenant rows read, ${page.cost.controlRowsRead} control rows read`,
    '',
    `Totals: D1 ${fmtBytes(s.totals.d1Bytes)} (payload ${fmtBytes(s.totals.d1PayloadBytes)}), blobs ${fmtBytes(s.totals.r2Bytes)} in ${s.totals.r2Objects} objects, ${s.totals.writesThisMonth} writes this month`,
    `D1 per account: median ${fmtBytes(s.d1Bytes.median)}, p90 ${fmtBytes(s.d1Bytes.p90)}, p99 ${fmtBytes(s.d1Bytes.p99)}, max ${fmtBytes(s.d1Bytes.max)}`,
    `Blobs per account: median ${fmtBytes(s.r2Bytes.median)}, p90 ${fmtBytes(s.r2Bytes.p90)}, p99 ${fmtBytes(s.r2Bytes.p99)}, max ${fmtBytes(s.r2Bytes.max)}`,
    `Over the D1 cap: >50% ${s.d1Cap.over50}, >80% ${s.d1Cap.over80}, at or over 100% ${s.d1Cap.over100}`,
    `Over the blob cap: >50% ${s.r2Cap.over50}, >80% ${s.r2Cap.over80}, at or over 100% ${s.r2Cap.over100}`,
    `Largest classes: ${s.largestClasses.join(', ') || 'none'}`,
    '',
    'Class totals:',
    ...s.totals.classes.map(c => `  ${c.class.padEnd(32)} ${String(c.count).padStart(10)}  ${fmtBytes(c.bytes).padStart(12)}`),
    '',
    'Accounts:',
    ...page.accounts.map(a =>
      `  ${a.label}  D1 ${fmtBytes(a.d1Bytes)} (${fmtShare(a.d1CapShare)})  blobs ${fmtBytes(a.r2Bytes)} in ${a.r2Objects} (${fmtShare(a.r2CapShare)})  largest: ${a.largestClasses.join(', ') || 'none'}`),
  ];
  return lines.join('\n');
}

// --- Command line -------------------------------------------------------------

function parseArgs(argv) {
  const opts = { merge: [] };
  const intArg = (name, value, min) => {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < min) throw new Error(`${name} must be an integer of at least ${min}.`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => { const v = argv[++i]; if (v === undefined) throw new Error(`${arg} needs a value.`); return v; };
    switch (arg) {
      case '--dry-run': opts.dryRun = true; break;
      case '--json': opts.json = true; break;
      case '--control-db': opts.controlDb = next(); break;
      case '--account': opts.accountId = next(); break;
      case '--cursor': opts.cursor = intArg(arg, next(), 0); break;
      case '--limit': opts.limit = intArg(arg, next(), 1); break;
      case '--window': opts.window = intArg(arg, next(), 1); break;
      case '--max-rows': opts.maxRows = intArg(arg, next(), 1); break;
      case '--max-seconds': opts.maxMs = intArg(arg, next(), 1) * 1000; break;
      case '--out': opts.out = next(); break;
      case '--merge': while (argv[i + 1] && !argv[i + 1].startsWith('--')) opts.merge.push(argv[++i]); break;
      default: throw new Error(`Unknown argument ${arg}.`);
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let page;
  if (opts.merge.length) {
    page = mergeStorageReportPages(await Promise.all(opts.merge.map(async f => JSON.parse(await readFile(f, 'utf8')))));
  } else if (opts.dryRun) {
    const fixture = createLocalStorageFixture(dryRunAccounts());
    page = await runStorageReport({ ...opts, ...fixture, nowMs: () => Date.now() });
  } else if (opts.controlDb) {
    page = await runStorageReport({
      ...opts,
      control: wranglerRunner(opts.controlDb),
      tenant: ({ databaseId }) => wranglerRunner(databaseId),
      nowMs: () => Date.now(),
      onAccountError: () => process.stderr.write('One account could not be read; it is counted under failed.\n'),
    });
  } else {
    throw new Error('Pass --dry-run, --control-db <name or id>, or --merge <page.json> ...');
  }
  if (opts.out) await writeFile(opts.out, `${JSON.stringify(page, null, 2)}\n`);
  process.stdout.write(opts.json ? `${JSON.stringify(page, null, 2)}\n` : `${renderStorageReportText(page)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
