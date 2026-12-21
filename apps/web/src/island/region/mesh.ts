// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import { buildingSurface, grain, materialFunctions, materialVaryings } from "./building-material";
import { roadSurface } from "./road-material";
import { leafSurface } from "./botany";
import { roofUniforms } from "./roof-map";

export type Point = [number,number,number];
const colors = new Map<number,T.Color>();
function rgb(ink:number) {
  if (!colors.has(ink)) colors.set(ink, new T.Color(ink));
  return colors.get(ink)!;
}

// Metre-space facade coordinates. The fragment footprint fades out the
// mullions, then the panes, before either becomes smaller than a pixel.
export function masonry() {
  const mat = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,roofUniforms,{grain});
    shader.vertexShader=materialVaryings+"attribute float rows;\n"+shader.vertexShader.replace("#include <uv_vertex>",`
      #include <uv_vertex>
      sitePosition=(modelMatrix*vec4(position,1.)).xyz;
      float code=fract(abs(rows))*16.;
      storeys=uv.x>=0. ? floor(abs(rows)) : rows;
      lampSeed=fract(code)*256.;
      finish=rows<0. ? floor(code) : rows<1. ? -1.-rows*2. : 0.;
      faceUV=uv;`);
    shader.fragmentShader=materialVaryings+materialFunctions+shader.fragmentShader.replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      ${roadSurface}
      ${buildingSurface}
      ${leafSurface}`);
  };
  return mat;
}

// One indexed mesh per tile, including detail. A shared material avoids
// allocating textures or shader programs for individual homes.
export class Blocks {
  leaves=false;
  private p:number[]=[];
  private c:number[]=[];
  private uv:number[]=[];
  private rows:number[]=[];
  private index:number[]=[];
  private vertex(p:Point,ink:number,u=-1,v=0,floors=1) {
    if (this.leaves) u=-2;
    const c=rgb(ink);
    this.p.push(...p);
    this.c.push(c.r,c.g,c.b);
    this.rows.push(floors);
    this.uv.push(u,v);
  }
  triangle(a:Point,b:Point,c:Point,ink:number) {
    const i=this.p.length/3;
    this.vertex(a,ink);this.vertex(b,ink);this.vertex(c,ink);
    this.index.push(i,i+1,i+2);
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
