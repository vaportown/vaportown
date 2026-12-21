// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as THREE from "three";
import { foot } from "./architecture";
import { tree } from "./botany";
import { streetTree } from "./gardens";
import { RoadNetwork, nodeKey, pavement, sidewalk, type RoadPath } from "./road-surface";
import { asphalt, concrete, level, pave, point } from "./road-mesh";
import { hash } from "./districts";
import { deckHeight } from "./landmarks";
import { type Blocks, type Point } from "./mesh";
import type { Road, RoadsSource as Roads } from "./roads";
import type { TerrainSource as Terrain } from "./terrain";

const paints = [0xefe9dc,0xb74e37,0x3d5664,0x406773,0x878f99,0xb7c7bd,0xe5b840];
const stripe = 0xffdc86;
const landmark = (r: Road) => r.name === "Bay Bridge" || r.name === "Golden Gate Bridge";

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

export function street(b:Blocks,r:Road,t:Terrain,detail:number,signs:THREE.Group,roads?:Roads,
  clear?:(x:number,z:number)=>boolean, network?:RoadNetwork, biome?:string) {
  if (landmark(r) || approach(b,r,t)) return;
  if (!(Math.hypot(r.x2-r.x1,r.z2-r.z1)>.01) ||
    (!r.bridge && t.height((r.x1+r.x2)/2,(r.z1+r.z2)/2)<0)) return;
  const graph=network ?? new RoadNetwork(roads?.query(Math.min(r.x1,r.x2)-1,Math.min(r.z1,r.z2)-1,
    Math.max(r.x1,r.x2)+1,Math.max(r.z1,r.z2)+1) ?? [r]);
  for(const link of graph.sections(r)) {
    const path=graph.path(link);
    pave(b,t,path,detail);
    if(detail && sidewalk(link) && link.width<=4.2 && clear) {
      verge(b,path,t,detail,roads,clear,biome);
    } else furnish(b,path,t,detail,signs,clear,biome);
  }
}

// On switchbacks the unsmoothed survey line can cross the planting
// bed. Follow the fitted curb and reject other streets and footpaths.
function verge(b:Blocks,path:RoadPath,t:Terrain,detail:number,roads:Roads|undefined,
  clear:(x:number,z:number)=>boolean,biome?:string) {
  const r=path.start.arm.road;
  const adjacent=roads?.query(r.x1-15,Math.min(r.z1,r.z2)-15,r.x2+15,Math.max(r.z1,r.z2)+15)
    .filter(l=>l.kind!==r.kind || l.name!==r.name) ?? [];
  const flowers=[0xb685ac,0xc86c76,0x9682bf,0xe6d8bd,0xd08e9a];
  for(const side of [-1,1]) {
    for(let s=path.start.trim+.7;s<path.length-path.end.trim-.25;s+=detail===2?1.1:1.6) {
      const f=path.at(s), k=hash(f.x,f.z,side), lush=hash(f.x,f.z,23*side);
      const distance=side*(f.w+pavement(f.w)+1.03+.4*k);
      const x=f.x-f.v*distance, z=f.z+f.u*distance;
      if(!clear(x,z) || adjacent.some(l=>{
        const q=foot(l,x,z);
        return Math.hypot(q.x-x,q.z-z)<l.width/2+(sidewalk(l)?2.7:1);
      })) continue;
      const y=t.height(x,z);
      if(y<.7) continue;
      const h=.69+.73*lush, radius=.76+.25*k;
      const at=(i:number,scale:number,lift:number):Point=>{
        const angle=i*Math.PI/3+k;
        const u=x+Math.cos(angle)*radius*scale, v=z+Math.sin(angle)*radius*scale;
        return [u,t.height(u,v)+lift,v];
      };
      const ink=k<.37?0x487239:k<.79?0x386038:0x738d42;
      const bloom=flowers[Math.floor(lush*flowers.length)]!;
      b.leaves=true;
      for(let i=0;i<6;i++) {
        const a=at(i,.74,h*.72), c=at(i+1,.74,h*.72);
        b.quad(at(i,1,-.22),a,c,at(i+1,1,-.22),ink);
        b.triangle(a,[x,y+h,z],c,k>.46 && i%3!==0?bloom:ink);
      }
      b.leaves=false;
      if(k<.074) tree(b,[x,y,z],3.6+lush*2.9,detail,biome,.28,6*k,true);
    }
  }
}

