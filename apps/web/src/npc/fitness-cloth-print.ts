import { Matrix3, Vector4, type CanvasTexture, type WebGLProgramParametersWithUniforms } from "three";
import { angles, blockWidth, printAt, repeatWidths, weights } from "./fitness-print-book";
import { blockColors } from "./fitness-print-colors";
import { printBlock } from "./fitness-print-block";
import type { FabricLayer } from "./fitness-fabric-presets";
import type { Profile } from "./roster";

// The chart follows the neutral, sewn material. Rotating its basis or
// changing the ink mixture does not alter the solver's rest lengths.
export function repeatBasis(id:number,size:number,angle:number) {
  const a=angles[angle]!*Math.PI/180,s=1/(blockWidth(id)*repeatWidths[size]!);
  return [Math.cos(a)*s,Math.sin(a)*s] as const;
}

const stamp=`
  // Print over the dye, under fasteners, binding and raised stitching.
  // A local scope lets the same shader carry two independent repeats.
  if(patternState.x>0.) {
    vec2 repeatXY=patternAxis.xy;
    vec2 st=mat2(repeatXY.x,-repeatXY.y,repeatXY.y,repeatXY.x)*(METRES)+patternAxis.zw;
    float repeatMode=patternState.y;
    if(repeatMode==1.) st.y-=.5*st.x;
    if(repeatMode==2.) st.x-=.5*st.y;
    if(repeatMode==3. || repeatMode==4.) {
      st=1.-abs(fract(.5*st)*2.-1.);
      if(repeatMode==4.) st=vec2(max(st.x,st.y),min(st.x,st.y));
    }
    if(repeatMode==5.) st=mat2(1.,1.,-1.,1.)*st;
    vec3 dyeMask=texture2D(patternMap,st+.5).rgb;
    float fraction=min(1.,dyeMask.r+dyeMask.g+dyeMask.b);
    float cover=fraction*patternState.x*clamp((MASK),0.,1.);
    vec3 dyeValue=(patternInk*dyeMask)/max(.001,fraction);
    float inkFinish=patternState.z;
    vec3 luminance=vec3(.2126,.7152,.0722);
    float tone=dot(diffuseColor.rgb,luminance)/max(.013,patternState.w);
    float shade=clamp(.61+.39*tone,.51,1.36);
    float ridge=0.;
    if(inkFinish==1. || inkFinish==2.) {
      vec2 pick=(METRES)*(inkFinish==1. ? 681. : 444.);
      float turn=pick.x-.57*pick.y;
      float stitch=cos(turn*6.283)*(1.-smoothstep(.215,.63,fwidth(turn)));
      dyeValue*=.914+.166*stitch;
      ridge=(inkFinish==1. ? .000091 : .000273)*(.81+.31*stitch);
      if(inkFinish==1.) dyeValue=mix(dyeValue,diffuseColor.rgb,.27);
      roughnessFactor=mix(roughnessFactor,inkFinish==1. ? .573 : .397,cover);
    } else if(inkFinish==3.) {
      ridge=.000033;
      roughnessFactor=mix(roughnessFactor,.265,cover);
      metalnessFactor=mix(metalnessFactor,.783,cover);
    } else if(inkFinish==4.) {
      float backscatter=pow(abs(dot(normal,normalize(vViewPosition))),5.);
      totalEmissiveRadiance+=.74*cover*backscatter*dyeValue;
      roughnessFactor=mix(roughnessFactor,.437,cover);
    } else if(inkFinish==5.) {
      vec2 grid=(METRES)*209.;
      grid.x+=.5*mod(floor(grid.y),2.);
      float sparkle=fract(sin(dot(floor(grid),vec2(85.239,15.197)))*721.7);
      float facing=dot(normal,normalize(vViewPosition));
      float aa=max(fwidth(grid.y),.016);
      float disc=1.-smoothstep(.37-aa*.42,.464+aa*.42,length(fract(grid)-.5));
      cover*=mix(disc,.604,smoothstep(.39,.91,aa));
      ridge=.000187;
      dyeValue*=.76+.38*sparkle;
      roughnessFactor=mix(roughnessFactor,.235,cover);
      metalnessFactor=mix(metalnessFactor,.823,cover);
      float tiny=pow(max(0.,cos((facing+.27*sparkle)*22.)),17.);
      totalEmissiveRadiance+=vec3(1.24,1.11,.952)*cover*tiny*(1.-smoothstep(.275,.74,aa));
    } else if(inkFinish==6.) {
      totalEmissiveRadiance+=cover*dyeValue*1.55;
    } else if(inkFinish==7.) {
      dyeValue=vec3(.872,.803,.639)*(.83+.12*dot(dyeValue,luminance));
      cover*=.77;
    }
    float height=cover*ridge;
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 s=cross(dy,normal),t=cross(normal,dx);
    float det=dot(dx,s);
    vec3 slope=(s*dFdx(height)+t*dFdy(height))*sign(det)/max(abs(det),1.e-10);
    normal=normalize(normal-slope/max(1.,length(slope)*2.87));
    diffuseColor.rgb=mix(diffuseColor.rgb,dyeValue*shade,cover);
    diffuseColor.a+=cover*(1.-diffuseColor.a)*(inkFinish==2. || inkFinish==3. || inkFinish==5. ? .83 : .28);
  }
`;

export function clothPrint(layer:FabricLayer) {
  const state={value:new Vector4(0,0,0,1)},axis={value:new Vector4()};
  const ink={value:new Matrix3()},map={value:null as CanvasTexture|null};
  let pattern=0,seed=0,live=false;
  const suffix=layer==="top" ? "Upper" : layer==="bottom" ? "Lower" : "Over";
  return {
    set(p:Profile) {
      const q=printAt(p,layer);
      pattern=q.active ? q.pattern : 0;
      seed=q.seed;
      if(live) map.value=printBlock(pattern,seed);
      if(!q.active) {state.value.x=0;return;}
      const [base,a,b,d]=blockColors(p,layer);
      const light=.2126*base.r+.7152*base.g+.0722*base.b;
      state.value.set(weights[q.weight]!,q.repeat,q.finish,light);
      ink.value.set(a.r,b.r,d.r,a.g,b.g,d.g,a.b,b.b,d.b);
      axis.value.set(...repeatBasis(pattern,q.scale,q.angle),(.32591*seed)%1,(.69217*seed)%1);
    },
    shader(shader:WebGLProgramParametersWithUniforms,metres:string,mask="1.") {
      live=true;
      map.value=printBlock(pattern,seed);
      const name=(s:string)=>s.replaceAll("pattern","pattern"+suffix);
      const declarations="uniform sampler2D patternMap;uniform vec4 patternState,patternAxis;uniform mat3 patternInk;\n";
      for(const [k,value] of Object.entries({patternMap:map,patternAxis:axis,patternState:state,patternInk:ink}))
        shader.uniforms[name(k)]=value;
      const stage=name(stamp).replaceAll("METRES",metres).replace("MASK",mask);
      shader.fragmentShader=name(declarations)+shader.fragmentShader.replace("#include <lights_physical_fragment>",
        stage+"\n#include <lights_physical_fragment>");
    },
  };
}
