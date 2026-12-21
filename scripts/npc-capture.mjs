// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run node scripts/npc-capture.mjs DIR with the BVH files from Female1_bvh.zip and Male1_bvh.zip.
// Source: https://accad.osu.edu/research/motion-lab/mocap-system-and-data
// The capture data and derived tracks retain CC BY 3.0, separately from this script.
// Open Motion Project by ACCAD / The Ohio State University.
// https://creativecommons.org/licenses/by/3.0/
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { Quaternion, Vector3, MathUtils } from "three";
import { BVHLoader } from "three/addons/loaders/BVHLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const folder=process.argv[2];
assert.ok(folder,"Supply the directory with the extracted BVH recordings");
const sources=new Map([
  ["Female1_B05_WalkBackwards.bvh","b60e407af42c758d7dee611796ff2de2d5904d0765bd60e343cd5f64a0e8efb5"],
  ["Male1_A1_Stand.bvh","0f820d765d21e9748accbadfdd967e13b0ce71e182d03dc3129fc4d60b9271e2"],
  ["Male1_B3_Walk.bvh","5acbd06ab7f5f0dcaa5b70c1caeba3e972e1472050ab92f9b8846ac1c8cd034e"],
  ["Male1_C03_Run.bvh","90bec698aea33584e4792d581946c1452d7cad0a29a4ee2656df0e04613bb95a"],
  ["Female1_A01_Stand.bvh","9cbbb4749b42922503fb24997d53f60d6c36b62f6c00a12d3c8a1a9cfd5987d4"],
  ["Female1_A04_Look.bvh","615c8f53eebd89f12b3ca30fcbb0c5c472679383f92a58405f7b1ad1fb7f5bbf"],
  ["Female1_A05_PickUpBox.bvh","f1f8d3415d9540f2e0137064a963068b7fcf4fc53475f60f2abbfd6552fd3026"],
  ["Female1_A06_LiftBox.bvh","ef02cc12a50dd445d1ffd55661bb28f4fa7d00f0c542d11e0efe2d9fac1fea05"],
  ["Female1_A06_LiftBoxT2.bvh","9e72c91b24b218fefa5f4e3fb2424c2e1646ee239211f38e09938ebbd46fb775"],
  ["Female1_B03_Walk1.bvh","10acc687217a734ed2cb06e4f8d8e842a86a0f5f6946c03db7a93f07eba5edd3"],
  ["Female1_B20_WalkWithBox.bvh","4f2e81111e6f08b8509ff36cea6d75b1ffc46c779878255fe3699fd98a0ecfeb"],
  ["Female1_C03_Run.bvh","5d7cc9d93b44eccd6082f53a487b977d82c8fa8e3018a145d10480f3cad012c0"],
  ["Female1_C20_RunToJumpToWalk.bvh","a2f8efc0e32b091c602bd66ad6345babf55cd11cfbd9b8d08523e3f2dea0c5d2"],
  ["Female1_D3_ConversationGestures.bvh","e04a5dfb68f58ef0d47bbbe062c7e021965b53d7d84c32fd43e7f0251256df66"],
]);

const path=new URL("../apps/web/public/npc/",import.meta.url);
Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(new URL("athlete.glb",path))).buffer,"");
scene.updateMatrixWorld(true);
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const sub=(a,b)=>a.clone().sub(b);
const axis=(a,b)=>sub(b,a).normalize();
const mix=(a,b,t)=>a.clone().lerp(b,t);
const blend=(a,b,t)=>a.clone().slerp(b,t);
const turn=(a,t)=>new Quaternion().setFromAxisAngle(a,t);
const pitch=t=>turn(v(1,0,0),t);
const yaw=t=>turn(v(0,1,0),t);
const {smoothstep,clamp}=MathUtils;
const sides=[["Left",1],["Right",-1]];
const rest={};
scene.traverse(b=>{if(b.isBone) rest[b.name]=b.getWorldPosition(v());});

// Blender's exported A pose has bent elbows. A raw BVH rotation would leave
// the hands out to the sides. Carry the bend plane with each long bone.
const shoulder=(side)=>rest[side+"Shoulder"];
const hip=(side)=>rest[side+"UpLeg"];
const base=rest.Hips;
const pivot=side=>rest[side+"Foot"];
function aim(from,to) {
  return new Quaternion().setFromUnitVectors(from.clone().normalize(),to.clone().normalize());
}
function swing(rotation,restAxis,posedAxis) {
  return aim(restAxis.clone().applyQuaternion(rotation),posedAxis).multiply(rotation);
}

