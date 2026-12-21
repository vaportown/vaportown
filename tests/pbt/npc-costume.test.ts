import { it } from "node:test";
import assert from "node:assert/strict";
import { costumePattern } from "../../apps/web/src/npc/fitness-costume.ts";
import { costumeOption, waistHeight } from "../../apps/web/src/npc/fitness-costume-book.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { profile, traits } from "../../apps/web/src/npc/roster.ts";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { type SkinnedMesh } from "three";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

it("drafts every waist, shoulder, and overskirt cut with finite material coordinates",()=>{
  const source={...profile(0,0),top:43,bottom:25,legLength:1};
  assert.ok(waistHeight(source,0)>waistHeight({...source,top:0},0));
  assert.equal(costumeOption("claspPlace",source),false);
  assert.equal(costumeOption("fringeLength",source),false);
  for(let i=1;i<traits.peplum.length;i++) {
    const p={...source,peplum:i,waistPiece:i,capelet:i,tierLength:i%traits.tierLength.length,
      tierCount:i%traits.tierCount.length,tierEdge:i%traits.tierEdge.length,clasp:i%traits.clasp.length,
      waistLevel:i%traits.waistLevel.length,capeDrop:i%traits.capeDrop.length,fringe:i%traits.fringe.length,
      ribbon:i%traits.ribbon.length,fringeLength:i%traits.fringeLength.length};
    const {geometry:g,start,end}=costumePattern(p);
    const chart=g.getAttribute("chart"),uv=g.getAttribute("cutUV"),border=g.getAttribute("border");
    assert.ok(end>=.596 && start>end);
    assert.ok(chart.count>1500 && chart.count<100000);
    assert.equal(chart.count,uv.count);
    assert.equal(chart.count,border.count);
    let lo=Infinity,hi=-Infinity;
    for(let j=0;j<chart.count;j++) {
      lo=Math.min(lo,chart.getY(j));
      hi=Math.max(hi,chart.getY(j));
    }
    assert.ok(lo>.51 && hi<1.56,`${i} pattern height ${lo}–${hi}`);
    for(const field of [chart,uv,border]) assert.ok(field.array.every(Number.isFinite));
    assert.ok(g.index!.array.every(id=>id>=0 && id<chart.count));
  }
});

it("reuses the fitted sheet when changing trim and frees it when the layers come off",async()=>{
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const unpack=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(unpack("training")),parseHead(unpack("head")));
  const p={...profile(0,0),top:0,bottom:0,sex:0,peplum:2,tierLength:3,waistPiece:1,clasp:5,capelet:2,fringe:3};
  look.apply(p);
  const sheet=scene.getObjectByName("Costume panels") as SkinnedMesh;
  assert.ok(sheet && sheet.customDepthMaterial);
  const g=sheet.geometry;
  const weights=g.getAttribute("skinWeight");
  for(let i=0;i<weights.count;i++) assert.ok(Math.abs(1-weights.getX(i)-weights.getY(i)-weights.getZ(i)-weights.getW(i))<.00001);
  const state=(t:number)=>{
    pose("squat",83*t);
    look.move(t,"squat",-1,undefined,3.2,{seconds:3.2*t,speaking:false});
    scene.updateMatrixWorld(true);
    const position=g.getAttribute("position").array;
    assert.ok(position.every(Number.isFinite));
    return position.slice();
  };
  const worn=state(.19);
  state(.51);
  assert.deepEqual(state(.19),worn);
  let released=0;
  g.addEventListener("dispose",()=>released++);
  look.apply({...p,costumeAccent:4});
  assert.equal(released,0);
  assert.equal(sheet.geometry,g);
  look.apply({...p,tierCount:1});
  assert.equal(released,1);
  assert.notEqual(sheet.geometry,g);
  look.apply({...p,surface:1});
  assert.equal(scene.getObjectByName("Costume panels"),undefined);
});
