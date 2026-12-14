// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Session records (core/core_tasks) are stored with their readable fields blank, whatever a
// client sends: through the real push and pull handlers, the per-account Durable Object and a
// SQLite tenant database. "Today's relay" below is the unmodified merge replayed on its own
// state, the way the push handler assigns sequence numbers.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import {
  createCloudflareD1ProvisionerAdapter,
  createInMemoryUserBlobStore,
  createTenantDirectory,
} from "../../packages/adapters/src/index.ts";
import type {
  SyncOp,
  SyncPullResponse,
  SyncPushResponse,
  UserD1DatabasePort,
  UserD1PreparedStatementPort,
  UserD1ResultPort,
} from "../../packages/contracts/src/index.ts";
import {
  blankSessionEnvelope,
  formatHlc,
  mergeEntityEnvelope,
  type EntitySyncState,
} from "../../packages/domain/src/index.ts";
import { createD1BillingStore } from "../../apps/web/src/server/billing-store.ts";
import { UserPoolDO, type DurableObjectNamespaceLike } from "../../apps/web/src/server/user-pool-do.ts";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import { createMockWebSocketPair, createSqliteD1Shim, type MockWebSocket } from "../support/relay-runtime.ts";

const sha256Hex = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const T0 = 1_765_100_000_000;
const stamp = (ms: number, device: string) => formatHlc({ ms, counter: 0, device });
const MAC = "000000000000a11c";
const PHONE = "00000000000001f0";

function createSqliteUserPort(): { raw: DatabaseSync; port: UserD1DatabasePort } {
  const raw = new DatabaseSync(":memory:");
  const makeStmt = (sql: string, bound: unknown[] = []): UserD1PreparedStatementPort => ({
    bind: (...values: unknown[]) => makeStmt(sql, values),
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = raw.prepare(sql).get(...(bound as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      return (colName !== undefined ? (row[colName] ?? null) : row) as T | null;
    },
    async all<T = Record<string, unknown>>(): Promise<UserD1ResultPort<T>> {
      const rows = raw.prepare(sql).all(...(bound as never[])) as T[];
      return { results: rows, success: true, meta: { changes: 0, size_after: Number(raw.prepare("PRAGMA page_count").get()!.page_count) * 4096 } };
    },
    async run<T = Record<string, unknown>>(): Promise<UserD1ResultPort<T>> {
      const res = raw.prepare(sql).run(...(bound as never[]));
      return { results: [], success: true, meta: { changes: Number(res.changes), last_row_id: Number(res.lastInsertRowid) } };
    },
  });
  return {
    raw,
    port: {
      prepare: (q) => makeStmt(q),
      async batch<T = unknown>(stmts: readonly UserD1PreparedStatementPort[]) {
        raw.exec("BEGIN IMMEDIATE");
        try {
          const out: UserD1ResultPort<T>[] = [];
          for (const s of stmts) out.push(await s.run<T>());
          raw.exec("COMMIT");
          return out;
        } catch (err) {
          raw.exec("ROLLBACK");
          throw err;
        }
      },
    },
  };
}

type EntityRow = { namespace: string; table_name: string; pk: string; hlc: string; fence: number; deleted: number;
  col_hlcs_json: string; envelope_json: string; updated_seq: number };
type ChangeRow = { server_seq: number; namespace: string; table_name: string; pk: string; op: string; hlc: string;
  fence: number; col_hlcs_json: string; envelope_json: string };

async function relay() {
  const { db, d1 } = createSqliteD1Shim();
  const tenants = new Map<string, DatabaseSync>();
  let nowMs = T0;
  const provisioner = createCloudflareD1ProvisionerAdapter({
    cfAccountId: "0".repeat(32),
    cfApiToken: "test-cf-d1-provision-token",
    fetchImpl: async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { name: string };
      return Response.json({ success: true, result: { uuid: `11111111-2222-3333-4444-${sha256Hex(body.name).slice(0, 12)}`, name: body.name } });
    },
    localDatabaseFactory: (databaseId) => {
      const created = createSqliteUserPort();
      tenants.set(databaseId, created.raw);
      return created.port;
    },
  });
  const blobStore = createInMemoryUserBlobStore();
  const sockets: MockWebSocket[] = [];
  const pending: Promise<unknown>[] = [];
  const instances = new Map<string, UserPoolDO>();
  const namespace: DurableObjectNamespaceLike = {
    idFromName: (name: string) => name,
    get(id: unknown) {
      const key = String(id);
      let inst = instances.get(key);
      if (!inst) {
        inst = new UserPoolDO({ waitUntil(p) { pending.push(p); } }, {
          DB: d1,
          __d1Provisioner: provisioner,
          __blobStore: blobStore,
          __nowMs: () => nowMs,
          __createWebSocketPair() { const pair = createMockWebSocketPair(); sockets.push(pair[0]); return pair; },
          __createUpgradeResponse: () => new Response(null, { status: 200 }),
        });
        instances.set(key, inst);
      }
      return inst;
    },
  };
  const env: WorkerEnv = {
    DB: d1, USER_POOL_DO: namespace, APP_ORIGIN: "https://vapor.town", AUTH_MODE: "dev",
    RELAY_REQUIRE_SUBSCRIPTION: "true", __clock: { nowMs: () => nowMs },
  };
  const billing = createD1BillingStore(d1);
  db.exec("INSERT INTO users VALUES ('owner', 'owner@example.test', 1, 1)");
  for (const [id, kind, hostId] of [["mac-1", "mac", "host-a"], ["mac-2", "mac", "host-b"], ["phone-1", "ios", null]] as const) {
    await billing.insertDevice({ id, accountId: "owner", name: id, kind, hostId, tokenHash: sha256Hex(`tok-${id}`),
      apnsToken: null, apnsEnvironment: null, lastSeenAtMs: nowMs, createdAtMs: nowMs, revokedAtMs: null });
  }
  await billing.upsertSubscription({ accountId: "owner", plan: "pro", status: "active", updatedAtMs: nowMs });
  const req = (path: string, device: string, init?: RequestInit) => worker.fetch(new Request(`https://vapor.town${path}`, {
    ...init, headers: { authorization: `Bearer tok-${device}`, ...(init?.headers ?? {}) },
  }), env);
  const settle = async () => { while (pending.length) await Promise.all(pending.splice(0)); };

  const api = {
    blobStore,
    advance(ms: number) { nowMs += ms; },
    async push(device: string, ops: readonly SyncOp[], extra: Record<string, unknown> = {}) {
      const res = await req("/api/relay/v1/sync/push", device, { method: "POST", body: JSON.stringify({ deviceId: device, ops, ...extra }) });
      const text = await res.text();
      await settle();
      return { status: res.status, text, body: JSON.parse(text) as SyncPushResponse & { ok?: boolean; error?: { code: string } } };
    },
    async pull(device: string, sinceSeq = 0) {
      const res = await req(`/api/relay/v1/sync/pull?sinceSeq=${sinceSeq}&limit=500`, device);
      const text = await res.text();
      return { status: res.status, text, body: JSON.parse(text) as SyncPullResponse };
    },
    async putBlob(device: string, bytes: Uint8Array, mime = "application/json") {
      const sha = sha256Hex(bytes);
      const res = await req(`/api/relay/v1/blobs/${sha}`, device, { method: "PUT", headers: { "content-type": mime }, body: bytes });
      assert.equal(res.status, 200, await res.clone().text());
      return sha;
    },
    async getBlob(device: string, sha: string) {
      return (await req(`/api/relay/v1/blobs/${sha}`, device)).status;
    },
    /** A connected host that announced its name, and a phone listening for sync deltas. */
    async connect() {
      assert.equal((await req("/api/relay/agent/ws?hostId=host-a", "mac-1", { headers: { upgrade: "websocket" } })).status, 200);
      const host = sockets.at(-1)!;
      host.send(JSON.stringify({ type: "host_hello", hostId: "host-a", hostName: "Studio Mac" }));
      await settle();
      assert.equal((await req("/api/relay/v1/events", "phone-1", { headers: { upgrade: "websocket" } })).status, 200);
      const phone = sockets.at(-1)!;
      return { phoneEvents: () => phone.peer!.sent.map((s) => JSON.parse(s) as Record<string, unknown>) };
    },
    tenant(): DatabaseSync {
      assert.equal(tenants.size, 1);
      return [...tenants.values()][0]!;
    },
    entities(): EntityRow[] {
      return api.tenant().prepare("SELECT * FROM _vapor_entities ORDER BY namespace, table_name, pk").all() as EntityRow[];
    },
    entity(table: string, pk: string): EntityRow {
      return api.tenant().prepare("SELECT * FROM _vapor_entities WHERE table_name=? AND pk=?").get(table, pk) as EntityRow;
    },
    changelog(): ChangeRow[] {
      return api.tenant().prepare("SELECT * FROM _vapor_changelog ORDER BY server_seq").all() as ChangeRow[];
    },
    /** Every text value in every table of the tenant database. */
    dump(): string {
      const tenant = api.tenant();
      const tables = tenant.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
      return tables.map(({ name }) => JSON.stringify(tenant.prepare(`SELECT * FROM "${name}"`).all())).join("\n");
    },
  };
  return api;
}

