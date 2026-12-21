// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";

// Each brush starts at a sample of the departing frame and follows
// a short arc towards its sample of the arriving frame. The screen pass
// beneath the paint owns the dissolve and the two untouched endpoints.
const vertex=/* glsl */`
  uniform sampler2D departing;
  uniform sampler2D arriving;
  uniform vec2 grid;
  uniform float aspect, progress;
  attribute vec3 stroke;
  varying vec2 tip;
  varying vec3 pigment;
  varying vec3 marks;

  float light(vec3 color) {
    return dot(color,vec3(.2126,.7152,.0722));
  }
  vec2 gradient(sampler2D image,vec2 p,vec2 dd) {
    return vec2(
      light(texture2D(image,p+vec2(dd.x,0.)).rgb-texture2D(image,p-vec2(dd.x,0.)).rgb),
      light(texture2D(image,p+vec2(0.,dd.y)).rgb-texture2D(image,p-vec2(0.,dd.y)).rgb));
  }
  void main(){
    vec2 cell=vec2(mod(stroke.x,grid.x),floor(stroke.x/grid.x));
    vec2 uv=(cell+.5+.66*(stroke.yz-.5))/grid;
    vec2 scale=vec2(1./aspect,1.);
    float spacing=1./grid.y;
    vec2 p=(uv-.5)/scale;
    float wave=sin(4.8*p.y+2.7*p.x)+.54*sin(7.2*p.x-3.1*p.y);
    float angle=.28+.43*wave;
    vec2 flow=vec2(cos(angle),sin(angle));
    vec2 normal=vec2(-flow.y,flow.x);

    // Neighbouring marks start and settle together in a broad sweep.
    float order=clamp(.53*uv.x+.47*uv.y+.065*wave+.045*(stroke.z-.5),0.,1.);
    float phase=clamp((progress-.24*order)/.76,0.,1.);
    float pressure=sin(3.14159265*phase);
    float t=phase*phase*(3.-2.*phase);
    float reach=.034+.019*stroke.y;
    vec2 travel=flow*reach*scale;
    vec2 start=clamp(uv-.5*travel,0.,1.);
    vec2 finish=clamp(uv+.5*travel,0.,1.);
    vec2 center=mix(start,finish,t)+normal*scale*(.009*wave*pressure);
    vec3 first=texture2D(departing,start).rgb;
    vec3 last=texture2D(arriving,finish).rgb;
    pigment=mix(first,last,smoothstep(.21,.79,t));

    // Let each mark turn along a silhouette, keeping the broad flow
    // through sky or water. Narrow the brush at sharp edges.
    vec2 dd=.61*spacing*scale;
    vec2 g=mix(gradient(departing,start,dd),gradient(arriving,finish,dd),t);
    float edge=smoothstep(.035,.48,length(g));
    vec2 tangent=vec2(-g.y,g.x);
    float alignment=dot(tangent,flow);
    vec2 direction=normalize(flow+tangent*(2.4*alignment/(.08+dot(g,g))));
    vec2 side=vec2(-direction.y,direction.x);
    float lengthwise=(1.64+.77*stroke.y)*(.8+.34*pressure)*(1.-.39*edge);
    float breadth=(.57+.22*stroke.z)*(1.-.36*edge);
    tip=position.xy;
    marks=vec3(stroke.y*19.+stroke.z*31.,wave*.11,
      pressure*pressure*(.81+.15*stroke.z));
    vec2 offset=spacing*(direction*lengthwise*tip.x+side*breadth*tip.y);
    gl_Position=vec4((center+offset*scale)*2.-1.,0.,1.);
  }`;

const fragment=/* glsl */`
  varying vec2 tip;
  varying vec3 pigment;
  varying vec3 marks;

  void main(){
    float u=tip.x;
    float v=tip.y-marks.y*(1.-u*u);
    float fiber=v*29.+marks.x+.48*sin(u*3.+marks.x);
    float resolved=1.-smoothstep(.6,2.8,fwidth(fiber));
    float grain=resolved*(.68*sin(fiber)+.32*sin(fiber*1.73));
    float r2=u*u+v*v*(1.12+.27*u);
    float border=1.-smoothstep(.62,1.,r2+.087*grain);
    float coverage=marks.z*exp(-1.44*r2)*border*(.91+.09*grain);
    vec3 paint=pigment*(1.+.055*grain)+.011*max(0.,grain);
    gl_FragColor=vec4(paint,coverage);
    #include <colorspace_fragment>
  }`;

// A single instanced draw. Stable subcell offsets keep the same bristles
// attached to the same strokes across pauses and changes in frame rate.
export class PaintTransfer {
  private readonly scene=new T.Scene();
  private readonly camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  private readonly geometry=new T.InstancedBufferGeometry();
  private readonly uniforms={
    departing:{value:null as T.Texture|null},arriving:{value:null as T.Texture|null},
    aspect:{value:1},progress:{value:0},grid:{value:new T.Vector2()},
  };
  private readonly material=new T.ShaderMaterial({
    uniforms:this.uniforms,vertexShader:vertex,fragmentShader:fragment,
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
  });

  constructor(){
    const data=new Float32Array(6144*3);
    for(let i=0;i<data.length/3;i++){
      data[i*3]=i;
      data[i*3+1]=(.5+i*.7548776662)%1;
      data[i*3+2]=(.5+i*.5698402910)%1;
    }
    this.geometry.setAttribute("position",new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    this.geometry.setIndex([0,1,2,0,2,3]);
    this.geometry.setAttribute("stroke",new T.InstancedBufferAttribute(data,3));
    const marks=new T.Mesh(this.geometry,this.material);
    marks.frustumCulled=false;
    this.scene.add(marks);
  }

  draw(renderer:T.WebGLRenderer,before:T.Texture,after:T.Texture,t:number,aspect:number){
    if(!(t>0 && t<1 && aspect>0 && Number.isFinite(aspect)))return;
    const columns=T.MathUtils.clamp(Math.round(Math.sqrt(5800*aspect)),16,360);
    const rows=Math.floor(5800/columns);
    this.geometry.instanceCount=columns*rows;
    this.uniforms.grid.value.set(columns,rows);
    this.uniforms.progress.value=t;
    this.uniforms.aspect.value=aspect;
    this.uniforms.departing.value=before;
    this.uniforms.arriving.value=after;
    const clear=renderer.autoClear;
    try{
      renderer.autoClear=false;
      renderer.render(this.scene,this.camera);
    }finally{
      renderer.autoClear=clear;
    }
  }

  dispose(){
    this.uniforms.departing.value=this.uniforms.arriving.value=null;
    this.geometry.dispose();
    this.material.dispose();
  }
}
