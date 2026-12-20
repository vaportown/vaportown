// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { cityView, districtAt, districtCenter, skylines, workHeight } from "../../apps/web/src/island/atlas.ts";
import { dawn, readJourney, saveKey, undo } from "../../apps/web/src/island/journal.ts";
import { cities, cityId, districtOffset, urbanInts } from "../../apps/web/src/island/model.ts";

test("a shared city link and its save cannot silently turn into another city or island", () => {
  assert.equal(skylines.length, cities.length);
  for (const invalid of ["", "1", "Shanghai", "new york", "new-york/", "constructor"]) {
    assert.equal(cityId("?city=" + invalid), 0);
  }
  fc.assert(fc.property(fc.integer({ min: 1, max: 2 ** 31 - 1 }), fc.constantFrom(10, 11), (seed, shift) => {
    const island = saveKey(seed, shift);
    assert.equal(island, `vapor.island.1.${shift}.${seed}`);
    const keys = new Set([island]);
    const trip = { version: 1, seed, shift, tick: dawn, edits: [[dawn, 2, 10, 70, 10, 5, 1]], drainage: 0, vehicles: null };
    for (const [i, [, slug]] of cities.entries()) {
      const city = cityId(`?seed=${seed}&city=${slug}`);
      assert.equal(city, i + 1);
      keys.add(saveKey(seed, shift, city));
      const raw = JSON.stringify({ ...trip, city });
      const j = readJourney(raw, seed, shift, city);
      assert.ok(j);
      assert.equal(undo(j).city, city);
      assert.equal(readJourney(raw, seed, shift), null);
      assert.equal(readJourney(raw, seed, shift, city % cities.length + 1), null);
      assert.equal(readJourney(JSON.stringify(trip), seed, shift, city), null);
    }
    assert.equal(keys.size, cities.length + 1);
  }));
});

test("the atlas reads all nine district centers from the survey at both scales", () => {
  for (const side of [1024, 2048]) for (const [i, { districts }] of skylines.entries()) {
    const urban = new Int32Array(urbanInts);
    assert.equal(districts.length, 9);
    for (let j = 0; j < districts.length; j++) {
      urban.set([(1 + j % 3) * side / 4, (1 + Math.floor(j / 3)) * side / 4], districtOffset + 2 * j);
    }
    const home = cityView({ side, voxel: () => 0, orbitLevel: () => 68 }, i + 1, urban, .5, "home");
    assert.equal(home.x, side / 4);
    assert.equal(home.z, side / 4);
    for (const [j, name] of districts.entries()) {
      const { x, z } = districtCenter(urban, j);
      assert.equal(districtAt(i + 1, side, urban, x + 12, z - 8), name);
    }
    assert.equal(districtAt(i + 1, side, urban, 0, 0), "");
  }
});

test("landmark jumps frame both roof and foundation, and construction jumps center the active floor", () => {
  fc.assert(fc.property(
    fc.constantFrom(1024, 2048), fc.constantFrom(320 / 568, 390 / 844, 1120 / 660),
    fc.integer({ min: 1, max: cities.length }), fc.integer({ min: 0, max: 2 }), fc.integer({ min: 8, max: 168 }),
    (side, aspect, city, i, height) => {
      const urban = new Int32Array(urbanInts), top = 70 + height;
      const field = { side, voxel: (x: number, y: number, z: number) => x === side/2 && y === top-1 && z === side/4 ? 28 : 0, orbitLevel: () => 70 };
      urban.set([150, 220], 8);
      urban[19] = top;
      urban.set([side / 2, side / 4], 10 + i * 2);
      urban[16 + i] = top;
      const tan = Math.tan((aspect < 1 ? 30 : 23) * Math.PI / 180);
      for (const stop of [i, "site"] as const) {
        const { x, y, z, far, pitch } = cityView(field, city, urban, aspect, stop);
        const offset = (level: number) => (level - y) * Math.cos(pitch) / ((far - (level - y) * Math.sin(pitch)) * tan);
        if (stop === "site") {
          assert.deepEqual([x, z], [150.5, 220.5]);
          assert.ok(Math.abs(offset(top)) < .3);
        } else {
          assert.deepEqual([x, z], [side / 2 + .5, side / 4 + .5]);
          assert.ok(offset(top) < (aspect < 1 ? .46 : .8));
          assert.ok(offset(70) > (aspect < 1 ? -.55 : -.8));
        }
      }
    },
  ));
});

test("a landmark jump follows the surviving masonry after demolition", () => {
  const urban = new Int32Array(urbanInts);
  urban.set([512, 512], 10);
  urban[16] = 220;
  const field = { side: 1024, orbitLevel: () => 70, voxel: (_: number, y: number) => y === 84 ? 31 : 0 };
  const view = cityView(field, 1, urban, 1.6, 0);
  assert.ok(view.y > 70 && view.y < 85);
});

test("a tower between the waterfront and the worksite changes the approach", () => {
  const urban = new Int32Array(urbanInts);
  urban.set([512, 512], 8);
  urban[19] = 80;
  const field = { side: 1024, orbitLevel: () => 68, voxel: () => 0 };
  const free = cityView(field, 1, urban, 1.6, "site");
  const blocked = cityView({ ...field, voxel: x => x < 498 ? 17 : 0 }, 1, urban, 1.6, "site");
  assert.notEqual(free.yaw, blocked.yaw);
  assert.ok(blocked.x + Math.sin(blocked.yaw) * Math.cos(blocked.pitch) * blocked.far >= 498);
});

test("the chosen worksite rises and falls through a change of crew, then stays in place", () => {
  const urban = new Int32Array(urbanInts);
  const focus = { x: 242.5, y: 76, z: 148.5 };
  urban[1] = 2;
  urban.set([242, 142, 149, 0, 242, 190, 148, 4], 20);
  focus.y = workHeight(urban, focus);
  assert.equal(focus.y, 196);
  urban.set([242, 184, 148, -4, 238, 202, 148, 3], 20);
  focus.y = workHeight(urban, focus);
  assert.equal(focus.y, 190);
  urban[1] = 1;
  urban.set([238, 208, 148, 3, 242, 178, 148, -3], 20);
  assert.equal(workHeight(urban, focus), 190);
});
