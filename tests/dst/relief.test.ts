// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Relief } from "../../apps/web/src/island/region/relief.ts";

const data = readFileSync(new URL("../../apps/web/public/world-data/relief-v1.bin", import.meta.url));
const signal = new AbortController().signal;
const lon = (x: number) => (x / 16 - .5) * 360;
const lat = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - y / 8))) * 180 / Math.PI;
function tile(metres: number) {
  const pixels = new Uint8ClampedArray(256 * 256 * 4);
  const m = metres + 32768;
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = m >> 8;
    pixels[i + 1] = m & 255;
    pixels[i + 2] = (m % 1) * 256;
    pixels[i + 3] = 255;
  }
  return pixels;
}

test("tile seams match at the date line and as detail arrives over a coarser tile", async () => {
  const map = await Relief.from(new Response(data), async (zoom, x) =>
    tile(zoom === 3 ? 130 : x % 2 ? 480.5 : 300.25));
  const h = (x: number) => map.height(lon(x), lat(7.5));
  await map.load(3, 3, 3, signal);
  await map.load(4, 6, 7, signal);
  assert.equal(h(6.5), 300.25);
  assert.equal(h(7), 130);
  assert.ok(Math.abs(h(7 - 1e-7) - h(7)) < .0001);
  await map.load(4, 7, 7, signal);
  assert.equal(h(7), 390.375);
  assert.equal(h(7.5), 480.5);
  await map.load(4, -1, 7, signal);
  await map.load(4, 0, 7, signal);
  assert.ok(map.has(4, 15, 7));
  assert.equal(h(16), 390.375);
  assert.equal(h(0), h(16));
  assert.ok(Math.abs(h(16 - 1e-8) - h(1e-8)) < .001);
  await map.load(12, 1295, 1834, signal);
  assert.equal(map.height(-66.1167, 18.46543), 480.5);
});

test("an aborted request cannot replace a retry and the tile cache stays bounded", async () => {
  const pixels = tile(99);
  const interrupted = Promise.withResolvers<Uint8ClampedArray<ArrayBuffer>>();
  let requests = 0;
  const map = await Relief.from(new Response(data), async () => {
    requests++;
    if (requests === 1) return interrupted.promise;
    if (requests === 2) return pixels.subarray(0, 100);
    if (requests === 3) return new Uint8ClampedArray(pixels.length);
    return pixels;
  });
  for (const [z, x, y] of [[-1, 0, 0], [1, NaN, 0], [1, 0, 2], [16, 0, 0]] as const) {
    await assert.rejects(map.load(z, x, y, signal), /coordinates/);
  }
  assert.equal(requests, 0);
  const controller = new AbortController();
  const first = map.load(4, 6, 7, controller.signal);
  controller.abort();
  await assert.rejects(map.load(4, 6, 7, signal), /Incomplete/);
  await assert.rejects(map.load(4, 6, 7, signal), /Invalid/);
  assert.equal(map.has(4, 6, 7), false);
  await map.load(4, 6, 7, signal);
  interrupted.resolve(tile(500));
  await assert.rejects(first, {name: "AbortError"});
  assert.equal(map.height(lon(6.5), lat(7.5)), 99);
  await map.load(4, 6, 7, signal);
  assert.equal(requests, 4);
  for (let i = 0; i < 48; i++) await map.load(12, i, 0, signal);
  assert.equal(map.has(4, 6, 7), false);
  assert.equal(map.height(lon(6.5), lat(7.5)), map.coarse(lon(6.5), lat(7.5)));
});
