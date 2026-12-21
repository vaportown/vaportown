// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { bayOffset } from "./model";
import type { Camera } from "./render";

// Fictional learning curve. Each doubling of operating experience reduces
// the next dispatch's grid load by about a fifth. Integer milestones keep
// replay independent of platform math. Parked taxis earn no experience.
export function taxiLoad(shifts: number) {
  const costs = [24, 19, 15, 12, 10, 8, 6];
  const doublings = 31 - Math.clz32(1 + Math.floor(shifts / 40));
  return costs[Math.min(costs.length - 1, doublings)]!;
}

export function flightTechnology(shifts: number) {
  return Math.floor((24 - taxiLoad(shifts)) * 100 / 18);
}

export const phases = ["", "Reclaimed island", "Tidal spire", "North lagoon", "South lagoon",
  "Lower gardens", "Upper gardens", "Sky crossings", "Aerial district"] as const;

// Floating workshops and homes connect to the same labor and housing
// markets as the peninsula. The central monument houses no residents.
export function bayCapacity(phase: number) {
  const docks = Math.min(2, Math.max(0, phase - 2)), gardens = Math.max(0, phase - 4);
  return { homes: docks * 175 + gardens * 280, jobs: docks * 240 + gardens * 90 };
}

export const landings = ["", "North lagoon", "Lower gardens", "Sky crossings", "Solar halo"];
export const bayStops = (phase: number) => 1 + Number(phase >= 3) + Number(phase >= 5) + Number(phase >= 7) + Number(phase >= 8);

export function bayView(u: Int32Array, side: number, aspect: number, angle: number, landing = 0): Camera {
  const x = u[bayOffset + 1]!, base = u[bayOffset + 2]!, z = u[bayOffset + 3]!;
  const phase = u[bayOffset]!, height = Math.max(44, u[bayOffset + 4]! - base);
  const wide = aspect >= 1, scale = side / 1024;
  const radius = (phase <= 2 ? 47 : 133) * scale;
  const span = Math.tan((wide ? 23 : 30) * Math.PI / 180);
  // Local views approach from the open side of the lagoon. The camera
  // can see the underside of the bridges and then climb to the crown.
  const close = (dx: number, dy: number, dz: number, yaw: number, pitch: number, width: number): Camera =>
    ({ x: x + dx * scale, y: base + dy, z: z + dz * scale, yaw: yaw + .4 * angle, pitch,
      far: Math.max(69, width * scale / (span * Math.min(1.1, aspect))) });
  if (landing === 1) return close(-10, 14, -80, 2.37, .23, 28);
  if (landing === 2) return close(6, 75, 92, .69, .21, 30);
  if (landing === 3) return close(20, 128, 35, 1.47, .22, 33);
  if (landing === 4) return close(2, 151, 2, 1.32, .16, 39);
  return { x, y: base + height * .49, z, yaw: 1.43 + angle, pitch: phase <= 2 ? .44 : phase < 6 ? .34 : .2,
    far: Math.max(150, height * .96 / span, radius / (span * Math.min(1.35, Math.max(.44, aspect)))) };
}
