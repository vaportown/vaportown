// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { SYNC_D1_MAX_BYTES, SYNC_MAX_MONTHLY_WRITE_OPS } from "@vaportown/contracts";
import { formatHlc, observeHlc, parseHlc, HLC_MAX_COUNTER } from "../src/hlc.js";
import { evaluateSyncPushQuota } from "../src/sync-engine.js";

it("a clock tie advances past both counters even when the wall clock lags", () => {
  const device = "0000000000000003";
  const clock = { nowMs: () => 999 };
  for (const [left, right, ms, counter] of [
    [7, 2, 1000, 8],
    [2, 7, 1000, 8],
    [HLC_MAX_COUNTER - 1, 2, 1000, HLC_MAX_COUNTER],
    [2, HLC_MAX_COUNTER, 1001, 0],
  ] as const) {
    const local = formatHlc({ ms: 1000, counter: left, device: "0000000000000001" });
    const remote = formatHlc({ ms: 1000, counter: right, device: "0000000000000002" });
    assert.deepEqual(parseHlc(observeHlc(local, remote, clock, device)), { ms, counter, device });
  }
});

it("a push can use the last write and byte, and a refusal consumes neither", () => {
  const nowMs = Date.UTC(2026, 0, 1);
  const counters = {
    quotaPeriodYm: "2026-01",
    monthlyWriteOps: SYNC_MAX_MONTHLY_WRITE_OPS - 1,
    d1Bytes: SYNC_D1_MAX_BYTES - 1,
    monthlyBlobPuts: 0,
    r2Bytes: 0,
  };
  const buckets = { core: { tokens: 2, lastRefillMs: nowMs } };
  const push = (totalWriteOps: number, deltaD1Bytes: number, usage = counters) =>
    evaluateSyncPushQuota({
      nowMs, counters: usage, buckets, totalWriteOps, deltaD1Bytes, opsByNamespace: { core: totalWriteOps },
    });
  for (const refused of [push(2, 1), push(1, 2)]) {
    assert.equal(refused.allowed, false);
    assert.equal(refused.rateLimited, false);
    assert.deepEqual(refused.nextBuckets, buckets);
    assert.deepEqual(refused.nextCounters, counters);
  }
  const last = push(1, 1);
  assert.equal(last.allowed, true);
  assert.equal(last.nextBuckets.core?.tokens, 1);
  assert.equal(last.nextCounters.monthlyWriteOps, SYNC_MAX_MONTHLY_WRITE_OPS);
  assert.equal(last.nextCounters.d1Bytes, SYNC_D1_MAX_BYTES);

  // A device already above the byte limit can free space or update in place.
  const over = { ...counters, d1Bytes: SYNC_D1_MAX_BYTES + 2 };
  for (const delta of [-1, 0]) {
    const retry = push(1, delta, over);
    assert.equal(retry.allowed, true);
    assert.equal(retry.nextCounters.d1Bytes, over.d1Bytes + delta);
  }
});
