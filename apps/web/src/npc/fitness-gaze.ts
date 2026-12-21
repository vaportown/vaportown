import { MathUtils, Matrix4, Vector3, type SkinnedMesh } from "three";
import { headAngles } from "./fitness-gesture";
import { eyePose } from "./fitness-motion";

// Fit each visual axis to a common target in the skull frame. A nearby
// lens induces larger vergence. A lens seen far outside the socket limits
// releases the fixation so looking behind the actor cannot invert an eye.
export function eyeDirection(out:Vector3,target:Vector3,centre:Vector3,side:number,blink:number) {
  out.subVectors(target,centre);
  const distance=out.length();
  if(distance<1e-5) return out.set(0,0,1);
  out.multiplyScalar(1/distance);
  const visible=MathUtils.smoothstep(out.z,-.53,.26);
  const yaw=MathUtils.lerp(-.019*side,MathUtils.clamp(Math.atan2(out.x,Math.max(.07,out.z)),-.411,.411),visible);
  const pitch=visible*MathUtils.clamp(Math.asin(MathUtils.clamp(out.y,-1,1)),-.27,.232)
    -.075*MathUtils.smoothstep(blink,.42,1);
  return out.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
}

// The eye moves first during a voluntary gaze shift. Estimate the
// required lead in the next 92 ms of the same continuous head gesture
// instead of integrating deltas between displayed frames.
export function eyeTrack(skin:SkinnedMesh) {
  const skull=skin.skeleton.bones.findIndex(b=>b.name==="Head");
  const joint=skin.skeleton.bones[skull]!,inverse=skin.skeleton.boneInverses[skull]!;
  const world=new Matrix4(),ray=new Vector3();
  return (seconds:number,gaze:number,seed:number,phase:number,gesture:number,duration:number,cameraPitch:number)=>{
    const pose=eyePose(seconds,gaze,seed);
    if(gaze===4) {
      world.multiplyMatrices(joint.matrixWorld,inverse).invert();
      ray.set(0,Math.sin(cameraPitch),Math.cos(cameraPitch)).transformDirection(world);
      // Let go of the fixation when the lens has passed behind the head.
      const visible=MathUtils.smoothstep(ray.z,-.53,.26);
      const azimuth=Math.atan2(ray.x,Math.max(.07,ray.z));
      pose.horizontal=visible*MathUtils.clamp(azimuth/.82,-.49,.49);
      pose.vertical=visible*MathUtils.clamp(Math.asin(MathUtils.clamp(ray.y,-1,1))-.019,-.27,.232);
    } else if(gaze===5 || gaze===6) {
      pose.horizontal=0;
      pose.vertical=gaze===5 ? -.255 : .204;
    } else if(!gaze && gesture) {
      const at=headAngles(gesture,phase,duration);
      const to=headAngles(gesture,phase+Math.min(.079,.092/Math.max(.5,duration)),duration);
      pose.horizontal=MathUtils.clamp(.35*pose.horizontal+.54*(to.yaw-at.yaw)+.16*to.yaw,-.49,.49);
      pose.vertical=MathUtils.clamp(.5*pose.vertical-.63*(to.pitch-at.pitch)-.18*to.pitch,-.255,.19);
    }
    return pose;
  };
}
