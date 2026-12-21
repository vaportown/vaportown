// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Vector2, Vector3, Vector4 } from "three";
import type { LocalWeatherInput, LocalWeatherPayload } from "@vaportown/seascape/local-weather";
import { sunAt } from "./daylight";

// One forecast cell supplies the whole view. Share the same uniforms with
// coarse and detailed tiles, including bridges that survive a tile update.
export const pavingWeather={value:new Vector2()};
export const waterWeather={value:new Vector4(0,0,2,.2)};

// Ease back to the default sky near the boundary of the forecast series.
// Blend wind vectors, so north stays continuous when bearings cross 360°.
export function weatherForScene(w:LocalWeatherInput|null):LocalWeatherInput|null {
  if(!w || !(w.weight>0))return null;
  if(w.weight>=1)return w;
  const t=w.weight,dir=w.windFromDeg*Math.PI/180;
  const x=Math.sin(dir)*w.windSpeedMps*t-2*(1-t),north=Math.cos(dir)*w.windSpeedMps*t;
  return {...w,cloudCover:.2+(w.cloudCover-.2)*t,fogAmount:w.fogAmount*t,
    rainAmount:w.rainAmount*t,snowAmount:w.snowAmount*t,stormActivity:w.stormActivity*t,
    windSpeedMps:Math.hypot(x,north),windFromDeg:(Math.atan2(x,north)*180/Math.PI+360)%360};
}

// Reconstruct the last six hours from the selected cell on each time
// change, including partial hours. MET's next_1_hours amount is mm of
// water over that hour. Any missing interval starts with a dry surface.
// The capacities and drying rates are visual estimates for urban paving,
// not a flood depth or a forecast of winter driving conditions.
const hour=3600000;
export function pavingAt(series:LocalWeatherPayload|null,time:number,weight:number,out=new Vector2()){
  out.set(0,0);
  if(!series || !Number.isFinite(time+weight) || weight<=0)return out;
  const start=time-6*hour;
  let liquid=0,ice=0,previous=start;
  const sun=new Vector3();
  for(let i=0;i<series.hours.length;i++){
    const h=series.hours[i]!;
    if(h.t>=time)break;
    const a=Math.max(start,h.t),b=Math.min(h.t+hour,series.hours[i+1]?.t??time,time);
    if(b<=a)continue;
    if(a>previous)liquid=ice=0;
    const dt=(b-a)/hour;
    const light=Math.max(0,sunAt(series.cell,(a+b)/2,sun).y)*(1-.83*h.cloud);
    const warmth=Math.max(0,h.temp);
    const drying=(.09+.013*warmth+.025*h.wind+.5*light)*(1-.46*h.fog);
    ice+=h.snow*dt;
    const thaw=Math.min(ice,dt*(warmth*.12+light*.34+h.rain*.14));
    ice=Math.min(6,ice-thaw);
    liquid=Math.min(.76,Math.max(0,liquid+thaw+(h.rain-drying)*dt));
    previous=b;
  }
  if(previous<time)return out;
  return out.set(liquid/.76,ice/6).multiplyScalar(Math.min(1,weight));
}