function furnish(b:Blocks,path:RoadPath,t:Terrain,detail:number,signs:THREE.Group,
  clear?:(x:number,z:number)=>boolean, biome?:string) {
  const r=path.start.arm.road;
  if(!detail || !sidewalk(r) || path.length<24) return;
  const {start,end,length}=path;
  const at=(s:number,side:number,lift=0) => point(r,t,path.at(s),side,lift);
  const w=r.width/2, seed=hash(r.x1,r.z1);
  if (detail===2 && start.cross && start.trim && r.name) {
    const stop=start.trim+3.4;
    const [x,y,z] = at(stop,w+1,.15), {u,v}=path.at(stop);
    b.box(x,y-.2,z,.10,3.3,.1,0x616565);
    sign(signs,r.name,[x,y+3,z],u,v);
    sign(signs,start.cross.name,[x,y+2.58,z],-v,u);
  }
  for(let s=12+seed*6;s<length-9;s+=17) {
    if(s<start.trim+6 || s>length-end.trim-6) continue;
    const k=hash(r.x1+s,r.z1), side=k<.5 ? 1 : -1, {u,v}=path.at(s);
    const tree=at(s,side*(w+.87),.15);
    if (k>.18 && (!clear || clear(tree[0],tree[2]))) streetTree(b,tree,k,detail,biome);
    if (k<.68 && w>=4.4 && s>start.cut+2 && s<length-end.cut-2) {
      // Take both axle and crossfall slopes from the same paved section.
      const offset=-side*(w-1.05);
      const front=at(s+1.32,offset)[1], rear=at(s-1.32,offset)[1];
      const slope=(at(s,offset+.86)[1]-at(s,offset-.86)[1])/1.72;
      function body(long:number,wide:number,low:number,high:number,ink:number,roof=1) {
        function corner(along:number,across:number,h:number):Point {
          const size=h===high?roof:1;
          const d=along*long*size/2, c=across*wide*size/2;
          const [x,,z]=at(s+d,offset+c);
          return [x,(front+rear)/2 + d*(front-rear)/2.64 + c*slope+h,z];
        }
        const p=corner(-1,-1,low), q=corner(-1,1,low), r=corner(1,1,low), h=corner(1,-1,low);
        const P=corner(-1,-1,high), Q=corner(-1,1,high), R=corner(1,1,high), H=corner(1,-1,high);
        b.quad(P,Q,R,H,ink);
        b.quad(p,q,Q,P,ink);
        b.quad(q,r,R,Q,ink);
        b.quad(r,h,H,R,ink);
        b.quad(h,p,P,H,ink);
      }
      const ink=paints[Math.floor(k*10)]!;
      body(4.25,1.76,.16,.88,ink,.97);
      body(2.92,1.64,.88,1.42,0x34404b,.72);
      body(2.11,1.19,1.42,1.47,ink);
      for (const d of [-1.32,1.32]) for(const c of [-.81,.81]) {
        const [a,h,z]=at(s+d,offset+c);
        b.box(a,h,z,.62,.49,.21,0x202329,u,v);
      }
    }
  }
}

interface Leg {
  road: Road;
  path: RoadPath;
  forward: boolean;
  x: number;
  z: number;
  u: number;
  v: number;
  length: number;
  end: number;
}
interface Actor {
  leg: Leg;
  previous?: Leg;
  u:number;
  v:number;
  walk: boolean;
  distance: number;
  speed: number;
  ink: number;
  x: number;
  z: number;
}

const people = [0x31536f,0xe2974e,0x783b4f,0x619595,0x483f55];
const capacity = 144;

