// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import fc from "fast-check";
import { project } from "../../apps/web/src/island/region/coordinates.ts";
import { Roads } from "../../apps/web/src/island/region/roads.ts";

const packed = readFileSync(new URL("../../apps/web/public/world-data/roads-v1.bin", import.meta.url));
const data = new Uint8Array(gunzipSync(packed)).buffer;
const roads = Roads.decode(data);

test("the Bay index contains named streets in every county and each major bridge", () => {
  assert.ok(packed.length < 15_000_000);
  assert.ok(roads.count > 1_000_000);
  for (const [lon, lat, name] of [
    [-122.39374, 37.79482, "Market St"],
    [-122.2729, 37.8043, "Broadway"],
    [-122.0586, 37.9068, "Ygnacio Valley Rd"],
    [-122.5229, 37.9735, "4th St"],
    [-122.2867, 38.2978, "Main St"],
    [-122.3251, 37.5634, "E 3rd Ave"],
    [-121.89, 37.335, "E Santa Clara St"],
    [-122.0409, 38.2494, "W Texas St"],
    [-122.7135, 38.44, "Santa Rosa Ave"],
    [-122.4791, 37.8199, "Golden Gate Bridge"],
    [-122.384, 37.7925, "Bay Bridge"],
    [-122.233, 37.591, "San Mateo Bridge"],
    [-122.12, 37.505, "Dumbarton Bridge"],
    [-122.43, 37.934, "Richmond-San Rafael Bridge"],
    [-122.225, 38.061, "Carquinez Bridge"],
    [-122.12, 38.039, "Benicia-Martinez Bridge"],
  ] as const) {
    const { x, z } = project(lon, lat);
    const match = roads.query(x - 220, z - 220, x + 220, z + 220).find(road => road.name === name);
    assert.ok(match, name);
    assert.equal(match.bridge, name.endsWith(" Bridge"));
    assert.ok(match.width > 0 && match.width <= 24);
    assert.ok(roads.nearest(match.x1, match.z1, 0));
  }
});

test("small tile queries preserve all crossing segments exactly once", () => {
  fc.assert(fc.property(
    fc.integer({ min: -5200, max: 400 }),
    fc.integer({ min: 500, max: 5400 }),
    fc.integer({ min: 1, max: 256 }),
    (x, z, size) => {
      const all = roads.query(x - 300, z - 300, x + 300, z + 300);
      const inner = roads.query(x - size, z - size, x + size, z + size);
      // Independently test intersection with the square using the normals
      // of its two sides and of the segment (separating axis theorem).
      const expected = all.filter(({ x1, z1, x2, z2 }) => {
        if (Math.max(x1, x2) < x - size || Math.min(x1, x2) > x + size ||
            Math.max(z1, z2) < z - size || Math.min(z1, z2) > z + size) return false;
        const dx = x2 - x1, dz = z2 - z1;
        return Math.abs(dx * (z - z1) - dz * (x - x1)) <= size * (Math.abs(dx) + Math.abs(dz));
      });
      assert.deepEqual(inner, expected);
      const keys = new Set<string>();
      for (const { x1, z1, x2, z2 } of inner) {
        assert.ok(x1 < x2 || (x1 === x2 && z1 < z2));
        assert.ok(Math.abs(x1 - x2) <= 256 && Math.abs(z1 - z2) <= 256);
        keys.add(`${x1} ${z1} ${x2} ${z2}`);
      }
      assert.equal(keys.size, inner.length);
    },
  ), { seed: 557 });
});

test("invalid regions and interrupted or inconsistent road data are rejected", () => {
  assert.deepEqual(roads.query(2, 0, 1, 2), []);
  assert.equal(roads.nearest(0, 0, Number.NaN), undefined);
  assert.equal(roads.nearest(200_000, 200_000), undefined);
  assert.throws(() => Roads.decode(data.slice(0, 7)), /Invalid road index/);
  assert.throws(() => Roads.decode(data.slice(0, 900_000)), /Incomplete road index/);
  const broken = data.slice(0);
  new DataView(broken).setUint32(8, 0xffffffff, true);
  assert.throws(() => Roads.decode(broken), /Invalid road cell offset/);
});
