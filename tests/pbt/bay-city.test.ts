// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { build, design, rectangle } from "../../apps/web/src/island/region/architecture.ts";
import { inverse, project } from "../../apps/web/src/island/region/coordinates.ts";
import { districts, district, hash, type Style } from "../../apps/web/src/island/region/districts.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";

test("metre projection round trips from the coast to the East Bay and South Bay",()=>{
  for(let x=-80000;x<=112000;x+=4000) for(let z=-104000;z<=120000;z+=4000) {
    const p=inverse(x,z),q=project(p.lon,p.lat);
    assert.ok(Math.hypot(x-q.x,z-q.z)<.0001);
  }
  const sf=project(-122.4194,37.7749),sj=project(-121.8863,37.3382);
  const distance=Math.hypot(sf.x-sj.x,sf.z-sj.z);
  assert.ok(distance>67000 && distance<68000);
});

test("every district has a reachable interior and a procedural style",()=>{
  assert.equal(districts.length,41);
  for(const place of districts) {
    assert.ok(place.style);
    assert.equal(district(place.x,place.z)?.name,place.name);
  }
  const point=project(-122.4327,37.77625);
  assert.equal(district(point.x,point.z)?.style,"victorian");
  assert.equal(district(-79000,-100000),undefined);
});

test("the same lot can carry distinct houses, flats, and industrial forms",()=>{
  const shapes=new Set<string>();
  const walls=new Set<number>();
  for(const style of ["victorian","stucco","cottage","apartment","loft","highrise","park"] as Style[]) {
    for(let i=0;i<18;i++) {
      const h=5+hash(i,i+1)*9;
      const b=rectangle(17,i,0,9,18,h,.8,.6);
      walls.add(design(b,style).wall);
      const shape=new Blocks();
      build(shape,b,12,style,2);
      const geo=shape.geometry();
      for(const a of Object.values(geo.attributes)) assert.ok(a.array.every(Number.isFinite));
      shapes.add(geo.index!.count+"");
      geo.dispose();
    }
  }
  assert.ok(walls.size>15 && shapes.size>12);
});
