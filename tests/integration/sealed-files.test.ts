// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { digest, host, publish, tree } from "../support/sealed-files.ts";
import type { FieldPins } from "../../packages/adapters/src/sealed-files/store.ts";

const day = 86_400_000;

test("field pins and a transaction's row changes survive or abort together", async () => {
  const { store, storage, create, state } = host();
  const { transfer, root } = await publish(store);
  const holder = digest("field"), log = digest("log");
  const receipt = { transfer, root, witness: digest("delete field") };
  storage.db.exec("CREATE TABLE fields (address TEXT PRIMARY KEY)");
  const write = () => storage.db.prepare("INSERT INTO fields VALUES(?)").run(root);
  const count = () => storage.db.prepare("SELECT address FROM fields").get()?.address;
  const pinCount = () => storage.db.prepare("SELECT count(*) AS n FROM sf_field_pin").get()?.n;
  assert.throws(() => store.withFieldPins((pins) => {
    write();
    pins.replace(holder, [], [root]);
    throw new Error("row failed");
  }), { code: "storage" });
  assert.equal(count(), undefined);
  assert.equal(pinCount(), 0);
  assert.throws(() => store.withFieldPins((pins) => {
    write();
    pins.replace(holder, [], [digest("absent")]);
  }), { code: "missing" });
  assert.equal(count(), undefined);
  assert.throws(() => store.withFieldPins((pins) => {
    write();
    try {
      pins.replace(holder, [], [digest("absent")]);
    } catch {
      // A swallowed error may never commit a row with a dangling reference.
    }
  }), { code: "conflict" });
  assert.equal(count(), undefined);
  assert.throws(() => store.withFieldPins((pins) => {
    pins.replace(holder, [], [root]);
    state.live = false;
  }), { code: "denied" });
  state.live = true;
  assert.equal(pinCount(), 0);
  let expired: FieldPins | undefined;
  const result = store.withFieldPins((pins) => {
    expired = pins;
    write();
    pins.replace(holder, [], [root]);
    return "success";
  });
  assert.equal(result, "success");
  assert.equal(count(), root);
  assert.equal(pinCount(), 1);
  assert.throws(() => expired!.replace(holder, [root], []), { code: "denied" });
  assert.throws(() => store.withFieldPins((pins) => pins.replace(holder, [], [])), { code: "conflict" });
  const next = create({ epoch: digest("next"), generation: "peer", authorize: () => true });
  assert.throws(() => next.withFieldPins((pins) => pins.replace(log, [], [root])), { code: "denied" });
  assert.throws(() => next.withFieldPins((pins) => pins.replace(log, [], [root], digest("other"))),
    { code: "denied" });
  next.withFieldPins((pins) => {
    pins.replace(log, [], [root], holder);
    pins.replace(holder, [root], []);
    storage.db.exec("DELETE FROM fields");
  });
  state.approved = true;
  assert.throws(() => store.retire(receipt), { code: "conflict" });
  next.withFieldPins((pins) => pins.replace(log, [root], []));
  assert.equal(pinCount(), 0);
  store.retire(receipt);
  assert.throws(() => store.withFieldPins((pins) => pins.replace(holder, [], [root])), { code: "missing" });
  storage.db.close();
});

// spec[verify files.delete.person-or-rule]
test("moving one field preserves the pins of another field and a device across restart", async () => {
  const { store, storage, create, state } = host();
  const a = await publish(store, tree("A"));
  const b = await publish(store, tree("B"));
  const c = await publish(store, tree("C"));
  const holder = digest("cache"), field = digest("field"), log = digest("log");
  const before = [a.root, b.root].sort(), after = [b.root, c.root].sort();
  const totals = () => [a, b, c].map(({root}) =>
    storage.db.prepare("SELECT pins FROM sf_transfer WHERE root=?").get(root)?.pins);
  const token = store.pin(a.root, holder);
  assert.equal(store.pin(a.root, holder), token);
  store.withFieldPins((pins) => {
    pins.replace(field, [], before);
    pins.replace(log, [], before);
  });
  assert.deepEqual(totals(), [3, 2, 0]);
  assert.throws(() => store.withFieldPins((pins) => {
    pins.replace(field, before, after);
    throw new Error("interrupted field commit");
  }), {code: "storage"});
  assert.deepEqual(totals(), [3, 2, 0]);
  const resumed = create();
  resumed.withFieldPins((pins) => pins.replace(field, before, after));
  assert.deepEqual(totals(), [2, 2, 1]);
  resumed.withFieldPins((pins) => pins.replace(log, before, []));
  assert.deepEqual(totals(), [1, 1, 1]);
  state.approved = true;
  const receipt = {...a, witness: digest("delete A")};
  assert.throws(() => resumed.retire(receipt), {code: "conflict"});
  assert.equal(resumed.unpin(a.root, holder, token), true);
  resumed.retire(receipt);
  assert.deepEqual(totals(), [0, 1, 1]);
  storage.db.close();
});