/** Today's relay: the unmodified merge on its own state, with the push handler's sequence rule. */
class TodaysRelay {
  readonly rows = new Map<string, EntitySyncState & { updatedSeq: number }>();
  readonly changes: Array<{ serverSeq: number; table: string; pk: string; op: string; state: EntitySyncState }> = [];
  head = 0;
  push(ops: readonly SyncOp[]): { accepted: number; serverSeq: number } {
    const staged: Array<{ op: SyncOp; state: EntitySyncState }> = [];
    const working = new Map(this.rows);
    for (const op of ops) {
      const key = `${op.namespace}\0${op.table}\0${op.pk}`;
      const merged = mergeEntityEnvelope(working.get(key) ?? null, op);
      if (!merged.applied) continue;
      working.set(key, { ...merged.state, updatedSeq: this.head });
      staged.push({ op, state: merged.state });
    }
    for (const { op, state } of staged) {
      const serverSeq = ++this.head;
      this.rows.set(`${op.namespace}\0${op.table}\0${op.pk}`, { ...state, updatedSeq: serverSeq });
      this.changes.push({ serverSeq, table: op.table, pk: op.pk, op: state.deleted ? "delete" : "upsert", state });
    }
    return { accepted: staged.length, serverSeq: this.head };
  }
  row(table: string, pk: string, namespace = "core") {
    return this.rows.get(`${namespace}\0${table}\0${pk}`)!;
  }
}

// What a released host's write_task sends: the whole record, `pid` removed, `_col_hlcs` with
// the stamp of each field, and changedCols holding the fields that changed.
type Session = Record<string, unknown>;
const READABLE = {
  prompt: "Refactor the invoice exporter so totals round once. ".repeat(110),
  title: "Refactor the invoice exporter",
  cwd: "~/src/ledger-app",
  project: "ledger-app",
  headline: "Asked which rounding mode the tests expect",
  rex_session: "vapor-ledger-app",
  rex_window: "@4",
  rex_block: "%17",
  attentionMessage: "Which rounding mode should the totals use?",
  pinnedTitle: "Invoice rounding (pinned)",
  pluginNote: "Plugin note about the invoice exporter",
};
const MARKERS = [READABLE.prompt.slice(0, 40), READABLE.title, READABLE.cwd, READABLE.project, READABLE.headline,
  READABLE.rex_session, READABLE.attentionMessage, READABLE.pinnedTitle, READABLE.pluginNote];

function releasedSession(id: string, hostId: string, overrides: Session = {}): Session {
  return {
    id, prompt: READABLE.prompt, title: READABLE.title, provider: "claude", cwd: READABLE.cwd, project: READABLE.project,
    rex_session: READABLE.rex_session, rex_window: READABLE.rex_window, rex_block: READABLE.rex_block,
    account_id: "work", session_id: `${id}-conv`, state: "needs_you", headline: READABLE.headline,
    created_at_secs: 1_765_100_000, updated_at_secs: 1_765_100_000, host_id: hostId, model: "opus",
    attention: { kind: "question", message: READABLE.attentionMessage, since_secs: 1_765_100_030 },
    facets: { "vapor.mission": { id: "m-1" }, "lane-notes": { text: READABLE.pluginNote } },
    ...overrides,
  };
}

class ReleasedHost {
  readonly records = new Map<string, { record: Session; stamps: Record<string, string> }>();
  private seq = 0;
  constructor(readonly device: string, readonly deviceHex: string, private ms = T0) {}
  /** write_task: stamps only the fields whose value differs from the local copy. */
  write(record: Session, fence = 1): SyncOp {
    this.ms += 1000;
    const hlc = stamp(this.ms, this.deviceHex);
    const previous = this.records.get(String(record["id"]));
    const stamps = { ...(previous?.stamps ?? {}) };
    const changed: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record)) {
      if (JSON.stringify(previous?.record[key]) !== JSON.stringify(value)) {
        stamps[key] = hlc;
        changed[key] = value;
      }
    }
    if (!Object.keys(changed).length) { stamps["updated_at_secs"] = hlc; changed["updated_at_secs"] = record["updated_at_secs"]; }
    this.records.set(String(record["id"]), { record: structuredClone(record), stamps });
    return { localSeq: ++this.seq, namespace: "core", table: "core_tasks", pk: String(record["id"]), op: "upsert", hlc, fence,
      changedCols: changed, envelope: { ...record, _col_hlcs: { ...stamps } } };
  }
  /** The released apply rule: a field takes the remote value only when its stamp is strictly later. */
  apply(pk: string, envelope: Record<string, unknown>, colHlcs: Record<string, string>) {
    const local = this.records.get(pk);
    if (!local) return;
    for (const [key, value] of Object.entries(envelope)) {
      const remote = colHlcs[key];
      if (remote !== undefined && (local.stamps[key] === undefined || remote > local.stamps[key]!)) {
        local.record[key] = value;
        local.stamps[key] = remote;
      }
    }
  }
}

function assertStampsAndSequences(actual: EntityRow, expected: EntitySyncState & { updatedSeq: number }, label: string) {
  assert.equal(actual.hlc, expected.hlc, `${label}: hlc`);
  assert.deepEqual(JSON.parse(actual.col_hlcs_json), expected.colHlcs, `${label}: field stamps`);
  assert.equal(actual.fence, expected.fence, `${label}: fence`);
  assert.equal(Boolean(actual.deleted), expected.deleted, `${label}: deleted`);
  assert.equal(actual.updated_seq, expected.updatedSeq, `${label}: sequence`);
}

function assertNoReadable(text: string, label: string) {
  for (const marker of MARKERS) assert.equal(text.includes(marker), false, `${label} holds "${marker.slice(0, 30)}"`);
}

