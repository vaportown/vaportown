// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { shapeOf, scales, type Shape } from "./look";
import { bones, record, bound } from "./model";
import { dress, type Frame } from "./wardrobe";
import { hair } from "./hair";

const start = 16 + 12 * bones;
const unit = 1.8 / 32768;

export function frameOf(bytes: Uint8Array, source: Uint8Array) {
  const n = new DataView(source.buffer, source.byteOffset, source.length).getUint32(8, true);
  const h = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (bytes.length !== 8 + 9 * n || h.getUint32(0) !== 0x57463031 || h.getUint32(4, true) !== n)
    throw Error("Wrong character frame");
  const deltas = new Int16Array(bytes.buffer, bytes.byteOffset + 8, 3 * n);
  for (let i = 0; i < deltas.length; i++) if (Math.abs(deltas[i]!) > 1300) throw Error("Frame out of range");
  return { delta: deltas, normal: new Int8Array(bytes.buffer, bytes.byteOffset + 8 + 6 * n, 3 * n) };
}
function ramp(t: number, a: number, b: number) {
  const s = bound((t - a) / (b - a), 0, 1);
  return s * s * (3 - 2 * s);
}
function bell(t: number, a: number, r: number) {
  return 1 - ramp(Math.abs(t - a), 0, r);
}

// All parts sample the same fields in metres before animation. In
// particular the buckle, raised belt and jeans move with the waist.
// Leave the simulated calves, foot contact and eye sockets unchanged.
function reshape(model: Uint8Array, v: Shape) {
  const count = new DataView(model.buffer).getUint32(8, true);
  const words = new Int16Array(model.buffer, start, count * 12);
  const male = v.body;
  const [jaw, cheek, chin, bridge] = (
    [
      [0, 0, 0, 0],
      [0.085, 0.091, 0.005, -0.004],
      [0.12, 0.019, -0.006, 0.005],
      [-0.104, 0.045, -0.004, 0.001],
    ] as const
  )[v.face]!;
  const brow = male * 0.005 + (v.face === 2 ? 0.002 : 0);
  const mapped = new Float64Array(12);
  function map(x: number, y: number, z: number, k: number) {
    const a = Math.abs(x),
      side = Math.sign(x);
    let X = x,
      Y = y,
      Z = z;
    if (y < 1.51) {
      const center = 1 - ramp(a, 0.142, 0.209);
      const waist = bell(y, 1.079, 0.219) * center;
      const hip = bell(y, 0.893, 0.202);
      const thigh = bell(y, 0.705, 0.191);
      const chest = bell(y, 1.269, 0.169) * center;
      const shoulder =
        bell(y, 1.417, 0.19) * ramp(a, 0.067, 0.216) * (1 - ramp(a, 0.242, 0.394)) * (1 - ramp(z, 0.045, 0.125));
      X +=
        x *
          ((0.048 * v.waist + 0.075 * male) * waist +
            (0.042 * v.hips - 0.116 * male) * hip +
            0.006 * v.chest * chest * (1 - ramp(a, 0.08, 0.143))) +
        side * (0.004 * v.shoulders + 0.013 * male) * shoulder;
      Z +=
        (z - 0.025) *
        ((0.047 * v.waist + 0.032 * male) * waist + 0.034 * v.hips * hip - 0.139 * male * bell(y, 0.838, 0.196));
      Z += v.chest * chest * (1 - ramp(a, 0.098, 0.165)) * ((z - 0.025) * 0.025 + 0.005 * ramp(z, 0.039, 0.139));
      const bulk = v.thighs * 0.05 + 0.025 * male;
      X += side * (a - 0.129) * bulk * thigh * ramp(a, 0.006, 0.092);
      Z += (z - 0.025) * bulk * thigh;
      // The arm is angled in the bind pose. Scale about its centreline.
      const u = (a - 0.181) * 0.67 - (y - 1.398) * 0.74;
      const r = (a - 0.181) * 0.74 + (y - 1.398) * 0.67;
      const arm =
        (0.05 * v.arms + 0.103 * male) * ramp(u, 0.01, 0.1) * (1 - ramp(u, 0.155, 0.243)) * ramp(a, 0.202, 0.255);
      X += side * 0.74 * r * arm;
      Y += 0.67 * r * arm;
      Z += (z - 0.02) * arm;
    }
    if (y > 1.402 && a < 0.15) {
      const neck = male * bell(y, 1.491, 0.089) * (1 - ramp(a, 0.054, 0.109)) * (1 - ramp(z, 0.074, 0.122));
      X += x * 0.175 * neck;
      Z += (z - 0.032) * 0.128 * neck;
    }
    if (y > 1.505 && z > 0.037) {
      const mask = ramp(z, 0.037, 0.093);
      const lower = bell(y, 1.565, 0.062);
      const tip = bell(y, 1.546, 0.036) * mask;
      const nose = bell(y, 1.62, 0.036) * bell(x, 0, 0.023) * ramp(z, 0.118, 0.156);
      const middle = bell(y, 1.616, 0.033);
      X += x * mask * ((jaw + 0.135 * male + v.jaw * 0.033) * lower + (cheek + 0.045 * male) * middle);
      const mouth = bell(y, 1.584, 0.027) * ramp(z, 0.106, 0.148) * (1 - ramp(a, 0.026, 0.052));
      X += x * v.mouth * 0.081 * mouth;
      X += x * nose * (v.nose * 0.102 + 0.19 * male);
      Y += tip * (chin - 0.005 * male - 0.0009 * v.jaw);
      Z +=
        tip * (0.005 * male + 0.001 * v.jaw) +
        nose * (bridge + 0.004 * male + 0.0025 * v.nose) +
        brow * bell(y, 1.675, 0.016) * mask;
    }

    mapped[k] = X;
    mapped[k + 1] = Y;
    mapped[k + 2] = Z;
  }
  const signed = new Int8Array(model.buffer);
  // Transform the original smooth normals with the local cofactor. This
  // preserves a shared normal even where the painted layer splits a seam.
  const e = 0.0001;
  for (let i = 0; i < words.length; i += 12) {
    const y = words[i + 1]! * unit;
    if (y < 0.514 || y > 1.709) continue;
    const x = words[i]! * unit,
      z = words[i + 2]! * unit;
    const o = start + 2 * i;
    map(x, y, z, 0);
    let Y = mapped[1]!;
    if ((male || v.brows) && model[o + 6] === 3 && y > 1.66) {
      const t = (Math.abs(x) - 0.0137) / 0.043;
      const path = 1.665 + 0.0041 * Math.sin(3.21 * t) - 0.0016 * t + Math.sign(x) * 0.00058;
      Y += (0.86 * male + v.brows * 0.26) * (y - path) - 0.0011 * male + 0.0011 * v.brows;
      mapped[2] = mapped[2]! + 0.001 * male + 0.0004 * Math.abs(v.brows);
    }
    // Follow the new chest height when blending across the spine.
    if (
      male &&
      z > 0.057 &&
      ((model[o + 15] === 2 && model[o + 19] === 3) || (model[o + 15] === 1 && model[o + 19] === 2))
    ) {
      const lower = Y < 1.24;
      model[o + 15] = lower ? 1 : 2;
      model[o + 19] = lower ? 2 : 3;
      model[o + 11] = Math.round(255 * (1 - (lower ? ramp(Y, 1.12, 1.24) : ramp(Y, 1.24, 1.307))));
    }

    words[i] = Math.round(mapped[0]! / unit);
    words[i + 1] = Math.round(Y / unit);
    words[i + 2] = Math.round(mapped[2]! / unit);
    if (mapped[0] === x && mapped[1] === y && mapped[2] === z) continue;
    map(x + e, y, z, 3);
    map(x, y + e, z, 6);
    map(x, y, z + e, 9);
    for (let j = 3; j < 12; j++) mapped[j] = mapped[j]! - mapped[j % 3]!;
    const a = signed[o + 12]!,
      b = signed[o + 13]!,
      c = signed[o + 14]!;
    for (let j = 0; j < 3; j++) {
      const u = (j + 1) % 3,
        w = (j + 2) % 3;
      mapped[j] =
        a * (mapped[6 + u]! * mapped[9 + w]! - mapped[6 + w]! * mapped[9 + u]!) +
        b * (mapped[9 + u]! * mapped[3 + w]! - mapped[9 + w]! * mapped[3 + u]!) +
        c * (mapped[3 + u]! * mapped[6 + w]! - mapped[3 + w]! * mapped[6 + u]!);
    }
    const norm = Math.hypot(mapped[0]!, mapped[1]!, mapped[2]!);
    if (norm > 0) for (let j = 0; j < 3; j++) signed[o + 12 + j] = Math.round((127 * mapped[j]!) / norm);
  }
}

