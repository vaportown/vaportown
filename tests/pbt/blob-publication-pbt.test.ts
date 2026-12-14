// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { it } from "node:test";
import fc from "fast-check";
import { createUserD1Store, TenantStateUnavailable } from "../../packages/adapters/src/index.ts";
import { planBlobChanges, storedBlobReferences } from "../../packages/domain/src/index.ts";
import { blobRelay, day, digest, note, ref, sample } from "../support/blob-relay.ts";

it("the publication model catches stale deletion, double refund, early release, expiry, pending data and lost duplicate holds", () => {
  const output = execFileSync(process.execPath, ["specs/protocols/blob-publication.mjs"], { encoding: "utf8" });
  assert.match(output, /delete-latest/);
  assert.match(output, /repeat-refund/);
  assert.match(output, /duplicate-reservation/);
  assert.match(output, /swap-staged/);
});

it("guards repair resumption and activation against every combination of stale owner, metadata and billing", async t => {
  const r = await blobRelay();
  t.after(r.close);
  const store = createUserD1Store(await r.tenantPort());
  await r.put();
  const source = (await store.getBlobMeta(digest))!;
  const before = r.ledger();
  const ledger = { ...before, r2Bytes: 2 * sample.length, monthlyBlobPuts: 2 };
  const replacement = crypto.randomUUID();
  await store.setBlobReady(digest, source.generation, false);
  await store.reserveBlobRepair(before, ledger, source, replacement);
  const scenarios = Array.from({ length: 256 }, (_, n) => ({
    owner: !!(n & 1), registered: !!(n & 2), charged: !!(n & 4), source: !!(n & 8),
    reservation: !!(n & 16), frozen: !!(n & 32), matches: !!(n & 64), consistent: !!(n & 128),
  }));
  const expected = JSON.parse(execFileSync(process.execPath, ["specs/protocols/blob-publication.mjs", "--repair-oracle"],
    { input: JSON.stringify(scenarios), encoding: "utf8" }));
  for (const [i, s] of scenarios.entries()) {
    r.db.exec("SAVEPOINT scenario");
    try {
      if (!s.owner) r.db.exec("UPDATE _vapor_ledger SET state=json_set(state,'$.accountId','other')");
      if (!s.registered) r.db.exec("DELETE FROM _vapor_blob_refs");
      if (!s.consistent) r.db.exec("UPDATE _vapor_blob_refs SET refs=1");
      if (!s.charged) r.db.exec("UPDATE _vapor_ledger SET state=json_set(state,'$.r2Bytes',0)");
      if (!s.source) r.db.exec("UPDATE _vapor_blobs_meta SET generation='unrelated'");
      if (!s.reservation) r.db.prepare("DELETE FROM _vapor_blob_state WHERE generation=?").run(replacement);
      if (!s.frozen) r.db.prepare("UPDATE _vapor_blob_state SET retiring=1 WHERE generation=?").run(source.generation);
      if (!s.matches) r.db.prepare("UPDATE _vapor_blob_state SET bytes=bytes+1 WHERE generation=?").run(replacement);
      assert.equal(await store.hasBlobRepair(ledger, source, replacement), expected[i], JSON.stringify(s));
      const swap = store.swapBlobRepair(ledger, source, replacement, r.state.now);
      if (expected[i]) await swap;
      else await assert.rejects(swap, /NOT NULL constraint/);
      const active = r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
      assert.equal(active, expected[i] ? replacement : s.source ? source.generation : "unrelated");
      assert.equal(await store.hasBlobRepair(ledger, source, replacement), false);
    } finally { r.db.exec("ROLLBACK TO scenario; RELEASE scenario"); }
  }
});

