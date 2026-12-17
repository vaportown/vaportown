// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { createTenantDirectory, createUserD1Store, connectTenant, TenantStateUnavailable } from "../../packages/adapters/src/index.ts";
import { guardedTenant, nativeSql } from "../../packages/adapters/src/tenant-sql.ts";
import { tenantMove } from "../../packages/adapters/src/tenant-move.ts";
import { storedBlobReferences, validatePluginTableSpec } from "../../packages/domain/src/index.ts";
import { blobRelay, note, sample, digest, sha } from "../support/blob-relay.ts";
import type { TenantCopyCheckpoint, TenantCopyInput, TenantCopyReceipt } from "../../packages/adapters/src/tenant-copy.ts";

async function setup() {
  const r = await blobRelay(true);
  assert.equal((await r.put()).status,200);
  assert.equal((await r.push([note(1),note(2,"another","b")])).status,200);
  const original = r.ledger();
  const directory = createTenantDirectory(r.controlDb);
  const d1 = await r.tenantPort();
  const native = nativeSql(r.storage);
  const owner = { accountId:r.accountId,databaseId:r.databaseId };
  const faults = { failProof:false, dropReply:false,
    beforeSwap: undefined as undefined | ((prior:string) => Promise<void>) };
  const dir = {
    lookup: (id: string) => directory.lookup(id),
    async swap(id:string, prior:string, next:string) {
      await faults.beforeSwap?.(prior);
      await directory.swap(id,prior,next);
      if (faults.dropReply) { faults.dropReply=false; throw new Error("lost reply"); }
    },
  };
  const move = (fromKey:string, generation:number, base?: TenantCopyReceipt) =>
    tenantMove({ ...owner, d1, native, fromKey, directory:dir,
      ...(base ? {base} : {}), pageSize:1,
      migrationId:"00000000-0000-4000-8000-" + String(generation).padStart(12,"0"),
      validatePluginTableSpec, storedBlobReferences,
      async verifyBlob(ref: Parameters<TenantCopyInput["verifyBlob"]>[0]) {
        const object = await r.blobs.get(ref.accountId,ref.sha256+"/"+ref.generation);
        return !faults.failProof && !!object && object.bytes.byteLength === ref.bytes &&
          object.contentType === ref.mime && sha(object.bytes) === ref.sha256;
      },
    });
  return {r, original, directory, move, faults, d1, native};
}

async function copy(move: ReturnType<typeof tenantMove>, page?: TenantCopyCheckpoint) {
  for (let i=0; i<128; i++) {
    page=await move.page(page);
    if (page.receipt) return page.receipt;
  }
  throw Error("missing receipt");
}

it("keeps an absent or stale route distinct from a rejected plugin edit", async t => {
  const { r, d1 } = await setup();
  t.after(r.close);
  const grant = { accountId:r.accountId, databaseId:r.databaseId, generation:r.databaseId, phase:"active" } as const;
  const guarded = guardedTenant(d1, grant);
  const change = guarded.prepare("UPDATE _vapor_device_cursors SET acked_seq=1 WHERE device_id='one'");
  for (const sql of ["UPDATE _vapor_route SET phase='frozen'", "DELETE FROM _vapor_route"]) {
    r.db.exec(sql);
    await assert.rejects(guarded.batch([change]), TenantStateUnavailable);
    assert.equal(r.db.prepare("SELECT acked_seq FROM _vapor_device_cursors WHERE device_id='one'").get()!.acked_seq, 0);
  }
});

