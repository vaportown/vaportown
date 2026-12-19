// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { bend } from "./load";
import { bones, positions, record, stride, state, unpack } from "./model";

const columns = 80;
const steps = 32;
export const keys = steps + 1;
const length = keys * columns;
const joints = [0, 5, 6, 7, 8, 9, 10, 11];

export function readCapture(bytes: Uint8Array) {
  const header = 512 + 4 * length;
  if (
    bytes.length < header + 16 ||
    bytes.length > 1_000_000 ||
    new DataView(bytes.buffer, bytes.byteOffset).getUint32(0) !== 0x56533031
  ) {
    throw Error("Bad capture header");
  }
  const table = new Float32Array(Uint8Array.from(bytes.subarray(512, header)).buffer);
  if (!table.every((x) => Math.abs(x) <= 2)) throw Error("Bad capture samples");
  // An invalid rotation can collapse both the surface and the overlay. Only
  // the seven transforms baked by pack-scan.mjs exist in this table.
  for (let i = 0; i < length; i += columns) {
    for (let j = i; j < i + 56; j += 8) {
      let norm = 0,
        dot = 0;
      for (let k = j; k < j + 4; k++) {
        norm += table[k]! ** 2;
        dot += table[k]! * table[k + 4]!;
      }
      if (Math.abs(norm - 1) > 0.00001 || Math.abs(dot) > 0.00001 || table[j + 3]! < 0.8)
        throw Error("Bad capture transform");
    }
  }
  const model = unpack(bytes.subarray(header));
  const n = new DataView(model.buffer).getUint32(8, true);
  for (let i = 16 + 12 * bones; i < 16 + 12 * bones + n * record; i += record) {
    if (model[i + 6] !== 6 || model[i + 15]! >= 7 || model[i + 19]! >= 7) throw Error("Bad capture joint");
    // The scan stores red and blue as signed differences from green.
    model[i + 8] = model[i + 8]! + model[i + 9]!;
    model[i + 10] = model[i + 10]! + model[i + 9]!;
  }
  return { model, table };
}

// The offline importer solves the two knee positions at 33 squat depths.
// Interpolate the same seven rigid transforms for both mesh and cube views.
export function squat(to: Float32Array, table: Float32Array, time: number, pace: number, depth: number) {
  if (
    to.length !== stride ||
    table.length !== length ||
    !Number.isFinite(time) ||
    ![0, 1, 2].includes(pace) ||
    !(depth >= 0 && depth <= 1)
  ) {
    throw Error("Bad squat");
  }
  const t = bend(time, pace, depth);
  to[state] = to[state + 1] = 0;
  // One leg is almost straight at rest. Pack more samples into the
  // beginning of the bend, then interpolate linearly in depth.
  const k = Math.min(steps - 1, Math.floor(Math.cbrt(t) * steps));
  const u = (t * steps ** 3 - k ** 3) / ((k + 1) ** 3 - k ** 3);
  const a = k * columns;
  const value = (j: number) => table[a + j]! + (table[a + j + columns]! - table[a + j]!) * u;
  for (let j = 0; j < 56; j++) to[j] = value(j);
  for (let j = 0; j < joints.length; j++) {
    const o = positions + 4 * joints[j]!;
    for (let c = 0; c < 3; c++) to[o + c] = value(56 + j * 3 + c);
  }
  to[state + 8] = t;
}
