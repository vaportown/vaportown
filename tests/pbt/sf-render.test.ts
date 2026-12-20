// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { boxFloats } from "../../apps/web/src/island/animals.ts";
import { Civic } from "../../apps/web/src/island/civic.ts";
import { dawn } from "../../apps/web/src/island/journal.ts";
import { districtOffset, Stat, urbanInts, type V3, type View } from "../../apps/web/src/island/model.ts";
import { SkyLife, skyBoxes, skyTarget } from "../../apps/web/src/island/sky-life.ts";
import { resident } from "../../apps/web/src/island/sky-people.ts";
import { rocket, taxi } from "../../apps/web/src/island/sky-traffic.ts";

function city(side: number) {
  const urban = new Int32Array(urbanInts), stat = new Int32Array(32);
  urban.set([528,464,880,600,480,280,200,464,480,736,144,736,200,80,856,856,544,936].map(c => c * side / 1024), districtOffset);
  stat[Stat.tick] = stat[Stat.time] = dawn;
  const civic = new Civic(1).report();
  const v: View = {
    t: "view", stat, urban, civic, generation: 0, buffer: new ArrayBuffer(0), blocks: 0, tiles: 0,
    parts: 0, beasts: 0, roof: 0, edits: 0, event: new Int32Array(0), survey: new Int32Array(0),
    aim: null, level: 0, under: 0, left: false, cost: 0,
  };
  const field = {
    side, voxel: () => 0,
    surface: () => ({ground: 71, water: 0, flowX: 0, flowZ: 0, road: 7, sand: 0}),
  };
  return { v, field, civic };
}

test("all four tracked subjects use physical time and match the same replay after a camera cut", () => {
  const life = new SkyLife(), {v, field} = city(1024);
  const out = new Float32Array(skyBoxes * boxFloats);
  const draw = (eye: V3, ahead = 0, glider?: V3) => {
    const n = life.draw(v, ahead, out, eye, field, glider);
    return out.slice(0, n * boxFloats);
  };
  for (const subject of ["lina", "colony", "launch", "taxi"] as const) {
    const {x,y,z} = skyTarget(subject, v, field), eye: V3 = [x,y,z];
    const first = draw(eye);
    assert.ok(first.length);
    draw([0, 280, 0], .5);
    v.tempo = 16;
    v.elapsed = 72000;
    assert.deepEqual(draw(eye), first);
    assert.notDeepEqual(draw(eye, .5), first);
    if (subject === "colony") {
      assert.notDeepEqual(draw(eye, 0, eye), first);
    } else {
      let distance = Infinity;
      for (let i = 0; i < first.length; i += boxFloats)
        distance = Math.min(distance, Math.hypot(first[i]!-x, first[i+1]!-y, first[i+2]!-z));
      assert.ok(distance < 1.2, subject);
    }
  }
  const noCity = {...v};
  delete noCity.civic;
  assert.equal(life.draw(noCity, 0, out, [550, 130, 500], field), 0);
});

test("a flood or a wall closes the sidewalk, and a grounded taxi stays parked", () => {
  const {v, field, civic} = city(1024);
  const lina = resident(v, field, 0);
  assert.equal(lina.safe, true);
  assert.equal(resident(v, {...field, surface: () => ({...field.surface(), water: 1})}, 0).safe, false);
  const next = resident(v, {...field, voxel: x => Math.abs(lina.x - x) < 3 ? 18 : 0}, 0);
  assert.ok(next.safe && Math.abs(lina.x - next.x) >= 3);
  const flight = taxi(v, field.side, 0);
  assert.notDeepEqual(taxi(v, field.side, 2), flight);
  civic.taxis = 0;
  assert.deepEqual(taxi(v, field.side, 2), taxi(v, field.side, 0));
});

test("each founder has a separate camera on its own colony and a missing colony falls back to the waterfront", () => {
  const {v, field, civic} = city(2048), life = new SkyLife();
  const out = new Float32Array(skyBoxes * boxFloats);
  const centers = new Set<string>();
  for (let i = 0; i < civic.colonies; i++) {
    const { x, y, z } = skyTarget("colony", v, field, .5, i);
    centers.add([x, y, z].join(","));
    const n = life.draw(v, .5, out, [x,y,z], field);
    let lights = 0;
    for (let k = 0; k < n*boxFloats; k += boxFloats) {
      if (out[k+11] === 24 && Math.hypot(out[k]!-x, out[k+1]!-y, out[k+2]!-z) < 32) lights++;
    }
    assert.ok(lights >= civic.flocks![i]!.members!);
  }
  assert.equal(centers.size, civic.colonies);
  assert.deepEqual(skyTarget("colony", v, field, 0, -1), skyTarget("colony", v, field));
});

test("launch follows liftoff to the high deck, then returns the camera to the pier", () => {
  const {v, field} = city(1024);
  const before = skyTarget("launch", v, field);
  for (const [age, lo, hi] of [[0,80,81],[210,225,300],[420,430,460],[800,80,81]] as const) {
    v.launchAge = age;
    const target = skyTarget("launch", v, field);
    assert.ok(target.y >= lo && target.y <= hi);
  }
  assert.deepEqual(skyTarget("launch", v, field), before);
});

test("Rush completes ascent and returns the camera before the next launch, even across tempo changes", () => {
  const {v, civic, field} = city(1024);
  civic.launchTick = 1800;
  v.elapsed = civic.launchTick;
  v.launchAge = 0;
  v.tempo = 16;
  let age = 0, docked = false;
  for (let step = 0; v.elapsed < 3600; step++) {
    if (step === 20) v.tempo = 1;
    if (step === 23) v.tempo = 4;
    if (step === 27) v.tempo = 16;
    const flight = rocket(v, field.side, .5);
    assert.ok(flight.age >= age);
    if (flight.y > 446) docked = true;
    age = flight.age;
    v.elapsed += v.tempo;
    v.launchAge++;
  }
  assert.ok(docked);
  const pier = skyTarget("launch", v, field);
  assert.ok(pier.y < 81);
  civic.launchTick = 3600;
  v.launchAge = 0;
  assert.ok(skyTarget("launch", v, field).y < 81);
});

test("all taxi corridors fit both coasts and the busiest city fits a single instance buffer", () => {
  const life = new SkyLife(), out = new Float32Array(skyBoxes * boxFloats);
  for (const side of [1024, 2048]) {
    const {v, field, civic} = city(side);
    Object.assign(civic, { colonies: 20, drones: 2048, taxis: 96, launches: 1, station: 60, freight: 9 });
    delete civic.flocks;
    fc.assert(fc.property(fc.nat(2 ** 31 - 1 - dawn), fc.nat(720), (tick, age) => {
      v.stat[Stat.tick] = dawn + tick;
      v.launchAge = age;
      for (let i = 0; i < civic.taxis; i++) {
        const {x, z} = taxi(v, side, tick/30, i);
        assert.ok(x > 0 && z > 0 && x < side && z < side);
      }
      const {x,y,z} = skyTarget("colony", v, field);
      const n = life.draw(v, .25, out, [x,y,z], field);
      assert.ok(n > 0 && n <= skyBoxes);
      assert.ok(out.subarray(0, n * boxFloats).every(Number.isFinite));
      for (let i = 0; i < n * boxFloats; i += boxFloats) {
        assert.ok(out[i+4]! > 0 && out[i+5]! > 0 && out[i+6]! > 0);
      }
    }), {numRuns: 20});
  }
});
