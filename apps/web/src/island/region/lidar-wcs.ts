// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { bounded } from "./relief";

// National Web Coverage Services return bare ground in metres. The bounds
// only route requests. Water and holes in each survey need the base terrain.
const edge = 256, count = edge * edge;
const ahn = "https://service.pdok.nl/rws/ahn/wcs/v1_0";
const pnoa = "https://servicios.idee.es/wcs-inspire/mdt";
const hrdem = "https://datacube.services.geo.ca/wrapper/ogc/elevation-hrdem-mosaic";

// Coarse outlines keep most requests on the correct side of each border.
type Outline = [number, number][];
const canada: Outline = [[-141,69],[-141,60],[-135,59],[-130,55],[-133,54],[-129,49],
  [-125,48.5],[-123.35,48.28],[-123.12,48.81],[-123.3,49],[-95,49],[-89.5,48],[-84.6,46.5],
  [-82.5,45.3],[-82.4,43],[-82.94,42.35],[-83.04,42.32],[-83.12,42.26],[-83.1,41.81],[-79.13,42.84],[-78.92,42.9],[-79.06,43.1],
  [-79.05,43.5],[-76.8,43.65],[-74.7,45],[-71.5,45],[-70,46],[-69.05,47.38],
  [-67.8,47.2],[-67.8,45.6],[-67,44.8],[-66,43.3],[-64,43.5],[-52,46.4],
  [-52,53],[-63,61],[-62,69],[-61,83.2],[-115,83.2]];

const netherlands: Outline = [[3.3,51.35],[3.8,51.18],[4.28,51.36],[5.1,51.31],
  [5.76,51.18],[5.62,50.78],[6.03,50.75],[6.12,50.92],[5.96,51.05],[6.24,51.36],
  [6.05,51.86],[6.81,51.94],[7.03,52.24],[6.7,52.46],[7.23,52.89],[7.21,53.56],
  [5.17,53.58],[4.37,53.16],[3.3,51.73]];
const spain: Outline = [[-9.32,43.78],[-9.32,41.82],[-8.16,42.14],[-7.09,41.95],[-6.16,41.58],
  [-6.86,41.03],[-7.07,39.64],[-7.53,39.65],[-7.01,38.92],[-7.55,37.18],[-6.02,35.97],[-5.36,35.97],
  [-2.51,36.5],[4.36,39.6],[4.36,42.41],[1.68,42.55],[.5,42.87],[-1.97,43.41],[-4,43.78]];

function contains(outline: Outline, lon: number, lat: number) {
  let inside = false;
  let [x, y] = outline[outline.length - 1]!;
  for (const [u, v] of outline) {
    if ((y > lat) !== (v > lat) && lon < x + (u - x) * (lat - y) / (v - y)) inside = !inside;
    x = u; y = v;
  }
  return inside;
}

export function wcsProvider(lon: number, lat: number): string | undefined {
  if (lon >= 3.3 && lon <= 7.23 && lat >= 50.74 && lat <= 53.58 && contains(netherlands, lon, lat)) return "ahn";
  if (lon >= -18.2 && lon <= -13.3 && lat >= 27.55 && lat <= 29.45) return "pnoa";
  if (lat >= 35.97 && lat <= 43.82 && lon >= -9.32 && lon <= 4.36 && contains(spain, lon, lat)) return "pnoa";
  if (lat >= 41.8 && lat <= 83.2 && lon >= -141 && lon <= -52 && contains(canada, lon, lat)) return "hrdem";
}

function check(ok: boolean): asserts ok {
  if (!ok) throw new Error("Invalid elevation coverage");
}

// PNOA's ASCII grid preserves the fractional elevations that its int16
// GeoTIFF rounds away. The WCS pads uncovered areas with zero.
function ascii(bytes: Uint8Array, west: number, south: number, step: number) {
  const fields = new TextDecoder().decode(bytes).trim().split(/\s+/, count + 11);
  check(fields.length === count + 10 && fields[0] === "ncols" && Number(fields[1]) === edge &&
    fields[2] === "nrows" && Number(fields[3]) === edge && fields[4] === "xllcorner" &&
    fields[6] === "yllcorner" && fields[8] === "cellsize" &&
    Math.abs(Number(fields[5]) - west) < .01 && Math.abs(Number(fields[7]) - south) < .01 &&
    Math.abs(Number(fields[9]) - step) < .0001);
  const heights = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const field = fields[i + 10]!;
    check(/^-?\d+(\.\d+)?$/.test(field));
    const value = Number(field);
    check(value >= -100 && value <= 4000);
    heights[i] = value || NaN;
  }
  return heights;
}

