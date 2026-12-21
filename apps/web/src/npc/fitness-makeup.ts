import { Color, Vector4, type WebGLProgramParametersWithUniforms } from "three";
import type { Profile } from "./roster";
import { shade, rouge } from "./fitness-makeup-book";

const declarations=`
  uniform vec4 eyePaint,flakeStyle;
  uniform vec3 lipDye,lidDye,flakeTint;
  uniform float paintSide;
  vec3 foilHash(vec2 p) {
    vec3 a=fract(p.xyx*vec3(.11369,.13787,.10964));
    a+=dot(a,a.zxy+31.79);
    return fract((a.xxy+a.yzz)*a.zyx);
  }
  float wash(vec2 q) {
    return exp(-dot(q,q));
  }
`;

// Reuse rest landmarks and the moving lid margin. A flake's centre,
// tilt and orientation stay fixed in skin space. Filter small flakes
// into a satin lobe when more than one fits under a screen pixel.
const paint=`
  if(eyePaint.x>.5 && mouth>.002) {
    float matte=eyePaint.y;
    float lipMask=smoothstep(.06,.91,mouth)*lip.z;
    if(eyePaint.x>1.5) {
      float grain=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      float power=matte==1. ? .447 : .822;
      diffuseColor.rgb=mix(diffuseColor.rgb,lipDye*(.74+.49*min(grain*4.,1.)),lipMask*power);
    }
    float gloss=eyePaint.x==1. || matte==3. ? .152 : matte==2. ? .683 : matte==1. ? .491 : .32;
    roughnessFactor=mix(roughnessFactor,gloss,lipMask);
    if(matte==4.) {
      float mica=.5+.5*sin(browPoint.x*7509.+browPoint.y*22715.);
      mica=mix(mica,.5,smoothstep(.00002,.00032,length(fwidth(browPoint.xy))));
      metalnessFactor=mix(metalnessFactor,.28*mica,lipMask);
      diffuseColor.rgb+=lipMask*mica*vec3(.126,.055,.012);
    }
  }
  if((eyePaint.z>.5 || eyePaint.w>.5 || flakeStyle.x>0.) && faceMask>.003 && facePoint.y>1.586) {
    float mm=facePoint.x*1000.;
    float y=facePoint.y*1000.-1651.;
    float sidePaint=paintSide==1. && browPoint.x<0. || paintSide==2. && browPoint.x>0. ? 0. :
      paintSide==3. && browPoint.x<0. ? .357 : 1.;
    float upperLid=0.;
    if(lid>.037 && (eyePaint.z>.5 || eyePaint.w>.5 || flakeStyle.x==5. || flakeStyle.x==7.)) {
      vec4 margins=rimDistance(lidPoint);
      float edge=margins.x*1000.;
      float coverage=smoothstep(-.76,.77,1000.*min(margins.z,margins.w));
      float blur=.15+min(.88,.5*fwidth(edge));
      upperLid=exp(-pow(abs(edge+3.)/4.9,2.))*smoothstep(-.18,.85,-edge)*coverage;
      upperLid*=faceMask*(1.-smoothstep(48.,56.,mm));
      if(eyePaint.z>.5) {
        float washTone=.56*upperLid+.19*wash(vec2((mm-42.)/11.,(y-7.)/8.));
        diffuseColor.rgb=mix(diffuseColor.rgb,lidDye,washTone);
        roughnessFactor-=.09*upperLid;
      }
      if(eyePaint.w>.5) {
        float style=eyePaint.w;
        float width=style==1. ? .52 : style==2. ? .984 : style==3. ? 1.477 : 1.832;
        float trace=(1.-smoothstep(width-blur,width+blur,abs(edge+.241)))*coverage;
        if(style==2. || style==3.) {
          float u=clamp((mm-42.)/(style==2. ? 12. : 14.),0.,1.);
          float wing=abs(y+.67-u*(style==2. ? 5.56 : 7.11));
          trace=max(trace,(1.-smoothstep(width*(1.-u)-blur,width*(1.-u)+blur,wing))*smoothstep(0.,.46,u)*(1.-u*u));
        }
        if(style==4.) trace=.64*trace+.36*exp(-pow(abs(margins.y*1000.)/1.94,2.))*coverage;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0067,.0034,.0082),.826*trace*faceMask);
      }
    }
    if(flakeStyle.x>.5) {
      float place=flakeStyle.x;
      float curve=y+24.-.49*(mm-25.);
      float rays=wash(vec2((mm-44.)/17.,curve/7.4));
      float edge=wash(vec2((mm-51.)/13.,(y+6.)/15.));
      float arch=wash(vec2((mm-37.)/13.5,(y+11.-.25*(mm-36.))/4.5));
      float bridge=wash(vec2(mm/27.,(y+19.-.083*mm)/4.83));
      float strip=abs(y+13.-.45*browPoint.x*1000.);
      float tear=1.-smoothstep(3.,6.,abs(mm-34.)+.078*max(0.,-y-8.));
      float shower=tear*smoothstep(-52.,-21.,y)*(1.-smoothstep(-12.,-6.,y));
      float region=place==1. ? rays : place==2. ? arch : place==3. ? edge : place==4. ? bridge :
        place==5. ? upperLid : place==6. ? max(.89*bridge,rays) :
        place==7. ? max(max(arch,edge),max(bridge,upperLid)) :
        place==8. ? max(arch,shower) : 1.-smoothstep(4.,10.,strip);
      region*=sidePaint*faceMask;
      vec2 chart=1000.*browPoint.xy;
      chart.x+=sign(browPoint.x)*.39*(145.-browPoint.z*1000.);
      chart*=flakeStyle.z;
      float footprint=max(length(dFdx(chart)),length(dFdy(chart)));
      vec3 r=foilHash(floor(chart));
      float chosen=step(r.z,region*flakeStyle.w);
      vec2 pt=fract(chart)-.5+.371*(r.xy-.5);
      float size=.139+.232*fract(1.61*r.y+3.8*r.x);
      float angle=r.y*6.283;
      vec2 rotated=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*pt;
      float hex=max(abs(rotated.y),dot(abs(rotated),vec2(.866,.5)));
      float aa=clamp(.482*footprint,.015,.37);
      float flake=(1.-smoothstep(size-aa,size+aa,hex))*chosen;
      float resolve=1.-smoothstep(.255,.873,footprint);
      flake=mix(.208*region*flakeStyle.w,flake,resolve);
      vec3 eyeRay=normalize(vViewPosition);
      float inc=abs(dot(normal,eyeRay));
      float reflectance=flakeStyle.y==4. ? .05 : flakeStyle.y==3. ? .24 : .767;
      float iridescence=flakeStyle.y==1. ? .64 : flakeStyle.y==3. ? .281 : .084;
      vec3 flash=.5+.5*cos(vec3(.1,2.21,4.27)+inc*12.+r.x*5.13);
      vec3 pigment=mix(flakeTint,flash,iridescence*resolve);
      diffuseColor.rgb=mix(diffuseColor.rgb,pigment,flake);
      roughnessFactor=mix(roughnessFactor,flakeStyle.y==4. ? .638 : .219,flake);
      metalnessFactor=mix(metalnessFactor,reflectance,flake);
      float gleam=pow(max(0.,cos(inc*21.7+r.x*52.)),17.);
      totalEmissiveRadiance+=flake*mix(pigment,vec3(.934),.44)*(resolve*reflectance*gleam*1.68);
      if(flakeStyle.y==2.) totalEmissiveRadiance+=pigment*flake*1.297;
    }
  }
`;

