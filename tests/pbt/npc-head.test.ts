import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { sharedMorphs } from "../../apps/web/src/npc/fitness-morph.ts";
import { Float32BufferAttribute, MeshDepthMaterial, MeshStandardMaterial, type DataArrayTexture, BufferGeometry, Triangle, type WebGLProgramParametersWithUniforms, Matrix4, Mesh, SkinnedMesh, Quaternion, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining, shapeChannels } from "../../apps/web/src/npc/fitness-body.ts";
import { parseHead, bindHead, addPortraits } from "../../apps/web/src/npc/fitness-head.ts";
import { facePerformance } from "../../apps/web/src/npc/fitness-voice.ts";
import { eyewearFit } from "../../apps/web/src/npc/fitness-eyewear.ts";
import { actorScale } from "../../apps/web/src/npc/fitness-physique.ts";
import { armSection } from "../../apps/web/src/npc/fitness-muscle-arm.ts";
import { forearmStation } from "../../apps/web/src/npc/fitness-forearm.ts";
import { handPalette, handPoint } from "../../apps/web/src/npc/fitness-hand-rig.ts";
import { neckMotion } from "../../apps/web/src/npc/fitness-neck.ts";
import { eyeTrack } from "../../apps/web/src/npc/fitness-gaze.ts";
import { bandLine, trackerTop } from "../../apps/web/src/npc/fitness-patterns.ts";
import { frontSites, sampleSite } from "../../apps/web/src/npc/fitness-fibres.ts";
import { lashRoots, eyelids } from "../../apps/web/src/npc/fitness-lids.ts";
import type { NeutralSurfaces } from "../../apps/web/src/npc/fitness-surface.ts";
import { jointAngles } from "../../apps/web/src/npc/fitness-joints.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { crate } from "../../apps/web/src/npc/fitness-crate.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { headAngles, headGesture, headMovements } from "../../apps/web/src/npc/fitness-gesture.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const unpack=(name:string)=>Uint8Array.from(gunzipSync(file(name))).buffer;
const head=addPortraits(parseHead(unpack("head.bin")),unpack("portraits.bin"));

it("checks each scan landmark field against the skin topology before binding it",()=>{
  const base=parseHead(unpack("head.bin"));
  assert.throws(()=>addPortraits(base,unpack("head.bin")),/format/);
  assert.throws(()=>addPortraits({...base,skin:base.skin+1},unpack("portraits.bin")),/topology/);
  for(const index of [0,3,6,7]) {
    const bytes=unpack("portraits.bin");
    const block=addPortraits(base,bytes).blocks.get("surface:"+index)!;
    assert.ok(block instanceof Int16Array && block.length>1000);
    block[2]=2000;
    assert.throws(()=>addPortraits(base,bytes),/displacement/);
    assert.equal(base.blocks.has("surface:"+index),false);
  }
});
const training=parseTraining(unpack("training.bin"));

async function adult() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const meshes=scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const part=(ending:string)=>meshes.find(m=>!Array.isArray(m.material) && m.material.name.endsWith(ending))!;
  return {scene,skin:part(".body"),teeth:part("teeth_base"),brows:part("eyebrows_02"),lashes:part("eyelashes_02")};
}

it("rejects invalid shape vertices, corrupt barycentric weights, and out-of-range triangles",()=>{
  assert.throws(()=>parseHead(unpack("training.bin")),/format/);
  assert.throws(()=>parseHead(unpack("head.bin").slice(0,800)),/Truncated/);
  for(const name of ["face:1","sound:press","sound:arch","triangle:","weights:"]) {
    const bytes=unpack("head.bin"),data=parseHead(bytes);
    const [,block]=[...data.blocks].find(([key])=>key.startsWith(name))!;
    if(block instanceof Uint8Array) block.fill(255,0,2);
    else if(block instanceof Int16Array) block[0]=-1;
    else if(block instanceof Uint16Array) block[0]=data.vertices;
    else assert.fail("Unexpected block");
    assert.throws(()=>parseHead(bytes),/head (vertex|attachment)/);
  }
});

it("preserves lid, lip, and nose orientation on combinations that folded the head surface",async()=>{
  const {skin,brows,lashes}=await adult();
  const g=skin.geometry,binding=bindHead(head,g),position=g.getAttribute("position");
  const offsets=binding.attachment("Human.body",position.count)!();
  const channels=shapeChannels(training,skin,"skin");
  const point=(i:number)=>new Vector3().fromBufferAttribute(position,i);
  const original=Array.from({length:position.count},(_,i)=>point(i));
  const edited=original.map(p=>p.clone());
  const triangles=g.index!;
  const u=new Vector3(),v=new Vector3(),normal=new Vector3();
  const cross=(a:Vector3,b:Vector3,c:Vector3)=>u.subVectors(b,a).cross(v.subVectors(c,a));
  for(const test of [
    {face:0,eyelids:1},
    {face:2,age:3,chin:3,bridge:3,eyelids:1,brows:2,asymmetry:2,expression:3,jaw:3,lips:1,nose:1},
    {face:4,age:3,chin:2,eyelids:1,brows:2,expression:7,nose:3},
    {face:3,age:1,chin:2,bridge:3,eyelids:2,brows:3,expression:6,cheeks:1,lips:3,nose:1},
    {face:7,cheeks:3,lips:3,jaw:3,expression:5},
    {face:6,brows:3,ears:3,age:3,eyelids:4,bridge:4,expression:7,asymmetry:3},
  ]) for(const sex of [0,1]) {
    const p={...profile(0,0),...test,sex};
    binding.apply(p);
    for(let i=0;i<position.count;i++) {
      const d=edited[i]!.fromArray(offsets,i*3);
      assert.ok(d.length()<.034);
      edited[i]!.add(original[i]!).addScaledVector(v.fromArray(channels,i*9),sex);
      if(original[i]!.y<1.5) assert.equal(offsets[i*3],0);
    }
    for(let i=0;i<triangles.count;i+=3) {
      const a=triangles.getX(i),b=triangles.getX(i+1),c=triangles.getX(i+2);
      if(original[a]!.y<1.5) continue;
      normal.copy(cross(original[a]!,original[b]!,original[c]!));
      if(normal.lengthSq()<1.6e-13) continue;
      assert.ok(normal.dot(cross(edited[a]!,edited[b]!,edited[c]!))>0,
        "Head triangle "+i/3+" in profile "+p.face+" on rig "+sex);
    }
  }
  for(const mesh of [brows,lashes]) {
    if(Array.isArray(mesh.material)) assert.fail();
    const update=binding.attachment(mesh.material.name,mesh.geometry.getAttribute("position").count)!;
    const p={...profile(1,0),eyelids:2,brows:1};
    binding.apply(p);
    const first=update().slice();
    assert.ok(first.some(x=>Math.abs(x)>.00012));
    binding.apply({...p,brows:2,eyelids:1});
    assert.notDeepEqual(update(),first);
    binding.apply(p);
    assert.deepEqual(update(),first);
  }
});

it("keeps edited nostrils and eyelids oriented without moving distant features",async()=>{
  const {skin}=await adult();
  const g=skin.geometry,p=g.getAttribute("position"),t=g.index!,binding=bindHead(head,g);
  const offsets=binding.attachment("Human.body",p.count)!();
  const base=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
  const channels=shapeChannels(training,skin,"skin");
  const v=new Vector3(),a=new Vector3(),b=new Vector3(),n=new Vector3();
  for(const options of [
    {face:5,age:2,forehead:2,tip:1,nostrils:1,philtrum:1,corners:2,orbit:0,opening:0,chin:0,
      bridge:4,eyelids:3,brows:0,ears:3,asymmetry:2,expression:6,jaw:0,cheeks:0,lips:3,nose:1},
    {face:6,age:2,forehead:3,tip:2,nostrils:1,philtrum:2,corners:2,orbit:2,opening:1,chin:1,
      bridge:1,eyelids:3,brows:3,ears:3,asymmetry:0,expression:6,jaw:2,cheeks:2,lips:3,nose:1},
  ]) for(const sex of [0,1]) {
    binding.apply({...profile(0,0),...options,sex});
    const before=offsets.slice();
    for(let i=0;i<p.count;i++) {
      a.copy(base[i]!).add(v.fromArray(offsets,3*i)).addScaledVector(v.fromArray(channels,9*i),sex);
      p.setXYZ(i,a.x,a.y,a.z);
    }
    binding.fit();
    for(let i=0;i<p.count;i++) {
      const movement=a.fromArray(offsets,i*3).distanceTo(v.fromArray(before,i*3));
      assert.ok(movement<.0008);
      if(base[i]!.y<1.5) assert.equal(movement,0);
    }
    for(let j=0;j<t.count;j+=3) {
      const x=t.getX(j),y=t.getX(j+1),z=t.getX(j+2);
      if(base[x]!.y<1.5) continue;
      n.crossVectors(a.subVectors(base[y]!,base[x]!),b.subVectors(base[z]!,base[x]!));
      if(n.lengthSq()<1.6e-13) continue;
      v.fromBufferAttribute(p,x);
      a.fromBufferAttribute(p,y).sub(v);
      b.fromBufferAttribute(p,z).sub(v);
      assert.ok(n.dot(a.cross(b))>0,"Fold at triangle "+j/3);
    }
  }
});

it("binds each dental arch to one bone and restores the jaw and lips after speech",async()=>{
  const {scene,skin,teeth}=await adult();
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  look.apply({...profile(0,0),gaze:1});
  const a=teeth.geometry.attributes;
  const rows=new Map<string,number>();
  for(let i=0;i<a.position!.count;i++) {
    const weights=a.skinWeight!,indices=a.skinIndex!;
    assert.equal(weights.getX(i)+weights.getY(i),1);
    for(const j of [0,1]) if(weights.getComponent(i,j)) {
      assert.equal(weights.getComponent(i,j),1);
      const key=teeth.skeleton.bones[indices.getComponent(i,j)]!.name;
      const k=rows.get(key);
      if(k===undefined || a.position!.getZ(i)>a.position!.getZ(k)) rows.set(key,i);
    }
  }
  assert.deepEqual([...rows.keys()].sort(),["Head","Jaw"]);
  const sample=(phase:number,speaking:boolean)=>{
    pose("squat",0);
    look.move(phase,"",-1,undefined,3.2,{seconds:phase*3.2,speaking});
    scene.updateMatrixWorld(true);
    const point=(name:string)=>teeth.getVertexPosition(rows.get(name)!,new Vector3());
    return {gap:point("Head").y-point("Jaw").y,values:[...skin.morphTargetInfluences!]};
  };
  const atRest=sample(.4,false);
  const open=sample(.697,true);
  assert.ok(open.gap-atRest.gap>.007);
  assert.notDeepEqual(atRest.values,open.values);
  assert.deepEqual(sample(.697,false),atRest);
  assert.deepEqual(sample(.697,true),open);
});

