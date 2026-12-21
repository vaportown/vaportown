import { stanceAvailable, type StandingPose } from "./fitness-kinetic-stance";
import { liftPosture } from "./fitness-posture";
import type { bareContact } from "./fitness-contact";
import { fitGirdle } from "./fitness-scapula";
import { toteBounds } from "./fitness-crate";
import { heldPath, softFloor, softLimit } from "./fitness-kinetic-load";
import { conditioned, gaitAt, gaitWeights, stridePath } from "./fitness-gait";
import { running, walking } from "./fitness-motion";
import { handle } from "./fitness-hands";
import { MathUtils, Matrix4, Object3D, Quaternion, Vector3 } from "three";

// The offline fitter supplies world rotations relative to the MPFB bind
// pose. Ankle and pole targets stay in metres, so edits to leg proportions
// can change the knee path without moving a planted foot.
export const recordings={
  walk:"Walk",run:"Run",jump:"Jump and land",idle:"Stand",scan:"Look around",
  talk:"Conversation",carry:"Carry a box",pickup:"Lower and lift",hoist:"Overhead lift",
  brisk:"Brisk walk",sprint:"Run with low arms",backwards:"Walk backwards",
  explain:"Explain",shrug:"Shrug",listen:"Listen",lean:"Lean in",
};

const stride=90;
const rotationStarts=[3,7,11,15,19,23,27,31,35,39,43,47,57,61,65,69,73,77];
export type Recording={frames:Float32Array,count:number,seconds:number,distance:number;smooth?:boolean};
export type FootPlacement=((clip:Recording,phase:number,channels:Float32Array)=>void) & {stance?:StandingPose;skirt?:boolean;clearance?:number;opening?:number;liftSpace?:number;rise?:number;breadth?:number;kneel?:number};
export type Captures=ReadonlyMap<string,Recording>;

// A cached twelve-track bank must also drive newly selected poses
// during an update. Accept only a complete old bank. Partial updates
// and malformed frames still go through strict decoding.
const fallback=new Map([
  ["explain","talk"],["shrug","talk"],["listen","idle"],["lean","talk"],
]);

export function decodeCaptures(json:unknown):Captures {
  if(!json || typeof json!=="object") throw Error("Missing movement data");
  const output=new Map<string,Recording>();
  const names=Object.keys(recordings);
  const previous=Object.keys(json).length===names.length-fallback.size &&
    names.every(key=>Object.hasOwn(json,key)!==fallback.has(key));
  for(const name of names) {
    const source=previous && fallback.get(name);
    if(source) {
      output.set(name,output.get(source)!);
      continue;
    }
    const clip=(json as Record<string,{frames:unknown;rate:number;distance:number}>)[name];
    if(!clip || ![30,60,120].includes(clip.rate) || !Number.isSafeInteger(clip.distance) || Math.abs(clip.distance)>100000 ||
      !Array.isArray(clip.frames) || clip.frames.length<.6*clip.rate || clip.frames.length>6*clip.rate)
      throw Error("Invalid movement timing");
    const count=clip.frames.length;
    const frames=new Float32Array(stride*count);
    for(let i=0;i<count;i++) {
      const frame:unknown=clip.frames[i];
      if(!Array.isArray(frame) || frame.length!==stride ||
        !frame.every(x=>Number.isSafeInteger(x) && Math.abs(x)<32767)) throw Error("Invalid movement frame");
      const k=i*stride;
      for(let j=0;j<stride;j++) frames[k+j]=frame[j]/10000;
      for(const start of rotationStarts) {
        const q=new Quaternion().fromArray(frames,k+start);
        if(Math.abs(q.lengthSq()-1)>.0005) throw Error("Invalid joint rotation");
        q.normalize().toArray(frames,k+start);
      }
    }
    output.set(name,{frames,count,seconds:count/clip.rate,distance:clip.distance/10000,smooth:fallback.has(name)});
  }
  return output;
}

