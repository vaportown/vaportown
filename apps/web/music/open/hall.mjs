// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {probeGLSL} from './irradiance.mjs';

// Diffuse transport is independent of the colour or intensity of a source.
// Relight it from the current mix, on the walls and on the performers.
export const bounce = probeGLSL + `
uniform vec3 leftLamp, rightLamp, footLight;
vec3 indirect(vec3 p){
  vec4 b=irradiance(p);
  return b.x*leftLamp + b.y*rightLamp + b.z*(keyLight+.17)*.8 + b.w*footLight;
}`;

export const gallery = `
uniform vec4 hall, clock, sound, wave;
uniform vec2 skew;
uniform sampler2D mirror;
` + bounce + `
float band(float d, float w) {
  float aa = max(.0001,fwidth(d)*.59);
  return 1.-smoothstep(w-aa,w+aa,abs(d));
}
float seam(float x, float r){return band(fract(x+.5)-.5,r);}
vec3 windows(vec3 p, vec3 ink, float u){
  // Ribbed fins and overhead light boxes. Use the same window positions
  // for the direct shafts, the secondary light and the reflected strips.
  float z=p.z*.8, f=abs(fract(z)-.5);
  float rib=smoothstep(.424,.45,f);
  float end=max(0.,abs(u)-.139);
  float c=exp(-end*22.);
  float panel=1.-smoothstep(.12,.146,abs(u));
  float glass = smoothstep(.22,.88,noise(vec2(u*24.,z*4.)));
  float mesh = max(.22,seam(z*23.,.15));
  vec3 glow=ink*(.13+glass*.29+mesh*.19)+vec3(.083,.096,.117);
  vec3 outLight=(.38*panel+.041*c)*glow*(1.-.98*rib);
  outLight+=ink*(.93*shine(f-.412,.005)+.49*shine(f-.476,.002))*c;
  outLight+=(.36*ink+.05)*(shine(end-.024,.0018)+.57*shine(end-.039,.0008))*(1.-.6*rib);
  return outLight;
}
vec3 wall(vec3 p, vec3 wash, float s){
  float y=p.y, z=p.z, h=abs(y);
  vec3 lamp=p.x<0.?leftLamp:rightLamp;
  float back=smoothstep(2.8,5.8,z);
  float cut=smoothstep(.249,.261,h);
  vec3 col=wash*(.025+.039*cut);
  float lip=abs(h-.275);
  float grid=seam((s-1.)/.207+clock.x,.017);
  float ticks=seam((s-1.)/.207*4.+clock.x*4.,.027);
  float groove=seam(y*46.,.029);
  col+=lamp*(.014*groove+.028*grid+.016*ticks*step(.213,h))*(1.-back);
  col+=lamp*(.043+.14*cut)*exp(-lip*31.);
  col+=lamp*(1.1*shine(lip,.0024)+.32*shine(lip-.016,.0011));
  col+=vec3(.21,.23,.29)*shine(lip-.011,.0018);
  col+=lamp*(.7*shine(s-.999,.004)+.32*exp(-abs(s-1.)*28.))*(1.-cut);
  col+=(lamp+.26)*(1.2+.89*sound.y)*shine(s-.997,.0017)*(1.-cut);
  col+=windows(p,lamp,y-.473)*(.58+sound.w*.91);
  float trim=shine(y+.45,.009)*.28+.38*shine(y+.53,.003)+.2*shine(y+.554,.001);
  col+=trim*lamp*(.3+.7*step(.32,fract(z*5.+clock.x*.25)));
  col+=vec3(.018,.022,.03)*noise(vec2(z*4.,y*77.))*cut;
  return col;
}
vec3 ceiling(vec3 p,vec3 wash) {
  float v=abs(p.x), z=p.z;
  float inset=abs(v-.5);
  vec3 lamp=p.x<0.?leftLamp:rightLamp;
  vec3 col=wash*.044 + windows(p,lamp,inset)*1.37;
  float rail=abs(inset-.268);
  float bar=abs(fract(z*.8)-.5);
  float rib=shine(bar-.432,.0028)+.25*shine(bar-.36,.001);
  col+=lamp*(.61*shine(rail,.0021)+.078*exp(-rail*6.)+.14*rib);
  col+=vec3(.014,.017,.021)*(.3+.7*seam(v*38.,.17));
  return col;
}
vec3 reflected(vec2 q, float rough) {
  vec2 st=(q*vec2(-1.,1.))/frame.zw+frame.xy;
  vec2 lift=vec2(.19,1.)*rough;
  vec2 across=vec2(-.47,.35)*rough;
  vec3 col=texture(mirror,st).rgb*.28;
  col+=(texture(mirror,st+lift).rgb+texture(mirror,st-lift).rgb)*.18;
  col+=(texture(mirror,st+across).rgb+texture(mirror,st-across).rgb)*.18;
  return col;
}
vec3 floorLight(vec3 p, vec3 wash, vec2 q, float d){
  float x=abs(p.x), z=p.z, k=clock.x+(d-1.)/.393;
  float wet=noise(vec2(p.x*300.,z*48.))-.5;
  float brush=noise(vec2(p.x*55.+clock.y*.14,z*410.))-.5;
  vec3 glass=mix(leftLamp,rightLamp,smoothstep(-.9,.9,p.x));
  float depth=smoothstep(.82,3.9,d);
  float fre=.06+.38*depth;
  // Floor contact and the four rails running alongside the percussion.
  float groove=seam((x+.016)*14.,.014), line=seam(k,.009);
  float subdiv=seam(k*4.,.013);
  float split=shine(x-.723,.0016)+.48*shine(x-.862,.0016)+.35*shine(x-.991,.001);
  float light=1.-smoothstep(.1,.13,abs(x-.862));
  vec3 col=vec3(.002,.003,.006)+wash*(.022+.013*wet);
  col+=glass*(.013*groove+.032*line+.007*subdiv)*step(1.,d);
  col+=glass*(.064+.13*light)*exp(-abs(x-.74)*9.);
  col+=(.083+glass)*split*(.63+.54*sound.x);
  col+=(footLight+.19)*(.91*shine(d-1.,.0037)+.064*exp(-abs(d-1.)*23.));
  col+=glass*shine(d-.808,.0042)*(.6+sound.z);
  col+=vec3(.19,.21,.26)*(shine(d-.79,.0018)+.28*seam(x*64.,.05)*step(d,.798));
  // Ripples expand from the kick pad at the actual played time.
  vec2 ray=vec2(p.x+.931,(z-.4)*.86);
  float r=length(ray);
  float ripple=r-wave.x;
  float envelope=wave.y*exp(-abs(ripple)*6.);
  float water=envelope*sin(77.*ripple);
  col+=(glass+.15)*wave.y*(1.57*shine(ripple,.009)+.43*shine(ripple+.073,.0031)+.098*envelope);
  vec2 surface=vec2(.0025*brush,.012*wet+.005*brush+.018*water);
  vec3 reflectedBody=reflected(q+surface,.003+.01*(1.-depth));
  col+=reflectedBody*(fre+.036)*(.93+.48*brush);
  col+=glass*fre*(.24+.25*wet)*smoothstep(.55,.95,x);
  col+=glass*exp(-abs(x-.87)*17.)*fre*step(.33,fract(z*.93+.05*brush));
  return col;
}
// Integrate the light entering the ribbed windows along the camera ray.
// Sensor-locked sampling avoids history buffers, including after a seek.
vec3 fog(vec2 ray,float d, vec2 q){
  vec2 sum=vec2(0.);
  float farD=min(d,3.7);
  float start=.73;
  float jitter=hash(floor(q*873.));
  vec3 light=normalize(vec3(.49,.54,.68));
  for(int i=0;i<7;i++){
    float s=mix(start,farD,(float(i)+jitter)/7.);
    vec3 p=vec3(ray*s+skew/hall.zw,(s-.8)*2.);
    float side=sign(p.x);
    float t=(1.-abs(p.x))/light.x;
    float h=p.y+t*light.y;
    float z=p.z+t*light.z;
    float slit=1.-smoothstep(.31,.49,abs(fract(z*.8)-.5));
    float a=slit*(1.-smoothstep(.105,.225,abs(h-.452)))*exp(-t*1.68);
    sum+=vec2(step(side,0.),step(0.,side))*a;
  }
  vec3 haze=(leftLamp*sum.x+rightLamp*sum.y)*(.007+.023*sound.w+.008*pulse.z);
  return haze*(farD-start);
}
vec3 room(vec2 q, vec3 backdrop) {
  vec2 eye=skew/hall.zw;
  vec2 ray=(q-hall.xy-skew)/hall.zw;
  vec3 rays=vec3(abs(ray.x)/(1.-sign(ray.x)*eye.x),-ray.y/(.6+eye.y),ray.y/(.8-eye.y));
  float d=1./max(.001,max(rays.x,max(rays.y,rays.z)));
  vec3 p=vec3(ray*d+eye,(d-.8)*2.);
  vec3 wash=indirect(p);
  bool floorHit=rays.y>=max(rays.x,rays.z);
  vec3 col;
  if(floorHit) col=floorLight(p,wash,q,d);
  else if(rays.x>rays.z) col=wall(p,wash,d);
  else col=ceiling(p,wash);
  // The floor runs through the opening. The scores on the two walls
  // recede into its sides and the sun is reflected at the back of the hall.
  float hole=smoothstep(1.88,2.73,d);
  float arch=length((ray+eye*.38)*vec2(1.29,1.53));
  if(!floorHit) hole=max(hole,1.-smoothstep(.57,.76,arch));
  float openSky=world<.5?.97:world<1.5?.04:world<2.5?.93:world<3.5?.78:.88;
  if(floorHit){
    float spec=.1+.12*hole;
    hole=smoothstep(2.,4.6,d);
    col=mix(col,backdrop*spec+col*.28,hole);
  }else{
    // The scores are on glass. Open the shutters between the windows in
    // the planet, city and shore sequences, retaining a tint under the notes.
    float sheet=1.-smoothstep(.255,.282,abs(p.y));
    float border=shine(abs(p.y)-.267,.012);
    float cutout=sheet*step(rays.z,rays.x)*(1.-hole);
    float shade=openSky*(1.-cutout*.83);
    col=mix(col,backdrop*shade+col*(1.-shade+.34*border),openSky);
    col=mix(col,backdrop,hole);
  }
  col+=fog(ray,d,q)*smoothstep(.79,1.23,d)*(1.-hole*.28);
  return col;
}
`;

