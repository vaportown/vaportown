// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { boxFloats } from "../../apps/web/src/island/animals.ts";
import { bayOffset, districtOffset, urbanInts, type View } from "../../apps/web/src/island/model.ts";
import { Panels } from "../../apps/web/src/island/sky-parts.ts";
import { pedestrianBoxes, pedestrians, spaceport } from "../../apps/web/src/island/sky-people.ts";
import { launches, rocket, taxi, taxis, trafficBoxes } from "../../apps/web/src/island/sky-traffic.ts";

function service(scale: number, phase: number) {
  const urban = new Int32Array(urbanInts);
  urban.set([528,464,880,600,480,280,200,464,480,736,144,736,200,80,856,856,544,936].map(c => c * scale), districtOffset);
  const peak = [0,106,166,166,166,166,180,214,242][phase]!;
  urban.set([phase, 680 * scale, 70, 640 * scale, peak, 0, 16], bayOffset);
  return { urban, civic: { taxis: 42, fog: false, station: 12, launches: 2 } } as View;
}

test("each new Bay line draws three paid cars and keeps clear of the decks and crossing lines", () => {
  for (const scale of [1,2]) {
    const side = 1024 * scale, original = service(scale, 0);
    for (const [phase, count] of [0,0,0,3,6,9,15,18,21].entries()) {
      const v = service(scale, phase), peak = v.urban![bayOffset + 4]!;
      for (let step = 0; step < 120; step++) {
        const t = step * .5;
        const cars = Array.from({ length: v.civic!.taxis }, (_, i) => taxi(v, side, t, i));
        const local = cars.filter(c => "light" in c);
        assert.equal(local.length, count);
        assert.deepEqual(cars[0], taxi(original, side, t));
        for (const a of local) {
          assert.ok(a.x > 638 * scale && a.x < 747 * scale);
          assert.ok(a.z > 526 * scale && a.z < 755 * scale);
          const outer = phase < 5 && Math.abs(a.z / scale - 640) > 34;
          assert.ok(a.y > (outer ? 111 : peak + 5) && a.y < 264);
          for (const b of cars) {
            if (a !== b && Math.abs(a.y - b.y) < 3) assert.ok(Math.hypot(a.x-b.x, a.z-b.z) > 8);
          }
        }
      }
    }
  }
});

test("fog grounds the shuttles at the launch pier and old journeys retain their original pier", () => {
  const v = service(1, 8), dock = spaceport(1024, false, v);
  assert.deepEqual(dock, {x: 675, z: 820, deck: 67});
  const first = taxi(v, 1024, 3, 1);
  v.civic!.fog = true;
  const parked = taxi(v, 1024, 3);
  assert.equal(parked.z, dock.z - 5);
  assert.deepEqual(parked, taxi(v, 1024, 77, 1));
  v.civic!.fog = false;
  assert.deepEqual(taxi(v, 1024, 3, 1), first);
  assert.equal(rocket(v, 1024, 0).z, dock.z);
  v.urban![bayOffset] = 99;
  assert.ok(!("light" in taxi(v, 1024, 3, 1)));
  v.urban = v.urban!.slice(0, bayOffset);
  assert.deepEqual(spaceport(1024, false, v), {x: 691, z: 644, deck: 67});
  assert.ok(!("light" in taxi(v, 1024, 3, 1)));
});

test("shuttles climb before the gardens open and fit the shared taxi and rocket budget", () => {
  const v = service(1, 4);
  const north = () => taxi(v, 1024, 9.75, 1);
  assert.ok(north().y < 115);
  v.urban![bayOffset + 5] = 16;
  assert.ok(north().y > 174);
  const full = service(1, 8);
  full.civic!.taxis = 96;
  full.launchAge = 120;
  const out = new Float32Array(trafficBoxes * boxFloats), panels = new Panels(out);
  taxis(panels, full, 1024, 2, [680, 220, 640]);
  launches(panels, full, 1024, 0);
  assert.ok(panels.count <= trafficBoxes);
  assert.ok(out.every(Number.isFinite));
});

test("Bay walkers follow the open decks, disappear over gaps or under obstructions, and respect the crowd limit", () => {
  for (const scale of [1,2]) {
    const v = service(scale, 2);
    v.stat = new Int32Array(32);
    Object.assign(v.civic!, {population: 9000, districts: [], person: {district: 0, pose: "walk"}});
    const out = new Float32Array(pedestrianBoxes * boxFloats);
    const draw = (phase: number, t: number, deck: number, ceiling = 0) => {
      v.urban![bayOffset] = phase;
      const p = new Panels(out);
      pedestrians(p, v, {
        side: 1024 * scale,
        surface: () => ({ground: 50, water: 14, road: 0, flowX: 0, flowZ: 0, sand: 0}),
        voxel: (_, y) => y === 69 ? deck : y === ceiling ? 22 : 0,
      }, [680 * scale, 150, 640 * scale], t);
      assert.ok(p.count <= pedestrianBoxes);
      return out.slice(0, p.count * boxFloats);
    };
    assert.equal(draw(2, 0, 19).length, 0);
    const first = draw(3, 0, 19);
    assert.ok(first.length);
    assert.notDeepEqual(draw(3, 1, 19), first);
    assert.equal(draw(3, 0, 0).length, 0);
    assert.equal(draw(3, 0, 19, 72).length, 0);
    assert.deepEqual(draw(3, 0, 19), first);
    assert.equal(draw(4, 0, 19).length, first.length * 2);
  }
});
