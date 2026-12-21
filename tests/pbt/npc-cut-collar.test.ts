import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Matrix4, Ray, Vector3, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { kneeShift } from "../../apps/web/src/npc/fitness-layers.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { neckline } from "../../apps/web/src/npc/fitness-sew-surface.ts";
import { daywear, footwear, parseCollection, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

// Probe across the open edge of the fitted bodice. The band has to
// cover both sides of the seam, even directly under the metal button.
function checkStand(top:SkinnedMesh,collar:SkinnedMesh,rim:number[]) {
  const rest=top.geometry.getAttribute("cutPosition"),live=top.geometry.getAttribute("position");
  const {skeleton}=top,spine=skeleton.bones.findIndex(b=>b.name==="Spine2");
  const chest=new Matrix4().multiplyMatrices(skeleton.bones[spine]!.matrixWorld,skeleton.boneInverses[spine]!);
  const up=new Vector3(0,1,0).transformDirection(chest);
  const cloth=collar.geometry.getAttribute("position"),trim=collar.geometry.getAttribute("border");
  const points=Array.from({length:cloth.count},(_,i)=>collar.applyBoneTransform(i,new Vector3().fromBufferAttribute(cloth,i)));
  const idx=collar.geometry.index!;
  const ray=new Ray(),hit=new Vector3();
  function covered() {
    for(let i=0;i<idx.count;i+=3) {
      const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
      if(trim.getZ(a) || !ray.intersectTriangle(points[a]!,points[b]!,points[c]!,false,hit)) continue;
      if(Math.abs(ray.origin.distanceTo(hit)-.03)<.012) return true;
    }
    return false;
  }
  let front=0,back=0;
  for(const i of rim) {
    const x=rest.getX(i),z=rest.getZ(i)-.025;
    if(Math.abs(x)>.039 || Math.abs(z)<.035) continue;
    if(z>0) front++; else back++;
    const edge=top.applyBoneTransform(i,new Vector3().fromBufferAttribute(live,i));
    ray.direction.set(-x,0,-z).transformDirection(chest);
    for(const height of [-.002,0,.003,.007]) {
      ray.origin.copy(edge).addScaledVector(ray.direction,-.03).addScaledVector(up,height);
      assert.ok(covered(),`missing stand at (${x}, ${z}), ${height} above seam`);
    }
  }
  assert.ok(front>8 && back>8);
}

it("sews the split stand to the front and nape of the puff-sleeve bodice",async()=>{
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const bin=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,clips);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bin("training")),
    parseHead(bin("head")),{footwear:parseCollection(bin("footwear"),footwear),
      daywear:parseCollection(bin("daywear"),daywear),tailoring:parseCollection(bin("tailoring"),tailoring)});
  const red={...profile(0,3),sex:0,stature:1,frame:1,build:1,ratio:1,definition:1,age:1,style:16,
    face:3,top:43,bottom:25,legLength:1,legVolume:2,sleeveShape:0,sleeveVolume:2,footwear:31,fabric:27,neckline:2};
  const clip=clips.get("idle")!;
  for(const p of [red,{...red,sex:1,frame:0,build:0,ease:1},{...red,frame:2,build:2,ease:3}]) {
    look.apply(p);
    const top=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const collar=scene.getObjectByName("Cut details") as SkinnedMesh;
    const rim=neckline(top.geometry);
    const shift=kneeShift(p.ratio,"idle");
    const path=pathFor(scene,pose,"idle",shift,clip.distance,look,clip.seconds,undefined,clip.seconds);
    for(const phase of [.402,.86]) {
      pose("idle",sample("idle",phase),.86,shift,footingFor(look,path),{phase,gesture:p.gesture,broad:!!p.sex});
      settlePose(scene,look,posesFor(path),phase);
      scene.updateMatrixWorld(true);
      look.move(phase,"idle",-1,path,clip.seconds,{seconds:phase*clip.seconds,speaking:false,headMotion:1});
      checkStand(top,collar,rim);
    }
  }
});
