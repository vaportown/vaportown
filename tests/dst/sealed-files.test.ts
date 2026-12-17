// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { parseSeeds } from "../support/dst-seeds.ts";
import { digest, host, publish, tree, type Storage } from "../support/sealed-files.ts";

const day = 86_400_000;

function invariants(storage: Storage) {
  const mismatch = storage.db.prepare(`
    SELECT 1 FROM sf_owner WHERE bytes != (SELECT COALESCE(sum(bytes),0) FROM sf_object)
    OR staged != (SELECT COALESCE(sum(o.bytes),0) FROM sf_object o JOIN sf_transfer t ON t.id=o.id
                  WHERE t.root IS NULL)
    UNION ALL
    SELECT 1 FROM sf_object o JOIN sf_transfer t ON t.id=o.id WHERE t.state='committed' AND o.ready!=1
    UNION ALL
    SELECT 1 FROM sf_pin p JOIN sf_transfer t ON p.id=t.id WHERE t.state!='committed'
  `).get();
  assert.equal(mismatch, undefined);
  assert.deepEqual(storage.db.prepare("PRAGMA foreign_key_check").all(), []);
}

test("an expired generation's delayed delete never touches a new upload", async () => {
  const { store, state, storage, bucket } = host();
  const graph = tree();
  const first = graph.objects[0]!;
  const old = store.reserve(graph.transfer, [first.upload]);
  await store.put(graph.transfer, graph.leaf, first.bytes);
  state.now += day;
  const waiting = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  bucket.beforeDelete = () => { waiting.resolve(); return release.promise; };
  const pending = store.sweep(1);
  await waiting.promise;
  invariants(storage);
  const fresh = store.reserve(graph.transfer, graph.uploads);
  assert.notEqual(fresh.generation, old.generation);
  await publish(store, graph);
  release.resolve();
  assert.equal(await pending, 1);
  assert.equal(bucket.data.size, 4);
  assert.deepEqual((await store.get(graph.leaf, 32)).bytes, first.bytes);
  invariants(storage);
  storage.db.close();
});

test("an abandoned PUT finishing after collection is reaped by its exact generation", async () => {
  const { store, storage, state, bucket } = host();
  const graph = tree();
  const first = graph.objects[0]!;
  store.reserve(graph.transfer, [first.upload]);
  const waiting = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  bucket.beforePut = () => { waiting.resolve(); return release.promise; };
  const pending = assert.rejects(store.put(graph.transfer, graph.leaf, first.bytes), { code: "expired" });
  await waiting.promise;
  delete bucket.beforePut;
  state.now += day;
  assert.equal(await store.sweep(1), 1);
  invariants(storage);
  await publish(store, graph);
  release.resolve();
  await pending;
  assert.equal(bucket.data.size, 5);
  await store.sweep(8);
  assert.equal(bucket.data.size, 4);
  assert.deepEqual((await store.get(graph.leaf, 32)).bytes, first.bytes);
  invariants(storage);
  storage.db.close();
});

test("rejected PUTs release callback slots before a healthy retry", async () => {
  const {store, storage, bucket, create} = host();
  const graph = tree();
  const first = graph.objects[0]!;
  store.reserve(graph.transfer, [first.upload]);
  bucket.beforePut = async () => { throw new Error("interrupted"); };
  const put = () => create().put(graph.transfer, graph.leaf, first.bytes);
  for (let i = 0; i < 64; i++) await assert.rejects(put(), {code: "storage"});
  delete bucket.beforePut;
  await put();
  assert.equal(storage.db.prepare("SELECT pending FROM sf_object").get()?.pending, 0);
  assert.deepEqual(store.missing(graph.transfer, [graph.leaf]), []);
  invariants(storage);
  storage.db.close();
});

