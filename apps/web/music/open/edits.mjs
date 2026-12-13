// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {clamp, smooth} from './motion.mjs';

// Cuts use bar positions and mixer automation. Compute envelopes from the
// played score so an offline shutter sample never depends on its predecessor.
export function direction(shot, f, places, motion, focus) {
  const {sec, beat, brake, chop, rise, thump, snare, hat, t} = f;
  const span = sec.beatsPerBar, bars = (beat - sec.startBeat) / span;
  const next = (sec.end - f.now) / f.spb;
  const into = sec.into ?? '';
  const stop = next <= 1 && /chop|brake|cut/.test(into);
  const rewind = stop ? smooth(1.1,.42,next) : 0;
  const transition = Math.max(rise, rewind, brake);
  const arrival = sec.index > 0 ? 1 - smooth(0, .77, beat - sec.startBeat) : 0;
  const second = shot.cut && f.x >= shot.cutAt;
  const reverse = focus == null && second;
  const close = !!reverse || shot.quiet || shot.crossing || shot.world === 'tide';
  const diary = shot.location === 'desk' || shot.location === 'pool';
  const level = motion * (focus != null ? .29 : diary ? .32 : 1);
  const lean = shot.direction * (Math.sin(Math.PI*f.x)*.84+.16);
  const phase = (shot.direction > 0 ? f.x : 1 - f.x);
  const pressure = shot.intensity;
  const solos = places.filter(p => p.primary);
  let scatter = 0, detune = 0, shred = 0, gate = 0, sheen = 0, wash = 0, pan = 0;
  for (const p of places) {
    const {energy, fx, echo, room, body, onset, patch} = p.player;
    const emphasis = p.primary ? 1 : .63;
    const hit = emphasis*clamp(energy+.54*onset+.32*body);
    scatter = Math.max(scatter, hit*(fx.dispersion+.41*fx.chorus+.3*echo));
    detune = Math.max(detune, hit*(fx.wow+fx.rotary+.24*fx.flanger+.22*fx.phaser));
    shred = Math.max(shred, hit*(.67*fx.fold+fx.drive+fx.crush));
    gate = Math.max(gate, emphasis*(fx.stutter+.45*fx.crush)*clamp(onset+body+energy));
    sheen = Math.max(sheen, hit*(fx.ring+.28*fx.lift+.12*(patch.unison ?? 1)));
    wash = Math.max(wash, hit*fx.cloud+room*.58);
    if (p.primary) pan += fx.pan / solos.length;
  }
  // Give each material a phrase to develop. Use the spray of a short fill
  // for a print cut, and let the last beat of a tape edit break into strips.
  const take = shot.take;
  const cut = shot.quiet ? (take % 2 ? 4 : 0)
    : shot.crossing ? [1, 4, 0, 3, 5, 2][shot.pass % 6]
    : shot.build ? 5
    : [0, 0, 1, 0, 2, 3, 0, 1, 2, 0, 5, 0, 3, 1, 0, 4][take % 16];
  let style = second ? [3, 1, 2, 0, 4, 0, 5][take % 7] : cut;
  if (!shot.quiet && !shot.crossing && !shot.cut && sec.bars >= 3 && bars >= sec.bars-1)
    style = cut === 0 ? 1 + take % 4 : 0;
  if (stop && into.includes('chop')) style = 3;
  if (diary || shot.location === 'paper') style = 0;
  const colour = style === 0 ? 0 : level * (shot.quiet ? .86 : .96);
  const hot = clamp(.18+.5*pressure+.21*sheen+.19*arrival);
  const boost = (.092*thump+.112*arrival+.069*transition)*level;
  const zoom = level*(close ? .072+.13*phase : shot.world === 'city' ? .118*(1-phase) : .056*phase) + boost;
  const roll = (.038*lean + (shot.crossing ? pan*.3 : .062*lean*pressure) + .14*lean*transition)*level;
  const splice = clamp(.87*gate + .086*shred + .32*snare*pressure + .58*arrival*pressure + rewind + .27*rise);
  const colourShift = clamp(.42*scatter + .15*pressure + .17*snare + .19*shred + .36*arrival + transition);
  return {
    camera: [zoom, roll, (pan*.065 + (phase-.5)*.125)*level, (.037*detune+.031*brake)*level],
    glitch: [splice*level, colourShift*level, (brake+.19*wash+.18*gate+.22*rewind)*level, (stop ? chop : 0)*level],
    print: [style, colour, (sec.index+1)*.478 + Math.floor(bars)*.134, hot*level],
    phase: [motion*t, Math.floor(beat*8)*motion, level*(.23*pressure+.37*hat+.61*rise), level*clamp(sheen+.16*shred)],
  };
}

