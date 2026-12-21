// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { hash } from "./districts";
import type { BuildingLight } from "./night-buildings";
import type { Building } from "./buildings";
import { Neighbors } from "./facades";
import { buildingSurface, grain, materialFunctions, materialVaryings } from "./building-material";
import { streetGLSL, streetUniforms } from "./street-lamps";
import { roadSurface } from "./road-material";
import { pavingWeather } from "./weather-surface";
import { leafSurface } from "./botany";
import { roomUniforms, roomVertex } from "./room-lights";
import { roofUniforms } from "./roof-map";

export type Point = [number,number,number];
const colors = new Map<number,T.Color>();
function rgb(ink:number) {
  if (!colors.has(ink)) colors.set(ink, new T.Color(ink));
  return colors.get(ink)!;
}

// Metre-space facade coordinates. The fragment footprint fades out the
// mullions, then the panes, before either becomes smaller than a pixel.
export type RoofSurvey={
  uv:(x:number,z:number)=>{u:number;v:number};
  texture:T.IUniform<T.Texture|null>;
  anchor:T.IUniform<T.Vector3>;
};

export function masonry(survey?:RoofSurvey) {
  const mat = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,alphaToCoverage:true});
  mat.customProgramCacheKey=()=>survey?"survey":"palette";
  mat.onBeforeCompile = shader => {
    if(survey) {
      shader.uniforms.photoMap=survey.texture;
      shader.uniforms.photoAnchor=survey.anchor;
      shader.vertexShader=`
        attribute vec3 roofSample;
        uniform sampler2D photoMap;
        uniform vec3 photoAnchor;
        varying vec4 roofPaint;
        `+shader.vertexShader.replace("#include <color_vertex>",`
        #include <color_vertex>
        roofPaint=vec4(0.);
        if(roofSample.z>0. && photoAnchor.z>0.) {
          vec2 p=(roofSample.xy-photoAnchor.xy)*photoAnchor.z;
          float edge=min(min(p.x,p.y),min(1.-p.x,1.-p.y));
          float radius=roofSample.z*photoAnchor.z;
          if(edge>.001 && radius>.00034) {
            // Sample the same inscribed patch for every vertex on a building.
            // Reject unfilled tiles, tree cover, and deep shadows.
            vec2 d=vec2(min(radius,.0026),0.);
            vec4 sampleColor=(textureLod(photoMap,p,0.)*2.+textureLod(photoMap,p+d,0.)+
              textureLod(photoMap,p-d,0.)+textureLod(photoMap,p+d.yx,0.)+textureLod(photoMap,p-d.yx,0.))/6.;
            vec3 rgb=sampleColor.rgb;
            float value=dot(rgb,vec3(.25,.6,.15));
            float weight=smoothstep(.004,.105,edge)*smoothstep(.93,1.,sampleColor.a)*
              smoothstep(.012,.09,value)*smoothstep(.00034,.0015,radius)*
              (1.-smoothstep(.006,.056,rgb.g-max(rgb.r,rgb.b)));
            roofPaint=vec4(clamp(rgb*1.17,.035,.93),weight);
          }
        }`);
      shader.fragmentShader="varying vec4 roofPaint;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        if(roofPaint.a>0.) {
          // Orthophotos mostly see roofs. Let them steer the wall value
          // slightly while retaining each regional facade material.
          float chroma=max(max(roofPaint.r,roofPaint.g),roofPaint.b)-min(min(roofPaint.r,roofPaint.g),roofPaint.b);
          float amount=finish<-.5?mix(.29,.78,smoothstep(.025,.21,chroma)):.08;
          diffuseColor.rgb=mix(diffuseColor.rgb,roofPaint.rgb,amount*roofPaint.a);
        }`);
    }
    Object.assign(shader.uniforms,roofUniforms,roomUniforms,streetUniforms,{grain,pavingWeather});
    shader.vertexShader=materialVaryings+roomVertex+"attribute float rows;\n"+shader.vertexShader.replace("#include <uv_vertex>",`
      #include <uv_vertex>
      sitePosition=(modelMatrix*vec4(position,1.)).xyz;
      float code=fract(abs(rows))*16.;
      storeys=uv.x>=0. ? floor(abs(rows)) : rows;
      lampSeed=fract(code)*256.;
      if(rows>=0. && rows<1.)lampSeed=roomCode;
      floorSchedule=lightingSchedule(roomCode);
      roomType=mod(roomCode,4.);
      finish=rows<0. ? floor(code) : rows<1. ? -1.-rows*2. : 0.;
      faceUV=uv;`);
    shader.fragmentShader="uniform vec2 pavingWeather;\n"+streetGLSL+materialVaryings+materialFunctions+shader.fragmentShader.replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      ${roadSurface}
      ${buildingSurface}
      ${leafSurface}`);
  };
  return mat;
}

