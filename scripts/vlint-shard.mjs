#!/usr/bin/env node
/**
 * Dynamically shards `vlint check` states from `vlint.config.ts` across parallel CI runners.
 *
 * Usage:
 *   node --import tsx scripts/vlint-shard.mjs --shard=1/4 --jobs=4 --url=http://127.0.0.1:4173
 */
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const argVal = (prefix) => process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);

const shardRaw = argVal("--shard=") ?? "1/1";
const [shardIdxStr, shardTotalStr] = shardRaw.split("/");
const shardIdx = Number.parseInt(shardIdxStr ?? "1", 10);
const shardTotal = Number.parseInt(shardTotalStr ?? "1", 10);
if (!Number.isInteger(shardIdx) || !Number.isInteger(shardTotal) || shardIdx < 1 || shardIdx > shardTotal) {
  console.error(`Invalid --shard=${shardRaw}; expected 1-based k/N (e.g. 1/4).`);
  process.exit(1);
}

const jobs = argVal("--jobs=") ?? "4";
const url = argVal("--url=") ?? process.env.VAPOR_URL;
if (!url) {
  console.error("Missing --url=<origin> or VAPOR_URL.");
  process.exit(1);
}

const configMod = await import(pathToFileURL(resolve("vlint.config.ts")).href);
const config = configMod.default ?? configMod;
const allStates = Object.keys(config.states ?? {});
if (allStates.length === 0) {
  console.error("No states found in vlint.config.ts.");
  process.exit(1);
}

// Isolate "home" (five sequential full-page captures) onto shard 1 when multiple shards
// exist so shard 1 does not carry both "home" and an equal slice of remaining states.
let selected;
if (shardTotal >= 2 && allStates.includes("home")) {
  const nonHome = allStates.filter((state) => state !== "home");
  selected =
    shardIdx === 1
      ? ["home"]
      : nonHome.filter((_, idx) => idx % (shardTotal - 1) === shardIdx - 2);
} else {
  selected = allStates.filter((_, idx) => idx % shardTotal === shardIdx - 1);
}
console.log(`vlint shard ${shardIdx}/${shardTotal}: checking ${selected.length}/${allStates.length} states (${selected.join(", ")})`);
if (selected.length === 0) {
  process.exit(0);
}

// The homepage captures five views of a long page. Parallel full-page screenshots
// can starve its Chromium renderer on a hosted runner. Give each view a turn,
// then reuse parallel workers for the remaining states.
const batches = [];
if (selected.includes("home")) batches.push({ states: ["home"], jobs: "1" });
const otherStates = selected.filter(state => state !== "home");
if (otherStates.length) batches.push({ states: otherStates, jobs });

for (const batch of batches) {
  const result = spawnSync(
    "npx",
    ["--no-install", "vlint", "check", "--jobs", batch.jobs, "--url", url, ...batch.states],
    { stdio: "inherit", env: process.env },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
