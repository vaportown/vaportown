// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { blockBytes, blockSide, layout, sea, tileBytes, unit, Y, type View } from "./model";
import type { Terrain } from "./rides";

/** Find the top face of the remaining structure inside its design envelope. */
export function structureTop(field: Pick<Terrain, "voxel">, x: number, z: number, low: number, high: number, radius = 0) {
  for (let y = high; y >= low; y--) {
    for (let a = x - radius; a <= x + radius; a++) for (let b = z - radius; b <= z + radius; b++) {
      const m = field.voxel(a, y, b);
      if (m >= 16 && m <= 31) return y + 1;
    }
  }
  return low;
}

/** The last terrain sent to the GPU. The renderer and wheels see the same edit,
 * even when a region takes more than one frame to arrive from the worker. */
export class Ground implements Terrain {
  private readonly blocks: Int16Array[];
  private readonly cover: Uint8Array[];
  private readonly tiles = new Map<number, Uint8Array>();
  // Only the San Francisco directory needs to know which roofs have moved.
  private touched?: Uint32Array;
  private revision = 0;
  readonly side: number;
  constructor(side: number) {
    this.side = side;
    this.blocks = new Array((side / blockSide) ** 2);
    this.cover = new Array(this.blocks.length);
  }
  /** A refresh sends all columns but omits empty tiles. An interrupted
   * deletion must disappear even if its delta never reached the page. */
  clearTiles() {
    this.tiles.clear();
    this.touched?.fill(++this.revision);
  }

  roofRevision(x: number, z: number, r: number) {
    const t = this.side / 8;
    let newest = 0;
    for (let j = (z - r) >> 3; j <= (z + r) >> 3; j++)
      for (let i = (x - r) >> 3; i <= (x + r) >> 3; i++)
        newest = Math.max(newest, this.touched?.[j * t + i] ?? 0);
    return newest;
  }

  take(v: View) {
    const bytes = new Uint8Array(v.buffer), words = new Uint32Array(v.buffer);
    for (let i = 0; i < v.blocks; i++) {
      const base = i * blockBytes, k = words[base / 4]!, bits = words[base / 4 + 1]!;
      if (bits & 1) (this.blocks[k] ??= new Int16Array(4096)).set(new Int16Array(v.buffer, base + 8, 4096));
      if (bits & 2) (this.cover[k] ??= new Uint8Array(4096)).set(bytes.subarray(base + 8200, base + 12296));
    }
    const offset = layout({ ...v, side: this.side }).tiles;
    if (v.civic) this.touched ??= new Uint32Array((this.side / 8) ** 2);
    if (v.tiles) this.revision++;
    for (let i = 0; i < v.tiles; i++) {
      const base = offset + i * tileBytes, k = words[base / 4]!;
      if (this.touched) this.touched[k % this.touched.length] = this.revision;
      if (!words[base / 4 + 1]) this.tiles.delete(k);
      else {
        let tile = this.tiles.get(k);
        if (!tile) this.tiles.set(k, tile = new Uint8Array(512));
        tile.set(bytes.subarray(base + 8, base + tileBytes));
      }
    }
  }
  voxel(x: number, y: number, z: number) {
    if (x < 0 || x >= this.side || z < 0 || z >= this.side || y < 0 || y >= Y) return 0;
    const t = this.side / 8, tile = this.tiles.get((x >> 3) + t * ((z >> 3) + t * (y >> 3)));
    return tile?.[(x & 7) | ((y & 7) << 3) | ((z & 7) << 6)] ?? 0;
  }
  private block(x: number, z: number) { return (x >> 5) + (z >> 5) * (this.side / blockSide); }
  private offset(x: number, z: number) { return ((x & 31) + (z & 31) * 32) * 4; }
  surface(x: number, z: number) {
    const end = this.side - 1;
    x = Math.max(0, Math.min(end, x));
    z = Math.max(0, Math.min(end, z));
    const a = x | 0, b = z | 0, dx = x - a, dz = z - b;
    const cover = this.cover[this.block(a, b)], at = this.offset(a, b);
    let ground = 0, level = 0, fill = 0, total = 0, wet = 0, flowX = 0, flowZ = 0;
    for (let i = 0; i < 4; i++) {
      const u = Math.min(end, a + (i & 1)), v = Math.min(end, b + (i >> 1));
      const col = this.blocks[this.block(u, v)], k = this.offset(u, v);
      const weight = (i & 1 ? dx : 1 - dx) * (i & 2 ? dz : 1 - dz);
      const g = (col?.[k] ?? sea * unit) / unit, w = col?.[k + 1] ?? 0;
      ground += g * weight;
      if (w > 0) {
        const h = g + w / unit;
        level += weight * h;
        total += h;
        wet++;
        const gain = weight * 30 / (16 * Math.max(unit, w));
        flowX += col![k + 2]! * gain;
        flowZ += col![k + 3]! * gain;
      } else fill += weight;
    }
    const depth = wet ? level + (total / wet) * fill - ground : 0;
    return { ground, water: depth > 0.16 ? depth : 0, flowX, flowZ, road: (cover?.[at + 1] ?? 0) >> 4, sand: (cover?.[at] ?? 0) / 255 };
  }
  /** Anchor the orbit to the bed through passing shallows. This cubic
   * joins a flat half-voxel margin to the water surface at depth two,
   * matching the slope at both ends. It stays within .64 of the surface,
   * leaving at least .76 of the eye's 1.4 voxels of clearance. */
  orbitLevel(x: number, z: number) {
    const { ground, water } = this.surface(x, z);
    if (water <= .5) return ground;
    if (water >= 2) return ground + water;
    const t = (water - .5) / 1.5;
    return ground + t * t * (4.5 - 2.5 * t);
  }

