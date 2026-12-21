import { stridePosture } from "./fitness-posture";
import { MathUtils, Quaternion, Vector3 } from "three";
import type { Recording } from "./fitness-capture";

// A uniform cubic B-spline. Its acceleration linearly blends the two
// neighbouring second differences, so constant gravity survives resampling.
// All four coefficients are nonnegative. A support envelope in [0,1]
// cannot recoil below zero at takeoff or overshoot on landing.
export function gaitWeights(u:number):[number,number,number,number] {
  const a=(1-u)**3/6,d=u**3/6,b=(4-6*u*u+3*u*u*u)/6;
  return [a,b,1-a-b-d,d];
}

export function gaitVector(a:Vector3,b:Vector3,c:Vector3,d:Vector3,u:number,out:Vector3) {
  const [wa,wb,wc,wd]=gaitWeights(u);
  return out.setScalar(0).addScaledVector(a,wa).addScaledVector(b,wb)
    .addScaledVector(c,wc).addScaledVector(d,wd);
}
// Gaussian smoothing in samples across a periodic recording. Do this
// once at fit time so a seek never depends on the previous pose.
export function gaitKernel(sigma:number) {
  const n=Math.ceil(sigma*3);
  const w=Array.from({length:2*n+1},(_,i)=>Math.exp(-.5*((i-n)/sigma)**2));
  const total=w.reduce((a,b)=>a+b);
  return w.map(x=>x/total);
}

export function gaitSmooth(points:Vector3[],sigma:number) {
  const w=gaitKernel(sigma),n=(w.length-1)/2;
  return points.map((_,i)=>{
    const v=new Vector3();
    for(let j=0;j<w.length;j++) v.addScaledVector(points[(i+points.length+j-n)%points.length]!,w[j]!);
    return v;
  });
}

export function gaitAt(path:Vector3[],phase:number,out:Vector3) {
  const n=path.length,t=(phase-Math.floor(phase))*n,i=Math.floor(t);
  const at=(k:number)=>path[(i+n+k)%n]!;
  return gaitVector(at(-1),at(0),at(1),at(2),t-i,out);
}

type Support={center:Vector3;ankle:Vector3;reach:number;gap:number};

// Fit an ankle path to its samples and a squared acceleration penalty.
// The correction is zero on contact. With D the second difference, each
// free row of (I + lambda DᵀD) has only two neighbours on either side.
// Cut the periodic system at a pair of fixed samples, then solve all
// three coordinates together by banded Cholesky factorization.
function fitSwing(legs:Support[],hz:number) {
  const n=legs.length,w=(.032*hz)**4;
  const free=(i:number)=>legs[(i+n)%n]!.gap>.0024;
  const start=legs.findIndex((_,j)=>!free(j-1) && !free(j));
  if(start<0) return legs.map(s=>s.ankle.clone());
  const at=(i:number)=>legs[(start+i+n)%n]!.ankle;
  const rows:{a:number;b:number;c:number;delta:Vector3}[]=[];
  for(let i=0;i<n;i++) {
    const j=i+start;
    if(!free(j)) {
      rows.push({a:1,b:0,c:0,delta:new Vector3()});
      continue;
    }
    const prev=rows[i-1]!,last=rows[i-2];
    const c=last && free(j-2) ? w/last.a : 0;
    const b=free(j-1) ? (-4*w-c*prev.b)/prev.a : 0;
    const a=Math.sqrt(1+6*w-b*b-c*c);
    const delta=at(i).clone().multiplyScalar(-6).addScaledVector(at(i+1),4)
      .addScaledVector(at(i-1),4).sub(at(i-2)).sub(at(i+2)).multiplyScalar(w);
    delta.addScaledVector(prev.delta,-b);
    if(last) delta.addScaledVector(last.delta,-c);
    rows.push({a,b,c,delta:delta.divideScalar(a)});
  }
  for(let i=n-1;i>=0;i--) {
    const {a,delta}=rows[i]!,next=rows[i+1],after=rows[i+2];
    if(next) delta.addScaledVector(next.delta,-next.b);
    if(after) delta.addScaledVector(after.delta,-after.c);
    delta.divideScalar(a);
  }
  return legs.map(({ankle,gap},i)=>{
    const {delta}=rows[(i+n-start)%n]!;
    delta.y=Math.max(delta.y,Math.min(0,.0035-gap));
    return ankle.clone().add(delta);
  });
}

// An ordinary cubic B-spline averages neighbouring control points
// at each knot. Repeating that filter on an ankle and the shoe shift
// lets the heel slide when the leg starts to roll. Fit the horizontal
// controls to the contact samples instead. At each supported knot,
// 4*d[i] + d[i-1] + d[i+1] = 2*p[i] - p[i-1] - p[i+1].
// The off-diagonal sum is at most half of the diagonal. Gauss-Seidel
// iteration converges on the closed loop, including a backward seek.
export function contactControls(path:Vector3[],clearance:(i:number)=>number) {
  const n=path.length;
  const rows=path.map((p,i)=>{
    const w=.25*(1-MathUtils.smoothstep(clearance(i),.0018,.007));
    const a=path[(i+n-1)%n]!,b=path[(i+1)%n]!;
    return {x:p.x*2-a.x-b.x,z:p.z*2-a.z-b.z,w,dx:0,dz:0};
  });
  for(let pass=0;pass<7;pass++) for(let i=0;i<n;i++) {
    const r=rows[i]!,a=rows[(i+n-1)%n]!,b=rows[(i+1)%n]!;
    r.dx=(r.x-a.dx-b.dx)*r.w;
    r.dz=(r.z-a.dz-b.dz)*r.w;
  }
  // Limit correction near toe-off and keep the vertical envelope intact.
  for(let i=0;i<n;i++) {
    const {dx,dz}=rows[i]!;
    const scale=1/Math.sqrt(1+(dx*dx+dz*dz)/(.0015**2));
    path[i]!.x+=dx*scale;
    path[i]!.z+=dz*scale;
  }
  return path;
}

