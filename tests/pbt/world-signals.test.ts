// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { InstancedMesh } from "three";
import { hash } from "../../apps/web/src/island/region/districts.ts";
import { RoadNetwork, nodeKey, type RoadPath } from "../../apps/web/src/island/region/road-surface.ts";
import type { Road } from "../../apps/web/src/island/region/roads.ts";
import { Signals, signalPhase } from "../../apps/web/src/island/region/signals.ts";

const terrain={height:(x:number,z:number)=>34-.16*x+.07*z};
function street(x1:number,z1:number,x2:number,z2:number,kind:Road["kind"]="street"):Road {
  return {x1,z1,x2,z2,width:kind==="path"?2:8,name:x1===x2?"Main":"West",kind,bridge:false};
}
type Leg=RoadPath["start"]["arm"] & {path:RoadPath;forward:boolean;end:number};
function routes(roads:Road[]) {
  const graph=new RoadNetwork(roads);
  const byNode=new Map<number,Leg[]>();
  for(const section of roads.flatMap(r=>graph.sections(r))){
    const path=graph.path(section);
    for(const forward of [true,false]){
      const arm=(forward?path.start:path.end).arm, other=(forward?path.end:path.start).arm;
      const key=nodeKey(arm.x,arm.z),list=byNode.get(key)??[];
      list.push({...arm,path,forward,length:path.length,end:nodeKey(other.x,other.z)});
      byNode.set(key,list);
    }
  }
  return byNode;
}
const cross=()=>routes([street(-82,0,82,0),street(0,-80,0,80)]);
const centre={x:0,z:0};
const local=(phase:number)=>phase-Math.floor(hash(0,0,343)*80)+240;

test("only active traffic lenses and visible crossing symbols glow after dark",()=>{
  const signals=new Signals();
  signals.refresh([centre],cross(),terrain);
  const at=(t:number,night=1)=>signals.update(local(t),[],night);
  const glow=signals.glows;
  at(12,0);
  assert.equal(glow.count,0);
  // Change daylight without advancing the signal clock.
  at(12);
  assert.equal(glow.count,8);
  const lenses=signals.children[1] as InstancedMesh;
  for(let i=0;i<4;i++){
    const light=glow.instanceMatrix.array,front=32*i;
    const j=[0,1,2].find(k=>Math.abs(lenses.instanceMatrix.array[16*(3*i+k)+13]!-light[front+13]!)<.001)!;
    assert.ok(Number.isInteger(j));
    for(let c=0;c<3;c++)
      assert.equal(glow.instanceColor!.array[6*i+c],lenses.instanceColor!.array[9*i+3*j+c]);
    // Crossing signs point across the road, perpendicular to the lenses.
    assert.ok(Math.abs(light[front]!*light[front+16]!+light[front+2]!*light[front+18]!)<.0001);
  }
  at(22.5);
  assert.equal(glow.count,6);
  at(23);
  assert.equal(glow.count,8);
  at(23,0);
  assert.equal(glow.count,0);
  signals.reset();
  assert.equal(glow.count,0);
});

test("opposing legs share a green, conflicting arms wait through amber, clearance and midnight",()=>{
  for(const count of [1,2,3,4,5,6]){
    let amber=0,allRed=0;
    for(let t=-2;t<40*count+20;t+=.25){
      const phases=Array.from({length:count},(_,i)=>signalPhase(t,i,count));
      assert.deepEqual(phases[0],signalPhase(t+86400,0,count));
      assert.ok(phases.filter(p=>p.aspect!=="red").length<=1);
      for(const p of phases){
        if(p.aspect==="amber")amber++;
        if(p.walk || p.clearing)assert.equal(p.aspect,count===1?"red":"green");
        assert.ok(!(p.walk && p.clearing));
      }
      if(phases.every(p=>p.aspect==="red"))allRed++;
    }
    assert.ok(amber>0 && allRed>0);
  }
});

