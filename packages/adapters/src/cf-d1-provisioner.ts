// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {
  D1ProvisionerPort,
  ProvisionedUserD1,
  UserD1DatabasePort,
  UserD1PreparedStatementPort,
  UserD1ResultPort,
} from "@vaportown/contracts";
import { STORAGE_TENANT_ID_RE } from "./storage-report.js";

interface D1Query {
  sql: string;
  params: string[];
}

/** No diagnostic, account, or endpoint from the management API crosses the relay. */
export class TenantSchemaConstraint extends Error {
  constructor() { super("Tenant schema constraint violation."); }

  static matches(error: unknown): boolean {
    return error instanceof TenantSchemaConstraint || (object(error) && typeof error["message"] === "string" &&
      /UNIQUE constraint failed|NOT NULL constraint failed/i.test(error["message"]));
  }
}

export class TenantRateLimit extends Error {
  constructor(readonly seconds: number) {
    super("Tenant database is rate limited.");
  }
}

function checkRateLimit(response: Response): void {
  if (response.status !== 429) return;
  // Cloudflare sends delta seconds. A malformed hint must not cause an immediate retry.
  const hint = response.headers.get("retry-after") ?? "";
  const delay = /^\d+$/.test(hint) ? Math.min(Number(hint), 3600) : 0;
  void response.body?.cancel().catch(() => {});
  throw new TenantRateLimit(delay || 300);
}

type ApiObject = Record<string, unknown>;
function object(value: unknown): value is ApiObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function reply(response: Response): Promise<ApiObject> {
  checkRateLimit(response);
  const body: unknown = await response.json().catch(() => null);
  return object(body) ? body : {};
}

function succeeded(body: ApiObject): boolean {
  const errors = body["errors"];
  return body["success"] === true && body["error"] == null &&
    (errors === undefined || (Array.isArray(errors) && errors.length === 0));
}

// D1 identifies a missing database with error 7404. A bare HTTP 404 can
// also come from an intermediary or a missing management API route.
function absent(status: number, body: ApiObject): boolean {
  const errors = body["errors"];
  return status === 404 && body["success"] === false && body["result"] == null &&
    body["error"] == null && Array.isArray(errors) && errors.length === 1 &&
    object(errors[0]) && errors[0]["code"] === 7404;
}

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function duration(value: unknown): boolean {
  return value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= 0);
}

// Cloudflare's query API permits omitted metadata. Check the counters used
// by the port when supplied. Consumers requiring size_after check its presence.
function statementResult(row: unknown): row is { success: true; results: ApiObject[]; meta?: ApiObject } {
  if (!object(row) || !succeeded(row) || !Array.isArray(row["results"]) || !row["results"].every(object)) return false;
  const meta = row["meta"];
  if (meta === undefined) return true;
  if (!object(meta)) return false;
  for (const field of ["size_after", "changes", "rows_read", "rows_written"]) {
    if (meta[field] !== undefined && !count(meta[field])) return false;
  }
  for (const field of ["changed_db", "served_by_primary"]) {
    if (meta[field] !== undefined && typeof meta[field] !== "boolean") return false;
  }
  for (const field of ["served_by_colo", "served_by_region"]) {
    if (meta[field] !== undefined && typeof meta[field] !== "string") return false;
  }
  const timings = meta["timings"];
  return (meta["last_row_id"] === undefined || Number.isSafeInteger(meta["last_row_id"])) &&
    duration(meta["duration"]) && (timings === undefined || (object(timings) && duration(timings["sql_duration_ms"])));
}

function tenantId(value: unknown): value is string {
  return typeof value === "string" && STORAGE_TENANT_ID_RE.test(value);
}

function tenant(value: unknown): value is { uuid: string; name: string } {
  return object(value) && tenantId(value["uuid"]) && typeof value["name"] === "string" && value["name"].length > 0;
}

