// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { beastInts } from "./model";

/** Floats per box: position and turn, size and whether it is under water, color. */
export const boxFloats = 12;
export const mostBoxes = 4096;
type Color = readonly [number, number, number];
const coats: readonly Color[] = [[0.62, 0.4, 0.23], [0.7, 0.48, 0.29], [0.52, 0.33, 0.2]];
const cream: Color = [0.9, 0.82, 0.68], dark: Color = [0.24, 0.17, 0.13];
const feathers: readonly Color[] = [[0.95, 0.96, 0.94], [0.96, 0.62, 0.36], [0.45, 0.68, 0.83]];
const scales: readonly Color[] = [[0.98, 0.5, 0.2], [0.92, 0.9, 0.82], [0.96, 0.78, 0.28]];

/**
 * Turn the simulation's animals into boxes. `ahead` is the fraction of a tick since
 * the last state, so motion stays smooth between ticks.
 */
export function boxes(beasts: Int32Array, ahead: number, out: Float32Array): number {
  let n = 0;
  for (let i = 0; i + beastInts <= beasts.length; i += beastInts) {
    const kind = beasts[i + 6]!, pose = beasts[i + 7]!, age = beasts[i + 9]!;
    const x = (beasts[i]! + beasts[i + 3]! * ahead) / 256, y = (beasts[i + 1]! + beasts[i + 4]! * ahead) / 256, z = (beasts[i + 2]! + beasts[i + 5]! * ahead) / 256;
    const turn = Math.atan2(beasts[i + 11]!, beasts[i + 10]!), c = Math.cos(turn), s = Math.sin(turn);
    const me = i / beastInts, t = age + ahead;
    const put = (a: number, b: number, d: number, w: number, h: number, l: number, color: Color) => {
      if (n >= mostBoxes) return;
      out.set([x + a * c - d * s, y + b, z + a * s + d * c, turn, w, h, l, kind === 2 ? 1 : 0, ...color, 0], n++ * boxFloats);
    };
    if (kind === 0) {
      const coat = coats[me % 3]!, k = age < 900 ? 0.6 : 1, speed = Math.hypot(beasts[i + 3]!, beasts[i + 5]!);
      const low = pose === 4 ? -2 * k : 0, swing = speed > 8 ? Math.sin(t * (pose === 2 ? 0.9 : 0.45)) * 0.8 : 0;
      const b = (a: number, e: number, d: number, w: number, h: number, l: number, q: Color) => put(a * k, e * k + low, d * k, w * k, h * k, l * k, q);
      b(0, 3.7, 0, 5, 2.4, 2.2, coat);
      b(-2.7, 4.2, 0, 0.7, 1, 1, cream);
      if (pose === 1) {
        b(2.7, 3, 0, 1.2, 2.4, 1.1, coat);
        b(3.6, 1.4 + Math.sin(t * 0.5) * 0.25, 0, 1.8, 1.2, 1.2, coat);
      } else {
        b(2.5, 5.4, 0, 1.2, 2.4, 1.1, coat);
        b(3.4, 6.8, 0, 2.1, 1.3, 1.3, coat);
        b(4.5, 6.5, 0, 0.5, 0.7, 0.8, dark);
        if (me % 2 === 0 && age > 900) for (const side of [-1, 1]) {
          b(2.8, 8.2, side * 0.8, 0.4, 1.8, 0.4, cream);
          b(3.3, 8.8, side * 1.2, 1.2, 0.4, 0.4, cream);
        }
      }
      if (pose !== 3 && pose !== 4) for (const [a, d, q] of [[1.8, 0.7, 1], [1.8, -0.7, -1], [-1.8, 0.7, -1], [-1.8, -0.7, 1]] as const) b(a + swing * q, 1.3, d, 0.7, 2.6, 0.7, dark);
    } else if (kind === 1) {
      const color = feathers[me % 3]!;
      put(0, 0.9, 0, 2.4, 0.9, 0.9, color);
      put(1.5, 1.2, 0, 0.8, 0.7, 0.7, color);
      put(2.1, 1.1, 0, 0.5, 0.3, 0.3, [0.95, 0.65, 0.2]);
      if (pose === 4) put(-0.3, 1.2, 0, 1.8, 0.6, 1.3, color);
      else {
        // Flap in bursts, then glide.
        const beat = Math.sin(t * 0.06 + me) > -0.2 ? Math.sin(t * 0.75 + me) : 0.25;
        for (const side of [-1, 1]) {
          put(0, 1.1 + beat * 0.6, side * 1.4, 1.5, 0.3, 1.9, color);
          put(-0.2, 1.1 + beat * 1.7, side * 2.9, 1.1, 0.3, 1.5, color);
        }
      }
    } else {
      const color = scales[Math.floor(me / 5) % 3]!;
      put(0, 0.4, 0, 2.2, 1.1, 0.8, color);
      put(-1.5, 0.4, Math.sin(t * 0.5 + me) * 0.35, 0.9, 1, 0.4, color);
    }
  }
  return n;
}
