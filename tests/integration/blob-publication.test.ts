// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { limits } from "../../apps/web/src/server/sync-admission.ts";
import { SYNC_R2_MAX_BYTES, SYNC_MAX_MONTHLY_BLOB_PUTS, SYNC_D1_MAX_BYTES } from "../../packages/contracts/src/index.ts";
import { blobRelay, day, digest, note, ref, sample, sha } from "../support/blob-relay.ts";

it("keeps live bytes readable after a partial restore without guessing a managed count", async t => {
  for (const fault of ["DELETE FROM _vapor_blob_refs", "UPDATE _vapor_blob_refs SET refs='broken'",
    "UPDATE _vapor_blob_refs SET refs=0.5", "UPDATE _vapor_blob_refs SET refs=0"]) {
    const r = await blobRelay();
    t.after(r.close);
    assert.equal((await r.put()).status, 200);
    assert.equal((await r.push([note(1)])).status, 200);
    r.db.exec(fault);
    r.restart();
    const upload = await r.put();
    const edits = await r.push([note(2, ref, "b"), note(3, null, "b")]);
    await r.pull(r.ledger().headSeq);
    r.state.now += 31 * day;
    await r.fire();
    assert.deepEqual(r.state.deleted, [], fault);
    assert.equal(await (await r.get()).text(), sample);
    assert.equal(upload.status, 503);
    assert.equal(edits.status, 503);
    assert.equal((await r.push([note(2, null)])).status, 503);
    assert.equal(r.ledger().headSeq, 1);
    assert.equal(r.ledger().r2Bytes, sample.length);
    assert.equal(r.state.writes, 1);
  }
});

it("rolls back the full publication when a managed count disappears after preflight", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  await r.push([note(1)]);
  const ledger = r.ledger();
  r.db.exec(`CREATE TRIGGER lose_count BEFORE INSERT ON _vapor_changelog WHEN NEW.server_seq=2
    BEGIN DELETE FROM _vapor_blob_refs; END`);
  assert.equal((await r.push([note(2, ref, "b")])).status, 409);
  assert.deepEqual(r.ledger(), ledger);
  assert.equal(r.count("entities"), 1);
  assert.equal(r.count("changelog"), 1);
  assert.equal(r.db.prepare("SELECT refs FROM _vapor_blob_refs").get()!.refs, 1);
});

it("keeps uncounted legacy objects pinned across verified publication and release", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  r.db.exec("DELETE FROM _vapor_blob_state; DELETE FROM _vapor_blob_refs");
  assert.equal((await r.put()).status, 200);
  assert.equal((await r.push([note(1), note(2, null)])).status, 200);
  await r.pull(2);
  r.state.now += 31 * day;
  await r.fire();
  assert.equal(await (await r.get()).text(), sample);
  assert.deepEqual(r.state.deleted, []);
});

it("keeps the previous readiness verdict when verification cannot reach storage", async t => {
  for (const legacy of [true, false]) for (const upload of [true, false]) {
    const r = await blobRelay();
    t.after(r.close);
    await r.put();
    await r.push([note(1)]);
    if (legacy) r.db.exec("DELETE FROM _vapor_blob_state");
    const get = r.blobs.get;
    r.blobs.get = async () => { throw new Error("temporary"); };
    const failed = upload ? await r.put() : await r.push([note(1)]);
    r.blobs.get = get;
    r.restart();
    assert.equal((await r.get()).status, 200);
    assert.equal(failed.status, 503);
    assert.equal((await r.push([note(1)])).status, 200);
    assert.equal(r.state.writes, 1);
    assert.equal(r.count("blob_repairs"), 0);
  }
});

it("keeps a fresh reservation unreadable across a temporary verification failure", async t => {
  const r = await blobRelay();
  t.after(r.close);
  const get = r.blobs.get;
  r.blobs.get = async () => null;
  assert.equal((await r.put()).status, 503);
  r.blobs.get = get;
  r.restart();
  assert.equal((await r.get()).status, 404);
  assert.equal((await r.push([note(1)])).status, 409);
  assert.equal((await r.put()).status, 200);
  assert.equal((await r.push([note(1)])).status, 200);
  assert.equal(r.state.writes, 1);
});

