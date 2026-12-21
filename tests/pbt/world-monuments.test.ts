// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { Buildings } from "../../apps/web/src/island/region/buildings.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { monument, monumentHeight } from "../../apps/web/src/island/region/monuments.ts";
import { inverse,project,tangent } from "../../apps/web/src/island/region/coordinates.ts";

function site(x:number,z:number,w:number,d:number,height:number) {
  return {id:1,x,z,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,height,outline:[]};
}
const ground=16;
function geometry(b:Blocks,height:number,detail:number){
  const g=b.geometry();
  const p=g.getAttribute("position");
  assert.ok(p.count>100);
  assert.ok(p.array.every(Number.isFinite));
  assert.ok(g.getAttribute("normal").array.every(Number.isFinite));
  const n=g.index!.count/3;
  assert.ok(n<(detail?7500:3200),String(n));
  g.computeBoundingBox();
  const {min,max}=g.boundingBox!;
  assert.ok(Math.abs(max.y-ground-height)<.01);
  assert.ok(min.y<ground);
  return {p,min,max,n};
}

test("the surveyed City Hall and Ferry Building carry aligned towers at every detail level",()=>{
  const data=gunzipSync(readFileSync("apps/web/public/world-data/buildings-v1.bin"));
  const map=Buildings.decode(new Uint8Array(data).buffer);
  for(const [id,lon,lat,height,u,v,offset] of [
    [41,-122.419226,37.779277,93.726,.15853,.98735,0],
    [58,-122.393418,37.795552,74.676,-.59048,-.80705,24],
  ] as const){
    const {x,z}=project(lon,lat);
    const home=map.query(x,z,x,z).find(b=>b.id===id)!;
    assert.ok(home);
    const p=inverse(home.x,home.z);
    assert.ok(Math.abs(monumentHeight(home,p.lon,p.lat)-height)<.001);
    assert.equal(monumentHeight({...home,id:id+1},p.lon,p.lat),home.height);
    assert.equal(monumentHeight(home,p.lon+.001,p.lat),home.height);
    for(const detail of [0,1,2]){
      const b=new Blocks();
      assert.ok(monument(b,home,ground,p.lon,p.lat,detail));
      const {p:positions,min,max}=geometry(b,height,detail);
      assert.ok(Math.abs(min.x-home.minX)<3 && Math.abs(max.x-home.maxX)<3);
      assert.ok(Math.abs(min.z-home.minZ)<3 && Math.abs(max.z-home.maxZ)<3);
      for(let i=0;i<positions.count;i++)if(positions.getY(i)>ground+height-.01){
        assert.ok(Math.abs(positions.getX(i)-home.x-v*offset)<.01);
        assert.ok(Math.abs(positions.getZ(i)-home.z+u*offset)<.01);
      }
    }
  }
});

test("DataSF's low annex and the Shanghai building envelope anchor complete towers",()=>{
  for(const detail of [0,1,2]){
    const sf=new Blocks(),sh=new Blocks();
    assert.ok(monument(sf,site(0,0,22.375,41.375,5.97),ground,-122.405833,37.802470,detail));
    const tower=geometry(sf,55.47,detail);
    assert.ok(tower.max.x<12 && tower.min.z< -18);
    assert.ok(monument(sh,site(0,0,97.6,98.1,468),ground,121.495166,31.241937,detail));
    const {p}=geometry(sh,468,detail);
    let radius=0;
    for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-ground-96.5)<.5)
      radius=Math.max(radius,Math.hypot(p.getX(i)-9,p.getZ(i)-5));
    assert.ok(Math.abs(radius-25)<.01);
  }
});

test("four mapped Paris piers emit one open tower across a tile seam",()=>{
  const projection=tangent(2.2945,48.85826);
  for(const detail of [0,1,2]){
    let count=0;
    for(const [x,z] of [[-1.1,-70.8],[70.9,-1.2],[.9,70.9],[-71,.8]] as const){
      const b=new Blocks(),{lon,lat}=projection.inverse(x,z);
      assert.ok(monument(b,site(x,z,33,33,4),ground,lon,lat,detail));
      assert.equal(monumentHeight(site(x,z,33,33,4),lon,lat),330);
      if(b.geometry().getAttribute("position").count===0)continue;
      const {p,min,max}=geometry(b,330,detail);
      assert.ok(max.x>88 && max.x<89 && min.z< -88 && min.z> -89);
      for(let i=0;i<p.count;i++)if(p.getY(i)<ground+56)
        assert.ok(Math.hypot(p.getX(i),p.getZ(i))>20);
      count++;
    }
    assert.equal(count,1);
  }
});

test("adjacent buildings, invalid coordinates, and stale footprints fall through",()=>{
  const b=new Blocks();
  for(const [lon,lat] of [[2.2945,48.85826],[-122.405833,37.80247],[121.495166,31.241937],[NaN,NaN]] as const)
    for(const w of [6,33,180])assert.equal(monument(b,site(0,0,w,w,4),ground,lon,lat,1),false);
  assert.equal(b.geometry().getAttribute("position").count,0);
});