function createCloudflareHttpD1Database(opts: {
  readonly cfAccountId: string;
  readonly cfApiToken: string;
  readonly databaseId: string;
  readonly fetchImpl: typeof fetch;
}): UserD1DatabasePort {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${opts.cfAccountId}/d1/database/${opts.databaseId}/query`;
  const statements = new WeakMap<UserD1PreparedStatementPort, D1Query>();

  async function execute<T>(queries: D1Query[]): Promise<UserD1ResultPort<T>[]> {
    if (!queries.length) return [];
    const res = await opts.fetchImpl(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${opts.cfApiToken}`, "content-type": "application/json" },
      body: JSON.stringify({ batch: queries }),
    });
    const body = await reply(res);
    const result = body["result"];
    if (!res.ok || !succeeded(body) || !Array.isArray(result) ||
        result.length !== queries.length || !result.every(statementResult)) {
      const errors = body["errors"];
      if (Array.isArray(errors) && errors.some(TenantSchemaConstraint.matches)) {
        throw new TenantSchemaConstraint();
      }
      throw new Error(`Cloudflare D1 batch failed (${res.status}).`);
    }
    return result.map(row => ({ success: true, results: row.results as T[], meta: row.meta ?? {} }));
  }

  function prepare(sql: string, params: string[] = []): UserD1PreparedStatementPort {
    const query = { sql, params };
    const stmt: UserD1PreparedStatementPort = {
      bind(...values) {
        return prepare(sql, values.map(value => {
          if (typeof value !== "number" && typeof value !== "string") throw new TypeError("Unsupported D1 parameter");
          return String(value);
        }));
      },
      async first<T>(column?: string) {
        const result = await execute<Record<string, unknown>>([query]);
        const row = result[0]!.results[0];
        return (column === undefined ? row ?? null : row?.[column] ?? null) as T | null;
      },
      async run<T>() { return (await execute<T>([query]))[0]!; },
      async all<T>() { return (await execute<T>([query]))[0]!; },
    };
    statements.set(stmt, query);
    return stmt;
  }
  return {
    prepare,
    batch<T>(batch: readonly UserD1PreparedStatementPort[]) {
      return execute<T>(batch.map(stmt => {
        const query = statements.get(stmt);
        if (!query) throw new Error("Statement belongs to a different database.");
        return query;
      }));
    },
  };
}

export interface CloudflareD1ProvisionerOptions {
  readonly localDatabaseFactory?:
    | ((databaseId: string, accountId: string) => UserD1DatabasePort)
    | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
  readonly cfApiToken?: string | null | undefined;
  readonly cfAccountId?: string | null | undefined;
}

export function formatUserD1DatabaseName(accountId: string): string {
  if (!/^[a-z0-9_-]{1,54}$/.test(accountId)) throw new Error("Invalid account ID for D1 provisioning.");
  return `vapor-u-${accountId}`;
}

/** Upper bound on listing pages walked by findDatabaseId (100 rows each). */
const FIND_DATABASE_MAX_PAGES = 50;

export class CloudflareD1ProvisionerAdapter implements D1ProvisionerPort {
  private readonly cfAccountId: string | null;
  private readonly cfApiToken: string | null;
  private readonly fetchImpl: typeof fetch;
  private readonly localFactory:
    | ((databaseId: string, accountId: string) => UserD1DatabasePort)
    | null;
  private readonly dbCache = new Map<string, UserD1DatabasePort>();

  constructor(options: CloudflareD1ProvisionerOptions = {}) {
    this.cfAccountId = options.cfAccountId?.trim() || null;
    this.cfApiToken = options.cfApiToken?.trim() || null;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.localFactory = options.localDatabaseFactory ?? null;
  }

  async provision(
    accountId: string,
    existingDatabaseId?: string | null,
  ): Promise<ProvisionedUserD1> {
    const dbName = formatUserD1DatabaseName(accountId);
    let databaseId = existingDatabaseId ?? null;

    if (this.cfAccountId && this.cfApiToken) {
      if (databaseId !== null && !tenantId(databaseId)) throw new Error("Invalid tenant database id.");
      if (!databaseId) {
        const baseUrl = `https://api.cloudflare.com/client/v4/accounts/${this.cfAccountId}/d1/database`;
        const headers = {
          authorization: `Bearer ${this.cfApiToken}`,
          "content-type": "application/json",
        };
        const res = await this.fetchImpl(baseUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({ name: dbName }),
        });
        const body = await reply(res);
        const result = body["result"];
        if (res.ok && succeeded(body) && tenant(result) && result.name === dbName) {
          databaseId = result.uuid;
        } else if (body["success"] === false) {
          // A previous create may have committed before its reply was lost.
          databaseId = await this.findDatabaseId(accountId);
        }
        if (!databaseId) throw new Error("Failed to provision tenant database.");
      }

      let db = this.dbCache.get(databaseId);
      if (!db) {
        db = this.localFactory
          ? this.localFactory(databaseId, accountId)
          : createCloudflareHttpD1Database({
              cfAccountId: this.cfAccountId,
              cfApiToken: this.cfApiToken,
              databaseId,
              fetchImpl: this.fetchImpl,
            });
        this.dbCache.set(databaseId, db);
      }
      return { databaseId, db };
    }

