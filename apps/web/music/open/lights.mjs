// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {batch, unit} from './stage.mjs';
import {tau, clamp, mix, smooth} from './motion.mjs';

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
  }else{
    a=(1.-smoothstep(.63,.96,r))*(.45+.47*smoothstep(.35,.78,r));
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
    // A wake spirals behind the player's two outer columns.
    float phase=a1.z + u*a3.z;
    p+=rot(a1.w)*vec2(0.,(a3.x+.052*sin(phase)+.014*sin(phase*1.9))*s);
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
  float f=a4.x<.5?pow(1.-u,1.2):max(0.,1.-abs(u-a3.w)*a4.w);
  float depth=a0.z;
  if(a4.x>1.5) depth*=1.-.28*sin((u-.5)*a3.z+a1.z);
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
  const points = batch(scene, 3, spriteVertex, spriteFragment, uniforms, 4, true, {...unit, depth: true});
  const ribbons = batch(scene, 5, ribbonVertex, ribbonFragment, uniforms, 3, true, strip());
  const sparks = [], lines = [];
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
    const travel = (rush * f.beat * .18 + f.rise * .19) * motion;
    const t = f.t * motion;
    for (const [a, b, c, d, e] of dust) {
      const progress = (a + travel * (.72 + .28 * b)) % 1;
      const z = .28 + 4 * (1 - progress), angle = d * tau + .05 * Math.sin(t * .31 + b * 6);
      const radius = (.12 + c * 2.3) / z;
      const x = ox + radius * Math.cos(angle), y = oy + radius * Math.sin(angle);
      if (Math.abs(x) > aspect * .68 || Math.abs(y) > 1) continue;
      const near = smooth(1.08, .37, z), blur = .0018 + near * e * .018;
      const speed = (rush + f.rise) * motion;
      const streak = speed * radius * .058 / z;
      const light = (.02 + .68 * e ** 4) * smooth(0, .18, progress) * smooth(1, .94, progress);
      dot(x, y, z, blur + streak, blur, angle, b > .48 ? key : fill, light * (near > .1 ? .27 : .86), near > .1 ? 4 : 1);
    }
  }
  function illuminate(p, f, shot, motion) {
    const {u, y, depth, size, player, icon, visibility, primary} = p;
    const {fx, energy, echo, room, strikes, voice} = player;
    const bright = visibility * (1 - fx.lowPass * .6);
    const c = voice.colour.map(v => v * v * 2.8);
    const phase = icon.phase, t = f.t * motion;
    const beat = f.beat * motion, span = size * .5;
    const strength = clamp(.1 + .71 * energy + room + echo);
    dot(u, y, depth * 1.28, size * 1.1, size * .83, p.roll, c, bright * strength * .147);
    if (!motion) return;
    const bend = Math.sin(phase + .47 * beat) * .14 + Math.sin(t * 2.6) * fx.phaser * .13 + Math.cos(t * 6.2) * fx.flanger * .073;
    const {x: ox, y: oy} = uniforms.optics.value;
    const road = shot.world === 'tunnel' || shot.world === 'city';
    const targetX = road ? ox : u - shot.direction * (.33 + .43 * fx.width);
    const targetY = road ? oy : y + bend;
    const theta = Math.atan2(targetY - y, targetX - u);
    const unison = (player.patch.unison ?? 1) - 1;
    const copies = primary ? 2 + Number(fx.chorus > .05 || unison > 0) : 1;
    for (const side of [-1, 1]) for (let i = 0; i < copies; i++) {
      const x = u + span * side * .72, level = bright * strength * (primary ? .74 : .39) / (1 + i);
      const curl = bend + side * (.043 + fx.dispersion * .05 + i * (.028 + fx.chorus * .062));
      lines.push(x, y, depth * 1.25, .002 + size * .024,
        targetX, targetY, phase - t * 3 + i * .52 + fx.frequency / 340, theta, ...c, level,
        curl, 0, 5 + 6 * fx.fold + unison * .12, 0, 0, 0, 0, 1);
    }
    // Delay taps propagate sideways. A room return persists after the key
    // releases. A cloud send breaks it into slower, freestanding grains.
    const spread = .46 + room * (.54 + f.buses.space.size * .01) + .17 * fx.width;
    for (const side of [-1, 1]) {
      const tap = echo * bright * (1 + .88 * player.echoSide * side);
      dot(u + span * spread * side, y, depth * .99, span * 1.31, span * .16, p.roll, c, tap * 1.32);
      dot(u + span * 1.38 * side, y, depth * 1.23, span * 1.9, span * .76, p.roll, c, room * bright * .32);
    }
    if (primary || icon.pad || fx.ring > .1) {
      const length = 1.64 + fx.ring * 2.3 + clamp(energy) * .95;
      const alpha = .14 + strength * .81 + echo;
      const spin = beat * (icon.pad ? -.48 : .85) + phase + Math.sin(phase + t) * fx.rotary;
      const angle = p.roll + .28 * Math.sin(phase + .21 * t) + player.height * .26;
      for (const side of [-1, 1]) {
        const phi = spin + (side > 0 ? Math.PI : 0);
        lines.push(u, y, depth, size * .014 + .0016,
          span * (1.28 + .14 * echo + fx.ringHz * fx.ring * .00024), .49 + .21 * Math.sin(t + phase), phi, angle,
          ...c, alpha * bright, 0, 0, length, .8, 2, fx.fold, phase, 1.19);
      }
    }
    // A held chord has several independent lights. Pitch class picks an
    // angle, register sets the orbit, and slides travel between positions.
    const tonic = f.chord?.root;
    for (const s of strikes) {
      if (sparks.length >= sparkLimit || lines.length >= ribbonLimit) break;
      const percussion = s.lane != null;
      const root = (s.pitch / 12) * tau + phase;
      if (!percussion && s.held > .01) {
        const a = root + t * .56;
        const radius = span * (1.28 + .46 * clamp((s.pitch - 25) / 70));
        const x = u + radius * Math.cos(a), py = y + radius * Math.sin(a);
        const glow = s.held * s.vel * fx.level * bright;
        const width = Math.max(.0019, size * (primary ? .012 : .022));
        dot(x, py, depth * .88, width, width, a, c, glow * 1.8, 1);
        dot(x, py, depth * .89, width * 4, width * 4, a, c, glow * .24);
        if (Math.round(s.pitch) % 12 === tonic) dot(x, py, depth * .87, width * 8, width * 5, p.roll, c, glow, 2);
      }
      if (s.age > .46) continue;
      const age = s.age / .46, ease = 1 - (1 - age) ** 3;
      const drum = ['k', 's', 'sn', 'c'].includes(s.lane);
      const flash = s.vel * bright * (1 - age) ** 2;
      if (drum || primary && !percussion) {
        const radius = span * (.94 + (drum ? 1.85 : .72) * ease);
        lines.push(u, y, depth * 1.12, .0024 + size * .011, radius,
          drum ? .83 : .92, root, p.roll, ...c, flash * .89, 0, 0, tau, .5, 2, fx.ring, phase, 1.1);
      }
      const cloud = f.buses.cloud;
      const n = (drum ? 19 : percussion ? 5 : primary ? 17 : 7) + Math.floor(s.cloud * (9 + cloud.dens * .19));
      for (let j = 0; j < n; j++) {
        const index = (s.index * 32 + j) * 3 + icon.seed;
        const a = seed(index), b = seed(index + 1), r = seed(index + 2);
        const theta = root + tau * a, drift = Math.sin(phase + r * tau + 4 * age);
        const distance = span * (.76 + ease * (.52 + b * 1.36));
        const x = u + Math.cos(theta) * distance + age * age * drift * size * s.cloud * (.5 + cloud.spread * .01);
        const py = y + Math.sin(theta) * distance + age * (.38 * fx.lift - .21 * age + s.cloud * cloud.pitch * .05) * span;
        const z = depth * (.91 + (r - .5) * age * .33);
        const width = .0013 + (.015 + .018 * fx.crush) * size * b;
        const stretch = (percussion ? .009 : .004) * b * (1 - ease);
        dot(x, py, z, width + stretch, width * .72, theta, c, flash * (.51 + b), fx.crush > .15 ? 3 : 1);
        if (a < .14) dot(x, py, z, width * 6, width * 3, theta, c, flash * .52, 2);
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
    draw(places, frame, shot, aspect, motion) {
      sparks.length = lines.length = 0;
      air(frame, shot, aspect, motion);
      for (const p of places) illuminate(p, frame, shot, motion);
      if (motion) relay(places, frame);
      if (lines.length > ribbonLimit) lines.length = ribbonLimit;
      points.set(sparks); ribbons.set(lines);
    },
    dispose() { points.dispose(); ribbons.dispose(); },
  };
}