test("traffic and SQL failures preserve the quota ledger and refuse reads", async () => {
  const { store, storage, state, bucket, charges } = host();
  const graph = tree();
  const { transfer, root, leaf } = graph;
  state.budget = false;
  assert.throws(() => store.missing(transfer, [leaf]), { code: "quota" });
  await assert.rejects(store.get(leaf, 32), { code: "quota" });
  assert.equal(bucket.reads, 0);
  assert.deepEqual(charges.map((c) => c.operation), ["missing", "get"]);
  state.budget = true;
  assert.deepEqual(store.missing(transfer, [leaf]), [leaf]);
  storage.db.exec(`CREATE TRIGGER fail_quota BEFORE UPDATE ON sf_owner BEGIN
    SELECT RAISE(ABORT,'synthetic failure'); END;`);
  assert.throws(() => store.reserve(transfer, graph.uploads), { code: "storage" });
  assert.equal(storage.db.prepare("SELECT 1 FROM sf_transfer").get(), undefined);
  assert.equal(storage.db.prepare("SELECT 1 FROM sf_object").get(), undefined);
  storage.db.exec("DROP TRIGGER fail_quota");
  await publish(store, graph);
  await assert.rejects(store.get(root, 31), { code: "quota" });
  assert.equal(bucket.reads, 0);
  const key = [...bucket.data.keys()].find((key) => key.endsWith(leaf))!;
  bucket.data.set(key, new Uint8Array(32));
  await assert.rejects(store.get(leaf, 32), { code: "corrupt" });
  storage.db.close();
});

test("an earlier epoch requires a live field reference and explicit history access", async () => {
  const { store, storage, create, bucket } = host();
  const graph = tree();
  const { root, leaf, transfer } = graph;
  await publish(store, graph);
  const holder = digest("version");
  const actor = { epoch: digest("new"), authorize: () => true };
  const next = create({ ...actor, historyAllowed: (_, target) =>
    target.root === root && target.transfer === transfer && target.epoch === digest("epoch")
      && target.groupId === digest("group") });
  await assert.rejects(next.get(leaf, 32, root), { code: "missing" });
  store.withFieldPins((pins) => pins.replace(holder, [], [root]));
  await assert.rejects(create(actor).get(leaf, 32, root), { code: "denied" });
  await assert.rejects(next.get(leaf, 32), { code: "missing" });
  await assert.rejects(next.get(leaf, 32, digest("wrong")), { code: "missing" });
  assert.deepEqual((await next.get(leaf, 32, root)).bytes, graph.objects[0]!.bytes);
  assert.equal(next.generation({transfer,root}), store.generation({transfer,root}));
  bucket.afterGet = async () => store.withFieldPins((pins) => pins.replace(holder, [root], []));
  await assert.rejects(next.get(leaf, 32, root), { code: "missing" });
  storage.db.close();
});

test("eviction readback binds a digest and a committed generation", async () => {
  const { store, storage } = host();
  const graph = tree();
  const { transfer, root, leaf } = graph;
  const staged = store.reserve(transfer, graph.uploads);
  assert.throws(() => store.generation({ transfer, root }), { code: "missing" });
  await publish(store, graph);
  const generation = store.generation({ transfer, root });
  assert.equal(generation, staged.generation);
  const result = await store.get(leaf, 32, undefined, { root, generation });
  assert.deepEqual(result.bytes, graph.objects[0]!.bytes);
  const fresh = tree("other");
  await publish(store, fresh);
  const newer = store.generation({ transfer: fresh.transfer, root: fresh.root });
  await assert.rejects(store.get(leaf, 32, undefined, { root, generation: newer }), { code: "conflict" });
  await assert.rejects(store.get(leaf, 32, undefined, { root: fresh.root, generation: newer }), { code: "missing" });
  storage.db.close();
});

