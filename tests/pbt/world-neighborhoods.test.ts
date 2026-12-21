// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {localClock,weekly,openAt} from "../../apps/web/src/island/region/local-time.ts";
import {Neighborhoods} from "../../apps/web/src/island/region/neighborhoods.ts";
import {extendSurvey} from "../../apps/web/src/island/region/buildings.ts";
import {rectangle} from "../../apps/web/src/island/region/architecture.ts";
import {Traffic} from "../../apps/web/src/island/region/streets.ts";
import {project} from "../../apps/web/src/island/region/coordinates.ts";
import type {Road} from "../../apps/web/src/island/region/roads.ts";
import type {Venue} from "../../apps/web/src/island/region/venues.ts";

test("fractional local time observes daylight saving, weekday changes, and half-hour offsets",()=>{
  const nyc={lon:-73.98,lat:40.75};
  assert.equal(localClock(nyc,Date.UTC(2026,2,8,6,59)).time,"01:59");
  assert.equal(localClock(nyc,Date.UTC(2026,2,8,7)).time,"03:00");
  const at=Date.UTC(2026,11,21,0);
  assert.equal(localClock(nyc,at).weekday,0);
  assert.equal(localClock({lon:77.2,lat:28.61},at).hour,5.5);
  assert.equal(localClock({lon:-66.11,lat:18.46},at).time,"20:00");
});

test("hours span midnight, weekends, split shifts, and explicit days off",()=>{
  const hours=weekly("Mo-Fr 09:00-12:00,13:30-17:00; Sa 18:00-02:00; Su off")!;
  for(const [weekday,hour,on] of [[1,9,true],[1,12,false],[5,13.5,true],[6,17,false],[0,1,true],[0,2,false]] as const)
    assert.equal(openAt(hours,{hour,weekday}),on);
  assert.ok(openAt(weekly("24/7")!,{hour:0,weekday:0}));
  assert.ok(openAt(weekly("Fr-Mo 11:00-23:00")!,{hour:13,weekday:1}));
  for(const rule of ["","PH 10:00-11:00","Mo-Fr 99:34-12:00","Mo-Fr 9:00-20:00; PH off",
    "Sa 20:00-24:50","Mo off; Mo 09:00-12:00","x".repeat(1000)])
    assert.equal(weekly(rule),undefined,rule);
});

test("refuses ambiguous tenant hours and keeps a measured color over a secondary source",()=>{
  const district=new Neighborhoods();
  const v:Venue={name:"Deli",x:0,z:0,use:"shop",kind:"deli"};
  district.index([[[0,0,"Deli","24/7"],[100,0,"Deli","Mo 09:00-12:30"]],[],
    [[0,0,2,"#ffffff","gray"]]],(lon,lat)=>({x:lon*100000,z:lat*100000}));
  assert.equal(district.schedule(v).hours,undefined);
  assert.ok(district.schedule({...v,x:-12}).hours);
  assert.equal(district.schedule({...v,name:"Grocery"}).hours,undefined);
  const h=district.style({...rectangle(1,0,0,8,10,13,1,0),wallColor:0x102030});
  assert.equal(h.wallColor,0x102030);
  assert.equal(h.roofColor,0x888888);
  assert.equal(h.occupancy,"office");
  district.clear();
  assert.equal(district.schedule({...v,x:-12}).hours,undefined);
});

test("the district downloads contain only bounded public place data and the Mission Bay dog run",()=>{
  for(const city of ["SanFrancisco","SanJuan","NewYork","Shanghai","Melbourne"]){
    const data=gunzipSync(readFileSync("apps/web/public/world-data/district-"+city+".bin"));
    assert.ok(data.length<9000000,city);
    const [shops,parks,walls]=JSON.parse(data.toString());
    assert.ok(shops.length>0&&parks.length>0&&walls.length>0,city);
    assert.ok(shops.some((r:string[])=>weekly(r[3]!)),city);
    if(city==="SanFrancisco"){
      const district=new Neighborhoods();
      district.index([shops,parks,walls],project);
      const {x,z}=project(-122.399161,37.770678);
      assert.ok(district.nearby(x,z,45).some(p=>p.kind==="dog_park"&&p.dog===""));
    }
  }
});

test("camera and walkers share supplemental lots and reject lots already covered by a survey",()=>{
  const b=rectangle(42,30,10,15,10,20,1,0);
  const empty={query:()=>[],nearest:()=>undefined};
  const source={query:()=>[b],nearest:()=>b};
  assert.equal(extendSurvey(empty,source,()=>false).nearest(30,10,0)?.id,42);
  assert.equal(extendSurvey(source,source,()=>false).query(0,0,60,60).length,1);
  assert.equal(extendSurvey(empty,source,()=>true).query(0,0,60,60).length,0);
});

test("passages affect only nearby paths and adjacent counters do not double the same crowd",()=>{
  const road:Road={x1:-49,x2:49,z1:0,z2:0,name:"Street",kind:"street",width:8,bridge:false};
  function draw(rate:number,z:number,count=1){
    const t=new Traffic({query:()=>[road],nearest:()=>road},{height:()=>3});
    t.counters=Array.from({length:count},()=>({x:0,z,rate}));
    t.update(0,0,170,0);
    return (t.children[3] as import("three").InstancedMesh).count;
  }
  assert.ok(draw(32,0)>draw(2,0));
  assert.equal(draw(32,0),draw(32,0,3));
  assert.equal(draw(32,120),draw(2,0,0));
});
