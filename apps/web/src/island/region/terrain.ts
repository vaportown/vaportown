// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { inverse } from "./coordinates";
import { oceanBeachHeight } from "./beach-sites";
import type { Lidar } from "./lidar";

// USGS 3DEP elevation with a Census TIGER/Line water mask.
// scripts/island/region/terrain.py generates the two grids, in this order.
const region = { x: -80_000, z: -104_000, width: 3841, height: 4481, spacing: 50, precision: 2 };
const city = { x: -12_000, z: -4000, width: 1801, height: 1601, spacing: 10, precision: 4 };
type Grid = typeof region;

function decode(data: DataView, offset: number, grid: Grid) {
  const pixels = new Int16Array(grid.width * grid.height);
  for (let row = 0, i = 0; row < grid.height; row++) {
    let delta = 0;
    for (let column = 0; column < grid.width; column++, i++) {
      delta += data.getInt16(offset + i * 2, true);
      const value = row ? delta + pixels[i - grid.width]! : delta;
      if (value < -3 * grid.precision || value > 2000 * grid.precision) {
        throw new Error("Invalid Bay Area elevation");
      }
      pixels[i] = value;
    }
  }
  return pixels;
}

function sample(grid: Grid, pixels: Int16Array, x: number, z: number) {
  const u = (x - grid.x) / grid.spacing, v = (z - grid.z) / grid.spacing;
  const col = Math.min(grid.width - 2, Math.floor(u));
  const row = Math.min(grid.height - 2, Math.floor(v));
  const i = row * grid.width + col, j = i + grid.width;
  const north = pixels[i]! + (u - col) * (pixels[i + 1]! - pixels[i]!);
  const south = pixels[j]! + (u - col) * (pixels[j + 1]! - pixels[j]!);
  return (north + (v - row) * (south - north)) / grid.precision;
}

export class Terrain {
  survey?:Lidar;
  private constructor(private readonly base: Int16Array, private readonly inset: Int16Array) {}

  static async load(): Promise<Terrain> {
    return Terrain.from(await fetch("/world-data/terrain-v1.bin",{signal:AbortSignal.timeout(30000)}));
  }

  static async from(response: Response): Promise<Terrain> {
    if (!response.ok || !response.body) throw new Error("Could not load Bay Area terrain");
    const bytes = new Uint8Array(2 * (region.width * region.height + city.width * city.height));
    const reader = response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) {
        await reader.cancel();
        throw new Error("Oversized Bay Area terrain");
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== bytes.length) throw new Error("Incomplete Bay Area terrain");
    const data = new DataView(bytes.buffer);
    return new Terrain(decode(data, 0, region), decode(data, 2 * region.width * region.height, city));
  }

  /** Metres. Positive land, synthetic floor under the bay and Pacific. */
  height(x: number, z: number): number {
    let h=this.overviewHeight(x,z);
    if(h>1.5 && this.survey?.active){
      const p=inverse(x,z);
      // The bay plane follows the tide. Keep the mapped edge of levees
      // and piers even when the lidar contains negative elevations.
      const measured=Math.max(1.5,this.survey.sample(p.lon,p.lat,h));
      h+=Math.min(1,h-1.5)*(measured-h);
    }
    return oceanBeachHeight(x,z,h);
  }

  // The regional map is baked over several frames. Its 62.5 m texels
  // must stay independent of the current neighbourhood's tile arrivals.
  overviewHeight(x: number, z: number): number {
    if (!(x >= region.x && x <= 112_000 && z >= region.z && z <= 120_000)) return -3;
    // Blend over two regional cells so crossing the inset edge never steps.
    const edge = Math.min(x - city.x, 6000 - x, z - city.z, 12_000 - z);
    if (edge >= 100) return sample(city, this.inset, x, z);
    const coarse = sample(region, this.base, x, z);
    if (edge <= 0) return coarse;
    const t = edge / 100;
    return coarse + t*t*(3 - 2*t) * (sample(city, this.inset, x, z) - coarse);
  }
}

export type TerrainSource = Pick<Terrain, "height"> & Partial<Pick<Terrain, "overviewHeight">>;
