// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import type { City } from "../../apps/web/src/island/region/blocks.ts";
import { community, forage, habitatAt, patch, trail } from "../../apps/web/src/island/region/fauna.ts";
import { Flight } from "../../apps/web/src/island/region/murmuration.ts";

function park(lon=-73.96,lat=40.78,water=(x:number)=>false,cover="grass"){
  return {
    terrain:{height:(x:number)=>water(x)?.2:1.1},
    world:{ready:true,revision:1,position:()=>({lon,lat}),isWater:water,isSea:water,landUse:()=>cover},
    buildings:{query:()=>[]},roads:{query:()=>[]},pending:0,nearby:()=>[],
  } as unknown as City;
}

test("park animals follow local distributions and the light cycle",()=>{
  const animal=(city:City,night=false)=>trail(city,0,0,.4,night)?.kind;
  assert.equal(animal(park()),"graySquirrel");
  assert.equal(animal(park(),true),"raccoon");
  assert.equal(animal(park(-122.48,37.76)),"groundSquirrel");
  assert.equal(animal(park(-66.11,18.46)),"crestedAnole");
  assert.equal(animal(park(-66.11,18.46),true),undefined);
  assert.equal(animal(park(121.5,31.23),true),"raccoonDog");
  assert.equal(animal(park(139.68,35.68),true),"raccoonDog");
  assert.equal(animal(park(-.17,51.47),true),"redFox");
  for(const lat of [-90,0,90,NaN])assert.equal(community({lat,lon:0}),undefined);
  assert.equal(animal(park(12,44)),undefined);
});

test("wild animals require both a regional record and the right mapped habitat",()=>{
  const animal=(lon:number,lat:number,cover:string,seed=.06,night=false)=>
    trail(park(lon,lat,()=>false,cover),0,0,seed,night)?.kind;
  assert.equal(animal(-119.5925,37.7429,"meadow"),"muleDeer");
  assert.equal(animal(-119.5925,37.7429,"meadow",.34),"paintedLady");
  assert.equal(animal(-119.5925,37.7429,"meadow",.34,true),undefined);
  assert.equal(animal(12,44,"forest"),"roeDeer");
  assert.equal(animal(79.453,28.828,"meadow"),"chital");
  assert.equal(animal(35.25,-2.42,"scrub"),"impala");
  assert.equal(animal(144.9,-37.8,"meadow"),"kangaroo");
  assert.equal(animal(-83.89,10.1,"forest"),"agouti");
  assert.equal(animal(-60,-3,"forest"),"morpho");
  assert.equal(animal(-65.7871,18.3034,"forest"),"shadeAnole");
  assert.equal(animal(-65.7871,18.3034,"forest",.56),"longwing");
  assert.equal(animal(-65.7871,18.3034,"forest",.06,true),"coqui");
  assert.equal(animal(-65.7871,18.3034,"scrub",.06,true),undefined);
  for(const cover of ["ice","paved","rock","sand","pitch","farm","grass"])
    assert.equal(animal(-119.5925,37.7429,cover),undefined);
  for(const lon of [Infinity,NaN,-190,190])assert.equal(habitatAt({lon,lat:44}),false);
  assert.equal(animal(0,-80,"forest"),undefined);
  const marsh=park(-56.5,-16.5,x=>x<-18,"wetland");
  assert.equal(trail(marsh,0,0,.08,false)?.kind,"capybara");
  assert.equal(trail(marsh,32,0,.08,false),undefined);
  assert.equal(trail(marsh,-16,0,.08,false),undefined);
});

test("wild poses stay bounded across day, night, streamed cover, and interrupted loads",()=>{
  const flight=new Flight(5),w=flight.wildlife;
  const meadow=park(-119.5925,37.7429,undefined,"meadow");
  const forest=park(-65.7871,18.3034,undefined,"forest");
  for(const [c,night] of [[meadow,0],[forest,1],[forest,0],[park(35.25,-2.42,undefined,"scrub"),0],
      [park(-83.89,10.1,undefined,"forest"),0],[park(79.453,28.828,undefined,"meadow"),0],
      [park(144.9,-37.8,undefined,"meadow"),0]] as const){
    let count=0;
    for(let i=0;i<5;i++){
      flight.update(60*i,0,77,5207+i,c,null,night);
      count+=w.count;
      assert.ok(w.count<=768 && w.instanceMatrix.array.slice(0,w.count*16).every(Number.isFinite));
    }
    assert.ok(count>0);
  }
  flight.update(0,0,77,0,meadow,null);
  assert.ok(w.count>0);
  meadow.world!.revision++;
  Object.assign(meadow.world!,{landUse:()=>"paved"});
  flight.update(0,0,77,0,meadow,null);
  assert.equal(w.count,0);
  meadow.world!.revision++;
  Object.assign(meadow.world!,{landUse:()=>"meadow",ready:false});
  flight.update(0,0,77,0,meadow,null);
  assert.equal(w.count,0);
  Object.assign(meadow.world!,{ready:true});
  flight.update(0,0,77,0,meadow,null);
  assert.ok(w.count>0);
});

