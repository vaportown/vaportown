import { MathUtils, Matrix4, Vector3 } from "three";
import type { RigPath } from "./fitness-inertia";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import { impactAttenuation, impactTravel, type Impact } from "./fitness-impact";

const {PI,sin,exp,max}=Math;

// Integrate the pendulum in the moving frame of the anchor. Include
// the acceleration of the support point. Warm up complete cycles so
// a seek, a pause and a replay all give the same displacement.
function gravity(path:RigPath,length:number,seconds:number,joint:string,anchor:Vector3) {
  const id=path.indices.get(joint)!;
  const points=path.frames.map(row=>anchor.clone().applyMatrix4(row[id]!));
  const dt=seconds/points.length;
  const direction=new Vector3(),inverse=new Matrix4();
  const drive=path.frames.map((row,i)=>{
    const p=points[i]!,n=points.length;
    const a=points[(i+n-1)%n]!,b=points[(i+1)%n]!;
    const effort=direction.copy(a).add(b).addScaledVector(p,-2).multiplyScalar(1/(dt*dt));
    effort.clampLength(0,17);
    effort.set(-effort.x,-9.81-effort.y,-effort.z);
    return effort.clone().applyMatrix4(inverse.copy(row[id]!).invert().setPosition(0,0,0)).divideScalar(9.81);
  });
  const position=drive[0]!.clone(),speed=new Vector3();
  const rate=Math.sqrt(9.81/max(.012,length));
  const ticks=max(1,Math.ceil(dt*95)),step=dt/ticks,loss=exp(-1.07*rate*step);
  const out:Vector3[]=[];
  for(let k=0;k<4;k++) for(const target of drive) {
    for(let n=0;n<ticks;n++) {
      speed.addScaledVector(direction.subVectors(target,position),rate*rate*step).multiplyScalar(loss);
      position.addScaledVector(speed,step);
    }
    if(k===3) out.push(position.clone());
  }
  return out;
}

export function swing(length:number,joint="Spine2",anchor=new Vector3(0,1.485,.021)) {
  const cache=new WeakMap<RigPath,{seconds:number;values:Vector3[]}>();
  const past=new Vector3(),inverse=new Matrix4();
  function at(out:Vector3,frame:Matrix4,path:RigPath|undefined,t:number,seconds:number) {
    if(!path || !path.frames.length || !path.indices.has(joint) || !(seconds>.02))
      return out.set(0,-1,0).transformDirection(inverse.copy(frame).invert());
    let take=cache.get(path);
    if(!take || take.seconds!==seconds) {
      take={seconds,values:gravity(path,length,seconds,joint,anchor)};
      cache.set(path,take);
    }
    const {values}=take,h=MathUtils.euclideanModulo(t,1)*values.length,i=Math.floor(h)%values.length;
    return out.lerpVectors(values[i]!,values[(i+1)%values.length]!,h-i);
  }
  return (out:Vector3,frame:Matrix4,path:RigPath|undefined,t:number,seconds:number,
      wind:number,events:readonly Impact[],transition?:TransitionTissue)=>{
    at(out,frame,path,t,seconds);
    if(transition && transition.amount<1) {
      at(past,frame,transition.path,transition.phase,transition.duration);
      out.lerp(past,1-transition.amount);
    }
    out.x+=.009*wind*(1+.22*sin(t*2*PI));
    for(const event of events) {
      const d=impactTravel(event,0),age=event.age-d/4;
      if(age<0) continue;
      const rate=Math.sqrt(9.81/length);
      out.addScaledVector(event.velocity,impactAttenuation(d)*exp(-4.8*age)*sin(rate*age)*.54);
    }
    return out;
  };
}
