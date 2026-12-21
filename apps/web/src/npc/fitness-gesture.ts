import { Euler, MathUtils, Quaternion, type Object3D } from "three";

export const headMovements=["Follow body","Quick turn","Look down","Side tilt","Nod"];

// On a long cycle the head settles between movements. The finite
// holds leave time for the hair to follow through after a stop.
function rise(t:number,a:number,b:number) {
  const x=MathUtils.clamp((t-a)/(b-a),0,1);
  return x*x*x*(10+x*(6*x-15));
}

// A captured sprint can last under 700 ms. On a short cycle the
// reversals use the full interval, keeping the angular range without
// compressing both holds and a 105 degree turn into a fraction of it.
// Evaluate the closed curves at the requested phase, including on seeks.
export function headAngles(key:number,phase:number,duration=0) {
  const t=phase-Math.floor(phase);
  const blend=duration>0 ? 1-MathUtils.smoothstep(duration,.88,2.08) : 0;
  const wave=blend ? Math.sin(t*2*Math.PI) : 0;
  const hold=(a:number,b:number,c:number,d:number)=>rise(t,a,b)-rise(t,c,d);
  switch(key) {
    case 1:{
      const held=hold(.085,.236,.39,.585)-.84*hold(.39,.585,.696,.91);
      const turn=MathUtils.lerp(held,wave*(.92+.08*wave),blend);
      return {yaw:1.00*turn,pitch:.073*turn*turn,roll:-.054*turn};
    }
    case 2:{
      const dip=MathUtils.lerp(hold(.058,.34,.636,.925),.5-.5*Math.cos(t*2*Math.PI),blend);
      return {yaw:-.072*dip,pitch:.695*dip,roll:.018*dip};
    }
    case 3:{
      const tilt=MathUtils.lerp(hold(.05,.26,.39,.63)-hold(.39,.63,.702,.945),wave,blend);
      return {yaw:.082*tilt,pitch:.033*tilt*tilt,roll:.405*tilt};
    }
    case 4:{
      const held=hold(.084,.235,.252,.405)+.69*hold(.425,.583,.59,.785);
      // A cubed sine pulse meets the rest with zero velocity and
      // acceleration. Keep the second nod smaller and slightly quicker.
      const pulse=t<.43 ? Math.sin(Math.PI*t/.43)**3 :
        t<.84 ? .69*Math.sin(Math.PI*(t-.43)/.41)**3 : 0;
      const nod=MathUtils.lerp(held,pulse,blend);
      return {yaw:.049*nod,pitch:.35*nod,roll:.018*nod};
    }
    default:return {yaw:0,pitch:0,roll:0};
  }
}

// Compose in the rest axes of each joint after motion capture retargeting.
// Applying the same correction to the sampled and visible skeleton avoids
// simulating a head turn on top of a stationary set of hair roots.
export function headGesture(model:Object3D) {
  const rot=new Quaternion(),angles=new Euler();
  const joint=(name:string)=>{
    const bone=model.getObjectByName(name);
    if(!bone) throw Error("Missing joint "+name);
    const bind=bone.getWorldQuaternion(new Quaternion());
    const inv=bind.clone().invert();
    return (pitch:number,yaw:number,roll:number)=>{
      rot.setFromEuler(angles.set(pitch,yaw,roll,"YXZ"));
      bone.quaternion.multiply(rot.premultiply(inv).multiply(bind)).normalize();
      bone.updateWorldMatrix(true,true);
    };
  };
  const neck=joint("Neck"),head=joint("Head");
  return headMovements.map((_,key)=>({
    key,
    apply(phase:number,duration?:number) {
      if(!key) return;
      const {pitch,yaw,roll}=headAngles(key,phase,duration);
      neck(.54*pitch,.48*yaw,.68*roll);
      head(.46*pitch,.52*yaw,.32*roll);
    },
  }));
}
