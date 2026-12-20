// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { boxes, boxFloats, mostBoxes } from "../../apps/web/src/island/animals.ts";
import { Act, beastInts, brush, characterLink, clock, seedOf, Y } from "../../apps/web/src/island/model.ts";
import { coarsest, sharpness } from "../../apps/web/src/island/sharpness.ts";
import { encode, initial } from "../../apps/web/src/world/score.ts";

describe("living island page", () => {
  it("sends every older character link to the character page unchanged", () => {
    const pose = encode(initial());
    assert.match(pose, /^#m[123]\./);
    assert.equal(characterLink("", pose), `/world/characters/${pose}`);
    assert.equal(characterLink("?model=scan", ""), "/world/characters/?model=scan");
    assert.equal(characterLink("?model=scan", pose), `/world/characters/?model=scan${pose}`);
    for (const [search, hash] of [["", ""], ["?seed=4", ""], ["", "#notes"], ["?model=other", ""]] as const)
      assert.equal(characterLink(search, hash), null);
    fc.assert(
      fc.property(fc.string(), fc.string(), (search, hash) => {
        const to = characterLink(search, hash);
        assert.ok(to === null || new URL(to, "https://vapor.town").origin === "https://vapor.town");
      }),
    );
  });

  it("accepts whole positive seeds and falls back to the first island", () => {
    assert.equal(seedOf("?seed=9"), 9);
    for (const bad of ["", "?seed=", "?seed=-2", "?seed=1.5", "?seed=x", "?seed=99999999999"]) assert.equal(seedOf(bad), 1);
  });

  it("shows a clock that runs forward from dawn", () => {
    assert.equal(clock(0), "06:00");
    assert.equal(clock(1080), "12:00");
    assert.equal(clock(2160), "18:00");
    assert.equal(clock(2880), "00:00");
    let last = -1;
    for (let t = 0; t < 3600; t++) {
      const [h, m] = clock(t).split(":").map(Number);
      const since = (h! * 60 + m! + 1440 - 360) % 1440;
      assert.ok(since >= last);
      last = since;
    }
  });

  it("digs at the voxel that was hit and drops loose material from above it", () => {
    const hit = [10, 20, 30, 11, 20, 30];
    assert.deepEqual(brush(Act.dig, 6, hit), [10, 20, 30]);
    assert.deepEqual(brush(Act.rock, 4, hit), [11, 20, 30]);
    assert.deepEqual(brush(Act.water, 6, hit), [11, 32, 30]);
    assert.ok(brush(Act.sand, 6, [0, Y - 1, 0, 0, Y - 1, 0])[1] + 6 < Y);
  });

  it("draws any animal state as a bounded number of finite boxes", () => {
    const out = new Float32Array(mostBoxes * boxFloats);
    const int = fc.integer({ min: -100_000, max: 100_000 });
    const beast = fc
      .tuple(fc.array(int, { minLength: 6, maxLength: 6 }), fc.nat(2), fc.nat(4), fc.nat(2000), fc.nat(90_000), int, int)
      .map(([p, kind, pose, food, age, hx, hz]) => [...p, kind, pose, food, age, hx, hz]);
    fc.assert(
      fc.property(fc.array(beast, { maxLength: 400 }), fc.double({ min: 0, max: 1, noNaN: true }), (herd, ahead) => {
        const n = boxes(Int32Array.from(herd.flat()), ahead, out);
        assert.ok(n <= mostBoxes);
        if (herd.length) assert.ok(n > 0);
        assert.ok(out.subarray(0, n * boxFloats).every(Number.isFinite));
      }),
    );
    assert.equal(boxes(new Int32Array(beastInts - 1), 0, out), 0);
  });

  it("trades sharpness for speed only when that helps", () => {
    const play = (frames: number, cost: (px: number, i: number) => number) => {
      const next = sharpness(), seen: number[] = [];
      let px = 2;
      for (let i = 0; i < frames; i++) seen.push((px = next(cost(px, i), px)));
      return seen;
    };
    // A 30 Hz display and a 60 Hz display stay sharp.
    assert.ok(play(5000, () => 33.4).every((px) => px === 2));
    assert.ok(play(5000, () => 16.7).every((px) => px === 2));
    // Slow for a reason pixels cannot fix: one trial, then back.
    assert.equal(play(5000, () => 60).at(-1), 2);
    assert.ok(Math.max(...play(5000, () => 60)) === 3);
    // A slow graphics chip settles where it can keep up.
    const chip = play(2000, (px) => Math.max(16.7, 400 / px ** 2));
    assert.ok(chip.at(-1)! >= 4 && chip.at(-1)! < coarsest);
    // Sharpness returns after a temporary slowdown.
    assert.equal(play(6000, (px, i) => (i < 400 ? 300 / px ** 2 : 16.7)).at(-1), 2);
  });
});
