// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { hash } from "./districts";
import { Blocks, type Point } from "./mesh";
import { level } from "./road-mesh";
import { LampGlows } from "./vehicle-lights";
import { nodeKey, pavement, sidewalk, type RoadPath } from "./road-surface";
import type { Road } from "./roads";
import type { TerrainSource } from "./terrain";

interface Location { x:number; z:number }
interface Leg extends Location {
  u:number; v:number;
  forward:boolean;
  length:number;
  end:number;
  road:Road;
  path:RoadPath;
}
interface Actor<L extends Leg=Leg> { leg:L; distance:number; walk:boolean; length?:number }
interface Phase {
  aspect:"green"|"amber"|"red";
  walk:boolean;
  clearing:boolean;
}

// These are simulation cycles, not live controller states. Split opposed
// approaches into through phases, with three seconds of amber and an
// all-red clearance. Every cycle divides the local day, including midnight.
export function signalPhase(seconds:number,axis:number,count:number,offset=0):Phase {
  const midblock=count===1;
  const cycle=midblock?60:40*count;
  const t=((seconds+offset-axis*40)%cycle+cycle)%cycle;
  const green=midblock?36:35;
  return {
    aspect:t<green?"green":t<green+3?"amber":"red",
    walk:midblock?t>=41 && t<49:t>=1 && t<20,
    clearing:midblock?t>=49 && t<58:t>=20 && t<green,
  };
}

interface Control extends Location {
  offset:number;
  phases:Phase[];
}
interface Stop {
  control:Control;
  axis:number;
  car?:number;
  foot?:number;
}
interface Head {
  control:Control;
  axis:number;
  across:number;
  matrix:T.Matrix4;
}
type Queue={driver:Actor;distance:number;velocity:number};
const maxHeads=256;
const tones=[0xff301b,0xffbb21,0x13ff97];
const unlit=[0x461f1d,0x41301c,0x153328];

// One shared local model per roadside mast. +Z faces approaching traffic,
// -X faces the other side of the pedestrian crossing.
function mast() {
  const b=new Blocks(), casework=0x242e32,steel=0x8c9593;
  const round=(y:number,r:number,h:number,ink:number)=>{
    const p=(i:number,dy:number):Point=>[r*Math.cos(i*Math.PI/4),y+dy,r*Math.sin(i*Math.PI/4)];
    for(let i=0;i<8;i++){
      b.quad(p(i,0),p(i+1,0),p(i+1,h),p(i,h),ink);
      b.triangle(p(i,h),p(i+1,h),[0,y+h,0],ink);
    }
  };
  round(-.37,.084,4.72,steel);
  round(-.09,.174,.48,0x455252);
  round(.39,.123,.12,0x667473);
  for(const y of [.91,1.17])round(y,.09,.095,0xe7d7af);
  b.box(0,3.1,.115,.56,1.43,.12,0xebbf61);
  b.box(0,3.14,.191,.474,1.35,.23,casework);
  for(const y of [4.24,3.82,3.4]){
    // Short baffles shade the lenses. A lip catches light at grazing angles.
    const rim=(i:number,z:number):Point=>[.192*Math.cos(i*Math.PI/7),y+.192*Math.sin(i*Math.PI/7),z];
    for(let i=0;i<7;i++)b.quad(rim(i,.305),rim(i+1,.305),rim(i+1,.52),rim(i,.52),casework);
  }
  b.box(-.174,1.92,0,.245,.51,.49,casework);
  b.box(-.191,2.43,0,.37,.042,.53,0x424f50);
  b.box(-.128,1.14,0,.12,.21,.115,0xe9b432);
  const mesh=new T.InstancedMesh(b.geometry(),new T.MeshLambertMaterial({
    vertexColors:true,side:T.DoubleSide,
  }),maxHeads);
  mesh.receiveShadow=mesh.castShadow=true;
  return mesh;
}

