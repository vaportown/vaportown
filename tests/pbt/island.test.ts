// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { boxes, boxFloats, mostBoxes, voxel } from "../../apps/web/src/island/animals.ts";
import { Act, beastInts, brush, characterLink, clock, layout, roofBytes, seedOf, shiftOf, Y } from "../../apps/web/src/island/model.ts";
import { firstStep, sharpness, steps } from "../../apps/web/src/island/sharpness.ts";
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

  it("only grows an island of a size that the simulation supports", () => {
    assert.equal(shiftOf("", false), 11);
    assert.equal(shiftOf("", true), 10);
    assert.equal(shiftOf("?size=1024", false), 10);
    assert.equal(shiftOf("?size=512", false), 11);
    fc.assert(fc.property(fc.string(), fc.boolean(), (size, small) => [10, 11].includes(shiftOf(`?size=${encodeURIComponent(size)}`, small))));
    fc.assert(fc.property(fc.double(), fc.boolean(), (size, small) => [10, 11].includes(shiftOf(`?size=${size}`, small))));
  });

  it("shows a clock that runs forward from dawn", () => {
    assert.equal(clock(0), "06:00");
    assert.equal(clock(2520), "12:00");
    assert.equal(clock(5040), "18:00");
    assert.equal(clock(6120), "00:00");
    let last = -1;
    for (let t = 0; t < 7200; t++) {
      const [h, m] = clock(t).split(":").map(Number);
      const since = (h! * 60 + m! + 1440 - 360) % 1440;
      assert.ok(since >= last);
      last = since;
    }
  });

  it("acts on the voxel that was hit and stays below the top of the world", () => {
    assert.deepEqual(brush([10 * 256 + 128, 20 * 256 + 5, 30 * 256, 1]), [10, 20, 30]);
    assert.ok(brush([0, 255 * 256, 0, 1])[1] < Y);
    const upperFace = [8 * 256, 253 * 256, 3 * 256, 2, 0, -1, 0];
    assert.deepEqual(brush(upperFace, Act.remove), [8, 253, 3]);
    assert.deepEqual(brush(upperFace, Act.slab), [8, 252, 3]);
    assert.deepEqual(brush(upperFace, Act.dig), [8, Y - 4, 3]);
  });

  it("gives every part of a view its own aligned place in the buffer", () => {
    fc.assert(
      fc.property(fc.constantFrom(256, 512, 1024, 2048), fc.nat(640), fc.nat(9000), fc.nat(4000), fc.nat(900), (side, blocks, tiles, parts, beasts) => {
        const roof = roofBytes(side), l = layout({ side, blocks, tiles, parts, beasts, roof });
        const order = [l.blocks, l.tiles, l.sky, l.glow, l.parts, l.beasts, l.roof, l.tops, l.size];
        for (let i = 1; i < order.length; i++) assert.ok(order[i]! >= order[i - 1]!);
        for (const at of [l.tiles, l.sky, l.parts, l.beasts]) assert.equal(at % 4, 0);
        assert.equal(l.size - l.tops, 2 * (side / 4) ** 2);
      }),
    );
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
        assert.ok(boxes(Int32Array.from(herd.flat()), ahead, out, [0, 0, 0]) <= n);
      }),
    );
    assert.equal(boxes(new Int32Array(beastInts - 1), 0, out), 0);
  });

  it("makes every part of an animal thick enough to hold a voxel", () => {
    // Close up, a part is the voxels whose centers it contains. A thinner one would vanish.
    const out = new Float32Array(mostBoxes * boxFloats);
    for (const kind of [0, 1, 2])
      for (const pose of [0, 1, 2, 3, 4])
        for (const age of [0, 500, 90_000]) {
          const n = boxes(Int32Array.from([0, 0, 0, 40, 0, 0, kind, pose, 0, age, 1, 0]), 0, out, [0, 0, 0]);
          for (let i = 0; i < n; i++) {
            const size = [...out.subarray(i * boxFloats + 4, i * boxFloats + 7)];
            const center = size.reduce((sum, s) => sum + (voxel / s) ** 2, 0);
            assert.ok(center < 1, `kind ${kind}, pose ${pose}, part ${i}: ${size}`);
          }
        }
  });

  it("starts at a sharpness the screen can afford", () => {
    assert.equal(firstStep(1_000_000, false), 0);
    assert.ok(firstStep(1_000_000, true) > 0);
    fc.assert(fc.property(fc.integer({ min: 1, max: 1e8 }), fc.boolean(), (pixels, small) => steps[firstStep(pixels, small)] !== undefined));
  });

  it("trades sharpness for speed only when that helps", () => {
    const play = (frames: number, gap: (scale: number, i: number) => number, cost: (scale: number) => number = () => 0) => {
      const next = sharpness(2), seen: number[] = [];
      let at = 2;
      for (let i = 0; i < frames; i++) seen.push((at = next(gap(steps[at]!, i), cost(steps[at]!))));
      return seen;
    };
    // Slow for a reason pixels cannot fix, such as a 30 Hz display: one trial, then back.
    const screen = play(5000, () => 33.4);
    assert.equal(screen.at(-1), 2);
    assert.equal(Math.max(...screen), 3);
    // Frames that arrive on time never lose detail, whatever the chip reports.
    assert.ok(play(5000, () => 16.7, () => 40).every((at) => at <= 2));
    // A slow chip settles where it can keep up, and stops swinging.
    const chip = play(9000, (s) => Math.max(16.7, 60 * s * s));
    assert.ok(60 * steps[chip.at(-1)!]! ** 2 < 20);
    let turns = 0;
    for (let i = 4001; i < 9000; i++) turns += Number(chip[i] !== chip[i - 1]);
    assert.ok(turns <= 6, `${turns} changes of sharpness`);
    // A fast chip climbs to every pixel, and detail returns after a slowdown.
    assert.equal(play(3000, () => 8.3, () => 3).at(-1), 0);
    assert.ok(play(9000, (s, i) => (i < 400 ? 90 * s * s : 16.7), () => 4).at(-1)! <= 2);
  });
});