// The original hairstyle casts shadows baked into the forehead and
// crown. Restore the scalp underneath replacement hair, including a shave.
function scalp(model: Uint8Array) {
  const count = new DataView(model.buffer).getUint32(8, true);
  const p = new Int16Array(model.buffer, start, count * 12);
  for (let i = 0; i < count; i++) {
    const o = start + record * i,
      y = p[i * 12 + 1]! * unit;
    if (model[o + 6] !== 0 || y < 1.557) continue;
    const x = Math.abs(p[i * 12]! * unit),
      z = p[i * 12 + 2]! * unit;
    const a = Math.atan2(x, z - 0.05);
    const line = 1.687 - 0.052 * ramp(a, 0.33, 1.36) - 0.073 * ramp(a, 1.7, 2.71);
    const fade = ramp(y, line - 0.014, line + 0.012);
    const nearEar = ramp(x, 0.072, 0.086) * (1 - ramp(z, 0.034, 0.055)) * (1 - ramp(y, 1.64, 1.663));
    const m = fade * (1 - nearEar);
    if (m <= 0) continue;
    const light = 1 - 0.055 * ramp(y, 1.665, 1.77) - 0.085 * ramp(a, 1.46, 3.15);
    for (let j = 0; j < 3; j++) {
      const k = o + 8 + j;
      model[k] = Math.round(model[k]! * (1 - m) + [241, 159, 132][j]! * light * m);
    }
  }
}

export function personalize(source: Uint8Array, wear: number, key: number, frame?: Frame) {
  const v = shapeOf(key);
  if (v.body && !frame) throw Error("Missing character frame");
  const model = dress(source, wear, !!v.style, v.body ? frame : undefined);
  if (v.body || v.face || scales.some((k) => v[k])) reshape(model, v);
  if (wear && v.style) scalp(model);
  return wear && v.style && v.style !== 6 ? hair(model, v.style) : model;
}
