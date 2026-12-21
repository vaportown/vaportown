// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { distanceSquared, type BuildingsSource } from "./buildings";
import { hash } from "./districts";
import type { Park } from "./neighborhoods";
import { petSize, type People, type Pose } from "./people";
import type { RoadsSource } from "./roads";
import type { TerrainSource } from "./terrain";

const {sin,cos,hypot,PI}=Math,tau=2*PI;
const clamp=(t:number)=>Math.min(1,Math.max(0,t));
const ease=(t:number)=>clamp(t)**2*(3-2*clamp(t));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
type Activity="fetch"|"lap"|"pass"|"play"|"exercise"|"run"|"chat";
type Patch=Pose & {kind:Activity;seed:number;radius:number;ground:TerrainSource};
const lime=0xd0ed39;

function distance(x:number,z:number,a:number,c:number,b:number,d:number){
  const dx=b-a,dz=d-c,t=clamp(((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz||1));
  return hypot(x-a-dx*t,z-c-dz*t);
}

// Even a narrow notch can separate a thrower from a dog. Reserve a disc
// entirely inside the ring, using the nearest point on every edge.
function clearance(ring:number[],x:number,z:number){
  let inside=false,r=Infinity;
  for(let j=ring.length-2,i=0;i<ring.length;j=i,i+=2){
    const a=ring[j]!,b=ring[i]!,c=ring[j+1]!,d=ring[i+1]!;
    if((c>z)!==(d>z) && x<a+(b-a)*(z-c)/(d-c))inside=!inside;
    r=Math.min(r,distance(x,z,a,c,b,d));
  }
  return inside?r:0;
}

function dry(ground:TerrainSource,x:number,z:number){
  const h=ground.height(x,z);
  return h>.45 && Number.isFinite(h) &&
    !(ground as TerrainSource & {isWater?:(x:number,z:number)=>boolean}).isWater?.(x,z)?h:NaN;
}

function activity(park:Park,k:number,seed:number):Activity {
  switch(park.kind){
    case "dog_park":return park.dog===""?(k%2===0?"fetch":"lap"):"chat";
    case "track":return "run";
    case "pitch":return "pass";
    case "playground":return "play";
    case "fitness_station":return "exercise";
    case "park":return seed<.23?"exercise":seed<.46?"run":"chat";
  }
}

function pose(p:Patch,s:number,d=0,angle=0):Pose{
  return {x:p.x+p.u*s-p.v*d,z:p.z+p.v*s+p.u*d,
    u:p.u*cos(angle)-p.v*sin(angle),v:p.v*cos(angle)+p.u*sin(angle)};
}

function chase(p:Patch,people:People,seconds:number){
  const seed=p.seed,size=petSize(seed);
  const owner=1-p.radius,finish=p.radius-.95;
  const start=owner+.44+.54*size,stop=finish-.54*size,run=stop-start;
  const flight=.69+.044*run,roll=.56+run*.012;
  const duration=1.48+run*.19,turn=.71,home=duration+turn+duration*1.2;
  const cycle=home+2.52,t=(seconds+cycle*seed)%cycle;
  const out=ease((t-.06)/(duration-.06)),back=ease((t-duration-turn)/(duration*1.2));
  const heading=PI*(ease((t-duration)/turn)-ease((t-home-.66)/.7));
  const s=mix(start,stop,out-back);
  const carrying=t>=duration && t<home+.5;
  const bend=ease((t-home+.46)/.65)-ease((t-home-.48)/.67);
  const wind=ease((t-home-1)/1.12)-ease((t-home-2.12)/.4);
  const release=1-ease(t/.55)+ease((t-home-2.12)/.4);
  const hand={
    forward:.43-.52*wind+.14*release,
    up:1.03-.44*bend+.7*wind+.62*release,
  };
  const actor=pose(p,owner),dog=pose(p,s,.23,heading);
  const y=dry(p.ground,actor.x,actor.z),h=dry(p.ground,dog.x,dog.z);
  if(!Number.isFinite(y+h))return;
  people.human(actor,y,seed,0,0,false,undefined,{size:1,bend:.42*bend,hand});
  const dip=ease((t-duration+.33)/.33)-ease((t-duration)/.4);
  const phase=t<duration?(t-.06)/(duration-.06):(t-duration-turn)/(duration*1.2);
  const speed=6*clamp(phase)*(1-clamp(phase))*run/(t<duration?duration-.06:duration*1.2);
  const mouth=people.freeDog(dog,h,seed,run*(out+back),speed,dip);
  if(!mouth)return;
  const palm={...pose(p,owner+hand.forward,.23),y:y+hand.up};
  if(carrying){
    const drop=ease((t-home-.12)/.38);
    people.ball({x:mix(mouth.x,palm.x,drop),y:mix(mouth.y,palm.y,drop),z:mix(mouth.z,palm.z,drop)},.119,lime);
  }else if(t>=home+.5){
    people.ball(palm,.119,lime);
  }else{
    // A parabola to first impact, then a shorter rebound and rolling
    // resistance. The dog collects the ball at rest and turns back.
    const launch=owner+.57,bounce=finish-.22*run;
    const q=clamp((t-flight)/roll);
    const x=t<flight?mix(launch,bounce,t/flight):mix(bounce,finish,1-(1-q)**2);
    const ball=pose(p,x,.23),ground=dry(p.ground,ball.x,ball.z)+.06;
    const height=t<flight?mix(y+1.65,ground,t/flight)+4.905*t*(flight-t):
      ground+4.905*roll**2*q*(1-q);
    if(Number.isFinite(height))people.ball({...ball,y:height},.119,lime);
  }
}

function pass(p:Patch,people:People,seconds:number){
  const kids=p.kind==="play",size=kids?.72:1;
  const radius=p.radius-1,reach=radius-.53*size;
  const flight=.47+reach*.22,cycle=flight+.94;
  const clock=(seconds+2*cycle*p.seed)%(2*cycle);
  const source=clock<cycle?-1:1,t=clock%cycle;
  const q=clamp(t/flight);
  const ball=pose(p,source*reach*(1-2*q*(1.36-.36*q)),source*.09*(1-2*q));
  const ground=dry(p.ground,ball.x,ball.z);
  if(!Number.isFinite(ground))return;
  for(const sign of [-1,1]){
    const actor=pose(p,sign*radius,0,sign===1?PI:0);
    const y=dry(p.ground,actor.x,actor.z);
    if(!Number.isFinite(y))return;
    const wind=ease((t-flight-.22)/.46)-ease((t-flight-.68)/.26);
    const kick=sign===source?1-ease(t/.35):-wind+ease((t-flight-.68)/.26);
    people.human(actor,y,hash(p.x,p.z,sign),0,0,false,undefined,
      {size,kick,shirt:sign<0?0x3570a3:0xe27a3b});
  }
  people.ball({...ball,y:ground+.11*size+.17*sin(q*PI)},.22*size,0xf7e9cf);
  if(kids){
    const adult=pose(p,0,radius,-PI/2),y=dry(p.ground,adult.x,adult.z);
    if(Number.isFinite(y))people.human(adult,y,p.seed,0,0,true);
  }
}

function laps(p:Patch,people:People,seconds:number){
  const dog=p.kind==="lap",r=p.radius-1.25;
  const speed=(dog?3.5:2.65)+p.seed,angle=seconds*speed/r+p.seed*tau;
  const actor=pose(p,r*cos(angle),r*sin(angle),angle+PI/2);
  const y=dry(p.ground,actor.x,actor.z);
  if(!Number.isFinite(y))return;
  if(dog){
    people.freeDog(actor,y,p.seed,seconds*speed,speed);
    const owner=pose(p,0,0,angle),h=dry(p.ground,owner.x,owner.z);
    if(Number.isFinite(h))people.human(owner,h,p.seed,0,0,true);
  }else{
    const pace=2.47+.51*p.seed;
    const other=seconds*pace/(r-.83)+p.seed*tau+PI;
    const partner=pose(p,(r-.83)*cos(other),(r-.83)*sin(other),other+PI/2);
    const h=dry(p.ground,partner.x,partner.z);
    people.human(actor,y,p.seed,seconds*speed,speed,false,undefined,{shirt:0x197c83});
    if(Number.isFinite(h))people.human(partner,h,1-p.seed,seconds*pace,pace,false,undefined,{shirt:0xed994b});
  }
}

export class ParkLife {
  private groups:Patch[]=[];
  refresh(parks:readonly Park[],x:number,z:number,terrain:TerrainSource,roads:RoadsSource,buildings?:BuildingsSource){
    this.groups=[];
    if(!Number.isFinite(x+z))return;
    const near=parks.slice(0,256).filter(p=>(p.x-x)**2+(p.z-z)**2<340**2);
    near.sort((a,b)=>Number(a.kind==="park")-Number(b.kind==="park") ||
      (a.x-x)**2+(a.z-z)**2-(b.x-x)**2-(b.z-z)**2);
    let budget=2200,queries=0;
    for(const park of near.slice(0,28)){
      const ring=park.outline;
      if(ring.length<6 || ring.length>1024 || ring.length%2 || !ring.every(Number.isFinite))continue;
      let west=Infinity,north=Infinity,east=-Infinity,south=-Infinity;
      for(let j=0;j<ring.length;j+=2){
        west=Math.min(west,ring[j]!);north=Math.min(north,ring[j+1]!);
        east=Math.max(east,ring[j]!);south=Math.max(south,ring[j+1]!);
      }
      let count=0;
      for(let i=0;i<16&&count<3;i++){
        if(this.groups.length>=16 || queries>=66 || budget<=0)return;
        const seed=hash(park.x,park.z,41+i),kind=activity(park,count,seed);
        const a=i?mix(west,east,hash(park.x,park.z,83+i)):park.x;
        const b=i?mix(north,south,hash(park.x,park.z,128+i)):park.z;
        if((a-x)**2+(b-z)**2>300**2)continue;
        const min=kind==="chat"||kind==="exercise"?2:kind==="run"?5:3;
        let r=Math.min(clearance(ring,a,b)-.35,kind==="run"?14:kind==="chat"||kind==="exercise"?2.4:9);
        for(const g of this.groups)r=Math.min(r,hypot(a-g.x,b-g.z)-g.radius-.6);
        if(r<min)continue;
        queries++;
        const span=r+19,segments=roads.query(a-span,b-span,a+span,b+span);
        if(segments.length>100)continue;
        for(const q of segments)r=Math.min(r,distance(a,b,q.x1,q.z1,q.x2,q.z2)-q.width/2-1.45);
        if(r<min)continue;
        const walls=buildings?.query(a-r-1,b-r-1,a+r+1,b+r+1)??[];
        if(walls.length>48)continue;
        for(const wall of walls)r=Math.min(r,Math.sqrt(distanceSquared(wall,a,b))-.5);
        if(!(r>=min))continue;
        const y=dry(terrain,a,b);
        if(!Number.isFinite(y))continue;
        // Screen the whole area for cliffs, water, and abrupt grade
        // changes. The draw step rechecks the exact position of each actor.
        let safe=true;
        const n=Math.ceil(r/2.15);
        for(let j=-n;safe && j<=n;j++)for(let k=-n;k<=n;k++){
          if(j*j+k*k>n*n)continue;
          if(--budget<0)return;
          const h=dry(terrain,a+j*r/n,b+k*r/n);
          if(!(Math.abs(h-y)<.16*r)){safe=false;break;}
        }
        if(!safe)continue;
        const angle=hash(a,b,19)*tau;
        this.groups.push({kind,x:a,z:b,seed,radius:r,u:cos(angle),v:sin(angle),ground:terrain});
        count++;
      }
    }
  }

  draw(people:People,seconds:number,night:number,rain:number){
    if(!Number.isFinite(seconds+night+rain)||seconds<0)return;
    for(const p of this.groups){
      if(p.seed<night*.92+rain*.82)continue;
      if(p.kind==="fetch")chase(p,people,seconds);
      else if(p.kind==="lap" || p.kind==="run")laps(p,people,seconds);
      else if(p.kind==="pass" || p.kind==="play")pass(p,people,seconds);
      else for(const sign of [-1,1]){
        const actor=pose(p,.9*sign,0,p.kind==="chat"?(sign<0?0:PI):PI/2);
        const y=dry(p.ground,actor.x,actor.z);
        if(!Number.isFinite(y))continue;
        if(p.kind==="chat")people.human(actor,y,hash(p.x,p.z,sign),0,0,true);
        else{
          const phase=seconds*(.75+.2*p.seed)+sign*.03;
          const jack=.5-.5*cos(tau*phase);
          people.human(actor,y,hash(p.x,p.z,sign),0,0,false,undefined,{jack});
        }
      }
    }
  }
}