it("recovers the stored head and charges when a write rediscovers a populated database", async t => {
  for (const upload of [true, false]) {
    const r = await blobRelay();
    t.after(r.close);
    assert.equal((await r.put()).status, 200);
    assert.equal((await r.push([note(1),note(2, "two", "b"),note(3, "three", "c")])).status, 200);
    assert.equal((await r.pull(3)).status, 200);
    const original = r.ledger();
    r.control.exec("DELETE FROM user_sync_databases");
    r.restart();
    const response = upload ? await r.put('"other"') : await r.push([note(4, "four", "d")]);
    assert.equal(response.status, 200);
    const ledger = r.ledger();
    assert.equal(ledger.headSeq, upload ? 3 : 4);
    assert.equal(ledger.r2Bytes, original.r2Bytes + (upload ? 7 : 0));
    assert.equal(ledger.watermarkSeq, original.watermarkSeq);
    assert.ok(ledger.monthlyWriteOps >= original.monthlyWriteOps);
    assert.equal(ledger.monthlyBlobPuts, original.monthlyBlobPuts + (upload ? 1 : 0));
    assert.equal((await r.pull(0, "two")).status, 200);
    assert.equal((await r.get()).status, 200);
  }
});

it("stops cleanup on corrupt cursors without losing history or changing the ledger", async t => {
  for (const column of ["acked_seq='broken'", "updated_at_ms='broken'", "acked_seq=300",
    "acked_seq=-1", "updated_at_ms=-1", "acked_seq=0.25"]) {
    const r = await blobRelay();
    t.after(r.close);
    assert.equal((await r.push([note(1, "one"), note(2, "two")])).status, 200);
    const original = r.ledger();
    assert.equal(r.db.prepare("UPDATE _vapor_device_cursors SET " + column).run().changes, 1);
    await r.fire();
    assert.equal(r.count("changelog"), 2, column);
    assert.deepEqual(r.ledger(), original, column);
    assert.ok(r.state.due, column);
  }
});

it("stops a pull before a missing retained sequence can advance the device", async t => {
  const r = await blobRelay();
  t.after(r.close);
  const ops = [1,2,3].map(i => note(i, "text", String(i)));
  assert.equal((await r.push(ops)).status, 200);
  r.db.exec("DELETE FROM _vapor_changelog WHERE server_seq=2");
  for (const seq of [0, 1]) {
    assert.equal((await r.pull(seq, "two")).status, 503);
    assert.equal(r.count("device_cursors"), 1);
    assert.equal(r.ledger().watermarkSeq, 0);
  }
});

it("holds a duplicate PUT across another device's maintenance and rejects missing, malformed or mis-sized publication", async t => {
  const r = await blobRelay();
  t.after(r.close);
  assert.equal((await r.push([note(1)])).status, 409);
  assert.equal((await r.put(sample, "application/json", "1".repeat(64))).status, 400);
  assert.equal((await r.put("invalid JSON")).status, 400);
  assert.equal((await r.put()).status, 200);
  for (const invalid of [{ bytes: 1 }, { mime: "text/html" }, { extra: 2 }, { bytes: -1 }, { sha256: "A".repeat(64) }]) {
    const denied = await r.push([note(1, { _vapor_blob: { ...ref._vapor_blob, ...invalid } }), note(2, null)]);
    assert.ok([400, 409].includes(denied.status), await denied.text());
  }
  assert.equal(r.ledger().headSeq, 0);
  assert.equal((await r.push([note(1), note(2, null)])).status, 200);
  assert.equal((await r.pull(2)).status, 200);
  r.state.now += 31 * day;
  const duplicate = await r.put();
  assert.equal(duplicate.status, 200);
  assert.equal((await duplicate.json()).deduplicated, true);
  assert.equal(r.ledger().r2Bytes, sample.length);
  assert.equal((await r.pull(2, "two")).status, 200);
  assert.equal((await r.get()).status, 200);
  assert.equal((await r.push([note(3)])).status, 200);
  r.state.now += 31 * day;
  await r.pull(3);
  assert.equal(await (await r.get()).text(), sample);
  assert.equal(r.ledger().r2Bytes, sample.length);
  assert.equal(r.state.writes, 1);
  assert.deepEqual(r.state.deleted, []);
});

it("staging needs verified bytes and an unexpired hold, with one debit across failed PUT and retry", async t => {
  const r = await blobRelay();
  t.after(r.close);
  r.state.failPut = true;
  await assert.rejects(r.put(), /interrupted PUT/);
  assert.equal((await r.get()).status, 404);
  assert.equal((await r.push([note(1)])).status, 409);
  r.state.failPut = false;
  r.state.corrupt = true;
  assert.equal((await r.put()).status, 502);
  assert.equal((await r.push([note(1)])).status, 409);
  r.state.corrupt = false;
  assert.equal((await r.put()).status, 200);
  assert.equal(r.ledger().monthlyBlobPuts, 1);
  assert.equal(r.ledger().r2Bytes, sample.length);
  r.state.now += day;
  assert.equal((await r.push([note(1)])).status, 409);
  assert.equal((await r.put()).status, 200);
  assert.equal((await r.push([note(1)])).status, 200);
  r.state.corrupt = true;
  assert.notEqual((await r.get()).status, 200);
});