it("rejects a stale prepared batch after a row-only restore loses the route constraints", async t => {
  const { r, d1 } = await setup();
  t.after(r.close);
  const db = guardedTenant(d1, { accountId:r.accountId, databaseId:r.databaseId, generation:r.databaseId, phase:"active" });
  const write = db.prepare("UPDATE _vapor_device_cursors SET acked_seq=2 WHERE device_id='one'");
  r.db.exec(`ALTER TABLE _vapor_route RENAME TO before_restore;
    CREATE TABLE _vapor_route AS SELECT * FROM before_restore;
    UPDATE _vapor_route SET phase='frozen'`);
  await assert.rejects(db.batch([write]), TenantStateUnavailable);
  assert.equal(r.db.prepare("SELECT count(*) n FROM _vapor_route").get()!.n, 1);
  r.db.exec("INSERT INTO _vapor_route SELECT * FROM before_restore");
  await assert.rejects(db.batch([write]), TenantStateUnavailable);
  r.db.exec("UPDATE _vapor_route SET phase='active'");
  await assert.rejects(db.batch([write]), TenantStateUnavailable);
  r.db.exec("DELETE FROM _vapor_route WHERE rowid=2; UPDATE _vapor_route SET generation=NULL");
  await assert.rejects(db.batch([write]), TenantStateUnavailable);
  assert.equal(r.db.prepare("SELECT acked_seq FROM _vapor_device_cursors WHERE device_id='one'").get()!.acked_seq, 0);
});

it("rejects contradictory native routes after a partial restore, even with an active match", async t => {
  const { r, move } = await setup();
  t.after(r.close);
  const forward = move(r.databaseId, 50);
  const key = await forward.finish(await copy(forward), "activate");
  const open = await connectTenant(r.accountId,key,r.provisioner,r.storage,true);
  r.local.exec(`ALTER TABLE _vapor_route RENAME TO before_restore;
    CREATE TABLE _vapor_route AS SELECT * FROM before_restore;
    INSERT INTO _vapor_route SELECT * FROM before_restore;
    UPDATE _vapor_route SET phase='frozen' WHERE rowid=2`);
  await assert.rejects(open!.store.upsertDeviceCursor("one", 2, r.state.now), TenantStateUnavailable);
  r.restart();
  assert.equal((await r.push([note(3, "blocked", "new")])).status, 503);
  r.local.exec("DELETE FROM _vapor_route WHERE rowid=2; UPDATE _vapor_route SET slot=0");
  await assert.rejects(open!.store.upsertDeviceCursor("one", 2, r.state.now), TenantStateUnavailable);
  r.restart();
  assert.equal((await r.push([note(3, "blocked", "new")])).status, 503);
  assert.equal(r.local.prepare("SELECT count(*) n FROM _vapor_entities").get()!.n, 2);
});

it("keeps schema conflicts permanent on guarded D1, native, and restored D1", async t => {
  const { r, move } = await setup();
  t.after(r.close);
  const target = { namespace: "plugin:notes", table: "items" };
  assert.equal((await r.migrate({ ...target, columns: [{ name: "title", type: "TEXT", nullable: false }],
    indexes: [{ name: "by_title", columns: ["title"], unique: true }] })).status, 200);
  const item = (seq: number, title: string) => ({
    ...note(seq), ...target, pk: "memo-" + seq, envelope: {}, changedCols: { title },
  });
  assert.equal((await r.push([item(3, "first")])).status, 200);
  async function check(seq: number) {
    r.restart();
    const failure = await r.push([item(seq, "first")]);
    assert.equal(failure.status, 409);
    assert.deepEqual(await failure.json(), { ok: false, error: { code: "SCHEMA_CONSTRAINT" } });
    const accepted = await r.push([item(seq, "title-" + seq)]);
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).serverSeq, seq);
  }
  await check(4);
  const forward = move(r.databaseId, 51);
  const proof = await copy(forward);
  const hosted = await forward.finish(proof, "activate");
  await check(5);
  const back = move(hosted, 52, proof);
  await back.finish(await copy(back), "activate");
  await check(6);
});

