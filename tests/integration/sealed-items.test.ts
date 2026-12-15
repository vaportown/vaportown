// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { strict as assert } from "node:assert";
import test from "node:test";
import { SealedJournal } from "../../packages/adapters/src/sealed-items/index.ts";
import { publish, tree, digest } from "../support/sealed-files.ts";
import { signedJournal } from "../support/sealed-items.ts";

const all = {since_seq: 0, limit: 40};

test("ciphertext, roots, and the sequence commit together or retry after restart", async () => {
  const {h, build, journal, next, state, hash} = signedJournal();
  const graph = tree();
  const first = next();
  const second = next(first, [graph.root]);
  const push = () => build().push({items:[first, second]});
  await assert.rejects(push, /missing/);
  assert.equal(journal.pull(all).head_seq, 0);
  await publish(h.store, graph);
  state.fits = false;
  await assert.rejects(push, /quota/);
  assert.equal(journal.pull(all).head_seq, 0);
  const pins = () => h.storage.sql.exec("SELECT holder FROM sf_field_pin").toArray().map(r => r.holder);
  assert.deepEqual(pins(), []);
  state.fits = true;
  const lost = await push();
  assert.deepEqual(await push(), lost);
  assert.deepEqual(pins(), [hash(second)]);
  assert.equal(lost.receipts[1]!.server_seq, 2);
  const third = next(second);
  assert.equal((await build().push({items:[second,third]})).head_seq, 3);
  assert.deepEqual(build().pull(all).changes.map(c => c.item), [first,second,third]);
  assert.equal(h.bucket.data.size, graph.objects.length);
  h.storage.db.close();
});

test("stale membership, a replay fork, and a repeated field stamp leave the next position usable", async () => {
  const {h, journal, next, resign, state, grant} = signedJournal();
  const a = next(), b = next(a);
  const interrupted = journal.push({items:[a]});
  state.grant = {...grant, head:digest("changed")};
  await assert.rejects(interrupted, /denied/);
  state.grant = grant;
  assert.equal((await journal.push({items:[a]})).head_seq, 1);
  const fork = resign({...a, ciphertext:b.ciphertext});
  await assert.rejects(journal.push({items:[fork]}), /conflict/);
  await assert.rejects(journal.push({items:[resign({...b, field:a.field})]}), /conflict/);
  await assert.rejects(journal.push({items:[resign({...b, prev:digest("fork")})]}), /conflict/);
  assert.equal((await journal.push({items:[b]})).head_seq, 2);
  assert.throws(() => journal.pull({...all,since_seq:3}), /conflict/);
  h.storage.db.close();
});

test("a damaged page fails closed at the cursor, even when the last row survived", async () => {
  const {h,journal,next} = signedJournal();
  const a = next(), b = next(a), c = next(b);
  await journal.push({items:[a,b,c]});
  h.storage.sql.exec("DELETE FROM sj_item WHERE seq=2");
  assert.throws(() => journal.pull(all), /storage/);
  assert.equal(journal.pull({...all,limit:1}).head_seq, 3);
  h.storage.sql.exec("DELETE FROM sj_item WHERE seq=3");
  assert.throws(() => journal.pull(all), /storage/);
  h.storage.db.close();
});

test("a full page of maximum fields with 64 roots fits the native transport", async () => {
  const {h,journal,next} = signedJournal();
  const graphs = Array.from({length:64}, (_,i) => tree(String(i)));
  for (const graph of graphs) await publish(h.store, graph);
  const roots = graphs.map(v => v.root).sort();
  const items = [next(undefined,roots)];
  while (items.length < 40) items.push(next(items.at(-1), roots));
  await journal.push({items});
  const page = journal.pull(all);
  assert.equal(page.changes.length, 40);
  assert.ok(JSON.stringify(page).length < 512 * 1024);
  h.storage.db.close();
});

test("retry and pull refuse a damaged attachment pin or lost catalog root", async () => {
  for (const damage of [
    "DELETE FROM sf_field_pin", "DELETE FROM sf_object WHERE hash=(SELECT root FROM sf_transfer)",
    "UPDATE sf_transfer SET state='retired'", "UPDATE sf_object SET ready=0 WHERE hash=(SELECT root FROM sf_transfer)",
    "DELETE FROM sf_object WHERE refs='[]'", "UPDATE sf_object SET ready=0 WHERE refs='[]'",
  ]) {
    const {h, build, journal, next} = signedJournal();
    const {root} = await publish(h.store);
    const first = next(undefined, [root]);
    const push = () => build().push({items: [first]});
    const receipt = await push();
    assert.deepEqual(await push(), receipt);
    assert.equal(journal.pull(all).head_seq, 1);
    h.storage.db.exec(damage);
    await assert.rejects(push, {code: "storage"});
    assert.throws(() => build().pull(all), {code: "storage"});
    h.storage.db.close();
  }
});

// spec[verify files.delete.person-or-rule]
test("a lost journal pin cannot turn an acknowledged attachment into a deletion", async () => {
  const {h, journal, next} = signedJournal();
  const graph = await publish(h.store);
  await journal.push({items: [next(undefined, [graph.root])]});
  h.storage.db.exec("DELETE FROM sf_field_pin");
  const restored = h.create();
  const holder = digest("temporary local copy");
  assert.equal(restored.unpin(graph.root, holder, restored.pin(graph.root, holder)), true);
  h.state.approved = h.state.ack = true;
  assert.throws(() => restored.retire({...graph, witness: digest("approval")}), {code: "storage"});
  h.state.now += 31 * 86_400_000;
  assert.equal(await h.create().sweep(8), 0);
  assert.equal(h.bucket.deletes, 0);
  assert.equal(h.storage.db.prepare("SELECT count(*) AS n FROM sj_item").get()?.n, 1);
  h.storage.db.close();
});

test("new attachments refuse an incomplete file after a partial restore", async () => {
  const {h, journal, next} = signedJournal();
  const receipt = await publish(h.store);
  h.storage.db.exec("DELETE FROM sf_object WHERE refs='[]'");
  await assert.rejects(journal.push({items: [next(undefined, [receipt.root])]}), {code: "missing"});
  assert.equal(journal.pull(all).head_seq, 0);
  assert.throws(() => h.store.commit(receipt), {code: "storage"});
  assert.throws(() => h.store.generation(receipt), {code: "storage"});
  h.storage.db.close();
});

test("the journal and file catalog must belong to the same transaction", () => {
  const {h, state} = signedJournal();
  const other = signedJournal();
  assert.throws(() => new SealedJournal(h.storage, other.h.store, {
    current: () => state.grant, nowMs: () => 100, fits: () => true,
  }), {code: "storage"});
  h.storage.db.close();
  other.h.storage.db.close();
});
