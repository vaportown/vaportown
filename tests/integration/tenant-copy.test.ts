// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { copyTenantPage, verifyTenantCopy, type TenantCopyInput,
  type TenantCopyCheckpoint } from "../../packages/adapters/src/tenant-copy.ts";
import { createUserD1Store } from "../../packages/adapters/src/user-d1-store.ts";
import { tenant, seed, seedWide, pass, ledger, hash, value, owner } from "../support/tenant-copy.ts";
import { R2UserBlobAdapter } from "../../packages/adapters/src/r2-blob-store.ts";

async function complete(input: TenantCopyInput) {
  let page: TenantCopyCheckpoint | undefined;
  for (let step = 0; step < 300; step++) {
    page = await copyTenantPage(input, page);
    if (page.phase === "verified") {
      assert.ok(page.receipt);
      await verifyTenantCopy(input, page.receipt);
      return page.receipt;
    }
  }
  throw Error("copy did not complete");
}

it("resumes a snapshot at H, catches the tail and metadata-only changes, then copies writes back", async () => {
  const a = tenant(), b = tenant();
  try {
    const {spec, rows} = await seed(a);
    const forward = pass(a.db, b.db);
    const first = await complete(forward);
    assert.equal(first.headSeq, 5);
    assert.equal(first.tables, 11);
    assert.equal(b.raw.prepare("SELECT hex(data) AS h FROM \"p:plugin:demo:items\" WHERE _pk='a'").get()!.h, "00FF0100");
    assert.equal(b.raw.prepare("SELECT CAST(rank AS TEXT) AS n FROM \"p:plugin:demo:items\" WHERE _pk='a'").get()!.n, "9223372036854775807");
    assert.equal((await createUserD1Store(b.db).pullChanges(0, 10, 4, 5))[2]?.op, "delete");
    const initial = createUserD1Store(a.db);
    const tail = { ...rows[1]!, updatedSeq: 6, deleted: true, envelope: {} };
    await initial.commitSyncBatch({ ledger: { ...ledger(6), watermarkSeq: 2 }, entities: [tail],
      changes: [{ ...tail, serverSeq: 6, op: "delete" }],
      blobRefChanges: { [hash]: { generation:"g1",delta:-1 } }, existingSchemas: new Map([["plugin:demo\0items",spec]]),
      deviceId: "writer", ackedSeq: 5, nowMs: 12 });
    await initial.gcChangelog(2);
    assert.equal(a.raw.prepare("SELECT published_refs FROM _vapor_blob_state WHERE generation='g1'").get()!.published_refs,3);
    await assert.rejects(verifyTenantCopy(forward, first));
    const cutover = pass(a.db, b.db, "catch-up", {base: first});
    const current = await complete(cutover);
    assert.equal(current.headSeq, 6);
    assert.notEqual(current.digest, first.digest);
    assert.equal(b.raw.prepare("SELECT count(*) n FROM \"p:plugin:demo:items\"").get()!.n, 3);
    assert.equal(b.raw.prepare("SELECT min(server_seq) s FROM _vapor_changelog").get()!.s, 2);
    const native = createUserD1Store(b.db);
    await native.upsertDeviceCursor("reader", 6, 200);
    b.raw.exec("UPDATE _vapor_blob_state SET hold_until_ms=500 WHERE generation='g1'");
    await assert.rejects(verifyTenantCopy(cutover, current));
    const back = pass(b.db, a.db, "rollback", {base: current});
    const recovered = await complete(back);
    assert.equal(recovered.headSeq, 6);
    assert.notEqual(recovered.digest, current.digest);
    assert.equal(a.raw.prepare("SELECT acked_seq n FROM _vapor_device_cursors WHERE device_id='reader'").get()!.n, 6);
    assert.equal(a.raw.prepare("SELECT hold_until_ms n FROM _vapor_blob_state WHERE generation='g1'").get()!.n, 500);
  } finally { a.close(); b.close(); }
});

