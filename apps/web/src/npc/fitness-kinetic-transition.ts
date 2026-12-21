import { breathBridge } from "./fitness-kinetic-breath";
import { softFloor, softLimit } from "./fitness-kinetic-load";
import { hinge } from "./fitness-capture";
import { MathUtils, Matrix4, Quaternion, Vector3, type Vector4, type Bone, type Object3D, type SkinnedMesh } from "three";
import { running, walking } from "./fitness-motion";
import type { RigPath } from "./fitness-inertia";

// Locomotion and upright exercises share support, as do the two
// kneeling poses and the two tabletop poses. Jumps and box contacts
// stay on their authored paths, including takeoff and the grip.
const support=(motion:string)=>{
  if(["heels","hero"].includes(motion)) return 2;
  if(["table","cat"].includes(motion)) return 3;
  return ["jump","carry","pickup","hoist"].includes(motion) ? 0 : 1;
};
// Walk recordings span two strides, run recordings one.
const strides=(motion:string)=>walking(motion) ? 2 : running(motion) ? 1 : 0;
const wrap=(t:number)=>t-Math.floor(t);
const boneWeight=(name:string)=>name.endsWith("Foot") ? 2.7 : name.endsWith("Leg") ? 1.2 :
  name==="Hips" || name==="Head" ? 1 : name.endsWith("Hand") ? .45 : name.endsWith("ForeArm") ? .36 : 0;
type Take={rig:RigPath;motion:string;phase:number;seconds:number};
type Joint={bone:Bone;rest:Matrix4;origin:Vector3;local:Quaternion;start:Quaternion;world:Quaternion;position:Vector3;weight:number};

export const strideEase=.083;
export const stopEase=.046;
export const settleTime=.36;

export type TransitionTissue={
  breath?:Vector4;
  timing?:{length:number;pace:number;stopped:boolean};
  from:Vector3[];amount:number;age:number;phase:number;start:number;path:RigPath|undefined;duration:number;
};

