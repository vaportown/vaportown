// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { districtCenter } from "./atlas";
import type { Ground } from "./ground";
import { dawn } from "./journal";
import { Stat, ticksPerSecond, type V3, type View } from "./model";
import type { Camera } from "./render";
import { colony, Flocks, swarmBoxes } from "./sky-flocks";
import { Panels } from "./sky-parts";
import { pedestrianBoxes, pedestrians, resident } from "./sky-people";
import { launches, rocket, taxi, taxis, trafficBoxes } from "./sky-traffic";

export type SkySubject = "lina" | "colony" | "taxi" | "launch";
export const skyBoxes = pedestrianBoxes + trafficBoxes + swarmBoxes;
type Street = Pick<Ground, "surface" | "voxel" | "side">;

const secondsAt = (v: View, ahead: number) => (v.stat[Stat.tick]! - dawn + ahead) / ticksPerSecond;

/** Both the spectator and the instanced draw sample the same physical
 * tick. Advancing the civic clock changes assignments, never stride speed. */
export function skyTarget(subject: SkySubject, v: View, field: Street, ahead = 0, colonyIndex = 0): Camera {
  const seconds = secondsAt(v, ahead);
  switch (subject) {
    case "lina": {
      const { x, y, z } = resident(v, field, seconds);
      return {x, y: y + 1.13, z, yaw: 2.19, pitch: .164, far: 5.64};
    }
    case "colony": {
      const index = Number.isInteger(colonyIndex) && colonyIndex >= 0 && colonyIndex < v.civic!.colonies ? colonyIndex : 0;
      const {x, y, z, yaw, width} = colony(v, field.side, seconds, index);
      const district = districtCenter(v.urban!, v.civic!.flocks?.[index]?.district ?? index % 9);
      const inland = Math.atan2(district.x - field.side/2, district.z - field.side/2);
      const angle = index ? inland + .2*Math.sin(yaw) : 1.72 - yaw;
      return {x, y, z, yaw: angle, pitch: index ? .63 : .29, far: Math.max(74, 85 * width)};
    }
    case "taxi": {
      const {x, y, z, yaw} = taxi(v, field.side, seconds);
      return {x, y, z, yaw: -Math.PI/2 - yaw + .24, pitch: .275, far: 15.7};
    }
    case "launch": {
      const {x, y, z, track} = rocket(v, field.side, ahead);
      return {x, y, z, yaw: 1.08, pitch: .21 + .39*track, far: 62 + 45*track};
    }
  }
}

export class SkyLife {
  private readonly flocks = new Flocks();

  draw(v: View, ahead: number, out: Float32Array, eye: V3, field: Street, glider?: V3) {
    if (!v.urban || !v.civic) return 0;
    const p = new Panels(out), seconds = secondsAt(v, ahead);
    pedestrians(p, v, field, eye, seconds);
    this.flocks.draw(p, v, field.side, eye, seconds, glider);
    taxis(p, v, field.side, seconds, eye);
    launches(p, v, field.side, ahead);
    return p.count;
  }
}