it("rejects a changed or uncertified rollback target without replacing its rows", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    const forward = pass(a.db,b.db);
    const receipt = await complete(forward);
    a.raw.exec("UPDATE _vapor_blob_cleanup SET object_key='changed'");
    const back = pass(b.db,a.db,"rollback",{base:receipt});
    await assert.rejects(verifyTenantCopy(forward,receipt));
    await assert.rejects(complete(back));
    assert.equal(a.raw.prepare("SELECT object_key FROM _vapor_blob_cleanup").get()!.object_key,"changed");
    assert.equal(b.raw.prepare("SELECT object_key FROM _vapor_blob_cleanup").get()!.object_key,"legacy");
    await assert.rejects(copyTenantPage(pass(a.db,b.db,"no-receipt")));
    await assert.rejects(copyTenantPage(pass(a.db,b.db,"stale",{base:{...receipt,headSeq:6}})));
    await assert.rejects(copyTenantPage(pass(a.db,b.db,"foreign",{base:{...receipt,accountId:"wrong"}})));
  } finally { a.close(); b.close(); }
});

it("refuses missing metadata, dangling links and a failed check of the exact object generation", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    const input = pass(a.db,b.db);
    const receipt = await complete(input);
    await assert.rejects(verifyTenantCopy({...input,verifyBlob:async () => false},receipt));
    for (const sql of [
      "UPDATE _vapor_blobs_meta SET bytes=bytes+1 WHERE generation='g1'",
      "UPDATE _vapor_blob_refs SET refs=0 WHERE refs>0",
      "UPDATE _vapor_blob_state SET ready=0 WHERE generation='g1'",
      "DELETE FROM _vapor_blobs_meta WHERE generation='g1'",
    ]) {
      const dest = tenant();
      try {
        a.raw.exec("SAVEPOINT before_test");
        a.raw.exec(sql);
        await assert.rejects(complete(pass(a.db,dest.db)),/could not be verified/);
      } finally { a.raw.exec("ROLLBACK TO before_test; RELEASE before_test"); dest.close(); }
    }
    b.raw.exec(`UPDATE "p:plugin:demo:items" SET data=X'00FF0101' WHERE _pk='a'`);
    await assert.rejects(verifyTenantCopy(input,receipt));
  } finally { a.close(); b.close(); }
});

it("checks the physical tables, validated plugin specification and ledger owner", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    await assert.rejects(copyTenantPage(pass(a.db,b.db,"pass",{accountId:"other"})));
    await assert.rejects(copyTenantPage(pass(a.db,b.db,"pass",{databaseId:"other"})));
    for (const sql of [
      "CREATE TABLE _vapor_future (k TEXT)",
      "CREATE TABLE \"p:plugin:demo:orphan\" (id TEXT)",
      "ALTER TABLE _vapor_blob_state ADD COLUMN unreviewed INTEGER",
      "DROP INDEX \"p:plugin:demo:items:by_title\"",
      "UPDATE _vapor_plugin_schemas SET spec_json=json_set(spec_json,'$.ddl','forbidden')",
      "UPDATE _vapor_plugin_schemas SET spec_json=json_set(spec_json,'$.columns[1].name','unexpected identifier')",
    ]) {
      const dest = tenant();
      try {
        a.raw.exec("SAVEPOINT before_test");
        a.raw.exec(sql);
        await assert.rejects(complete(pass(a.db,dest.db)),/could not be verified/);
      } finally { a.raw.exec("ROLLBACK TO before_test; RELEASE before_test"); dest.close(); }
    }
    assert.equal(b.raw.prepare("SELECT count(*) n FROM sqlite_master").get()!.n,0);
  } finally { a.close(); b.close(); }
});