it("leaves a verified copy paused when the final action is unknown", async t => {
  const {r,move,directory} = await setup();
  t.after(r.close);
  const trial = move(r.databaseId, 1);
  const receipt = await copy(trial);
  for (const action of ["", "actvate", null, undefined, 1]) {
    await assert.rejects(trial.finish(receipt, action as "activate"));
    assert.equal(await directory.lookup(r.accountId), trial.paused);
    assert.equal(r.local.prepare("SELECT phase FROM _vapor_route").get()!.phase, "staging");
    assert.equal(r.db.prepare("SELECT phase FROM _vapor_route").get()!.phase, "frozen");
  }
  assert.equal(await trial.finish(receipt, "activate"), trial.destination);
});

it("refuses to reissue an older writer's generation after a round trip", async t => {
  const {r,move,directory} = await setup();
  t.after(r.close);
  const first = move(r.databaseId, 1);
  const snapshot = await copy(first);
  const hosted = await first.finish(snapshot, "activate");
  const stale = (await connectTenant(r.accountId, hosted, r.provisioner, r.storage, true))!.store;
  let home = hosted, restored = snapshot;
  for (const generation of [2, 3, 4]) {
    const next = move(home, generation, restored);
    restored = await copy(next);
    home = await next.finish(restored, "activate");
  }
  await assert.rejects(move(home, 1, restored).page());
  assert.equal(await directory.lookup(r.accountId), home);
  await assert.rejects(stale.upsertDeviceCursor("stale", 1, r.state.now));
  const next = move(home, 5, restored);
  assert.equal(await next.finish(await copy(next), "activate"), next.destination);
  await assert.rejects(stale.upsertDeviceCursor("stale", 1, r.state.now));
});

it("resumes at H, accounts for the tail, and restores recent native writes before rollback",async t => {
  const {r,original,directory,move,faults,native} = await setup();
  t.after(r.close);
  const first = move(r.databaseId,1);
  faults.dropReply=true;
  await assert.rejects(first.page(), /lost reply/);
  assert.equal(await directory.lookup(r.accountId),first.paused);
  const a=await first.page();
  // The old actor retains its prepared port. Freezing fenced it too.
  assert.equal((await r.push([note(3,"too early","c")])).status,503);
  assert.deepEqual(r.ledger(),original);
  const receipt=await copy(first,a);
  const restored = await first.finish(receipt,"resume");
  r.restart();
  assert.equal((await r.push([note(3,"tail","c")])).status,200);
  const afterTail=r.ledger();
  assert.equal(afterTail.headSeq,3);
  const second=move(restored,2,receipt);
  const certified=await copy(second);
  faults.dropReply=true;
  await assert.rejects(second.finish(certified,"activate"),/lost reply/);
  const key=await second.finish(certified,"activate");
  assert.equal(key,second.destination);
  assert.equal(await directory.lookup(r.accountId),key);
  r.restart();
  r.state.calls=0;
  assert.equal((await r.pull(0,"two")).status,200);
  assert.equal(await (await r.get()).text(),sample);
  assert.equal((await r.push([note(4,"new native edit","d")])).status,200);
  r.restart();
  assert.equal((await r.pull(4)).status,200);
  assert.equal((await r.put()).status,200);
  assert.equal(r.state.calls,0);
  assert.deepEqual(r.ledger(),afterTail);
  const latest=await createUserD1Store(native).loadLedger();
  assert.equal(latest?.headSeq,4);
  assert.equal(latest?.r2Bytes,sample.length);
  assert.equal(r.state.writes,1);
  assert.equal(r.state.deleted.length,0);
  for(const db of [r.local,r.db]){
    assert.equal(db.prepare("SELECT count(*) n FROM _vapor_blobs_meta WHERE sha256=?").get(digest)!.n,1);
    assert.ok(!JSON.stringify(db.prepare("SELECT * FROM _vapor_entities").all()).includes("x".repeat(512)));
  }
  const stale=await connectTenant(r.accountId,key,r.provisioner,r.storage,true);
  const back=move(key,3,certified);
  const result=await copy(back);
  assert.equal(result.headSeq,4);
  await assert.rejects(stale!.store.upsertDeviceCursor("one",1,r.state.now));
  await back.finish(result,"activate");
  await assert.rejects(second.finish(certified,"activate"));
  assert.deepEqual(r.ledger(),latest);
  r.restart();
  const pull=await r.pull(3,"two");
  assert.equal(pull.status,200);
  assert.equal((await pull.json()).changes[0].envelope.value,"new native edit");
  assert.equal(await (await r.get()).text(),sample);
});

