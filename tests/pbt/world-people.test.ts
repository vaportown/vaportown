// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import * as T from "three";
import { People } from "../../apps/web/src/island/region/people.ts";
import { ageMix } from "../../apps/web/src/island/region/age-mix.ts";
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

test("an elevated crossing leaves the same people visible on both sidewalks",()=>{
  const b={id:1,height:11,x:0,z:0,minX:-95,minZ:-12,maxX:95,maxZ:12,outline:[-95,-12,95,-12,95,12,-95,12]};
  const under=(base:number)=>{
    const span={...b,parts:[{...b,base,height:b.height-base}]};
    const t=new Traffic(roads,{height},{query:()=>[span],nearest:()=>span});
    t.update(0,0,65,.1);
    return t.children.slice(2).filter(instanced).flatMap(m=>Array.from(batch(m)).filter((_,i)=>i%16===14));
  };
  assert.equal(under(1).length,0);
  const visible=under(8);
  assert.ok(visible.some(z=>z<0) && visible.some(z=>z>0));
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

test("nearby walkers retain complete bodies after a crowd fills the outer rings",()=>{
  for(const range of [45,220]){
    const people=new People();
    people.begin(0,0,range,0,0,0);
    for(let i=0;i<1800;i++)people.human({...pose,x:80+i%140},0,i/1800,0,1);
    const mesh=range===45?people.near:people.far;
    const previous=mesh.count;
    people.human(pose,0,.33,0,1);
    assert.ok(mesh.count>=previous+7);
    assert.ok(mesh.count<=mesh.instanceMatrix.count);
  }
});

test("terrace crowds favor close rooftops regardless of tile arrival order",()=>{
  const people=new People();
  const roofs=Array.from({length:86},(_,i)=>({...pose,x:i*2,y:8,seed:i,radius:1.45}));
  const frame=()=>{
    people.begin(0,0,70,1,0,0);
    people.terraces(roofs);
    return batch(people.near);
  };
  const first=frame();
  assert.ok(first.length);
  roofs.reverse();
  assert.deepEqual(frame(),first);
});

test("clothing patterns stay with the same wearer across steps and clear on other instances",()=>{
  const people=new People();
  const cloth=people.near.geometry.getAttribute("clothCode") as T.InstancedBufferAttribute;
  const outfits=new Set<number>();
  function look(id:number,t:number){
    people.begin(0,0,51,t,0,0);
    people.human(pose,0,id,t*1.25,1.25);
    people.finish();
    assert.equal(cloth.updateRanges[0]?.count,people.near.count);
    const code=cloth.getX(0);
    assert.ok(code>=1 && code<=5);
    assert.equal(cloth.getX(1),0);
    assert.ok(cloth.array.slice(0,people.near.count).includes(code+8));
    return code;
  }
  for(let i=0;i<80;i++){
    const code=look(i/80,0);
    assert.equal(look(i/80,.39),code);
    outfits.add(code);
  }
  assert.equal(outfits.size,5);
  people.begin(0,0,51,0,0,0);
  people.freeDog(pose,0,.85,0,0);
  assert.ok(cloth.array.slice(0,people.near.count).every(x=>x===0));
});

test("resident age bands influence synthetic walkers only in a matching extract",()=>{
  const sf={lon:-122.41,lat:37.78},nyc={lon:-73.99,lat:40.75},sanJuan={lon:-66.1,lat:18.44};
  const away={lon:-122.1,lat:37.4};
  assert.ok(ageMix(nyc).youth>ageMix(sf).youth);
  assert.ok(ageMix(sanJuan).older>ageMix(nyc).older);
  assert.deepEqual(ageMix(),ageMix(away));
  assert.deepEqual(ageMix(),ageMix({lon:Infinity,lat:NaN}));
  const people=new People();
  let shorter=0;
  const torso=(location:typeof sf,range:number,id:number)=>{
    people.setLocation(location);
    people.begin(0,0,range,0,0,0);
    people.human(pose,0,id,1.5,1.5);
    const m=range<128?people.near:people.far;
    return m.instanceMatrix.array[5]!;
  };
  for(let i=0;i<256;i++){
    const id=i/256;
    const y=torso(sf,61,id);
    assert.equal(y,torso(sf,151,id));
    if(y<torso(away,61,id))shorter++;
    assert.equal(y,torso(sf,61,id));
  }
  assert.ok(shorter>10 && shorter<45);
});
