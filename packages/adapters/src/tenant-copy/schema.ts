// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { isValidSyncNamespace, type PluginTableSpec, type UserD1DatabasePort as DB,
  type UserD1PreparedStatementPort as Statement } from "@vaportown/contracts";
import type { TenantCopyInput } from "../tenant-copy.js";
import { USER_D1_SCHEMA_STATEMENTS } from "../user-d1-store.js";
import { check, parse, query } from "./rows.js";

export interface Table {
  readonly name: string;
  readonly keys: number;
  readonly columns: string[];
  readonly spec?: PluginTableSpec;
}

function core(name: string, keys: number, columns: string): Table {
  return { name: "_vapor_"+name, keys, columns: columns.split(" ") };
}

// Primary-key columns lead every row. Actor-local routing, admission, alarms
// and socket state stay with the actor. Unknown tenant tables fail closed.
export const CORE = [
  core("entities",3,"namespace table_name pk hlc fence deleted col_hlcs_json envelope_json bytes updated_seq"),
  core("changelog",1,"server_seq namespace table_name pk op hlc fence col_hlcs_json envelope_json"),
  core("device_cursors",1,"device_id acked_seq updated_at_ms"),
  core("blobs_meta",1,"sha256 bytes mime generation created_at_ms"),
  core("blob_refs",1,"sha256 refs changed_ms changed_seq"),
  core("blob_state",2,"sha256 generation bytes managed ready hold_until_ms next_ms retiring published_refs"),
  core("blob_repairs",1,"sha256 source_generation replacement_generation"),
  core("blob_cleanup",1,"object_key bytes"),
  core("plugin_schemas",2,"namespace table_name spec_json updated_at_ms"),
  core("ledger",1,"id state"),
];

export async function inventory(db: DB) {
  const [catalog] = await query<{core: number; unknown: number; projections: number; triggers: number}>(db,
    `SELECT count(*) FILTER (WHERE type='table' AND name IN (${CORE.map(()=>"?").join(",")})) AS core,
       count(*) FILTER (WHERE type='table' AND name GLOB '_vapor_*'
          AND name NOT IN ('_vapor_route','_vapor_copy')) AS unknown,
       count(*) FILTER (WHERE type='table' AND name GLOB 'p:*') AS projections,
       count(*) FILTER (WHERE type='trigger' AND (tbl_name GLOB 'p:*' OR
           tbl_name GLOB '_vapor_*') AND tbl_name!='_vapor_route') AS triggers
      FROM sqlite_master`, ...CORE.map(t=>t.name));
  check(catalog && catalog.triggers === 0 && catalog.unknown === catalog.core);
  if (catalog.core === 0) { check(catalog.projections === 0); return false; }
  check(catalog.core === CORE.length);
  const [n] = await query<{n:number}>(db,"SELECT count(*) n FROM _vapor_plugin_schemas");
  check(n && n.n === catalog.projections);
  return true;
}

export async function emptyTarget(db: DB) {
  if (!await inventory(db)) return true;
  const [row] = await query<{occupied:number}>(db,
    "SELECT " + CORE.map(t => "EXISTS(SELECT 1 FROM " + t.name + ")").join(" OR ") + " AS occupied");
  return row?.occupied === 0;
}

// Never replay sqlite_master.sql or any DDL from a serialized plugin spec.
// Recheck the grammar here even though the domain also validates migrations.
function ident(name: string): string {
  check(typeof name === "string" && /^[a-z][a-z0-9_]{0,62}$/.test(name));
  return '"' + name + '"';
}

export async function tableAt(input: TenantCopyInput, db: DB, position: number, pluginAfter: string[]) {
  if (position < CORE.length) return CORE[position]!;
  const [row] = await query<{namespace:string; table_name:string; spec_json:string}>(db,
    `SELECT namespace,table_name,spec_json FROM _vapor_plugin_schemas
       WHERE (namespace,table_name)>(?,?) ORDER BY namespace,table_name LIMIT 1`,
    pluginAfter[0] ?? "", pluginAfter[1] ?? "");
  if (!row) return null;
  const s = parse<PluginTableSpec>(row.spec_json);
  check(input.validatePluginTableSpec(s).ok && s.namespace === row.namespace &&
        s.table === row.table_name && isValidSyncNamespace(s.namespace) &&
        s.namespace.startsWith("plugin:") && s.ddl === undefined);
  ident(s.table);
  const columns = s.columns.map(c => {
    check(["TEXT","BLOB","INTEGER","REAL"].includes(c.type) &&
      (c.nullable === undefined || typeof c.nullable === "boolean"));
    return ident(c.name);
  });
  for (const idx of s.indexes ?? []) {
    ident(idx.name);
    check(idx.unique === undefined || typeof idx.unique === "boolean");
    idx.columns.forEach(ident);
  }
  const name = `"p:${s.namespace}:${s.table}"`;
  return { name, keys: 1, columns: ["_pk", ...columns], spec: s } satisfies Table;
}

type Col = { name: string; type: string; pk: number; hidden: number; notnull: number };
const integerColumns = new Set([
  "id", "fence", "deleted", "bytes", "updated_seq", "server_seq", "acked_seq", "updated_at_ms",
  "created_at_ms", "refs", "changed_ms", "changed_seq", "managed", "ready", "hold_until_ms",
  "next_ms", "retiring", "published_refs",
]);
function rawName(c: string) { return c.replaceAll('"', ""); }

