// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import * as T from "three";
import { People } from "../../apps/web/src/island/region/people.ts";
import { Traffic } from "../../apps/web/src/island/region/streets.ts";
import type { Road } from "../../apps/web/src/island/region/roads.ts";

// The app and test runner can load different module builds of Three.
const instanced=(mesh:T.Object3D):mesh is T.InstancedMesh=>
  (mesh as T.InstancedMesh).isInstancedMesh===true;

const height=()=>20;
const street:Road={x1:-85,z1:0,x2:85,z2:0,bridge:false,kind:"street",name:"Lane",width:8};
const roads={query:()=>[street],nearest:()=>street};
const pose={x:0,z:0,u:1,v:0};
const batch=(mesh:T.InstancedMesh)=>mesh.instanceMatrix.array.slice(0,16*mesh.count);

test("both sidewalks carry pedestrians, with extra groups near a transit stop",()=>{
  const quiet=new Traffic(roads,{height});
  const station=new Traffic(roads,{height});
  let requests=0;
  station.hubs=()=>{requests++;return [{x:0,z:0,use:"transit"}];};
  for(const t of [quiet,station])t.update(0,0,167,0);
  const people=(t:Traffic)=>t.children[3] as T.InstancedMesh;
  const count=people(quiet).count;
  assert.ok(count>80 && people(station).count>count*1.3);
  const parts=batch(people(quiet));
  const sides=parts.filter((_,i)=>i%16===14);
  assert.ok(sides.some(z=>z>4) && sides.some(z=>z< -4));
  assert.ok(sides.every(z=>Math.abs(z)>4 && Math.abs(z)<6.3));
  const first=batch(people(station));
  station.update(0,0,167,0);
  assert.deepEqual(batch(people(station)),first);
  station.update(0,0,167,.16);
  assert.notDeepEqual(batch(people(station)),first);
  assert.equal(requests,1);
  station.invalidate();
  station.update(0,0,167,.16);
  assert.equal(requests,2);
});

test("mapped footprint suppresses walkers under walls and reset clears both batches",()=>{
  const b={id:1,height:9,x:0,z:5,minX:-95,minZ:4,maxX:95,maxZ:7,outline:[-95,4,95,4,95,7,-95,7]};
  const t=new Traffic(roads,{height},{query:()=>[b],nearest:()=>b});
  for(const range of [65,150,410]){
    t.update(0,0,range,.1);
    const crowds=t.children.slice(2).filter(instanced);
    assert.equal(crowds.length,2);
    assert.ok(crowds.some(m=>m.count>0));
    for(const m of crowds)assert.ok(batch(m).every((v,i)=>i%16!==14 || v<0));
  }
  t.reset();
  t.traverse(mesh=>{
    if(instanced(mesh))assert.equal(mesh.count,0);
  });
});

test("a moving dog adds a connected lead, muzzle, ears, four legs and tail",()=>{
  const people=new People();
  const draw=(t:number,pet:boolean)=>{
    people.begin(0,0,30,t,0,0);
    people.human(pose,0,.123,t*1.4,1.4,false,pet?{ahead:.9,across:-.66,rise:.08}:undefined);
    return batch(people.near);
  };
  const owner=draw(0,false),dog=draw(0,true);
  assert.equal((dog.length-owner.length)/16,12);
  const lead=new T.Matrix4().fromArray(dog,owner.length);
  const collar=new T.Vector3(0,.5,0).applyMatrix4(lead);
  assert.ok(collar.x>.99 && Math.abs(collar.z+.66)<.01 && collar.y>.3 && collar.y<.82);
  assert.notDeepEqual(draw(.08,true).slice(-80),dog.slice(-80));
  assert.deepEqual(draw(0,true),dog);
});

test("rooftop occupants stay in their reserved circles at any orientation and camera scale",()=>{
  const people=new People();
  fc.assert(fc.property(fc.integer({min:0,max:360}),fc.integer({min:0,max:999}),fc.boolean(),(degrees,n,near)=>{
    const a=degrees*Math.PI/180;
    people.begin(0,0,near?45:200,n/4,0,0);
    people.terraces([{...pose,y:20,u:Math.cos(a),v:Math.sin(a),radius:1.2,seed:n/1000}]);
    const mesh=near?people.near:people.far;
    assert.ok(mesh.count>=7);
    const parts=batch(mesh);
    for(let i=0;i<parts.length;i+=16){
      assert.ok(Math.hypot(parts[i+12]!,parts[i+14]!)<1.2);
      assert.ok(parts[i+13]!>=20 && parts[i+13]!<=22.1);
    }
  }),{numRuns:40});
  people.reset();
  people.terraces([{...pose,y:2,radius:1,seed:2},{...pose,y:NaN,radius:2,seed:3}]);
  assert.equal(people.near.count+people.far.count,0);
});

test("crowds in rain remain bounded and upload only populated transforms",()=>{
  const people=new People();
  people.begin(0,0,18,1,1,.85);
  for(let i=0;i<1500;i++)people.human({...pose,x:i/5},25,i/1500,1.2,1.2);
  people.finish();
  for(const mesh of [people.near,people.far]){
    assert.ok(mesh.count>0 && mesh.count<=mesh.instanceMatrix.count);
    assert.equal(mesh.instanceMatrix.updateRanges[0]?.count,mesh.count*16);
    assert.ok(batch(mesh).every(Number.isFinite));
  }
});
