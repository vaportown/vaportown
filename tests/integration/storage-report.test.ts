// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  StorageAccountFailure,
  allTenantStatements,
  checkTenantRow,
  controlAccountStatement,
  controlPageStatement,
  createRunLabeller,
  rowClassCase,
  type StorageSqlRunner,
} from "../../packages/adapters/src/index.ts";
import { assertStorageReportPage, STORAGE_CLASS_NAMES, STORAGE_ROW_STORES } from "../../packages/contracts/src/index.ts";
import {
  createLocalStorageFixture,
  enclosingWorkTree,
  mergeStorageReportPages,
  parseWranglerJson,
  renderPlan,
  runStorageReport,
  savePage,
  shareablePage,
  storageReportPlan,
  wranglerArgs,
  wranglerRunner,
} from "../../scripts/storage-report.mjs";

// --- The sizes-only rule, checked on the structure of every statement ---------

const SNAPSHOT = resolve("tests/fixtures/storage-report-statements.sql");

// Columns that hold a stored value, a key, an identifier, or a time.
const VALUE_COLUMNS = [
  "pk", "hlc", "col_hlcs_json", "envelope_json", "op", "state", "spec_json", "sha256", "mime", "generation",
  "object_key", "device_id", "namespace", "table_name", "account_id", "database_id", "created_at_ms",
  "changed_ms", "updated_at_ms", "changed_seq", "updated_seq", "server_seq", "acked_seq",
];
const LEDGER_NUMBERS = ["d1Bytes", "r2Bytes", "monthlyWriteOps", "monthlyBlobPuts"];
// The only places a value column may be named, each yielding no value.
const ALLOWED_FRAGMENTS = [
  ...STORAGE_ROW_STORES.flatMap(store => ["", "e."].map(alias => rowClassCase(store, alias))),
  "s.namespace = e.namespace AND s.table_name = e.table_name",
  "r.sha256 = m.sha256",
];

/** The names of the functions that enclose position `at`, innermost first. */
function enclosingFunctions(sql: string, at: number): string[] {
  const out: string[] = [];
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (sql[i] === ")") depth++;
    else if (sql[i] === "(") {
      if (depth === 0) out.push((/(\w*)\s*$/.exec(sql.slice(0, i))?.[1] ?? "").toUpperCase());
      else depth--;
    }
  }
  return out;
}

/** Every way a statement could expose a value; empty for an acceptable statement. */
function structuralProblems(sql: string): string[] {
  const problems: string[] = [];
  for (const m of sql.matchAll(/length\(/gi)) {
    if (!enclosingFunctions(sql, m.index!).some(f => f === "SUM" || f === "COUNT")) problems.push("length outside SUM");
  }
  for (const m of sql.matchAll(/GROUP BY\s+([^\s)]+)/gi)) if (m[1] !== "1") problems.push(`GROUP BY ${m[1]}`);
  for (const m of sql.matchAll(/ORDER BY\s+([^\s)]+)/gi)) if (m[1] !== "rowid") problems.push(`ORDER BY ${m[1]}`);
  if (/\bLIKE\b|\bGLOB\b|\bREGEXP\b|\bMATCH\b|\bINSTR\b|\bsubstr\b|\bhex\b|\bMIN\(|\bMAX\((?!k\)|rowid\))/i.test(sql)) problems.push("value function or matcher");
  let rest = sql;
  for (const fragment of ALLOWED_FRAGMENTS) rest = rest.split(fragment).join(" ");
  rest = rest.replace(/length\(CAST\((?:\w+\.)?\w+ AS BLOB\)\)/g, " ");
  rest = rest.replace(/json_extract\(state, '\$\.(\w+)'\)/g, (all, field: string) => LEDGER_NUMBERS.includes(field) ? " " : all);
  rest = rest.replace(/json_extract\(state, '\$\.quotaPeriodYm'\) = '\d{4}-\d{2}'/g, " ");
  rest = rest.replace(/'[^']*'/g, "''");
  if (/(^|[\s,(.])\*/.test(rest.replace(/COUNT\(\*\)/gi, ""))) problems.push("*");
  for (const col of VALUE_COLUMNS) if (new RegExp(`\\b${col}\\b`).test(rest)) problems.push(`names ${col}`);
  return problems;
}

const utf8 = (s: string) => new TextEncoder().encode(s).length;
const hlc = (n: number) => `${String(1_765_000_000_000 + n).padStart(13, "0")}0000-${"0".repeat(15)}1`;

interface Row { namespace: string; deleted?: boolean; pk: string; envelope: string; colHlcs: string; hlc: string; table: string }
const row = (namespace: string, table: string, n: number, body: string): Row => ({
  namespace, table, pk: `pk-${n}`, hlc: hlc(n), colHlcs: JSON.stringify({ body: hlc(n) }), envelope: JSON.stringify({ body }),
});
const entityBytes = (r: Row) => utf8(r.namespace) + utf8(r.table) + utf8(r.pk) + utf8(r.hlc) + utf8(r.colHlcs) + utf8(r.envelope) + 32;
const changelogBytes = (r: Row) => utf8(r.namespace) + utf8(r.table) + utf8(r.pk) + utf8(r.deleted ? "delete" : "upsert") +
  utf8(r.hlc) + utf8(r.colHlcs) + utf8(r.envelope) + 16;