export async function loadCaptures() {
  const response=await fetch("/npc/motion.bin",{cache:"no-cache"});
  if(!response.ok || !response.body) throw Error("Movement data unavailable");
  return decodeCaptures(await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json());
}

// Pass through sparse key poses. At 120 Hz the smaller time step magnifies
// quantization noise in second differences, so smooth those clips with
// the same continuous-acceleration spline used for soles and body drift.
function keyWeights(u:number):[number,number,number,number] {
  const a=-.5*u*(1-u)*(1-u),c=.5*u+u*u*(2-1.5*u),d=.5*u*u*(u-1);
  return [a,1-a-c-d,c,d];
}

// Interpolate all channels at a common time, even after a seek. Cubic
// interpolation keeps velocity continuous at keyframes. Pick quaternion
// signs relative to the centre sample before blending across the wrap.
export function sampleCapture(clip:Recording,phase:number,out:Float32Array) {
  if(!Number.isFinite(phase) || out.length!==stride) throw RangeError("Invalid movement sample");
  const {count,frames}=clip;
  const frame=(phase-Math.floor(phase))*count;
  const i=Math.floor(frame),u=frame-i;
  const b=i%count*stride,c=(i+1)%count*stride;
  const a=(i+count-1)%count*stride,d=(i+2)%count*stride;
  const [wa,wb,wc,wd]=clip.smooth || count>100*clip.seconds ? gaitWeights(u) : keyWeights(u);
  const sign=(offset:number,j:number)=>{
    let dot=0;
    for(let k=0;k<4;k++) dot+=frames[offset+j+k]!*frames[b+j+k]!;
    return dot<0 ? -1 : 1;
  };
  let cursor=0;
  for(let j=0;j<stride;) {
    const rotation=j===rotationStarts[cursor];
    const x=rotation ? wa*sign(a,j):wa, y=rotation ? wc*sign(c,j):wc,z=rotation ? wd*sign(d,j):wd;
    const n=rotation?4:3;
    for(let k=j;k<j+n;k++)
      out[k]=x*frames[a+k]!+wb*frames[b+k]!+y*frames[c+k]!+z*frames[d+k]!;
    if(rotation) {
      const length=Math.hypot(out[j]!,out[j+1]!,out[j+2]!,out[j+3]!);
      for(let k=j;k<j+4;k++) out[k]=out[k]!/length;
      cursor++;
    }
    j+=n;
  }
  return out;
}

const sides=[["Left",1],["Right",-1]] as const;
const trunk=["Hips","Spine","Spine1","Spine2","Neck","Head"];
const v=()=>new Vector3();
const sub=(a:Vector3,b:Vector3)=>v().subVectors(a,b);
const swing=(a:Vector3,b:Vector3)=>new Quaternion().setFromUnitVectors(a.normalize(),b.normalize());
function basis(axis:Vector3,tangent:Vector3) {
  axis.normalize();
  tangent.projectOnPlane(axis).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(v().crossVectors(tangent,axis),tangent,axis));
}

// The pole gives the bend plane. Solve on the circle where the two
// segment spheres meet, including the near-straight limit.
export function hinge(origin:Vector3,end:Vector3,pole:Vector3,a:number,b:number) {
  const along=sub(end,origin);
  const distance=MathUtils.clamp(along.length(),Math.abs(a-b)+1e-6,a+b);
  along.normalize();
  pole.projectOnPlane(along);
  if(pole.lengthSq()<1e-8) pole.set(0,Math.abs(along.z)>.9?1:0,1).projectOnPlane(along);
  const u=(a*a-b*b+distance*distance)/(2*distance);
  return origin.clone().addScaledVector(along,u)
    .addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,a*a-u*u)));
}