test("ambiguous PUTs back off after expiry and reap a late arrival by its old key", async () => {
  const {store, storage, state, bucket, create} = host();
  const graph = tree();
  const first = graph.objects[0]!;
  store.reserve(graph.transfer, [first.upload]);
  bucket.afterPut = async () => { throw new Error("lost response"); };
  await assert.rejects(store.put(graph.transfer, graph.leaf, first.bytes), {code: "storage"});
  const [old] = bucket.data.keys();
  assert.ok(old);
  delete bucket.afterPut;
  await create().put(graph.transfer, graph.leaf, first.bytes);
  let probes = 0;
  const head = bucket.head.bind(bucket);
  bucket.head = async (key) => { probes++; assert.equal(key, old); return head(key); };
  state.now += day;
  assert.equal(await store.sweep(8), 1);
  assert.equal(bucket.data.size, 0);
  await publish(create(), graph);
  for (let i = 1; i <= 365; i++) {
    state.now += day;
    if (i === 90) bucket.data.set(old, first.bytes);
    await create().sweep(8);
    if (i >= 120) assert.equal(bucket.data.has(old), false);
  }
  assert.ok(probes > 0 && probes <= 18, String(probes));
  assert.equal(bucket.data.size, graph.objects.length);
  assert.deepEqual((await create().get(graph.leaf, 32)).bytes, first.bytes);
  invariants(storage);
  storage.db.close();
});

test("a callback during a negative HEAD wakes the old key without waiting for the next probe", async () => {
  const {store, storage, state, bucket, create} = host();
  const graph = tree();
  const first = graph.objects[0]!;
  store.reserve(graph.transfer, [first.upload]);
  const waiting = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  bucket.beforePut = () => { waiting.resolve(); return release.promise; };
  const pending = assert.rejects(store.put(graph.transfer, graph.leaf, first.bytes), {code: "expired"});
  await waiting.promise;
  state.now += day;
  assert.equal(await create().sweep(1), 1);
  const head = bucket.head.bind(bucket);
  bucket.head = async (key) => {
    const absent = await head(key);
    assert.equal(absent, null);
    release.resolve();
    await pending;
    return absent;
  };
  assert.equal(await create().sweep(1), 0);
  bucket.head = head;
  assert.equal(await create().sweep(1), 1);
  assert.equal(storage.db.prepare("SELECT 1 FROM sf_late").get(), undefined);
  assert.equal(bucket.data.size, 0);
  invariants(storage);
  storage.db.close();
});

test("a replacement lease does not hide an earlier delayed PUT from cleanup", async () => {
  const { store, storage, state, bucket } = host();
  const graph = tree();
  const first = graph.objects[0]!;
  store.reserve(graph.transfer, [first.upload]);
  const waiting = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  bucket.beforePut = () => { waiting.resolve(); return release.promise; };
  const pending = assert.rejects(store.put(graph.transfer, graph.leaf, first.bytes), { code: "expired" });
  await waiting.promise;
  delete bucket.beforePut;
  state.now += 300_001;
  await store.put(graph.transfer, graph.leaf, first.bytes);
  state.now += day;
  assert.equal(await store.sweep(8), 1);
  assert.equal(bucket.data.size, 0);
  await publish(store, graph);
  release.resolve();
  await pending;
  assert.equal(bucket.data.size, 5);
  assert.equal(await store.sweep(8), 1);
  assert.equal(bucket.data.size, 4);
  assert.equal(storage.db.prepare("SELECT 1 FROM sf_late").get(), undefined);
  invariants(storage);
  storage.db.close();
});

test("a delayed PUT can arrive between R2 deletion and the purge receipt", async () => {
  const { store, storage, state, bucket } = host();
  const graph = tree();
  const first = graph.objects[0]!;
  store.reserve(graph.transfer, [first.upload]);
  const waiting = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  bucket.beforePut = () => { waiting.resolve(); return release.promise; };
  const pending = assert.rejects(store.put(graph.transfer, graph.leaf, first.bytes), { code: "expired" });
  await waiting.promise;
  state.now += day;
  bucket.afterDelete = async () => { release.resolve(); await pending; };
  assert.equal(await store.sweep(1), 1);
  assert.equal(bucket.data.size, 1);
  delete bucket.afterDelete;
  assert.equal(await store.sweep(1), 1);
  assert.equal(bucket.data.size, 0);
  invariants(storage);
  storage.db.close();
});

