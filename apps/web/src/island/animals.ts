// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { beastInts, type V3 } from "./model";

/** Floats for each part: position and turn, size and pitch, color and whether it is under water. */
export const boxFloats = 12;
export const mostBoxes = 12_000;
type Color = readonly [number, number, number];
const coats: readonly Color[] = [[0.23, 0.12, 0.055], [0.29, 0.16, 0.075], [0.17, 0.09, 0.045]];
const cream: Color = [0.62, 0.52, 0.38], dark: Color = [0.045, 0.03, 0.022], horn: Color = [0.36, 0.27, 0.17];
const feathers: readonly Color[] = [[0.74, 0.75, 0.74], [0.1, 0.1, 0.11], [0.2, 0.28, 0.36]];
const scales: readonly Color[] = [[0.62, 0.2, 0.04], [0.42, 0.45, 0.42], [0.62, 0.42, 0.08]];

/**
 * Turn the simulation's animals into rounded parts. `ahead` is the fraction of a tick
 * since the last state, so motion stays smooth between ticks. Animals too far from
 * `eye` to see are left out.
 */
export function boxes(beasts: Int32Array, ahead: number, out: Float32Array, eye?: V3): number {
  let n = 0;
  for (let i = 0; i + beastInts <= beasts.length; i += beastInts) {
    const kind = beasts[i + 6]!, pose = beasts[i + 7]!, age = beasts[i + 9]!;
    const x = (beasts[i]! + beasts[i + 3]! * ahead) / 256, y = (beasts[i + 1]! + beasts[i + 4]! * ahead) / 256, z = (beasts[i + 2]! + beasts[i + 5]! * ahead) / 256;
    const far = eye ? Math.hypot(x - eye[0], y - eye[1], z - eye[2]) : 0;
    if (far > 1100) continue;
    const turn = Math.atan2(beasts[i + 11]!, beasts[i + 10]!), c = Math.cos(turn), s = Math.sin(turn);
    const me = i / beastInts, t = age + ahead, near = far < 260;
    const size = kind === 1 ? 0.5 : 0.85;
    const put = (a: number, b: number, d: number, w: number, h: number, l: number, color: Color, pitch = 0) => {
      if (n >= mostBoxes) return;
      out.set([x + (a * c - d * s) * size, y + b * size, z + (a * s + d * c) * size, turn, w * size, h * size, l * size, pitch, ...color, kind === 2 ? 1 : 0], n++ * boxFloats);
    };
    if (kind === 0) {
      const coat = coats[me % 3]!, k = age < 1800 ? 0.6 : 1, speed = Math.hypot(beasts[i + 3]!, beasts[i + 5]!);
      const lie = pose === 4, low = lie ? -2.6 * k : 0, gait = pose === 2 ? 0.85 : 0.36, swing = speed > 8 ? Math.sin(t * gait) : 0;
      const bob = speed > 8 ? Math.abs(Math.cos(t * gait)) * (pose === 2 ? 0.55 : 0.12) : 0;
      const b = (a: number, e: number, d: number, w: number, h: number, l: number, q: Color, pitch = 0) => put(a * k, (e + bob) * k + low, d * k, w * k, h * k, l * k, q, pitch);
      b(0, 4.3, 0, 5.6, 2.5, 2, coat);
      b(1.6, 4.5, 0, 2.6, 2.7, 1.9, coat);
      b(-1.8, 4.4, 0, 2.5, 2.6, 2, coat);
      b(0.2, 3.5, 0, 4.2, 1.2, 1.5, cream);
      b(-3, 4.7, 0, 0.8, 1.3, 0.8, cream, 0.5);
      const graze = pose === 1, nod = graze ? Math.sin(t * 0.3) * 0.2 : 0;
      if (graze) {
        b(3, 3.4, 0, 3.1, 1.2, 1, coat, -0.85);
        b(4.4, 1.5 + nod, 0, 2, 1, 0.95, coat, -0.9);
        b(4.95, 0.9 + nod, 0, 0.6, 0.55, 0.6, dark);
      } else {
        b(3, 6.1, 0, 3.4, 1.25, 1.05, coat, 1);
        b(4.2, 7.6, 0, 2, 1.05, 1, coat, -0.3);
        b(5, 7.3, 0, 0.65, 0.55, 0.6, dark);
        if (near) for (const side of [-1, 1]) {
          b(3.5, 8.25, side * 0.75, 0.4, 1, 0.5, coat);
          if (me % 2 === 0 && k === 1) {
            b(3.4, 9.2, side * 0.8, 0.28, 2.2, 0.28, horn, 0.35);
            b(3.2, 10.3, side * 1.15, 1.7, 0.26, 0.26, horn, 0.8);
            b(3.9, 10, side * 1, 1.1, 0.24, 0.24, horn, 0.5);
          }
        }
      }
      if (!lie && pose !== 3) for (const [a, d, q] of [[2, 0.6, 1], [2, -0.6, -1], [-2.1, 0.6, -1], [-2.1, -0.6, 1]] as const) {
        const lean = swing * q * (pose === 2 ? 0.75 : 0.4);
        b(a + lean * 0.8, 2.7, d, 0.85, 2.5, 0.75, coat, lean);
        b(a + lean * 2, 1, d, 0.5, 2.2, 0.48, dark, lean * 0.7);
      }
    } else if (kind === 1) {
      const flock = Math.floor(me / 7), color = feathers[flock % 3]!, tip: Color = flock % 3 === 0 ? dark : color;
      put(0, 0.9, 0, 2.6, 0.85, 0.85, color);
      put(1.35, 1.1, 0, 0.8, 0.7, 0.65, color);
      if (near) put(1.9, 1.05, 0, 0.7, 0.22, 0.22, [0.6, 0.3, 0.04]);
      put(-1.5, 0.9, 0, 1.3, 0.2, 0.8, color);
      if (pose === 4) put(-0.2, 1.1, 0, 2.1, 0.7, 1.05, color);
      else {
        // Flap in bursts, then glide.
        const beat = Math.sin(t * 0.05 + me) > -0.2 ? Math.sin(t * 0.6 + me) : 0.22;
        for (const side of [-1, 1]) {
          put(0.1, 1.05 + beat * 0.45, side * 1.25, 1.35, 0.22, 1.9, color);
          put(-0.15, 1.05 + beat * 1.5, side * 2.75, 1, 0.18, 1.9, color);
          put(-0.5, 1.05 + beat * 2.1, side * 3.8, 0.6, 0.14, 1.1, tip);
        }
      }
    } else {
      const color = scales[Math.floor(me / 9) % 3]!, wag = Math.sin(t * 0.45 + me) * 0.3;
      put(0, 0, 0, 2.3, 0.95, 0.65, color);
      put(0, -0.22, 0, 2, 0.6, 0.5, cream);
      put(-1.35, 0, wag, 0.9, 0.85, 0.16, color);
      if (near) put(0, 0.5, 0, 0.9, 0.5, 0.12, color);
    }
  }
  return n;
}
