// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {test} from "node:test";
import * as T from "three";
import {signal,stations} from "../../apps/web/src/island/region/light-stations.ts";
import {Controls} from "../../apps/web/src/island/region/controls.ts";
import {bridgeSupport} from "../../apps/web/src/island/region/landmarks.ts";
import {project} from "../../apps/web/src/island/region/coordinates.ts";
import {bayLantern,Lighthouses} from "../../apps/web/src/island/region/lighthouses.ts";
import {WorldMap} from "../../apps/web/src/island/region/stream.ts";

test("the Alcatraz tower and Bay Bridge anchorage replace generic mapped buildings",()=>{
  const {x,z}=project(-122.422296,37.826256);
  const lot={x,z,minX:x-2,maxX:x+2,minZ:z-2,maxZ:z+2,id:91,outline:[],height:26};
  assert.ok(bayLantern(lot));
  assert.ok(!bayLantern({...lot,x:x+14}));
  assert.ok(!bayLantern({...lot,maxX:x+25}));
  for(const [lon,lat] of [[-122.385823,37.790752],[-122.380646,37.795587],[-122.377860,37.798190],
    [-122.375078,37.800786],[-122.369899,37.805616]] as const){
    const anchor=project(lon,lat);
    assert.ok(bridgeSupport(anchor.x,anchor.z));
  }
  assert.ok(!bridgeSupport(x,z));
});

test("chart rhythms repeat on simulation time and respect the observer's bearing",()=>{
  const station=(prefix:string)=>stations.find(s=>s.name.startsWith(prefix))!;
  const alcatraz=station("Alcatraz"),bonita=station("Point Bonita"),morro=station("El Morro");
  assert.deepEqual([0,.25,.5,4.8,5,15.15].map(t=>signal(alcatraz,t,0)),[1,1,0,0,1,1]);
  assert.deepEqual([2,3,3.9,4].map(t=>signal(bonita,t,0)),[1,0,0,1]);
  assert.deepEqual([0,2,10,20,30,40].map(t=>signal(morro,t,150)),[1,0,1,1,0,1]);
  for(const angle of [-1,0,60,282,350])assert.equal(signal(morro,0,angle),0);
  assert.equal(signal(morro,0,-90),1);
  assert.equal(signal(morro,NaN,150),0);
  assert.equal(station("Coney").red,true);
});

test("charted towers survive a tile refresh and duplicate POIs without restarting the clock",()=>{
  const map=new WorldMap(),s=stations[0]!,p=map.projection(s.lon,s.lat);
  const a=new Lighthouses({height:()=>37},map.buildings,map);
  const tick=(t:number,night=1)=>a.update(p.x,p.z,150,night,t,new T.Vector3(p.x,80,p.z+100));
  tick(.2);
  const lens=a.children.find(o=>o.type==="Sprite" && o.position.x===p.x) as T.Sprite;
  assert.equal(lens.position.y,s.focal);
  assert.equal(lens.material.visible,true);
  const mesh=a.children[0] as T.Mesh;
  const size=()=>mesh.geometry.getAttribute("position").count;
  const before=size();
  assert.ok(before>0);
  map.lighthouses.push({...p,kind:"lighthouse",use:"landmark",name:"duplicate"});
  map.revision++;
  tick(.2);
  assert.equal(size(),before);
  assert.equal(lens.material.visible,true);
  tick(2);
  assert.equal(lens.material.visible,false);
  tick(5,0);
  assert.equal(lens.material.visible,false);
  tick(5);
  assert.equal(lens.material.visible,true);
  const n=a.children.length;
  map.lighthouses.push({x:p.x+300,z:p.z,kind:"lighthouse",use:"landmark",name:""});
  map.revision++;
  tick(5);
  assert.ok(size()>before);
  assert.equal(a.children.length,n);
  map.focus({lat:0,lon:0});
  a.update(0,0,180,1,5,new T.Vector3());
  assert.equal(size(),0);
  assert.equal(lens.visible,false);
  assert.equal(map.lighthouses.length,0);
});

test("maximum zoom clears the lantern even before the footprint arrives",()=>{
  const map=new WorldMap(),s=stations[0]!,p=project(s.lon,s.lat);
  const terrain={height:()=>39};
  const tower=new Lighthouses(terrain,map.buildings,map);
  const ownerDocument=Object.assign(new EventTarget(),{defaultView:new EventTarget(),querySelector:()=>null});
  const canvas=Object.assign(new EventTarget(),{ownerDocument,style:{},clientHeight:640}) as unknown as HTMLCanvasElement;
  const camera=new T.PerspectiveCamera(50,1);
  const controls=new Controls(canvas,camera,terrain,map.roads,map.buildings);
  Object.assign(controls,p,{range:14,pitch:Math.PI/2,y:44});
  controls.fixtureFloor=(x,z,margin)=>{
    tower.prepare(controls.x,controls.z);
    return tower.clearance(x,z,margin);
  };
  for(let i=0;i<24;i++){
    controls.yaw=i*Math.PI/12;
    controls.update(1/60);
    assert.ok(camera.position.y>=s.focal+6);
    assert.ok(camera.position.y<s.focal+8);
  }
  assert.equal(tower.clearance(p.x+24,p.z,12),0);
  controls.dispose();
});