    const localId = databaseId?.trim() || dbName;
    let db = this.dbCache.get(localId);
    if (!db) {
      if (!this.localFactory) {
        throw new Error("No Cloudflare D1 credentials or local per-user D1 factory configured.");
      }
      db = this.localFactory(localId, accountId);
      this.dbCache.set(localId, db);
    }
    return { databaseId: localId, db };
  }

  async findDatabaseId(accountId: string): Promise<string | null> {
    const dbName = formatUserD1DatabaseName(accountId);
    if (!this.cfAccountId || !this.cfApiToken) {
      return this.dbCache.has(dbName) ? dbName : null;
    }
    // The name filter matches by substring, so walk every page for the exact name.
    for (let page = 1; page <= FIND_DATABASE_MAX_PAGES; page++) {
      const res = await this.fetchImpl(
        `https://api.cloudflare.com/client/v4/accounts/${this.cfAccountId}/d1/database?name=${encodeURIComponent(dbName)}&page=${page}&per_page=100`,
        { method: "GET", headers: { authorization: `Bearer ${this.cfApiToken}` } },
      );
      const body = await reply(res);
      const result = body["result"];
      const info = body["result_info"];
      const failure = `Failed to look up tenant database (${res.status}).`;
      if (!res.ok || !succeeded(body) || !Array.isArray(result) || !result.every(tenant) ||
          (info !== undefined && !object(info))) throw new Error(failure);
      const totalPages = info?.["total_pages"];
      const perPage = info?.["per_page"] === undefined ? 100 : info["per_page"];
      const total = info?.["total_count"];
      if ((info?.["page"] !== undefined && info["page"] !== page) || !count(perPage) || perPage === 0 ||
          (info?.["count"] !== undefined && !count(info["count"])) ||
          (totalPages !== undefined && !count(totalPages)) || (total !== undefined && !count(total))) {
        throw new Error(failure);
      }
      const matches = result.filter(d => d.name === dbName);
      if (matches.length > 1) throw new Error(failure);
      if (matches.length) return matches[0]!.uuid;
      const last = totalPages ?? (total === undefined ? undefined : Math.ceil(total / perPage));
      if (last === undefined ? result.length < perPage : page >= last) return null;
      if (!result.length) throw new Error(failure);
    }
    throw new Error("Tenant database lookup did not finish.");
  }

  async confirmDatabaseAbsent(accountId: string, databaseId: string): Promise<boolean> {
    formatUserD1DatabaseName(accountId);
    if (!tenantId(databaseId)) throw new Error("Invalid tenant database id.");
    if (!this.cfAccountId || !this.cfApiToken) return false;
    const res = await this.fetchImpl(
      `https://api.cloudflare.com/client/v4/accounts/${this.cfAccountId}/d1/database/${databaseId}`,
      { method: "GET", headers: { authorization: `Bearer ${this.cfApiToken}` } },
    );
    return absent(res.status, await reply(res));
  }

  async deprovision(accountId: string, databaseId: string): Promise<void> {
    formatUserD1DatabaseName(accountId);
    if (!this.cfAccountId || !this.cfApiToken) {
      this.dbCache.delete(databaseId);
      if (this.localFactory) return; // local test databases are dropped with the cache
      throw new Error("No Cloudflare D1 credentials configured to delete the tenant database.");
    }
    if (!tenantId(databaseId)) throw new Error("Invalid tenant database id.");
    const res = await this.fetchImpl(
      `https://api.cloudflare.com/client/v4/accounts/${this.cfAccountId}/d1/database/${databaseId}`,
      { method: "DELETE", headers: { authorization: `Bearer ${this.cfApiToken}` } },
    );
    const body = await reply(res);
    if (!absent(res.status, body) && (!res.ok || !succeeded(body) || body["result"] !== null)) {
      throw new Error(`Failed to delete tenant database (${res.status}).`);
    }
    this.dbCache.delete(databaseId);
  }
}

export function createCloudflareD1ProvisionerAdapter(
  options: CloudflareD1ProvisionerOptions = {},
): D1ProvisionerPort {
  return new CloudflareD1ProvisionerAdapter(options);
}
