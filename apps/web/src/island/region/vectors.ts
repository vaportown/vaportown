// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { classifyRings, VectorTile, type VectorTileFeature } from "@mapbox/vector-tile";
import type {TravelPath} from "./active-travel";
import type {Park} from "./neighborhoods";
import {mapColor,useOf,type Venue} from "./venues";
import Pbf from "pbf";
import { distanceSquared, type Building } from "./buildings";
import type { Road } from "./roads";

type Project = (lon: number, lat: number) => { x: number; z: number };
type Point = { x: number; y: number };
type Props = VectorTileFeature["properties"];
export const surfaces=["grass","forest","sand","farm","paved","pitch",
  "meadow","scrub","wetland","mangrove","heath","rock","ice","vineyard","orchard"] as const;
type Land=typeof surfaces[number];
export interface VectorData {
  roads: Road[]; buildings: Building[]; water: number[][][];
  venues:Venue[];
  waterways:{width:number;points:number[]}[];
  pools:Set<number[][]>;
  parks:Park[];
  paths:TravelPath[];
  sea:Set<number[][]>;
  land: {surface:Land;rings:number[][]}[];
}

function surface(p:Props):Land|undefined {
  // https://openmaptiles.org/docs/schema/#landcover
  // Subclasses retain the habitat even under a coarse grass/wood label.
  switch(p.subclass || p.class){
    case "vineyard":case "orchard":return (p.subclass || p.class) as Land;
    case "meadow":case "grassland":return "meadow";
    case "scrub":case "shrubbery":return "scrub";
    case "tundra":case "fell":case "heath":return "heath";
    case "mangrove":return "mangrove";
    case "marsh":case "reedbed":case "bog":case "swamp":case "saltmarsh":case "tidalflat":return "wetland";
    case "scree":case "bare_rock":return "rock";
    case "glacier":case "ice_shelf":return "ice";
  }
  switch(p.class){
    case "wetland":case "rock":case "ice":return p.class;
    case "wood": case "forest": return "forest";
    case "sand": case "beach": return "sand";
    case "grass": case "park": case "garden":
    case "cemetery": case "village_green": case "recreation_ground": return "grass";
    case "pitch": case "playground": case "fitness_station": case "track": return "pitch";
    case "dog_park":return "grass";
    case "farmland": return "farm";
    case "parking": case "apron": case "runway": case "taxiway": return "paved";
  }
}

// The public TileJSON endpoint points to a dated planet build. Never send
// requests to a different origin or accept query parameters from metadata.
const endpoint = "https://tiles.openfreemap.org/planet";
const maxBytes = 8 * 1024 * 1024;
const invalid = () => new Error("Invalid map tile");

