// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Offline comparison only. No operator route, network, or migration grant.
// node scripts/qualify-sync-storage.mjs --target review.json --evidence trial.json
//
// Supply the target separately from the measurements. It records the verified
// inventory, region list, freshness interval, and SHA-256 of the reviewed bytes.
// Never derive the expected inventory or review digest from unreviewed input.
// This command can establish consistency with that review. It cannot establish
// who measured the samples or whether they came from a provider.
//
// See tests/support/storage-qualification.ts for both shapes. Target fields
// are SHA-256 fingerprints of the provider account, environment, tenant,
// directory registration (including generation), intended migration UUID,
// and deployed relay build. Only the last one is already a digest.
// Keep the local files private. Record one run per region on disposable
// tenants. Pair D1 and native on the same replay and client versions.
// Use timings in microseconds and include every response. The mixed window
// counts only edits, catch-up reads, host snapshots, and socket round trips
// dispatched together. Count idle, isolated edits, and sparse pages outside
// that window. Use matched provider billing records including retained copies.

import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { isValidSha256Hex, SYNC_D1_MAX_BYTES } from "../packages/contracts/src/sync.ts";

const operations = ["edit", "idle", "mixedEdit", "catchup", "liveSnapshot", "livePing", "sparse"];
const interactive = ["edit", "mixedEdit", "liveSnapshot", "livePing"];
const maxBytes = 4 * 1024 * 1024;

class Incomplete extends Error {}
function requireResult(ok, reason = "invalid-measurements") {
  if (!ok) throw new Incomplete(reason);
}

const positive = n => Number.isSafeInteger(n) && n > 0;
const digest = s => isValidSha256Hex(s) && s !== "0".repeat(64);
const object = (value, names) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key));

function decode(bytes) {
  requireResult(Buffer.isBuffer(bytes) && bytes.length <= maxBytes);
  const text = new TextDecoder("utf-8", {fatal: true}).decode(bytes);
  const value = JSON.parse(text);
  // Both inputs contain only integer counters and whitespace-free ASCII
  // tokens. Detect duplicate fields and numbers that round to another value.
  requireResult(JSON.stringify(value) === text.replace(/[ \t\r\n]+/g, ""));
  return value;
}

// Nearest rank. With fewer than 100 samples, p99 is the maximum.
function percentiles(us) {
  requireResult(Array.isArray(us) && us.length >= 100 && us.every(positive), "timing-samples");
  const values = us.toSorted((a, b) => a - b);
  const rank = p => values[Math.ceil(values.length * p / 100) - 1];
  return { n: values.length, p50: rank(50), p95: rank(95), p99: rank(99) };
}

function measure(run, native, {peak, expectedEffects}, now) {
  requireResult(object(run, ["startedMs","windowMs","trace","effects","requests","errors","throttles",
    "mixedWaves","writes","duplicates","lost","references","resolved","rest","rowsRead","rowsWritten",
    "activeBytes","ledgerBytes","frozenBytes","usage","billedMicroUsd","elapsedUs"]));
  requireResult(positive(run.startedMs) && run.startedMs >= peak.startedMs + peak.windowMs &&
    run.windowMs === peak.windowMs && run.startedMs + run.windowMs <= now, "trial-window");
  requireResult(digest(run.trace) && run.effects === expectedEffects && positive(run.writes) &&
    run.lost === 0 && run.duplicates === 0 && run.errors === 0 && run.throttles === 0, "effects");
  requireResult(positive(run.references) && run.resolved === run.references, "object-resolution");
  requireResult(native ? run.rest === 0 : positive(run.rest), "tenant-rest");
  requireResult(positive(run.rowsRead) && positive(run.rowsWritten) && positive(run.activeBytes) &&
    positive(run.ledgerBytes) && run.activeBytes <= SYNC_D1_MAX_BYTES && run.ledgerBytes <= SYNC_D1_MAX_BYTES &&
    (native ? positive(run.frozenBytes) && run.frozenBytes <= SYNC_D1_MAX_BYTES : run.frozenBytes === 0), "storage-accounting");
  requireResult(digest(run.usage) && Number.isSafeInteger(run.billedMicroUsd) && run.billedMicroUsd >= 0, "provider-bill");
  requireResult(object(run.elapsedUs, operations), "timing-coverage");
  const timings = Object.fromEntries(operations.map(op => [op, percentiles(run.elapsedUs[op])]));
  const n = op => timings[op].n;
  requireResult(run.requests === operations.reduce((total, op) => total + n(op), 0), "missing-samples");
  requireResult(run.mixedWaves === n("mixedEdit") && n("catchup") >= run.mixedWaves &&
    n("liveSnapshot") === run.mixedWaves && n("livePing") === run.mixedWaves, "concurrent-load");
  requireResult(["mixedEdit","catchup","liveSnapshot","livePing"].every(op =>
    run.elapsedUs[op].every(t => t <= run.windowMs * 1000)), "trial-window");
  requireResult(n("mixedEdit") + n("catchup") >= peak.sync * 2 &&
    n("liveSnapshot") + n("livePing") >= peak.live * 2, "below-double-peak");
  return {timings, rest: run.rest, rowsRead: run.rowsRead, rowsWritten: run.rowsWritten,
    activeBytes: run.activeBytes, ledgerBytes: run.ledgerBytes, frozenBytes: run.frozenBytes,
    billedMicroUsd: run.billedMicroUsd};
}