it("rejects a changed core index before publication even when every row matches", async t => {
  const a = tenant(), b = tenant();
  t.after(() => { a.close(); b.close(); });
  await seed(a);
  const input = pass(a.db, b.db);
  const receipt = await complete(input);
  for (const [reason, sql] of [
    ["missing", "DROP INDEX idx_vapor_entities_seq"],
    ["extra unique", "CREATE UNIQUE INDEX wrong ON _vapor_entities(pk)"],
    ["other key", "DROP INDEX idx_vapor_entities_seq; CREATE INDEX idx_vapor_entities_seq ON _vapor_entities(hlc)"],
    ["other order", "DROP INDEX idx_vapor_device_activity; CREATE INDEX idx_vapor_device_activity ON _vapor_device_cursors(updated_at_ms DESC)"],
    ["other predicate", "DROP INDEX idx_vapor_blob_orphans; CREATE INDEX idx_vapor_blob_orphans ON _vapor_blob_refs(changed_ms) WHERE refs=1"],
  ] as const) await t.test(reason, async () => {
    b.raw.exec("SAVEPOINT fault");
    try {
      b.raw.exec(sql);
      await assert.rejects(verifyTenantCopy(input, receipt), /could not be verified/);
    } finally { b.raw.exec("ROLLBACK TO fault; RELEASE fault"); }
  });
  await verifyTenantCopy(input, receipt);
});

it("rejects inconsistent source projections, pending repairs, and accounting", async t => {
  const a = tenant();
  t.after(a.close);
  await seed(a);
  for (const [reason, sql] of [
    ["missing projection", `DELETE FROM "p:plugin:demo:items" WHERE _pk='a'`],
    ["orphan projection", `INSERT INTO "p:plugin:demo:items"(_pk,title) VALUES('none','other')`],
    ["deleted projection", `INSERT INTO "p:plugin:demo:items"(_pk,title) VALUES('gone','other')`],
    ["different unique value", `UPDATE "p:plugin:demo:items" SET title='wrong' WHERE _pk='a'`],
    ["ready replacement", "UPDATE _vapor_blob_state SET ready=1 WHERE generation='new'"],
    ["unscheduled retirement", "UPDATE _vapor_blob_state SET next_ms=NULL WHERE retiring=1"],
    ["negative bytes", "UPDATE _vapor_entities SET bytes=-1 WHERE pk='a'"],
  ] as const) await t.test(reason, async () => {
    const b = tenant();
    a.raw.exec("SAVEPOINT fault");
    try {
      a.raw.exec(sql);
      await assert.rejects(complete(pass(a.db, b.db)), /could not be verified/);
    } finally { a.raw.exec("ROLLBACK TO fault; RELEASE fault"); b.close(); }
  });
});

it("keeps a changing writer seal from authorizing a page", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    let permit = true;
    const input = pass(a.db,b.db,"pass",{assertFrozen: async () => { if (!permit) throw Error("revoked"); }});
    const first = await copyTenantPage(input);
    b.gate.before = () => { throw Error("generation no longer writable"); };
    await assert.rejects(copyTenantPage(input,first),/no longer writable/);
    assert.equal(b.raw.prepare("SELECT count(*) n FROM _vapor_entities").get()!.n,0);
    permit = false;
    b.gate.before = () => {};
    await assert.rejects(copyTenantPage(input,first),/revoked/);
    permit = true;
    assert.equal((await complete(input)).headSeq,5);
  } finally { a.close(); b.close(); }
});

it("reconstructs additive projections and leaves unrelated actor tables untouched", async () => {
  const a = tenant(), b = tenant();
  try {
    const {spec} = await seed(a);
    b.raw.exec("CREATE TABLE _vapor_route(guard INTEGER); INSERT INTO _vapor_route VALUES(8)");
    const first = await complete(pass(a.db,b.db));
    const next = {...spec,columns:[...spec.columns,{name:"region",type:"TEXT" as const}],
      indexes:[...spec.indexes,{name:"by_region",columns:["region"]}]};
    await createUserD1Store(a.db).commitSyncBatch({ledger:ledger(5),existingSchemas:new Map([["plugin:demo\0items",spec]]),
      schemaMigrations:[next],entities:[],changes:[],deviceId:"",ackedSeq:5,nowMs:23});
    const nextReceipt = await complete(pass(a.db,b.db,"schema",{base:first}));
    assert.notEqual(first.digest,nextReceipt.digest);
    assert.equal(b.raw.prepare("SELECT guard FROM _vapor_route").get()!.guard,8);
    assert.equal(b.raw.prepare('SELECT count(*) n FROM "p:plugin:demo:items" WHERE region IS NULL').get()!.n,4);
    assert.equal(b.raw.prepare("SELECT count(*) n FROM sqlite_master WHERE name='p:plugin:demo:items:by_region'").get()!.n,1);
  } finally { a.close(); b.close(); }
});

