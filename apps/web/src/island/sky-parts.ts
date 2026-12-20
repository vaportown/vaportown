// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { boxFloats } from "./animals";
import type { V3 } from "./model";

export const carbon: V3 = [.025, .04, .07], ceramic: V3 = [.86, .81, .7];
export const aqua: V3 = [.055, .83, 1], amber: V3 = [1, .36, .025], coral: V3 = [1, .065, .012];
export const tau = Math.PI * 2;
export function blend(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

/** Emit vehicle panels into the shared instanced draw. Keep the inner loop
 * free of temporary arrays, including the transforms of articulated parts. */
export class Panels {
  count = 0;
  private x = 0;
  private y = 0;
  private z = 0;
  private yaw = 0;
  private c = 1;
  private s = 0;

  constructor(private readonly out: Float32Array) {}

  frame(x: number, y: number, z: number, yaw = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.yaw = yaw;
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }

  part(a: number, b: number, d: number, w: number, h: number, l: number, rgb: V3, mat = 1, pitch = 0, turn = 0) {
    const p = this.out;
    let i = this.count++ * boxFloats;
    p[i++] = this.x + a * this.c - d * this.s;
    p[i++] = this.y + b;
    p[i++] = this.z + d * this.c + a * this.s;
    p[i++] = this.yaw + turn;
    p[i++] = w;
    p[i++] = h;
    p[i++] = l;
    p[i++] = pitch;
    p[i++] = rgb[0];
    p[i++] = rgb[1];
    p[i++] = rgb[2];
    p[i] = mat * 8;
  }
}
