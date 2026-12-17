// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// One tenant. Ready represents a complete, verified graph of objects.
// Retired and elapsed distinguish personal deletion from expiration of a stage.
// Two incarnations suffice to check that a delayed R2 delete never targets a
// subsequent reservation with the same ciphertext digest.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const initial = { live: true, generation: 0, phase: "none", pinned: false, link: false, count: false,
  due: false, old: 0, uploading: 0, cloud: 0, ambiguous: 0, watch: 0 };
const actions = ["reserve", "send", "arrive", "commit", "pin", "unpin",
  "lose-link", "lose-count", "retire", "elapsed", "claim", "delete", "remove", "restore",
  "reject", "materialize", "reap"];

function step(s, action, mutant = "") {
  const move = (patch) => ({ ...s, ...patch });
  if (action === "remove") return move({ live: false });
  if (action === "restore") return move({ live: true });
  // A rejected request releases its callback slot. Its remote write can
  // become visible even after the first successful delete and negative HEAD.
  if (action === "reject" && s.uploading)
    return move({ uploading: 0, ambiguous: s.ambiguous | s.uploading });
  if (action === "materialize") return move({ cloud: s.cloud | s.ambiguous });
  if (action === "arrive" && s.uploading) {
    const ready = s.live && !s.due && s.phase === "stage" && s.generation === s.uploading;
    return move({ uploading: 0, cloud: s.cloud | s.uploading, phase: ready ? "ready" : s.phase });
  }
  if (!s.live && mutant !== "stale-auth") return s;
  if (action === "reserve" && s.phase === "none" && s.generation < 2)
    return move({ phase: "stage", generation: s.generation + 1, due: false });
  if (action === "send" && !s.due && !s.uploading && s.phase === "stage")
    return move({ uploading: s.generation });
  if (action === "commit" && !s.due && (s.phase === "ready" || mutant === "skip-ready" && s.phase === "stage"))
    return move({ phase: "committed" });
  // A partial restore loses either the holder row or the generation's count.
  // The obligation remains until this holder can actually release its pin.
  if (action === "pin" && s.phase === "committed" && !s.pinned)
    return move({ pinned: true, link: true, count: true });
  if (s.link && s.count) {
    if (action === "lose-link") return move({ link: false });
    if (action === "lose-count") return move({ count: false });
    if (action === "unpin") return move({ pinned: false, link: false, count: false });
  }
  const free = (!s.link || mutant === "trust-count") && (!s.count || mutant === "trust-link");
  if (action === "retire" && s.phase === "committed" && (free || mutant === "drop-pin"))
    return move({ phase: "retired", due: false });
  if (action === "elapsed" && ["stage", "ready", "retired"].includes(s.phase)) return move({ due: true });
  if (action === "claim" && s.due && !s.old && free &&
      ["stage", "ready", "retired"].includes(s.phase))
    return move({ phase: "none", old: s.generation });
  if (action === "delete" && s.old) {
    const hazard = (mutant === "drop-unknown" ? 0 : s.ambiguous) | (mutant === "drop-callback" ? 0 : s.uploading);
    return move({ old: 0, cloud: s.cloud & ~(mutant === "delete-current" ? s.generation : s.old),
      watch: s.watch | (hazard & s.old) });
  }
  if (action === "reap")
    return move({ cloud: s.cloud & ~s.watch, watch: s.watch & (s.ambiguous | s.uploading) });
  return s;
}

export function explore(mutant = "") {
  const pending = [initial], seen = new Set();
  while (pending.length > 0) {
    const current = pending.pop(), key = JSON.stringify(current);
    if (seen.has(key)) continue;
    seen.add(key);
    if (current.pinned) assert.equal(current.phase, "committed", "pins outlive cleanup");
    const active = current.phase === "none" ? 0 : current.generation;
    assert.equal(current.cloud & ~(active | current.old | current.watch), 0, "every old write remains reachable");
    assert.equal(active & current.watch, 0, "a cleanup probe cannot touch active bytes");
    if (["committed", "ready", "retired"].includes(current.phase))
      assert.ok(current.cloud & current.generation, "the active generation must exist");
    for (const op of actions) {
      const next = step(current, op, mutant);
      if (!current.live && op !== "restore") assert.equal(next.phase, current.phase, "stale authority");
      pending.push(next);
    }
  }
  return seen.size;
}

function cleanup(trace) {
  let state = initial;
  return trace.map((action) => {
    assert.ok(actions.includes(action));
    state = step(state, action);
    return {stored: Boolean(state.cloud), watched: Boolean(state.watch), pending: state.uploading ? 1 : 0};
  });
}

// Separate recursive oracle: the catalog's graph is a tree with exactly two
// edges from the root to each leaf. No object can be extra, absent, or reused.
export function graph({ nodes, root }) {
  const unused = new Map(nodes.map((node) => [node.hash, node]));
  if (unused.size !== nodes.length) return false;
  const visit = (hash, depth) => {
    const node = unused.get(hash);
    if (!node || node.ready !== 1) return false;
    unused.delete(hash);
    if (depth === 0) return node.refs.length === 0;
    return node.refs.length > 0 && node.refs.length <= 64 &&
      node.refs.every((child) => visit(child, depth - 1));
  };
  return visit(root, 2) && unused.size === 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--oracle") {
    console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(graph)));
  } else if (process.argv[2] === "--cleanup") {
    console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(cleanup)));
  } else {
    const states = explore();
    const mutants = ["stale-auth", "skip-ready", "drop-pin", "trust-link", "trust-count", "delete-current",
      "drop-unknown", "drop-callback"];
    for (const mutant of mutants)
      assert.throws(() => explore(mutant), { name: "AssertionError" }, mutant);
    console.log("Sealed-file lifecycle", states, "states,", mutants.length, "mutants rejected");
  }
}
