// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { localTemperatureAt, localWeatherAt, parseLocalWeather, snapToWeatherGrid,
  type LocalWeatherPayload, type LocalWeatherInput } from "@vaportown/seascape/local-weather";
import type { Position } from "./places";
import { nextDaylight, sunAt } from "./daylight";
import { pavingAt, pavingWeather, waterWeather, weatherForScene } from "./weather-surface";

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

// Repeat a fixed field around the eye. Collecting drops in camera-local
// coordinates keeps precision during long flights without moving the
// rain with the camera. The wrap points stay at the edge of the field.
export function particleOffset(world:number,eye:number){
  const d=world-eye;
  return d-80*Math.floor((d+40)/80);
}
function seeds(){
  const points=new Float32Array(3300*3);
  let seed=419;
  for(let i=0;i<points.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    points[i]=80*seed/4294967296;
  }
  return points;
}

// A flake always covers at most six framebuffer pixels. Fade at the
// near plane and the 40 m wrap boundary before either can clip a flake.
function snowMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying float opacity;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*view;
        float distanceM=length(position);
        float scale=fract(float(gl_VertexID)*.618034);
        gl_PointSize=2.+(2.5+1.5*scale)*(1.-smoothstep(3.,34.,distanceM));
        float clipFade=smoothstep(0.,.55,1.+gl_Position.z/max(.01,gl_Position.w));
        opacity=(.52+.28*scale)*clipFade*smoothstep(1.5,7.,-view.z)*(1.-smoothstep(32.,40.,distanceM));
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying float opacity;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p=2.*gl_PointCoord-1.;
        float flake=1.-smoothstep(.02,1.,dot(p,p));
        gl_FragColor=vec4(.85,.93,1.,opacity*flake);
        #include <colorspace_fragment>
      }`,
  });
}

// Keep the weather clock tied to UTC even as game time accelerates.
// The slider selects an hourly lead time within the same local forecast.
export class Weather {
  readonly feed=new Forecast();
  readonly rain=new T.Group();
  readonly clouds={value:new T.Vector4()};
  readonly veil={value:new T.Vector3()};
  private readonly field=seeds();
  private readonly slider=node("forecast-hour") as HTMLInputElement;
  private readonly drops=new T.BufferGeometry();
  private readonly flakes=new T.BufferGeometry();
  private last=0;
  time=Date.now();
  private noon=0;
  private readonly daylight=node("daylight");
  private driftX=0;
  private driftZ=0;
  private phase=0;
  private snowPhase=0;
  current:LocalWeatherInput|null=null;
  constructor(){
    const dialog=node("weather-menu") as HTMLDialogElement;
    node("weather").onclick=()=>dialog.showModal();
    node("weather-close").onclick=()=>dialog.close();
    this.daylight.onclick=()=>{
      this.slider.value=this.slider.value==="0"?String(this.noon):"0";
      this.last=0;
    };
    node("weather-current").onclick=()=>{this.slider.value="0";this.last=0;};
    this.slider.oninput=()=>{this.last=0;};
    this.drops.setAttribute("position",new T.BufferAttribute(new Float32Array(3*2*1800),3).setUsage(T.DynamicDrawUsage));
    this.flakes.setAttribute("position",new T.BufferAttribute(new Float32Array(3*1500),3).setUsage(T.DynamicDrawUsage));
    const rain=new T.LineSegments(this.drops,new T.LineBasicMaterial({color:0xc7e2fa,transparent:true,opacity:.52,depthWrite:false}));
    const snow=new T.Points(this.flakes,snowMaterial());
    rain.frustumCulled=snow.frustumCulled=false;
    this.rain.add(rain,snow);
  }
  update(p:Position,camera:T.Camera,range:number,dt:number){
    const now=Date.now(),feed=this.feed;
    const key=feed.key;
    feed.update(p,now);
    if(key!==feed.key) {this.current=null;this.slider.value="0";this.last=0;}
    if(now-this.last>500){
      this.last=now;
      const last=feed.series?.hours.at(-1)?.t??0;
      this.slider.max=String(Math.min(48,Math.max(0,Math.floor((last-now)/3600000))));
      this.slider.disabled=last<now;
      const lead=Number(this.slider.value);
      const at=this.time=now+lead*3600000;
      this.noon=!lead && sunAt(p,now).y<.08?nextDaylight(p,now,Number(this.slider.max)):0;
      this.daylight.hidden=!lead && !this.noon;
      text("daylight",lead?"Live":"Daylight");
      const sample=localWeatherAt(feed.series,at);
      this.current=weatherForScene(sample);
      pavingAt(feed.series,at,sample?.weight??0,pavingWeather.value);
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
    const cover=w?.cloudCover??.2;
    this.clouds.value.set(cover,this.driftX*.001,this.driftZ*.001,w?.stormActivity??0);
    this.veil.value.set(w?.fogAmount??0,w?.rainAmount??0,w?.snowAmount??0);
    // Integrated wind offsets prevent wave phases from jumping when a
    // new forecast lands or the direction changes across a cell boundary.
    waterWeather.value.set(this.driftX,this.driftZ,speed,Math.min(1,cover+.64*this.veil.value.x));
    const rain=range<8000?Math.floor((w?.rainAmount??0)*1800):0;
    const snow=range<8000?Math.floor((w?.snowAmount??0)*1500):0;
    this.rain.visible=!!(rain+snow);
    if(!this.rain.visible)return;
    this.rain.position.copy(camera.position);
    this.phase+=dt*13;
    this.snowPhase+=dt*2.1;
    const eye=camera.position;
    for(const wintry of [false,true]){
      const geometry=wintry?this.flakes:this.drops;
      const pos=geometry.getAttribute("position");
      const count=wintry?snow:rain;
      for(let i=0;i<count;i++){
        const k=wintry?i:i*2;
        const j=(i+(wintry?1800:0))*3;
        const flutter=wintry?.27*Math.sin(this.snowPhase+i):0;
        const x=particleOffset(this.field[j]!+this.driftX+flutter,eye.x);
        const y=particleOffset(this.field[j+1]!-(wintry?this.snowPhase:this.phase),eye.y);
        const z=particleOffset(this.field[j+2]!+this.driftZ-flutter*.64,eye.z);
        pos.setXYZ(k,x,y,z);
        if(!wintry) pos.setXYZ(k+1,x+vx*.032,y-.42,z+vz*.032);
      }
      geometry.setDrawRange(0,wintry?count:count*2);
      if(count){
        const attr=pos as T.BufferAttribute;
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,geometry.drawRange.count*3);
        attr.needsUpdate=true;
      }
    }
  }
}
function coordinatesFor(p:Position){
  const cell=forecastCell(p);
  return "Forecast grid · "+cell.lat+"°, "+cell.lon+"°";
}

// Wind advects the density field in the same east/south frame as precipitation.
export const cloudShader=`
  uniform vec4 weather;
  uniform vec3 veil,skyHorizon;
  float hashSky(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float clouds(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hashSky(i),hashSky(i+vec2(1,0)),f.x),mix(hashSky(i+vec2(0,1)),hashSky(i+1.),f.x),f.y);
  }
  uniform vec3 solar;
  vec3 skyWeather(vec3 d) {
    float day=smoothstep(-.16,.12,solar.y);
    float glow=1.-smoothstep(.0,.24,abs(solar.y-.018));
    float mu=max(0.,dot(d,solar));
    float air=smoothstep(-.07,.60,d.y);
    vec3 night=mix(vec3(.015,.031,.070),vec3(.0015,.004,.014),air);
    vec3 base=mix(vec3(.523,.675,.79),vec3(.076,.252,.55),sqrt(air));
    vec3 sky=mix(night,base,day);
    sky+=glow*vec3(.77,.26,.056)*(1.-air)*(.18+1.6*pow(mu,6.));
    sky+=vec3(1.,.75,.46)*smoothstep(-.01,.025,solar.y)*(.41*pow(mu,42.)+3.*smoothstep(.99994,.99999,mu));
    // Two wind-driven scales give broken, softly lit edges in fair
    // weather and a lower contrast sheet under heavy precipitation.
    vec2 p=d.xz*1.5/max(.08,d.y)+cameraPosition.xz*.0008;
    vec2 flow=p-.8*weather.yz;
    float f=.78*clouds(flow)+.22*clouds(3.75*p-weather.yz*2.6);
    float opacity=smoothstep(.89,1.08,f+.95*weather.x)*smoothstep(.005,.19,d.y);
    float rim=1.-smoothstep(.95,1.16,f+.95*weather.x);
    float shade=clamp(.38*weather.x+.35*f+.37*weather.w+.13*veil.y,0.,1.);
    vec3 rgb=mix(vec3(.94,.965,1.),vec3(.215,.25,.315),shade);
    rgb+=vec3(.31,.25,.18)*rim*pow(mu,4.)*(1.-weather.x);
    rgb=mix(vec3(.018,.03,.057)*(.65+.5*f),rgb,day);
    rgb+=glow*vec3(.82,.26,.095)*(.12+.76*pow(mu,5.));
    vec3 view=mix(sky,rgb,opacity);
    float mist=clamp(veil.x+.21*veil.y+.29*veil.z,0.,1.);
    float clearView=smoothstep(-.015,.15+.24*mist,d.y)*(1.-mist*(.84-.36*air));
    return mix(skyHorizon,view,clearView);
  }
`;
