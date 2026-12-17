// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { it } from "node:test";
import fc from "fast-check";
import { compatibleTarget } from "../../packages/adapters/src/tenant-copy.ts";
import { matchesLocalRoute, parseTarget, targetKey, type Target } from "../../packages/adapters/src/tenant-target.ts";
import { createUserD1Store, TenantStateUnavailable } from "../../packages/adapters/src/user-d1-store.ts";
import { CORE } from "../../packages/adapters/src/tenant-copy/schema.ts";
import { commit, pageLimit, readPage, reconcile, type Row } from "../../packages/adapters/src/tenant-copy/rows.ts";
import { tenant } from "../support/tenant-copy.ts";

it("checks the bounded copy model and agrees on target eligibility", () => {
  const path = "specs/protocols/tenant-copy.mjs";
  assert.match(execFileSync(process.execPath, [path], {encoding:"utf8"}), /states/);
  const inputs = fc.sample(fc.record({owner:fc.boolean(), fresh:fc.boolean(),
    certified:fc.constantFrom("one","two",null), target:fc.constantFrom("one","two"),
    sourceHead:fc.nat(2), baseHead:fc.nat(2), samePass:fc.boolean()}),300);
  const oracle = JSON.parse(execFileSync(process.execPath,[path,"--oracle"], {
    encoding:"utf8", input: JSON.stringify(inputs),
  }));
  assert.deepEqual(inputs.map(compatibleTarget),oracle);
  const routes: Array<{backend:Target["backend"] | null, phase:string | null, writable:boolean}> = JSON.parse(
    execFileSync(process.execPath,[path,"--routing-oracle"],{encoding:"utf8"}));
  const databaseId = "00000000-0000-4000-8000-000000000001";
  const generation = "00000000-0000-4000-8000-000000000002";
  for (const {backend, phase, writable} of routes) {
    let admitted = false;
    try {
      admitted = matchesLocalRoute("one", backend && {backend,databaseId,generation}, phase ? {
        transactionSync: run => run(),
        sql: {databaseSize:4096, exec:() => ({rowsRead:1, rowsWritten:0,
          toArray:() => [{slot:1,account_id:"one",database_id:databaseId,generation,phase}]})},
      } : undefined);
    } catch (error) {
      assert.ok(error instanceof TenantStateUnavailable);
    }
    assert.equal(admitted, writable, JSON.stringify({backend,phase}));
  }
});

it("accepts one matching grant per published route and rejects damaged or stale registrations", () => {
  const backend = fc.constantFrom(...["native","d1","paused","paused-native","aborting","aborting-native"] as const);
  fc.assert(fc.property(backend, fc.uuid(), fc.uuid(), fc.uuid(), fc.string(), (b, databaseId, generation, other, text) => {
    fc.pre(databaseId !== generation && generation !== other && databaseId !== other);
    const route = { backend:b, databaseId, generation } as const;
    const key = targetKey(route);
    assert.deepEqual(parseTarget(key), route);
    assert.equal(parseTarget(databaseId), null);
    for (const bad of [key + ":" + text, key.replace(generation, databaseId), key.replace(generation, "!"+text)]) {
      assert.throws(() => parseTarget(bad), TenantStateUnavailable);
    }
    function matches(phase: string, account = "one", db = databaseId, epoch = generation, slot = 1, copies = 1) {
      const row = {slot, account_id:account, database_id:db, generation:epoch, phase};
      return matchesLocalRoute("one", route, {
        transactionSync: run => run(),
        sql: {databaseSize:4096, exec:() => ({rowsRead:copies, rowsWritten:0, toArray:() => Array.from({length:copies}, () => row)})},
      });
    }
    assert.equal(matches("active"), b === "native");
    assert.equal(matches("frozen"), b === "d1");
    assert.equal(matches("staging"), false);
    for (const phase of ["active", "frozen"]) {
      assert.throws(() => matches(phase, "one", databaseId, generation, 0), TenantStateUnavailable);
      assert.throws(() => matches(phase, "one", databaseId, generation, 1, 2), TenantStateUnavailable);
      assert.equal(matches(phase, "two"), false);
      assert.equal(matches(phase, "one", other), false);
      assert.equal(matches(phase, "one", databaseId, other), false);
    }
  }));
});

