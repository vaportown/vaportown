// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {beachSites,Waterfront} from "../../apps/web/src/island/region/beaches.ts";
import {Terrain} from "../../apps/web/src/island/region/terrain.ts";
import type {WorldMap} from "../../apps/web/src/island/region/stream.ts";

const empty={query:()=>[],nearest:()=>undefined};
const level={height:()=>2};
const position=()=>({lon:11,lat:4});
const strand={landUse:(_x:number,z:number)=>z>0 && z<41?"sand" as const:undefined,
  isSea:(_x:number,z:number)=>z<=0,position};

test("play needs a mapped stretch of sand and a saltwater shore, not an inland lake or desert",()=>{
  assert.deepEqual(beachSites(level,{...strand,isSea:()=>false},0,0),[]);
  assert.deepEqual(beachSites(level,{...strand,landUse:()=>"meadow"},0,0),[]);
  const a=beachSites(level,strand,0,0),b=beachSites(level,strand,21,20);
  assert.ok(a.length>18);
  for(const site of a){
    assert.ok(site.z<=0 && site.depth>=6 && site.depth<=42);
    if(Math.abs(site.x)<200)assert.deepEqual(b.find(s=>s.id===site.id),site);
  }
});

test("surveyed sites stay on their own beaches, and Pacific surf stays free of waders",async()=>{
  const terrain=await Terrain.from(new Response(readFileSync(new URL(
    "../../apps/web/public/world-data/terrain-v1.bin",import.meta.url))));
  const a=beachSites(terrain,undefined,-2051,-767);
  assert.ok(a.length>=10 && a.every(s=>s.kind==="cove"));
  assert.ok(beachSites(terrain,undefined,-5070,-640).some(s=>s.kind==="field"));
  assert.deepEqual(beachSites(terrain,undefined,-3770,3260),[]);
  const w=new Waterfront(terrain,empty,empty);
  const seen=new Set<string>();
  w.models.add=kind=>{seen.add(kind);};
  w.update(-2051,-767,90,12,0,0,null,26,1);
  assert.ok(seen.has("swimmer") && seen.has("wader") && seen.has("kayak"));
  assert.ok(!seen.has("jetski"));
  seen.clear();
  w.update(-9948,3240,110,12,.5,0,null,23,1);
  assert.ok(!seen.has("swimmer") && !seen.has("wader"));
  w.models.dispose();
});

test("the waterfront removes stale groups when the map changes and clears swimmers in bad weather",()=>{
  let water=true;
  const world={...strand,isSea:(_x:number,z:number)=>water && z<=0,
    projection:()=>({x:0,z:0})} as unknown as WorldMap;
  const w=new Waterfront(level,empty,empty,world);
  const count=()=>w.children.reduce((total,m)=>total+("isInstancedMesh" in m && "count" in m && typeof m.count==="number"?m.count:0),0);
  const guests=()=>w.children.some(m=>"geometry" in m && !("isInstancedMesh" in m) && m.visible);
  w.update(0,0,75,100,0,0,null,26,1);
  const before=count();
  assert.ok(before>0 && guests());
  for(const [night,rainAmount,windSpeedMps] of [[1,0,0],[0,.8,0],[0,0,16]] as const){
    w.update(0,0,75,102,0,night,{rainAmount,windSpeedMps},26,1);
    assert.equal(count(),0);assert.ok(!guests());
  }
  w.update(0,0,75,100,0,0,null,26,1);
  assert.equal(count(),before);
  water=false;
  w.update(0,0,75,100,0,0,null,26,2);
  assert.equal(count(),0);assert.ok(!guests());
  w.models.dispose();
});
