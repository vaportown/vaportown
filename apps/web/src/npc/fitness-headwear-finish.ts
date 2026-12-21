import * as T from "three";
import { softShadow } from "./fitness-light";
import { headImpactGain, type Impact } from "./fitness-impact";
import type { RigPath } from "./fitness-inertia";
import type { TransitionTissue } from "./fitness-kinetic-transition";
import { ribbonMotion } from "./fitness-headwear-sway";
import { hatTones } from "./fitness-headwear";
import type { Profile } from "./roster";

// Base, binding and finish. A colour change only touches uniforms,
// including on a soft hat with a live field of brim displacements.
const finishes=[
  [0,0,0],[0x203551,0x3b5575,1],[0x79816d,0x646e58,1],[0xb04f2d,0x973f28,3],
  [0xd6ad71,0x7a3a29,4],[0x735445,0x352921,2],[0x8e2836,0x48151b,2],[0x6f6b62,0x4d4943,1],
  [0xd99811,0xa75b14,7],[0x262531,0x5a4841,5],[0xb69b64,0x297975,8],[0xd29b45,0x842b44,8],
  [0xf0ebda,0x307963,1],[0xa34536,0xd8af6d,1],[0xc69562,0xc75f3b,6],[0x658e9d,0xbb984f,6],
  [0x702738,0x321c2d,2],[0xd7b172,0x342c3c,4],[0x34302e,0x96724e,2],[0xb88c61,0x5f3929,2],
  [0x193b63,0xdebc95,2],[0xa02734,0x272021,2],[0xdbcfba,0x91736b,1],
  [0x919190,0x695541,8],[0x342d2f,0x8b332b,8],[0x453753,0xa07f55,2],[0x92a2a4,0xb48e4d,8],
  [0x23252a,0x57b1ce,8],[0xe0e4de,0x265b76,7],
  [0xd8a245,0xf0c869,8],[0xffddd9,0xb67743,6],[0xfff4dc,0xffc85d,6],
  [0xe3a13f,0xf8d57b,8],[0x93522e,0xf6bb53,8],[0xcb4447,0xffcf70,6],
];

