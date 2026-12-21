// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { neighborhood, neighborhoodStops, neighborhoodView } from "../../apps/web/src/island/neighborhoods.ts";

test("neighborhood stops match the location banner across both map sizes", () => {
  assert.equal(new Set(neighborhoodStops.map(stop => stop[0])).size, neighborhoodStops.length);
  for (const side of [1024, 2048]) {
    const field = { side, orbitLevel: () => 71, voxel: () => 0 };
    for (const stop of neighborhoodStops) {
      const { x, z, y, pitch, far } = neighborhoodView(field, stop, .46);
      assert.equal(neighborhood(x * 1024 / side, z * 1024 / side, side), stop[0]);
      assert.ok(y > 71 && pitch > 0 && pitch < Math.PI / 2 && far > 0);
    }
  }
  assert.equal(neighborhood(608, 704), "Mission Bay");
  assert.equal(neighborhood(496, 592), "SoMa");
  assert.equal(neighborhood(448, 248), "North Beach");
  assert.equal(neighborhood(584, 384, 1024), "Ferry Building");
  assert.equal(neighborhood(584, 384, 2048), "");
  assert.equal(neighborhood(612, 380, 2048), "Ferry Building");
  assert.equal(neighborhood(700, 564), "");
  assert.equal(neighborhood(NaN, 704), "");
});

test("pan across an adjoining street without relabeling a block", () => {
  fc.assert(fc.property(
    fc.constantFrom(...neighborhoodStops), fc.nat(999), fc.nat(999),
    ([name, w, n, e, s], dx, dz) => {
      assert.equal(neighborhood(w + (e - w) * dx / 1000, n + (s - n) * dz / 1000), name);
    },
  ));
});

test("the Ferry Building stays a half block from the corner and a new tower changes the approach", () => {
  const stop = neighborhoodStops.find(s => s[0] === "Ferry Building")!;
  for (const side of [1024, 2048]) {
    const cx = 624 * side / 1024 - 24, cz = 368 * side / 1024 + 24;
    const field = { side, orbitLevel: () => 71, voxel: (x: number, y: number, z: number) =>
      x === cx && z === cz && y === 114 ? 21 : 0 };
    const open = neighborhoodView(field, stop, 1.6);
    assert.deepEqual([open.x, open.z], [cx + .5, cz + .5]);
    assert.ok(open.y > 90 && open.y < 100);
    const blocked = neighborhoodView({ ...field, voxel: (x, y, z) =>
      x > cx + 20 && y < 164 ? 16 : field.voxel(x, y, z) }, stop, 1.6);
    assert.notEqual(blocked.yaw, open.yaw);
    const debris = neighborhoodView({ ...field, voxel: () => 0 }, stop, 1.6);
    assert.ok(debris.y < open.y);
  }
});
