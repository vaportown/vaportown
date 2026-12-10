#!/usr/bin/env node
/**
 * Dynamically shards `ra check` states from `ra.config.ts` across parallel CI runners.
 *
 * Usage:
 *   node --import tsx scripts/ra-shard.mjs --shard=1/4 --jobs=4 --url=http://127.0.0.1:4173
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

const configMod = await import(pathToFileURL(resolve("ra.config.ts")).href);
const config = configMod.default ?? configMod;
const allStates = Object.keys(config.states ?? {});
if (allStates.length === 0) {
  console.error("No states found in ra.config.ts.");
  process.exit(1);
}

// Round-robin assignment balances heavy/interactive states evenly across shards.
const selected = allStates.filter((_, idx) => idx % shardTotal === shardIdx - 1);
console.log(`ra shard ${shardIdx}/${shardTotal}: checking ${selected.length}/${allStates.length} states (${selected.join(", ")})`);
if (selected.length === 0) {
  process.exit(0);
}

const res = spawnSync(
  "npx",
  ["--no-install", "ra", "check", "--jobs", String(jobs), "--url", url, ...selected],
  { stdio: "inherit", env: process.env },
);
process.exit(res.status ?? 1);