const PERIOD = "2026-12";
const NOW = Date.UTC(2026, 11, 8);
const fixedKey = new Uint8Array(32).fill(7);
type Spec = Parameters<typeof createLocalStorageFixture>[0][number];

async function report(accounts: Spec[], extra: Record<string, unknown> = {}) {
  const fixture = createLocalStorageFixture(accounts);
  return runStorageReport({
    ...fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey), ...extra,
  });
}

/** Wrap a fixture so every tenant call is counted. */
function counted(fixture: ReturnType<typeof createLocalStorageFixture>) {
  const calls = { tenant: 0 };
  return {
    calls,
    fixture: {
      ...fixture,
      tenant: (ref: { accountId: string; databaseId: string }): StorageSqlRunner => {
        const run = fixture.tenant(ref);
        return async statements => { calls.tenant += 1; return run(statements); };
      },
    },
  };
}

describe("storage report statements", () => {
  it("match the reviewed snapshot exactly", async () => {
    const text = `${allTenantStatements(PERIOD, 20_000).join(";\n")};\n`;
    if (process.env["UPDATE_STORAGE_STATEMENTS"] === "1") await writeFile(SNAPSHOT, text);
    assert.equal(text, await readFile(SNAPSHOT, "utf8"), "statement text changed: review it, then UPDATE_STORAGE_STATEMENTS=1");
  });

  it("group, filter, order, and compare on no value column, and sum every length", () => {
    const statements = allTenantStatements(PERIOD, 20_000);
    assert.equal(statements.length, 10, "five fixed statements and one statement per table per window");
    for (const sql of statements) assert.deepEqual(structuralProblems(sql), [], sql);
  });

  it("the structural check rejects statements that would expose values", () => {
    for (const bad of [
      // The review's three examples.
      "SELECT 'relay.ledger' AS class, COUNT(*) AS count, length(CAST(envelope_json AS BLOB)) AS bytes FROM _vapor_entities GROUP BY pk",
      "SELECT 'relay.ledger' AS class, COUNT(*) AS count FROM _vapor_entities WHERE envelope_json LIKE '%diagnosis%'",
      "SELECT 'relay.ledger' AS class, COUNT(*) AS count FROM _vapor_entities GROUP BY hlc ORDER BY count",
      // And other ways in.
      "SELECT pk FROM _vapor_entities",
      "SELECT * FROM _vapor_entities",
      "SELECT e.* FROM _vapor_entities e",
      "SELECT COUNT(*) AS count FROM _vapor_entities WHERE pk = 'x'",
      "SELECT COUNT(*) AS count FROM _vapor_entities WHERE substr(hlc, 1, 4) = '1765'",
      "SELECT SUM(length(envelope_json)) AS bytes FROM _vapor_entities WHERE length(CAST(pk AS BLOB)) > 3",
      "SELECT json_extract(state, '$.accountId') AS a FROM _vapor_ledger",
      "SELECT namespace AS class, COUNT(*) AS count FROM _vapor_entities GROUP BY 1",
      "SELECT MIN(created_at_ms) AS t FROM _vapor_blobs_meta",
    ]) assert.notDeepEqual(structuralProblems(bad), [], bad);
  });

  it("the control statements are the only ones that name an account, and take no free text", () => {
    assert.match(controlPageStatement(4, 2), /WHERE rowid > 4 ORDER BY rowid LIMIT 3$/);
    assert.throws(() => controlAccountStatement("x' OR '1'='1"));
    assert.throws(() => controlPageStatement(-1, 2));
    for (const sql of allTenantStatements()) assert.doesNotMatch(sql, /account_id|user_sync_databases/);
  });

  it("refuses a result row that holds text or an unknown column", () => {
    assert.throws(() => checkTenantRow({ class: "entities:core.tasks", count: 1, bytes: "12" }));
    assert.throws(() => checkTenantRow({ class: "core_tasks", count: 1 }));
    assert.throws(() => checkTenantRow({ pk: 1 }));
    assert.doesNotThrow(() => checkTenantRow({ class: "entities:core.tasks", count: 1, bytes: 12, tombstones: 0 }));
  });
});