it("keeps the jaw and lip pressure independent through cues, expressions, and reverse seeks",async()=>{
  const {scene,skin,brows}=await adult();
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const pose=makePose(scene),joint=skin.skeleton.bones.findIndex(b=>b.name==="Head");
  const skull=new Matrix4();
  function gap(t:number) {
    pose("squat",0);
    look.move(t,"",-1,undefined,3.2,{seconds:t*3.2,speaking:true,portrait:false});
    scene.updateMatrixWorld(true);
    skull.multiplyMatrices(skin.skeleton.bones[joint]!.matrixWorld,skin.skeleton.boneInverses[joint]!).invert();
    const height=(i:number)=>skin.getVertexPosition(i,new Vector3()).applyMatrix4(skull).y;
    const weights=skin.morphTargetInfluences!;
    for(const key of ["sound:arch","browInnerUp"]) {
      const value=weights[skin.morphTargetDictionary![key]!];
      assert.ok(Number.isFinite(value));
      assert.equal(value,brows.morphTargetInfluences![brows.morphTargetDictionary![key]!]);
    }
    // Centreline at the inner edge of the two lips, in the bind topology.
    return height(520)-height(523);
  }
  for(const sex of [0,1]) for(const expression of [0,1,2,7]) {
    look.apply({...profile(0,0),sex,expression,face:3,gaze:0,age:1,style:0});
    const vowel=gap(.697);
    assert.ok(vowel>.011 && vowel<.026);
    for(const t of [.4,.729,.031]) assert.ok(Math.abs(gap(t))<.00017,"Lips apart in expression "+expression);
    assert.ok(gap(.212)<vowel);
    assert.equal(gap(.697),vowel);
  }
});

it("anticipates a rounded vowel and returns the expression to its starting pose after the phrase",()=>{
  const pose=(t:number,speaking=true)=>facePerformance(t,0,speaking,false,1,0,"talk");
  assert.deepEqual(pose(0),pose(1));
  assert.deepEqual(pose(NaN),pose(0));
  assert.ok(pose(.14).round>.018 && pose(.14).jaw<pose(.18).jaw);
  assert.ok(pose(.212).round>.6 && pose(.212).draw<pose(.263).draw);
  assert.ok(pose(.697).draw>.14 && pose(.697).breath>.1 && pose(.697).arch>.12);
  assert.deepEqual(pose(.729,false),pose(0,false));
  for(let i=0;i<1000;i++) {
    const t=i/1000,a=pose(t),b=pose(t-1),next=pose(t+.001);
    for(const key of Object.keys(a) as (keyof typeof a)[]) {
      assert.ok(Math.abs(a[key]-b[key])<1e-10,key);
      assert.ok(Math.abs(a[key]-next[key])<.079,key);
    }
  }
});

it("seats nose pads on the edited bridge and keeps all five front rims and lenses outside the face",async()=>{
  const {scene,skin}=await adult();
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const frame=scene.getObjectByName("Eyewear")!;
  for(const i of [0,1,2,3,4,17]) {
    const p={...profile(i%9,i%3),motion:1,glasses:1+i%5,face:i%8,age:i%4,bridge:i%5,
      nose:(i+1)%4,opening:i%4,orbit:i%3,brows:i%4,style:0,top:0,bottom:0};
    look.apply(p);
    assert.ok(frame.visible && frame.children.length===1 && frame.parent?.name==="Head");
    const fit=eyewearFit(skin.geometry,p.glasses);
    function gap(name:string) {
      const mesh=frame.getObjectByName(name) as Mesh;
      const v=mesh.geometry.getAttribute("position");
      let nearest=Infinity;
      for(let j=0;j<v.count;j++) {
        const x=1000*v.getX(j),y=1000*v.getY(j),z=1000*v.getZ(j);
        if(z<126 || Math.abs(x)>65) continue;
        const depth=fit.front(x,y);
        if(depth>90) nearest=Math.min(nearest,z-depth);
      }
      assert.ok(Number.isFinite(nearest));
      return nearest;
    }
    assert.ok(gap("Eyeglass frame")>.3);
    assert.ok(gap("Lenses")>1.5);
    assert.ok(Math.abs(gap("Nose pads"))<.26);
    const pair=frame.children[0]!;
    look.apply({...p,glasses:0});
    assert.ok(!frame.visible);
    look.apply(p);
    assert.ok(frame.visible && frame.children[0]===pair);
  }
});

it("fits a blink to each eye and holds the inner and outer corners in place",async()=>{
  const {skin}=await adult();
  const g=skin.geometry,p=g.getAttribute("position");
  const rest=Float32Array.from({length:p.count*3},(_,i)=>p.getComponent(Math.floor(i/3),i%3));
  const shape=bindHead(head,g);
  const offset=shape.attachment("Human.body",p.count)!;
  const channels=shapeChannels(training,skin,"skin");
  const lids=eyelids(skin);
  const weights=skin.morphTargetInfluences!;
  for(const sex of [0,1]) for(let face=0;face<8;face++) {
    shape.apply({...profile(0,0),face,sex,expression:face,eyelids:face%5,age:face%4,asymmetry:face%4});
    const d=offset();
    for(let i=0;i<p.count;i++) for(let j=0;j<3;j++)
      p.setComponent(i,j,rest[3*i+j]!+sex*channels[9*i+j]!+d[3*i+j]!);
    lids.fit();
    const at=(value:number)=>{
      for(const [key,id] of Object.entries(skin.morphTargetDictionary!))
        if(key.startsWith("eyeBlink")) weights[id]=value;
      lids.sample(value);
      return lids.eyes.map(({top,bottom})=>top.map((a,i)=>({
        gap:a.y-bottom[i]!.y,x:a.x,
      })));
    };
    const open=at(0),middle=at(.5),closed=at(1);
    for(const j of [0,1]) {
      const center=open[j]![4]!.gap;
      assert.ok(center>.004 && center<.016);
      for(let k=2;k<=8;k++) {
        const end=closed[j]![k]!.gap;
        assert.ok(Math.abs(end)<.0007,"Margin gap "+end);
        assert.ok(Math.abs(middle[j]![k]!.gap-(open[j]![k]!.gap+end)/2)<1e-6);
      }
      for(const k of [0,1,8,9]) assert.ok(Math.abs(open[j]![k]!.x-closed[j]![k]!.x)<.0004);
    }
    assert.deepEqual(at(0),open);
  }
});

it("renders the refined head once and restores both lashes and skin after switching views",async()=>{
  const {scene,skin}=await adult();
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const length=skin.geometry.drawRange.count;
  look.apply({...profile(0,0),expression:2,gaze:0,face:0,eye:0,sex:0});
  function sample(seconds:number) {
    pose("squat",0);
    look.move(.5,"",-1,undefined,3.2,{seconds,speaking:false});
    const surface=scene.getObjectByName("Portrait surface") as SkinnedMesh;
    const lashes=scene.getObjectByName("Lashes") as Mesh;
    const eyes=scene.getObjectByName("Corneas and sclerae") as Mesh;
    assert.equal(eyes.parent!.name,"Head");
    const g=eyes.geometry;
    const p=g.getAttribute("position"),rim=g.getAttribute("margin");
    const n=g.getAttribute("normal"),local=g.getAttribute("orbital");
    assert.ok(p.count===n.count && local.count===p.count && rim.count===p.count);
    const bands=new Set<number>();
    const axis=new Vector3();
    for(let i=0;i<p.count;i++) {
      assert.ok(axis.fromBufferAttribute(n,i).length()>.0001);
      assert.ok(axis.fromBufferAttribute(local,i).length()<.027);
      bands.add(rim.getZ(i));
    }
    assert.deepEqual([...bands],[0,1,2]);
    const removed=length-skin.geometry.drawRange.count;
    assert.ok(removed>0 && surface.visible && surface.geometry.index!.count>3*removed);
    const fibres=scene.getObjectByName("Brow fibres") as Mesh;
    assert.ok(fibres.visible && fibres.parent===eyes.parent);
    return [surface,lashes,eyes,fibres].map(m=>Array.from(m.geometry.getAttribute("position").array));
  }
  const open=sample(0);
  // A saccade moves both eye margins without changing the blink amount.
  const aside=sample(.69);
  assert.ok(aside[1]!.some((v,i)=>v!==open[1]![i]),"Lashes stayed fixed while looking aside");
  assert.deepEqual(sample(0),open);
  const closed=sample(1.91);
  for(const i of [0,1,2,3]) {
    assert.ok(closed[i]!.every(Number.isFinite));
    assert.notDeepEqual(closed[i],open[i]);
  }
  look.move(.5,"squat");
  assert.equal(skin.geometry.drawRange.count,length);
  assert.equal(scene.getObjectByName("Portrait surface")!.visible,false);
  assert.equal(scene.getObjectByName("Brow fibres")!.visible,false);
  assert.deepEqual(sample(1.91),closed);
  assert.deepEqual(sample(0),open);
});

it("shares neutral stencils without transferring a wearer’s shape or seam edits",async()=>{
  const panels:NeutralSurfaces={suit:{},body:{},arms:{}};
  async function build(shared?:NeutralSurfaces) {
    const {scene}=await adult();
    const pose=makePose(scene);
    const meshes=scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
    const suit=meshes.find(m=>!Array.isArray(m.material) && m.material.name.includes("casualsuit"))!;
    const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head,undefined,shared);
    const parts=[suit,scene.getObjectByName("Skin surface") as Mesh,scene.getObjectByName("Arm surface") as Mesh];
    function apply(i:number) {
      look.apply({...profile(i,0),sex:i%2,frame:i%3,style:1,volume:i%4,top:i%3,bottom:i%3});
      pose("raise",47);
      look.move(.4,"raise");
    }
    function sample() {
      return parts.map(({geometry:g})=>[g.index!,...["position","normal","skinIndex","skinWeight","uv"]
        .map(name=>g.getAttribute(name))].map(a=>a.array.slice()));
    }
    return {apply,sample};
  }
  const first=await build(panels);
  first.apply(0);
  const before=first.sample();
  const other=await build(panels);
  other.apply(3);
  const independent=await build();
  independent.apply(3);
  assert.deepEqual(other.sample(),independent.sample());
  other.apply(5);
  assert.deepEqual(first.sample(),before);
});

