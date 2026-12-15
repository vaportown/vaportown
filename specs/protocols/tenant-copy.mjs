// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// One data page, a metadata-only page, and a separate object proof. The
// routing model owns the leases. Here a lost response can retry any page,
// or an old page can arrive after a new frozen pass has begun.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function canStart({ owner, fresh, certified, target, sourceHead, baseHead, samePass }) {
  if (!owner || samePass) return false;
  if (fresh) return certified === null;
  return certified !== null && target === certified && sourceHead >= baseHead;
}

// Any storage action can commit without a reply. Enabling the same action
// again models a retry. A pending publication can reach the directory after
// any number of abort steps, including after the old writer resumed.
function routing(fault, observe = () => {}) {
  const queue = [{ directory: "prior", source: "old", copy: "empty", certified: false,
    pending: false, written: false }];
  const seen = new Set();
  let published = false, recovered = false;
  for (const state of queue) {
    const id = JSON.stringify(state);
    if (seen.has(id)) continue;
    seen.add(id);
    const step = updates => queue.push({ ...state, ...updates });
    const {directory, source, copy, certified, pending, written} = state;
    // The old SQL grant can outlive the directory pause if the pause reply
    // is lost. A warm writer must reread the directory before reusing it.
    const writers = [
      source === "old" && (directory === "prior" || fault === "cached-directory"),
      source === "active" && directory === "source",
      copy === "active" && directory === "destination",
    ].filter(Boolean).length;
    assert.equal(writers, Number(["prior","source","destination"].includes(directory)));
    observe({
      backend: {prior:null, paused:"paused", aborting:"aborting", source:"d1", destination:"native"}[directory],
      phase: copy === "empty" ? null : copy,
      writable: writers === 1,
    });
    if (copy === "active") assert.equal(source, "frozen");
    if (written) assert.equal(directory, "destination");
    if (directory === "prior") step({directory:"paused"});
    if (directory === "paused") {
      step({directory:"aborting"});
      if (source === "old") step({source:"frozen"});
      if (source === "frozen" && copy === "empty") step({copy:"staging"});
      if (copy === "staging") {
        step({certified:true});
        if (certified || fault === "no-proof") step({copy:"active", pending:true});
        if (certified) step({copy:"frozen"}); // verified rehearsal
      }
      if (copy === "frozen") step({source:"active", directory:"source"});
    }
    if (pending && (directory === "paused" || fault === "late-publication")) {
      step({directory:"destination", pending:false});
    }
    if (directory === "destination") {
      assert.ok(certified && copy === "active");
      step({written:true});
      published ||= written;
      if (fault === "abort-published") step({directory:"aborting"});
    }
    if (directory === "aborting") {
      if (source === "old") step({source:"frozen"});
      else if (copy !== "frozen") step({copy:"frozen"});
      if (copy === "frozen" || fault === "resume-before-fence") step({source:"active"});
      if (source === "active") step({directory:"source"});
    }
    if (directory === "source") {
      assert.ok(source === "active" && copy === "frozen");
      recovered ||= pending;
    }
  }
  assert.ok(published && recovered);
  return seen.size;
}

// Delayed handles can survive multiple rehearsals and trips between stores.
// A generation may be used for one pass, in either direction, and never again.
function generations(fault) {
  const queue = [{current:0, prior:[], active:0}];
  for (const {current, prior, active} of queue) {
    assert.ok(!prior.includes(current));
    for (const id of [1, 2, 3, 4]) {
      if (id === current || (fault !== "reuse" && prior.includes(id))) continue;
      for (const action of ["activate", "resume", "unknown"]) {
        if (action === "unknown" && fault !== "default-activate") continue;
        const target = action === "resume" ? active : 1 - active;
        if (target !== active) assert.equal(action, "activate");
        queue.push({current:id, prior:[...prior, current], active:target});
      }
    }
  }
  return queue.length;
}

function model(fault) {
  const queue = [{ round: 0, data: 1, meta: 1, copy: 0, extra: 0, phase: 0,
    object: true, sealed: true, active: false }];
  const seen = new Set();
  let completed = false;
  for (const s of queue) {
    const id = JSON.stringify(s);
    if (seen.has(id)) continue;
    seen.add(id);
    const step = updates => queue.push({ ...s, ...updates });
    if (s.active) {
      assert.ok(s.sealed && s.object && s.data === s.copy && s.meta === s.extra);
      completed ||= s.round === 2;
      if (s.round < 2) {
        // The current writer can update only the cursor, or append a new
        // sequence. A second pass can also be a copy back to the old port.
        for (const data of [s.data, s.data + 1]) {
          step({ active: false, data, meta: s.meta + 1, phase: 0, round: s.round + 1 });
        }
      }
      continue;
    }
    if (s.sealed) step({ sealed: false });
    if (s.object) step({ object: false });
    if (!s.sealed && fault !== "ignore-seal") continue;
    if (s.phase === 0) step({ phase: 1, copy: s.data });
    if (s.phase === 1) step({ phase: 2, extra: fault === "log-only" && s.round ? s.extra : s.meta });
    if (s.phase === 2 && (s.object || fault === "skip-object") && s.copy === s.data &&
        (s.extra === s.meta || fault === "log-only")) step({ active: true });
    if (s.phase === 2 && fault === "late-retry") {
      // A stale write between comparison and handoff must fail atomically.
      if (s.object) step({ active: true, copy: 0 });
    }
    if (fault === "skip-page" && s.phase === 1 && s.object) step({ active: true });
  }
  assert.ok(completed);
  return seen.size;
}

if (process.argv.includes("--oracle")) {
  const cases = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(cases.map(canStart)));
} else if (process.argv.includes("--routing-oracle")) {
  const cases = [];
  routing(undefined, s => cases.push(s));
  process.stdout.write(JSON.stringify(cases));
} else {
  console.log(`Tenant copy: ${model()} states`);
  console.log(`Tenant routing: ${routing()} states`);
  console.log(`Tenant generations: ${generations()} paths`);
  for (const fault of ["reuse", "default-activate"]) {
    assert.throws(() => generations(fault), assert.AssertionError);
  }
  for (const fault of ["ignore-seal", "log-only", "skip-object", "late-retry", "skip-page"]) {
    assert.throws(() => model(fault), assert.AssertionError);
  }
  for (const fault of ["no-proof", "late-publication", "abort-published", "resume-before-fence", "cached-directory"]) {
    assert.throws(() => routing(fault), assert.AssertionError);
  }
}
