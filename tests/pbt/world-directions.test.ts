// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {test} from "node:test";
import type {InstancedMesh} from "three";
import {matchDirections} from "../../apps/web/src/island/region/directions.ts";
import {Blocks} from "../../apps/web/src/island/region/mesh.ts";
import {pave} from "../../apps/web/src/island/region/road-mesh.ts";
import {RoadNetwork} from "../../apps/web/src/island/region/road-surface.ts";
import type {Road} from "../../apps/web/src/island/region/roads.ts";
import {Traffic} from "../../apps/web/src/island/region/streets.ts";

const street:Road={x1:-38,z1:0,x2:38,z2:0,name:"Pine St",kind:"arterial",width:9,bridge:false};
const west:Road={...street,name:"Pine Street",oneway:-1};
const flat={height:()=>5};
const source=(road:Road)=>({query:()=>[road],nearest:()=>road});

test("the Bay survey only borrows unambiguous one-way directions from a matching street",()=>{
  assert.equal(matchDirections([{...west,x2:0},{...west,x1:0,z1:2,z2:2}])(street).oneway,-1);
  assert.equal(matchDirections([{...west,x1:38,x2:-38}])(street).oneway,1);
  assert.equal(matchDirections([west,{...west,oneway:1}])(street),street);
  for(const alternate of [{x2:0},{z1:10,z2:10},{name:"Pine Ave"},{bridge:true},{noCars:true}])
    assert.equal(matchDirections([{...west,...alternate}])(street),street);
  assert.equal(street.oneway,undefined);
});

test("one-way cars stop at dead ends, pedestrians retain two directions, and private roads stay empty",()=>{
  for(const oneway of [1,-1] as const){
    const live=new Traffic(source({...street,oneway}),flat);
    const body=live.children[0] as InstancedMesh;
    const walkers=new Set<number>();
    live.people.human=({u})=>{walkers.add(Math.sign(u));};
    for(let i=0;i<=70;i++){
      live.update(0,0,95,i*.24);
      assert.ok(body.count>0 && Math.sign(body.instanceMatrix.array[0]!)===oneway);
    }
    assert.ok(body.instanceMatrix.array[12]!*oneway>31);
    assert.ok(walkers.has(1) && walkers.has(-1));
  }
  const closed=new Traffic(source({...street,noCars:true,noWalk:true}),flat);
  closed.people.human=()=>assert.fail("Pedestrian entered a closed street");
  closed.update(0,0,70,0);
  assert.equal((closed.children[0] as InstancedMesh).count,0);
});

test("directions arriving mid-trip cannot spin a car in place or move it across the street",()=>{
  const live=new Traffic(source(street),flat);
  live.update(0,0,80,0);
  const body=live.children[0] as InstancedMesh;
  const before=body.instanceMatrix.array.slice(0,16);
  live.directions=source({...west,oneway:before[0]!>0?-1:1});
  live.invalidate();
  live.update(0,0,80,0);
  assert.deepEqual(body.instanceMatrix.array.slice(0,16),before);
});

test("paving omits opposing traffic stripes on one-way avenues and unpaved roads",()=>{
  const material=(r:Road)=>{
    const b=new Blocks();
    pave(b,flat,new RoadNetwork([r]).path(r),2);
    const g=b.geometry();
    return [Math.floor(g.getAttribute("rows").getX(0)/32),g.getAttribute("color").getX(0)];
  };
  assert.equal(material(street)[0],2);
  assert.equal(material(west)[0],7);
  const dirt=material({...west,surface:"unpaved"});
  assert.equal(dirt[0],1);
  assert.notEqual(dirt[1],material(west)[1]);
});