async function seedHistory(t: ReturnType<typeof tenant>, after: number) {
  const store = createUserD1Store(t.db);
  if (!after) await store.ensureSchema();
  const rows = Array.from({length:129}, (_, i) => {
    const pk = String(1000+i), hlc = "19000000000000000-0123456789abcdef";
    const envelope = {id:pk, title:"x".repeat(1024)};
    return {namespace:"core" as const, table:"tasks", pk, hlc, envelope, fence:1, colHlcs:{title:hlc},
      updatedSeq:after+i+1, deleted:false, bytes:JSON.stringify(envelope).length};
  });
  const quota = ledger(after+rows.length);
  await store.commitSyncBatch({ledger:after ? quota : {...quota,r2Bytes:0}, entities:rows,
    changes:rows.map(r => ({...r,serverSeq:r.updatedSeq,op:"upsert"})), deviceId:"",ackedSeq:0,nowMs:30});
}

it("round trips guarded D1 and SQLite ports in local workerd with R2, binary, and 64-bit cells", async () => {
  const {createRequire} = await import("node:module");
  const require = createRequire(import.meta.url);
  const wrangler = createRequire(require.resolve("wrangler/package.json"));
  const {Miniflare, convertV4MiniflareOptions} = wrangler("miniflare");
  const {build} = wrangler("esbuild") as typeof import("esbuild");
  const bundle = await build({entryPoints:["tests/support/tenant-copy-worker.ts"],
    bundle:true, format:"esm", platform:"browser", write:false, logLevel:"silent"});
  const mf = new Miniflare(convertV4MiniflareOptions({host:"127.0.0.1",port:0,modules:true,
    script:bundle.outputFiles[0]!.text, compatibilityDate:"2026-04-01", d1Databases:["TENANT"], bindings:owner,
    r2Buckets:["OBJECTS"], durableObjects:{TRIAL:{className:"Trial",useSQLite:true}}}));
  const a = tenant();
  try {
    await seed(a);
    await seedWide(a);
    await seedHistory(a,7);
    const d1 = await mf.getD1Database("TENANT");
    const receipt = await complete(pass(a.db,d1,"snapshot",{pageSize:128}));
    assert.equal(receipt.headSeq,136);
    await new R2UserBlobAdapter(await mf.getR2Bucket("OBJECTS"))
      .put(owner.accountId,hash+"/g1",value,"application/json");
    const response = await mf.dispatchFetch("http://127.0.0.1/");
    assert.equal(response.status,200,response.status === 200 ? undefined : await response.text());
    const result = await response.json();
    assert.equal(result.blocked,true);
    assert.equal(result.d1Blocked,true);
    assert.equal(result.proofs,4);
    assert.equal(result.first,receipt.digest);
    const reverse = await complete(pass(d1,a.db,"after-write",{base:receipt,pageSize:128}));
    assert.notEqual(receipt.digest,reverse.digest);
    assert.equal(result.last,reverse.digest);
    assert.equal(a.raw.prepare("SELECT hold_until_ms n FROM _vapor_blob_state WHERE generation='g1'").get()!.n,888);
    assert.equal(a.raw.prepare("SELECT acked_seq n FROM _vapor_device_cursors").get()!.n,5);
  } finally { a.close(); await mf.dispose(); }
});