export function hatFinish() {
  const base={value:new T.Color()},accent={value:new T.Color()},finish={value:new T.Vector2()};
  const material=new T.MeshPhysicalMaterial({side:T.DoubleSide});
  const depth=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.RGBADepthPacking});
  const load={value:new T.Vector3()};
  const down=new T.Vector3(),sweep=new T.Vector3(),kick=new T.Vector3();
  const solve=ribbonMotion();
  function move(frame:T.Matrix4,phase:number,wind:number,hits:readonly Impact[],path?:RigPath,period=3.2,bridge?:TransitionTissue) {
    if(path) {
      solve(load.value,finish.value.y,finish.value.x,path,period,wind,phase,hits,bridge);
      return;
    }
    const e=frame.elements;
    down.set(-e[1],-e[5],-e[9]).normalize();
    sweep.set(e[0],e[4],e[8]).normalize();
    const w=phase*Math.PI*2;
    const gust=.792+.163*Math.sin(3*w)+.121*Math.sin(7*w+.313);
    kick.set(0,0,0);
    for(const hit of hits) if(hit.age>=0 && hit.age<1.6) {
      const pulse=headImpactGain(hit)*Math.exp(-5.768*hit.age)*Math.sin(15.12*hit.age);
      kick.addScaledVector(hit.velocity,pulse);
    }
    const v=load.value.copy(down).addScaledVector(sweep,.096*wind*gust);
    v.x+=.331*(e[0]*kick.x+e[1]*kick.y+e[2]*kick.z);
    v.y+=.273*(e[4]*kick.x+e[5]*kick.y+e[6]*kick.z);
    v.z+=.331*(e[8]*kick.x+e[9]*kick.y+e[10]*kick.z);
    v.z=Math.min(.112,v.z);
    v.normalize();
    v.y+=1;
    v.multiplyScalar(.056);
  }
  depth.customProgramCacheKey=()=>"headwear-depth";
  depth.onBeforeCompile=s=>{
    s.uniforms.hatFall=load;
    s.vertexShader=fall+s.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nhatTail(transformed);");
  };
  material.customProgramCacheKey=()=>"headwear";
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{hatFall:load,hatBase:base,hatAccent:accent,hatFinish:finish});
    softShadow(s);
    s.vertexShader=fall+"varying vec4 fabricUv; varying vec3 hatPosition;\n"+s.vertexShader.replace(
      "#include <beginnormal_vertex>",`
        #include <beginnormal_vertex>
        if(abs(hatChart.z-13.)<.5) {
          float t=hatChart.x/86.;
          vec3 slope=(2.86*t-1.29*t*t)*hatFall/.086;
          objectNormal.y=(objectNormal.y+dot(objectNormal.xz,slope.xz))/max(.37,1.-slope.y);
        }
      `).replace(
      "#include <begin_vertex>","#include <begin_vertex>\nhatTail(transformed);fabricUv=hatChart;hatPosition=position*1000.;");
    s.fragmentShader=cloth+s.fragmentShader.replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      float hatMetal=0.;
      float hatDepth=hatSurface(diffuseColor.rgb,roughnessFactor,hatMetal);
    `).replace("#include <metalnessmap_fragment>",`
      #include <metalnessmap_fragment>
      metalnessFactor=hatMetal;
    `).replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      vec3 ha=dFdx(-vViewPosition),hb=dFdy(-vViewPosition);
      vec3 hu=cross(hb,normal),hv=cross(normal,ha);
      float area=dot(ha,hu);
      vec3 slope=sign(area)*(hu*dFdx(hatDepth)+hv*dFdy(hatDepth));
      normal=normalize(normal-slope/max(abs(area),1.e-10+2.63*length(slope)));
    `);
  };
  const apply=(p:Profile)=>{
    const [body,trim,cloth]=finishes[p.headwear]!;
    base.value.setHex(hatTones[p.hatColor] || body!);
    accent.value.setHex(hatTones[p.hatAccent] || trim!);
    finish.value.set(p.hatMaterial || cloth!,p.headwear);
  };
  return {apply,material,depth,move};
}

const fall=`
  attribute vec4 hatChart;
  uniform vec3 hatFall;
  void hatTail(inout vec3 v) {
    if(abs(hatChart.z-13.)<.5) {
      float t=hatChart.x/86.;
      v+=hatFall*t*t*(1.43-.43*t);
    }
  }
`;

