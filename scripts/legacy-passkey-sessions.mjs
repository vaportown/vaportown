#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * One-off operator script: find accounts whose legacy passkeys (rows saved
 * before server-side WebAuthn verification, `verified_at_ms IS NULL`) were
 * ever used to sign in (`last_used_at_ms IS NOT NULL`), and optionally revoke
 * those accounts' active browser sessions.
 *
 * Before verification existed, a legacy passkey sign-in proved nothing, so a
 * session created that way may not belong to the account holder. Revoking
 * sessions only signs browsers out; the owner signs in again by email. It
 * changes no other data. Device tokens are counted, never changed.
 *
 * Read-only by default. Usage:
 *   node scripts/legacy-passkey-sessions.mjs --db <control db name or id>
 *       Lists affected account ids with counts. Reads only.
 *   node scripts/legacy-passkey-sessions.mjs --db <name> --print-plan
 *       Prints the exact SQL and wrangler arguments; runs nothing.
 *   node scripts/legacy-passkey-sessions.mjs --db <name> --revoke --confirm <N>
 *       Revokes active sessions of the affected accounts. N must equal the
 *       active session count from a fresh read, so the write only runs
 *       against the state the operator just reviewed. Re-running is safe:
 *       only unrevoked sessions are touched.
 *   --sqlite <path> instead of --db runs against a local SQLite copy.
 *
 * Output never includes emails, tokens or credential ids.
 */

import { execFile } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WRANGLER_ENTRY = resolve(ROOT, 'node_modules/wrangler/bin/wrangler.js');
const CONTROL_DB_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

const AFFECTED = `SELECT account_id FROM passkeys
  WHERE verified_at_ms IS NULL AND last_used_at_ms IS NOT NULL`;

/** Read statements. `nowMs` is a validated integer, never caller text. */
export function readStatements(nowMs) {
  const now = assertMs(nowMs);
  return [
    `SELECT p.account_id AS account_id,
            COUNT(*) AS legacy_passkeys_used,
            MIN(p.last_used_at_ms) AS first_used_at_ms,
            MAX(p.last_used_at_ms) AS last_used_at_ms,
            (SELECT COUNT(*) FROM sessions s WHERE s.account_id = p.account_id
               AND s.revoked_at_ms IS NULL AND s.expires_at_ms > ${now}
               AND s.created_at_ms <= ${now}) AS active_sessions,
            (SELECT COUNT(*) FROM devices d WHERE d.account_id = p.account_id
               AND d.revoked_at_ms IS NULL) AS active_devices
     FROM passkeys p
     WHERE p.verified_at_ms IS NULL AND p.last_used_at_ms IS NOT NULL
     GROUP BY p.account_id
     ORDER BY p.account_id`,
  ];
}

/**
 * The single, atomic write. It uses the same predicate as the count the
 * operator confirmed, bounded to sessions created at or before that read
 * (`snapshotMs`), so sessions created afterwards are never touched.
 */
export function revokeStatement(nowMs, snapshotMs) {
  const now = assertMs(nowMs);
  const snapshot = assertMs(snapshotMs);
  return `UPDATE sessions SET revoked_at_ms = ${now}
    WHERE revoked_at_ms IS NULL AND expires_at_ms > ${now}
      AND created_at_ms <= ${snapshot}
      AND account_id IN (${AFFECTED})`;
}

function assertMs(value) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error('Invalid timestamp.');
  return value;
}

export function summarize(rows) {
  const accounts = rows.map((r) => ({
    accountId: String(r.account_id),
    legacyPasskeysUsed: Number(r.legacy_passkeys_used),
    firstUsedAtMs: Number(r.first_used_at_ms),
    lastUsedAtMs: Number(r.last_used_at_ms),
    activeSessions: Number(r.active_sessions),
    activeDevices: Number(r.active_devices),
  }));
  return {
    affectedAccounts: accounts.length,
    activeSessions: accounts.reduce((n, a) => n + a.activeSessions, 0),
    activeDevices: accounts.reduce((n, a) => n + a.activeDevices, 0),
    accounts,
  };
}

export function wranglerArgv(database, sql) {
  if (!CONTROL_DB_RE.test(database)) throw new Error('Invalid database reference.');
  return [WRANGLER_ENTRY, 'd1', 'execute', database, '--remote', '--json', '--command', sql];
}

export function wranglerRunner(database, run = promisify(execFile)) {
  return async (sql) => {
    const { stdout } = await run(process.execPath, wranglerArgv(database, sql), {
      cwd: ROOT, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, maxBuffer: 16 * 1024 * 1024, timeout: 120_000,
    });
    const parsed = JSON.parse(String(stdout));
    if (!Array.isArray(parsed) || parsed.some((r) => !r || r.success !== true)) throw new Error('Unexpected wrangler output.');
    return { rows: parsed.at(-1).results ?? [], changes: parsed.at(-1).meta?.changes ?? null };
  };
}

export function sqliteRunner(db) {
  return async (sql) => {
    const stmt = db.prepare(sql);
    if (/^\s*select/i.test(sql)) return { rows: stmt.all(), changes: null };
    return { rows: [], changes: Number(stmt.run().changes) };
  };
}

/**
 * Runs the script logic. Returns the printed report. Reads first; writes only
 * with `revoke` and a matching `confirm`.
 */
export async function run({ runner, nowMs, revoke = false, confirm }) {
  const before = summarize((await runner(readStatements(nowMs)[0])).rows);
  const report = { mode: revoke ? 'revoke' : 'dry-run', ...before };
  if (!revoke) return report;
  if (confirm !== before.activeSessions) {
    throw new Error(`Refusing to write: --confirm ${confirm} does not match ${before.activeSessions} active sessions from a fresh read.`);
  }
  // One UPDATE with the confirmed predicate: nothing can slip in between steps.
  const { changes } = await runner(revokeStatement(nowMs, nowMs));
  if (changes !== null && changes > before.activeSessions) {
    throw new Error(`Revoked ${changes} sessions, more than the ${before.activeSessions} confirmed. Investigate before rerunning.`);
  }
  const after = summarize((await runner(readStatements(nowMs)[0])).rows);
  return { ...report, revokedSessions: changes, remainingActiveSessions: after.activeSessions };
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--db') opts.db = argv[++i];
    else if (a === '--sqlite') opts.sqlite = argv[++i];
    else if (a === '--revoke') opts.revoke = true;
    else if (a === '--confirm') opts.confirm = Number(argv[++i]);
    else if (a === '--print-plan') opts.printPlan = true;
    else throw new Error(`Unknown argument ${a}`);
  }
  if (!opts.db === !opts.sqlite) throw new Error('Pass exactly one of --db <name> or --sqlite <path>.');
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const nowMs = Date.now();
  if (opts.printPlan) {
    const db = opts.db ?? '<control database>';
    console.log(JSON.stringify({
      read: wranglerArgv(opts.db ?? 'control-db', readStatements(nowMs)[0]).map((a) => (a === 'control-db' ? db : a)),
      revoke: wranglerArgv(opts.db ?? 'control-db', revokeStatement(nowMs, nowMs)).map((a) => (a === 'control-db' ? db : a)),
    }, null, 2));
    return;
  }
  let runner;
  if (opts.sqlite) {
    const { DatabaseSync } = await import('node:sqlite');
    runner = sqliteRunner(new DatabaseSync(opts.sqlite, { readOnly: !opts.revoke }));
  } else {
    runner = wranglerRunner(opts.db);
  }
  console.log(JSON.stringify(await run({ runner, nowMs, revoke: opts.revoke, confirm: opts.confirm }), null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
