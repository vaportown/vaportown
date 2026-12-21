// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Adapted from Caltrans Cal-ITP GTFS schedule, October 2026 (CC BY),
// and DataSF Muni Simple Routes and Muni Stops (PDDL). Use for visual
// simulation only. The data describe scheduled service, not bus locations.
// https://data.ca.gov/@caltrans/cal-itp-gtfs-ingest-pipeline-dataset
// https://data.sf.gov/d/9exe-acju · https://data.sf.gov/d/i28k-bkz6
// scripts/island/region/transit.py generates the compressed offline asset.
type Path=[string,number[]];
type Schedule={start:string;days:number[];paths:Path[];profiles:number[][];departures:number[][]};
export type Bus={x:number;z:number;u:number;v:number;label:string;doors:boolean;braking:boolean};

const day=86400000;
const pacific=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Los_Angeles",
  year:"numeric",month:"2-digit",day:"2-digit",hourCycle:"h23",hour:"2-digit",minute:"2-digit",second:"2-digit"});
const check=(ok:boolean)=>{if(!ok)throw Error("Invalid transit schedule");};
const valid=(n:number,max:number)=>Number.isInteger(n) && n>=0 && n<max;

export function parseSchedule(raw:string){
  check(raw.length<=6000000);
  const s:Schedule=JSON.parse(raw);
  for(const a of [s.days,s.paths,s.profiles,s.departures])check(Array.isArray(a) && a.length>0);
  check(/^\d{4}-\d\d-\d\d$/.test(s.start) && Number.isFinite(Date.parse(s.start)) &&
    s.days.length>=21 && s.days.length<400 && s.paths.length<256 && s.departures.length<=16);
  for(const n of s.days)check(valid(n,s.departures.length));
  for(const [label,p] of s.paths){
    check(typeof label==="string" && /^[A-Z0-9]{1,6}$/.test(label) &&
      Array.isArray(p) && p.length%3===0 && p.length>=6 && p[2]===0);
    for(let i=0;i<p.length;i+=3){
      check(valid(Math.abs(p[i]!),400000) && valid(Math.abs(p[i+1]!),400000) &&
        valid(p[i+2]!,1000000) && (!i || p[i+2]!>p[i-1]!));
    }
  }
  for(const p of s.profiles){
    check(Array.isArray(p) && p.length>=10 && p.length%3===1 && valid(p[0]!,s.paths.length) && p[2]===0);
    const line=s.paths[p[0]!]![1];
    for(let i=1;i<p.length;i+=3){
      check(valid(p[i]!,line.at(-1)!+1) && valid(p[i+1]!,10800) && valid(p[i+2]!,10800) &&
        p[i+2]!>=p[i+1]! && (i===1 || (p[i]!>p[i-3]! && p[i+1]!>p[i-1]!)));
    }
  }
  for(const list of s.departures){
    check(Array.isArray(list) && list.length%2===0 && list.length<=40000);
    for(let i=0;i<list.length;i+=2)
      check(valid(list[i]!,129600) && (!i || list[i]!>=list[i-2]!) && valid(list[i+1]!,s.profiles.length));
  }
  return new Timetable(s);
}

// Distance is stored in decimetres. Interpolate on the actual polyline.
function point(line:number[],distance:number){
  let l=0,h=line.length/3-1;
  while(l+1<h){
    const mid=(l+h)>>1;
    if(line[mid*3+2]!<=distance)l=mid;else h=mid;
  }
  const i=l*3;
  const k=Math.max(0,Math.min(1,(distance-line[i+2]!)/(line[i+5]!-line[i+2]!)));
  return {x:(line[i]!+k*(line[i+3]!-line[i]!))*.1,z:(line[i+1]!+k*(line[i+4]!-line[i+1]!))*.1};
}

// Honour published dwell. Where times coincide, allow up to five
// seconds for boarding, inside the next scheduled interstop interval.
// A trapezoidal speed curve brings the bus to rest at the next stop.
function position(line:number[],p:number[],t:number){
  let l=0,h=(p.length-1)/3-1;
  while(l+1<h){
    const m=(l+h)>>1;
    if(p[m*3+2]!<=t)l=m;else h=m;
  }
  const i=l*3+1;
  const departure=p[i+2]!,arrival=p[i+4]!;
  const dwell=p[i+1]===departure?Math.min(5,(arrival-departure)*.13):0;
  const f=Math.max(0,(t-departure-dwell)/(arrival-departure-dwell));
  const ramp=.18;
  const progress=f<ramp?f*f/(2*ramp):f>1-ramp?1-ramp-(1-f)**2/(2*ramp):f-ramp/2;
  const s=p[i]!+(p[i+3]!-p[i]!)*progress/(1-ramp);
  // Sample both wheelsets to round sharp survey vertices. The route
  // centreline is shifted to the right-hand lane in its travel direction.
  const a=point(line,s-34),b=point(line,s+34),d=Math.hypot(b.x-a.x,b.z-a.z);
  if(d<.1)return;
  const u=(b.x-a.x)/d,v=(b.z-a.z)/d;
  return {x:(a.x+b.x)/2-v*1.48,z:(a.z+b.z)/2+u*1.48,u,v,doors:f===0,braking:f===0 || f>1-ramp};
}

export class Timetable {
  private minute=NaN;
  private local=0;
  private start:number;
  readonly end:string;
  replay=false;
  constructor(private s:Schedule){
    this.start=Date.parse(s.start);
    this.end=new Date(this.start+(s.days.length-1)*day).toISOString().slice(0,10);
  }
  get first(){return this.s.start;}
  around(x:number,z:number,radius:number,at:number){
    const result:Bus[]=[];
    if(!Number.isFinite(at) || Math.abs(at)>8e15)return result;
    const minute=Math.floor(at/60000);
    if(minute!==this.minute){
      this.minute=minute;
      const parts=pacific.formatToParts(minute*60000);
      const v=(key:string)=>Number(parts.find(p=>p.type===key)!.value);
      this.local=Date.UTC(v("year"),v("month")-1,v("day"),v("hour"),v("minute"));
    }
    const now=this.local+(at-minute*60000)-this.start;
    const current=Math.floor(now/day),time=(now-current*day)/1000;
    this.replay=current<0 || current>=this.s.days.length;
    // Replay a reference week on the same weekday after feed expiry.
    // Search yesterday as well for trips timed beyond 24:00.
    const index=this.replay?14+((current%7)+7)%7:current;
    for(const offset of [0,1]){
      const service=this.s.days[index-offset];
      if(service===undefined)continue;
      const t=time+offset*86400,list=this.s.departures[service]!;
      let l=0,h=list.length/2;
      while(l<h){
        const m=(l+h)>>1;
        if(list[m*2]!<t-10800)l=m+1;else h=m;
      }
      for(let i=l*2;i<list.length && list[i]!<=t;i+=2){
        const elapsed=t-list[i]!,p=this.s.profiles[list[i+1]!]!;
        if(elapsed>=p.at(-2)!)continue;
        const [label,line]=this.s.paths[p[0]!]!;
        const pose=position(line,p,elapsed);
        if(pose && (pose.x-x)**2+(pose.z-z)**2<radius**2)result.push({...pose,label});
      }
    }
    return result;
  }
}
