// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { clock, review, trial } from "../support/storage-qualification.ts";
import { compareStorage } from "../../scripts/qualify-sync-storage.mjs";

function check(evidence: ReturnType<typeof trial>) {
  const {expected, bytes} = review(evidence);
  return compareStorage(expected, bytes, clock);
}

it("reports paired timings and meters without authorizing a switch or returning identifiers", () => {
  const evidence = trial();
  const result = check(evidence);
  assert.equal(result.comparable, true);
  assert.equal(result.migrationAuthorized, false);
  assert.equal(result.measurements[0].native.timings.livePing.p99, 1000);
  assert.equal(result.measurements[0].native.frozenBytes, 1048576);
  assert.doesNotMatch(JSON.stringify(result), /[a-f0-9]{64}|region-a/);
});

it("requires an independent digest, current review, and the intended provider, generation, relay, and regions", () => {
  const {expected, bytes} = review(trial());
  const stale = { ...expected, sinceMs: clock - 30_000 };
  const reject = (x: unknown, b: Buffer = bytes, now: number = clock) =>
    assert.equal(compareStorage(x, b, now).comparable, false);
  reject(expected, Buffer.concat([bytes, Buffer.from(" ")]));
  reject(expected, bytes, expected.expiresMs);
  reject(expected, bytes, clock - 20_000);
  reject(stale);
  reject({...expected, regions:["region-b", "region-a"]});
  reject({...expected, regions:["region-a", "region-a"]});
  for (const key of Object.keys(expected.target)) {
    reject({...expected, target:{...expected.target, [key]:"b".repeat(64)}});
  }
  reject(undefined);
});

it("rejects undersampled tails, pooled region wins, underload, cost regressions, and unmatched effects", () => {
  type Region = ReturnType<typeof trial>["regions"][number];
  for (const change of [
    (r: Region) => { r.peak.sync++; },
    (r: Region) => { r.peak.live++; },
    (r: Region) => { r.native.windowMs++; },
    (r: Region) => { r.native.mixedWaves--; },
    (r: Region) => { r.native.elapsedUs.mixedEdit.fill(5000, 98); },
    (r: Region) => { r.native.elapsedUs.livePing.fill(5000, 94, 98); },
    (r: Region) => { r.native.elapsedUs.liveSnapshot[0] = -1; },
    (r: Region) => { r.native.elapsedUs.sparse.pop(); r.d1.elapsedUs.sparse.pop(); r.native.requests--; r.d1.requests--; },
    (r: Region) => { r.native.billedMicroUsd = r.d1.billedMicroUsd + 1; },
    (r: Region) => { r.native.usage = ""; },
    (r: Region) => { r.native.trace = "b".repeat(64); },
    (r: Region) => { r.native.effects = "b".repeat(64); },
    (r: Region) => { r.native.rest = 1; },
    (r: Region) => { r.native.duplicates = 1; },
    (r: Region) => { r.native.lost = 1; },
    (r: Region) => { r.native.resolved--; },
    (r: Region) => { r.native.frozenBytes = 0; },
    (r: Region) => { r.native.frozenBytes = 600 * 1024 * 1024; },
    (r: Region) => { r.native.activeBytes = 600 * 1024 * 1024; },
    (r: Region) => { r.native.throttles++; },
    (r: Region) => { r.native.errors++; },
  ]) {
    const evidence = trial();
    change(evidence.regions[0]!);
    assert.equal(check(evidence).comparable, false, change.toString());
  }
  const multi = trial();
  multi.regions.push({ ...trial().regions[0]!, name:"region-b" });
  const evaluate = () => {
    const {expected, bytes} = review(multi);
    return compareStorage({...expected, regions:["region-a","region-b"]}, bytes, clock).comparable;
  };
  assert.equal(evaluate(), true);
  multi.regions[1]!.native.elapsedUs.livePing.fill(5000, 98);
  assert.equal(evaluate(), false);
});

