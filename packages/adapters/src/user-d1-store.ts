// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {
  HlcStamp,
  PluginTableSpec,
  SyncChange,
  SyncNamespace,
  SyncOpKind,
  UserD1DatabasePort,
  UserD1PreparedStatementPort,
} from "@vaportown/contracts";
import { BLOB_LIFECYCLE_SCHEMA, blobPublication, createBlobLifecycle, type BlobBinding } from "./blob-lifecycle.js";
import { TenantStateUnavailable } from "./tenant-state.js";
export { TenantStateUnavailable } from "./tenant-state.js";
export { BLOB_HOLD_MS, BLOB_REPLAY_MS, type StoredBlobMetaRow } from "./blob-lifecycle.js";
import { SYNC_NAMESPACE_BURST, isValidSyncNamespace, wireFieldClocks } from "@vaportown/contracts";
import { chunkRowsForD1, type D1DatabaseLike } from "@vaportown/db";

export interface UserSyncQuotaRow {
  readonly headSeq: number;
  readonly r2Bytes: number;
  readonly monthlyWriteOps: number;
  readonly d1DatabaseId: string | null;
  readonly watermarkSeq: number;
  readonly buckets?: Record<string, { tokens: number; lastRefillMs: number }>;
  readonly d1Bytes: number;
  readonly accountId: string;
  readonly monthlyBlobPuts: number;
  readonly quotaPeriodYm: string;
  readonly updatedAtMs: number;
}

const counter = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
type LedgerRead = { state: string | null; last_change: number; last_entity: number; occupied: number };

// Both maxima are indexed. A missing row is a fresh tenant only if no state
// was left behind. Do not turn an interrupted restore into a fresh account.
const ledgerColumns = `l.state,
  COALESCE((SELECT MAX(server_seq) FROM _vapor_changelog),0) AS last_change,
  COALESCE((SELECT MAX(updated_seq) FROM _vapor_entities),0) AS last_entity,
  CASE WHEN l.state IS NULL THEN (
    EXISTS(SELECT 1 FROM _vapor_blobs_meta) OR EXISTS(SELECT 1 FROM _vapor_blob_state) OR
    EXISTS(SELECT 1 FROM _vapor_blob_repairs) OR EXISTS(SELECT 1 FROM _vapor_plugin_schemas) OR
    EXISTS(SELECT 1 FROM _vapor_blob_cleanup) OR EXISTS(SELECT 1 FROM _vapor_blob_refs)
  ) ELSE 0 END AS occupied`;
const ledgerFrom = "FROM (SELECT 1) AS seed LEFT JOIN _vapor_ledger l ON l.id=1";

function decodeLedger(row: LedgerRead | null): UserSyncQuotaRow | null {
  if (!row || row.occupied !== 0 || !counter(row.last_change) || !counter(row.last_entity)) {
    throw new TenantStateUnavailable();
  }
  if (row.state === null && !row.last_change && !row.last_entity) return null;
  let value: unknown;
  try { value = typeof row.state === "string" ? JSON.parse(row.state) : null; }
  catch { throw new TenantStateUnavailable(); }
  if (!object(value) || typeof value.accountId !== "string" || !value.accountId ||
      typeof value.d1DatabaseId !== "string" || !value.d1DatabaseId ||
      !counter(value.headSeq) || value.headSeq !== row.last_change || value.headSeq !== row.last_entity ||
      !counter(value.watermarkSeq) || value.watermarkSeq > value.headSeq ||
      ![value.r2Bytes, value.d1Bytes, value.monthlyWriteOps, value.monthlyBlobPuts, value.updatedAtMs].every(counter) ||
      typeof value.quotaPeriodYm !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value.quotaPeriodYm)) {
    throw new TenantStateUnavailable();
  }
  if (value.buckets !== undefined && (!object(value.buckets) || Object.entries(value.buckets).some(([ns, b]) =>
    !isValidSyncNamespace(ns) || !object(b) || typeof b.tokens !== "number" || !Number.isFinite(b.tokens) ||
    b.tokens < 0 || b.tokens > SYNC_NAMESPACE_BURST || !counter(b.lastRefillMs)))) throw new TenantStateUnavailable();
  return value as unknown as UserSyncQuotaRow;
}

