// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// One signer, three immutable updates. Only the second requires a file.
// A sender can lose any reply, restart, and resend any contiguous interval.
const actions = ["publish", "full", "room", "stale", "lose-2", "repeat-position", "1", "2", "3", "12", "23", "123"];
const initial = {log: [], ready: false, pinned: false, room: true, damaged: false};

function step(state, action, mutant) {
  const done = (reply, changes = {}) => ({state: {...state, ...changes}, reply});
  if (action === "publish") return done(null, {ready: true});
  if (action === "full" || action === "room") return done(null, {room: action === "room"});
  // Keep the acknowledged history independent of the restored table. Both
  // faults leave the pin and tail intact. [1, 1, 3] also preserves the count.
  if (action === "lose-2" || action === "repeat-position") {
    return done(null, !state.damaged && state.log.length === 3 ? {damaged: action} : {});
  }
  if (action === "stale" && mutant !== "stale") return done("denied");
  if (state.damaged === "lose-2" && mutant !== "trust-tail") return done("storage");
  if (state.damaged === "repeat-position" && mutant !== "trust-count") return done("storage");
  const items = Array.from(action === "stale" ? "1" : action, Number);
  const additions = items.filter((i) => !state.log.includes(i) || mutant === "duplicate");
  if (items[0] > state.log.length + 1 && mutant !== "gap") return done("conflict");
  if (additions.includes(2) && !state.ready) return done("missing");
  if (additions.length && !state.room && mutant !== "quota") return done("quota");
  const log = state.log.concat(additions);
  const pinned = state.pinned || (additions.includes(2) && mutant !== "pin");
  return done(items.map((i) => log.indexOf(i) + 1), {log, pinned});
}

function explore(mutant) {
  const seen = new Set(), pending = [initial];
  while (pending.length) {
    const before = pending.pop(), key = JSON.stringify(before);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const action of actions) {
      const {state, reply} = step(before, action, mutant);
      assert.deepEqual(state.log, [1, 2, 3].slice(0, state.log.length));
      assert.equal(state.pinned, state.log.includes(2));
      assert.ok(!state.pinned || state.ready);
      if (action === "stale") assert.equal(reply, "denied");
      if (!before.room) assert.deepEqual(state.log, before.log);
      if (typeof reply === "string") assert.deepEqual(state, before);
      if (Array.isArray(reply)) {
        assert.ok(!before.damaged);
        assert.equal(reply.map((seq) => state.log[seq - 1]).join(""), action);
      }
      pending.push(state);
    }
  }
  return seen.size;
}

function trace(input) {
  let current = initial;
  return input.map((action) => {
    assert.ok(actions.includes(action));
    const {state, reply} = step(current, action);
    current = state;
    return {reply, head: state.log.length, pinned: state.pinned, damaged: state.damaged};
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--oracle") {
    console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(trace)));
  } else {
    const states = explore();
    const mutants = ["stale", "gap", "duplicate", "pin", "quota", "trust-tail", "trust-count"];
    for (const mutant of mutants) {
      assert.throws(() => explore(mutant), {name: "AssertionError"}, mutant);
    }
    console.log("Signed journal", states, "states,", mutants.length, "mutants rejected");
  }
}
