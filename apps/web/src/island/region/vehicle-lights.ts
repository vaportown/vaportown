// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";

const twilight=(night:number)=>Number.isFinite(night)?T.MathUtils.smoothstep(night,.04,.94):0;

// Quads share opaque depth with the world, including its logarithmic buffer.
// Depth testing lets a wall, car body, or bridge occlude a light. No lights
// are added to the scene's material programs or shadow maps.
abstract class LightBatch extends T.InstancedMesh<T.PlaneGeometry,T.ShaderMaterial>{
  protected frame=new T.Matrix4();
  protected ink=new T.Color();
  constructor(size:number,geometry:T.PlaneGeometry,vertex:string,fragment:string){
    super(geometry,new T.ShaderMaterial({
      uniforms:{power:{value:0}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
      vertexShader:`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float power;
        varying vec4 lightInk;
        varying vec4 coord;
        ${vertex}`,
      fragmentShader:`
        #include <logdepthbuf_pars_fragment>
        varying vec4 lightInk;
        varying vec4 coord;
        void main(){
          #include <logdepthbuf_fragment>
          ${fragment}
          gl_FragColor=vec4(lightInk.rgb,lightInk.a*falloff);
          #include <colorspace_fragment>
        }`,
    }),size);
    this.frustumCulled=false;
    this.count=0;
    this.setColorAt(0,this.ink);
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.instanceColor!.setUsage(T.DynamicDrawUsage);
  }
  begin(night=0){
    this.count=0;
    this.dim(night);
  }
  dim(night:number){
    const power=twilight(night);
    this.visible=power>0;
    this.material.uniforms.power!.value=power;
  }
  finish(){
    if(!this.count)return;
    for(const a of [this.instanceMatrix,this.instanceColor!]){
      a.clearUpdateRanges();
      a.addUpdateRange(0,this.count*a.itemSize);
      a.needsUpdate=true;
    }
  }
}

// The beam axis points out of the lens. Keep a faint edge-on scatter
// from above while fading the light away when seen from behind.
export class LampGlows extends LightBatch{
  constructor(size:number){
    super(size,new T.PlaneGeometry(2,2),`
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix[3];
        vec3 axis=mat3(modelViewMatrix)*instanceMatrix[0].xyz;
        float radius=length(axis);
        float facing=dot(axis/radius,-center.xyz/max(.001,length(center.xyz)));
        float span=max(radius,-center.z*.00165);
        float scatter=.12+.88*smoothstep(-.53,.82,facing);
        lightInk=vec4(instanceColor,power*instanceMatrix[1].y*scatter*radius/span);
        coord=vec4(position.xy,0.,0.);
        center.xy+=span*coord.xy;
        gl_Position=projectionMatrix*center;
        #include <logdepthbuf_vertex>
      }`,`
        float d2=dot(coord.xy,coord.xy);
        float falloff=(.59*exp2(-52.*d2)+.41*exp2(-6.4*d2))*(1.-smoothstep(.65,1.,d2));
      `);
    this.name="Lamp glow";
  }
  addLens(x:number,y:number,z:number,u:number,v:number,radius:number,ink:number,intensity:number){
    if(!this.visible || this.count>=this.instanceMatrix.count || !(intensity>0 && radius>0) ||
      !Number.isFinite(x+y+z+u+v+radius+intensity) || u*u+v*v<.1)return;
    this.frame.set(
      radius*u,0,-v,x,
      0,intensity,0,y,
      radius*v,0,u,z,
      0,0,0,1);
    this.setMatrixAt(this.count,this.frame);
    this.setColorAt(this.count++,this.ink.setHex(ink));
  }
}

// One tapered strip combines both headlamps. The first and last rows
// sit on the roadway, and the quadratic correction passes through the
// sampled midpoint. The crossfall follows the wheels across the strip.
class Pools extends LightBatch{
  constructor(size:number){
    super(size,new T.PlaneGeometry(2,1,1,6),`
      void main(){
        float t=uv.y;
        float spacing=instanceMatrix[1].x;
        float reach=length(instanceMatrix[0].xz);
        float halfWidth=spacing+.58+.22*t*reach;
        float across=position.x*halfWidth;
        vec3 p=instanceMatrix[3].xyz+t*instanceMatrix[0].xyz+across*instanceMatrix[2].xyz;
        p.y+=instanceMatrix[1].z*4.*t*(1.-t);
        coord=vec4(across,t,spacing,reach);
        lightInk=vec4(instanceColor,power*instanceMatrix[1].y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        #include <logdepthbuf_vertex>
      }`,`
        vec2 lens=coord.zw;
        float t=coord.y;
        float width=.23+.09*lens.y*t;
        float d=(abs(coord.x)-lens.x*(1.-.54*t))/width;
        float pool=exp2(-1.48*d*d);
        float feather=1.-smoothstep(.69,1.,abs(coord.x)/(lens.x+.58+.22*t*lens.y));
        float falloff=pool*feather*smoothstep(0.,.15,t)*(1.-smoothstep(.21,1.,t));
      `);
    this.name="Vehicle light on pavement";
    this.material.side=T.DoubleSide;
    this.material.forceSinglePass=true;
  }
  paint(x:number,y:number,z:number,u:number,v:number,grade:number,bank:number,
    offset:number,reach:number,spacing:number,ink:number,intensity:number,
    height?:((s:number)=>number|undefined)){
    if(!this.visible || this.count>=this.instanceMatrix.count || !(intensity>0) ||
      !Number.isFinite(x+y+z+u+v+grade+bank+offset+reach+spacing+intensity))return;
    const a=height?height(offset):y+grade*offset;
    const b=height?height(offset+reach*.5):y+grade*(offset+reach*.5);
    const c=height?height(offset+reach):y+grade*(offset+reach);
    if(a===undefined || b===undefined || c===undefined || !Number.isFinite(a+b+c) ||
      Math.abs(c-a)>Math.abs(reach)*.42 || Math.abs(b-(a+c)*.5)>.5)return;
    this.frame.set(
      u*reach,spacing,-v,x+u*offset,
      c-a,intensity,bank,a+.047,
      v*reach,b-(a+c)*.5,u,z+v*offset,
      0,0,0,1);
    this.setMatrixAt(this.count,this.frame);
    this.setColorAt(this.count++,this.ink.setHex(ink));
  }
}

export const headlight=0xffedc7,stoplight=0xff2713;
export class VehicleLights extends T.Group{
  readonly glows:LampGlows;
  readonly pools:Pools;
  level=0;
  constructor(capacity:number){
    super();
    this.glows=new LampGlows(capacity*4);
    this.pools=new Pools(capacity*2);
    this.add(this.glows,this.pools);
  }
  begin(night=0){
    this.level=twilight(night);
    this.glows.begin(night);
    this.pools.begin(night);
    this.visible=this.glows.visible;
  }
  finish(){
    this.glows.finish();
    this.pools.finish();
  }
}