// An index can repeat a large column. Use the same upper bound both during
// projection backfill and on future writes to that table.
export function projectionCopies(spec: PluginTableSpec): number {
  return (spec.indexes ?? []).reduce((n, index) => n + Math.max(...index.columns.map(
    key => index.columns.filter(name => name === key).length)), 1);
}

/** Read a frozen copy without running tenant schema initialization. */
export async function readTenantLedger(db: UserD1DatabasePort): Promise<UserSyncQuotaRow | null> {
  return decodeLedger(await db.prepare(`SELECT ${ledgerColumns} ${ledgerFrom}`).first<LedgerRead>());
}

export function createTenantDirectory(db: D1DatabaseLike) {
  return {
    async lookup(accountId: string): Promise<string | null> {
      const row = await db.prepare("SELECT database_id FROM user_sync_databases WHERE account_id=?")
        .bind(accountId).first<{ database_id: string }>();
      if (row && (typeof row.database_id !== "string" || !row.database_id)) throw new TenantStateUnavailable();
      return row?.database_id ?? null;
    },
    async register(accountId: string, databaseId: string): Promise<void> {
      await db.prepare("INSERT INTO user_sync_databases (account_id,database_id) VALUES (?,?) ON CONFLICT(account_id) DO NOTHING")
        .bind(accountId, databaseId).run();
      if (await this.lookup(accountId) !== databaseId) throw new Error("Tenant database registration mismatch.");
    },
    async swap(accountId: string, prior: string, next: string): Promise<void> {
      await db.prepare("UPDATE user_sync_databases SET database_id=? WHERE account_id=? AND database_id=?")
        .bind(next, accountId, prior).run();
      if (await this.lookup(accountId) !== next) throw new TenantStateUnavailable();
    },
  };
}

