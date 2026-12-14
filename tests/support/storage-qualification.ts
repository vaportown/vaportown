// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { createHash } from "node:crypto";

const hash = (value:string) => createHash("sha256").update(value).digest("hex");
export const clock = Date.UTC(2032, 2, 1);
export const sample = (n=100, us=1_000) => Array.from({length:n}, () => us);

// Model the local input files without account IDs or credentials. These
// timestamps are in the future so these fixtures cannot pass a live check.
export function trial() {
  const target = {
    provider: hash("provider"), environment: hash("environment"), tenant: hash("tenant"),
    sourceRoute: hash("source"), migration: hash("destination"), relayBuild: hash("relay"),
  };
  function run(native: boolean) {
    const elapsedUs = {
      edit: sample(), idle: sample(), mixedEdit: sample(), catchup: sample(200),
      liveSnapshot: sample(), livePing: sample(), sparse: sample(),
    };
    return {
      startedMs: clock - 50_000, windowMs: 10_000, trace: hash("inputs"), effects: hash("oracle"),
      requests: 800, errors: 0, throttles: 0, mixedWaves: 100, writes: 200, duplicates: 0, lost: 0,
      references: 12, resolved: 12, rest: native ? 0 : 900, rowsRead: 3000, rowsWritten: 900,
      activeBytes: 1_048_576, ledgerBytes: 1_040_384, frozenBytes: native ? 1_048_576 : 0,
      usage: hash(native ? "actor-bill" : "d1-bill"), billedMicroUsd: native ? 431 : 900, elapsedUs,
    };
  }
  const region = {
    name: "region-a",
    peak: {startedMs: clock - 90_000, windowMs: 10_000, sync: 150, live: 100, usage: hash("peak")},
    expectedEffects: hash("oracle"), d1: run(false), native: run(true),
  };
  const restored = { headSeq: 5520, rows: 100, tables: 12, digest: hash("restored") };
  const evidence = {
    format: "vapor-storage-regional/1", target, regions: [region],
    drill: {
      completedMs: clock - 10_000, beforeHead: 5517, after: restored, reverse: {...restored}, recovered: {...restored},
      references: 12, verified: 12, staleAttempts: 3, staleCommits: 0, interruptedCopies: 1, resumedCopies: 1,
      erasedAccounts: 1, residualCopies: 0, residualObjects: 0, residualGrants: 0, residualJobs: 0,
    },
  };
  return evidence;
}

export function review(evidence: ReturnType<typeof trial>) {
  const bytes = Buffer.from(JSON.stringify(evidence));
  const expected = {
    format: "vapor-storage-review/1", target: {...evidence.target}, regions: ["region-a"],
    sinceMs: clock - 100_000, expiresMs: clock + 1_000, sha256: hash(bytes.toString()),
  };
  return {expected, bytes};
}
