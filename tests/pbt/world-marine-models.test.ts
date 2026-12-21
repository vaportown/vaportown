// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { marineSize, MarineModels, sectors, type MarineKind } from "../../apps/web/src/island/region/marine-models.ts";

const kinds=Object.keys(marineSize) as MarineKind[];
const active=(scene:T.Scene)=>scene.children.filter((m):m is T.InstancedMesh=>m.visible);
const transforms=(mesh:T.InstancedMesh)=>mesh.instanceMatrix.array.slice(0,mesh.count*16);

test("navigation sectors follow the vessel heading and taper where the stern takes over",()=>{
  for(const yaw of [0,Math.PI/2,Math.PI,-.211]){
    const view=(degrees:number)=>sectors(yaw,Math.sin(yaw+degrees*Math.PI/180),Math.cos(yaw+degrees*Math.PI/180));
    assert.deepEqual(view(0),{port:1,starboard:1,ahead:1,stern:0});
    assert.deepEqual(view(90),{port:1,starboard:0,ahead:1,stern:0});
    assert.deepEqual(view(-90),{port:0,starboard:1,ahead:1,stern:0});
    assert.deepEqual(view(180),{port:0,starboard:0,ahead:0,stern:1});
    for(const s of [-1,1]){
      assert.ok(Math.abs(view(s*112.5).stern-.5)<1e-10);
      assert.equal(view(s*109).stern,0);
      assert.equal(view(s*115).stern,1);
    }
  }
});

test("night lamps, cabin windows, and reflected light follow course, tide, and mooring",()=>{
  const scene=new T.Scene(),m=new MarineModels(scene);
  const lit=()=>active(scene).filter(o=>(o.material as T.Material).blending===T.AdditiveBlending);
  const color=(mesh:T.InstancedMesh,i:number)=>{
    const c=new T.Color();mesh.getColorAt(i,c);return c.getHex();
  };
  const show=(kind:"cargo"|"sail"|"ferry",x:number,z:number,moored=false,night=1)=>{
    m.begin(20,night,{x,y:54,z});
    m.add(kind,0,1.5,0,0,9,0,moored);
    m.end();
    return lit();
  };
  const [lamps,glints]=show("cargo",0,300);
  assert.ok(lamps && glints);
  assert.equal(lamps.count,4);
  assert.equal(color(lamps,0),0xff1410);
  assert.equal(color(lamps,1),0x10ff72);
  assert.equal(color(lamps,2),color(lamps,3));
  const pose=transforms(lamps);
  assert.ok(pose[12]!>0 && pose[28]!<0);
  assert.ok(pose[61]!>pose[45]! && pose[62]!<pose[46]!);
  assert.ok(transforms(glints).every((n,i)=>i%16!==13 || Math.abs(n-1.556)<.001));
  const pass=show("ferry",-120,0)[0]!;
  assert.equal(pass.count,2);
  assert.equal(color(pass,0),0x10ff72);
  assert.equal(show("ferry",0,150)[0]!.count,3);
  assert.equal(show("sail",0,150)[0]!.count,2);
  assert.equal(show("sail",0,-150)[0]!.count,1);
  assert.equal(color(lit()[0]!,0),0xfff4dc);
  assert.equal(show("ferry",0,150,true).length,0);
  const ferry=active(scene)[0]!;
  const uv=ferry.geometry.getAttribute("uv");
  assert.ok(uv && uv.array.some(v=>v>0));
  assert.equal(show("cargo",0,150,false,0).length,0);
  m.begin(18,1,{x:0,y:5,z:NaN});
  m.add("cargo",0,1,0,0,0,1);
  m.end();
  assert.equal(lit().length,0);
  m.dispose();
  assert.equal(scene.children.length,0);
});

test("light batches stay bounded at capacity and reflections avoid dry land",()=>{
  for(const water of [true,false]){
    const scene=new T.Scene(),m=new MarineModels(scene,()=>water);
    m.begin(2,1,{x:15,y:13,z:120});
    for(let i=0;i<180;i++)for(const kind of kinds)m.add(kind,0,1,0,0,i,2);
    m.end();
    const lit=active(scene).filter(o=>(o.material as T.Material).blending===T.AdditiveBlending);
    assert.equal(lit.length,water?2:1);
    for(const lamp of lit){
      assert.ok(lamp.count<=lamp.instanceMatrix.count);
      assert.ok(transforms(lamp).every(Number.isFinite));
    }
    m.begin(3);
    m.end();
    assert.equal(active(scene).length,0);
    m.dispose();
  }
});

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
