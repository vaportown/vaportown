import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { hinge } from "./fitness-capture";
import type { MouthState } from "./fitness-kinetic-mouth";

export const gripRadius=.0095;
export const partyAction=(id:number)=>id===6 || id===7 || id===8;

// Fan motion is deterministic under seek. Add a small delayed oscillation
// to the free edge as the hand reverses. The hinge itself stays fixed.
export function fanSpread(setting:number,phase:number) {
  const t=phase-Math.floor(phase),a=t*Math.PI*2;
  if(setting===3)return 0;
  if(setting===2)return 1;
  if(setting===1)return MathUtils.smootherstep(t,.065,.39)-MathUtils.smootherstep(t,.654,.944);
  return .863+.092*Math.sin(2*a-.45)+.039*Math.sin(4*a-.81);
}

// The stick, wand, and fan use the same grasp. Express each wrist path
// in the moving chest frame, with room for a wider arm or a fitted coat.
// The shoulder and elbow stay on their two-link reach circle. Rotate
// the handle with the palm, sharing the sweep between wrist and elbow.
export function partyPose(s:MouthState,phase:number,seconds:number,bulk:number,torso:Matrix4,
  origin:Vector3,upper:number,lower:number,axis:Quaternion) {
  const t=s.phase=phase-Math.floor(phase),a=t*Math.PI*2;
  const fan=s.kind===8,wand=s.kind===7,side=s.side?-1:1;
  s.grip=1;
  const amplitude=.58+.42*MathUtils.smoothstep(seconds,1.8,3.1);
  const wave=Math.cos(a-.41)*amplitude;
  const lift=.5-.5*Math.cos(2*a+.114)*amplitude;
  s.reach=lift;
  const wrist=new Vector3(),pole=new Vector3(),up=new Vector3();
  if(fan) {
    const beat=Math.sin(2*a+.16)*amplitude;
    wrist.set(side*(.226+.044*bulk+.042*wave),1.195+.105*lift+.016*wave,.253+.048*bulk+.034*beat);
    pole.set(side*(.139+.049*bulk),-.194,-.152);
    up.set(side*(.168+.331*wave),1,.061+.302*Math.sin(2*a-.74)*amplitude);
  } else {
    const swing=Math.sin(a+.54)*amplitude;
    wrist.set(side*(.278+.058*bulk+.108*swing),1.226+.187*lift+.082*wave+(wand?.067:.012),
      .221+.044*bulk+.042*Math.cos(2*a+.84));
    pole.set(side*(.221+.05*bulk),-.129,-.186);
    up.set(side*(.178+.647*Math.sin(a+.22)*amplitude),1,-.149+.224*Math.sin(2*a-.35));
  }
  wrist.applyMatrix4(torso);
  // A sweep near the ear can fold the forearm into the upper arm.
  // Reserve an included angle at the elbow, easing through the last
  // 30 mm so the hand keeps a continuous velocity at both limits.
  const near=Math.sqrt(upper**2+lower**2+2*upper*lower*Math.cos(2.51));
  const gap=wrist.distanceTo(origin)-near;
  const ease=.03;
  if(gap<ease) {
    const length=near+Math.max(0,gap+ease)**2/(4*ease);
    wrist.sub(origin).setLength(length).add(origin);
  }
  const elbow=hinge(origin,wrist,pole.transformDirection(torso),upper,lower);
  // Absolute heading is unstable when a fast arm sweep becomes nearly
  // vertical. Start with the intended direction of the face of the fan,
  // then return toward the forearm before running out of wrist flexion.
  const tangent=wrist.clone().sub(elbow).normalize();
  up.transformDirection(torso);
  const forward=new Vector3(-side*(fan?.18:.27),0,1).transformDirection(torso).projectOnPlane(up).normalize();
  const theta=tangent.angleTo(forward);
  const limit=fan?.52:.61;
  if(theta>limit) {
    const turn=limit+.13*Math.tanh((theta-limit)/.13);
    const toward=new Quaternion().setFromUnitVectors(forward,tangent);
    forward.applyQuaternion(new Quaternion().slerp(toward,1-turn/theta));
  }
  up.projectOnPlane(forward).normalize();
  const right=new Vector3().crossVectors(up,forward);
  const turn=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right,up,forward))
    .multiply(axis.clone().invert());
  return {wrist,bend:elbow,turn};
}
