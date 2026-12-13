// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';

// These two photographs are original generated plates for the player.
// Resolve them once on the lazy Avatars import. Each stage owns its GPU
// texture, including when a live view and a film share the same page.
async function plate(name) {
  if (typeof Image === 'undefined') return null;
  const photo = new Image();
  photo.src = new URL(name + '.webp', import.meta.url).href;
  try {
    await photo.decode();
    return photo;
  } catch {
    // A missing photo leaves the procedural set available offline.
    return null;
  }
}
const photos = await Promise.all(['desk','pool'].map(plate));

export function sets(uniforms) {
  const images = photos.map(photo => {
    if (!photo) return null;
    const texture = new T.Texture(photo);
    texture.needsUpdate = true;
    return texture;
  });
  uniforms.photograph = {value: null};
  uniforms.setLight = {value: new T.Vector4()};
  return {
    select(shot, motion, places) {
      const which = motion ? ['hall','desk','pool','paper'].indexOf(shot.location) : 0;
      const photo = images[which-1];
      const kind = which === 3 || photo ? which : 0;
      const hero = places[0];
      uniforms.photograph.value = photo ?? null;
      uniforms.setLight.value.set(kind, hero?.u ?? 0, hero?.y ?? 0, hero?.player.energy ?? 0);
      return kind;
    },
    dispose() { for (const image of images) image?.dispose(); },
  };
}

// The table and water lie under the notes. Use a second view of the
// actual players for their reflections, and relight the surface at a hit.
export const locationShader = `
uniform vec4 setLight;
uniform sampler2D photograph;
vec3 locationLight(vec2 q){
  float a=clock.w;
  float t=clock.y;
  bool pool=setLight.x>1.5;
  vec2 scale=vec2(.5625,1.)/max(1.,a*.5625);
  vec2 uv=.5+q*scale*.965;
  vec3 light=texture(photograph,uv).rgb;
  light=pow(max(light,vec3(.0)),vec3(2.36))*.93;
  float grain=noise(q*97.+vec2(.0,t*.64))-.5;
  float y=hall.y-.6*hall.w/2.19 - q.y;
  vec2 delta=q-vec2(setLight.y,hall.y-.6*hall.w/2.19);
  float d=length(delta*vec2(1.,4.84));
  float shadow=exp(-4.1*d);
  float radius=length(delta*vec2(1.,3.35));
  float ripple=sin(123.*radius-13.*t)*exp(-radius*3.36);
  float brush=noise(vec2(36.*q.x,548.*q.y)+vec2(t*.63,0.))-.5;
  float wet=pool ? .0105*brush+.0064*ripple : .0021*grain;
  vec3 glass=reflected(q+vec2(wet*.48,wet),pool ? .005 : .003);
  vec3 lamp=mix(leftLamp,rightLamp,smoothstep(-.48,.48,q.x));
  float facing=smoothstep(.02,.21,y+.08);
  float floorMask=smoothstep(-.116,-.052,y);
  float lightCone=exp(-9.*abs(q.y+.2))*(.14+.86*exp(-2.5*abs(q.x-setLight.y)));
  light*=1.-shadow*.69;
  light+=lamp*lightCone*(.035+.09*sound.x+.032*setLight.w);
  light+=glass*floorMask*(.16+.16*facing)*(1.+brush*.32);
  if(pool){
    light+=floorMask*vec3(.54,.88,.94)*pow(.5+.5*ripple,4.)*(.05+.16*setLight.w);
    float mote=noise(q*vec2(47.,59.)+vec2(t*.34,-t*.55));
    light+=vec3(.38,.62,.25)*smoothstep(.85,.967,mote)*smoothstep(-.27,.34,q.y);
  }else{
    float blind=noise(vec2(1.,(q.y-.18*q.x)*14.+.07*t));
    light+=vec3(1.,.46,.20)*(.011+.036*blind)*(1.-smoothstep(-.67,.51,q.x));
    light+=vec3(.84,.52,.36)*exp(-length((q-vec2(-.52,.25))*vec2(1.6,2.6))*3.)*(.067+.06*sound.y);
  }
  return max(vec3(0.),light);
}

// Torn graph paper, graphite hatch and ink. Rings register each downbeat
// and are centred on the player, like a diagram drawn over a contact print.
vec3 sketch(vec2 q) {
  float beat=clock.x;
  float k=floor(beat*4.);
  vec2 p=q-setLight.yz;
  float fib=noise(q*vec2(86.,793.))-.5;
  float jiggle=hash(vec2(k,.07))-.5;
  vec2 roll=q+vec2(.007*jiggle,.002*fib);
  float grid=max(seam(roll.x*33.,.021),seam(roll.y*33.,.021));
  float heavy=max(seam(roll.x*6.6,.008),seam(roll.y*6.6,.008));
  float dirty=noise(roll*13.)*.031+noise(roll*257.)*.05;
  vec3 paper=vec3(.71,.633,.49)+fib*.072-dirty;
  paper*=1.-vec3(.29,.115,.089)*(.65*grid+heavy);
  float rip=abs(roll.x+.15*roll.y+.14*skew.x)-.497+.047*noise(q*21.)+.012*noise(q*186.);
  float border=smoothstep(-.024,.0,rip);
  float dots=step(.23,length(fract(roll*103.)-.5));
  vec3 carbon=vec3(.008,.012,.029)+.014*dots+.008*fib;
  float chop=floor(beat*.5);
  float tape=step(.0,rip)*smoothstep(.17,.19,fract((roll.x+roll.y)*15.));
  vec3 red=vec3(.93,.024,.008);
  float alt=step(.5,fract(floor(beat*.0625)*.23));
  vec3 paint=mix(red,vec3(.064,.021,.83),alt);
  float edge=1.-smoothstep(.04,.089,rip);
  float rag=step(.66,noise(roll*vec2(160.,4.1)+vec2(.0,chop*.15)));
  float fibre=sin((roll.y+rag*.03)*630.)*.1+.9;
  vec3 ink=mix(carbon,paint,(edge*tape*.91+.28*rag)*fibre);
  float cut=abs(abs(roll.x+.138*roll.y)-.704);
  float track=step(cut,.048)*(1.-step(.82,fract((roll.y+.05*roll.x)*12.)));
  ink=mix(ink,paper,(.7+.27*fib)*track);
  ink+=red*band(cut-.055,.0029);
  paper=mix(paper,ink,border);
  vec2 v=turn(.25*sin(clock.y*1.33))*p;
  float r=length(v)+.001*fib,theta=atan(v.y,v.x);
  float radius=.236+.026*sound.x+.052*sound.y;
  float dial=band(r-radius,.002)+band(r-radius-.015,.0007);
  dial+=seam(theta*18.46,.095)*band(r-radius-.032,.014);
  float flower=abs(sin(theta*7.+.24*clock.y+.29*setLight.w));
  dial+=band(r-.19-.162*flower,.0017);
  paper=mix(paper,paint,clamp(dial*.87,0.,1.));
  float margin=band(roll.x+.331,.0013);
  paper=mix(paper,red,margin*.53);
  float y=hall.y-.6*hall.w/2.1;
  float tear=step(y+.017*noise(roll*33.)+.012*dirty,q.y);
  vec3 floorInk=carbon+.19*reflected(q,.004)*(1.-.42*dots);
  return mix(floorInk,paper,tear);
}
`;
