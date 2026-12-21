import { gripRadius } from "../../apps/web/src/npc/fitness-kinetic-party-pose.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Float32BufferAttribute, MathUtils, Matrix4, Vector3, Vector4, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { headGesture } from "../../apps/web/src/npc/fitness-gesture.ts";
import { pathFor, posesFor } from "../../apps/web/src/npc/fitness-inertia.ts";
import { compatible, dimensions, mouthReach } from "../../apps/web/src/npc/fitness-kinetic-mouth.ts";
import { handPoint } from "../../apps/web/src/npc/fitness-hand-rig.ts";
import { handSurface } from "../../apps/web/src/npc/fitness-fingers.ts";
import { wristMotion } from "../../apps/web/src/npc/fitness-wrist.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { movements, profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const vector=()=>new Vector3();

async function actor() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const captures=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,captures),head=headGesture(scene);
  const skin=scene.getObjectByName("Human") as SkinnedMesh;
  const mouth=mouthReach(scene);
  const p=profile(0,0);
  mouth.fit(p);
  return {scene,skin,captures,pose,head,mouth,p};
}

it("targets the fitted lip on either side and preserves free movement, reach length, and loop continuity",async()=>{
  const {scene,captures,pose,head,mouth}=await actor();
  const origin=vector(),q=vector();
  const point=(name:string)=>scene.getObjectByName(name)!.getWorldPosition(vector());
  const joint=(name:string)=>scene.getObjectByName(name)!;
  for(const key of [-1,0,9,1.25,NaN])assert.equal(mouth.plan(key,1,"idle",2.4),undefined);
  assert.equal(mouth.plan(1,-1,"idle",2.4),undefined);
  assert.equal(mouth.plan(1,0,"idle",0),undefined);
  for(const motion of movements) {
    if(!compatible(motion))assert.equal(mouth.plan(2,1,motion,3),undefined);
  }
  for(const held of ["carry","hoist","pickup","table","cat","hero","heels"]) assert.equal(compatible(held),false);
  for(const [i,motion] of ["idle","walk","explain","talk","listen","scan","lean","shrug"].entries()) {
    const duration=captures.get(motion)!.seconds;
    for(let side=0;side<2;side++) {
      const kind=1+(i+side*3)%5,gesture=head[(i+side)%5]!;
      const plan=mouth.plan(kind,side,motion,duration)!;
      assert.ok(plan);
      const self=side ? "Right" : "Left",other=side ? "Left" : "Right";
      const line=(name:string)=>self+name;
      const sampleAt=(phase:number)=>{
        pose(motion,sample(motion,phase),.86,0);
        gesture.apply(phase,duration);
        const free=joint(other+"Hand").quaternion.clone(),ankle=point("LeftFoot");
        plan.apply(phase);
        scene.updateMatrixWorld(true);
        assert.ok(joint(other+"Hand").quaternion.equals(free));
        assert.ok(point("LeftFoot").distanceTo(ankle)<1e-7);
        return plan.state;
      };
      const first=sampleAt(0).prop.clone(),middle=sampleAt(.481).prop.clone();
      const before=sampleAt(.182);
      assert.equal(before.contact,0);
      const occluded=sampleAt(.481);
      assert.equal(occluded.contact,1);
      assert.ok(occluded.prop.equals(middle));
      assert.ok(occluded.kind===kind && occluded.side===side);
      assert.equal(occluded.grip,1);
      const matrix=occluded.prop.clone(),headBefore=joint("Head").quaternion.clone();
      plan.apply(.481);
      assert.ok(joint("Head").quaternion.equals(headBefore));
      assert.ok(occluded.prop.equals(matrix));
      const late=sampleAt(.724);
      if(kind<4)assert.ok(late.exhale>.85 && late.inhale===0 && late.grip===1);
      else assert.ok(late.grip===0 && late.exhale===0);
      assert.ok(sampleAt(1).prop.equals(first));
      let prior:Vector3|undefined;
      for(let f=0;f<=48;f++) {
        const s=sampleAt(f/48),note=[motion,kind,side,f].join(" ");
        assert.ok(s.prop.elements.every(Number.isFinite),note);
        assert.ok(Math.abs(s.prop.determinant()-1)<1e-5,note);
        if(s.contact>.98) assert.ok(origin.setFromMatrixPosition(s.prop).distanceTo(s.lip)<.00015,note);
        const wrist=point(line("Hand")),elbow=point(line("ForeArm")),shoulder=point(line("Arm"));
        const lower=wrist.clone().sub(elbow),upper=elbow.clone().sub(shoulder);
        assert.ok(Math.abs(upper.length()-joint(line("ForeArm")).position.length())<1e-6,note);
        assert.ok(Math.abs(lower.length()-joint(line("Hand")).position.length())<1e-6,note);
        assert.ok(MathUtils.radToDeg(upper.angleTo(lower))<156,note);
        assert.ok(MathUtils.radToDeg(lower.angleTo(point(line("HandMiddle1")).sub(wrist)))<55,note);
        if(prior)assert.ok(prior.distanceTo(elbow)*48/duration<2.3,note);
        prior=elbow;
        q.set(0,0,dimensions(kind).grip).applyMatrix4(s.prop).applyMatrix4(scene.matrixWorld);
        assert.ok(q.distanceTo(point(line("HandIndex2")))<.074,note);
      }
    }
  }
});

