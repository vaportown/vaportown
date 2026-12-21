// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import type * as T from "three";
import { Flight } from "../../apps/web/src/island/region/murmuration.ts";
import type { City } from "../../apps/web/src/island/region/blocks.ts";

const city = {
  pending: 0,
  terrain: {height: () => 14},
  // The renderer replaces the low survey shell with a 120 m landmark.
  obstacle: (home: {height:number}) => home.height+100,
  nearby: (x: number, z: number) => [{home: {
    minX: x - 4, maxX: x + 4, minZ: z - 4, maxZ: z + 4, height: 20,
  }, y: 14}],
} as unknown as City;
const weather = {
  windFromDeg: 270, windSpeedMps: 13, stormActivity: 0, label: "Wind",
  cloudCover: .4, snowAmount: 0, fogAmount: .1, rainAmount: 0, weight: 1,
};

function points(flight: Flight) {
  const g = (flight.children[0]! as T.Mesh).geometry;
  const count = g.drawRange.count;
  const vertices = g.getAttribute("position").array;
  assert.ok(count <= 4 * 19 * 24 && count * 3 <= vertices.length);
  return vertices.slice(0, count * 3);
}

test("same flight time reproduces the flock across pauses and travel", () => {
  const f = new Flight(5);
  let birds = false;
  for (let t = 0; t < 54; t++) {
    f.update(0, 0, 300, t, city, null);
    const initial = points(f);
    if (!initial.length) continue;
    birds ||= initial.length === 19 * 24 * 3;
    f.update(0, 0, 300, t, city, null);
    assert.deepEqual(points(f), initial);
    f.update(3000, -4000, 300, t + 2, city, null);
    f.update(0, 0, 300, t, city, null);
    assert.deepEqual(points(f), initial);
    f.update(0, 0, 300, t, city, weather);
    assert.ok(points(f)[0]! > initial[0]!);
    f.update(0, 0, 300, t, city, weather, 1);
    assert.equal(f.visible,false);
    if (initial.length === 19 * 24 * 3) {
      f.update(0, 0, 300, t, city, {...weather, stormActivity: 1});
      assert.equal(f.visible, false);
    }
  }
  assert.ok(birds);
  for (const range of [14, 2200, 220000]) {
    f.update(0, 0, range, 5, city, null);
    assert.equal(points(f).length, 0);
  }
});

test("the flight envelope clears rooflines and has a fixed vertex budget", () => {
  const flight = new Flight(27);
  fc.assert(fc.property(
    fc.integer({ min: -80000, max: 112000 }), fc.integer({ min: -104000, max: 120000 }),
    fc.integer({ min: 0, max: 1e6 }), (x, z, t) => {
      flight.update(x, z, 400, t, city, weather, 0);
      const data = points(flight);
      for (let i = 0; i < data.length; i += 3) {
        assert.ok(Math.abs(data[i]! - x) < 450 && Math.abs(data[i + 2]! - z) < 450);
        assert.ok(data[i + 1]! > 134 && data[i + 1]! < 300);
      }
    },
  ));
});
