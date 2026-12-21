// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import {PaintTransfer} from "./paint-transfer";

// Brush direction follows the local image gradient (Hertzmann, SIGGRAPH
// 1998). Draw large marks first, then recover fine edges and figures.
// https://mrl.cs.nyu.edu/publications/painterly98/hertzmann-siggraph98.pdf
const finish=/* glsl */`
  uniform sampler2D viewColor, previous;
  uniform vec2 size;
  uniform float scale, progress, night;
  varying vec2 p;
  float luma(vec3 c){ return dot(c,vec3(.24,.65,.11)); }
  vec3 scene(vec2 uv,float lod){
    vec3 c=textureLod(viewColor,uv,lod).rgb;
    if(progress<1.){
      float sweep=.53*uv.x+.47*uv.y;
      float t=smoothstep(.11+.25*sweep,.64+.25*sweep,progress);
      c=mix(textureLod(previous,uv,lod).rgb,c,t);
    }
    return sqrt(max(c,0.));
  }
  vec3 randomAt(vec2 uv){
    vec3 v=fract(uv.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yxz+33.33);
    return fract((v.xxy+v.yzz)*v.zyx);
  }
  vec3 wash(vec2 pos,vec2 cellSize,vec3 base,float detail,float lod,float strength){
    vec2 grid=pos/cellSize;
    vec3 color=base;
    // Adjacent dabs share the gradient across their overlap. Coarse
    // mip levels keep the long strokes aligned to broad shapes.
    vec2 d=(lod+.62)*scale/size;
    vec2 g=vec2(luma(scene(p+vec2(d.x,0.),lod)-scene(p-vec2(d.x,0.),lod)),
                luma(scene(p+vec2(0.,d.y),lod)-scene(p-vec2(0.,d.y),lod)));
    vec2 along=vec2(-g.y,g.x);
    // Stagger the stroke centres. The cells overlap, so brush coverage
    // is continuous at a grid boundary. No frame noise or temporal jitter.
    for(int i=0;i<4;i++){
      vec2 cell=floor(grid-.5)+vec2(i%2,i/2);
      vec3 seed=randomAt(cell);
      vec2 center=(cell+.5+.23*(seed.xy-.5))*cellSize;
      vec2 uv=center*scale/size;
      float tilt=.23+.61*sin(center.y*.028+center.x*.013)+.26*cos(center.x*.036)+1.14*(seed.z-.5);
      vec2 axis=vec2(cos(tilt),sin(tilt));
      axis=normalize(axis+along*(dot(along,axis)*5./(.004+dot(g,g))));
      vec2 side=vec2(-axis.y,axis.x);
      vec2 mark=vec2(dot(pos-center,axis),dot(pos-center,side))/cellSize;
      mark.y+=.13*mark.x*mark.x-.06;
      float hair=mark.y*cellSize.y*2.18+seed.z*9.+mark.x*1.4;
      float relief=.58*sin(hair)+.42*sin(hair*1.68+.8);
      float edge=dot(mark,mark*vec2(1.65,4.1))+.117*relief;
      float a=1.-smoothstep(.49,1.,edge);
      vec3 dab=scene(uv,lod);
      vec3 delta=dab-base;
      // Avoid smearing tiny lights and dark silhouettes into their
      // neighbours. Tilt ridges towards the upper left for raised paint.
      float match=1./(1.+dot(delta,delta)*13.);
      float ridge=.5*sin(hair+.9)+.5*sin(hair*1.68+1.7);
      dab+=vec3(.053,.019,-.04)*(seed.x-.5)+.045*(seed.y-.5)+.027*ridge;
      color=mix(color,dab,strength*a*match*(1.-.57*detail));
    }
    return color;
  }
  void main(){
    vec2 pos=p*size/scale;
    vec3 point=scene(p,0.);
    vec3 soft=scene(p,1.48);
    float edge=smoothstep(.026,.19,length(soft-point));
    float transfer=sin(progress*3.14159265);
    float width=1.+transfer*.85;
    vec3 c=mix(soft,point,.56+.42*edge);
    c=wash(pos,vec2(19.,14.)*width,c,edge,2.36,.68);
    c=wash(pos,vec2(8.7,6.3)*width,c,edge,1.25,.71);
    c=mix(c,point,.13+.36*edge);
    float y=luma(c);
    // Honey light, lavender shadows, and a cooler glaze after sunset.
    vec3 shadow=mix(vec3(.137,.15,.227),vec3(.048,.058,.10),night);
    c=mix(vec3(y),c,1.26);
    c+=shadow*pow(max(0.,1.-y),2.)+vec3(.115,.072,.03)*sin(3.14159*y);
    c*=vec3(1.027,1.006,.973);
    float thread=(.5+.5*sin(pos.x*3.05))*sin(pos.y*2.85);
    c+=.008*thread+.013*(randomAt(floor(gl_FragCoord.xy)).y-.5);
    gl_FragColor=vec4(max(c,0.)*max(c,0.),1.);
    #include <colorspace_fragment>
  }`;

