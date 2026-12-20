// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { beastInts, type V3 } from "./model";

/** Floats for each part: position and turn, size and pitch, color and whether it is under water. */
export const boxFloats = 12;
/** Maximum counts from W::crowd and reproduction limits at side 2048.
 * Even a mixed herd gathered at the camera fits without dropping limbs. */
export const mostBoxes = 371 * 34 + 954 * 10 + 3432 * 4;
/** The size of the voxels an animal breaks into close up. The shader reads the same number. */
export const voxel = 0.1;
type Color = readonly [number, number, number];
const coats: readonly Color[] = [[0.23, 0.12, 0.055], [0.29, 0.16, 0.075], [0.17, 0.09, 0.045]];
const cream: Color = [0.5, 0.36, 0.2], dark: Color = [0.045, 0.03, 0.022], horn: Color = [0.25, 0.15, 0.07];
const feathers: readonly Color[] = [[0.74, 0.75, 0.74], [0.1, 0.1, 0.11], [0.2, 0.28, 0.36]];
const scales: readonly Color[] = [[0.62, 0.2, 0.04], [0.42, 0.45, 0.42], [0.62, 0.42, 0.08]];

/** Any smaller and a part could fall between voxels and vanish. */
const thick = (size: number) => Math.max(size, voxel * 1.8);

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
    const t = age + ahead, near = far < 260, small = far > 480;
    // The high bytes of the food word hold the inherited trait and generation.
    // Bodies retain their markings when deaths change the order of the flock.
    const trait = (beasts[i + 8]! >>> 16) & 255;
    const size = kind === 1 ? 0.36 + 0.14 * Math.min(1, age / 600) : 0.85;
    const put = (a: number, b: number, d: number, w: number, h: number, l: number, color: Color, pitch = 0) => {
      if (n >= mostBoxes) return;
      out.set([x + (a * c - d * s) * size, y + b * size, z + (a * s + d * c) * size, turn, thick(w * size), thick(h * size), thick(l * size), pitch, ...color, kind === 2 ? 1 : 0], n++ * boxFloats);
    };
    if (kind === 0) {
      const coat = coats[trait % 3]!, k = age < 1800 ? 0.6 : 1, speed = Math.hypot(beasts[i + 3]!, beasts[i + 5]!);
      const lie = pose === 4, low = lie ? -2.6 * k : 0, gait = pose === 2 ? 0.85 : 0.36, swing = speed > 8 ? Math.sin(t * gait) : 0;
      const bob = speed > 8 ? Math.abs(Math.cos(t * gait)) * (pose === 2 ? 0.55 : 0.12) : 0;
      const b = (a: number, e: number, d: number, w: number, h: number, l: number, q: Color, pitch = 0) => put(a * k, (e + bob) * k + low, d * k, w * k, h * k, l * k, q, pitch);
      // Barrel, chest, shoulders and rump overlap, so no gap shows between them.
      b(0, 4.35, 0, 5, 2.3, 1.9, coat);
      b(1.7, 4.55, 0, 2.6, 2.6, 1.85, coat);
      b(-1.8, 4.5, 0, 2.8, 2.5, 1.95, coat);
      if (!small) {
        b(0.1, 3.65, 0, 4, 1.4, 1.45, cream);
        b(-3.05, 4.75, 0, 0.8, 1.2, 0.6, cream, 0.45);
      }
      const graze = pose === 1, nod = graze ? Math.sin(t * 0.3) * 0.2 : 0;
      if (graze) {
        b(2.75, 4, 0, 2.6, 1.6, 1.15, coat, -0.75);
        b(3.75, 2.7 + nod / 2, 0, 2.4, 1.1, 0.9, coat, -0.95);
        b(4.55, 1.5 + nod, 0, 1.7, 1.05, 0.95, coat, -0.9);
        b(4.95, 0.95 + nod, 0, 1.1, 0.65, 0.6, coat, -0.9);
        if (near) b(5.25, 0.6 + nod, 0, 0.45, 0.45, 0.5, dark);
        if (near) for (const side of [-1, 1]) b(4, 2.15 + nod, side * 0.6, 0.95, 0.35, 0.6, coat, 0.5);
      } else {
        b(2.6, 5.4, 0, 2.6, 1.7, 1.2, coat, 0.95);
        b(3.35, 6.6, 0, 2.6, 1.15, 0.9, coat, 1.15);
        b(3.95, 7.65, 0, 1.7, 1.15, 1.02, coat, -0.15);
        b(4.75, 7.4, 0, 1.4, 0.75, 0.68, coat, -0.25);
        if (near) b(5.35, 7.25, 0, 0.45, 0.45, 0.5, dark);
        if (near) for (const side of [-1, 1]) {
          b(3.45, 8.2, side * 0.62, 0.42, 1.05, 0.62, coat, 0.45);
          b(4.3, 7.8, side * 0.43, 0.26, 0.26, 0.2, dark);
          if (trait % 2 === 0 && k === 1) {
            // Each antler is a beam that leans back with two points growing from it.
            b(3.5, 8.9, side * 0.42, 0.24, 2.1, 0.24, horn, 0.3);
            b(3.15, 9.9, side * 0.52, 0.22, 1.7, 0.22, horn, 0.1);
            b(3.65, 9.25, side * 0.48, 1.3, 0.2, 0.2, horn, 0.85);
            b(3.45, 10.2, side * 0.56, 1.2, 0.18, 0.18, horn, 1);
          }
        }
      }
      if (!lie && pose !== 3) for (const [a, d, q] of [[1.9, 0.55, 1], [1.9, -0.55, -1], [-2, 0.6, -1], [-2, -0.6, 1]] as const) {
        const lean = swing * q * (pose === 2 ? 0.75 : 0.4), hind = a < 0;
        b(a + lean * 0.5, 3.45, d, hind ? 1.6 : 1.15, 2.5, 0.9, coat, lean + (hind ? -0.15 : 0));
        b(a + lean * 1.3, small ? 1.2 : 2, d, 0.62, small ? 2.8 : 2.2, 0.58, coat, lean);
        if (!small) b(a + lean * 2.1, 0.75, d, 0.46, 1.8, 0.44, dark, lean * 0.7);
      }
    } else if (kind === 1) {
      const width = trait / 255, color = feathers[Math.floor(width * 2.99)]!, tip: Color = width < 0.33 ? dark : color;
      const perched = pose === 4, leg: Color = [0.61, 0.29, 0.04];
      const lift = perched ? 0.8 : 0;
      const peck = perched ? Math.max(0, Math.sin(t * 0.13 + trait)) ** 5 : 0;
      put(0, 0.9 + lift, 0, 2.6, 0.85, 0.85, color);
      if (!small) put(1.28, 1.1 + lift - peck * 0.6, 0, 0.8, 0.7, 0.65, color);
      if (near) put(1.86, 1.05 + lift - peck, 0, 0.95, 0.22, 0.22, leg, -peck);
      put(-1.5, 0.9 + lift, 0, 1.3, 0.2, 0.8, color);
      if (perched) {
        put(-0.2, 1.1 + lift, 0, 2.1, 0.7, 1.05, color);
        if (near) for (const side of [-1, 1]) {
          const stance = side * (0.27 + 0.22 * width);
          put(0, 0.84, stance, 0.2, 1.65, 0.19, leg);
          put(0.16, 0.17, stance, 0.49 + width * 0.46, 0.2, 0.24 + width * 0.59, leg);
        }
      } else {
        // Flap in bursts, then glide.
        const beat = Math.sin(t * 0.05 + trait) > -0.2 ? Math.sin(t * 0.6 + trait) : 0.22;
        for (const side of [-1, 1]) {
          put(0.1, 1.05 + beat * 0.45, side * 1.25, 1.35, 0.22, 1.9, color);
          put(-0.15, 1.05 + beat * 1.5, side * 2.75, 1, 0.18, 1.9, color);
          if (!small) put(-0.5, 1.05 + beat * 2.1, side * 3.8, 0.6, 0.14, 1.1, tip);
        }
      }
    } else {
      const color = scales[trait % 3]!, wag = Math.sin(t * 0.45 + trait) * 0.3;
      put(0, 0, 0, 2.3, 0.95, 0.65, color);
      if (small) continue;
      put(0, -0.22, 0, 2, 0.6, 0.5, cream);
      put(-1.35, 0, wag, 0.9, 0.85, 0.16, color);
      if (near) put(0, 0.5, 0, 0.9, 0.5, 0.12, color);
    }
  }
  return n;
}