it("keeps individual lash lengths through a blink and bounds the brow arcs at the temples",async()=>{
  const {scene,brows}=await adult();
  makePose(scene)("squat",0);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const point=new Vector3(),prev=new Vector3();
  function lengths(name:string,steps:number) {
    const mesh=scene.getObjectByName(name) as Mesh;
    const g=mesh.geometry,p=g.getAttribute("position"),r=g.getAttribute("strand");
    const count=Math.min(g.drawRange.count,g.index!.count)/(6*steps);
    assert.ok(count>300);
    const spans=[];
    for(let h=0;h<count;h++) {
      const start=h*(steps+1)*2;
      prev.fromBufferAttribute(p,start);
      assert.ok(prev.z>.116 && Math.abs(prev.x)>.005 && Math.abs(prev.x)<.07);
      assert.ok(r.getX(start+1)>r.getX(start+steps*2+1));
      let length=0;
      for(let k=1;k<=steps;k++) {
        const i=start+2*k;
        point.fromBufferAttribute(p,i);
        length+=point.distanceTo(prev);
        prev.copy(point);
      }
      spans.push(length);
    }
    return spans;
  }
  for(const i of [0,4,8,12,13]) {
    const q={...profile(i%9,i%3),face:i%8,age:i%4,eyelids:i%5,expression:i%8,bridge:i%5,
      opening:i%4,orbit:i%3,brows:i%4,style:1,top:0,bottom:0,browHair:i%5,lashes:i%5,gaze:0};
    look.apply(q);
    assert.equal(brows.visible,false);
    const at=(seconds:number)=>look.move(.5,"",-1,undefined,3.2,{seconds,speaking:false});
    at(0);
    const open=lengths("Lashes",6);
    const arch=lengths("Brow fibres",5);
    assert.ok(arch.length>890 && Math.max(...arch)<.016 && Math.min(...arch)>.0004);
    at(1.92-.126*((q.face+2*q.eye+q.sex)%11));
    const closed=lengths("Lashes",6);
    assert.ok(closed.every((d,i)=>Math.abs(d-open[i]!)<.000001));
  }
});

it("attaches the tied and short hair to the head without bridging gaps in the scalp",async()=>{
  const {scene}=await adult();
  makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const strands=scene.getObjectByName("Portrait hair") as Mesh;
  const a=new Vector3(),b=new Vector3();
  function sample(sex:number,style:number) {
    look.apply({...profile(0,0),sex,style,face:3*sex+style,definition:1,density:0});
    look.move(0,"");
    const g=strands.geometry,p=g.getAttribute("position"),ix=g.index!;
    assert.ok(strands.visible && p.count>50000);
    g.computeBoundingBox();
    const {min,max}=g.boundingBox!;
    assert.ok(min.y>1.56 && max.y<1.83 && min.x<-.065 && max.x>.065);
    let longest=0;
    for(let j=0;j<ix.count;j+=6) {
      a.fromBufferAttribute(p,ix.getX(j));
      b.fromBufferAttribute(p,ix.getX(j+2));
      longest=Math.max(longest,a.distanceTo(b));
    }
    assert.ok(longest<.016,"Strand segment spans "+longest+" m");
    look.move(0,"squat");
    assert.equal(strands.visible,false);
    return p.array;
  }
  const original=sample(0,0);
  for(let i=1;i<6;i++) sample(Number(i>=3),i%3);
  assert.deepEqual(sample(0,0),original);
});

it("uses the same head transform in the live gesture and its hair track, even after a reverse seek",async()=>{
  const {scene,skin}=await adult();
  const pose=makePose(scene),gestures=headGesture(scene);
  const index=skin.skeleton.bones.findIndex(b=>b.name==="Head");
  const bone=skin.skeleton.bones[index]!,inverse=skin.skeleton.boneInverses[index]!;
  const point=new Vector3(.043,1.721,.122);
  const neutral=pathFor(scene,pose,"squat",0);
  assert.equal(gestures.length,headMovements.length);
  const cache=new Set([neutral]);
  for(const gesture of gestures.slice(1)) {
    assert.deepEqual(headAngles(gesture.key,0),headAngles(gesture.key,1));
    const track=pathFor(scene,pose,"squat",0,0,undefined,0,gesture);
    assert.ok(!cache.has(track));
    cache.add(track);
    const data=posesFor(track)!;
    const head=data.indices.get("Head")!;
    let max=0;
    for(const k of [24,45,62,13,0,47,24]) {
      const phase=k/data.frames.length;
      pose("squat",sample("squat",phase),.86,0);
      gesture.apply(phase);
      scene.updateMatrixWorld(true);
      const live=point.clone().applyMatrix4(inverse).applyMatrix4(bone.matrixWorld);
      const replay=point.clone().applyMatrix4(data.frames[k]![head]!);
      assert.ok(live.distanceTo(replay)<1e-6,headMovements[gesture.key]);
      const reference=point.clone().applyMatrix4(posesFor(neutral)!.frames[k]![head]!);
      max=Math.max(max,reference.distanceTo(live));
      if(!k) assert.ok(reference.distanceTo(live)<1e-6);
    }
    assert.ok(max>.017);
  }
  assert.equal(pathFor(scene,pose,"squat",0),neutral);
});

it("leads a turn, follows a visible camera, and releases the fixation behind the head",async()=>{
  const {scene,skin}=await adult();
  const sight=eyeTrack(skin);
  const lens=(yaw:number,elevation=0)=>{
    scene.rotation.y=yaw;
    scene.updateMatrixWorld(true);
    return sight(0,4,0,.5,0,3.2,elevation);
  };
  assert.ok(Math.abs(lens(0).horizontal)<.001);
  assert.ok(lens(.23).horizontal<-.21);
  assert.ok(lens(-.23).horizontal>.21);
  assert.ok(lens(0,.19).vertical>.12);
  assert.ok(lens(0,-.19).vertical<-.12);
  assert.equal(Math.abs(lens(Math.PI).horizontal),0);
  assert.equal(Math.abs(lens(Math.PI,.18).vertical),0);
  assert.ok(sight(0,0,0,.086,1,2,0).horizontal>.075);
  assert.ok(sight(0,0,0,.164,2,2,0).vertical<-.09);
  for(const gaze of [0,1,2,3,4,5,6]) {
    const read=(t:number)=>sight(t*3.2,gaze,0,t,1,3.2,.3);
    const expected=read(.399);
    for(let i=0;i<=180;i++) {
      const {horizontal,vertical,blink}=read(i/180);
      assert.ok(Math.abs(horizontal)<=.49 && Math.abs(vertical)<=.27 && blink>=0 && blink<=1);
      if(gaze===1) assert.ok(!horizontal && !vertical && !blink);
      if(gaze===5) assert.ok(vertical<-.2);
      if(gaze===6) assert.ok(vertical>.19);
    }
    assert.deepEqual(read(.399),expected);
  }
});

