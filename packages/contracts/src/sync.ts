// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export type HlcStamp = string;
export const SYNC_UNTRACKED_PREFIX = "~u:";

export function wireFieldClocks(clocks: Record<string, HlcStamp>): Record<string, HlcStamp> {
  return Object.fromEntries(Object.entries(clocks).map(([key, value]) =>
    [key.startsWith(SYNC_UNTRACKED_PREFIX) ? key.slice(SYNC_UNTRACKED_PREFIX.length) : key, value]));
}

export type SyncNamespace = "core" | `plugin:${string}`;

export type SyncOpKind = "upsert" | "delete";

export const SYNC_D1_MAX_BYTES = 500 * 1024 * 1024;
export const SYNC_R2_MAX_BYTES = 10 * 1024 * 1024 * 1024;
export const SYNC_MAX_MONTHLY_WRITE_OPS = 500_000;
export const SYNC_NAMESPACE_BURST = 500;
export const SYNC_MAX_MONTHLY_BLOB_PUTS = 15_000;

const HLC_STAMP_RE = /^[0-9]{13}[0-9]{4}-[0-9a-f]{16}$/;
const PLUGIN_NAMESPACE_RE = /^plugin:[a-z0-9][a-z0-9_-]{0,62}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export function isValidHlcStamp(value: unknown): value is HlcStamp {
  return typeof value === "string" && HLC_STAMP_RE.test(value);
}

export function isValidSyncNamespace(value: unknown): value is SyncNamespace {
  return (
    value === "core" ||
    (typeof value === "string" && PLUGIN_NAMESPACE_RE.test(value))
  );
}

export function isValidSha256Hex(value: unknown): value is string {
  return typeof value === "string" && SHA256_HEX_RE.test(value);
}

export interface PluginColumnSpec {
  readonly name: string;
  readonly type: "TEXT" | "INTEGER" | "REAL" | "BLOB";
  readonly nullable?: boolean;
}

export interface PluginIndexSpec {
  readonly name: string;
  readonly columns: readonly string[];
  readonly unique?: boolean;
}

export interface PluginTableSpec {
  readonly ddl?: string;
  readonly indexes?: readonly PluginIndexSpec[];
  readonly namespace: `plugin:${string}`;
  readonly columns: readonly PluginColumnSpec[];
  readonly table: string;
}

export interface SyncOp {
  readonly table: string;
  readonly changedCols: Record<string, unknown>;
  readonly localSeq: number;
  readonly fence?: number;
  readonly op: SyncOpKind;
  readonly pk: string;
  readonly hlc: HlcStamp;
  readonly namespace: SyncNamespace;
  readonly envelope: Record<string, unknown>;
}

export interface UserSyncQuota {
  readonly maxMonthlyBlobPuts: number;
  readonly r2Bytes: number;
  readonly monthlyWriteOps: number;
  readonly monthlyBlobPuts: number;
  readonly d1MaxBytes: number;
  readonly d1Bytes: number;
  readonly rateLimited: boolean;
  readonly maxMonthlyWriteOps: number;
  readonly r2MaxBytes: number;
}

export interface SyncPushRequest {
  readonly deviceId: string;
  readonly ops: SyncOp[];
  readonly schemaMigrations?: PluginTableSpec[];
}

// spec[impl forum.hold.stale-fence]
export interface SyncOpOutcome {
  readonly localSeq: number;
  readonly status: "applied" | "identical" | "superseded" | "stale_fence";
  readonly serverSeq: number;
  readonly fence: number;
}

export interface SyncPushResponse {
  readonly outcomes?: readonly SyncOpOutcome[];
  readonly accepted: number;
  readonly serverSeq: number;
  readonly quota: UserSyncQuota;
  readonly rejectedQuota: boolean;
}

export interface SyncChange {
  readonly op: SyncOpKind;
  readonly namespace: SyncNamespace;
  readonly fence: number;
  readonly serverSeq: number;
  readonly hlc: HlcStamp;
  readonly envelope: Record<string, unknown>;
  readonly table: string;
  readonly colHlcs: Record<string, HlcStamp>;
  readonly pk: string;
}

