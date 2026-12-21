// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Color, MathUtils, Vector3, type DirectionalLight, type HemisphereLight } from "three";
import type { Position } from "./places";
import type { LocalWeatherInput } from "@vaportown/seascape/local-weather";

const rad=Math.PI/180,day=86400000;
const {cos,sin}=Math;

// NOAA fractional-year approximation, https://gml.noaa.gov/grad/solcalc/solareqns.PDF
// Use UTC for both hour angle and day of year. Positive z points south.
// The vector basis stays defined at the poles and directly under the sun.
export function sunAt({lat,lon}:Position,time:number,out=new Vector3()) {
  const year=new Date(time).getUTCFullYear();
  const start=Date.UTC(year,0,1);
  const g=2*Math.PI*(time-start-day/2)/(Date.UTC(year+1,0,1)-start);
  const eq=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g));
  const d=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g);
  const hour=(time%day/day*360+lon+eq/4-180)*rad;
  const a=lat*rad, v=cos(d)*cos(hour);
  return out.set(-cos(d)*sin(hour),cos(a)*v+sin(a)*sin(d),sin(a)*v-cos(a)*sin(d));
}

// Select a valid forecast time rather than turning on synthetic sunlight.
// At polar night there may be no daylight in the forecast window.
export function nextDaylight(p:Position,time:number,limit:number){
  let peak=.04,hour=0;
  for(let i=1;i<=Math.min(24,limit);i++){
    const y=sunAt(p,time+3600000*i).y;
    if(y>peak){peak=y;hour=i;}
  }
  return hour;
}

const smooth=MathUtils.smoothstep;
const clear=new Color(0xb3cde3),cloudy=new Color(0xbac5cc),twilight=new Color(0xfba579);
const navy=new Color(0x20324c),daySky=new Color(0xd8ebff),nightSky=new Color(0x95b6f0);
const low=new Color(0xff9657),high=new Color(0xfff3db),dust=new Color(0xc1afa1);
const cool=new Color(0x8795ac);

export function lighting(p:Position,time:number,cloud:number,sun:Vector3,
  direct:DirectionalLight,sky:HemisphereLight,horizon:Color,
  weather?:Pick<LocalWeatherInput,"fogAmount"|"rainAmount"|"snowAmount"|"stormActivity">|null){
  const s=sunAt(p,time,sun).y;
  const day=smooth(s,-.16,.12), glow=1-smooth(Math.abs(s-.018),0,.22);
  horizon.copy(clear).lerp(cloudy,cloud).lerp(navy,1-day).lerp(twilight,glow*(.8-.64*cloud));
  direct.color.copy(low).lerp(high,smooth(s,.005,.54));
  direct.intensity=(1.9+1.08*Math.max(0,s))*smooth(s,-.014,.065)*(1-.91*cloud**2);
  sky.color.copy(nightSky).lerp(daySky,day);
  sky.groundColor.copy(cool).lerp(dust,day);
  sky.intensity=.38+day*(.82+.57*cloud);
  if(weather){
    // Haze removes the most direct light on long paths near the horizon.
    // The diffuse fill stays legible in fog and darkens under storm clouds.
    const mist=Math.min(1,weather.fogAmount+.21*weather.rainAmount+.29*weather.snowAmount);
    direct.intensity*=1-mist*(.94-.31*smooth(s,.01,.63));
    horizon.lerp(cloudy,mist*day*.81).multiplyScalar(1-day*.28*weather.stormActivity);
    sky.color.lerp(cloudy,mist*day*.46);
    sky.intensity*=1-day*(.21*weather.stormActivity+.082*weather.rainAmount);
  }
  return 1-smooth(s,-.105,.04);
}
