// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {batch, unit} from './stage.mjs';
import {clamp, smooth, tau} from './motion.mjs';

// Sweep a tube around the chord. Pitch intervals set the number of lobes,
// the envelope opens them and the stereo field rotates the cross section.
function loop() {
  const vertices = [], indices = [], steps = 192, sides = 10;
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= sides; j++) {
    const k = i*(sides+1) + j, last = k-sides-1;
    vertices.push(i*tau/steps,j*tau/sides,0);
    if (i && j) indices.push(last-1,k-1,k,last-1,k,last);
  }
  return {vertices, indices, solid: true};
}
const header = `
precision highp float;
uniform mat4 projectionMatrix;
in vec3 position;
in vec4 a0, a1, a2, a3;
out vec4 ink;
out vec3 n, v;
out vec2 param;
`;

const tubeVS = header + `
vec3 along(float theta) {
  float angle=theta+a1.x;
  vec2 dir=vec2(cos(angle),sin(angle));
  float harmonic=theta*a1.y+a1.z;
  float r=1.+a1.w*cos(harmonic)+.071*a2.w*sin(harmonic*2.-a1.z);
  float z=a3.z*sin(harmonic);
  vec2 p=dir*r*vec2(a3.w,a3.y);
  return vec3(p,z)*a0.w;
}
void main(){
  float t=position.x;
  vec3 P=along(t);
  vec3 tangent=normalize(along(t+.002)-along(t-.002));
  vec3 perp=normalize(cross(tangent,vec3(0.,0.,1.)));
  vec3 up=cross(perp,tangent);
  n=perp*cos(position.y)+up*sin(position.y);
  float size=a3.x*(1.+.42*cos(t*a1.y*2.+a1.z*2.));
  v=(vec3(a0.xy,-1.45)+P+size*n)*a0.z;
  ink=a2;
  param=position.xy;
  gl_Position=projectionMatrix*vec4(v,1.);
}`;

const pearlVS = header + `
void main() {
  param=vec2(position.x*2.,position.y*2.-1.);
  vec2 p=param*a0.w;
  float angle=a1.x;
  p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
  v=(vec3(a0.xy,-1.45)+vec3(p,0.))*a0.z;
  gl_Position=projectionMatrix*vec4(v,1.);
  ink=a2; n=vec3(a1.yz,a3.x);
}`;
const material = `
precision highp float;
uniform vec3 keyLight, fillLight, leftLamp, rightLamp;
uniform vec4 clock, pulse;
uniform sampler2D mirror;
in vec4 ink;
in vec3 n, v;
in vec2 param;
out vec4 pixelColour;
float line(float x, float w) {
  float b=max(.0001,fwidth(x)*.67);
  return 1.-smoothstep(w-b,w+b,abs(x));
}
vec3 lacquer(vec3 N,vec3 V,vec3 rgb,float tint) {
  vec3 R=reflect(-V,N);
  float fresnel=pow(1.-clamp(dot(N,V),.0,1.),3.);
  vec3 spectrum=.5+.5*cos(11.*N.z+4.*R.x+3.*R.y+.54*clock.y+vec3(.5,2.96,5.2));
  vec3 sky=mix(fillLight,keyLight,.5+.5*R.x)*(.12+.6*fresnel);
  float a=R.y+.18*R.x;
  vec3 windows=leftLamp*line(R.x+.84,.053)+rightLamp*line(R.x-.72,.039);
  windows+=vec3(1.,.88,.92)*(line(a-.54,.077)+.52*line(a-.38,.013)+.48*line(a+.78,.058));
  windows+=vec3(1.3)*pow(max(0.,dot(R,normalize(vec3(.28,.65,.63)))),138.)*(2.2+pulse.z*1.6);
  vec3 metal=mix(sky,rgb,.28)+spectrum*spectrum*(.11+.63*fresnel+.17*tint);
  return metal+windows*(.8+.27*tint);
}`;
const tubeFS = material + `
void main() {
  vec3 N=normalize(n), V=normalize(-v);
  vec3 col=lacquer(N,V,ink.rgb,ink.w);
  col+=ink.rgb*(.14+ink.w*.74)*line(N.z-.71,.039);
  col+=vec3(.34)*line(fract(param.x*9.5493)-.5,.06);
  pixelColour=vec4(col*(.23+.36*ink.w),.56);
}`;
const pearlFS = material + `
void main(){
  float r=length(param);
  float z=sqrt(max(.0,1.-r*r));
  vec3 N=vec3(param,z), V=normalize(-v);
  vec3 glass=lacquer(N,V,ink.rgb,n.x);
  float rim=pow(1.-z,1.4);
  vec2 lookup=vec2(.5,.26)+.24*reflect(-V,N).xy;
  vec3 face=texture(mirror,lookup).rgb;
  float thin=.5+.5*cos((z+.22*param.y)*21.+n.y+clock.y*1.42);
  vec3 col=mix(ink.rgb*.3,glass,.63+rim*.33)+face*.68;
  col+=(vec3(.66,.94,.89)+ink.rgb)*(.41*line(r-.948,.013)+.28*rim*thin);
  col+=ink.rgb*.44*line(r-n.z,.019);
  float coverage=1.-smoothstep(.97,1.,r);
  float hot=dot(col,vec3(.28,.45,.27));
  pixelColour=vec4(col,coverage*ink.w*min(.99,.17+hot*.53+.77*rim));
}`;