test("mapped corners collapse to one installation and ignore an overpass",()=>{
  const signals=new Signals();
  const map=cross();
  signals.refresh([centre,{x:6,z:3},{x:NaN,z:0}],map,terrain);
  signals.update(15,[]);
  const meshes=signals.children as InstancedMesh[];
  assert.deepEqual(meshes.slice(0,2).map(m=>m.count),[4,12]);
  assert.equal(meshes.at(-1)!.count,4);
  for(const m of meshes){
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    assert.ok(m.geometry.getAttribute("position").array.every(Number.isFinite));
  }
  const lights=meshes[1]!.instanceColor!.array.slice();
  signals.update(55,[]);
  assert.notDeepEqual(meshes[1]!.instanceColor!.array,lights);
  signals.update(15,[]);
  assert.deepEqual(meshes[1]!.instanceColor!.array,lights);
  signals.refresh([centre],routes([{...street(-45,0,45,0),bridge:true}]),terrain);
  assert.ok(meshes.every(m=>m.count===0));
});

test("following cars queue behind the stripe, retain their positions across refresh, then accelerate",()=>{
  const signals=new Signals(), map=cross();
  signals.refresh([centre],map,terrain);
  const leg=map.get(nodeKey(-82,0))![0]!;
  const leader={leg,distance:leg.length-28,walk:false};
  const other={leg,distance:leader.distance-9,walk:false};
  const dt=.1;
  for(let k=0;k<110;k++){
    if(k===30)signals.refresh([centre],cross(),terrain);
    signals.update(local(42)+k*dt,[leader,other]);
    for(const car of k%2?[leader,other]:[other,leader])car.distance+=dt*signals.speed(car,dt,8);
    assert.ok(leader.distance-other.distance>=5.64);
    assert.ok(leader.distance<leg.length-leg.path.end.trim-6);
  }
  assert.ok(leader.distance>leg.length-leg.path.end.trim-6.5);
  assert.ok(leader.distance-other.distance<6);
  assert.equal(signals.speed(leader,dt,8),0);
  signals.update(local(2),[leader,other]);
  const speed=signals.speed(leader,dt,8);
  assert.ok(speed>0 && speed<1);
});

test("mid-block walk signals stop crossing pedestrians only and release them during vehicle red",()=>{
  const signals=new Signals();
  const map=routes([street(-70,0,70,0),street(0,-16,0,16,"path")]);
  signals.refresh([centre],map,terrain);
  const foot=map.get(nodeKey(0,-16))![0]!;
  const road=map.get(nodeKey(-70,0))![0]!;
  const crossing={leg:foot,distance:11.35,walk:true};
  const passing={leg:road,distance:69,walk:true};
  const car={leg:road,distance:64.96,walk:false};
  signals.update(local(15),[car]);
  assert.equal(signals.speed(crossing,.1,1.4),0);
  assert.ok(signals.speed(passing,.1,1.4)>0);
  assert.ok(signals.speed(car,.1,8)>0);
  signals.update(local(44),[car]);
  assert.ok(signals.speed(crossing,.1,1.4)>0);
  assert.ok(signals.speed(car,.1,8)<1e-6);
  signals.reset();
  assert.ok(signals.speed(car,.1,8)>0);
});

test("a stop bar still holds a car when the signal is the survey seam between two short links",()=>{
  const signals=new Signals();
  const map=routes([street(-16,0,0,0),street(0,0,14,0)]);
  signals.refresh([centre],map,terrain);
  const leg=map.get(nodeKey(14,0))![0]!;
  const next=map.get(nodeKey(0,0))!.find(k=>k.u<0)!;
  const car={leg,distance:leg.length-5.04,walk:false};
  signals.update(local(44),[car]);
  assert.ok(signals.speed(car,.1,7,()=>next)<1e-6);
  signals.update(local(4),[car]);
  assert.ok(signals.speed(car,.1,7,()=>next)>0);
});