it("keeps the hand partition separate from the face and normalizes the rotating digits under nonuniform scale",async()=>{
  const {scene,skin}=await adult();
  const pose=makePose(scene),look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const p={...profile(0,0),skin:6,age:2,build:2};
  look.apply(p);
  const base=skin.geometry.drawRange.count;
  function render(detail:boolean,portrait:boolean,phase:number) {
    pose("curl",sample("curl",phase));
    scene.updateMatrixWorld(true);
    look.move(phase,"curl",-1,undefined,3.2,{seconds:phase*3.2,speaking:false,hands:detail,portrait});
    scene.updateMatrixWorld(true);
  }
  render(true,false,.29);
  const hands=scene.getObjectByName("Hand surface") as SkinnedMesh;
  assert.ok(hands.visible && !scene.getObjectByName("Portrait surface")?.visible);
  const g=hands.geometry,range=skin.geometry.drawRange;
  assert.ok(range.start>0 && range.count+range.start===base && g.index!.count>range.start*3);
  const field=g.getAttribute("phalange"),pad=g.getAttribute("volar");
  assert.equal(pad.count,field.count);
  assert.ok(pad.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  assert.ok(g.index!.count>range.start*10);
  const coords=g.getAttribute("headRest");
  // No unsplit diagonal can cross a long arc of the distal forearm.
  // Compare both patches at their shared rim after profile changes.
  const forearm=(scene.getObjectByName("Arm surface") as SkinnedMesh).geometry;
  const key=(v:Vector3)=>v.toArray().map(x=>Math.round(x*1e6)).join(",");
  const fitted=new Map<string,Vector3>();
  const rest=forearm.getAttribute("headRest"),joints=forearm.index!;
  const point=new Vector3(),near=new Vector3();
  let arcEdges=0,join=0;
  for(let j=0;j<joints.count;j++) {
    const a=joints.getX(j),b=joints.getX(j%3===2 ? j-2 : j+1);
    point.fromBufferAttribute(rest,a);
    const u=forearmStation(point.x,point.y,point.z);
    if(u<-.1 || u>.01 || Math.abs(point.x)<.33) continue;
    near.fromBufferAttribute(rest,b);
    if(forearmStation(near.x,near.y,near.z)>-.1) {
      assert.ok(point.distanceTo(near)<.0135);
      arcEdges++;
    }
    fitted.set(key(point),new Vector3().fromBufferAttribute(forearm.getAttribute("position"),a));
  }
  for(let j=0;j<coords.count;j++) {
    const v=fitted.get(key(point.fromBufferAttribute(coords,j)));
    if(!v) continue;
    assert.ok(v.distanceTo(point.fromBufferAttribute(g.getAttribute("position"),j))<1e-6);
    join++;
  }
  assert.ok(arcEdges>1200 && join>=28);
  let transition=0;
  for(let i=0;i<pad.count;i++) {
    if(field.getX(i)>=.32 || pad.getX(i)<.18 || pad.getX(i)>.83) continue;
    // Both sides of the thumb web have intermediate pigment.
    if(Math.abs(coords.getX(i))>.467) transition++;
  }
  assert.ok(transition>150);
  assert.ok(field.array.every(Number.isFinite));
  for(let i=0;i<10;i++) {
    let nail=0;
    for(let j=0;j<field.count;j++) {
      if(field.getW(j)===i && field.getX(j)>2.38 && field.getZ(j)>.3 && Math.abs(field.getY(j))<1) nail++;
    }
    assert.ok(nail>8,"Missing nail "+i);
  }
  // Cap the distal hand at the same material section before and after
  // curling the fingers. Exclude the wrist arc, which has its own joint
  // correction, and recenter the cap after posing to avoid root motion.
  const hand=handPoint(hands),fit=g.getAttribute("position"),faces=g.index!;
  const mark=new Uint8Array(fit.count),surface=new Float64Array(fit.count*3);
  const bindCap=new Vector3(),posedCap=new Vector3();
  let border=0;
  for(let i=0;i<fit.count;i++) {
    if(fit.getX(i)<0)continue;
    const offset=forearmStation(fit.getX(i),fit.getY(i),fit.getZ(i));
    if(offset<.046)continue;
    mark[i]=1;
    hand(i,point).toArray(surface,3*i);
    if(offset<.05) {
      bindCap.add(near.fromBufferAttribute(fit,i));
      posedCap.add(point);
      border++;
    }
  }
  assert.ok(border>20);
  bindCap.multiplyScalar(1/border);
  posedCap.multiplyScalar(1/border);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  let v0=0,v1=0;
  for(let j=0;j<faces.count;j+=3) {
    const x=faces.getX(j),y=faces.getX(j+1),z=faces.getX(j+2);
    if(!mark[x] || !mark[y] || !mark[z])continue;
    a.fromBufferAttribute(fit,x).sub(bindCap);
    b.fromBufferAttribute(fit,y).sub(bindCap);
    c.fromBufferAttribute(fit,z).sub(bindCap);
    v0+=a.dot(b.cross(c));
    a.fromArray(surface,3*x).sub(posedCap);
    b.fromArray(surface,3*y).sub(posedCap);
    c.fromArray(surface,3*z).sub(posedCap);
    v1+=a.dot(b.cross(c));
  }
  assert.ok(v1/v0>.94 && v1/v0<1.06,"Distal hand volume "+v1/v0);

  // Measure the flexor skin transition along the actual distal thumb
  // edges. Both sides of the chart boundary must contribute.
  const tips=g.getAttribute("phalange"),mask=g.getAttribute("volar"),handRest=g.getAttribute("headRest");
  let countThumb=0,gradient=0;
  for(let i=0;i<faces.count;i++) {
    const x=faces.getX(i),y=faces.getX(i%3===2 ? i-2 : i+1);
    if(tips.getW(x)%5!==0 || tips.getW(y)!==tips.getW(x))continue;
    if(tips.getX(x)<1.76 || tips.getX(x)>2 || tips.getX(y)<2 || tips.getX(y)>2.24)continue;
    const mm=1000*a.fromBufferAttribute(handRest,x).distanceTo(b.fromBufferAttribute(handRest,y));
    if(mm<.05)continue;
    countThumb++;
    gradient=Math.max(gradient,Math.abs(mask.getX(x)-mask.getX(y))/mm);
  }
  assert.ok(countThumb>30 && gradient<.16,"Thumb fold gradient "+gradient+" on "+countThumb+" edges");

  const {packed,entries,sample:encode}=handPalette(skin,g);
  const origin=new Vector3(.01,.03,-.007);
  const verify=()=>{
    encode();
    for(const [slot,j] of entries.entries()) {
      const r=new Quaternion().fromArray(packed,8*slot);
      const d=new Quaternion().fromArray(packed,8*slot+4);
      assert.ok(Math.abs(r.length()-1)<.000001 && Math.abs(r.dot(d))<.000001);
      const t=d.multiply(r.clone().invert());
      const rigid=origin.clone().applyQuaternion(r).addScaledVector(new Vector3(t.x,t.y,t.z),2);
      const m=new Matrix4().copy(skin.matrixWorld).invert()
        .multiply(skin.skeleton.bones[j]!.matrixWorld).multiply(skin.skeleton.boneInverses[j]!).multiply(skin.bindMatrix);
      assert.ok(rigid.distanceTo(origin.clone().applyMatrix4(m))<.000001);
    }
    return packed.slice();
  };
  const first=verify();
  scene.rotation.y=.93;
  scene.scale.set(1.33,.84,.91);
  scene.updateMatrixWorld(true);
  assert.ok(verify().every((x,i)=>Math.abs(x-first[i]!)<.00001));
  scene.rotation.y=0;
  scene.scale.setScalar(1);
  render(false,true,.72);
  assert.ok(!hands.visible && scene.getObjectByName("Portrait surface")!.visible);
  assert.ok(range.start===0 && range.count<base);
  render(false,false,.29);
  assert.equal(range.start,0);
  assert.equal(range.count,base);
  render(true,false,.29);
  assert.deepEqual(verify(),first);
  look.apply({...p,surface:1});
  render(true,false,.29);
  assert.ok(!hands.visible && range.start===0 && range.count===base);
});

it("follows the head relative to the chest and preserves neck volume through a turn",async()=>{
  const {scene,skin}=await adult();
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const pose=makePose(scene),gestures=headGesture(scene),drive=neckMotion(skin);
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const mesh=arm.geometry,rest=mesh.getAttribute("position"),index=mesh.index!;
  const base=mesh.getAttribute("headRest");
  const selected=Array.from({length:base.count},(_,i)=>i)
    .filter(i=>base.getY(i)>1.391 && base.getY(i)<1.513 && Math.abs(base.getX(i))<.128);
  const members=new Set(selected);
  const faces=[];
  for(let j=0;j<index.count;j+=3) {
    const i=index.getX(j),a=index.getX(j+1),b=index.getX(j+2);
    if(members.has(i) && members.has(a) && members.has(b)) faces.push([i,a,b] as const);
  }
  assert.ok(faces.length>1200);
  const ref=Array.from({length:base.count},()=>new Vector3()),live=ref.map(()=>new Vector3());
  const u=new Vector3(),v=new Vector3(),w=new Vector3(),a=new Vector3(),b=new Vector3();
  function sampleNeck(gesture:number,t:number) {
    pose("raise",10,.86,0);
    gestures[gesture]!.apply(t);
    scene.updateMatrixWorld(true);
    look.move(t,"raise");
    return drive.sample().clone();
  }
  for(const sex of [0,1]) for(const volume of [0,3]) {
    look.apply({...profile(0,0),sex,top:2,build:2,volume,definition:2});
    const baseline=sampleNeck(1,.3);
    scene.rotation.set(-.23,2.1,.1);
    scene.scale.set(1.2,.88,.79);
    scene.updateMatrixWorld(true);
    assert.ok(baseline.clone().sub(drive.sample()).length()<1e-5);
    scene.rotation.set(0,0,0);
    scene.scale.setScalar(1);
    const left=sampleNeck(1,.27),right=sampleNeck(1,.64);
    assert.ok(left.x<left.y-.25 && right.x>right.y+.25);
    assert.ok(sampleNeck(2,.48).z>.5);
    const neutral=sampleNeck(0,.1);
    assert.ok(neutral.x<.1 && neutral.y<.1);
    let peak=0;
    for(const [key,t] of [[0,.2],[1,.31],[1,.71],[2,.4],[3,.33],[4,.25]] as const) {
      sampleNeck(key,t);
      for(const i of selected) {
        const r=ref[i]!.fromBufferAttribute(rest,i),p=live[i]!;
        Mesh.prototype.getVertexPosition.call(arm,i,p);
        peak=Math.max(peak,r.distanceTo(p));
      }
      let volumeDelta=0;
      for(const [i,j,k] of faces) {
        u.subVectors(ref[j]!,ref[i]!).cross(w.subVectors(ref[k]!,ref[i]!));
        v.subVectors(live[j]!,live[i]!).cross(w.subVectors(live[k]!,live[i]!));
        if(u.lengthSq()>1e-14) assert.ok(u.dot(v)>.38*u.lengthSq(),"Inverted neck patch");
        a.copy(ref[i]!).sub(w.set(0,1.454,.025));
        b.copy(live[i]!).sub(w);
        volumeDelta+=b.dot(v)-a.dot(u);
      }
      // Bound the change introduced by the neck morphs alone in bind space.
      assert.ok(Math.abs(volumeDelta/6)<.000008);
    }
    assert.ok(peak>.0009 && peak<.0065);
    assert.ok(sampleNeck(1,.3).equals(baseline));
  }
});

it("clears the index through thumb opposition and reproduces each endpoint after seeking",async()=>{
  const {scene,skin}=await adult(),pose=makePose(scene);
  const joints=skin.skeleton.bones;
  const finger=(side:string,digit:string)=>{
    const key=skin.geometry.getAttribute("skinIndex");
    const ids=[];
    for(let i=0;i<key.count;i++) {
      const name=joints[key.getX(i)]!.name;
      if(name.startsWith(side+"Hand"+digit) && !name.endsWith("1")) ids.push(i);
    }
    assert.ok(ids.length>50);
    return ids.map(i=>({i,v:new Vector3()}));
  };
  for(const [side,broad] of [["Left",true],["Right",false]] as const) {
    const thumb=finger(side,"Thumb"),index=finger(side,"Index");
    const state=(phase:number,gesture=4,motion="raise")=>{
      pose(motion,40,.86,0,undefined,{phase,gesture,broad});
      scene.updateMatrixWorld(true);
      for(const {i,v} of thumb) skin.getVertexPosition(i,v);
      for(const {i,v} of index) skin.getVertexPosition(i,v);
      return [thumb[7]!.v.clone(),index[33]!.v.clone()];
    };
    const open=state(0),fist=state(.5);
    assert.ok(open[1]!.distanceTo(fist[1]!)>.044);
    assert.deepEqual(open,state(.39,2));
    assert.deepEqual(fist,state(.81,3));
    let distance=Infinity,step=0;
    let last=state(0);
    for(let k=1;k<=60;k++) {
      const current=state(k/120);
      step=Math.max(step,last[0]!.distanceTo(current[0]!),last[1]!.distanceTo(current[1]!));
      for(const a of thumb) for(const b of index) distance=Math.min(distance,a.v.distanceToSquared(b.v));
      last=current;
    }
    assert.ok(distance>.0016**2 && step<.017);
    assert.deepEqual(fist,state(.5));
    assert.deepEqual(open,state(1));
    for(const motion of ["table","cat","heels","hero","carry","pickup","hoist"])
      assert.deepEqual(state(.3,2,motion),state(.7,3,motion));
  }
});

it("preserves color, height, and four distinct folds in the registered hand atlas",async()=>{
  const {default:sharp}=await import("sharp");
  const {data,info}=await sharp(file("knuckles.webp")).raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[1024,768,3]);
  const contrast=(x:number,y:number,size:number,channel:number)=>{
    let power=0;
    for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
      const value=data[((j+y)*info.width+i+x)*3+channel]!-128;
      power+=value*value;
    }
    return Math.sqrt(power)/size;
  };
  for(let i=0;i<2;i++) for(const channel of [0,1,2]) assert.ok(contrast(512*i,0,512,channel)>6);
  const folds=Array.from({length:4},(_,i)=>contrast(i*256,512,256,1));
  assert.equal(new Set(folds.map(Math.round)).size,4);
  assert.ok(folds.every(value=>value>5));
});