async function columns(db: DB, t: Table) {
  return query<Col>(db, 'SELECT name,type,pk,hidden,"notnull" FROM pragma_table_xinfo(?) LIMIT 66', rawName(t.name));
}

async function checkIndexes(db: DB, t: Table) {
  const name = rawName(t.name);
  const specs = t.spec?.indexes ?? [];
  const actual = await query<{name:string; unique:number; partial:number; sql:string | null}>(db,
    `SELECT i.name,i."unique",i.partial,m.sql FROM pragma_index_list(?) i
       LEFT JOIN sqlite_master m ON m.type='index' AND m.name=i.name WHERE i.origin!='pk' LIMIT 4`,name);
  if (!t.spec) {
    // SQLite preserves the key list, collation, direction and WHERE clause
    // but strips IF NOT EXISTS. Compare only to the writer's trusted DDL.
    const indexes = USER_D1_SCHEMA_STATEMENTS.filter(sql => sql.startsWith("CREATE INDEX IF NOT EXISTS ") &&
      sql.split(" ON ")[1]?.split(/[\s(]/)[0] === name);
    check(actual.length === indexes.length && indexes.every(sql =>
      actual.some(i => i.sql === sql.replace(" IF NOT EXISTS", ""))));
    return;
  }
  check(actual.length === specs.length);
  for (const idx of specs) {
    const index = name + ":" + idx.name;
    const found = actual.find(x => x.name === index);
    check(found && found.unique === Number(!!idx.unique) && !found.partial);
    const parts = await query<{name:string; coll:string; desc:number}>(db,
      'SELECT name,coll,"desc" FROM pragma_index_xinfo(?) WHERE key=1 ORDER BY seqno LIMIT 9', index);
    check(parts.length === idx.columns.length && parts.every((p,i) =>
      p.name === idx.columns[i] && p.coll === "BINARY" && p.desc === 0));
  }
}

export async function checkTable(db: DB, t: Table) {
  const fields = await columns(db,t);
  check(fields.length === t.columns.length);
  t.columns.forEach((c,i) => {
    const actual = fields.find(f => f.name === rawName(c));
    check(actual && actual.hidden === 0 && actual.pk === (i < t.keys ? i+1 : 0));
    if (t.spec) {
      const col = t.spec.columns[i-1];
      check(actual.type === (col?.type ?? "TEXT") && actual.notnull === Number(col?.nullable === false));
    } else {
      const required = c !== "next_ms" && (t.keys !== 1 || i !== 0);
      check(actual.type === (integerColumns.has(c) ? "INTEGER" : "TEXT") && actual.notnull === Number(required));
    }
  });
  // The keyset cursor compares text by UTF-8 bytes. Reject a persisted
  // collation that could suppress distinct rows or change their order.
  if (fields.find(f => f.pk === 1)?.type === "TEXT") {
    const pk = await query<{name:string; coll:string}>(db,
      `SELECT p.name,p.coll FROM pragma_index_list(?) AS i,pragma_index_xinfo(i.name) AS p
         WHERE i.origin='pk' AND p.key=1 ORDER BY p.seqno LIMIT 4`,rawName(t.name));
    check(pk.length === t.keys && pk.every((k,i) => k.name === rawName(t.columns[i]!) && k.coll === "BINARY"));
  }
  await checkIndexes(db,t);
}

// A unique index can swap values between two rows on different pages. Rebuild
// only this inactive, certified projection in bounded steps before reinserting.
export async function prepareProjection(db: DB, t: Table, limit: number) {
  const s = t.spec!;
  const before = await columns(db,t);
  const jobs: Statement[] = [];
  if (before.length) {
    check(before.every(c => t.columns.some(field => rawName(field) === c.name)));
    const [hasRows] = await query<{n:number}>(db,`SELECT EXISTS(SELECT 1 FROM ${t.name}) AS n`);
    check(hasRows);
    if (hasRows.n) {
      jobs.push(db.prepare(`DELETE FROM ${t.name} WHERE _pk IN (SELECT _pk FROM ${t.name} ORDER BY _pk LIMIT ?)`)
        .bind(limit));
      return { jobs, ready: false };
    }
    for (const c of s.columns) if (!before.some(v => v.name === c.name)) {
      check(c.nullable !== false);
      jobs.push(db.prepare(`ALTER TABLE ${t.name} ADD COLUMN ${ident(c.name)} ${c.type}`));
    }
  } else {
    const list = s.columns.map(c => `${ident(c.name)} ${c.type}${c.nullable === false ? " NOT NULL" : ""}`);
    jobs.push(db.prepare(`CREATE TABLE ${t.name} (_pk TEXT PRIMARY KEY, ${list.join(",")})`));
  }
  for (const i of s.indexes ?? []) {
    jobs.push(db.prepare(`CREATE ${i.unique ? "UNIQUE " : ""}INDEX IF NOT EXISTS
      "${rawName(t.name)}:${i.name}" ON ${t.name} (${i.columns.map(ident).join(",")})`));
  }
  return { jobs, ready: true };
}
