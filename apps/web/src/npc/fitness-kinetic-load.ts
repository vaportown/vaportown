import { Vector3 } from "three";
import { gaitSmooth } from "./fitness-gait";
import type { Recording } from "./fitness-capture";

// A compact C2 transition to the reach limit. Outside the band this is
// exactly min(a,b), and the result never exceeds either constraint.
export function softLimit(a:number,b:number,width:number) {
  const s=(a-b+width)/(2*width);
  if(s<=0) return a;
  if(s>=1) return b;
  return a-width*s*s*s*(2-s);
}
export const softFloor=(a:number,b:number,width:number)=>-softLimit(-a,-b,width);

// Filter the shared midpoint once. The lowest plateau defines a floor
// contact window independent of playback speed and sampling rate.
const loads=new WeakMap<Recording,{path:Vector3[];base:Vector3;start:number;end:number}>();
export function heldPath(source:Recording) {
  const cached=loads.get(source);
  if(cached) return cached;
  const {count,frames,seconds}=source;
  const stride=frames.length/count;
  const target=Array.from({length:count},(_,i)=>new Vector3().fromArray(frames,(i+1)*stride-3));
  const path=gaitSmooth(target,count*.026/seconds);
  const low=Math.min(...target.map(v=>v.y));
  const ground=target.filter(v=>v.y<low+.001);
  const base=ground.reduce((sum,v)=>sum.add(v),new Vector3()).divideScalar(ground.length);
  base.y=low;
  const start=target.indexOf(ground[0]!)/count,end=target.lastIndexOf(ground[ground.length-1]!)/count;
  const result={path,base,start,end};
  loads.set(source,result);
  return result;
}