it("converges from each fitted socket on the lens after framing, including after a camera change",async()=>{
  const {scene,skin}=await adult();
  const pose=makePose(scene),look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const eyes=scene.getObjectByName("Corneas and sclerae") as Mesh;
  const shader={uniforms:{},vertexShader:"",fragmentShader:""};
  (eyes.material as import("three").MeshStandardMaterial).onBeforeCompile(
    shader as import("three").WebGLProgramParametersWithUniforms,{} as import("three").WebGLRenderer);
  const {ocularAxis}=(shader.uniforms as {ocularAxis:{value:Vector3[]}});
  const direction=new Vector3(),point=new Vector3(),pivot=new Vector3(),axis=new Vector3();
  const p=eyes.geometry.getAttribute("position"),o=eyes.geometry.getAttribute("orbital");
  for(const [sex,spacing,angle] of [[0,2,.218],[1,1,-.167]] as const) {
    look.apply({...profile(0,0),gaze:4,expression:0,spacing,sex,face:2});
    scene.position.setScalar(0);
    scene.rotation.set(.06,angle,.13);
    scene.scale.set(1.09,.98,1.05);
    pose("squat",0);
    scene.updateMatrixWorld(true);
    const aim=look.move(0,"",-1,undefined,3,{seconds:.3,speaking:false,portrait:true,perspective:true});
    assert.ok(aim);
    scene.position.set(.051,-1.53,-.107);
    const transform=eyes.parent!.matrixWorld.clone().multiply(eyes.matrix);
    transform.elements[12]+=scene.position.x;
    transform.elements[13]+=scene.position.y;
    transform.elements[14]+=scene.position.z;
    const separation=[];
    for(const distance of [.58,2.21,.58]) {
      const lens=point.set(.02,1.67,.13+distance).applyMatrix4(transform);
      aim(lens);
      scene.updateMatrixWorld(true);
      for(const [j,ray] of ocularAxis.value.entries()) {
        const index=Array.from({length:p.count},(_,i)=>i).find(i=>(p.getX(i)>0)===(j===0))!;
        pivot.fromBufferAttribute(p,index).sub(direction.fromBufferAttribute(o,index));
        pivot.applyMatrix4(eyes.matrixWorld);
        direction.subVectors(lens,pivot).normalize();
        axis.copy(ray).transformDirection(eyes.matrixWorld);
        assert.ok(axis.angleTo(direction)<.00001);
      }
      separation.push(ocularAxis.value[0]!.angleTo(ocularAxis.value[1]!));
    }
    assert.ok(separation[0]!>separation[1]!*3);
    assert.equal(separation[2],separation[0]);
  }
});

it("joins the higher resolution knee to the calf and shares the bend in the shadow pass",async()=>{
  const {scene}=await adult();
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const body=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const old=body.geometry.drawRange.count;
  const resolve=(enabled:boolean)=>{
    pose("squat",48);
    look.move(.48,"squat",-1,undefined,3,{seconds:1.44,speaking:false,feet:enabled});
  };
  const shorts={...profile(0,0),top:2,bottom:2};
  look.apply(shorts);
  resolve(true);
  const knees=scene.getObjectByName("Knee surface") as SkinnedMesh;
  assert.ok(knees?.visible);
  assert.equal(knees.material,body.material);
  assert.equal(knees.customDepthMaterial,body.customDepthMaterial);
  assert.ok(knees.geometry.index!.count>2.75*(old-body.geometry.drawRange.count));
  function compareSeam() {
    function ring(part:SkinnedMesh) {
      const g=part.geometry;
      const a=g.getAttribute("position"),n=g.getAttribute("normal"),offset=g.getAttribute("segmentOffset");
      const keys=new Set<number>();
      const indices=g.index!,end=Math.min(indices.count,g.drawRange.count);
      for(let i=0;i<end;i++) keys.add(indices.getX(i));
      const result=new Map<string,number[]>();
      for(const i of keys) {
        const p=new Vector3().fromBufferAttribute(a,i);
        const key=p.toArray().map(v=>Math.round(v*1e6)).join();
        const w=new Vector3().fromBufferAttribute(n,i),d=new Vector3().fromBufferAttribute(offset,i);
        result.set(key,[...part.applyBoneTransform(i,p).toArray(),...w.toArray(),...d.toArray()]);
      }
      return result;
    }
    const base=ring(body),patch=ring(knees);
    let seam=0;
    for(const [key,b] of patch) {
      const a=base.get(key);
      if(!a) continue;
      seam++;
      assert.ok(a.every((v,k)=>Math.abs(v-b[k]!)<.000001),key+" "+a.map((v,k)=>v-b[k]!));
    }
    assert.ok(seam>90);
  }
  compareSeam();
  const positions=()=>knees.geometry.getAttribute("position").array.slice();
  const before=positions();
  resolve(false);
  assert.equal(body.geometry.drawRange.count,old);
  assert.equal(knees.visible,false);
  look.apply({...shorts,sex:1,volume:3,adiposity:4,definition:0,ratio:2});
  resolve(true);
  compareSeam();
  assert.notDeepEqual(positions(),before);
  look.apply({...shorts,bottom:0});
  resolve(true);
  assert.equal(knees.visible,false);
  assert.equal(body.geometry.drawRange.count,old);
  look.apply(shorts);
  resolve(true);
  assert.deepEqual(positions(),before);
});

it("follows elbow and knee flexion independently under a rotated and scaled character",async()=>{
  const {scene,skin}=await adult();
  const pose=makePose(scene);
  const joint=jointAngles(skin);
  const sample=(motion:string,phase:number)=>{
    pose(motion,phase);
    scene.updateMatrixWorld(true);
    joint.measure();
    return joint.angle.value.clone();
  };
  const rest=sample("squat",0),bend=sample("squat",65);
  assert.ok(bend.z>rest.z+.27 && bend.w>rest.w+.27);
  const curl=sample("curl",115);
  assert.ok(curl.x>rest.x+.26 && curl.y>rest.y+.26);
  assert.ok(curl.z<bend.z && curl.w<bend.w);
  scene.position.set(.031,4.4,-1);
  scene.rotation.set(-.51,.683,.17);
  scene.scale.set(1.24,.93,1.07);
  scene.updateMatrixWorld(true);
  joint.measure();
  assert.ok(curl.clone().sub(joint.angle.value).length()<1e-5);
  scene.getObjectByName("LeftForeArm")!.rotation.set(0,0,0);
  scene.updateMatrixWorld(true);
  joint.measure();
  const delta=joint.angle.value.clone().sub(curl);
  assert.ok(Math.abs(delta.x)>.061 && Math.abs(delta.y)+Math.abs(delta.z)+Math.abs(delta.w)<1e-5);
});

it("keeps the point of each elbow on the posterior ridge as the tissue layer changes",()=>{
  const center=new Vector3(.352475,1.207650,.018880);
  const length=new Vector3(.636050,-.678551,.367435);
  const medial=new Vector3(-.741639,-.669062,.048244);
  const rear=new Vector3(.213101,-.303190,-.928797);
  for(const sex of [0,1]) {
    function relief(adiposity:number) {
      const section=armSection({...profile(0,0),build:1,sex,definition:2,adiposity,arms:2});
      function prominence(along:number,across:number) {
        const p=center.clone().addScaledVector(length,along).addScaledVector(medial,across).addScaledVector(rear,.033);
        const a=new Vector3().fromArray(section(p.x,p.y,p.z)!);
        const b=new Vector3().fromArray(section(-p.x,p.y,p.z)!);
        b.x*=-1;
        assert.ok(b.distanceTo(a)<1e-7);
        return a.sub(p).dot(rear);
      }
      const tip=prominence(-.008,.006);
      assert.ok(tip>prominence(-.008,.026));
      assert.ok(tip>prominence(-.047,.006));
      return tip;
    }
    const lean=relief(1),padded=relief(4);
    assert.ok(lean>.002 && lean<.006);
    assert.ok(padded>0 && padded<.5*lean);
  }
});

it("keeps both elbow folds oriented through a curl and repeated changes of build",async()=>{
  const {scene}=await adult();
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const arms=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const g=arms.geometry,bind=g.getAttribute("headRest"),weights=g.getAttribute("skinWeight"),index=g.index!;
  const elbows=arms.skeleton.bones.flatMap((bone,i)=>bone.name.endsWith("ForeArm") ?
    [new Vector3().setFromMatrixPosition(arms.skeleton.boneInverses[i]!.clone().invert())] : []);
  assert.equal(elbows.length,2);
  const selected=new Set<number>(),p=new Vector3();
  for(let i=0;i<bind.count;i++) if(elbows.some(q=>q.distanceTo(p.fromBufferAttribute(bind,i))<.098)) selected.add(i);
  assert.ok(selected.size>1200);
  const triangles:number[][]=[];
  for(let i=0;i<index.count;i+=3) {
    const t=[index.getX(i),index.getX(i+1),index.getX(i+2)];
    if(t.every(j=>selected.has(j))) triangles.push(t);
  }
  const a=new Vector3(),b=new Vector3();
  const first={...profile(0,0),top:2,sex:0,build:1,frame:1,volume:0};
  let saved:typeof weights.array|undefined;
  for(const q of [first,{...first,sex:1,build:2,frame:2,definition:2,arms:3},
    {...first,build:2,volume:3,adiposity:4,arms:3},first]) {
    look.apply(q);
    if(q===first) {
      if(saved) assert.deepEqual(weights.array,saved);
      saved=weights.array.slice();
    }
    const fitted=g.getAttribute("position");
    const areas=triangles.map(tri=>{
      p.fromBufferAttribute(fitted,tri[0]!);
      a.fromBufferAttribute(fitted,tri[1]!).sub(p);
      b.fromBufferAttribute(fitted,tri[2]!).sub(p);
      return a.cross(b).length();
    });
    for(const phase of [.25,.5]) {
      pose("curl",sample("curl",phase));
      look.move(phase,"curl",-1);
      scene.updateMatrixWorld(true);
      const positions:Vector3[]=[],normals:Vector3[]=[];
      for(const i of selected) {
        positions[i]=arms.getVertexPosition(i,new Vector3());
        normals[i]=new Vector3();
        const sum=weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i);
        assert.ok(Math.abs(sum-1)<1e-6);
      }
      const faces=triangles.map((tri,k)=>{
        const [x,y,z]=tri.map(i=>positions[i]!);
        const n=new Vector3().crossVectors(a.subVectors(y!,x!),b.subVectors(z!,x!));
        const area=areas[k]!;
        assert.ok(n.length()>.16*area,"Elbow area ratio "+n.length()/area+" at "+phase+" on build "+q.build);
        for(const i of tri) normals[i]!.add(n);
        return n.normalize();
      });
      for(const i of selected) normals[i]!.normalize();
      for(let k=0;k<triangles.length;k++) {
        const score=triangles[k]!.reduce((s,i)=>s+faces[k]!.dot(normals[i]!),0)/3;
        assert.ok(score>.21,"Elbow fold "+k+" at "+phase+" on build "+q.build+", margin "+score);
      }
    }
  }
});


