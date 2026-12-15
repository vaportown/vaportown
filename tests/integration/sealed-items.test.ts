// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { SealedJournal } from "../../packages/adapters/src/sealed-items/index.ts";
import { publish, tree, digest, Storage } from "../support/sealed-files.ts";
import { restoreWrongKey, signedJournal } from "../support/sealed-items.ts";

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

// spec[verify crypto.sync.column-sealed]
async function checkRestoredGap(restore: "delete" | "swap") {
  const {h, build, next, state, grant} = signedJournal();
  const peer = signedJournal("dev_" + "4".repeat(26));
  const authors = [...grant.authors, ...peer.grant.authors];
  const first = next(), second = next(first);
  state.grant = {...grant, authors};
  const saved = await build().push({items: [first, second]});
  assert.equal(saved.receipts[1]!.server_seq, 2);
  state.grant = {...peer.grant, authors};
  const last = peer.next();
  assert.equal((await build().push({items: [last]})).head_seq, 3);
  if (restore === "delete") {
    h.storage.db.exec("DELETE FROM sj_item WHERE seq=2");
  } else {
    const db = h.storage.db;
    const ddl = db.prepare("SELECT sql FROM sqlite_schema WHERE name='sj_item'").get()?.sql;
    assert.ok(typeof ddl === "string");
    db.exec(ddl.replace("CREATE TABLE sj_item", "CREATE TABLE spare"));
    db.exec("INSERT INTO spare SELECT * FROM sj_item WHERE seq<>2");
    assert.equal((await build().push({items: [last]})).head_seq, 3);
    const counters = () => db.prepare("SELECT total_changes(),data_version FROM pragma_data_version").get();
    const before = counters();
    h.storage.transactionSync(() => db.exec(`
      ALTER TABLE sj_item RENAME TO old;
      ALTER TABLE spare RENAME TO sj_item;`));
    assert.deepEqual(counters(), before);
  }
  const head = () => h.storage.db.prepare("SELECT seq,bytes FROM sj_head").get();
  const before = head();
  state.grant = {...grant, authors};
  await assert.rejects(build().push({items: [second]}), {code: "storage"});
  state.grant = {...peer.grant, authors};
  await assert.rejects(build().push({items: [last, peer.next(last)]}), {code: "storage"});
  assert.deepEqual(head(), before);
  assert.deepEqual(h.storage.sql.exec("SELECT seq FROM sj_item ORDER BY seq").toArray().map(r => r.seq), [1, 3]);
  assert.equal(build().pull({since_seq: 0, limit: 1}).changes.length, 1);
  assert.throws(() => build().pull({since_seq: 1, limit: 1}), {code: "storage"});
  if (restore === "swap") {
    h.storage.db.exec("INSERT INTO sj_item SELECT * FROM old WHERE seq=2");
    state.grant = {...grant, authors};
    const retried = await build().push({items: [second]});
    assert.deepEqual(retried.receipts[0], saved.receipts[1]);
    assert.deepEqual(head(), before);
  }
  h.storage.db.close();
  peer.h.storage.db.close();
}

test("a restored gap cannot reassign a signed receipt behind another author's tail",
  () => checkRestoredGap("delete"));
test("swapping in a partial table with the same primary key cannot reassign a signed receipt",
  () => checkRestoredGap("swap"));

test("a warm writer checks new positions without recounting its own acknowledged prefix", async () => {
  const {h, next, build} = signedJournal();
  let scans = 0;
  const exec = h.storage.sql.exec;
  h.storage.sql.exec = (sql, ...args) => {
    if (/count\(\*\) FROM sj_item/i.test(sql)) scans++;
    return exec(sql, ...args);
  };
  const page = [next()];
  while (page.length < 40) page.push(next(page.at(-1)));
  await build().push({items: page});
  // An independent SQL write forces one fresh check. Reopening a request
  // adapter over the same connection can reuse the verified prefix.
  h.storage.db.exec("UPDATE sj_head SET bytes=bytes");
  await build().push({items: page});
  assert.equal(scans, 1);
  let prior = page.at(-1)!;
  for (let n = 0; n < 8; n++) {
    prior = next(prior);
    const saved = await build().push({items: [prior]});
    assert.deepEqual(await build().push({items: [prior]}), saved);
  }
  assert.equal(scans, 1);
  h.storage.db.exec("DELETE FROM sj_item WHERE seq=17");
  await assert.rejects(build().push({items: [prior]}), {code: "storage"});
  assert.equal(scans, 2);
  h.storage.db.close();
});

