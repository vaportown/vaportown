// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { dawn, readJourney, undo, type Journey } from "../../apps/web/src/island/journal.ts";
import { familySeed, islands } from "../../apps/web/src/island/atlas.ts";

test("choosing a coast always produces a shareable seed in that family", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 2 ** 31 - 1 }), fc.integer({ min: 0, max: islands.length - 1 }), (seed, family) => {
    const target = familySeed(seed, family);
    assert.equal(target % 8, family);
    assert.ok(target > 0 && target < 2 ** 31);
    assert.equal(familySeed(target, family), target);
  }));
});

test("undo cancels every stamp of one stroke without modifying the saved trip", () => {
  fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 1023 }), { minLength: 1 }), xs => {
    const j: Journey = { version: 1, seed: 7, shift: 10, tick: dawn + xs.length, drainage: 0, vehicles: null,
      edits: xs.map((x, i) => [dawn + i, 2, x, 64, 33, 6, Math.floor(i / 4)]) };
    const raw = JSON.stringify(j);
    assert.deepEqual(readJourney(raw, 7, 10), j);
    const earlier = undo(j);
    assert.deepEqual(earlier.edits, j.edits.slice(0, Math.floor((xs.length - 1) / 4) * 4));
    assert.equal(JSON.stringify(j), raw);
    assert.equal(readJourney(raw, 3, 10), null);
    assert.equal(readJourney(raw, 7, 11), null);
    for (const bad of [
      [dawn, 0, -1, 0, 0, 6, 0], [dawn, 99, 0, 0, 0, 1, 1], [dawn - 1, 2, 0, 0, 0, 3, 1],
      [dawn, 8, 0, 256, 0, 1, 1], [j.tick + 1, 1, 1, 0, 0, 3, 1], [dawn, 24, 0, 0, 33, 0, 1],
    ]) assert.equal(readJourney(JSON.stringify({ ...j, edits: [...j.edits, bad] }), 7, 10), null);
    assert.equal(readJourney(raw.slice(0, -2), 7, 10), null);
  }));
});

test("older saves retain the first drainage boundary through undo and later saves", () => {
  fc.assert(fc.property(fc.integer({ min: dawn, max: 2 ** 31 - 101 }), tick => {
    const raw = { version: 1, seed: 1, shift: 10, tick, vehicles: null, edits: [[tick, 2, 3, 64, 5, 2, 1]] };
    const load = (value: unknown) => readJourney(JSON.stringify(value), 1, 10);
    const resumed = load(raw);
    assert.ok(resumed);
    assert.equal(resumed.drainage, tick);
    const later = { ...resumed, tick: tick + 100 };
    assert.deepEqual(load(later), later);
    assert.equal(load(undo(later))?.drainage, tick);
    for (const drainage of [null, false, "0", -1, 1, dawn - 1, tick + .5, tick + 1]) {
      assert.equal(load({ ...raw, drainage }), null);
    }
  }));
});