export interface SyncPullResponse {
  readonly changes: SyncChange[];
  readonly watermarkSeq: number;
  readonly headSeq: number;
}

export interface TaskRecord {
  readonly id: string;
  readonly updated_at_secs?: number;
  readonly rex_window?: string;
  readonly provider?: string;
  readonly created_at_secs?: number;
  readonly host_id?: string;
  readonly session_id?: string;
  readonly rex_session?: string;
  readonly rex_block?: string;
  readonly pid?: number;
  readonly facets?: Record<string, unknown>;
  readonly account_id?: string;
  readonly state: string;
  readonly prompt?: string;
  readonly host_name?: string;
  readonly project?: string;
  readonly title?: string;
  readonly cwd?: string;
  readonly headline?: string;
}

export function normalizeTaskWireRecord(
  raw: Record<string, unknown>,
  host?: { readonly hostId: string; readonly hostName: string },
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  if ("facets" in out) {
    const f = out["facets"];
    if (typeof f !== "object" || f === null || Array.isArray(f)) {
      delete out["facets"];
    }
  }
  if (host) {
    out["host_id"] = host.hostId;
    out["host_name"] = host.hostName;
  }
  return out;
}

export interface UserD1MetaPort {
  readonly rows_written?: number;
  readonly rows_read?: number;
  readonly last_row_id?: number;
  readonly changes?: number;
  readonly size_after?: number;
}

export interface UserD1ResultPort<T = Record<string, unknown>> {
  readonly results: T[];
  readonly success: boolean;
  readonly meta: UserD1MetaPort;
}

export interface UserD1PreparedStatementPort {
  bind(...values: unknown[]): UserD1PreparedStatementPort;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<UserD1ResultPort<T>>;
  all<T = Record<string, unknown>>(): Promise<UserD1ResultPort<T>>;
}

export interface UserD1DatabasePort {
  prepare(query: string): UserD1PreparedStatementPort;
  batch<T = unknown>(
    statements: readonly UserD1PreparedStatementPort[],
  ): Promise<UserD1ResultPort<T>[]>;
}

export interface ProvisionedUserD1 {
  readonly databaseId: string;
  readonly db: UserD1DatabasePort;
}

export interface D1ProvisionerPort {
  provision(
    accountId: string,
    existingDatabaseId?: string | null,
  ): Promise<ProvisionedUserD1>;
  /** Permanently delete an account's tenant database (account deletion). Idempotent. */
  deprovision?(accountId: string, databaseId: string): Promise<void>;
  /**
   * Find the account's tenant database by its deterministic name, for a
   * database that exists but never reached the tenant directory. Read-only.
   */
  findDatabaseId?(accountId: string): Promise<string | null>;
  /** A name lookup can miss a retained copy. Require absence by its registered UUID. */
  confirmDatabaseAbsent?(accountId: string, databaseId: string): Promise<boolean>;
}

/** Only a JSON column carries its byte count. Session artwork is a PNG digest. */
export interface SyncBlobReference {
  readonly mime: "application/json" | "image/png";
  readonly bytes?: number;
}

/** Net change in live rows plus all references made visible in this batch. */
export interface SyncBlobChange {
  readonly delta: number;
  readonly link?: SyncBlobReference;
}

export interface StoredBlobObject {
  readonly bytes: Uint8Array;
  readonly contentType: string;
  readonly size: number;
}

/** A checksum returned by storage, independent of the requested object key. */
export interface StoredBlobProof {
  readonly size: number;
  readonly contentType: string;
  readonly sha256?: string;
}

export interface UserBlobStorePort {
  head(
    accountId: string,
    sha256: string,
  ): Promise<StoredBlobProof | null>;
  get(accountId: string, sha256: string): Promise<StoredBlobObject | null>;
  put(
    accountId: string,
    sha256: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<void | StoredBlobProof>;
  delete(accountId: string, sha256: string): Promise<void>;
  /** Delete every object stored for the account (account deletion). Idempotent. */
  deleteAllForAccount?(accountId: string): Promise<number>;
}
