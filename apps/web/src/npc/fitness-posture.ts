import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { Recording } from "./fitness-capture";

const {lerp,smoothstep}=MathUtils;
const soft=(d:number,r:number)=>r*Math.tanh(d/r);
const cols=[3,7,11,15,19,23];

// The two capture skeletons have different shoulder slopes and head
// alignment at rest. Separate the mean pose of each track from its
// excursions. Work in the local thorax frame for the clavicles, keeping
// both upper arm and forearm recordings independent of the correction.
function captureFrame(frames:Float32Array,k:number) {
  const read=(offset:number)=>new Quaternion().fromArray(frames,k+offset);
  const chest=read(15).invert();
  const sockets=[27,57].map((id,i)=>{
    const sign=i ? -1 : 1;
    const rotation=read(id).premultiply(chest);
    const ray=new Vector3(sign,0,0).applyQuaternion(rotation);
    return {id,sign,ray,rotation,elevation:Math.asin(MathUtils.clamp(ray.y,-1,1)),forward:Math.atan2(ray.z,sign*ray.x)};
  });
  // Keep the leading pitch of the thorax in its sagittal plane.
  // At the head, yaw around gravity so looking over a lowered chin
  // does not also tilt the horizon.
  const angles=cols.map(id=>new Euler().setFromQuaternion(read(id),id>=19 ? "YXZ" : "XYZ"));
  return {k,sockets,angles,y:frames[k+1]!};
}