describe("storage report calls through wrangler", () => {
  const uuid = "0f0e0d0c-0b0a-4908-8706-050403020100";

  it("run wrangler's own entry script with one SELECT per statement and strict tenant ids", () => {
    const args = wranglerArgs("tenant", uuid, ["SELECT 1 AS count"]);
    assert.match(args[0]!, /node_modules\/wrangler\/bin\/wrangler\.js$/);
    assert.deepEqual(args.slice(1, 7), ["d1", "execute", uuid, "--remote", "--json", "--command"]);
    assert.throws(() => wranglerArgs("tenant", "vapor-u-someone", ["SELECT 1"]));
    assert.throws(() => wranglerArgs("tenant", `-${uuid.slice(1)}`, ["SELECT 1"]));
    assert.throws(() => wranglerArgs("control", "--remote", ["SELECT 1"]));
    assert.throws(() => wranglerArgs("tenant", uuid, ["DELETE FROM _vapor_entities"]));
    assert.throws(() => wranglerArgs("tenant", uuid, ["SELECT 1; DROP TABLE _vapor_entities"]));
    const parsed = parseWranglerJson(JSON.stringify([{ results: [{ count: 2 }], success: true, meta: { size_after: 8192, rows_read: 2 } }]), 1);
    assert.deepEqual(parsed, [{ rows: [{ count: 2 }], sizeAfter: 8192, rowsRead: 2 }]);
    assert.throws(() => parseWranglerJson("not json", 1));
    assert.throws(() => parseWranglerJson("[]", 1));
  });

  it("start node itself with telemetry off, and keep none of wrangler's text on failure", async () => {
    const seen: { file?: string; env?: Record<string, string> } = {};
    const fail = (err: object) => async (file: string, _args: string[], o: { env: Record<string, string> }) => {
      seen.file = file; seen.env = o.env; throw Object.assign(new Error("Command failed: SECRET-COMMAND"), err);
    };
    const cases: Array<[object, string]> = [
      [{ stderr: "✘ Authentication error [code: 10000] SECRET-TEXT" }, "auth"],
      [{ stderr: "Too many requests [code: 971] SECRET-TEXT" }, "rate-limit"],
      [{ stderr: "D1_ERROR: no such table: _vapor_entities SECRET-TEXT" }, "no-schema"],
      [{ stderr: "The database could not be found [code: 7404]" }, "not-found"],
      [{ killed: true, signal: "SIGTERM" }, "timeout"],
      [{ stderr: "SECRET-TEXT" }, "other"],
    ];
    for (const [err, category] of cases) {
      const run = wranglerRunner("tenant", uuid, fail(err) as never);
      await assert.rejects(run(["SELECT 1 AS count"]), (e: Error & { category?: string }) => {
        assert.equal(e.category, category);
        assert.doesNotMatch(e.message, /SECRET/);
        return true;
      });
    }
    assert.equal(seen.file, process.execPath);
    assert.equal(seen.env?.["WRANGLER_SEND_METRICS"], "false");
  });

  it("print the plan with the exact SQL and arguments, running nothing", () => {
    const calls = storageReportPlan({ controlDb: "control-db", periodYm: PERIOD, window: 20_000 });
    assert.equal(calls.length, 3);
    assert.deepEqual(calls[0]!.argv.slice(2, 5), ["d1", "execute", "control-db"]);
    const tenantSql = calls.slice(1).flatMap(c => c.argv.at(-1)!.split(";\n"));
    assert.deepEqual(tenantSql, allTenantStatements(PERIOD, 20_000));
    const text = renderPlan(calls);
    assert.match(text, /wrangler\.js/);
    assert.match(text, /SELECT rowid AS seq, account_id, database_id FROM user_sync_databases WHERE rowid > 0/);
  });
});

