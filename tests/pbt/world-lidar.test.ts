// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import {decodeSurvey,gsiHeights,lidarProvider,surveyBounds,surveyTile} from "../../apps/web/src/island/region/lidar.ts";

const count=256*256, length=count*4+count/8;

test("survey bounds share edges and reject invalid coordinates",()=>{
  fc.assert(fc.property(fc.integer({min:0,max:131070}),fc.integer({min:0,max:131070}),(x,y)=>{
    const [w,s,e,n]=surveyBounds(17,x,y).split(",").map(Number);
    assert.ok(w!<e! && n!>s!);
    assert.equal(e,Number(surveyBounds(17,x+1,y).split(",")[0]));
    assert.equal(s,Number(surveyBounds(17,x,y+1).split(",")[3]));
  }));
  for(const v of [NaN,Infinity,-1,.4,131072])assert.throws(()=>surveyBounds(17,10,v));
  assert.throws(()=>surveyBounds(12,0,0));
  for(const [lon,lat,provider] of [[-122.4,37.8,"usgs"],[-66.11,18.46,"usgs"],[-73.98,40.75,"usgs"],
    [-79.38,43.67,"hrdem"],[139.69,35.69,"gsi"],[-3.704,40.42,"pnoa"],[4.88,52.36,"ahn"],
    [121.5,31.2,undefined],[0,-90,undefined],[0,NaN,undefined],[Infinity,0,undefined]] as const)
    assert.equal(lidarProvider(lon,lat),provider);
});

test("3DEP BIP validity bits are big-endian, elevations little-endian, zero is valid",()=>{
  const data=new Uint8Array(length+5).subarray(5);
  const v=new DataView(data.buffer,data.byteOffset,data.length);
  fc.assert(fc.property(fc.integer({min:0,max:count-1}),fc.integer({min:-1000,max:80000}),(pixel,dm)=>{
    data.fill(0);
    data[count*4+(pixel>>3)]=128>>(pixel%8);
    v.setFloat32(pixel*4,dm/10,true);
    const heights=decodeSurvey(data);
    assert.equal(heights[pixel],Math.fround(dm/10));
    assert.ok(Number.isNaN(heights[pixel^1]));
  }),{numRuns:24});
  for(const x of [NaN,-Infinity,Infinity,-32767,1e15]){
    data[count*4]=0x80;
    v.setFloat32(0,x,true);
    assert.throws(()=>decodeSurvey(data));
  }
  for(const n of [0,7,count*4,length-1,length+1])assert.throws(()=>decodeSurvey(new Uint8Array(n)));
});

test("Japanese laser tiles distinguish signed centimetres, gaps, and transparent water",()=>{
  const data=new Uint8ClampedArray(count*4);
  data.set([0,0,0,255, 0,1,44,255, 255,255,156,255, 128,0,0,255, 0,0,3,0]);
  assert.deepEqual([...gsiHeights(data).subarray(0,5)],[0,3,-1,NaN,NaN]);
  assert.throws(()=>gsiHeights(data.subarray(1)));
});

test("USGS requests isolate lidar products and cap response length before decoding",async t=>{
  const signal=new AbortController().signal;
  let next=new Response(new Uint8Array(length),{headers:{"content-type":"application/octet-stream"}});
  t.mock.method(globalThis,"fetch",async (url:string,options:RequestInit)=>{
    const query=new URL(url).searchParams;
    assert.equal(options.credentials,"omit");
    assert.equal(options.referrerPolicy,"no-referrer");
    assert.equal(options.signal,signal);
    assert.equal(query.get("format"),"bip");
    assert.match(JSON.parse(query.get("mosaicRule")!).where,/USGS 1 Meter.*USGS one meter/);
    return next;
  });
  const read=()=>surveyTile("usgs",20900,50000,signal);
  assert.ok((await read()).every(Number.isNaN));
  next=new Response(new Uint8Array(length+1),{headers:{"content-type":"application/octet-stream"}});
  await assert.rejects(read(),/Oversized/);
  next=new Response("{}");
  await assert.rejects(read(),/unavailable/);
});
