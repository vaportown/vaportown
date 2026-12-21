// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { foot } from "./architecture";
import { groundDistanceSquared, type Building, type BuildingsSource } from "./buildings";
import { hash } from "./districts";
import { People } from "./people";
import { level } from "./road-mesh";
import { VehicleLights,headlight,stoplight } from "./vehicle-lights";
import { RoadNetwork, pavement, sidewalk, type RoadPath } from "./road-surface";
import type { Road, RoadsSource } from "./roads";
import type { TerrainSource } from "./terrain";

export type TravelPath={
  kind:"cycle"|"run"; points:readonly number[];
  surface?:boolean; oneway?:boolean; left?:boolean; weight?:number;
};

type XY={x:number;z:number};
type Node=XY & {
  u:number; v:number; s:number; y:number; bank:number; width:number; ribbon:boolean;
};
type Ride={
  path:TravelPath; nodes:Node[]; length:number; loop:boolean; speed:number; seed:number;
};
type Deck=(r:Road,x:number,z:number)=>number|undefined;
const {sin,cos,hypot,PI}=Math,tau=2*PI;
const clamp=(n:number)=>T.MathUtils.clamp(n,0,1);
const blend=(a:number,b:number,t:number)=>a+(b-a)*t;
const distance=(a:XY,b:XY)=>hypot(a.x-b.x,a.z-b.z);
const interpolate=(a:XY,b:XY,t:number)=>({x:blend(a.x,b.x,t),z:blend(a.z,b.z,t)});
const maxBikes=44,maxRunners=68;

// Fit short quadratic bends without moving the ends of open ways. The
// cumulative length of the resulting centreline drives both feet and wheels.
function measure(path:TravelPath,budget:number):Ride|undefined {
  const p=path.points,controls:XY[]=[];
  if(!Array.isArray(p) || p.length<4 || p.length%2 || p.length>4096)return;
  for(let i=0;i<p.length;i+=2){
    const q={x:p[i]!,z:p[i+1]!};
    if(!(Number.isFinite(q.x) && Number.isFinite(q.z) && Math.abs(q.x)<2e6 && Math.abs(q.z)<2e6))return;
    if(!controls.length || distance(q,controls.at(-1)!)>.12)controls.push(q);
  }
  if(controls.length<2)return;
  const first=controls[0]!,loop=controls.length>3 && distance(first,controls.at(-1)!)<.35;
  if(loop)controls.pop();
  const knots:XY[]=[];
  const n=controls.length;
  for(let j=0;j<n;j++){
    const m=controls[j]!,a=controls[(j+n-1)%n]!,b=controls[(j+1)%n]!;
    if(!loop&&(j===0||j===n-1)){knots.push(m);continue;}
    const l=distance(a,m),r=distance(m,b);
    const angle=Math.acos(T.MathUtils.clamp(((m.x-a.x)*(b.x-m.x)+(m.z-a.z)*(b.z-m.z))/(l*r),-1,1));
    if(angle<.12){knots.push(m);continue;}
    const cut=Math.min(.42*l,.42*r,3.6);
    const start=interpolate(m,a,cut/l),end=interpolate(m,b,cut/r);
    const steps=Math.ceil(angle/.34);
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      knots.push(interpolate(interpolate(start,m,t),interpolate(m,end,t),t));
    }
    if(knots.length>budget)return;
  }
  if(loop)knots.push(knots[0]!);
  const nodes:Node[]=[];
  let length=0;
  for(let i=0;i<knots.length;i++){
    const a=knots[i?i-1:i]!,b=knots[i]!,steps=Math.max(1,Math.ceil(distance(a,b)/2.25));
    if(nodes.length+steps>budget)return;
    for(let j=1;j<=steps;j++){
      const q=interpolate(a,b,j/steps);
      const d=nodes.length?distance(q,nodes.at(-1)!):0;
      if(d<.04 && nodes.length)continue;
      length+=d;
      nodes.push({x:q.x,z:q.z,s:length,u:0,v:0,y:NaN,bank:0,width:path.kind==="cycle"?1.32:1.15,ribbon:false});
    }
  }
  if(length<9)return;
  for(let i=0;i<nodes.length;i++){
    const a=nodes[i-1]??nodes[loop?nodes.length-2:0]!,b=nodes[i+1]??nodes[loop?1:nodes.length-1]!;
    const d=distance(a,b),m=nodes[i]!;
    if(!(d>.01))return;
    m.u=(b.x-a.x)/d;m.v=(b.z-a.z)/d;
  }
  const seed=hash(first.x,first.z,Math.round(length*10));
  return {path,nodes,length,seed,loop,speed:path.kind==="cycle"?4.2+seed*2.4:2.36+seed*.64};
}