it("refuses a stale native decision when a metadata write intervenes at the same head",async t => {
  const {r,move}=await setup();
  t.after(r.close);
  const trial=move(r.databaseId,9);
  const key=await trial.finish(await copy(trial),"activate");
  const actor=async () => (await connectTenant(r.accountId,key,r.provisioner,r.storage,true))!.store;
  assert.equal((await r.pull(0)).status, 200);
  const paused=await actor(), current=await actor();
  const old=await paused.loadLedger();
  assert.ok(old);
  await current.upsertDeviceCursor("two",1,r.state.now);
  // Simulate a paused request resuming after a newer decision. The group
  // did not move and the logical head did not change.
  await assert.rejects(paused.saveLedger({...old, monthlyBlobPuts:0}).run());
  assert.equal((await current.loadLedger())?.monthlyBlobPuts,1);
  assert.equal((await r.pull(0)).status, 503);
  assert.equal((await r.pull(0)).status, 200, "the next request must re-open at the new revision");
});

it("blocks cutover on missing bytes or a changed target and preserves the original writer",async t => {
  for (const missing of [true,false]) {
    const {r,move,faults,original}=await setup();
    t.after(r.close);
    const trial=move(r.databaseId,11);
    const receipt=await copy(trial);
    if (missing) faults.failProof=true;
    else r.local.exec("UPDATE _vapor_device_cursors SET updated_at_ms=123");
    await assert.rejects(trial.finish(receipt,"activate"));
    r.restart();
    assert.equal((await r.pull(0)).status,503);
    assert.deepEqual(r.ledger(),original);
    const restored=await trial.abandon();
    assert.equal(await trial.abandon(),restored);
    r.restart();
    assert.equal((await r.pull(0)).status,200);
    assert.equal((await r.push([note(3,"stays on original","d")])).status,200);
    await assert.rejects(trial.finish(receipt,"activate"));
  }
});

it("does not turn a missing switch, account mismatch or lost directory into a fresh writer",async t => {
  const {r,move,directory,original}=await setup();
  t.after(r.close);
  const trial=move(r.databaseId,12);
  const receipt=await copy(trial);
  const key=await trial.finish(receipt,"activate");
  r.state.trial=false;
  r.restart();
  assert.equal((await r.push([note(3,"stale")])).status,503);
  await assert.rejects(connectTenant("other",key,r.provisioner,r.storage,true));
  await assert.rejects(directory.swap(r.accountId,r.databaseId,key+"1"));
  r.control.exec("DELETE FROM user_sync_databases");
  r.restart();
  r.state.trial=true;
  r.state.calls=0;
  assert.equal((await r.put('"new"')).status,503);
  assert.equal(r.state.calls,0);
  assert.deepEqual(r.ledger(),original);
});

