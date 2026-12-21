import * as T from "three";
import { softShadow } from "./fitness-light";
import { upperTones, soleTones } from "./fitness-footwear";
import type { Profile } from "./roster";

// Upper, trim, outsole, material. Keep the accent independent of
// the upper, including the welt, buckle strap, and lace fibres.
const defaults=[
  [0x72402a,0x9c7155,0x35261e,3],[0x8aa3a0,0xe2eee5,0x8aa3a0,6],
  [0x293451,0xeee5c8,0x26324b,6],[0x485755,0xd79342,0x333739,4],[0xce5b43,0xffc96e,0x383b40,6],
  [0xd8ddda,0xcb5438,0x34383e,5],[0x49627d,0xe9d3ae,0x634b3e,3],
  [0x29292c,0xf8f0dc,0xf0e8d7,4],[0x922c2d,0xf5efd9,0xefe8d7,4],
  [0xf3eee6,0x27584d,0xece8dd,1],[0xe2c169,0x333d55,0x573b2e,3],[0x353839,0xd2c9af,0xe5dfc9,3],
  [0x542d27,0x80533d,0x342923,1],[0x77533f,0xe4cea9,0xe7ddc9,1],
  [0x7e4934,0x462617,0x492e24,1],[0x352521,0xb28954,0x211c1a,1],
  [0xc99155,0x49382a,0x98673d,7],[0xb7895c,0xf0dfc5,0xa6835f,3],
  [0x644639,0xe5974d,0x312e2a,7],[0x342720,0xb38455,0x211e1d,1],
  [0x903341,0xb2865e,0x513329,3],[0x1b191c,0x272228,0xc5121d,2],
  [0xd8b894,0xa86648,0x774c34,4],[0x61263a,0xc6945a,0x412725,2],
  [0x29212c,0xb88756,0x29202a,1],[0x955838,0x663f30,0x3c2821,1],
  [0xc9a683,0x302628,0x46362d,1],[0xe4c1ac,0x692e39,0x48312a,1],
  [0x573626,0x2a2420,0x302523,3],[0x5c5d6c,0xc3ed64,0xd0d0cd,5],
  [0xb51e26,0xf6d48d,0x4a2632,1],[0xba8653,0xeec986,0x352329,3],
  [0xdca546,0xffdb71,0x571f39,2],
];

export function surfaceFinish(flex:{value:T.Vector4}) {
  const material=new T.MeshPhysicalMaterial({side:T.DoubleSide,roughness:.7});
  const body={value:new T.Color()},accent={value:new T.Color()},sole={value:new T.Color()};
  const style={value:new T.Vector2()};
  material.customProgramCacheKey=()=>"fitness-shoe-surface";
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{shoeUpper:body,shoeAccent:accent,shoeSole:sole,shoeStyle:style,shoeFlex:flex});
    softShadow(s);
    s.vertexShader="attribute vec4 lastChart; varying vec4 cutPart; varying vec3 cutP;\n"+s.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\ncutPart=lastChart; cutP=position*1000.;");
    s.fragmentShader=relief+s.fragmentShader
      .replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        float surfaceDepth=cutRelief(diffuseColor.rgb,roughnessFactor);
      `).replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        metalnessFactor=1.-step(.66,abs(cutPart.z-7.5));
        if(shoeStyle.x==39. && cutPart.z<1.5 && shoeStyle.y==2.) metalnessFactor=.596;
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
        vec3 u=cross(b,normal),v=cross(normal,a);
        float area=dot(a,u);
        vec3 slope=sign(area)*(u*dFdx(surfaceDepth)+v*dFdy(surfaceDepth));
        normal=normalize(normal-slope/max(abs(area),1.e-10+2.37*length(slope)));
      `);
  };
  function apply(p:Profile) {
    const [base,trim,rubber,finish]=defaults[p.footwear-7]!;
    body.value.setHex(upperTones[p.shoeColor] || base!);
    accent.value.setHex(upperTones[p.shoeAccent] || trim!);
    sole.value.setHex(soleTones[p.soleColor] || rubber!);
    style.value.set(p.footwear,p.shoeMaterial || finish!);
  }
  return {material,apply};
}