// Query a small square once per refresh. Crossings can use the roadway
// height. Parallel motor lanes and walls are never a substitute for a path.
class Survey {
  private cells=new Map<number,{roads:Road[];walls:Building[]}>();
  private grades=new Map<Road,RoadPath>();
  constructor(private roads:RoadsSource,private terrain:TerrainSource,private buildings?:BuildingsSource,private deck?:Deck){}

  place(p:Node,path:TravelPath){
    const {x,z,u,v}=p,i=Math.floor(x/32),j=Math.floor(z/32),key=i*131072+j;
    let cell=this.cells.get(key);
    if(!cell){
      const west=i*32,north=j*32;
      cell={
        roads:this.roads.query(west-20,north-20,west+52,north+52),
        walls:this.buildings?.query(west-3,north-3,west+35,north+35)??[],
      };
      this.cells.set(key,cell);
    }
    if(cell.roads.length>384 || cell.walls.length>240)return;
    let best=Infinity,route:Road|undefined,ribbon=!!path.surface;
    for(const r of cell.roads){
      const f=foot(r,x,z),d=distance(f,p);
      if(d>r.width/2+(sidewalk(r)?pavement(r.width/2):0)+.45){
        if(d<=r.width/2+(sidewalk(r)?pavement(r.width/2):0)+p.width)ribbon=false;
        continue;
      }
      const dx=r.x2-r.x1,dz=r.z2-r.z1,parallel=Math.abs(dx*u+dz*v)>.77*hypot(dx,dz);
      if(r.bridge && !parallel)continue;
      if(r.kind!=="path" && (parallel || r.kind==="ramp" || r.kind==="motorway"))return;
      if(d<best){best=d;route=r;}
    }
    const ground=this.terrain.height(x,z);
    if(!route?.bridge){
      for(const b of cell.walls)if(x>b.minX-2&&x<b.maxX+2&&z>b.minZ-2&&z<b.maxZ+2 &&
        !(groundDistanceSquared(b,x,z)>2.56))return;
      if(!(ground>.45))return;
    }
    if(route){
      if(route.bridge){
        const deck=this.deck?.(route,x,z);
        if(deck!==undefined){p.y=deck;return;}
        if(!this.grades.has(route)){
          const bounds:[number,number,number,number]=[i*32-20,j*32-20,i*32+52,j*32+52];
          const network=new RoadNetwork(cell.roads,this.roads,bounds);
          for(const r of cell.roads)if(r.bridge && !this.grades.has(r))this.grades.set(r,network.path(r));
        }
      }
      p.y=level(route,this.terrain,x,z,this.grades.get(route));
      return;
    }
    const left=this.terrain.height(x+v*p.width,z-u*p.width);
    const right=this.terrain.height(x-v*p.width,z+u*p.width);
    if(!(left>.45 && right>.45 && Math.abs(left-right)<.65))return;
    p.bank=(right-left)/(2*p.width);
    p.y=ground+(path.surface?(path.kind==="cycle"?.105:.085):.02);
    p.ribbon=ribbon;
  }
}