// Retarget the trunk before skinning and before tracing paths for
// clothing and tissue. A fixed-pitch lumbar joint carrying the entire
// bend makes the rib cage seesaw from side to side on each footfall.
// Distribute most of that arc between pelvis and chest while retaining
// the measured residual, including its phase relative to the foot.
export function stridePosture(clip:Recording,carrying:boolean,kernel:number[]) {
  const {frames,count}=clip;
  const stride=frames.length/count;
  const rows=Array.from({length:count},(_,i)=>captureFrame(frames,i*stride));
  const avg=(read:(row:typeof rows[number])=>number)=>rows.reduce((sum,r)=>sum+read(r),0)/count;
  const offsets=cols.map((_,j)=>new Vector3(
    avg(r=>r.angles[j]!.x),avg(r=>r.angles[j]!.y),avg(r=>r.angles[j]!.z)));
  const forward=[0,1].map(i=>avg(r=>r.sockets[i]!.forward));
  const elevation=[0,1].map(i=>avg(r=>r.sockets[i]!.elevation));
  const height=avg(r=>r.y);
  const speed=Math.abs(clip.distance/clip.seconds);
  const run=smoothstep(speed,1.9,3.5);
  const authored=run>0 ? rows.map(({angles})=>angles[3]!.clone()) : undefined;
  // Grade the motion as a whole. Per-frame angle clamps hold the
  // pelvis still at either extreme and sharpen its reversal. Retain
  // the source timing while allowing individual excursions around
  // a soft budget for the faster runs (see PMID 36834324 for scale).
  if(run>0) {
    function grade(index:number,axis:"x"|"y"|"z",limit:number,bias=1) {
      const mean=offsets[index]![axis];
      const variance=avg(r=>(r.angles[index]![axis]-mean)**2);
      const gain=(1+(variance/(limit*limit))**3)**(-1/6);
      for(const {angles} of rows) {
        const a=angles[index]!;
        a[axis]=lerp(a[axis],bias*mean+gain*(a[axis]-mean),run);
      }
    }
    grade(0,"x",.064);
    grade(0,"y",.152,.73);
    grade(0,"z",.088,.43);
    grade(3,"y",.216);
    grade(3,"z",.083);
    // Remove the stance offset baked into each source tread. Offset
    // the low ankle by a constant through heel and toe roll. Release
    // the correction away from the support interval during swing.
    for(const [side,sign] of [[51,1],[81,-1]] as const) {
      const low=({k}:typeof rows[number])=>1-smoothstep(frames[k+side+1]!,.079,.133);
      const measured=avg(r=>low(r)*frames[r.k+side]!)/Math.max(1e-6,avg(low));
      const shift=MathUtils.clamp(sign*.028-measured,-.067,.067);
      for(const {k} of rows) {
        const j=k+side,reach=1-smoothstep(frames[j+1]!,.16,.45);
        frames[j]=frames[j]!+run*shift*reach;
      }
    }
  }
  const carry=new Quaternion(),limb=new Quaternion();
  const turn=new Quaternion(),swing=new Quaternion(),target=new Vector3();
  // Lower-limb IK follows the fitted pelvis. Average the drive
  // to the upper spine over a short periodic window. A small reverse
  // bend absorbs the faster residual carried by the sacral link.
  const pelvisSamples=rows.map((_,i)=>{
    const filtered=new Vector3();
    let level=0;
    for(const [j,w] of kernel.entries()) {
      const index=(i+j+count-(kernel.length-1)/2)%count;
      const sample=rows[index]!,p=sample.angles[0]!;
      filtered.x+=w*p.x;filtered.y+=w*p.y;filtered.z+=w*p.z;
      level+=w*sample.y;
    }
    return {filtered,level};
  });
  // Use a virtual fixation distance in metres. Project the recorded
  // pitch onto the resulting angular travel. If the two are opposed,
  // attenuate that component and leave the independent motion alone.
  let variance=0,covariance=0;
  for(const [i,{level}] of pelvisSamples.entries()) {
    const rise=Math.atan2(level-height,1.68);
    variance+=rise*rise;
    covariance+=rise*(rows[i]!.angles[5]!.x-offsets[5]!.x);
  }
  const direct=.65-.21*run;
  const opposed=Math.min(0,direct*covariance/(variance+count*1e-6));
  const orient=smoothstep(speed,.9,1.36);
  const compensate=.39+.52*orient-opposed*(.43+.49*orient);
  const baseline=.5*(forward[0]!+forward[1]!);
  for(const [i,{k,sockets,angles}] of rows.entries()) {
    const {filtered,level}=pelvisSamples[i]!;
    const pelvis=angles[0]!,chest=angles[3]!,neck=angles[4]!,head=angles[5]!;
    if(run>0) turn.setFromEuler(pelvis).toArray(frames,k+3);
    const lateral=.23+.075*run,yaw=.48+.13*run;
    chest.z=soft(chest.z-.86*offsets[3]!.z,lateral);
    chest.y=soft(chest.y-.65*offsets[3]!.y,yaw);
    for(let j=1;j<3;j++) {
      const a=angles[j]!,mu=offsets[j]!,s=j===1 ? .39 : .73;
      const strength=j===1 ? .35 : .5;
      a.x=lerp(lerp(filtered.x,chest.x,s),a.x,strength)+.37*(filtered.x-pelvis.x);
      a.y=lerp(lerp(filtered.y,chest.y,s),a.y-.65*mu.y,.43-.22*run);
      a.z=lerp(lerp(filtered.z,chest.z,s),a.z-.9*mu.z,.20)+.37*(filtered.z-pelvis.z);
    }
    // Pitch compensates vertical travel more as the pace increases.
    // Hirasaki et al., Exp Brain Res 127 (1999). These gains tune a
    // visual rig. The downward bias when watching the load is retained.
    const gaze=offsets[5]!,rise=Math.atan2(level-height,1.68);
    head.x=gaze.x+direct*(head.x-gaze.x)+compensate*rise;
    head.y=soft(head.y-.71*gaze.y,.31);
    head.z=.49*(head.z-.89*gaze.z);
    neck.x=lerp(lerp(chest.x,head.x,.59),neck.x,.27);
    neck.y=lerp(lerp(chest.y,head.y,.54),neck.y-.65*offsets[4]!.y,.34);
    neck.z=lerp(lerp(chest.z,head.z,.72),neck.z-.91*offsets[4]!.z,.23);
    for(let j=1;j<cols.length;j++) turn.setFromEuler(angles[j]!).toArray(frames,k+cols[j]!);
    turn.setFromEuler(chest);
    // Keep the fitted palm and forearm path relative to the original
    // calibrated chest. Rotating only the shoulder lets a crossing
    // hand enter the opposite lapel at mid-swing.
    if(authored) {
      const prior=authored[i]!;
      prior.y=soft(prior.y-.65*offsets[3]!.y,yaw);
      prior.z=soft(prior.z-.86*offsets[3]!.z,lateral);
      carry.setFromEuler(prior).invert().premultiply(turn);
      for(const arm of [31,35,39,61,65,69])
        limb.fromArray(frames,k+arm).premultiply(carry).normalize().toArray(frames,k+arm);
    }
    // Restore the excursion about each measured rest slope. A fixed
    // depression cap flattens the entire walking shrug on this rig.
    for(const [i,s] of sockets.entries()) {
      const pitch=(carrying ? -.164 : -.144+.05*run)+soft(s.elevation-elevation[i]!,.092+.12*run)*(.57-.14*run);
      const yaw=s.forward+.72*(baseline-forward[i]!);
      const c=Math.cos(pitch);
      target.set(s.sign*c*Math.cos(yaw),Math.sin(pitch),c*Math.sin(yaw));
      swing.setFromUnitVectors(s.ray,target);
      s.rotation.premultiply(swing).premultiply(turn).normalize().toArray(frames,k+s.id);
    }
  }
}

