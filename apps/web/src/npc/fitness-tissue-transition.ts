import { MathUtils, Quaternion, Vector3 } from "three";
import { coupledStep, tissueStep } from "./fitness-dynamics";
import { gaitVector } from "./fitness-gait";
import type { dynamics, textileTies } from "./fitness-inertia";
import { settleTime, stopEase, strideEase, type TransitionTissue } from "./fitness-kinetic-transition";
import { physicalLoad, smoothedDrive } from "./fitness-oscillator";
import { frameAt, gravityLoad } from "./fitness-tissue";

type Curve=(phase:number,target:Vector3)=>Vector3;
type Source={brace:number[]|undefined;path:Vector3[];frame:Quaternion[]|undefined;a:Curve;b:Curve};
type Transient={
  from:Vector3[];age:number;
  sample(i:number,t:number,x:Vector3,q:Quaternion,y?:Vector3,p?:Vector3):void;
  capture(phase:number):Quaternion[];
  recruitment(i:number,t:number):number;
};

// The negative second derivative of a cross-fade includes velocity and
// separation terms even when both poses are stationary. Keep the same
// short capture filter and the same force limiter as the cyclic solver.
function trajectory(source:Source,duration:number) {
  const points=source.path,n=points.length,rate=n/duration;
  const force=smoothedDrive(points,duration);
  const p=new Vector3(),v=new Vector3(),f=new Vector3(),q=new Quaternion();
  let active=0;
  function read(phase:number) {
    const t=((phase-Math.floor(phase))*n)%n,i=Math.floor(t),s=t-i;
    const j=(i+1)%n,a=points[(i+n-1)%n]!,b=points[i]!,c=points[j]!,d=points[(j+1)%n]!;
    if(source.brace) active=MathUtils.lerp(source.brace[i]!,source.brace[j]!,s);
    gaitVector(a,b,c,d,s,p);
    v.copy(a).multiplyScalar(-.5*(1-s)**2).addScaledVector(b,1.5*s*s-2*s)
      .addScaledVector(c,.5+s-1.5*s*s).addScaledVector(d,.5*s*s).multiplyScalar(rate);
    f.lerpVectors(force[i]!,force[j]!,s);
    if(source.frame) frameAt(source.frame,phase,q);
  }
  return {read,p,v,f,q,get active(){return active;}};
}

type Knot={active:number;p:Vector3;q:Quaternion;f:Vector3;x:Vector3;v:Vector3;y:Vector3;w:Vector3};
function track(i:number,old:Source,next:Source,move:TransitionTissue,entry:number,duration:number,
  n:number,h:number,scale:Vector3,previous?:Transient) {
  const {length,pace,stopped}=move.timing!;
  const start=trajectory(old,move.duration),end=trajectory(next,duration);
  const origin=new Vector3(),velocity=new Vector3();
  const attitude=new Quaternion(),turn=new Quaternion();
  const spare=new Vector3(),delta=new Vector3(),attitudeCopy=new Quaternion();
  const step=previous ? Math.min(.004,previous.age) : 0;
  if(previous && stopped) {
    previous.sample(i,previous.age,spare,attitude,undefined,origin);
    previous.sample(i,previous.age-step,spare,turn,undefined,velocity);
    velocity.subVectors(origin,velocity).multiplyScalar(step>1e-5 ? 1/step : 0);
    turn.invert().multiply(attitude);
  }
  const frozen=previous && stopped ? previous.recruitment(i,previous.age) : undefined;
  const ratio=pace*move.duration;
  const knots:Knot[]=[];
  for(let k=0;k<=n;k++) {
    const t=k*h,u=Math.min(1,t/length),blend=MathUtils.smootherstep(u,0,1);
    const speed=30*u*u*(u-1)*(u-1)/length,accel=60*u*(1-u)*(1-2*u)/(length*length);
    if(previous && stopped) {
      const e=Math.exp(-t/stopEase),drag=stopEase*(1-e);
      start.p.copy(origin).addScaledVector(velocity,drag);
      start.v.copy(velocity).multiplyScalar(e);
      start.f.copy(start.v).divideScalar(stopEase);
      start.q.identity().slerp(turn,step>1e-5 ? drag/step : 0).premultiply(attitude);
    } else {
      const e=Math.exp(-t/strideEase);
      const rate=ratio+(1-ratio)*e;
      start.read(move.start+pace*t+(1/move.duration-pace)*strideEase*(1-e));
      start.f.multiplyScalar(rate*rate).addScaledVector(start.v,(1-ratio)*e/strideEase);
      start.v.multiplyScalar(rate);
    }
    end.read(entry+t/duration);
    const q=start.q.clone().slerp(end.q,blend);
    const p=start.p.clone().lerp(end.p,blend);
    const f=start.f.clone().lerp(end.f,blend).addScaledVector(delta.subVectors(start.v,end.v),2*speed)
      .addScaledVector(delta.subVectors(start.p,end.p),accel);
    physicalLoad(f,scale);
    if(next.frame) f.add(gravityLoad(i,q,spare)).applyQuaternion(attitudeCopy.copy(q).invert());
    else f.divide(scale);
    const active=MathUtils.lerp(frozen??start.active,end.active,blend);
    knots.push({p,q,f,active,x:new Vector3(),v:new Vector3(),y:new Vector3(),w:new Vector3()});
  }
  return knots;
}

