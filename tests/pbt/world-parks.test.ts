// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Park } from "../../apps/web/src/island/region/neighborhoods.ts";
import { ParkLife } from "../../apps/web/src/island/region/parks.ts";
import { People } from "../../apps/web/src/island/region/people.ts";

const park=(kind:Park["kind"],dog="",r=5):Park=>({
  x:0,z:0,name:"",kind,dog,outline:[-r,-r,r,-r,r,r,-r,r]
});
const land={height:()=>8},empty={query:()=>[],nearest:()=>undefined};
class Cast extends People {
  dogs=0;
  humans=0;
  props:{x:number;y:number;z:number}[]=[];
  override freeDog(...args:Parameters<People["freeDog"]>){
    this.dogs++;
    return super.freeDog(...args);
  }
  override human(...args:Parameters<People["human"]>){
    this.humans++;
    super.human(...args);
  }
  override ball(...args:Parameters<People["ball"]>){
    this.props.push(args[0]);
    super.ball(...args);
  }
  frame(life:ParkLife,t:number,night=0,rain=0){
    this.dogs=this.humans=this.props.length=0;
    this.begin(0,0,40,t,night,rain);
    life.draw(this,t,night,rain);
    this.finish();
    return this.near.instanceMatrix.array.slice(0,this.near.count*16);
  }
}

test("an off-leash dog chases, retrieves, and returns a single ball across repeated throws",()=>{
  const life=new ParkLife(),cast=new Cast();
  life.refresh([park("dog_park")],0,0,land,empty);
  const first=cast.frame(life,0);
  let prev=cast.props[0]!,low=Infinity,high=0;
  for(let j=1;j<=400;j++){
    const parts=cast.frame(life,j/20);
    assert.equal(cast.dogs,1);
    assert.equal(cast.humans,1);
    assert.equal(cast.props.length,1);
    const p=cast.props[0]!;
    assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)<.68);
    low=Math.min(low,p.y);high=Math.max(high,p.y);
    prev=p;
    for(let k=0;k<parts.length;k+=16){
      assert.ok(Math.abs(parts[k+12]!)<5 && Math.abs(parts[k+14]!)<5);
      assert.ok(parts[k+13]!>=8);
    }
  }
  assert.ok(low<8.15 && high>9.8);
  assert.deepEqual(cast.frame(life,0),first);
  assert.equal(cast.frame(life,1,1,1).length,0);
  life.refresh([],0,0,land,empty);
  assert.equal(cast.frame(life,0).length,0);
});

test("only a designated unrestricted dog park can host off-leash runs",()=>{
  const life=new ParkLife(),cast=new Cast();
  for(const area of [park("dog_park","no"),park("dog_park","leashed"),park("park"),park("pitch"),
    park("fitness_station"),park("playground"),park("track","",12)]){
    life.refresh([area],0,0,land,empty);
    const first=cast.frame(life,0);
    assert.equal(cast.dogs,0);
    assert.ok(cast.humans>=2);
    if(area.kind==="playground" || area.kind==="pitch")assert.equal(cast.props.length,1);
    assert.notDeepEqual(cast.frame(life,.4),first);
  }
  life.refresh([park("dog_park","",42)],0,0,land,empty);
  cast.frame(life,.3);
  assert.ok(cast.dogs>=2 && cast.dogs>cast.props.length);
});

test("a concave fence, buildings, streets, and water reserve the entire play area",()=>{
  const life=new ParkLife(),cast=new Cast();
  const area=park("dog_park");
  const wall={id:5,x:0,z:0,height:6,minX:-1,minZ:-6,maxX:1,maxZ:6,outline:[-1,-6,1,-6,1,6,-1,6]};
  const street={x1:0,z1:-22,x2:0,z2:22,name:"",kind:"street",width:5,bridge:false} as const;
  life.refresh([area],0,0,land,empty,{query:()=>[wall],nearest:()=>wall});
  assert.equal(cast.frame(life,0).length,0);
  life.refresh([area],0,0,land,{query:()=>[street],nearest:()=>street});
  assert.equal(cast.frame(life,0).length,0);
  for(const height of [()=>.04,()=>NaN,(x:number)=>x>0?6:-1]){
    life.refresh([area],0,0,{height},empty);
    assert.equal(cast.frame(life,0).length,0);
  }
  // The central cut leaves no clear disc of diameter six.
  for(const outline of [[-5,-5,-.1,-5,-.1,4,.1,4,.1,-5,5,-5,5,5,-5,5],[0,0,1,1,2,NaN],[]]){
    life.refresh([{...area,outline}],0,0,land,empty);
    assert.equal(cast.frame(life,0).length,0);
  }
});

test("refresh checks stay bounded and do not repeat road or wall queries during playback",()=>{
  const life=new ParkLife(),cast=new Cast();
  let reads=0,queries=0;
  const index={query:()=>{queries++;return [];},nearest:()=>undefined};
  const entries=Array.from({length:450},()=>park("pitch","",220));
  life.refresh(entries,0,0,{height:()=>{reads++;return 8;}},index,index);
  assert.ok(reads<=2300 && queries<=132);
  const total=queries;
  for(const time of [0,1,1e6]){
    const data=cast.frame(life,time);
    assert.ok(data.every(Number.isFinite));
    assert.ok(cast.humans<=32);
  }
  assert.equal(queries,total);
  assert.equal(cast.frame(life,NaN).length,0);
});
