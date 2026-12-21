// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { manhattan } from "../../apps/web/src/island/region/manhattan.ts";
import { tangent } from "../../apps/web/src/island/region/coordinates.ts";
import { rectangle } from "../../apps/web/src/island/region/architecture.ts";

test("Manhattan Bridge has distinct traffic levels, a central clearance, and two landings per bank",()=>{
  const {project}=tangent(-73.99055,40.70707);
  const {mesh,height,omit,suppress}=manhattan(project,()=>6);
  const p=project(-73.9914903,40.7088120),q=project(-73.9894357,40.7051155);
  const length=Math.hypot(q.x-p.x,q.z-p.z),u=(q.x-p.x)/length,v=(q.z-p.z)/length;
  const at=(s:number,d:number):[number,number]=>[(p.x+q.x)/2+s*u-d*v,(p.z+q.z)/2+s*v+d*u];
  for(const {x,z} of [p,q]){
    assert.ok(omit(rectangle(1,x,z,35,20,102)));
    assert.equal(omit(rectangle(2,x,z,10,10,8)),false);
    assert.ok(Math.abs(height(x,z)!-39.7)<.1);
  }
  for(const [lon,lat] of [[-73.9926383,40.7108859],[-73.9882824,40.7030436]] as const){
    const {x,z}=project(lon,lat);
    assert.ok(omit(rectangle(1,x,z,66,71,22)));
  }
  const y=height(...at(0,0))!;
  assert.ok(Math.abs(y-2.1-135*.3048)<.01);
  for(const dir of [-1,1]){
    assert.ok(Math.abs(height(...at(0,dir*10))!-y-24*.3048)<.01);
    assert.equal(height(...at(0,dir*17)),y);
    assert.equal(height(...at(0,dir*20)),undefined);
  }
  for(const [s,d] of [[-892.9,0],[869.9,0],[-940.9,10],[912.9,-10]] as const){
    assert.ok(Math.abs(height(...at(s,d))!-6.19)<.02);
    assert.equal(height(...at(s+Math.sign(s),d)),undefined);
  }
  const segment=(a:[number,number],b:[number,number],name="")=>suppress({
    x1:a[0],z1:a[1],x2:b[0],z2:b[1],kind:"arterial",bridge:true,width:9,name
  });
  assert.ok(segment(at(25,10),at(70,10),"Manhattan Bridge"));
  assert.ok(segment(at(-74,1),at(20,1)));
  // A mapped pedestrian dogleg wraps the northern tower.
  assert.ok(suppress({x1:-68,z1:-208,x2:-64,z2:-205,kind:"path",bridge:true,width:2,name:"Manhattan Bridge"}));
  assert.equal(segment(at(-260,-30),at(-260,30),"FDR Drive"),false);
  assert.equal(segment(at(-260,-30),at(-260,30)),false);
  assert.equal(segment(at(20,26),at(80,26)),false);
  const g=mesh.geometry;
  g.computeBoundingBox();
  assert.ok(Math.abs(g.boundingBox!.max.y-336*.3048)<.05);
  assert.ok(g.getIndex()!.count/3<30000);
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
  g.dispose();
  mesh.material.dispose();
});