const relief=`
  varying vec4 cutPart;
  varying vec3 cutP;
  uniform vec3 shoeUpper,shoeAccent,shoeSole;
  uniform vec2 shoeStyle;
  uniform vec4 shoeFlex;
  float speck(vec2 p) {
    vec3 h=fract(p.xyx*vec3(.1061,.1099,.1023));
    h+=dot(h,h.yzx+19.99);
    return fract((h.x+h.y)*h.z);
  }
  float pebble(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),
      mix(speck(i+vec2(0.,1.)),speck(i+vec2(1.)),f.x),f.y)-.5;
  }
  float cutRelief(inout vec3 dye,inout float rough) {
    int role=int(cutPart.z+.1);
    int style=int(shoeStyle.x+.1),material=int(shoeStyle.y+.1);
    float x=abs(cutP.x)-196.,y=cutP.y,z=cutP.z;
    float mm=length(fwidth(cutP));
    float fine=1.-smoothstep(.62,1.94,mm),medium=1.-smoothstep(1.42,4.63,mm);
    float side=cutP.x<0. ? shoeFlex.y : shoeFlex.x;
    float shaft=cutP.x<0. ? shoeFlex.w : shoeFlex.z;
    float h=0.;
    vec2 local=vec2(x-.54*y,z+.67*y);
    vec2 weave=cutPart.xy;
    float grain=pebble(2.55*local)*fine;
    float nap=pebble(.36*local)*medium;
    dye=shoeUpper;
    rough=.521;
    if(role==0 || role==1 || role==11 || role==18) {
      if(role==1) dye=shoeAccent;
      if(role==11 && style!=12 && style!=36) material=5;
      if(role==18) {material=3;dye*=.362;}
      float wrinkle=.159*x+.012*x*x+1.6*sin(.076*x)+z-139.+side*2.53;
      float ridge=exp(-.228*wrinkle*wrinkle)+.62*exp(-.163*(wrinkle-6.4)*(wrinkle-6.4));
      float bend=ridge*side*smoothstep(14.,32.,y)*(1.-smoothstep(54.,72.,y));
      float turn=y-111.+.414*z+1.66*sin(.124*x);
      bend+=shaft*exp(-.003*turn*turn)*cos(turn*.854)*smoothstep(22.,69.,z);
      h-=.97*bend;
      dye*=1.-.164*bend;
      if(material==1 || material==2) {
        bool shiny=material==2;
        rough=(shiny ? .209 : .417)+.086*grain+.041*nap;
        h+=(shiny ? .046 : .152)*grain+.056*nap;
        dye*=.981+.151*grain+.068*nap;
      } else if(material==3 || material==7) {
        float scuff=pebble(vec2(.116*local.x,.064*local.y));
        rough=material==3 ? .916 : .727;
        dye*=.981+.41*grain+.312*nap+.271*scuff;
        h+=.237*grain+.092*nap;
      } else if(material==4 || material==5) {
        bool knit=material==5;
        vec2 p=knit ? local*vec2(1.96,1.414) : local*vec2(4.55,4.174);
        float warp=cos(p.x+.91*sin(p.y)),weft=sin(p.y+.77*cos(p.x));
        float cell=.42*warp+.34*weft+.24*warp*weft;
        float level=knit ? medium : fine;
        dye*=.985+.19*grain+.102*nap+(knit ? .359 : .213)*level*cell;
        rough=knit ? .868 : .804;
        h+=level*cell*(knit ? .432 : .18);
      } else {
        dye*=1.+.087*grain+.051*nap;
        h+=.104*grain;
        rough=.686;
      }
    } else if(role==7 || role==8) {
      dye=role==7 ? vec3(.652,.668,.681) : vec3(.716,.394,.116);
      rough=.239+.089*grain+.065*nap;
      h=.036*grain;
    } else if(role==2 || role==3 || role==14 || role==16) {
      dye=shoeSole;
      rough=.738;
      h=.11*grain+.06*nap;
      if(style==29 && role==2) {
        // Braided jute follows the side of the wedge in shallow
        // stacked courses, with the toe spring left in the sole.
        float arc=x*.551+z;
        float row=y*.249+.113*sin(.095*arc);
        float rope=.31*sin(6.283*row)+.16*medium*cos(2.65*arc+4.*row);
        dye=mix(shoeSole,shoeAccent,.674)*(1.+.312*rope+.29*nap);
        h=.727*rope;
        rough=.923;
      } else if(role==14) {
        float polymer=sin(3.21*y+.043*z+.2*nap)*fine;
        dye*=1.+.09*grain+.047*polymer;
        if(style==12 || style==13 || style==17 || style==25) dye=mix(dye,vec3(.832,.798,.712),.784);
        h+=.052*polymer;
      } else {
        vec2 p=vec2(x*.17,z*.143+abs(x)*.084);
        float tread=abs(fract(p.y+.029*nap)-.5);
        float channels=1.-smoothstep(.069,.19,tread);
        float surface=smoothstep(.36,.78,abs(normalize(cross(dFdx(cutP),dFdy(cutP))).y));
        float marks=medium*surface*channels;
        dye*=.923+.145*grain+.053*nap-.336*marks;
        h-=.683*marks;
      }
    } else if(role==4 || role==5) {
      bool foam=style==8 || style==9 || style==10 || style==11;
      float chips=pebble(.64*local);
      float bits=.67*nap+chips+grain;
      dye=foam ? mix(shoeSole,shoeUpper,.39) : role==5 ? vec3(.495,.261,.11) : vec3(.394,.201,.094);
      dye*=.95+bits*(role==5 ? .716 : .25);
      rough=.932;
      h=bits*(role==5 ? .31 : .138);
    } else if(role==9 || role==13) {
      bool thread=role==13;
      dye=thread ? mix(shoeUpper,vec3(.78,.69,.56),.454) : shoeAccent;
      float strand=sin(weave.x*8.67+weave.y*6.48)*cos(4.2*weave.y);
      float interval=smoothstep(.279,.489,abs(fract(weave.x*.315)-.5));
      dye*=.944+fine*(.14*strand-(thread ? .65*interval : .0));
      h=fine*(.116*strand-(thread ? .27*interval : .0));
      rough=.834;
    } else if(role==10) {
      float arc=atan(x+3.,z-19.)*48.;
      vec2 hair=vec2(arc+.25*nap+.42*cos(.23*y),y+.86*nap);
      float pile=.177*grain+.13*nap+.238*pebble(hair*vec2(1.91,.54))
        +.193*pebble(hair*vec2(.393,.253))+.196*pebble(hair*vec2(3.72,1.08))*fine;
      dye=shoeAccent*(.981+pile);
      h=1.514*pile;
      rough=.986;
    } else {
      dye=role==12 ? shoeSole : role==6 ? shoeAccent : role==17 ? shoeUpper*.42 : vec3(.019,.016,.015);
      dye*=1.+.234*grain+.089*nap;
      h=.117*grain;
      rough=.673;
    }
    dye*=cutPart.w;
    return .001*h;
  }
`;