describe("storage report on local fixture accounts", () => {
  const tasks = [row("core", "core_tasks", 1, "short"), row("core", "core_tasks", 2, "ünïcödé ✓ text"), { ...row("core", "core_tasks", 3, ""), deleted: true }];
  const posts = [row("plugin:forum", "posts", 4, "p".repeat(900)), row("plugin:forum", "posts", 5, "q".repeat(300))];
  const other = [row("plugin:notes", "pages", 6, "n".repeat(50)), row("core", "core_misc", 7, "m")];
  const sized: Spec = {
    accountId: "sized",
    entities: [...tasks, ...posts, ...other],
    devices: ["device-one", "device-two"],
    blobs: [
      { sha256: "a".repeat(64), bytes: 1000, mime: "image/png", generation: "g-1", refs: 2 },
      { sha256: "b".repeat(64), bytes: 300, mime: "text/plain", generation: "g-2", refs: 0 },
      { sha256: "c".repeat(64), bytes: 50, mime: "text/plain", generation: "g-3" },
    ],
    cleanup: [{ objectKey: `${"d".repeat(64)}/g-4`, bytes: 70 }],
    ledger: { accountId: "sized", d1Bytes: 123, r2Bytes: 1420, monthlyWriteOps: 9, monthlyBlobPuts: 3, quotaPeriodYm: PERIOD },
  };

  it("reports the sizes that were written", async () => {
    const page = await report([sized]);
    const [a] = page.accounts;
    assert.ok(a);
    const fig = (cls: string) => a.classes.find(c => c.class === cls);
    const sum = (rows: Row[], f: (r: Row) => number) => rows.reduce((s, r) => s + f(r), 0);
    assert.deepEqual(fig("entities:core.tasks"), { class: "entities:core.tasks", count: 3, bytes: sum(tasks, entityBytes) });
    assert.deepEqual(fig("changelog:core.tasks"), { class: "changelog:core.tasks", count: 3, bytes: sum(tasks, changelogBytes) });
    assert.deepEqual(fig("entities:forum.posts"), { class: "entities:forum.posts", count: 2, bytes: sum(posts, entityBytes) });
    assert.deepEqual(fig("entities:plugin.other"), { class: "entities:plugin.other", count: 1, bytes: entityBytes(other[0]!) });
    assert.deepEqual(fig("entities:core.other"), { class: "entities:core.other", count: 1, bytes: entityBytes(other[1]!) });
    assert.deepEqual(fig("relay.devices"), { class: "relay.devices", count: 2, bytes: utf8("device-one") + utf8("device-two") + 32 });
    assert.deepEqual(fig("blobs.referenced"), { class: "blobs.referenced", count: 1, bytes: 1000 });
    assert.deepEqual(fig("blobs.unreferenced"), { class: "blobs.unreferenced", count: 2, bytes: 350 });
    assert.deepEqual(fig("blobs.cleanup_queued"), { class: "blobs.cleanup_queued", count: 1, bytes: 70 });
    assert.equal(fig("relay.blob_index")?.count, 3 + 2 + 1);
    assert.equal(a.r2Bytes, 1420);
    assert.equal(a.r2Objects, 4);
    assert.equal(a.tombstones, 1);
    assert.equal(a.ledgerD1Bytes, 123);
    assert.equal(a.writesThisMonth, 9);
    assert.equal(a.blobPutsThisMonth, 3);
    assert.equal(a.projectedBytes, 0);
    assert.equal(a.d1GapBytes, a.d1Bytes - a.d1PayloadBytes);
    assert.ok(a.d1GapBytes > 0, "the file size includes pages and indexes");
    assert.deepEqual(a.largestClasses, [...a.classes].sort((x, y) => y.bytes - x.bytes).slice(0, 3).map(c => c.class));
    assert.equal(page.stoppedBy, "end");
    assert.equal(page.nextCursor, null);
  });

  it("estimates the plugin projection copy and shows the remainder", async () => {
    const forumPosts = Array.from({ length: 40 }, (_, n) => row("plugin:forum", "posts", n, "f".repeat(1000)));
    const deleted = { ...row("plugin:forum", "posts", 99, ""), deleted: true };
    const page = await report([{ accountId: "projected", entities: [...forumPosts, deleted], projections: [{ namespace: "plugin:forum", table: "posts" }] }]);
    const a = page.accounts[0]!;
    const proj = a.classes.find(c => c.class === "projected:forum.posts");
    assert.deepEqual(proj, { class: "projected:forum.posts", count: 40, bytes: forumPosts.reduce((s, r) => s + utf8(r.envelope), 0) });
    assert.equal(a.projectedBytes, proj!.bytes);
    assert.ok(a.d1GapBytes >= a.projectedBytes, "the projection table sits in the remainder");
    assert.ok(!a.largestClasses.some(c => c.startsWith("projected:")));
    assert.equal(page.summary.totals.d1GapBytes, a.d1GapBytes);
  });

  it("reports a hostile namespace and table under plugin.other", async () => {
    const hostile = row("plugin:x'); DROP TABLE t;--", "p:\"evil\"", 1, "z");
    const page = await report([{ accountId: "hostile", entities: [hostile] }]);
    assert.deepEqual(page.accounts[0]!.classes.filter(c => c.class.includes("plugin")).map(c => c.class),
      ["entities:plugin.other", "changelog:plugin.other"]);
    assert.ok(!JSON.stringify(page).includes("evil"));
  });

  it("prints no account id, key, or stored text, only numbers, fixed classes, and labels", async () => {
    const page = await report([sized]);
    const text = JSON.stringify(page);
    for (const secret of ["sized", "pk-", "short", "ünïcödé", "device-one", "image/png", "g-1", "aaaa", "plugin:notes", "pages", "core_misc"]) {
      assert.ok(!text.includes(secret), secret);
    }
    assert.match(page.accounts[0]!.label, /^acct-[0-9a-f]{16}$/);
    for (const c of page.accounts[0]!.classes) assert.ok(STORAGE_CLASS_NAMES.includes(c.class));
    assert.throws(() => assertStorageReportPage({ ...page, accounts: [{ ...page.accounts[0], note: "x" }] }));
    assert.throws(() => assertStorageReportPage({ ...page, accounts: [{ ...page.accounts[0], label: "sized" }] }));
  });

  it("does not change what it reads", async () => {
    const fixture = createLocalStorageFixture([{ ...sized, databaseId: "11111111-2222-4333-8444-555555555555" }]);
    const run = fixture.tenant({ accountId: "sized", databaseId: "11111111-2222-4333-8444-555555555555" });
    await assert.rejects(run(["INSERT INTO _vapor_ledger (id, state) VALUES (2, '{}')"]));
  });

  it("reports an empty account as zero rows and objects", async () => {
    const page = await report([{ accountId: "empty" }]);
    const [a] = page.accounts;
    assert.ok(a);
    assert.deepEqual(a.classes, []);
    assert.deepEqual(a.largestClasses, []);
    assert.equal(a.r2Bytes, 0);
    assert.equal(a.writesThisMonth, 0);
    assert.ok(a.d1Bytes > 0 && a.d1CapShare < 0.01);
  });

  it("counts writes only for the current quota month", async () => {
    const page = await report([{ accountId: "stale", ledger: { monthlyWriteOps: 40, monthlyBlobPuts: 2, quotaPeriodYm: "2026-10" } }]);
    assert.equal(page.accounts[0]!.writesThisMonth, 0);
  });

  it("flags accounts over their caps", async () => {
    const big: Spec = { accountId: "big", blobs: [{ sha256: "e".repeat(64), bytes: 11 * 1024 ** 3, mime: "audio/ogg", generation: "g", refs: 1 }] };
    const page = await report([big, sized, { accountId: "empty" }]);
    assert.ok(page.accounts.find(a => a.r2Bytes > 10 * 1024 ** 3)!.r2CapShare > 1);
    assert.deepEqual(page.summary.r2Cap, { over50: 1, over80: 1, over100: 1 });
    const small = await report([sized, { accountId: "empty" }], { d1CapBytes: 4096 });
    assert.deepEqual(small.summary.d1Cap, { over50: 2, over80: 2, over100: 2 });
  });

  it("reads a pruned changelog by key, in calls proportional to its rows", async () => {
    // One changelog row left at sequence 5,000,000, as after the relay prunes acknowledged changes.
    const lone = { seq: 5_000_000, namespace: "core", table: "core_tasks", pk: "p", hlc: hlc(1), colHlcs: "{}", envelope: "{}" };
    const one = counted(createLocalStorageFixture([{ accountId: "pruned", changelogOnly: [lone] }]));
    const page = await runStorageReport({ ...one.fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey) });
    assert.equal(page.accounts[0]!.classes.find(c => c.class === "changelog:core.tasks")?.count, 1);
    assert.equal(one.calls.tenant, 2, "fixed statements and one window");

    // Fifty rows scattered over millions of keys, ten per window: six windows.
    const sparse = Array.from({ length: 50 }, (_, i) => ({ ...lone, seq: 1_000_000 + i * 97_331, pk: `p${i}` }));
    const many = counted(createLocalStorageFixture([{ accountId: "sparse", changelogOnly: sparse }]));
    const page2 = await runStorageReport({ ...many.fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey), window: 10 });
    assert.equal(page2.accounts[0]!.classes.find(c => c.class === "changelog:core.tasks")?.count, 50);
    assert.equal(many.calls.tenant, 1 + 6);
    assert.equal(page2.cost.calls, 1 + 1 + 6);
  });

  it("bounds each window once, so rows removed between statements are neither skipped nor read twice", async () => {
    const changes = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, namespace: "core", table: "core_tasks", pk: `c${i}`, hlc: hlc(i), colHlcs: "{}", envelope: "{}" }));
    const fixture = createLocalStorageFixture([{ accountId: "moving", databaseId: "11111111-2222-4333-8444-555555555555", changelogOnly: changes }]);
    const db = fixture.databases.get("11111111-2222-4333-8444-555555555555")!;
    let call = 0;
    const page = await runStorageReport({
      ...fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey), window: 10,
      tenant: (ref: { accountId: string; databaseId: string }) => {
        const run = fixture.tenant(ref);
        return async (statements: readonly string[]) => {
          call += 1;
          const out = [];
          for (const [i, sql] of statements.entries()) {
            out.push(...await run([sql]));
            // In the first window call, prune keys 1 to 5 right after the changelog's window was read.
            if (call === 2 && sql.includes("FROM _vapor_changelog WHERE")) {
              void i;
              db.exec("PRAGMA query_only = OFF; DELETE FROM _vapor_changelog WHERE server_seq <= 5; PRAGMA query_only = ON");
            }
          }
          return out;
        };
      },
    });
    const changelog = page.accounts[0]!.classes.find(c => c.class === "changelog:core.tasks")!;
    // The first window (keys 1 to 10) was read before the prune; keys 11 to 30 after. Nothing skipped, nothing twice.
    assert.equal(changelog.count, 30);
  });

  it("reads a tenant in key windows with the same result", async () => {
    const many = { ...sized, entities: Array.from({ length: 23 }, (_, n) => row("plugin:forum", "threads", n, "t".repeat(n))) };
    const wide = await report([many]);
    const narrow = await report([many], { window: 4 });
    assert.deepEqual(narrow.accounts, wide.accounts);
    assert.ok(narrow.cost.tenantStatements > wide.cost.tenantStatements);
    await assert.rejects(report([many], { window: 100_001 }));
  });

  it("pages across a cursor and covers each account once", async () => {
    const accounts = Array.from({ length: 5 }, (_, i) => ({ accountId: `paged-${i}`, entities: [row("core", "core_tasks", i, "x".repeat(i * 10))] }));
    const fixture = createLocalStorageFixture(accounts);
    const label = await createRunLabeller(fixedKey);
    const pages = [];
    let cursor: number | null = 0;
    while (cursor !== null) {
      const page = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label, cursor, limit: 2 });
      pages.push(page);
      cursor = page.nextCursor;
    }
    assert.deepEqual(pages.map(p => p.stoppedBy), ["account-limit", "account-limit", "end"]);
    const merged = mergeStorageReportPages(pages);
    assert.equal(merged.summary.accounts, 5);
    for (const order of [[2], [0,2], [0,0,1,2], [1,0,2], [0,1,2,2]]) {
      assert.throws(() => mergeStorageReportPages(order.map(i => pages[i])), /incomplete/i);
    }
    const [first, ...rest] = pages;
    const {startCursor, ...older} = first;
    assert.equal(startCursor, 0);
    assert.throws(() => mergeStorageReportPages([older,...rest]), /incomplete/i);
    assert.equal(new Set(merged.accounts.map(a => a.label)).size, 5);
    const whole = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label, limit: 10 });
    assert.deepEqual(merged.summary, whole.summary);
  });

  it("stops at the row budget, counting rows of every call, and resumes from the cursor", async () => {
    const accounts = Array.from({ length: 3 }, (_, i) => ({ accountId: `budget-${i}`, entities: Array.from({ length: 10 }, (_, n) => row("core", "core_tasks", n, "b")) }));
    const fixture = createLocalStorageFixture(accounts);
    const label = await createRunLabeller(fixedKey);
    const first = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label, maxRows: 60 });
    assert.equal(first.stoppedBy, "row-budget");
    assert.equal(first.accounts.length, 1);
    const rest = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label, cursor: first.nextCursor!, maxRows: 1000 });
    assert.equal(rest.accounts.length, 2);
    await assert.rejects(runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label, maxRows: 5 }), /row-budget/);
  });

  it("stops at the time budget", async () => {
    const fixture = createLocalStorageFixture([{ accountId: "t-0" }, { accountId: "t-1" }]);
    let now = NOW;
    const page = await runStorageReport({
      ...fixture, periodYm: PERIOD, label: await createRunLabeller(fixedKey), maxMs: 500,
      nowMs: () => { const t = now; now += 200; return t; },
    });
    assert.equal(page.stoppedBy, "time-budget");
    assert.equal(page.accounts.length, 1);
  });

  it("stops at a failed account with a fixed category, without moving past it", async () => {
    const fixture = createLocalStorageFixture([{ accountId: "f-0" }, { accountId: "f-1", schema: false }, { accountId: "f-2" }]);
    const page = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey) });
    assert.equal(page.stoppedBy, "failure");
    assert.equal(page.failure, "no-schema");
    assert.equal(page.accounts.length, 1);
    assert.equal(page.nextCursor, 1, "the cursor stays before the failed account");
    assert.equal(page.skipCursor, 2);
    const after = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey), cursor: page.skipCursor! });
    assert.equal(after.accounts.length, 1);
    assert.equal(after.stoppedBy, "end");
    assert.equal(mergeStorageReportPages([page, after]).failedAccounts, 1);
    const repaired = await report([{ accountId: "f-0" }, { accountId: "f-1" }, { accountId: "f-2" }], {cursor:1});
    assert.equal(mergeStorageReportPages([page, repaired]).failedAccounts, 0);
  });

  it("stops at once when the first account fails for authorisation or rate limit", async () => {
    const fixture = createLocalStorageFixture([{ accountId: "a-0" }, { accountId: "a-1" }]);
    for (const category of ["auth", "rate-limit"] as const) {
      let calls = 0;
      await assert.rejects(runStorageReport({
        ...fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey),
        tenant: () => async () => { calls += 1; throw new StorageAccountFailure(category); },
      }), new RegExp(`\\(${category}\\)`));
      assert.equal(calls, 1);
    }
  });

  it("counts rows read by a failed account against the row budget", async () => {
    const fixture = createLocalStorageFixture([{ accountId: "r-0", entities: Array.from({ length: 10 }, (_, n) => row("core", "core_tasks", n, "b")) }, { accountId: "r-1" }]);
    let n = 0;
    const page = await runStorageReport({
      ...fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey), window: 5,
      tenant: (ref: { accountId: string; databaseId: string }) => {
        const run = fixture.tenant(ref);
        return async (statements: readonly string[]) => {
          n += 1;
          if (n === 3) throw new Error("connection reset");
          return run(statements);
        };
      },
    });
    assert.equal(page.failure, "other");
    assert.equal(page.accounts.length, 0);
    assert.ok(page.cost.tenantRowsRead >= 20, "the failed account's rows are counted");
  });

  it("refuses a registration whose database id is not a UUID", async () => {
    const page = await report([{ accountId: "bad-id", databaseId: "vapor-u-bad-id" }]);
    assert.equal(page.failure, "shape");
  });

  it("stops before counting a frozen D1 copy or skipping a tagged registration", async () => {
    const db = "0f0e0d0c-0b0a-4908-8706-050403020100";
    const generation = "0f0e0d0c-0b0a-4908-8706-050403020101";
    for (const backend of ["native", "paused", "d1", "damaged"]) {
      const key = `sql1:${backend}:${db}:${generation}`;
      const { calls, fixture } = counted(createLocalStorageFixture([
        { accountId: "first" }, { accountId: "moved", databaseId: key },
      ]));
      for (const options of [{}, { accountId: "moved" }, { limit: 1 }]) {
        await assert.rejects(runStorageReport({ ...fixture, nowMs: () => NOW, ...options }), (err: Error) => {
          assert.match(err.message, /incomplete/i);
          assert.doesNotMatch(err.message, /moved|sql1|0f0e0d0c/);
          return true;
        });
      }
      assert.equal(calls.tenant, 0);
    }
  });

  it("refuses a partial merge and an older page that classified a tagged route as shape", async () => {
    const accounts = [{ accountId: "first" }, { accountId: "next" }];
    const partial = await report(accounts, { limit: 1 });
    const legacy = await report([{ accountId: "unread", databaseId: "bad" }]);
    const end = await report(accounts, { cursor: 1 });
    assert.throws(() => mergeStorageReportPages([partial]), /incomplete/i);
    assert.throws(() => mergeStorageReportPages([legacy, end]), /incomplete/i);
  });

  it("rechecks the remote directory before reporting a page measured across a switch", async () => {
    const local = createLocalStorageFixture([{ accountId: "first" }]);
    const switched = createLocalStorageFixture([{ accountId: "first", databaseId: "sql1:paused" }]);
    let lookups = 0;
    await assert.rejects(runStorageReport({
      ...local, controlDb: "directory", nowMs: () => NOW,
      control: (queries: readonly string[]) => (++lookups > 1 ? switched : local).control(queries),
    }), /incomplete/i);
    const stable = await runStorageReport({ ...local, controlDb: "directory", nowMs: () => NOW });
    assert.equal(stable.cost.controlRowsRead, 2);
    assert.equal(stable.cost.calls, 4);
  });

  it("labels by a digest that is stable within a run and changes between runs", async () => {
    const a = await createRunLabeller();
    const b = await createRunLabeller();
    assert.equal(await a("same"), await a("same"));
    assert.notEqual(await a("same"), await b("same"));
  });

  it("labels one account by its id when asked, and never merges that page", async () => {
    const fixture = createLocalStorageFixture([sized, { accountId: "empty" }]);
    const page = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, accountId: "sized" });
    assert.equal(page.stoppedBy, "single-account");
    assert.deepEqual(page.accounts.map(a => a.label), ["sized"]);
    assert.throws(() => mergeStorageReportPages([page]), /--account/);
    await assert.rejects(runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, accountId: "missing" }));
  });

  it("shares only rounded figures from groups of at least five accounts", async () => {
    const few = shareablePage(await report([sized, { accountId: "empty" }]));
    assert.equal(few.accounts, 2);
    assert.equal(few.totals.d1Bytes, null);
    assert.equal(few.d1Bytes.median, null);
    assert.ok(!("max" in few.d1Bytes));
    assert.deepEqual(few.classes, []);

    const specs: Spec[] = Array.from({ length: 6 }, (_, i) => ({ accountId: `g-${i}`, entities: [row("core", "core_tasks", i, "x".repeat(100 + i))] }));
    specs.push({ accountId: "rare", entities: [row("plugin:forum", "posts", 9, "only one")] });
    const agg = shareablePage(await report(specs));
    assert.equal(agg.accounts, 7);
    assert.ok(agg.classes.some(c => c.class === "entities:core.tasks" && c.accounts === 6));
    assert.ok(!agg.classes.some(c => c.class.includes("forum")), "a class held by one account is left out");
    // The hidden Forum class makes the row total a lower bound, so it cannot be recovered by subtraction.
    assert.equal(typeof agg.totals.d1PayloadBytes, "object");
    assert.equal(typeof agg.totals.d1Bytes, "object");
    assert.equal(agg.d1Bytes.median, null, "only four of seven accounts lie at or above the median");
    assert.equal(agg.r2Cap.over100, 0);
    assert.ok(!JSON.stringify(agg).includes('"label"'));
  });

  it("suppresses a figure one account dominates, and makes its group total a lower bound", async () => {
    const small = (i: number): Spec => ({
      accountId: `d-${i}`, entities: [row("core", "core_tasks", i, "x".repeat(50))],
      blobs: [{ sha256: i.toString(16).padStart(64, "a"), bytes: 1000, mime: "image/png", generation: "g", refs: 1 }],
    });
    const specs: Spec[] = Array.from({ length: 6 }, (_, i) => small(i));
    specs.push({ ...small(9), accountId: "whale", blobs: [{ sha256: "f".repeat(64), bytes: 10 * 1024 ** 3, mime: "audio/ogg", generation: "g", refs: 1 }] });
    const agg = shareablePage(await report(specs));
    const blobs = agg.classes.find(c => c.class === "blobs.referenced")!;
    assert.equal(blobs.bytes, null, "one account holds more than half the bytes");
    assert.equal(blobs.count, 7, "the object count is not dominated");
    assert.deepEqual(agg.totals.r2Bytes, { atLeast: 0 });
    assert.equal(agg.totals.r2Objects, 7);
    assert.ok(!JSON.stringify(agg).includes(String(10 * 1024 ** 3)));
    // The same accounts without the whale: every figure is printed and exact.
    const even = shareablePage(await report(specs.slice(0, 6)));
    assert.equal(even.classes.find(c => c.class === "blobs.referenced")!.bytes, 6000);
    assert.equal(even.totals.r2Bytes, 6000);
  });
});

