// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import fc from "fast-check";
import {baySand,oceanBeachHeight,oceanBeachProfile,sandCover} from "../../apps/web/src/island/region/beach-sites.ts";
import {beachSites} from "../../apps/web/src/island/region/beaches.ts";
import {shoreFraction} from "../../apps/web/src/island/region/shoreline.ts";
import {WorldMap} from "../../apps/web/src/island/region/stream.ts";
import {Terrain} from "../../apps/web/src/island/region/terrain.ts";
import {surfaces} from "../../apps/web/src/island/region/vectors.ts";
import type {Relief} from "../../apps/web/src/island/region/relief.ts";

test("Ocean Beach uses the measured MSL to MHW spacing at every interior transect",async()=>{
  const terrain=await Terrain.from(new Response(readFileSync(new URL(
    "../../apps/web/public/world-data/terrain-v1.bin",import.meta.url))));
  const camera=oceanBeachProfile(3240)!;
  assert.equal(camera.x,-10002.51);
  assert.equal(camera.width,16.55);
  assert.equal(sandCover(camera.x+110,3240,4.8),1);
  assert.ok(baySand(camera.x+154,3240));
  for(let d=145;d<185;d++){
    const delta=sandCover(camera.x+d,3240,5)-sandCover(camera.x+d+1,3240,5);
    assert.ok(delta>=0 && delta<.05);
  }
  for(let z=2640;z<=7280;z+=20){
    const {x,width}=oceanBeachProfile(z)!;
    assert.ok(width>12 && width<22);
    assert.ok(Math.abs(terrain.height(x,z))<1e-8);
    assert.ok(Math.abs(terrain.height(x+width,z)-.644)<1e-8);
    assert.ok(baySand(x-12,z) && baySand(x+width,z));
    assert.equal(baySand(x+182,z),false);
    // The apron should have one contiguous waterline from ebb to spring tide.
    let h=-3;
    for(let k=-96;k<=96;k++){
      const value=terrain.height(x+k*1.25,z);
      assert.ok(value>=Math.min(1.35,h)-1e-6);
      h=value;
    }
  }
  const sites=beachSites(terrain,undefined,-9948,3240);
  assert.ok(sites.length>64);
  for(const p of sites){
    assert.equal(p.kind,"surf");
    assert.ok(terrain.height(p.x+p.depth,p.z)>.9 && p.depth<52);
  }
});

test("survey joins leave adjacent land and offshore water alone",()=>{
  fc.assert(fc.property(fc.integer({min:2520,max:7400}),fc.integer({min:-3,max:12}),(z,h)=>{
    const p=oceanBeachProfile(z)!;
    for(const d of [-135,97])assert.equal(oceanBeachHeight(p.x+d,z,h),h);
    const left=oceanBeachHeight(p.x-120+1e-4,z,h);
    const right=oceanBeachHeight(p.x+p.berm-1e-4,z,h);
    assert.ok(Math.abs(left-h)<1e-7 && Math.abs(right-h)<1e-7);
  }));
  assert.equal(oceanBeachProfile(NaN),undefined);
  assert.equal(oceanBeachHeight(NaN,3240,-3),-3);
  for(const z of [2520,7400])assert.equal(oceanBeachHeight(oceanBeachProfile(z)!.x,z,3),3);
  assert.equal(oceanBeachHeight(-5070,-640,2.2),2.2);
});

const sand=surfaces.indexOf("sand")+1;
const sea=255;
const tile=(code:number)=>new Uint8Array(512*512).fill(code);
test("saltwater distance crosses the date line and excludes pools, rivers, and seawalls",()=>{
  const beach=tile(sand),water=tile(sea);
  const atlas=new Map([[2,{mask:beach}],[16383*16384+2,{mask:water}]]);
  const distance=(x:number)=>shoreFraction(atlas,beach,0,2,x,256.45,0,sand);
  const metres=40075017/(16384*512);
  fc.assert(fc.property(fc.integer({min:1,max:599}),value=>{
    const x=value/100;
    assert.ok(Math.abs(distance(x)-Math.min(1,x*metres/24))<1e-7);
  }));
  assert.equal(distance(Infinity),1);
  const edge=16383*16384+2;
  for(const code of [253,254,0]){
    atlas.set(edge,{mask:tile(code)});
    assert.equal(distance(.1),1);
  }
  atlas.delete(edge);
  assert.equal(distance(.1),1);
  atlas.set(edge,{mask:water});
  for(let j=0;j<512;j++)beach[j*512]=surfaces.indexOf("paved")+1;
  assert.equal(distance(1.5),1);
});

test("streamed beaches keep surveyed elevations and dry inland sand",()=>{
  const map=new WorldMap({height:()=>2} as unknown as Relief);
  const vectors=new Map([[8192*16384+8192,{mask:tile(sand)}],[8191*16384+8192,{mask:tile(sea)}]]);
  Object.assign(map,{vectors});
  assert.equal(map.height(-.25,10),.04);
  assert.equal(map.cover(-.25,10),-1);
  assert.ok(map.height(.25,10)<.1);
  assert.equal(map.cover(.25,10),3);
  assert.ok(map.height(10,10)>map.height(9,10));
  assert.equal(map.height(30,10),2);
  assert.equal(map.cover(30,10),2);
  Object.assign(map,{survey:{active:true,sample:()=>2.41}});
  assert.equal(map.height(5,10),2.41);
  assert.equal(map.height(-.25,10),.04);
});