// Draw the two crossing symbols as lit strokes, with no canvas, fonts,
// or per-intersection textures. Their common transform rides the mast.
function symbol(walk:boolean) {
  const b=new Blocks();
  const stroke=(x:number,y:number,z:number,t:number,r:number)=>{
    const h=r/Math.hypot(z-x,t-y),a=(t-y)*h,c=(x-z)*h;
    const point=(u:number,v:number):Point=>[-.302,2.172+v,u];
    b.quad(point(x-a,y-c),point(x+a,y+c),point(z+a,t+c),point(z-a,t-c),0xffffff);
  };
  if(walk){
    const head=(i:number):Point=>[-.302,2.315+.037*Math.cos(i*Math.PI/5),.024+.037*Math.sin(i*Math.PI/5)];
    for(let i=0;i<10;i++)b.triangle(head(i),head(i+1),[-.302,2.315,.024],0xffffff);
    stroke(-.02,-.022,.017,.083,.031);
    stroke(-.106,.013,.015,.083,.018);
    stroke(.015,.083,.103,-.002,.017);
    stroke(-.11,-.156,-.02,-.022,.022);
    stroke(-.02,-.022,.09,-.154,.022);
  }else{
    stroke(0,-.135,0,.024,.099);
    for(let i=0;i<4;i++)stroke(i*.053-.08,0,i*.053-.08,.17-Math.abs(i-1)*.022,.019);
    stroke(-.077,-.086,-.154,.024,.021);
  }
  return new T.InstancedMesh(b.geometry(),new T.MeshBasicMaterial({
    color:walk?0xeafff6:0xff652b,side:T.DoubleSide,toneMapped:false,
  }),maxHeads);
}

function lenses() {
  const disk=new T.CircleGeometry(.158,14);
  const tint=new Float32Array(disk.attributes.position!.count*3).fill(.59);
  tint.fill(1,0,3);
  disk.setAttribute("color",new T.BufferAttribute(tint,3));
  return new T.InstancedMesh(disk,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),maxHeads*3);
}

function outward(l:Leg,s:number) {
  const f=l.path.at(l.forward?s:l.length-s);
  return l.forward?f:{...f,u:-f.u,v:-f.v};
}
const startTrim=(l:Leg)=>(l.forward?l.path.start:l.path.end).trim;
const endTrim=(l:Leg)=>(l.forward?l.path.end:l.path.start).trim;
function projection(l:Leg,p:Location) {
  const fraction=l.path.fraction(p.x,p.z);
  const s=startTrim(l)+(l.forward?fraction:1-fraction)*(l.length-startTrim(l)-endTrim(l));
  const f=outward(l,s);
  return {s,f,dist:(f.x-p.x)**2+(f.z-p.z)**2};
}

// Group only opposite approaches. A skew branch gets its own phase.
// Sort by bearing so a reordered tile cannot rotate a running cycle.
function axes(arms:Leg[]) {
  const groups:Leg[][]=[];
  for(const l of arms.sort((a,b)=>Math.atan2(a.v,a.u)-Math.atan2(b.v,b.u))){
    const pair=groups.find(g=>g.length===1 && g[0]!.u*l.u+g[0]!.v*l.v<-.82);
    if(pair)pair.push(l);else groups.push([l]);
  }
  return groups;
}

export class Signals extends T.Group {
  private readonly masts=mast();
  private readonly lamps=lenses();
  readonly glows=new LampGlows(maxHeads*2);
  private readonly walkers=symbol(true);
  private readonly hands=symbol(false);
  private readonly paint=new T.InstancedMesh(new T.BoxGeometry(1,1,1),
    new T.MeshLambertMaterial({color:0xe9e6db,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}),
    maxHeads*12);
  private readonly transform=new T.Object3D();
  private readonly tint=new T.Color();
  private readonly stops=new Map<string,Stop[]>();
  private readonly queues=new Map<string,Queue[]>();
  private readonly keys=new WeakMap<Leg,string>();
  private readonly velocity=new WeakMap<Actor,number>();
  private controls:Control[]=[];
  private heads:Head[]=[];
  private second=-1;

  constructor(){
    super();
    this.lamps.add(this.glows);
    for(const mesh of [this.masts,this.lamps,this.walkers,this.hands,this.paint]){
      mesh.count=0;
      mesh.frustumCulled=false;
      this.add(mesh);
    }
  }

