// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { PointerWake, WAKE_SAMPLES } from "../../apps/web/src/lib/sea-glints.ts";

it("lets a short mouse sweep finish at its last document position", () => {
  const wake = new PointerWake();
  const start = 2 ** 34; // A long-lived tab must retain sub-second timing.
  wake.move(80, 4520);
  assert.equal(wake.update(start), 1);
  assert.equal(wake.crests[3], 0);
  for (let i = 1; i <= 40; i += 1) {
    wake.move(80 + i, 4520 - i);
    assert.equal(wake.update(start + i), 1);
  }
  assert.equal(wake.update(start + 60), 2);
  assert.deepEqual([...wake.crests.slice(0, 2)], [120, 4480]);
  assert.deepEqual([...wake.crests.slice(4, 6)], [80, 4520]);
  wake.move(121, 4482);
  assert.equal(wake.update(start + 170), 2, "small jitter adds no new crest");
  const radius = wake.crests[2]!;
  assert.ok(wake.strengthAt(120 + radius / 0.82, 4480) > 0.5);
  assert.equal(wake.strengthAt(120, 350), 0);
  assert.equal(wake.update(start + 600), 2);
  assert.ok(wake.crests[2]! > radius);
  assert.equal(wake.update(start + 1650), 1);
  assert.equal(wake.update(start + 1710), 0);
  assert.equal(wake.active, false);
  assert.ok(wake.crests.every(v => v === 0));
});

it("drops invalid, interrupted, and pending motion", () => {
  const wake = new PointerWake();
  for (const value of [Infinity, -Infinity, NaN, Number.MAX_VALUE]) {
    wake.move(value, 0);
    wake.move(0, value);
  }
  assert.equal(wake.update(0), 0);
  wake.move(10, 20);
  wake.update(10);
  wake.move(50, 200);
  wake.clear();
  assert.equal(wake.active, false);
  assert.equal(wake.update(100), 0);
  assert.equal(wake.strengthAt(10, 20), 0);
  assert.ok(wake.crests.every(v => v === 0));
});

it("bounds crossing wakes in both renderers under bursty input", () => {
  fc.assert(fc.property(
    fc.array(fc.tuple(fc.nat(4096), fc.nat(80000), fc.nat(200)), { minLength: 12, maxLength: 80 }),
    moves => {
      const wake = new PointerWake();
      let time = 0;
      for (const [x, y, dt] of moves) {
        wake.move(x, y);
        time += dt;
        const count = wake.update(time);
        assert.ok(count >= 1 && count <= WAKE_SAMPLES);
        assert.equal(wake.crests.length, WAKE_SAMPLES * 4);
        for (let n = 0; n < count; n += 1) {
          const i = n * 4;
          const radius = wake.crests[i + 2]!;
          const strength = wake.crests[i + 3]!;
          assert.ok(radius >= 12 && radius <= 157);
          assert.ok(strength >= 0 && strength <= 1);
          if (n > 0) assert.ok(radius >= wake.crests[i - 2]!);
          const atFront = wake.strengthAt(wake.crests[i]! + radius / 0.82, wake.crests[i + 1]!);
          assert.ok(atFront >= strength - 1e-9 && atFront <= 1);
        }
      }
      wake.update(time + 60);
      assert.equal(wake.update(time + 1710), 0);
    },
  ));
});
