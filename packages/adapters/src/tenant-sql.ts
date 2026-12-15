// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type {
  UserD1DatabasePort as Database, UserD1PreparedStatementPort as Statement,
  UserD1ResultPort as Result,
} from "@vaportown/contracts";
import { TenantStateUnavailable } from "./user-d1-store.js";
import { TenantRateLimit, TenantSchemaConstraint } from "./cf-d1-provisioner.js";

export interface NativeStorage {
  readonly sql: {
    readonly databaseSize: number;
    exec(query: string, ...params: string[]): {
      readonly rowsRead: number;
      readonly rowsWritten: number;
      toArray(): Record<string, unknown>[];
    };
  };
  transactionSync<T>(run: () => T): T;
}

type Query = { sql: string; params: string[] };

function port(execute: (queries: Query[]) => Promise<Result[]>): Database {
  const owned = new WeakMap<Statement, Query>();
  function prepare(sql: string, params: string[] = []): Statement {
    const query = { sql, params };
    async function all<T>() {
      return (await execute([query]))[0]! as Result<T>;
    }
    const stmt: Statement = {
      bind(...values) {
        // Mirror the tenant REST transport. The tenant schema accepts scalar
        // metadata only. Neither a File nor a byte buffer can be bound.
        return prepare(sql, values.map(v => {
          if (typeof v === "string" || (typeof v === "number" && Number.isFinite(v))) return String(v);
          throw new TypeError("Unsupported SQL value.");
        }));
      },
      async first<T>(key?: string) {
        const row = (await all<Record<string, unknown>>()).results[0];
        return (key === undefined ? row ?? null : row?.[key] ?? null) as T | null;
      },
      run: all,
      all,
    };
    owned.set(stmt, query);
    return stmt;
  }
  return {
    prepare,
    async batch<T>(statements: readonly Statement[]) {
      const queries = statements.map(s => {
        const q = owned.get(s);
        if (!q) throw new TenantStateUnavailable();
        return q;
      });
      return await execute(queries) as Result<T>[];
    },
  };
}

// The actor serializes requests, including the remote object checks. A
// separate storage revision also covers changes outside the row log. The
// commit reads the revision, validates the decision and writes the entire
// batch in one transaction, without holding a transaction across R2 I/O.
export function nativeSql(storage: NativeStorage, grant?: Grant, charge?: (write:boolean) => boolean): Database {
  const key = grant && routeArgs(grant);
  let expected: number | undefined;
  return port(async queries => {
    if (!queries.length) return [];
    const write = queries.some(q => !/^\s*(?:SELECT\b|CREATE (?:TABLE|INDEX) IF NOT EXISTS\b)/i.test(q.sql));
    if (key && charge && !charge(write)) throw new TenantRateLimit(3600);
    const {results,revision} = storage.transactionSync(() => {
      let revision: number | undefined;
      if (key) {
        const row = storage.sql.exec(`SELECT max(revision) AS revision FROM (${routeRows}) HAVING ${oneGrant}`,...key).toArray()[0];
        const current = row?.revision;
        if (typeof current !== "number" || !Number.isSafeInteger(current) || current < 0 ||
            (expected !== undefined && current !== expected)) throw new TenantStateUnavailable();
        revision = current + (write ? 1 : 0);
        if (!Number.isSafeInteger(revision)) throw new TenantStateUnavailable();
        if (write) storage.sql.exec("UPDATE _vapor_route SET revision=revision+1 WHERE slot=1").toArray();
      }
      const results = queries.map(q => {
        const cursor = storage.sql.exec(q.sql, ...q.params);
        const rows = cursor.toArray();
        const size = storage.sql.databaseSize;
        if (!Number.isSafeInteger(size) || size < 0) throw new TenantStateUnavailable();
        return { success: true, results: rows, meta: {
          size_after: size, rows_read: cursor.rowsRead, rows_written: cursor.rowsWritten,
        } };
      });
      return {results,revision};
    });
    expected = revision;
    return results;
  });
}

export interface Grant {
  readonly accountId: string;
  readonly databaseId: string;
  readonly generation: string;
  readonly phase: "active" | "frozen" | "staging";
}

export const ROUTE_SCHEMA = `CREATE TABLE IF NOT EXISTS _vapor_route (
  slot INTEGER PRIMARY KEY CHECK(slot=1),
  account_id TEXT NOT NULL, database_id TEXT NOT NULL, generation TEXT NOT NULL,
  phase TEXT NOT NULL CHECK(phase IN ('active','frozen','staging')),
  retired TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(retired) AND json_type(retired)='array'),
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0))`;

// Before admitting an account to a move, place the D1 writer under the same
// generation check. Every outstanding handle from this stage expires on freeze.
export async function trialWriter(db: Database, accountId: string, databaseId: string) {
  await db.batch([db.prepare(ROUTE_SCHEMA),db.prepare(`INSERT INTO _vapor_route
    (slot,account_id,database_id,generation,phase) VALUES(1,?,?,?,'active')
    ON CONFLICT(slot) DO NOTHING`).bind(accountId,databaseId,databaseId)]);
  return guardedTenant(db, {accountId,databaseId,generation:databaseId,phase:"active"});
}

// A row-only restore can lose both the primary key and the slot constraint.
// Refuse a second row even when one of the two grants would otherwise match.
const grantFields = "slot=1 AND account_id=? AND database_id=? AND generation=? AND phase=?";
export const routeMatch = grantFields + " AND (SELECT count(*) FROM _vapor_route)=1";
// Stop at the first extra row even on a damaged restore. Filtering before
// the count would hide a conflicting second row.
const routeRows = `SELECT ${grantFields} AS admitted, revision FROM _vapor_route LIMIT 2`;
const oneGrant = "count(*)=1 AND max(admitted)";
export function routeArgs(grant: Grant): string[] {
  return [grant.accountId, grant.databaseId, grant.generation, grant.phase];
}

/** Enforce the generation on the storage side even if a caller lost a reply,
 * retained a prepared statement, or paused between verification and commit. */
export function guardedTenant(db: Database, grant: Grant): Database {
  const params = routeArgs(grant);
  const frozen = grant.phase === "frozen";
  return port(async queries => {
    if (!queries.length) return [];
    if (frozen && queries.some(q => !/^\s*SELECT\b/i.test(q.sql) || q.sql.includes(";"))) {
      throw new TenantStateUnavailable();
    }
    // D1 runs the batch in one transaction. SQLite evaluates only the chosen
    // CASE arm. A mismatch raises a JSON error inside that transaction even
    // when the restored table has lost every constraint. It cannot be
    // confused with a plugin's UNIQUE or NOT NULL failure.
    const guard = db.prepare(`SELECT CASE WHEN ${oneGrant}
      THEN 1 ELSE json('stale route') END AS admitted FROM (${routeRows})`).bind(...params);
    try {
      const result = await db.batch<Record<string, unknown>>([
        guard, ...queries.map(q => db.prepare(q.sql).bind(...q.params)),
      ]);
      if (result.length !== queries.length + 1 || result.some(r => r.success !== true)) throw new TenantStateUnavailable();
      return result.slice(1);
    } catch (error) {
      if (error instanceof TenantRateLimit) throw error;
      if (TenantSchemaConstraint.matches(error)) throw new TenantSchemaConstraint();
      throw new TenantStateUnavailable();
    }
  });
}