// A change in heel support during a walk can force an abrupt
// pelvis drop on this rig. Smooth the pelvis, then intersect the ranges
// of fore-aft translations allowed by both legs through the whole stride.
// A constant translation leaves the speed and path of every planted
// sole intact. Keep reserve in the knees to avoid a straight-leg snap.
// See Kovar, Gleicher and Schreiner, "Footskate Cleanup for Motion
// Capture Editing" (2002), on projecting the root into both reach spheres.
export function stridePath(duration:number,measure:(phase:number)=>{point:Vector3;legs:Support[]}) {
  const n=Math.round(duration*120);
  const rows=Array.from({length:n},(_,i)=>measure(i/n));
  const path=gaitSmooth(rows.map(row=>row.point),n*.041/duration);
  const feet=[0,1].map(side=>{
    const legs=rows.map(r=>r.legs[side]!);
    return contactControls(fitSwing(legs,n/duration),i=>legs[i]!.gap);
  });
  const bounds=path.map((q,i)=>{
    let low=-Infinity,high=Infinity;
    for(const [side,{center,reach,ankle}] of rows[i]!.legs.entries()) {
      center.sub(ankle).add(feet[side]![i]!);
      const dz=Math.sqrt(Math.max(0,(reach-.010)**2-(q.x-center.x)**2-(q.y-center.y)**2));
      low=Math.max(low,q.z-center.z-dz);
      high=Math.min(high,q.z-center.z+dz);
    }
    if(low>high) low=high=(low+high)*.5;
    return {low,high};
  });
  const low=Math.max(...bounds.map(s=>s.low)),high=Math.min(...bounds.map(s=>s.high));
  const offset=low<=high ? Math.min(high,Math.max(low,0)) : (high+low)*.5;
  for(const foot of feet) for(const v of foot) v.z+=offset;
  if(low>high) {
    // A long step can require opposite shifts near heel strike and
    // toe-off. Keep every stance fixed and transfer only the residual
    // to the pelvis, spreading corrections around the stride loop.
    const z=new Float64Array(n).fill(offset);
    for(let pass=0;pass<20;pass++) {
      let peak=0,at=0;
      for(let i=0;i<n;i++) {
        const {low,high}=bounds[i]!;
        const d=Math.min(high,Math.max(low,z[i]!))-z[i]!;
        if(Math.abs(d)>Math.abs(peak)) {peak=d;at=i;}
      }
      if(Math.abs(peak)<.0001) break;
      for(let i=0;i<n;i++) {
        const d=Math.abs(i-at),dt=Math.min(d,n-d)*duration/n;
        z[i]=z[i]!+peak*Math.exp(-.5*(dt/.079)**2);
      }
    }
    path.forEach((q,i)=>q.z+=offset-z[i]!);
  }
  return {path,feet};
}

// Denoise only the joint markers that drive the trunk and arms. Lower
// limb positions, sole angles and knee poles keep their original timing.
const freeMotion=new WeakMap<Recording,Recording>(),heldMotion=new WeakMap<Recording,Recording>();
export function conditioned(source:Recording,loaded:boolean) {
  const filtered=loaded ? heldMotion : freeMotion;
  const prior=filtered.get(source);
  if(prior) return prior;
  const {frames,count,seconds}=source;
  const stride=frames.length/count;
  const joints=loaded && source.distance===0 ? [27,31,35,57,61,65] : [7,11,15,19,23,27,31,35,39,57,61,65,69];
  const sigma=loaded ? .024 : .021;
  const clip={...source,frames:frames.slice()};
  const kernel=gaitKernel(count*sigma/seconds),n=(kernel.length-1)/2;
  const q=new Quaternion(),reference=new Quaternion(),sum=new Quaternion();
  // Match signs in each averaging window, including across the wrap.
  for(const k of joints) for(let i=0;i<count;i++) {
    const offset=i*stride+k;
    reference.fromArray(frames,offset);
    sum.set(0,0,0,0);
    for(let j=0;j<kernel.length;j++) {
      q.fromArray(frames,(i+count+j-n)%count*stride+k);
      const weight=reference.dot(q)<0 ? -kernel[j]! : kernel[j]!;
      sum.set(sum.x+q.x*weight,sum.y+q.y*weight,sum.z+q.z*weight,sum.w+q.w*weight);
    }
    sum.normalize().toArray(clip.frames,offset);
  }
  if(clip.distance!==0) stridePosture(clip,loaded,gaitKernel(count*.04/seconds));
  filtered.set(source,clip);
  return clip;
}
