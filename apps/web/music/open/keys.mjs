// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {batch, unit} from './stage.mjs';
import {clamp} from './motion.mjs';
import {keyEdge, phrases, reach, wallParts, wallPitches, wallTraces} from './score-stage.mjs';
import {drum} from './part-art.mjs';
import {oscillator} from './instruments.mjs';

// Perspective projection shared with the analytical room. A key can be
// turned onto either wall. Its head and the note meet at exactly d = 1.
const project = `
precision highp float;
uniform vec4 hall, clock;
uniform vec2 skew;
uniform mat4 projectionMatrix;
in vec3 position;
in vec4 a0, a1, a2;
vec4 project(float x, float d, float side, float lift) {
  vec2 p = side == 0. ? vec2(x*hall.z, (-.6+lift)*hall.w)
                     : vec2(side*(1.-lift)*hall.z, x*.256*hall.w);
  return projectionMatrix * vec4(hall.xy*d+skew*(d-1.)+p, -1.45*d, 1.);
}
`;
const keyVS = project + `
out vec4 key, ink;
out vec2 uv;
void main(){
  float side = a0.z;
  float sharp = step(.5,a0.w)*step(a0.w,1.5);
  float length = (side == 0. ? .188 : .083) * (1.-.44*sharp);
  float d = 1.-length*(1.-position.y);
  float lift = (.007+sharp*.009-.013*a2.x)*(1.-position.y);
  gl_Position = project(a0.x+position.x*a0.y,d,side,lift);
  key = vec4(a0.w,a2.yzw);
  ink = a1;
  uv = vec2(position.x*2.,position.y);
}`;
const keyFS = `
precision highp float;
out vec4 pixelColour;
uniform vec3 keyLight, fillLight;
in vec4 key, ink;
in vec2 uv;
float line(float x,float w){return 1.-smoothstep(w,w+max(.001,fwidth(x)),abs(x));}
void main(){
  float v=uv.y, u=uv.x, ax=abs(u);
  float on=ink.a;
  vec3 neon=ink.rgb;
  vec3 spill=mix(fillLight,keyLight,key.z);
  vec3 col;
  if(key.x>1.5){
    vec2 p=vec2(u,(v-.5)*2.);
    float r=length(p);
    float angle=atan(p.y,p.x);
    float rim=line(r-.84,.025);
    float ridges=step(.84,fract(angle*3.82));
    float grooves=.5+.5*cos(r*92.);
    col=vec3(.005,.007,.013)+spill*.036*(.5+.5*ridges);
    col+=spill*(.06+.15*on)*line(ax-.98,.016);
    col+=vec3(.18,.23,.3)*line(r-.78,.04)*(.3+.7*abs(p.y));
    col+=mix(spill,neon,on)*(rim*(.63+on*3.)+.18*line(r-.68,.01)+.055*ridges*line(r-.911,.041));
    col+=neon*on*(.38+.3*grooves+1.2*exp(-4.*r))*step(r,.67);
    float symbol=line(r-.37,.034);
    if(key.y==1.) symbol=line(abs(p.x)+abs(p.y)-.46,.05);
    if(key.y==2.) symbol=line(abs(p.y)-.145,.034)*step(ax,.35);
    if(key.y==3.) symbol=line(p.y-.32+ax,.04)*step(ax,.44);
    col+=(vec3(.26,.29,.36)+neon*(on*2.))*symbol;
  }else{
    float black=key.x;
    float w=max(.011,fwidth(u)*.77);
    float edge=1.-smoothstep(.82-w,.93+w,ax);
    float cap=smoothstep(.04,.085,v);
    float gleam=line(ax-.86,.024);
    float stripe=line(v-.08,.012);
    float spec=pow(.5+.5*cos(key.z*14.+v*2.),8.);
    vec3 ivory=vec3(.083,.1,.14)*(.64+.38*edge+.24*v+.24*spec)+spill*.055;
    vec3 ebony=vec3(.006,.008,.014)+spill*(.015+.044*spec);
    col=mix(ivory,ebony,black)*(.28+.72*cap);
    col*=.5+.5*smoothstep(.05,.26,1.-v);
    col+=vec3(.26,.27,.29)*stripe*(.6+.4*spec);
    col+=mix(vec3(.15,.17,.19),spill*.4,black)*gleam*(.4+.6*cap);
    if(key.y>.5) col+=vec3(.22,.16,.058)*line(v-.156,.005)*step(ax,.44);
    col=mix(col,neon*(.59+.39*edge+2.7*v*v+.32*gleam),smoothstep(.0,.64,on));
    col+=neon*on*(gleam+2.5*line(v-.952,.012));
    col*=.085+.915*(1.-smoothstep(.952-w,1.+w,ax));
  }
  pixelColour=vec4(col*(1.-.52*key.w),1.);
}`;