const cloth=`
  varying vec4 fabricUv;
  varying vec3 hatPosition;
  uniform vec3 hatBase,hatAccent;
  uniform vec2 hatFinish;

  float hatHash(vec2 p) {
    vec3 h=fract(p.xyx*vec3(.10621,.10984,.10216));
    h+=dot(h,h.yzx+19.373);
    return fract((h.x+h.y)*h.z);
  }
  float hatGrain(vec2 p) {
    vec2 cell=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hatHash(cell),hatHash(cell+vec2(1.,0.)),f.x),
      mix(hatHash(cell+vec2(0.,1.)),hatHash(cell+1.),f.x),f.y)-.5;
  }
  float hatSurface(inout vec3 dye,inout float rough,inout float metal) {
    int role=int(fabricUv.z+.1),kind=int(hatFinish.x+.1),style=int(hatFinish.y+.1);
    vec2 mm=fabricUv.xy;
    vec2 grain=vec2(hatPosition.x+.518*hatPosition.z,hatPosition.y-.734*hatPosition.z)+mm*.076;
    float pixel=max(length(dFdx(grain)),length(dFdy(grain)));
    float span=max(length(dFdx(mm)),length(dFdy(mm)));
    float fine=1.-smoothstep(.092,.383,pixel);
    float yarn=1.-smoothstep(.287,1.22,span);
    float pattern=1.-smoothstep(.914,3.17,span);
    float fleck=hatGrain(grain*1.26),noise=hatGrain(grain*.328);
    float fuzz=hatGrain(grain*5.3)*fine;
    bool band=role==1 || role==2 || role==8 || role==11;
    dye=(band ? hatAccent : hatBase)*fabricUv.w;
    if(style==21 && role==13) dye=hatAccent;
    if(role==13) {
      float hem=1.-smoothstep(1.43,1.99,min(mm.y,34.-mm.y));
      dye=mix(dye,hatAccent,max(hem,1.-smoothstep(.42,1.06,abs(mm.x-78.))));
    }
    if(role==3) dye=mix(hatBase,hatAccent,.672)*.529;
    if(role==1) dye=mix(hatAccent,hatBase,.396)*.892;
    if(role==9) dye=hatBase*.486;
    if(role==4) {
      float dash=.5+.5*cos(mm.y*2.16+.29*noise);
      float thread=.14+.86*smoothstep(.146,.347,dash);
      dye=mix(hatBase,hatAccent,.216)*(.863+thread*.486)+vec3(.032,.028,.023)*thread;
      rough=.692;
      return .00026*thread*yarn;
    }
    if(role==5) {
      dye=vec3(.012,.009,.007);
      rough=.85;
      return 0.;
    }
    if(role==6 || role==11) {
      dye=role==6 ? vec3(.671,.45,.228) : hatAccent;
      rough=.292+.117*fleck;
      metal=.89;
      return .000013*fuzz;
    }
    if(role==7 || role==12) {
      dye=hatAccent*(role==12 ? 2.38 : .892)+.018;
      rough=role==12 ? .31 : .096;
      metal=role==12 ? .29 : .733;
      return 0.;
    }
    if(role==8) {
      float twist=cos(3.1*mm.x+1.967*mm.y);
      dye*=1.+.203*twist*yarn;
      rough=.471;
      return .00042*twist*yarn;
    }
    if((style==4 || style==5 || style==17 || style==19) && role==2 && kind!=8) kind=6;
    float h=.017*fuzz+.008*noise;
    if(kind==1) {
      float warp=sin(10.76*grain.x+5.38*grain.y+.32*fleck);
      float weft=sin(7.67*grain.y-.42*warp);
      h+=.049*fine*(warp+.53*weft)+.029*fleck;
      dye*=1.+.161*noise+.147*fuzz+.076*(warp+.31*weft)*fine+.081*fleck*yarn;
      rough=.764+.081*noise;
    } else if(kind==2) {
      h+=.029*fleck+.037*fuzz;
      dye*=1.+.163*noise+.226*fuzz+.116*fleck;
      rough=.891+.091*fleck;
    } else if(kind==3) {
      vec2 knit=mm+vec2(.207*noise,.161*fleck);
      float rib=6.2832*knit.y/4.433;
      float stitch=cos(2.868*knit.x-2.26*abs(sin(rib))+.36*fleck);
      float cord=cos(rib)*(.724+.227*stitch);
      dye*=1.+pattern*(.207*cord+.098*stitch)+.114*yarn*fleck+.15*fuzz;
      h+=pattern*.396*cord+.139*stitch*yarn+.052*fleck;
      rough=.828;
    } else if(kind==4) {
      float row=mm.x/2.36+.058*noise+.016*fleck;
      float weave=cos(5.26*mm.y+3.14159*row+.177*fleck);
      float wire=-.247*cos(row*6.28318);
      float under=mix(.812,1.18,.5+.5*weave);
      dye*=1.+.382*wire*yarn+.219*(under-1.)*yarn+.167*fleck+.111*noise;
      h+=.263*wire*yarn+.073*weave*fine+.039*fleck;
      rough=.676-.17*wire;
    } else if(kind==5) {
      float pore=abs(fleck+.213*fuzz)-.178;
      dye*=1.-.215*pore+.086*noise;
      h-=.116*pore*yarn;
      rough=.426+.141*fleck;
    } else if(kind==6) {
      float threads=cos(17.64*mm.x+.371*noise);
      h+=.022*threads*fine;
      dye*=1.+.063*threads*fine+.055*noise;
      rough=.384+.053*noise;
    } else if(kind==7) {
      rough=.346+.049*fleck;
      h*=.291;
    } else {
      float brush=hatGrain(vec2(mm.x*3.7,mm.y*.087));
      metal=.838;
      rough=.325+.096*brush;
      h+=.034*brush*fine;
    }
    return .001*h;
  }
`;