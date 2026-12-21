import { MathUtils, Vector2, Vector4, type Vector3 } from "three";
import { gaitKernel } from "./fitness-gait";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import { smoothedDrive } from "./fitness-oscillator";

export type GroundFrame={center:Vector3;left:Vector3;right:Vector3};
export type Stance={load:Vector2;effort:Vector4;weight:number};
export type GroundTrack={load:Vector2[];effort:Vector4[];brace:(number[]|undefined)[]};

const gravity=9.80665;
const proximity=(gap:number)=>1-MathUtils.smoothstep(gap,.0018,.007);
const saturate=(f:number)=>1-Math.exp(-f);

// Approximate the total vertical reaction in units of body weight at
// capture speed. Share double support by projecting the resultant from
// the mass center onto the segment between the two loaded sole patches.
// The model neglects the change of angular momentum about that center.
// During single support the unloaded side receives exactly zero.
export function groundTrack(states:GroundFrame[],period:number,height:number,rise:number,distance:number):GroundTrack {
  const n=states.length;
  const drive=smoothedDrive(states.map(s=>s.center),period);
  const load=states.map(({center,left:l,right:r},i)=>{
    const floor=Math.min(-rise,l.y,r.y);
    const a=proximity(l.y-floor),b=proximity(r.y-floor);
    const f=drive[i]!;
    const normal=Math.max(0,1-f.y*height/gravity);
    const length=height*(center.y-floor)/(gravity*Math.max(.32,normal));
    const x=center.x-r.x+length*f.x,z=center.z-r.z+length*f.z;
    const dx=l.x-r.x,dz=l.z-r.z;
    const t=(dx*x+dz*z)/Math.max(.0004,dx*dx+dz*dz);
    const share=.5+.49*Math.tanh((t-.5)*2.45);
    const p=a*share,q=b*(1-share);
    const weight=normal*Math.max(a,b)/Math.max(.0001,p+q);
    return new Vector2(p*weight,q*weight);
  });
  // Closing the periodic momentum balance restores the small fraction
  // lost at the ends of the contact interval by spatial filtering.
  const total=load.reduce((sum,r)=>sum+r.x+r.y,0);
  const scale=n/Math.max(total,.7*n);
  const direction=Math.sign(distance);
  const active=load.map((normal,i)=>{
    normal.multiplyScalar(scale);
    const {center,left,right}=states[i]!,f=drive[i]!;
    // Knee extensors brake mainly in early stance. Plantar flexors
    // contribute more in late stance (PMID 20691972). Use ankle
    // progression and fore-aft acceleration to distinguish those phases.
    const progress=(p:Vector3)=>direction*(.58*Math.tanh((center.z-p.z)/.197)-.42*Math.tanh(f.z/2.55));
    const l=progress(left),r=progress(right);
    return new Vector4(
      saturate(normal.x*(.93-.65*l)),saturate(normal.y*(.93-.65*r)),
      saturate(normal.x*(.91+.79*l)),saturate(normal.y*(.91+.79*r)));
  });

  // Muscle response has a finite duration. Keep its envelope separate
  // from the strictly unilateral ground load. A periodic kernel preserves
  // the same effort on a direct seek and across the loop boundary.
  const kernel=gaitKernel(.037*n/period),middle=(kernel.length-1)/2;
  const effort=active.map((_,i)=>{
    const v=new Vector4(0,0,0,0);
    for(let j=0;j<kernel.length;j++) v.addScaledVector(active[(i+j-middle+n)%n]!,kernel[j]!);
    return v;
  });
  // Torso recruitment varies with each foot strike (PMID 15975698).
  // These are illustrative fractional increases in tangent stiffness.
  // Smooth the demand, leaving the passive system in quiet standing.
  const demand=load.map(({x,y})=>.34*MathUtils.smoothstep(x+y,1.03,2.43)+
    .12*Math.min(1,Math.abs(x-y)));
  const brace:GroundTrack["brace"]=[];
  brace[1]=demand.map((_,i)=>{
    let sum=0;
    for(let j=0;j<kernel.length;j++) sum+=kernel[j]!*demand[(i+j-middle+n)%n]!;
    return sum;
  });
  for(let side=0;side<2;side++) {
    // Hip, anterior thigh and calf on the same side as the foot.
    brace[2+side]=effort.map(q=>.34*q.getComponent(side));
    brace[4+side]=effort.map(q=>.32*q.getComponent(side));
    brace[9+side]=effort.map(q=>.27*q.getComponent(side+2));
  }
  return {load,effort,brace};
}

function slope(a:number,b:number) {
  return a*b>0 ? 2*a*b/(a+b) : 0;
}
function value(a:number,b:number,c:number,d:number,t:number) {
  const w=1-t;
  return b+(c-b)*t*t*(1+2*w)+w*t*(w*slope(b-a,c-b)-t*slope(c-b,d-c));
}
function sample(path:GroundTrack,phase:number,state:Stance) {
  const {load,effort}=path,n=load.length;
  const frame=Number.isFinite(phase) ? (phase-Math.floor(phase))*n : 0;
  const i=Math.floor(frame),t=frame-i;
  const a=(i+n-1)%n,b=i%n,c=(i+1)%n,d=(i+2)%n;
  for(let k=0;k<2;k++) state.load.setComponent(k,value(load[a]!.getComponent(k),load[b]!.getComponent(k),
    load[c]!.getComponent(k),load[d]!.getComponent(k),t));
  for(let k=0;k<4;k++) state.effort.setComponent(k,value(effort[a]!.getComponent(k),effort[b]!.getComponent(k),
    effort[c]!.getComponent(k),effort[d]!.getComponent(k),t));
  state.weight=1;
}

export function supportTransfer() {
  const state=():Stance=>({weight:0,load:new Vector2(),effort:new Vector4(0,0,0,0)});
  const last=state(),current=state();
  let source:TransitionTissue["from"]|undefined;
  function read(path?:GroundTrack,phase=0,move?:TransitionTissue) {
    if(move && source!==move.from) {
      last.load.copy(current.load);
      last.effort.copy(current.effort);
      last.weight=current.weight;
    }
    source=move?.from;
    if(path) sample(path,phase,current);
    else {
      current.weight=0;
      current.load.setScalar(0);
      current.effort.setScalar(0);
    }
    if(!move || move.amount>=1) return;
    if(move.path?.ground && !move.timing?.stopped) sample(move.path.ground,move.phase,last);
    const prior=last.weight*(1-move.amount);
    current.weight=move.amount*current.weight+prior;
    if(prior>0) {
      current.load.lerp(last.load,prior/current.weight);
      current.effort.lerp(last.effort,prior/current.weight);
    }
  }
  return {current,read};
}