// The same markings as the piano roll, in linear light. A continuous
// local time across the segments of a glide keeps its effect pattern intact.
const noteVS = project + `
in vec4 a3,a4,a5,a6,a7;
out vec4 ink, shape, filterFx, modFx, gate, sends, surface;
out vec2 uv;
void main(){
  float beat=mix(a0.z,a0.w,position.y);
  float d=1.+beat*(a1.y==0. ? .393 : .207);
  float x=mix(a0.x,a0.y,position.y)+position.x*a1.x*2.36;
  gl_Position=project(x,d,a1.y,.0);
  uv=vec2(position.x*4.72,beat);
  shape=vec4(a1.zw,a6.xy);
  ink=a2; filterFx=a3; modFx=a4; gate=a5;
  sends=vec4(a6.zw,a7.xy);
  surface=vec4(a7.zw,a1.xy);
}`;
const noteFS = `
precision highp float;
out vec4 pixelColour;
uniform vec4 clock;
in vec4 ink, shape, filterFx, modFx, gate, sends, surface;
in vec2 uv;
float line(float x,float width,float aa){return 1.-smoothstep(width-aa,width+aa,abs(x));}
float grain(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*437.5453);}
` + oscillator + `
void main(){
  float x=uv.x, beat=uv.y, age=beat-shape.z, len=shape.w;
  float lp=filterFx.x, hp=filterFx.y, drive=filterFx.z, crush=filterFx.w;
  float ax=abs(x), aa=max(.021,fwidth(x)*.57), ab=max(.001,fwidth(beat)*.68);
  float time=beat+clock.x;
  float fade=1.-smoothstep(3.4,6.,beat);
  float power=ink.a, kind=shape.x;
  float edge, outline, body, alpha, shine;
  vec3 col=ink.rgb;
  if(kind< -1.5) {
    // A dotted thread follows a phrase across short gaps on the wall.
    float dotMask=.34+.66*step(.43,fract(age*17.));
    float thread=line(x,.215,max(aa,.12));
    alpha=(thread+.21*exp(-1.62*ax))*dotMask;
    col*=.85;
  }else if(kind>=1.){
    float r=length(vec2(x,(age/len-.5)*2.));
    float px=max(aa,ab*2./len);
    body=1.-smoothstep(.94-px,.94+px,r);
    outline=line(r-.79,.12,px);
    float core=kind==1. ? line(r-.38,.075,px) : kind==3. ? line(abs(age/len-.5)-.11,.04,ab/len)*step(ax,.57) :
                kind==4. ? line((age/len-.5)*2.-.28+ax,.077,px)*step(ax,.62) : body*.36;
    col=col*(.18+.56*power+outline*.97+core*.6)+vec3(.25,.26,.28)*outline;
    alpha=body*(.63+.37*power)+.12*exp(-abs(r-1.)*4.);
  }else{
    float width=1.-.29*lp;
    width*=1.-modFx.x*.25*(1.-cos(6.28318*modFx.y*time));
    width*=1.-modFx.z*.53*exp(-fract(time)*5.);
    width+=drive*.25*(abs(fract(age*9.)-.5)*2.-.5);
    float height=min(age,len-age);
    float radius=min(.031,len*.45);
    float corner=smoothstep(0.,radius,max(0.,radius-height));
    edge=width-ax-.26*corner;
    body=smoothstep(-aa,aa,edge)*smoothstep(-ab,ab,height);
    outline=body-smoothstep(.17-aa,.17+aa,edge)*smoothstep(.017-ab,.017+ab,height);
    float face=max(0.,1.-x*x);
    float hot=exp(-max(0.,age)*32.);
    vec3 tint=mix(col,vec3(dot(col,vec3(.3333))),.76*lp);
    float ring=mix(1.,.16+1.22*exp(-age*3.2),sends.x);
    float texture=.5+.5*sin(x*13.+age*37.);
    float cut=smoothstep(.05,.85,surface.y);
    shine=pow(max(0.,1.-abs(x+.57)),6.)*.7+face*.46+texture*.19*cut;
    col=tint*(.37+shine+.78*outline+hot*1.2)*ring*(.52+.77*power)*(1.-.52*lp);
    col+=vec3(.21,.22,.24)*(hot+outline*.6+shine*.23)*ring;
    col+=vec3(1.,.22,.035)*drive*outline;
    col+=vec3(.83,.27,.056)*sends.w*outline*(.5+.5*sin(age*109.+clock.y*7.));
    float stripes=.5+.5*cos(6.28318*(x*.7+age*3.7-clock.y*.7));
    col*=1.+gate.x*(stripes-.5);
    col*=1.+gate.w*x*.45;
    alpha=body-(body-outline)*hp*.97;
    if(kind<-.5){
      col=tint*(.53+power*1.4);
      alpha=outline*.64;
    }else{
      float copy=1.-smoothstep(.24-aa,.24+aa,abs(ax-1.58));
      alpha=max(alpha,copy*modFx.w*.69);
      float grainField=grain(floor(vec2(x*4.,age*60.)));
      alpha=max(alpha,sends.y*step(.79,grainField)*(.48+.45*sin(clock.y*8.+grainField*27.)));
      alpha+=.17*exp(-abs(edge)*3.)*ring;
      if(beat<.05) col+=tint*2.*exp(-68.*beat);
      col+=tint*line(ax-.78,.035,aa)*sends.z*.99;
      col+=vec3(.05,.11,.41)*surface.x*line(ax-.58,.065,aa);
      if(abs(surface.w)>.5 && surface.y<1.2) {
        float wave=oscillator(age*4.1,surface.y*4.);
        col*=1.-.59*line(x-.48*wave,.142,aa)*smoothstep(.01,.09,age);
      }
    }
  }
  if(crush>.0){
    float cut=step(1.-crush*.48,fract(age*13.))+step(1.-crush*.38,fract(x*1.55));
    alpha*=1.-.87*min(1.,cut);
  }
  if(gate.y>0.)alpha*=1.-gate.y*step(.5,fract(time*gate.z));
  pixelColour=vec4(max(vec3(0.),col),clamp(alpha*fade*shape.y,0.,1.));
}`;

