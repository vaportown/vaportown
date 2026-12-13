// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {batch, unit} from './stage.mjs';
import {tau, clamp, mix, smooth} from './motion.mjs';
import {deckMark, wallParts, wallPitches} from './score-stage.mjs';
import {attachment, projectPeg} from './articulation.mjs';
import {drum} from './part-art.mjs';

// Point lights and trails are projected at their own depths. A light can
// disappear behind a performer, wrap around it, and pass in front of it.
const common = `
precision highp float;
attribute vec3 position;
attribute vec4 a0, a1, a2;
uniform mat4 projectionMatrix;
varying vec4 light;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec4 project(vec2 p,float depth){return projectionMatrix*vec4(p*depth,-1.45*depth,1.);}
`;

const spriteVertex = common + `
varying vec2 local;
varying float kind;
void main(){
  local=(position.xy-vec2(0.,.5))*2.;
  kind=a2.z;
  gl_Position=project(a0.xy+rot(a2.y)*(local*vec2(a0.w,a2.x)),a0.z);
  light=a1;
}`;
const spriteFragment = `
precision highp float;
varying vec2 local;
varying vec4 light;
varying float kind;
void main(){
  float r=dot(local,local), a;
  if(kind<.5) a=exp(-r*5.);
  else if(kind<1.5) a=(1.-smoothstep(.08,.31,r))+.19*exp(-r*3.9);
  else if(kind<2.5){
    vec2 p=abs(local);
    a=pow(1.-min(1.,p.x),1.4)*exp(-9.*p.y) + pow(1.-min(1.,p.y),2.)*exp(-15.*p.x);
  }else if(kind<3.5){
    a=1.-smoothstep(.37,.85,max(abs(local.x),abs(local.y)));
  }else if(kind<4.5){
    a=(1.-smoothstep(.63,.96,r))*(.45+.47*smoothstep(.35,.78,r));
  }else if(kind<5.5){
    // An eight-point diffraction star with a hot core.
    vec2 p=abs(local);
    float shape=sqrt(p.x)+sqrt(p.y);
    a=1.-smoothstep(.82,1.,shape);
    a+=.49*exp(-7.*r-abs(p.x-p.y)*82.);
    a+=.43*exp(-r*6.);
  }else{
    a=exp(-r*3.)*(1.-smoothstep(.58,1.,r));
    a*=.71+.29*cos(9.*local.y+5.*cos(local.x*7.));
  }
  gl_FragColor=vec4(light.rgb,light.a*a);
}`;

const ribbonVertex = common + `
attribute vec4 a3, a4;
varying float across;
vec2 path(float u){
  vec2 p=mix(a0.xy,a1.xy,u);
  float s=sin(3.14159265*u);
  if(a4.x<.5){
    // A string between two fixed points. The harmonic bends differ for
    // a pluck, a sustained oscillator, and a detuned copy.
    float phase=a1.z + u*a3.z;
    p+=rot(a1.w)*vec2(0.,(a3.x+a3.y*(sin(phase)+a4.z*sin(phase*2.01)))*s);
  }else if(a4.x<1.5){
    p+=rot(a1.w)*vec2(0.,a3.x*s);
  }else{
    float a=(u-.5)*a3.z+a1.z;
    float radius=a1.x*(1.+a4.y*.047*sin(5.*a+a4.z));
    p=a0.xy+rot(a1.w)*vec2(cos(a),a1.y*sin(a))*radius;
  }
  return p;
}
void main(){
  float u=position.x;
  vec2 p=path(u);
  vec2 d=path(u+.003)-path(u-.003);
  vec2 normal=vec2(-d.y,d.x)/max(length(d),.00001);
  across=position.y;
  float f=a4.x<.5?.18+.59*pow(u,1.2)+.71*exp(-abs(u-a3.w)*13.):max(0.,1.-abs(u-a3.w)*a4.w);
  float depth=a0.z;
  if(a4.x>1.5) depth*=1.-a4.z*sin((u-.5)*a3.z+a1.z);
  gl_Position=project(p+normal*across*a0.w*(.59+.41*f),depth);
  light=a2;
  light.a*=f*smoothstep(0.,.09,u)*(1.-smoothstep(.92,1.,u));
}`;
const ribbonFragment = `
precision highp float;
varying float across;
varying vec4 light;
void main(){
  float density=exp(-abs(across)*7.)+.12*exp(-across*across*3.);
  gl_FragColor=vec4(light.rgb,light.a*density);
}`;

