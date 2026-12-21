import { Vector3, type Matrix4 } from "three";
import { impulseCloth, textiles, type Grid } from "./fitness-cloth";

export type Impact={age:number;velocity:Vector3;phase:number;target?:number};
export const impactDuration=1.6;

// Paired probes share one control. Each station has a height and a branch
// length from the trunk. The arms attach at the shoulder, not the waist.
export const probes=[
  {name:"Torso",left:0,right:6,y:1.28,branch:0},
  {name:"Waist",left:1,right:1,y:1.091,branch:0},
  {name:"Hips",left:2,right:3,y:.91,branch:0},
  {name:"Thighs",left:4,right:5,y:.708,branch:0},
  {name:"Arms",left:7,right:8,y:1.28,branch:.235},
  {name:"Calves",left:9,right:10,y:.343,branch:0},
] as const;

const targetOf=(hit:Impact)=>probes[(hit.target??0)-1];
export const impactAttenuation=(distance:number)=>Math.exp(-distance/.172);

// Relative transmission for the preview. The path along the body delays
// the remote response and attenuates it before it reaches another probe.
export function impactTravel(hit:Impact,site:number) {
  const source=targetOf(hit);
  if(!source || source.left===site || source.right===site) return 0;
  const end=probes.find(p=>p.left===site || p.right===site);
  return end ? Math.abs(end.y-source.y)+end.branch+source.branch : 0;
}

export function headImpactGain(hit:Impact) {
  const source=targetOf(hit);
  return source ? impactAttenuation(1.61-source.y+source.branch) : 1;
}

// Grade the kick over the cut in body bind coordinates. A localized
// pulse enters the cloth only near the affected tissue, then travels
// through the original sewn grid under its own constraints.
export function panelImpactGain(hit:Impact,x:number,y:number) {
  const source=targetOf(hit);
  if(!source) return 1;
  const lateral=source.branch ? Math.max(0,.252-Math.abs(x)) : Math.max(0,Math.abs(x)-.173);
  const vertical=Math.max(0,Math.abs(y-source.y)-.053);
  return impactAttenuation(1.28*Math.hypot(lateral,vertical));
}
export const directions=[
  ["Up",0,1,0],["Down",0,-1,0],["Left",-1,0,0],["Right",1,0,0],
  ["Forward",0,0,1],["Back",0,0,-1],
] as const;

// Convert once per event, keeping the same object as the key for
// cached cloth solutions. Only time changes during a replay.
export function materialImpacts(scale:Vector3) {
  const local=new WeakMap<Impact,Impact>();
  return (events:readonly Impact[])=>events.map(event=>{
    let value=local.get(event);
    if(!value) {
      value={...event,velocity:event.velocity.clone().divide(scale)};
      local.set(event,value);
    }
    value.age=event.age;
    return value;
  });
}

// The last strike defines zero on the scrubber. Keep prior impulses so
// pressing Bounce in mid-flight does not discard the remaining momentum.
export function impactClock() {
  const events:Impact[]=[];
  let running=false;
  function seek(t:number) {
    const latest=events.at(-1);
    if(!latest || !Number.isFinite(t)) return;
    const age=Math.max(0,Math.min(t,impactDuration));
    const advance=age-latest.age;
    for(const event of events) event.age+=advance;
    latest.age=age;
    if(age>=impactDuration) running=false;
  }
  return {
    get running(){return running;},
    get age(){return events.at(-1)?.age??0;},
    get active():readonly Impact[]{return this.age>=impactDuration ? [] : events;},
    strike(direction:number,strength:number,phase:number,target=0) {
      const axis=directions[direction];
      if(!axis || !(strength>=0 && strength<=1.5) || !Number.isFinite(phase) ||
        !Number.isInteger(target) || target<0 || target>probes.length)
        throw RangeError("Invalid impact");
      while(events.length>=6 || (events[0] && events[0].age>=impactDuration)) events.shift();
      events.push({age:0,velocity:new Vector3(axis[1],axis[2],axis[3]).multiplyScalar(strength),phase,...(target ? {target} : {})});
      running=true;
    },
    scrub(t:number) {
      running=false;
      seek(t);
    },
    advance(dt:number) {
      if(running && dt>0) seek(this.age+dt);
    },
    clear() {
      running=false;
      events.length=0;
    },
  };
}

// Capture the relative velocity in the cut's material frame at impact.
// Carry the resulting folds with the skinned panel when the wearer turns.
// Reuse one track per strike and cut, including on a backwards seek.
export function panelImpacts(grid:Grid,fabric:number,orientation:(phase:number,node:number)=>Matrix4) {
  const tracks=new WeakMap<Impact,Float32Array[]>();
  const v=new Vector3();
  function solve(event:Impact) {
    const speed=event.velocity.length();
    const velocity=new Float32Array(grid.points.length);
    for(let i=0;i<velocity.length;i+=3) {
      const m=orientation(event.phase,i/3);
      const gain=panelImpactGain(event,grid.points[i]!,grid.points[i+1]!);
      v.copy(event.velocity).transformDirection(m).multiplyScalar(speed*gain).toArray(velocity,i);
    }
    const track=impulseCloth(grid,textiles[fabric]!,velocity,impactDuration);
    tracks.set(event,track);
    return track;
  }
  return (events:readonly Impact[],delta:Float32Array)=>{
    for(const event of events) {
      if(!(event.age>0 && event.age<impactDuration)) continue;
      const track=tracks.get(event)??solve(event);
      const t=event.age/impactDuration*(track.length-1),i=Math.floor(t),w=t-i;
      const a=track[i]!,b=track[i+1]!;
      for(let k=0;k<a.length;k++) delta[k]=delta[k]!+(1-w)*a[k]!+w*b[k]!;
    }
  };
}
