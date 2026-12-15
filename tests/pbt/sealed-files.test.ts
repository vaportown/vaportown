// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import fc from "fast-check";
import { complete, hash, uploads, type Node } from "../../packages/adapters/src/sealed-files/wire.ts";
import { SealedFileError } from "../../packages/adapters/src/sealed-files/types.ts";
import { digest, fixture, host, tree } from "../support/sealed-files.ts";

const protocol = "specs/protocols/sealed-files.mjs";
const hashArb = fc.uint8Array({ minLength: 32, maxLength: 32 }).map((bytes) => Buffer.from(bytes).toString("hex"));
const run = { seed: 23401, numRuns: 100 };

test("the lifecycle model catches eight mutations and agrees with the graph validator", () => {
  assert.match(execFileSync(process.execPath, [protocol], { encoding: "utf8" }), /766 states, 8 mutants rejected/);
  const graph = tree();
  const root = graph.root;
  const nodes: Node[] = graph.uploads.map((node) => ({ ...node, ready: 1 }));
  const randomNodes = fc.array(fc.record({
    hash: fc.constantFrom(...nodes.map((node) => node.hash)),
    refs: fc.array(fc.constantFrom(...nodes.map((node) => node.hash)), { maxLength: 5 }),
    ready: fc.integer({ min: 0, max: 1 }),
    bytes: fc.integer({ min: 28, max: 256 }),
  }), { maxLength: 8 });
  const cases = [
    nodes, nodes.toReversed(), nodes.slice(1), nodes.concat(nodes[0]!),
    ...nodes.map((_, i) => nodes.map((node, j) => ({ ...node, ready: Number(i !== j) }))),
    ...fc.sample(randomNodes, run),
  ];
  const answers: boolean[] = JSON.parse(execFileSync(process.execPath, [protocol, "--oracle"], {
    encoding: "utf8", input: JSON.stringify(cases.map((nodes) => ({ nodes, root }))),
  }));
  assert.equal(answers.length, cases.length);
  for (const [index, sample] of cases.entries()) {
    if (answers[index]) complete(sample, root);
    else assert.throws(() => complete(sample, root), { code: "incomplete" });
  }
});

// spec[verify files.sync.encrypted-blocks+2]
test("callbacks, ambiguous writes, and expiry agree with the cleanup model at each boundary", async () => {
  const cases: string[][] = [];
  for (const outcome of ["arrive", "reject"]) {
    for (const position of [0, 1, 3, 4]) {
      const trace = ["elapsed", "claim", "delete", "reap", "reap"];
      // The store claims and deletes in one sweep. The DST suite separately
      // pauses the bucket between deletion and the durable receipt.
      trace.splice(position, 0, outcome);
      if (outcome === "reject") trace.push("materialize", "reap");
      cases.push(["reserve", "send", ...trace]);
    }
  }
  const answers: unknown[][] = JSON.parse(execFileSync(process.execPath, [protocol, "--cleanup"], {
    encoding: "utf8", input: JSON.stringify(cases),
  }));
  for (const [i, trace] of cases.entries()) {
    const {storage, create, bucket, state} = host();
    const graph = tree(), first = graph.objects[0]!;
    const started = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
    let key = "";
    let expired = false;
    let put: Promise<void> | undefined;
    bucket.beforePut = () => { started.resolve(); return finish.promise; };
    try {
      for (const [tick, action] of trace.entries()) {
        const store = create();
        switch (action) {
          case "reserve": {
            const {generation} = store.reserve(graph.transfer, [first.upload]);
            key = `users/account/sealed/${generation}/${graph.leaf}`;
            break;
          }
          case "send":
            put = store.put(graph.transfer, graph.leaf, first.bytes);
            await started.promise;
            break;
          case "arrive":
          case "reject":
            if (action === "arrive") finish.resolve();
            else finish.reject(new Error("unknown result"));
            if (expired) await assert.rejects(put!, {code: "expired"});
            else if (action === "reject") await assert.rejects(put!, {code: "storage"});
            else await put;
            break;
          case "materialize": bucket.data.set(key, first.bytes); break;
          case "elapsed": state.now += 86_400_000; expired = true; break;
          case "claim": continue;
          case "delete": await store.sweep(1); break;
          case "reap":
            state.now += 30 * 86_400_000;
            await store.sweep(1);
            break;
          default: assert.fail(action);
        }
        const watched = !!storage.db.prepare("SELECT 1 FROM sf_late").get();
        const pending = storage.db.prepare("SELECT pending FROM sf_object UNION ALL SELECT pending FROM sf_late")
          .get()?.pending ?? 0;
        assert.deepEqual({stored: bucket.data.has(key), watched, pending}, answers[i]![tick], trace.join(" "));
      }
    } finally {
      storage.db.close();
    }
  }
});

// spec[verify crypto.sync.opaque-keys-and-blobs]
test("only canonical hashes and bounded, uniquely ordered references reach the catalog", () => {
  fc.assert(fc.property(fc.oneof(hashArb, fc.string({ maxLength: 128 })), (s) => {
    if (Buffer.from(s, "hex").length === 32 && Buffer.from(s, "hex").toString("hex") === s) assert.equal(hash(s), s);
    else assert.throws(() => hash(s), SealedFileError);
  }), run);
  fc.assert(fc.property(hashArb, fc.array(hashArb, { maxLength: 8 }), (address, children) => {
    const refs = [...new Set(children)].filter((h) => h !== address).sort();
    const value = { hash: address, refs, bytes: 33 };
    const parsed = uploads([value]);
    assert.deepEqual(parsed, [value]);
    assert.notEqual(parsed[0]?.refs, value.refs);
    if (refs.length > 1) assert.throws(() => uploads([{ ...value, refs: refs.toReversed() }]));
    if (refs.length) assert.throws(() => uploads([{ ...value, refs: refs.concat(refs[0]!) }]));
    for (const bad of [value.hash + "/", value.hash + "\n", "./" + value.hash]) assert.throws(() => hash(bad));
    assert.throws(() => uploads([{ ...value, refs: [address] }]));
    assert.throws(() => uploads([{ ...value, bytes: refs.length ? 8193 : 1048605 }]));
    assert.throws(() => uploads([{ ...value, bytes: 27 }]));
    assert.throws(() => uploads([{ ...value, label: "private" } as typeof value]));
    assert.throws(() => uploads([value, value]));
  }), run);
});

test("SQL reservations charge exactly once and fail atomically across retries and quota edges", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 16 }), fc.integer({ min: 0, max: 512 }), (n, cap) => {
    const { storage, create } = host();
    try {
      const store = create({ maxStagedBytes: cap });
      const transfer = digest("batch");
      const batch = Array.from({length: n}, (_, i) => fixture(String(i)).upload);
      if (n * 32 <= cap) {
        const reservation = store.reserve(transfer, batch);
        assert.deepEqual(store.reserve(transfer, batch), reservation);
        assert.throws(() => store.reserve(transfer, [{...batch[0]!, bytes: 36}]), { code: "conflict" });
      } else {
        assert.throws(() => store.reserve(transfer, batch), { code: "quota" });
      }
      const totals = storage.db.prepare("SELECT bytes,staged FROM sf_owner").get()!;
      assert.equal(totals.bytes, n * 32 <= cap ? n * 32 : 0);
      assert.equal(totals.staged, totals.bytes);
    } finally {
      storage.db.close();
    }
  }), { ...run, numRuns: 24 });
});
