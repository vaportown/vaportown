// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Offline maintenance only. The routing owner must supply ports that enforce
// a frozen source and an inactive destination in every SQL batch. The source
// is never written. A new sealed pass reconciles the entire key space, since
// cursor, retention and quota changes need not advance the changelog.
import { isValidSha256Hex, SYNC_D1_MAX_BYTES, SYNC_R2_MAX_BYTES, type PluginTableSpec, type SyncBlobReference, type SyncOp,
  type UserD1DatabasePort as DB, type UserD1PreparedStatementPort as Statement } from "@vaportown/contracts";
import { readTenantLedger, USER_D1_SCHEMA_STATEMENTS } from "./user-d1-store.js";
import { check, commit, pageLimit, parse, query, readPage, reconcile, type Row } from "./tenant-copy/rows.js";
import { checkTable, emptyTarget, inventory, prepareProjection, tableAt } from "./tenant-copy/schema.js";
import { checkResources, extend, type ResourceCheck } from "./tenant-copy/proof.js";

interface Identity {
  readonly accountId: string;
  readonly databaseId: string;
  readonly migrationId: string;
}

export interface TenantCopyReceipt extends Identity {
  readonly headSeq: number;
  readonly digest: string;
  readonly tables: number;
  readonly rows: number;
}

export interface TenantCopyInput extends Identity {
  readonly source: DB;
  readonly target: DB;
  readonly pageSize?: number;
  /** Required to reconcile an already populated inactive target. */
  readonly base?: TenantCopyReceipt;
  readonly assertFrozen: () => Promise<void>;
  readonly verifyBlob: (ref: { accountId:string; sha256:string; generation:string; bytes:number; mime:string }) => Promise<boolean>;
  readonly validatePluginTableSpec: (spec: PluginTableSpec) => { ok: boolean };
  readonly storedBlobReferences: (row: Pick<SyncOp,"namespace"|"table"|"pk">,
    envelope: Record<string,unknown>) => ReadonlyMap<string,SyncBlobReference> | null;
}

export interface TenantCopyCheckpoint {
  readonly migrationId: string;
  readonly headSeq: number;
  readonly revision: number;
  readonly phase: "preflight" | "copy" | "verify" | "verified";
  readonly receipt?: TenantCopyReceipt;
}

interface Cursor extends Identity {
  headSeq: number;
  watermark: number;
  ledgerDigest: string;
  base: string | null;
  revision: number;
  phase: TenantCopyCheckpoint["phase"];
  receipt?: TenantCopyReceipt;
  digest: string;
  rows: number;
  tables: number;
  pluginAfter: string[];
  after: Row;
  prepared: boolean;
  resources: ResourceCheck;
}

// The first condition is evaluated on the actual target digest, before any
// tenant row is modified, including on the way back to the former source.
export function compatibleTarget(state: {
  owner: boolean;
  fresh: boolean;
  certified: string | null;
  target: string;
  sourceHead: number;
  baseHead: number;
  samePass: boolean;
}) {
  if (!state.owner || state.samePass) return false;
  if (state.fresh) return state.certified === null;
  return state.certified !== null && state.target === state.certified && state.sourceHead >= state.baseHead;
}

function owner(x: Identity, y: Identity) {
  return x.accountId === y.accountId && x.databaseId === y.databaseId;
}

async function fingerprint(base?: TenantCopyReceipt) {
  if (!base) return null;
  return extend("base", [base.accountId, base.databaseId, base.migrationId, base.headSeq,
    base.digest, base.tables, base.rows]);
}

function restart(c: Cursor, phase: Cursor["phase"]) {
  Object.assign(c, { phase, digest: "vapor-tenant-v1", tables: 0, rows: 0, pluginAfter: [], after: [], prepared: false });
}

async function initial(input: TenantCopyInput): Promise<Cursor> {
  const {accountId,databaseId,migrationId,source,base} = input;
  check(await inventory(source));
  const ledger = await readTenantLedger(source);
  check(ledger && ledger.accountId === accountId && ledger.d1DatabaseId === databaseId &&
    ledger.d1Bytes <= SYNC_D1_MAX_BYTES && ledger.r2Bytes <= SYNC_R2_MAX_BYTES);
  return { accountId, databaseId, migrationId, headSeq: ledger.headSeq, watermark: ledger.watermarkSeq,
    ledgerDigest: await extend("ledger", ledger), base: await fingerprint(base),
    phase: base ? "preflight" : "copy", revision: 0, rows: 0, tables: 0,
    digest: "vapor-tenant-v1", pluginAfter: [], after: [], prepared: false,
    resources: {nextSeq: Math.max(1, ledger.watermarkSeq), projections: 0, links: 0,sum:"0", unallocated:ledger.r2Bytes} };
}

