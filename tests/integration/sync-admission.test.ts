// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { it } from "node:test";
import { SyncAdmission } from "../../apps/web/src/server/sync-admission.ts";
import { blobRelay, note } from "../support/blob-relay.ts";
import { SYNC_D1_MAX_BYTES } from "../../packages/contracts/src/index.ts";

function meter() {
  const db = new DatabaseSync(":memory:");
  const make = () => new SyncAdmission({ exec(statement, ...bindings) {
    const rows = db.prepare(statement).all(...bindings);
    return { toArray: () => rows };
  }});
  return { db, make };
}

it("passes bounded retry delays across provisioning, query and upload without leaking provider errors", async () => {
  const relay = await blobRelay();
  try {
    const { state } = relay;
    for (const [retryAfter, expected, send] of [
      ["41", "41", () => relay.push([note(1, "hello")])],
      ["7200", "3600", () => relay.pull(0)],
      ["??", "300", () => relay.put()],
      ["-1", "300", () => relay.push([note(2, "later")])],
    ] as const) {
      state.rateLimit = retryAfter;
      const previous = state.calls;
      const response = await send();
      assert.equal(response.status, 429);
      assert.equal(response.headers.get("retry-after"), expected);
      assert.deepEqual(await response.json(), { ok: false, error: { code: "RELAY_BUSY" } });
      assert.equal(state.calls - previous, 1);
      state.rateLimit = null;
      if (!previous) assert.equal((await relay.push([note(1, "hello")])).status, 200);
    }
    assert.equal(state.writes, 0);
    assert.equal(relay.ledger().headSeq, 1);
  } finally { relay.close(); }
});

it("reads one tenant context per empty catch-up, including after a restart", async () => {
  const relay = await blobRelay();
  try {
    assert.equal((await relay.push([note(1, "hello")])).status, 200);
    assert.equal((await relay.pull(1)).status, 200);
    for (const cold of [false, true]) {
      if (cold) relay.restart();
      const before = relay.state.calls;
      assert.equal((await relay.pull(1)).status, 200);
      assert.equal(relay.state.calls - before, 1);
    }
  } finally { relay.close(); }
});

// spec[verify forum.migrate.older-devices]
it("counts the sender's 8 KiB for released Forum rows and bills every generated field", async () => {
  for (const table of ["questions", "tasks"]) {
    const r = await blobRelay();
    try {
      const base = table === "questions"
        ? { id: "q", project: "demo", audience: "owner", author: "a", question: "Which?",
          answer: "", answered_by: "b", created_at_secs: 1, updated_at_secs: 2 }
        : { id: "q", project: "demo", status: "ready", title: "", fence: 1 };
      const pad = "x".repeat(8192 - Buffer.byteLength(JSON.stringify(base)));
      const generated = table === "questions" ? "promoted_decision_id" : "assignee";
      const op = (text: string, explicitNull = false) => {
        const envelope = { ...base, [table === "questions" ? "answer" : "title"]: text,
          ...(explicitNull ? { [generated]: null } : {}) };
        return { ...note(1), namespace: "plugin:forum" as const, table, pk: "q", fence: 1, envelope, changedCols: envelope };
      };
      assert.equal((await r.push([op(pad + "x")])).status, 413);
      assert.equal((await r.push([op(pad, true)])).status, 413);
      const first = await r.push([op(pad)]);
      assert.equal(first.status, 200, table);
      const row = r.db.prepare("SELECT bytes,envelope_json FROM _vapor_entities").get()!;
      const stored = String(row.envelope_json);
      assert.equal(JSON.parse(stored)[generated], null);
      assert.ok(Buffer.byteLength(stored) > 8192 && Number(row.bytes) >= Buffer.byteLength(stored));
      const retry = await r.push([op(pad)]);
      assert.equal(retry.status, 200);
      assert.equal((await retry.json() as { accepted: number }).accepted, 0);
    } finally { r.close(); }
  }
});

it("does not exhaust a month of idle repair polls when the object sleeps between requests", () => {
  const { db, make } = meter();
  try {
    const month = "2026-12";
    for (let n = 0; n < 31 * 24 * 12; ++n) {
      const meter = make();
      assert.ok(meter.take(month, "requests", 1), `request ${n}`);
      assert.ok(meter.take(month, "readRows", 16));
      assert.ok(meter.take(month, "readRows", 42));
    }
    const { used } = db.prepare("SELECT used FROM sync_admission WHERE resource='requests'").get()!;
    assert.equal(used, 31 * 24 * 12);
  } finally { db.close(); }
});

it("a delayed job cannot move the durable accounting period backward", () => {
  const { db, make } = meter();
  try {
    const hot = make();
    assert.ok(hot.take("2026-12","requests",490_000));
    assert.ok(!make().take("2026-11","requests",1));
    assert.ok(!hot.take("2026-10","requests",1));
    assert.ok(!make().take("2026-12","requests",10_001));
    assert.ok(make().take("2027-01","requests",500_000));
  } finally { db.close(); }
});