export const optics = `
uniform vec4 camera, glitch, plate, phase, frame;
float hash(vec2 p) {
  vec3 g=fract(p.xyx*vec3(.1031,.103,.0973));
  g+=dot(g,g.yzx+33.33);
  return fract((g.x+g.y)*g.z);
}
float lightness(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec2 fold(vec2 coord){return 1.-abs(mod(coord,2.)-1.);}
vec2 rotate(vec2 p,float t){
  float c=cos(t),s=sin(t);
  return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
}
// Gently tilt the architecture above the keyboard. The player can keep
// following the same strike edge through every camera and tape edit.
vec2 cameraRay(vec2 q,float upper) {
  vec2 p=q-vec2(0.,.136);
  float wobble=sin(p.y*13.+phase.x*6.)*camera.w;
  vec2 live=rotate(p,camera.y+wobble);
  float distortion=dot(p,p);
  live*=(1.+min(.74,distortion)*camera.x*.51)/(1.+camera.x);
  live.x+=camera.z*(.71+p.y);
  // Bend the moving centre of the lens back toward the unwarped edges.
  // A tight camera move must leave both players at the sides in shot.
  float margin=smoothstep(.109,.375,abs(q.x)/frame.z);
  float pan=upper*(1.-.92*margin)*(1.-.93*smoothstep(.19,.33,q.y));
  return mix(p,live,pan)+vec2(0.,.136);
}
vec2 tear(vec2 p, float amount) {
  vec2 id=vec2(phase.y+glitch.w*7.,plate.z*3.);
  float scan=floor((p.y+.5)*42.);
  float block=hash(vec2(floor(p.y*12.),id.x));
  float cell=hash(vec2(scan,id.x));
  float signum=step(.5,hash(id))*2.-1.;
  float jump=(step(1.-.47*amount,block)-step(1.-.72*amount,cell));
  float slice=jump*(.027+.111*block)+.16*glitch.w*.11;
  vec2 delta=vec2(signum*slice,.017*(cell-.5)*step(.72,block));
  if(block>.89 && amount>.19) {
    float blocks=128.-68.*amount;
    delta.x+=(floor(p.x*blocks)-p.x*blocks)/blocks;
  }
  return delta*amount;
}
// A column holds the brightest sample it catches. It drags that note
// down through the dissolving picture as a tape brake slows the score.
vec3 drag(vec2 st,vec2 q,vec3 rgb,float amount) {
  if(amount<.023)return rgb;
  float column=floor(q.x*233.);
  float stretch=.26+.74*hash(vec2(column,plate.z));
  vec3 hot=rgb;
  for(int j=1;j<=7;j++){
    float k=float(j)/7.;
    vec2 off=vec2(sin(k*2.+column)*.003,k*stretch*.26)*amount;
    vec3 next=texture(source,fold(st+off)).rgb;
    hot=max(hot,next*(1.-.82*k));
  }
  return mix(rgb,hot,.79*min(1.,amount*2.8));
}
vec3 foil(float l) {
  vec3 hue=mix(vec3(.009,.002,.068),vec3(.17,.044,.98),smoothstep(.075,.36,l));
  hue=mix(hue,vec3(1.,.014,.39),smoothstep(.36,.56,l));
  hue=mix(hue,vec3(1.,.84,.029),smoothstep(.56,.75,l));
  return mix(hue,vec3(.84,1.,1.),smoothstep(.75,.98,l));
}
float screenDots(vec2 p,float a,float l) {
  float r=length(fract(rotate(p,a))-.5);
  float w=clamp(fwidth(r)*.73,.017,.22);
  return 1.-smoothstep(.57*sqrt(l)-w,.57*sqrt(l)+w,r);
}
vec3 printColour(vec2 q,vec3 src, float mask,float edge) {
  float l=clamp(lightness(src),0.,1.);
  vec2 p=q*min(77.,resolution.y*.105);
  vec3 pink=vec3(1.,.038,.48), aqua=vec3(.026,.88,.98), lime=vec3(.78,1.,.028);
  vec3 ink=vec3(.047,.019,.11), paper=vec3(1.,.914,.81);
  vec3 colour=src;
  if(plate.x<1.5) {
    // An iridescent contour map. Keep the keyed subjects in their family.
    vec3 chrome=foil(l+.09*edge+.058*sin(phase.x*2.43+l*11.));
    float sharp=pow(.5+.5*cos(48.*l+phase.x*2.),8.);
    colour=chrome*mix(.52,1.11,l)+.22*sharp*smoothstep(.12,.38,l)+edge*.25;
    colour=mix(colour,src*(1.04+.19*sharp)+edge*.22,mask*.91);
  } else if(plate.x<2.5) {
    // Two offset inks, screened at independent angles.
    float red=screenDots(p,.27,clamp(.84-l,.0,1.));
    float blue=screenDots(p+vec2(.74,.31),1.14,clamp(.73-src.r,.0,1.));
    colour=mix(paper,pink,.81*red);
    colour=mix(colour,vec3(.19,.07,.94),blue*.61);
    colour=mix(colour,ink,clamp(edge*.91+(1.-smoothstep(.23,.46,l))*.96,0.,1.));
    colour=mix(colour,src+.22*edge,mask*.94);
  } else if(plate.x<3.5) {
    float level=smoothstep(.38,.46,l+.17*edge);
    float glyph=screenDots(p*.66,.78,l);
    vec3 light=mix(lime,vec3(1.),smoothstep(.41,.87,l));
    colour=mix(ink,light,level*.74+glyph*.26);
    colour=mix(colour,vec3(1.,.005,.35),edge*.73);
    colour=mix(colour,src,mask*.71);
  } else if(plate.x<4.5) {
    // Pearl negative. Silhouettes carry the positive print.
    vec3 ice=mix(vec3(.76,.89,1.),vec3(1.,.67,.86),.5+.5*sin(q.x*3.+phase.x*.74));
    colour=mix(ice,vec3(.4,.06,.76),smoothstep(.12,.51,l));
    colour=mix(colour,vec3(.024,.82,1.),smoothstep(.53,.82,l));
    colour*=1.-.83*edge;
    colour=mix(colour,src,mask*.95);
  } else {
    float dots=screenDots(p*1.19,.0,l);
    vec3 phosphor=mix(aqua,pink,smoothstep(.25,.62,l));
    colour=vec3(.016,.018,.094)+phosphor*(.32*l+.78*dots)+edge*.53;
    colour=mix(colour,src+.19*edge,mask*.89);
  }
  return clamp(colour,0.,1.);
}
`;