export function resonance(scene, uniforms) {
  const make = (vs, fs, order, shape) => batch(scene, 4, vs, fs, uniforms, order, false, {...shape, depth: true, glslVersion: T.GLSL3});
  const tubes = make(tubeVS, tubeFS, -2, loop());
  const pearls = make(pearlVS, pearlFS, 0, unit);
  const rings = [], bubbles = [];
  function draw(frame, shot, places, motion, focus) {
    const {world, quiet} = shot;
    const {x: cx, y: cy} = uniforms.optics.value;
    const {t, chord} = frame;
    const aspect = uniforms.clock.value.w;
    const radius = Math.min(1, aspect);
    const width = Math.min(1.65, aspect);
    const sky = world === 'eclipse' || world === 'tide';
    rings.length = bubbles.length = 0;
    if (motion && focus == null && shot.location === 'hall') for (const p of places) {
      const {player, icon, primary} = p;
      if (icon.drum) continue;
      const {voice, fx, room, echo, body, strikes} = player;
      const hue = voice.colour.map(c => c**2.7);
      if ((icon.pad || primary && world === 'iris') && rings.length < 16*5) {
        // A held pitch keeps its loop through quick passing tones. Change
        // the topology between chords, when the previous loop has shut.
        const root = chord?.root ?? 0;
        const center = voice.part.center ?? 60;
        const interval = ((Math.round(center) - root) % 12 + 12) % 12;
        const repeats = 3 + interval%5;
        const blend = chord ? smooth(0,.15,Math.min(t-chord.start,chord.end-t)) : 1;
        const open = clamp(room + .41*body + .31*fx.fold + echo);
        const theta = icon.phase + .19*t*shot.direction + .27*fx.pan;
        const flower = world === 'iris';
        const r = radius*(.211 + .061*room + .066*(icon.phase/tau));
        const gain = clamp(.54*body + room + echo)*blend;
        if (gain > .006) rings.push(cx,cy,3.74,r,
          theta,repeats,.47*t+icon.phase,flower ? .19+.27*open : .04+.18*open,
          ...hue,gain*.82,(flower ? .0045 : .0041)*smooth(.0,.39,gain), flower ? .83 : .51, .34+fx.width*.099,1.29);
      }
      if (!(sky || quiet || world === 'iris')) continue;
      for (const strike of strikes) {
        if (bubbles.length >= 16*92) break;
        const note = voice.notes[strike.index];
        const strength = clamp(note.room*3.68+note.cloud+note.delay);
        if (strength < .023) continue;
        const age = strike.age;
        const life = smooth(.0,.11,age)*(1.-smooth(.21,.47,age));
        const offset = Math.sin(icon.phase + strike.index*19.716);
        const height = (strike.pitch-53)/38;
        const side = offset < 0 ? -1 : 1;
        const x = side*(.17+.25*Math.abs(offset))*width+fx.pan*.055*width;
        const y = .027+.28*height+.125*age-.071*Math.sin(t+strike.index);
        const size = (.021+.075*strength)*radius*(.61+.64*Math.abs(offset))*(.52+age);
        bubbles.push(x,y,2.98+.247*offset,size,icon.phase+age,room,strike.pitch,0,
          ...hue,life*(quiet ? 1 : .61),age*2.8,0,0,0);
      }
    }
    tubes.set(rings); pearls.set(bubbles);
  }
  return {draw, dispose() { tubes.dispose(); pearls.dispose(); }};
}
