// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { chunkRowsForD1 } from "@vaportown/db";
import type { UserD1DatabasePort as DB, UserD1PreparedStatementPort as Statement } from "@vaportown/contracts";
import type { Table } from "./schema.js";

export type Row = readonly string[];
export function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("Tenant copy could not be verified.");
}

// Parser diagnostics include slices of their input. Keep those in the tenant.
export function parse<T>(raw: string): T {
  try { return JSON.parse(raw) as T; }
  catch { throw new Error("Tenant copy could not be verified."); }
}

export async function query<T>(db: DB, sql: string, ...args: string[]): Promise<T[]> {
  const page = await db.prepare(sql).bind(...args).all<T>();
  check(page.success === true && Array.isArray(page.results));
  return page.results;
}

export async function commit(db: DB, jobs: Statement[]) {
  const result = await db.batch(jobs);
  check(result.length === jobs.length && result.every(r => r.success === true));
}

// The management adapter sends only strings. Preserve storage class, nulls,
// arbitrary bytes, embedded NULs and integers outside the JavaScript range.
function encode(column: string) {
  return `CASE typeof(${column})
    WHEN 'integer' THEN 'i'||${column} WHEN 'null' THEN 'n'
    WHEN 'real' THEN 'r'||printf('%!.26g',${column})
    WHEN 'blob' THEN 'b'||hex(${column}) ELSE 't'||hex(${column}) END`;
}

function slots(values: Row, bindings: string[]) {
  return "(" + values.map(cell => {
    if (cell === "n") return "NULL";
    const data = cell.slice(1);
    bindings.push(data);
    if (/^[tb][A-F0-9]*$/.test(cell) && data.length % 2 === 0) {
      return cell[0] === "t" ? "CAST(unhex(?) AS TEXT)" : "unhex(?)";
    }
    if (/^i-?\d+$/.test(cell)) return "CAST(? AS INTEGER)";
    check(/^r-?[0-9.]+(?:e[+-]?\d+)?$/i.test(cell) && Number.isFinite(Number(data)));
    return "CAST(? AS REAL)";
  }).join(",") + ")";
}

export function text(cell: string): string {
  check(/^t[A-F0-9]*$/.test(cell) && cell.length % 2 === 1);
  const data = new Uint8Array((cell.length - 1) / 2);
  for (let i = 0; i < data.length; i++) data[i] = parseInt(cell.slice(1 + 2*i, 3 + 2*i), 16);
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data);
}

export async function readPage(db: DB, t: Table, after: Row, limit: number) {
  const binds: string[] = [];
  const keys = t.columns.slice(0, t.keys).join(",");
  check(!after.length || after.length === t.keys);
  const where = after.length ? `WHERE (${keys}) > ${slots(after, binds)}` : "";
  // Bound both rows and actual wire bytes, even for long per-column clocks.
  // An oversized first row is an error, never a short page or end of scan.
  const estimate = t.columns.map(c => `max(48,2*coalesce(length(CAST(${c} AS BLOB)),0)+16)`).join("+");
  const encoded = t.columns.map((c,i) => `CASE WHEN _size<=440000 THEN ${encode(c)} END AS v${i}`);
  // Carry only keys and sizes through the window sort. A page of oversized
  // legacy columns must not require materializing all of them just to reject it.
  const page = await query<Record<string, string>>(db, `
    SELECT ${encoded.join(",")} FROM (
      SELECT * FROM (
        SELECT *,sum(_size) OVER (ORDER BY ${keys} ROWS UNBOUNDED PRECEDING) AS _total FROM (
          SELECT ${keys}, ${estimate} AS _size FROM ${t.name}
          ${where} ORDER BY ${keys} LIMIT ?
        )
      )
      WHERE _total<=440000 OR _total=_size
    ) LEFT JOIN ${t.name} USING (${keys}) ORDER BY ${keys}`, ...binds, String(limit));
  check(page.length <= limit);
  const rows = page.map(record => t.columns.map((_,i) => {
    const cell = record["v"+i];
    check(typeof cell === "string");
    if (i < t.keys) check(cell.startsWith("t") || cell.startsWith("i"));
    return cell;
  }));
  let previous = after;
  for (const row of rows) {
    if (previous.length) check(compare(previous,row,t.keys) < 0);
    previous = row;
  }
  return rows;
}

export function pageLimit(t: Table, requested?: number) {
  // D1 limits each statement to 100 binds. For entities and changes,
  // readPage bounds the bytes and reconcile chunks the writes. Commit
  // all chunks and the checkpoint in one batch.
  // Preserve smaller pages for object checks and wide projections.
  const cap = t.name === "_vapor_entities" || t.name === "_vapor_changelog"
    ? 128 : Math.floor(92 / (t.columns.length + t.keys));
  return Math.min(requested ?? cap, cap);
}

function compare(a: Row, b: Row, keys: number): number {
  for (let i = 0; i < keys; i++) {
    const x = a[i]!, y = b[i]!;
    check(x[0] === y[0] && (x[0] === "t" || x[0] === "i"));
    if (x === y) continue;
    if (x.startsWith("i")) return BigInt(x.slice(1)) < BigInt(y.slice(1)) ? -1 : 1;
    return x < y ? -1 : 1; // Hex order equals SQLite BINARY order.
  }
  return 0;
}

// Merge only the common key range of two bounded pages. A short page can
// mean the byte budget was reached, so an unmatched tail waits for a refill.
export function reconcile(db: DB, t: Table, src: Row[], dst: Row[]) {
  const remove: Row[] = [], upsert: Row[] = [];
  let i = 0, j = 0, after: Row = [];
  while ((i < src.length || !src.length) && (j < dst.length || !dst.length) &&
         (i < src.length || j < dst.length)) {
    const a = src[i], b = dst[j];
    const cmp = !a ? 1 : !b ? -1 : compare(a, b, t.keys);
    if (cmp > 0) remove.push(b!.slice(0,t.keys));
    else if (cmp < 0 || a!.some((x,k) => x !== b![k])) upsert.push(a!);
    after = (cmp <= 0 ? a! : b!).slice(0,t.keys);
    if (cmp <= 0) i++;
    if (cmp >= 0) j++;
  }
  const jobs: Statement[] = [];
  const keys = t.columns.slice(0, t.keys).join(",");
  for (const part of chunkRowsForD1(remove, t.keys)) {
    const binds: string[] = [];
    const values = part.map(key => slots(key,binds)).join(",");
    jobs.push(db.prepare(`DELETE FROM ${t.name} WHERE (${keys}) IN (${values})`).bind(...binds));
  }
  for (const part of chunkRowsForD1(upsert, t.columns.length)) {
    const binds: string[] = [];
    const values = part.map(row => slots(row,binds)).join(",");
    const updates = t.columns.slice(t.keys).map(c => `${c}=excluded.${c}`).join(",");
    jobs.push(db.prepare(`INSERT INTO ${t.name} (${t.columns.join(",")}) VALUES ${values}
      ON CONFLICT(${keys}) DO UPDATE SET ${updates}`).bind(...binds));
  }
  return { after, jobs };
}