// A switch is a transient state of the player. No blend or matching is
// applied when evaluating a pose directly, including after a seek.
export function motionSwitch(model:Object3D,skin:SkinnedMesh,
  fit:{readonly footing?:{rise?:number}|undefined;solePoints():readonly Vector3[];displacements:Vector3[]}) {
  const {bones,boneInverses}=skin.skeleton;
  let last:Take|undefined;
  let clock=0;
  let pending:{old:Take;next:string;again:boolean}|undefined;
  let move:ReturnType<typeof bridge>|undefined;
  let joints:Joint[]=[];
  let clockAnchor=0;
  let fromFrame:readonly [number,number]|undefined;
  let lastSpan=0,lastBase=0,latest=0;
  const latestPosition=new Vector3(),pastPosition=new Vector3();
  const latestPose:Quaternion[]=[],pastPose:Quaternion[]=[];
  let history=0;
  function snapshot(now:number) {
    if(now>latest) {
      history=now-latest;
      pastPosition.copy(latestPosition);
      for(let i=0;i<latestPose.length;i++) pastPose[i]!.copy(latestPose[i]!);
    }
    latest=now;
    latestPosition.copy(model.position);
    for(let i=0;i<joints.length;i++) latestPose[i]!.copy(joints[i]!.bone.quaternion);
  }
  const prev=new Vector3(),tmp=new Vector3(),velocity=new Vector3(),q=new Quaternion();
  const breathing=breathBridge();
  const tissue:TransitionTissue={from:[],amount:0,age:0,phase:0,start:0,path:undefined,duration:0};
  function prepare() {
    if(joints.length) return;
    joints=bones.map((bone,i)=>{
      const rest=boneInverses[i]!.clone().invert();
      return {bone,rest,origin:new Vector3().setFromMatrixPosition(rest),weight:boneWeight(bone.name),
        start:new Quaternion(),local:new Quaternion(),world:new Quaternion(),position:new Vector3()};
    });
  }
  function switchTo(motion:string) {
    const old=last;
    if(!old || old.motion===motion || !support(motion) || support(old.motion)!==support(motion)) {
      cancel();
      return;
    }
    prepare();
    if(!latestPose.length) {
      for(const {bone} of joints) {
        latestPose.push(bone.quaternion.clone());
        pastPose.push(bone.quaternion.clone());
      }
    }
    if(lastSpan) {fromFrame=[lastSpan,lastBase];clockAnchor=clock;}
    const parent=model.parent?.matrixWorld.clone().invert()??new Matrix4();
    for(const joint of joints) {
      joint.start.copy(joint.bone.quaternion);
      joint.position.setFromMatrixPosition(joint.bone.matrixWorld).applyMatrix4(parent);
    }
    prev.copy(model.position);
    tissue.from=fit.displacements.map(p=>p.clone());
    tissue.path=old.rig;
    tissue.duration=old.seconds;
    breathing.begin(old.motion,motion,!!move);
    pending={old,next:motion,again:!!move && tissue.amount<1};
    move=undefined;
  }
  // Match both position and velocity over a 75 ms prediction horizon.
  // A parabolic fit around the best sample avoids rounding to keyframes.
  function match(old:Take,target:Take) {
    const {frames,indices}=target.rig;
    const n=frames.length,m=old.rig.frames.length,f=Math.round(old.phase*m)%m;
    const scores=new Float64Array(n);
    for(const {bone,origin,weight,position} of joints) {
      if(!weight) continue;
      const id=indices.get(bone.name)!,prior=old.rig.indices.get(bone.name)!;
      const probe=(row:Matrix4[],key:number,out:Vector3)=>out.copy(origin).applyMatrix4(row[key]!);
      probe(old.rig.frames[(f+1)%m]!,prior,velocity)
        .sub(probe(old.rig.frames[(f+m-1)%m]!,prior,tmp)).multiplyScalar(m/(2*old.seconds));
      const derivative=new Vector3();
      for(let i=0;i<n;i++) {
        const d2=probe(frames[i]!,id,tmp).distanceToSquared(position);
        probe(frames[(i+1)%n]!,id,derivative)
          .sub(probe(frames[(i+n-1)%n]!,id,tmp)).multiplyScalar(n/(2*target.seconds));
        scores[i]=scores[i]!+weight*(d2+.0056*derivative.distanceToSquared(velocity));
      }
    }
    let index=0;
    for(let i=1;i<n;i++) if(scores[i]!<scores[index]!) index=i;
    const a=scores[(index+n-1)%n]!,b=scores[index]!,c=scores[(index+1)%n]!;
    return {phase:a+c>2*b+1e-7 ? wrap((index+.5*(a-c)/(a+c-2*b))/n):index/n,error:Math.sqrt(b/12)};
  }
  function bridge(old:Take,target:Take,seconds:number,again:boolean,error:number) {
    const {frames,indices}=old.rig;
    const n=frames.length;
    const legs=strides(target.motion),both=legs&&strides(old.motion);
    const length=MathUtils.clamp(.264+.71*error,.28,both ? .42 : .74);
    const root=joints.find(j=>j.bone.name==="Hips")!;
    const rotation=new Quaternion(),bind=new Quaternion();
    const start=prev.clone(),rootOffset=root.position.clone().sub(start);
    // On interruption the displayed pose may differ from either clip.
    // Extrapolate its measured velocity with a short exponential decay.
    const step=history,residual=again && step>1e-4 && step<.1;
    const pace=both ? legs/strides(old.motion)/target.seconds : 1/old.seconds;
    tissue.timing={length,pace,stopped:residual};
    const momentum=residual ? prev.clone().sub(pastPosition).divideScalar(step):new Vector3();
    const members=joints.flatMap((joint,i)=>{
      const id=indices.get(joint.bone.name);
      if(id===undefined && !/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(joint.bone.name)) return [];
      const parent=joints.find(j=>j.bone===joint.bone.parent);
      const reference=bind.setFromRotationMatrix(joint.rest).normalize().clone();
      const delta=new Quaternion(),incoming=new Quaternion();
      const speed=new Quaternion();
      if(residual) speed.copy(pastPose[i]!).invert().multiply(joint.start);
      return [{joint,id,parent,reference,delta,incoming,speed}];
    });
    const offset=new Vector3(),origin=new Vector3(),incomingPosition=new Vector3();
    // Reuse the outgoing sampled palette. Replaying the old fit would
    // rebuild stance, clearance, and flight on every transition frame.
    function sample(t:number) {
      const u=wrap(t)*n,f=Math.floor(u),a=frames[f]!,b=frames[(f+1)%n]!;
      for(const {joint,id,reference} of members) {
        if(id===undefined) continue;
        joint.world.setFromRotationMatrix(a[id]!).normalize()
          .slerp(q.setFromRotationMatrix(b[id]!).normalize(),u-f).multiply(reference);
        if(joint===root) {
          origin.copy(root.origin).applyMatrix4(a[id]!)
            .lerp(tmp.copy(root.origin).applyMatrix4(b[id]!),u-f).sub(rootOffset);
        }
      }
      for(const {joint,id,parent} of members) {
        if(id===undefined) joint.local.copy(joint.start);
        else {
          joint.local.copy(joint.world);
          if(parent) joint.local.premultiply(q.copy(parent.world).invert());
        }
      }
    }
    sample(old.phase);
    offset.subVectors(start,origin);
    for(const {joint,delta} of members) delta.copy(joint.start).multiply(q.copy(joint.local).invert());
    // Interpolating rotations alone shortens the distance from hip to
    // ankle. Preserve each sole trajectory and solve both legs using the
    // interpolated knee as the pole. Only lower the pelvis if necessary.
    const feet=["Left","Right"].map((side,i)=>{
      const bone=(part:string)=>joints.find(j=>j.bone.name===side+part)!.bone;
      const thigh=bone("UpLeg"),shin=bone("Leg"),foot=bone("Foot");
      const goal=new Vector3(),hip=new Vector3(),knee=new Vector3(),ankle=new Vector3(),pole=new Vector3();
      const attitude=new Quaternion(),upper=new Quaternion(),lower=new Quaternion();
      const x=new Vector3(),y=new Vector3(),parent=new Quaternion();
      const a=shin.position.length(),b=foot.position.length();
      const low=(s:readonly Vector3[])=>Math.min(s[2*i]!.y,s[2*i+1]!.y);
      let gap=0;
      const minFloor=support(old.motion)===1 ? -Math.max(.0015,fit.footing?.rise??0) : 0;
      const aim=(old:Vector3,next:Vector3,q:Quaternion,bone:Bone)=>{
        const turn=rotation.setFromUnitVectors(old.normalize(),next.normalize());
        q.premultiply(turn);
        bone.quaternion.copy(parent).invert().multiply(q);
        parent.copy(q);
      };
      return {
        cache(s:readonly Vector3[]) {goal.setFromMatrixPosition(foot.matrixWorld);gap=low(s);},
        mix(s:readonly Vector3[],k:number) {
          goal.lerp(tmp.setFromMatrixPosition(foot.matrixWorld),1-k);
          gap=MathUtils.lerp(residual ? softFloor(low(s),minFloor,.002) : low(s),gap,k);
        },
        limit(s:readonly Vector3[],k:number) {
          hip.setFromMatrixPosition(thigh.matrixWorld);
          knee.setFromMatrixPosition(shin.matrixWorld);
          ankle.setFromMatrixPosition(foot.matrixWorld);
          goal.y=ankle.y-low(s)+gap;
          const reach=a+b-.006*k*(1-k);
          return goal.y-hip.y+Math.sqrt(Math.max(0,reach*reach-(hip.x-goal.x)**2-(hip.z-goal.z)**2));
        },
        solve(dy:number) {
          hip.y+=dy;knee.y+=dy;ankle.y+=dy;
          const bend=hinge(hip,goal,pole.subVectors(knee,hip),a,b);
          parent.setFromRotationMatrix(thigh.parent!.matrixWorld).normalize();
          upper.setFromRotationMatrix(thigh.matrixWorld).normalize();
          lower.setFromRotationMatrix(shin.matrixWorld).normalize();
          attitude.setFromRotationMatrix(foot.matrixWorld).normalize();
          aim(x.subVectors(knee,hip),y.subVectors(bend,hip),upper,thigh);
          aim(x.subVectors(ankle,knee),y.subVectors(goal,bend),lower,shin);
          foot.quaternion.copy(parent).invert().multiply(attitude);
        },
      };
    });
    return (take:Take,now:number)=>{
      const age=now-seconds;
      if(take.rig!==target.rig || age<0 || age>=length+settleTime) return;
      tissue.breath=breathing.sample(age,length+settleTime);
      // The skeleton has reached the destination. Keep only the clock
      // for decaying tissue momentum. Contacts and hair use the new pose.
      if(age>=length) {
        tissue.age=age;
        tissue.amount=1;
        return tissue;
      }
      const blend=MathUtils.smootherstep(age,0,length);
      const duration=strideEase;
      const t=old.phase+pace*age+(1/old.seconds-pace)*duration*(1-Math.exp(-age/duration));
      if(!again) sample(t);
      const drag=stopEase*(1-Math.exp(-age/stopEase));
      const position=incomingPosition.copy(model.position);
      const align=support(target.motion)===1;
      if(align) {const s=fit.solePoints();for(const foot of feet) foot.cache(s);}
      for(const {joint,delta,incoming,speed} of members) {
        incoming.copy(joint.bone.quaternion);
        if(residual) joint.bone.quaternion.copy(joint.start).multiply(q.identity().slerp(speed,drag/step));
        else joint.bone.quaternion.copy(rotation.copy(delta).multiply(joint.local));
      }
      model.position.copy(origin).add(offset);
      if(residual) model.position.addScaledVector(momentum,drag);
      model.updateMatrixWorld(true);
      if(align) {const s=fit.solePoints();for(const foot of feet) foot.mix(s,blend);}
      for(const {joint,incoming} of members) joint.bone.quaternion.slerp(incoming,blend);
      model.position.lerp(position,blend);
      model.updateMatrixWorld(true);
      if(align && age>0) {
        const s=fit.solePoints();
        let dy=0;
        for(const foot of feet) dy=softLimit(dy,foot.limit(s,blend),.008*blend*(1-blend)+1.e-9);
        model.position.y+=dy;
        for(const foot of feet) foot.solve(dy);
        model.updateMatrixWorld(true);
      }
      tissue.amount=blend;
      tissue.age=age;
      tissue.phase=wrap(t);
      tissue.start=old.phase;
      return tissue;
    };
  }
  function cancel() {pending=undefined;move=undefined;fromFrame=undefined;tissue.path=undefined;}
  return {switchTo,cancel,
    frame(span:number,base:number,now:number) {
      const k=MathUtils.smootherstep(now-clockAnchor,0,.37);
      if(k>=1) fromFrame=undefined;
      lastSpan=fromFrame ? MathUtils.lerp(fromFrame[0],span,k) : span;
      lastBase=fromFrame ? MathUtils.lerp(fromFrame[1],base,k) : base;
      return {span:lastSpan,base:lastBase};
    },
    phase(take:Take,now:number,shared=false) {
      if(!pending) return take.phase;
      const {old,next,again}=pending;
      pending=undefined;
      if(next!==take.motion) return take.phase;
      const {phase,error}=match(old,take);
      const dt=MathUtils.clamp(now-clock,0,.055);
      move=bridge(old,take,now-dt,again,error);
      if(!again) {
        latest=now-dt;
        latestPosition.copy(prev);
        for(let i=0;i<joints.length;i++) latestPose[i]!.copy(joints[i]!.start);
        history=0;
      }
      return shared ? take.phase : wrap(phase+dt/take.seconds);
    },
    apply(take:Take,now:number) {
      last=take;clock=now;
      if(!move) return;
      const mix=move(take,now);
      if(!mix) {move=undefined;tissue.path=undefined;}
      else if(mix.amount<1) snapshot(now);
      return mix;
    },
  };
}