it("expires abandoned and failed staging with no cursor activity and no double credit", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  r.state.failPut = true;
  await assert.rejects(r.put(JSON.stringify("abandoned")), /interrupted PUT/);
  r.state.now += day;
  r.restart();
  await r.fire();
  assert.equal(r.count("blobs_meta"), 0);
  assert.equal(r.ledger().r2Bytes, 0);
  assert.equal(r.state.due, null);
});

it("advances a bounded changelog backlog past one slice after a restart without another client pull", async t => {
  const r = await blobRelay();
  t.after(r.close);
  for (let batch = 0; batch < 8; batch++) {
    const ops = Array.from({ length: 40 }, (_, i) => note(40 * batch + i + 1, i, String(40 * batch + i)));
    const pushed = await r.push(ops);
    assert.equal(pushed.status, 200, await pushed.text());
  }
  assert.equal(r.ledger().headSeq, 320);
  await r.pull(320);
  assert.equal(r.count("changelog"), 70);
  r.restart();
  await r.fire();
  assert.equal(r.count("changelog"), 1);
  assert.equal(r.state.due, null);
  r.state.calls = 0;
  assert.equal((await r.pull(320)).status, 200);
  assert.equal(r.state.calls, 1, "single ledger and cursor read for an idle device");
});

it("ignores unrelated digests and protects a pre-migration generation with incomplete history", async t => {
  const r = await blobRelay();
  t.after(r.close);
  assert.equal((await r.put()).status, 200);
  assert.equal((await r.push([note(1, { checksum: digest, note: "sha256:" + digest })])).status, 200);
  assert.equal(r.db.prepare("SELECT refs FROM _vapor_blob_refs").get()!.refs, 0);
  r.db.exec("DELETE FROM _vapor_blob_state");
  r.db.prepare("INSERT INTO _vapor_blob_cleanup VALUES(?,?)").run(sha("old") + "/unknown", 8);
  assert.equal((await r.put()).status, 200);
  assert.equal((await r.push([note(2), note(3, null)])).status, 200);
  r.state.now += 40 * day;
  await r.pull(3);
  assert.equal((await r.get()).status, 200);
  assert.deepEqual(r.state.deleted, []);
  assert.equal(r.ledger().r2Bytes, sample.length);
});

it("protects historical downloads past cursor expiry and keeps an unrelated alarm's due time", async t => {
  const r = await blobRelay();
  t.after(r.close);
  const foreign = r.state.now + 1000;
  r.state.due = foreign;
  await r.put();
  assert.equal(r.state.due, foreign);
  await r.fire();
  assert.ok(r.state.due! > foreign);
  await r.push([note(1), note(2, null)]);
  r.state.now += 31 * day;
  const page = await r.pull(0, "two");
  assert.equal((await page.json()).changes[0].envelope.value._vapor_blob.sha256, digest);
  await r.pull(2, "two");
  await r.fire();
  assert.equal(await (await r.get()).text(), sample);
  assert.equal((await r.push([note(3)])).status, 409, "a download hold grants no publishing rights");
  await r.fire();
  assert.equal((await r.get()).status, 404);
  assert.equal(r.ledger().r2Bytes, 0);
});

it("stops background work after a subscription lapses and resumes only on authorized traffic", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  await r.subscription(false);
  r.restart();
  const calls = r.state.calls;
  await r.fire();
  assert.equal(r.state.due, null);
  assert.equal(r.state.calls, calls);
  assert.deepEqual(r.state.deleted, []);
  assert.equal(r.ledger().r2Bytes, sample.length);
  await r.subscription(true);
  await r.pull(0);
  assert.equal(r.ledger().r2Bytes, 0);
});

it("cannot reprovision or switch databases when a cleanup alarm wakes after a directory change", async t => {
  for (const command of ["DELETE FROM user_sync_databases", "UPDATE user_sync_databases SET database_id='elsewhere'"]) {
    const r = await blobRelay();
    t.after(r.close);
    await r.put();
    r.control.exec(command);
    r.restart();
    const calls = r.state.calls;
    await r.fire();
    assert.equal(r.state.due, null);
    assert.equal(r.state.calls, calls);
    assert.deepEqual(r.state.deleted, []);
    assert.equal(r.ledger().r2Bytes, sample.length);
  }
});