  reset(){
    this.glows.begin();
    this.heads=[];
    this.controls=[];
    this.stops.clear();
    this.queues.clear();
    this.second=-1;
    this.masts.count=this.lamps.count=this.walkers.count=this.hands.count=this.paint.count=0;
  }

  // Routes are rebuilt while actors are still on the preceding generation
  // of legs. A directed pair of endpoints survives that replacement.
  private key(l:Leg) {
    let k=this.keys.get(l);
    if(k===undefined){
      k=nodeKey(l.x,l.z)+"/"+l.end;
      this.keys.set(l,k);
    }
    return k;
  }
  private register(l:Leg,stop:Stop) {
    const key=this.key(l),list=this.stops.get(key);
    if(list)list.push(stop);else this.stops.set(key,[stop]);
  }

  // Mark only the incoming lane. Sample both the grade and crossfall
  // of the street at the stripe so a sloping approach stays attached.
  private stripe(t:TerrainSource,l:Leg,s:number,side:number,width:number,depth:number) {
    if(this.paint.count>=maxHeads*12)return;
    const f=outward(l,s), x=f.x+f.v*side,z=f.z-f.u*side;
    const h=(dx:number,dz:number)=>level(l.road,t,x+dx,z+dz,l.path);
    const grade=(h(f.u,f.v)-h(-f.u,-f.v))/2;
    const bank=(h(-f.v,f.u)-h(f.v,-f.u))/2;
    const item=this.transform;
    item.position.set(x,h(0,0)+.026,z);
    item.rotation.set(-Math.atan(bank),-Math.atan2(f.v,f.u),Math.atan(grade),"YZX");
    item.scale.set(depth,.024,width);
    item.updateMatrix();
    this.paint.setMatrixAt(this.paint.count++,item.matrix);
  }

  private install(t:TerrainSource,l:Leg,inbound:Leg,control:Control,axis:number,s:number){
    const mid=control.phases.length===1;
    const pole=s+(mid?0:.76), f=outward(l,pole);
    const edge=f.w+Math.min(.51,pavement(f.w)*.49);
    const x=f.x+f.v*edge,z=f.z-f.u*edge,y=level(l.road,t,x,z,l.path);
    if(!Number.isFinite(x+z+y))return;
    const m=new T.Matrix4().makeRotationY(Math.atan2(f.u,f.v)).setPosition(x,y+.15,z);
    const line=s+(mid?2.28:3.52);
    const car=l.length-line-2.76;
    const direction=l.road.oneway;
    if(!l.road.noCars && (!direction || (direction===1)===inbound.forward) && line<l.length-endTrim(l)-.5)
      this.stripe(t,l,line,direction?0:f.w*.5,(direction?2:1)*f.w-.3,.424);
    this.register(inbound,{control,axis,car,...(mid?{}:{foot:l.length-s-.44})});
    this.masts.setMatrixAt(this.masts.count++,m);
    const translation=new T.Matrix4();
    for(let i=0;i<3;i++){
      translation.makeTranslation(0,4.24-i*.42,.315).premultiply(m);
      this.lamps.setMatrixAt(this.lamps.count++,translation);
    }
    const across=control.phases.length===1?0:(axis+1)%control.phases.length;
    this.heads.push({control,axis,across,matrix:m});
  }