// spec[verify files.sync.encrypted-blocks+2]
test("sealed graph publishes only complete uploads, then a peer can read by hash", async () => {
  const { store, storage, create, bucket, state, charges } = host();
  const graph = tree();
  const { uploads, transfer, root, leaf } = graph;
  const hashes = uploads.map((upload) => upload.hash);
  assert.deepEqual(store.missing(transfer, hashes), hashes);
  store.reserve(transfer, uploads);
  store.reserve(transfer, uploads);
  await assert.rejects(store.get(leaf, 100), { code: "missing" });
  assert.ok(charges.some((entry) => entry.operation === "get"));
  for (const {upload,bytes} of graph.objects.slice(0, 3)) await store.put(transfer, upload.hash, bytes);
  assert.throws(() => store.commit({transfer, root}), { code: "incomplete" });
  const restarted = create();
  assert.deepEqual(restarted.missing(transfer, hashes), [root]);
  await restarted.put(transfer, root, graph.objects[3]!.bytes);
  const receipt = restarted.commit({transfer, root});
  assert.deepEqual(store.commit({transfer, root}), receipt);
  assert.equal(bucket.puts, 4);
  const peer = create({ deviceId: "peer", generation: "new-register", authorize: () => true });
  assert.deepEqual((await peer.get(leaf, 32)).bytes, graph.objects[0]!.bytes);
  assert.deepEqual((await peer.get(root, 32)).refs, uploads[3]!.refs);
  state.now += 3 * day;
  assert.equal(await store.sweep(8), 0);
  assert.equal(bucket.deletes, 0);
  storage.db.close();
});

// spec[verify files.delete.person-or-rule]
test("retirement needs a fresh pin token, explicit authorization, time, and acknowledgement", async () => {
  const { store, storage, state, bucket, create } = host();
  const { root, transfer } = tree();
  await publish(store);
  const holder = digest("person");
  const initial = store.pin(root, holder);
  assert.equal(store.pin(root, holder), initial);
  assert.equal(store.unpin(root, holder, initial), true);
  const current = store.pin(root, holder);
  assert.notEqual(current, initial);
  assert.equal(store.unpin(root, holder, initial), false);
  const release = { root, transfer, witness: digest("tombstone") };
  state.approved = true;
  assert.throws(() => store.retire(release), { code: "conflict" });
  assert.equal(store.unpin(root, holder, current), true);
  state.approved = false;
  assert.throws(() => store.retire(release), { code: "denied" });
  state.approved = true;
  store.retire(release);
  state.now += 29 * day;
  assert.equal(await store.sweep(4), 0);
  state.now += day;
  assert.equal(await store.sweep(4), 0);
  assert.equal(bucket.data.size, 4);
  state.ack = true;
  const otherEpoch = create({ epoch: digest("other"), authorize: () => true });
  assert.throws(() => otherEpoch.retire(release), { code: "conflict" });
  assert.equal(await store.sweep(2), 2);
  assert.equal(await store.sweep(8), 2);
  assert.equal(bucket.data.size, 0);
  assert.throws(() => store.reserve(transfer, tree().uploads), { code: "conflict" });
  storage.db.close();
});

test("a committed address has one reference set across all readable graphs", async () => {
  const { store, storage } = host();
  const original = tree("one"), other = tree("two");
  await publish(store, original);
  const originalPage = original.objects[2]!, fakePage = other.objects[2]!;
  const root = other.objects[3]!;
  const changed = originalPage.upload.hash;
  const forged = [
    ...other.objects.slice(0, 2),
    { upload: { ...fakePage.upload, hash: changed }, bytes: originalPage.bytes },
    { upload: { ...root.upload, refs: [changed] }, bytes: root.bytes },
  ];
  store.reserve(other.transfer, forged.map((obj) => obj.upload));
  for (const { upload, bytes } of forged) await store.put(other.transfer, upload.hash, bytes);
  assert.throws(() => store.commit({ transfer: other.transfer, root: other.root }), { code: "conflict" });
  assert.deepEqual((await store.get(changed, 32)).refs, originalPage.upload.refs);
  storage.db.close();
});