// Share each transverse section between consecutive triangles. Separate
// normals at the edge keep the top smooth without softening its shoulders.
const asphalt=new T.Color(0x676d69),track=new T.Color(0xb98569),edge=new T.Color(0x776c5c),paint=new T.Color(0xe1dbc3);
class Ribbons {
  private xyz:number[]=[];
  private normal:number[]=[];
  private colors:number[]=[];
  private indices:number[]=[];
  add(nodes:Node[],path:TravelPath){
    const ink=path.kind==="cycle"?asphalt:track;
    let previous=-1;
    for(let i=0;i<nodes.length;i++){
      const p=nodes[i]!;
      if(!p.ribbon || !Number.isFinite(p.y)){previous=-1;continue;}
      const a=nodes[i-1]??p,c=nodes[i+1]??p;
      const slope=Number.isFinite(c.y+a.y)?(c.y-a.y)/(c.s-a.s):0;
      const vertex=(d:number,h:number,side:number,color:T.Color)=>{
        this.xyz.push(p.x-p.v*d,p.y+p.bank*d+h,p.z+p.u*d);
        if(side)this.normal.push(-p.v*side,0,p.u*side);
        else this.normal.push(p.bank*p.v-slope*p.u,1,-p.bank*p.u-slope*p.v);
        this.colors.push(color.r,color.g,color.b);
      };
      const j=this.xyz.length/3;
      vertex(-p.width,0,0,ink);vertex(p.width,0,0,ink);
      for(const side of [-1,1]){
        vertex(p.width*side,0,side,edge);vertex(p.width*side,-.23,side,edge);
      }
      const stripe=ink===asphalt && !path.oneway;
      if(stripe){vertex(-.047,.014,0,paint);vertex(.047,.014,0,paint);}
      if(previous>=0){
        const strip=(n:number,k:number)=>{
          this.indices.push(previous+n,previous+k,j+k,previous+n,j+k,j+n);
        };
        strip(0,1);strip(3,2);strip(4,5);
        if(stripe && Math.floor((a.s+p.s)/4)%2===0)strip(6,7);
      }
      previous=j;
    }
  }
  geometry(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(this.xyz,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(this.colors,3));
    geometry.setAttribute("normal",new T.Float32BufferAttribute(this.normal,3));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

const lane=.47;
function position(ride:Ride,seconds:number,index:number,count:number){
  const {path,nodes,length,loop,speed}=ride;
  const both=!loop && !path.oneway;
  const lengthInUse=loop?length:length-2.5;
  // Slow to walking pace before doubling back on an open two-way
  // trail. Integrate the approach and departure to preserve wheel phase.
  const slow=1.06;
  const brake=both?Math.min(lengthInUse*.4,(speed*speed-slow*slow)/3.7):0;
  const ramp=2*brake/(speed+slow),sweep=PI*lane;
  const duration=2*ramp+(lengthInUse-2*brake)/speed;
  // A one-way line has no return lane. Leave time off the surveyed
  // segment between distinct arrivals without moving the other slots.
  const through=!loop && path.oneway && path.kind==="cycle";
  const half=duration+(both?sweep/slow:through?1.8:0),period=both?2*half:half;
  const clock=seconds+period*((index/count+ride.seed)%1);
  const time=clock%period,reverse=both&&time>=half;
  const local=reverse?time-half:time;
  if(through && local>=duration)return;
  const turn=Math.max(0,local-duration)*slow/lane;
  const edge=Math.min(local,duration-local);
  const approach=(t:number)=>t*(slow+(speed-slow)*t/(2*ramp));
  const leg=local>=duration?lengthInUse:local<ramp?approach(local):
    edge<ramp?lengthInUse-approach(edge):brake+(local-ramp)*speed;
  const travel=(Math.floor(clock/half)*(lengthInUse+(both?sweep:0)))+leg+turn*lane;
  const dir=reverse?-1:1;
  const s=loop?leg:reverse?length-1.25-leg:leg+1.25;
  let lo=0,hi=nodes.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(nodes[mid]!.s<=s)lo=mid;else hi=mid;
  }
  const a=nodes[lo]!,b=nodes[hi]!;
  if(!Number.isFinite(a.y+b.y))return;
  const t=(s-a.s)/(b.s-a.s),u=blend(a.u,b.u,t),v=blend(a.v,b.v,t);
  const norm=hypot(u,v);
  if(norm<.2)return;
  const side=path.left?-1:1;
  const w=path.oneway?0:dir*side*lane*cos(turn),advance=dir*lane*sin(turn);
  const x=blend(a.x,b.x,t)+(u*advance-v*w)/norm,z=blend(a.z,b.z,t)+(v*advance+u*w)/norm;
  const slope=(b.y-a.y)/(b.s-a.s);
  const y=blend(a.y,b.y,t)+advance*slope+w*blend(a.bank,b.bank,t);
  const heading=Math.atan2(v,u)+(reverse?PI:0)-turn*side;
  const curve=turn>0?-side/lane:dir*(a.u*b.v-b.u*a.v)/(b.s-a.s);
  const pace=ramp?blend(slow,speed,clamp(edge/ramp)):speed;
  const coverage=through?T.MathUtils.smoothstep(edge,0,.47):1;
  const arrival=through?Math.floor(clock/period):0;
  return {x,y,z,u:cos(heading),v:sin(heading),travel,pace,coverage,arrival,slope:slope*dir*cos(turn),curve,
    bank:blend(a.bank,b.bank,t)*dir*cos(turn),braking:both && local>=duration-ramp,
    ahead:loop?Infinity:lengthInUse-leg};
}

type Sample=NonNullable<ReturnType<typeof position>>;
const tyre=0x262527,metal=0xa1a5a8;
const paints=[0x315f84,0xa63827,0xdedcd6,0x137469,0x484344,0xefbd44];
const jerseys=[0xbc4441,0x305765,0xf5df79,0xec8647,0x639d90,0xe8e1d2,0x473e52];
const skins=[0x75402a,0xbb7349,0xf1bd94,0xdf9c76,0x915635];
const pick=(colors:number[],seed:number)=>colors[Math.floor(seed*colors.length)]!;

function batch(geometry:T.BufferGeometry,size:number){
  const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),size);
  const coverage=new T.InstancedBufferAttribute(new Float32Array(size),1);
  geometry.setAttribute("coverage",coverage.setUsage(T.DynamicDrawUsage));
  // A shared screen-space mask fades the entire bicycle together, including
  // its shadow, with opaque depth testing and full-size wheel geometry.
  mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  for(const material of [mesh.material,mesh.customDepthMaterial]){
    material.onBeforeCompile=shader=>{
      shader.vertexShader="attribute float coverage; varying float vCoverage;\n"+
        shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vCoverage=coverage;");
      shader.fragmentShader="varying float vCoverage;\n"+shader.fragmentShader.replace(
        "#include <alphahash_fragment>",`
        float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(vCoverage<=threshold)discard;`);
    };
  }
  mesh.frustumCulled=false;
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.count=0;
  mesh.setColorAt(0,new T.Color());
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
  return mesh;
}