// Measure the lowest vertex for the actual blend of metatarsal and toe
// rotations. A flat-foot marker alone buries either the heel or the toes.
const skin=scene.getObjectsByProperty("isSkinnedMesh",true).find(m=>m.material.name.endsWith(".body"));
const {position,skinIndex,skinWeight}=skin.geometry.attributes;
const soles={};
for(const [s,sign] of sides) {
  const rows=[];
  const toe=skin.skeleton.bones.findIndex(b=>b.name===s+"ToeBase");
  for(let i=0;i<position.count;i++) {
    const p=v().fromBufferAttribute(position,i);
    if(p.x*sign<=0 || p.y>.095) continue;
    let w=0;
    for(let k=0;k<4;k++) if(skinIndex.getComponent(i,k)===toe) w+=skinWeight.getComponent(i,k);
    rows.push([sub(p,pivot(s)),sub(p,rest[s+"ToeBase"]),w]);
  }
  soles[s]=(foot,toes,points)=>{
    const origin=sub(rest[s+"ToeBase"],pivot(s)).applyQuaternion(foot);
    let low=0;
    const a=v(),b=v();
    for(const [p,t,w] of rows) {
      a.copy(p).applyQuaternion(foot);
      if(w) a.lerp(b.copy(t).applyQuaternion(toes).add(origin),w);
      low=Math.min(low,a.y);
      if(points) points.push(a.clone());
    }
    return .0005-low;
  };
}

// Fit the active patch of sole, including the transition from heel to toe.
// Two consecutive poses share a contact when the same sole vertices are
// near the floor. Cancel their tangential velocity in world coordinates.
// Release each constraint over the first few samples of the swing.
const contactGap=.008;
function plant(rows,distance,s,index,release) {
  const n=rows.length,step=distance/n;
  const samples=rows.map(row=>{
    const ankle=row[index+2];
    const points=[];
    const minimum=soles[s](row[index],row[index+1],points);
    const gap=ankle.y-minimum;
    ankle.y=minimum+Math.max(0,gap);
    return {ankle,points,gap,correction:v()};
  });
  const wrap=i=>samples[MathUtils.euclideanModulo(i,n)];
  const start=samples.findIndex(sample=>sample.gap>contactGap);
  if(start<0) return;
  function shift(i,j) {
    const a=wrap(i),b=wrap(j);
    const change=v();
    let sum=0;
    for(let k=0;k<a.points.length;k++) {
      const p=a.points[k],q=b.points[k];
      const lift=Math.max(p.y+a.ankle.y-a.gap,q.y+b.ankle.y-b.gap);
      const w=Math.max(0,1-lift/.004);
      change.addScaledVector(p,w).addScaledVector(q,-w);
      sum+=w;
    }
    if(sum>0) change.divideScalar(sum);
    change.z-=(j-i)*step;
    b.correction.copy(a.ankle).add(a.correction).add(change).sub(b.ankle).setY(0);
  }
  for(let i=start+1;i<start+n;i++) {
    if(wrap(i).gap>contactGap) continue;
    const first=i;
    while(wrap(i+1).gap<=contactGap) i++;
    const mid=Math.round((i+first)*.5);
    for(let k=mid;k<i;k++) shift(k,k+1);
    for(let k=mid;k>first;k--) shift(k,k-1);
    for(let k=1;k<release;k++) {
      const w=1-smoothstep(k,0,release);
      wrap(first-k).correction.addScaledVector(wrap(first).correction,w);
      wrap(i+k).correction.addScaledVector(wrap(i).correction,w);
    }
  }
  for(const {ankle,correction} of samples) ankle.add(correction);
}