it("matches the publication oracle against D1 SQL across all registration, retention and retry combinations", async t => {
  const r = await blobRelay();
  t.after(r.close);
  const store = createUserD1Store(await r.tenantPort());
  await r.put();
  await store.ensureSchema();
  const ledger = { ...r.ledger(), watermarkSeq: 8, headSeq: 9 };
  await store.saveLedger(ledger).run();
  const now = r.state.now;
  const scenarios = Array.from({ length: 256 }, (_, n) => ({
    ready: !!(n & 1), retired: !!(n & 2), live: !!(n & 4), hold: !!(n & 8),
    match: !!(n & 16), legacy: !!(n & 32), replay: !!(n & 64), registered: !!(n & 128),
  }));
  const expected = JSON.parse(execFileSync(process.execPath, ["specs/protocols/blob-publication.mjs", "--oracle"],
    { input: JSON.stringify(scenarios), encoding: "utf8" }));
  for (const [index, s] of scenarios.entries()) {
    r.db.exec("SAVEPOINT scenario");
    try {
      r.db.prepare("UPDATE _vapor_blob_state SET managed=?,ready=?,retiring=?,hold_until_ms=?,next_ms=?,published_refs=?")
        .run(+!s.legacy, +s.ready, +s.retired, now + Number(s.hold), s.live ? null : now, +s.live);
      r.db.prepare("UPDATE _vapor_blob_refs SET refs=?,changed_ms=?,changed_seq=?").run(+s.live, now - 31 * day, s.replay ? 9 : 8);
      if (!s.registered) r.db.exec("DELETE FROM _vapor_blob_refs");
      if (s.retired) r.db.exec("DELETE FROM _vapor_blobs_meta");
      const link = { mime: "application/json" as const, bytes: sample.length + Number(!s.match) };
      const bound = await store.bindBlobChanges({ [digest]: { delta: 1, link } }, now).catch(error => {
        assert.ok(error instanceof TenantStateUnavailable && !s.registered && !s.legacy && !s.retired);
        return null;
      });
      const work = await store.nextReleasedBlob(now, ledger, () => true);
      assert.deepEqual({ publish: !!bound, retire: !s.retired && !!work.object }, expected[index], JSON.stringify(s));
    } finally {
      r.db.exec("ROLLBACK TO scenario; RELEASE scenario");
    }
  }
});

// spec[verify sync.facets.relay-same]
it("recognizes direct JSON references, distinguishes ordinary text and treats either session icon carrier identically", () => {
  fc.assert(fc.property(fc.jsonValue(), fc.string(), fc.integer({ min: 0, max: 8 * 1024 * 1024 }), (payload, text, bytes) => {
    const op = note(1);
    const valid = { _vapor_blob: { ...ref._vapor_blob, bytes } };
    const refs = storedBlobReferences(op, { arbitrary: `${text} ${digest}`, checksum: digest, nested: { body: valid }, value: valid });
    assert.deepEqual([...refs!], [[digest, { mime: "application/json", bytes }]]);
    assert.equal(storedBlobReferences(op, { value: { _vapor_blob: { ...valid._vapor_blob, extra: payload } } }), null);
    assert.equal(storedBlobReferences(op, { value: { ...valid, extra: payload } })?.size, 0);
    const art = { icon_sha256: digest };
    const bag = storedBlobReferences(op, { facets: { "session-art": art } });
    const split = storedBlobReferences({ ...op, pk: JSON.stringify(["session", text, "session-art"]) }, { value: art });
    assert.deepEqual([...bag!], [[digest, { mime: "image/png" }]]);
    assert.deepEqual(split, bag);
  }));
});

it("sums live rows once each, retaining a replay root for every intermediate link", () => {
  fc.assert(fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: 4 }), fc.boolean(), fc.boolean()),
    { minLength: 1, maxLength: 40 }), steps => {
    const roots = new Set<number>();
    let linked = false;
    const changes = steps.map(([id, put, deleted], i) => {
      if (!deleted && put) { linked = true; roots.add(id); } else roots.delete(id);
      return { op: note(i, null, String(id)), state: { deleted, envelope: put ? { a: ref, b: ref } : {} } };
    });
    const plan = planBlobChanges(changes, () => undefined);
    assert.equal(plan?.[digest]?.delta ?? 0, roots.size);
    assert.equal(!!plan?.[digest]?.link, linked);
  }));
});
