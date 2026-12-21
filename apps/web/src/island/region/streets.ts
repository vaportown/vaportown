// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as THREE from "three";
import { hash } from "./districts";
import { deckHeight } from "./landmarks";
import { type Blocks, type Point } from "./mesh";
import type { Road, RoadsSource as Roads } from "./roads";
import type { TerrainSource as Terrain } from "./terrain";

const paints = [0xefe9dc,0xb74e37,0x3d5664,0x406773,0x878f99,0xb7c7bd,0xe5b840];
const asphalt = 0x535961, concrete = 0xc9bfae, stripe = 0xffdc86;
const landmark = (r: Road) => r.name === "Bay Bridge" || r.name === "Golden Gate Bridge";
const sidewalk = (r: Road) => !!r.name && !r.bridge && (r.kind === "street" || r.kind === "arterial");
const level = (r: Road, t: Terrain, x: number, z: number) =>
  Math.max(r.bridge ? 5 : .7, t.height(x,z)) + .19 + (r.kind === "arterial" ? .035 : 0);

function sign(signs: THREE.Group, name: string, p: Point, u: number, v: number) {
  if (typeof document === "undefined") return;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#124d42";
  ctx.fillRect(0,0,512,96);
  ctx.strokeStyle = ctx.fillStyle = "#fffce8";
  ctx.lineWidth = 4;
  ctx.strokeRect(4,4,504,88);
  ctx.font = "bold 60px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name,256,50,480);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.1,.39,.05),new THREE.MeshBasicMaterial({map}));
  mesh.position.set(...p);
  mesh.rotation.y = -Math.atan2(v,u);
  signs.add(mesh);
}

function canopy(b: Blocks, [x,y,z]: Point, seed: number) {
  b.box(x,y-.35,z,.28,3.8,.28,0x604935);
  const r = 1.15 + .8*seed;
  const ink = seed < .25 ? 0x476b45 : seed < .7 ? 0x608644 : 0x8c9f47;
  const at = (i: number,h: number,s: number): Point =>
    [x+r*s*Math.cos(i*Math.PI/3),y+h,z+r*s*Math.sin(i*Math.PI/3)];
  for (let i = 0; i < 6; i++) {
    const a = at(i,3.5,.95), c = at(i+1,3.5,.95);
    const d = at(i+1,4.5,.78), e = at(i,4.5,.78);
    b.triangle([x,y+2.5,z],a,c,0x44653e);
    b.quad(a,c,d,e,ink);
    b.triangle(e,d,[x,y+4.5+r*.65,z],ink);
  }
}

// The coastal DEM contains the ravine or water under each viaduct. Start
// at the landmark deck, follow the TIGER centreline, then meet the ground.
// End grades are estimates. Each tangent points away from the bridge.
const approaches = [
  { name:"I-80", bridge:"Bay Bridge", x:1066,z:1243, u:-.64,v:.77, span:630, end:26 },
  { name:"I-80", bridge:"Bay Bridge", x:6320,z:-2440, u:.99,v:-.12, span:550, end:4 },
  { name:"State Rte 1", bridge:"Golden Gate Bridge", x:-6706,z:-863, u:.65,v:.76, span:260, end:51 },
  { name:"Redwood Hwy", bridge:"Golden Gate Bridge", x:-7004,z:-3198, u:-.1,v:-.995, span:395, end:44 },
].map(a => ({...a, height:deckHeight(a.bridge,a.x,a.z)!}));