// The source lift puts the arms between widely separated knees. A
// continuous skirt cannot pass between them. Trade part of the deep
// knee bend for a hip hinge. Keep both sole targets and use the usual
// two-arm reach solve to fit one load to the new shoulder positions.
function hingeLift(channels:Float32Array) {
  const y=channels[1]!, s=MathUtils.smoothstep(.911-y,0,.42);
  if(y>=.955) return;
  // Ease into the shallower squat without a plateau or a reversal
  // in pelvis travel. The slope approaches 1/3 at full depth.
  const depth=Math.max(0,.94-y);
  channels[1]=y+.663*(depth+.067*Math.expm1(-depth/.067));
  channels[2]=MathUtils.lerp(channels[2]!,-.123,s*.74);
  const q=new Quaternion(),up=new Vector3(),x=new Vector3(1,0,0);
  const pitch=(index:number,target:number,fraction:number)=>{
    q.fromArray(channels,index);
    up.set(0,1,0).applyQuaternion(q);
    const radians=MathUtils.degToRad(target)-Math.atan2(up.z,up.y);
    q.premultiply(new Quaternion().setFromAxisAngle(x,radians*fraction)).normalize().toArray(channels,index);
  };
  const limit=MathUtils.smoothstep(.955-y,0,.182);
  pitch(3,5,limit*.94);
  pitch(7,38,limit*.86);
  pitch(11,69,s*.78);
  pitch(15,78,s*.91);
  pitch(19,65,s*.82);
  pitch(23,61,s*.69);
  for(let i=0;i<2;i++) {
    const j=54+30*i;
    const f=MathUtils.smoothstep(.92-y,0,.21);
    channels[j]=MathUtils.lerp(channels[j]!,i===0 ? .085 : -.085,f);
    channels[j+1]=MathUtils.lerp(channels[j+1]!,0,f);
    channels[j+2]=MathUtils.lerp(channels[j+2]!,1,f);
  }
}

// Match a wider, outward-facing stance to the space needed between
// the knees (Lorenzetti et al. 2018, PMID 30026952). The rig uses its
// own distances. A single placement holds throughout the lift, with the
// same rotation about gravity for the toe and ankle after sole fitting.
function plantLift(channels:Float32Array,amount:number,space:number) {
  const extra=(1-amount)*space;
  const width=.061+.028*amount+.026*space+.028*extra;
  const turn=.236+.017*amount+.128*space+.054*extra;
  const up=new Vector3(0,1,0),q=new Quaternion(),yaw=new Quaternion();
  for(const side of [1,-1]) {
    const j=side===1 ? 51 : 81;
    channels[j]=channels[j]!+side*width;
    channels[j+2]=channels[j+2]!-.006;
    yaw.setFromAxisAngle(up,side*turn);
    for(const k of [j-8,j-4]) q.fromArray(channels,k).premultiply(yaw).toArray(channels,k);
  }
}

// Soft contact at the front of a deep reach can limit hip flexion
// (PMID 23183157). Shift the pelvis toward the midfoot and extend the
// lumbar chain before solving the two legs and both grips. The amounts
// tune the motion on this rig. The fitted sole targets stay fixed.
function makeRoom(channels:Float32Array,amount:number,rise:number) {
  const depth=amount*MathUtils.smootherstep(.76-channels[1]!,0,.29);
  if(!depth) return 0;
  const q=new Quaternion(),turn=new Quaternion(),axis=new Vector3(1,0,0);
  // Raise the hips without sacrificing hand reach. Let the rib
  // cage lean forward while the lumbar spine stays more upright.
  // These are world-space adjustments to each captured rotation.
  for(const [i,pitch] of [-2.666,-4.326,-1.412,3.226,5.02,1.275].entries()) {
    const angle=depth*MathUtils.degToRad(pitch);
    q.fromArray(channels,3+4*i).premultiply(turn.setFromAxisAngle(axis,angle)).normalize().toArray(channels,3+4*i);
  }
  // Guide the knee poles outward to make space for both forearms.
  // The elbows pass between the knees with the same depth parameter.
  channels[54]=channels[54]!+.018*depth;
  channels[84]=channels[84]!-.018*depth;
  // A smaller lateral shift keeps the weighted stance centred on
  // both soles as the arms reach between the knees.
  channels[0]=channels[0]!*(1-.54*depth);
  channels[1]=channels[1]!+(.046-.77*rise)*depth;
  channels[2]=channels[2]!+.113*depth;
  return depth;
}

