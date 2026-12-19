// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Times } from "./timing";

export const bones = 33,
  frameCount = 480,
  rate = 120;
export const positions = 8 * bones,
  state = positions + 4 * bones,
  field = state + 16;
export const stride = field + 2 * 9 * 8 * 4,
  record = 24;
export const drawSize = stride + 34;

// Rounding both dimensions up can exceed the reserved CPU buffers by a few
// pixels and make both Vecs grow. Keep a hard limit on the actual area.
export function canvasSize(cw: number, ch: number, dpr: number, software: boolean) {
  const pixels = software ? 420_000 : 1_800_000;
  const ratio = Math.min(dpr, 2, 4096 / cw, 4096 / ch, Math.sqrt(pixels / (cw * ch)));
  const w = Math.max(1, Math.round(cw * ratio));
  const h = Math.min(Math.max(1, Math.round(ch * ratio)), Math.floor(pixels / w));
  return [w, h] as const;
}

export type Clip = { kind: "clip"; mode: number; wind: number; physics: boolean };
export type Grid = { kind: "grid"; level: number; wear?: number; shape?: number };
export type Geometry = { vertices: Uint8Array; indices: Uint16Array };
export type Paint = { kind: "draw"; w: number; h: number; values: Float32Array };
export type Probe = Omit<Paint, "kind"> & { kind: "probe"; run: number; reverse: boolean };
export type Command = Clip | Grid | Paint | Probe | { kind: "blocks"; data: Float32Array };
export type Reply =
  | ({ kind: "model"; table: Float32Array | undefined } & Geometry)
  | { kind: "error" }
  | { kind: "missing-frame" }
  | ({ kind: "timing"; run: number } & Times)
  | { kind: "pixels"; w: number; h: number; bytes: Uint8ClampedArray<ArrayBuffer> }
  | (Clip & { frames: Float32Array; ms: number })
  | (Grid & { cells: Uint8Array; count: number; ms: number; geometry?: Geometry });

export type Vec = [number, number, number];
export const bound = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function joint(p: Float32Array, id: number): Vec {
  const n = positions + 4 * id;
  return [p[n]!, p[n + 1]!, p[n + 2]!];
}
export function sample(to: Float32Array, from: Float32Array, time: number) {
  const cursor = time * rate;
  const n = Math.floor(cursor);
  const a = (n % frameCount) * stride,
    b = ((n + 1) % frameCount) * stride;
  for (let i = 0; i < stride; i++) to[i] = mix(from[a + i]!, from[b + i]!, cursor - n);
}

// Validate lengths before allocation. Reconstruct the GPU layout once per
// page, using the same bytes for triangle display and voxel generation.
export function unpack(input: Uint8Array, source: "wardrobe" | "scan" = "wardrobe") {
  if (input.length < 16 || input.length > 1_000_000) throw Error("Bad character length");
  const h = new DataView(input.buffer, input.byteOffset, input.length);
  const n = h.getUint32(8, true),
    m = h.getUint32(12, true),
    first = 16 + 12 * bones;
  if (
    // VF01 includes part ids. VD01 is the scan's single surface.
    h.getUint32(0) !== (source === "scan" ? 0x56443031 : 0x56463031) ||
    h.getUint32(4, true) !== bones ||
    n < 1 ||
    n > 65535 ||
    m < 3 ||
    m > 300000 ||
    m % 3 ||
    first + n * record + m * 2 !== input.length
  )
    throw Error("Bad character header");
  const out = new Uint8Array(input);
  out[1] = 87;
  let cursor = first;
  function section(start: number, count: number, step: number) {
    for (let i = 0; i < step; i++) {
      let byte = 0;
      for (let j = start + i; j < start + count * step; j += step) out[j] = byte = (byte + input[cursor++]!) & 255;
    }
  }
  section(first, n, record);
  if (source === "scan") section(first + n * record, m, 2);
  else {
    // Mira stores short signed edges relative to each triangle's first
    // corner. The corner itself is relative to the previous triangle.
    const indices = new Uint16Array(out.buffer, cursor, m);
    let anchor = 0;
    for (let i = 0; i < m; i++) {
      const value = input[cursor + i]! | (input[cursor + i + m]! << 8);
      indices[i] = anchor + ((value >>> 1) ^ -(value & 1));
      if (i % 3 === 0) anchor = indices[i]!;
    }
  }
  // Both assets store red and blue as byte differences from green.
  for (let i = first; i < first + n * record; i += record) {
    out[i + 8] = out[i + 8]! + out[i + 9]!;
    out[i + 10] = out[i + 10]! + out[i + 9]!;
  }
  return out;
}
