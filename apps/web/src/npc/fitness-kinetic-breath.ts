import { MathUtils, Vector3, Vector4, type BufferGeometry } from "three";
import { actorScale } from "./fitness-physique";
import { running, walking } from "./fitness-motion";
import type { Profile } from "./roster";

const rates=[0,.32,.53,1];
function category(motion:string) {
  return running(motion) ? 3 : walking(motion) || motion==="carry" ? 1 :
    motion==="squat" || motion==="pickup" || motion==="hoist" || motion==="jump" ? 2 : 0;
}

// Cross-fade the four absolute-time breathing cycles. Switching the
// frequency in seconds * frequency would rewind or advance a full
// excursion in a single frame. Carry the weights and their derivatives
// if another switch interrupts the first one.
export function breathBridge() {
  const basis=new Vector4(),rate=new Vector4(),goal=new Vector4();
  const current=new Vector4(),speed=new Vector4();
  let decay=0;
  return {
    begin(from:string,to:string,interrupted:boolean) {
      if(interrupted) {
        basis.copy(current);
        rate.copy(speed);
      } else {
        basis.setScalar(0).setComponent(category(from),1);
        rate.setScalar(0);
      }
      goal.setScalar(0).setComponent(category(to),1);
      // t*exp(-k*t) peaks at 1/(e*k). Choose k large enough
      // to keep each falling weight nonnegative during the handoff.
      decay=8;
      for(let i=0;i<4;i++) {
        const slope=rate.getComponent(i);
        if(slope<0) decay=Math.max(decay,-.4*slope/Math.max(1e-12,basis.getComponent(i)));
      }
    },
    sample(age:number,duration:number) {
      const u=MathUtils.clamp(age/duration,0,1);
      const t=duration*u,k=MathUtils.smootherstep(u,0,1);
      const derivative=30*u*u*(1-u)*(1-u)/duration;
      const e=Math.exp(-t*decay);
      current.copy(basis).addScaledVector(rate,t*e);
      speed.subVectors(goal,current).multiplyScalar(derivative).addScaledVector(rate,(1-k)*(1-t*decay)*e);
      return current.lerp(goal,k);
    },
  };
}

// Use the same studio clock as the eyelids and mouth. A respiratory
// cycle can span several strides. Evaluate its absolute phase on seek.
export function respiration(seconds:number,seed:number,motion:string,mix?:Vector4) {
  const time=Number.isFinite(seconds) ? seconds : 0;
  const rate=1.49+.116*Math.sin(seed);
  let inhale=0,stroke=0;
  for(let i=mix ? 0 : category(motion);i<4;i++) {
    const weight=mix ? mix.getComponent(i) : 1;
    if(!weight) continue;
    const effort=rates[i]!,t=time*(rate+1.08*effort)+.783*seed;
    // Shorter rise and longer release, including at full expansion.
    const depth=.5-.5*Math.cos(t+.258*(1-Math.cos(t)));
    inhale+=weight*depth;
    stroke+=weight*((depth-.5)*(1+.59*effort));
    if(!mix) break;
  }
  return {inhale,stroke};
}

const smooth=MathUtils.smoothstep;
const arc=(d:number,r:number)=>Math.exp(-d*d/(r*r));

// Three deformation directions per point. A lifting upper rib cage,
// lateral expansion over the lower ribs, and anterior abdominal travel.
// Match the bind-space shader below. The response dies away before the
// arm shaft, base of the neck, and pelvis.
function lobes(x:number,y:number,z:number,u:Vector3,l:Vector3,a:Vector3) {
  const weight=smooth(y,.963,1.062)*(1-smooth(y,1.356,1.448))*
    (1-smooth(Math.abs(x),.18,.248));
  const front=smooth(z,.009,.135),back=1-smooth(z,-.064,.012);
  const side=MathUtils.clamp(x/.163,-1,1);
  u.set(.51*side,.64*front,.92*front-.14*back).multiplyScalar(weight*arc(y-1.297,.087));
  l.set(.84*side,.21*front,.66*front-.19*back).multiplyScalar(weight*arc(y-1.18,.069));
  a.set(.37*side,-.16*front,front-.041*back).multiplyScalar(weight*arc(y-1.074,.077));
}