test("floating shore birds require a bank, and egrets walk on dry ground",()=>{
  const water=(x:number)=>x<7;
  const sanJuan=park(-66.12,18.46,water),shanghai=park(121.5,31.23,water);
  assert.equal(trail(sanJuan,0,0,1,false)?.kind,"brownPelican");
  assert.equal(trail(sanJuan,-96,0,1,false),undefined);
  assert.equal(trail(shanghai,0,0,1,false),undefined);
  assert.equal(trail(shanghai,13,0,1,false)?.kind,"littleEgret");
  assert.equal(trail(shanghai,80,0,1,false),undefined);
  assert.equal(trail(park(-122.4,37.8,water),0,0,1,false)?.kind,"westernGull");
  assert.equal(trail(park(-74,40.7,water),0,0,1,false)?.kind,"herringGull");
});

test("the whole foraging path must clear roads, roofs, and water",()=>{
  for(const use of ["paved","pitch","farm","sand"])assert.equal(trail(park(-73.97,40.71,()=>false,use),0,0,.2,false),undefined);
  assert.equal(trail(park(-73.97,40.71,x=>x>3),0,0,.2,false),undefined);
  const c=park();
  c.roads.query=()=>[{x1:-20,z1:7,x2:20,z2:7,width:6,bridge:false,name:"",kind:"street"}];
  assert.equal(trail(c,0,0,.2,false),undefined);
  c.roads.query=()=>[];
  c.buildings.query=()=>[{id:1,x:4,z:0,minX:2,minZ:-8,maxX:6,maxZ:8,height:40,outline:[2,-8,6,-8,6,8,2,8]}];
  assert.equal(trail(c,0,0,.2,false),undefined);
});

test("a pause or a long seek preserves the animal's pose and habitat",()=>{
  const c=park();
  fc.assert(fc.property(fc.integer({min:-70,max:70}),fc.integer({min:-70,max:70}),fc.integer({min:0,max:1e6}),
    (i,j,time)=>{
      const t=patch(c,i,j,17,false);
      if(!t)return;
      const p=forage(t,time);
      assert.ok(Math.hypot(p.x-t.x,p.z-t.z)<=t.radius+1e-10);
      assert.ok(p.pace>=0 && p.pace<=1 && Number.isFinite(p.angle+p.stride));
      const next=forage(t,time+.001);
      assert.ok(Math.hypot(next.x-p.x,next.z-p.z)<.004);
      assert.deepEqual(forage(t,time),p);
    }));
});

test("bounded animal geometry resets on travel and follows changes to local tides",()=>{
  const t=new Flight(5),c=park(-66.1,18.45,x=>Math.abs(x)<75);
  const w=t.wildlife;
  const poses=()=>w.instanceMatrix.array.slice(0,w.count*16);
  t.update(0,0,80,0,c,null,0,0);
  assert.ok(w.count>0 && w.count<=768);
  const initial=poses();
  assert.ok(initial.every(Number.isFinite));
  t.update(0,0,80,0,c,null,0,0);
  assert.deepEqual(poses(),initial);
  t.update(0,0,80,0,c,null,0,.85);
  assert.ok(poses().some((n,i)=>i%16===13 && n>initial[i]!+.5));
  t.update(0,0,80,0,c,null,0,-.65);
  assert.ok(poses().some((n,i)=>i%16===13 && n<initial[i]!-.5));
  c.world!.isSea=()=>false;
  t.update(0,0,80,0,c,null,0,.85);
  assert.deepEqual(poses(),initial);
  t.update(0,0,80,0,park(1,2),null);
  assert.equal(w.count,0);
  t.update(0,0,80,0,c,null);
  assert.deepEqual(poses(),initial);
  t.update(0,0,1000,0,c,null);
  assert.equal(w.visible,false);
  assert.deepEqual(w.scale.toArray(),[1,1,1]);
});
