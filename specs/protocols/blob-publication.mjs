// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Two immutable object keys for one digest. A metadata step is atomic. PUT,
// DELETE and their acknowledgements may be separated by a crash. Time passes
// nondeterministically. The replay bit includes both retention and cursor lag.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function* steps(s, fault) {
  const g = s.current;
  if (!g && s.serial < 2) {
    const key = s.serial + 1;
    yield ["reserve", { ...s, current: key, serial: key, hold: true, billed: s.billed | key }];
  }
  if (g && !s.ready && s.hold) {
    yield ["store", { ...s, bytes: s.bytes | g }];
    if (s.bytes & g) yield ["verify", { ...s, ready: true }];
  }
  if (g && s.ready) yield ["duplicate", { ...s, hold: fault !== "forget-duplicate" }];
  if (s.hold) yield ["expire", { ...s, hold: false }];
  if (g && (s.ready || fault === "publish-staged") && (s.live || s.hold || fault === "publish-expired")) {
    yield ["publish", { ...s, live: g }];
  }
  if (s.live) yield ["unlink", { ...s, replay: s.live, live: 0 }];
  if (s.replay) yield ["trim", { ...s, replay: 0 }];
  if (g && !s.live && !s.hold && (!s.replay || fault === "ignore-replay")) {
    yield ["retire", { ...s, current: 0, ready: false, intent: s.intent | g }];
  }
  for (const old of [1, 2]) {
    if (s.intent & old) {
      yield ["delete", { ...s, bytes: s.bytes & ~(fault === "delete-latest" && g ? g : old) }];
      if (!(s.bytes & old)) {
        yield ["refund", { ...s, intent: s.intent & ~old, billed: s.billed & ~old, refund: old }];
      }
    }
    if (s.refund === old && fault === "repeat-refund") yield ["retry refund", { ...s, billed: 0 }];
  }
}

const start = { current: 0, serial: 0, ready: false, hold: false, bytes: 0,
  billed: 0, live: 0, replay: 0, intent: 0, refund: 0 };

function witness(fault) {
  const queue = [[start, []]];
  const reached = new Set([JSON.stringify(start)]);
  let edges = 0;
  for (const [s, trace] of queue) {
    if (s.billed !== (s.current | s.intent)) return trace;
    for (const root of [s.live, s.replay, s.ready ? s.current : 0]) {
      if (root && (root !== s.current || !s.ready || !(s.bytes & root))) return trace;
    }
    for (const [action, next] of steps(s, fault)) {
      edges++;
      const path = [...trace, action];
      if (action === "duplicate" && !next.hold) return path;
      if (action === "publish" && !s.live && !s.hold) return path;
      const key = JSON.stringify(next);
      if (reached.has(key)) continue;
      reached.add(key);
      queue.push([next, path]);
    }
  }
  if (!fault) console.log(`Blob publication: ${reached.size} states, ${edges} steps`);
  return null;
}

// A corrupt, referenced generation is immutable. Each step can lose its
// response and repeat after eviction. Read failures do not prove corruption.
function repairWitness(fault) {
  const queue = [[{ verifiedBad: false, reserved: 0, stored: false, active: 1, debit: 1, ack: false }, []]];
  const reached = new Set();
  let recovered = false;
  for (const [s, path] of queue) {
    if (s.debit !== 1 + s.reserved || s.reserved > 1 || (s.reserved && !s.verifiedBad) ||
        (s.active === 2 && (!s.stored || !s.reserved)) || (s.ack && s.active !== 2)) return path;
    recovered ||= s.ack;
    const key = JSON.stringify(s);
    if (reached.has(key)) continue;
    reached.add(key);
    const step = (label, update) => queue.push([{ ...s, ...update }, [...path, label]]);
    if (s.active === 2 || fault === "ack-unchanged") step("retry", { ack: true });
    if (s.active === 1) {
      step("confirm", { verifiedBad: true });
      if ((s.verifiedBad || fault === "allocate-on-timeout") && (!s.reserved || fault === "duplicate-reservation")) {
        step("reserve", { reserved: s.reserved + 1, debit: s.debit + 1 });
      }
      if (s.reserved) {
        step("put", { stored: true });
        if (s.stored || fault === "swap-staged") step("swap", { active: 2, debit: fault === "drop-debit" ? 1 : 2 });
      }
    }
  }
  if (!fault) {
    assert.ok(recovered);
    console.log(`Blob repair: ${reached.size} states`);
  }
  return null;
}

if (process.argv.includes("--repair-oracle")) {
  const samples = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(samples.map(s =>
    s.owner && s.registered && s.charged && s.source && s.reservation && s.frozen && s.matches && s.consistent)));
} else if (process.argv.includes("--oracle")) {
  const samples = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(samples.map(s => ({
    publish: (s.registered || s.legacy) && s.ready && !s.retired && ((s.registered && s.live) || s.hold) && s.match,
    retire: s.registered && !s.legacy && !s.retired && !s.live && !s.hold && !s.replay,
  }))));
} else {
  assert.equal(repairWitness(), null);
  for (const fault of ["ack-unchanged", "allocate-on-timeout", "duplicate-reservation", "swap-staged", "drop-debit"]) {
    const trace = repairWitness(fault);
    assert.ok(trace, fault);
    console.log(fault, trace.join(" -> "));
  }
  assert.equal(witness(), null);
  for (const fault of ["forget-duplicate", "publish-staged", "publish-expired", "ignore-replay", "delete-latest", "repeat-refund"]) {
    const trace = witness(fault);
    assert.ok(trace, fault);
    console.log(fault, trace.join(" -> "));
  }
}
