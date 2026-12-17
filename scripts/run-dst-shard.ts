// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { run, type EventData } from "node:test";
import { spec } from "node:test/reporters";

// Only these fixed schedules run once, on the corresponding CI shard.
// New files and files mixing fixed cases with seeded loops run on every shard.
const fixed = [
  ["account-deletion-dst", "music-dj-session", "paired-notifications"],
  ["browser-view", "music-hook", "paired-session-views"],
  ["enterprise-booking-dst", "music-library", "relay-model"],
  ["iphone-beta", "news-posts", "relay-dst"],
].map(group => group.map(name => name + ".test.ts"));

export function plan(files: string[], shard: string | undefined, groups = fixed) {
  assert.ok(shard && /^[1-4]\/4$/.test(shard), "Expected DST_SHARD from 1/4 to 4/4");
  assert.equal(groups.length, 4);
  const every = new Set(files);
  assert.equal(every.size, files.length, "Duplicate simulation file");
  for (const group of groups) {
    assert.ok(group.length, "Missing fixed schedules for a shard");
    for (const file of group) assert.ok(every.delete(file), "Missing or duplicate fixed schedule " + file);
  }
  assert.ok(every.size, "Missing seeded simulations");
  return { every: [...every], once: groups[Number(shard[0]) - 1]! };
}

async function check(files: string[]) {
  const paths = files.map(file => resolve("tests/dst", file)).sort();
  const results: EventData.TestSummary[] = [];
  const tests = run({ files: paths, concurrency: true, execArgv: ["--import", import.meta.resolve("tsx")] });
  tests.on("test:summary", summary => results.push(summary));
  await pipeline(tests, new spec(), process.stdout, { end: false });
  // Require one summary per selected file and a successful overall result.
  assert.deepEqual(results.map(r => r.file).sort(), [...paths, undefined]);
  for (const { success, counts, file } of results) {
    assert.ok(success && counts.tests > 0 && counts.tests === counts.passed,
      "Failed, skipped or missing simulations in " + (file ?? "this shard"));
  }
}

if (import.meta.main) {
  const files = readdirSync("tests/dst").filter(file => file.endsWith(".test.ts")).sort();
  const { every, once } = plan(files, process.env.DST_SHARD);
  assert.equal(process.env.DST_RUNS, "250", "CI must run all 250 seeds");
  assert.ok(!process.env.DST_SEED, "Use npm run test:dst to replay a single seed");
  try {
    await check(every);
  } finally {
    // A future helper imported indirectly by a fixed schedule must see all 250
    // seeds. Never apply both the file partition and the seed partition to it.
    delete process.env.DST_SHARD;
    await check(once);
  }
}
