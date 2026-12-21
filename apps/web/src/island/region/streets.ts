// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as THREE from "three";
import {Signals} from "./signals";
import { streetLamps } from "./street-lamps";
import {VehicleLights,headlight,stoplight} from "./vehicle-lights";
import {matchDirections} from "./directions";
import { dimensions, extraParts, maxParts, vehicle, vehicleBody, type Vehicle } from "./vehicles";
import {caution,type Mobility} from "./mobility";
import { ParkLife } from "./parks";
import type { Park } from "./neighborhoods";
import { People, type Terrace } from "./people";
import { distanceSquared, groundDistanceSquared, type Building, type BuildingsSource } from "./buildings";
import { foot } from "./architecture";
import { tree } from "./botany";
import { streetTree } from "./gardens";
import type { TreeSurvey } from "./tree-survey";
import { RoadNetwork, nodeKey, pavement, sidewalk, type RoadPath } from "./road-surface";
import { asphalt, concrete, level, pave, point } from "./road-mesh";
import { hash } from "./districts";
import { deckHeight } from "./landmarks";
import { type Blocks, type Point } from "./mesh";
import type { Road, RoadsSource as Roads } from "./roads";
import type { TerrainSource as Terrain } from "./terrain";

const paints = [0xefe9dc,0xb74e37,0x3d5664,0x406773,0x878f99,0xb7c7bd,0xe5b840,0x2d3441,0xd7dadb,0x6c826a,0x963b52,0xcedde6];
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
  clear?:(x:number,z:number)=>boolean, network?:RoadNetwork, biome?:string, survey?:TreeSurvey) {
  if (!biome && (landmark(r) || approach(b,r,t))) return;
  if (!(Math.hypot(r.x2-r.x1,r.z2-r.z1)>.01) ||
    (!r.bridge && t.height((r.x1+r.x2)/2,(r.z1+r.z2)/2)<0)) return;
  const graph=network ?? new RoadNetwork(roads?.query(Math.min(r.x1,r.x2)-1,Math.min(r.z1,r.z2)-1,
    Math.max(r.x1,r.x2)+1,Math.max(r.z1,r.z2)+1) ?? [r]);
  for(const link of graph.sections(r)) {
    const path=graph.path(link);
    pave(b,t,path,detail);
    if(detail && sidewalk(link) && link.width<=4.2 && clear) {
      verge(b,path,t,detail,roads,clear,biome,survey);
    } else furnish(b,path,t,detail,signs,clear,biome,survey);
  }
}

// On switchbacks the unsmoothed survey line can cross the planting
// bed. Follow the fitted curb and reject other streets and footpaths.
function verge(b:Blocks,path:RoadPath,t:Terrain,detail:number,roads:Roads|undefined,
  clear:(x:number,z:number)=>boolean,biome?:string,survey?:TreeSurvey) {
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
      if(k<.074 && !survey?.near(x,z,8)) tree(b,[x,y,z],3.6+lush*2.9,detail,biome,.28,6*k,true);
    }
  }
}