describe("storage report dry run", () => {
  it("prints the pinned aggregate for its twelve fixture accounts", async () => {
    const { dryRunAccounts, renderAggregateText } = await import("../../scripts/storage-report.mjs");
    const page = await report(dryRunAccounts(NOW));
    const text = `${renderAggregateText(shareablePage(page))}\n`;
    const pinned = resolve("tests/fixtures/storage-report-dry-run.txt");
    if (process.env["UPDATE_STORAGE_STATEMENTS"] === "1") await writeFile(pinned, text);
    assert.equal(text, await readFile(pinned, "utf8"));
    assert.doesNotMatch(text, /, max /);
    assert.match(text, /Blobs per account: median 20 KiB, p90 suppressed, p99 suppressed/);
    assert.doesNotMatch(text, /Cost|rows read|cursor|calls/, "per-run figures go to stderr");
    assert.doesNotMatch(text, /\d\.\d\d/, "no more digits than the figures have");
    const { renderOperatorFooter } = await import("../../scripts/storage-report.mjs");
    assert.match(renderOperatorFooter(page), /^Stopped by: end; next cursor: none\nCost: \d+ calls/);
  });
});

describe("storage report working files", () => {
  it("are written 0600, never over a file, and never inside any git work tree", async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), "storage-report-")));
    const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "ignore", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
    try {
      const page = await report([{ accountId: "w" }]);
      const target = join(dir, "page.json");
      await savePage(target, page);
      assert.equal((await stat(target)).mode & 0o777, 0o600);
      await assert.rejects(savePage(target, page), /EEXIST/);
      await assert.rejects(savePage(resolve("page-inside.json"), page), /git work tree/);
      await assert.rejects(savePage(resolve("tests/fixtures/page-inside.json"), page), /git work tree/);

      // Another repository, a folder deep inside it, and a linked worktree of it (whose .git is a file).
      await mkdir(join(dir, "repo", "deep", "er"), { recursive: true });
      execFileSync("git", ["init", "-q", join(dir, "repo")], { stdio: "ignore" });
      git("-C", "repo", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "t");
      git("-C", "repo", "worktree", "add", "-q", join(dir, "linked"));
      await assert.rejects(savePage(join(dir, "repo", "page.json"), page), /git work tree/);
      await assert.rejects(savePage(join(dir, "repo", "deep", "er", "page.json"), page), /git work tree/);
      await assert.rejects(savePage(join(dir, "linked", "page.json"), page), /git work tree/);
      // A symlink that leads into a work tree is resolved first.
      await symlink(join(dir, "linked"), join(dir, "alias"));
      await assert.rejects(savePage(join(dir, "alias", "page.json"), page), /git work tree/);
      assert.equal(await enclosingWorkTree(dir), null);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("gives the same output for stored values of the same length", async () => {
    const shape = fc.array(fc.tuple(fc.constantFrom(["core", "core_tasks"], ["plugin:forum", "posts"], ["plugin:other", "x"]), fc.nat(40)),
      { minLength: 0, maxLength: 8 });
    const sameLength = (n: number) => fc.string({ unit: fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz0123456789"), minLength: n, maxLength: n });
    await fc.assert(fc.asyncProperty(shape, fc.nat(), async (rows, seed) => {
      const build = async (variant: number) => {
        const entities = rows.map(([[ns, table], n], i) => {
          const body = fc.sample(sameLength(n), { seed: seed + variant * 7919 + i, numRuns: 1 })[0]!;
          return { ...row(ns, table, i, body), colHlcs: JSON.stringify({ body: hlc(i + variant * 1000) }) };
        });
        const ledger = { accountId: `secret-${variant}`, monthlyWriteOps: 5, quotaPeriodYm: PERIOD };
        const blobs = [{ sha256: String(variant).repeat(64), bytes: 10, mime: variant ? "text/x-aa" : "text/x-bb", generation: `g${variant}`, refs: 1 }];
        const page = await report([{
          accountId: "fixed", databaseId: "11111111-2222-4333-8444-555555555555", entities, ledger, blobs,
          devices: [`device-${variant}`], projections: [{ namespace: "plugin:forum", table: "posts" }],
        }]);
        return page;
      };
      assert.deepEqual(await build(1), await build(2));
    }), { numRuns: 15 });
  });
});
