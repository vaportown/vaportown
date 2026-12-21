// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import type { InstancedMesh } from "three";
import { ActiveTravel, type TravelPath } from "../../apps/web/src/island/region/active-travel.ts";
import type { Road } from "../../apps/web/src/island/region/roads.ts";

const clear={query:()=>[],nearest:()=>undefined},flat={height:()=>8};
const path:TravelPath={kind:"cycle",points:[-42,0,42,0],surface:true};
const road:Road={kind:"path",name:"Trail",x1:-42,z1:0,x2:42,z2:0,width:2,bridge:false};
const read=(mesh:InstancedMesh)=>mesh.instanceMatrix.array.slice(0,16*mesh.count);

test("night rides carry a red rear light and a forward beam along the trail",()=>{
  const travel=new ActiveTravel(clear,flat);
  travel.paths=()=>Array.from({length:17},(_,i)=>({...path,points:[-65,i*4,65,i*4],weight:2}));
  const {glows,pools}=travel.lights;
  travel.update(0,0,110,20);
  assert.equal(glows.count+pools.count,0);
  travel.update(0,0,110,20,1);
  assert.ok(pools.count>0);
  assert.equal(glows.count,travel.tires.count);
  assert.equal(glows.count,2*pools.count);
  for(let i=0;i<pools.count;i++){
    const bulb=glows.instanceMatrix.array,pool=pools.instanceMatrix.array;
    assert.ok(bulb[32*i]!*bulb[32*i+16]!+bulb[32*i+2]!*bulb[32*i+18]!<0);
    assert.ok(bulb[32*i]!*pool[16*i]!+bulb[32*i+2]!*pool[16*i+2]!>0);
    assert.ok(glows.instanceColor!.getY(i*2)>glows.instanceColor!.getY(i*2+1));
  }
  travel.update(0,0,540,20,1);
  assert.equal(glows.count+pools.count,0);
});
const distance=(a:ArrayLike<number>,b:ArrayLike<number>,i:number,j:number)=>
  Math.hypot(a[i+12]!-b[j+12]!,a[i+13]!-b[j+13]!,a[i+14]!-b[j+14]!);

test("a rider stays on the grade and both cranks and arms return to the same pose after a seek",()=>{
  const travel=new ActiveTravel(clear,{height:x=>8+x*.12});
  let visits=0;
  travel.paths=()=>{visits++;return [path];};
  travel.update(0,0,65,3);
  const wheels=read(travel.tires),body=read(travel.parts);
  assert.ok(wheels.length>=32 && body.length>wheels.length*12);
  assert.ok(travel.surface.visible);
  for(let i=0;i<wheels.length;i+=32){
    assert.ok(Math.abs(distance(wheels,wheels,i,i+16)-1.05)<.001);
    assert.ok(Math.abs(wheels[i+13]!-(8.105+wheels[i+12]!*.12+.349))<.02);
  }
  travel.update(0,0,65,3.07);
  assert.notDeepEqual(read(travel.parts),body);
  assert.equal(visits,1);
  travel.update(850,10,65,527);
  assert.equal(travel.tires.count,0);
  travel.update(0,0,65,3);
  assert.deepEqual(read(travel.tires),wheels);
  assert.deepEqual(read(travel.parts),body);
  travel.reset();
  assert.equal(travel.tires.count+travel.parts.count,0);
  assert.equal(travel.visible,false);
});

test("two-way rides slow to turn without jumping between path ends and preserve local handedness",()=>{
  const travel=new ActiveTravel(clear,flat);
  let left=false;
  travel.paths=()=>[{...path,left,points:[-12,0,12,0]}];
  let before=new Float32Array(0);
  for(let j=0;j<=300;j++){
    travel.update(0,0,40,j/20);
    const wheels=read(travel.tires);
    assert.equal(wheels.length,32);
    assert.ok(Math.abs(wheels[12]!)<12 && Math.abs(wheels[14]!)<1);
    if(before.length)assert.ok(distance(wheels,before,0,0)<.5);
    before=new Float32Array(wheels);
  }
  travel.update(0,0,40,0);
  const right=read(travel.tires);
  left=true;
  travel.invalidate();
  travel.update(0,0,40,0);
  const mirror=read(travel.tires);
  assert.ok(Math.abs(right[14]!+mirror[14]!)<.001);
});

