// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Ground } from "./ground";
import type { Camera } from "./render";

const ceiling = Math.asin(.999);
const ease = (from: number, to: number, amount: number) =>
  Math.abs(to - from) < 1e-8 ? to : from + (to - from) * amount;

/** The player's orbit continues underneath a collision correction. Feeding
 * the corrected pitch into the next frame's easing moves the eye back and
 * forth across the same voxel edge, even when the player is standing still. */
export class Orbit {
  private last: { pitch: number; y: number; freePitch: number; freeY: number } | undefined;

  reset() { this.last = undefined; }

  update(cam: Camera, want: Readonly<Camera>, field: Pick<Ground, "clearance">, step: number) {
    // Preserve an explicit camera placement. Only undo our own last adjustment.
    const last = this.last;
    const follow = last && cam.pitch === last.pitch && cam.y === last.y;
    const fromPitch = follow ? last.freePitch : cam.pitch, fromY = follow ? last.freeY : cam.y;
    const tilt = cam.pitch - fromPitch, lift = cam.y - fromY;
    const amount = 1 - Math.exp(-step * 11);
    for (const k of ["yaw", "x", "z"] as const) cam[k] = ease(cam[k], want[k], amount);
    cam.far = Math.abs(cam.far - want.far) < 1e-8 ? want.far : cam.far * Math.exp(Math.log(want.far / cam.far) * amount);
    const freePitch = ease(fromPitch, want.pitch, amount);
    const freeY = ease(fromY, want.y, 1 - Math.exp(-step * 4));
    cam.pitch = freePitch;
    cam.y = freeY;

    const dx = Math.sin(cam.yaw), dz = Math.cos(cam.yaw);
    const gap = (pitch: number, y: number) => {
      const span = Math.cos(pitch), eye = y + Math.sin(pitch) * cam.far;
      return field.clearance(cam.x + dx * span * cam.far, eye, cam.z + dz * span * cam.far) - eye;
    };
    // Follow the orbit upwards until the eye clears the obstacle. Refine
    // that crossing to keep the focus and zoom even beside a tall trunk.
    let blocked = gap(freePitch, freeY);
    if (blocked > 0) {
      let lo = freePitch;
      while (cam.pitch < ceiling && blocked > 0) {
        lo = cam.pitch;
        cam.pitch = Math.min(ceiling, cam.pitch + .06);
        blocked = gap(cam.pitch, freeY);
      }
      if (blocked > 0) {
        // A roof above the entire arc also needs a vertical translation.
        cam.y += blocked + 1e-6;
      } else for (let i = 0; i < 11; i++) {
        const mid = (lo + cam.pitch) * .5;
        if (gap(mid, freeY) > 0) lo = mid;
        else cam.pitch = mid;
      }
    }
    // Rise immediately for safety. Ease back when the path opens, unless
    // the intermediate pose would intersect another branch or ledge.
    const pitch = ease(Math.max(cam.pitch, Math.min(ceiling, freePitch + tilt)), cam.pitch, amount);
    const y = ease(Math.max(cam.y, freeY + lift), cam.y, amount);
    if ((pitch !== cam.pitch || y !== cam.y) && gap(pitch, y) <= 0) {
      cam.pitch = pitch;
      cam.y = y;
    }
    this.last = { pitch: cam.pitch, y: cam.y, freePitch, freeY };
  }
}
