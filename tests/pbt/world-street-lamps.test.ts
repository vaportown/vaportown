// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { BuildingLights, type BuildingLight } from "../../apps/web/src/island/region/night-buildings.ts";
import { pavement, RoadNetwork } from "../../apps/web/src/island/region/road-surface.ts";
import type { Road } from "../../apps/web/src/island/region/roads.ts";
import { streetLamps, streetUniforms, updateStreetLamps } from "../../apps/web/src/island/region/street-lamps.ts";

const hill={height:(x:number,z:number)=>132+.09*x-.04*z};
const link:Road={x1:0,z1:0,x2:136,z2:0,width:9,kind:"street",name:"Summit",bridge:false};

test("poles follow the sidewalk on a grade, clear both crossings and reach over the lane",()=>{
  for(const kind of ["street","arterial"] as const){
    const road={...link,kind};
    const crossings=[road.x1,road.x2].map(x=>({...link,name:"Park",x1:x,x2:x,z1:-38,z2:42}));
    const path=new RoadNetwork([road,...crossings]).path(road);
    assert.ok(path.start.trim>0 && path.end.trim>0);
    const b=new Blocks(),poles:[number,number][]=[];
    streetLamps(b,path,hill,(x,z)=>{poles.push([x,z]);return true;});
    assert.ok(poles.length>=3);
    assert.equal(b.lights.length,poles.length);
    for(const [i,[x,z]] of poles.entries()){
      const [a,y,c,tone]=b.lights[i]!;
      const curb=road.width/2;
      assert.ok(x>=path.start.trim+6 && x<=path.length-path.end.trim-5);
      assert.ok(Math.abs(z)>curb && Math.abs(z)<curb+pavement(curb));
      assert.equal(a,x);
      assert.ok(c*z>0 && Math.abs(c)<curb);
      assert.ok(Math.abs(y-hill.height(x,z)-(kind==="arterial"?8.46:6.33))<1e-6);
      assert.ok(tone===4 || tone===5);
    }
    const geometry=b.geometry();
    assert.ok(geometry.getAttribute("position").array.every(Number.isFinite));
    geometry.dispose();
    const partial=new Blocks();
    streetLamps(partial,path,hill,x=>x>road.x2/2);
    assert.deepEqual(partial.lights,b.lights.filter(([x])=>x>road.x2/2));
  }
});

test("the light arm turns with the fitted curb on both left and right bends",()=>{
  const road:Road={...link,kind:"arterial",width:14};
  for(const side of [-1,1]){
    const next={...road,x1:road.x2,z2:side*136};
    const path=new RoadNetwork([road,next]).path(road);
    const b=new Blocks(),poles:[number,number][]=[];
    streetLamps(b,path,hill,(x,z)=>{poles.push([x,z]);return true;});
    const [x,z]=poles.at(-1)!,[a,,c]=b.lights.at(-1)!;
    const f=path.at(path.fraction(x,z)*path.length);
    assert.ok(f.v*side>0);
    const offset=Math.hypot(x-f.x,z-f.z);
    assert.ok(offset>f.w && offset<f.w+pavement(f.w));
    assert.ok(Math.hypot(a-f.x,c-f.z)<f.w);
    assert.ok(Math.abs((x-a)*f.u+(z-c)*f.v)<1e-6);
    b.geometry().dispose();
  }
});

test("blocked sites, missing sidewalks, narrow lanes, and water get neither poles nor light sources",()=>{
  function empty(change:Partial<Road>,clear=true,height=10){
    const r={...link,...change},b=new Blocks();
    streetLamps(b,new RoadNetwork([r]).path(r),{height:()=>height},()=>clear);
    assert.equal(b.lights.length,0);
    const geometry=b.geometry();
    assert.equal(geometry.getAttribute("position").count,0);
    geometry.dispose();
  }
  empty({},false);
  empty({},true,0);
  empty({},true,NaN);
  empty({bridge:true});
  empty({kind:"motorway"});
  empty({kind:"path"});
  empty({surface:"unpaved"});
  empty({name:""});
  empty({width:4.2});
  empty({x2:16});
});

// Reconstruct the position and colour selected by poolOfLight at a world point.
const texture=streetUniforms.streetMap.value,grid=streetUniforms.streetGrid.value;
function fixture(x:number,z:number){
  if(!grid.z)return;
  const {width,height,data}=texture.image;
  const bytes=data as Uint8Array;
  const stride=1/(width*grid.z);
  const u=Math.floor((x-grid.x)/stride),v=Math.floor((z-grid.y)/stride);
  if(u<0 || u>=width || v<0 || v>=height)return;
  const k=4*(u+v*width);
  const packed=bytes[k+2]!,elevation=((packed&127)*256+bytes[k+3]!)/4;
  if(!elevation)return;
  return [grid.x+(u+.5)*stride+(bytes[k]!-128)/8,elevation,
    grid.y+(v+.5)*stride+(bytes[k+1]!-128)/8,packed&128?4:5];
}

test("the night map keeps the closest streetlamp, ignores decorative lights, and clears evicted tiles",()=>{
  const batch=new BuildingLights();
  const amber:BuildingLight=[-5.25,274.75,12.375,4],ivory:BuildingLight=[4.25,275.5,12.25,5];
  batch.setTile(1,[amber,[80,40,64,-1],[80,6,24,2]]);
  batch.setTile(2,[ivory]);
  const update=(night=1,x=0,range=65)=>updateStreetLamps(batch,x,0,night,range);
  update();
  assert.deepEqual(fixture(-4,12),amber);
  assert.deepEqual(fixture(4,12),ivory);
  assert.equal(fixture(80,64),undefined);
  assert.equal(fixture(80,24),undefined);
  const version=texture.version;
  update(1,12);
  assert.equal(texture.version,version);
  update(0);
  assert.equal(grid.z,0);
  update();
  assert.deepEqual(fixture(-4,12),amber);
  update(1,0,2000);
  assert.equal(grid.z,0);
  batch.setTile(1);
  update();
  assert.deepEqual(fixture(-4,12),ivory);
  batch.setTile(2);
  update();
  assert.equal(fixture(-4,12),undefined);
  assert.equal(fixture(4,12),undefined);
  batch.setTile(1,[amber]);
  update(1,2048);
  assert.equal(fixture(-4,12),undefined);
  update();
  assert.deepEqual(fixture(-4,12),amber);
  update(0);
  batch.geometry.dispose();
  batch.material.dispose();
});