// Integrate the transient once on an absolute time grid. A pause or
// skipped frame never changes the result. At a second switch restore
// both modes' positions and velocities at the interrupted sample.
export function tissueTransition(prior:Source[],next:Source[],springs:ReturnType<typeof dynamics>,
  ties:ReturnType<typeof textileTies>,scale:Vector3,move:TransitionTissue,phase:number,duration:number,
  previous?:Transient,speed?:Vector3[]):Transient|undefined {
  if(!move.timing || !springs[0]?.gain || prior.length!==springs.length || next.length!==springs.length) return;
  const {length}=move.timing,span=length+settleTime,n=Math.ceil(span*210),h=span/n,entry=phase-move.age/duration;
  const temp=new Vector3(),temp2=new Vector3(),q=new Quaternion();
  const rows=springs.map((s,i)=>{
    const {gain,share,limit,secondary}=s,old=prior[i]!;
    const knots=track(i,old,next[i]!,move,entry,duration,n,h,scale,previous);
    const {x,v,y,w}=knots[0]!;
    const start=(t:number,a:Vector3,b:Vector3)=>{
      if(previous) previous.sample(i,previous.age+t,a,q,b);
      else {
        old.a(move.start+t/move.duration,a);
        old.b(move.start+t/move.duration,b);
      }
    };
    const dt=.0002,lead=previous ? Math.min(dt,previous.age) : dt;
    start(0,x,y);
    start(-lead,v,w);
    start(dt,temp,temp2);
    v.subVectors(temp,v).divideScalar(dt+lead);
    w.subVectors(temp2,w).divideScalar(dt+lead);
    if(speed) v.addScaledVector(speed[i]!,1/(1-share));
    // Preserve the last visible sample, including any impact residual.
    // Invert the smooth strain bound once, before resuming the spring.
    if(gain>0) {
      temp.copy(move.from[i]!);
      if(old.frame) temp.multiply(scale).applyQuaternion(q.copy(knots[0]!.q).invert());
      const r=temp.lengthSq()/(limit*limit);
      temp.divideScalar(gain*Math.sqrt(Math.sqrt(Math.max(1e-8,1-r*r))));
      x.copy(temp).addScaledVector(y,-share).divideScalar(1-share);
    }
    const primary=tissueStep(s,h);
    const fast=tissueStep({...s,gain:0,primary:secondary,compression:secondary},h);
    const f=new Vector3();
    return {knots,primary,fast,f,active:0};
  });
  const coupled=ties.map(({left,right,tie})=>({l:rows[left]!,r:rows[right]!,law:coupledStep(springs[left]!,h,tie)}));
  const singles=rows.filter(r=>!coupled.some(pair=>r===pair.l||r===pair.r));
  for(let k=1;k<=n;k++) {
    for(const row of rows) {
      const {knots,f,fast}=row;
      const a=knots[k-1]!,b=knots[k]!;
      row.active=.5*(a.active+b.active);
      f.lerpVectors(a.f,b.f,.5);
      b.x.copy(a.x);b.v.copy(a.v);
      fast.advance(b.y.copy(a.y),b.w.copy(a.w),f);
    }
    for(const {l,r,law} of coupled) {
      const a=l.knots[k]!,b=r.knots[k]!;
      law.advance(a.x,a.v,b.x,b.v,l.f,r.f,l.active,r.active);
    }
    for(const {knots,f,primary,active} of singles) {
      const b=knots[k]!;
      primary.advance(b.x,b.v,f,active);
    }
  }
  return playback(move.from,move.age,rows.map(r=>r.knots),next,springs,entry,duration,length);
}

// Keep only the sampled curves. In particular, an interrupted transition
// must not retain the previous one or its trajectory buffers.
function playback(from:Vector3[],age:number,tracks:Knot[][],next:Source[],springs:ReturnType<typeof dynamics>,
    entry:number,duration:number,length:number):Transient {
  const n=tracks[0]!.length-1,span=length+settleTime,h=span/n;
  const spare=new Vector3(),temp=new Vector3();
  return {
    from,age,
    recruitment(i,t) {
      const f=MathUtils.clamp(t/h,0,n),k=Math.min(n-1,Math.floor(f)),row=tracks[i]!;
      return MathUtils.lerp(row[k]!.active,row[k+1]!.active,f-k);
    },
    capture(phase) {
      // An impact can keep advancing while the pose is paused. Use
      // the phase at the strike, independent of the impact clock.
      const start=(phase-entry)*duration;
      const t=start+duration*Math.floor((this.age-start+1e-7)/duration);
      const f=MathUtils.clamp(t/h,0,n),k=Math.min(n-1,Math.floor(f));
      return tracks.map(row=>new Quaternion().slerpQuaternions(row[k]!.q,row[k+1]!.q,f-k));
    },
    sample(i,t,x,q,y,p) {
      const f=MathUtils.clamp(t/h,0,n),k=Math.min(n-1,Math.floor(f)),u=f-k,r=1-u;
      const knots=tracks[i]!,a=knots[k]!,b=knots[k+1]!;
      const frame=next[i]!.frame;
      if(t>=length && frame) frameAt(frame,entry+t/duration,q);
      else q.slerpQuaternions(a.q,b.q,u);
      if(p) p.lerpVectors(a.p,b.p,u);
      const A=r*r*(1+2*u),B=1-A,C=h*u*r*r,D=-h*u*u*r;
      const other=y??spare;
      x.copy(a.x).multiplyScalar(A).addScaledVector(b.x,B).addScaledVector(a.v,C).addScaledVector(b.v,D);
      other.copy(a.y).multiplyScalar(A).addScaledVector(b.y,B).addScaledVector(a.w,C).addScaledVector(b.w,D);
      // After the body takes up the new action, let momentum decay
      // before matching the target limit cycle and its velocity.
      const blend=MathUtils.smootherstep(t,length+.08,span);
      if(blend>0) {
        const target=next[i]!,time=entry+t/duration;
        x.lerp(target.a(time,temp),blend);
        other.lerp(target.b(time,temp),blend);
      }
      if(!y) x.lerp(other,springs[i]!.share);
    },
  };
}
