import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining, trainingMesh } from "../../apps/web/src/npc/fitness-body.ts";
import { gradeSkirt } from "../../apps/web/src/npc/fitness-cut-grade.ts";
import { patterns } from "../../apps/web/src/npc/fitness-patterns.ts";
import { mannequin, parseCollection, daywear } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { upperPattern } from "../../apps/web/src/npc/fitness-cut-details.ts";
import { frontAngle } from "../../apps/web/src/npc/fitness-cut-draft.ts";
import { profile } from "../../apps/web/src/npc/roster.ts";

const wrap={...profile(0,0),top:40,neckline:0};
const pattern=(neckline:number)=>upperPattern({...wrap,neckline}).geometry.getAttribute("chart");

it("takes one folded edge to the sash and leaves crossed bands as an explicit choice",()=>{
  for(const neckline of [0,6]) {
    const chart=pattern(neckline);
    let left=0,right=0;
    for(let i=0;i<chart.count;i++) {
      const a=frontAngle(chart.getX(i)),h=chart.getY(i);
      if(h<1.175 || h>1.23) continue;
      if(a<-.1) left++;
      if(a>.1) right++;
    }
    assert.ok(left>0);
    assert.equal(right>0,neckline===6);
  }
});

it("covers the waist seam and seats the facing ends beneath the sash across sizes",()=>{
  for(const radius of [.126,.211]) for(const neckline of [0,6]) {
    const g=upperPattern({...wrap,neckline},{
      anchor(a,h,at) {
        at.point.set(radius*Math.sin(a),h,.025+radius*Math.cos(a));
      },
      updates:()=>()=>{},
    }).geometry;
    const chart=g.getAttribute("chart"),uv=g.getAttribute("cutUV"),edge=g.getAttribute("border");
    let high=-Infinity,low=Infinity,thickest=0;
    const ends=new Set<number>();
    for(let i=0;i<chart.count;i++) {
      if(edge.getX(i)<.7) continue; // Ignore the turned underside.
      const h=chart.getY(i),a=frontAngle(chart.getX(i));
      if(Math.abs(a)>1.6 && h<1.19) {
        low=Math.min(low,h);
        high=Math.max(high,h);
        thickest=Math.max(thickest,chart.getZ(i));
      }
      // Only a full-length facing has this much cloth along the grain.
      if(uv.getY(i)<.42 || h>1.064) continue;
      ends.add(Math.sign(a));
      assert.ok(h>1.042 && chart.getZ(i)<.003);
      let sash=false;
      for(let j=0;j<chart.count;j++) {
        if(uv.getY(j)>.055 || Math.abs(chart.getX(j)-a)>.035) continue;
        if(Math.abs(chart.getY(j)-h)>.004 || edge.getX(j)<.7) continue;
        if(uv.getX(j)>.2 && chart.getZ(j)>chart.getZ(i)+.001) sash=true;
      }
      assert.ok(sash);
    }
    assert.ok(low>1.016 && low<1.036 && high>1.066 && high<1.09);
    assert.ok(thickest<.006);
    assert.deepEqual(ends,new Set(neckline===6 ? [-1,1] : [-1]));
  }
});

it("spreads the front pleat of the wrap over both knees without flattening its folds",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const skin=scene.getObjectByName("Human") as SkinnedMesh;
  const data=parseTraining(bytes("training")),body=trainingMesh(data,skin);
  const fit=mannequin(skin,body,data),collection=parseCollection(bytes("daywear"),daywear);
  const p={...wrap,legLength:3},top=patterns(p).top!;
  const g=fit.geometry(collection,top.panel%12,p,true);
  gradeSkirt(g,body.geometry,top,p);
  const pos=g.getAttribute("position");
  for(const height of [.475,.612]) {
    const front:number[]=[];
    for(let i=0;i<pos.count;i++) {
      if(Math.abs(pos.getX(i))>.1 || Math.abs(pos.getY(i)-height)>.035 || pos.getZ(i)<.06) continue;
      front.push(pos.getZ(i));
    }
    assert.ok(front.length>=8);
    const span=Math.max(...front)-Math.min(...front);
    assert.ok(span>.012 && span<.1,"front depth "+span);
  }
});