it("binds verification to the persisted migration identity and rechecks a lost final reply", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    const input = pass(a.db,b.db);
    const receipt = await complete(input);
    const other = "different-pass";
    await assert.rejects(verifyTenantCopy({...input,migrationId:other},{...receipt,migrationId:other}));
    const retry = await copyTenantPage(input);
    assert.deepEqual(retry.receipt, receipt);
    b.raw.exec("UPDATE _vapor_blob_state SET hold_until_ms=500 WHERE generation='g1'");
    await assert.rejects(copyTenantPage(input));
  } finally { a.close(); b.close(); }
});

it("compares retained changes with the field clocks sent on catch-up", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    // An untracked clock carries a storage-only prefix on the entity.
    a.raw.exec(`UPDATE _vapor_entities SET col_hlcs_json=json_object('~u:title',hlc) WHERE updated_seq=1`);
    await complete(pass(a.db,b.db));
    a.raw.exec(`UPDATE _vapor_changelog SET col_hlcs_json=json_object('title','19000000000000009-0123456789abcdef')
      WHERE server_seq=1`);
    const c = tenant();
    try { await assert.rejects(complete(pass(a.db,c.db)), /could not be verified/); }
    finally { c.close(); }
  } finally { a.close(); b.close(); }
});

it("cannot certify a hole in the retained tail, duplicate sequence, or invalid cursor", async () => {
  const a = tenant();
  try {
    await seed(a);
    for (const sql of [
      "DELETE FROM _vapor_changelog WHERE server_seq=3",
      "DELETE FROM _vapor_entities WHERE updated_seq=3",
      "UPDATE _vapor_changelog SET pk='another' WHERE server_seq=2",
      "UPDATE _vapor_entities SET fence=fence+1 WHERE updated_seq=2",
      "UPDATE _vapor_entities SET envelope_json=json_set(envelope_json,'$.title','changed') WHERE updated_seq=2",
      "UPDATE _vapor_changelog SET op='upsert' WHERE server_seq=3",
      "UPDATE _vapor_changelog SET col_hlcs_json='invalid' WHERE server_seq=3",
      "UPDATE _vapor_entities SET updated_seq=3 WHERE updated_seq=2",
      "UPDATE _vapor_device_cursors SET updated_at_ms=-1",
      "UPDATE _vapor_device_cursors SET device_id=''",
      "UPDATE _vapor_blob_refs SET refs=2 WHERE refs=4",
    ]) {
      const b = tenant();
      try {
        a.raw.exec("SAVEPOINT original");
        a.raw.exec(sql);
        await assert.rejects(complete(pass(a.db,b.db)),/could not be verified/,sql);
      } finally { a.raw.exec("ROLLBACK TO original; RELEASE original"); b.close(); }
    }
  } finally { a.close(); }
});

it("rejects a null key, wrong field type, or unsupported primary collation before issuing a receipt", async () => {
  const a = tenant();
  try {
    await seed(a);
    for (const sql of [
      "UPDATE \"p:plugin:demo:items\" SET _pk=NULL WHERE _pk='a'",
      "ALTER TABLE _vapor_device_cursors RENAME TO prior; CREATE TABLE _vapor_device_cursors(device_id TEXT PRIMARY KEY,acked_seq TEXT NOT NULL,updated_at_ms INTEGER NOT NULL)",
      "ALTER TABLE _vapor_device_cursors RENAME TO prior; CREATE TABLE _vapor_device_cursors(device_id TEXT COLLATE NOCASE PRIMARY KEY,acked_seq INTEGER NOT NULL,updated_at_ms INTEGER NOT NULL)",
    ]) {
      const b = tenant();
      try {
        a.raw.exec("SAVEPOINT original");
        a.raw.exec(sql);
        await assert.rejects(complete(pass(a.db,b.db)),/could not be verified/,sql);
      } finally { a.raw.exec("ROLLBACK TO original; RELEASE original"); b.close(); }
    }
  } finally { a.close(); }
});

