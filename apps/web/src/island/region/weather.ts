// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { localTemperatureAt, localWeatherAt, parseLocalWeather, snapToWeatherGrid,
  type LocalWeatherPayload, type LocalWeatherInput } from "@vaportown/seascape/local-weather";
import type { Position } from "./places";

export function forecastCell(p:Position) {
  const lon=snapToWeatherGrid(p.lon);
  return {lat:snapToWeatherGrid(p.lat),lon:lon===-180?180:lon};
}

export class Forecast {
  key="";
  private serial=0;
  private retry=0;
  private due=0;
  private controller?:AbortController|undefined;
  series:LocalWeatherPayload|null=null;
  pending=false;
  update(p:Position,now:number) {
    const {lon,lat}=forecastCell(p);
    const key="lat="+lat+"&lon="+lon;
    if(this.key!==key){
      this.stop();
      this.key=key;
      this.due=now+360;
      this.retry=0;
      this.series=null;
    }
    if(now>=this.due && !this.pending && now>=this.retry) {
      this.pending=true;
      this.controller=new AbortController();
      void this.load(this.serial,lat,lon,this.controller);
    }
  }
  stop(){
    this.serial++;
    this.controller?.abort();
    this.pending=false;
    this.key="";
  }
  private async load(token:number,lat:number,lon:number,c:AbortController){
    const timer=setTimeout(()=>c.abort(),9000);
    try{
      const r=await fetch("/api/weather?"+this.key,{signal:c.signal});
      if(!r.ok) return;
      const data=parseLocalWeather(await r.json());
      if(token!==this.serial || !data || data.cell.lat!==lat || data.cell.lon!==lon ||
          !localWeatherAt(data,Date.now())) return;
      this.series=data;
      this.retry=Date.now()+20*60000;
    }catch{
      // Retain a valid forecast during a failed refresh of the same cell.
    }finally{
      clearTimeout(timer);
      if(token===this.serial) {
        this.pending=false;
        this.retry=Math.max(this.retry,Date.now()+60000);
      }
    }
  }
}

const node=(id:string)=>document.getElementById(id)!;
function text(id:string,value:string){
  const el=node(id);
  if(el.textContent!==value) el.textContent=value;
}