export function oilPreference(style:string|null,saved:string|null){
  return style==="oil" || (style!=="natural" && saved==="oil");
}

export class Oil {
  private readonly scene=new T.Scene();
  private readonly camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  private readonly uniforms={
    viewColor:{value:null as T.Texture|null},previous:{value:null as T.Texture|null},
    size:{value:new T.Vector2()},progress:{value:1},night:{value:0},scale:{value:1},
  };
  private readonly material=new T.ShaderMaterial({
    uniforms:this.uniforms,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:finish,
  });
  private readonly canvas=new T.Mesh(new T.PlaneGeometry(2,2),this.material);
  private current:T.WebGLRenderTarget|undefined;
  private prior:T.WebGLRenderTarget|undefined;
  private transfer:PaintTransfer|undefined;
  private start=0;
  private delay=0;
  private waiting=false;
  private readonly reduced=matchMedia("(prefers-reduced-motion: reduce)");
  constructor(){
    this.canvas.frustumCulled=false;
    this.scene.add(this.canvas);
  }
  private settle(){
    this.prior?.dispose();this.prior=undefined;
    this.uniforms.previous.value=null;
    this.transfer?.dispose();this.transfer=undefined;
  }
  depart(){
    if(!this.current||this.reduced.matches)return;
    this.settle();
    this.prior=this.current;
    this.current=undefined;
    this.start=this.delay=0;
    this.waiting=true;
  }
  dispose(){
    this.settle();
    this.current?.dispose();this.current=undefined;
    this.uniforms.viewColor.value=null;
    this.material.dispose();
    this.canvas.geometry.dispose();
  }
  draw(renderer:T.WebGLRenderer,render:()=>void,night:number,ready:boolean){
    const {width,height}=renderer.domElement;
    const ratio=Math.min(1,Math.sqrt(2300000/(width*height)));
    const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    if(this.prior&&(this.reduced.matches||w!==this.prior.width||h!==this.prior.height))this.settle();
    this.current??=new T.WebGLRenderTarget(w,h,{
      colorSpace:T.SRGBColorSpace,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,
      samples:Math.min(4,renderer.capabilities.maxSamples),
    });
    this.current.setSize(w,h);
    const target=renderer.getRenderTarget(),auto=renderer.info.autoReset;
    try{
      renderer.setRenderTarget(this.current);
      render();
      renderer.setRenderTarget(target);
      renderer.info.autoReset=false;
      const now=performance.now();
      if(!this.start)this.start=now;
      const age=now-this.start;
      // Let the destination start streaming before revealing it. Never
      // strand the camera behind a texture if a tile request stalls.
      if(this.waiting){
        this.delay=Math.min(age*.75,380);
        if(ready||this.delay>=380)this.waiting=false;
      }
      const t=this.prior?Math.min(1,(age-this.delay)/1450):1;
      if(t>=1&&this.prior)this.settle();
      const u=this.uniforms;
      u.viewColor.value=this.current.texture;
      u.previous.value=this.prior?.texture??this.current.texture;
      u.progress.value=t;
      u.size.value.set(w,h);
      u.scale.value=Math.max(.72,ratio*renderer.getPixelRatio());
      u.night.value=night;
      renderer.render(this.scene,this.camera);
      if(this.prior){
        this.transfer??=new PaintTransfer();
        this.transfer.draw(renderer,this.prior.texture,this.current.texture,t,w/h);
      }
    }finally{
      renderer.setRenderTarget(target);
      renderer.info.autoReset=auto;
    }
  }
}