it("cancels a delayed activation before resuming the original, including a lost abort response", async t => {
  for (const action of ["resume", "activate"] as const) {
    const {r, directory, move, faults, original} = await setup();
    t.after(r.close);
    const trial = move(r.databaseId, 13);
    const receipt = await copy(trial);
    const ready = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    faults.beforeSwap = async prior => {
      if (prior === trial.paused) {
        faults.beforeSwap = undefined;
        ready.resolve();
        await release.promise;
      }
    };
    const delayed = trial.finish(receipt, action);
    await ready.promise;
    try {
      assert.equal(await directory.lookup(r.accountId), trial.paused);
      faults.dropReply = true;
      await assert.rejects(trial.abandon(), /lost reply/);
      assert.equal(await directory.lookup(r.accountId), trial.aborting);
      const restored = await trial.abandon();
      assert.equal(await directory.lookup(r.accountId), restored);
      assert.deepEqual(r.ledger(), original);
      r.restart();
      assert.equal((await r.push([note(3, "after cancel", "d")])).status, 200);
      assert.equal(r.ledger().headSeq, 3);
    } finally {
      release.resolve();
    }
    if (action === "activate") await assert.rejects(delayed);
    else assert.equal(await delayed, await directory.lookup(r.accountId));
    assert.equal(await directory.lookup(r.accountId), await trial.abandon());
    assert.equal(r.db.prepare("SELECT phase FROM _vapor_route").get()!.phase, "active");
    assert.equal(r.local.prepare("SELECT phase FROM _vapor_route").get()!.phase, "frozen");
    assert.equal(r.ledger().headSeq, 3);
  }
});

it("never rolls a published destination back on a lost directory reply", async t => {
  const {r, directory, move, faults, original} = await setup();
  t.after(r.close);
  const trial = move(r.databaseId, 14);
  const receipt = await copy(trial);
  faults.dropReply = true;
  await assert.rejects(trial.finish(receipt, "activate"), /lost reply/);
  r.restart();
  assert.equal((await r.push([note(3, "only on native", "d")])).status, 200);
  await assert.rejects(trial.abandon());
  assert.equal(await directory.lookup(r.accountId), trial.destination);
  assert.equal(await trial.finish(receipt, "activate"), trial.destination);
  assert.equal((await (await r.pull(2)).json()).changes[0].envelope.value, "only on native");
  assert.deepEqual(r.ledger(), original);
});

it("stops a warm writer if the pause commits but its response is lost before the local freeze", async t => {
  for (const native of [false, true]) {
    const {r, move, directory, faults, original} = await setup();
    t.after(r.close);
    let trial = move(r.databaseId, 31);
    if (native) {
      const receipt = await copy(trial);
      const key = await trial.finish(receipt, "activate");
      trial = move(key, 32, receipt);
    }
    assert.equal((await r.pull(0)).status, 200);
    faults.dropReply = true;
    await assert.rejects(trial.page(), /lost reply/);
    assert.equal(await directory.lookup(r.accountId), trial.paused);
    assert.equal((await r.push([note(3, "during pause", "d")])).status, 503);
    assert.equal((await r.pull(0)).status, 503);
    assert.equal((await r.put('"during pause"')).status, 503);
    const resumed = await trial.finish(await copy(trial), "resume");
    assert.equal(await directory.lookup(r.accountId), resumed);
    const after = await r.pull(0);
    assert.equal(after.status, 200);
    assert.equal((await after.json()).headSeq, original.headSeq);
    assert.equal((await r.push([note(3, "after resume", "d")])).status, 200);
  }
});

it("reopens a warm writer at the new generation without replaying a stale decision", async t => {
  const {r, move, original} = await setup();
  t.after(r.close);
  const trial = move(r.databaseId, 15);
  const receipt = await copy(trial);
  const key = await trial.finish(receipt, "activate");
  r.state.calls = 0;
  assert.equal((await r.push([note(3, "on native", "d")])).status, 200);
  assert.equal(r.state.calls, 0);
  assert.deepEqual(r.ledger(), original);
  const rollback = move(key, 16, receipt);
  await rollback.finish(await copy(rollback), "activate");
  assert.equal((await r.push([note(4, "on D1", "e")])).status, 200);
  assert.equal(r.ledger().headSeq, 4);
  assert.equal((await (await r.pull(2)).json()).changes[0].envelope.value, "on native");
});

