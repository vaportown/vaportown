// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { FrameAdmission, relayRoute, routeVerdict, type RelayRoute } from "../../apps/web/src/server/relay-sockets.ts";

const agent = { tag: "agent", accountId: "u", deviceId: "d", hostId: "mac",
  connectedAtSecs: 1, generation: 1 } as const;

it("matches route authorization to the bounded wake oracle for revocations, remaps and supersession", () => {
  assert.match(execFileSync(process.execPath, ["specs/protocols/relay-wake.mjs"], { encoding: "utf8" }), /states/);
  const inputs = fc.sample(fc.record({
    member: fc.boolean(), live: fc.boolean(), rightHost: fc.boolean(), entitled: fc.boolean(),
    current: fc.integer({ min: 1, max: 2 }), candidate: fc.integer({ min: 1, max: 2 }),
  }), 256);
  const oracle = JSON.parse(execFileSync(process.execPath, ["specs/protocols/relay-wake.mjs", "--oracle"],
    { encoding: "utf8", input: JSON.stringify(inputs) }));
  assert.deepEqual(inputs.map(s => routeVerdict({ ...agent, generation: s.candidate }, "u",
    s.live ? { id: "d", accountId: s.member ? "u" : "other", hostId: s.rightHost ? "mac" : "linux",
      kind: "mac" } : null, s.entitled, s.current)), oracle);
});

it("accepts only bounded identity attachments and never round trips a payload", () => {
  fc.assert(fc.property(fc.jsonValue(), fc.string({ maxLength: 300 }), fc.integer(), (raw, hostId, generation) => {
    const route = relayRoute(raw);
    if (route) assert.deepEqual(route, raw);
    assert.equal(relayRoute({ ...agent, payload: raw }), null);
    const candidate: RelayRoute = { ...agent, hostId, generation };
    if (hostId && hostId.trim() === hostId && !/\p{Cc}/u.test(hostId) &&
        Buffer.byteLength(hostId) <= 256 && generation > 0) {
      assert.deepEqual(relayRoute(candidate), candidate);
    } else assert.equal(relayRoute(candidate), null);
  }), { numRuns: 300 });
  assert.equal(relayRoute({ ...agent, hostId: "😀".repeat(65) }), null);
  assert.equal(relayRoute({ ...agent, generation: Number.MAX_SAFE_INTEGER + 1 }), null);
});

it("charges validation fanout before reads and bounds cumulative permits across cold restarts and other devices", () => {
  const sql = new DatabaseSync(":memory:");
  try {
    const storage = { exec(q: string, ...args: (string | number)[]) {
      const result = sql.prepare(q).all(...args);
      return { toArray: () => result };
    } };
    let run = 0;
    fc.assert(fc.property(fc.array(fc.tuple(fc.nat(500), fc.integer({ min: 1, max: 900 }), fc.boolean(), fc.boolean()),
      { minLength: 25, maxLength: 70 }), ticks => {
      const id = String(run++);
      let gate = new FrameAdmission(storage);
      let now = 0;
      const granted = [0, 0];
      for (const [elapsed, count, cold, second] of ticks) {
        now += elapsed;
        if (cold) gate = new FrameAdmission(storage);
        const index = Number(second);
        if (gate.take(id + "-" + index, count, now)) granted[index] += count;
        assert.ok(granted[index]! <= 4800 + Math.floor(now / 50));
      }
      assert.ok(granted.some(n => n > 0));
    }), { numRuns: 60 });
  } finally { sql.close(); }
});
