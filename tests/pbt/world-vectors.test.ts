// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import Pbf from "pbf";
import { entrances, mapColor, useOf } from "../../apps/web/src/island/region/venues.ts";
import { surfaceColors } from "../../apps/web/src/island/region/stream.ts";
import { decodeVectorTile, overviewTile, vectorTile } from "../../apps/web/src/island/region/vectors.ts";

it("filtered banks keep blue markers out of ground colors for every surface",()=>{
  const channels=(ink:string)=>[1,3,5].map(i=>Number.parseInt(ink.slice(i,i+2),16));
  const water=channels(surfaceColors.water);
  assert.ok((water[2]!-water[0]!)/255>.345);
  for(const [name,ink] of Object.entries(surfaceColors)){
    if(name==="water")continue;
    const land=channels(ink);
    assert.ok(land[2]!<=land[0]!,name);
    // A filtered surface texel may contain both banks and water. Water is
    // darker teal even before the shader applies reflected sky and ripples.
    for(let i=0;i<=16;i++){
      const mixed=land.map((c,k)=>c+(water[k]!-c)*i/16);
      assert.ok(mixed[2]!-mixed[1]!<=32,name);
    }
  }
});

type Point = [number, number];
type Feature = { shape: Point[][]; properties?: Record<string, number|string|boolean>; broken?: boolean };
type Layers = Record<string, Feature[]>;

