// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";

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
    shader.vertexShader = "varying vec2 faceUV; varying float storeys; varying float finish; attribute float rows;\n" + shader.vertexShader.replace("#include <uv_vertex>",`
      #include <uv_vertex>
      storeys = rows < 0. ? floor(-rows) : rows;
      finish = rows < 0. ? fract(-rows)*16. : 0.;
      faceUV = uv;`);
    shader.fragmentShader = "varying vec2 faceUV; varying float storeys; varying float finish;\n" + shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      vec2 fw = max(fwidth(faceUV),vec2(0.001));
      vec2 edge = abs(fract(faceUV)-.5);
      float tower = smoothstep(5.,12.,storeys);
      vec2 opening = mix(vec2(.29,.31),vec2(.458,.394),tower);
      // World facades vary the balance of masonry and glass independently
      // of floor count. Keep the original Bay Area values on finish zero.
      if (finish > .5) {
        if (finish < 1.5) opening = vec2(.224,.357);
        else if (finish < 2.5) opening = vec2(.313,.382);
        else if (finish < 3.5) opening = vec2(.483,.295);
        else if (finish < 4.5) opening = vec2(.362,.432);
        else if (finish < 5.5) opening = vec2(.473,.437);
        else opening = vec2(.296,.405);
      }
      vec2 area = 1.-smoothstep(opening-fw*.5,opening+fw*.5, edge);
      float fine = 1.-smoothstep(.12,.6,max(fw.x,fw.y));
      float trim = smoothstep(.012,.012+fw.x,edge.x)*smoothstep(.014,.014+fw.y,edge.y);
      float shade = fract(sin(dot(mod(floor(faceUV),23.),vec2(41.1,7.2)))*275.9);
      vec3 glass = mix(vec3(.024,.045,.064),vec3(.23,.44,.55),.15+.43*shade+.17*fract(faceUV.y));
      vec3 reflection = mix(vec3(.085,.17,.232),vec3(.51,.68,.76),smoothstep(.03,1.3,faceUV.y/storeys));
      if (finish > .5) {
        if (finish < 2.5) reflection *= vec3(.68,.72,.78);
        else if (finish < 3.5) reflection *= vec3(.49,.64,.69);
        else if (finish < 4.5) reflection *= vec3(.96,.66,.43);
        else if (finish < 5.5) reflection *= vec3(.51,.8,1.08);
        else reflection *= vec3(.39,.53,.58);
      }
      glass = mix(glass,reflection*(.65+.48*shade),tower);
      float pane = mix(4.*opening.x*opening.y, area.x*area.y*mix(1.,trim,fine*(1.-tower)),fine);
      if(faceUV.x>=0.) {
        vec2 rim=1.-smoothstep(opening+vec2(.028)-fw*.5,opening+vec2(.028)+fw*.5,edge);
        float sill=rim.x*rim.y*(1.-area.x*area.y)*fine;
        diffuseColor.rgb *= .6+.4*smoothstep(0.,1.6,faceUV.y);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.94,.86,.72),sill*.66);
        diffuseColor.rgb = mix(diffuseColor.rgb,mix(mix(vec3(.08,.16,.21),reflection,tower),glass,fine),pane);
        diffuseColor.rgb *= 1.-.15*fine*smoothstep(.443,.486,edge.y);
        if (finish > .5) {
          // Course lines survive after the smaller window panes fade out.
          // Filter each repeat against its own screen footprint.
          float period = finish < 2.5 ? 1. : finish < 3.5 ? 3. : finish < 4.5 ? 5. : 7.;
          float width = fw.y/period;
          float edgeDist = .5-abs(fract(faceUV.y/period)-.5);
          float belt = 1.-smoothstep(.085-width*.5,.085+width*.5,edgeDist);
          float rimDist = min(faceUV.y,storeys-faceUV.y);
          float rimBand = 1.-smoothstep(.17-fw.y*.5,.17+fw.y*.5,rimDist);
          vec3 stone=finish<2.5 || finish>5.5 ? vec3(.95,.84,.66) : vec3(.097,.165,.19);
          diffuseColor.rgb=mix(diffuseColor.rgb,stone,max(rimBand,.7*belt*(1.-smoothstep(.15,.58,width)))*.7);
        }
      }`);
  };
  return mat;
}

// One indexed mesh per tile, including detail. A shared material avoids
// allocating textures or shader programs for individual homes.
export class Blocks {
  private p:number[]=[];
  private c:number[]=[];
  private uv:number[]=[];
  private rows:number[]=[];
  private index:number[]=[];
  private vertex(p:Point,ink:number,u=-1,v=0,floors=1) {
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
  quad(a:Point,b:Point,c:Point,d:Point,ink:number,bays=0,floors=0,baseFloor=0,finish=0) {
    const i=this.p.length/3;
    if (bays && floors) {
      // With a finish, encode integral floors and a four-bit finish in
      // one float. Decode in the vertex shader before interpolation.
      const rows = finish ? -(floors+finish/16) : floors;
      this.vertex(a,ink,0,baseFloor,rows);this.vertex(b,ink,0,baseFloor+floors,rows);
      this.vertex(c,ink,bays,baseFloor+floors,rows);this.vertex(d,ink,bays,baseFloor,rows);
    } else {
      this.vertex(a,ink);this.vertex(b,ink);this.vertex(c,ink);this.vertex(d,ink);
    }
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
