// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { brooklyn } from "../../apps/web/src/island/region/brooklyn.ts";
import { tangent } from "../../apps/web/src/island/region/coordinates.ts";
import { rectangle } from "../../apps/web/src/island/region/architecture.ts";

test("Brooklyn Bridge aligns both mapped tower footprints and leaves crossing roads alone",()=>{
  const {mesh,suppress,height,omit}=brooklyn(tangent(-73.996864,40.70605).project,()=>9);
  for(const [x,z] of [[-124.33,-135.35],[212.05,216.21]] as const) {
    assert.ok(Math.abs(height(x,z)!-40)<.15);
    assert.ok(omit(rectangle(1,x,z,38,38,83)));
    assert.equal(omit(rectangle(2,x+30,z-30,22,22,25)),false);
  }
  assert.ok(Math.abs(height(44,40)!-44)<.01);
  assert.equal(height(-600,650),undefined);
  const road={kind:"motorway",width:9,bridge:true} as const;
  assert.ok(suppress({...road,name:"Brooklyn Bridge",x1:-62,z1:-59,x2:4,z2:10}));
  assert.ok(suppress({...road,name:"",x1:-339,z1:-373,x2:-314,z2:-347}));
  assert.equal(suppress({...road,name:"FDR Drive",x1:-321,z1:9,x2:-317,z2:-33}),false);
  assert.equal(suppress({...road,name:"",x1:-230,z1:-221,x2:-195,z2:-249}),false);
  const geometry=mesh.geometry;
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox!.max.y>90);
  assert.ok(geometry.getIndex()!.count/3<40000);
  for(const a of Object.values(geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
  geometry.dispose();
});