const rectangle = (x:number,y:number,w:number,h:number): Point[] =>
  [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const road = (a:Point,b:Point,props:Feature["properties"]={}): Feature =>
  ({shape:[[a,b]],properties:{class:"minor",...props}});

// Construct the protobuf in memory. Tests never depend on a network,
// a snapshot of one OpenStreetMap edit, or a particular planet release.
function tile(layers: Layers) {
  const tile = new Pbf();
  for (const [name,features] of Object.entries(layers)) tile.writeMessage(3, (_,layer) => {
    layer.writeVarintField(15,2);
    layer.writeStringField(1,name);
    layer.writeVarintField(5,4096);
    const polygon = name !== "poi" && name !== "transportation" && name !== "transportation_name";
    let index = 0;
    for (const {shape,properties,broken} of features) {
      const tags: number[] = [];
      for (const [key,value] of Object.entries(properties ?? {})) {
        layer.writeStringField(3,key);
        layer.writeMessage(4,(_,p) => {
          if (typeof value === "number") p.writeVarintField(5,value);
          else if (typeof value === "boolean") p.writeBooleanField(7,value);
          else p.writeStringField(1,value);
        }, null);
        tags.push(index,index++);
      }
      layer.writeMessage(2,(_,p) => {
        p.writePackedVarint(2,tags);
        p.writeVarintField(3,name==="poi"?1:polygon ? 3 : 2);
        const geometry: number[] = [];
        const zig = (v:number) => v < 0 ? -2*v-1 : 2*v;
        let u=0,v=0;
        for (const line of shape) {
          for (const [i,[x,y]] of line.entries()) {
            if (!i) geometry.push(9);
            else if (i === 1) geometry.push(8*(line.length-1)+2);
            geometry.push(zig(x-u),zig(y-v));
            u=x; v=y;
          }
          if (polygon) geometry.push(broken ? 0x7fffffff : 15);
        }
        p.writePackedVarint(4,geometry);
      }, null);
    }
  },null);
  return tile.finish();
}

// A half metre per vector unit. Keep the axis convention used by the
// regional scene, where z increases to the south.
const project = (lon:number,lat:number) => ({
  x: lon/360*2**25,
  z: -Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI*2**24,
});
const decode = (layers:Layers) => decodeVectorTile(14,8192,8192,project,tile(layers));

it("carries dedicated paths outside the surveyed cities without sending runners onto steps or private ways",async()=>{
  const path={class:"path",subclass:"path"};
  const mapped=await decode({transportation:[
    road([0,0],[120,20],path),
    road([0,5],[120,25],{...path,subclass:"cycleway",oneway:1}),
    road([0,10],[120,30],{...path,access:"private"}),
    road([0,30],[120,50],{...path,subclass:"steps"}),
    road([0,20],[120,40],{...path,brunnel:"tunnel"}),
  ]});
  assert.deepEqual(mapped.paths.map(p=>[p.kind,p.points.length,p.oneway]),[["run",4,false],["cycle",4,true]]);
});

it("stitches roads across adjacent tiles, pairs names with bearings, and skips tunnels", async () => {
  await fc.assert(fc.asyncProperty(fc.integer({min:1,max:4095}), async y => {
    const left = road([4160,y],[3000,y],{brunnel:"bridge"});
    const right = road([400,y],[-64,y]);
    const {roads} = await decode({
      transportation:[left,road([100,90],[200,80],{brunnel:"tunnel"})],
      transportation_name:[road([3000,y],[3000,y+1],{name:"North"}),road([3000,y],[4200,y],{name:"东岸绿道"})],
    });
    const east = await decodeVectorTile(14,8193,8192,project,tile({transportation:[right]}));
    assert.ok(roads.length > 1 && roads.every(r => r.name === "东岸绿道" && r.bridge));
    assert.ok(roads.every(r => r.x1 <= r.x2 && Math.hypot(r.x2-r.x1,r.z2-r.z1) <= 110));
    assert.equal(roads.at(-1)!.x2,east.roads[0]!.x1);
    assert.equal(roads.at(-1)!.z2,east.roads[0]!.z1);
  }));
});

it("assigns a house in the border buffer to its center tile exactly once", async () => {
  await fc.assert(fc.asyncProperty(fc.integer({min:1,max:39}), async offset=>{
    const half = (x:number) => tile({building:[{shape:[rectangle(x-offset,500,40,25)]}]});
    const a = await decodeVectorTile(14,8192,8192,project,half(4096));
    const b = await decodeVectorTile(14,8193,8192,project,half(0));
    const both = [...a.buildings,...b.buildings];
    assert.equal(both.length,1);
    assert.equal(both[0]!.maxX-both[0]!.minX,20);
  }));
});

it("matches vegetation and paving to mapped land without creating synthetic building lots",async()=>{
  const shape=[rectangle(120,500,90,150),rectangle(130,520,18,16).reverse()];
  const data=await decode({
    landcover:[{shape,properties:{class:"wood"}},{shape,properties:{class:"rock"}}],
    landuse:[{shape,properties:{class:"parking"}},{shape,properties:{class:"park"}}],
    aeroway:[{shape,properties:{class:"runway"}}],
  });
  assert.deepEqual(data.land.map(l=>l.surface),["forest","paved","grass","paved"]);
  assert.ok(data.land.every(l=>l.rings.length===2));
  assert.equal(data.buildings.length+data.roads.length+data.water.length,0);
});

it("keeps a water-only tile and the dry island inside a lake", async () => {
  const lake = rectangle(-64,-64,4224,4224);
  const {water,buildings,roads} = await decode({
    water:[{shape:[lake,rectangle(50,50,100,100).reverse()]}],
  });
  assert.equal(buildings.length+roads.length,0);
  assert.equal(water.length,1);
  assert.equal(water[0]!.length,2);
  const area = (r:number[]) => r.reduce((a,v,i) => i%2?a:a+v*r[(i+3)%r.length]!-r[i+1]!*r[(i+2)%r.length]!,0)/2;
  assert.ok(Math.abs(area(water[0]![0]!)-2048**2)<.01);
  assert.ok(Math.abs(area(water[0]![1]!)+2500)<.01);
});

it("treats stepped towers as one structure and disjoint polygons as different addresses", async () => {
  const outline=rectangle(20,20,120,100);
  const bytes = tile({building:[
    {shape:[outline],properties:{hide_3d:true,render_height:56}},
    {shape:[outline],properties:{render_height:12}},
    {shape:[rectangle(40,50,75,30)],properties:{render_min_height:12,render_height:56}},
    {shape:[rectangle(200,200,60,70),rectangle(210,210,10,10).reverse(),rectangle(300,300,10,10)]},
  ]});
  const {buildings} = await decodeVectorTile(14,8192,8192,project,bytes);
  assert.equal(buildings.length,3);
  const ids = buildings.map(b=>b.id);
  assert.ok(ids.every(n=>Number.isSafeInteger(n) && n>0));
  assert.equal(new Set(ids).size,3);
  assert.deepEqual(buildings[0]!.parts?.map(p=>[p.base,p.height]),[[0,12],[12,44]]);
  assert.equal(buildings[1]!.holes?.length,1);
  const moved = await decodeVectorTile(14,8192,8192,(lon,lat)=>({x:project(lon,lat).x-15,z:project(lon,lat).z+20}),bytes);
  assert.deepEqual(moved.buildings.map(b=>[b.id,b.height]),buildings.map(b=>[b.id,b.height]));
});

it("retains long roads and the shore at regional zooms without loading houses", async () => {
  const bytes = tile({
    water:[{shape:[rectangle(-64,-64,4224,4224)]}],
    building:[{shape:[rectangle(100,100,30,30)]}],
    transportation:[road([3000,1500],[600,1500],{class:"motorway"})],
  });
  for (let z = 6; z <= 12; z++) {
    const center = 2**(z-1);
    const {roads,water,buildings}=await decodeVectorTile(z,center,center,project,bytes);
    assert.equal(roads.length,1);
    assert.ok(roads[0]!.x2-roads[0]!.x1>4000);
    assert.equal(water.length,1);
    assert.equal(buildings.length,0);
  }
});

it("rejects truncated data, oversized commands, and invalid coordinates", async () => {
  const feature = {shape:[rectangle(30,30,50,50)]};
  const bytes = tile({building:[feature]});
  await fc.assert(fc.asyncProperty(fc.integer({min:1,max:bytes.length-1}), async n => {
    await assert.rejects(decodeVectorTile(14,8192,8192,project,bytes.subarray(0,n)));
  }));
  await assert.rejects(decode({building:[{...feature,broken:true}]}));
  await assert.rejects(decode({building:[{shape:[rectangle(1000000,10,5,5)]}]}));
  await assert.rejects(decodeVectorTile(14,16384,8192,project,bytes));
  await assert.rejects(decodeVectorTile(14,8192,8192,()=>({x:NaN,z:0}),bytes));
});

it("retries the tile index after failure and limits requests to the map origin", async t => {
  const endpoint = "https://tiles.openfreemap.org/planet";
  const template = "/20261214_001500_pt/{z}/{x}/{y}.pbf";
  let tries = 0;
  t.mock.method(globalThis,"fetch",async (url:string,{credentials,redirect}:RequestInit)=>{
    assert.equal(credentials,"omit");
    assert.equal(redirect,"error");
    if (url === endpoint) {
      const origin = ++tries === 1 ? "https://invalid.test" : endpoint;
      return Response.json({tiles:[origin+template]});
    }
    if (url===endpoint+"/20261214_001500_pt/8/128/128.pbf") return new Response(null);
    assert.equal(url,endpoint+"/20261214_001500_pt/14/8192/8192.pbf");
    return new Response(tile({transportation:[road([5,5],[20,20])]}).slice());
  });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(vectorTile(14,8192,8192,project,controller.signal),{name:"AbortError"});
  assert.equal(tries,0);
  const signal = new AbortController().signal;
  await assert.rejects(vectorTile(14,8192,8192,project,signal));
  const {roads}=await vectorTile(14,8192,8192,project,signal);
  assert.equal(roads.length,1);
  assert.deepEqual(await overviewTile(8,128,128,project,signal),{roads:[],water:[]});
  await assert.rejects(overviewTile(14,8192,8192,project,signal));
  await assert.rejects(overviewTile(5,0,0,project,signal));
  assert.equal(tries,2);
});
it("keeps mapped colors, excludes bridge outlines, and only links places inside occupied floor plates",async()=>{
  const place=(x:number,y:number,name:string)=>({properties:{name,class:"shop",subclass:"cafe"},shape:[[[x,y] as Point]]});
  const {buildings,venues,water,sea}=await decode({
    poi:[place(128,128,"Courtyard"),place(105,110,"A\u0000\u202eB"),place(4096,3,"Neighbor")],
    building:[
      {shape:[rectangle(100,100,65,65),rectangle(120,120,25,25).reverse()],
        properties:{colour:"#deac01","roof:colour":"#48c"}},
      {shape:[rectangle(600,400,100,90)],properties:{building:"bridge"}},
    ],
    water:[{shape:[rectangle(100,200,240,300)],properties:{class:"ocean"}},
      {shape:[rectangle(700,120,40,100)],properties:{class:"lake"}}],
  });
  assert.equal(buildings.length,1);
  const home=buildings[0]!;
  assert.equal(home.wallColor,0xdeac01);
  assert.equal(home.roofColor,0x4488cc);
  assert.equal(venues.length,2);
  assert.equal(entrances(buildings,venues.slice(0,1)).size,0);
  assert.equal(entrances(buildings,venues).get(home.id)?.name,"AB");
  assert.equal(venues[1]!.use,"cafe");
  assert.equal(sea.size,1);
  assert.equal(sea.has(water[1]!),false);
  assert.equal(useOf("place_of_worship","church"),"worship");
  assert.equal(useOf("station","subway"),"transit");
  assert.equal(useOf("house","private"),undefined);
  for(const color of ["constructor","red;",null,"#abcd","00ff00",-1])assert.equal(mapColor(color),undefined);
});
