// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const X = 384;
export const Y = 128;
export const Z = 384;
export const TX = X / 8;
export const TY = Y / 8;
export const TZ = Z / 8;
export const tiles = TX * TY * TZ;
/** A changed tile: its index, then 512 voxels of material and state. */
export const tileBytes = 4 + 1024;
export const partBytes = 32;
export const beastInts = 12;
export const ticksPerSecond = 30;

/** Positions in the counters that `look` fills. */
export const Stat = {
  tick: 0,
  time: 1,
  sun: 2,
  windX: 3,
  windZ: 4,
  sea: 5,
  ground: 6,
  plants: 7,
  vapor: 8,
  cloud: 9,
  rain: 10,
  trees: 11,
  fire: 13,
  parts: 15,
  quake: 17,
  drift: 21,
  deer: 26,
  birds: 27,
  fish: 28,
  beasts: 29,
} as const;

export const Act = {
  dig: 0,
  sand: 1,
  water: 2,
  soil: 3,
  rock: 4,
  fire: 5,
  lava: 6,
  seeds: 7,
  lightning: 20,
  earthquake: 21,
  storm: 22,
  eruption: 23,
  wind: 24,
} as const;

export interface Kernel {
  readonly memory: WebAssembly.Memory;
  start(seed: number): void;
  step(): void;
  look(): void;
  command(kind: number, x: number, y: number, z: number, r: number): void;
  digest(): number;
  cells(): number;
  skin(): number;
  sheet(): number;
  parts(): number;
  beasts(): number;
  stat(): number;
  event(): number;
  pack(): number;
  packed(): number;
  pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number;
  hit(): number;
}

export type Ray = readonly [number, number, number, number, number, number];
export type Command =
  | { t: "start"; seed: number }
  | { t: "run"; rate: number }
  | { t: "act"; kind: number; x?: number; z?: number }
  | { t: "paint"; kind: number; r: number; ray: Ray }
  | { t: "aim"; ray: Ray | null }
  | { t: "ticks"; n: number }
  | { t: "drawn"; sheet: ArrayBuffer; skin: ArrayBuffer };
export interface View {
  t: "view";
  /** Every voxel, sent once at the start. */
  all: ArrayBuffer | null;
  packed: ArrayBuffer;
  changed: number;
  sheet: ArrayBuffer;
  skin: ArrayBuffer;
  parts: ArrayBuffer;
  beasts: ArrayBuffer;
  stat: Int32Array;
  event: Int32Array;
  aim: readonly [number, number, number] | null;
  /** Milliseconds for the last tick. */
  cost: number;
}
export type Reply = View | { t: "failed"; message: string };

/** Painting water and sand starts above the surface so it has room to fall. */
export function brush(kind: number, r: number, hit: ArrayLike<number>): [number, number, number] {
  const inside = kind === Act.dig || kind === Act.fire || kind === Act.seeds;
  const at = inside ? 0 : 3;
  const lift = kind === Act.sand || kind === Act.water ? r + 6 : 0;
  return [hit[at]!, Math.min(Y - r - 2, hit[at + 1]! + lift), hit[at + 2]!];
}

/** The time of day on the island. The sun is up for the first 2,160 of 3,600 ticks. */
export function clock(time: number): string {
  const hour = time < 2160 ? 6 + (time / 2160) * 12 : 18 + ((time - 2160) / 1440) * 12;
  const minutes = Math.floor(hour * 6) * 10;
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Links from before the characters moved keep their pose and their query. */
export function characterLink(search: string, hash: string): string | null {
  return /^#m[123]\./.test(hash) || new URLSearchParams(search).get("model") === "scan"
    ? `/world/characters/${search}${hash}`
    : null;
}

export function seedOf(search: string): number {
  const n = Number(new URLSearchParams(search).get("seed"));
  return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : 1;
}