// Software rasterizers compile the full sky, water, and fog on the CPU.
// Keep one projected room with the same horizon, floor ripples, reflected
// figures, and photographs. The note and instrument shaders stay shared.
export const simpleHall = `
precision highp float;
uniform vec4 frame, setLight, hall, clock, sound, wave;
uniform vec2 skew;
uniform vec3 leftLamp, rightLamp, footLight;
uniform float world;
uniform sampler2D mirror, photograph;
in vec2 uv;
out vec4 pixelColour;
float band(float x, float radius) {
  return 1.-smoothstep(radius,radius+max(.0001,fwidth(x)),abs(x));
}
void main() {
  vec2 q = (uv-frame.xy)*frame.zw;
  vec2 eye=skew/hall.zw, ray=(q-hall.xy-skew)/hall.zw;
  vec3 hit=vec3(abs(ray.x)/(1.-sign(ray.x)*eye.x),-ray.y/(.6+eye.y),ray.y/(.8-eye.y));
  float d=1./max(.001,max(hit.x,max(hit.y,hit.z)));
  vec2 pos=ray*d+eye;
  vec3 lamp=mix(leftLamp,rightLamp,smoothstep(-1.,1.,pos.x));
  float floorMask=step(max(hit.x,hit.z),hit.y);
  float k=(d-1.)/.393+clock.x;
  float edge=abs(pos.x)-.735;
  float ring=length(vec2(pos.x+.931,(d-1.)*1.72))-wave.x;
  float rail=band(edge,.003)+.46*band(edge-.13,.003);
  float beat=band(fract(k+.5)-.5,.007);
  vec3 floorLight=(lamp+.027)*(.027+.24*rail+.072*beat);
  floorLight+=(lamp+.19)*wave.y*(1.35*band(ring,.011)+.1*exp(-abs(ring)*6.));
  floorLight+=footLight*band(d-1.,.004);
  float radius=length(ray*vec2(1.24,1.61));
  float rim=band(radius-.48-.03*sin(.8*clock.x),.009);
  float line=band(fract(d*3.+clock.x*.5)-.5,.015);
  float panel=.42*line+.032+.21*band(abs(pos.y)-.39,.006);
  float skyline=step(.5,world)*step(world,1.5);
  vec3 halo=lamp*(.027+.18*exp(-abs(radius-.45)*4.)+.8*rim);
  vec3 wall=mix(lamp*panel,halo,(1.-skyline*.86)*smoothstep(1.3,2.85,d));
  vec3 col=mix(wall,floorLight,floorMask);
  if(setLight.x>2.5){
    vec2 cells=abs(fract(q*33.)-.5);
    col=mix(col,vec3(.73,.655,.51)-.12*band(min(cells.x,cells.y),.01)+lamp*rim*.3,1.-floorMask);
  }else if(setLight.x>.5){
    vec2 st=.5+q*vec2(.5625,1.)*.965/max(1.,clock.w*.5625);
    vec3 photo=texture(photograph,st).rgb;
    col=photo*photo*(.84+.14*sound.x)+lamp*.1*setLight.w*exp(-2.5*abs(q.x-setLight.y));
  }
  vec2 mx=(q*vec2(-1.,1.))/frame.zw+frame.xy;
  col+=texture(mirror,mx).rgb*(.22*floorMask);
  pixelColour=vec4(max(vec3(.001),col),0.);
}
`;
