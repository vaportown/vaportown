// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A host can reconnect once while a reader awaits its snapshot. Delivery of a
// frame or close from the old socket can race eviction, authorization and RPC.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function model(fault) {
  const start = { generation: 1, permitted: true, authorized: false, snapshot: 0, waiting: 0, cooldown: false };
  const queue = [start];
  const seen = new Set([JSON.stringify(start)]);
  const add = s => {
    const id = JSON.stringify(s);
    if (!seen.has(id)) { seen.add(id); queue.push(s); }
  };
  for (const s of queue) {
    if (!s.waiting) {
      const asleep = { ...s, snapshot: 0, authorized: false, cooldown: s.cooldown && fault !== "forget-cooldown" };
      assert.equal(asleep.cooldown, s.cooldown, "cooldown survives eviction");
      add(asleep);
    }
    if (s.generation === 1) add({ ...s, generation: 2, snapshot: 0, authorized: false, waiting: 0 });
    if (s.permitted) {
      add({ ...s, permitted: false, authorized: false, waiting: 0 });
      add({ ...s, authorized: true });
    }
    if (s.waiting) add({ ...s, waiting: 0 }); // timeout
    if (s.authorized || fault === "skip-auth") {
      assert.ok(s.authorized && s.permitted, "authorization before send");
      if (!s.cooldown) add({ ...s, cooldown: true });
      if (!s.snapshot) {
        const attempts = s.waiting && fault !== "duplicate" ? s.waiting : s.waiting + 1;
        assert.equal(attempts, 1, "one refresh per socket");
        add({ ...s, waiting: attempts });
      }
      for (const source of [1, 2]) {
        if (source === s.generation || fault === "stale") add({ ...s, snapshot: source, waiting: 0 });
      }
      if (s.snapshot || fault === "empty") assert.equal(s.snapshot, s.generation, "complete snapshot from this socket");
    }
  }
  return queue.length;
}

if (process.argv.includes("--oracle")) {
  const inputs = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(inputs.map(s => !s.member || !s.live || !s.rightHost || !s.entitled
    ? "deny" : s.current === s.candidate ? "deliver" : "stale")));
} else {
  console.log(`Relay wake: ${model()} states`);
  for (const fault of ["forget-cooldown", "skip-auth", "duplicate", "stale", "empty"]) {
    assert.throws(() => model(fault), assert.AssertionError);
  }
}