it("routes the same hand into the sampled path, retaining exact seeks and independent cached plans",async()=>{
  const {scene,skin,captures,pose,head,mouth,p}=await actor();
  const gesture=head[1]!,clip=captures.get("walk")!,name="walk";
  const track=(kind:number,side=0)=>{
    const plan=mouth.plan(kind,side,name,clip.seconds);
    const path=pathFor(scene,pose,name,0,clip.distance,undefined,clip.seconds,gesture,clip.seconds,plan);
    return {path,plan,rig:posesFor(path)!};
  };
  const base=track(0),left=track(2),right=track(2,1);
  assert.notEqual(left.path,base.path);
  assert.notEqual(left.path,right.path);
  assert.notEqual(left.path,track(4).path);
  assert.equal(track(2).path,left.path);
  const matrix=new Matrix4();
  for(const k of [31,63,46,2,46]) {
    const t=k/96;
    pose(name,sample(name,t),.86,0);
    gesture.apply(t,clip.seconds);
    left.plan!.apply(t);
    scene.updateMatrixWorld(true);
    for(const bone of ["Head","Neck","LeftArm","LeftForeArm","LeftHand","RightHand"]) {
      const i=skin.skeleton.bones.findIndex(b=>b.name===bone);
      matrix.multiplyMatrices(skin.skeleton.bones[i]!.matrixWorld,skin.skeleton.boneInverses[i]!);
      const frame=left.rig.frames[k]![left.rig.indices.get(bone)!]!;
      assert.ok(frame.elements.every((n,j)=>Math.abs(n-matrix.elements[j]!)<1e-6),bone+" "+k);
    }
  }
  // A wider torso must not inherit a cached hand path from a previous body.
  mouth.fit({...p,chest:3,build:2,adiposity:4});
  assert.notEqual(track(2).path,left.path);

  // Look down and sideways on the return sweep. Crossing the sternum
  // with a raised forearm is most likely on this side of Scan. The
  // envelope reproduces a broad test torso in the upper spine frame.
  const scan=mouth.plan(4,1,"scan",captures.get("scan")!.seconds)!;
  const spine=skin.skeleton.bones.findIndex(b=>b.name==="Spine2");
  const elbow=scene.getObjectByName("RightForeArm")!,wrist=scene.getObjectByName("RightHand")!;
  const size=vector(),point=vector(),upper=vector(),lower=vector();
  for(const mode of [2,3])for(let f=22;f<=31;f++) {
    const t=f/48;
    pose("scan",sample("scan",t),.86,0);
    head[mode]!.apply(t,captures.get("scan")!.seconds);
    scan.apply(t);
    scene.updateMatrixWorld(true);
    matrix.copy(skin.skeleton.boneInverses[spine]!).invert().multiply(skin.skeleton.bones[spine]!.matrixWorld.clone().invert());
    upper.setFromMatrixPosition(elbow.matrixWorld).applyMatrix4(matrix);
    lower.setFromMatrixPosition(wrist.matrixWorld).applyMatrix4(matrix);
    for(let k=0;k<=16;k++) {
      const r=.044-.018*k/16;
      point.lerpVectors(upper,lower,k/16);
      point.y-=1.298;point.z-=.047;
      point.divide(size.set(.198+r,.16+r,.167+r));
      assert.ok(point.length()>1.018,"forearm on chest "+[mode,f,k,point.length()]);
    }
  }
});