describe("session records are stored with their readable fields blank", () => {
  it("an old build's push with readable fields is stored blank, in the changelog and the broadcast too, and its answer is today's", async () => {
    const r = await relay();
    const { phoneEvents } = await r.connect();
    const host = new ReleasedHost("mac-1", MAC);
    const today = new TodaysRelay();
    const ops = [
      host.write(releasedSession("s-unpinned", "host-a")),
      host.write(releasedSession("s-pinned", "host-a", { title: READABLE.pinnedTitle, title_pinned: true })),
      host.write(releasedSession("s-gone-host", "host-z")),
    ];
    assert.ok(JSON.stringify(ops[0]!.envelope).length < 8192 && JSON.stringify(ops[0]!.envelope).length > 6000);

    const res = await r.push("mac-1", ops);
    const expected = today.push(ops);
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.accepted, expected.accepted);
    assert.equal(res.body.serverSeq, expected.serverSeq);
    assert.equal(res.body.rejectedQuota, false);

    const unpinned = JSON.parse(r.entity("core_tasks", "s-unpinned").envelope_json) as Session;
    assert.deepEqual(unpinned, {
      ...releasedSession("s-unpinned", "host-a"),
      prompt: "", title: "Session on another computer", cwd: "", project: "", headline: "", rex_session: "",
      rex_window: null, rex_block: null, attention: { kind: "question", message: "", since_secs: 1_765_100_030 },
      facets: { "vapor.mission": { id: "m-1" }, "lane-notes": {} },
    });
    const pinned = JSON.parse(r.entity("core_tasks", "s-pinned").envelope_json) as Session;
    assert.equal(pinned["title"], "Session on another computer");
    assert.equal(pinned["title_pinned"], false);
    assert.equal(pinned["prompt"], "");
    assert.equal((JSON.parse(r.entity("core_tasks", "s-gone-host").envelope_json) as Session)["title"], "Session on another computer");

    for (const pk of ["s-unpinned", "s-pinned", "s-gone-host"]) {
      assertStampsAndSequences(r.entity("core_tasks", pk), today.row("core_tasks", pk), pk);
    }
    const changelog = r.changelog();
    assert.equal(changelog.length, 3);
    for (const change of changelog) {
      assert.equal(change.envelope_json, r.entity("core_tasks", change.pk).envelope_json, "the changelog carries the stored blanks");
    }
    const delta = phoneEvents().find((event) => event["type"] === "sync_delta");
    assert.ok(delta);
    const deltaText = JSON.stringify(delta);
    assertNoReadable(deltaText, "the sync_delta broadcast");
    assertNoReadable(r.dump(), "the tenant database");
    assert.equal(r.dump().includes("Studio Mac"), false, "no host name is written to the database");
  });

  it("what a second device pulls after an old build's push is blank, and so is catch-up from the stored rows", async () => {
    const r = await relay();
    await r.connect();
    const host = new ReleasedHost("mac-1", MAC);
    await r.push("mac-1", [host.write(releasedSession("s-1", "host-a"))]);
    const pulled = await r.pull("phone-1");
    assert.equal(pulled.status, 200);
    assert.equal(pulled.body.changes.length, 1);
    const env = pulled.body.changes[0]!.envelope;
    for (const key of ["prompt", "cwd", "project", "headline", "rex_session"]) assert.equal(env[key], "", key);
    assert.equal(env["rex_window"], null);
    assert.equal(env["title"], "Session on another computer");
    assertNoReadable(pulled.text, "the pull");
    // Every key a released decoder requires is present with its type.
    for (const key of ["id", "prompt", "title", "provider", "cwd", "project", "rex_session", "rex_window", "rex_block",
      "account_id", "session_id", "state", "headline", "created_at_secs", "updated_at_secs"]) assert.ok(key in env, key);
    assertNoReadable(r.dump(), "the tenant database");
  });

  // spec[verify sync.compat.released-apps+2]
  it("filters legacy title edits during ordinary pulls and catch-up without advancing any clock", async () => {
    const r = await relay();
    const host = new ReleasedHost("mac-1", MAC);
    const marks = { pinned: true, archived_at_ms: 123, order: 7, color: "red" };
    const ops = ["first", "second"].map(id => host.write(releasedSession(id, "host-a", { ...marks, title_pinned: false })));
    const pushed = await r.push("mac-1", ops);
    assert.equal(pushed.body.serverSeq, 2);
    const row = r.entity("core_tasks", "first");
    const expected = JSON.parse(row.envelope_json) as Session;
    const legacy = JSON.stringify({ ...expected, title_pinned: true, title: READABLE.pinnedTitle });
    for (const table of ["_vapor_entities", "_vapor_changelog"]) {
      r.tenant().prepare(`UPDATE ${table} SET envelope_json=? WHERE pk='first'`).run(legacy);
    }
    const check = async () => {
      const result = await r.pull("phone-1");
      assert.equal(result.status, 200);
      assert.equal(result.body.headSeq, 2);
      assert.equal(result.body.changes.length, 2);
      const first = result.body.changes[0]!;
      assert.deepEqual(first.envelope, { ...expected, ...marks, title_pinned: false, title: "Session on another computer" });
      assert.deepEqual([first.hlc, first.fence, first.serverSeq], [row.hlc, row.fence, row.updated_seq]);
      assert.deepEqual(first.colHlcs, JSON.parse(row.col_hlcs_json));
      assertNoReadable(result.text, "legacy pull");
    };
    assert.equal((await r.pull("unregistered")).status, 401);
    await check();
    for (const device of ["mac-1", "phone-1", "mac-2"]) await r.pull(device, 2);
    assert.equal(r.changelog().some(change => change.pk === "first"), false, "catch-up reads the entity");
    await check();
  });

  // spec[verify sync.facets.relay-same]
  it("filters historical standalone session facets on both pull paths without rewriting the stored values", async () => {
    const r = await relay();
    const facet = (ns: string, localSeq: number): SyncOp => ({
      localSeq, namespace: "core", table: "core_record_facets",
      pk: JSON.stringify(["session", "old", ns]), op: "upsert", hlc: stamp(T0 + localSeq, MAC), fence: 0,
      changedCols: { value: {} }, envelope: { value: {} },
    });
    const ops = [facet("private.test", 1), facet("vapor.landing", 2)];
    assert.equal((await r.push("mac-1", ops)).body.serverSeq, 2);
    const old = JSON.stringify({ value: { text: READABLE.pluginNote, pr: 42, repo: READABLE.project } });
    for (const table of ["_vapor_entities", "_vapor_changelog"]) {
      r.tenant().prepare(`UPDATE ${table} SET envelope_json=?`).run(old);
    }
    const check = async () => {
      const result = await r.pull("phone-1");
      assert.equal(result.status, 200);
      assert.deepEqual(result.body.changes.map(row => row.envelope), [{ value: {} }, { value: { pr: 42, repo: "" } }]);
      assert.deepEqual(result.body.changes.map(row => row.serverSeq), [1, 2]);
      assertNoReadable(result.text, "historical facet");
      for (const op of ops) assert.equal(r.entity(op.table, op.pk).envelope_json, old);
    };
    await check();
    assert.equal(r.changelog()[0]!.envelope_json, old);
    for (const device of ["mac-1", "phone-1", "mac-2"]) await r.pull(device, 2);
    assert.equal(r.changelog().some(row => row.pk === ops[0]!.pk), false, "the first facet comes from the snapshot");
    await check();
  });

  it("a new build's push, already blank, is stored exactly as today's relay stores it", async () => {
    const r = await relay();
    await r.connect();
    const today = new TodaysRelay();
    const host = new ReleasedHost("mac-1", MAC);
    const blank = releasedSession("s-new", "host-a", {
      prompt: "", title: "Session on another computer", cwd: "", project: "", headline: "", rex_session: "",
      rex_window: null, rex_block: null, attention: { kind: "question", message: "", since_secs: 1_765_100_030 },
      facets: { "vapor.mission": { id: "m-1" }, "lane-notes": {} },
    });
    const explicit = { ...blank, id: "s-explicit", title_pinned: false };
    const ops = [host.write(blank), host.write(explicit)];
    const res = await r.push("mac-1", ops);
    const expected = today.push(ops);
    assert.equal(res.body.accepted, expected.accepted);
    assert.equal(res.body.serverSeq, expected.serverSeq);
    for (const pk of ["s-new", "s-explicit"]) {
      const row = r.entity("core_tasks", pk);
      assert.equal(row.envelope_json, JSON.stringify(today.row("core_tasks", pk).envelope), `${pk} byte-identical`);
      assertStampsAndSequences(row, today.row("core_tasks", pk), pk);
    }
    for (const [i, change] of r.changelog().entries()) {
      assert.equal(change.envelope_json, JSON.stringify(today.changes[i]!.state.envelope));
    }
  });

  it("other tables, plugin rows and session deletes are stored byte-identical to today", async () => {
    const r = await relay();
    await r.connect();
    const today = new TodaysRelay();
    const host = new ReleasedHost("mac-1", MAC);
    const h = (n: number) => stamp(T0 + n * 1000, MAC);
    const plain = (localSeq: number, namespace: SyncOp["namespace"], table: string, pk: string, env: Record<string, unknown>, at: number): SyncOp =>
      ({ localSeq, namespace, table, pk, op: "upsert", hlc: h(at), fence: 1, changedCols: env, envelope: env });
    const readable = { prompt: READABLE.prompt.slice(0, 300), title: READABLE.title, cwd: READABLE.cwd, headline: READABLE.headline };
    const created = host.write(releasedSession("s-del", "host-a"));
    const first = [
      plain(1, "core", "core_record_facets", "f-1", { record_id: "s-del", namespace: "notes", value: readable }, 1),
      plain(2, "core", "core_plugins", "p-1", { id: "p-1", ...readable }, 1),
      plain(3, "plugin:forum", "posts", "post-1", { id: "post-1", body: READABLE.prompt.slice(0, 200), ...readable }, 1),
      plain(4, "plugin:forum", "threads", "thread-1", { id: "thread-1", ...readable }, 1),
      plain(5, "plugin:notes", "items", "n-1", { prompt: READABLE.prompt.slice(0, 100), title: READABLE.title }, 1),
      plain(6, "core", "tasks", "legacy-1", { id: "legacy-1", ...readable }, 1),
      created,
    ];
    const schemaMigrations = [{ namespace: "plugin:notes", table: "items", columns: [{ name: "prompt", type: "TEXT", nullable: true }, { name: "title", type: "TEXT", nullable: true }] }];
    const res = await r.push("mac-1", first, { schemaMigrations });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual([res.body.accepted, res.body.serverSeq], Object.values(today.push(first)));
    const remove: SyncOp = { localSeq: 8, namespace: "core", table: "core_tasks", pk: "s-del", op: "delete", hlc: stamp(T0 + 60_000, MAC), fence: 1, changedCols: {}, envelope: {} };
    const del = await r.push("mac-1", [remove]);
    assert.deepEqual([del.body.accepted, del.body.serverSeq], Object.values(today.push([remove])));

    for (const row of r.entities()) {
      const ref = today.row(row.table_name, row.pk, row.namespace);
      assertStampsAndSequences(row, ref, `${row.namespace}/${row.table_name}/${row.pk}`);
      if (row.table_name !== "core_tasks") assert.equal(row.envelope_json, JSON.stringify(ref.envelope), `${row.table_name} byte-identical`);
    }
    const tombstone = r.entity("core_tasks", "s-del");
    assert.equal(tombstone.deleted, 1);
    assert.equal(tombstone.envelope_json, JSON.stringify(today.row("core_tasks", "s-del").envelope));
    assert.equal(r.changelog().at(-1)!.envelope_json, "{}");
    assert.equal(r.tenant().prepare('SELECT prompt FROM "p:plugin:notes:items" WHERE _pk=?').get("n-1")?.prompt, READABLE.prompt.slice(0, 100));
  });

  it("blanking never creates or raises a stamp and never adds a sequence: a released host's whole history against today's relay", async () => {
    const r = await relay();
    await r.connect();
    const today = new TodaysRelay();
    const mac = new ReleasedHost("mac-1", MAC);
    const phone = new ReleasedHost("phone-1", PHONE, T0 + 100_000);
    const steps: Array<[string, SyncOp[]]> = [];
    let record = releasedSession("s-1", "host-a");
    steps.push(["mac-1", [mac.write(record), mac.write(releasedSession("s-2", "host-a", { title: READABLE.pinnedTitle, title_pinned: true }))]]);
    record = { ...record, state: "working", attention: null, updated_at_secs: 1_765_100_100 };
    const second = mac.write(record);
    steps.push(["mac-1", [second]]);
    steps.push(["mac-1", [second]]); // the acknowledgement was lost: the same push again
    record = { ...record, title: "Refactor the invoice exporter and its tests", headline: "Running the suite" };
    steps.push(["mac-1", [mac.write(record)]]);
    record = { ...record, prompt: `${READABLE.prompt} Also update the changelog.`, rex_window: "@5" };
    steps.push(["mac-1", [mac.write(record, 2)]]);
    for (const [device, ops] of steps) {
      const res = await r.push(device, ops);
      const expected = today.push(ops);
      assert.equal(res.status, 200, res.text);
      assert.equal(res.body.accepted, expected.accepted, `accepted after ${ops.map((o) => o.localSeq)}`);
      assert.equal(res.body.serverSeq, expected.serverSeq);
    }
    // A phone that pulled the blank record archives it with a whole-record write of its copy.
    const pulled = await r.pull("phone-1");
    const latest = pulled.body.changes.filter((c) => c.pk === "s-1").at(-1)!;
    const { _col_hlcs: _ignored, ...copy } = latest.envelope as Session;
    phone.records.set("s-1", { record: copy, stamps: { ...latest.colHlcs } });
    const archive = phone.write({ ...copy, state: "archived" }, 2);
    const archived = await r.push("phone-1", [archive]);
    assert.deepEqual([archived.body.accepted, archived.body.serverSeq], Object.values(today.push([archive])));

    for (const row of r.entities()) assertStampsAndSequences(row, today.row(row.table_name, row.pk), row.pk);
    const changelog = r.changelog();
    assert.equal(changelog.length, today.changes.length);
    for (const [i, change] of changelog.entries()) {
      const ref = today.changes[i]!;
      assert.deepEqual([change.server_seq, change.pk, change.op, change.hlc, change.fence, JSON.parse(change.col_hlcs_json)],
        [ref.serverSeq, ref.pk, ref.op, ref.state.hlc, ref.state.fence, ref.state.colHlcs]);
    }
    const stored = JSON.parse(r.entity("core_tasks", "s-1").envelope_json) as Session;
    assert.equal(stored["state"], "archived");
    assert.equal(stored["prompt"], "");
    assertNoReadable(r.dump(), "the tenant database");
  });

  // spec[verify sync.compat.released-apps+2]
  it("accepts a full 8 KiB legacy row after its short title becomes the sync title", async () => {
    const r = await relay();
    const host = new ReleasedHost("mac-1", MAC);
    const base = { ...blankSessionEnvelope(releasedSession("s-limit", "host-a")), title: "A", title_pinned: true };
    const prompt = "p".repeat(8192 - new TextEncoder().encode(JSON.stringify(base)).length);
    const row = { ...base, prompt };
    const first = host.write(row);
    const size = (op: SyncOp) => new TextEncoder().encode(JSON.stringify(mergeEntityEnvelope(null, op).state.envelope)).length;
    assert.equal(size(first), 8192);
    assert.equal((await r.push("mac-1", [first])).status, 200);
    const retry = { ...first, localSeq: 2 };
    const repeated = await r.push("mac-1", [retry]);
    assert.deepEqual([repeated.status, repeated.body.accepted, repeated.body.serverSeq], [200, 0, 1]);
    const update = { ...host.write(row), localSeq: 3 };
    const fresh = await r.push("mac-1", [update]);
    assert.deepEqual([fresh.status, fresh.body.accepted, fresh.body.serverSeq], [200, 1, 2]);
    const tooLong = { ...update, localSeq: 4, changedCols: { ...update.changedCols, prompt: prompt + "x" } };
    assert.equal(size(tooLong), 8193);
    assert.equal((await r.push("mac-1", [tooLong])).status, 413);
    assert.equal(r.changelog().length, 2);
    assert.ok(!r.dump().includes(prompt));
  });

  it("identifies the oversized operation without returning the session text", async () => {
    const r = await relay();
    const host = new ReleasedHost("mac-1", MAC);
    const big = host.write(releasedSession("s-big", "host-a", { prompt: "p".repeat(9000) }));
    const res = await r.push("mac-1", [big]);
    assert.equal(res.status, 413);
    assert.deepEqual(res.body, { ok: false, error: { code: "USE_BLOB_STORAGE", localSeq: big.localSeq } });
    // The refusal is decided on what the client sent, before any field is blanked.
    const edge = host.write(releasedSession("s-edge", "host-a", { prompt: "p".repeat(7900) }));
    const len = new TextEncoder().encode(JSON.stringify(mergeEntityEnvelope(null, edge).state.envelope)).length;
    assert.ok(len > 8192 && JSON.stringify(blankSessionEnvelope(mergeEntityEnvelope(null, edge).state.envelope)).length < 8192);
    const edgeRes = await r.push("mac-1", [edge]);
    assert.equal(edgeRes.status, 413);
  });

  it("a released host keeps its own prompt after pulling back its blanked change and after catch-up", async () => {
    const r = await relay();
    await r.connect();
    const host = new ReleasedHost("mac-1", MAC);
    const original = releasedSession("s-own", "host-a");
    await r.push("mac-1", [host.write(original)]);
    const before = JSON.stringify(host.records.get("s-own")!.record);
    // Pull back its own change.
    for (const change of (await r.pull("mac-1")).body.changes) host.apply(change.pk, change.envelope, change.colHlcs);
    assert.equal(JSON.stringify(host.records.get("s-own")!.record), before);
    // Catch-up from the stored rows.
    const row = r.entity("core_tasks", "s-own");
    host.apply("s-own", JSON.parse(row.envelope_json), JSON.parse(row.col_hlcs_json));
    assert.equal(JSON.stringify(host.records.get("s-own")!.record), before);
    // Every blanked field carries exactly the host's own stamp, never a later one.
    const stamps = JSON.parse(row.col_hlcs_json) as Record<string, string>;
    for (const key of ["prompt", "title", "cwd", "project", "headline", "rex_session", "rex_window", "rex_block", "attention"]) {
      assert.equal(stamps[key], host.records.get("s-own")!.stamps[key], key);
    }
  });

  it("on an equal stamp a readable value does not replace the stored blank, and the answer is today's", async () => {
    const r = await relay();
    const { phoneEvents } = await r.connect();
    const today = new TodaysRelay();
    const host = new ReleasedHost("mac-1", MAC);
    const first = host.write(releasedSession("s-eq", "host-a"));
    await r.push("mac-1", [first]);
    today.push([first]);
    const storedBefore = r.entity("core_tasks", "s-eq");
    const deltasBefore = phoneEvents().filter((e) => e["type"] === "sync_delta").length;
    // The same record again, every field at its stored stamp with its readable value.
    const again = await r.push("mac-1", [{ ...first, localSeq: 2 }]);
    assert.deepEqual([again.body.accepted, again.body.serverSeq], Object.values(today.push([{ ...first, localSeq: 2 }])));
    assert.equal(again.body.accepted, 0);
    assert.deepEqual(r.entity("core_tasks", "s-eq"), storedBefore);
    assert.equal(r.changelog().length, 1);
    assert.equal(phoneEvents().filter((e) => e["type"] === "sync_delta").length, deltasBefore);
    // A readable value under a changedCols entry at the stored stamp: still blank, still not applied.
    const tie = await r.push("mac-1", [{ ...first, localSeq: 3, changedCols: { prompt: "zzz readable at the same stamp" },
      envelope: { ...first.envelope, prompt: "zzz readable at the same stamp" } }]);
    assert.equal(tie.body.accepted, 0);
    assert.equal(r.entity("core_tasks", "s-eq").envelope_json, storedBefore.envelope_json);
  });


  it("an automatic title that starts with \"Session on \" is stored as the constant too", async () => {
    const r = await relay();
    const host = new ReleasedHost("mac-1", MAC);
    await r.push("mac-1", [host.write(releasedSession("s-prefix", "host-a", { title: "Session on payroll export for a client" }))]);
    assert.equal((JSON.parse(r.entity("core_tasks", "s-prefix").envelope_json) as Session)["title"], "Session on another computer");
    assert.equal(r.dump().includes("payroll export"), false);
  });

  it("a lost-acknowledgement resend is answered as today's relay answers it, whether or not the host connected in between", async () => {
    const r = await relay();
    const today = new TodaysRelay();
    const host = new ReleasedHost("mac-1", MAC);
    const first = [
      host.write(releasedSession("s-resend", "host-a", { title: "Zed: tidy the exporter" })),
      host.write(releasedSession("s-retry-pin", "host-a", { title: READABLE.pinnedTitle, title_pinned: true })),
    ];
    const a = await r.push("mac-1", first);
    assert.deepEqual([a.body.accepted, a.body.serverSeq], Object.values(today.push(first)));
    await r.connect();
    const retry = first.map(op => ({ ...op, localSeq: op.localSeq + first.length }));
    const again = await r.push("mac-1", retry);
    assert.deepEqual([again.body.accepted, again.body.serverSeq], Object.values(today.push(retry)));
    assert.equal(r.changelog().length, first.length);
    assertNoReadable(r.dump(), "a retry from an older client");
  });

  it("neither an older nor a newer title pin can restore a readable title", async () => {
    const r = await relay();
    const h = (n: number) => stamp(T0 + n * 1000, MAC);
    const base = { id: "s-pin", prompt: "", cwd: "", project: "", headline: "", rex_session: "", rex_window: null, rex_block: null,
      state: "working", host_id: "host-a" };
    const op = (localSeq: number, env: Session, stamps: Record<string, string>, hlc: string): SyncOp => ({
      localSeq, namespace: "core", table: "core_tasks", pk: String(env["id"]), op: "upsert", hlc, fence: 1,
      changedCols: Object.fromEntries(Object.keys(stamps).map((k) => [k, env[k]])), envelope: { ...env, _col_hlcs: stamps } });
    // The first write has a newer pin, the second a newer title.
    const pinnedEnv = { ...base, title: "Typed by the person", title_pinned: true };
    await r.push("mac-1", [op(1, pinnedEnv, Object.fromEntries(Object.keys(pinnedEnv).map((k) => [k, h(2)])), h(2))]);
    await r.push("mac-1", [op(2, { ...base, title: "Renamed by the person", title_pinned: false }, { title_pinned: h(1), title: h(3) }, h(3))]);
    const kept = JSON.parse(r.entity("core_tasks", "s-pin").envelope_json) as Session;
    assert.deepEqual([kept["title_pinned"], kept["title"]], [false, "Session on another computer"]);
    // Stored unpinned at h2; a push says pinned at an older stamp, with a newer title: the title is neutral.
    const freeEnv = { ...base, id: "s-free", title: "Session on another computer", title_pinned: false };
    await r.push("mac-1", [op(3, freeEnv, Object.fromEntries(Object.keys(freeEnv).map((k) => [k, h(2)])), h(2))]);
    await r.push("mac-1", [op(4, { ...freeEnv, title: "Readable automatic title", title_pinned: true }, { title_pinned: h(1), title: h(3) }, h(3))]);
    const neutral = JSON.parse(r.entity("core_tasks", "s-free").envelope_json) as Session;
    assert.deepEqual([neutral["title_pinned"], neutral["title"]], [false, "Session on another computer"]);
  });

  it("a delete that leaves the row live stores its fields blank", async () => {
    const r = await relay();
    const host = new ReleasedHost("mac-1", MAC);
    await r.push("mac-1", [host.write(releasedSession("s-live", "host-a"))]);
    // A row stored readable before this change.
    r.tenant().prepare("UPDATE _vapor_entities SET envelope_json=? WHERE pk=?").run(
      JSON.stringify(Object.fromEntries(Object.entries(releasedSession("s-live", "host-a")))), "s-live");
    const before = r.entity("core_tasks", "s-live");
    const stale: SyncOp = { localSeq: 2, namespace: "core", table: "core_tasks", pk: "s-live", op: "delete",
      hlc: stamp(T0 + 500, PHONE), fence: 1, changedCols: {}, envelope: {} };
    const expected = mergeEntityEnvelope({ hlc: before.hlc, fence: before.fence, deleted: false,
      colHlcs: JSON.parse(before.col_hlcs_json), envelope: JSON.parse(before.envelope_json) }, stale).state;
    assert.equal(expected.deleted, false);
    const res = await r.push("phone-1", [stale]);
    assert.equal(res.body.accepted, 1);
    const live = r.entity("core_tasks", "s-live");
    assert.deepEqual(JSON.parse(live.envelope_json), blankSessionEnvelope(expected.envelope));
    assert.deepEqual([live.hlc, JSON.parse(live.col_hlcs_json), live.deleted], [expected.hlc, expected.colHlcs, 0]);
    assertNoReadable(live.envelope_json + r.changelog().at(-1)!.envelope_json, "the live row after a delete");
  });

  it("a push whose prompt is a blob reference is stored blank and changes nothing in the blob queue or object storage", async () => {
    const r = await relay();
    await r.connect();
    const host = new ReleasedHost("mac-1", MAC);
    const bytes = new TextEncoder().encode(JSON.stringify(`Long prompt ${"with many words ".repeat(700)}`));
    const sha = await r.putBlob("mac-1", bytes);
    const blobTables = () => ["_vapor_blob_refs", "_vapor_blob_cleanup", "_vapor_blobs_meta"]
      .map((t) => JSON.stringify(r.tenant().prepare(`SELECT * FROM ${t} ORDER BY 1`).all()));
    const ledgerR2 = () => (JSON.parse((r.tenant().prepare("SELECT state FROM _vapor_ledger").get() as { state: string }).state) as { r2Bytes: number }).r2Bytes;
    const tablesBefore = blobTables();
    const r2Before = ledgerR2();
    const ref = { _vapor_blob: { sha256: sha, bytes: bytes.byteLength, mime: "application/json" } };
    const res = await r.push("mac-1", [host.write(releasedSession("s-blob", "host-a", { prompt: ref, title: ref, title_pinned: true }))]);
    assert.equal(res.status, 200, res.text);
    assert.equal(JSON.parse(r.entity("core_tasks", "s-blob").envelope_json)["prompt"], "");
    assert.equal(JSON.parse(r.entity("core_tasks", "s-blob").envelope_json)["title"], "Session on another computer");
    assert.deepEqual(blobTables(), tablesBefore, "no reference, queue or cleanup row is written");
    for (const device of ["phone-1", "mac-2", "mac-1"]) assert.equal((await r.pull(device, res.body.serverSeq)).status, 200);
    assert.deepEqual(blobTables(), tablesBefore, "acknowledged pulls queue and delete nothing");
    assert.equal(await r.getBlob("phone-1", sha), 200, "the uploaded object is not deleted");
    assert.equal(ledgerR2(), r2Before);
  });

  it("a blob another device uploaded for a non-session row survives a session push with the same digest, and its row can be pulled with its blob", async () => {
    const r = await relay();
    await r.connect();
    const host = new ReleasedHost("mac-1", MAC);
    const shared = new TextEncoder().encode(JSON.stringify(`Shared text ${"copied into a note ".repeat(600)}`));
    const sha = await r.putBlob("mac-2", shared); // device B uploads; its push has not arrived
    const ref = { _vapor_blob: { sha256: sha, bytes: shared.byteLength, mime: "application/json" } };
    await r.putBlob("mac-1", shared);
    const session = host.write(releasedSession("s-race", "host-a", { prompt: ref }));
    assert.equal((await r.push("mac-1", [session])).status, 200);
    assert.equal((await r.pull("phone-1")).status, 200);
    const note: SyncOp = { localSeq: 1, namespace: "core", table: "core_plugins", pk: "p-note", op: "upsert",
      hlc: stamp(T0 + 5000, "00000000000000b2"), fence: 1, changedCols: { body: ref }, envelope: { body: ref } };
    const res = await r.push("mac-2", [note]);
    assert.equal(res.body.accepted, 1);
    const pulled = await r.pull("phone-1", 1);
    assert.deepEqual(pulled.body.changes.find((c) => c.pk === "p-note")?.envelope["body"], ref);
    assert.equal(await r.getBlob("phone-1", sha), 200, "the blob the stored row references is there");
  });

  it("a digest a stored plugin row references survives a later session push that blanks it", async () => {
    const r = await relay();
    await r.connect();
    const host = new ReleasedHost("mac-1", MAC);
    const shared = new TextEncoder().encode(JSON.stringify(`Shared text ${"copied into a note ".repeat(600)}`));
    const sha = await r.putBlob("mac-1", shared);
    const ref = { _vapor_blob: { sha256: sha, bytes: shared.byteLength, mime: "application/json" } };
    const note: SyncOp = { localSeq: 1, namespace: "core", table: "core_plugins", pk: "p-note", op: "upsert",
      hlc: stamp(T0 + 500, MAC), fence: 1, changedCols: { body: ref }, envelope: { body: ref } };
    assert.equal((await r.push("mac-1", [note])).body.accepted, 1);
    const session = host.write(releasedSession("s-shared", "host-a", { prompt: ref }));
    assert.equal((await r.push("mac-1", [session])).status, 200);
    await r.pull("phone-1");
    await r.pull("mac-2");
    assert.equal(await r.getBlob("phone-1", sha), 200);
  });

  it("session facet rows are stored by the allow-list, an account facet row as sent, and a resend is a no-op", async () => {
    const r = await relay();
    const { phoneEvents } = await r.connect();
    const today = new TodaysRelay();
    const facetRow = (localSeq: number, kind: string, id: string, ns: string, value: unknown, at: number): SyncOp => ({
      localSeq, namespace: "core", table: "core_record_facets", pk: JSON.stringify([kind, id, ns]), op: "upsert",
      hlc: stamp(T0 + at, MAC), fence: 0, changedCols: { value }, envelope: { value } });
    const landing = { repo: "acme/ledger-app", pr: 42, url: "https://example.test/acme/ledger-app/pull/42", phase: "checking",
      checks_passed: 3, checks_total: 5, detail: READABLE.headline };
    const icon_sha256 = await r.putBlob("mac-1", new Uint8Array([137, 80, 78, 71]), "image/png");
    const art = { icon_sha256, fallback_glyph: "\u{f06a9}", accent_hex: "#e85d2a" };
    const ops = [
      facetRow(1, "session", "s-1", "vapor.landing", landing, 1000),
      facetRow(2, "session", "s-1", "lane-notes", { text: READABLE.pluginNote }, 1000),
      facetRow(3, "session", "s-1", "session-art", art, 1000),
      facetRow(4, "session", "s-1", "__proto__", { text: READABLE.pluginNote }, 1000),
      facetRow(5, "account", "work", "lane-notes", { text: READABLE.pluginNote }, 1000),
    ];
    const res = await r.push("mac-1", ops);
    assert.equal(res.status, 200, res.text);
    assert.deepEqual([res.body.accepted, res.body.serverSeq], Object.values(today.push(ops)));
    const stored = (ns: string, kind = "session", id = "s-1") => r.entity("core_record_facets", JSON.stringify([kind, id, ns]));
    assert.deepEqual(JSON.parse(stored("vapor.landing").envelope_json), { value: { ...landing, repo: "", url: "", detail: "" } });
    assert.equal(stored("lane-notes").envelope_json, '{"value":{}}');
    assert.equal(stored("__proto__").envelope_json, '{"value":{}}');
    assert.equal(stored("session-art").envelope_json, JSON.stringify(today.row("core_record_facets", ops[2]!.pk).envelope));
    assert.equal(stored("lane-notes", "account", "work").envelope_json, JSON.stringify(today.row("core_record_facets", ops[4]!.pk).envelope),
      "an account facet row is stored as sent");
    for (const op of ops) assertStampsAndSequences(r.entity("core_record_facets", op.pk), today.row("core_record_facets", op.pk), op.pk);
    const sessionText = r.changelog().filter((c) => c.pk.startsWith('["session"')).map((c) => c.envelope_json).join("\n");
    assertNoReadable(sessionText, "the session facet changelog");
    assert.equal(sessionText.includes("acme/ledger-app"), false);
    const delta = JSON.stringify(phoneEvents().filter((e) => e["type"] === "sync_delta"));
    assert.equal(delta.includes("acme/ledger-app"), false);
    const pulled = await r.pull("phone-1");
    assert.equal(pulled.text.includes("acme/ledger-app"), false);
    // The same rows again at the same stamps: nothing is written, as today's relay answers.
    const deltasBefore = phoneEvents().filter((e) => e["type"] === "sync_delta").length;
    const again = ops.map((op, i) => ({ ...op, localSeq: 10 + i }));
    const second = await r.push("mac-1", again);
    assert.deepEqual([second.body.accepted, second.body.serverSeq], Object.values(today.push(again)));
    assert.equal(second.body.accepted, 0);
    assert.equal(r.changelog().length, ops.length);
    assert.equal(phoneEvents().filter((e) => e["type"] === "sync_delta").length, deltasBefore);
  });

  it("the facets bag of a session record is stored by the allow-list", async () => {
    const r = await relay();
    const host = new ReleasedHost("mac-1", MAC);
    const facets = {
      "vapor.native_session": { id: "0f8fad5b-d9cb-469f-a165-70867728950e", account_id: "work" },
      "vapor.landing": { repo: "acme/ledger-app", pr: 42, url: "https://example.test/pull/42", phase: "merging", checks_passed: 5, checks_total: 5 },
      "vapor.future": { note: READABLE.pluginNote },
      "lane-notes": { text: READABLE.pluginNote },
    };
    await r.push("mac-1", [host.write(releasedSession("s-bag", "host-a", { facets }))]);
    const stored = (JSON.parse(r.entity("core_tasks", "s-bag").envelope_json) as Session)["facets"];
    assert.equal(JSON.stringify(stored), JSON.stringify({
      "vapor.native_session": facets["vapor.native_session"],
      "vapor.landing": { ...facets["vapor.landing"], repo: "", url: "" },
      "vapor.future": {},
      "lane-notes": {},
    }));
    assertNoReadable(r.dump(), "the tenant database");
  });

  it("a facets bag carried as an upload reference is stored as an empty bag; the upload stays", async () => {
    const r = await relay();
    const host = new ReleasedHost("mac-1", MAC);
    const bag = new TextEncoder().encode(JSON.stringify({ "lane-notes": { text: "x".repeat(9000) } }));
    const sha = await r.putBlob("mac-1", bag);
    const ref = { _vapor_blob: { sha256: sha, bytes: bag.byteLength, mime: "application/json" } };
    const res = await r.push("mac-1", [host.write(releasedSession("s-bigbag", "host-a", { facets: ref }))]);
    assert.equal(res.status, 200, res.text);
    const stored = (JSON.parse(r.entity("core_tasks", "s-bigbag").envelope_json) as Session)["facets"];
    assert.notDeepEqual(stored, { _vapor_blob: {} }, `stored facets: ${JSON.stringify(stored)}`);
    assert.deepEqual(stored, {});
    assert.equal((await r.pull("phone-1")).text.includes('"_vapor_blob":{}'), false);
    assert.equal(await r.getBlob("mac-1", sha), 200, "the upload is not deleted");
  });

  it("a facets bag at the 8 KiB boundary: inline it gets today's answer, one byte over as an upload it is stored empty", async () => {
    const r = await relay();
    const today = new TodaysRelay();
    const host = new ReleasedHost("mac-1", MAC);
    const base = releasedSession("s-edge", "host-a", { facets: { "lane-notes": { text: "" } } });
    const envelopeBytes = (session: Session) => new TextEncoder().encode(JSON.stringify(host.write(session).envelope)).length;
    const pad = 8192 - envelopeBytes(base);
    assert.ok(pad > 0);
    const atEdge = releasedSession("s-edge", "host-a", { facets: { "lane-notes": { text: "x".repeat(pad) } } });
    const op = new ReleasedHost("mac-1", MAC).write(atEdge);
    assert.equal(new TextEncoder().encode(JSON.stringify(op.envelope)).length, 8192);
    const inline = await r.push("mac-1", [op]);
    assert.equal(inline.status, 200, inline.text);
    assert.deepEqual([inline.body.accepted, inline.body.serverSeq], Object.values(today.push([op])));
    assert.deepEqual((JSON.parse(r.entity("core_tasks", "s-edge").envelope_json) as Session)["facets"], { "lane-notes": {} });
    const over = new TextEncoder().encode(JSON.stringify({ "lane-notes": { text: "x".repeat(pad + 1) } }));
    const sha = await r.putBlob("mac-1", over);
    const ref = { _vapor_blob: { sha256: sha, bytes: over.byteLength, mime: "application/json" } };
    const second = await r.push("mac-1", [host.write({ ...atEdge, facets: ref, state: "working" })]);
    assert.equal(second.status, 200, second.text);
    assert.deepEqual((JSON.parse(r.entity("core_tasks", "s-edge").envelope_json) as Session)["facets"], {});
  });

  it("a facet row whose value is an upload reference: landing, session art and unlisted are stored as {}, a pass-whole one as sent", async () => {
    const r = await relay();
    const big = new TextEncoder().encode(JSON.stringify({ repo: "acme/ledger-app", detail: "x".repeat(9000) }));
    const sha = await r.putBlob("mac-1", big);
    const ref = { _vapor_blob: { sha256: sha, bytes: big.byteLength, mime: "application/json" } };
    const row = (localSeq: number, ns: string): SyncOp => ({ localSeq, namespace: "core", table: "core_record_facets",
      pk: JSON.stringify(["session", "s-1", ns]), op: "upsert", hlc: stamp(T0 + 1000, MAC), fence: 0, changedCols: { value: ref }, envelope: { value: ref } });
    const res = await r.push("mac-1", [row(1, "vapor.landing"), row(2, "lane-notes"), row(3, "session-art"), row(4, "vapor.mission")]);
    assert.equal(res.status, 200, res.text);
    const value = (ns: string) => JSON.parse(r.entity("core_record_facets", JSON.stringify(["session", "s-1", ns])).envelope_json)["value"];
    assert.deepEqual(value("vapor.landing"), {});
    assert.deepEqual(value("lane-notes"), {});
    assert.deepEqual(value("session-art"), {});
    assert.deepEqual(value("vapor.mission"), ref);
  });

  it("key spellings: malformed keys never throw or reject the batch, non-canonical session keys are blanked, other kinds untouched", async () => {
    const r = await relay();
    const row = (localSeq: number, pk: string): SyncOp => ({ localSeq, namespace: "core", table: "core_record_facets", pk, op: "upsert",
      hlc: stamp(T0 + 1000, MAC), fence: 0, changedCols: { value: { text: READABLE.pluginNote } }, envelope: { value: { text: READABLE.pluginNote } } });
    const pks = ['not json', '{"a":1}', '["session","s-1"]', '["session","s-1",7]', '["session","s-1",["x"]]', '["Session","s-1","lane-notes"]',
      '["session", "s-1", "lane-notes"]', '["\\u0073ession","s-2","lane-notes"]', '["session","s-3","constructor"]', '["session","s-4","vapor.mission "]',
      '["session","s-5","VAPOR.MISSION"]', '["session","s-6","vapor.landing.x"]', '['.repeat(250) + ']'.repeat(250)];
    const res = await r.push("mac-1", pks.map((pk, i) => row(i + 1, pk)));
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.accepted, pks.length);
    const value = (pk: string) => JSON.parse(r.entity("core_record_facets", pk).envelope_json)["value"];
    for (const pk of pks.slice(0, 6).concat([pks[12]!])) assert.deepEqual(value(pk), { text: READABLE.pluginNote }, pk);
    for (const pk of pks.slice(6, 12)) assert.deepEqual(value(pk), {}, pk);
    assert.equal(({} as Record<string, unknown>)["text"], undefined);
  });

  it("a session record stored readable before this change is blanked, facets included, when it is next written", async () => {
    const r = await relay();
    const host = new ReleasedHost("mac-1", MAC);
    await r.push("mac-1", [host.write(releasedSession("s-old", "host-a"))]);
    const readable = { ...JSON.parse(r.entity("core_tasks", "s-old").envelope_json), prompt: READABLE.prompt, facets: { "lane-notes": { text: READABLE.pluginNote } } };
    r.tenant().prepare("UPDATE _vapor_entities SET envelope_json=? WHERE pk='s-old'").run(JSON.stringify(readable));
    await r.push("mac-1", [host.write({ ...releasedSession("s-old", "host-a"), state: "working" })]);
    const stored = JSON.parse(r.entity("core_tasks", "s-old").envelope_json);
    assert.equal(stored.prompt, "");
    assert.deepEqual(stored.facets, { "lane-notes": {} });
    assert.equal(r.changelog().at(-1)!.envelope_json.includes(READABLE.pluginNote), false);
    assert.equal((await r.pull("phone-1")).text.includes(READABLE.pluginNote), false);
  });

  it("landing and session art keep only their typed fields in both carriers; a resend is a no-op; released decoders still read them", async () => {
    const r = await relay();
    const today = new TodaysRelay();
    const host = new ReleasedHost("mac-1", MAC);
    const landing = { repo: "acme/ledger-app", pr: 42, url: "https://example.test/pull/42", phase: "merging", checks_passed: 5, checks_total: 5,
      detail: READABLE.headline, merge: true, extra: READABLE.pluginNote, branch: "invoice-rounding" };
    const badLanding = { pr: "READABLE-pr", phase: "READABLE phase", checks_passed: 2.5, merge: "yes", note: READABLE.pluginNote };
    const icon_sha256 = await r.putBlob("mac-1", new Uint8Array([137, 80, 78, 71]), "image/png");
    const art = { icon_sha256, fallback_glyph: "\u{f06a9}", accent_hex: "#e85d2a", note: READABLE.pluginNote, glyph: "leaf" };
    const keptLanding = { repo: "", pr: 42, url: "", phase: "merging", checks_passed: 5, checks_total: 5, detail: "", merge: true };
    const keptArt = { icon_sha256, fallback_glyph: "\u{f06a9}", accent_hex: "#e85d2a" };
    const recordOp = host.write(releasedSession("s-typed", "host-a", { facets: { "vapor.landing": landing, "session-art": art } }));
    await r.push("mac-1", [recordOp]);
    today.push([recordOp]);
    const bag = (JSON.parse(r.entity("core_tasks", "s-typed").envelope_json) as Session)["facets"] as Record<string, unknown>;
    assert.equal(JSON.stringify(bag), JSON.stringify({ "vapor.landing": keptLanding, "session-art": keptArt }));
    const facetRow = (localSeq: number, ns: string, value: unknown): SyncOp => ({ localSeq, namespace: "core", table: "core_record_facets",
      pk: JSON.stringify(["session", "s-typed", ns]), op: "upsert", hlc: stamp(T0 + 2000, MAC), fence: 0, changedCols: { value }, envelope: { value } });
    const ops = [facetRow(1, "vapor.landing", landing), facetRow(2, "session-art", art), facetRow(3, "vapor.landing", badLanding)];
    const first = await r.push("mac-2", ops.slice(0, 2));
    assert.deepEqual([first.body.accepted, first.body.serverSeq], Object.values(today.push(ops.slice(0, 2))));
    const value = (ns: string) => JSON.parse(r.entity("core_record_facets", JSON.stringify(["session", "s-typed", ns])).envelope_json)["value"];
    assert.equal(JSON.stringify(value("vapor.landing")), JSON.stringify(keptLanding));
    assert.equal(JSON.stringify(value("session-art")), JSON.stringify(keptArt));
    // The same rows again at the same stamps write nothing.
    const changes = r.changelog().length;
    const again = await r.push("mac-2", ops.slice(0, 2).map((op, i) => ({ ...op, localSeq: 10 + i })));
    assert.equal(again.body.accepted, 0);
    assert.equal(r.changelog().length, changes);
    // A landing whose every kept field has the wrong type keeps nothing.
    await r.push("mac-2", [{ ...ops[2]!, hlc: stamp(T0 + 3000, MAC) }]);
    assert.deepEqual(value("vapor.landing"), {});
    const text = r.dump();
    assertNoReadable(text, "the tenant database");
    for (const word of ["acme/ledger-app", "invoice-rounding", "READABLE", "leaf"]) assert.equal(text.includes(word), false, word);
    // What a released app reads: a stored landing is a TaskLanding when its required fields came typed, and no stored value is
    // an object whose only key is `_vapor_blob` (a released client refuses any such object that is not a valid reference).
    const taskLanding = (v: Record<string, unknown>) => typeof v["repo"] === "string" && typeof v["url"] === "string" && Number.isInteger(v["pr"])
      && typeof v["phase"] === "string" && Number.isInteger(v["checks_passed"]) && Number.isInteger(v["checks_total"]);
    assert.ok(taskLanding(keptLanding));
    const pulled = await r.pull("phone-1");
    assert.equal(pulled.status, 200);
    for (const change of pulled.body.changes) assert.equal(JSON.stringify(change.envelope).includes('"_vapor_blob":{}'), false);
  });
});
