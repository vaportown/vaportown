import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  allTenantStatements,
  checkTenantRow,
  controlAccountStatement,
  controlPageStatement,
  createRunLabeller,
  rowClassCase,
} from "../../packages/adapters/src/index.ts";
import { assertStorageReportPage, STORAGE_CLASS_NAMES } from "../../packages/contracts/src/index.ts";
import {
  createLocalStorageFixture,
  mergeStorageReportPages,
  parseWranglerJson,
  runStorageReport,
  wranglerArgs,
} from "../../scripts/storage-report.mjs";

// Columns that hold a stored value, a key, an identifier, or a time. A report
// statement may name one in its select list only as length(CAST(col AS BLOB)).
const VALUE_COLUMNS = [
  "pk", "hlc", "col_hlcs_json", "envelope_json", "op", "state", "spec_json", "sha256", "mime", "generation",
  "object_key", "device_id", "namespace", "table_name", "account_id", "database_id", "created_at_ms",
  "changed_ms", "updated_at_ms", "changed_seq", "updated_seq", "server_seq", "acked_seq",
];
const LEDGER_NUMBERS = ["d1Bytes", "r2Bytes", "monthlyWriteOps", "monthlyBlobPuts"];

/** The text of every select list in `sql`, nested ones included. */
function selectLists(sql: string): string[] {
  const out: string[] = [];
  const re = /\bSELECT\b/gi;
  for (let m = re.exec(sql); m; m = re.exec(sql)) {
    let depth = 0;
    let j = m.index + m[0].length;
    for (; j < sql.length; j++) {
      const ch = sql[j]!;
      if (ch === "'") { j = sql.indexOf("'", j + 1); continue; }
      if (ch === "(") depth++;
      else if (ch === ")") { if (depth === 0) break; depth--; }
      else if (depth === 0 && /^FROM\b/i.test(sql.slice(j)) && /\W/.test(sql[j - 1]!)) break;
    }
    out.push(sql.slice(m.index + m[0].length, j));
  }
  return out;
}

/** Value columns a select list names outside the allowed size and class forms. */
function selectedValueColumns(sql: string): string[] {
  const found = new Set<string>();
  for (let list of selectLists(sql)) {
    for (const store of ["entities", "changelog"] as const) list = list.split(rowClassCase(store)).join(" ");
    list = list.replace(/length\(CAST\((\w+) AS BLOB\)\)/g, " ");
    list = list.replace(/json_extract\(state, '\$\.(\w+)'\)/g, (all, field: string) => LEDGER_NUMBERS.includes(field) ? " " : all);
    list = list.replace(/'[^']*'/g, "''");
    if (/(^|[\s,.])\*/.test(list.replace(/COUNT\(\*\)/gi, ""))) found.add("*");
    for (const col of VALUE_COLUMNS) if (new RegExp(`\\b${col}\\b`).test(list)) found.add(col);
  }
  return [...found];
}

const utf8 = (s: string) => new TextEncoder().encode(s).length;
const hlc = (n: number) => `${String(1_765_000_000_000 + n).padStart(13, "0")}0000-${"0".repeat(15)}1`;

interface Row { namespace: string; table: string; pk: string; hlc: string; colHlcs: string; envelope: string; deleted?: boolean }
const row = (namespace: string, table: string, n: number, body: string): Row => ({
  namespace, table, pk: `pk-${n}`, hlc: hlc(n), colHlcs: JSON.stringify({ body: hlc(n) }), envelope: JSON.stringify({ body }),
});
const entityBytes = (r: Row) => utf8(r.namespace) + utf8(r.table) + utf8(r.pk) + utf8(r.hlc) + utf8(r.colHlcs) + utf8(r.envelope) + 32;
const changelogBytes = (r: Row) => utf8(r.namespace) + utf8(r.table) + utf8(r.pk) + utf8(r.deleted ? "delete" : "upsert") +
  utf8(r.hlc) + utf8(r.colHlcs) + utf8(r.envelope) + 16;

const PERIOD = "2026-12";
const NOW = Date.UTC(2026, 11, 8);
const fixedKey = new Uint8Array(32).fill(7);

async function report(accounts: Parameters<typeof createLocalStorageFixture>[0], extra: Record<string, unknown> = {}) {
  const fixture = createLocalStorageFixture(accounts);
  return runStorageReport({
    ...fixture, nowMs: () => NOW, periodYm: PERIOD, label: await createRunLabeller(fixedKey), ...extra,
  });
}

