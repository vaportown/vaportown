// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// City and County of San Francisco, DataSF Building Footprints (PDDL).
// https://data.sf.gov/d/ynuv-fyni • See scripts/island/region/buildings.py.
export type Use="cafe"|"shop"|"public"|"hotel"|"transit"|"worship"|"museum"|"clinic"|"school"|"theatre";
export interface Building {
  openLight?:number;
  occupancy?:"residential"|"office"|"hotel"|"civic";
  wallColor?:number;
  roofColor?:number;
  roofShape?:"flat"|"gabled"|"hipped"|"pyramidal"|"skillion"|"dome";
  levels?:number;
  /** Absent on survey and custom geometry. Do not infer provenance from the value. */
  heightSource?:"fallback"|"levels"|"render"|"explicit";
  use?:Use;
  /** DataSF area_id, plus 200,000 per additional disjoint polygon. */
  id: number;
  /** Bounding box midpoint. A concave building can wrap around this point. */
  x: number;
  z: number;
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  /** Median LiDAR height above local ground in metres. */
  height: number;
  /** Absolute x,z pairs with positive signed area and implicit closing edge. */
  outline: number[];
  holes?: number[][];
  /** Mapped tiers above this foundation, each with its own thickness. */
  parts?: (Building & {base:number})[];
}

const cell = 256, units = 8, stride = 5;
const tile = (m: number) => Math.floor(m / cell);
const key = (i: number, j: number) => i + j * 1024;

export function distanceSquared(building: Pick<Building,"outline"|"holes">, x: number, z: number) {
  let best = Infinity, inside = false;
  function ring(points: number[]) {
    let ax = points[points.length - 2]!, az = points[points.length - 1]!;
    for (let i = 0; i < points.length; i += 2) {
      const bx = points[i]!, bz = points[i + 1]!;
      const dx = bx - ax, dz = bz - az;
      if ((az > z) !== (bz > z) && x < ax + dx * (z - az) / dz) inside = !inside;
      const t = Math.max(0, Math.min(1, ((x - ax)*dx + (z - az)*dz) / (dx*dx + dz*dz)));
      best = Math.min(best, (x - ax - t*dx)**2 + (z - az - t*dz)**2);
      ax = bx;
      az = bz;
    }
  }
  ring(building.outline);
  building.holes?.forEach(ring);
  return inside ? 0 : best;
}

// Index the compressed coordinates in place. Only a queried tile allocates
// JS objects and outlines, even when the camera crosses the entire city.
export class Buildings {
  readonly count: number;
  private readonly data: DataView;
  private readonly bounds: Int32Array;
  private readonly cells = new Map<number, number[]>();

  static async load(): Promise<Buildings> {
    const response = await fetch("/world-data/buildings-v1.bin",{signal:AbortSignal.timeout(30000)});
    if (!response.ok || !response.body) throw new Error("Could not load building footprints");
    const bytes = response.body.pipeThrough(new DecompressionStream("gzip"));
    return Buildings.decode(await new Response(bytes).arrayBuffer());
  }

  static decode(bytes: ArrayBuffer): Buildings {
    return new Buildings(new DataView(bytes));
  }

  private constructor(data: DataView) {
    const invalid = () => new Error("Invalid San Francisco footprint data");
    if (data.byteLength < 8 || data.byteLength > 24_000_000 || data.getUint32(0) !== 0x53464231) throw invalid();
    this.data = data;
    this.count = data.getUint32(4, true);
    if (!this.count || this.count > 200_000 || this.count * 26 > data.byteLength - 8) throw invalid();
    const bounds = this.bounds = new Int32Array(this.count * stride);
    let offset = 8;
    for (let k = 0; k < bounds.length; k += stride) {
      bounds[k] = offset;
      if (offset + 12 > data.byteLength || !data.getUint32(offset, true) || !data.getUint16(offset + 4, true)) throw invalid();
      const rings = data.getUint16(offset + 6, true);
      if (rings < 1 || rings > 32) throw invalid();
      const x = data.getInt16(offset + 8, true) * units, z = data.getInt16(offset + 10, true) * units;
      offset += 12;
      let west = Infinity, north = Infinity, east = -Infinity, south = -Infinity;
      for (let r = 0; r < rings; r++) {
        if (offset + 2 > data.byteLength) throw invalid();
        const n = data.getUint16(offset, true);
        offset += 2;
        if (n < 3 || n > 512 || offset + n * 4 > data.byteLength) throw invalid();
        let a = data.getUint16(offset + n * 4 - 4, true), b = data.getUint16(offset + n * 4 - 2, true);
        let area = 0;
        for (let i = 0; i < n; i++, offset += 4) {
          const u = data.getUint16(offset, true), v = data.getUint16(offset + 2, true);
          if (u >= 8192 || v >= 8192 || (u === a && v === b)) throw invalid();
          area += a*v - b*u;
          a = u;
          b = v;
          west = Math.min(west, x + u);
          north = Math.min(north, z + v);
          east = Math.max(east, x + u);
          south = Math.max(south, z + v);
        }
        if (r ? area >= 0 : area <= 0) throw invalid();
      }
      bounds[k + 1] = west;
      bounds[k + 2] = north;
      bounds[k + 3] = east;
      bounds[k + 4] = south;
      for (let i = tile(west / units); i <= tile(east / units); i++) {
        for (let j = tile(north / units); j <= tile(south / units); j++) {
          const id = key(i, j);
          const bucket = this.cells.get(id);
          if (bucket) bucket.push(k);
          else this.cells.set(id, [k]);
        }
      }
    }
    if (offset !== data.byteLength) throw invalid();
  }