function compareRegion(region, since, now) {
  requireResult(object(region, ["name","peak","expectedEffects","d1","native"]) && digest(region.expectedEffects));
  const {peak, d1, native} = region;
  requireResult(object(peak, ["startedMs","windowMs","sync","live","usage"]) &&
    [peak.startedMs, peak.windowMs, peak.sync, peak.live].every(positive) && peak.startedMs >= since &&
    digest(peak.usage), "measured-peak");
  const a = measure(d1, false, region, now);
  const b = measure(native, true, region, now);
  requireResult(d1.trace === native.trace && d1.writes === native.writes &&
    d1.references === native.references && operations.every(op => a.timings[op].n === b.timings[op].n), "unmatched-replay");
  for (const op of interactive) {
    for (const tail of ["p95","p99"]) requireResult(b.timings[op][tail] <= a.timings[op][tail], op + "-" + tail);
  }
  requireResult(b.billedMicroUsd <= a.billedMicroUsd, "cost-regression");
  return { d1: a, native: b };
}

function recovery(d, since, now) {
  requireResult(object(d, ["completedMs","beforeHead","after","reverse","recovered","references","verified",
    "staleAttempts","staleCommits","interruptedCopies","resumedCopies","erasedAccounts","residualCopies",
    "residualObjects","residualGrants","residualJobs"]) && positive(d.completedMs) &&
    d.completedMs >= since && d.completedMs <= now, "recovery-drill");
  // Compare the non-identifying fields of the verified tenant copy receipts.
  // Reverse replication and independent restore must retain post-switch writes.
  const x = d.after;
  requireResult(object(x, ["headSeq","rows","tables","digest"]) && digest(x.digest) &&
    [x.headSeq,x.rows,x.tables,d.beforeHead].every(positive) && x.headSeq > d.beforeHead &&
    isDeepStrictEqual(x, d.reverse) && isDeepStrictEqual(x, d.recovered), "post-write-recovery");
  requireResult(positive(d.references) && d.verified === d.references &&
    positive(d.staleAttempts) && d.staleCommits === 0 && positive(d.interruptedCopies) &&
    d.interruptedCopies === d.resumedCopies, "copy-recovery");
  requireResult(positive(d.erasedAccounts) && [d.residualCopies, d.residualObjects, d.residualGrants,
    d.residualJobs].every(v => v === 0), "erasure");
}

const refusal = reason => ({comparable: false, migrationAuthorized: false, reason});

export function compareStorage(expected, bytes, now = Date.now()) {
  try {
    requireResult(object(expected, ["format","target","regions","sinceMs","expiresMs","sha256"]) &&
      expected.format === "vapor-storage-review/1" && digest(expected.sha256), "independent-review");
    requireResult([now,expected.sinceMs,expected.expiresMs].every(positive) &&
      expected.sinceMs <= now && now < expected.expiresMs, "expired-review");
    requireResult(Buffer.isBuffer(bytes) && bytes.length <= maxBytes &&
      createHash("sha256").update(bytes).digest("hex") === expected.sha256, "review-digest");
    const data = decode(bytes);
    requireResult(object(data, ["format","target","regions","drill"]) &&
      data.format === "vapor-storage-regional/1", "regional-measurements");
    const fields = ["provider","environment","tenant","sourceRoute","migration","relayBuild"];
    requireResult(object(expected.target, fields) && fields.every(k => digest(expected.target[k])) &&
      isDeepStrictEqual(expected.target, data.target), "wrong-target");
    const names = expected.regions;
    requireResult(Array.isArray(data.regions), "region-coverage");
    const byRegion = new Map(data.regions.map(row => [row?.name, row]));
    requireResult(Array.isArray(names) && names.length && new Set(names).size === names.length &&
      names.every(n => typeof n === "string" && /^[a-z0-9-]{1,48}$/.test(n)) &&
      data.regions.length === names.length && names.every(name => byRegion.has(name)), "region-coverage");
    recovery(data.drill, expected.sinceMs, now);
    const measurements = names.map(name => compareRegion(byRegion.get(name), expected.sinceMs, now));
    return {comparable: true, migrationAuthorized: false, measurements};
  } catch (err) {
    return refusal(err instanceof Incomplete ? err.message : "invalid-measurements");
  }
}

function read(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    requireResult(stat.isFile() && stat.size > 0 && stat.size <= maxBytes);
    const bytes = Buffer.alloc(stat.size + 1);
    requireResult(readSync(fd, bytes) === stat.size);
    return bytes.subarray(0, stat.size);
  } finally { closeSync(fd); }
}

function main(args) {
  if (args.length === 1 && args[0] === "--help") {
    console.log(`Compare two regional storage trials offline. This command never authorizes a migration.
node scripts/qualify-sync-storage.mjs --target review.json --evidence trial.json

Use a separate, trusted review of the provider, tenant, routing generation, relay build,
regions, measurement dates, and trial file digest. Verify provider records independently.
See tests/support/storage-qualification.ts for the JSON fields. Limit each file to 4 MiB.

Supply at least 100 durations per operation in microseconds, including concurrent catch-up
and live traffic at twice the observed peak. Include provider bills and recovery results.
Output follows the region order in the review. Exit 2 means the comparison failed.`);
    return;
  }
  let result;
  try {
    const { values, tokens } = parseArgs({ args, tokens: true,
      options: {target: {type:"string"}, evidence: {type:"string"}} });
    requireResult(tokens.length === 2 && values.target && values.evidence);
    result = compareStorage(decode(read(values.target)), read(values.evidence));
  } catch {
    result = refusal("supply-trusted-target-and-regional-evidence");
  }
  console.log(JSON.stringify(result));
  if (!result.comparable) process.exitCode = 2;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main(process.argv.slice(2));