async function download(url: string, signal: AbortSignal, limit: number) {
  const response = await fetch(url, { signal, credentials: "omit", redirect: "error" });
  if (response.ok && !response.body) return new Uint8Array(0);
  if (!response.ok || !response.body) throw new Error(`Map data unavailable (${response.status})`);
  let size = 0;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw invalid();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

let source: Promise<string> | undefined;
let expires = 0;
async function tileSource() {
  // One request per hour, independent of the lifetime of any single view.
  const json = await download(endpoint, AbortSignal.timeout(10000), 128 * 1024);
  const template: unknown = JSON.parse(new TextDecoder().decode(json))?.tiles?.[0];
  const match = typeof template === "string" &&
    /^https:\/\/tiles\.openfreemap\.org\/planet\/([a-zA-Z0-9_-]{1,64})\/\{z\}\/\{x\}\/\{y\}\.pbf$/.exec(template);
  if (!match) throw invalid();
  return endpoint + "/" + match[1];
}

function checkTile(zoom: number, x: number, y: number) {
  if (!(zoom === 14 || (Number.isInteger(zoom) && zoom >= 6 && zoom <= 12)) || !Number.isInteger(x) || !Number.isInteger(y) ||
      x < 0 || x >= 2**zoom || y < 0 || y >= 2**zoom) throw invalid();
}

export async function vectorTile(zoom: number, x: number, y: number, project: Project, signal: AbortSignal) {
  if (zoom !== 14) throw invalid();
  return load(zoom,x,y,project,signal);
}

export async function overviewTile(zoom: number, x: number, y: number, project: Project, signal: AbortSignal) {
  if (zoom === 14) throw invalid();
  const { roads, water } = await load(zoom,x,y,project,signal);
  return { roads, water };
}

async function load(zoom: number, x: number, y: number, project: Project, signal: AbortSignal) {
  checkTile(zoom, x, y);
  signal.throwIfAborted();
  if (!source || Date.now() >= expires) {
    expires = Date.now() + 3600_000;
    source = tileSource().catch(error => { source = undefined; throw error; });
  }
  const url = await source;
  signal.throwIfAborted();
  const data = await download(`${url}/${zoom}/${x}/${y}.pbf`, signal, maxBytes);
  signal.throwIfAborted();
  return decodeVectorTile(zoom, x, y, project, data, signal);
}

// Check message boundaries and geometry runs before @mapbox/vector-tile
// expands them. In particular, a ClosePath count must be exactly one.
class TileBuffer extends Pbf {
  override readFields<T>(read: (tag: number, value: T, reader: Pbf) => void, value: T, end = this.length) {
    if (end > this.length || end < this.pos) throw invalid();
    const result = super.readFields(read, value, end);
    if (this.pos !== end) throw invalid();
    return result;
  }
  override skip(tag: number) {
    // Feature field 4 holds the packed commands, which the decoder reads lazily.
    if ((tag >>> 3) !== 4) return super.skip(tag);
    if (tag !== 34) throw invalid();
    const end = this.readVarint() + this.pos;
    if (end > this.length) throw invalid();
    while (this.pos < end) {
      const op = this.readVarint(), code = op & 7, n = op >>> 3;
      if (code === 7 && op === 15) continue;
      if ((code !== 1 && code !== 2) || op > 0x7fffffff || !n || n > (end - this.pos) / 2) throw invalid();
      for (let i = 0; i < 2*n; i++) this.readVarint();
    }
    if (this.pos !== end) throw invalid();
  }
}

// Clip the buffer outside a tile. All four edges intersect in tile
// coordinates, before projection, so neighboring polygons meet at the seam.
function clip(ring: Point[], extent: number) {
  if (ring.every(p => p.x >= 0 && p.y >= 0 && p.x <= extent && p.y <= extent)) return ring;
  for (const axis of ["x", "y"] as const) for (const edge of [0, extent]) {
    const points: Point[] = [];
    let a = ring.at(-1);
    if (!a) return points;
    for (const b of ring) {
      const inside = edge ? b[axis] <= edge : b[axis] >= 0;
      if (inside !== (edge ? a[axis] <= edge : a[axis] >= 0)) {
        const t = (edge-a[axis]) / (b[axis]-a[axis]);
        points.push({x:a.x+t*(b.x-a.x), y:a.y+t*(b.y-a.y)});
      }
      if (inside) points.push(b);
      a = b;
    }
    ring = points;
  }
  return ring;
}

function polygon(shape: Point[][], edge: number, at: Project, building: boolean) {
  // OpenFreeMap buffers building geometry by 64 units. For a house that
  // fits in the overlap, keep a single intact footprint on its centre tile.
  let whole = false;
  const outer = shape[0];
  if (!outer) return [];
  if (building) {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const p of outer) {
      left = Math.min(left,p.x); right = Math.max(right,p.x);
      top = Math.min(top,p.y); bottom = Math.max(bottom,p.y);
    }
    whole = right-left < 64 && bottom-top < 64;
    if (whole && (left+right < 0 || left+right >= 2*edge || top+bottom < 0 || top+bottom >= 2*edge)) return [];
  }
  const rings: number[][] = [];
  for (const ring of shape) {
    const points: number[] = [];
    let area = 0;
    for (const p of whole ? ring : clip(ring,edge)) {
      const {x,z} = at(p.x,p.y);
      if (x === points.at(-2) && z === points.at(-1)) continue;
      if (points.length) area += points.at(-2)!*z - x*points.at(-1)!;
      points.push(x,z);
    }
    if (points.length) {
      if (points[0] === points.at(-2) && points[1] === points.at(-1)) points.length -= 2;
      else area += points.at(-2)!*points[1]! - points[0]!*points.at(-1)!;
    }
    if (points.length >= 6 && (rings.length ? area < -.05 : area > .05)) rings.push(points);
    else if (!rings.length) break;
  }
  return rings;
}

