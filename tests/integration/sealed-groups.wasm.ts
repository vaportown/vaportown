// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run this paired check explicitly after building the pinned Rust module
// and extracting the "group-fixture " line from sealed_group_wire_for_relay.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import fc from "fast-check";
import {
  SealedGroupError, SealedGroups, type Advertisement, type GroupDevice,
} from "../../packages/adapters/src/sealed-groups/index.ts";
import { Storage } from "../support/sealed-files.ts";

const {VAPOR_GROUP_WASM, VAPOR_GROUP_FIXTURE} = process.env;
assert.ok(VAPOR_GROUP_WASM && VAPOR_GROUP_FIXTURE, "Set VAPOR_GROUP_WASM and VAPOR_GROUP_FIXTURE.");
const bytes = readFileSync(VAPOR_GROUP_WASM);
const verifier = new WebAssembly.Module(bytes);
assert.deepEqual(WebAssembly.Module.imports(verifier), []);
const f: {
  genesis: string; join: string; group: string; pairHead: string; stamp: string;
  cutoff: string; postHead: string; rotate: string; epoch: string; remove: string;
  ads: [Advertisement, Advertisement]; approvals: Advertisement[];
  add: string; firstCut: string; lastCut: string; readd: string; unsupported: string; recovery: string;
  rotations: string[]; last: string; overflow: string;
} = JSON.parse(readFileSync(VAPOR_GROUP_FIXTURE, "utf8"));
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const members: {device: string; sign: string}[] = JSON.parse(f.add).members;
const trusted = (i: number): GroupDevice => {
  const member = members.find((m) => m.device === f.approvals[i]!.author)!;
  return {author: member.device, signKey: member.sign, deviceId: "peer-" + i, generation: "paired"};
};
const accountId = "test";
const [first, second, phone] = [trusted(0), trusted(1), trusted(2)];
const actor = {accountId, deviceId: first.deviceId, generation: first.generation};
const other = {...actor, deviceId: second.deviceId};
const consent = {record: f.cutoff, advertisements: f.ads};

function joined() {
  const db = new Storage();
  const live = [first, second];
  const policy = {accountId, activeDevices: () => live};
  const groups = new SealedGroups(db, verifier, policy);
  assert.throws(() => groups.read(actor), SealedGroupError);
  assert.equal(groups.advance(actor, {record: f.genesis}).head, f.group);
  assert.throws(() => groups.read(other), SealedGroupError);
  const receipt = groups.advance(actor, {record: f.join});
  assert.equal(receipt.head, f.pairHead);
  assert.equal(receipt.epoch, f.group);
  assert.equal(receipt.authors.find((m) => m.author === first.author)!.stampSuffix, f.stamp);
  assert.deepEqual(groups.advance(actor, {record: f.join}), receipt);
  return {db, live, policy, groups};
}

// spec[verify sync.sealed.companion-cutover]
test("signed cutoff needs each current member and a trusted account registration", () => {
  const {db, live, groups} = joined();
  const [a, b] = f.ads;
  const sig = (b.sig.startsWith("A") ? "B" : "A") + b.sig.slice(1);
  for (const advertisements of [[], [a], [b, b], f.approvals, [a, {...b, sig}], [a, {...b, head: f.group}]]) {
    assert.throws(() => groups.advance(actor, {record: f.cutoff, advertisements}), SealedGroupError);
  }
  assert.throws(() => groups.advance(other, consent), SealedGroupError);
  live.push(phone);
  assert.throws(() => groups.advance(actor, consent), SealedGroupError);
  live.pop();
  for (const record of [f.recovery, f.unsupported, f.rotate, f.genesis]) {
    assert.throws(() => groups.advance(actor, {record}), SealedGroupError);
  }
  assert.equal(groups.read(other).legacyOff, false);
  assert.equal(groups.advance(actor, consent).head, f.postHead);
  assert.equal(groups.advance(actor, {...consent, advertisements: [b,a]}).legacyOff, true);
  assert.equal(groups.advance(actor, {record: f.rotate}).epoch, f.epoch);
  assert.throws(() => groups.advance(actor, consent), SealedGroupError);
  db.db.close();
});

test("a changing registration, a partial SQLite write, and a damaged history fail closed", () => {
  const {db, live, groups, policy} = joined();
  const grant = groups.read(actor);
  grant.signKey.fill(0);
  grant.authors[0]!.signKey.fill(0);
  assert.equal(Buffer.from(groups.read(actor).signKey).toString("hex"), first.signKey);
  let n = 0;
  const racing = new SealedGroups(db, verifier, {
    accountId, activeDevices: () => ++n === 1 ? live : [first],
  });
  assert.throws(() => racing.advance(actor, consent), SealedGroupError);
  assert.equal(groups.read(actor).version, 2);
  db.db.exec("CREATE TRIGGER denied_tip BEFORE UPDATE ON sg_tip BEGIN SELECT RAISE(ABORT,'busy'); END;");
  assert.throws(() => groups.advance(actor, consent), {code: "storage"});
  db.db.exec("DROP TRIGGER denied_tip");
  assert.equal(groups.read(actor).version, 2);
  groups.advance(actor, consent);
  assert.equal(new SealedGroups(db, verifier, policy).read(actor).head, f.postHead);
  db.db.exec("UPDATE sg_versions SET packet='{}' WHERE version=1");
  assert.throws(() => new SealedGroups(db, verifier, policy).read(actor), SealedGroupError);
  db.db.close();
});

