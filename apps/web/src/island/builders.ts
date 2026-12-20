// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { boxFloats } from "./animals";
import { structureTop, type Ground } from "./ground";
import { robotLimit, type V3 } from "./model";

export const builderBoxes = robotLimit * 40;
const yellow: V3 = [1, .46, .025], rail: V3 = [.28, .33, .36], carbon: V3 = [.031, .046, .065];
const cyan: V3 = [.12, .78, 1], white: V3 = [.81, .78, .68], hot: V3 = [1, .22, .04];

/** Rigs track the same six construction phases that commit a floor.
 * Interpolate only inside the current phase. Pause freezes the entire rig. */
export function builders(u: Int32Array, tick: number, out: Float32Array, eye: V3, field: Pick<Ground, "voxel">) {
  let n = 0;
  for (let i = 0; i < Math.min(robotLimit, u[1]!); i++) {
    const offset = 20 + 4 * i;
    const x = u[offset]! + .5, y = u[offset + 1]!, z = u[offset + 2]! + .5, phase = u[offset + 3]!;
    if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > 880) continue;
    const recycle = phase < 0, capped = phase >= 8;
    const stage = recycle ? -phase - 1 : phase % 8;
    const fraction = (stage + tick % 15 / 15) / 6;
    const rise = Math.max(.3, 6 * (recycle ? 1 - fraction : fraction));
    const panel = (a: number, b: number, c: number, w: number, h: number, d: number, color: V3, yaw = 0, pitch = 0, mat = 1) => {
      out.set([x + a, y + b, z + c, yaw, w, h, d, pitch, ...color, mat * 8], boxFloats * n++);
    };
    // Telescoping shoring with a rail on each side of the work deck.
    if (!recycle && !capped) {
      for (const side of [-6, 6]) {
        for (const end of [-6, 6]) {
          panel(side, rise / 2, end, .68, rise, .68, rail);
          panel(side, rise, end, .94, .44, .94, yellow);
        }
        panel(0, rise, side, 12, .35, .4, carbon);
        panel(side, rise, 0, .4, .35, 12, carbon);
      }
    }
    // The head follows the edge of a rounded square rather than cutting
    // through a corner. Two links keep the welding tip on the top rail.
    const angle = 2 * Math.PI * (fraction + ((x + 3 * z) % 13) / 13);
    const c = Math.cos(angle), s = Math.sin(angle);
    const r = 6 / Math.pow(c ** 8 + s ** 8, 1 / 8);
    // Keep the body above roof machinery and telescope the tool to the
    // surface. Once the roof is gone only the six-voxel floor remains.
    const roof = recycle && structureTop(field, x, z, y + 6, y + 15, 1) > y + 6;
    const height = recycle ? (roof ? 16 : 6) : capped ? 10 : rise;
    const tip = recycle || capped ? structureTop(field, x + r*c, z + r*s, y, y + height - 1) - y : height;
    const bend = .72 + .21 * Math.sin(angle * 3);
    const reach = Math.cos(bend) * 2.7;
    const body = height + 1.1 + 5.4 * Math.sin(bend);
    const arm = (distance: number, h: number, length: number, thick: number, tint: V3, pitch = 0) =>
      panel(c * distance, h, s * distance, length, thick, thick, tint, angle, pitch);
    arm(r - reach / 2, body - .9 - Math.sin(bend) * 1.35, 2.7, .58, yellow, bend);
    arm(r - reach / 2, height + .2 + Math.sin(bend) * 1.35, 2.7, .49, rail, -bend);
    arm(r - reach, height + .2 + 2.7 * Math.sin(bend), .86, .86, carbon);
    if (tip < height) panel(r * c, (height + tip) / 2, r * s, .32, height - tip + .5, .32, rail, angle);
    panel(r * c, tip + .36, r * s, .62, .72, .62, recycle ? hot : cyan, angle, 0, 3);
    panel(c * r, body - .62, s * r, 2.5, .78, 1.9, carbon, angle);
    panel(c * r, body + .11, s * r, 3.4, 1.15, 2.6, yellow, angle);
    panel(c * r, body + .9, s * r, 2, .6, 1.8, white, angle);
    panel(c * (r + 1.72), body + .12, s * (r + 1.72), .18, .44, 1.8, cyan, angle, 0, 3);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const dx = c * (r + 1.7 * a) - 1.74 * b * s, dz = s * (r + 1.7 * a) + 1.74 * b * c;
      panel(dx, body, dz, 1.28, 1.16, 1.33, carbon, angle);
      panel(dx, body + .45, dz, 1.35, .32, 1.4, white, angle);
      panel(dx, body - .62, dz, .88, .25, .88, cyan, angle, 0, 3);
    }
  }
  return n;
}
