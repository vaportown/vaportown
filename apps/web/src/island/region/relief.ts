// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// scripts/island/region/relief.py builds the global grid. See
// /world-data/relief-credits.txt for sources and changes to the elevations.
const width = 4320, height = 2160, degrees = 360 * 180, maskBytes = 60 * 60 / 8;
const sea = -3, edge = 256, tileLimit = 48;
const mercatorLimit = Math.atan(Math.sinh(Math.PI)) * 180 / Math.PI;
const wrap = (x: number, n: number) => x < 0 || x >= n ? ((x % n) + n) % n : x;
const mix = (a: number, b: number, t: number) => a + t * (b - a);
const key = (n: number, x: number, y: number) => n * n + n * y + x;

export async function bounded(stream: ReadableStream<Uint8Array>, limit: number) {
  const bytes = new Uint8Array(limit);
  const reader = stream.getReader();
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return bytes.subarray(0, size);
    if (size + value.length > limit) {
      await reader.cancel();
      throw new Error("Oversized elevation data");
    }
    bytes.set(value, size);
    size += value.length;
  }
}

async function tilePixels(zoom: number, x: number, y: number, signal: AbortSignal) {
  const url = `https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${zoom}/${x}/${y}.png`;
  return elevationImage(url,signal);
}

export async function elevationImage(url:string,signal:AbortSignal) {
  const r = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer", redirect:"error" });
  if (!r.ok || !r.body) throw new Error("Elevation tile unavailable");
  const bytes = await bounded(r.body, 512 * 1024);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Bound bitmap dimensions before asking the browser to decode the PNG.
  if (bytes.length < 33 || data.getUint32(0) !== 0x89504e47 || data.getUint32(4) !== 0x0d0a1a0a ||
      data.getUint32(8) !== 13 || data.getUint32(12) !== 0x49484452 ||
      data.getUint32(16) !== edge || data.getUint32(20) !== edge || bytes[24] !== 8) {
    throw new Error("Invalid elevation image");
  }
  signal.throwIfAborted();
  const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }),
    { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = edge;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx || bitmap.width !== edge || bitmap.height !== edge) throw new Error("Cannot read elevations");
    ctx.drawImage(bitmap, 0, 0);
    return ctx.getImageData(0, 0, edge, edge).data;
  } finally {
    bitmap.close();
  }
}

function terrarium(pixels: Uint8ClampedArray) {
  if (pixels.length !== 4 * edge * edge) throw new Error("Incomplete elevation image");
  const values = new Float32Array(edge * edge);
  for (let i = 0; i < values.length; i++) {
    const p = i * 4;
    const metres = (pixels[p]! - 128) * 256 + pixels[p + 1]! + pixels[p + 2]! / 256;
    if (pixels[p + 3] !== 255 || metres < -12000 || metres > 9500) throw new Error("Invalid elevation");
    values[i] = Math.max(sea, metres);
  }
  return values;
}

function valid(zoom: number, x: number, y: number) {
  return Number.isInteger(zoom) && zoom >= 0 && zoom <= 15 &&
    Number.isSafeInteger(x) && Number.isInteger(y) && y >= 0 && y < 2 ** zoom;
}

export class Relief {
  private readonly tiles = new Map<number, Float32Array>();
  private levels: number[] = [];
  private latitude = NaN;
  private northing = 0;

  private constructor(private readonly index: Uint16Array, private readonly mask: Uint8Array,
    private readonly grid: Uint8Array, private readonly pixels: typeof tilePixels) {}

  static async from(response: Response, pixels = tilePixels) {
    if (!response.ok || !response.body) throw new Error("Global relief unavailable");
    const start = 8 + degrees * 2;
    const bytes = await bounded(response.body.pipeThrough(new DecompressionStream("gzip")),
      start + 16384 * maskBytes + width * height);
    const data = new DataView(bytes.buffer, 0, bytes.length);
    if (bytes.length < start || data.getUint32(0) !== 0x56545231) throw new Error("Invalid global relief");
    const mixed = data.getUint32(4, true);
    const offset = start + mixed * maskBytes;
    if (offset + width * height !== bytes.length) throw new Error("Incomplete global relief");
    const index = new Uint16Array(degrees);
    for (let i = 0; i < degrees; i++) {
      const entry = data.getUint16(8 + i * 2, true);
      if (entry >= mixed + 2) throw new Error("Invalid coastline index");
      index[i] = entry;
    }
    const grid = bytes.subarray(offset);
    for (let row = 0; row < height; row++) {
      for (let i = row * width + 1; i < (row + 1) * width; i++) grid[i] = grid[i]! + grid[i - 1]!;
    }
    return new Relief(index, bytes.subarray(start, offset), grid, pixels);
  }

