// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { grant, registry } from "../../packages/adapters/src/sealed-groups/policy.ts";
import { SealedGroupError } from "../../packages/adapters/src/sealed-groups/types.ts";
import { parseSeeds } from "../support/dst-seeds.ts";
import { roster } from "../support/sealed-group.ts";

test("a restarted or reordered account registry cannot reauthorize a removed device", () => {
  for (const seed of parseSeeds(48)) {
    const {bindings, actor, view} = roster();
    const frozen = new Set<string>();
    const live = new Map(bindings.map((b) => [b.author, b]));
    let step = seed;
    const pick = () => step = (Math.imul(step, 1664525) + 1013904223) >>> 0;
    for (let i=0; i<32; i++) {
      const device = bindings[1 + pick() % 2]!;
      switch (pick() % 5) {
        case 0: live.delete(device.author); break;
        case 1: live.set(device.author, {...device, generation:"reinstalled"}); break;
        case 2: live.set(device.author, device); break;
        case 3: frozen.add(device.author); break;
        case 4: {
          const snapshot = Array.from(live);
          live.clear();
          for (const [key, value] of snapshot.reverse()) live.set(key, value);
        }
      }
      const current = {...view, authors:view.authors.filter((m) => !frozen.has(m.author)),
        freezes:Array.from(frozen, (author) => ({author,ictr:0,ihash:"0".repeat(64)}))};
      const policy = {accountId:actor.accountId, activeDevices:() => Array.from(live.values())};
      const complete = bindings.every((b) => live.has(b.author) ? live.get(b.author)!.generation === b.generation :
        frozen.has(b.author));
      for (const b of bindings) {
        const attempt = () => grant(current, bindings, registry(actor.accountId, policy,
          {...actor, deviceId:b.deviceId}));
        if (complete && !frozen.has(b.author)) assert.equal(attempt().author, b.author);
        else assert.throws(attempt, SealedGroupError, "seed " + seed + " tick " + i);
      }
    }
  }
});