it("defers a budget-blocked cleanup until the next quota month, even after eviction", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  r.local.exec("UPDATE sync_admission SET used=1000000000 WHERE resource='blobRequests'");
  r.restart();
  await r.fire();
  assert.deepEqual(r.state.deleted, []);
  assert.equal(r.ledger().r2Bytes, sample.length);
  assert.equal(r.state.due, Date.UTC(2030, 1, 1));
  r.restart();
  await r.fire();
  assert.equal(r.ledger().r2Bytes, 0);
  assert.equal(r.state.deleted.length, 1);
  assert.equal(r.state.due, null);
});

it("refuses publication if the object disappeared or changed after PUT and can repair a missing generation", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  const key = digest + "/" + r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
  await r.mem.delete("fixture", key);
  assert.equal((await r.push([note(1)])).status, 409);
  assert.equal(r.count("entities"), 0);
  assert.equal((await r.put()).status, 200);
  assert.equal(r.ledger().r2Bytes, sample.length);
  r.state.corrupt = true;
  assert.equal((await r.push([note(1)])).status, 409);
  assert.equal(r.count("entities"), 0);
  r.state.corrupt = false;
  assert.equal((await r.put()).status, 200);
  assert.equal((await r.push([note(1)])).status, 200);
});

it("checks stored winners even on an identical retry or a batch containing only one other edit", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  await r.push([note(1)]);
  const original = r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
  const key = digest + "/" + original;
  await r.mem.delete("fixture", key);
  for (const ops of [[note(1)], [note(1), note(2, "unrelated", "other")]]) {
    const res = await r.push(ops);
    assert.equal(res.status, 409);
    assert.equal((await res.json()).error.code, "BLOB_NOT_READY");
    assert.equal(r.ledger().headSeq, 1);
    assert.equal(r.count("entities"), 1);
  }
  await r.put();
  const retry = await r.push([note(1)]);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).accepted, 0);
  assert.equal(r.ledger().headSeq, 1);
});

it("replaces actual same-sized corruption under a fresh key and keeps the old debit and bytes", async t => {
  const r = await blobRelay();
  t.after(r.close);
  const wrong = JSON.stringify("y".repeat(8500));
  const generation = () => String(r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation);
  await r.put();
  await r.push([note(1)]);
  const oldKey = digest + "/" + generation();
  await r.mem.put("fixture", oldKey, new TextEncoder().encode(wrong), "application/json");
  const repair = await r.put();
  assert.equal(repair.status, 200, await repair.clone().text());
  assert.equal((await repair.json()).deduplicated, false);
  assert.notEqual(digest + "/" + generation(), oldKey);
  assert.equal(await (await r.get()).text(), sample);
  assert.equal((await r.push([note(1)])).status, 200);
  assert.equal(r.ledger().r2Bytes, sample.length * 2);
  assert.equal(r.ledger().monthlyBlobPuts, 2);
  assert.equal(r.db.prepare("SELECT refs FROM _vapor_blob_refs").get()!.refs, 1);
  assert.equal((await (await r.put()).json()).deduplicated, true);
  assert.equal(r.state.writes, 2);
  await r.push([note(2, "removed")]);
  r.state.now += 31 * day;
  await r.pull(2);
  assert.equal(r.ledger().r2Bytes, sample.length);
  assert.equal(new TextDecoder().decode((await r.mem.get("fixture", oldKey))?.bytes), wrong);
  assert.deepEqual(r.state.deleted.includes(oldKey), false);
});

it("keeps a shared object when a partial restore drops only one of two links", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  assert.equal((await r.push([note(1), note(2, ref, "b")])).status, 200);
  r.db.exec("UPDATE _vapor_blob_refs SET refs=1");
  r.restart();
  const unlink = await r.push([note(3, null, "b")]);
  await r.pull(r.ledger().headSeq);
  r.state.now += 31 * day;
  await r.fire();
  assert.deepEqual(r.state.deleted, []);
  assert.equal(unlink.status, 503);
  assert.equal(r.ledger().headSeq, 2);
  assert.equal(await (await r.get()).text(), sample);
});