// One indexed mesh per tile, including detail. A shared material avoids
// allocating textures or shader programs for individual homes.
export interface Terrace {
  x:number; y:number; z:number; u:number; v:number; radius:number; seed:number;
}

export class Blocks {
  survey?:RoofSurvey|undefined;
  ground?:((x:number,z:number)=>number)|undefined;
  private samples:number[]=[];
  private sampleU=0;
  private sampleV=0;
  private roofSpan=0;
  private wallSpan=0;
  private lighting=0;
  private roofKey=0;
  private codes:number[]=[];
  paint(home:Pick<Building,"id"|"x"|"z"|"wallColor"|"roofColor">,radius:number,lighting=0) {
    this.lighting=lighting;
    // Roof vertices don't have rooms. Reuse the low six bits for finish
    // and roll offset, keeping the same key across all the roof triangles.
    this.roofKey=Math.floor(40*hash(home.id%65536,Math.floor(home.id/65536),94));
    this.wallSpan=this.roofSpan=0;
    if(!this.survey || radius<1.8)return;
    const {u,v}=this.survey.uv(home.x,home.z);
    this.sampleU=u;this.sampleV=v;
    const span=Math.abs(this.survey.uv(home.x+Math.min(8,radius*.53),home.z).u-u);
    if(home.roofColor===undefined)this.roofSpan=span;
    if(home.wallColor===undefined)this.wallSpan=span;
  }
  leaves=false;
  readonly terraces:Terrace[]=[];
  readonly lights:BuildingLight[]=[];
  private contacts?:Neighbors;
  set neighbors(footprints:readonly Building[]){ this.contacts=new Neighbors(footprints); }
  occupied(owner:number,x:number,z:number){ return this.contacts?.occupied(owner,x,z)??false; }
  private p:number[]=[];
  private c:number[]=[];
  private uv:number[]=[];
  private rows:number[]=[];
  private index:number[]=[];
  private vertex(p:Point,ink:number,u=-1,v=0,floors=1) {
    if (this.leaves) u=-2;
    const c=rgb(ink);
    if(this.survey) this.samples.push(this.sampleU,this.sampleV,
      floors===0 || floors===.5 ? this.roofSpan : u>=0 ? this.wallSpan : 0);
    this.p.push(...p);
    this.c.push(c.r,c.g,c.b);
    this.rows.push(floors);
    this.codes.push(floors===0 || floors===.5 ? this.roofKey : u>=0 && (floors<0 || floors>=1) ? this.lighting : 0);
    this.uv.push(u,v);
  }
  // UV x=-1.5 marks a lit crown. UV y runs from the foot to the tip,
  // positive for the louvres and negative for a solid spire.
  crown(a:Point,b:Point,c:Point,d:Point|undefined,ink:number,low=0,high=1) {
    const i=this.p.length/3;
    if(!d){low=-1-low;high=-1-high;}
    this.vertex(a,ink,-1.5,low);this.vertex(b,ink,-1.5,high);
    this.vertex(c,ink,-1.5,d?high:low);
    this.index.push(i,i+1,i+2);
    if(d) {this.vertex(d,ink,-1.5,low);this.index.push(i,i+2,i+3);}
  }
  // Share vertices inside one crown so computeVertexNormals rounds each
  // mass of foliage without smoothing across separate branches or trunks.
  foliage(points:Point[],inks:number[],triangles:number[]) {
    const start=this.p.length/3;
    for(let i=0;i<points.length;i++)this.vertex(points[i]!,inks[i]!,-2);
    for(const i of triangles)this.index.push(start+i);
  }
  triangle(a:Point,b:Point,c:Point,ink:number) {
    const i=this.p.length/3;
    this.vertex(a,ink);this.vertex(b,ink);this.vertex(c,ink);
    this.index.push(i,i+1,i+2);
  }
  // A framed pane covers the glass portion of a single room. Use the
  // unsplit glazing finish (7) with zero whole storeys to distinguish
  // individual panes from a wall with an implicit grid of windows.
  pane(a:Point,b:Point,c:Point,d:Point,ink:number,bay:number,floor:number,lamps:number) {
    const i=this.p.length/3,rows=-(7/16+lamps/4096);
    this.vertex(a,ink,bay+.06,floor+.06,rows);this.vertex(b,ink,bay+.06,floor+.94,rows);
    this.vertex(c,ink,bay+.94,floor+.94,rows);this.vertex(d,ink,bay+.94,floor+.06,rows);
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  // A roof shares its local grain direction across all triangles. Store
  // that direction in the UV slot and distinguish roofs by fractional rows.
  roof(a:Point,b:Point,c:Point,ink:number,u:number,v:number,pitched=false,d?:Point) {
    const i=this.p.length/3;
    const rows=pitched?.5:0;
    this.vertex(a,ink,u,v,rows);this.vertex(b,ink,u,v,rows);this.vertex(c,ink,u,v,rows);
    this.index.push(i,i+1,i+2);
    if(d) {
      this.vertex(d,ink,u,v,rows);
      this.index.push(i,i+2,i+3);
    }
  }
  quad(a:Point,b:Point,c:Point,d:Point,ink:number,bays=0,floors=0,baseFloor=0,finish=0,lamps=0) {
    const i=this.p.length/3;
    if (bays && floors) {
      // Pack floors, a four-bit finish and an eight-bit occupancy seed
      // in one float. Decode in the vertex shader before interpolation.
      const rows = (finish?-1:1)*(floors+finish/16+lamps/4096);
      this.vertex(a,ink,0,baseFloor,rows);this.vertex(b,ink,0,baseFloor+floors,rows);
      this.vertex(c,ink,bays,baseFloor+floors,rows);this.vertex(d,ink,bays,baseFloor,rows);
    } else {
      this.vertex(a,ink);this.vertex(b,ink);this.vertex(c,ink);this.vertex(d,ink);
    }
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  road(a:Point,b:Point,c:Point,d:Point,ink:number,left:number,right:number,alongA:number,alongB:number,style:number) {
    const i=this.p.length/3;
    this.vertex(a,ink,left,alongA,style);this.vertex(b,ink,right,alongA,style);
    this.vertex(c,ink,right,alongB,style);this.vertex(d,ink,left,alongB,style);
    this.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  // Horizontal vector (u,v) follows the facade. Positive depth points out.
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,u=1,v=0,windows=false) {
    const a=u*w/2,b=v*w/2,c=v*d/2,e=-u*d/2;
    const p:Point=[x-a+c,y,z-b+e],q:Point=[x+a+c,y,z+b+e];
    const r:Point=[x+a-c,y,z+b-e],s:Point=[x-a-c,y,z-b-e];
    const t=y+h, P:Point=[p[0],t,p[2]],Q:Point=[q[0],t,q[2]],R:Point=[r[0],t,r[2]],S:Point=[s[0],t,s[2]];
    const rows=windows?Math.max(1,Math.round(h/3.25)):0;
    this.quad(p,P,Q,q,color,Math.round(w/2.6),rows);
    this.quad(q,Q,R,r,color,Math.round(d/2.6),rows);
    this.quad(r,R,S,s,color,Math.round(w/2.6),rows);
    this.quad(s,S,P,p,color,Math.round(d/2.6),rows);
    this.quad(P,S,R,Q,color);
  }
  geometry() {
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(this.p,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(this.c,3));
    geo.setAttribute("uv",new T.Float32BufferAttribute(this.uv,2));
    geo.setAttribute("rows",new T.Float32BufferAttribute(this.rows,1));
    geo.setAttribute("roomCode",new T.Uint16BufferAttribute(this.codes,1));
    if(this.survey) geo.setAttribute("roofSample",new T.Float32BufferAttribute(this.samples,3));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    return geo;
  }
}

export function frame(b:Blocks,x:number,y:number,z:number,u:number,v:number) {
  const at=(a:number,h:number,d:number):Point=>[x+u*a+v*d,y+h,z+v*a-u*d];
  return {
    at,
    box(a:number,h:number,d:number,w:number,height:number,depth:number,ink:number,windows=false) {
      b.box(...at(a,h,d),w,height,depth,ink,u,v,windows);
    },
  };
}
