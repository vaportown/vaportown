// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { DatabaseSync } from "node:sqlite";
import type { UserD1DatabasePort, UserD1PreparedStatementPort, UserD1ResultPort } from "../../packages/contracts/src/index.ts";

export function createSqliteUserPort(): { raw: DatabaseSync; port: UserD1DatabasePort } {
  const raw = new DatabaseSync(":memory:");
  const makeStmt = (sql: string, bound: unknown[] = []): UserD1PreparedStatementPort => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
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
      // D1 batches return rows for SELECTs, including the last statement
      // of the schema and ledger batch on cold open.
      if (/^\s*SELECT\b/i.test(sql)) return this.all<T>();
      const res = raw.prepare(sql).run(...(bound as never[]));
      return {
        results: [],
        success: true,
        meta: { changes: Number(res.changes), last_row_id: Number(res.lastInsertRowid) },
      };
    },
  });
  return {
    raw,
    port: {
      prepare(q) {
        return makeStmt(q);
      },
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