  /** Leave space around the eye so that a wall or leaf cannot graze the lens.
   * Scan all touched columns together. As the floor rises, keep checking for
   * the rest of the crown, including across small gaps between branches. */
  clearance(x: number, y: number, z: number) {
    const r = .38;
    if (x < -r || z < -r || x >= this.side + r || z >= this.side + r) return sea + 1;
    let h = this.orbitLevel(x, z);
    for (let i = 0; i < 4; i++) {
      h = Math.max(h, this.orbitLevel(x + (i & 1 ? r : -r), z + (i & 2 ? r : -r)));
    }
    h += 1.4;
    const left = Math.floor(x - r), right = Math.floor(x + r);
    const back = Math.floor(z - r), front = Math.floor(z + r);
    for (let k = Math.floor(Math.max(h - 1.4, y - 1)); k < Math.min(Y, Math.max(y, h) + 3); k++) {
      for (let v = back; v <= front; v++) for (let u = left; u <= right; u++) {
        const m = this.voxel(u, k, v);
        if (m > 1 && m < 32) h = Math.max(h, k + 2);
      }
    }
    return h;
  }
}

/** Pick a view from across the harbor. Test a band of sight lines through
 * the foreground, since the center ray can slip between two tree crowns. */
export function overlook(field: Ground, x: number, z: number, portrait: boolean) {
  const y = field.surface(x,z).ground + 10, far = portrait ? 158 : 215;
  let best = -Infinity, yaw = 0, pitch = .6;
  for (let i = 0; i < 24; i++) {
    const turn = i * Math.PI / 12 + .095, a = Math.sin(turn), b = Math.cos(turn);
    for (const tilt of [.31, .42, .56, .75]) {
      const span = Math.cos(tilt) * far, rise = Math.sin(tilt) * far;
      let score = 40 - tilt * 30 - 6 * Math.abs(Math.abs(a) - .68);
      for (const side of [-.25, -.11, 0, .11, .25]) {
        for (let d = .99; d >= .28; d -= .025) {
          const u = x + span * (a * d + b * side * (1 - d)), v = z + span * (b * d - a * side * (1 - d));
          if (u < 0 || v < 0 || u >= field.side || v >= field.side) { score += .018; continue; }
          const h = field.surface(u, v);
          if (h.water > 1) score += .055;
          const alt = y + rise * d - 2;
          if (h.ground > alt || field.voxel(u, alt, v) || field.voxel(u, alt + 3, v)) {
            score -= 30 * d;
            break;
          }
        }
      }
      if (score > best) { best = score; yaw = turn; pitch = tilt; }
    }
  }
  return { yaw, pitch, far, x, y, z };
}
