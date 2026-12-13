// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import fc from 'fast-check';
import {bakeHall} from '../../apps/web/music/open/irradiance.mjs';

const {data, width, height, nx, ny, nz} = bakeHall();
const direct = bakeHall(0).data;

function sample(x: number, y: number, z: number, field = data) {
  const i = 4 * (x + width * (y + ny * z));
  return field.subarray(i, i + 4);
}

test('the packed probe is repeatable, leaves headroom, and fits in 16 KiB', () => {
  assert.equal(width, nx);
  assert.equal(height, ny * nz);
  assert.ok(data instanceof Uint8Array);
  assert.equal(data.length, 4 * width * height);
  assert.ok(data.byteLength <= 16 * 1024);
  assert.ok(Math.max(...data) < 255);
  assert.deepEqual(data, bakeHall().data);
});

test('mirroring a probe swaps the two window responses at any light intensity', () => {
  const index = (n: number) => fc.integer({min: 0, max: n - 1});
  const intensity = index(256);
  fc.assert(fc.property(index(nx), index(ny), index(nz), intensity, intensity, intensity, intensity,
    (x, y, z, a, b, c, d) => {
      const [left, right, sun, keys] = sample(x, y, z);
      const [l, r, s, k] = sample(nx - 1 - x, y, z);
      assert.equal(left * a + right * b + sun * c + keys * d, l * b + r * a + s * c + k * d);
    }));
});

test('the portal subtends the solid angle of a 1 by .7 rectangle along its axis', () => {
  const x = (nx - 1) / 2, y = (ny - 1) / 2;
  const peak = sample(x, y, nz - 1, direct)[2];
  assert.ok(peak > 190);
  for (let z = 0; z < nz - 1; z++) {
    const distance = 6 * (1 - z / (nz - 1));
    const diagonal = Math.hypot(.5, .35, distance);
    const angle = 4 * Math.atan(.5 * .35 / (diagonal * distance));
    assert.equal(sample(x, y, z, direct)[2], Math.round(peak * angle / (2 * Math.PI)));
  }
});

test('ribs break up the windows, and reflected keyboard light reaches the floor beside the keys', () => {
  const [left, right] = sample(0, 6, 2);
  assert.ok(left > 5 * right);
  assert.ok(left > 1.5 * sample(0, 6, 4)[0]);
  assert.ok(sample(4, 0, 1)[3] > 4 * sample(4, 4, 1)[3]);
  assert.equal(sample(0, 0, 1, direct)[3], 0);
  assert.ok(sample(0, 0, 1)[3] > 0);
});

test('each diffuse bounce adds less energy than its predecessor in all four channels', () => {
  let prior = direct, energy = [Infinity, Infinity, Infinity, Infinity];
  for (const field of [bakeHall(1).data, bakeHall(2).data, bakeHall(3).data, data]) {
    const gain = [0, 0, 0, 0];
    for (let i = 0; i < field.length; i++) {
      assert.ok(field[i] >= prior[i]);
      gain[i % 4] += field[i] - prior[i];
    }
    assert.ok(gain.every((value, channel) => value > 0 && value < energy[channel]));
    prior = field;
    energy = gain;
  }
});