test("retained rows waiting for acknowledgements cannot starve a later eligible purge", async () => {
  const { create, storage, state, bucket } = host();
  const ready = digest("approval 64");
  const store = create({ retirementAllowed: (_, receipt, step) =>
    step === "retire" || receipt.witness === ready });
  for (let index = 0; index <= 64; index++) {
    const commit = await publish(store, tree("retired " + index));
    store.retire({ ...commit, witness: digest("approval " + index) });
    state.now++;
  }
  state.now += 30 * day;
  assert.equal(await store.sweep(4), 0);
  assert.equal(await store.sweep(4), 4);
  assert.equal(bucket.data.size, 64 * 4);
  storage.db.close();
});

test("readback refuses a restored descriptor that lost its child references", async () => {
  for (const index of [2, 3]) {
    const {store, storage, create, bucket} = host();
    const graph = tree();
    const receipt = await publish(store, graph);
    const proof = {root: graph.root, generation: store.generation(receipt)};
    const hash = graph.uploads[index]!.hash;
    storage.db.prepare("UPDATE sf_object SET refs='[]' WHERE hash=?").run(hash);
    const restored = create();
    assert.throws(() => restored.commit(receipt), {code: "storage"});
    assert.throws(() => restored.generation(receipt), {code: "storage"});
    await assert.rejects(restored.get(hash, 32, undefined, proof), {code: "storage"});
    await assert.rejects(restored.get(hash, 32), {code: "storage"});
    assert.equal(bucket.reads, 0);
    storage.db.close();
  }
});

test("a restored catalog without its owner keeps every charge and refuses reattachment", async () => {
  const {store, storage, create} = host();
  const graph = tree();
  await publish(store, graph);
  storage.db.exec("DELETE FROM sf_owner");
  const fresh = tree("after restore");
  const reopened = create();
  assert.throws(() => reopened.reserve(fresh.transfer, fresh.uploads), {code: "storage"});
  assert.equal(storage.db.prepare("SELECT count(*) AS n FROM sf_transfer").get()?.n, 1);
  assert.equal(storage.db.prepare("SELECT count(*) AS n FROM sf_owner").get()?.n, 0);
  storage.db.close();
});

test("a missing pin table never grants permission to retire a restored file", async () => {
  const {store, storage, state, create} = host();
  const graph = await publish(store);
  store.pin(graph.root, digest("holder"));
  storage.db.exec("DROP TABLE sf_pin");
  state.approved = true;
  assert.throws(() => create().retire({...graph, witness: digest("approval")}), {code: "storage"});
  assert.equal(storage.db.prepare("SELECT state FROM sf_transfer").get()?.state, "committed");
  storage.db.close();
});

// spec[verify files.delete.person-or-rule]
test("a missing device pin survives the legitimate release of a different holder", async () => {
  const {store, storage, state, create, bucket} = host();
  const graph = await publish(store);
  const first = digest("lost"), other = digest("released");
  store.pin(graph.root, first);
  const token = store.pin(graph.root, other);
  storage.db.prepare("DELETE FROM sf_pin WHERE holder=?").run(first);
  const restored = create();
  assert.equal(restored.unpin(graph.root, other, token), true);
  state.approved = state.ack = true;
  assert.throws(() => restored.retire({...graph, witness: digest("approval")}), {code: "storage"});
  state.now += 31 * day;
  assert.equal(await create().sweep(8), 0);
  assert.equal(bucket.deletes, 0);
  assert.equal((await create().get(graph.root, 32)).bytes.length, 32);
  storage.db.close();
});

test("a restored zero count cannot override a retained pin or consume its token", async () => {
  const {store, storage, state, create} = host();
  const graph = await publish(store);
  const holder = digest("owner");
  const token = store.pin(graph.root, holder);
  storage.db.exec("UPDATE sf_transfer SET pins=0");
  state.approved = true;
  const restored = create();
  assert.throws(() => restored.retire({...graph, witness: digest("approval")}), {code: "storage"});
  assert.throws(() => restored.unpin(graph.root, holder, token), {code: "storage"});
  assert.equal(storage.db.prepare("SELECT token FROM sf_pin").get()?.token, token);
  storage.db.close();
});