function furnish(b:Blocks,path:RoadPath,t:Terrain,detail:number,signs:THREE.Group,
  clear?:(x:number,z:number)=>boolean, biome?:string, survey?:TreeSurvey) {
  const r=path.start.arm.road;
  if(!detail || !sidewalk(r) || path.length<24) return;
  streetLamps(b,path,t,survey?(x,z)=>!survey.near(x,z,2) && (!clear || clear(x,z)):clear);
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
    const k=hash(r.x1+s,r.z1), side=k<.5 ? 1 : -1;
    const tree=at(s,side*(w+.87),.15);
    if(k>.18 && !survey?.near(tree[0],tree[2],28) && (!clear || clear(tree[0],tree[2])))
      streetTree(b,tree,k,detail,biome);
    if (k<.68 && w>=4.4 && !r.noCars && r.surface!=="unpaved") {
      const kind=vehicle(hash(r.x1+s,r.z1,43),r.width);
      const {length:long,axle,width}=dimensions(kind);
      if(s<=start.cut+long/2 || s>=length-end.cut-long/2)continue;
      const offset=-side*(w-width*.5-.125);
      const front=at(s+axle,offset)[1], rear=at(s-axle,offset)[1];
      const bank=(at(s,offset+width*.5)[1]-at(s,offset-width*.5)[1])/width;
      const ink=paints[Math.floor(hash(r.x1+s,r.z1,78)*paints.length)]!;
      const f=path.at(s),cx=f.x-f.v*offset,cz=f.z+f.u*offset;
      const grade=(front-rear)/(2*axle),direction=r.oneway ?? -side;
      const local=(a:number,h:number,c:number):Point=>[
        cx+direction*(f.u*a-f.v*c),(front+rear)/2+h+direction*(grade*a+bank*c),cz+direction*(f.v*a+f.u*c),
      ];
      const box=(pos:number,h:number,lateral:number,l:number,height:number,d:number,paint:number)=>{
        const corner=(along:number,across:number,lift:number)=>
          local(pos+l*along*.5,h+height*lift*.5,lateral+d*across*.5);
        const p=corner(-1,-1,-1),q=corner(-1,1,-1),r=corner(1,1,-1),t=corner(1,-1,-1);
        const P=corner(-1,-1,1),Q=corner(-1,1,1),R=corner(1,1,1),T=corner(1,-1,1);
        b.quad(P,Q,R,T,paint);
        b.quad(p,q,Q,P,paint);
        b.quad(q,r,R,Q,paint);
        b.quad(r,t,T,R,paint);
        b.quad(t,p,P,T,paint);
      };
      // Parked cars stay in the street mesh. Only the outward face
      // needs a cap since the inside of each wheel meets the chassis.
      const wheel=(a:number,h:number,c:number,l:number,height:number,d:number,paint:number)=>{
        const half=Math.sign(c)*d*.5;
        const edge=(i:number,depth:number)=>local(a+.5*l*Math.cos(i*Math.PI/4),
          h+.5*height*Math.sin(i*Math.PI/4),c+depth);
        const center=local(a,h,c+half);
        for(let i=0;i<8;i++){
          const p=edge(i,half),q=edge(i+1,half);
          b.triangle(p,center,q,paint);
          if(d>.1)b.quad(p,q,edge(i+1,-half),edge(i,-half),paint);
        }
      };
      vehicleBody(kind,ink,box,detail===2?box:undefined,detail===2?wheel:undefined);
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
  kind?:Vehicle;
  length?:number;
  origin?:number;
  reverse?:boolean;
  turning?:number;
  leg: Leg;
  previous?: Leg;
  pace?: number;
  brakeHold?:number;
  u:number;
  v:number;
  walk: boolean;
  distance: number;
  speed: number;
  ink: number;
  x: number;
  z: number;
}

interface Walker extends Actor {
  seed:number;
  travel:number;
  companion:"dog"|"pair"|"solo";
}
const pedestrianLimit=384;
const tile=(x:number)=>Math.floor(x/30);
const activity=(a:Walker)=>hash(a.seed*131,1,114);
const footway=(r:Road)=>!r.noWalk && (sidewalk(r) || r.kind==="path" && !r.bridge);
const offset=(r:Road,w:number,walk:boolean)=>walk ?
  r.kind==="path"?w*.36:w+pavement(w)*.778 :
  Math.min(2.05,w*.34,Math.max(.18,w-1.82),w>=4.4?w-3.25:Infinity);
const capacity=144,closeCars=36;

export class Traffic extends THREE.Group {
  private readonly parts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial(),capacity*maxParts+closeCars*extraParts);
  private readonly wheels = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.5,.5,1,16).rotateX(Math.PI/2),new THREE.MeshLambertMaterial(),closeCars*8);
  private readonly lamps = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial(),capacity*4);
  readonly lights=new VehicleLights(capacity);
  private readonly transform = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly routes = new Map<number, Leg[]>();
  private readonly lanes = new Map<Road, Leg>();
  private actors: Actor[] = [];
  private walkers: Walker[]=[];
  readonly people=new People();
  private parkLife=new ParkLife();
  parks?:(x:number,z:number,radius:number)=>Park[];
  private restricted:Park[]=[];
  counters:{x:number;z:number;rate:number}[]=[];
  moved(x:number,z:number){return Math.hypot(this.cx-x,this.cz-z)>85;}
  demandChanged(){
    this.invalidate();
  }
  private walls=new Map<number,Building[]>();
  deck?:(road:Road,x:number,z:number)=>number|undefined;
  mobility?:Mobility;
  directions?:Roads;
  private clusters:ReturnType<Mobility["controls"]>["clusters"]=[];
  readonly signals=new Signals();
  hubs?: (x:number,z:number,radius:number)=>readonly {x:number;z:number;use:string;intensity?:number;kind?:string}[];
  private drawRadius2=0;
  private eyeX=0;
  private eyeZ=0;
  private cx = Infinity;
  private cz = Infinity;
  private last = 0;
  private refill = 0;

  constructor(private readonly roads: Roads, private readonly terrain: Terrain,
    private readonly buildings?:BuildingsSource) {
    super();
    this.parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parts.frustumCulled = false;
    this.parts.castShadow = this.parts.receiveShadow = true;
    this.parts.count = 0;
    this.wheels.count=0;
    this.wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.wheels.frustumCulled=false;
    this.wheels.castShadow=this.wheels.receiveShadow=true;
    this.parts.add(this.wheels);
    this.lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lamps.frustumCulled = false;
    this.lamps.count = 0;
    this.lamps.add(this.lights);
    this.add(this.parts,this.lamps,this.people.near,this.people.far,this.signals);
  }

  invalidate(){
    this.cx=Infinity;
    this.walls.clear();
  }
  reset(){
    this.invalidate();
    this.walkers=[];
    this.people.reset();
    this.signals.reset();
    this.actors=[];
    this.routes.clear();
    this.lanes.clear();
    this.parts.count=this.lamps.count=this.wheels.count=0;
    this.lights.begin();
  }
  private refresh(x: number, z: number) {
    this.cx = x;
    this.cz = z;
    this.routes.clear();
    this.lanes.clear();
    this.actors = this.actors.filter(a => Math.hypot(a.x-x,a.z-z) < 500);
    this.walkers=this.walkers.filter(a=>(a.x-x)**2+(a.z-z)**2<420**2);
    const present=new Set(this.walkers.map(a=>a.seed));
    if(this.walls.size>560)this.walls.clear();
    const occupied = new Set<number>();
    for(const actor of this.actors){
      occupied.add(nodeKey(actor.leg.road.x1,actor.leg.road.z1));
      if(actor.origin!==undefined)occupied.add(actor.origin);
    }
    let roads = this.roads.query(x-540,z-540,x+540,z+540);
    if(this.directions)roads=roads.map(matchDirections(this.directions.query(x-665,z-665,x+665,z+665)));
    const network = new RoadNetwork(roads,this.roads,[x-540,z-540,x+540,z+540]);
    const around = roads.flatMap(r=>network.sections(r)).filter(r => sidewalk(r) || footway(r) ?
      this.terrain.height((r.x1+r.x2)/2,(r.z1+r.z2)/2)>0 :
      r.bridge && (r.kind==="street" || r.kind==="arterial" ||
        r.kind==="motorway" && this.deck?.(r,(r.x1+r.x2)/2,(r.z1+r.z2)/2)!==undefined) && !landmark(r));
    around.sort((a,b) => (a.x1-x)**2+(a.z1-z)**2 - (b.x1-x)**2-(b.z1-z)**2);
    // Mark busy footways once per neighborhood refresh. The venue index
    // stays out of the frame loop. A station draws from a wider catchment.
    const parks=this.parks?.(x,z,470)??[];
    this.parkLife.refresh(parks,x,z,this.terrain,this.roads,this.buildings);
    this.restricted=parks.filter(p=>p.dog==="no");
    const busy=new Map<number,number>(),green=new Set<number>(),runs=new Set<number>();
    for(const hub of this.hubs?.(x,z,350)??[]){
      if(!Number.isFinite(hub.x+hub.z))continue;
      const ix=tile(hub.x),iz=tile(hub.z),reach=hub.use==="transit"?2:1;
      const salience=hub.use==="transit"?1.3:hub.use==="park"?.65:1;
      for(let i=-reach;i<=reach;i++)for(let j=-reach;j<=reach;j++){
        const k=(ix+i)*65536+iz+j;
        const interest=(hub.intensity??1)*salience/(1+.16*(i*i+j*j));
        busy.set(k,Math.max(busy.get(k)??0,interest));
        if(hub.use==="park")green.add(k);
        if(hub.kind==="dog park")runs.add(k);
      }
    }
    const retained=this.actors.length;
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
      if(footway(r) && this.walkers.length<pedestrianLimit){
        const start=path.start.trim, open=length-start-path.end.trim;
        // Measure in metres, so a single long link has as many pedestrians
        // as a chain of short ones. Alternate sides along each sidewalk.
        const gap=r.kind==="arterial"?8:r.kind==="path"?17:11;
        const centerKey=tile((r.x1+r.x2)/2)*65536+tile((r.z1+r.z2)/2);
        let density=1+.85*(busy.get(centerKey)??0);
        // A counter measures passages across a line. Blend the nearest
        // count into the density of groups within a short walk.
        let best=95,rate=0;
        for(const c of this.counters){
          const p=foot(r,c.x,c.z),d=Math.hypot(p.x-c.x,p.z-c.z);
          if(d<best){best=d;rate=c.rate;}
        }
        if(best<95)density+=(Math.min(3.9,.44+rate*.105)-density)*(.92*(1-best/95)**2);
        const groups=open<5?0:Math.min(24,Math.max(1,Math.round(open*density/gap)));
        for(let i=0;i<groups && this.walkers.length<pedestrianLimit;i++){
          const seed=hash(r.x1+r.x2,r.z1+r.z2,65+i);
          if(present.has(seed))continue;
          const t=(i+.23+.54*seed)/groups;
          const d=start+t*open;
          const center=path.at(d);
          if((center.x-x)**2+(center.z-z)**2>270**2)continue;
          const leg=(i+Math.round(hash(r.x1,r.z1,93)))%2?forward:backward;
          const k=hash(seed*147,seed*79);
          const wide=r.kind==="path"?center.w>=1:pavement(center.w)>1.48;
          const pets=runs.has(centerKey)?.55:green.has(centerKey)?.27:.09;
          const companion=wide && k<pets?"dog":wide && k<pets+.245?"pair":"solo";
          const speed=(k>(green.has(centerKey)?.75:.91)?2.18:1.07)+.47*hash(seed*233,2);
          this.walkers.push({leg,seed,travel:0,companion,speed,walk:true,distance:leg.forward?d:length-d,
            ink:0,x:center.x,z:center.z,u:leg.u,v:leg.v});
          present.add(seed);
        }
      }
      if(r.kind==="path" || r.noCars)continue;
      if(r.oneway)this.lanes.set(r,r.oneway===1?forward:backward);
      else if(r.width<=4.2) {narrow.add(a);narrow.add(b);}
      if (length < 18 || occupied.has(a) || this.actors.length >= capacity ||
          Math.hypot(r.x1-x,r.z1-z) > 380 || (this.actors.length && !r.bridge && hash(r.x1,r.z1,6)<.58)) continue;
      const k=hash(r.x1,r.z1,4), leg=this.lanes.get(r)??(k<.5?forward:backward);
      const kind=vehicle(hash(r.x1,r.z1,97),r.width);
      const body=dimensions(kind).length;
      const margin=body/2+offset(r,r.width/2,false)+.6;
      const distance=margin+(length-2*margin)*hash(r.x1,r.z1,7);
      const center=path.at(leg.forward?distance:length-distance);
      if(this.actors.some(car=>(car.x-center.x)**2+(car.z-center.z)**2<((body+(car.length??4.34))*.5+2.5)**2))continue;
      this.actors.push({leg,walk:false,distance,speed:5+4*k,kind,length:body,origin:a,
        ink:paints[Math.floor(k*paints.length)]!,x:center.x,z:center.z,u:leg.u,v:leg.v});
      occupied.add(a);
    }
    // Survey links are recreated on each refresh. Keep the same car and
    // its queue position, but point it at the matching new directed link.
    for(let i=0;i<retained;i++){
      const actor=this.actors[i]!,old=actor.leg;
      const leg=this.routes.get(nodeKey(old.x,old.z))?.find(l=>l.end===old.end && l.road.kind===old.road.kind);
      if(leg)actor.leg=leg;
    }
    const controls=this.mobility?.controls(x,z,680);
    this.clusters=controls?.clusters??[];
    this.signals.refresh(controls?.lights??[],this.routes,this.terrain);

    // On untagged single-lane chains, choose a consistent downhill
    // direction. Never replace an explicit mapped direction.
    const starts:Leg[]=[];
    for(const node of narrow) {
      const out=this.routes.get(node)!.filter(l=>l.road.kind!=="path" && !l.road.noCars &&
        !l.road.oneway && l.road.width<=4.2);
      if(out.length===1) starts.push(out[0]!);
    }
    starts.sort((a,b)=>this.terrain.height(b.x,b.z)-this.terrain.height(a.x,a.z));
    for(const start of starts) {
      let link:Leg|undefined=start;
      while(link && !this.lanes.has(link.road)) {
        this.lanes.set(link.road,link);
        link=this.routes.get(link.end)?.find(l=>l.road.kind!=="path" && !l.road.noCars &&
          l.road.width<=4.2 && !this.lanes.has(l.road));
      }
    }
  }

  // Follow connected street segments through intersections. Prefer the same
  // named street, then the shallowest turn. Never jump to a parallel street.
  private next(old:Leg,walk:boolean) {
    let next:Leg|undefined,best=-.25;
    const out=old.path.at(old.forward?old.length:0);
    for(const option of this.routes.get(old.end) ?? []) {
      if((option.road.kind==="path")!==(old.road.kind==="path") || (walk && !footway(option.road)))continue;
      if(!walk && (option.road.noCars || (this.lanes.has(option.road) && this.lanes.get(option.road)!==option)))continue;
      const entry=option.path.at(option.forward?0:option.length);
      const alignment=(out.u*entry.u+out.v*entry.v)*(old.forward===option.forward?1:-1);
      if(alignment<-.5) continue;
      const score=alignment+(option.road.name===old.road.name?1:0);
      if(score>best) {best=score;next=option;}
    }
    return next;
  }

  // Dead ends occur in residential cul-de-sacs and where a tile has
  // not arrived yet. Turn only when the whole car can sweep across
  // the road. On a narrow lane wait at the end until a link opens.
  private turn(a:Actor,dt:number,margin:number){
    const {leg,kind}=a;
    const back=this.routes.get(leg.end)?.find(l=>l.end===nodeKey(leg.x,leg.z) && l.road.kind===leg.road.kind);
    if(!back || !kind || back.road.oneway || back.road.noCars)return false;
    const f=leg.path.at(leg.forward?leg.length-margin:margin);
    const {length,width}=dimensions(kind),r=offset(leg.road,f.w,false);
    if(f.w<Math.hypot(length/2,r+width/2)+.12 || this.lanes.has(leg.road))return false;
    a.turning=Math.min(1,(a.turning??0)+dt/(2.1+r));
    const c=Math.cos(a.turning*Math.PI),s=Math.sin(a.turning*Math.PI);
    const u=leg.forward?f.u:-f.u,v=leg.forward?f.v:-f.v;
    a.x=f.x+r*(u*s-v*c);
    a.z=f.z+r*(v*s+u*c);
    a.u=u*c+v*s;
    a.v=v*c-u*s;
    if(a.turning===1){
      a.leg=back;
      a.distance=margin;
      delete a.previous;
      delete a.turning;
    }
    return true;
  }

  private advance(a:Actor,dt:number) {
    const lane=!a.walk && this.lanes.get(a.leg.road);
    // Late-arriving direction data applies on entry to the next link.
    // Turning an occupied car in place would jump it across the median.
    if(lane && a.leg!==lane && !a.leg.road.oneway) {a.distance=a.leg.length-a.distance;a.leg=lane;}
    const scale=a.walk?1:(a.leg.road.width<=4.2?.55:a.leg.road.surface==="unpaved"?.72:1)*
      (a.leg.road.bridge?1:caution(a.x,a.z,this.clusters));
    let cruise=a.speed;
    let remaining=Infinity,margin=0;
    if(!a.walk && a.leg.length-a.distance<32 && (a.turning!==undefined || !this.next(a.leg,false))){
      margin=Math.min(a.leg.length*.45,(a.length??0)/2+offset(a.leg.road,a.leg.road.width/2,false)+.4);
      remaining=Math.max(0,a.leg.length-margin-a.distance);
      cruise=Math.min(cruise,Math.sqrt(1+5*remaining));
    }
    const previous=a.pace??a.speed;
    if(dt>0 || a.pace===undefined)a.pace=this.signals.speed(a,dt,cruise*scale,l=>this.next(l,a.walk));
    if(!a.walk && dt>0){
      // Use actual travel, including the last few centimetres allowed by
      // the queue or road end. A short hold prevents pulse-width flicker.
      const pace=Math.min(a.pace,remaining/dt);
      a.brakeHold=pace<.12 || previous-pace>.55*dt?.22:
        pace>previous+.2*dt?0:Math.max(0,(a.brakeHold??0)-dt);
    }
    const step=a.pace*dt;
    a.distance+=Math.min(step,remaining);
    if(step>=remaining && this.turn(a,dt,margin))return;
    while (a.distance >= a.leg.length) {
      const next=this.next(a.leg,a.walk);
      if(!next){
        // Return on the same pavement. Flipping heading alone would
        // teleport the walker to the sidewalk across the carriageway.
        const back=a.walk && this.routes.get(a.leg.end)?.find(l=>
          l.end===nodeKey(a.leg.x,a.leg.z) && l.road.kind===a.leg.road.kind);
        if(!back){a.distance=a.leg.length;break;}
        a.reverse=!a.reverse;
        delete a.previous;
        a.distance-=a.leg.length;
        a.leg=back;
      }else{
        a.previous=a.leg;
        a.distance-=a.leg.length;
        a.leg=next;
      }
    }
    const {path,length,forward}=a.leg;
    const f=path.at(forward?a.distance:length-a.distance);
    a.u=forward?f.u:-f.u;
    a.v=forward?f.v:-f.v;
    const sideSign=a.reverse?-1:1;
    const laneOffset=sideSign*offset(a.leg.road,f.w,a.walk);
    a.x=f.x-a.v*laneOffset;
    a.z=f.z+a.u*laneOffset;
    // Blend both offset lanes through the unmarked junction, starting
    // and finishing tangent to the painted carriageway.
    const entry=(l:Leg)=>(l.forward?l.path.start:l.path.end).trim;
    const exit=(l:Leg)=>(l.forward?l.path.end:l.path.start).trim;
    const leaving=a.distance<entry(a.leg);
    if(!leaving && a.distance<=length-exit(a.leg)) return;
    const from=leaving?a.previous:a.leg, to=leaving?a.leg:this.next(a.leg,a.walk);
    if(!from || !to) return;
    const h=exit(from), d=entry(to);
    const t=(h+a.distance-(leaving?0:length))/(h+d), q=1-t;
    const side=sideSign*offset(from.road,from.road.width/2,a.walk), other=sideSign*offset(to.road,to.road.width/2,a.walk);
    const x=-from.u*h-from.v*side, z=-from.v*h+from.u*side;
    const X=to.u*d-to.v*other, Z=to.v*d+to.u*other;
    const cx=-(from.v*side+to.v*other)*.5, cz=(from.u*side+to.u*other)*.5;
    a.x=to.x+q*q*x+2*t*q*cx+t*t*X;
    a.z=to.z+q*q*z+2*t*q*cz+t*t*Z;
    const dx=q*(cx-x)+t*(X-cx), dz=q*(cz-z)+t*(Z-cz);
    const norm=Math.hypot(dx,dz);
    if(norm>.01) {a.u=dx/norm;a.v=dz/norm;}
  }

  private carHeight({road,path}:Leg,x:number,z:number){
    if(road.bridge){
      // A wheelbase straddling the end of a model still needs its
      // longitudinal deck grade until the car changes road links.
      const deck=this.deck?.(road,x,z);
      if(deck!==undefined)return deck;
    }
    return level(road,this.terrain,x,z,path);
  }
  private draw(a: Actor,close:boolean) {
    const {u,v}=a, {road}=a.leg;
    const y = this.carHeight(a.leg,a.x,a.z);
    const yaw = -Math.atan2(v,u);
    const slope=(dx:number,dz:number) => (this.carHeight(a.leg,a.x+dx,a.z+dz)
      -this.carHeight(a.leg,a.x-dx,a.z-dz))/(2*Math.hypot(dx,dz));
    const kind=a.kind!,{axle,length,width}=dimensions(kind);
    const braking=(a.brakeHold??0)>0;
    const grade=slope(u*axle,v*axle);
    const bank=slope(-v*.81,u*.81);
    const pitch=Math.atan(grade), roll=-Math.atan(bank);
    const box = (along:number,h:number,side:number,w:number,height:number,d:number,ink:number,
      mesh:THREE.InstancedMesh=this.parts,intensity=1) => {
      const i = mesh.count++;
      this.transform.position.set(a.x+u*along-v*side,y+h+grade*along+bank*side,a.z+v*along+u*side);
      this.transform.rotation.set(roll,yaw,pitch,"YZX");
      this.transform.scale.set(w,height,d);
      this.transform.updateMatrix();
      mesh.setMatrixAt(i,this.transform.matrix);
      mesh.setColorAt(i,this.color.setHex(ink).multiplyScalar(intensity));
    };
    vehicleBody(kind,a.ink,box,
      (along,h,side,w,height,d,ink)=>{
        const front=along>0,sign=front?1:-1;
        box(along,h,side,w,height,d,!front && braking?stoplight:ink,this.lamps,
          front?1:braking?2.6:1-.68*this.lights.level);
        const {x,y,z}=this.transform.position;
        this.lights.glows.addLens(x+sign*u*.084,y,z+sign*v*.084,sign*u,sign*v,
          front?1.14:braking?.91:.57,front?headlight:stoplight,front?.8:braking?1.1:.41);
      },
      close?(along,h,side,w,height,d,ink)=>box(along,h,side,w,height,d,ink,this.wheels):undefined);
    if(!this.lights.visible)return;
    const left=a.leg.length-a.distance-length*.5;
    const reach=left>13 || this.next(a.leg,false)?13:Math.max(0,left+1);
    if(reach>1 && !a.turning)this.lights.pools.paint(a.x,y,a.z,u,v,grade,bank,
      length*.5,reach,width*.33,headlight,.27*Math.min(1,reach/4),
      s=>this.carHeight(a.leg,a.x+u*s,a.z+v*s));
    if(braking)this.lights.pools.paint(a.x,y,a.z,u,v,grade,bank,-length*.5,-2.2,width*.33,stoplight,.19);
  }

  // Survey widths can put the pavement under a facade. Test nearby
  // outlines, including their courtyards, in a cached 30 m cell.
  private indoors(x:number,z:number){
    if(!this.buildings)return false;
    const i=tile(x),j=tile(z),key=i*65536+j;
    let walls=this.walls.get(key);
    if(!walls){
      walls=this.buildings.query(i*30-1,j*30-1,i*30+31,j*30+31);
      this.walls.set(key,walls);
    }
    for(const b of walls)if(x>b.minX-.3 && x<b.maxX+.3 && z>b.minZ-.3 && z<b.maxZ+.3 &&
      groundDistanceSquared(b,x,z)<.09)return true;
    return false;
  }

  private pedestrian(a:Walker,dt:number,night:number){
    const {road,path}=a.leg;
    const start=a.leg.forward?path.start.trim:path.end.trim;
    const end=a.leg.forward?path.end.trim:path.start.trim;
    const crossing=Math.min(a.distance-start,a.leg.length-a.distance-end);
    // Conversations pause away from intersections. Distance drives feet,
    // so both walkers stop moving when they turn to face one another.
    const room=road.kind!=="path"?Math.max(0,Math.min(1,(pavement(road.width/2)-.57)/1.24)):
      Math.min(1,road.width/2.6);
    const chat=a.companion==="pair" && room>.8 && crossing>2 &&
      (this.last+64*a.seed)%33<6;
    this.advance(a,chat?0:dt);
    const speed=chat?0:a.pace??0;
    a.travel+=dt*speed;
    if((a.x-this.eyeX)**2+(a.z-this.eyeZ)**2>=this.drawRadius2 || activity(a)<night*.64)return;
    if(this.indoors(a.x,a.z)){
      // A bay window may cover the outer reach of the nominal sidewalk.
      // Keep walking on the remaining pavement when the curb is clear.
      const shift=(a.reverse?-1:1)*room*.78;
      const x=a.x+a.v*shift,z=a.z-a.u*shift;
      if(road.kind==="path" || this.indoors(x,z))return;
      a.x=x;a.z=z;
    }
    const curb=road.kind==="path"?0:.15*Math.min(1,Math.max(0,crossing+.5));
    const y=this.carHeight(a.leg,a.x,a.z)+curb;
    const {u,v}=a;
    const side=(a.reverse?.652:-.652)*room;
    const ahead=a.companion==="dog"?.86+.16*Math.sin(a.travel):-.134;
    const x=a.x+u*ahead-v*side,z=a.z+v*ahead+u*side;
    if(a.companion!=="solo" && room>.66 && !this.indoors(x,z)){
      const other=this.carHeight(a.leg,x,z)+curb;
      if(a.companion==="dog"){
        if(this.restricted.some(p=>distanceSquared(p,x,z)<.5)){
          this.people.human(a,y,a.seed,a.travel,speed);
          return;
        }
        this.people.human(a,y,a.seed,a.travel,speed,false,{ahead,across:side,rise:other-y});
        return;
      }
      this.people.human({x,z,u:chat?-v:u,v:chat?u:v},other,hash(a.seed*283,4),a.travel,speed,chat);
    }
    this.people.human(chat?{x:a.x,z:a.z,u:v,v:-u}:a,y,a.seed,a.travel,speed,chat);
  }

  update(x: number, z: number, range: number, seconds: number, night=0,
    terraces:readonly Terrace[]=[],rain=0) {
    this.visible = range < 1300;
    this.lights.begin(this.visible?night:0);
    if (!this.visible) return;
    if (this.moved(x,z) || seconds >= this.refill || seconds < this.last) {
      this.refresh(x,z);
      this.refill = seconds+12;
    }
    const dt = Math.max(0,Math.min(.25,seconds-this.last));
    this.last = seconds;
    this.eyeX=x;
    this.eyeZ=z;
    this.drawRadius2=Math.min(345,range*1.75+70)**2;
    this.signals.update(seconds,this.actors,night);
    this.people.begin(x,z,range,seconds,night,rain);
    if(range<500)this.parkLife.draw(this.people,seconds,night,rain);
    if(this.drawRadius2)this.people.terraces(terraces);
    // Positions change between network refreshes. Allocate the nearest
    // walkers first when a full park or terrace is also in view.
    this.walkers.sort((a,b)=>(a.x-x)**2+(a.z-z)**2-(b.x-x)**2-(b.z-z)**2);
    for(const a of this.walkers)this.pedestrian(a,dt,night);
    this.people.finish();
    this.parts.count=this.lamps.count=this.wheels.count=0;
    this.lamps.material.color.setScalar(.47+night*1.54);
    for(const a of this.actors){
      this.advance(a,dt);
      this.draw(a,range<185 && (a.x-x)**2+(a.z-z)**2<112**2 && this.wheels.count<closeCars*8);
    }
    this.lights.finish();
    for(const mesh of [this.parts,this.lamps,this.wheels]){
      for(const buffer of [mesh.instanceMatrix,mesh.instanceColor]){
        if(!buffer || !mesh.count)continue;
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0,mesh.count*buffer.itemSize);
        buffer.needsUpdate=true;
      }
    }
  }
}