it("copies a page of entities and history in statement-sized chunks under one checkpoint", async () => {
  const a = tenant(), b = tenant(), c = tenant();
  try {
    await seedHistory(a,0);
    const {pageSize: _pageSize, ...input} = pass(a.db,b.db,"many");
    const start = await copyTenantPage(input);
    const count = (table: string) => b.raw.prepare("SELECT count(*) n FROM "+table).get()!.n;
    b.gate.after = () => { throw Error("lost reply"); };
    await assert.rejects(copyTenantPage(input,start),/lost reply/);
    assert.equal(count("_vapor_entities"),128);
    b.gate.after = () => {};
    let page = await copyTenantPage(input,start);
    assert.equal(count("_vapor_entities"),129);
    for (let i = 0; i < 3 && !count("_vapor_changelog"); i++) page = await copyTenantPage(input,page);
    assert.equal(count("_vapor_changelog"),128);
    const proof = await complete(input);
    const small = await complete(pass(a.db,c.db,"small",{pageSize:7}));
    assert.equal(proof.digest,small.digest);
    b.raw.exec("UPDATE _vapor_changelog SET envelope_json='{}' WHERE server_seq=128");
    await assert.rejects(verifyTenantCopy(input,proof),/could not be verified/);
  } finally { a.close(); b.close(); c.close(); }
});

it("caps the wire size and bind count on wide and large projections and refuses an oversized row", async () => {
  const a = tenant(), b = tenant(), c = tenant();
  try {
    await seed(a);
    await seedWide(a);
    await complete(pass(a.db,b.db,"wide",{pageSize:1000}));
    assert.equal(b.raw.prepare('SELECT sum(length(data)) n FROM "p:plugin:demo:items"').get()!.n,420004);
    assert.equal(b.raw.prepare('SELECT field63 n FROM "p:plugin:demo:wide" WHERE _pk=\'b\'').get()!.n,"w");
    a.raw.exec(`UPDATE "p:plugin:demo:items" SET data=zeroblob(225000) WHERE _pk='b'`);
    await assert.rejects(complete(pass(a.db,c.db,"oversized",{pageSize:1000})),/could not be verified/);
    assert.equal(a.raw.prepare('SELECT sum(length(data)) n FROM "p:plugin:demo:items"').get()!.n,505004);
  } finally { a.close(); b.close(); c.close(); }
});

it("persists a page cursor independent of the receipt property's serialization order", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    const receipt = await complete(pass(a.db,b.db));
    const reverse = pass(b.db,a.db,"reverse",{base:receipt});
    const start = await copyTenantPage(reverse);
    const sorted = JSON.parse(JSON.stringify(receipt,Object.keys(receipt).sort()));
    const resumed = await copyTenantPage({...reverse,base:sorted},start);
    assert.ok(resumed.revision > start.revision);
  } finally { a.close(); b.close(); }
});

it("keeps damaged metadata private and stops when the durable page record changes", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    const input = pass(a.db,b.db);
    const first = await copyTenantPage(input);
    b.raw.exec("UPDATE _vapor_copy SET state=json_set(state,'$.revision',100)");
    await assert.rejects(copyTenantPage(input,first), /could not be verified/);
    assert.equal(b.raw.prepare("SELECT count(*) n FROM _vapor_entities").get()!.n,0);
    a.raw.exec("UPDATE _vapor_plugin_schemas SET spec_json='sample-private-metadata'");
    const dest = tenant();
    try { await assert.rejects(complete(pass(a.db,dest.db)),/^Error: Tenant copy could not be verified\.$/); }
    finally { dest.close(); }
  } finally { a.close(); b.close(); }
});