// Keep the weather clock tied to UTC even as game time accelerates.
// The slider selects an hourly lead time within the same local forecast.
export class Weather {
  readonly feed=new Forecast();
  readonly rain=new T.Group();
  readonly clouds={value:new T.Vector4()};
  private readonly slider=node("forecast-hour") as HTMLInputElement;
  private readonly drops=new T.BufferGeometry();
  private readonly flakes=new T.BufferGeometry();
  private last=0;
  private driftX=0;
  private driftZ=0;
  private phase=0;
  private snowPhase=0;
  current:LocalWeatherInput|null=null;
  constructor(){
    const dialog=node("weather-menu") as HTMLDialogElement;
    node("weather").onclick=()=>dialog.showModal();
    node("weather-close").onclick=()=>dialog.close();
    node("weather-current").onclick=()=>{this.slider.value="0";this.last=0;};
    this.slider.oninput=()=>{this.last=0;};
    this.drops.setAttribute("position",new T.BufferAttribute(new Float32Array(3*2*1800),3).setUsage(T.DynamicDrawUsage));
    this.flakes.setAttribute("position",new T.BufferAttribute(new Float32Array(3*1500),3).setUsage(T.DynamicDrawUsage));
    const rain=new T.LineSegments(this.drops,new T.LineBasicMaterial({color:0xc7e2fa,transparent:true,opacity:.52,depthWrite:false}));
    const snow=new T.Points(this.flakes,new T.PointsMaterial({color:0xffffff,size:.18,transparent:true,opacity:.93,depthWrite:false}));
    rain.frustumCulled=snow.frustumCulled=false;
    this.rain.add(rain,snow);
  }
  update(p:Position,camera:T.Camera,range:number,dt:number){
    const now=Date.now(),feed=this.feed;
    const key=feed.key;
    feed.update(p,now);
    if(key!==feed.key) {this.current=null;this.last=0;}
    if(now-this.last>500){
      this.last=now;
      const last=feed.series?.hours.at(-1)?.t??0;
      this.slider.max=String(Math.min(48,Math.max(0,Math.floor((last-now)/3600000))));
      this.slider.disabled=last<now;
      const lead=Number(this.slider.value);
      const at=now+lead*3600000;
      const sample=this.current=localWeatherAt(feed.series,at);
      const temp=localTemperatureAt(feed.series,at);
      const status=sample?sample.label+" · "+Math.round(temp!)+" °C":feed.pending || !feed.series && !this.slider.disabled?"Forecast…":"Weather";
      text("weather",(lead?"+"+lead+"h · ":"")+status);
      text("forecast-status",sample?status+" · "+sample.windSpeedMps.toFixed(1)+" m/s from "+Math.round(sample.windFromDeg)+"°":
        feed.pending?"Fetching local forecast…":"Forecast unavailable. Using simulated conditions.");
      text("forecast-date",sample?(lead?"Forecast +"+lead+" h":"Current forecast")+" · "+new Date(at).toISOString().slice(0,16).replace("T"," ")+" UTC":"");
      text("forecast-cell",coordinatesFor(p));
    }
    const w=this.current;
    const a=(w?.windFromDeg??270)*Math.PI/180;
    const speed=w?.windSpeedMps??2;
    const vx=-Math.sin(a)*speed,vz=Math.cos(a)*speed;
    this.driftX+=dt*vx;
    this.driftZ+=dt*vz;
    this.clouds.value.set(w?.cloudCover??.25,this.driftX*.001,this.driftZ*.001,w?.stormActivity??0);
    const rain=range<8000?Math.floor((w?.rainAmount??0)*1800):0;
    const snow=range<8000?Math.floor((w?.snowAmount??0)*1500):0;
    this.rain.visible=!!(rain+snow);
    if(!this.rain.visible)return;
    this.rain.position.copy(camera.position);
    this.phase+=dt*13;
    this.snowPhase+=dt*2.1;
    const loop=(a:number)=>a-80*Math.floor(a/80)-40;
    for(const wintry of [false,true]){
      const geometry=wintry?this.flakes:this.drops;
      const pos=geometry.getAttribute("position");
      const count=wintry?snow:rain;
      for(let i=0;i<count;i++){
        const k=wintry?i:i*2;
        const x=loop(i*19.359861+this.driftX);
        const y=loop(i*7.532739-(wintry?this.snowPhase:this.phase));
        const z=loop(i*43.237841+this.driftZ);
        pos.setXYZ(k,x,y,z);
        if(!wintry) pos.setXYZ(k+1,x+vx*.032,y-.42,z+vz*.032);
      }
      geometry.setDrawRange(0,wintry?count:count*2);
      pos.needsUpdate=true;
    }
  }
}
function coordinatesFor(p:Position){
  const cell=forecastCell(p);
  return "Forecast grid · "+cell.lat+"°, "+cell.lon+"°";
}

// Wind advects the density field in the same east/south frame as the fire.
export const cloudShader=`
  uniform vec4 weather;
  float hashSky(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float clouds(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hashSky(i),hashSky(i+vec2(1,0)),f.x),mix(hashSky(i+vec2(0,1)),hashSky(i+1.),f.x),f.y);
  }
  vec3 skyWeather(vec3 d,vec3 sky) {
    vec2 p=d.xz*1.7/max(.15,d.y)-weather.yz;
    float f=.55*clouds(p)+.26*clouds(p*2.1)+.13*clouds(p*4.3)+.06*clouds(p*8.9);
    float opacity=smoothstep(.68,.91,f+.61*weather.x);
    vec3 rgb=mix(vec3(.88,.91,.94),vec3(.21,.27,.36),clamp(.41*weather.x+.48*f+.28*weather.w,0.,1.));
    return mix(sky,rgb,opacity*smoothstep(.02,.21,d.y));
  }
`;
