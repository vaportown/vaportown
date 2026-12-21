// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Mesh } from "three";
import { bayTraffic } from "../../apps/web/src/island/region/maritime.ts";
import { marineSize } from "../../apps/web/src/island/region/marine-models.ts";
import { landmarks, deckHeight } from "../../apps/web/src/island/region/landmarks.ts";
import { Terrain } from "../../apps/web/src/island/region/terrain.ts";

test("a full Bay circuit stays on surveyed water, under the bridges, and clear of the piers",async()=>{
  const path=new URL("../../apps/web/public/world-data/terrain-v1.bin",import.meta.url);
  const terrain=await Terrain.from(new Response(new Uint8Array(readFileSync(path))));
  const fleet=bayTraffic(terrain);
  const spans=["Golden Gate Bridge","Bay Bridge"];
  const posts:{x:number;z:number}[]=[];
  const map=landmarks(()=>0);
  for(const bridge of map.children.slice(0,2) as Mesh[]){
    const p=bridge.geometry.getAttribute("position");
    for(let i=0;i<p.count;i++)if(p.getY(i)<0)posts.push({x:p.getX(i),z:p.getZ(i)});
  }
  let stopped=false;
  const crossed=new Set<string>();
  for(let s=0;s<7200;s+=3){
    const poses=fleet.update(0,0,9000,s,-1.7);
    assert.equal(poses.length,19,`hull hit land at ${s} seconds`);
    for(const p of poses){
      const size=marineSize[p.kind];
      assert.ok(p.speed>=0 && p.speed<={cargo:7.71,ferry:16,sail:4}[p.kind]);
      assert.ok(Number.isFinite(p.x+p.z+p.yaw) && p.y===-1.7);
      if(p.kind==="ferry" && p.speed===0)stopped=true;
      assert.equal(p.moored,p.kind==="ferry" && p.speed===0);
      for(const q of poses)if(q.id<p.id){
        assert.ok((p.x-q.x)**2+(p.z-q.z)**2>((size.length+marineSize[q.kind].length)*.5+8)**2);
      }
      if(p.kind==="sail")continue;
      for(const name of spans){
        const height=deckHeight(name,p.x,p.z);
        if(height===undefined)continue;
        if(p.kind==="cargo")crossed.add(name);
        assert.ok(height-9>size.height+2);
        for(const post of posts)assert.ok((p.x-post.x)**2+(p.z-post.z)**2>(size.length*.5+22)**2);
      }
    }
  }
  assert.ok(stopped);
  assert.equal(crossed.size,2);
});

test("travel, pauses, and the end of the cycle preserve vessel identities and headings",()=>{
  const fleet=bayTraffic({height:()=>-3});
  const first=fleet.update(0,0,9000,0,1.5);
  assert.equal(fleet.update(100000,0,400,500,0).length,0);
  assert.equal(fleet.update(0,0,9000,NaN,0).length,0);
  assert.deepEqual(fleet.update(0,0,9000,7200,1.5),first);
  for(const p of fleet.update(0,0,9000,7199.99,.6)){
    const next=first.find(v=>v.id===p.id)!;
    assert.ok(Math.hypot(next.x-p.x,next.z-p.z)<.17);
    assert.ok(Math.cos(next.yaw-p.yaw)>.99);
    assert.equal(next.kind,p.kind);
  }
  const dry=bayTraffic({height:()=>1.5});
  assert.deepEqual(dry.update(0,0,9000,0,2),[]);
});