test("a post-cutoff join needs head-bound ads and two revocations can commit atomically", () => {
  const {db, live, groups} = joined();
  groups.advance(actor, consent);
  live.push(phone);
  assert.throws(() => groups.advance(actor, {record: f.add}), SealedGroupError);
  assert.throws(() => groups.advance(actor, {record: f.add, advertisements: f.ads}), SealedGroupError);
  const current = groups.advance(actor, {record: f.add, advertisements: f.approvals});
  assert.equal(current.authors.length, 3);
  assert.equal(current.authors.find((m) => m.author === phone.author)?.fullReplica, false);
  live.splice(1);
  assert.throws(() => groups.read(other), SealedGroupError);
  assert.throws(() => groups.advance(actor, {record: f.firstCut}), SealedGroupError);
  assert.throws(() => groups.advanceBatch(actor, [{record: f.firstCut}, {record: f.remove}]), SealedGroupError);
  const after = groups.advanceBatch(actor, [{record: f.firstCut}, {record: f.lastCut}]);
  assert.equal(after.freezes.length, 2);
  assert.equal(after.authors.length, 1);
  live.push(second);
  assert.throws(() => groups.read(other), SealedGroupError);
  db.db.close();
});

test("a full pilot reserves the final version for a remaining removal", () => {
  const {db, groups, live} = joined();
  groups.advance(actor, consent);
  groups.advance(actor, {record: f.rotate});
  for (const record of f.rotations) groups.advance(actor, {record});
  assert.equal(groups.read(actor).version, 31);
  assert.throws(() => groups.advance(actor, {record: f.overflow}), SealedGroupError);
  live.pop();
  assert.throws(() => groups.read(other), SealedGroupError);
  const result = groups.advance(actor, {record: f.last});
  assert.equal(result.version, 32);
  assert.equal(result.freezes[0]!.author, second.author);
  db.db.close();
});

test("a changed byte in a signed version leaves no admission or registration", () => {
  const db = new Storage();
  const groups = new SealedGroups(db, verifier, {accountId, activeDevices: () => [first]});
  fc.assert(fc.property(fc.integer({min:0, max:f.genesis.length-1}), (i) => {
    const record = f.genesis.slice(0,i) + String.fromCharCode(f.genesis.charCodeAt(i) ^ 1) + f.genesis.slice(i + 1);
    assert.throws(() => groups.advance(actor, {record}), SealedGroupError);
    assert.equal(db.db.prepare("SELECT count(*) AS n FROM sg_versions").get()?.n, 0);
    assert.equal(db.db.prepare("SELECT count(*) AS n FROM sg_binding").get()?.n, 0);
  }), {seed: 4813, numRuns: 40});
  db.db.close();
});

// spec[verify crypto.device.hybrid-box]
test("workerd loads the compiled client verifier and persists only opaque group records", async () => {
  const require = createRequire(import.meta.url);
  const wrangler = createRequire(require.resolve("wrangler/package.json"));
  const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");
  const { outputFiles } = await wrangler("esbuild").build({
    stdin: { resolveDir: process.cwd(), contents: `
      import module from "./group.wasm";
      import { SealedGroups } from "./packages/adapters/src/sealed-groups/index.ts";
      export class Account {
        constructor(state) { this.storage = state.storage; }
        async fetch(request) {
          const {first,second,actor,other,genesis,join,consent,rotate,remove,readd} = await request.json();
          const devices = [first, second], storage = this.storage;
          const policy = {accountId:actor.accountId, activeDevices: () => devices};
          const store = new SealedGroups(storage,module,policy);
          const refused = (fn) => { try {fn(); return false;} catch (err) {return !!err.code;} };
          store.advance(actor,{record:genesis});
          store.advance(actor,{record:join});
          store.advance(actor,consent);
          store.advance(actor,{record:rotate});
          devices.pop();
          const revoked = refused(() => store.read(other));
          const result = store.advance(actor,{record:remove});
          devices.push(second);
          const stale = refused(() => store.read(other));
          const reentry = refused(() => store.advance(actor,{record:readd}));
          const cold = new SealedGroups(storage,module,policy);
          const head = storage.transactionSync(() => cold.read(actor).head);
          return Response.json({head, count:result.authors.length, revoked, stale, reentry, legacy:result.legacyOff});
        }
      }
      export default { fetch(request,env) {
        return env.ACCOUNT.get(env.ACCOUNT.idFromName("synthetic")).fetch(request);
      }};
    `},
    bundle: true, write: false, format: "esm", platform: "browser", external: ["./group.wasm"],
  });
  const mf = new Miniflare(convertV4MiniflareOptions({
    host: "127.0.0.1", port: 0,
    modules: [{type: "ESModule", path:"worker.mjs", contents:outputFiles[0].text},
      {type:"CompiledWasm", path:"group.wasm", contents:bytes}],
    compatibilityDate:"2026-04-01", durableObjects:{ACCOUNT:{className:"Account",useSQLite:true}},
  }));
  try {
    const {genesis, join, rotate, remove, readd} = f;
    const response = await mf.dispatchFetch("http://fixture/", {method:"POST",
      body:JSON.stringify({first,second,actor,other,genesis,join,consent,rotate,remove,readd})});
    const text = await response.text();
    assert.equal(response.status, 200, text.slice(0,200));
    assert.deepEqual(JSON.parse(text), {head:digest(f.remove), count:1, revoked:true, stale:true, reentry:true,legacy:true});
  } finally { await mf.dispose(); }
});