function bounds(points: number[]) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i]!, z = points[i+1]!;
    minX = Math.min(minX,x); maxX = Math.max(maxX,x);
    minZ = Math.min(minZ,z); maxZ = Math.max(maxZ,z);
  }
  return { minX, minZ, maxX, maxZ, x:(maxX+minX)/2, z:(maxZ+minZ)/2 };
}

function roadKind(p: Props): Road["kind"] | undefined {
  if (p.indoor || p.brunnel === "tunnel" || Number(p.layer) < 0 ||
      (p.class==="path" && !p.brunnel && Number(p.level))) return;
  switch (p.class) {
    case "motorway": case "trunk": return p.ramp ? "ramp" : "motorway";
    case "primary": case "secondary": case "tertiary": return p.ramp ? "ramp" : "arterial";
    case "minor": case "residential": return "street";
    case "service": case "track": return "service";
    case "path": return p.subclass === "steps" ? undefined : "path";
  }
}
const widths = { motorway:11, arterial:9, street:6, service:4, ramp:5, path:2 };

// OpenMapTiles folds private and no into access=no. More specific tags
// may open a path to only one mode. Keep the surface for restricted ways.
// https://openmaptiles.org/docs/schema/#transportation
const restricted=(tag:Props[string]|undefined)=>tag==="no" || tag==="private" || tag===false ||
  tag==="customers" || tag==="use_sidepath" || tag==="dismount";
const allowed=(tag:Props[string]|undefined)=>tag==="yes" || tag==="designated" || tag==="permissive";
function roadDetails(p:Props,kind:Road["kind"]){
  const noCars=restricted(p.access);
  const cycleway=kind==="path" && p.subclass==="cycleway";
  const noWalk=restricted(p.foot) || ((noCars || cycleway) && !allowed(p.foot));
  const bike=kind==="path" && (cycleway || p.bicycle==="designated") &&
    !restricted(p.bicycle) && (!noCars || allowed(p.bicycle));
  const details:Pick<Road,"oneway"|"noCars"|"noWalk"|"surface"|"cycleway">={};
  if(noCars)details.noCars=true;
  if(noWalk)details.noWalk=true;
  if(cycleway)details.cycleway=true;
  if(p.surface==="paved" || p.surface==="unpaved")details.surface=p.surface;
  if(p.oneway===1 || p.oneway===-1)details.oneway=p.oneway;
  return {details,bike};
}

function appendSegment(roads: Road[], a: Point, b: Point, edge: number,
  at: Project, kind: Road["kind"], bridge: boolean, name: string, detail: boolean,
  details:ReturnType<typeof roadDetails>["details"]) {
  let lo = 0, hi = 1;
  for (const axis of ["x","y"] as const) {
    const v = a[axis], d = b[axis]-v;
    if (!d) {
      if (v < 0 || v >= edge) return;
      continue;
    }
    const s = -v/d, t = (edge-v)/d;
    lo = Math.max(lo, Math.min(s,t));
    hi = Math.min(hi, Math.max(s,t));
  }
  if (lo >= hi) return;
  const dx = b.x-a.x, dy = b.y-a.y;
  let p = at(a.x + dx*lo, a.y + dy*lo), q = at(a.x + dx*hi, a.y + dy*hi);
  if (p.x > q.x) {
    [p,q] = [q,p];
    if(details.oneway)details={...details,oneway:details.oneway===1?-1:1};
  }
  const length = Math.hypot(q.x-p.x,q.z-p.z);
  if (length < .1) return;
  if (detail && length > 4000) throw invalid();
  const n = detail ? Math.ceil(length / 100) : 1;
  let x1 = p.x, z1 = p.z;
  for (let i = 1; i <= n; i++) {
    const x2 = p.x + (q.x-p.x)*i/n, z2 = p.z + (q.z-p.z)*i/n;
    roads.push({x1,z1,x2,z2,kind,width:widths[kind],bridge,name,...details});
    x1 = x2; z1 = z2;
  }
}

// OSM heights are measured from grade, even on raised building parts.
// https://wiki.openstreetmap.org/wiki/Simple_3D_Buildings
function dimension(raw:Props[string] | undefined,levels=false) {
  let value:number;
  if(typeof raw==="number")value=raw;
  else if(typeof raw==="string" && raw.length<=32){
    const text=raw.trim();
    if(/^\d+(?:\.\d+)?$/.test(text))value=Number(text);
    else if(levels)return;
    else {
      const metres=/^(\d+(?:\.\d+)?) ?m$/.exec(text);
      const feet=/^(\d+)'(?:(\d{1,2})")?$/.exec(text);
      if(metres)value=Number(metres[1]);
      else if(feet && Number(feet[2]??0)<12)value=(Number(feet[1])*12+Number(feet[2]??0))*.0254;
      else return;
    }
  }else return;
  // Match Planetiler's floor estimate only when the tile lacks metres.
  // https://github.com/openmaptiles/planetiler-openmaptiles/blob/main/src/main/java/org/openmaptiles/layers/Building.java
  if(levels)value*=3.66;
  return value>=0 && value<=1200?value:undefined;
}

