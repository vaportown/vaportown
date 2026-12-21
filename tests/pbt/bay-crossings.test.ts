// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {bayCrossings} from "../../apps/web/src/island/region/bridges.ts";
import {Roads} from "../../apps/web/src/island/region/roads.ts";

test("all 345 named Bay links have one continuous replacement through the last shore approach",()=>{
  const roads=Roads.decode(new Uint8Array(gunzipSync(readFileSync("apps/web/public/world-data/roads-v1.bin"))).buffer);
  const spans=bayCrossings(roads,{height:()=>1});
  assert.equal(spans.length,5);
  const names=/^(San Mateo|Dumbarton|Carquinez|Benicia-Martinez|Richmond-San Rafael) Bridge$/;
  let count=0;
  for(const r of roads.query(-8300,-31000,29000,34000)){
    if(!r.bridge||!names.test(r.name))continue;
    const covered=spans.filter(s=>s.suppress(r));
    assert.equal(covered.length,1,r.name);
    let previous=NaN;
    for(let i=0;i<=32;i++){
      const h=covered[0]!.height(r.x1+(r.x2-r.x1)*i/32,r.z1+(r.z2-r.z1)*i/32);
      assert.ok(h!==undefined && h>0 && h<80,r.name);
      if(i)assert.ok(Math.abs(previous-h)<1.5,r.name+" "+previous+" to "+h);
      previous=h;
    }
    count++;
  }
  assert.equal(count,345);
  for(const span of spans){
    assert.equal(span.height(0,0),undefined);
    const mesh=span.mesh;
    assert.ok(mesh.geometry.index!.count>3000);
    assert.ok(mesh.geometry.getAttribute("position").array.every(Number.isFinite));
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});