function approach(b: Blocks, r: Road, t: Terrain) {
  if (r.kind !== "motorway") return false;
  for (const a of approaches) {
    if (r.name !== a.name || Math.hypot(r.x1-a.x,r.z1-a.z) > a.span+270) continue;
    const first = (r.x1-a.x)*a.u + (r.z1-a.z)*a.v;
    const last = (r.x2-a.x)*a.u + (r.z2-a.z)*a.v;
    if (Math.min(first,last) > a.span) continue;
    if (Math.max(first,last) <= 0) return true;
    const dx = r.x2-r.x1, dz = r.z2-r.z1, length = Math.hypot(dx,dz);
    const u = dx/length, v = dz/length;
    const start = first < 0 ? first/(first-last) : 0, end = last < 0 ? first/(first-last) : 1;
    function at(k: number, side: number, lift = 0): Point {
      const s = first+(last-first)*k;
      const x = r.x1+dx*k, z = r.z1+dz*k;
      const w = a.x === 1066 && Math.max(first,last) < 320 ? 12 : r.width/2;
      const ground = level(r,t,x,z);
      const fade = Math.max(0,Math.min(1,(a.span-s)/65));
      const y = ground + fade*Math.max(0,a.height+(a.end-a.height)*s/a.span-ground);
      return [x-v*w*side,y+lift,z+u*w*side];
    }
    const n = Math.ceil(length*(end-start)/12);
    for (let i = 0; i < n; i++) {
      const s = start+(end-start)*i/n, h = start+(end-start)*(i+1)/n;
      b.quad(at(s,-1),at(s,1),at(h,1),at(h,-1),asphalt);
      b.quad(at(s,-1,-2),at(s,1,-2),at(h,1,-2),at(h,-1,-2),0x5a6266);
      b.quad(at(s,-.012,.05),at(s,.012,.05),at(h,.012,.05),at(h,-.012,.05),stripe);
      for (const side of [-1,1]) b.quad(at(s,side,-2),at(s,side,.7),at(h,side,.7),at(h,side,-2),concrete);
      if (i%4 === 0) {
        const [x,y,z] = at(s,0), low = t.height(x,z)-1;
        if (y-low>3) b.box(x,low,z,3,y-low-1.5,6,0xafa99e,u,v);
      }
    }
    return true;
  }
  return false;
}

export function street(b: Blocks, r: Road, t: Terrain, detail: number, signs: THREE.Group, roads?: Roads,
  clear?: (x:number,z:number)=>boolean) {
  if (landmark(r) || approach(b,r,t)) return;
  const dx = r.x2-r.x1, dz = r.z2-r.z1, length = Math.hypot(dx,dz);
  if (!length || (!r.bridge && t.height(r.x1+dx/2,r.z1+dz/2) < 0)) return;
  const u = dx / length, v = dz / length, w = r.width/2;
  // Right-hand offsets in a frame with +z pointing south.
  function at(s: number, side: number, lift = 0): Point {
    const x = r.x1 + u*s - v*side, z = r.z1 + v*s + u*side;
    return [x,level(r,t,x,z)+lift,z];
  }
  function strip(start: number, end: number, l: number, h: number, lift: number, color: number) {
    b.quad(at(start,l,lift),at(start,h,lift),at(end,h,lift),at(end,l,lift),color);
  }
  const count = Math.ceil(length / (detail === 2 ? 3 : detail ? 6 : 20));
  const paved = sidewalk(r), path = r.kind === "path";
  const columns = detail ? Math.ceil(r.width / (detail === 2 ? 4 : 6)) : 1;
  for (let i = 0; i < count; i++) {
    const a = length*i/count, c = length*(i+1)/count;
    for (let j = 0; j < columns; j++) {
      strip(a,c,-w+2*w*j/columns,-w+2*w*(j+1)/columns,0,path ? 0xb8a48c : asphalt);
    }
    if (!detail) continue;
    if (r.kind === "arterial" || r.kind === "motorway") {
      strip(a,c,-.18,.18,.07,stripe);
    }
    if (r.bridge) {
      for (const side of [-1,1]) strip(a,c,w*side-.24,w*side+.24,.35,concrete);
    }
    if (paved && length > 16) {
      const start = Math.max(7,a), end = Math.min(length-7,c);
      if (end <= start) continue;
      for (const side of [-1,1]) {
        strip(start,end,w*side,(w+2.4)*side,.15,concrete);
        if (detail === 2) {
          b.quad(at(start,w*side),at(end,w*side),at(end,w*side,.15),at(start,w*side,.15),0xb0a798);
          if (w >= 6) strip(start,end,(w-2.16)*side,(w-2.04)*side,.065,0xf8f3e4);
        }
      }
    }
  }
  if (!detail || !paved || length < 24) return;
  const seed = hash(r.x1,r.z1);
  if (detail === 2 && roads) {
    const cross = roads.query(r.x1,r.z1,r.x1,r.z1).find(q => sidewalk(q) && q.name !== r.name);
    if (cross) {
      const stop = cross.width/2 + 2;
      const [x,y,z] = at(stop,w+1,.15);
      b.box(x,y-.2,z,.10,3.3,.1,0x616565);
      sign(signs,r.name,[x,y+3,z],u,v);
      sign(signs,cross.name,[x,y+2.58,z],-v,u);
      strip(stop,stop+.4,.25,w-.25,.11,0xf5f0d9);
    }
  }
  for (let s = 12 + seed*6; s < length-9; s += 17) {
    const k = hash(r.x1+s,r.z1), side = k < .5 ? 1 : -1;
    const tree=at(s,side*(w+.75),.15);
    if (k > .18 && (!clear || clear(tree[0],tree[2]))) canopy(b,tree,k);
    if (k < .68 && w >= 4) {
      // Follow the grade between the axles on steep San Francisco streets.
      const offset = -side*(w-1.05);
      const front = at(s+1.32,offset)[1], rear = at(s-1.32,offset)[1];
      function body(long: number,wide: number,low: number,high: number,ink: number) {
        function corner(along: number,across: number,h: number): Point {
          const d = along*long/2;
          const [x,,z] = at(s+d,offset+across*wide/2);
          return [x,(front+rear)/2 + d*(front-rear)/2.64+h,z];
        }
        const p = corner(-1,-1,low), q = corner(-1,1,low), r = corner(1,1,low), h = corner(1,-1,low);
        const P = corner(-1,-1,high), Q = corner(-1,1,high), R = corner(1,1,high), H = corner(1,-1,high);
        b.quad(P,Q,R,H,ink);
        b.quad(p,q,Q,P,ink);
        b.quad(q,r,R,Q,ink);
        b.quad(r,h,H,R,ink);
        b.quad(h,p,P,H,ink);
      }
      body(4.25,1.76,.16,.94,paints[Math.floor(k*10)]!);
      body(2.38,1.64,.94,1.49,0x394855);
      for (const d of [-1.32,1.32]) {
        const [a,h,c] = at(s+d,-side*(w-1.05));
        b.box(a,h,c,.65,.46,1.82,0x202329,u,v);
      }
    }
  }
}

