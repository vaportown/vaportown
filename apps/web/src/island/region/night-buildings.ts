// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import type { Building } from "./buildings";
import { hash } from "./districts";
import type { Blocks, Point } from "./mesh";

// Codes 0..3 select a string bulb and 4..5 select the street lamps.
// Negative codes hold the red markers' phase, shared by each structure.
export type BuildingLight=[number,number,number,number];

export function beacon(b:Blocks,p:Point,id:number) {
  b.lights.push([p[0],p[1]+.22,p[2],-1-hash(id%65536,Math.floor(id/65536),436)]);
}

// Use actual roof edges, including setbacks. The footprint's centre can
// land in a courtyard. These decorative lights are not a survey of fixtures.
export function roofBeacons(b:Blocks,home:Building,base:number){
  let roof=home,top=home.height;
  if(home.parts?.length){
    top=-Infinity;
    for(const part of home.parts){
      if(part.base+part.height>top){roof=part;top=part.base+part.height;}
    }
  }else if(home.roofShape && home.roofShape!=="flat")return;
  if(top<77 || (top<123 && hash(home.id,0,402)>.26))return;
  const p=roof.outline;
  let first=0,second=0,span=0;
  // Start at the extreme west vertex, then place a second marker across
  // the roof only when there is enough room to separate them.
  for(let i=2;i<p.length;i+=2)if(p[i]!<p[first]!)first=i;
  const x=p[first]!,z=p[first+1]!;
  beacon(b,[x,base+top,z],home.id);
  if(top<123)return;
  for(let i=0;i<p.length;i+=2){
    const d=(p[i]!-x)**2+(p[i+1]!-z)**2;
    if(d>span){second=i;span=d;}
  }
  if(span>14**2)beacon(b,[p[second]!,base+top,p[second+1]!],home.id);
}

// A shallow drape follows the outside of the railing. Generated only
// alongside a physical balcony, in the same rotated coordinate frame.
export function balcony(b:Blocks,id:number,unit:number,at:(a:number,h:number,d:number)=>Point,
  center:number,height:number,depth:number,width:number){
  const k=hash(id%65536,Math.floor(id/65536),900+unit);
  if(k>.072 || width<1.5 || b.lights.length>480)return;
  const count=Math.min(21,Math.ceil(width/.41)),choice=Math.floor(k/.012);
  for(let i=0;i<=count;i++){
    const t=i/count;
    const [x,y,z]=at(center+(t-.5)*(width-.17),height-.12*Math.sin(t*Math.PI),depth);
    const shade=choice<3?choice:choice===3?i%3:choice===4?3:i%2===0?3:1;
    b.lights.push([x,y,z,shade]);
  }
}

// Repack only after a tile arrives or leaves. All active blocks share
// one bounded draw, one clock, and the opaque scene's logarithmic depth.
const capacity=32768;
export class BuildingLights extends T.Points<T.BufferGeometry,T.ShaderMaterial>{
  private readonly records=new Map<number|"landmarks",readonly BuildingLight[]>();
  private readonly buffer=new T.InterleavedBuffer(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  private dirty=false;
  revision=0;
  get streetTiles(){return this.records.values();}
  private readonly dusk={value:0};
  private readonly phase={value:0};
  constructor(){
    super(new T.BufferGeometry(),new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      vertexShader:`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float dusk,phase;
        attribute float fixture;
        varying vec4 lamp;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          float d=length(p.xyz);
          bool marker=fixture<0.;
          vec3 rgb=marker?vec3(1.,.011,.003):fixture<.5?vec3(.015,1.,.23):
            fixture<1.5?vec3(.022,.29,1.):fixture<2.5?vec3(1.,.019,.052):
            fixture<3.5?vec3(1.,.52,.15):fixture<4.5?vec3(1.,.39,.072):vec3(1.,.77,.47);
          float light=marker?(.58+.32*smoothstep(.14,1.,cos(phase+fixture*6.283185)))*
            (1.-smoothstep(1320.,3150.,d)):.82*(1.-smoothstep(66.,193.,d));
          bool street=fixture>3.5;
          if(street)light=.97*(1.-smoothstep(240.,580.,d));
          lamp=vec4(rgb,dusk*light*smoothstep(.7,3.,d));
          gl_PointSize=marker?mix(14.,6.,smoothstep(5.,1550.,d)):
            street?clamp(4.+512./max(1.,d),5.,26.):clamp(2.4+188./max(1.,d),3.,18.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader:`
        #include <logdepthbuf_pars_fragment>
        varying vec4 lamp;
        void main(){
          #include <logdepthbuf_fragment>
          vec2 q=gl_PointCoord*2.-1.;
          float d2=dot(q,q);
          float bulb=1.-smoothstep(.007,.095,d2);
          float halo=max(0.,1.-d2);
          gl_FragColor=vec4(lamp.rgb,lamp.a*(.74*bulb+.26*halo*halo*halo));
          #include <colorspace_fragment>
        }`,
    }));
    this.material.uniforms={dusk:this.dusk,phase:this.phase};
    this.geometry.setAttribute("position",new T.InterleavedBufferAttribute(this.buffer,3,0));
    this.geometry.setAttribute("fixture",new T.InterleavedBufferAttribute(this.buffer,1,3));
    this.geometry.setDrawRange(0,0);
    this.frustumCulled=false;
    this.visible=false;
  }
  setTile(key:number|"landmarks",lights?:readonly BuildingLight[]) {
    if(lights?.length)this.records.set(key,lights);
    else if(!this.records.delete(key))return;
    this.dirty=true;
    this.revision++;
  }
  update(night:number,elapsed:number){
    this.visible=false;
    if(!(night>.001) || !Number.isFinite(night+elapsed))return;
    if(this.dirty){
      let count=0;
      // If a dense tile exhausts the pool, keep markers and functional
      // street lamps ahead of decorative balcony bulbs.
      pack:for(const decorative of [false,true])for(const tile of this.records.values()){
        for(const light of tile){
          if(count===capacity)break pack;
          if(decorative===(light[3]>=0 && light[3]<4))this.buffer.array.set(light,count++*4);
        }
      }
      this.buffer.clearUpdateRanges();
      if(count)this.buffer.addUpdateRange(0,count*4);
      this.buffer.needsUpdate=true;
      this.geometry.setDrawRange(0,count);
      this.dirty=false;
    }
    this.dusk.value=T.MathUtils.smoothstep(night,.09,.91);
    this.phase.value=(elapsed%3)*Math.PI*2/3;
    this.visible=this.dusk.value>0 && this.geometry.drawRange.count>0;
  }
}