// Keep a single footprint per tower. Render stacked parts when they cover
// the building's height from the ground. Incomplete towers use the outline.
function assemble(buildings: Building[], envelopes: Set<Building>, bases: Map<number, number>) {
  const cell = (x: number) => Math.floor(x/96);
  const index = new Map<number, Building[]>();
  let work = 0;
  for (const b of envelopes) {
    for (let i = cell(b.minX); i <= cell(b.maxX); i++) for (let j = cell(b.minZ); j <= cell(b.maxZ); j++) {
      if (++work > 100000) throw invalid();
      const k = i*16384+j, list = index.get(k);
      if (list) list.push(b);
      else index.set(k,[b]);
    }
  }
  const homes = buildings.filter(b => {
    if (envelopes.has(b)) return true;
    const base = bases.get(b.id) ?? 0;
    for (const parent of index.get(cell(b.x)*16384+cell(b.z)) ?? []) {
      if (++work > 1000000) throw invalid();
      if (parent.minX > b.x || parent.maxX < b.x || parent.minZ > b.z || parent.maxZ < b.z) continue;
      if (distanceSquared(parent,b.x,b.z) > 0) continue;
      parent.height = Math.max(parent.height,b.height);
      (parent.parts ??= []).push({...b,base,height:b.height-base});
      return false;
    }
    // A tile can contain a skyway or an overhang without its parent.
    if(base)b.parts=[{...b,base,height:b.height-base}];
    return true;
  });
  for (const b of envelopes) {
    if (!b.parts) continue;
    const needsPodium=b.parts.every(p=>p.base>0);
    if(b.parts.length+(needsPodium?1:0)>128){delete b.parts;continue;}
    const parts=b.parts.sort((a,b) => a.base-b.base);
    // An upper setback can be the only part in a clipped outline. Fill
    // the missing podium to its sill instead of extruding the whole tower.
    if(needsPodium) {
      const {parts:_,...outline}=b;
      parts.unshift({...outline,base:0,height:parts[0]!.base});
    }
    let top = 0;
    for (const part of parts) {
      if (part.base > top + 1e-6) {delete b.parts;break;}
      top = Math.max(top,part.base+part.height);
    }
    if (top < b.height*.94) delete b.parts;
  }
  return homes;
}

