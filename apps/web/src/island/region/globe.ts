// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import type { Relief } from "./relief";
import { type Position, wrap } from "./places";
import { sunAt } from "./daylight";
import { imageTile } from "./imagery";
import { ecology } from "./vernacular";

const radians=Math.PI/180;
const clamp=(v:number)=>Math.max(-90,Math.min(90,v));
// The picking ray uses the same orthographic inverse as the surface shader.
export function pick(center:Position,x:number,y:number):Position|undefined {
  if(!(x*x+y*y<=1)) return;
  const c=Math.cos(center.lat*radians),s=Math.sin(center.lat*radians);
  const z=Math.sqrt(Math.max(0,1-x*x-y*y));
  return {lat:Math.asin(Math.max(-1,Math.min(1,c*y+s*z)))/radians,
    lon:wrap(center.lon+Math.atan2(x,c*z-s*y)/radians)};
}
const palette={
  tropical:[59,130,95],arid:[212,164,105],boreal:[86,128,108],polar:[220,232,239],temperate:[124,163,99],
} as const;
async function surface(relief:Relief){
  const w=3072,h=w/2;
  const pixels=new Uint8ClampedArray(4*w*h);
  for(let y=0;y<h;y++){
    const lat=(y+.5)*180/h-90;
    let west=relief.coarse(180-180/w,lat);
    for(let x=0;x<w;x++){
      const lon=(x+.5)*360/w-180;
      const i=(x+w*y)*4;
      const height=relief.coarse(lon,lat);
      const dy=height-(y?pixels[i-4*w+3]!*32:0);
      const shade=Math.max(.55,Math.min(1.45,1+(height-west-dy*.58)*.00115));
      west=height;
      const above=Math.min(1,Math.max(0,(height-700)/2200));
      const ice=Math.min(1,Math.max(0,(height+Math.abs(lat)*43-4700)/940));
      if(height>0){
        const p=palette[ecology(lon,lat)];
        pixels[i]=((p[0]*(1-above)+182*above)*(1-ice)+228*ice)*shade;
        pixels[i+1]=((p[1]*(1-above)+143*above)*(1-ice)+237*ice)*shade;
        pixels[i+2]=((p[2]*(1-above)+106*above)*(1-ice)+246*ice)*shade;
        pixels[i+3]=Math.max(1,height/32);
      }else{
        const f=Math.cos(lat*radians);
        pixels[i]=9+9*f;pixels[i+1]=39+41*f;pixels[i+2]=73+43*f;
      }
    }
    if(y%128===127) await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  const tex=new T.DataTexture(new Uint8Array(pixels.buffer),w,h);
  tex.wrapS=T.RepeatWrapping;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

// GIBS geographic 500m matrix. At level 2 five 512px tiles span 360°.
// The bottom half of the last row is padding south of the pole.
const gibs="https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/";
class PlanetMaps {
  readonly daylight={value:null as T.CanvasTexture|null};
  readonly lights={value:null as T.CanvasTexture|null};
  private request?:AbortController|undefined;
  private finished=false;

  stop(){
    this.request?.abort();
    this.request=undefined;
  }
  start(){
    if(this.finished || this.request)return;
    const request=this.request=new AbortController();
    const queue:(()=>Promise<void>)[]=[];
    const layers=[this.daylight,this.lights].map((layer,i)=>{
      const level=2;
      const canvas=document.createElement("canvas");
      canvas.width=level*1280;
      canvas.height=level*640;
      const ctx=canvas.getContext("2d")!;
      const layerPath=i?"VIIRS_Night_Lights/default/2016-01-01":"BlueMarble_ShadedRelief_Bathymetry/default";
      const prefix=gibs+layerPath+"/500m/"+level+"/";
      let loaded=0;
      for(let y=0;y<canvas.height/512;y++)for(let x=0;x<canvas.width/512;x++){
        queue.push(async()=>{
          const tile=await imageTile(prefix+y+"/"+x+(i?".png":".jpeg"),request.signal,512);
          ctx.drawImage(tile,x*512,y*512);
          tile.close();
          loaded++;
        });
      }
      return ()=>{
        if(!loaded)return;
        const texture=layer.value=new T.CanvasTexture(canvas);
        texture.wrapS=T.RepeatWrapping;
      };
    });
    const worker=async()=>{
      while(!request.signal.aborted && queue.length){
        try{await queue.shift()!();}catch{/* Transparent tiles reveal relief. */}
      }
    };
    const timer=setTimeout(()=>request.abort(),12000);
    void Promise.all([worker(),worker(),worker()]).then(()=>{
      clearTimeout(timer);
      if(this.request!==request)return;
      for(const publish of layers)publish();
      this.finished=true;
      this.request=undefined;
    });
  }
}
export class Globe {
  center:Position={lon:-99,lat:20};
  private magnification=1;
  private radius=1;
  readonly scene=new T.Scene();
  readonly camera=new T.OrthographicCamera(-1,1,1,-1,0,2);
  private frame=new T.Vector4();
  private angles=new T.Vector2();
  private aim:Position|undefined;
  private held=new Map<number,{x:number;y:number;tap:boolean}>();
  private maps=new PlanetMaps();
  private solar=new T.Vector3();
  private live=false;
  get sourced(){return !!(this.maps.daylight.value || this.maps.lights.value);}
  suspend(){this.maps.stop();}
  get active(){return this.live;}
  set active(on:boolean){
    this.live=on;
    this.held.clear();
    this.aim=undefined;
    if(on) this.magnification=1;
    else this.suspend();
  }
  get focus(){return this.aim??this.center;}
  zoom(factor:number){
    this.magnification=Math.max(.75,Math.min(5,this.magnification*factor));
  }
  constructor(private canvas:HTMLCanvasElement,private visit:(p:Position)=>void){
    canvas.addEventListener("pointerdown",e=>{
      if(!this.live || this.held.size>=2) return;
      canvas.setPointerCapture(e.pointerId);
      this.held.set(e.pointerId,{x:e.clientX,y:e.clientY,tap:this.held.size===0});
      if(this.held.size>1) for(const h of this.held.values()) h.tap=false;
    });
    canvas.addEventListener("pointermove",e=>{
      if(!this.live)return;
      const x=e.clientX,y=e.clientY,point=this.held.get(e.pointerId);
      this.aim=pick(this.center,(x-innerWidth/2)/this.radius,(innerHeight/2-y)/this.radius);
      if(!point)return;
      const dx=x-point.x,dy=y-point.y;
      if(point.tap && Math.hypot(dx,dy)<4)return;
      point.tap=false;
      if(this.held.size===2){
        const other=[...this.held.values()].find(q=>q!==point)!;
        const span=Math.hypot(other.x-point.x,other.y-point.y);
        if(span>8)this.zoom(Math.hypot(other.x-x,other.y-y)/span);
      }else{
        this.center={lon:wrap(this.center.lon-dx*62/this.radius),lat:clamp(this.center.lat+dy*62/this.radius)};
      }
      point.x=x;point.y=y;
      this.aim=undefined;
    });
    canvas.addEventListener("pointerup",e=>{
      const h=this.held.get(e.pointerId);
      this.held.delete(e.pointerId);
      if(!h?.tap)return;
      const p=pick(this.center,(e.clientX-innerWidth/2)/this.radius,(innerHeight/2-e.clientY)/this.radius);
      if(p)this.visit(p);
    });
    for(const type of ["pointercancel","lostpointercapture"] as const)canvas.addEventListener(type,e=>this.held.delete(e.pointerId));
    canvas.addEventListener("pointerleave",()=>{this.aim=undefined;});
    canvas.addEventListener("wheel",e=>{
      if(!this.live)return;
      e.preventDefault();
      this.zoom(Math.exp(-Math.max(-.4,Math.min(.4,e.deltaY*.002))));
    },{passive:false});
    canvas.addEventListener("keydown",e=>{
      if(!this.live)return;
      this.aim=undefined;
      const step=8/this.magnification;
      if(e.key==="ArrowLeft")this.center.lon=wrap(this.center.lon-step);
      else if(e.key==="ArrowRight")this.center.lon=wrap(this.center.lon+step);
      else if(e.key==="ArrowUp")this.center.lat=clamp(this.center.lat+step);
      else if(e.key==="ArrowDown")this.center.lat=clamp(this.center.lat-step);
      else if(e.key==="Enter")this.visit(this.center);
      else return;
      e.preventDefault();
    });
  }
  async prepare(relief:Relief){
    const map=await surface(relief);
    const material=new T.ShaderMaterial({
      uniforms:{atlas:{value:map},dayMap:this.maps.daylight,nightMap:this.maps.lights,solar:{value:this.solar},frame:{value:this.frame},angles:{value:this.angles}},
      vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D atlas,dayMap,nightMap;
      uniform vec3 solar;
      uniform vec4 frame;
      uniform vec2 angles;
      float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){
        vec2 p=(vUv-.5)*frame.xy/frame.z;
        float r=length(p);
        vec2 star=vUv*frame.xy/21.;
        float sparkle=smoothstep(.94,1.,hash(floor(star)))*exp(-460.*dot(fract(star)-.5,fract(star)-.5));
        vec3 col=vec3(.017,.04,.077)+vec3(.53,.73,.92)*sparkle;
        col+=vec3(.07,.32,.5)*exp(-max(0.,r-1.)*16.);
        if(r<=1.){
          float z=sqrt(max(0.,1.-r*r));
          float c=cos(angles.y),s=sin(angles.y);
          vec2 ll=vec2(atan(p.x,c*z-s*p.y)+angles.x,asin(clamp(c*p.y+s*z,-1.,1.)));
          vec2 uv=ll/vec2(6.2831853,3.14159265)+.5;
          vec4 t=textureLod(atlas,uv,frame.w);
          vec3 n=vec3(p,z), L=vec3(solar.x,-solar.z,solar.y);
          float h=dot(n,L);
          vec4 day=textureLod(dayMap,uv,frame.w);
          vec3 land=mix(t.rgb,day.rgb,day.a);
          float lit=smoothstep(-.14,.16,h);
          float twilight=1.-smoothstep(.0,.24,abs(h));
          vec3 surface=land*(vec3(.14,.22,.36)+lit*(.38+.57*sqrt(max(0.,h))));
          float lamp=textureLod(nightMap,uv,frame.w+.16).r;
          surface+=vec3(1.,.68,.35)*(1.-lit)*sqrt(lamp)*1.4;
          surface+=vec3(.28,.096,.025)*twilight*land;
          if(t.a<.002){
            float coast=textureLod(atlas,uv,frame.w+2.8).a;
            surface+=vec3(.01,.13,.135)*lit*smoothstep(.0004,.011,coast);
            surface+=vec3(.51,.43,.32)*lit*pow(max(0.,dot(reflect(-L,n),vec3(0.,0.,1.))),65.);
          }
          surface+=vec3(.19,.5,.82)*pow(1.-z,2.6)*(.45+.69*lit);
          surface+=vec3(.65,.32,.12)*twilight*pow(1.-z,3.);
          col=mix(col,surface,smoothstep(0.,1.5,(1.-r)*frame.z));
        }
        gl_FragColor=sRGBTransferEOTF(vec4(max(col,0.),1.));
        #include <colorspace_fragment>
      }`,
    });
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  }
  draw(renderer:T.WebGLRenderer){
    this.maps.start();
    sunAt(this.center,Date.now(),this.solar);
    this.radius=Math.min(innerWidth*.45,innerHeight*.388)*this.magnification;
    this.frame.set(innerWidth,innerHeight,this.radius,Math.max(0,Math.log2(380/this.radius)));
    this.angles.set(this.center.lon*radians,this.center.lat*radians);
    renderer.render(this.scene,this.camera);
  }
}
