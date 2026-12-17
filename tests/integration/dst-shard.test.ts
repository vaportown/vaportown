// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { it } from "node:test";
import { pathToFileURL } from "node:url";
import { plan } from "../../scripts/run-dst-shard.ts";

it("requires every simulation shard while keeping local replay and the DJ trace check separate", () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const jobs = workflow.split(/\n(?=  \S)/).filter(block => block.startsWith("  dst:\n"));
  assert.equal(jobs.length, 1);
  const job = jobs[0]!.trim().split("\n").map(line => line.trim());
  assert.ok(job.includes("name: Deterministic simulation (${{ matrix.shard }})"));
  assert.ok(job.includes("fail-fast: false"));
  assert.ok(job.includes('shard: ["1/4", "2/4", "3/4", "4/4"]'));
  assert.ok(!job.some(line => /^(if|continue-on-error|exclude|include):/.test(line)));
  assert.deepEqual(job.slice(-3), [
    "DST_SHARD: ${{ matrix.shard }}", 'DST_RUNS: "250"', "run: node scripts/run-dst-shard.ts",
  ]);
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  assert.equal(pkg.scripts["test:dst"], "node --import tsx --test tests/dst/*.test.ts");
  assert.ok(workflow.includes("node --test tests/dst/music-dj-session.test.ts"));
  assert.ok(workflow.includes('python3 specs/tla/dj-session/check.py --traces "$RUNNER_TEMP/dj-traces"'));
});

it("rejects a skip and still runs indirect seed imports with their full assignments", t => {
  const cwd = mkdtempSync(join(tmpdir(), "dst-shard-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, "package.json"), '{"type":"module"}');
  const directory = join(cwd, "tests/dst");
  mkdirSync(directory, { recursive: true });
  const files = readdirSync("tests/dst").filter(file => file.endsWith(".test.ts"));
  const helper = pathToFileURL(resolve("tests/support/dst-seeds.ts")).href;
  writeFileSync(join(directory, "helper.mjs"), 'export { parseSeeds as schedules } from "' + helper + '";');
  const simulation = [
    'import { test } from "node:test";',
    'import { writeFileSync } from "node:fs";',
    'import { schedules } from "./helper.mjs";',
    'test("record", () => writeFileSync(import.meta.filename + ".json", JSON.stringify(schedules())));',
  ].join("\n");
  for (const shard of ["1/4", "2/4", "3/4", "4/4"]) {
    for (const name of plan(files, shard).once) writeFileSync(join(directory, name), simulation);
  }
  // The skipped case must fail this run even though the other four cases pass.
  writeFileSync(join(directory, "new.test.ts"), simulation + '\ntest.skip("skipped", () => {});');
  const env: NodeJS.ProcessEnv = { ...process.env, DST_RUNS: "250", DST_SHARD: "2/4" };
  delete env.NODE_TEST_CONTEXT;
  delete env.DST_SEED;
  const result = spawnSync(process.execPath, [resolve("scripts/run-dst-shard.ts")], {
    cwd, env, encoding: "utf8", timeout: 15_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Failed, skipped or missing simulations in .*new\.test\.ts/);
  const all = Array.from({ length: 250 }, (_, i) => i + 1);
  const observed = (file: string) => JSON.parse(readFileSync(join(directory, file + ".json"), "utf8"));
  assert.deepEqual(observed("new.test.ts"), all.filter(n => n % 4 === 2));
  for (const file of plan(files, "2/4").once) assert.deepEqual(observed(file), all);
  assert.equal(readdirSync(directory).filter(name => name.endsWith(".json")).length, 4);
});
