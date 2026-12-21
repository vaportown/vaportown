// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { surveyCounts,surveySource } from "../../apps/web/src/island/region/counts.ts";
import locations from "../../apps/web/src/island/region/counts.json" with { type:"json" };

const ny={lon:-73.985,lat:40.757},sf={lon:-122.4,lat:37.795};

test("NYC screenline rates recover the survey totals for each observation window",()=>{
  assert.equal(locations.length,114);
  assert.equal(new Set(locations.map(([x,y])=>[x,y].join(","))).size,114);
  assert.match(surveySource(ny),/NYC DOT Sep 2026/);
  for(const [hour,day,duration,total] of [[7,1,120,178517],[18.99,5,180,514354],[12,6,120,335880]] as const){
    const points=surveyCounts(ny,hour,day);
    assert.equal(points.length,113);
    assert.ok(points.every(p=>p.perMinute>0 && Number.isFinite(p.lat+p.lon)));
    assert.equal(Math.round(points.reduce((n,p)=>n+p.perMinute*duration,0)),total);
    // Jay Street had no observation. Keep its ID in the inventory only.
    assert.ok(!points.some(p=>p.lon===locations[25]![0] && p.lat===locations[25]![1]));
  }
  for(const [hour,day] of [[9,1],[19,3],[14,6],[8,6],[12,5],[12,0]] as const)
    assert.deepEqual(surveyCounts(ny,hour,day),[]);
});

test("SF uses simulated activity bands only during the two weekday samples",()=>{
  assert.match(surveySource(sf),/estimates.*2025/);
  const am=surveyCounts(sf,8.5,3),pm=surveyCounts(sf,16.5,3);
  assert.equal(am.length,14);
  assert.equal(pm.length,14);
  assert.equal(new Set(am.map(p=>p.perMinute)).size,5);
  assert.ok(am.every(p=>p.lon< -122.36 && p.lon> -122.51 && p.lat>37.71 && p.lat<37.8));
  const third=(p:typeof sf)=>Math.abs(p.lon+122.389099)<.00001 && Math.abs(p.lat-37.766903)<.00001;
  assert.ok(pm.find(third)!.perMinute>am.find(third)!.perMinute);
  for(const [hour,day] of [[9,1],[16.49,2],[18.5,4],[8,6],[17,0]] as const)
    assert.deepEqual(surveyCounts(sf,hour,day),[]);
});

test("outside locations and invalid clocks never borrow another city's survey",()=>{
  for(const p of [{lon:-122.27,lat:37.8},{lon:-74.18,lat:40.76},{lon:NaN,lat:0}]){
    assert.equal(surveySource(p),"");
    assert.deepEqual(surveyCounts(p,8,2),[]);
  }
  for(const [h,d] of [[NaN,3],[8,1.5],[8,-1],[8,7],[8,Infinity]] as const)
    assert.deepEqual(surveyCounts(ny,h,d),[]);
});
