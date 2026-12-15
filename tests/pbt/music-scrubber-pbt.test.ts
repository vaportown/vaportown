// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { barStarts, barTarget, formatTime } from "../../apps/web/music/open/scrubber.mjs";

test("bar jumps follow the score across tempo and meter changes and clamp at both ends", () => {
  fc.assert(fc.property(
    fc.array(fc.record({ bars: fc.integer({ min: 1, max: 16 }), length: fc.integer({ min: 1, max: 9 }) }), { minLength: 1, maxLength: 8 }),
    fc.nat(), fc.boolean(),
    (phrases, index, shift) => {
      let start = 0;
      const sections = phrases.map(({ bars, length }) => {
        const section = { start, end: start + bars * length, bars };
        start = section.end;
        return section;
      });
      const bars = barStarts(sections);
      assert.equal(bars.length, phrases.reduce((count, p) => count + p.bars, 0));
      const i = index % bars.length;
      const from = bars[i]! + 0.2;
      const step = shift ? 4 : 1;
      assert.equal(barTarget(bars, from, "ArrowRight", shift), bars[Math.min(bars.length - 1, i + step)]);
      assert.equal(barTarget(bars, from, "ArrowLeft", shift), bars[Math.max(0, i - step)]);
      assert.equal(barTarget(bars, from, "End", shift), bars.at(-1));
      assert.equal(barTarget(bars, from, "Home", shift), 0);
      assert.equal(barTarget(bars, from, "Escape", shift), undefined);
    },
  ));
  assert.equal(barTarget([], 0, "Home", false), undefined);
});

test("the displayed clock round-trips to the nearest second", () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 3600000 }), ms => {
    const label = formatTime(ms / 1000);
    assert.match(label, /^\d+:[0-5]\d$/);
    const [minutes, seconds] = label.split(":").map(Number);
    assert.equal(minutes! * 60 + seconds!, Math.round(ms / 1000));
  }));
});
