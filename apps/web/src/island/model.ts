// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** Voxels of height, and units in one voxel of height or of water. */
export const Y = 256;
export const unit = 96;
export const sea = 64;
export const blockSide = 32;
/** A changed block: its number, what changed, then 16 bytes for each column. */
export const blockBytes = 8 + blockSide * blockSide * 16;
/** A changed tile: its number, its brick, then 512 voxels. */
export const tileBytes = 8 + 512;
export const partBytes = 32;
export const beastInts = 12;
export const ticksPerSecond = 30;
export const day = 7200;
export const daylight = 5040;
export const cities = [
  ["Shanghai", "shanghai"], ["New York", "new-york"],
  ["San Francisco", "san-francisco"], ["San Juan", "san-juan"],
] as const;

export function cityId(search: string): number {
  const slug = new URLSearchParams(search).get("city");
  return cities.findIndex(([, name]) => name === slug) + 1;
}

// Construction counters and camera targets, then x, y, z and progress for each robot.
export const robotLimit = 36;
export const districtOffset = 20 + robotLimit * 4;
export const bayOffset = districtOffset + 9 * 2 + 3;
export const urbanInts = bayOffset + 8;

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
  snow: 10,
  trees: 11,
  rain: 12,
  fire: 13,
  lava: 14,
  parts: 15,
  busy: 16,
  quake: 17,
  storm: 18,
  eruption: 19,
  bricks: 20,
  deer: 26,
  birds: 27,
  fish: 28,
  beasts: 29,
  side: 30,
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
  slab: 8,
  timber: 9,
  glass: 10,
  pave: 11,
  remove: 12,
  lightning: 20,
  earthquake: 21,
  storm: 22,
  eruption: 23,
  wind: 24,
} as const;

export interface Kernel {
  readonly memory: WebAssembly.Memory;
  start(seed: number, shift: number, city?: number, modern?: number): void;
  civic?(elapsed: number, housing: number, crews: number, reserve: number, expand: number, pressure: number, demand: number, mobility: number): void;
  pulse?(): number;
  future?(years: number): void;
  urban?(): number;
  drainage(start: number): void;
  step(): void;
  survey(x: number, z: number): number;
  refresh(): void;
  pending(): number;
  look(): void;
  command(kind: number, x: number, y: number, z: number, r: number): void;
  digest(): number;
  drift(): number;
  roof(): number;
  /** For every 4 by 4 columns, the highest voxel and the highest ground. */
  tops(): number;
  glow(): number;
  sky(): number;
  parts(): number;
  beasts(): number;
  stat(): number;
  event(): number;
  pack(blocks: number, tiles: number, x: number, z: number): number;
  packed(): number;
  ground(x: number, z: number): number;
  pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number;
  hit(): number;
}

export type V3 = readonly [number, number, number];
export type Ray = readonly [number, number, number, number, number, number];
export type Command =
  | { t: "start"; seed: number; shift: number; city?: number; journey?: import("./journal").Journey }
  | { t: "refresh"; generation: number }
  | { t: "save" }
  | { t: "policy"; policy: import("./civic-types").CivicPolicy }
  | { t: "year" }
  | { t: "seek" }
  | { t: "run"; rate: number }
  | { t: "act"; kind: number; x?: number; z?: number; stroke?: number }
  | { t: "paint"; kind: number; r: number; ray: Ray; stroke?: number }
  /** The point the camera circles, the camera itself, and what the pointer is over. */
  | { t: "gaze"; at: V3; eye: V3; ray: Ray | null }
  | { t: "ticks"; n: number }
  | { t: "check" }
  | { t: "drawn"; buffer: ArrayBuffer };
export interface View {
  t: "view";
  generation: number;
  /** Every array below, in one buffer that is handed back after drawing. */
  buffer: ArrayBuffer;
  blocks: number;
  tiles: number;
  parts: number;
  beasts: number;
  roof: number;
  stat: Int32Array;
  event: Int32Array;
  survey: Int32Array;
  urban?: Int32Array;
  civic?: import("./civic-types").CivicReport;
  policy?: import("./civic-types").CivicPolicy;
  elapsed?: number;
  tempo?: number;
  launchAge?: number;
  edits: number;
  aim: V3 | null;
  /** The height of the ground or water under the point the camera circles. */
  level: number;
  /** The highest ground near the camera, in voxels. */
  under: number;
  left: boolean;
  /** Milliseconds for the last tick. */
  cost: number;
}
export type Reply = View
  | { t: "journal"; edits: import("./journal").Edit[]; tick: number; history?: import("./journal").CityAction[] }
  | { t: "limit" }
  | { t: "stopped"; launched: boolean }
  | { t: "progress"; percent: number }
  | { t: "failed"; message: string } | { t: "checked"; drift: number; digest: number };

/** Bytes of the pyramid of highest points: one for each 4 by 4 columns, then each level above. */
export function roofBytes(side: number): number {
  let n = 0;
  for (let s = side / 4; s >= 8; s /= 2) n += s * s;
  return n;
}
/** Where each part of a view starts in its buffer. Parts with integers stay aligned. */
export function layout(v: { blocks: number; tiles: number; parts: number; beasts: number; roof: number; side: number }) {
  const tiles = v.blocks * blockBytes, sky = tiles + v.tiles * tileBytes;
  const glow = sky + (v.side / 32) ** 2 * 16 * 4, parts = glow + (v.side / 8) ** 2;
  const beasts = parts + v.parts * partBytes, roof = beasts + v.beasts * beastInts * 4;
  return { blocks: 0, tiles, sky, glow, parts, beasts, roof, tops: roof + v.roof, size: roof + v.roof + v.side ** 2 / 8 };
}

/** Sand, soil and water land on the surface. Everything else acts where it was aimed. */
export function brush(hit: ArrayLike<number>, kind: number = Act.dig): [number, number, number] {
  const x = hit[0]! >> 8, y = hit[1]! >> 8, z = hit[2]! >> 8;
  // Face edits need the actual hit, even above the limit for terrain brushes.
  if (kind === Act.remove) return [x, y, z];
  if (kind >= Act.slab && kind <= Act.glass) {
    if (hit[3] === 2) return [x + hit[4]!, y + hit[5]!, z + hit[6]!];
    return [x, Math.round(hit[1]! / 256), z];
  }
  return [x, Math.min(Y - 4, y), z];
}

/** The time of day on the island. The sun is up for the first 5,040 of 7,200 ticks. */
export function clock(time: number): string {
  const hour = time < daylight ? 6 + (time / daylight) * 12 : 18 + ((time - daylight) / (day - daylight)) * 12;
  const minutes = Math.floor(hour * 6 + 1e-9) * 10;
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

/** Columns along one edge, as a power of two. Phones get a quarter of the land. */
export function shiftOf(search: string, small: boolean): number {
  const n = Math.log2(Number(new URLSearchParams(search).get("size")));
  return Number.isInteger(n) && n >= 10 && n <= 11 ? n : small ? 10 : 11;
}