it("reconciles overlapping entity pages across bind and byte boundaries", async () => {
  const a = tenant(), b = tenant();
  try {
    const table = CORE.find(t => t.name === "_vapor_entities")!;
    for (const t of [a,b]) await createUserD1Store(t.db).ensureSchema();
    const inspect = (t: typeof a) => t.raw.prepare("SELECT * FROM _vapor_entities ORDER BY pk").all();
    await fc.assert(fc.asyncProperty(fc.integer({min:0,max:129}),fc.integer({min:1,max:4096}),
      fc.integer({min:40,max:256}),async (offset,width,requested) => {
        for (const [t,start,size] of [[a,0,width],[b,offset,4097-width]] as const) {
          t.raw.exec("DELETE FROM _vapor_entities");
          const put = t.raw.prepare("INSERT INTO _vapor_entities VALUES ('core','tasks',?,'h',1,0,'{}',?,?,?)");
          const value = JSON.stringify({title:"x".repeat(size)});
          for (let n=start; n<start+129; n++) put.run(String(1000+n),value,value.length,n+1);
        }
        let after: Row = [];
        for (let step=0; step<16; step++) {
          const src = await readPage(a.db,table,after,pageLimit(table,requested));
          const dst = await readPage(b.db,table,after,pageLimit(table));
          const plan = reconcile(b.db,table,src,dst);
          if (!plan.after.length) break;
          if (plan.jobs.length) await commit(b.db,plan.jobs);
          after = plan.after;
        }
        assert.deepEqual(inspect(b),inspect(a));
      }),{numRuns:12, examples:[[0,1024,128],[129,4096,256],[35,1,40]]});
  } finally { a.close(); b.close(); }
});

it("reconciles keyset pages of unequal lengths with lossless mixed SQLite cells", async () => {
  const a = tenant(), b = tenant();
  try {
    const table = {name:"fixture", columns:["id","i","t","b","r","n"], keys:1};
    for (const t of [a,b]) t.raw.exec("CREATE TABLE fixture(id TEXT PRIMARY KEY,i INTEGER,t TEXT,b BLOB,r REAL,n TEXT)");
    const rows = fc.uniqueArray(fc.record({
      id:fc.constantFrom("A","a","🟣","π","n\0ul","A\0","a\uFEFF","0","10","2","𐀀","\ue900"),
      big:fc.bigInt({min: -(1n<<63n),max:(1n<<63n)-1n}),
      text:fc.string({unit:"grapheme",maxLength:12}),
      binary:fc.uint8Array({maxLength:18}),
      scalar:fc.double({min:-1e50,max:1e50,noNaN:true}),
    }),{selector:r => r.id,maxLength:12});
    await fc.assert(fc.asyncProperty(rows, rows, fc.integer({min:1,max:9}), async (before, extra, limit) => {
      for (const [t,items] of [[a,before],[b,extra]] as const) {
        t.raw.exec("DELETE FROM fixture");
        for (const r of items) t.raw.prepare("INSERT INTO fixture VALUES(?,?,?,?,?,NULL)")
          .run(r.id,r.big,"\uFEFF\0"+r.text,r.binary,r.scalar);
      }
      let after: Row = [];
      for (let i=0; i<30; i++) {
        const src = await readPage(a.db,table,after,pageLimit(table,limit));
        const dst = await readPage(b.db,table,after,pageLimit(table,10-limit));
        const plan = reconcile(b.db,table,src,dst);
        if (!plan.after.length) break;
        if (plan.jobs.length) await commit(b.db,plan.jobs);
        after = plan.after;
      }
      const inspect = (t: typeof a) => t.raw.prepare("SELECT hex(id),CAST(i AS TEXT),hex(t),hex(b),typeof(b),r,n FROM fixture ORDER BY id").all();
      assert.deepEqual(inspect(b),inspect(a));
    }),{numRuns:35});
  } finally { a.close(); b.close(); }
});