  refresh(points:readonly Location[],routes:ReadonlyMap<number,readonly Leg[]>,terrain:TerrainSource) {
    this.reset();
    if(!points.length)return;
    const junctions:Leg[][]=[], streets:Leg[]=[], paths:Leg[]=[];
    for(const links of routes.values()){
      const arms=links.filter(l=>sidewalk(l.road) && l.length>.5 && l.road.width>=3.8);
      if(arms.length>=3 && arms.length<=6)junctions.push(arms);
      for(const l of arms)if(l.forward)streets.push(l);
      for(const l of links)if(l.road.kind==="path" && !l.road.bridge)paths.push(l);
    }
    const opposite=(l:Leg)=>routes.get(l.end)?.find(other=>other.path===l.path && other.forward!==l.forward);
    const footway=(f:ReturnType<typeof outward>,control:Control,axis:number)=>{
      for(const path of paths) {
        if(Math.abs(path.x-f.x)>path.length+12 || Math.abs(path.z-f.z)>path.length+12)continue;
        const hit=projection(path,f);
        if(hit.dist>3**2 || Math.abs(hit.f.u*f.u+hit.f.v*f.v)>.54)continue;
        const foot=hit.s-f.w-.65;
        if(foot>=0)this.register(path,{control,axis,foot});
      }
    };
    const create=(p:Location,count:number)=>{
      const offset=Math.floor(hash(p.x,p.z,343)*80);
      const control={x:p.x,z:p.z,offset,
        phases:Array.from({length:count},(_,axis)=>signalPhase(0,axis,count,offset))};
      this.controls.push(control);
      return control;
    };
    // An OSM node can be the intersection itself, an individual stop
    // bar, or one of several corner nodes around that same crossing.
    for(const p of points) {
      if(this.heads.length>maxHeads-6)break;
      if(!Number.isFinite(p.x+p.z))continue;
      let nearest:Leg[]|undefined, distance=17**2;
      for(const arms of junctions){
        const a=arms[0]!, d=(a.x-p.x)**2+(a.z-p.z)**2;
        if(d<distance){nearest=arms;distance=d;}
      }
      const q=nearest?.[0]??p;
      if(this.controls.some(c=>(q.x-c.x)**2+(q.z-c.z)**2<14**2))continue;
      if(nearest) {
        const groups=axes(nearest),control=create(q,groups.length);
        for(const [axis,legs] of groups.entries())for(const l of legs){
          const into=opposite(l);
          if(into){
            this.install(terrain,l,into,control,axis,startTrim(l));
            footway(outward(l,startTrim(l)+1.35),control,(axis+1)%groups.length);
          }
        }
        continue;
      }
      // A mid-block crossing has a single two-way vehicle phase. Fit
      // both masts and the crosswalk to the actual curved carriageway.
      let road:Leg|undefined, s=0;
      distance=Infinity;
      for(const l of streets){
        const r=l.road,pad=r.width/2+4;
        if(p.x<Math.min(r.x1,r.x2)-pad || p.x>Math.max(r.x1,r.x2)+pad ||
           p.z<Math.min(r.z1,r.z2)-pad || p.z>Math.max(r.z1,r.z2)+pad)continue;
        const hit=projection(l,p);
        if(hit.dist<distance && hit.dist<pad*pad){
          road=l; s=hit.s; distance=hit.dist;
        }
      }
      if(!road)continue;
      const back=opposite(road);
      if(!back)continue;
      const f=outward(road,s),control=create(f,1);
      this.install(terrain,road,back,control,0,s);
      this.install(terrain,back,road,control,0,road.length-s);
      // An OSM crossing can split the road exactly in two. Continue the
      // paint on the adjoining link, and let speed() look across its seam.
      for(const l of [road,back]){
        const remaining=l===road?road.length-s:s;
        if(remaining>=2.78)continue;
        const continuation=routes.get(l.end)?.find(k=>sidewalk(k.road) && k.u*l.u+k.v*l.v>.85);
        if(continuation && continuation.length>2.78 && remaining<2.04){
          this.stripe(terrain,continuation,2.28-remaining,continuation.road.width/4,continuation.road.width/2-.3,.424);
        }
      }
      if(s-startTrim(road)>1.6 && road.length-s-endTrim(road)>1.6) {
        for(let k=.39;k<f.w-.2;k+=.79)for(const sign of [-1,1]){
          this.stripe(terrain,road,s,sign*k,.38,2.48);
        }
      }
      footway(f,control,0);
    }
    this.paint.instanceMatrix.needsUpdate=this.lamps.instanceMatrix.needsUpdate=this.masts.instanceMatrix.needsUpdate=true;
  }

