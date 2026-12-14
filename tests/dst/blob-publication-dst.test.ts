// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { parseSeeds } from "../support/dst-seeds.ts";
import { blobRelay, day, digest, note, sample } from "../support/blob-relay.ts";

type Relay = Awaited<ReturnType<typeof blobRelay>>;

it("resumes one repair across a lost reservation, R2 reply or generation swap", async () => {
  for (const seed of parseSeeds(12)) {
    const r = await blobRelay();
    try {
      await r.put();
      await r.push([note(1)]);
      const wrong = JSON.stringify("z".repeat(8500));
      const original = digest + "/" + r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
      await r.mem.put("fixture", original, new TextEncoder().encode(wrong), "application/json");
      const put = r.blobs.put;
      switch (seed % 4) {
        case 0: r.state.failAfter = "INSERT INTO _vapor_blob_repairs"; break;
        case 1:
          r.blobs.put = async (...args) => {
            await put(...args);
            throw new Error("lost PUT reply");
          };
          break;
        case 2: r.state.failBefore = "UPDATE _vapor_blobs_meta SET generation="; break;
        case 3: r.state.failAfter = "UPDATE _vapor_blobs_meta SET generation="; break;
      }
      const first = await r.put();
      assert.equal(first.status, seed % 4 === 2 ? 503 : 200, await first.clone().text());
      if (first.status !== 200) {
        assert.equal((await r.get()).status, 404);
        assert.equal((await r.push([note(1)])).status, 409);
      }
      r.blobs.put = put;
      r.restart();
      assert.equal((await r.put()).status, 200);
      assert.equal((await r.put()).status, 200);
      assert.equal((await r.push([note(1)])).status, 200);
      assert.equal(r.ledger().monthlyBlobPuts, 2);
      assert.equal(r.ledger().r2Bytes, sample.length * 2);
      assert.equal(r.state.writes, 2);
      assert.equal(r.count("blob_state"), 2);
      assert.equal(new TextDecoder().decode((await r.mem.get("fixture", original))?.bytes), wrong);
      await invariant(r, seed);
    } finally { r.close(); }
  }
});

// Every active link must resolve. A retiring key stays charged across an
// uncertain DELETE, without granting any authority over a replacement key.
async function invariant(r: Relay, seed: number) {
  const label = `DST_SEED=${seed}`;
  const charged = r.db.prepare("SELECT COALESCE(SUM(bytes),0) n FROM _vapor_blob_state").get()!.n;
  assert.equal(r.ledger().r2Bytes, charged, label);
  const row = r.db.prepare(`SELECT m.generation,s.ready,s.retiring,s.published_refs,r.refs FROM _vapor_blobs_meta m
    JOIN _vapor_blob_state s USING(sha256,generation) JOIN _vapor_blob_refs r USING(sha256)`).get();
  const live = r.db.prepare("SELECT count(*) AS n FROM _vapor_entities WHERE deleted=0 AND json_extract(envelope_json,'$.value._vapor_blob.sha256')=?")
    .get(digest)!.n;
  assert.equal(row?.refs ?? 0, live, label);
  assert.equal(row?.published_refs ?? 0, live, label);
  if (live) {
    assert.equal(row!.ready, 1, label);
    assert.equal(row!.retiring, 0, label);
    const key = digest + "/" + row!.generation;
    assert.ok(!r.state.deleted.includes(key), label);
    const hit = await r.mem.get("fixture", key);
    assert.equal(new TextDecoder().decode(hit?.bytes), sample, label);
  }
}

it("recovers a lost publish response and a later deletion interruption across two generations", async () => {
  for (const seed of parseSeeds(12)) {
    const r = await blobRelay();
    try {
      assert.equal((await r.put()).status, 200);
      await invariant(r, seed);
      r.state.failAfter = "INSERT INTO _vapor_changelog";
      await assert.rejects(r.push([note(1)]), /interrupted after commit/);
      await invariant(r, seed);
      r.restart();
      assert.equal((await r.push([note(1)])).status, 200);
      assert.equal(r.count("changelog"), 1);
      await invariant(r, seed);
      assert.equal((await r.push([note(2, null)])).status, 200);
      await r.pull(2);
      const original = r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
      await invariant(r, seed);
      r.state.now += (31 + seed % 10) * day;
      switch (seed % 4) {
        case 0: r.state.failAfter = "SET retiring=1"; break;
        case 1: r.state.failDelete = true; break;
        case 2: r.state.failBefore = "UPDATE _vapor_ledger SET state=CASE"; break;
        case 3: r.state.failAfter = "UPDATE _vapor_ledger SET state=CASE"; break;
      }
      await r.fire();
      await invariant(r, seed);
      r.state.failDelete = false;
      r.restart();
      assert.equal((await r.put()).status, 200);
      assert.notEqual(r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation, original);
      await invariant(r, seed);
      assert.equal((await r.push([note(3)])).status, 200);
      await invariant(r, seed);
      await r.fire();
      await invariant(r, seed);
      assert.equal(r.ledger().r2Bytes, sample.length);
      assert.ok(r.state.deleted.length >= 1);
      assert.deepEqual(new Set(r.state.deleted), new Set([digest + "/" + original]));
    } finally { r.close(); }
  }
});

it("resumes a partial watermark update without another pull or cursor change", async t => {
  const r = await blobRelay();
  t.after(r.close);
  assert.equal((await r.push([note(1, "first"), note(2, "next")])).status, 200);
  r.state.failBefore = "DELETE FROM _vapor_changelog";
  await assert.rejects(r.pull(2), /interrupted before transaction/);
  assert.equal(r.ledger().watermarkSeq, 2);
  assert.equal(r.count("changelog"), 2);
  r.restart();
  await r.fire();
  assert.equal(r.count("changelog"), 1);
  assert.equal(r.state.due, null);
});

it("fails a stale registration in the publishing transaction without a partial row, sequence or root", async t => {
  const r = await blobRelay();
  t.after(r.close);
  assert.equal((await r.put()).status, 200);
  r.db.exec(`CREATE TRIGGER inject_race AFTER INSERT ON _vapor_changelog BEGIN
    UPDATE _vapor_blob_state SET ready=0;
  END`);
  assert.equal((await r.push([note(1)])).status, 409);
  assert.equal(r.count("changelog"), 0);
  assert.equal(r.count("entities"), 0);
  assert.equal(r.ledger().headSeq, 0);
  assert.equal(r.db.prepare("SELECT ready FROM _vapor_blob_state").get()!.ready, 1);
  await invariant(r, 0);
});
