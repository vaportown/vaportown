// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import fc from "fast-check";
import { wcsProvider, wcsTile } from "../../apps/web/src/island/region/lidar-wcs.ts";

const bounds = "544000,6869000,544512,6869512";
const signal = new AbortController().signal;

test("route surveys on both sides of the Great Lakes, the Pacific coast, and the Atlantic", () => {
  for (const [lon, lat] of [[-79.38,43.67],[-123.12,49.29],[-73.56,45.51],[-63.57,44.65],[-123.36,48.43],[-83.03,42.31]])
    assert.equal(wcsProvider(lon!, lat!), "hrdem");
  for (const [lon, lat] of [[-78.88,42.89],[-83.05,42.33],[-122.33,47.6],[-71.06,42.36],[-125.2,48],
    [-122.41,37.77],[2.35,48.86],[-9.14,38.72],[5.85,50.1],[6.76,51.43],[NaN,42],[5,Infinity]])
    assert.equal(wcsProvider(lon!, lat!), undefined);
  assert.equal(wcsProvider(4.89, 52.37), "ahn");
  assert.equal(wcsProvider(6.895, 52.228), "ahn");
  assert.equal(wcsProvider(-3.7, 40.42), "pnoa");
  assert.equal(wcsProvider(2.65, 39.58), "pnoa");
  assert.equal(wcsProvider(-5.609, 36.011), "pnoa");
  assert.equal(wcsProvider(-16.6, 28.27), "pnoa");
});

// Synthetic rasters let us exercise both byte orders, float prediction,
// and missing cells without committing any public survey tiles.
function raster(dutch: boolean, overrun = false) {
  const data = new Uint8Array(1024 + 256 * 256 * 4);
  const view = new DataView(data.buffer);
  const short = (p: number, n: number) => view.setUint16(p, n, dutch);
  const long = (p: number, n: number) => view.setUint32(p, n, dutch);
  short(0, dutch ? 0x4949 : 0x4d4d);
  short(2, 42);
  long(4, 8);
  let size = 0, offset = 256;
  function tag(id: number, values: number[], type = 4) {
    const i = 10 + 12 * size++;
    short(i, id); short(i + 2, type); long(i + 4, values.length);
    if (values.length === 1) {
      if (type === 3) short(i + 8, values[0]!);
      else long(i + 8, values[0]!);
    } else {
      long(i + 8, offset);
      for (const value of values) {
        if (type === 12) view.setFloat64(offset, value, dutch);
        else long(offset, value);
        offset += type === 12 ? 8 : 4;
      }
    }
  }
  tag(256, [256]); tag(257, [256]); tag(258, [32], 3);
  tag(259, [dutch ? 8 : 1]); tag(262, [1]); tag(277, [1]);
  tag(317, [dutch ? 3 : 1]); tag(339, [3]);
  tag(33550, [2, 2, 0], 12); tag(33922, [0, 0, 0, 544000, 6869512, 0], 12);
  let end = 1024;
  if (dutch) {
    const strip = new Uint8Array(8192 + Number(overrun));
    for (let y = 0; y < 8; y++) {
      const row = new DataView(new ArrayBuffer(1024));
      for (let x = 0; x < 256; x++) row.setFloat32(4 * x, x === 0 ? 3.4028234663852886e38 : x - y / 2);
      let previous = 0;
      for (let p = 0; p < 1024; p++) {
        const value = row.getUint8((p % 256) * 4 + Math.floor(p / 256));
        strip[1024 * y + p] = value - previous;
        previous = value;
      }
    }
    const compressed = deflateSync(strip);
    const starts = [];
    for (let i = 0; i < 32; i++) {
      starts.push(end);
      data.set(compressed, end);
      end += compressed.length;
    }
    tag(278, [8]); tag(273, starts); tag(279, starts.map(() => compressed.length));
  } else {
    tag(322, [256]); tag(323, [256]); tag(324, [end]); tag(325, [262144]);
    view.setFloat32(end, -32767);
    view.setFloat32(end + 4, 108.125);
    view.setFloat32(end + 262140, -1.5);
    end += 262144;
  }
  short(8, size);
  return data.slice(0, end);
}

test("restore AHN float planes, Canadian big-endian pixels, and holes", async t => {
  const canada = raster(false), nl = raster(true);
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const query = new URL(url).searchParams;
    if (query.has("identifier")) {
      assert.equal(query.get("boundingbox"), "544001,6869001,544511,6869511,urn:ogc:def:crs:EPSG::3857");
      return new Response(canada);
    }
    assert.equal(query.get("coverage"), "dtm_05m");
    return new Response(nl);
  });
  const ahn = await wcsTile("ahn", bounds, signal);
  assert.ok(Number.isNaN(ahn[0]));
  assert.equal(ahn[256 * 7 + 1], -2.5);
  assert.equal(ahn[65535], 251.5);
  const ca = await wcsTile("hrdem", bounds, signal);
  assert.ok(Number.isNaN(ca[0]));
  assert.equal(ca[1], 108.125);
  assert.equal(ca[2], 0);
  assert.equal(ca[65535], -1.5);
});

test("PNOA preserves decimals and selects the Canary Islands grid", async t => {
  const tile = "ncols 256\nnrows 256\nxllcorner -1847903\nyllcorner 3282678\ncellsize 2\n" +
    "0.000 2447.064 " + "2211.000 ".repeat(65534);
  let body = tile;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(new URL(url).searchParams.get("coverage"), "Elevacion4083_5");
    return new Response(body);
  });
  const get = () => wcsTile("pnoa", "-1847903,3282678,-1847391,3283190", signal);
  const data = await get();
  assert.ok(Number.isNaN(data[0]));
  assert.equal(data[1], Math.fround(2447.064));
  assert.equal(data[65535], 2211);
  for (body of [tile + "1", tile.replace("2447.064", "NaN"), tile.replace("3282678", "3282679")])
    await assert.rejects(get);
});

test("reject invalid bounds, swapped responses, decompression overruns, and arbitrary truncation", async t => {
  const canada = raster(false);
  let bytes = canada;
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response(bytes);
  });
  await assert.rejects(wcsTile("ah", bounds, signal));
  await assert.rejects(wcsTile("ahn", bounds + "&width=1000", signal));
  await assert.rejects(wcsTile("ahn", bounds, AbortSignal.abort()));
  assert.equal(calls, 0);
  await assert.rejects(wcsTile("ahn", bounds, signal));
  await assert.rejects(wcsTile("hrdem", "0,0,512,512", signal));
  bytes = new Uint8Array(320 * 1024 + 1);
  await assert.rejects(wcsTile("hrdem", bounds, signal));
  bytes = raster(true, true);
  await assert.rejects(wcsTile("ahn", bounds, signal));
  await fc.assert(fc.asyncProperty(fc.integer({min: 0, max: canada.length - 1}), async end => {
    bytes = canada.subarray(0, end);
    await assert.rejects(wcsTile("hrdem", bounds, signal));
  }), { numRuns: 16 });
});