// Fit a flexion arc to the lumbopelvic and thoracic links while keeping
// the shoulder center in reach of the load. Preserve the recording's
// change in pelvic tilt between descent and ascent. PMID 17449278.
export function liftPosture(rest:(name:string)=>Vector3) {
  const path=["Hips","Spine","Spine1","Spine2"].map(rest);
  path.push(rest("LeftShoulder").clone().lerp(rest("RightShoulder"),.5));
  const crown=rest("Head").clone().sub(rest("Neck"));
  const eyes=rest("LeftEye").clone().lerp(rest("RightEye"),.5).sub(rest("Head"));
  const next=rest("Neck").clone().sub(path[3]!);
  const eye=new Vector3();
  const axis=new Vector3(1,0,0),v=new Vector3(),turn=new Quaternion();
  const rotations=cols.map(()=>new Quaternion()),angle=new Float64Array(6);
  const links=[.061,.61,.93,1.11].map((fraction,i)=>({
    rest:path[i+1]!.clone().sub(path[i]!),fraction,weight:[.59,1,1,.76][i]!,
    y:0,z:0,desired:0,delta:0,dy:0,dz:0,
  }));
  return (channels:Float32Array,opening:number,rim:number)=>{
    for(const [i,q] of rotations.entries()) {
      q.fromArray(channels,cols[i]!);
      v.set(0,0,1).applyQuaternion(q);
      angle[i]=Math.atan2(-v.y,v.z);
    }
    const pelvis=angle[0]!,bend=angle[3]!-pelvis;
    const effort=smoothstep(angle[1]!-pelvis,.035,.42);
    if(!effort) return;
    // A shallower squat with the pelvis farther forward allows a
    // little more anterior pelvic tilt before the abdomen meets the leg.
    links[0]!.fraction=.061+.100*smoothstep(opening,.03,.65);
    for(const [i,link] of links.entries()) {
      v.copy(link.rest).applyQuaternion(rotations[i]!);
      link.y=v.y;link.z=v.z;
      link.delta=link.desired=effort*(pelvis+bend*link.fraction-angle[i]!);
    }
    // Weighted projection onto the two linearized endpoint constraints.
    // Sagittal rotations leave width untouched. A small compliance avoids
    // singular equations as the spine straightens.
    for(let iter=0;iter<5;iter++) {
      let a=.000289,b=0,c=.000289,ry=0,rz=0;
      for(const link of links) {
        const {weight,y,z,delta,desired}=link;
        const cos=Math.cos(delta),sin=Math.sin(delta);
        const dy=link.dy=-y*sin-z*cos,dz=link.dz=y*cos-z*sin;
        ry+=y-dz-dy*(desired-delta);
        rz+=z+dy-dz*(desired-delta);
        a+=weight*dy*dy;
        b+=weight*dy*dz;
        c+=weight*dz*dz;
      }
      const det=a*c-b*b;
      const y=(ry*c-rz*b)/det,z=(rz*a-ry*b)/det;
      for(const link of links) link.delta=link.desired+link.weight*(link.dy*y+link.dz*z);
    }
    // Anterior pelvic rotation narrows the fold against the thigh at
    // the bottom. Shift the hips toward the instep as they descend,
    // discounting the room already provided by a broader stance.
    const seat=effort*(1-opening)*(1-smoothstep(channels[1]!,.414,.662));
    channels[1]=channels[1]!+.009*seat;
    channels[2]=channels[2]!+.044*seat;
    function pitch(i:number,amount:number) {
      const q=rotations[i]!;
      q.premultiply(turn.setFromAxisAngle(axis,amount)).toArray(channels,cols[i]!);
    }
    for(const [i,link] of links.entries()) pitch(i,link.delta);
    const thorax=angle[3]!+links[3]!.delta;
    // Carry an approximate eye point to the start of the gaze cue.
    // The captured direction still leads on ascent. Use only part of
    // the remaining difference to the rim before additive head turns.
    eye.fromArray(channels);
    for(let i=0;i<3;i++) eye.add(v.copy(links[i]!.rest).applyQuaternion(rotations[i]!));
    eye.add(v.copy(next).applyQuaternion(rotations[3]!));
    eye.add(v.copy(crown).applyQuaternion(rotations[4]!));
    eye.add(v.copy(eyes).applyQuaternion(rotations[5]!));
    const toRim=Math.atan2(eye.y-channels[88]!-rim,Math.max(.04,channels[89]!-eye.z));
    const bias=.086*effort*smoothstep(toRim-angle[5]!,.1,.58);
    const target=lerp(thorax,angle[5]!+bias,.5);
    pitch(4,.91*effort*(target-angle[4]!));
    pitch(5,bias);
  };
}