test("surveyed pavement and bridge heights take priority over extra path geometry",()=>{
  const roads={query:()=>[road],nearest:()=>road};
  const travel=new ActiveTravel(roads,flat);
  travel.paths=()=>[path];
  travel.update(0,0,40,1);
  assert.equal(travel.surface.visible,false);
  assert.ok(Math.abs(read(travel.tires)[13]!-8.469)<.01);
  const bridge={...road,bridge:true};
  const span=new ActiveTravel({query:()=>[bridge],nearest:()=>bridge},{height:()=>-4});
  span.paths=()=>[path];
  span.deck=()=>47;
  span.update(0,0,40,1);
  assert.ok(Math.abs(read(span.tires)[13]!-47.349)<.01);
});

test("invalid points, water, parallel traffic, and walls cannot host a dedicated way",()=>{
  const arterial:Road={...road,kind:"arterial",width:8};
  const wall={id:5,height:6,x:0,z:0,minX:-60,maxX:60,minZ:-6,maxZ:6,outline:[-60,-6,60,-6,60,6,-60,6]};
  for(const travel of [
    new ActiveTravel({query:()=>[arterial],nearest:()=>arterial},flat),
    new ActiveTravel(clear,{height:()=>.04}),
    new ActiveTravel(clear,flat,{query:()=>[wall],nearest:()=>wall}),
  ]){
    travel.paths=()=>[path];
    travel.update(0,0,40,0);
    assert.equal(travel.surface.visible,false);
    assert.equal(travel.tires.count,0);
  }
  const travel=new ActiveTravel(clear,flat);
  travel.paths=()=>[[],[0,0,0,0],[0,0,2,2,NaN,0],[0,0,4],[0,0,1e9,0]].map(points=>({...path,points}));
  travel.update(0,0,40,0);
  assert.equal(travel.tires.count,0);
});

test("closed tracks support joggers and cyclists within fixed budgets as weather and demand change",()=>{
  const travel=new ActiveTravel(clear,flat);
  let weight=2;
  travel.paths=()=>Array.from({length:130},(_,i)=>{
    const x=i*.72;
    return {...path,kind:i%2?"cycle":"run",weight,points:[x,0,x+22,0,x+22,23,x,23,x,0]};
  });
  travel.update(0,0,35,1);
  const runners=read(travel.runners.near),count=travel.tires.count;
  assert.ok(runners.length>0 && count>0 && count<=88);
  for(const mesh of [travel.tires,travel.parts,travel.runners.near,travel.runners.far]){
    assert.ok(mesh.count<=mesh.instanceMatrix.count);
    assert.ok(read(mesh).every(Number.isFinite));
  }
  travel.update(0,0,35,1.1);
  assert.notDeepEqual(read(travel.runners.near),runners);
  weight=.5;
  travel.invalidate();
  travel.update(0,0,35,1,1,1);
  assert.ok(travel.tires.count<count);
  travel.update(0,0,35,NaN);
  assert.equal(travel.tires.count+travel.runners.near.count,0);
});

test("an open one-way rider leaves the trail before a new arrival and never teleports or shrinks",()=>{
  const travel=new ActiveTravel(clear,flat);
  travel.paths=()=>[{...path,oneway:true,points:[-12,0,12,0]}];
  let previous:number|undefined,last=-1,gaps=0,fades=0;
  for(let i=0;i<480;i++){
    travel.update(0,0,50,i/24);
    const tires=read(travel.tires);
    if(!tires.length){
      assert.equal(travel.parts.count,0);
      previous=undefined;
      continue;
    }
    assert.equal(tires.length,32);
    const x=tires[12]!;
    assert.ok(Math.abs(distance(tires,tires,0,16)-1.05)<.001);
    if(previous!==undefined)assert.ok(x>previous && x-previous<.29,"rider jumped between endpoints");
    else if(last>=0){
      assert.ok(i-last>24 && x< -9);
      gaps++;
    }
    previous=x;last=i;
    const alpha=travel.tires.geometry.getAttribute("coverage");
    if(alpha && alpha.getX(0)>.02 && alpha.getX(0)<.98){
      assert.equal(alpha.getX(0),alpha.getX(1));
      assert.equal(alpha.getX(0),travel.parts.geometry.getAttribute("coverage").getX(0));
      fades++;
    }
  }
  assert.ok(gaps>=2 && fades>20);
});