  update(seconds:number,actors:readonly Actor[],night=0) {
    // Snapshot every bumper before integrating the first car. Queueing
    // must give the same result regardless of the draw order.
    this.queues.clear();
    for(const driver of actors){
      if(driver.walk)continue;
      const key=this.key(driver.leg),q=this.queues.get(key);
      const sample={driver,distance:driver.distance,velocity:this.velocity.get(driver)??0};
      if(q)q.push(sample);else this.queues.set(key,[sample]);
    }
    this.lamps.material.color.setScalar(1.58+1.45*night);
    if(!Number.isFinite(seconds)||!this.heads.length){this.glows.begin();return;}
    const visible=this.glows.visible;
    this.glows.dim(night);
    const tick=Math.floor(seconds*2);
    if(tick===this.second && visible===this.glows.visible)return;
    this.glows.begin(night);
    this.second=tick;
    for(const c of this.controls){
      for(let i=0;i<c.phases.length;i++)c.phases[i]=signalPhase(seconds,i,c.phases.length,c.offset);
    }
    this.walkers.count=this.hands.count=0;
    let index=0;
    for(const h of this.heads){
      const active=h.control.phases[h.axis]!.aspect;
      const lit=active==="red"?0:active==="amber"?1:2;
      const m=h.matrix.elements;
      this.glows.addLens(m[12]+m[8]*.341,m[13]+4.24-lit*.42,m[14]+m[10]*.341,
        m[8],m[10],1.12,tones[lit]!,1.2);
      for(let i=0;i<3;i++){
        this.lamps.setColorAt(index++,this.tint.setHex((i===lit?tones:unlit)[i]!));
      }
      const ped=h.control.phases[h.across]!;
      if(ped.clearing && tick%2)continue;
      const mesh=ped.walk?this.walkers:this.hands;
      mesh.setMatrixAt(mesh.count++,h.matrix);
      this.glows.addLens(m[12]-m[0]*.324,m[13]+2.17,m[14]-m[2]*.324,
        -m[0],-m[2],.76,ped.walk?0xdafff4:0xff5422,ped.walk?.69:.88);
    }
    this.glows.finish();
    this.lamps.instanceColor!.needsUpdate=true;
    this.walkers.instanceMatrix.needsUpdate=this.hands.instanceMatrix.needsUpdate=true;
  }

  speed<L extends Leg>(a:Actor<L>,dt:number,cruise:number,next?:(l:L)=>L|undefined) {
    if(!(dt>0 && cruise>0 && Number.isFinite(dt+cruise)))return 0;
    const v=this.velocity.get(a)??cruise, brake=a.walk?1.85:3.15;
    const horizon=cruise*cruise/(2*brake)+cruise*dt+(a.walk?2:13);
    let limit=cruise, gap=Infinity, along=-a.distance;
    let leg:L|undefined=a.leg;
    // Look through short survey segments. Once a vehicle has committed
    // across the stop line it clears the junction even if the phase changes.
    for(let i=0;leg && i<8 && along<=horizon;i++){
      const key=this.key(leg);
      const stops=this.stops.get(key);
      if(stops)for(const stop of stops){
        const target=a.walk?stop.foot:stop.car;
        if(target===undefined)continue;
        // Stop coordinates are calibrated to the original 4.34 m sedan.
        const d=along+target-(a.walk?0:((a.length??4.34)-4.34)*.5);
        if(d<-.001 || d>horizon)continue;
        const phase=stop.control.phases[stop.axis]!;
        const mustStop=a.walk?!phase.walk:phase.aspect==="red" ||
          phase.aspect==="amber" && d+.15>=v*v/(2*brake);
        if(mustStop){
          gap=Math.min(gap,Math.max(0,d));
          limit=Math.min(limit,Math.sqrt(2*brake*gap));
        }
      }
      const cars=!a.walk && this.queues.get(key);
      if(cars)for(const car of cars){
        const d=along+car.distance;
        if(car.driver===a || d<=0 || d>horizon)continue;
        const spare=Math.max(0,d-1.31-((a.length??4.34)+(car.driver.length??4.34))*.5);
        gap=Math.min(gap,spare);
        limit=Math.min(limit,Math.sqrt(car.velocity**2+2*brake*spare),spare/.95);
      }
      along+=leg.length;
      if(along>horizon || !next)break;
      leg=next(leg);
    }
    const speed=Math.min(gap/dt,Math.max(v-brake*dt,Math.min(limit,v+(a.walk?1.7:2.35)*dt)));
    this.velocity.set(a,speed);
    return speed;
  }
}