export function respirationField() {
  const value=new Vector3(),travel=new Vector3();
  const u=new Vector3(),l=new Vector3(),a=new Vector3();
  return {
    value,
    fit(p:Profile,g:BufferGeometry) {
      // Regional fractions and the shift away from the upper thorax
      // with age follow the trends in PMCID PMC7253877, Tables 2 and 3.
      // These quiet-breath excursions are illustrative, not predictions
      // of lung volume from a body preset.
      const upper=.419-.038*p.sex-.033*(p.age-1);
      const lower=.201+.015*p.sex-.012*(p.age-1);
      const [sx,sy,sz]=actorScale(p);
      const volume=(.00053+.000084*p.sex)*sy*sy*(1+.036*(p.frame-1)+.032*(p.build-1));
      const pos=g.getAttribute("position"),index=g.index!;
      // First variation of signed mesh volume. Collect each triangle's
      // area vector once, then integrate the three normal displacements
      // against that vector at every vertex. UV splits need no weld.
      const area=new Float64Array(3*pos.count);
      for(let t=0;t<index.count;t+=3) {
        const i=index.getX(t),j=index.getX(t+1),k=index.getX(t+2);
        if(pos.getY(i)<.88 || pos.getY(i)>1.53) continue;
        a.fromBufferAttribute(pos,i);
        u.fromBufferAttribute(pos,j).sub(a).cross(l.fromBufferAttribute(pos,k).sub(a));
        for(let c=t;c<t+3;c++) {
          const id=3*index.getX(c);
          area[id]=area[id]!+u.x;
          area[id+1]=area[id+1]!+u.y;
          area[id+2]=area[id+2]!+u.z;
        }
      }
      const normal=new Vector3(),sum=new Vector3();
      for(let i=0;i<pos.count;i++) {
        const h=pos.getY(i);
        if(h<.963 || h>1.448) continue;
        lobes(pos.getX(i),h,pos.getZ(i),u,l,a);
        normal.fromArray(area,3*i);
        sum.x+=normal.dot(u);
        sum.y+=normal.dot(l);
        sum.z+=normal.dot(a);
      }
      sum.multiplyScalar(sx*sy*sz/6);
      travel.set(upper,lower,1-upper-lower).multiplyScalar(volume);
      travel.divide(sum.max(normal.setScalar(.01))).min(normal.setScalar(.008));
    },
    move(stroke:number) {
      value.copy(travel).multiplyScalar(Number.isFinite(stroke) ? MathUtils.clamp(stroke,-.8,.8) : 0);
    },
    sample(position:Vector3,out:Vector3) {
      lobes(position.x,position.y,position.z,u,l,a);
      return out.copy(u).multiplyScalar(value.x).addScaledVector(l,value.y).addScaledVector(a,value.z);
    },
  };
}

export const respirationGLSL=`
  uniform vec3 ribTravel;
  vec3 ribShift(vec3 p) {
    if(p.y<.963 || p.y>1.448 || abs(p.x)>.248) return vec3(0.);
    float weight=smoothstep(.963,1.062,p.y)*(1.-smoothstep(1.356,1.448,p.y))*
      (1.-smoothstep(.18,.248,abs(p.x)));
    float front=smoothstep(.009,.135,p.z),back=1.-smoothstep(-.064,.012,p.z);
    float side=clamp(p.x/.163,-1.,1.);
    vec3 t=(p.y-vec3(1.297,1.18,1.074))/vec3(.087,.069,.077);
    vec3 shift=weight*exp(-t*t)*ribTravel;
    return shift.x*vec3(.51*side,.64*front,.92*front-.14*back)
      +shift.y*vec3(.84*side,.21*front,.66*front-.19*back)
      +shift.z*vec3(.37*side,-.16*front,front-.041*back);
  }
`;
