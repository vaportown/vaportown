// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { bones, record } from "./model";

// The base color and the painted outfit share one surface. The four
// high bits choose parts. Zero is the untextured fitting form.
export const outfit = 31;
export function validWear(n: number) {
  return Number.isInteger(n) && (n === 0 || (n > 0 && n <= outfit && (n & 1) === 1));
}

export type Frame = { delta: Int16Array; normal: Int8Array };

// Select complete triangles before the worker bakes a grid. A removed
// object can no longer win a cell that belongs to the surface under it.
// Alternate waist and ankle strips share their exact boundary weights.
export function dress(source: Uint8Array, wear: number, replaceHair = false, frame?: Frame) {
  if (!validWear(wear)) throw Error("Unknown wardrobe");
  const start = 16 + 12 * bones;
  const head = new DataView(source.buffer, source.byteOffset, source.length);
  const count = head.getUint32(8, true);
  if (frame && (frame.delta.length !== 3 * count || frame.normal.length !== 3 * count)) throw Error("Wrong frame");
  const faces = new Uint16Array(source.buffer, source.byteOffset + start + record * count, head.getUint32(12, true));
  const kept = [true, !!wear, !!(wear & 2), !!(wear & 4), !!(wear & 8), !(wear & 4), !(wear & 8), !!(wear & 16)];
  const map = new Uint16Array(count);
  const out = new Uint8Array(source.length);
  const words = new Uint32Array(source.buffer, source.byteOffset + start, count * 6);
  const packed = new Int16Array(out.buffer, start, count * 12);
  const target = new Uint32Array(out.buffer, start, count * 6);
  out.set(source.subarray(0, start));
  let n = 0;
  for (let i = 0; i < count; i++) {
    const from = start + record * i,
      part = source[from + 7]!;
    if (part >= kept.length || source[from + 6]! > 8) throw Error("Unknown part or material");
    if (!kept[part] || (replaceHair && part === 1 && source[from + 6] !== 3)) {
      map[i] = 65535;
      continue;
    }
    map[i] = n;
    for (let k = 0; k < 6; k++) target[6 * n + k] = words[6 * i + k]!;
    if (frame) {
      const { delta, normal } = frame;
      const patch = normal[3 * i] || normal[3 * i + 1] || normal[3 * i + 2];
      for (let k = 0; k < 3; k++) {
        if (patch) out[start + record * n + 12 + k] = normal[3 * i + k]!;
        const at = n * 12 + k;
        const p = packed[at]! + delta[3 * i + k]!;
        if (p < -32768 || p > 32767) throw Error("Invalid frame position");
        packed[at] = p;
      }
    }
    const to = start + record * n++;
    out[to + 7] = 0;
    if (!wear) {
      // Bit 4 disables pigment. Preserve the low nibble for deformation,
      // including the separate eyelid and eyeball motions.
      const role = out[to + 6]!;
      const eye = role === 2;
      out[to + 6] = 16 | role;
      out[to + 8] = eye ? 45 : 109;
      out[to + 9] = eye ? 78 : 176;
      out[to + 10] = eye ? 96 : 191;
    }
  }
  const first = start + record * n;
  const list = new Uint16Array(out.buffer, first);
  let used = 0;
  for (let i = 0; i < faces.length; i += 3) {
    const a = map[faces[i]!]!,
      b = map[faces[i + 1]!]!,
      c = map[faces[i + 2]!]!;
    if (a === undefined || b === undefined || c === undefined) throw Error("Bad garment index");
    if (a === 65535 && b === 65535 && c === 65535) continue;
    if (a === 65535 || b === 65535 || c === 65535) throw Error("Triangle spans wardrobe parts");
    list[used++] = a;
    list[used++] = b;
    list[used++] = c;
  }
  const h = new DataView(out.buffer);
  h.setUint32(8, n, true);
  h.setUint32(12, used, true);
  return out.subarray(0, first + used * 2);
}