export const USER_D1_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS _vapor_ledger (id INTEGER PRIMARY KEY CHECK(id = 1), state TEXT NOT NULL CHECK(json_extract(state, '$.d1Bytes') <= 524288000))`,
  `CREATE TABLE IF NOT EXISTS _vapor_entities (
    namespace TEXT NOT NULL,
    table_name TEXT NOT NULL,
    pk TEXT NOT NULL,
    hlc TEXT NOT NULL,
    fence INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0,
    col_hlcs_json TEXT NOT NULL,
    envelope_json TEXT NOT NULL,
    bytes INTEGER NOT NULL DEFAULT 0,
    updated_seq INTEGER NOT NULL,
    PRIMARY KEY (namespace, table_name, pk)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vapor_entities_seq ON _vapor_entities (updated_seq)`,
  `CREATE TABLE IF NOT EXISTS _vapor_changelog (
    server_seq INTEGER PRIMARY KEY,
    namespace TEXT NOT NULL,
    table_name TEXT NOT NULL,
    pk TEXT NOT NULL,
    op TEXT NOT NULL,
    hlc TEXT NOT NULL,
    fence INTEGER NOT NULL DEFAULT 0,
    col_hlcs_json TEXT NOT NULL,
    envelope_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS _vapor_device_cursors (
    device_id TEXT PRIMARY KEY,
    acked_seq INTEGER NOT NULL DEFAULT 0,
    updated_at_ms INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vapor_device_activity ON _vapor_device_cursors(updated_at_ms)`,
  `CREATE TABLE IF NOT EXISTS _vapor_blobs_meta (
    sha256 TEXT PRIMARY KEY,
    bytes INTEGER NOT NULL,
    mime TEXT NOT NULL,
    generation TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS _vapor_blob_refs (
    sha256 TEXT PRIMARY KEY, refs INTEGER NOT NULL CHECK(refs >= 0),
    changed_ms INTEGER NOT NULL, changed_seq INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vapor_blob_orphans ON _vapor_blob_refs(changed_ms) WHERE refs=0`,
  `CREATE TABLE IF NOT EXISTS _vapor_blob_cleanup (object_key TEXT PRIMARY KEY, bytes INTEGER NOT NULL)`,
  ...BLOB_LIFECYCLE_SCHEMA,
  `CREATE TABLE IF NOT EXISTS _vapor_plugin_schemas (
    namespace TEXT NOT NULL,
    table_name TEXT NOT NULL,
    spec_json TEXT NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    PRIMARY KEY (namespace, table_name)
  )`,
] as const;

export interface StoredEntityRow {
  readonly updatedSeq: number;
  readonly fence: number;
  readonly deleted: boolean;
  readonly envelope: Record<string, unknown>;
  readonly pk: string;
  readonly bytes: number;
  readonly table: string;
  readonly hlc: HlcStamp;
  readonly colHlcs: Record<string, HlcStamp>;
  readonly namespace: SyncNamespace;
}

export function entityKey(namespace: string, table: string, pk: string): string {
  return `${namespace}\0${table}\0${pk}`;
}

export type DeviceCursor = {
  readonly deviceId: string;
  readonly ackedSeq: number;
  readonly updatedAtMs: number;
};

export type PushSelection = {
  readonly keys: readonly Pick<StoredEntityRow, "namespace" | "table" | "pk">[];
  readonly tables: readonly Pick<PluginTableSpec, "namespace" | "table">[];
};

type EntityRead = {
  namespace: SyncNamespace;
  table_name: string;
  pk: string;
  hlc: HlcStamp;
  fence: number;
  deleted: number;
  col_hlcs_json: string;
  envelope_json: string;
  bytes: number;
  updated_seq: number;
};

type SchemaRead = { namespace: string; table_name: string; spec_json: string };

export function createUserD1Store(db: UserD1DatabasePort, schema: "initialize" | "verified" = "initialize") {
  let schemaReady = schema === "verified";

  async function ensureSchema(): Promise<void> {
    if (schemaReady) return;
    await db.batch(USER_D1_SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
    schemaReady = true;
  }

  // A hibernating relay starts with a fresh store on most quiet polls.
  // Keep cold initialization and the context read in the same D1 batch.
  async function batchOnOpen<T>(statements: UserD1PreparedStatementPort[]) {
    const setup = schemaReady ? [] : USER_D1_SCHEMA_STATEMENTS.map(sql => db.prepare(sql));
    const rows = await db.batch<T>([...setup, ...statements]);
    if (rows.length !== setup.length + statements.length || rows.some(row => !row.success)) {
      throw new TenantStateUnavailable();
    }
    schemaReady = true;
    return rows.slice(setup.length);
  }

  async function firstOnOpen<T>(statement: UserD1PreparedStatementPort): Promise<T | null> {
    if (schemaReady) return statement.first<T>();
    const rows = await batchOnOpen<T>([statement]);
    return rows[0]!.results[0] ?? null;
  }

  const saveCursor = (cursor: DeviceCursor) => db.prepare(
    `INSERT INTO _vapor_device_cursors (device_id, acked_seq, updated_at_ms)
     VALUES (?, ?, ?)
     ON CONFLICT(device_id) DO UPDATE SET
       acked_seq = MAX(_vapor_device_cursors.acked_seq, excluded.acked_seq),
       updated_at_ms = MAX(_vapor_device_cursors.updated_at_ms, excluded.updated_at_ms)`,
  ).bind(cursor.deviceId, cursor.ackedSeq, cursor.updatedAtMs);

  const saveLedger = (row: UserSyncQuotaRow) => db.prepare(
    "INSERT INTO _vapor_ledger (id,state) VALUES (1,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state"
  ).bind(JSON.stringify(row));

  return {
    ensureSchema,
    saveLedger,
    ...createBlobLifecycle(db, ensureSchema, saveLedger),
    async physicalSize() {
      await ensureSchema();
      const stats = await db.prepare("SELECT 1").all();
      const bytes = stats.meta.size_after;
      if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes < 0) {
        throw new Error("Tenant D1 storage measurement unavailable.");
      }
      return bytes;
    },
    async loadLedger(): Promise<UserSyncQuotaRow | null> {
      return decodeLedger(await firstOnOpen<LedgerRead>(db.prepare(`SELECT ${ledgerColumns} ${ledgerFrom}`)));
    },

    async loadLedgerWithCursor(deviceId: string) {
      const row = await firstOnOpen<LedgerRead & { acked_seq: number | null; updated_at_ms: number | null }>(
        db.prepare(`SELECT ${ledgerColumns},c.acked_seq,c.updated_at_ms ${ledgerFrom}
        LEFT JOIN _vapor_device_cursors c ON c.device_id=?`)
        .bind(deviceId));
      const ledger = decodeLedger(row);
      if (row && (row.acked_seq !== null || row.updated_at_ms !== null) &&
          (!counter(row.acked_seq) || row.acked_seq > (ledger?.headSeq ?? 0) || !counter(row.updated_at_ms))) {
        throw new TenantStateUnavailable();
      }
      return {
        ledger,
        cursor: row && row.acked_seq !== null && row.updated_at_ms !== null
          ? { ackedSeq: row.acked_seq, updatedAtMs: row.updated_at_ms } : null,
      };
    },

    // One transaction reads the ledger, plugin schemas, and current winners.
    // Each SELECT retains its own D1 parameter limit. The caller serializes
    // pushes and keeps R2 work outside the SQL read and commit transactions.
    async readForWrite(selection?: PushSelection) {
      const statements = [db.prepare(`SELECT ${ledgerColumns} ${ledgerFrom}`)];
      for (const chunk of chunkRowsForD1(selection?.tables ?? [], 2)) {
        const where = chunk.map(() => "(namespace = ? AND table_name = ?)").join(" OR ");
        statements.push(db.prepare(`SELECT namespace, table_name, spec_json FROM _vapor_plugin_schemas WHERE ${where}`)
          .bind(...chunk.flatMap(s => [s.namespace, s.table])));
      }
      for (const chunk of chunkRowsForD1(selection?.keys ?? [], 3)) {
        const where = chunk.map(() => "(namespace = ? AND table_name = ? AND pk = ?)").join(" OR ");
        statements.push(db.prepare(`SELECT namespace, table_name, pk, hlc, fence, deleted, col_hlcs_json,
          envelope_json, bytes, updated_seq FROM _vapor_entities WHERE ${where}`)
          .bind(...chunk.flatMap(k => [k.namespace, k.table, k.pk])));
      }
      const rows = await batchOnOpen<LedgerRead | SchemaRead | EntityRead>(statements);
      const first = rows[0]?.results[0];
      if (!first || !("state" in first)) throw new TenantStateUnavailable();
      const ledger = decodeLedger(first);
      const existingSchemas = new Map<string, PluginTableSpec>();
      const loaded = new Map<string, StoredEntityRow>();
      for (const { results } of rows.slice(1)) {
        for (const r of results) {
          if ("state" in r) throw new TenantStateUnavailable();
          if ("spec_json" in r) {
            existingSchemas.set(`${r.namespace}\0${r.table_name}`, JSON.parse(r.spec_json) as PluginTableSpec);
            continue;
          }
          loaded.set(entityKey(r.namespace, r.table_name, r.pk), {
            namespace: r.namespace,
            table: r.table_name,
            pk: r.pk,
            hlc: r.hlc,
            fence: Number(r.fence),
            deleted: Boolean(r.deleted),
            colHlcs: JSON.parse(r.col_hlcs_json) as Record<string, HlcStamp>,
            envelope: JSON.parse(r.envelope_json) as Record<string, unknown>,
            bytes: Number(r.bytes),
            updatedSeq: Number(r.updated_seq),
          });
        }
      }
      const size = rows.at(-1)?.meta.size_after;
      return { ledger, loaded, existingSchemas, sizeAfter: counter(size) ? size : null };
    },

    async projectionFootprint(spec: PluginTableSpec) {
      // A bounded scan of the source table only. Include the primary key in
      // both the table and its unique index. Never transfer row data to the DO.
      const row = await db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(
        CASE WHEN deleted=0 THEN 2*length(CAST(pk AS BLOB))+length(CAST(envelope_json AS BLOB))+256 ELSE 0 END
      ),0) AS payload FROM (
        SELECT pk,envelope_json,deleted FROM _vapor_entities WHERE namespace=? AND table_name=? LIMIT 500001
      )`).bind(spec.namespace, spec.table).first<{ total: number; payload: number }>();
      if (!row || !Number.isSafeInteger(row.total) || !Number.isSafeInteger(row.payload) ||
          row.total < 0 || row.payload < 0) throw new Error("Tenant projection size unavailable.");
      // Charge each index for a full row. Repeated columns can appear more
      // than once per key. Leave room for b-tree splits and overflow pages.
      return { rows: row.total, reserve: 2 * projectionCopies(spec) * row.payload };
    },

    async commitSyncBatch(opts: {
      readonly ledger: UserSyncQuotaRow;
      readonly blobRefChanges?: Record<string, BlobBinding>;
      readonly entities: readonly StoredEntityRow[];
      readonly changes: readonly SyncChange[];
      readonly schemaMigrations?: readonly PluginTableSpec[];
      readonly existingSchemas?: ReadonlyMap<string, PluginTableSpec>;
      readonly deviceId: string;
      readonly ackedSeq: number;
      readonly nowMs: number;
    }): Promise<void> {
      await ensureSchema();
      const stmts: UserD1PreparedStatementPort[] = [];

      if (opts.schemaMigrations && opts.schemaMigrations.length > 0) {
        for (const spec of opts.schemaMigrations) {
          const physical = `p:${spec.namespace}:${spec.table}`;
          const physTable = `"${physical}"`;
          const prev = opts.existingSchemas?.get(`${spec.namespace}\0${spec.table}`);
          if (!prev) {
            const colsSql = spec.columns
              .map((c) => `"${c.name}" ${c.type}${c.nullable === false ? " NOT NULL" : ""}`)
              .join(", ");
            stmts.push(
              db.prepare(`CREATE TABLE IF NOT EXISTS ${physTable} (_pk TEXT PRIMARY KEY, ${colsSql})`),
            );
          } else {
            const prevNames = new Set(prev.columns.map((c) => c.name));
            for (const c of spec.columns) {
              if (!prevNames.has(c.name)) {
                stmts.push(db.prepare(`ALTER TABLE ${physTable} ADD COLUMN "${c.name}" ${c.type}`));
              }
            }
          }
          for (const idx of spec.indexes ?? []) {
            const uniqueSql = idx.unique ? "UNIQUE " : "";
            stmts.push(
              db.prepare(
                `CREATE ${uniqueSql}INDEX IF NOT EXISTS "${physical}:${idx.name}" ON ${physTable} (${idx.columns.map(col => `"${col}"`).join(", ")})`,
              ),
            );
          }
        }
        // 4 bound parameters per schema row => max 25 rows per statement.
        for (const chunk of chunkRowsForD1(opts.schemaMigrations, 4)) {
          const placeholders = chunk.map(() => "(?, ?, ?, ?)").join(", ");
          const binds: unknown[] = [];
          for (const s of chunk) {
            binds.push(s.namespace, s.table, JSON.stringify(s), opts.nowMs);
          }
          stmts.push(
            db
              .prepare(
                `INSERT INTO _vapor_plugin_schemas (namespace, table_name, spec_json, updated_at_ms)
                 VALUES ${placeholders}
                 ON CONFLICT(namespace, table_name) DO UPDATE SET
                   spec_json = excluded.spec_json,
                   updated_at_ms = excluded.updated_at_ms`,
              )
              .bind(...binds),
          );
        }
      }

      const projections = new Map(opts.existingSchemas);
      for (const schema of opts.schemaMigrations ?? []) {
        projections.set(`${schema.namespace}\0${schema.table}`, schema);
      }
      for (const row of opts.entities) {
        const schema = projections.get(`${row.namespace}\0${row.table}`);
        if (!schema) continue;
        const physical = `"p:${schema.namespace}:${schema.table}"`;
        if (row.deleted) {
          stmts.push(db.prepare(`DELETE FROM ${physical} WHERE _pk=?`).bind(row.pk));
          continue;
        }
        // Project only named columns. The canonical envelope retains future fields.
        const columns = schema.columns.map(c => `"${c.name}"`);
        const values = schema.columns.map(c => `json_extract(encoded, '$.${c.name}')`);
        const updates = columns.map(c => `${c}=excluded.${c}`);
        stmts.push(db.prepare(`INSERT INTO ${physical} (_pk, ${columns.join(",")})
          SELECT ?, ${values.join(",")} FROM (SELECT ? AS encoded) WHERE true ON CONFLICT(_pk) DO UPDATE SET ${updates.join(",")}`)
          .bind(row.pk, JSON.stringify(row.envelope)));
      }

      // 10 bound parameters per entity => max 10 rows (100 params) per D1 statement.
      for (const chunk of chunkRowsForD1(opts.entities, 10)) {
        const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
        const binds: unknown[] = [];
        for (const e of chunk) {
          binds.push(
            e.namespace,
            e.table,
            e.pk,
            e.hlc,
            e.fence,
            e.deleted ? 1 : 0,
            JSON.stringify(e.colHlcs),
            JSON.stringify(e.envelope),
            e.bytes,
            e.updatedSeq,
          );
        }
        stmts.push(
          db
            .prepare(
              `INSERT INTO _vapor_entities (
                namespace, table_name, pk, hlc, fence, deleted,
                col_hlcs_json, envelope_json, bytes, updated_seq
              ) VALUES ${placeholders}
              ON CONFLICT(namespace, table_name, pk) DO UPDATE SET
                hlc = excluded.hlc,
                fence = excluded.fence,
                deleted = excluded.deleted,
                col_hlcs_json = excluded.col_hlcs_json,
                envelope_json = excluded.envelope_json,
                bytes = excluded.bytes,
                updated_seq = excluded.updated_seq`,
            )
            .bind(...binds),
        );
      }

      // Migrating late or extending a schema projects every live canonical row.
      // Constraints and the schema record commit with the projection, or all roll back.
      for (const spec of opts.schemaMigrations ?? []) {
        const physical = `"p:${spec.namespace}:${spec.table}"`;
        const columns = spec.columns.map(c => `"${c.name}"`);
        const values = spec.columns.map(c => `json_extract(envelope_json, '$.${c.name}')`);
        const updates = columns.map(c => `${c}=excluded.${c}`);
        stmts.push(db.prepare(`INSERT INTO ${physical} (_pk, ${columns.join(",")})
          SELECT pk, ${values.join(",")} FROM _vapor_entities WHERE namespace=? AND table_name=? AND deleted=0
          ON CONFLICT(_pk) DO UPDATE SET ${updates.join(",")}`).bind(spec.namespace, spec.table));
      }

      // Each changelog row binds nine parameters.
      for (const chunk of chunkRowsForD1(opts.changes, 9)) {
        const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
        const binds: unknown[] = [];
        for (const c of chunk) {
          binds.push(
            c.serverSeq,
            c.namespace,
            c.table,
            c.pk,
            c.op,
            c.hlc,
            c.fence,
            JSON.stringify(c.colHlcs),
            JSON.stringify(c.envelope),
          );
        }
        stmts.push(
          db
            .prepare(
              `INSERT INTO _vapor_changelog (
                server_seq, namespace, table_name, pk, op, hlc, fence, col_hlcs_json, envelope_json
              ) VALUES ${placeholders}`,
            )
            .bind(...binds),
        );
      }

      if (opts.deviceId) {
        stmts.push(
          db
            .prepare(
              `INSERT INTO _vapor_device_cursors (device_id, acked_seq, updated_at_ms)
               VALUES (?, ?, ?)
               ON CONFLICT(device_id) DO UPDATE SET
                 acked_seq = MAX(_vapor_device_cursors.acked_seq, excluded.acked_seq),
                 updated_at_ms = MAX(_vapor_device_cursors.updated_at_ms, excluded.updated_at_ms)`,
            )
            .bind(opts.deviceId, opts.ackedSeq, opts.nowMs),
        );
      }

      if (opts.blobRefChanges) {
        stmts.push(...blobPublication(db, opts.blobRefChanges, opts.nowMs, opts.ledger.headSeq));
      }
      stmts.push(saveLedger(opts.ledger));
      if (stmts.length > 0) {
        await db.batch(stmts);
      }
    },

    async upsertDeviceCursor(
      deviceId: string,
      ackedSeq: number,
      nowMs: number,
    ): Promise<void> {
      await ensureSchema();
      await saveCursor({ deviceId, ackedSeq, updatedAtMs: nowMs }).run();
    },

    async recordAndListCursors(ack: DeviceCursor | null, activeSinceMs: number, headSeq: number): Promise<DeviceCursor[]> {
      await ensureSchema();
      type Row = { device_id: string; acked_seq: number; updated_at_ms: number };
      const scan = db.prepare("SELECT device_id, acked_seq, updated_at_ms FROM _vapor_device_cursors WHERE updated_at_ms >= ? OR updated_at_ms < 0 LIMIT 257")
        .bind(activeSinceMs);
      const res = ack ? (await db.batch<Row>([saveCursor(ack), scan]))[1]! : await scan.all<Row>();
      if (res.results.some(r => typeof r.device_id !== "string" || !r.device_id ||
          !counter(r.acked_seq) || r.acked_seq > headSeq || !counter(r.updated_at_ms))) {
        throw new TenantStateUnavailable();
      }
      return res.results.map((r) => ({
        deviceId: r.device_id,
        ackedSeq: r.acked_seq,
        updatedAtMs: r.updated_at_ms,
      }));
    },

    async changelogBacklog(watermarkSeq: number, max: number) {
      if (watermarkSeq <= 1) return 0;
      const row = await db.prepare("SELECT count(*) AS n FROM (SELECT 1 FROM _vapor_changelog WHERE server_seq < ? LIMIT ?)")
        .bind(watermarkSeq, max + 1).first<{n: number}>();
      return row?.n ?? 0;
    },

    async gcChangelog(
      watermarkSeq: number,
      maxDeleteRows = 250,
    ): Promise<void> {
      await ensureSchema();
      if (watermarkSeq > 0) {
        await db
          .prepare(
            `DELETE FROM _vapor_changelog
             WHERE server_seq IN (
               SELECT server_seq FROM _vapor_changelog
               WHERE server_seq < ?
               ORDER BY server_seq ASC
               LIMIT ?
             )`,
          )
          .bind(watermarkSeq, maxDeleteRows)
          .run();
      }

    },

    async pullChanges(
      sinceSeq: number,
      limit: number,
      watermarkSeq: number,
      headSeq: number,
    ): Promise<SyncChange[]> {
      await ensureSchema();
      const safeSince = Math.max(0, Math.trunc(sinceSeq));
      const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));

      // When a device fell behind the 30-day GC watermark, synthesize catchup directly
      // from materialized _vapor_entities (including tombstones) ordered by updated_seq.
      if (watermarkSeq > 0 && safeSince < watermarkSeq - 1) {
        const res = await db
          .prepare(
            `SELECT updated_seq, namespace, table_name, pk, deleted, hlc, fence, col_hlcs_json, envelope_json
             FROM _vapor_entities
             WHERE updated_seq > ?
             ORDER BY updated_seq ASC
             LIMIT ?`,
          )
          .bind(safeSince, safeLimit)
          .all<{
            updated_seq: number;
            namespace: string;
            table_name: string;
            pk: string;
            deleted: number;
            hlc: string;
            fence: number;
            col_hlcs_json: string;
            envelope_json: string;
          }>();
        if ((safeSince < headSeq && res.results.length === 0) ||
            res.results.some((r, i) => !counter(r.updated_seq) || r.updated_seq > headSeq ||
              r.updated_seq <= (i ? res.results[i - 1]!.updated_seq : safeSince))) {
          throw new TenantStateUnavailable();
        }
        return res.results.map((r) => ({
          serverSeq: r.updated_seq,
          namespace: r.namespace as SyncNamespace,
          table: r.table_name,
          pk: r.pk,
          op: r.deleted ? "delete" : "upsert",
          hlc: r.hlc,
          fence: Number(r.fence),
          colHlcs: wireFieldClocks(JSON.parse(r.col_hlcs_json) as Record<string,HlcStamp>),
          envelope: r.deleted
            ? {}
            : (JSON.parse(r.envelope_json) as Record<string, unknown>),
        }));
      }

      const res = await db
        .prepare(
          `SELECT server_seq, namespace, table_name, pk, op, hlc, fence, col_hlcs_json, envelope_json
           FROM _vapor_changelog
           WHERE server_seq > ?
           ORDER BY server_seq ASC
           LIMIT ?`,
        )
        .bind(safeSince, safeLimit)
        .all<{
          server_seq: number;
          namespace: string;
          table_name: string;
          pk: string;
          op: string;
          hlc: string;
          fence: number;
          col_hlcs_json: string;
          envelope_json: string;
        }>();
      // Materialized snapshots above can skip overwritten versions. A retained
      // log is dense. Never advance a device past a partially restored range.
      if (res.results.length !== Math.min(safeLimit, Math.max(0, headSeq - safeSince)) ||
          res.results.some((r, i) => r.server_seq !== safeSince + i + 1)) {
        throw new TenantStateUnavailable();
      }
      return res.results.map((r) => ({
        serverSeq: r.server_seq,
        namespace: r.namespace as SyncNamespace,
        table: r.table_name,
        pk: r.pk,
        op: r.op as SyncOpKind,
        hlc: r.hlc,
        fence: Number(r.fence),
        colHlcs: JSON.parse(r.col_hlcs_json) as Record<string,HlcStamp>,
        envelope: JSON.parse(r.envelope_json) as Record<string, unknown>,
      }));
    },
  };
}