export function makeup() {
  const eyePaint={value:new Vector4(0,0,0,0)},flakeStyle={value:new Vector4(0,0,0,0)};
  const lipDye={value:new Color()},lidDye={value:new Color()},flakeTint={value:new Color()};
  const paintSide={value:0};
  return {
    fit(p:Profile) {
      eyePaint.value.set(p.lipColor,p.lipFinish,p.shadowColor,p.liner);
      const scale=[.577,2.893,1.146,.426,.269][p.glitterSize]!;
      const density=[.758,.215,.462,1.391,2.37][p.glitterAmount]!;
      flakeStyle.value.set(p.glitter,p.glitterFinish,scale,density);
      flakeTint.value.setHex(shade(p.glitterColor));
      lipDye.value.setHex(rouge(p.lipColor));
      lidDye.value.setHex(shade(Math.max(0,p.shadowColor-1)));
      paintSide.value=p.makeupSide;
    },
    bind(shader:WebGLProgramParametersWithUniforms) {
      Object.assign(shader.uniforms,{eyePaint,flakeStyle,lipDye,lidDye,flakeTint,paintSide});
      shader.fragmentShader=declarations+shader.fragmentShader.replace(
        "#include <lights_physical_fragment>",paint+"\n#include <lights_physical_fragment>");
    },
  };
}
