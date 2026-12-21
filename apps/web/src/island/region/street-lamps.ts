// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { hash } from "./districts";
import type { Blocks } from "./mesh";
import type { BuildingLights } from "./night-buildings";
import { point } from "./road-mesh";
import { pavement, sidewalk, type RoadPath } from "./road-surface";
import type { TerrainSource } from "./terrain";

// Follow the fitted curb, leaving clearance for crosswalks, trees and
// signposts. Fixture locations and lamp types are a streetscape estimate.
export function streetLamps(b:Blocks,path:RoadPath,terrain:TerrainSource,clear?:(x:number,z:number)=>boolean){
  const r=path.start.arm.road;
  if(!sidewalk(r) || r.surface==="unpaved" || r.width<=4.2 || !r.name)return;
  const first=path.start.trim+6,last=path.length-path.end.trim-5;
  if(last-first<7)return;
  const major=r.kind==="arterial";
  const n=Math.max(1,Math.round((last-first+8)/(major?27:31)));
  const start=hash(r.x1,r.z1,157)<.5?1:-1;
  const block=hash(Math.floor(r.x1/140),Math.floor(r.z1/140),814);
  const tone=block<(major?.29:.54)?4:5;
  const iron=major?0x565e62:0x394343;
  for(let i=0;i<n;i++){
    const s=first+(i+.43)*(last-first)/n, f=path.at(s);
    let side=i%2?start:-start;
    // Street tree slots are 17 metres apart. Use the opposite curb
    // when the light would pass through a crown.
    const firstTree=12+hash(r.x1,r.z1)*6;
    const closest=firstTree+17*Math.round((s-firstTree)/17);
    if(Math.abs(s-closest)<4 && closest>=firstTree && closest<path.length-9)
      side=hash(r.x1+closest,r.z1)<.5?-1:1;
    const offset=side*(f.w+Math.min(.47,pavement(f.w)*.49));
    const [x,y,z]=point(r,terrain,f,offset,.15);
    if(!Number.isFinite(x+y+z) || (clear && !clear(x,z)) || terrain.height(x,z)<=.35)continue;
    const h=major?8.25:6.12,length=major?2.28:1.48;
    const armX=f.v*side,armZ=-f.u*side;
    b.box(x,y-.35,z,.16,h+.41,.16,iron);
    b.box(x,y-.25,z,.33,.78,.33,iron);
    b.box(x+armX*length/2,y+h-.12,z+armZ*length/2,length,.14,.13,iron,armX,armZ);
    const a=x+armX*length,c=z+armZ*length;
    b.box(a,y+h-.18,c,.87,.22,.43,iron,armX,armZ);
    b.box(a,y+h-.25,c,.69,.08,.31,0xffedd0,armX,armZ);
    // Expose the diffuser past the end of the shade, including from above.
    b.box(a+armX*.42,y+h-.22,c+armZ*.42,.1,.12,.32,0xffedd0,armX,armZ);
    b.lights.push([a+armX*.5,y+h-.15,c+armZ*.5,tone]);
  }
}

// A 64 KiB lookup stores the nearest fitting per eight-metre square.
// Horizontal offsets are in eighths of a metre. Two channels store
// elevation and lamp type. The shader computes distance per fragment,
// so illumination follows the road surface on hills and at corners.
const dim=128,step=8,span=dim*step;
const bytes=new Uint8Array(dim*dim*4);
const lightMap=new T.DataTexture(bytes,dim,dim);
const projection=new T.Vector3();
export const streetUniforms={streetMap:{value:lightMap},streetGrid:{value:projection}};
const distances=new Float32Array(dim*dim);
let owner:BuildingLights|undefined,version=-1;

export function updateStreetLamps(lights:BuildingLights,x:number,z:number,night:number,range:number){
  if(night<.005 || range>1500){projection.z=0;return;}
  const west=Math.floor(x/64)*64-span/2,north=Math.floor(z/64)*64-span/2;
  projection.z=1/span;
  if(owner===lights && lights.revision===version && projection.x===west && projection.y===north)return;
  owner=lights;version=lights.revision;
  projection.set(west,north,1/span);
  distances.fill(Infinity);
  bytes.fill(0);
  for(const list of lights.streetTiles)for(const [a,y,b,tone] of list){
    if(tone!==4 && tone!==5)continue;
    const i=Math.floor((a-west)/step),j=Math.floor((b-north)/step);
    if(i< -2 || j< -2 || i>dim+1 || j>dim+1)continue;
    const h=Math.round(y*4);
    if(h<1 || h>32767)continue;
    for(let u=Math.max(0,i-2);u<=Math.min(dim-1,i+2);u++)
      for(let v=Math.max(0,j-2);v<=Math.min(dim-1,j+2);v++){
        const dx=a-west-(u+.5)*step,dz=b-north-(v+.5)*step;
        const dist=dx*dx+dz*dz,k=v*dim+u;
        if(dist>=distances[k]! || dist>225)continue;
        distances[k]=dist;
        bytes[4*k]=128+Math.round(dx*8);bytes[4*k+1]=128+Math.round(dz*8);
        bytes[4*k+2]=h>>8 | (tone===4?128:0);bytes[4*k+3]=h&255;
      }
  }
  lightMap.needsUpdate=true;
}

export const streetGLSL=`
  uniform sampler2D streetMap;
  uniform vec3 streetGrid;
  vec3 streetPool(vec2 cell,vec2 grid,float y){
    vec4 bytes=floor(texture2D(streetMap,(cell+.5)/128.)*255.+.5);
    float lamp=(mod(bytes.z,128.)*256.+bytes.w)*.25;
    if(lamp<=y)return vec3(0.);
    vec2 delta=(bytes.xy-128.)*.125-(grid-cell)*8.;
    float d=length(delta);
    float reach=1.-smoothstep(1.,11.5,d);
    float slope=smoothstep(1.,4.,lamp-y)*(1.-smoothstep(9.,14.,lamp-y));
    vec3 tint=bytes.z>127.?vec3(1.,.48,.18):vec3(1.,.83,.61);
    return tint*reach*reach*slope;
  }
  vec3 poolOfLight(vec3 pos){
    vec2 uv=(pos.xz-streetGrid.xy)*streetGrid.z;
    float edge=.5-max(abs(uv.x-.5),abs(uv.y-.5));
    if(edge<=0.)return vec3(0.);
    // Blend illumination instead of lamp coordinates. Interpolating the
    // encoded positions would invent a third lamp between two fixtures.
    vec2 grid=clamp(uv*128.-.5,vec2(0.),vec2(127.));
    vec2 cell=floor(grid),f=smoothstep(vec2(.12),vec2(.88),fract(grid));
    vec3 a=mix(streetPool(cell,grid,pos.y),streetPool(cell+vec2(1,0),grid,pos.y),f.x);
    vec3 b=mix(streetPool(cell+vec2(0,1),grid,pos.y),streetPool(cell+vec2(1),grid,pos.y),f.x);
    return mix(a,b,f.y)*smoothstep(0.,.12,edge);
  }
`;