it("rejects duplicate meter names, rounded errors, and samples longer than the trial window", () => {
  const {expected, bytes} = review(trial());
  for (const bad of ['"lost":2,"lost":0', '"lost":1e-400']) {
    const modified = Buffer.from(bytes.toString().replace('"lost":0', bad));
    const sha256 = createHash("sha256").update(modified).digest("hex");
    assert.equal(compareStorage({...expected, sha256}, modified, clock).comparable, false);
  }
  const impossible = trial();
  impossible.regions[0]!.native.elapsedUs.mixedEdit[0] = 10_000_001;
  assert.equal(check(impossible).comparable, false);
});

it("rejects a p95 regression at the same p99 on a live socket", () => {
  const evidence = trial();
  const region = evidence.regions[0]!;
  region.d1.elapsedUs.livePing.fill(5000,98);
  region.native.elapsedUs.livePing.fill(5000,94);
  assert.equal(check(evidence).reason, "livePing-p95");
});

it("requires a post-write rollback and recovery from an interrupted copy with references resolved", () => {
  type Drill = ReturnType<typeof trial>["drill"];
  for (const change of [
    (d: Drill) => { d.beforeHead = d.after.headSeq; },
    (d: Drill) => { d.recovered.digest = "b".repeat(64); },
    (d: Drill) => { d.reverse.headSeq--; },
    (d: Drill) => { d.reverse.rows--; },
    (d: Drill) => { d.staleCommits++; },
    (d: Drill) => { d.verified--; },
    (d: Drill) => { d.resumedCopies--; },
    (d: Drill) => { d.residualObjects++; },
  ]) {
    const evidence = trial();
    change(evidence.drill);
    assert.equal(check(evidence).comparable, false, change.toString());
  }
});

it("blocks the command on absent inputs or a local workerd trace without echoing its contents or paths", () => {
  const temp = mkdtempSync(join(tmpdir(), "measure-test-"));
  try {
    const run = (...args:string[]) => spawnSync(process.execPath, ["scripts/qualify-sync-storage.mjs", ...args], {encoding:"utf8"});
    const help = run("--help");
    assert.equal(help.status, 0);
    assert.match(help.stdout, /--target.*--evidence/);
    const file = join(temp, "private-name");
    writeFileSync(file, JSON.stringify({version:{workerd:"local"}, target:"private-account"}));
    for (const result of [run(), run("--target",file,"--evidence",file)]) {
      assert.equal(result.status, 2);
      assert.equal(JSON.parse(result.stdout).comparable, false);
      assert.doesNotMatch(result.stdout + result.stderr, /private-|measure-test-/);
    }
  } finally { rmSync(temp,{recursive:true,force:true}); }
});

it("compares local input files without changing either, and rejects repeated target arguments", () => {
  const dir = mkdtempSync(join(tmpdir(), "storage-inputs-"));
  try {
    const exportFile = join(dir, "export.json");
    const targetFile = join(dir, "target.json");
    const evidence = trial();
    const now = Date.now();
    const region = evidence.regions[0]!;
    for (const row of [region.peak, region.d1, region.native]) row.startedMs += now - clock;
    evidence.drill.completedMs += now - clock;
    const {expected, bytes} = review(evidence);
    const target = JSON.stringify({...expected, sinceMs:now - 100_000, expiresMs:now + 60_000}, null, 2);
    writeFileSync(exportFile, bytes);
    writeFileSync(targetFile, target);
    const run = (...args:string[]) => spawnSync(process.execPath,
      ["scripts/qualify-sync-storage.mjs","--target",targetFile,"--evidence",exportFile,...args],{encoding:"utf8"});
    const result = run();
    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).migrationAuthorized, false);
    assert.doesNotMatch(result.stdout + result.stderr, /storage-inputs-|[a-f0-9]{64}/);
    assert.equal(run("--target",targetFile).status, 2);
    assert.equal(readFileSync(targetFile,"utf8"), target);
    assert.deepEqual(readFileSync(exportFile), bytes);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