// Accept only the two observed float32 GeoTIFF layouts. The Dutch service
// uses 8-row Deflate strips. Canada sends one uncompressed 256 px tile.
async function tiff(bytes: Uint8Array<ArrayBuffer>, dutch: boolean,
  west: number, north: number, step: number, signal: AbortSignal) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = (offset: number) => view.getUint16(offset, dutch);
  const long = (offset: number) => view.getUint32(offset, dutch);
  check(word(0) === (dutch ? 0x4949 : 0x4d4d) && word(2) === 42);
  const directory = long(4), entries = word(directory);
  check(entries <= 64 && long(directory + 2 + entries * 12) === 0);
  const tags = new Map<number, number>();
  for (let i = 0; i < entries; i++) {
    const at = directory + 2 + 12 * i;
    check(!tags.has(word(at)));
    tags.set(word(at), at);
  }
  function tag(id: number, length = 1, index = 0, double = false) {
    const at = tags.get(id);
    check(at !== undefined && long(at + 4) === length);
    const type = word(at + 2);
    check(double ? type === 12 : type === 3 || type === 4);
    const size = double ? 8 : type === 3 ? 2 : 4;
    const start = size * length <= 4 ? at + 8 : long(at + 8);
    const pos = start + size * index;
    return double ? view.getFloat64(pos, dutch) : size === 2 ? word(pos) : long(pos);
  }
  check(tag(256) === edge && tag(257) === edge && tag(258) === 32 && tag(277) === 1 &&
    tag(339) === 3 && tag(262) === 1 && Math.abs(tag(33550, 3, 0, true) - step) < .0001 &&
    Math.abs(tag(33550, 3, 1, true) - step) < .0001 &&
    Math.abs(tag(33922, 6, 3, true) - west) < .01 &&
    Math.abs(tag(33922, 6, 4, true) - north) < .01);
  const heights = new Float32Array(count);
  if (dutch) {
    check(tag(259) === 8 && tag(317) === 3 && tag(278) === 8);
    const scratch = new DataView(new ArrayBuffer(4));
    for (let strip = 0; strip < 32; strip++) {
      signal.throwIfAborted();
      const start = tag(273, 32, strip), length = tag(279, 32, strip);
      check(length <= 9216 && start + length <= bytes.length);
      const compressed = new Blob([bytes.subarray(start, start + length)]).stream();
      const data = await bounded(compressed.pipeThrough(new DecompressionStream("deflate")), 8192);
      check(data.length === 8192);
      // Predictor 3 takes byte differences across each entire shuffled row.
      // Restore those first, then assemble the four most-significant-first planes.
      for (let row = 0; row < 8; row++) {
        const offset = row * edge * 4;
        for (let p = offset + 1; p < offset + edge * 4; p++) data[p] = data[p]! + data[p - 1]!;
        for (let x = 0; x < edge; x++) {
          for (let b = 0; b < 4; b++) scratch.setUint8(b, data[offset + x + b * edge]!);
          heights[(strip * 8 + row) * edge + x] = scratch.getFloat32(0);
        }
      }
    }
  } else {
    check(tag(259) === 1 && tag(317) === 1 && tag(322) === edge && tag(323) === edge &&
      tag(325) === count * 4);
    const start = tag(324);
    for (let i = 0; i < count; i++) heights[i] = view.getFloat32(start + i * 4);
  }
  for (let i = 0; i < count; i++) {
    const h = heights[i]!;
    if (h === (dutch ? 3.4028234663852886e38 : -32767)) heights[i] = NaN;
    else check(h >= -200 && h <= (dutch ? 500 : 6200));
  }
  return heights;
}

export async function wcsTile(provider: string, bbox: string, signal: AbortSignal): Promise<Float32Array> {
  signal.throwIfAborted();
  check(bbox.length <= 128 && /^[-.0-9]+(?:,[-.0-9]+){3}$/.test(bbox));
  const [west, south, east, north] = bbox.split(",").map(Number) as [number, number, number, number];
  const step = (east - west) / edge;
  check(step > 0 && step < 100 && Math.abs(north - south - edge * step) < .01 &&
    Math.max(Math.abs(west), Math.abs(east), Math.abs(north), Math.abs(south)) < 20037509);
  let url: string;
  if (provider === "hrdem") {
    // WCS 1.1 specifies the first and last pixel centres. Avoid the service's
    // off-by-one rounding at integral grid sizes (1/10000 of a pixel).
    const half = step / 2, delta = step * .9999;
    const centres = [west + half, south + half, east - half, north - half];
    const crs = "urn:ogc:def:crs:EPSG::3857";
    url = hrdem + "?service=WCS&request=GetCoverage&version=1.1.1&identifier=dtm&format=image/geotiff" +
      "&boundingbox=" + centres.join(",") + "," + crs + "&gridbasecrs=" + crs + "&gridoffsets=" + delta + "," + -delta;
  } else {
    check(provider === "ahn" || provider === "pnoa");
    const dutch = provider === "ahn";
    const coverage = dutch ? "dtm_05m" : north < 3500000 ? "Elevacion4083_5" : "Elevacion4258_5";
    url = (dutch ? ahn : pnoa) + "?service=WCS&request=GetCoverage&version=1.0.0&coverage=" + coverage +
      "&crs=EPSG:3857&response_crs=EPSG:3857&bbox=" + bbox + "&width=256&height=256&format=" +
      (dutch ? "image/tiff" : "application/asc");
  }
  const response = await fetch(url, { signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" });
  if (!response.ok || !response.body) throw new Error("Elevation coverage unavailable");
  const bytes = await bounded(response.body, provider === "pnoa" ? 640 * 1024 : 320 * 1024);
  signal.throwIfAborted();
  return provider === "pnoa" ? ascii(bytes, west, south, step)
    : tiff(bytes, provider === "ahn", west, north, step, signal);
}
