// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const bones = 33,
  frameCount = 480,
  rate = 120;
export const positions = 8 * bones,
  state = positions + 4 * bones,
  field = state + 16;
export const stride = field + 2 * 9 * 8 * 4,
  record = 24;

export type Clip = { kind: "clip"; mode: number; wind: number; physics: boolean };
export type Grid = { kind: "grid"; level: number };
export type Paint = { kind: "draw"; w: number; h: number; values: Float32Array };
export type Command = Clip | Grid | Paint | { kind: "blocks"; data: Float32Array };
export type Reply =
  | { kind: "model"; vertices: Uint8Array; indices: Uint16Array; table: Float32Array | undefined }
  | { kind: "error" }
  | { kind: "pixels"; w: number; h: number; bytes: Uint8ClampedArray<ArrayBuffer> }
  | (Clip & { frames: Float32Array; ms: number })
  | (Grid & { cells: Uint8Array; count: number; ms: number });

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
export function unpack(input: Uint8Array) {
  if (input.length < 16 || input.length > 1_000_000) throw Error("Bad character length");
  const h = new DataView(input.buffer, input.byteOffset, input.length);
  const n = h.getUint32(8, true),
    m = h.getUint32(12, true),
    first = 16 + 12 * bones;
  if (
    h.getUint32(0) !== 0x56443031 ||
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
  section(first + n * record, m, 2);
  return out;
}