export async function decodeVectorTile(zoom: number, x: number, y: number, project: Project,
  bytes: Uint8Array, signal?: AbortSignal): Promise<VectorData> {
  checkTile(zoom,x,y);
  signal?.throwIfAborted();
  if (bytes.byteLength > maxBytes) throw invalid();
  const tile = new VectorTile(new TileBuffer(bytes.byteOffset ? new Uint8Array(bytes) : bytes));
  if (bytes.length && !Object.keys(tile.layers).length) throw invalid();
  const roads: Road[] = [], water: number[][][] = [], buildings: Building[] = [];
  const world = 2**zoom, detail = zoom === 14;
  const waterways:VectorData["waterways"]=[],pools=new Set<number[][]>();
  const venues:Venue[]=[],parks:Park[]=[],paths:TravelPath[]=[],sea=new Set<number[][]>();
  const land:VectorData["land"]=[];
  // The name layer joins multiple transportation features into one line.
  // Match directions at shared vertices to keep side streets distinct.
  const labels = new Map<number, {name: string; dx: number; dy: number; type: Props["class"]}[]>();
  const vertex = (p: Point) => p.x + 16384*p.y;
  const envelopes = new Set<Building>();
  const bases = new Map<number, number>();
  let deadline = performance.now() + 6;
  let serial = 0, count = 0;
  const pause = async () => {
    await new Promise(resolve => setTimeout(resolve,0));
    signal?.throwIfAborted();
    deadline = performance.now() + 6;
  };
  for (const key of ["water", "building", "transportation_name", "transportation", "landcover", "landuse", "aeroway", "poi", "place", "mountain_peak", "park", "water_name", "waterway"] as const) {
    const area=key==="landcover" || key==="landuse" || key==="aeroway";
    if (!detail && key!=="water" && key!=="transportation") continue;
    const layer = tile.layers[key];
    if (!layer) continue;
    const edge = layer.extent;
    if (edge !== 4096 || layer.length > 65535) throw invalid();
    const at = (u: number, v: number) => {
      const lon = 360*(x + u/edge)/world - 180;
      const lat = Math.atan(Math.sinh(Math.PI*(1 - 2*(y + v/edge)/world))) * 180/Math.PI;
      const point = project(lon,lat);
      if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) throw invalid();
      return point;
    };
    for (let i = 0; i < layer.length; i++) {
      if (signal && i%128 === 0 && performance.now() > deadline) await pause();
      const feature = layer.feature(i), props = feature.properties;
      if(key==="poi" || key==="place" || key==="mountain_peak" || key==="park" || key==="water_name"){
        if(feature.type!==1 || venues.length>=6000)continue;
        const clean=(v:unknown,n:number)=>typeof v==="string"?
          v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,"").trim().slice(0,n):"";
        const name=clean(props.name,90)||clean(props.name_int,90)||clean(props.name_en,90);
        const kind=clean(props.class,48),sub=clean(props.subclass,48);
        const use=key==="poi"?useOf(kind,sub):"landmark";
        if(!use || (!name && (key!=="poi" || use==="landmark" && (sub||kind)!=="lighthouse" || use==="park" && sub==="garden")))continue;
        const pos=feature.loadGeometry()[0]?.[0];
        if(!pos || pos.x<0 || pos.y<0 || pos.x>=edge || pos.y>=edge)continue;
        const v:Venue={...at(pos.x,pos.y),name,use,kind:(sub||kind||key).replaceAll("_"," ")};
        // Label anchors help local searches but are not destinations
        // for pedestrian demand, particularly over water or a summit.
        if(key!=="poi")v.feature=key==="place"?520:key==="water_name"?300:410;
        if(props.indoor || Number(props.layer)<0 || (props.level!==undefined && Number(props.level)!==0))v.inside=true;
        if(Number.isFinite(props.rank) && Number(props.rank)>0)v.rank=Number(props.rank);
        venues.push(v);
        continue;
      }
      const plaza=detail && key==="transportation" && feature.type===3 &&
        (props.class==="path" || props.class==="pedestrian" || props.class==="service");
      const isPolygon = area || plaza || key === "water" || key === "building";
      const material=plaza?"paved":area?surface(props):undefined;
      if(area && !material) continue;
      if (feature.type !== (isPolygon ? 3 : 2)) continue;
      const lines = feature.loadGeometry();
      for (const line of lines) for (const p of line)
        if (++count > 600000 || p.x < -edge || p.x > 2*edge || p.y < -edge || p.y > 2*edge) throw invalid();
      if(key==="waterway"){
        // Widths are estimates. Mapped river banks and pools take priority
        // over the centreline. Omit buried and seasonal watercourses.
        const width=props.class==="canal"?5:props.class==="river"?6:props.class==="stream"?2.25:0;
        if(!width || props.brunnel || props.intermittent || Number(props.layer)<0)continue;
        for(const line of lines){
          if(line.length<2 || waterways.length>=4096)continue;
          const points:number[]=[];
          for(const p of line){
            const {x,z}=at(p.x,p.y);
            points.push(x,z);
          }
          waterways.push({width,points});
        }
        continue;
      }
      if (!isPolygon) {
        const kind = roadKind(props);
        if (!kind) continue;
        const {details,bike}=roadDetails(props,kind);
        if(detail && kind==="path" && key==="transportation" && !props.brunnel &&
           (bike || (props.subclass==="path" && !details.noWalk))){
          for(const line of lines){
            if(line.length<2||line.length>2000||paths.length>=5000)continue;
            const points:number[]=[];
            for(let i=0;i<line.length;i++){
              const q=line[bike&&details.oneway===-1?line.length-1-i:i]!;
              const {x,z}=at(q.x,q.y);
              points.push(x,z);
            }
            paths.push({kind:bike?"cycle":"run",points,oneway:bike&&!!details.oneway});
          }
        }
        for (const line of lines) for (let j = 1; j < line.length; j++) {
          const a = line[j-1]!, b = line[j]!;
          const dx = b.x-a.x, dy = b.y-a.y;
          if (key === "transportation_name") {
            const street = props.name || props.ref;
            if (typeof street !== "string") continue;
            const name = street.slice(0,96).replace(/[\u0000-\u001f\u007f]/g," ");
            for (const p of [a,b]) {
              const id = vertex(p);
              const entries = labels.get(id) ?? [];
              if (entries.length < 16) entries.push({name, dx,dy, type:props.class!});
              labels.set(id,entries);
            }
            continue;
          }
          let name = "", best = .93;
          if (detail) for (const p of [a,b]) for (const label of labels.get(vertex(p)) ?? []) {
            if (label.type !== props.class) continue;
            const score = (dx*label.dx+dy*label.dy)**2 / ((dx*dx+dy*dy)*(label.dx**2+label.dy**2));
            if (score > best) { best = score; name = label.name; }
          }
          appendSegment(roads,a,b,edge,at,kind,props.brunnel === "bridge",name,detail,details);
          if (roads.length > 100000) throw invalid();
        }
        continue;
      }
      const pool=key==="water" && props.class==="swimming_pool";
      if (props.brunnel === "tunnel" || (pool && (!detail || props.indoor || Number(props.layer)<0))) continue;
      for (const shape of classifyRings(lines)) {
        // Features can group thousands of disjoint buildings. Keep IDs
        // independent of the camera origin and the projection's rounding.
        // Pool inserts must not reshuffle the appearance of every
        // building that follows them in a detailed tile.
        const id = (y*world+x+1)*65536 + (pool?0:++serial);
        if (serial > 65535) throw invalid();
        if (signal && serial%128 === 0 && performance.now() > deadline) await pause();
        const rings = polygon(shape,edge,at,key==="building");
        if (!rings.length) continue;
        if (key === "water") {
          water.push(rings);
          if(pool)pools.add(rings);
          else if(props.class==="ocean"||props.class==="sea"||props.tidal===1)sea.add(rings);
          continue;
        }
        if (material) {
          land.push({surface:material,rings});
          const kind=props.subclass||props.class;
          if(key==="landuse" && props.access!=="private" && props.access!=="no" &&
            rings.length===1 && rings[0]!.length<=2000 &&
            (kind==="pitch"||kind==="park"||kind==="track"||kind==="playground"||kind==="fitness_station"||kind==="dog_park")){
            const outline=rings[0]!,{x,z}=bounds(outline);
            const dog=props.dog==="no"||props.dog==="leashed"?props.dog:"";
            parks.push({kind,outline,x,z,name:"",dog});
          }
          continue;
        }
        // Covered crossings and piers are emitted by the transport layer.
        // They are not enclosed residential floor plates.
        if(props.building==="bridge" || props.class==="bridge" || props.man_made==="bridge")continue;
        const outline = rings[0]!, box = bounds(outline);
        if (box.maxX-box.minX < .9 || box.maxZ-box.minZ < .9) continue;
        // OpenMapTiles cannot distinguish a reported 5 m from its default.
        // Keep both at 5 m. Never vary the height by tile or feature order.
        const explicit=dimension(props.height),render=dimension(props.render_height);
        const estimate=dimension(props["building:levels"]??props.levels,true);
        const height=explicit || render || estimate || 5;
        const base=dimension(props.min_height) ?? dimension(props.render_min_height) ??
          dimension(props["building:min_level"]??props.min_level,true) ?? 0;
        if(base>=height)continue;
        const building: Building = {id, ...box, height, outline,
          heightSource:explicit?"explicit":render?"render":estimate?"levels":"fallback"};
        if(estimate && Number.isInteger(estimate/3.66))building.levels=estimate/3.66;
        const wall=mapColor(props.colour??props["building:colour"]??props.color);
        const roof=mapColor(props.roof_colour??props["roof:colour"]);
        if(wall!==undefined)building.wallColor=wall;
        if(roof!==undefined)building.roofColor=roof;
        if (rings.length > 1) building.holes = rings.slice(1);
        buildings.push(building);
        if (!base && (props.hide_3d===true || props.hide_3d===1)) envelopes.add(building);
        if (base > 0) bases.set(id,base);
      }
    }
  }
  return {roads, buildings:assemble(buildings,envelopes,bases), water, land,venues,sea,parks,paths,waterways,pools};
}