it("holds narrow articles and a handle between the pads of each detailed hand",async()=>{
  const {scene,skin,captures,pose,mouth,p}=await actor();
  const base=skin.geometry;
  const rest=base.getAttribute("position");
  const stations=new Float32BufferAttribute(new Float32Array(rest.count*3),3);
  for(let j=0;j<rest.count;j++)stations.setXYZ(j,rest.getX(j),rest.getY(j),rest.getZ(j));
  base.setAttribute("headRest",stations);
  base.setAttribute("baseCut",new Float32BufferAttribute(new Float32Array(rest.count*2),2));
  const hand=handSurface(skin,scene,{value:new Vector4()},wristMotion(skin));
  hand.fit(p);
  const point=vector(),relative=new Matrix4();
  for(const side of [0,1])for(let kind=1;kind<=6;kind++) {
    const t=.476,motion="idle";
    pose(motion,sample(motion,t),.86,0);
    const hold=mouth.plan(kind,side,motion,captures.get(motion)!.seconds)!;
    hold.apply(t);
    scene.updateMatrixWorld(true);
    hand.move(true,motion);
    const mesh=hand.mesh!,samplePoint=handPoint(mesh),id=mesh.geometry.getAttribute("phalange");
    relative.multiplyMatrices(scene.matrixWorld,hold.state.prop).invert().multiply(mesh.matrixWorld);
    const {radius,length}=dimensions(kind);
    const min=[1,1,1,1,1];
    for(let i=0;i<id.count;i++) {
      const digit=id.getW(i)-side*5;
      if(digit<0 || digit>4)continue;
      samplePoint(i,point).applyMatrix4(relative);
      if(kind===6) {
        const shaft=Math.hypot(point.x,point.z)-gripRadius;
        min[digit]=Math.min(min[digit]!,Math.max(Math.abs(point.y)-.049,shaft));
        continue;
      }
      const end=Math.min(point.z,length-point.z);
      if(end<-.001)continue;
      // The mouthpiece narrows before the fingers. Measure the straight
      // grip and the curved sides of the two smaller transfers.
      const pouch=MathUtils.smoothstep(end/length,.08,.281);
      const x=kind===5?.00515*(.97+.16*pouch):radius;
      const y=kind===4?.0024:kind===5?.00515*(.07+.66*pouch):radius;
      const radial=Math.hypot(point.x*y/x,point.y)-y;
      min[digit]=Math.min(min[digit]!,Math.max(-end,radial));
    }
    const opposed=kind===6?[0,1,2,3,4]:kind<3?[1,2]:[0,1],report=[kind,side,...min].join(" ");
    for(const digit of opposed)assert.ok(Math.abs(min[digit]!)<.00065,report);
    assert.ok(Math.min(...min)>-.00065,report);
  }
});

it("keeps the held prop aligned with either wrist and out of the jaw and breath channels",async()=>{
  const {scene,pose,mouth,captures}=await actor();
  const point=(name:string)=>scene.getObjectByName(name)!.getWorldPosition(vector());
  for(const name of ["walk","idle","listen"])for(const kind of [6,7,8])for(const side of [0,1]) {
    const s=side?"Right":"Left";
    const clip=captures.get(name)!,motion=mouth.plan(kind,side,name,clip.seconds)!;
    const prop=new Matrix4(),first=prop.clone();
    let last:Vector3|undefined;
    for(let frame=0;frame<=32;frame++) {
      const t=frame/32;
      pose(name,sample(name,t),.86,0);
      motion.apply(t);
      scene.updateMatrixWorld(true);
      const {state}=motion;
      assert.equal(state.grip,1);
      assert.equal(state.contact+state.jaw+state.inhale+state.exhale+state.chewing,0);
      prop.multiplyMatrices(scene.matrixWorld,state.prop);
      const wrist=point(s+"Hand"),elbow=point(s+"ForeArm"),arm=point(s+"Arm");
      const lower=wrist.sub(elbow),upper=elbow.sub(arm);
      assert.ok(lower.angleTo(vector().set(0,0,1).transformDirection(prop))<.75);
      assert.ok(lower.angleTo(upper)<2.65);
      const contact=vector().setFromMatrixPosition(prop);
      assert.ok(Math.abs(contact.distanceTo(point(s+"Hand"))-.0989)<.0001);
      if(last)assert.ok(last.distanceTo(contact)<.115);
      last=contact;
      if(frame===0)first.copy(prop);
    }
    assert.ok(prop.elements.every((v,i)=>Math.abs(v-first.elements[i]!)<1e-6));
  }
});
