// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Color, DirectionalLight, HemisphereLight, Vector3 } from "three";
import { parseLocalWeather } from "../../apps/web/src/island/local-weather.ts";
import { lighting } from "../../apps/web/src/island/region/daylight.ts";
import { particleOffset } from "../../apps/web/src/island/region/weather.ts";
import { weatherForScene, pavingAt } from "../../apps/web/src/island/region/weather-surface.ts";

const hour=3600000,start=Date.UTC(2026,2,20,10);
const cell={lon:0,lat:0};
const sample={weight:1,windFromDeg:270,windSpeedMps:8,stormActivity:.45,cloudCover:.72,
  label:"Rain",fogAmount:.26,rainAmount:.4,snowAmount:.6};

function series(temp:number,wind:number,rain:number,snow:number,dusk=false) {
  return parseLocalWeather({v:1,cell:{...cell,lon:dusk?180:0},hours:Array.from({length:12},(_,i)=>({
    t:start+hour*i,temp,wind,rain:i===0?rain:0,snow:i===0?snow:0,
  }))})!;
}

test("wet paving remembers prior rain, dries in sun and wind, and forgets future hours on rewind",()=>{
  const warm=series(18,9,6,0),cool=series(3,0,6,0,true);
  const dry=pavingAt(warm,start,1);
  assert.deepEqual(dry.toArray(),[0,0]);
  const wet=pavingAt(warm,start+hour,1);
  assert.equal(wet.x,1);
  const later=start+hour*1.5;
  assert.ok(pavingAt(cool,later,1).x>pavingAt(warm,later,1).x);
  assert.ok(pavingAt(series(18,0,6,0),later,1).x>pavingAt(warm,later,1).x);
  assert.ok(pavingAt(series(18,9,6,0,true),later,1).x>pavingAt(warm,later,1).x);
  assert.ok(pavingAt(warm,start+3*hour,1).equals(dry));
  assert.ok(pavingAt(warm,start+hour,1).equals(wet));
  assert.ok(pavingAt(warm,start+hour,0).equals(dry));
  assert.ok(pavingAt(null,start+hour,1).equals(dry));
});

test("snow thaws into liquid and missing hours reset surface conditions",()=>{
  const cold=series(-4,0,0,5,true),warm=series(18,0,0,5,true);
  const ice=pavingAt(cold,start+hour,1),thaw=pavingAt(warm,start+hour,1);
  assert.ok(ice.y>thaw.y && ice.x<thaw.x);
  const gap={...cold,hours:cold.hours.filter((_,i)=>i!==1)};
  assert.deepEqual(pavingAt(gap,start+hour*2.5,1).toArray(),[0,0]);
  assert.deepEqual(pavingAt(cold,start+hour*7,1).toArray(),[0,0]);
});

test("wind, sky, and precipitation fade with forecast weight through a compass wrap",()=>{
  assert.equal(weatherForScene(null),null);
  assert.equal(weatherForScene({...sample,weight:0}),null);
  assert.equal(weatherForScene(sample),sample);
  const half=weatherForScene({...sample,weight:.5})!;
  assert.equal(half.windSpeedMps,5);
  assert.equal(half.windFromDeg,270);
  assert.equal(half.rainAmount,.2);
  assert.equal(half.snowAmount,.3);
  const left=weatherForScene({...sample,weight:.83,windFromDeg:359.9})!;
  const right=weatherForScene({...sample,weight:.83,windFromDeg:.1})!;
  assert.ok(Math.abs(left.windFromDeg-right.windFromDeg)<.21);
});

test("the same noon loses direct sun in mist without switching on night occupancy",()=>{
  const light=new DirectionalLight(),sky=new HemisphereLight(),sun=new Vector3(),horizon=new Color();
  const noon=start+hour*2;
  assert.equal(lighting(cell,noon,.48,sun,light,sky,horizon),0);
  const bright=light.intensity,ambient=sky.intensity;
  assert.equal(lighting(cell,noon,.48,sun,light,sky,horizon,sample),0);
  assert.ok(light.intensity<bright && sky.intensity<ambient && light.intensity>0);
});

test("moving the camera leaves precipitation anchored in map metres except at field edges",()=>{
  const pos=fc.integer({min:-100000,max:100000});
  fc.assert(fc.property(pos,pos,fc.integer({min:-999,max:999}),(seed,eye,step)=>{
    const before=particleOffset(seed,eye);
    const move=step/1000;
    const after=particleOffset(seed,eye+move);
    assert.ok(after>=-40 && after<40);
    const shift=after+move-before;
    assert.ok(Math.abs(shift-Math.round(shift/80)*80)<1e-8);
    if(Math.abs(before)<39)assert.ok(Math.abs(shift)<1e-8);
  }));
});