// A row-only restore can preserve the checksum but lose the singleton and
// NOT NULL constraints that make the checkpoint compare-and-swap atomic.
const copySchema = `CREATE TABLE _vapor_copy
      (id INTEGER PRIMARY KEY CHECK(id=1),state TEXT NOT NULL)`;
const copyTable = "SELECT 1 FROM sqlite_master WHERE type='table' AND name='_vapor_copy'";
function intactCheckpoint() {
  return `EXISTS (${copyTable} AND sql=?) AND
    (SELECT count(*) FROM (SELECT 1 FROM _vapor_copy LIMIT 2))=1`;
}

async function saved(target: DB, required: boolean) {
  // Only a new pass can start without a checkpoint. On every continuation
  // read the schema and state in one guarded query.
  if (!required && !(await query(target,copyTable)).length) return undefined;
  const [row] = await query<{state: string}>(target,
    `SELECT state FROM _vapor_copy WHERE id=1 AND ${intactCheckpoint()}`,copySchema);
  check(row && typeof row.state === "string" && row.state.length <= 32000);
  const record = parse<Cursor & {checksum: string}>(row.state);
  check(record && typeof record.checksum === "string");
  const {checksum,...cursor} = record;
  // Detect an interrupted restore or accidental cursor corruption before
  // using its table position. The storage guard provides authorization.
  check(checksum === await extend("cursor-v1",cursor));
  return {raw: row.state, cursor};
}

async function start(input: TenantCopyInput, c: Cursor) {
  const { target, base } = input;
  if (base) {
    check(owner(input,base) && input.migrationId !== base.migrationId && isValidSha256Hex(base.digest));
    check(c.headSeq >= base.headSeq && await inventory(target));
    const old = await readTenantLedger(target);
    check(old && old.accountId === input.accountId && old.d1DatabaseId === input.databaseId && old.headSeq === base.headSeq);
    return [];
  }
  check(compatibleTarget({ owner:true, fresh:await emptyTarget(target), certified:null,
    target:"", sourceHead:c.headSeq, baseHead:0, samePass:false }));
  return USER_D1_SCHEMA_STATEMENTS.map(sql => target.prepare(sql));
}

async function finishPass(input: TenantCopyInput, c: Cursor) {
  const { source, target, base } = input;
  if (c.phase === "preflight") {
    check(base && base.tables === c.tables && base.rows === c.rows);
    check(compatibleTarget({ owner:owner(input,base), fresh:false, certified:base.digest,
      target:c.digest, sourceHead:c.headSeq, baseHead:base.headSeq, samePass:c.migrationId === base.migrationId }));
    restart(c,"copy");
  } else if (c.phase === "copy") {
    check(await inventory(target));
    restart(c,"verify");
  } else {
    check(c.resources.nextSeq === c.headSeq + 1 && c.resources.projections === 0 &&
      c.resources.links === 0 && c.resources.sum === "0");
    for (const db of [source,target]) {
      check(await inventory(db) && await extend("ledger",await readTenantLedger(db)) === c.ledgerDigest);
      // A matching logical ledger can hide different index and page costs.
      // Require room for both copies, including the one held for rollback.
      const result = await db.prepare("SELECT 1").all();
      const bytes = result.meta.size_after;
      check(result.success && typeof bytes === "number" && Number.isSafeInteger(bytes) &&
        bytes > 0 && bytes <= SYNC_D1_MAX_BYTES);
    }
    c.phase = "verified";
    c.receipt = { accountId:c.accountId, databaseId:c.databaseId, migrationId:c.migrationId,
      headSeq:c.headSeq, digest:c.digest, rows:c.rows, tables:c.tables };
  }
}