  /** Five-minute terrain with a one-minute coastline, including both poles. */
  coarse(lon: number, lat: number) {
    if (!Number.isFinite(lon) || !(lat >= -90 && lat <= 90)) return sea;
    const u = wrap(lon + 180, 360), v = Math.min(180 - 1e-10, 90 - lat);
    // A turn around the globe can change the low bits of a longitude.
    // Snap minute boundaries before testing the mask to keep coasts fixed.
    const mx = Math.min(21599, Math.floor(u * 60 + 1e-8));
    const my = Math.min(10799, Math.floor(v * 60 + 1e-8));
    const x = Math.floor(mx / 60), y = Math.floor(my / 60);
    const entry = this.index[y * 360 + x]!;
    if (!entry) return sea;
    if (entry > 1) {
      const bit = (my - y * 60) * 60 + (mx - x * 60);
      if (!(this.mask[(entry - 2) * maskBytes + (bit >> 3)]! & (1 << (bit & 7)))) return sea;
    }
    const a = u * 12 - .5, b = Math.max(0, Math.min(height - 1, v * 12 - .5));
    const i = Math.floor(a), j = Math.min(height - 2, Math.floor(b));
    const left = j * width + wrap(i, width), right = j * width + wrap(i + 1, width);
    const north = mix(this.grid[left]!, this.grid[right]!, a - i);
    const south = mix(this.grid[left + width]!, this.grid[right + width]!, a - i);
    return Math.max(1, (mix(north, south, b - j) / 2.6) ** 2);
  }

  has(zoom: number, x: number, y: number) {
    if (!valid(zoom, x, y)) return false;
    const n = 2 ** zoom, id = key(n, wrap(x, n), y);
    const tile = this.tiles.get(id);
    if (!tile) return false;
    this.tiles.delete(id);
    this.tiles.set(id, tile);
    return true;
  }

  async load(zoom: number, x: number, y: number, signal: AbortSignal) {
    signal.throwIfAborted();
    if (!valid(zoom, x, y)) throw new RangeError("Invalid elevation tile coordinates");
    if (this.has(zoom, x, y)) return;
    const n = 2 ** zoom, col = wrap(x, n);
    const bytes = await this.pixels(zoom, col, y, signal);
    signal.throwIfAborted();
    this.tiles.set(key(n, col, y), terrarium(bytes));
    if (this.tiles.size > tileLimit) this.tiles.delete(this.tiles.keys().next().value!);
    // Keys for each level occupy [n²,2n²). Skip unused levels in the sampling loop.
    this.levels = [...new Set(Array.from(this.tiles.keys(), id => 2 ** Math.floor(Math.log2(id) / 2)))]
      .sort((a, b) => b - a);
  }

  height(lon: number, lat: number) {
    if (!this.tiles.size || !Number.isFinite(lon) || !(Math.abs(lat) < mercatorLimit)) {
      return this.coarse(lon, lat);
    }
    if (lat !== this.latitude) {
      this.latitude = lat;
      this.northing = .5 - Math.asinh(Math.tan(lat * Math.PI / 180)) / (2 * Math.PI);
    }
    const easting = wrap(lon + 180, 360) / 360;
    let elevation = 0, remaining = 1;
    for (const n of this.levels) {
      const u = easting * n, v = this.northing * n;
      const x = Math.floor(u), y = Math.floor(v);
      const tile = this.tiles.get(key(n, x, y));
      if (!tile) continue;
      const a = (u - x) * edge, b = (v - y) * edge;
      const i = Math.floor(a - .5), j = Math.floor(b - .5);
      const west = a - .5 - i, north = b - .5 - j;
      const ix = j * edge + i;
      const interior = i >= 0 && i < 255 && j >= 0 && j < 255;
      const h = interior ? mix(
        mix(tile[ix]!, tile[ix + 1]!, west),
        mix(tile[ix + edge]!, tile[ix + edge + 1]!, west), north)
        : this.border(n, x, y, i, j, west, north);
      // Fade only towards missing neighbours, including diagonal gaps.
      // A received neighbour shares the half-pixel interpolation at its edge.
      const dx = Math.min(a, edge - a), dy = Math.min(b, edge - b), fade = 24;
      let distance = fade;
      if (dx < fade || dy < fade) {
        const nextX = wrap(x + (a < edge / 2 ? -1 : 1), n);
        const nextY = y + (b < edge / 2 ? -1 : 1);
        if (dx < fade && !this.tiles.has(key(n, nextX, y))) distance = dx;
        if (dy < fade && !this.tiles.has(key(n, x, nextY))) distance = Math.min(distance, dy);
        if (dx < fade && dy < fade && !this.tiles.has(key(n, nextX, nextY))) {
          distance = Math.min(distance, Math.hypot(dx, dy));
        }
      }
      const value = h > 0 || this.coarse(lon, lat) > 0 ? Math.max(1, h) : sea;
      if (distance >= fade) return elevation + remaining * value;
      // If a coarser Mercator tile is visible beyond this edge it must
      // also be the next sample here, or the transition ends on a cliff.
      const t = distance / fade, weight = remaining * (t * t * (3 - 2 * t));
      elevation += weight * value;
      remaining -= weight;
    }
    return elevation + remaining * this.coarse(lon, lat);
  }

  private border(n: number, x: number, y: number, i: number, j: number, u: number, v: number) {
    const pixel = (a: number, b: number) => {
      const row = y + Math.floor(b / edge);
      const tile = this.tiles.get(key(n, wrap(x + Math.floor(a / edge), n), row));
      return tile?.[wrap(b, edge) * edge + wrap(a, edge)] ?? sea;
    };
    return mix(mix(pixel(i, j), pixel(i + 1, j), u), mix(pixel(i, j + 1), pixel(i + 1, j + 1), u), v);
  }
}

export async function loadRelief() {
  return Relief.from(await fetch("/world-data/relief-v1.bin",{signal:AbortSignal.timeout(30000)}));
}