it("refuses an undercharged blob ledger or an invalid retiring generation", async () => {
  const a = tenant();
  try {
    await seed(a);
    for (const sql of [
      "UPDATE _vapor_ledger SET state=json_set(state,'$.r2Bytes',0)",
      "UPDATE _vapor_blob_cleanup SET bytes=bytes+1",
      "UPDATE _vapor_blob_refs SET changed_seq=1000 WHERE refs=0",
      "DELETE FROM _vapor_blob_refs WHERE refs=0",
      "UPDATE _vapor_blob_state SET next_ms=9 WHERE generation='g1'",
      "UPDATE _vapor_blob_state SET published_refs=3 WHERE generation='g1'",
      "UPDATE _vapor_blob_state SET published_refs=1 WHERE retiring=1",
      "DELETE FROM _vapor_blobs_meta WHERE generation='old'",
      "UPDATE _vapor_blob_repairs SET source_generation='other'",
      "UPDATE _vapor_blob_state SET managed=1 WHERE generation='old'",
      "UPDATE _vapor_blob_state SET sha256='invalid' WHERE retiring=1",
      "UPDATE _vapor_blob_state SET generation='invalid generation' WHERE retiring=1",
      "UPDATE _vapor_blob_state SET managed=0 WHERE retiring=1",
    ]) {
      const b = tenant();
      try {
        a.raw.exec("SAVEPOINT original");
        a.raw.exec(sql);
        await assert.rejects(complete(pass(a.db,b.db)),/could not be verified/,sql);
      } finally { a.raw.exec("ROLLBACK TO original; RELEASE original"); b.close(); }
    }
  } finally { a.close(); }
});

it("refuses a row-only checkpoint restore before resuming, committing, or publishing a copy", async t => {
  for (const stage of ["resume", "commit", "publish"]) await t.test(stage, async () => {
    const a = tenant(), b = tenant();
    try {
      await seed(a);
      const input = pass(a.db,b.db);
      const restore = () => b.raw.exec(`ALTER TABLE _vapor_copy RENAME TO restored;
        CREATE TABLE _vapor_copy AS SELECT * FROM restored; DROP TABLE restored`);
      if (stage === "publish") {
        const receipt = await complete(input);
        restore();
        await assert.rejects(verifyTenantCopy(input,receipt));
        return;
      }
      const start = await copyTenantPage(input);
      if (stage === "commit") b.gate.before = restore;
      else restore();
      await assert.rejects(copyTenantPage(input,start));
      assert.equal(b.raw.prepare("SELECT count(*) n FROM _vapor_copy").get()!.n,1);
      assert.equal(b.raw.prepare("SELECT count(*) n FROM _vapor_entities").get()!.n,0);
    } finally { a.close(); b.close(); }
  });
});

it("rolls back an interrupted page and rejects a stale compare-and-swap before touching rows", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    const input = pass(a.db,b.db);
    const first = await copyTenantPage(input);
    const state = () => String(b.raw.prepare("SELECT state FROM _vapor_copy").get()!.state);
    const before = state();
    // Inject a constraint failure after the continuation write but before its rows commit.
    b.raw.exec(`CREATE TRIGGER fixture_failure BEFORE INSERT ON _vapor_entities
      BEGIN SELECT RAISE(ABORT,'interrupted'); END`);
    await assert.rejects(copyTenantPage(input,first),/interrupted/);
    assert.equal(state(),before);
    b.raw.exec("DROP TRIGGER fixture_failure");
    b.gate.before = () => {
      b.raw.exec("UPDATE _vapor_copy SET state=state||' '");
      b.gate.before = () => {};
    };
    await assert.rejects(copyTenantPage(input,first),/NOT NULL/);
    assert.equal(b.raw.prepare("SELECT count(*) n FROM _vapor_entities").get()!.n,0);
    assert.equal((await complete(input)).headSeq,5);
  } finally { a.close(); b.close(); }
});

it("requires both physical copies to fit the SQL limit before issuing or using a receipt", async () => {
  const a = tenant(), b = tenant();
  try {
    await seed(a);
    const input = pass(a.db,b.db);
    const receipt = await complete(input);
    for (const t of [a,b]) {
      t.gate.physicalBytes = 524288001;
      await assert.rejects(verifyTenantCopy(input, receipt), /could not be verified/);
      await assert.rejects(copyTenantPage(input), /could not be verified/);
      t.gate.physicalBytes = 524288000;
      await verifyTenantCopy(input, receipt);
    }
  } finally { a.close(); b.close(); }
});
