import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { MathUtils, Vector3, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { eyeTrack } from "../../apps/web/src/npc/fitness-gaze.ts";
import { headAngles, headGesture } from "../../apps/web/src/npc/fitness-gesture.ts";
import { pathFor, posesFor } from "../../apps/web/src/npc/fitness-inertia.ts";
import { eyePose } from "../../apps/web/src/npc/fitness-motion.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
const durations=[.6,clips.get("sprint")!.seconds,clips.get("run")!.seconds,1.2,1.6,2,3.2,4.8];

it("keeps full head movement on short cycles without a speed spike or a loop seam",()=>{
  const n=1024;
  for(const period of durations) for(let key=1;key<=4;key++) {
    let low=0,high=0,peak=0;
    let last=headAngles(key,0,period);
    const axis=key===1 ? "yaw" : key===3 ? "roll" : "pitch";
    for(let i=1;i<=n;i++) {
      const a=headAngles(key,i/n,period);
      low=Math.min(low,a[axis]);
      high=Math.max(high,a[axis]);
      const v=Math.hypot(a.pitch-last.pitch,a.roll-last.roll,a.yaw-last.yaw)*n/period;
      peak=Math.max(v,peak);
      last=a;
    }
    assert.ok(peak<10.3,"Gesture "+key+" at "+period+" s reached "+peak+" rad/s");
    if(key===1) assert.ok(high>.969 && low<-.798);
    if(key===2) assert.ok(high>.677);
    if(key===3) assert.ok(high>.39 && low<-.39);
    if(key===4) assert.ok(high>.32);
    assert.deepEqual(last,headAngles(key,0,period));
    const h=1.e-5;
    const left=headAngles(key,-h,period),right=headAngles(key,h,period);
    assert.ok(Math.abs(left[axis]+right[axis]-2*last[axis])<2.e-7);
  }
  for(const seconds of [0,-1,NaN,Infinity]) assert.deepEqual(headAngles(1,.171,seconds),headAngles(1,.171));
  assert.deepEqual(headAngles(1,.264,3.2),headAngles(1,.36,3.2));
});

it("uses playback duration for the visible head, gaze lead, and cached hair track",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,clips),turn=headGesture(scene)[1]!;
  const skin=scene.getObjectsByProperty("isSkinnedMesh",true)[0] as SkinnedMesh;
  const sight=eyeTrack(skin);
  const {bones,boneInverses}=skin.skeleton;
  const index=bones.findIndex(b=>b.name==="Head");
  const point=new Vector3(.026,1.712,.131);
  const clip=clips.get("sprint")!;
  const path=(seconds:number)=>pathFor(scene,pose,"sprint",0,clip.distance,undefined,clip.seconds,turn,seconds);
  const natural=path(clip.seconds);
  assert.equal(pathFor(scene,pose,"sprint",0,clip.distance,undefined,clip.seconds,turn),natural);
  assert.notEqual(path(3.2),natural);
  for(const duration of [clip.seconds,1.2,3.2,2,clip.seconds]) {
    const rig=posesFor(path(duration))!,head=rig.indices.get("Head")!;
    for(const i of [0,31,75,92,54,7,48,31]) {
      const phase=i/rig.frames.length;
      pose("sprint",sample("sprint",phase),.86,0);
      turn.apply(phase,duration);
      scene.updateMatrixWorld(true);
      const live=point.clone().applyMatrix4(boneInverses[index]!).applyMatrix4(bones[index]!.matrixWorld);
      const replay=point.clone().applyMatrix4(rig.frames[i]![head]!);
      assert.ok(live.distanceTo(replay)<1.e-6);
      const at=headAngles(1,phase,duration);
      const future=headAngles(1,phase+Math.min(.079,.092/duration),duration);
      const eyes=eyePose(phase*duration,0,3);
      const wish=MathUtils.clamp(.35*eyes.horizontal+.54*(future.yaw-at.yaw)+.16*future.yaw,-.49,.49);
      assert.ok(Math.abs(sight(phase*duration,0,3,phase,1,duration,0).horizontal-wish)<1.e-7);
    }
  }
  assert.equal(path(clip.seconds),natural);
});