export class Traffic extends THREE.Group {
  private readonly parts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial(),capacity*7);
  private readonly lamps = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial(),capacity*4);
  private readonly transform = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly routes = new Map<number, Leg[]>();
  private readonly lanes = new Map<Road, Leg>();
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
    this.lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lamps.frustumCulled = false;
    this.lamps.count = 0;
    this.add(this.parts,this.lamps);
  }

  reset(){
    this.cx=Infinity;
    this.actors=[];
    this.routes.clear();
    this.lanes.clear();
    this.parts.count=this.lamps.count=0;
  }
  private refresh(x: number, z: number) {
    this.cx = x;
    this.cz = z;
    this.routes.clear();
    this.lanes.clear();
    this.actors = this.actors.filter(a => Math.hypot(a.x-x,a.z-z) < 400);
    const occupied = new Set(this.actors.map(a => nodeKey(a.leg.road.x1,a.leg.road.z1)));
    const roads = this.roads.query(x-540,z-540,x+540,z+540);
    const network = new RoadNetwork(roads);
    const around = roads.flatMap(r=>network.sections(r)).filter(r => sidewalk(r) && this.terrain.height((r.x1+r.x2)/2,(r.z1+r.z2)/2)>0);
    around.sort((a,b) => (a.x1-x)**2+(a.z1-z)**2 - (b.x1-x)**2-(b.z1-z)**2);
    const narrow=new Set<number>();
    for (const r of around) {
      const path=network.path(r), {length}=path;
      if (!(length>.01)) continue;
      const a = nodeKey(r.x1,r.z1), b = nodeKey(r.x2,r.z2);
      const forward = {...path.start.arm,path,forward:true,length,end:b};
      const backward = {...path.end.arm,path,forward:false,length,end:a};
      if (!this.routes.has(a)) this.routes.set(a,[]);
      if (!this.routes.has(b)) this.routes.set(b,[]);
      this.routes.get(a)!.push(forward);
      this.routes.get(b)!.push(backward);
      if(r.width<=4.2) {narrow.add(a);narrow.add(b);}
      if (length < 18 || occupied.has(a) || this.actors.length >= capacity ||
          Math.hypot(r.x1-x,r.z1-z) > 380) continue;
      const k = hash(r.x1,r.z1,4), walk = hash(r.x1,r.z1,6) < .58;
      const leg = k < .5 ? forward : backward, palette = walk ? people : paints;
      this.actors.push({leg,walk,distance:length*hash(r.x1,r.z1,7),speed:walk ? 1.1+.5*k : 5+4*k,
        ink:palette[Math.floor(k*palette.length)]!,x:leg.x,z:leg.z,u:leg.u,v:leg.v});
      occupied.add(a);
    }
    // The source has no direction tags. Choose one consistent downhill
    // direction between the ends of a tight single-lane chain.
    const starts:Leg[]=[];
    for(const node of narrow) {
      const out=this.routes.get(node)!.filter(l=>l.road.width<=4.2);
      if(out.length===1) starts.push(out[0]!);
    }
    starts.sort((a,b)=>this.terrain.height(b.x,b.z)-this.terrain.height(a.x,a.z));
    for(const start of starts) {
      let link:Leg|undefined=start;
      while(link && !this.lanes.has(link.road)) {
        this.lanes.set(link.road,link);
        link=this.routes.get(link.end)?.find(l=>l.road.width<=4.2 && !this.lanes.has(l.road));
      }
    }
  }

  // Follow connected street segments through intersections. Prefer the same
  // named street, then the shallowest turn. Never jump to a parallel street.
  private next(old:Leg,walk:boolean) {
    let next:Leg|undefined,best=-.25;
    const out=old.path.at(old.forward?old.length:0);
    for(const option of this.routes.get(old.end) ?? []) {
      if(!walk && this.lanes.has(option.road) && this.lanes.get(option.road)!==option) continue;
      const entry=option.path.at(option.forward?0:option.length);
      const alignment=(out.u*entry.u+out.v*entry.v)*(old.forward===option.forward?1:-1);
      if(alignment<-.5) continue;
      const score=alignment+(option.road.name===old.road.name?1:0);
      if(score>best) {best=score;next=option;}
    }
    return next;
  }

  private advance(a:Actor,dt:number) {
    const lane=!a.walk && this.lanes.get(a.leg.road);
    if(lane && a.leg!==lane) {a.distance=a.leg.length-a.distance;a.leg=lane;}
    a.distance += a.speed*dt*(a.leg.road.width<=4.2 && !a.walk?.55:1);
    while (a.distance >= a.leg.length) {
      const next=this.next(a.leg,a.walk);
      if (!next) return false;
      a.previous=a.leg;
      a.distance-=a.leg.length;
      a.leg=next;
    }
    const {path,length,forward}=a.leg;
    const f=path.at(forward?a.distance:length-a.distance);
    const offset=(w:number) => a.walk ? w+pavement(w)*.63 : Math.min(2.05,w*.34,Math.max(.18,w-1.82));
    a.u=forward?f.u:-f.u;
    a.v=forward?f.v:-f.v;
    a.x=f.x-a.v*offset(f.w);
    a.z=f.z+a.u*offset(f.w);
    // Blend both offset lanes through the unmarked junction, starting
    // and finishing tangent to the painted carriageway.
    const entry=(l:Leg)=>(l.forward?l.path.start:l.path.end).trim;
    const exit=(l:Leg)=>(l.forward?l.path.end:l.path.start).trim;
    const leaving=a.distance<entry(a.leg);
    if(!leaving && a.distance<=length-exit(a.leg)) return true;
    const from=leaving?a.previous:a.leg, to=leaving?a.leg:this.next(a.leg,a.walk);
    if(!from || !to) return true;
    const h=exit(from), d=entry(to);
    const t=(h+a.distance-(leaving?0:length))/(h+d), q=1-t;
    const side=offset(from.road.width/2), other=offset(to.road.width/2);
    const x=-from.u*h-from.v*side, z=-from.v*h+from.u*side;
    const X=to.u*d-to.v*other, Z=to.v*d+to.u*other;
    const cx=-(from.v*side+to.v*other)*.5, cz=(from.u*side+to.u*other)*.5;
    a.x=to.x+q*q*x+2*t*q*cx+t*t*X;
    a.z=to.z+q*q*z+2*t*q*cz+t*t*Z;
    const dx=q*(cx-x)+t*(X-cx), dz=q*(cz-z)+t*(Z-cz);
    const norm=Math.hypot(dx,dz);
    if(norm>.01) {a.u=dx/norm;a.v=dz/norm;}
    return true;
  }

  private draw(a: Actor, seconds: number) {
    const {u,v}=a, {road}=a.leg;
    const y = level(road,this.terrain,a.x,a.z)+(a.walk?.15:0);
    const yaw = -Math.atan2(v,u);
    const slope=(dx:number,dz:number) => (level(road,this.terrain,a.x+dx,a.z+dz)
      -level(road,this.terrain,a.x-dx,a.z-dz))/(2*Math.hypot(dx,dz));
    const grade=a.walk?0:slope(u*1.31,v*1.31);
    const bank=a.walk?0:slope(-v*.81,u*.81);
    const pitch=Math.atan(grade), roll=-Math.atan(bank);
    const box = (along:number,h:number,side:number,w:number,height:number,d:number,ink:number,tilt=0,
      mesh:THREE.InstancedMesh=this.parts) => {
      const i = mesh.count++;
      this.transform.position.set(a.x+u*along-v*side,y+h+grade*along+bank*side,a.z+v*along+u*side);
      this.transform.rotation.set(roll,yaw,tilt+pitch,"YZX");
      this.transform.scale.set(w,height,d);
      this.transform.updateMatrix();
      mesh.setMatrixAt(i,this.transform.matrix);
      mesh.setColorAt(i,this.color.setHex(ink));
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
      box(-.19,1.21,0,2.48,.47,1.53,0x34404b);
      box(-.19,1.46,0,2.38,.07,1.46,a.ink);
      for (const s of [-1,1]) {
        for(const t of [-1,1]) box(1.31*s,.27,.813*t,.64,.54,.2,0x242627);
        box(2.13,.62,.58*s,.08,.19,.41,0xffedc7,0,this.lamps);
        box(-2.13,.62,.58*s,.08,.17,.37,0xd62e19,0,this.lamps);
      }
    }
  }

  update(x: number, z: number, range: number, seconds: number, night=0) {
    this.visible = range < 1300;
    if (!this.visible) return;
    if (Math.hypot(this.cx-x,this.cz-z)>85 || seconds >= this.refill || seconds < this.last) {
      this.refresh(x,z);
      this.refill = seconds+12;
    }
    const dt = Math.max(0,Math.min(.25,seconds-this.last));
    this.last = seconds;
    this.parts.count = this.lamps.count = 0;
    this.lamps.material.color.setScalar(.47+night*2.55);
    this.actors = this.actors.filter(a => {
      if (!this.advance(a,dt)) return false;
      if (!a.walk || range < 650) this.draw(a,seconds);
      return true;
    });
    this.lamps.instanceMatrix.needsUpdate = this.parts.instanceMatrix.needsUpdate = true;
    if(this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
    if (this.parts.instanceColor) this.parts.instanceColor.needsUpdate = true;
  }
}
