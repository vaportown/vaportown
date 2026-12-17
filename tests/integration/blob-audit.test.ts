// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { blobRelay, day, digest, note, sample, sha } from "../support/blob-relay.ts";

it("audits matching snapshots read-only, reports aggregates only and refuses partial identity or inventory evidence", async t => {
  const dir = mkdtempSync(join(tmpdir(), "relay-audit-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const r = await blobRelay();
  t.after(r.close);
  await r.put();
  const key = `users/fixture/blobs/${digest}/${r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation}`;
  const control = join(dir, "directory.sqlite");
  const tenant = join(dir, "fixture.sqlite");
  const inventory = join(dir, "objects.ndjson");
  r.control.prepare("VACUUM INTO ?").run(control);
  r.db.prepare("VACUUM INTO ?").run(tenant);
  const before = [sha(readFileSync(control)), sha(readFileSync(tenant))];
  const run = (at: number, ...extra: string[]) => {
    const result = spawnSync(process.execPath, ["scripts/audit-blob-storage.mjs",
      "--control", control, "--at-ms", String(at), ...extra, tenant], { encoding: "utf8" });
    assert.doesNotMatch(result.stdout + result.stderr, new RegExp(`fixture|${digest}|11111111|relay-audit-`));
    return result;
  };
  const unavailable = JSON.parse(run(r.state.now).stdout);
  assert.equal(unavailable.inventory, null);
  assert.equal(unavailable.heldGenerations, 1);
  const header = JSON.stringify({ prefix: "users/", complete: true });
  writeFileSync(inventory, header + "\n" + JSON.stringify({ key: "users/other/blobs/orphan", size: 1 }));
  const missing = JSON.parse(run(r.state.now + day, "--inventory", inventory).stdout);
  assert.equal(missing.overdueGenerations, 1);
  assert.equal(missing.inventory.missingReadableGenerations, 1);
  assert.equal(missing.inventory.unregisteredObjects, 0);
  writeFileSync(inventory, header + "\n" + JSON.stringify({ key, size: sample.length }));
  assert.equal(JSON.parse(run(r.state.now, "--inventory", inventory).stdout).inventory.missingReadableGenerations, 0);
  writeFileSync(inventory, JSON.stringify({ key, size: sample.length }));
  assert.equal(run(r.state.now, "--inventory", inventory).status, 1);
  assert.equal(run(r.state.now, tenant).status, 1);
  assert.deepEqual([sha(readFileSync(control)), sha(readFileSync(tenant))], before);
  const partial = join(dir, "partial.sqlite");
  r.db.exec("DELETE FROM _vapor_blob_refs");
  r.db.prepare("VACUUM INTO ?").run(partial);
  const damaged = spawnSync(process.execPath, ["scripts/audit-blob-storage.mjs", "--control", control,
    "--at-ms", String(r.state.now), partial], { encoding: "utf8" });
  assert.equal(damaged.status, 1);
  assert.doesNotMatch(damaged.stdout + damaged.stderr, new RegExp(`fixture|${digest}|11111111|relay-audit-`));
});

it("counts a pending replacement and a protected original without inventing a debit mismatch", async t => {
  const r = await blobRelay();
  t.after(r.close);
  const dir = mkdtempSync(join(tmpdir(), "blob-audit-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const control = join(dir, "directory.sqlite");
  await r.put();
  await r.push([note(1)]);
  r.control.prepare("VACUUM INTO ?").run(control);
  const key = digest + "/" + r.db.prepare("SELECT generation FROM _vapor_blobs_meta").get()!.generation;
  await r.mem.put("fixture", key, new TextEncoder().encode(JSON.stringify("z".repeat(8500))), "application/json");
  r.state.failBefore = "UPDATE _vapor_blobs_meta SET generation=";
  for (const expected of [503, 200]) {
    assert.equal((await r.put()).status, expected);
    const tenant = join(dir, expected + ".sqlite");
    r.db.prepare("VACUUM INTO ?").run(tenant);
    const result = spawnSync(process.execPath, ["scripts/audit-blob-storage.mjs", "--control", control,
      "--at-ms", String(r.state.now), tenant], { encoding: "utf8" });
    assert.equal(result.status, 0);
    const report = JSON.parse(result.stdout);
    assert.equal(report.protectedRepairGenerations, 1);
    assert.equal(report.unmatchedDebits, 0);
    const lost = join(dir, "damaged-" + expected + ".sqlite");
    r.db.exec("UPDATE _vapor_blob_refs SET refs=0");
    r.db.prepare("VACUUM INTO ?").run(lost);
    r.db.exec("UPDATE _vapor_blob_refs SET refs=1");
    const audit = spawnSync(process.execPath, ["scripts/audit-blob-storage.mjs", "--control", control,
      "--at-ms", String(r.state.now), lost], { encoding: "utf8" });
    assert.equal(audit.status, 1);
  }
});
