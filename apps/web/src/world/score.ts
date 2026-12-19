// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { bound, frameCount, rate } from "./model";
import type { View } from "./render";

export type Settings = View & { mode: number; physics: boolean; rig: boolean; level: number };
export function initial(): Settings {
  return {
    yaw: 0.33,
    tilt: 0.145,
    zoom: 1,
    focus: 0,
    light: 0,
    time: 0.15,
    breeze: 0.77,
    costume: 0,
    split: 0,
    mode: 1,
    physics: true,
    rig: false,
    level: 8,
  };
}

const tau = 2 * Math.PI;
export const angle = (r: number) => r - tau * Math.floor((r + Math.PI) / tau);

// Link state is all integers. Reject the entire pose if any component is
// missing, has the wrong unit, or exceeds the limits of the local controls.
export const frameAt = (time: number) => bound(Math.round(time * rate), 0, frameCount - 1);

export function encode(v: Settings) {
  return (
    "#m1." +
    [
      v.level,
      v.focus,
      v.mode,
      v.costume,
      Number(v.physics),
      Number(v.rig),
      v.light,
      Math.round(100 * v.breeze),
      Math.round(100 * v.split),
      Math.round(100 * v.zoom),
      bound(Math.round(angle(v.yaw) * 1000), -3141, 3141),
      Math.round(1000 * v.tilt),
      frameAt(v.time),
    ].join(".")
  );
}
export function decode(hash: string): Settings | null {
  if (hash.length > 84 || !hash.startsWith("#m1.")) return null;
  const values = hash.slice(4).split(".");
  if (values.length !== 13 || !values.every((x) => /^(0|-?[1-9][0-9]{0,3})$/.test(x))) return null;
  const n = values.map(Number);
  const bounds = [
    [6, 12],
    [0, 2],
    [0, 2],
    [0, 2],
    [0, 1],
    [0, 1],
    [0, 1],
    [0, 100],
    [0, 100],
    [60, 270],
    [-3141, 3141],
    [-350, 1000],
    [0, frameCount - 1],
  ] as const;
  if (!bounds.every(([a, b], i) => bound(n[i]!, a, b) === n[i])) return null;
  const cut = n[8]!;
  if (cut !== 0 && cut !== 100 && (cut < 5 || cut > 95)) return null;
  return {
    level: n[0]!,
    focus: n[1]!,
    mode: n[2]!,
    costume: n[3]!,
    physics: !!n[4],
    rig: !!n[5],
    light: n[6]!,
    breeze: n[7]! / 100,
    split: cut / 100,
    zoom: n[9]! / 100,
    yaw: n[10]! / 1000,
    tilt: n[11]! / 1000,
    time: n[12]! / rate,
  };
}

export function focus(v: Settings, index: number) {
  v.focus = index;
  v.tilt = index === 1 ? 0.027 : index === 2 ? 0.18 : 0.145;
  v.yaw = index === 1 ? -0.4 : index === 2 ? 0.6 : 0.33;
  v.zoom = 1;
}
