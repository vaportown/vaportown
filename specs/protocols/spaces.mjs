// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A finite model with one space, three people, and one saved review by B.
// Each event is one transaction. A crash before commit preserves the input
// state. A crash after commit loses only the reply. "retry" repeats the
// original review and request ID even if membership has changed.
import assert from "node:assert/strict";

const initial = () => ({
  owner: "a", members: ["a", "b"], invited: true, transfer: false,
  audience: 2, submitted: false, canRecover: true,
});

function step(input, event) {
  const s = structuredClone(input);
  const active = Boolean(s.owner);
  const deny = () => ({ outcome: "refused", next: input });
  switch (event) {
    case "crash":
      return { outcome: "interrupted", next: input };
    case "retry":
    case "lost":
    case "send":
      if (!s.canRecover) return deny();
      if (s.submitted) return { outcome: "replayed", next: input };
      if (!active || s.audience !== 2) return deny();
      s.submitted = true;
      if (event === "lost") return { outcome: "interrupted", next: s };
      break;
    case "cancel":
      if (s.owner !== "a" || !s.invited) return deny();
      s.invited = false;
      break;
    case "accept":
      if (!active || !s.invited) return deny();
      s.invited = false;
      s.members.push("c");
      s.audience++;
      break;
    case "remove":
      if (s.owner !== "a" || !s.members.includes("b")) return deny();
      s.members = s.members.filter(m => m !== "b");
      s.transfer = false;
      s.canRecover = false;
      s.audience++;
      break;
    case "return":
      if (s.owner !== "a" || s.members.includes("b")) return deny();
      s.members.push("b");
      s.audience++;
      break;
    case "leave":
      if (!s.members.includes("c")) return deny();
      s.members = s.members.filter(m => m !== "c");
      s.audience++;
      break;
    case "transfer":
      if (s.owner !== "a" || !s.members.includes("b")) return deny();
      s.transfer = true;
      s.audience++;
      break;
    case "take":
      if (!s.transfer || !active) return deny();
      s.owner = "b";
      s.invited = s.transfer = false;
      s.audience++;
      break;
    case "delete":
      s.members = s.members.filter(m => m !== "a");
      if (s.owner === "a") s.owner = null;
      s.invited = s.transfer = false;
      s.audience++;
      break;
    default: throw Error("Unknown space event");
  }
  return { outcome: "committed", next: s };
}

function* orders(events) {
  if (events.length === 0) yield [];
  for (const event of events) {
    for (const rest of orders(events.filter(e => e !== event))) yield [event, ...rest];
  }
}

function trace(events) {
  let state = initial();
  return events.map(event => {
    const { outcome, next } = step(state, event);
    assert.ok(!next.owner || next.members.includes(next.owner));
    assert.ok(!next.transfer || next.members.includes("b"));
    assert.ok(!next.invited || !next.members.includes("c"));
    assert.ok(next.audience >= state.audience);
    if (next.submitted !== state.submitted) assert.equal(state.audience, 2);
    if (!state.canRecover) assert.notEqual(outcome, "replayed");
    if (outcome === "replayed" || outcome === "refused") assert.deepEqual(next, state);
    state = next;
    return { event, outcome, state };
  });
}

// Exploring both orders catches removing a member between a successful
// write and its retry. Leaving and rejoining restores names but not grants.
const traces = [
  ...orders(["send", "remove", "retry"]),
  ...orders(["accept", "cancel", "send"]),
  ...orders(["transfer", "take", "delete"]),
  ["crash", "retry", "send"], ["lost", "retry", "remove", "retry"],
  ["lost", "remove", "return", "retry"], ["remove", "return", "send"],
  ["accept", "leave", "send"], ["lost", "accept", "leave", "retry"],
  ["lost", "transfer", "take", "delete", "retry"],
  ["transfer", "remove", "take"], ["delete", "accept", "send"],
].map(trace);
if (process.argv.includes("--oracle")) console.log(JSON.stringify(traces));
else console.log("Shared spaces:", traces.length, "transaction schedules");
