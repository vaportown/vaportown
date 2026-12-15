// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Reference register for a question and an ordered, per-operation receipt.
// No transport or SQL assumptions. Each author submits one immutable revision.
// Dropping a reply leaves the offer queued for retransmission.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

export function winningAnswer(offers) {
  return offers.toSorted((a, b) => {
    if (a.stamp !== b.stamp) return a.stamp < b.stamp ? -1 : 1;
    const x = JSON.stringify(a.values), y = JSON.stringify(b.values);
    return x < y ? -1 : x > y ? 1 : 0;
  }).at(-1);
}

export function checkOutcomes(split = false) {
  const start = { offered: 0, done: 0, conflicts: 0, answer: 0, decision: 0, fence: 1 };
  const queue = [start], seen = new Set();
  while (queue.length) {
    const s = queue.pop(), key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    assert.equal(s.decision, s.answer === 1 ? 1 : 0, "a decision belongs to its answer");
    assert.equal(s.done & ~s.offered, 0, "never acknowledge an uncommitted revision");
    assert.equal(s.conflicts & ~s.done, 0);
    if (s.done === 3) assert.equal(s.answer, 2, "either delivery order selects the same answer");
    if (s.fence === 1) queue.push({ ...s, fence: 2 });
    for (const id of [1, 2]) {
      if (s.done & id) continue;
      const answer = Math.max(s.answer, id);
      const decision = answer === 1 ? 1 : split ? s.decision : 0;
      const committed = { ...s, offered: s.offered | id, answer, decision };
      queue.push(committed);
      // This writer also attempted an independent edit at fence 1. A stale
      // hold must remain recoverable even when the answer was accepted.
      queue.push({ ...committed, done: s.done | id, conflicts: s.conflicts | (s.fence === 2 || answer !== id ? id : 0) });
    }
  }
  return seen.size;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2]) console.log(JSON.stringify(winningAnswer(JSON.parse(process.argv[2]))));
  else {
    console.log(`Forum outcomes: ${checkOutcomes()} states`);
    assert.throws(() => checkOutcomes(true), /belongs to its answer/);
  }
}