// A coloured filament with a travelling white centre. Keep the ends
// pinned and route the backing parts behind the foreground instruments.
const beamVertex = common + `
attribute vec4 a3;
varying vec3 ray;
vec2 route(float u) {
  float bow=4.*u*(1.-u);
  vec2 p=mix(a0.xy,a1.xy,u);
  p.x+=bow*(a3.x+a3.y*sin(a3.z+u*18.));
  return p;
}
void main(){
  float u=position.x;
  vec2 d=route(u+.003)-route(u-.003);
  vec2 norm=vec2(-d.y,d.x)/max(length(d),.00001);
  float spark=exp(-abs(a1.z-u)*27.);
  float z=mix(a0.z,.835,u)+a3.w*4.*u*(1.-u);
  float w=a0.w*(.89+.24*u+1.55*spark);
  gl_Position=project(route(u)+norm*position.y*w,z);
  ray=vec3(position.y,spark,a1.w);
  light=a2;
}`;
const beamFragment = `
precision highp float;
varying vec4 light;
varying vec3 ray;
void main(){
  float r=abs(ray.x), bead=ray.y;
  float core=1.-smoothstep(.063,.217,r);
  float hot=1.-smoothstep(.14,.51,r);
  vec3 colour=light.rgb*(1.32*hot+core)+vec3(.37+1.63*bead)*core;
  float alpha=light.a*(1.-smoothstep(.27,.99,r));
  gl_FragColor=vec4(colour*(.63+.84*ray.z),alpha);
}`;

function strip() {
  const vertices = [], indices = [];
  for (let i = 0; i <= 64; i++) {
    const j = i * 2;
    vertices.push(i / 64, -1, 0, i / 64, 1, 0);
    if (i > 0) indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
  }
  return {vertices, indices, depth: true};
}