  private read(k: number): Building {
    const data = this.data, bounds = this.bounds;
    let offset = bounds[k]!;
    const id = data.getUint32(offset, true), height = data.getUint16(offset + 4, true) / 100;
    const rings = data.getUint16(offset + 6, true);
    const ox = data.getInt16(offset + 8, true), oz = data.getInt16(offset + 10, true);
    offset += 12;
    function ring() {
      const n = data.getUint16(offset, true), points = new Array<number>(n * 2);
      offset += 2;
      for (let i = 0; i < points.length; i += 2, offset += 4) {
        points[i] = ox + data.getUint16(offset, true) / units;
        points[i + 1] = oz + data.getUint16(offset + 2, true) / units;
      }
      return points;
    }
    const minX = bounds[k + 1]! / units, minZ = bounds[k + 2]! / units;
    const maxX = bounds[k + 3]! / units, maxZ = bounds[k + 4]! / units;
    const building: Building = { id, height, minX, minZ, maxX, maxZ, x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, outline: ring() };
    if (rings > 1) building.holes = Array.from({ length: rings - 1 }, ring);
    return building;
  }

  /** Inclusive box intersection. Emit each building once from its first shared cell. */
  query(west: number, north: number, east: number, south: number): Building[] {
    const result: Building[] = [], b = this.bounds;
    if (!(west <= east && north <= south)) return result;
    // Signed 16-bit origins plus unsigned offsets under 1024 m.
    const left = Math.max(-128, tile(west)), right = Math.min(131, tile(east));
    const top = Math.max(-128, tile(north)), bottom = Math.min(131, tile(south));
    for (let i = left; i <= right; i++) for (let j = top; j <= bottom; j++) {
      const bucket = this.cells.get(key(i, j));
      if (!bucket) continue;
      for (const k of bucket) {
        if (b[k + 1]! > east * units || b[k + 2]! > south * units ||
            b[k + 3]! < west * units || b[k + 4]! < north * units) continue;
        if (i > left && b[k + 1]! < i * cell * units) continue;
        if (j > top && b[k + 2]! < j * cell * units) continue;
        result.push(this.read(k));
      }
    }
    return result;
  }

  /** Distance to occupied floor area, so a courtyard does not count as indoors. */
  nearest(x: number, z: number, radius = 45): Building | undefined {
    let closest: Building | undefined, best = radius * radius;
    if (!Number.isFinite(best) || radius < 0) return undefined;
    for (const building of this.query(x - radius, z - radius, x + radius, z + radius)) {
      const d = distanceSquared(building, x, z);
      if (d <= best && (d < best || !closest || building.id < closest.id)) {
        best = d;
        closest = building;
      }
    }
    return closest;
  }
}

// The envelope of an elevated walkway or setback can extend well
// beyond the occupied ground floor. Keep headroom under those spans.
export function groundDistanceSquared(h:Building,x:number,z:number,clearance=2.5){
  if(!h.parts?.length)return distanceSquared(h,x,z);
  let best=Infinity;
  for(const p of h.parts)if(p.base<clearance)best=Math.min(best,distanceSquared(p,x,z));
  return best;
}

export type BuildingsSource = Pick<Buildings, "query" | "nearest">;

// Use one footprint source for rendering, camera clearance, and pedestrian
// collision. Preserve the city survey wherever a supplemental lot overlaps.
export function extendSurvey(survey:BuildingsSource,extra:BuildingsSource,inside:(x:number,z:number)=>boolean):BuildingsSource{
  function query(l:number,t:number,r:number,b:number){
    const homes=survey.query(l,t,r,b);
    for(const h of extra.query(l,t,r,b)){
      if(!inside(h.x,h.z)&&!survey.query(h.minX,h.minZ,h.maxX,h.maxZ).length)homes.push(h);
    }
    return homes;
  }
  return {query,nearest(x,z,r=45){
    let nearest:Building|undefined,best=r*r;
    for(const h of query(x-r,z-r,x+r,z+r)){
      const d=distanceSquared(h,x,z);
      if(d<=best){best=d;nearest=h;}
    }
    return nearest;
  }};
}