test("a row-only restore cannot reuse a verified prefix after losing the sequence key", async () => {
  const {h, next, build} = signedJournal();
  const a = next(), b = next(a), c = next(b);
  await build().push({items: [a,b,c]});
  const version = () => h.storage.sql.exec("SELECT total_changes(),data_version FROM pragma_data_version").toArray();
  const before = version();
  h.storage.db.exec(`
    ALTER TABLE sj_item RENAME TO old;
    CREATE TABLE sj_item AS SELECT * FROM old WHERE seq<>2;
    DROP TABLE old;`);
  assert.deepEqual(version(), before);
  await assert.rejects(build().push({items: [c]}), {code: "storage"});
  h.storage.db.close();
});

// spec[verify crypto.sync.column-sealed]
for (const [key, moved] of [["composite", 1], ["descending", 1.5], ["without rowid", 1.5]] as const) {
  test(`a matching count cannot hide a missing position after restore (${key})`, async () => {
    const {h, build, next} = signedJournal();
    const db = h.storage.db;
    try {
      const a = next(), b = next(a), c = next(b);
      const saved = await build().push({items: [a, b, c]});
      assert.equal(saved.receipts[1]!.server_seq, 2);
      restoreWrongKey(db, key);
      const positions = () => db.prepare("SELECT seq FROM sj_item ORDER BY seq").all().map(r => r.seq);
      assert.deepEqual(positions(), [1, moved, 3]);
      await assert.rejects(build().push({items: [b]}), {code: "storage"});
      await assert.rejects(build().push({items: [c, next(c)]}), {code: "storage"});
      assert.throws(() => build().pull({...all, limit: 1}), {code: "storage"});
      assert.equal(db.prepare("SELECT seq FROM sj_head").get()?.seq, 3);
      assert.deepEqual(positions(), [1, moved, 3]);
      db.exec("DROP TABLE sj_item; ALTER TABLE original RENAME TO sj_item");
      assert.deepEqual(await build().push({items: [a, b, c]}), saved);
      assert.deepEqual(build().pull(all).changes.map(change => change.item), [a, b, c]);
    } finally { db.close(); }
  });
}

test("an ambiguous journal head after restore cannot select a receipt or serve a page", async () => {
  const {h, build, next} = signedJournal();
  const db = h.storage.db;
  try {
    const first = next();
    const saved = await build().push({items: [first]});
    db.exec(`ALTER TABLE sj_head RENAME TO original;
      CREATE TABLE sj_head AS SELECT * FROM original;
      INSERT INTO sj_head SELECT slot,group_id,seq,0 FROM original;`);
    for (const slot of [1, 2]) {
      db.prepare("UPDATE sj_head SET slot=? WHERE bytes=0").run(slot);
      await assert.rejects(build().push({items: [first]}), {code: "storage"});
      assert.throws(() => build().pull(all), {code: "storage"});
    }
    db.exec("DROP TABLE sj_head; ALTER TABLE original RENAME TO sj_head");
    assert.deepEqual(await build().push({items: [first]}), saved);
  } finally { db.close(); }
});

test("a second connection cannot leave a verified prefix valid after a partial restore", async () => {
  const dir = mkdtempSync(join(tmpdir(), "journal-"));
  const path = join(dir, "test.sqlite");
  const storage = new Storage(new DatabaseSync(path));
  const second = new DatabaseSync(path);
  try {
    const {next, build} = signedJournal(undefined, storage);
    const a = next(), b = next(a), c = next(b);
    await build().push({items: [a,b,c]});
    await build().push({items: [c]});
    second.exec("DELETE FROM sj_item WHERE seq=2");
    await assert.rejects(build().push({items: [c, next(c)]}), {code: "storage"});
    assert.equal(storage.db.prepare("SELECT seq FROM sj_head").get()?.seq, 3);
  } finally {
    second.close();
    storage.db.close();
    rmSync(dir, {recursive: true, force: true});
  }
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
    "UPDATE sf_object SET refs='[]' WHERE hash=(SELECT root FROM sf_transfer)",
    "UPDATE sf_object SET refs='[]' WHERE hash<>(SELECT root FROM sf_transfer)",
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