export function keys(scene, uniforms) {
  const bars = batch(scene, 8, noteVS, noteFS, uniforms, 3, false, {...unit, glslVersion: T.GLSL3});
  const ivories = batch(scene, 3, keyVS, keyFS, uniforms, 4, false, {...unit, glslVersion: T.GLSL3});
  const notes = [], keys = [];
  return {
    draw(stage, song, frame, places, motion, focus) {
      notes.length = keys.length = 0;
      const walls = wallParts(places);
      const rows = phrases(song, frame, motion);
      const players = new Map(frame.players.map(p => [p.voice.index, p]));
      const light = i => focus == null || focus === i ? 1 : .15;
      function draw(sheet, side, id) {
        if (side && id == null) return;
        const w = sheet.width, width = Math.min(side ? .148 : .045, w*(side ? .835 : .63));
        const hits = new Map();
        for (const {voice, fx, strikes} of frame.players) {
          if (side && voice.index !== id) continue;
          for (const strike of strikes) {
            const {pitch, held, vel, hit, lane} = strike;
            const on = clamp(vel * fx.level * Math.max(held*.78, hit*1.8)) * light(voice.index);
            for (const tone of side ? wallPitches(voice, pitch, fx) : [pitch]) {
              if (tone == null) continue;
              const i = voice.part.kind === 'kit' ? -1 - drum(lane) : Math.round(tone) + 128;
              if (!hits.has(i) || hits.get(i).on < on) hits.set(i, {on, rgb: voice.colour});
            }
          }
        }
        function key(x, width, kind, code, i) {
          const {on, rgb} = hits.get(i) ?? {on: 0, rgb: [0, 0, 0]};
          keys.push(x, width, side, kind, ...rgb.map(c => c ** 2.6), on, on*motion, code, x*.5+.5, Math.abs(side));
        }
        for (const {pitch, sharp, x, width} of sheet.keys) key(x, width, Number(sharp), Number(pitch % 12 === 0), pitch + 128);
        sheet.pads?.forEach((x, i) => key(x, side ? .5 : (1 - keyEdge) / 2, 2, i, -1 - i));
        const last = [];
        const score = side ? rows.filter(bar => bar.voice.index === id).flatMap(bar =>
          wallTraces(bar, bar.start <= 0 ? players.get(id).fx : bar.fx)) : rows;
        for (const bar of score) {
          const {voice, start, end, pad, pitch, echo, level, ring, wave} = bar;
          const previous = last[bar.band ?? 0];
          const p = players.get(voice.index);
          const fx = start <= 0 ? p.fx : bar.fx;
          const len = end - start;
          const begin = bar.from ?? Math.max(0, start), stop = Math.min(reach, end);
          if (begin >= stop) continue;
          const isEcho = echo != null;
          const slot = !side && !isEcho ? stage.slots.get(bar.note) : null;
          const lane = pad >= 0 ? (side ? .33 : .095) * (.58 + .39 * level) : isEcho ? width*.79 : width;
          const size = slot ? lane*slot.width*1.26 : lane;
          const spread = slot ? lane*slot.offset*1.38 : isEcho ? echo*size*1.16 : 0;
          const alpha = light(voice.index) * (isEcho ? Math.min(.63, .15 + level * .96) : 1);
          const colour = voice.colour.map(c => c ** (bar.band ? 1.7 : 3.1));
          const steps = bar.curve?.length ?? 1;
          let t = begin, x = spread + (pad >= 0 ? sheet.pads[pad] : sheet.at(pitch));
          const trace = side && pad < 0 && !isEcho && voice.part.role !== 'chords';
          if (trace && previous && begin === Math.max(0, start) && begin - previous.t > .014 && begin - previous.t < 1.1) {
            notes.push(previous.x, x, previous.t, begin, width, side, -2, alpha*.63,
              ...colour, level, 0,0,0,0, 0,0,0,0, 0,0,0,0, previous.t,begin-previous.t,0,0, 0,0,0,0);
          }
          for (let step = 0; step < steps; step++) {
            const point = bar.curve?.[step];
            const next = point?.offset ?? stop;
            const y = point ? sheet.at(point.pitch) + spread : x;
            notes.push(x, y, t, next, size, side, isEcho ? -1 : pad + 1, alpha,
              ...colour, level, fx.lowPass, fx.highPass, fx.drive + fx.fold*.5, fx.crush,
              fx.tremDepth, fx.tremRate, fx.duckDepth, fx.chorus, fx.phaser + fx.flanger, fx.stutDepth, fx.stutRate, fx.pan,
              start, len, Number(ring), fx.cloud, fx.resonance + fx.lift, fx.ring, fx.dispersion, wave/4);
            t = next; x = y;
          }
          if (trace) last[bar.band ?? 0] = t < stop - .000001 ? null : {x, t};
        }
      }
      draw(stage.deck, 0);
      for (const [i, id] of walls.entries()) draw(stage.forPart(id), i ? 1 : -1, id);
      bars.set(notes); ivories.set(keys);
    },
    dispose() { bars.dispose(); ivories.dispose(); },
  };
}