it("refuses damaged ledgers before cleanup, publication, charging, or acknowledging a pull", async () => {
  const r = await blobRelay();
  try {
    assert.equal((await r.push([note(1, "first"), note(2, "second")])).status, 200);
    const good = r.ledger();
    const write = r.db.prepare("UPDATE _vapor_ledger SET state=? WHERE id=1");
    for (const patch of [
      { watermarkSeq: 12 }, { headSeq: 10 }, { r2Bytes: undefined }, { monthlyWriteOps: -1 },
      { d1Bytes: null }, { quotaPeriodYm: "2030-13" }, { accountId: "another" },
      { buckets: { core: { tokens: "500", lastRefillMs: 20 } } },
    ]) {
      write.run(JSON.stringify({ ...good, ...patch }));
      await r.fire();
      assert.equal(r.count("changelog"), 2);
      assert.equal((await r.pull(1)).status, 503);
      assert.equal((await r.put()).status, 503);
      assert.equal((await r.push([note(3, "third")])).status, 503);
      assert.equal(r.state.writes, 0);
    }
    write.run(JSON.stringify(good));
    assert.equal((await r.pull(0)).status, 200);
    r.db.exec("DELETE FROM _vapor_ledger");
    assert.equal((await r.push([note(3, "third")])).status, 503);
    assert.equal(r.count("changelog"), 2);
  } finally { r.close(); }
});

it("reserves backfill space even without a secondary index", async () => {
  const r = await blobRelay();
  try {
    const spec = { namespace: "plugin:notes" as const, table: "items", columns: [{ name: "body", type: "TEXT" }] };
    const ops = Array.from({ length: 56 }, (_, i) => {
      const fields = { body: "文".repeat(2200) };
      return { ...note(i + 1), namespace: spec.namespace, table: spec.table, pk: String(i), envelope: fields, changedCols: fields };
    });
    assert.equal((await r.push(ops)).status, 200);
    r.state.physicalBytes = SYNC_D1_MAX_BYTES - 256 * 1024;
    const migrated = await r.migrate(spec);
    assert.equal((await migrated.json() as { rejectedQuota: boolean }).rejectedQuota, true);
    assert.equal(r.count("plugin_schemas"), 0);
    r.state.physicalBytes = null;
    assert.equal((await r.migrate(spec)).status, 200);
    assert.equal(r.db.prepare('SELECT count(*) AS n FROM "p:plugin:notes:items"').get()!.n, 56);
  } finally { r.close(); }
});

it("reserves repeated index columns on subsequent writes to a projected table", async () => {
  const r = await blobRelay();
  try {
    const spec = { namespace: "plugin:notes" as const, table: "items",
      columns: [{ name: "title", type: "TEXT" }],
      indexes: [1, 2, 3].map(i => ({ name: "by_title_" + i, columns: Array<string>(8).fill("title") })) };
    assert.equal((await r.migrate(spec)).status, 200);
    assert.equal(r.count("plugin_schemas"), 1);
    r.state.physicalBytes = SYNC_D1_MAX_BYTES - 150 * 1024;
    const fields = { title: "x".repeat(8160) };
    const op = { ...note(1), namespace: spec.namespace, table: spec.table, pk: "id", changedCols: fields, envelope: fields };
    const response = await r.push([op]);
    assert.equal((await response.json() as { rejectedQuota: boolean }).rejectedQuota, true);
    assert.equal(r.count("entities"), 0);
    r.state.physicalBytes = null;
    assert.equal((await (await r.push([op])).json() as { accepted: number }).accepted, 1);
  } finally { r.close(); }
});

it("accounts for all persisted schema bytes including extension keys", async () => {
  const r = await blobRelay();
  try {
    r.state.physicalBytes = SYNC_D1_MAX_BYTES - 160 * 1024;
    const migrated = await r.migrate({ namespace: "plugin:notes", table: "items",
      columns: [{ name: "title", type: "TEXT" }], extra: "文".repeat(110_000) });
    assert.equal((await migrated.json() as { rejectedQuota: boolean }).rejectedQuota, true);
    assert.equal(r.count("plugin_schemas"), 0);
  } finally { r.close(); }
});

it("does not reserve an entire database to index an empty plugin table", async () => {
  const r = await blobRelay();
  try {
    r.state.physicalBytes = SYNC_D1_MAX_BYTES - 1024 * 1024;
    const moved = await r.migrate({ namespace: "plugin:notes", table: "items",
      columns: [{ name: "title", type: "TEXT" }], indexes: [{ name: "by_title", columns: ["title"] }] });
    assert.equal((await moved.json() as { rejectedQuota: boolean }).rejectedQuota, false);
    assert.equal(r.count("plugin_schemas"), 1);
    assert.equal(r.db.prepare('SELECT count(*) AS n FROM "p:plugin:notes:items"').get()!.n, 0);
  } finally { r.close(); }
});
