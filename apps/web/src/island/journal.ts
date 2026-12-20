// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Act, cities, Y, type Kernel } from "./model";

/** Save the accepted commands in world coordinates. A pointer ray would land
 * somewhere else after changing the camera or the screen size. */
export type Edit = [tick: number, kind: number, x: number, y: number, z: number, radius: number, stroke: number];
export interface Journey {
  version: 1;
  seed: number;
  shift: number;
  city?: number;
  tick: number;
  /** Street drainage is active on steps strictly after this tick. */
  drainage: number;
  edits: Edit[];
  vehicles: unknown;
}

export const dawn = 1500;
export const saveKey = (seed: number, shift: number, city = 0) =>
  `vapor.island.1.${shift}.${seed}` + (city ? `.city.${city}` : "");
const actions = new Set<number>(Object.values(Act));

export function readJourney(raw: string | null, seed: number, shift: number, city = 0): Journey | null {
  if (!raw || raw.length > 4_000_000) return null;
  try {
    const j = JSON.parse(raw) as Journey;
    if (!Number.isInteger(city) || city < 0 || city > cities.length || (j.city === undefined ? 0 : j.city) !== city) return null;
    if (j.version !== 1 || j.shift !== shift || j.seed !== seed || !Number.isSafeInteger(j.tick) || j.tick < dawn || j.tick > 2 ** 31 - 1) return null;
    // Replay older saves under their original rules through the saved tick.
    // Preserve that boundary even after the player advances and saves again.
    if (!Object.hasOwn(j, "drainage")) j.drainage = j.tick;
    if (!Number.isSafeInteger(j.drainage) || (j.drainage !== 0 && (j.drainage < dawn || j.drainage > j.tick))) return null;
    if (!Array.isArray(j.edits) || j.edits.length > 80_000) return null;
    let last = dawn;
    for (const row of j.edits) {
      if (!Array.isArray(row) || row.length !== 7 || !row.every(Number.isSafeInteger)) return null;
      const [tick, kind, x, y, z, radius, stroke] = row;
      if (tick < last || tick > j.tick || !actions.has(kind) || y < 0 || y >= Y || radius < 0 || radius > 24 || stroke < 0) return null;
      if (kind === Act.wind ? Math.max(Math.abs(x), Math.abs(z)) > 32 : x < 0 || z < 0 || x >= 2 ** shift || z >= 2 ** shift) return null;
      last = tick;
    }
    return j;
  } catch { return null; }
}

/** Retain the tick of each edit and the intervals between storms. Advance in
 * batches so the page can show progress or interrupt a long return trip. */
export function playback(w: Kernel, j: Journey) {
  w.drainage(j.drainage);
  let tick = dawn, index = 0;
  return () => {
    while (index < j.edits.length && j.edits[index]![0] === tick) {
      const [, kind, x, y, z, r] = j.edits[index++]!;
      w.command(kind, x, y, z, r);
    }
    if (tick === j.tick) return true;
    w.step();
    tick++;
    return false;
  };
}

export function undo(j: Journey): Journey {
  const stroke = j.edits.at(-1)?.[6];
  let n = j.edits.length;
  while (n && j.edits[n - 1]![6] === stroke) n--;
  return { ...j, edits: j.edits.slice(0, n) };
}