it("keeps all ten curved plates seated when the fingers bend and clears pressure after release",async()=>{
  const {scene}=await adult();
  const load=crate();
  const pose=makePose(scene,decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString())),load);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  scene.add(load);
  const play=(key:string,phase:number,active=true)=>{
    pose(key,sample(key,phase));
    scene.updateMatrixWorld(true);
    look.move(phase,key,-1,undefined,3,{seconds:phase*3,speaking:false,hands:active});
    scene.updateMatrixWorld(true);
  };
  const first={...profile(0,0),sex:0,nails:0,build:1,volume:0};
  look.apply(first);
  play("raise",.3,false);
  assert.equal(scene.getObjectByName("Fingernails"),undefined);
  play("raise",.3);
  const hand=scene.getObjectByName("Hand surface") as SkinnedMesh;
  const plates=scene.getObjectByName("Fingernails") as SkinnedMesh;
  assert.equal(plates.parent,hand);
  assert.equal(plates.skeleton,hand.skeleton);
  const skin=hand.geometry,chart=plates.geometry.getAttribute("nailChart");
  const field=skin.getAttribute("phalange"),faces=skin.index!,plate=plates.geometry;
  const shader={uniforms:{},vertexShader:"",fragmentShader:""} as WebGLProgramParametersWithUniforms;
  assert.ok(!Array.isArray(plates.material));
  plates.material.onBeforeCompile(shader,undefined!);
  const pressure=shader.uniforms.padContact!.value as Float32Array;
  function checkWeb() {
    const index=skin.getAttribute("skinIndex"),mass=skin.getAttribute("skinWeight");
    const point=skin.getAttribute("position"),delta=new Vector3(),v=new Vector3();
    const weights=new Float64Array(hand.skeleton.bones.length);
    let worst=0,edges=0;
    for(let t=0;t<faces.count;t+=3) for(let j=0;j<3;j++) {
      const a=faces.getX(t+j),b=faces.getX(t+(j+1)%3);
      if(field.getX(a)<=.02 || field.getX(a)>=.52 || field.getW(a)%5===0) continue;
      const length=delta.fromBufferAttribute(point,a).distanceTo(v.fromBufferAttribute(point,b));
      if(length<.0001) continue;
      // Compare the same joint on both sides. The four influence slots
      // may be in a different order on either of the two vertices.
      weights.fill(0);
      for(let k=0;k<4;k++) {
        const h=index.getComponent(a,k),l=index.getComponent(b,k);
        weights[h]=weights[h]!+mass.getComponent(a,k);
        weights[l]=weights[l]!-mass.getComponent(b,k);
      }
      let moved=0;
      for(const w of weights) if(w>0) moved+=w;
      worst=Math.max(worst,moved/(1e3*length));
      edges++;
    }
    assert.ok(edges>5000);
    assert.ok(worst<.135,"Web joint transfer per millimetre "+worst);
  }
  const centers:number[]=[],lengths:number[]=[];
  for(let i=0;i<chart.count;i++) {
    const digit=chart.getW(i);
    if(chart.getX(i)===0 && chart.getY(i)===.5 && chart.getZ(i)===0) centers[digit]=i;
    const index=plate.getAttribute("skinIndex").getX(i);
    assert.equal(plate.getAttribute("skinWeight").getX(i),1);
    assert.match(plates.skeleton.bones[index]!.name,/Hand(Thumb|Index|Middle|Ring|Pinky)3$/);
    lengths[digit]=(lengths[digit]??0)+1;
  }
  assert.equal(lengths.filter(n=>n>200).length,10);
  assert.equal(centers.filter(Number.isInteger).length,10);
  // Distance to the nearest surface triangle under each crown. Detect
  // both skin punching through and a plate hovering above the bed.
  const q=new Vector3(),target=new Vector3(),tri=new Triangle();
  const verify=()=>{
    const points=centers.map(i=>plates.getVertexPosition(i,new Vector3()));
    const gaps=points.map(()=>Infinity);
    for(let i=0;i<faces.count;i+=3) {
      const a=faces.getX(i);
      if(field.getX(a)<2.31) continue;
      const j=field.getW(a);
      hand.getVertexPosition(a,tri.a);
      hand.getVertexPosition(faces.getX(i+1),tri.b);
      hand.getVertexPosition(faces.getX(i+2),tri.c);
      const p=points[j]!;
      tri.closestPointToPoint(p,target);
      const gap=q.subVectors(p,target).length();
      if(gap<Math.abs(gaps[j]!)) gaps[j]=gap*Math.sign(q.dot(tri.getNormal(target)));
    }
    for(const gap of gaps) assert.ok(gap>.000064 && gap<.00065,"Plate gap "+gap);
  };
  const rest=plate.getAttribute("position").array.slice();
  const weights=skin.getAttribute("skinWeight");
  const version=()=>"version" in weights ? weights.version : weights.data.version;
  const initial=version();
  const slopes=skin.getAttribute("fingerSlope");
  assert.ok(slopes.array.every(Number.isFinite));
  assert.ok(slopes.array.some(x=>x>1));
  const gradients=slopes.array.slice();
  look.apply({...first,nails:3});
  play("raise",.3);
  assert.equal(version(),initial);
  assert.equal(shader.uniforms.enamel!.value,3);
  assert.deepEqual(plate.getAttribute("position").array,rest);
  for(const p of [first,{...first,sex:1,age:3,nails:2,arms:3,volume:3,build:2},first]) {
    look.apply(p);
    play("curl",.5);
    verify();
    checkWeb();
    if(p!==first) {
      assert.ok(version()>initial);
      assert.notDeepEqual(slopes.array,gradients);
    } else assert.deepEqual(slopes.array,gradients);
    if(p===first) assert.deepEqual(plate.getAttribute("position").array,rest);
    else assert.notDeepEqual(plate.getAttribute("position").array,rest);
    assert.ok(pressure.every(v=>v===0));
    play("pickup",.52);
    verify();
    assert.ok(pressure.every(v=>v>=0 && v<=1) && pressure.some(v=>v>.15),"Contact "+pressure);
    const held=pressure.slice();
    play("raise",.14);
    assert.ok(pressure.every(v=>v===0));
    play("pickup",.52);
    assert.deepEqual(pressure,held);
    play("carry",.39,false);
    assert.equal(hand.visible,false);
  }
});

it("fits a cropped vest without stretching the tracker or folding its binding across body edits",async()=>{
  const {scene}=await adult();
  makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  function winding(mesh:SkinnedMesh) {
    const g=mesh.geometry;
    const p=g.getAttribute("position");
    const points=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
    const normals=points.map(()=>new Vector3());
    const t=g.index!.array,a=new Vector3(),b=new Vector3();
    const triangle=(i:number)=>a.subVectors(points[t[i+1]!]!,points[t[i]!]!)
      .cross(b.subVectors(points[t[i+2]!]!,points[t[i]!]!));
    for(let i=0;i<t.length;i+=3) {
      const n=triangle(i);
      for(let j=0;j<3;j++) normals[t[i+j]!]!.add(n);
    }
    normals.forEach(n=>n.normalize());
    for(let i=0;i<t.length;i+=3) {
      const n=triangle(i).normalize();
      let sum=0;
      for(let j=0;j<3;j++) sum+=n.dot(normals[t[i+j]!]!);
      assert.ok(sum>.25,mesh.name+" folded at "+i/3);
    }
  }
  for(const [sex,stature] of [[1,2],[1,0],[0,0],[0,2],[1,1]] as const) {
    const p={...profile(0,0),sex,stature,build:sex ? 2 : 1,top:19,bottom:2,arms:3};
    look.apply(p);
    const vest=scene.getObjectByName("Tracker vest") as SkinnedMesh;
    assert.ok(vest?.visible);
    const device=vest.getObjectByName("Performance pocket") as SkinnedMesh;
    assert.ok(device?.visible);
    assert.equal(device.parent,vest);
    winding(vest);
    winding(device);
    device.geometry.computeBoundingBox();
    const size=device.geometry.boundingBox!.getSize(new Vector3()).multiply(new Vector3(...actorScale(p)));
    assert.ok(Math.abs(size.x-.068)<1e-5 && Math.abs(size.y-.106)<1e-5);
    assert.ok(size.z>.014 && size.z<.039);
    assert.equal(device.skeleton,vest.skeleton);
    assert.ok(scene.getObjectByName("Compression shorts")!.visible);
    const pattern=vest.geometry.getAttribute("pattern");
    const slope=vest.geometry.getAttribute("jointX");
    const x=vest.geometry.getAttribute("position");
    assert.ok(pattern.count>3500 && slope.count===x.count);
    let lowest=2,chest=0,back=0;
    const hem:number[]=[];
    for(let i=0;i<x.count;i++) {
      assert.ok(pattern.getY(i)>1.12);
      if(pattern.getW(i)===0 && pattern.getY(i)<1.207 && pattern.getZ(i)>.08)
        hem.push(x.getY(i)-pattern.getY(i));
      assert.equal(slope.getW(i),-3);
      lowest=Math.min(lowest,x.getY(i));
      if(x.getY(i)>1.19 && x.getY(i)<1.34) {
        if(x.getZ(i)>.09) chest++;
        if(x.getZ(i)<-.025) back++;
      }
    }
    assert.ok(lowest>1.06 && lowest<1.185 && chest>320 && back>270);
    // Measure the fitted edge relative to its curved cut. A shared cut
    // introduced a pair of 20 mm scallops on the other rib cage.
    assert.ok(hem.length>=40);
    assert.ok(Math.max(...hem)-Math.min(...hem)<.009);
    const fit=x.array.slice();
    look.apply({...p,top:2});
    assert.ok(!vest.visible);
    const other=scene.getObjectByName(sex ? "Training singlet" : "Training top") as SkinnedMesh;
    assert.ok(other.visible);
    winding(other);
    look.apply(p);
    assert.ok(vest.visible);
    assert.deepEqual(x.array,fit);
    look.apply({...p,top:0,bottom:0});
    assert.ok(!vest.visible);
  }
});

it("redistributes the supported chest while keeping volume and the underband on the fitted torso",async()=>{
  const {scene}=await adult();
  makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const g=(scene.getObjectByName("Skin surface") as SkinnedMesh).geometry;
  const atlas=g.getAttribute("headRest"),points=g.getAttribute("position"),ix=g.index!;
  const axis=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3();
  const origin=new Vector3(0,1.25,.03);
  function read(top:number) {
    // The cut rings are stationary. The difference of signed volumes
    // integrates only the motion of the fitted patch.
    let volume=0,mass=0,lift=0,projection=0,belt=0,ring=0;
    for(let i=0;i<ix.count;i+=3) {
      a.fromBufferAttribute(points,ix.getX(i)).sub(origin);
      b.fromBufferAttribute(points,ix.getX(i+1)).sub(origin);
      c.fromBufferAttribute(points,ix.getX(i+2)).sub(origin);
      volume+=a.dot(axis.crossVectors(b,c));
    }
    for(let i=0;i<points.count;i++) {
      a.fromBufferAttribute(atlas,i);
      if(Math.abs(a.y-bandLine(Math.abs(a.x),a.z,top===trackerTop))<.009) {
        ring++;
        belt+=Math.hypot(points.getX(i),points.getZ(i)-.067);
      }
      if(Math.abs(a.x-.08)>.026 || Math.abs(a.y-1.269)>.027 || a.z<.154) continue;
      mass++;
      lift+=points.getY(i);
      projection+=points.getZ(i);
    }
    assert.ok(mass>15);
    return {volume:volume*1e6/6,height:lift/mass,depth:projection/mass,radius:belt/ring};
  }
  for(const [top,chest,adiposity] of [[2,0,1],[2,3,4],[19,3,1],[19,2,3]] as const) {
    const p={...profile(0,0),sex:0,build:1,frame:1,top,bottom:2,chest,adiposity};
    look.apply({...p,support:1});
    const light=read(top);
    look.apply({...p,support:3});
    const firm=read(top);
    const difference=Math.abs(light.volume-firm.volume);
    assert.ok(difference<6,`${top} chest ${chest} support changed volume by ${difference} mL`);
    assert.ok(firm.height>light.height+.002 && firm.depth<light.depth);
    assert.ok(firm.radius<light.radius-.00042 && firm.radius>light.radius-.002);
    look.apply({...p,support:1});
    assert.deepEqual(read(top),light);
  }
});