async function step(input: TenantCopyInput, c: Cursor): Promise<Statement[]> {
  const { source, target } = input;
  const read = c.phase === "preflight" ? target : source;
  const t = await tableAt(input,read,c.tables,c.pluginAfter);
  if (!t) {
    await finishPass(input,c);
    return [];
  }
  const limit = pageLimit(t,input.pageSize);
  if (!c.after.length) {
    await checkTable(read,t);
    if (c.phase === "copy" && t.spec && !c.prepared) {
      const {jobs,ready} = await prepareProjection(target,t,limit);
      c.prepared = ready;
      return jobs;
    }
    if (c.phase !== "preflight") await checkTable(target,t);
    if (c.phase !== "copy") c.digest = await extend(c.digest, [t.name,t.columns]);
  }
  const page = await readPage(read,t,c.after,limit);
  if (c.phase === "copy") {
    const dst = await readPage(target,t,c.after,limit);
    if (page.length || dst.length) {
      const {jobs,after} = reconcile(target,t,page,dst);
      check(after.length);
      c.after = after;
      return jobs;
    }
  } else {
    if (c.phase === "verify") {
      const dst = await readPage(target,t,c.after,limit);
      check(JSON.stringify(page) === JSON.stringify(dst));
      await checkResources(input,t,page,c.headSeq,c.watermark,c.resources);
    }
    for (const row of page) c.digest = await extend(c.digest,row);
    c.rows += page.length;
    if (page.length) {
      c.after = page.at(-1)!.slice(0,t.keys);
      return [];
    }
  }
  if (t.spec) c.pluginAfter = [t.spec.namespace,t.spec.table];
  c.tables++;
  c.after = [];
  c.prepared = false;
  return [];
}

async function guard(input: TenantCopyInput) {
  check(input.source !== input.target && input.accountId && input.databaseId && input.migrationId &&
    (input.pageSize === undefined || (Number.isSafeInteger(input.pageSize) && input.pageSize > 0)));
  await input.assertFrozen();
}

function checkpoint(c: Cursor): TenantCopyCheckpoint {
  return { migrationId:c.migrationId, headSeq:c.headSeq, phase:c.phase, revision:c.revision,
    ...(c.receipt && {receipt:c.receipt}) };
}

/** Each page and its continuation commit together. The caller's checkpoint
 * never supplies a key, a table name or a skip count, even after a lost reply. */
export async function copyTenantPage(input: TenantCopyInput, previous?: TenantCopyCheckpoint): Promise<TenantCopyCheckpoint> {
  await guard(input);
  const {target,migrationId} = input;
  const record = await saved(target,previous !== undefined);
  const old = record?.cursor;
  let c: Cursor;
  let jobs: Statement[];
  if (old?.migrationId === migrationId) {
    check(owner(input,old) && old.base === await fingerprint(input.base));
    if (previous) check(previous.migrationId === migrationId && previous.revision <= old.revision);
    if (old.phase === "verified") {
      check(old.receipt);
      await verifyTenantCopy(input,old.receipt);
      return checkpoint(old);
    }
    c = old;
    jobs = await step(input,c);
  } else {
    check(!previous && (!old || (old.phase === "verified" && owner(input,old))));
    c = await initial(input);
    jobs = await start(input,c);
  }
  c.revision++;
  const next = JSON.stringify({...c,checksum:await extend("cursor-v1",c)});
  check(next.length <= 32000);
  if (record) {
    // Recheck in the write transaction. A changed schema must abort even
    // if the restored table would accept a NULL or a second row.
    jobs.unshift(target.prepare(`INSERT OR REPLACE INTO _vapor_copy(id,state)
      VALUES(1,CASE WHEN ${intactCheckpoint()} THEN (SELECT ? FROM _vapor_copy WHERE id=1 AND state=?)
        ELSE json('invalid checkpoint') END)`).bind(copySchema,next,record.raw));
  } else {
    jobs.unshift(target.prepare(copySchema),
      target.prepare("INSERT INTO _vapor_copy(id,state) VALUES(1,?)").bind(next));
  }
  await input.assertFrozen();
  await commit(target,jobs);
  return checkpoint(c);
}

/** Independent read-only replay immediately before handing the frozen ports
 * back to the routing owner. A prior certificate cannot authorize new bytes. */
export async function verifyTenantCopy(input: TenantCopyInput, receipt: TenantCopyReceipt): Promise<void> {
  await guard(input);
  const c = await initial(input);
  check(owner(c,receipt) && c.migrationId === receipt.migrationId && c.headSeq === receipt.headSeq);
  const stored = (await saved(input.target,true))?.cursor;
  check(stored && stored.phase === "verified" && stored.receipt && owner(stored.receipt,input) &&
    stored.migrationId === input.migrationId && stored.receipt.migrationId === input.migrationId &&
    stored.base === c.base && stored.receipt.digest === receipt.digest);
  restart(c,"verify");
  while (c.phase === "verify") await step(input,c);
  await input.assertFrozen();
  check(c.receipt?.digest === receipt.digest && c.rows === receipt.rows && c.tables === receipt.tables);
}
