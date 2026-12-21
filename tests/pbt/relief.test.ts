// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import fc from "fast-check";
import { Relief } from "../../apps/web/src/island/region/relief.ts";

const data = readFileSync(new URL("../../apps/web/public/world-data/relief-v1.bin", import.meta.url));

test("global fallback covers mountains, ocean, below-sea-level land, and polar ice", async () => {
  const map = await Relief.from(new Response(data));
  const samples = [
    ["Himalayas", 86.925, 27.9881, 5500, 8000],
    ["Kilimanjaro", 37.3556, -3.0674, 3500, 5500],
    ["Quito", -78.5, -.25, 2400, 3400],
    ["Canberra", 149.12, -35.28, 500, 700],
    ["Cairo", 31.2408, 30.0485, 5, 90],
    ["New York", -73.9837, 40.75345, 1, 45],
    ["Shanghai", 121.502, 31.235, 1, 45],
    ["Dutch polder", 5.519, 52.426, 1, 10],
    ["Pacific", -160, 0, -3, -3],
    ["Lake Superior", -87, 47.7, -3, -3],
    ["North Pole", 0, 90, -3, -3],
    ["South Pole", 0, -90, 2750, 2900],
  ] as const;
  for (const [place, lon, lat, low, high] of samples) {
    const h = map.height(lon, lat);
    assert.ok(low <= h && h <= high, place + " " + h);
  }
  // The same minute boundary can round differently after a full turn.
  assert.ok(Math.abs(map.height(-177.3, 65.5) - map.height(-177.3 + 1080, 65.5)) < 1e-6);
  fc.assert(fc.property(
    fc.integer({min: -180_000, max: 180_000}),
    fc.integer({min: -90_000, max: 90_000}),
    fc.integer({min: -7, max: 7}),
    (x, y, turns) => {
      const lon = x / 1000, lat = y / 1000;
      const h = map.height(lon, lat);
      assert.ok(h === -3 || (h >= 1 && h < 9000));
      assert.ok(Math.abs(map.height(lon + turns * 360, lat) - h) < 1e-6);
      assert.equal(map.height(lon, 90), -3);
      assert.equal(map.height(lon, -90), map.height(0, -90));
    },
  ), {numRuns: 1000});
  for (const n of [NaN, Infinity, -Infinity]) {
    assert.equal(map.height(0, n), -3);
    assert.equal(map.height(n, 0), -3);
  }
});

test("a bad coastline reference and incomplete downloads fail before sampling", async () => {
  await assert.rejects(Relief.from(new Response(null, {status: 503})));
  await assert.rejects(Relief.from(new Response(data.subarray(0, 1024))));
  await assert.rejects(Relief.from(new Response(gzipSync("bad map"))), /Invalid/);
  const bad = Buffer.alloc(8 + 360 * 180 * 2 + 4320 * 2160);
  bad.write("VTR1");
  bad.writeUInt16LE(2, 8);
  await assert.rejects(Relief.from(new Response(gzipSync(bad))), /coastline/);
});
