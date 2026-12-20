// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { deflection } from "../../apps/web/src/island/thumbstick.ts";

test("straight driving ignores thumb drift and motion beyond the edge stays at full lock", () => {
  for (const mode of ["steer", "throttle", "fly"] as const) {
    const neutral = deflection(mode, -.04, .04);
    assert.equal(neutral.x, 0);
    assert.equal(neutral.y, 0);
    assert.deepEqual(deflection(mode, Infinity, NaN), deflection(mode, 0, 0));
  }
  for (const direction of [-1, 1]) {
    assert.equal(deflection("steer", 2 * direction, -10).x, direction);
    assert.equal(deflection("throttle", -10, .32 * direction).y, direction);
  }
  const correction = deflection("steer", .16, 0).x;
  assert.ok(correction > 0 && correction < .5);
});

test("a grip stays in its circle and more travel cannot reduce power", () => {
  const distance = fc.double({ min: -5, max: 5, noNaN: true });
  fc.assert(fc.property(distance, distance, (a, b) => {
    const flight = deflection("fly", a, b);
    assert.ok(Math.hypot(flight.dx, flight.dy) <= 1 + 1e-12);
    assert.ok(Math.abs(flight.x) <= 1 && Math.abs(flight.y) <= 1);
    const small = Math.min(a, b), large = Math.max(a, b);
    assert.ok(deflection("steer", small, b).x <= deflection("steer", large, a).x);
    assert.ok(deflection("throttle", a, small).y <= deflection("throttle", b, large).y);
    assert.equal(deflection("throttle", a, b).x, 0);
    assert.equal(deflection("steer", a, b).y, 0);
  }));
});
