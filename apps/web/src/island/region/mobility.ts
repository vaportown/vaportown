// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {DistrictFile,type Project,type District} from "./district-file";
import type {TravelPath} from "./active-travel";
import type {Clock} from "./local-time";
import profiles from "./mobility-counts.json";

type Point={x:number;z:number};
type Bundle=[[number,number][],[number,number,number[]][]];
type Cluster=Point & {reports:number};
type Sensor=Point & {hourly:number[]};

function distance(x:number,z:number,points:readonly number[]){
  let best=Infinity;
  for(let i=2;i<points.length;i+=2){
    const a=x-points[i-2]!,b=z-points[i-1]!;
    const dx=points[i]!-points[i-2]!,dz=points[i+1]!-points[i-1]!;
    const t=Math.min(1,Math.max(0,(a*dx+b*dz)/(dx*dx+dz*dz||1)));
    best=Math.min(best,(a-t*dx)**2+(b-t*dz)**2);
  }
  return Math.sqrt(best);
}

// Bicycle passages per hour across a screenline are a local density cue.
// Ignore missing bins and taper the influence to zero 150 m from the site.
function weight(path:TravelPath,counters:Sensor[],clock:Clock){
  let best=150,value=1;
  const i=(clock.weekday===0||clock.weekday===6?24:0)+Math.floor(clock.hour);
  for(const c of counters){
    const rate=c.hourly[i]!;
    if(!(rate>=0))continue;
    const d=distance(c.x,c.z,path.points);
    if(d<best){
      best=d;
      value=1+(1-d/150)*(Math.min(2,.5+Math.sqrt(rate/200))-1);
    }
  }
  return value;
}

export function nearPaths(paths:TravelPath[],x:number,z:number,radius:number,clock:Clock,counters:Sensor[]=[]){
  const hit:{path:TravelPath;d:number}[]=[];
  for(const path of paths){
    const d=distance(x,z,path.points);
    if(d>radius)continue;
    const measured=counters.length&&path.kind==="cycle"?{...path,weight:weight(path,counters,clock)}:path;
    hit.push({path:measured,d});
  }
  return hit.sort((a,b)=>a.d-b.d).map(h=>h.path);
}

// A cluster is evidence of past reports, not a current closure or an
// exposure-adjusted probability. Ease off on the approach without
// compounding adjacent cells or letting a single report change behavior.
export function caution(x:number,z:number,clusters:readonly Cluster[]){
  let factor=1;
  for(const c of clusters){
    const d2=(x-c.x)**2+(z-c.z)**2;
    if(c.reports>=3&&d2<55**2)factor=Math.min(factor,1-Math.min(.30,.075+.024*c.reports)*(1-d2/55**2)**2);
  }
  return factor;
}

export class Mobility extends DistrictFile<Bundle>{
  private signals:Point[]=[];
  private clusters:Cluster[]=[];
  private counters:Sensor[]=[];
  private ways:TravelPath[]=[];
  constructor(){super("mobility",2);}
  protected empty(){
    this.signals=[];this.clusters=[];this.counters=[];this.ways=[];
  }
  index([nodes,paths]:Bundle,project:Project,name:District){
    const point=(x:number,y:number)=>{
      if(!Number.isInteger(x)||!Number.isInteger(y)||Math.abs(x)>180e6||Math.abs(y)>85.06e6)
        throw RangeError("Invalid path coordinate");
      return project(x/1e6,y/1e6);
    };
    this.signals=nodes.map(([x,y])=>point(x,y));
    for(const [bike,oneway,raw] of paths){
      if(!Array.isArray(raw)||raw.length%2||raw.length<4||raw.length>4000||
        (bike!==0&&bike!==1)||(oneway!==0&&oneway!==1))continue;
      const points:number[]=[];
      for(let i=0;i<raw.length;i+=2){
        const {x,z}=point(raw[i]!,raw[i+1]!);
        points.push(x,z);
      }
      this.ways.push({kind:bike?"cycle":"run",oneway:!!oneway,left:name==="Melbourne",surface:true,points});
    }
    if(name==="NewYork"||name==="SanFrancisco"){
      this.clusters=profiles[name].map(r=>({...project(r[0]!,r[1]!),reports:r[2]!}));
      if(name==="NewYork")this.counters=profiles.bikes.map(r=>({...project(r[0]!,r[1]!),hourly:r.slice(2)}));
    }
  }
  controls(x:number,z:number,r:number){
    const d=(p:Point)=>(x-p.x)**2+(z-p.z)**2;
    const near=(p:Point)=>d(p)<=r*r;
    // Signals have a finite instance budget. Fill the camera's block
    // before fitting more distant intersections.
    return {lights:this.signals.filter(near).sort((a,b)=>d(a)-d(b)),clusters:this.clusters.filter(near)};
  }
  paths(x:number,z:number,r:number,clock:Clock){
    return nearPaths(this.ways,x,z,r,clock,this.counters);
  }
}