// During the recorded pickup, the right arm reaches lower than the
// left, putting it across the path of the advancing right knee. Share
// the extra room between the stance, knees, and shoulder girdle. The
// cloth and soft tissue follow the new pose through both IK solves.
function clearLift(channels:Float32Array,space:number,femur:number) {
  // On this rig a shorter femur leaves a longer tibia, bringing the
  // upper thigh closer to the reaching arm at full hip flexion.
  const compact=MathUtils.clamp((.441-femur)/.044,0,1);
  const depth=MathUtils.smootherstep(.866-channels[1]!,0,.309);
  const gap=depth*space;
  channels[54]=channels[54]!+.014*depth+(.19+.10*compact)*gap;
  channels[84]=channels[84]!-.060*depth-(.34+.11*compact)*gap;
  if(!gap) return;
  // Bring each socket over its handle before flexing the elbow.
  const q=new Quaternion(),yaw=new Quaternion(),up=new Vector3(0,1,0);
  q.fromArray(channels,27).premultiply(yaw.setFromAxisAngle(up,-.205*gap)).toArray(channels,27);
  q.fromArray(channels,57).premultiply(yaw.setFromAxisAngle(up,.405*gap)).toArray(channels,57);
}

// A high recovery kick can catch the heel inside a continuous skirt.
// Fold less at the knee in swing while retaining the sole in stance.
function lowRecovery(channels:Float32Array) {
  for(const i of [51,81]) {
    const y=channels[i+1]!,z=channels[i+2]!;
    const free=MathUtils.smoothstep(y,.186,.454);
    const lift=Math.max(0,y-.204);
    channels[i+1]=y-lift+.086*Math.tanh(lift/.086);
    channels[i+2]=z*(1-free*(.169+.267*(1-MathUtils.smoothstep(z,-.22,.09))));
  }
}

