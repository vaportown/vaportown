// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { tangent } from "../../apps/web/src/island/region/coordinates.ts";
import { pick } from "../../apps/web/src/island/region/globe.ts";
import { Gazetteer, highlights, parsePoint, wrap } from "../../apps/web/src/island/region/places.ts";
import { tilesAt } from "../../apps/web/src/island/region/stream.ts";
import { forecastCell } from "../../apps/web/src/island/region/weather.ts";

const position=fc.record({lat:fc.integer({min:-90000,max:90000}).map(n=>n/1000),
  lon:fc.integer({min:-180000,max:180000}).map(n=>n/1000)});

test("globe picking, the tangent plane, forecast grid and tile windows agree across the date line",()=>{
  fc.assert(fc.property(position,fc.integer({min:-64000,max:64000}),fc.integer({min:-64000,max:64000}),(p,x,z)=>{
    const {project,inverse}=tangent(p.lon,p.lat);
    const q=inverse(x,z);
    const r=project(wrap(q.lon),q.lat);
    assert.ok(Math.hypot(r.x-x,r.z-z)<.00001);
    const origin=pick(p,0,0)!;
    assert.ok(Math.abs(origin.lat-p.lat)<1e-7);
    assert.ok(Math.abs(wrap(origin.lon-p.lon))<1e-8);
    const cell=forecastCell(p);
    assert.ok(Math.abs(cell.lat-p.lat)<=.1250001);
    assert.ok(Math.abs(wrap(cell.lon-p.lon))<=.1250001);
    const tiles=tilesAt(p,14,1970,true);
    assert.ok(tiles.length<=16);
    assert.equal(tiles.length,new Set(tiles.map(t=>t.id)).size);
    for(const t of tiles)assert.ok(t.x>=0&&t.x<16384&&t.y>=0&&t.y<16384);
  }),{numRuns:600});
  assert.equal(pick({lat:0,lon:0},1,.1),undefined);
  assert.deepEqual(tilesAt({lat:-90,lon:0},14,500,true),[]);
  const seam=tilesAt({lat:0,lon:180},14,500,true);
  assert.ok(seam.some(t=>t.x===0)&&seam.some(t=>t.x===16383));
  assert.deepEqual(seam,tilesAt({lat:0,lon:-180},14,500,true));
});

test("coordinates reject junk, empty input, swapped out-of-range values, and non-finite numbers",()=>{
  for(const value of ["","0,","N1 0","181, 22","90.01 2","NaN, 0","1e3,-50","0,0,0","30,180.01"])
    assert.equal(parsePoint(value),undefined);
  assert.deepEqual(parsePoint("+90, -180"),{lat:90,lon:-180});
  fc.assert(fc.property(fc.string(),input=>{
    const p=parsePoint(input);
    if(p) assert.ok(Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180);
  }));
});

test("Surprise me retries unused numbers and can select either end of the place list",t=>{
  const book=new Gazetteer();
  const draws=[0,0xffffffff,2,0];
  t.mock.method(crypto,"getRandomValues",(array:Uint32Array)=>{
    assert.ok(draws.length);
    array[0]=draws.shift()!;
    return array;
  });
  assert.equal(book.surprise(),highlights[0]);
  book.entries=highlights.slice(0,3).map(p=>({...p,key:p.name}));
  assert.equal(book.surprise(),book.entries[2]);
  assert.equal(book.surprise(),book.entries[0]);
  assert.equal(draws.length,0);
  book.entries=[{...highlights[0]!,key:"only"}];
  assert.equal(book.surprise(),book.entries[0]);
});

test("the bundled place search recovers from an interrupted request, resolves accents, and bounds results",async t=>{
  const book=new Gazetteer();
  const data=readFileSync("apps/web/public/world-data/places-v1.bin");
  let failed=false;
  t.mock.method(globalThis,"fetch",async()=>{
    if(!failed){failed=true;return new Response(null,{status:503});}
    return new Response(data);
  });
  await assert.rejects(book.load());
  await Promise.all([book.load(),book.load()]);
  assert.ok(book.entries.length>=65000);
  for(const name of ["Reykjavik","Nairobi","Vancouver","São Paulo","Sri Lanka","Kolkata","Suva"])
    assert.ok(book.find(name).length>0,name);
  assert.ok(book.find("a").length<=32);
  assert.equal(book.find("18.465,-66.115")[0]?.lon,-66.115);
  assert.equal(book.find("91, 181").length,0);
});