it("carries pending cleanup through a paused generation without deleting the wrong bytes", async t => {
  const {r, move} = await setup();
  t.after(r.close);
  assert.equal((await r.put('"unpublished"')).status, 200);
  const trial = move(r.databaseId, 17);
  const receipt = await copy(trial);
  r.restart();
  await r.fire();
  assert.deepEqual(r.state.deleted, []);
  assert.ok(r.state.due, "an alarm during the pause must retry");
  const key = await trial.finish(receipt, "activate");
  r.restart();
  r.state.calls = 0;
  await r.fire();
  assert.equal(r.local.prepare("SELECT databaseId FROM sync_maintenance").get()!.databaseId, key);
  assert.deepEqual(r.state.deleted, []);
  await r.fire();
  assert.equal(r.state.calls, 0);
  assert.equal(r.state.deleted.length, 1);
  assert.equal(r.state.deleted[0]!.split("/")[0], sha('"unpublished"'));
  assert.equal(await (await r.get()).text(), sample);
});

it("does not initialize an incomplete tagged store or a local copy whose route vanished", async t => {
  for (const damage of ["head", "route", "directory", "missing table"] as const) {
    const {r, move, original} = await setup();
    t.after(r.close);
    const trial = move(r.databaseId, 18);
    await trial.finish(await copy(trial), "activate");
    if (damage === "head") {
      r.local.exec("DELETE FROM _vapor_ledger; DELETE FROM _vapor_entities; DELETE FROM _vapor_changelog; " +
        "DELETE FROM _vapor_blob_refs; DELETE FROM _vapor_blob_state; DELETE FROM _vapor_blobs_meta;");
    } else if (damage === "route") {
      r.local.exec("DROP TABLE _vapor_route");
      r.control.exec("DELETE FROM user_sync_databases");
    } else if (damage === "missing table") {
      r.local.exec("DROP TABLE _vapor_device_cursors");
    } else {
      r.control.exec("UPDATE user_sync_databases SET database_id=''");
    }
    r.restart();
    r.state.calls = 0;
    assert.equal((await r.push([note(3, "not a fresh account", "e")])).status, 503, damage);
    assert.equal(r.state.calls, 0);
    assert.deepEqual(r.ledger(), original);
  }
});

// spec[verify vapor-pro.hosted.required+2]
it("blocks writes and cleanup on a lapsed trial account and resumes on authorized traffic", async t => {
  const {r, move, original} = await setup();
  t.after(r.close);
  assert.equal((await r.put('"pending"')).status, 200);
  const trial = move(r.databaseId, 20);
  await trial.finish(await copy(trial), "activate");
  await r.subscription(false);
  r.restart();
  assert.equal((await r.push([note(3, "blocked")])).status, 402);
  assert.equal((await r.pull(0)).status, 402);
  await r.fire();
  assert.equal(r.state.due, null);
  assert.deepEqual(r.state.deleted, []);
  await r.subscription(true);
  const resumed = await r.pull(0, "two");
  assert.equal(resumed.status, 200);
  assert.equal((await resumed.json()).headSeq, original.headSeq);
  // A sync alarm may wake before the blob hold expires.
  if (!r.state.deleted.length) await r.fire();
  if (!r.state.deleted.length) await r.fire();
  assert.equal(r.state.deleted.length, 1);
  assert.equal(await (await r.get()).text(), sample);
});

it("checks that the source writer is guarded and the first destination is empty before pausing", async t => {
  for (const damage of ["source", "destination"] as const) {
    const {r, directory, move, original} = await setup();
    t.after(r.close);
    const trial = move(r.databaseId, 19);
    if (damage === "source") r.db.exec("DROP TABLE _vapor_route");
    else r.local.exec("CREATE TABLE _vapor_copy(id INTEGER, state TEXT); INSERT INTO _vapor_copy VALUES (1,'partial')");
    await assert.rejects(trial.page());
    assert.equal(await directory.lookup(r.accountId), r.databaseId, damage);
    assert.deepEqual(r.ledger(), original);
    assert.equal(r.local.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='_vapor_route'").get()!.n, 0);
  }
});