export function fitCapture(root:Object3D,positions:Map<string,Vector3>,
  orient:(name:string,q:Quaternion)=>void,point:(name:string)=>Vector3,prop?:Object3D,
  support?:ReturnType<typeof bareContact>) {
  const channels=new Float32Array(stride);
  const rotation=(k:number)=>new Quaternion().fromArray(channels,k).normalize();
  const vector=(k:number)=>v().fromArray(channels,k);
  const rest=(name:string)=>positions.get(name)!;
  const delta=(from:string,to:string)=>sub(rest(to),rest(from));
  const limbs=sides.map(([s,sign],index)=>{
    const hip=s+"UpLeg",knee=s+"Leg",foot=s+"Foot",toes=s+"ToeBase";
    const shoulder=s+"Shoulder",arm=s+"Arm",elbow=s+"ForeArm",hand=s+"Hand";
    const handBasis=basis(delta(hand,hand+"Middle1"),delta(hand+"Pinky1",hand+"Index1")).invert();
    const start=27+30*index;
    const anchor=v(),ankle=v(),axis=v(),lateral=v(),forward=v();
    const thigh=v(),shin=v();
    const clavicle=delta(shoulder,arm).normalize();
    const humerus=delta(arm,elbow),forearm=delta(elbow,hand);
    const span=()=>thigh.length()+shin.length()-.0012;
    const crease=humerus.clone().cross(forearm).normalize();
    const upperBasis=basis(humerus.clone(),crease.clone()).invert();
    const lowerBasis=basis(forearm.clone(),crease).invert();
    return {
      ceiling(hips:Quaternion,position:Vector3) {
        anchor.copy(delta("Hips",hip)).applyQuaternion(hips).add(position);
        ankle.fromArray(channels,start+24);
        thigh.copy(delta(hip,knee));
        shin.copy(delta(knee,foot));
        const reach=span();
        const radiusSq=reach*reach-(anchor.x-ankle.x)**2-(anchor.z-ankle.z)**2;
        return ankle.y+Math.sqrt(Math.max(0,radiusSq))-(anchor.y-position.y);
      },
      gap() {
        const sole=support?.soles[index];
        return sole ? channels[start+25]!+sole.project(rotation(start+16),rotation(start+20)) : 0;
      },
      support(position:Vector3,gap:number) {
        return {center:position.clone().sub(anchor).add(ankle),ankle:ankle.clone(),
          reach:span(),gap};
      },
      pose(dy:number,thorax:Quaternion,factor:number,overhead:boolean,run:boolean,standing?:StandingPose) {
        anchor.y+=dy;
        const pole=vector(start+27);
        if(run) {
          // Keep the recorded flexion, adjusting the frontal bend in
          // the plane transverse to the fitted hip-to-ankle link.
          axis.copy(ankle).sub(anchor).normalize();
          lateral.set(sign,0,0).projectOnPlane(axis).normalize();
          forward.crossVectors(axis,lateral).multiplyScalar(sign);
          pole.projectOnPlane(axis).normalize();
          // The heel folds close to the pelvis at pass-through. The
          // short hip-to-ankle baseline exaggerates marker noise there.
          // Let the free knee recover in a narrower forward arc.
          const release=MathUtils.smoothstep(ankle.y,.118,.468);
          const raw=Math.tanh(1.8*pole.dot(lateral));
          const spread=MathUtils.lerp(.011+.112*raw,.088+.042*raw,release);
          pole.copy(forward).addScaledVector(lateral,spread);
        }
        const bend=hinge(anchor,ankle,pole,thigh.length(),shin.length());
        const turn=standing?.id ? standing.legs[index]!.knee : undefined;
        if(turn) {
          // Carry the patella and shin around with the foot. Two
          // independent shortest swings would leave the kneecap
          // facing the camera in a three-quarter view.
          orient(hip,swing(thigh.applyQuaternion(turn),sub(bend,anchor)).multiply(turn));
          orient(knee,swing(shin.applyQuaternion(turn),sub(ankle,bend)).multiply(turn));
        } else {
          orient(hip,swing(thigh,sub(bend,anchor)));
          orient(knee,swing(shin,sub(ankle,bend)));
        }
        orient(foot,rotation(start+16));
        orient(toes,rotation(start+20));
        const upper=rotation(start+4);
        const lift=overhead ? humerus.clone().normalize().applyQuaternion(upper) : undefined;
        orient(shoulder,fitGirdle(clavicle,rotation(start),thorax,factor,lift));
        orient(arm,upper);
        orient(elbow,rotation(start+8));
        orient(hand,rotation(start+12));
        if(standing?.waist && standing.support===sign) {
          // Seat the palm on the moving side of the waist. Target the
          // middle knuckle rather than the wrist bone, keeping room for
          // the rounded pads and the ends of the relaxed fingers.
          const lumbar=rotation(7);
          const outward=new Vector3(sign*.846,0,.533).normalize().applyQuaternion(lumbar);
          const fingers=new Vector3(-sign*.418,-.61,.663).normalize().applyQuaternion(lumbar);
          const wrist=standing.waist.clone().sub(rest("Spine")).applyQuaternion(lumbar)
            .add(point("Spine")).addScaledVector(outward,.035).addScaledVector(fingers,-.076);
          const origin=point(arm);
          const pole=new Vector3(sign*.174,-.055,-.11).applyQuaternion(thorax);
          const joint=hinge(origin,wrist,pole,humerus.length(),forearm.length());
          const first=sub(joint,origin),last=sub(wrist,joint);
          const plane=first.clone().cross(last);
          orient(arm,basis(first,plane.clone()).multiply(upperBasis));
          orient(elbow,basis(last,plane).multiply(lowerBasis));
          const towardIndex=fingers.clone().cross(outward).multiplyScalar(sign);
          orient(hand,basis(fingers,towardIndex).multiply(handBasis));
        }
      },
      reach(tilt:number) {
        const axis=new Vector3(0,Math.sin(tilt),Math.cos(tilt));
        const offset=new Vector3(sign*handle.knuckle,0,handle.depth).addScaledVector(axis,-delta(hand,hand+"Middle1").length());
        const pole=sub(point(arm),offset);
        return {pole,offset,axis,length:humerus.length()+forearm.length()-.007};
      },
      grip(center:Vector3,offset:Vector3,axis:Vector3,around:number,opening:number,overhead:boolean) {
        const origin=point(arm);
        const wrist=center.clone().add(offset);
        const normal=sub(point(elbow),origin).add(new Vector3(sign*.085,-.084,-.10));
        // Guide the elbows between the knees as the tote comes down.
        const between=1-MathUtils.smootherstep(center.y,.442,.913);
        if(between>0) normal.lerp(new Vector3(-sign*(.05+.016*opening),-.18,-.216+.024*opening),between);
        if(around>0) normal.lerp(new Vector3(sign*.28,-.09,.08),around);
        const bend=hinge(origin,wrist,normal,humerus.length(),forearm.length());
        // Both segment directions come from the closed-chain solve.
        // Carry the bind-pose elbow axis into their common plane. Two
        // independent shortest swings otherwise turn the biceps across
        // the joint and force the inside of the elbow through the ulna.
        // The reach reserve above keeps the flexion plane well defined.
        const upper=sub(bend,origin),lower=sub(wrist,bend);
        const plane=upper.clone().cross(lower);
        const shoulderPose=basis(upper,plane.clone()).multiply(upperBasis);
        const forearmPose=basis(lower,plane).multiply(lowerBasis);
        const gripPose=basis(axis,new Vector3(0,1,0)).multiply(handBasis);
        if(overhead) {
          // The hand is fixed to the swivelling grip. Share axial
          // rotation with the shoulder by moving the elbow along its
          // reach circle. The palm, wrist centre, and elbow bend stay
          // fixed. See PMID 21908894 on coupled motion. The soft range
          // here is tuned to this grip and its neutral hand frame.
          const q=gripPose.clone().multiply(forearmPose.clone().invert());
          const spin=q.x*lower.x+q.y*lower.y+q.z*lower.z;
          const turn=2*Math.atan2((q.w<0 ? -1 : 1)*spin,Math.abs(q.w));
          const excess=Math.abs(turn)-softLimit(Math.abs(turn),.88,.41);
          const swivel=Math.sign(turn)*softLimit(excess,.94,.19);
          q.setFromAxisAngle(sub(wrist,origin).normalize(),swivel);
          shoulderPose.premultiply(q);
          forearmPose.premultiply(q);
        }
        orient(arm,shoulderPose);
        orient(elbow,forearmPose);
        orient(hand,gripPose);
      },
    };
  });
  const flexTrunk=liftPosture(rest);
  type StepTrack=ReturnType<typeof stridePath> & {
    clip:Recording;footing:FootPlacement|undefined;bare:FootPlacement|undefined;length:number;
  };
  let steps:StepTrack|undefined;
  return (clip:Recording,phase:number,footing?:FootPlacement,motion="")=>{
    const carrying=motion==="carry",stepping=carrying || walking(motion),run=running(motion);
    const width=(stepping || run || motion==="jump") ? footing?.breadth??0 : 0;
    const bare=footing?.rise ? undefined : support?.fit();
    if(stepping) {
      const length=rest("LeftUpLeg").distanceTo(rest("LeftLeg"));
      if(!steps || steps.clip!==clip || steps.footing!==footing || steps.bare!==bare || steps.length!==length) {
        const track=stridePath(clip.seconds,t=>{
          sampleCapture(clip,t,channels);
          const gaps=limbs.map(side=>side.gap());
          bare?.(clip,t,channels);
          footing?.(clip,t,channels);
          // Apply a constant lateral offset before fitting the stance
          // trajectory so it remains present through heel and toe roll.
          channels[51]=channels[51]!+width;
          channels[81]=channels[81]!-width;
          const hip=rotation(3),point=vector(0);
          const legs=limbs.map((side,i)=>{
            side.ceiling(hip,point);
            return side.support(point,gaps[i]!);
          });
          return {point,legs};
        });
        steps={clip,footing,bare,length,...track};
      }
    }
    const lifting=motion==="pickup";
    const load=carrying || lifting || motion==="hoist" ? heldPath(clip) : undefined;
    const filtered=load || stepping || run || motion==="jump" ? conditioned(clip,!!load) : clip;
    sampleCapture(filtered,phase,channels);
    const standing=stanceAvailable(motion) ? footing?.stance : undefined;
    standing?.move(channels,clip);
    if(stepping) gaitAt(steps!.path,phase,v()).toArray(channels,0);
    if(load) gaitAt(load.path,phase,v()).toArray(channels,87);
    if(footing?.skirt && running(motion)) lowRecovery(channels);
    if(!stepping) bare?.(clip,phase,channels);
    footing?.(clip,phase,channels);
    if(stepping) steps!.feet.forEach((path,i)=>gaitAt(path,phase,v()).toArray(channels,51+i*30));
    if(width || motion==="sprint") {
      // The bent knee follows a pole in the ankle to hip frame. Open
      // the pole gradually in recovery to let the thighs pass. The
      // two-bone solve retains the recorded heel and toe orientations.
      for(const [,sign] of sides) {
        const start=sign===1 ? 51 : 81;
        if(!stepping) channels[start]=channels[start]!+sign*width*(run ? .56 : 1);
        const flight=motion==="sprint" ? MathUtils.smoothstep(channels[start+1]!,.095,.38) : 0;
        channels[start+3]=channels[start+3]!+sign*(width*(stepping ? 3.25 : 1.75)+flight*.16);
      }
    }
    if(footing?.skirt && lifting) hingeLift(channels);
    if(lifting && !footing?.skirt) plantLift(channels,footing?.opening??0,footing?.liftSpace??0);
    const opening=lifting && !footing?.skirt && footing?.opening ? makeRoom(channels,footing.opening,footing.rise??0) : 0;
    if(lifting) flexTrunk(channels,opening,toteBounds.top);
    if(lifting && !footing?.skirt && footing?.liftSpace!==undefined)
      clearLift(channels,footing.liftSpace,rest("LeftUpLeg").distanceTo(rest("LeftLeg")));
    const hips=rotation(3),position=vector(0);
    let ceiling=Infinity;
    for(const side of limbs) ceiling=Math.min(ceiling,side.ceiling(hips,position));
    // Smooth the limit to keep the knees from snapping straight.
    const room=ceiling-position.y;
    const dy=stepping ? softLimit(0,room,.0018) : Math.min(0,room)-.005*Math.max(0,1-Math.abs(room)/.02)**2;
    root.position.copy(position).sub(rest("Hips"));
    root.position.y+=dy;
    for(const [i,name] of trunk.entries()) orient(name,rotation(3+i*4));
    const thorax=rotation(15);
    const freedom=clip.distance!==0 ? 0 : load ? MathUtils.smootherstep(position.y,.563,.836) : 1;
    for(const side of limbs) side.pose(dy,thorax,freedom,motion==="hoist",run,standing);
    const center=vector(87);
    if(prop) prop.visible=center.y>0;
    if(center.y>0) {
      center.y+=dy;
      center.z+=footing?.clearance??0;
      // Clear the thighs before switching the elbow poles. At floor
      // height hold the box in front of the shins.
      center.z=MathUtils.lerp(center.z,.567,1-MathUtils.smootherstep(center.y,.582,1.167));
      // The pickup clip joins two takes at their low grip. As the
      // shoulders enter reach, center the tote between the feet and
      // set it down on the same floor as the shoes. Preserve the higher
      // hip hinge for a skirt so the arms can pass around the fabric.
      const time=phase-Math.floor(phase);
      const u=load && load.end>load.start ? (time-load.start)/(load.end-load.start) : 0;
      const grounded=lifting && !footing?.skirt && load ?
        MathUtils.smootherstep(u,.42,.72)*(1-MathUtils.smootherstep(u,.8,1.04)) : 0;
      if(grounded && load) {
        center.z=MathUtils.lerp(center.z,load.base.z+handle.depth,grounded);
        center.x=MathUtils.lerp(center.x,0,grounded);
        center.y+=grounded*(-toteBounds.bottom-(footing?.rise??0)+.0001-load.base.y);
      }
      // Fit one rigid load to both arm lengths, then constrain each grip
      // to its side. Follow the captured wrist midpoint while reachable.
      // A broad stance needs forearm space above the tote. Translate
      // the shared load and solve both arm lengths against it.
      center.z+=.052*opening;
      // The wider stance brings the forearm across the rear corner.
      // Let the grip swivel toward the wrist as it closes on the rim.
      // Solve both handholds against one rigid box.
      const rise=motion==="hoist" ? MathUtils.smootherstep(center.y,1.35,1.835) : 0;
      const tilt=.11*rise+(1.03-.343*opening)*Math.tanh((center.y-position.y-.212)*3.5);
      const grips=prop?.getObjectByName(handle.name);
      if(grips) grips.rotation.x=-tilt;
      const constraints=limbs.map(side=>({side,...side.reach(tilt)}));
      if(grounded) {
        // Project the low grip onto the horizontal section of both
        // reach spheres before solving in 3D. This keeps the tote on
        // the floor even when a boot raises the shoulder. The small
        // reserve leaves room for the smooth reach limit below.
        for(const {pole,length} of constraints) {
          const r=(length-.006)**2-(center.y-pole.y)**2-(center.x-pole.x)**2;
          const rear=pole.z+Math.sqrt(Math.max(.0001,r));
          center.z=MathUtils.lerp(center.z,softLimit(center.z,rear,.021),grounded);
        }
      }
      for(let i=0;i<6;i++) for(const {pole,length} of constraints) {
        const distance=center.distanceTo(pole);
        const target=i ? Math.min(distance,length) : softLimit(distance,length,.058-.047*grounded);
        if(target<distance) center.sub(pole).setLength(target).add(pole);
      }
      const around=lifting && footing?.skirt ? 1-MathUtils.smootherstep(center.y,.622,.96) : 0;
      if(around>0) {
        // Keep the back wall of the tote in front of the draped lap.
        // At this depth constrain the height by both reach spheres so
        // either hand can lift the load before the fabric is trapped.
        const z=Math.max(point("LeftLeg").z,point("RightLeg").z)+.34;
        center.z=MathUtils.lerp(center.z,softFloor(center.z,softFloor(z,.567,.037),.043),around);
        for(const {pole,length} of constraints) {
          const depth=length*length-(pole.x-center.x)**2;
          center.z=softLimit(center.z,pole.z+Math.sqrt(Math.max(0,depth-.0001)),.017);
        }
        for(const {pole,length} of constraints) {
          const dx=center.x-pole.x,dz=center.z-pole.z;
          center.y=softFloor(center.y,pole.y-Math.sqrt(Math.max(0,length*length-dx*dx-dz*dz)),.063);
        }
      }
      for(const {side,offset,axis} of constraints) side.grip(center,offset,axis,around,opening,motion==="hoist");
      // The tote lives under the moving root. The fitted midpoint is
      // already in studio coordinates, including the pelvis displacement.
      prop?.position.copy(center).sub(root.position);
    }
    root.updateMatrixWorld(true);
    const upper=sub(point("LeftUpLeg"),point("LeftLeg"));
    const lower=sub(point("LeftLeg"),point("LeftFoot"));
    return MathUtils.radToDeg(upper.angleTo(lower));
  };
}