// BVHLoader adds the root offset to position channels. The positions in
// these takes are absolute centimetres, including the initial offset.
function take(id,heading=0,scale=1) {
  const name=(id.startsWith("Male1_") ? id : "Female1_"+id)+".bvh";
  const raw=readFileSync(join(folder,name));
  assert.equal(createHash("sha256").update(raw).digest("hex"),sources.get(name),name);
  const source=raw.toString().replace(/ROOT Hips\s*\{\s*OFFSET .*/,"ROOT Hips\n{\n OFFSET 0 0 0");
  const {skeleton:{bones},clip}=new BVHLoader().parse(source);
  const map=new Map(bones.map(b=>[b.name,b]));
  const tracks=clip.tracks.map(track=>{
    const [joint,property]=track.name.split(".");
    return {target:map.get(joint)[property],data:track.values,n:track.getValueSize()};
  });
  assert.equal(Math.round(1/clip.tracks[0].times[1]),30);
  const turn=yaw(-heading);
  return Array.from(clip.tracks[0].times,(_,i)=>{
    for(const t of tracks) t.target.fromArray(t.data,i*t.n);
    bones[0].updateMatrixWorld(true);
    const p={},q={};
    for(const b of bones) {
      const key=b.name==="ENDSITE"?b.parent.name+"End":b.name;
      p[key]=v().setFromMatrixPosition(b.matrixWorld).multiplyScalar(.01*scale).applyQuaternion(turn);
      q[key]=new Quaternion().setFromRotationMatrix(b.matrixWorld).premultiply(turn);
    }
    return {p,q,performer:id.startsWith("Male1_") ? 1 : 0};
  });
}

function torso({q}) {
  return [q.Hips,q.Spine,blend(q.Spine,q.Spine1,.54),q.Spine1,q.Neck,q.Head];
}
// BVH tracks the hand end but has no individual finger markers. Carry
// the anatomical thumb side of the hand with each recorded rotation.
// Calibrate it once per performer from the pelvic heading in
// quiet standing. The two source skeletons use different joint axes.
function handReference({p,q}) {
  const forward=axis(p.RightUpLeg,p.LeftUpLeg).cross(v(0,1,0)).normalize();
  const out={};
  for(const [side] of sides) {
    const name=side+"Hand";
    const reach=axis(p[name],p[name+"End"]);
    out[side]=forward.clone().projectOnPlane(reach).normalize().applyQuaternion(q[name].clone().invert());
  }
  return out;
}

function arm({p,q,performer},s,sign,held) {
  const clavicle=axis(shoulder(s),rest[s+"Arm"]);
  const upper=axis(rest[s+"Arm"],rest[s+"ForeArm"]);
  const lower=axis(rest[s+"ForeArm"],rest[s+"Hand"]);
  const fingers=axis(rest[s+"Hand"],rest[s+"HandMiddle1"]);
  const target=axis(p[s+"Shoulder"],p[s+"Arm"]);
  const shoulderQ=swing(q.Spine1,clavicle,target);
  const humerus=axis(p[s+"Arm"],p[s+"ForeArm"]);
  const radius=axis(p[s+"ForeArm"],p[s+"Hand"]);
  const hand=axis(p[s+"Hand"],p[s+"HandEnd"]);
  // Keep some clearance for the different waist widths, including in
  // gestures where the wrist passes the side of the pelvis.
  const near=1-smoothstep(p[s+"Hand"].y-p.Hips.y,.04,.34);
  const width=(p[s+"Hand"].x-p.Hips.x)*sign;
  const pad=.11*near*(1-smoothstep(width,.18,.32));
  humerus.x+=sign*pad;
  humerus.normalize();
  const armQ=swing(q.Spine1,upper,humerus);
  const restBend=lower.clone().applyQuaternion(armQ).projectOnPlane(humerus).normalize();
  const bend=radius.clone().projectOnPlane(humerus);
  const weight=smoothstep(bend.length(),.09,.42);
  const twist=Math.atan2(v().crossVectors(restBend,bend).dot(humerus),restBend.dot(bend));
  armQ.premultiply(turn(humerus,clamp(twist,-1.4,1.4)*weight));
  const lowerQ=swing(armQ,lower,radius);
  if(!held) {
    // Follow the recorded centreline and transverse axis independently.
    // The bend plane belongs to the elbow. Retain the measured change
    // of palm bearing about the forearm even when it hangs straight.
    const target=mix(radius,hand,.84).normalize();
    const posed=swing(lowerQ,fingers,target);
    const across=axis(rest[s+"HandPinky1"],rest[s+"HandIndex1"])
      .applyQuaternion(posed).projectOnPlane(target).normalize();
    const radial=palms[performer][s].clone().applyQuaternion(q[s+"Hand"])
      .projectOnPlane(target).normalize();
    const twist=Math.atan2(across.clone().cross(radial).dot(target),across.dot(radial));
    posed.premultiply(turn(target,.75*twist));
    return [shoulderQ,armQ,lowerQ,posed];
  }
  const follow=swing(lowerQ,fingers,hand);
  const handQ=blend(lowerQ,follow,Math.min(.96,.37/Math.max(.001,lowerQ.angleTo(follow))));
  return [shoulderQ,armQ,lowerQ,swing(handQ,fingers,mix(radius,hand,.21))];
}

function knee(frame,s) {
  const {p}=frame;
  const a=p[s+"UpLeg"],b=p[s+"Foot"];
  const bend=sub(p[s+"Leg"],mix(a,b,.5)).projectOnPlane(axis(a,b));
  return bend.add(v(0,0,.085).applyQuaternion(frame.q.Hips)).normalize();
}

function pose(frame,position,feet,crate) {
  const out=[position,...torso(frame)];
  for(const [s,sign] of sides) {
    const {ankle,foot,toes}=feet(s,sign);
    out.push(...arm(frame,s,sign,crate),foot,toes,ankle,knee(frame,s));
  }
  out.push(crate??v());
  return out;
}

function combine(a,b,t) {
  return a.map((entry,i)=>entry.isQuaternion ? blend(entry,b[i],t) : mix(entry,b[i],t));
}
function smooth(rows,factor=.19) {
  const n=rows.length;
  return rows.map((row,i)=>combine(row,combine(rows[(i+n-1)%n],rows[(i+1)%n],.5),factor));
}

// Match the different hip socket and leg lengths over the whole stride.
// Pulling the pelvis down one frame at a time introduces a second impact
// at toe-off. Solve for small translations of the pelvis and two ankles.
// Keep the displacement constant through each stance on the ground plane.
function fitStride(rows,hz,bend) {
  const n=rows.length;
  const tracks=[0,13,21].map((index,j)=>{
    const values=rows.map(row=>row[index]);
    const groups=[];
    const floor=j ? rows.map(row=>row[index].y-soles[sides[j-1][0]](row[index-2],row[index-1])) : [];
    const start=floor.findIndex(h=>h>contactGap);
    if(j && start>=0) for(let k=start+1;k<start+n;k++) {
      if(floor[k%n]>contactGap) continue;
      const contact=[k%n];
      while(floor[(k+1)%n]<=contactGap) contact.push((++k)%n);
      groups.push(contact);
    }
    const blank=()=>rows.map(()=>v());
    return {values,groups,delta:blank(),prev:blank(),gradient:blank(),floor};
  });
  const [root,...feet]=tracks;
  const legs=feet.map((foot,k)=>{
    const side=sides[k][0],knee=rest[side+"Leg"];
    const radius=knee.distanceTo(hip(side))+knee.distanceTo(pivot(side))-bend;
    const baseVector=rows.map((row,i)=>sub(hip(side),base).applyQuaternion(row[1])
      .add(row[0]).sub(foot.values[i]));
    return {foot,baseVector,radius};
  });
  // Accelerated projected gradient on a quadratic fidelity and curvature
  // cost plus distance to each reachable ball. Smooth the absolute
  // pelvis path. Preserve more of the vertical ankle acceleration than
  // the horizontal acceleration as the foot rolls over the ball.
  const smoothRoot=(.039*hz)**4,smoothFoot=(.033*hz)**4;
  const reach=155,step=1/(16*Math.max(smoothRoot,smoothFoot)+3*reach+7);
  const a=v(),b=v();
  const passes=550;
  for(let pass=0;pass<passes;pass++) {
    for(const {values,delta,gradient} of tracks) {
      const hips=values===root.values;
      for(let i=0;i<n;i++) gradient[i].copy(delta[i]).multiplyScalar(hips ? 6.5 : 1);
      for(let i=0;i<n;i++) {
        const left=(i+n-1)%n,right=(i+1)%n;
        a.copy(delta[left]).add(delta[right]).addScaledVector(delta[i],-2);
        b.copy(values[left]).add(values[right]).addScaledVector(values[i],-2);
        if(!hips) {
          b.x*=.82;
          b.z*=.82;
          b.y*=.24;
        }
        a.add(b);
        a.multiplyScalar(hips ? smoothRoot : smoothFoot);
        gradient[i].addScaledVector(a,-2);
        gradient[left].add(a);
        gradient[right].add(a);
      }
    }
    for(const {foot,radius,baseVector} of legs) for(let i=0;i<n;i++) {
      a.copy(baseVector[i]).add(root.delta[i]).sub(foot.delta[i]);
      const length=a.length();
      if(length<=radius) continue;
      a.multiplyScalar(reach*(1-radius/length));
      root.gradient[i].add(a);
      foot.gradient[i].sub(a);
    }
    for(const {delta,gradient,groups,prev,floor} of tracks) {
      for(let i=0;i<n;i++) {
        delta[i].addScaledVector(gradient[i],-step);
        if(floor.length) delta[i].y=Math.max(0,delta[i].y);
      }
      for(const ids of groups) {
        a.setScalar(0);
        for(const i of ids) a.add(delta[i]);
        a.divideScalar(ids.length).setY(0);
        for(const i of ids) delta[i].copy(a);
      }
      if(pass+1===passes) continue;
      for(let i=0;i<n;i++) {
        b.copy(delta[i]);
        delta[i].addScaledVector(a.subVectors(b,prev[i]),pass/(pass+3));
        prev[i].copy(b);
      }
    }
  }
  for(const {values,delta} of tracks) for(let i=0;i<n;i++) values[i].add(delta[i]);
}


// Match position and velocity through the wrap using samples from both
// ends. Preserve the middle of the recording, including left/right timing.
function loop(rows,width) {
  const n=rows.length-width;
  return rows.slice(0,n).map((row,i)=>i<width ?
    combine(rows[n+i],row,smoothstep(i,0,width)):row);
}

function flat(s,sign,width=.127) {
  const foot=yaw(sign*.10);
  return {foot,toes:foot,ankle:v(sign*width,soles[s](foot,foot),.012)};
}

function standing(id,start,end,width=11,prop=false) {
  const frames=take(id).slice(start,end);
  const origin=frames.reduce((sum,frame)=>sum.add(frame.p.LeftFoot).add(frame.p.RightFoot),v())
    .multiplyScalar(.5/frames.length);
  const rows=frames.map(frame=>{
    const {p}=frame;
    const root=sub(p.Hips,origin).add(v(0,.104,-.03));
    const crate=prop ? mix(p.LeftHand,p.RightHand,.5).sub(p.Hips).add(root).add(v(0,.036,.072)):undefined;
    return pose(frame,root,(s,sign)=>flat(s,sign,prop ? .16 : .127),crate);
  });
  return smooth(loop(rows,width));
}

// Mark the middle of each stance from the minimum horizontal speed of
// the heel and toe markers. Remove travel but retain pelvic sway. The
// same stride distance drives the ground projection and the foot test.
function gait(id,heading,start,count,centers,{run=false,box=false,scale=1}={}) {
  const data=take(id,heading,scale);
  // Joint axes differ across the two BVH skeletons. The second rig's
  // spine points along X at rest. Compute rotations relative to the
  // standing calibration before fitting the shoulders and knee poles.
  if(id.startsWith("Male1_")) {
    for(const {q} of data) for(const [bone,bind] of reference) q[bone].multiply(bind);
  }
  const frames=data.slice(start,start+count+1);
  const drift=sub(frames.at(-1).p.Hips,frames[0].p.Hips);
  const speed=drift.z/count;
  const detrend=(key,f)=>data[f].p[key].clone().addScaledVector(drift,-(f-start)/count);
  const center=frames.slice(0,-1).reduce((sum,_,i)=>sum.add(detrend("Hips",i+start)),v()).divideScalar(count);
  const anchors=[];
  for(let i=0;i<2;i++) {
    const s=sides[i][0],key=s+"Foot";
    anchors.push(centers[i].map(f=>{
      const origin=detrend(key,f);
      return {f,origin,rest:data[f].q[key].clone().invert()};
    }));
  }
  center.y=anchors.flat().reduce((sum,c)=>sum+c.origin.y,0)/anchors.flat().length;
  // Half-duration of the support interval in 30 Hz samples. Delay
  // release slightly in the second run to match its flatter footfall.
  const contact=run ? (id.startsWith("Male1_") ? 2.21 : 2.05) : speed<0 ? 11.6 : 10.8;
  const at=f=>{
    const frame=data[f];
    const root=sub(detrend("Hips",f),center);
    root.y+=run ? .094 : .098;
    const crate=box ? mix(frame.p.LeftHand,frame.p.RightHand,.5).sub(frame.p.Hips).add(root).add(v(0,.04,.065)):undefined;
    return pose(frame,root,(s,sign)=>{
      const pos=sub(detrend(s+"Foot",f),center);
      const marks=anchors[sign===1?0:1];
      const dt=c=>MathUtils.euclideanModulo(f-c.f+count/2,count)-count/2;
      const nearest=marks.reduce((a,b)=>Math.abs(dt(a))<Math.abs(dt(b))?a:b);
      const offset=dt(nearest);
      const joint=frame.q[s+"Foot"].clone().multiply(nearest.rest);
      const forward=v(0,0,1).applyQuaternion(joint);
      const side=v(1,0,0).applyQuaternion(joint);
      const flight=smoothstep(Math.abs(offset),contact-.4,contact+(run?2.3:3.6));
      // Hold the heading through double contact. Swiveling on the
      // heel while the forefoot touches causes opposing lateral slips.
      const swivel=smoothstep(flight,.16,.96);
      const heading=yaw(sign*.065+swivel*clamp(Math.atan2(-side.z,side.x),-.33,.33));
      const measured=clamp(Math.atan2(-forward.y,forward.z),-.49,1.48);
      const rock=speed<0 ? -offset : offset;
      const roll=run ? .71*smoothstep(offset,.76,3.82) :
        -.295*(1-smoothstep(rock,-11.8,-7.8))+.77*smoothstep(rock,6.4,12.1);
      const flex=MathUtils.lerp(roll,measured,flight);
      const foot=heading.clone().multiply(pitch(flex));
      const toes=heading.clone().multiply(pitch(flex<0?flex:flex*flight));
      // Roll around the heel on landing, then the ball of the foot on
      // push-off. The toe stays flat while the ankle travels over it.
      const pivot=flex<0?v(0,-.071,-.028):v(.005*sign,-.063,.118);
      const rollShift=sub(pivot.clone().applyQuaternion(heading),pivot.applyQuaternion(foot));
      const floor=soles[s](foot,toes);
      const reach=sub(nearest.origin,center).add(v(0,0,-offset*speed)).add(rollShift);
      const spread=run ? .034 : .043;
      const tread=mix(reach,pos,flight);
      tread.x=sign*(spread+Math.max(-.002,sign*tread.x*.70));
      const clearance=pos.y-reach.y+.072-floor+rollShift.y;
      tread.y=floor+flight*Math.max(run ? .044 : .012,clearance-(run ? .031 : 0));
      return {ankle:tread,foot,toes};
    },crate);
  };
  const rows=Array.from({length:count},(_,i)=>{
    const f=i+start,width=run?3:4;
    if(i<width) return combine(at(f+count),at(f),smoothstep(i,-width,width));
    if(i>=count-width) return combine(at(f),at(f-count),smoothstep(i,count-width,count+width));
    return at(f);
  });
  return {rows:smooth(rows,run ? .23 : .28),distance:drift.z};
}

// Isolate the take-off and landing of a running broad jump. A vertical
// jump keeps its recorded arm swing and trunk flexion. The feet stay on
// the spot, and the pelvis follows a ballistic arc between contacts.
function jump(idle) {
  const takeoff=40,land=53;
  const data=take("C20_RunToJumpToWalk",2.356);
  const rows=Array.from({length:72},(_,i)=>{
    const t=i+10;
    const frame=data[clamp(t,31,60)];
    const u=clamp((t-takeoff)/(land-takeoff),0,1);
    const inAir=t>takeoff&&t<land;
    const elapsed=u*(land-takeoff)/30;
    const y=frame.p.Hips.y-.029;
    const arc=MathUtils.lerp(.973,.901,u)+4.905*elapsed*((land-takeoff)/30-elapsed);
    const landing=land+5;
    const settle=.66;
    const h=Math.min(1,(t-land)/(landing-land));
    const absorb=MathUtils.lerp(.901,settle,h*(2-h));
    const height=inAir ? arc : t<=takeoff ? y+.032 : t<=landing ? absorb : y;
    const z=-.135*(1-smoothstep(height,.59,.997));
    const root=v((frame.p.Hips.x-.13)*.35,height,z);
    const body=pose(frame,root,(s,sign)=>{
      const gap=smoothstep(t,38,44)*(1-smoothstep(t,47,53));
      const angle=.82*smoothstep(t,36,42)*(1-smoothstep(t,46,51));
      const foot=yaw(sign*.1).multiply(pitch(angle));
      const toes=yaw(sign*.1).multiply(pitch(angle*gap));
      const ankle=v(sign*.127,soles[s](foot,toes),.012);
      const pad=v(sign*.005,-.063,.118);
      const advance=sub(pad.clone().applyQuaternion(yaw(sign*.1)),pad.applyQuaternion(foot));
      ankle.x+=advance.x;
      ankle.z+=advance.z+smoothstep(t,40,44)*gap*(frame.p[s+"Foot"].z-frame.p.Hips.z)*.48;
      ankle.y+=Math.max(0,arc-.973)*Number(inAir)+gap*.045;
      return {ankle,foot,toes};
    });
    return combine(idle,body,smoothstep(t,14,32)*(1-smoothstep(t,58,76)));
  });
  return smooth(smooth(rows,.43),.51);
}

// Combine the descent and pickup from two takes at their lowest grip.
// On the approach and return, constrain the prop between the hands.
function pickup() {
  const setDown=take("A06_LiftBox").slice(136,208);
  const pickUp=take("A05_PickUpBox").slice(74,165);
  const posture=frame=>{
    const {p}=frame;
    const root=sub(p.Hips,mix(p.LeftFoot,p.RightFoot,.5)).add(v(0,.103,-.02));
    const crate=mix(p.LeftHand,p.RightHand,.5).sub(p.Hips).add(root).add(v(0,.041,.058));
    const low=1-smoothstep(root.y,.47,.83);
    crate.y=MathUtils.lerp(crate.y,.155,low);
    crate.x*=.48;
    crate.z=MathUtils.lerp(crate.z,.5,low);
    return pose(frame,root,(s,sign)=>flat(s,sign,.186),crate);
  };
  const a=setDown.map(posture),b=pickUp.map(posture);
  const rows=a.slice(0,-18).concat(b.map((r,i)=>i<18?combine(a[a.length-18+i],r,smoothstep(i,0,17)):r));
  return smooth(loop(rows,14),.57);
}

const neutral=take("Male1_A1_Stand")[0];
const across=sub(neutral.p.LeftUpLeg,neutral.p.RightUpLeg);
const heading=Math.atan2(-across.z,across.x);
const reference=["Hips","Spine","Spine1","Neck","Head"].map(id=>
  [id,neutral.q[id].clone().invert().multiply(yaw(heading))]);
const palms=[handReference(take("A01_Stand")[0]),handReference(neutral)];
const idle=standing("A01_Stand",0,91,10);
// Same 30 Hz D3 take as talk. Reserve half a second for the cyclic
// overlap. The two short centered passes reduce high-frequency marker
// jitter without shifting the hand accents or shifting an ankle.
function conversation(start,end) {
  const rows=standing("D3_ConversationGestures",start,end,15);
  // The palms turn up together in the shrug. Keep the measured wrist
  // swing but ease axial roll near the rig's 1.18-radian cuff limit.
  for(const [side,sign] of sides) {
    const j=sign>0 ? 10 : 18;
    const along=axis(rest[side+"ForeArm"],rest[side+"Hand"]);
    for(const row of rows) {
      const q=row[j-1].clone().invert().multiply(row[j]);
      const spin=q.x*along.x+q.y*along.y+q.z*along.z;
      const angle=2*Math.atan2(q.w<0 ? -spin : spin,Math.abs(q.w));
      const extra=Math.abs(angle)-1;
      if(extra>0) row[j].multiply(turn(along,Math.sign(angle)*(.17*Math.tanh(extra/.17)-extra)));
    }
  }
  return smooth(smooth(rows,.36),.36);
}
const tracks={
  walk:gait("B03_Walk1",2.352,50,75,[[65,103],[46,84]]),
  run:gait("C03_Run",.815,4,22,[[9],[20]],{run:true}),
  jump:{rows:jump(idle[0])},
  idle:{rows:idle},
  scan:{rows:standing("A04_Look",372,499,12)},
  talk:{rows:standing("D3_ConversationGestures",1083,1210,12)},
  carry:gait("B20_WalkWithBox",2.406,47,37,[[62],[43]],{box:true}),
  pickup:{rows:pickup()},
  hoist:{rows:standing("A06_LiftBoxT2",53,212,15,true)},
  // Grade the second performer by the hip to support-ankle separation.
  // Keep the second take's timing, lateral shift and arm carriage.
  brisk:gait("Male1_B3_Walk",2.357,44,68,[[57,91],[73,107]],{scale:.895}),
  sprint:gait("Male1_C03_Run",.806,8,20,[[20],[11]],{run:true,scale:.929}),
  backwards:gait("B05_WalkBackwards",5.508,170,79,[[194,233],[172,214]]),
  explain:{rows:conversation(603,735)},
  shrug:{rows:conversation(839,994)},
  listen:{rows:conversation(279,383)},
  lean:{rows:conversation(719,851)},
};

// Increase the rate of the contact solve for short stances. Interpolate
// the recorded channels before fitting, including the last-to-first gap.
function substeps(rows,count) {
  const n=rows.length;
  return Array.from({length:n*count},(_,j)=>{
    const i=Math.floor(j/count),t=j/count-i;
    const a=rows[(i+n-1)%n],b=rows[i],c=rows[(i+1)%n],d=rows[(i+2)%n];
    return b.map((x,k)=>{
      if(!t) return x;
      if(x.isQuaternion) return blend(x,c[k],t);
      const q=(1-t)*t/2;
      return mix(x,c[k],t*t*(3-2*t)).addScaledVector(sub(c[k],a[k]),q*(1-t))
        .addScaledVector(sub(d[k],x),-q*t);
    });
  });
}

// Two circular passes use 1, 4, 6, 4, 1 weights at the source rate.
// Filter once in world space and once relative to the forearm. The
// former reduces marker noise on a dangling hand. The latter follows
// a fast swing without bending the wrist to catch up.
function steadyHands(rows) {
  const wrists=[10,18];
  const blur=samples=>smooth(smooth(samples,.5),.5);
  const free=blur(rows.map(row=>wrists.map(k=>row[k])));
  const local=blur(rows.map(row=>wrists.map(k=>row[k-1].clone().invert().multiply(row[k]))));
  rows.forEach((row,i)=>{
    wrists.forEach((k,j)=>{
      const held=row[k-1].clone().multiply(local[i][j]);
      row[k]=blend(held,free[i][j],.5);
    });
  });
}

// Quantize the unit quaternions, pole directions and positions in metres.
// Gzip each collection once so a profile edit never fetches a clip.
const values={};
for(const [key,{rows:source,distance=0}] of Object.entries(tracks)) {
  const count=key==="run" || key==="sprint" ? 4 : distance ? 2 : 1;
  if(!source.some(row=>row.at(-1).y>0)) steadyHands(source);
  const rows=count===1 ? source : substeps(source,count);
  if(distance || key==="jump") {
    plant(rows,distance,"Left",11,5*count);
    plant(rows,distance,"Right",19,5*count);
  }
  // The second run has a steeper heel strike. Keep more knee flexion
  // in reserve for moving the pelvis over the supporting foot.
  if(distance) fitStride(rows,30*count,key==="sprint" ? .024 : .009);
  const frames=rows.map(row=>row.flatMap(vector=>vector.toArray().map(x=>{
    assert.ok(Number.isFinite(x)&&Math.abs(x)<3.2767,key);
    return Math.round(10000*x);
  })));
  values[key]={rate:30*count,distance:Math.round(10000*distance),frames};
  console.log(key,frames.length,frames[0].length,(distance/(frames.length/(30*count))).toFixed(2)+" m/s");
}
writeFileSync(new URL("motion.bin",path),gzipSync(JSON.stringify(values),{level:9}));