it("distinguishes a dropped count from an authorized release during interrupted repair", async t => {
  for (const change of ["lost", "release", "retained"]) {
    const r = await blobRelay();
    t.after(r.close);
    await r.put();
    await r.push([note(1)]);
    const original = digest + "/" + r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
    await r.mem.put("fixture", original, new TextEncoder().encode(JSON.stringify("y".repeat(8500))), "application/json");
    r.state.failBefore = "UPDATE _vapor_blobs_meta SET generation=";
    assert.equal((await r.put()).status, 503);
    if (change === "lost") r.db.exec("UPDATE _vapor_blob_refs SET refs=0");
    if (change === "release") assert.equal((await r.push([note(2, null)])).status, 200);
    r.restart();
    const retry = await r.put();
    await r.pull(r.ledger().headSeq);
    r.state.now += 31 * day;
    await r.fire();
    assert.equal(r.state.deleted.length, change === "release" ? 1 : 0, change);
    assert.equal(r.state.deleted.includes(original), false);
    assert.equal(retry.status, change === "lost" ? 503 : 200);
    if (change === "lost") {
      assert.equal(r.ledger().r2Bytes, 2 * sample.length);
      r.db.exec("UPDATE _vapor_blob_refs SET refs=1");
      assert.equal((await r.put()).status, 200);
    }
    if (change !== "release") assert.equal(await (await r.get()).text(), sample);
    assert.equal(r.state.writes, 2);
  }
});

it("does not allocate a replacement on uncertain reads or a pre-migration object", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  await r.push([note(1)]);
  const get = r.blobs.get;
  r.blobs.get = async () => null;
  for (let i = 0; i < 3; ++i) assert.equal((await r.put()).status, 503);
  assert.equal(r.ledger().r2Bytes, sample.length);
  assert.equal(r.state.writes, 1);
  r.blobs.get = get;
  assert.equal((await r.put()).status, 200);
  r.db.exec("DELETE FROM _vapor_blob_state");
  r.state.corrupt = true;
  const refused = await r.put();
  assert.equal(refused.status, 409);
  assert.equal((await refused.json()).error.code, "BLOB_REPAIR_REQUIRED");
  assert.equal(r.ledger().r2Bytes, sample.length);
  assert.equal(r.state.writes, 1);
});

it("reserves the extra object and verification permits before a second debit", async t => {
  for (const cap of ["checks", "puts", "requests", "bytes", "database"]) {
    const r = await blobRelay();
    t.after(r.close);
    await r.put();
    await r.push([note(1)]);
    const key = digest + "/" + r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
    await r.mem.put("fixture", key, new TextEncoder().encode(JSON.stringify("y".repeat(8500))), "application/json");
    if (cap === "checks") {
      r.local.prepare("UPDATE sync_admission SET used=? WHERE resource='blobChecks'").run(limits.blobChecks - 4);
    } else if (cap === "requests") {
      r.local.prepare("UPDATE sync_admission SET used=? WHERE resource='blobRequests'").run(limits.blobRequests - 1);
    } else if (cap === "puts") {
      r.db.prepare("UPDATE _vapor_ledger SET state=json_set(state,'$.monthlyBlobPuts',?)").run(SYNC_MAX_MONTHLY_BLOB_PUTS);
    } else if (cap === "bytes") {
      r.db.prepare("UPDATE _vapor_ledger SET state=json_set(state,'$.r2Bytes',?)").run(SYNC_R2_MAX_BYTES);
    } else {
      r.state.physicalBytes = SYNC_D1_MAX_BYTES;
    }
    r.restart();
    const before = r.ledger();
    assert.equal((await r.put()).status, 429, cap);
    assert.deepEqual(r.ledger(), before);
    assert.equal(r.state.writes, 1);
    assert.equal(r.count("blob_repairs"), 0);
    assert.equal(r.count("blob_state"), 1);
  }
});

it("cannot create a chain of replacements from repeated failed reads or a second corruption", async t => {
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  await r.push([note(1)]);
  const key = () => digest + "/" + r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
  const wrong = new TextEncoder().encode(JSON.stringify("y".repeat(8500)));
  await r.mem.put("fixture", key(), wrong, "application/json");
  const get = r.blobs.get;
  const original = key();
  r.blobs.get = async (account, path) => path === original ? get(account, path) : null;
  for (let i = 0; i < 3; ++i) {
    assert.equal((await r.put()).status, 503);
    assert.equal(key(), original);
    assert.equal((await r.push([note(1)])).status, 409);
    r.restart();
  }
  r.blobs.get = get;
  assert.equal((await r.put()).status, 200);
  assert.notEqual(key(), original);
  await r.mem.put("fixture", key(), wrong, "application/json");
  for (let i = 0; i < 3; ++i) {
    const refused = await r.put();
    assert.equal(refused.status, 409);
    assert.equal((await refused.json()).error.code, "BLOB_REPAIR_REQUIRED");
    r.restart();
  }
  assert.equal(r.count("blob_repairs"), 1);
  assert.equal(r.count("blob_state"), 2);
  assert.equal(r.state.writes, 2);
  assert.equal(r.ledger().monthlyBlobPuts, 2);
  assert.equal(r.ledger().r2Bytes, 2 * sample.length);
});
