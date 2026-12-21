import { Vector3 } from "three";
import { scalpCenter, tressRandom, type Surface } from "./fitness-follicles";
import { hatProfile } from "./fitness-headwear";
import type { Groom } from "./fitness-locks";
import type { Profile } from "./roster";

const {sin,cos,PI}=Math;
const tau=2*PI;

// The flower pins, ties, and coiled tresses share the same anchor,
// in millimetres from the scalp centre. The metal stays sit on the
// headband even when the wearer changes the ornament's proportions.
export function rollFrame(p:Profile,index:number) {
  const [w,h]=hatProfile(p),pair=p.headwear===31;
  const angle=pair ? (2*index-1)*1.223 : index*tau/8;
  const center=new Vector3((pair ? 93.3 : 60.8)*w*sin(angle),(pair ? 75.6 : 121.4)*h,
    (pair ? 26.1 : 69.3)*cos(angle));
  center.y+=(p.hatFit===1 ? -7 : p.hatFit===2 ? 9 : 0)+
    (p.hatFit===3 ? .144*center.x : 0)+(p.hatFit===4 ? .19*center.z : 0);
  const axis=pair ? new Vector3(.257*sin(angle),.098,1).normalize() :
    new Vector3(sin(angle),.251,cos(angle)).normalize();
  const left=new Vector3(axis.z,0,-axis.x).normalize();
  const up=new Vector3().crossVectors(axis,left);
  return {center,axis,left,up,angle,w,h};
}

// A coiled extension grows from a fitted point on the scalp, turns
// around a padded centre and tucks underneath. Use the same strand
// shader, dye, and pinned guide solver as the wearer's own hair.
export function mountedRolls(shape:Groom,surface:Surface,p:Profile) {
  const pair=p.headwear===31;
  if(!pair && p.headwear!==33) return;
  const random=tressRandom(75021+13*p.headwear+46*p.face);
  const quantity=[.23,.63,1][shape.quality]!;
  const count=Math.ceil((pair ? 194 : 72)*quantity),n=pair ? 2 : 8;
  const steps=shape.steps;
  const sample=(j:number)=>j/steps;
  for(let i=0;i<n;i++) {
    const {center,axis,left,up,angle,w,h}=rollFrame(p,i);
    center.multiplyScalar(.001).add(scalpCenter);
    for(let j=0;j<count;j++) {
      const phase=j*2.39996+.173*i;
      const grain=random(),drift=.46*(random()-.5);
      const start=surface(angle+.18*drift,pair ? .817+.049*drift : .389+.117*drift,.003);
      const radius=pair ? .0384+.011*grain : .0252+.004*grain;
      const width=pair ? 1.077 : .893,height=pair ? .978 : 1.49;
      const spin=.23+.052*(random()-.5);
      const rest=Array.from({length:steps+1},(_,k)=>{
        const t=sample(k),turn=PI*t;
        const a=phase+spin*t*tau+.137*sin(8*phase)*sin(turn);
        const r=radius*(sin(turn)**.62)*(.921+.091*cos(8*a-9*t)+.049*sin(11*a));
        const x=width*w*(r*cos(a)+drift*.003);
        const y=height*h*r*sin(a);
        const z=radius*(.798*cos(turn)+drift*.342*sin(turn));
        const q=center.clone().addScaledVector(left,x).addScaledVector(up,y).addScaledVector(axis,-z);
        const lift=Math.min(1,t/.178);
        return start.clone().lerp(q,lift*lift*(3-2*lift));
      });
      shape.locks.push({kind:"knot",rest,pin:Math.max(0,steps-2),
        radius:(pair ? .00343 : .00316)/Math.sqrt(quantity),dye:.826+.391*random(),
        grain,frizz:.00074+.000719*random(),wave:tau*random()});
    }
  }
}