it("keeps the centre stitch outside the lumbar hollow across a waist edit",async()=>{
  const {scene}=await adult();
  makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const base={...profile(0,0),sex:1,age:1,build:1,frame:1,definition:2,top:trackerTop,bottom:2,
    volume:3,chest:3,hips:3,adiposity:4,core:3,thighs:2,support:3,ratio:1};
  const skin=(scene.getObjectByName("Skin surface") as SkinnedMesh).geometry;
  for(const waist of [3,1,2,3]) {
    look.apply({...base,waist});
    const cloth=scene.getObjectByName("Compression shorts") as SkinnedMesh;
    assert.ok(cloth.visible && cloth.customDepthMaterial);
    const g=cloth.geometry,pos=g.getAttribute("position"),pattern=g.getAttribute("pattern");
    const worn=skin.getAttribute("position"),ix=skin.index!.array,triangles:Triangle[]=[];
    for(let i=0;i<ix.length;i+=3) {
      const j=ix[i]!;
      if(Math.abs(worn.getX(j))>.09 || Math.abs(worn.getY(j)-1.03)>.074 || worn.getZ(j)>.01) continue;
      const triangle=new Triangle();
      triangle.a.fromBufferAttribute(worn,j);
      triangle.b.fromBufferAttribute(worn,ix[i+1]!);
      triangle.c.fromBufferAttribute(worn,ix[i+2]!);
      triangles.push(triangle);
    }
    let samples=0;
    const p=new Vector3(),q=new Vector3(),n=new Vector3();
    for(let i=0;i<pos.count;i++) {
      if(pattern.getW(i)<0 || pattern.getY(i)<1.017 || pattern.getZ(i)>0 || Math.abs(pattern.getX(i))>.02) continue;
      p.fromBufferAttribute(pos,i);
      let min=Infinity,offset=0;
      for(const tri of triangles) {
        tri.closestPointToPoint(p,q);
        const d=p.distanceToSquared(q);
        if(d>=min) continue;
        min=d;
        offset=tri.getNormal(n).dot(q.sub(p).negate());
      }
      assert.ok(offset>.00065 && offset<.014,`Waist ${waist} at ${i} has ${1000*offset} mm of clearance`);
      samples++;
    }
    assert.ok(samples>6);
  }
});


it("rests all ten fingertip pads on the moving thigh and releases them on a pose change",async()=>{
  const {scene}=await adult();
  const pose=makePose(scene),look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const settings={...profile(0,0),sex:0,build:2,definition:1,ratio:1,frame:0,
    stature:1,adiposity:1,top:2,bottom:2,volume:0};
  look.apply(settings);
  const place=(motion:string,t:number)=>{
    const path=pathFor(scene,pose,motion,0,0,look,3.2);
    pose(motion,sample(motion,t),.86,0,footingFor(look,path));
    settlePose(scene,look,posesFor(path),t);
    scene.updateMatrixWorld(true);
    look.move(t,motion,-1,path,3.2,{seconds:t*3.2,speaking:false,hands:true,feet:true});
  };
  place("heels",.12);
  const mesh=scene.getObjectByName("Hand surface") as SkinnedMesh;
  const shader={uniforms:{},vertexShader:"",fragmentShader:""} as WebGLProgramParametersWithUniforms;
  mesh.customDepthMaterial!.onBeforeCompile(shader,undefined!);
  const {thighFrame,thighWeight,thighHeight}=shader.uniforms;
  const digits=mesh.geometry.getAttribute("phalange");
  const point=new Vector3();
  function gaps() {
    assert.equal(thighWeight!.value,1);
    const {data,width,height}=(thighHeight!.value as import("three").DataTexture).image;
    assert.ok(data instanceof Uint8Array);
    const frames=thighFrame!.value as Matrix4[];
    const distance=new Float32Array(10).fill(Infinity);
    const at=(i:number)=>(data[4*i]!*256+data[4*i+1]!)*.512/65535-.128;
    for(let i=0;i<digits.count;i++) {
      if(digits.getX(i)<2.2) continue;
      const id=digits.getW(i);
      mesh.getVertexPosition(i,point).applyMatrix4(frames[Number(id>=5)]!);
      const u=point.x*width-.5,v=point.z*height-.5;
      const x=Math.floor(u),y=Math.floor(v),s=u-x,t=v-y,k=y*width+x;
      assert.ok(x>=0 && x<width-1 && y>=0 && y<height-1);
      const h=(1-t)*((1-s)*at(k)+s*at(k+1))+t*((1-s)*at(k+width)+s*at(k+width+1));
      distance[id]=Math.min(distance[id]!,point.y-h);
    }
    // Measure the skeleton before the pressure shader seats the final pad.
    for(const [digit,d] of distance.entries())
      assert.ok(Math.abs(d)<.002,`Digit ${digit} gap ${d}`);
    return distance;
  }
  const first=gaps();
  place("raise",.5);
  assert.equal(thighWeight!.value,0);
  place("hero",.37);
  gaps();
  place("heels",.12);
  const last=gaps();
  first.forEach((d,i)=>assert.ok(Math.abs(d-last[i]!)<.00001));
  look.apply({...settings,sex:1,build:1,frame:2,adiposity:4});
  place("hero",.5);
  gaps();
});

it("seats the moving lashes on the refined lid and keeps the tear edge through a partial blink",async()=>{
  const {scene}=await adult();
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const q={...profile(0,0),sex:1,face:3,eye:3,gaze:4,age:1,lashes:0,expression:0,
    spacing:0,asymmetry:1,eyelids:0,opening:0,orbit:0,build:1,frame:1,definition:1};
  look.apply(q);
  makePose(scene)("squat",0);
  const offset=.126*((q.face+2*q.eye+q.sex)%11);
  function sample(time:number) {
    look.move(.29,"",-1,undefined,3.2,{seconds:time-offset,speaking:false});
    const mesh=(name:string)=>(scene.getObjectByName(name) as Mesh).geometry;
    const head=mesh("Portrait surface"),position=head.getAttribute("position");
    // Trace against the posed skin. Attachment uses the neutral mesh.
    const posed=new BufferGeometry().setIndex(head.index).setAttribute("headRest",position);
    const locate=frontSites(posed,1.628,1.675),point=new Vector3();
    function outer(x:number,y:number) {
      const site=locate(x,y);
      return site ? sampleSite(point,position,site).z : 0;
    }
    const lashes=mesh("Lashes"),roots=lashes.getAttribute("position");
    const step=roots.count/lashRoots.length;
    assert.ok(Number.isInteger(step) && step>2);
    let seated=0;
    for(let j=0;j<roots.count;j+=step) {
      const depth=outer(roots.getX(j),roots.getY(j))-roots.getZ(j);
      assert.ok(depth>=-1.e-6,"Lash above skin");
      if(depth<.00012) seated++;
    }
    assert.ok(seated>.97*lashRoots.length);
    const globe=mesh("Corneas and sclerae"),p=globe.getAttribute("position"),uv=globe.getAttribute("margin");
    const exposed=new Set<number>(),columns=new Set<number>();
    for(let i=0;i<p.count;i++) {
      const u=uv.getX(i);
      if(uv.getZ(i)!==1 || u<.25 || u>.757) continue;
      const key=u*Math.sign(p.getX(i));
      columns.add(key);
      // Compare against the cornea independently using the column's
      // two surrounding rows. The wet rim has to clear both surfaces.
      const y=p.getY(i),x=p.getX(i);
      for(let j=0;uv.getZ(j)===0;j++) {
        if(p.getX(j)!==x || p.getX(j+1)!==x || p.getY(j)>y || p.getY(j+1)<y) continue;
        const t=(y-p.getY(j))/(p.getY(j+1)-p.getY(j));
        const z=p.getZ(j)*(1-t)+t*p.getZ(j+1);
        const gap=p.getZ(i)-Math.max(z,outer(x,y));
        if(gap>1.e-5) exposed.add(key);
        assert.ok(gap<.00061);
        break;
      }
    }
    assert.ok(columns.size>=40 && exposed.size===columns.size);
    return p.array.slice();
  }
  const open=sample(1.76);
  const partial=sample(1.874);
  assert.notDeepEqual(partial,open);
  assert.deepEqual(sample(1.76),open);
});

it("carries the nape and under-jaw skin through a turned overhead lift without folding back",async()=>{
  const {scene,skin}=await adult();
  const box=crate(),moves=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,moves,box),gesture=headGesture(scene)[1]!;
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  scene.add(box);
  const rest=skin.geometry.getAttribute("headRest"),index=skin.geometry.index!;
  const atNeck=(i:number)=>Math.abs(rest.getX(i))<.096 && rest.getY(i)>=1.453 && rest.getY(i)<1.546;
  const common={...profile(0,0),ratio:1,frame:1,stature:1,top:19,bottom:2,headMotion:1,expression:0,thighs:3,core:0};
  const clip=moves.get("hoist")!;
  for(const sex of [1,0]) {
    const size=sex*3;
    look.apply({...common,sex,face:sex?5:3,build:1+sex,definition:1+sex,
      volume:size,adiposity:sex*4,waist:size,hips:size,chest:size,arms:size,deltoids:size,pectorals:size,cheeks:size});
    const path=pathFor(scene,pose,"hoist",0,clip.distance,look,clip.seconds,gesture);
    const rig=posesFor(path),contact=footingFor(look,path);
    for(const phase of [.42,.55,.583,.65,.69,.75]) {
      pose("hoist",sample("hoist",phase),.86,0,contact);
      gesture.apply(phase,clip.seconds);
      settlePose(scene,look,rig,phase);
      scene.updateMatrixWorld(true);
      // Include the source triangles used by the subdivided patches.
      const edges=new Map<number,Vector3>();
      let least=1,pairs=0;
      for(let k=0;k<index.count;k+=3) {
        const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
        if(!atNeck(a) || !atNeck(b) || !atNeck(c)) continue;
        const n=Triangle.getNormal(skin.getVertexPosition(a,new Vector3()),skin.getVertexPosition(b,new Vector3()),
          skin.getVertexPosition(c,new Vector3()),new Vector3());
        for(const [i,j] of [[a,b],[b,c],[c,a]] as const) {
          const key=Math.min(i,j)*rest.count+Math.max(i,j);
          const prev=edges.get(key);
          if(prev) {least=Math.min(least,n.dot(prev));pairs++;}
          else edges.set(key,n);
        }
      }
      assert.ok(pairs>700 && least>.3,`${pairs} pairs, worst fold ${Math.acos(Math.max(-1,least))*180/Math.PI}° at ${phase} on body ${sex}`);
    }
  }
});