describe("storage report statements", () => {
  it("never select a value column", () => {
    const statements = allTenantStatements();
    assert.ok(statements.length >= 10);
    for (const sql of statements) assert.deepEqual(selectedValueColumns(sql), [], sql);
  });

  it("the column check catches statements that would read values", () => {
    for (const bad of [
      "SELECT pk FROM _vapor_entities",
      "SELECT * FROM _vapor_entities",
      "SELECT e.* FROM _vapor_entities e",
      "SELECT substr(envelope_json, 1, 4) AS b FROM _vapor_entities",
      "SELECT length(envelope_json) AS n FROM _vapor_entities",
      "SELECT COUNT(*) AS count, (SELECT device_id FROM _vapor_device_cursors LIMIT 1) AS d FROM _vapor_ledger",
      "SELECT json_extract(state, '$.accountId') AS a FROM _vapor_ledger",
      "SELECT namespace AS class, COUNT(*) AS count FROM _vapor_entities GROUP BY 1",
      "SELECT MIN(created_at_ms) AS t FROM _vapor_blobs_meta",
    ]) assert.notDeepEqual(selectedValueColumns(bad), [], bad);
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

  it("sends only single SELECT statements through wrangler, and parses its JSON", () => {
    const args = wranglerArgs("00000000-0000-0000-0000-000000000000", ["SELECT 1 AS count"]);
    assert.deepEqual(args.slice(0, 7), ["--no-install", "wrangler", "d1", "execute", "00000000-0000-0000-0000-000000000000", "--remote", "--json"]);
    assert.throws(() => wranglerArgs("db", ["DELETE FROM _vapor_entities"]));
    assert.throws(() => wranglerArgs("db", ["SELECT 1; DROP TABLE _vapor_entities"]));
    assert.throws(() => wranglerArgs("db name", ["SELECT 1"]));
    const parsed = parseWranglerJson(JSON.stringify([{ results: [{ count: 2 }], success: true, meta: { size_after: 8192, rows_read: 2 } }]), 1);
    assert.deepEqual(parsed, [{ rows: [{ count: 2 }], sizeAfter: 8192, rowsRead: 2 }]);
    assert.throws(() => parseWranglerJson("not json", 1));
    assert.throws(() => parseWranglerJson("[]", 1));
  });
});

describe("storage report on local fixture accounts", () => {
  const tasks = [row("core", "core_tasks", 1, "short"), row("core", "core_tasks", 2, "ünïcödé ✓ text"), { ...row("core", "core_tasks", 3, ""), deleted: true }];
  const posts = [row("plugin:forum", "posts", 4, "p".repeat(900)), row("plugin:forum", "posts", 5, "q".repeat(300))];
  const other = [row("plugin:notes", "pages", 6, "n".repeat(50)), row("core", "core_misc", 7, "m")];
  const sized = {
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
    assert.equal(a.ledgerR2Bytes, 1420);
    assert.equal(a.writesThisMonth, 9);
    assert.equal(a.blobPutsThisMonth, 3);
    assert.ok(a.d1Bytes > a.d1PayloadBytes, "the file size includes pages and indexes");
    assert.deepEqual(a.largestClasses, [...a.classes].sort((x, y) => y.bytes - x.bytes).slice(0, 3).map(c => c.class));
    assert.equal(page.summary.accounts, 1);
    assert.equal(page.stoppedBy, "end");
    assert.equal(page.nextCursor, null);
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
  });

  it("does not change what it reads", async () => {
    const fixture = createLocalStorageFixture([sized]);
    const run = fixture.tenant({ accountId: "sized", databaseId: "local-sized" });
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
    assert.equal(page.accounts[0]!.blobPutsThisMonth, 0);
  });

  it("flags accounts over their caps", async () => {
    const big = { accountId: "big", blobs: [{ sha256: "e".repeat(64), bytes: 11 * 1024 ** 3, mime: "audio/ogg", generation: "g", refs: 1 }] };
    const page = await report([big, sized, { accountId: "empty" }]);
    const bigReport = page.accounts.find(a => a.r2Bytes > 10 * 1024 ** 3)!;
    assert.ok(bigReport.r2CapShare > 1);
    assert.deepEqual(page.summary.r2Cap, { over50: 1, over80: 1, over100: 1 });
    assert.equal(page.summary.r2Bytes.max, 11 * 1024 ** 3);

    // The D1 cap is 500 MiB; a fixture cap of a few pages puts every account over it.
    const small = await report([sized, { accountId: "empty" }], { d1CapBytes: 4096 });
    assert.deepEqual(small.summary.d1Cap, { over50: 2, over80: 2, over100: 2 });
  });

  it("pages across a cursor and covers each account once", async () => {
    const accounts = Array.from({ length: 5 }, (_, i) => ({ accountId: `paged-${i}`, entities: [row("core", "core_tasks", i, "x".repeat(i * 10))] }));
    const fixture = createLocalStorageFixture(accounts);
    const label = await createRunLabeller(fixedKey);
    const pages = [];
    let cursor: number | null = 0;
    while (cursor !== null) {
      const page = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label, cursor, limit: 2 });
      assert.ok(page.accounts.length <= 2);
      pages.push(page);
      cursor = page.nextCursor;
    }
    assert.deepEqual(pages.map(p => p.stoppedBy), ["account-limit", "account-limit", "end"]);
    const merged = mergeStorageReportPages(pages);
    assert.equal(merged.summary.accounts, 5);
    assert.equal(new Set(merged.accounts.map(a => a.label)).size, 5);
    const whole = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label, limit: 10 });
    assert.deepEqual(merged.summary, whole.summary);
  });

  it("reads a tenant in rowid windows with the same result", async () => {
    const many = { ...sized, entities: Array.from({ length: 23 }, (_, n) => row("plugin:forum", "threads", n, "t".repeat(n))) };
    const wide = await report([many]);
    const narrow = await report([many], { window: 4 });
    assert.deepEqual(narrow.accounts, wide.accounts);
    assert.ok(narrow.cost.tenantStatements > wide.cost.tenantStatements);
  });

  it("stops at the row budget and resumes from the cursor", async () => {
    const accounts = Array.from({ length: 3 }, (_, i) => ({ accountId: `budget-${i}`, entities: Array.from({ length: 10 }, (_, n) => row("core", "core_tasks", n, "b")) }));
    const fixture = createLocalStorageFixture(accounts);
    const label = await createRunLabeller(fixedKey);
    const first = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, label, maxRows: 30 });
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
      nowMs: () => { const t = now; now += 400; return t; },
    });
    assert.equal(page.stoppedBy, "time-budget");
    assert.equal(page.accounts.length, 1);
  });

  it("labels by a digest that is stable within a run and changes between runs", async () => {
    const a = await createRunLabeller();
    const b = await createRunLabeller();
    assert.equal(await a("same"), await a("same"));
    assert.notEqual(await a("same"), await b("same"));
    assert.notEqual(await a("same"), await a("other"));
  });

  it("labels one account by its id when the operator names it", async () => {
    const fixture = createLocalStorageFixture([sized, { accountId: "empty" }]);
    const page = await runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, accountId: "sized" });
    assert.equal(page.stoppedBy, "single-account");
    assert.deepEqual(page.accounts.map(a => a.label), ["sized"]);
    await assert.rejects(runStorageReport({ ...fixture, nowMs: () => NOW, periodYm: PERIOD, accountId: "missing" }));
  });

  it("gives the same output for stored values of the same length", async () => {
    const shape = fc.array(fc.tuple(fc.constantFrom(["core", "core_tasks"], ["plugin:forum", "posts"], ["plugin:other", "x"]), fc.nat(40)),
      { minLength: 0, maxLength: 8 });
    const sameLength = (n: number) => fc.string({ unit: fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz0123456789"), minLength: n, maxLength: n });
    await fc.assert(fc.asyncProperty(shape, fc.nat(), async (rows, seed) => {
      const build = async (variant: number) => {
        const entities = await Promise.all(rows.map(async ([[ns, table], n], i) => {
          const body = fc.sample(sameLength(n), { seed: seed + variant * 7919 + i, numRuns: 1 })[0]!;
          const r = row(ns, table, i, body);
          // A different clock of the same length as well.
          return { ...r, colHlcs: JSON.stringify({ body: hlc(i + variant * 1000) }) };
        }));
        const ledger = { accountId: `secret-${variant}`, monthlyWriteOps: 5, quotaPeriodYm: PERIOD };
        const blobs = [{ sha256: String(variant).repeat(64), bytes: 10, mime: variant ? "text/x-aa" : "text/x-bb", generation: `g${variant}`, refs: 1 }];
        return report([{ accountId: "fixed", entities, ledger, blobs, devices: [`device-${variant}`] }]);
      };
      assert.deepEqual(await build(1), await build(2));
    }), { numRuns: 15 });
  });
});