export class ActiveTravel extends T.Group {
  paths?:(x:number,z:number,radius:number)=>readonly TravelPath[];
  deck?:Deck;
  readonly runners=new People();
  readonly lights=new VehicleLights(maxBikes);
  readonly tires=batch(new T.TorusGeometry(.324,.025,5,20),maxBikes*2);
  readonly parts=batch(new T.CapsuleGeometry(.5,.7,1,6).scale(1,1/1.7,1),maxBikes*48);
  readonly surface=new T.Mesh(new T.BufferGeometry(),new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
  private coverage=1;
  private frame=new T.Matrix4();
  private lens=new T.Vector3();
  private localMatrix=new T.Matrix4();
  private angles=new T.Euler();
  private ink=new T.Color();
  private routes:Ride[]=[];
  private cx=Infinity;
  private cz=Infinity;
  constructor(private roads:RoadsSource,private terrain:TerrainSource,private buildings?:BuildingsSource){
    super();
    this.surface.receiveShadow=true;
    this.surface.visible=false;
    this.add(this.surface,this.tires,this.parts,this.runners.near,this.runners.far,this.lights);
  }

  invalidate(){this.cx=Infinity;}

  reset(){
    this.invalidate();
    this.routes=[];
    this.runners.reset();
    this.lights.begin();
    this.tires.count=this.parts.count=0;
    this.surface.visible=this.visible=false;
  }

  private refresh(x:number,z:number){
    this.cx=x;this.cz=z;
    const tracks=this.paths?.(x,z,530)??[],survey=new Survey(this.roads,this.terrain,this.buildings,this.deck);
    this.routes=[];
    const b=new Ribbons(),seen=new Set<string>();
    let budget=4200;
    for(const path of tracks.slice(0,144)){
      if(budget<8 || this.routes.length>=72)break;
      const ride=measure(path,Math.min(2200,budget));
      if(!ride)continue;
      const nodes=ride.nodes,start=nodes[0]!,end=nodes.at(-1)!;
      const key=[path.kind,Math.min(start.x,end.x),Math.min(start.z,end.z),Math.max(start.x,end.x),
        Math.max(start.z,end.z),Math.round(ride.length*20)].join("/");
      if(seen.has(key))continue;
      seen.add(key);
      budget-=nodes.length;
      let previous:Node|undefined;
      for(const node of nodes){
        if((node.x-x)**2+(node.z-z)**2<480**2)survey.place(node,path);
        if(previous && Number.isFinite(node.y+previous.y)){
          if(Math.abs(node.y-previous.y)>.36*(node.s-previous.s)+.05){
            node.y=NaN;
          }
        }
        previous=node;
      }
      if(path.surface)b.add(nodes,path);
      if(nodes.some(n=>Number.isFinite(n.y)))this.routes.push(ride);
    }
    this.surface.geometry.dispose();
    this.surface.geometry=b.geometry();
    this.surface.visible=!!this.surface.geometry.index?.count;
  }

  update(x:number,z:number,range:number,seconds:number,night=0,rain=0){
    this.visible=range<980 && range>0 && seconds>=0 && Number.isFinite(x+z+range+seconds+night+rain);
    this.lights.begin(this.visible && range<530?night:0);
    this.tires.count=this.parts.count=0;
    this.runners.begin(x,z,range,seconds,night,rain);
    if(!this.visible)return;
    if((x-this.cx)**2+(z-this.cz)**2>86**2)this.refresh(x,z);
    if(range>=530)return;
    const radius=Math.min(325,1.42*range+62);
    let riders=0,runners=0;
    for(const ride of this.routes){
      const {path,length}=ride,cycle=path.kind==="cycle";
      const weight=Number.isFinite(path.weight)?T.MathUtils.clamp(path.weight!,.5,2):1;
      const demand=weight*(1-.82*clamp(night))*(1-.85*clamp(rain));
      const count=Math.min(64,Math.max(1,Math.round(length/(cycle?24:18))));
      // Stable slots let the measured demand change without moving
      // riders already on the path. The first daylight slot is reliable.
      for(let i=0;i<count;i++){
        if((cycle?riders>=maxBikes:runners>=maxRunners))break;
        const seed=hash(ride.seed*107,i,51);
        if((i===0?.22+.66*seed:2*seed)>demand)continue;
        const p=position(ride,seconds,i,count);
        if(!p || (p.x-x)**2+(p.z-z)**2>radius**2)continue;
        if(cycle){
          this.coverage=p.coverage;
          this.bike(p,p.arrival?hash(seed*96,p.arrival,53):seed,p.pace,range<145 && (p.x-x)**2+(p.z-z)**2<115**2);
          riders++;
        }else{
          this.runners.human(p,p.y,seed,p.travel,ride.speed,false,undefined,{shirt:pick(jerseys,seed)});
          runners++;
        }
      }
    }
    this.runners.finish();
    this.lights.finish();
    for(const mesh of [this.tires,this.parts])if(mesh.count)for(const a of [mesh.instanceMatrix,mesh.instanceColor!,mesh.geometry.getAttribute("coverage") as T.InstancedBufferAttribute]){
      a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true;
    }
  }

  private stamp(mesh:T.InstancedMesh,ink:number){
    mesh.geometry.getAttribute("coverage").setX(mesh.count,this.coverage);
    mesh.setMatrixAt(mesh.count,this.localMatrix.premultiply(this.frame));
    mesh.setColorAt(mesh.count++,this.ink.setHex(ink));
  }

  private piece(x:number,y:number,z:number,l:number,h:number,w:number,ink:number,tilt=0){
    const c=cos(tilt),s=sin(tilt);
    this.localMatrix.set(c*l,s*h,0,x,-s*l,c*h,0,y,0,0,w,z,0,0,0,1);
    this.stamp(this.parts,ink);
  }

  private rod(x:number,y:number,z:number,a:number,b:number,c:number,width:number,ink:number){
    const dx=a-x,dy=b-y,dz=c-z,d=hypot(dx,dy),len=hypot(d,dz);
    const u=d?dy/d:1,v=d?dx/d:0,h=width/len;
    this.localMatrix.set(
      u*width, dx, -v*dz*h, (x+a)/2,
      -v*width,dy, -u*dz*h, (y+b)/2,
      0,       dz, d*h,     (z+c)/2,
      0,0,0,1);
    this.stamp(this.parts,ink);
  }

  private bike(p:Sample,seed:number,speed:number,near:boolean){
    const lean=T.MathUtils.clamp(Math.atan(speed*speed*p.curve/9.81),-.245,.245);
    this.frame.makeRotationFromEuler(this.angles.set(lean,-Math.atan2(p.v,p.u),Math.atan(p.slope),"YZX"));
    this.frame.setPosition(p.x,p.y,p.z);
    const paint=pick(paints,hash(seed*93,19)),jersey=pick(jerseys,seed),skin=pick(skins,hash(seed*126,32));
    const crank=p.travel*tau/(3.55+seed*.88)+seed*PI;
    // Local X follows the wheelbase. The rider rocks a few centimetres
    // while the two pedals trace the same circle half a revolution apart.
    const hip=.985+.012*cos(2*crank),shoulder=.095+.014*sin(crank);
    for(const dir of [-1,1]){
      const x=.525*dir;
      this.localMatrix.makeTranslation(x,.349,0);
      this.stamp(this.tires,tyre);
      if(near)for(let j=0;j<4;j++){
        const phase=j*PI/4-p.travel/.349,a=.313*cos(phase),b=.313*sin(phase);
        this.rod(x-a,.349-b,0,x+a,.349+b,0,.011,metal);
      }
      const sign=dir*.105;
      const px=-.09+dir*.166*cos(crank),py=.31-dir*.166*sin(crank);
      const ankleX=px-.083,ankleY=py+.117;
      // Equal femur and shin lengths select the forward knee solution.
      const dx=ankleX+.209,dy=ankleY-hip,d=hypot(dx,dy);
      const bend=Math.sqrt(Math.max(0,.431**2-d*d/4))/d;
      const kneeX=-.209+dx/2-dy*bend,kneeY=hip+dy/2+dx*bend;
      this.rod(-.209,hip,sign,kneeX,kneeY,sign,.142,0x303949);
      this.rod(kneeX,kneeY,sign,ankleX,ankleY,sign,.107,skin);
      this.piece(px-.03,py+.052,sign,.247,.105,.102,0xece6d7,.08);
      this.rod(-.09,.31,sign,px,py,sign,.034,metal);
      this.rod(shoulder,hip+.419,dir*.153,.254,hip+.18,dir*.202,.102,jersey);
      this.rod(.254,hip+.18,dir*.202,.422,1.029,dir*.226,.082,skin);
      if(near){
        this.piece(.422,1.029,dir*.226,.092,.084,.083,skin);
        this.piece(px,py,sign,.097,.029,.115,tyre);
      }
    }
    this.rod(-.525,.349,0,-.09,.31,0,.044,paint);
    this.rod(-.525,.349,0,-.191,.814,0,.044,paint);
    this.rod(-.09,.31,0,-.219,.92,0,.047,paint);
    this.rod(-.09,.31,0,.327,.761,0,.061,paint);
    this.rod(-.191,.814,0,.327,.813,0,.048,paint);
    this.rod(.525,.349,0,.266,1.028,0,.058,paint);
    this.rod(.266,1.028,0,.422,1.029,0,.034,metal);
    this.rod(.422,1.029,-.261,.422,1.029,.261,.041,tyre);
    this.piece(-.211,.915,0,.245,.071,.159,tyre);
    this.piece(-.207,hip,0,.285,.214,.316,0x303949);
    this.piece(-.051,hip+.222,0,.284,.584,.365,jersey,.607);
    this.piece(shoulder+.057,hip+.468,0,.14,.184,.129,skin,.51);
    this.piece(shoulder+.123,hip+.58,0,.24,.25,.217,skin,.12);
    this.piece(shoulder+.098,hip+.665,0,.319,.164,.257,seed<.5?0xf1e7de:0x28344a,.13);
    if(near){
      this.piece(shoulder+.226,hip+.602,0,.055,.064,.205,0x262e38);
      this.piece(-.327,.845,0,.044,.086,.047,0xc52d30);
      this.piece(.465,1.035,0,.058,.068,.068,0xffeca2);
    }
    if(this.lights.visible){
      const {glows,pools}=this.lights;
      const front=this.lens.set(.505,1.035,0).applyMatrix4(this.frame);
      glows.addLens(front.x,front.y,front.z,p.u,p.v,.57,headlight,1.16*p.coverage);
      const rear=this.lens.set(-.362,.845,0).applyMatrix4(this.frame);
      glows.addLens(rear.x,rear.y,rear.z,-p.u,-p.v,p.braking?.49:.36,stoplight,
        (p.braking?1.15:.72)*p.coverage);
      const reach=Math.min(5.3,p.ahead+.55);
      pools.paint(p.x,p.y,p.z,p.u,p.v,p.slope,p.bank,.56,reach,0,headlight,
        .21*p.coverage*Math.min(1,reach/2.7));
    }
  }
}