test("recheck device, group, and registration before admission and every delivery", async () => {
  const { store, storage, state, bucket, create } = host();
  const graph = tree();
  store.reserve(graph.transfer, graph.uploads);
  bucket.afterPut = async () => { state.live = false; };
  const first = graph.objects[0]!;
  await assert.rejects(store.put(graph.transfer, graph.leaf, first.bytes), { code: "denied" });
  assert.throws(() => store.commit({ transfer: graph.transfer, root: graph.root }), { code: "denied" });
  state.live = true;
  delete bucket.afterPut;
  assert.deepEqual(store.missing(graph.transfer, [graph.leaf]), [graph.leaf]);
  state.now += 300_001;
  await publish(store, graph);
  bucket.afterGet = async () => { state.live = false; };
  await assert.rejects(store.get(graph.leaf, 32), { code: "denied" });
  delete bucket.afterGet;
  state.live = true;
  for (const next of [
    { groupId: digest("other group") }, { epoch: digest("new epoch") },
    { deviceId: "other" }, { generation: "restored" },
  ]) {
    const newer = create({ ...next, authorize: () => true });
    assert.throws(() => newer.reserve(graph.transfer, graph.uploads), {code: "denied"});
    assert.throws(() => newer.commit({transfer: graph.transfer, root: graph.root}), {code: "denied"});
    if ("epoch" in next || "groupId" in next) await assert.rejects(newer.get(graph.leaf, 32), { code: "missing" });
    assert.equal(await newer.sweep(4), 0);
  }
  const alien = create({ accountId: "foreign", authorize: () => true });
  await assert.rejects(alien.get(graph.leaf, 32), { code: "denied" });
  assert.deepEqual((await store.get(graph.leaf, 32)).bytes, first.bytes);
  invariants(storage);
  storage.db.close();
});

test("reserved bytes survive uncertain R2 writes, eviction, and cleanup retries", async () => {
  for (const seed of parseSeeds(24)) {
    const { store, create, bucket, storage, state } = host();
    const graph = tree(String(seed));
    const { transfer, root } = graph;
    const reservation = store.reserve(transfer, graph.uploads);
    const stop = seed % 4;
    for (const [index, item] of graph.objects.entries()) {
      if (index === stop) bucket.afterPut = async () => { throw new Error("lost response"); };
      const attempt = store.put(transfer, item.upload.hash, item.bytes);
      if (index === stop) {
        await assert.rejects(attempt, {code: "storage"});
        delete bucket.afterPut;
        break;
      }
      await attempt;
      invariants(storage);
    }
    assert.throws(() => store.commit({transfer,root}), {code:"incomplete"});
    const restarted = create();
    state.now += day - 1;
    const replay = restarted.reserve(transfer, graph.uploads);
    assert.equal(replay.generation, reservation.generation);
    assert.equal(replay.expiresAt, reservation.expiresAt);
    assert.equal(replay.missing.length, 4 - stop);
    invariants(storage);
    if (seed % 3 !== 0) {
      await publish(restarted, graph);
      assert.equal(bucket.data.size, 4);
      assert.equal(bucket.puts, 5);
      assert.equal(bucket.reads, 1);
    } else {
      state.now++;
      assert.throws(() => restarted.commit({transfer,root}), {code:"expired"});
      bucket.beforeDelete = async () => { throw new Error("retry deletion"); };
      await assert.rejects(restarted.sweep(2), {code:"storage"});
      delete bucket.beforeDelete;
      invariants(storage);
      assert.equal(await store.sweep(4), 4);
      assert.equal(bucket.data.size, 0);
    }
    invariants(storage);
    storage.db.close();
  }
});

test("rotation lets a current member finish expired stages while preserving old file versions", async () => {
  const {store, storage, state, create, bucket} = host();
  const retained = tree("retained"), abandoned = tree("abandoned");
  await publish(store, retained);
  store.withFieldPins((pins) => pins.replace(digest("version"), [], [retained.root]));
  const batch = abandoned.objects.slice(0, 2);
  store.reserve(abandoned.transfer, batch.map((entry) => entry.upload));
  for (const item of batch) await store.put(abandoned.transfer, item.upload.hash, item.bytes);
  const newcomer = (sameGroup = true) => create({
    ...(sameGroup ? {} : {groupId: digest("different-group")}),
    epoch: digest("rotation"), deviceId: "remaining", generation: "current", authorize: () => true,
    historyAllowed: (_, file) => file.root === retained.root,
  });
  state.live = false;
  assert.equal(await newcomer().sweep(5), 0);
  state.now += day;
  assert.equal(await newcomer(false).sweep(5), 0);
  assert.equal(await newcomer().sweep(1), 1);
  invariants(storage);
  assert.equal(await newcomer().sweep(5), 1);
  assert.equal(storage.db.prepare("SELECT staged FROM sf_owner").get()?.staged, 0);
  assert.equal(bucket.data.size, retained.objects.length);
  const received = await newcomer().get(retained.leaf, 32, retained.root);
  assert.deepEqual(received.bytes, retained.objects[0]!.bytes);
  invariants(storage);
  storage.db.close();
});