function seed(n) {
  let x = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function lights(scene, uniforms) {
  const points = batch(scene, 3, spriteVertex, spriteFragment, uniforms, 8, true, {...unit, depth: true});
  const ribbons = batch(scene, 5, ribbonVertex, ribbonFragment, uniforms, 7, true, strip());
  const beams = batch(scene, 4, beamVertex, beamFragment, uniforms, 6, false, strip());
  const sparks = [], lines = [], rays = [], foreground = [];
  // Bound the decoration even if a score stacks thousands of attacks in
  // one frame. Every note contributes to the part's light and motion.
  const sparkLimit = 16384 * 12, ribbonLimit = 1024 * 20;
  const dot = (x, y, z, width, height, angle, c, alpha, kind = 0) => {
    if (alpha > .001 && sparks.length < sparkLimit) sparks.push(x, y, z, width, ...c, Math.min(1, alpha), height, angle, kind, 0);
  };

  // Perspective dust. Travelling along the Z axis stretches nearby sparks
  // into streaks. In the quiet passages only the slow drift remains.
  const dust = Array.from({length: 900}, (_, i) =>
    [seed(i * 5 + 1), seed(i * 5 + 2), seed(i * 5 + 3), seed(i * 5 + 4), seed(i * 5 + 5)]);
  function air(f, shot, aspect, motion) {
    const key = uniforms.keyLight.value.toArray(), fill = uniforms.fillLight.value.toArray();
    const {x: ox, y: oy} = uniforms.optics.value;
    const rush = shot.world === 'tunnel' ? .69 : shot.world === 'city' ? .42 : shot.world === 'iris' ? .21 : .03;
    const speed = shot.location === 'hall' ? rush : .027;
    const travel = (speed * f.beat * .18 + f.rise * .19) * motion;
    const t = f.t * motion;
    for (const [a, b, c, d, e] of dust) {
      const progress = (a + travel * (.72 + .28 * b)) % 1;
      const z = .28 + 4 * (1 - progress), angle = d * tau + .05 * Math.sin(t * .31 + b * 6);
      const radius = (.12 + c * 2.3) / z;
      const x = ox + radius * Math.cos(angle), y = oy + radius * Math.sin(angle);
      if (Math.abs(x) > aspect * .68 || Math.abs(y) > 1) continue;
      const near = smooth(1.08, .37, z), blur = .0018 + near * e * .018;
      const streak = (speed + f.rise) * motion * radius * .058 / z;
      const light = (.02 + .68 * e ** 4) * smooth(0, .18, progress) * smooth(1, .94, progress);
      dot(x, y, z, blur + streak, blur, angle, b > .48 ? key : fill, light * (near > .1 ? .27 : .86), near > .1 ? 4 : 1);
    }
  }
  function illuminate(p, f, motion, stage, walls, focus, turn, tilt) {
    const {u, y, depth, size, player, icon, visibility, primary} = p;
    const {fx, energy, echo, room, strikes, voice} = player;
    const bright = visibility * (1 - fx.lowPass * .6);
    const solo = focus == null || primary ? 1 : .11;
    const c = voice.ink.map(v => v*2.31);
    const white = c.map(v => v + .64);
    const phase = icon.phase, t = f.t * motion, span = size * .5;
    const power = clamp(.12 + .65 * energy + room + echo);
    dot(u, y, depth * 1.25, size, size*.86, p.roll, c, bright * power * .061);
    if (!motion) return;
    const {x: ox, y: oy, z: width, w: height} = uniforms.hall.value;
    const keyY = oy - .6*height;
    const side = walls.indexOf(voice.index);
    const wall = side >= 0 && stage.forPart(voice.index);
    const spread = .46 + room * (.54 + f.buses.space.size * .01) + .17 * fx.width;
    for (const hand of [-1, 1]) {
      const tap = echo * bright * (1 + .88 * player.echoSide * hand);
      dot(u + span * spread * hand, y, depth * .99, span * 1.31, span * .16, p.roll, c, tap * 1.32);
      dot(u + span * 1.38 * hand, y, depth * 1.23, span * 1.9, span * .76, p.roll, c, room * bright * .32);
    }
    const arc = (x,y,z,r,h,thickness,alpha,tilt=0,curl=0) => {
      if (alpha > .004 && lines.length < ribbonLimit) {
        lines.push(x,y,z,thickness,r,h,0,tilt,...c,alpha,0,0,tau,.5,2,curl,.0,.11);
      }
    };
    if (primary && (fx.ring > .05 || icon.pad || icon.bass)) {
      for (let j = 0; j < 3; j++) {
        const spin = p.roll + .31 * Math.sin(phase + .21*t + j*.3) + .18*player.height;
        const radius = span*(1.35+.11*j+.11*energy+fx.ringHz*fx.ring*.00025);
        const light = bright*(.25+power)*(.3+fx.ring)*(1-j*.22);
        arc(u,y,depth*1.2,radius,.64+.29*fx.width,.0028+size*.004,light,spin,fx.ring*.16);
      }
    }
    for (const s of strikes) {
      const percussion = voice.part.kind === 'kit';
      const lane = percussion ? drum(s.lane) : -1;
      const kick = lane === 0, snare = lane === 2;
      const note = voice.notes[s.index];
      const x = ox + width*deckMark(stage, note, s.pitch, lane).centre;
      const hit = s.vel * Math.max(s.held*.37, s.hit) * fx.level * solo;
      const charge = hit * (primary ? 1 : .69) * (1 - fx.lowPass*.64);
      const age = clamp(s.age / .46), ease = 1 - (1 - age) ** 3;
      const flash = s.vel*(1-age)**2 * solo;
      // Light belongs to the sounding note. A short attack hands the
      // beam to its successor. A sustained chord keeps all its filaments.
      const life = Math.min(percussion ? .15 : .215, Math.max(.074, note.gap*.96));
      const flashTime = clamp(s.age/life), release = smooth(1, .32, flashTime);
      const sustain = percussion ? 0 : s.held * (primary ? .56 : .23);
      const beam = Math.max(sustain, release) * Math.sqrt(clamp(s.vel*fx.level)) * solo;
      if (beam > .012 && rays.length + foreground.length < 1024*16 && visibility > .005) {
        const [px,py,pz] = projectPeg(p, attachment(p,s), turn, tilt);
        const heat = beam * Math.sqrt(visibility) * (primary ? 1.56 : p.counter ? 1.23 : .89);
        const bend = (primary ? .026*fx.pan : .094*Math.sign(u)) + .017*(x-px);
        const width = (primary ? .0084 : p.counter ? .0064 : .0041) * (.65 + .48*beam);
        const wave = primary && icon.strings ? .008*release : .003*fx.chorus;
        const bead = clamp(s.age / Math.min(.082,life*.72));
        const group = primary ? foreground : rays;
        group.push(px,py,pz*.987,width, x,keyY,bead,release,
          ...voice.ink,clamp(heat), bend,wave,s.age*67+s.pitch,primary ? 0 : 1.81);
        const tip = (primary ? .02 : .011) * (.68 + .42*beam);
        dot(px,py,pz*.97,tip*1.85,tip*1.44,p.roll,c,heat*.38);
        dot(px,py,pz*.96,tip,tip*1.24,p.roll,white,heat,5);
      }
      if (sparks.length >= sparkLimit && lines.length >= ribbonLimit) continue;
      const gleam = .29*flash+.61*charge;
      const scale = (percussion ? .099 : .053) * (.38 + .71*clamp(gleam));
      dot(x,keyY,.8,scale,scale*.91,0,c,charge*.92);
      dot(x,keyY,.78,scale*1.8,scale*.09,0,c,charge*.63);
      dot(x,keyY,.77,scale*.59,scale*.91,p.roll*.44,white,gleam*.94,5);
      if (wall) {
        const wx = ox + width*(side ? 1 : -1);
        for (const pitch of wallPitches(voice, s.pitch, fx)) {
          if (pitch == null) continue;
          const wy = oy + .256*height*(percussion ? wall.pads[lane] : wall.at(pitch));
          dot(wx,wy,.88,.085,.043,0,c,charge*.64);
          dot(wx,wy,.82,.053,.028,-p.roll,white,gleam,5);
        }
      }
      if (s.age > .46) continue;
      if (kick) {
        // A circular pressure front behind the band, and two expanding
        // outlines on the pad. The mirror distorts at the same instant.
        const r = .055 + .533*(1-(1-age)**1.6);
        const {x: cx, y: cy} = uniforms.optics.value;
        arc(cx,cy,3.7,r,1,.0054,flash*1.38);
        arc(cx,cy,3.72,r*.89,1,.0032,flash*.72);
        arc(x,keyY,.93,.025+.14*ease,.64,.0048,flash);
      } else if (primary && (snare || icon.bass)) {
        arc(u,y,depth*1.18,span*(.78+ease*.82),.89,.0041,flash,p.roll,fx.dispersion);
      }
      if (sparks.length >= sparkLimit) continue;
      const cloud = f.buses.cloud;
      const n = (kick || snare ? 28 : percussion ? 4 : primary ? 22 : 8) + Math.floor(s.cloud*(13 + cloud.dens*.3));
      for (let j=0; j<n; j++) {
        const index = (s.index*64+j)*3+icon.seed;
        const a = seed(index), b = seed(index+1), r = seed(index+2);
        const atKey = j%3 !== 0 || !primary;
        const theta = atKey ? .29+a*(Math.PI-.58) : tau*a;
        const distance = atKey ? ease*(.029+b*(percussion ? .143 : .093)) : span*(.68+ease*(.86+b*.96));
        const drift = Math.sin(phase+r*tau+4*age);
        const px = (atKey ? x : u) + Math.cos(theta)*distance + age*age*drift*.21*s.cloud*(.5 + cloud.spread*.01);
        const py = (atKey ? keyY : y) + Math.sin(theta)*distance + age*(.38*fx.lift-.32*age+s.cloud*cloud.pitch*.05)*.14;
        const z = atKey ? .75 : depth*(.91+(r-.5)*age*.33);
        const w = .0016 + (.004+.007*fx.crush)*b;
        const stretch = (snare ? .039 : percussion ? .014 : .006)*b*(1-ease);
        dot(px,py,z,w+stretch,w*.71,theta,c,flash*(.53+b),fx.crush>.15 ? 3 : 1);
        if (a < .116) dot(px,py,z,w*5,w*3,theta,white,flash*.66,5);
      }
      if (!percussion && room > .008) {
        const rise = age*.152 + fx.room*.022;
        dot(x+.032*Math.sin(phase+age*4.),keyY+rise,1.1,.036+.048*ease,.061+ease*.072,0,c,room*(1-age)*.27,6);
      }
    }
  }
  // Follow the notes shared between different arpeggio parts. The light
  // runs from one speaker to the other only when the score passes a note.
  function relay(places, f) {
    const notes = [];
    for (const p of places) {
      if (p.player.voice.part.role !== 'arp') continue;
      for (const s of p.player.strikes) if (s.age < .38) notes.push({p, s});
    }
    notes.sort((a, b) => b.s.age - a.s.age);
    for (let i = 1; i < notes.length && lines.length < ribbonLimit; i++) {
      const a = notes[i - 1], b = notes[i], gap = a.s.age - b.s.age;
      if (a.p === b.p || gap < .009 || gap > f.spb * .6) continue;
      const t = b.s.age / .27;
      if (t >= 1) continue;
      const c = b.p.player.voice.colour.map((v, j) => mix(a.p.player.voice.colour[j], v, .6 + .4 * t) ** 2 * 3.);
      const alpha = b.s.vel * (1 - t) * Math.sqrt(a.p.visibility * b.p.visibility);
      const angle = Math.atan2(b.p.y - a.p.y, b.p.u - a.p.u);
      const bow = .08 + .1 * clamp((b.s.pitch - a.s.pitch + 6) / 12);
      lines.push(a.p.u, a.p.y, 3.6, .005, b.p.u, b.p.y, 0, angle,
        ...c, alpha * .93, bow, 0, 0, .09 + t * 1.86, 1, 0, 0, 1.48);
    }
  }
  return {
    draw(places, frame, shot, aspect, motion, stage, focus, turn, tilt) {
      sparks.length = lines.length = rays.length = foreground.length = 0;
      air(frame, shot, aspect, motion);
      const walls = wallParts(places);
      for (const p of places) illuminate(p, frame, motion, stage, walls, focus, turn, tilt);
      if (motion) relay(places, frame);
      if (lines.length > ribbonLimit) lines.length = ribbonLimit;
      // Translucent lines share a draw call. Paint the soloists over
      // the backing beams so an intersection preserves the melody.
      for (const value of foreground) rays.push(value);
      points.set(sparks); ribbons.set(lines); beams.set(rays);
    },
    dispose() { points.dispose(); ribbons.dispose(); beams.dispose(); },
  };
}