it("retains the enclosed elbow volume during a curl and a raise on both sides",async()=>{
  const {scene}=await adult();
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const g=arm.geometry,p=g.getAttribute("position"),bind=g.getAttribute("headRest"),ix=g.index!;
  const v=new Vector3(),cross=new Vector3();
  const sections=["Left","Right"].map(side=>{
    const joint=(name:string)=>new Vector3().setFromMatrixPosition(
      arm.skeleton.boneInverses[arm.skeleton.bones.findIndex(b=>b.name===side+name)]!.clone().invert());
    const elbow=joint("ForeArm");
    const axis=elbow.clone().sub(joint("Arm")).normalize().add(joint("Hand").sub(elbow).normalize()).normalize();
    const z=new Float64Array(p.count).fill(Infinity),ids:number[]=[];
    for(let i=0;i<p.count;i++) {
      v.fromBufferAttribute(bind,i).sub(elbow);
      const d=v.dot(axis);
      if(Math.abs(d)>.119 || v.length()>.168) continue;
      z[i]=d;
      ids.push(i);
    }
    const faces:number[]=[];
    for(let i=0;i<ix.count;i+=3) {
      const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
      if(Number.isFinite(z[a]!+z[b]!+z[c]!)) faces.push(a,b,c);
    }
    assert.ok(faces.length>3000);
    // Cap both ends of the same material strip before and after
    // skinning. Interior edges cancel in opposing pairs, including
    // those split at a texture seam.
    return (posed:boolean)=>{
      const points:Vector3[]=[],caps=[new Vector3(),new Vector3()],counts=[0,0];
      for(const i of ids) {
        const q=posed ? arm.getVertexPosition(i,new Vector3()) : new Vector3().fromBufferAttribute(p,i);
        points[i]=q;
        if(Math.abs(z[i]!)>.109) {
          const j=Number(z[i]!>0);
          caps[j]!.add(q);
          counts[j]!++;
        }
      }
      caps.forEach((c,i)=>c.divideScalar(counts[i]!));
      let sum=0;
      for(let i=0;i<faces.length;i+=3) {
        for(let k=0;k<3;k++) {
          const a=faces[i+k]!,b=faces[i+(k+1)%3]!;
          cross.crossVectors(points[a]!,points[b]!);
          if(k===0) sum+=cross.dot(points[faces[i+2]!]!);
          sum-=cross.dot(caps[Number(z[a]!+z[b]!>0)]!);
        }
      }
      return sum/6;
    };
  });
  const base={...profile(0,0),top:trackerTop,sex:0,build:1,frame:1,volume:0};
  for(const q of [base,{...base,sex:1,build:2,arms:3,volume:3,adiposity:4},
    {...base,sex:1,build:2,definition:2,arms:3,frame:2,adiposity:1},
    {...base,sex:0,build:0,definition:0,arms:1,adiposity:1}]) {
    look.apply(q);
    const rest=sections.map(section=>section(false));
    for(const [motion,time] of [["curl",.5],["raise",.5],["curl",.25],["curl",.5]] as const) {
      pose(motion,sample(motion,time));
      look.move(time,motion,-1);
      scene.updateMatrixWorld(true);
      sections.forEach((section,i)=>{
        const error=section(true)/rest[i]!-1;
        assert.ok(Math.abs(error)<(motion==="curl" ? .011 : .034),`Volume change ${q.sex} ${motion} ${time} ${i} ${error}`);
      });
    }
  }
});


it("supports the posterior axillary fold on a deep pickup and releases it after a seek",async()=>{
  const {scene}=await adult();
  const box=crate(),moves=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,moves,box);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  scene.add(box);
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const g=arm.geometry,p=g.getAttribute("position"),offset=g.getAttribute("armFold"),ix=g.index!;
  const u=new Vector3(),v=new Vector3(),dx=new Vector3();
  const size=(a:Vector3,b:Vector3,c:Vector3)=>u.subVectors(b,a).cross(v.subVectors(c,a)).length();
  const clip=moves.get("pickup")!;
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,ratio:0,frame:2,stature:1,top:19,bottom:2,build:2,definition:0,
      volume:3,adiposity:4,waist:3,hips:3,chest:3,arms:3,thighs:3,support:1});
    const path=pathFor(scene,pose,"pickup",0,clip.distance,look,clip.seconds);
    const rig=posesFor(path),contact=footingFor(look,path);
    const sites=new Map<number,{base:Vector3;posed:Vector3;final:Vector3}>();
    for(let i=0;i<p.count;i++) {
      const base=new Vector3().fromBufferAttribute(p,i);
      if(Math.hypot((Math.abs(base.x)-.203)/.044,(base.y-1.296)/.044,(base.z+.023)/.051)<1.18)
        sites.set(i,{base,posed:new Vector3(),final:new Vector3()});
    }
    const measure=(phase:number)=>{
      pose("pickup",sample("pickup",phase),.86,0,contact);
      settlePose(scene,look,rig,phase);
      look.move(phase,"pickup",-1);
      scene.updateMatrixWorld(true);
      let peak=0;
      for(const [i,s] of sites) {
        arm.getVertexPosition(i,s.posed);
        dx.fromBufferAttribute(offset,i);
        s.final.copy(s.posed).add(dx);
        peak=Math.max(peak,dx.length());
      }
      let minimum=1,original=1,n=0;
      for(let i=0;i<ix.count;i+=3) {
        const a=sites.get(ix.getX(i)),b=sites.get(ix.getX(i+1)),c=sites.get(ix.getX(i+2));
        if(!a || !b || !c) continue;
        const area=size(a.base,b.base,c.base);
        if(area<1e-10) continue;
        minimum=Math.min(minimum,size(a.final,b.final,c.final)/area);
        original=Math.min(original,size(a.posed,b.posed,c.posed)/area);
        n++;
      }
      assert.ok(n>720 && minimum>.136,"Back of armpit "+[sex,phase,n,minimum]);
      assert.ok(peak<.0039,"Excessive fold correction "+peak);
      if(phase===.455) {
        assert.ok(original<.08 && minimum>4*original,"Unloaded correction "+[original,minimum]);
        assert.ok(peak>.0004);
      }
      return offset.array.slice();
    };
    const deep=measure(.455);
    for(const phase of [0,.25,.34,.49,.56,.65,.9]) measure(phase);
    assert.deepEqual(measure(.455),deep);
    pose("curl",sample("curl",.5));
    look.move(.5,"curl",-1);
    assert.ok(!offset.array.some(x=>x!==0));
  }
});

it("shares only matching neutral morphs and restores collision data after an interrupted draw",()=>{
  const uploads:DataArrayTexture[]=[];
  const bank=sharedMorphs({capabilities:{maxTextureSize:4},initTexture(t){uploads.push(t);}});
  function actor(fold:number) {
    const g=new BufferGeometry();
    const vec=(k:number)=>new Float32BufferAttribute([0,0,1,1,3,0,4,0,k],3);
    g.setAttribute("position",vec(2));
    g.morphAttributes.position=[vec(5),vec(6)];
    g.morphAttributes.normal=[vec(7),vec(fold)];
    g.morphTargetsRelative=true;
    const color=new MeshStandardMaterial(),depth=new MeshDepthMaterial();
    const mesh=new SkinnedMesh(g,color),targets=g.morphAttributes;
    mesh.customDepthMaterial=depth;
    bank.add(mesh,mesh);
    function restored() {
      assert.equal(mesh.material,color);
      assert.equal(mesh.customDepthMaterial,depth);
      assert.equal(g.morphAttributes,targets);
    }
    function uniforms(shadow=false) {
      const shader={uniforms:{}} as WebGLProgramParametersWithUniforms;
      const m=shadow ? mesh.customDepthMaterial! : mesh.material;
      m.onBeforeCompile(shader,null!);
      assert.equal(g.morphAttributes.position,undefined);
      assert.equal(shader.uniforms.morphTargetInfluences!.value,mesh.morphTargetInfluences);
      return shader.uniforms.morphTargetsTexture!.value;
    }
    return {mesh,restored,uniforms};
  }
  const a=actor(8),b=actor(8),other=actor(9);
  b.mesh.morphTargetInfluences![0]=.67;
  assert.equal(uploads.length,2);
  // With a four-texel limit, two rows of three texels hold each layer.
  assert.deepEqual(Array.from((uploads[0]!.image.data as Float32Array).slice(-8)),[4,0,6,0,4,0,8,0]);
  other.mesh.visible=false;
  assert.throws(()=>bank.draw(()=>{
    assert.equal(a.uniforms(),uploads[0]);
    assert.equal(b.uniforms(true),uploads[0]);
    assert.equal(a.mesh.morphTargetInfluences![0],0);
    other.restored();
    throw Error("interrupt");
  }),/interrupt/);
  a.restored();
  b.restored();
  other.mesh.visible=true;
  assert.equal(bank.draw(()=>other.uniforms()),uploads[1]);
  other.restored();
});

it("uses the current jaw transform for the chest and shirt after a backward speech seek",async()=>{
  const {scene,skin}=await adult();
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,head);
  look.apply({...profile(0,0),sex:0,stature:0,build:0,frame:0,definition:2,top:1,bottom:1,
    ratio:2,age:3,eyelids:1,bridge:2,asymmetry:2,expression:2,gaze:0,style:1});
  const shader={vertexShader:"",fragmentShader:"",uniforms:{}} as WebGLProgramParametersWithUniforms;
  skin.customDepthMaterial!.onBeforeCompile(shader,undefined!);
  const drift=shader.uniforms.pecDrift!.value as Vector3[];
  function seek(t:number) {
    pose("squat",0);
    scene.updateMatrixWorld(true);
    look.move(t,"talk",-1,undefined,3.2,{seconds:t*3.2,speaking:true,portrait:true});
    scene.updateMatrixWorld(true);
    return drift.flatMap(v=>v.toArray());
  }
  seek(.18);
  const spoken=seek(.697);
  assert.ok(spoken.some(x=>Math.abs(x)>.0001));
  seek(.412);
  assert.deepEqual(seek(.697),spoken);
});
