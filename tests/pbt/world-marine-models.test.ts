// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { marineSize, MarineModels, type MarineKind } from "../../apps/web/src/island/region/marine-models.ts";

const kinds=Object.keys(marineSize) as MarineKind[];
const active=(scene:T.Scene)=>scene.children.filter((m):m is T.InstancedMesh=>m.visible);
const transforms=(mesh:T.InstancedMesh)=>mesh.instanceMatrix.array.slice(0,mesh.count*16);

test("hulls match navigation dimensions and turn with the heading at a changing tide",()=>{
  const scene=new T.Scene(),models=new MarineModels(scene);
  for(const kind of kinds){
    if(kind==="wader" || kind==="swimmer")continue;
    const {length,beam,height}=marineSize[kind];
    for(const heading of [0,Math.PI/2]){
      const tide=heading?1.73:-1.41;
      models.begin(5);
      models.add(kind,21,tide,-36,heading,3,0);
      models.end();
      const hull=active(scene).find(m=>m.geometry.hasAttribute("color"))!;
      assert.equal(hull.count,1);
      hull.computeBoundingBox();
      const {min,max}=hull.boundingBox!;
      assert.ok(min.y<tide && max.y>tide && max.y<tide+height+.1);
      assert.ok(Math.abs((heading?max.x-min.x:max.z-min.z)-length)<.01);
      if(kind!=="fishing")assert.ok(Math.abs((heading?max.z-min.z:max.x-min.x)-beam)<.01);
      assert.ok(hull.geometry.index!.count/3<1500);
    }
  }
  models.dispose();
  assert.equal(scene.children.length,0);
});

test("paddles, steps, and swim strokes animate continuously and the wake follows astern",()=>{
  const scene=new T.Scene(),models=new MarineModels(scene);
  for(const kind of ["kayak","wader","swimmer"] as const){
    const frame=(time:number)=>{
      models.begin(time);
      models.add(kind,0,0,0,Math.PI/2,4,1.34);
      models.end();
      const body=active(scene).find(m=>m.instanceColor)!;
      return transforms(body);
    };
    const start=frame(0);
    assert.notDeepEqual(start,frame(.12));
    assert.deepEqual(start,frame(0));
    const wake=active(scene).find(m=>(m.material as T.Material).transparent);
    if(kind==="kayak"){
      wake!.computeBoundingBox();
      assert.ok(wake!.boundingBox!.max.x<0);
    }else assert.equal(wake,undefined);
  }
  models.dispose();
});

test("marine draws stay bounded, reject invalid positions, and clear interrupted frames",()=>{
  const scene=new T.Scene(),models=new MarineModels(scene);
  models.begin(20);
  for(let i=0;i<160;i++)for(const kind of kinds)models.add(kind,i,2,-i,i,i,2);
  models.end();
  assert.equal(active(scene).length,8);
  for(const mesh of active(scene)){
    assert.ok(mesh.count>0 && mesh.count<=mesh.instanceMatrix.count);
    assert.equal(mesh.instanceMatrix.updateRanges[0]!.count,mesh.count*16);
    assert.ok(transforms(mesh).every(Number.isFinite));
  }
  models.begin(1);
  models.add("sail",1,0,2,0,1,4);
  models.begin(2);
  for(const kind of kinds)models.add(kind,NaN,0,0,0,4,0);
  models.end();
  assert.equal(active(scene).length,0);
  models.dispose();
});