interface Leg {
  road: Road;
  x: number;
  z: number;
  u: number;
  v: number;
  length: number;
  end: number;
}
interface Actor {
  leg: Leg;
  walk: boolean;
  distance: number;
  speed: number;
  ink: number;
  x: number;
  z: number;
}

const key = (x: number,z: number) => x*4 + z*4*1048576;
const people = [0x31536f,0xe2974e,0x783b4f,0x619595,0x483f55];
const capacity = 144;

export class Traffic extends THREE.Group {
  private readonly parts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial(),capacity*6);
  private readonly transform = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly routes = new Map<number, Leg[]>();
  private actors: Actor[] = [];
  private cx = Infinity;
  private cz = Infinity;
  private last = 0;
  private refill = 0;

  constructor(private readonly roads: Roads, private readonly terrain: Terrain) {
    super();
    this.parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parts.frustumCulled = false;
    this.parts.castShadow = this.parts.receiveShadow = true;
    this.parts.count = 0;
    this.add(this.parts);
  }

  reset(){
    this.cx=Infinity;
    this.actors=[];
    this.routes.clear();
    this.parts.count=0;
  }
  private refresh(x: number, z: number) {
    this.cx = x;
    this.cz = z;
    this.routes.clear();
    this.actors = this.actors.filter(a => Math.hypot(a.x-x,a.z-z) < 400);
    const occupied = new Set(this.actors.map(a => key(a.leg.road.x1,a.leg.road.z1)));
    const around = this.roads.query(x-540,z-540,x+540,z+540)
      .filter(r => sidewalk(r) && this.terrain.height((r.x1+r.x2)/2,(r.z1+r.z2)/2)>0);
    around.sort((a,b) => (a.x1-x)**2+(a.z1-z)**2 - (b.x1-x)**2-(b.z1-z)**2);
    for (const r of around) {
      const dx = r.x2-r.x1, dz = r.z2-r.z1, length = Math.hypot(dx,dz);
      if (!length) continue;
      const a = key(r.x1,r.z1), b = key(r.x2,r.z2);
      const forward = {road:r,x:r.x1,z:r.z1,u:dx/length,v:dz/length,length,end:b};
      const backward = {road:r,x:r.x2,z:r.z2,u:-dx/length,v:-dz/length,length,end:a};
      if (!this.routes.has(a)) this.routes.set(a,[]);
      if (!this.routes.has(b)) this.routes.set(b,[]);
      this.routes.get(a)!.push(forward);
      this.routes.get(b)!.push(backward);
      if (length < 18 || occupied.has(a) || this.actors.length >= capacity ||
          Math.hypot(r.x1-x,r.z1-z) > 380) continue;
      const k = hash(r.x1,r.z1,4), walk = hash(r.x1,r.z1,6) < .58;
      const leg = k < .5 ? forward : backward, palette = walk ? people : paints;
      this.actors.push({leg,walk,distance:length*hash(r.x1,r.z1,7),speed:walk ? 1.1+.5*k : 5+4*k,
        ink:palette[Math.floor(k*palette.length)]!,x:leg.x,z:leg.z});
      occupied.add(a);
    }
  }

  // Follow connected street segments through intersections. Prefer the same
  // named street, then the shallowest turn. Never jump to a parallel street.
  private advance(a: Actor, dt: number) {
    a.distance += a.speed * dt;
    while (a.distance >= a.leg.length) {
      const old = a.leg;
      let next: Leg | undefined, best = -.25;
      for (const option of this.routes.get(old.end) ?? []) {
        const alignment = old.u*option.u + old.v*option.v;
        if (alignment < -.5) continue;
        const score = alignment + (option.road.name === old.road.name ? 1 : 0);
        if (score > best) { best=score; next=option; }
      }
      if (!next) return false;
      a.leg = next;
      a.distance -= old.length;
    }
    const {road,x,z,u,v} = a.leg;
    const side = a.walk ? road.width/2 + 1.72 : Math.max(1,Math.min(2.05,road.width*.14));
    a.x = x + u*a.distance - v*side;
    a.z = z + v*a.distance + u*side;
    return true;
  }

  private draw(a: Actor, seconds: number) {
    const {u,v,road} = a.leg;
    const y = level(road,this.terrain,a.x,a.z);
    const yaw = -Math.atan2(v,u);
    const grade = a.walk ? 0 : (level(road,this.terrain,a.x+u*1.3,a.z+v*1.3)
      - level(road,this.terrain,a.x-u*1.3,a.z-v*1.3))/2.6;
    const pitch = Math.atan(grade);
    const box = (along:number,h:number,side:number,w:number,height:number,d:number,ink:number,tilt=0) => {
      const i = this.parts.count++;
      this.transform.position.set(a.x+u*along-v*side,y+h+grade*along,a.z+v*along+u*side);
      this.transform.rotation.set(0,yaw,tilt+pitch,"YXZ");
      this.transform.scale.set(w,height,d);
      this.transform.updateMatrix();
      this.parts.setMatrixAt(i,this.transform.matrix);
      this.parts.setColorAt(i,this.color.setHex(ink));
    };
    if (a.walk) {
      const stride = .52*Math.sin(seconds*6*a.speed + a.ink);
      box(0,1.29,0,.32,.69,.45,a.ink);
      box(0,1.8,0,.28,.31,.28,0xd7a174);
      for (const s of [-1,1]) {
        box(.2*stride*s,.59,.115*s,.16,.85,.16,0x32384a,stride*s);
        box(-.22*stride*s,1.23,.28*s,.14,.68,.13,a.ink,-stride*s);
      }
    } else {
      box(0,.6,0,4.22,.78,1.75,a.ink);
      box(-.19,1.26,0,2.48,.58,1.6,0x435363);
      for (const s of [-1,1]) box(1.31*s,.32,0,.64,.59,1.84,0x252629);
      box(2.13,.62,0,.08,.15,1.43,0xffe9b3);
      box(-2.13,.62,0,.08,.15,1.42,0xe75336);
    }
  }

  update(x: number, z: number, range: number, seconds: number) {
    this.visible = range < 1300;
    if (!this.visible) return;
    if (Math.hypot(this.cx-x,this.cz-z)>85 || seconds >= this.refill || seconds < this.last) {
      this.refresh(x,z);
      this.refill = seconds+12;
    }
    const dt = Math.max(0,Math.min(.25,seconds-this.last));
    this.last = seconds;
    this.parts.count = 0;
    this.actors = this.actors.filter(a => {
      if (!this.advance(a,dt)) return false;
      if (!a.walk || range < 650) this.draw(a,seconds);
      return true;
    });
    this.parts.instanceMatrix.needsUpdate = true;
    if (this.parts.instanceColor) this.parts.instanceColor.needsUpdate = true;
  }
}
