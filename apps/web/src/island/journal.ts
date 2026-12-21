// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Act, cities, Y, type Kernel } from "./model";
import { validPolicy, type CivicPolicy } from "./civic-types";

/** Save the accepted commands in world coordinates. A pointer ray would land
 * somewhere else after changing the camera or the screen size. */
export type Edit = [tick: number, kind: number, x: number, y: number, z: number, radius: number, stroke: number];
/** Edit count breaks ties between tool strokes and decisions while paused. */
export interface CityAction {
  tick: number;
  edits: number;
  change: CivicPolicy | "year";
}
export const historyLimit = 8192;
export const yearLimit = 200;
export const canJump = (log: CityAction[]) =>
  log.length < historyLimit && log.filter(a => a.change === "year").length < yearLimit;
export interface Journey {
  version: 1;
  seed: number;
  shift: number;
  city?: number;
  tick: number;
  /** Street drainage is active on steps strictly after this tick. */
  drainage: number;
  edits: Edit[];
  /** Absence selects the original city generator, including on a second save. */
  history?: CityAction[];
  /** An expanded street plan must be replayed with the same generator. */
  streets?: 2;
  vehicles: unknown;
}

export function cityEdition(city: number, j?: Journey | null) {
  if (city !== 3) return 0;
  if (!j) return 2;
  return j.history ? j.streets ?? 1 : 0;
}

export const dawn = 1500;
/** A tab can visit a fresh version of the same city while keeping a
 * different saved run. Only offer a checkpoint from this history. */
export function precedesYear(before: Journey | null, after: Journey | null) {
  if (!before?.history || !after?.history || after.streets !== before.streets) return false;
  const action = after.history[before.history.length];
  return action?.change === "year" && action.tick === before.tick && action.edits === before.edits.length &&
    JSON.stringify(after.history.slice(0, before.history.length)) === JSON.stringify(before.history) &&
    JSON.stringify(after.edits.slice(0, action.edits)) === JSON.stringify(before.edits);
}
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
    if (j.streets !== undefined && (j.streets !== 2 || !j.history)) return null;
    if (!Array.isArray(j.edits) || j.edits.length > 80_000) return null;
    let last = dawn;
    for (const row of j.edits) {
      if (!Array.isArray(row) || row.length !== 7 || !row.every(Number.isSafeInteger)) return null;
      const [tick, kind, x, y, z, radius, stroke] = row;
      if (tick < last || tick > j.tick || !actions.has(kind) || y < 0 || y >= Y || radius < 0 || radius > 24 || stroke < 0) return null;
      if (kind === Act.wind ? Math.max(Math.abs(x), Math.abs(z)) > 32 : x < 0 || z < 0 || x >= 2 ** shift || z >= 2 ** shift) return null;
      last = tick;
    }
    if (j.history !== undefined) {
      if (city !== 3 || !Array.isArray(j.history) || j.history.length > historyLimit) return null;
      let previous = 0, years = 0;
      last = dawn;
      for (const { tick, edits, change } of j.history) {
        if (!Number.isSafeInteger(tick) || tick < last || tick > j.tick ||
            !Number.isSafeInteger(edits) || edits < previous || edits > j.edits.length ||
            (edits && j.edits[edits - 1]![0] > tick) ||
            (edits < j.edits.length && j.edits[edits]![0] < tick)) return null;
        if (change === "year" ? ++years > yearLimit : !validPolicy(change)) return null;
        previous = edits;
        last = tick;
      }
    }
    return j;
  } catch { return null; }
}

/** Retain the tick of each edit and the intervals between storms. Advance in
 * batches so the page can show progress or interrupt a long return trip. */
export function playback(w: Kernel, j: Journey, city?: { step(): void; apply(action: CityAction): void }) {
  if (j.history && !city) throw Error("This save needs the San Francisco simulation.");
  w.drainage(j.drainage);
  let tick = dawn, index = 0, decision = 0;
  return () => {
    for (;;) {
      const action = j.history?.[decision];
      if (action?.tick === tick && action.edits === index) {
        city!.apply(action);
        decision++;
        continue;
      }
      if (index === j.edits.length || j.edits[index]![0] !== tick) break;
      const [, kind, x, y, z, r] = j.edits[index++]!;
      w.command(kind, x, y, z, r);
    }
    if (tick === j.tick) return true;
    if (city) city.step();
    else w.step();
    tick++;
    return false;
  };
}

export function undo(j: Journey): Journey {
  const stroke = j.edits.at(-1)?.[6];
  let n = j.edits.length;
  while (n && j.edits[n - 1]![6] === stroke) n--;
  const next = { ...j, edits: j.edits.slice(0, n) };
  if (j.history) next.history = j.history.map(a => ({ ...a, edits: Math.min(n, a.edits) }));
  return next;
}
