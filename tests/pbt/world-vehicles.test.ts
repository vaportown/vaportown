// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import type { InstancedMesh } from "three";
import { Signals } from "../../apps/web/src/island/region/signals.ts";
import { Traffic } from "../../apps/web/src/island/region/streets.ts";
import { nodeKey, RoadNetwork } from "../../apps/web/src/island/region/road-surface.ts";
import type { Road } from "../../apps/web/src/island/region/roads.ts";
import { dimensions, extraParts, maxParts, vehicle, vehicleBody } from "../../apps/web/src/island/region/vehicles.ts";

const lane:Road={x1:-28,z1:0,x2:28,z2:0,width:8,bridge:false,kind:"street",name:"Bay"};
const roads={query:()=>[{...lane}],nearest:()=>lane};
const terrain={height:(x:number,z:number)=>8+.1*x+.025*z};

test("seven silhouettes share bounded lamps, tire positions, and bumpers at both distances",()=>{
  const kinds=new Set(Array.from({length:100},(_,i)=>vehicle(i/100,10)));
  assert.equal(kinds.size,7);
  assert.equal(vehicle(.999,3.8),"compact");
  assert.notEqual(vehicle(.999,7),"truck");
  for(const kind of kinds)for(const close of [true,false]){
    const {length,width,axle}=dimensions(kind);
    let boxes=0,lights=0,wheels=0;
    vehicleBody(kind,0x557788,(a,h,s,l,y,d)=>{
      boxes++;
      assert.ok(Math.abs(a)+l/2<=length/2+.001);
      assert.ok(Math.abs(s)+d/2<=width/2+.21);
      assert.ok(h>=y/2 && y>0 && d>0 && l>0);
    },(a,h,s,l)=>{
      lights++;
      assert.ok(Math.abs(Math.abs(a)+l/2-length/2)<.001);
    },close?(a,h,s,l,y)=>{
      wheels++;
      assert.ok(Math.abs(s)>width/2-.1);
      assert.equal(Math.abs(a),axle);
      assert.ok(h>=y/2 && l===y);
    }:undefined);
    assert.equal(lights,4);
    assert.equal(wheels,close?8:0);
    assert.ok(boxes<=(close?maxParts+extraParts:maxParts));
  }
});

test("walkers return on their sidewalk and a car turns at both dead ends through refreshes",()=>{
  const live=new Traffic(roads,terrain);
  const body=live.children[0] as InstancedMesh,lamps=live.children[1] as InstancedMesh;
  const wheels=body.children[0] as InstancedMesh;
  const crowd=new Map<number,{x:number;z:number}>();
  live.people.human=({x,z},_y,seed)=>{crowd.set(seed,{x,z});};
  const original=new Map<number,{x:number;z:number}>();
  let oldX=0,oldZ=0,positive=false,negative=false;
  for(let frame=0;frame<=340;frame++){
    if(frame===30)live.invalidate();
    if(frame===60)live.demandChanged();
    const close=frame%71<39;
    crowd.clear();
    live.update(0,0,close?80:750,frame*.1);
    if(!frame){
      assert.ok(crowd.size>=4);
      for(const [id,p] of crowd)original.set(id,p);
    }
    assert.equal(crowd.size,original.size);
    for(const [id,p] of original){
      const pose=crowd.get(id)!;
      assert.ok(Math.abs(pose.z)>4 && Math.sign(pose.z)===Math.sign(p.z));
      assert.ok(Math.abs(pose.x)<=28.3);
    }
    assert.equal(lamps.count,4);
    assert.equal(wheels.count,close?8:0);
    const transforms=body.instanceMatrix.array;
    const x=transforms[12]!,z=transforms[14]!;
    if(frame)assert.ok(Math.hypot(x-oldX,z-oldZ)<1);
    if(x>19)positive=true;
    if(x< -19)negative=true;
    oldX=x;oldZ=z;
    if(!close)continue;
    const wheel=wheels.instanceMatrix.array;
    for(let k=0;k<8;k+=2){
      const i=16*k;
      const center=terrain.height(wheel[i+12]!,wheel[i+14]!)+.21;
      const radius=Math.hypot(wheel[i]!,wheel[i+1]!,wheel[i+2]!)/2;
      assert.ok(Math.abs(wheel[i+13]!-center-radius)<.001);
    }
  }
  assert.ok(positive && negative);
  live.reset();
  assert.equal(body.count+lamps.count+wheels.count,0);
});

test("a queued truck stops farther back than a compact for the same bumper clearance",()=>{
  const path=new RoadNetwork([lane]).path(lane);
  const leg={...path.start.arm,path,forward:true,end:nodeKey(lane.x2,lane.z2)};
  for(const kind of ["compact","truck"] as const){
    const signals=new Signals();
    const leader={leg,distance:30,walk:false,length:dimensions("truck").length};
    const follower={leg,distance:10,walk:false,length:dimensions(kind).length};
    for(let frame=0;frame<110;frame++){
      signals.update(frame*.1,[leader,follower]);
      follower.distance+=signals.speed(follower,.1,8)*.1;
      assert.ok(leader.distance-follower.distance>=(leader.length+follower.length)*.5+1.3);
    }
    assert.ok(leader.distance-follower.distance<(leader.length+follower.length)*.5+1.4);
  }
});
