// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Ground } from "../../apps/web/src/island/ground.ts";
import { Orbit } from "../../apps/web/src/island/orbit.ts";
import type { Camera } from "../../apps/web/src/island/render.ts";

const closeup = () => ({ x: 64.5, y: 64 + 2 + 14 / 18, z: 64.5, yaw: 0, pitch: .25, far: 14 });
const trunk = (x: number, y: number, z: number) =>
  Math.floor(x) === 64 && Math.floor(z) === 78 && y >= 64 && y <= 75 ? 3 : 0;
const outside = (field: Ground, cam: Camera) => {
  const { x, y, z, far, yaw, pitch } = cam;
  const a = x + Math.sin(yaw) * Math.cos(pitch) * far, b = z + Math.cos(yaw) * Math.cos(pitch) * far;
  const h = y + Math.sin(pitch) * far;
  assert.ok(h >= field.clearance(a, h, b));
  assert.equal(field.voxel(Math.floor(a), Math.floor(h), Math.floor(b)), 0);
};

test("a stationary eye at minimum zoom distance stays steady beside a trunk", () => {
  // Feeding the corrected tilt back into easing produced a 31 degree jump
  // every 19 frames at 60 Hz on this single column.
  const field = new Ground(1024);
  field.voxel = trunk;
  const want = Object.freeze(closeup());
  for (const fps of [30, 60, 120]) {
    const cam = closeup(), orbit = new Orbit();
    orbit.update(cam, want, field, 1 / fps);
    const first = { ...cam };
    assert.ok(first.pitch > want.pitch && first.pitch < .5);
    assert.equal(first.y, want.y);
    assert.equal(first.far, want.far);
    for (let frame = 0; frame < 2 * fps; frame++) {
      orbit.update(cam, want, field, 1 / fps);
      outside(field, cam);
      assert.deepEqual(cam, first);
    }
  }
});

test("a wall and an overhanging crown clear together, then removal releases the eye gradually", () => {
  const field = new Ground(1024), orbit = new Orbit(), want = closeup(), cam = closeup();
  field.voxel = (_, y) => y >= 64 && y < 100 ? 16 : y === 102 ? 8 : 0;
  orbit.update(cam, want, field, 1 / 60);
  outside(field, cam);
  assert.ok(cam.y + Math.sin(cam.pitch) * cam.far >= 104);
  assert.equal(cam.far, want.far);
  const raised = { ...cam };
  field.voxel = () => 0;
  orbit.update(cam, want, field, 1 / 60);
  assert.ok(cam.pitch < raised.pitch && cam.pitch > want.pitch);
  assert.ok(cam.y < raised.y && cam.y > want.y);
  for (let i = 0; i < 180; i++) orbit.update(cam, want, field, 1 / 60);
  assert.deepEqual(cam, want);
});

test("Home discards the previous correction and free motion retains pan, turn and logarithmic zoom", () => {
  const field = new Ground(1024), orbit = new Orbit(), cam = closeup();
  field.voxel = trunk;
  orbit.update(cam, closeup(), field, .06);
  const home = { x: 200, z: 275, y: 74, far: 215, pitch: .6, yaw: -.5 };
  Object.assign(cam, home);
  orbit.reset();
  orbit.update(cam, home, field, .06);
  assert.deepEqual(cam, home);
  const want = { ...home, x: 240, z: 310, yaw: 1, pitch: 1, far: 14, y: 67 };
  orbit.update(cam, want, field, .02);
  const t = 1 - Math.exp(-.02 * 11);
  for (const k of ["x", "z", "pitch", "yaw"] as const) assert.equal(cam[k], home[k] + (want[k] - home[k]) * t);
  assert.equal(cam.far, home.far * Math.exp(Math.log(want.far / home.far) * t));
  assert.equal(cam.y, home.y + (want.y - home.y) * (1 - Math.exp(-.02 * 4)));
});

test("placing the camera at a new subject discards the last obstacle without waiting for easing", () => {
  const field = new Ground(1024), orbit = new Orbit(), cam = closeup();
  field.voxel = trunk;
  orbit.update(cam, closeup(), field, 1 / 60);
  const subject = { x: 320, z: 251, y: 75, far: 30, yaw: 1.4, pitch: 1.2 };
  Object.assign(cam, subject);
  orbit.update(cam, subject, field, 1 / 60);
  assert.deepEqual(cam, subject);
});

test("panning across buildings, foliage, and open water keeps the eye out of the terrain", () => {
  const field = new Ground(1024);
  field.voxel = (x, y, z) => {
    if (x < 0 || x >= field.side || z < 0 || z >= field.side) return 0;
    return x % 6 === 0 && y < 94 ? 23 : z % 4 === 1 && y >= 70 && y < 76 ? 10 : 0;
  };
  field.surface = (x, z) => ({ ground: 63 + Math.sin(.3 * x), water: 3 + Math.cos(.23 * z), flowX: 0, flowZ: 0, road: 0, sand: 0 });
  const change = fc.record({
    x: fc.integer({ min: 20, max: 160 }), z: fc.integer({ min: 20, max: 160 }),
    pitch: fc.integer({ min: -12, max: 150 }), yaw: fc.integer({ min: -315, max: 315 }),
    far: fc.constantFrom(14, 24, 145, 1536), ms: fc.constantFrom(8, 16, 33, 60),
  });
  fc.assert(fc.property(fc.array(change, { minLength: 5, maxLength: 32 }), moves => {
    const cam = closeup(), orbit = new Orbit();
    for (const { x, z, far, pitch, yaw, ms } of moves) {
      const y = field.orbitLevel(x, z) + Math.min(10, 2 + far / 18);
      orbit.update(cam, { x, y, z, far, pitch: pitch / 100, yaw: yaw / 100 }, field, ms / 1000);
      assert.ok(cam.pitch >= -.12 && cam.pitch < Math.PI / 2);
      outside(field, cam);
    }
  }));
});

test("shallow runoff leaves a grazing camera steady while deep floods raise it", () => {
  const field = new Ground(1024), orbit = new Orbit();
  let water = 0;
  field.surface = () => ({ ground: 64, water, flowX: 0, flowZ: 0, road: 0, sand: 0 });
  const want = { ...closeup(), pitch: -.12 }, cam = { ...want };
  orbit.update(cam, want, field, 1 / 60);
  const dry = { ...cam };
  for (const depth of [.265625, 0, .349, .5, 0]) {
    water = depth;
    orbit.update(cam, want, field, 1 / 60);
    assert.deepEqual(cam, dry);
    outside(field, cam);
  }
  let previous = 64;
  for (let i = 0; i <= 384; i++) {
    water = i / 96;
    const level = field.orbitLevel(64, 64);
    assert.ok(level >= previous && level <= 64 + water);
    assert.ok(level - previous < 2 / 96);
    if (water <= .5) assert.equal(level, 64);
    if (water >= 2) assert.equal(level, 64 + water);
    assert.ok(field.clearance(64, 64, 64) >= 64 + water + .75);
    previous = level;
  }
});
