// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { boxFloats } from "../../apps/web/src/island/animals.ts";
import { Fleet, type Controls, type Ride, type Terrain } from "../../apps/web/src/island/rides.ts";

const travel = Int32Array.of(200, 300, 0, 200, 400, 0);
const start = { throttle: 1, steer: 0, brake: false };
const coast = { ...start, throttle: 0 };
const brake = { ...coast, brake: true };
const field: Terrain = {
  side: 2048,
  surface: (_x, z) => ({ ground: z < 360 ? 64 : 50, water: z < 360 ? 0 : 14, flowX: 0, flowZ: 0, road: 1, sand: 0 }),
  voxel: () => 0,
};
const mount = (kind: Ride, options: Partial<Terrain> = {}) => {
  const f = new Fleet({ ...field, ...options }, travel);
  assert.ok(f.mount(kind));
  return f;
};
const play = (f: Fleet, input: Controls, seconds: number, rate = 60, wind = 0) => {
  for (let i = 0; i < seconds*rate; i++) f.update(1/rate, input, 0, wind);
};

test("fixed contact steps agree across render rates and a save in motion", () => {
  for (const ride of ["truck", "skiff", "glider"] as const) {
    const a = mount(ride), b = mount(ride);
    play(a, start, 2, 30);
    play(b, start, 2, 120);
    assert.deepEqual(a.position(ride), b.position(ride));
    a.update(.013, start);
    const fromSave = new Fleet(field, travel);
    assert.ok(fromSave.restore(JSON.parse(JSON.stringify(a.snapshot()))));
    for (const f of [a, fromSave]) play(f, { ...start, steer: .5 }, 1);
    assert.deepEqual(fromSave.snapshot(), a.snapshot());
  }
});

test("loose and inundated surfaces cost traction, and braking parks the truck", () => {
  const dry = mount("truck");
  const sand = mount("truck", { surface: (x, z) => ({ ...field.surface(x, z), sand: 1, road: 0 }) });
  const wet = mount("truck", { surface: (x, z) => ({ ...field.surface(x, z), sand: 1, road: 0, water: .5 }) });
  for (const f of [dry, sand, wet]) play(f, start, 2);
  assert.ok(dry.speed > sand.speed && sand.speed > wet.speed);
  play(dry, brake, 2);
  const parked = dry.position("truck");
  play(dry, coast, 2);
  assert.deepEqual(dry.position("truck"), parked);
  assert.equal(dry.exit()?.[1], 64);
  assert.equal(dry.mounted, null);
});

test("more steering never widens the truck's turn at a fixed speed and grip", () => {
  const f = mount("truck");
  const yaw = (speed: number, steer: number, lift = 0) => {
    // Start with the steering rack in position. Compare one contact step
    // before drag or wheel slip changes the speed.
    const fresh = mount("truck").snapshot();
    Object.assign(fresh.truck, { speed, steer, y: fresh.truck.y + lift });
    assert.ok(f.restore(fresh));
    f.update(1/120, { ...coast, steer });
    return f.snapshot().truck.yaw * 120;
  };
  for (const speed of [3, 14, 30]) {
    let last = 0;
    for (const steer of [.1, .25, .5, .75, 1]) {
      const turn = yaw(speed, steer);
      assert.ok(turn > 0 && turn >= last);
      assert.equal(yaw(speed, -steer), -turn);
      last = turn;
    }
    assert.ok(last <= 1.22 && speed * last <= 28 * 1.12 + 1e-6);
  }
  assert.ok(yaw(3, 1) > .35);
  assert.equal(yaw(-3, 1), -yaw(3, 1));
  assert.equal(yaw(0, 1), 0);
  assert.equal(yaw(30, 1, 3), 0);
});

test("opposing the throttle brakes progressively before reversing the pickup or skiff", () => {
  for (const kind of ["truck", "skiff"] as const) {
    const f = mount(kind);
    play(f, start, 4);
    const moving = f.snapshot();
    const speed = (throttle: number) => {
      assert.ok(f.restore(moving));
      play(f, { ...coast, throttle }, .5);
      const saved = f.snapshot();
      assert.ok(f.restore(saved));
      return f.speed;
    };
    const speeds = [0, -.1, -.5, -1].map(speed);
    assert.ok(speeds.every((v, i) => v > 0 && (!i || v < speeds[i - 1]!)));
    play(f, { ...coast, throttle: -.5 }, 2);
    assert.ok(f.speed < 0);
    play(f, brake, 2);
    assert.ok(Math.abs(f.speed) < .01);
  }
});

test("light stick input leaves the glider parked and allows fine control once airborne", () => {
  const f = mount("glider"), parked = f.position("glider");
  play(f, { ...coast, throttle: .2, steer: .5 }, 1);
  assert.deepEqual(f.position("glider"), parked);
  play(f, start, 2);
  assert.ok(f.altitude > 10);
  const flying = f.snapshot();
  play(f, { ...coast, throttle: .2 }, .5);
  const powered = f.speed;
  assert.ok(f.restore(flying));
  play(f, coast, .5);
  assert.ok(powered > f.speed);
});

test("the skiff drifts relative to current, grounds in shoals, and cannot dismount offshore", () => {
  let tide = 14;
  const f = mount("skiff", { surface: (x,z) => z < 360 ? field.surface(x,z) : { ...field.surface(x,z), flowZ: 1.5, water: tide } });
  play(f, coast, 2);
  assert.ok(f.position("skiff")[2] > 402);
  assert.equal(f.exit(), null);
  assert.equal(f.mounted, "skiff");
  tide = .12;
  play(f, coast, 4);
  assert.ok(f.blocked);
  assert.ok(Math.abs(f.position("skiff")[1] - 50.68) < .03);
  assert.equal(f.exit()?.[1], 50);
});

test("the wing launches, banks, drifts across wind, and trades height for range without power", () => {
  const f = mount("glider");
  play(f, start, 5, 60, 18);
  assert.ok(f.altitude > 35 && f.position("glider")[2] > 303);
  assert.equal(f.exit(), null);
  const height = f.altitude;
  play(f, { ...coast, steer: 1 }, .5);
  assert.ok(f.snapshot().glider.bank > .3);
  play(f, coast, 3);
  assert.ok(f.altitude < height && f.altitude > 1);
  play(f, brake, 9);
  assert.ok(f.altitude < .1 && f.speed < .01);
});

test("arbitrary controls, aspect ratios and saves keep the camera, chassis and instances finite", () => {
  const axis = fc.double({ min: -1, max: 1, noNaN: true });
  const out = new Float32Array(2_000 * boxFloats);
  fc.assert(fc.property(fc.constantFrom("truck", "skiff", "glider"), axis, axis, axis, fc.jsonValue(),
    (kind, throttle, steer, lift, save) => {
      const f = mount(kind as Ride);
      const before = f.snapshot();
      assert.equal(f.restore(save), false);
      assert.deepEqual(f.snapshot(), before);
      f.update(.17, { throttle, steer, lift, brake: false });
      const cam = f.camera(1.2 + .8 * steer);
      assert.ok(cam && cam.far > 0 && Object.values(cam).every(Number.isFinite));
      const n = f.boxes(out, [cam.x, cam.y, cam.z]);
      assert.ok(n > 100 && n < 2_000 && out.subarray(0, n * boxFloats).every(Number.isFinite));
      for (let i = 0; i < n; i++) {
        assert.ok(out[i*boxFloats+11]! > 2);
        for (let k = 4; k < 7; k++) assert.ok(out[i*boxFloats+k]! > 0);
      }
    }), { numRuns: 30 });
});
