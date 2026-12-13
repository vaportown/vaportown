// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {batch} from './stage.mjs';
import {smooth, tau} from './motion.mjs';
import {bounce} from './hall.mjs';
import {instruments} from './instruments.mjs';
import {wings} from './wings.mjs';
import {mouth, timbre} from './score-stage.mjs';
import {articulation, stringEnd} from './articulation.mjs';

const vertex = `
precision highp float;
uniform mat4 projectionMatrix;
uniform vec4 hall;
uniform vec2 skew;
uniform float lookingGlass;
attribute vec3 position, normal;
attribute vec4 a0, a1, a2, a3, a4, a5, a6;
varying vec3 n, v, local;
varying vec4 paint, material, fx, panelData;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 pose(vec3 p){
  p.yz = rot(a3.x)*p.yz;
  p.xz = rot(a3.y)*p.xz;
  p.xy = rot(a3.z)*p.xy;
  return p;
}
void main(){
  local=position;
  n=pose(normal / a2.xyz);
  v=a0.xyz + pose(a1.xyz + a2.xyz * position) * a0.w;
  gl_Position=projectionMatrix*vec4(v,1.);
  if(lookingGlass>.5){
    float y=-(hall.y+skew.y)*v.z/1.45-skew.y-.6*hall.w;
    gl_Position=projectionMatrix*vec4(-v.x,2.*y-v.y,v.z,1.);
  }
  paint=a4;
  material=vec4(a1.w,a2.w,a3.w,a6.x);
  fx=a5;
  panelData=a6;
}`;

const fragment = `
precision highp float;
uniform vec3 keyLight, fillLight;
uniform vec4 setLight;
uniform sampler2D photograph;
` + bounce.replaceAll('texture(', 'texture2D(') + `
uniform vec4 hall;
uniform vec2 skew;
varying vec3 n, v, local;
varying vec4 paint, material, fx, panelData;
float strip(float x, float w) { return 1.-smoothstep(w,w+.046,abs(x)); }
// Two rectangular lights reflected in a clear coat, over a coloured
// microfacet layer. Roughness follows the filter and the oscillator.
vec3 ggx(vec3 N, vec3 V, vec3 L, float rough, vec3 f0) {
  vec3 H=normalize(V+L);
  float a=rough*rough, a2=a*a;
  float nv=max(.001,dot(N,V)), nl=max(.0,dot(N,L));
  float nh=max(.0,dot(N,H)), vh=max(.0,dot(V,H));
  float d=nh*nh*(a2-1.)+1.;
  float distribution=a2/(3.14159*d*d);
  float visibility=.5/(.0001+nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  vec3 fresnel=f0+(1.-f0)*pow(1.-vh,5.);
  return min(vec3(5.),fresnel*distribution*visibility*nl);
}
void main(){
  vec3 N=normalize(n), V=normalize(-v);
  vec3 base=paint.rgb;
  float type=material.x, emission=material.y, activity=paint.w;
  vec3 bs=abs(local);
  float dist=max(min(bs.x,bs.y),max(min(bs.y,bs.z),min(bs.x,bs.z)));
  float seam=smoothstep(.35,.49,dist);
  // A slight crown bends the reflections toward the rim of each tile.
  vec3 polished=normalize(N+.34*local);
  vec3 R=reflect(-V,polished);
  float f=1.-max(0.,dot(N,V)), edge=f*f*f;
  float phase=fx.w+panelData.y*.46;
  float environment=.52+.48*sin(phase*.48);
  vec3 L=normalize(vec3(-.55,.93,.38+.31*environment));
  float diffuse=.017+.31*max(0.,dot(N,L))+.019*(.5+.5*N.y);
  vec3 tint=mix(vec3(.77,.89,1.),base,.39);
  // Soft boxes above the stage and a continuous strip along either side
  // move through the reflection as the performer banks.
  float q=R.y+.27*R.x;
  float panel=strip(q-.57,.09) + .37*strip(R.x-.085*R.y+.81,.067);
  float seamLight=strip(q-.42,.005);
  float sun=pow(max(0.,dot(R,L)),60.);
  vec3 spec=tint*(panel*.9+sun*2.1+.67*seamLight);
  spec+=keyLight*(strip(R.x-.83,.042)*1.85+max(0.,R.x)*.12);
  spec+=fillLight*(strip(R.y+.73,.075)*1.3+.135*max(0.,-R.y));
  spec+=mix(fillLight,keyLight,.5+.5*N.x)*(.01+edge*1.9);
  float ao=1.-.74*smoothstep(.21,.46,dist);
  float rough=clamp(.19+fx.x*.23+panelData.w*.15,.18,.65);
  float illuminance=.17+activity*.57+emission;
  vec3 iridescence=.54+.46*cos(1.5*R.x+9.*R.y+7.*f+phase*.48+vec3(0.,2.06,4.12));
  vec3 flake=mix(vec3(.17),base,.56)+.16*iridescence;
  vec3 wet=ggx(polished,V,L,rough,flake);
  wet+=ggx(polished,V,normalize(vec3(.72,.13,.72)),rough+.06,flake)*rightLamp;
  wet+=ggx(polished,V,normalize(vec3(-.68,-.42,.62)),rough+.05,flake)*leftLamp;
  spec+=wet*1.38+iridescence*iridescence*(.044+edge+panelData.w*.08);
  if(setLight.x>.5 && setLight.x<2.5){
    // A rough reflection of the actual window or canopy, separate from
    // the coloured lights moved by the current notes.
    vec2 tc=.5+R.xy*.43+local.xy*.07;
    vec3 room=texture2D(photograph,tc,rough*5.).rgb;
    spec*=.79;
    spec+=room*room*(.75+seam+edge*1.5);
    diffuse*=mix(.86,1.34,room.g);
  }
  vec3 col=base*(diffuse+.019+.087*illuminance)*(.32+.68*ao);
  vec3 point=vec3((v.xy+(hall.xy+skew)*v.z/1.45+skew)/hall.zw,2.*(-v.z/1.45-.8));
  col+=indirect(point)*(.073+.28*base)*ao;
  col+=spec*(.24+.61*seam+edge);
  col+=base*(.038+activity*.13+emission*.22)*(1.-fx.x*.81);
  // A smoked enamel inset has a hairline metal bezel. A travelling
  // interference band follows the pitch and phase of each part.
  float bezel=1.-smoothstep(.005,.015,abs(dist-.395));
  float interior=1.-smoothstep(.391,.416,dist);
  float band=.5+.5*cos(local.y*5.+local.x*2.+phase);
  float sweep=pow(band,6.);
  vec3 foil=mix(base,fillLight,.19+.16*sin(phase));
  if(type<.5){
    float filaments=abs(sin((local.x+.4*local.y)*17.+phase));
    col*=.23+.76*interior;
    col+=spec*(.062+.42*bezel);
    col+=mix(keyLight,tint,.43)*fx.y*seam*(.055+.42*filaments);
    col+=foil * interior * (.02+.14*activity+.12*panelData.z) * sweep;
    float lustre=pow(.5+.5*sin(phase*.48+local.y*6.+R.x*3.4),4.);
    col+=iridescence*iridescence*lustre*(.046+.28*seam+.14*activity);
    col+=tint*strip(dist-.448,.004)*.21*abs(R.x);
    col+=bezel*(base+.18*tint)*(.1+.36*activity+.25*fx.z+.14*band);
    col*=1.-fx.z*.51*interior;
    col+=mix(fillLight,keyLight,environment)*(.031+.12*edge)*band;
  }else if(type<1.5){
    col=base*.004+vec3(.004,.005,.009)*diffuse+spec*(.122+edge*.68);
    col+=base*.075*bezel;
  }else if(type<2.5){
    col=(tint+.14)*emission*(.77+.23*max(0.,N.z));
  }else{
    col=base*.018+spec*.17+vec3(.005,.008,.018);
    col+=.49*base*edge;
  }
  col*=material.z;
  col*=.5+.5*material.w;
  col+=mix(fillLight,keyLight,.46) * panelData.w * .009;
  gl_FragColor=vec4(col,1.);
}`;

export function performers(scene, uniforms, software) {
  // With no bevels Three returns an indexed cube, 12 triangles per voxel.
  const box = new T.RoundedBoxGeometry(1, 1, 1, software ? 0 : 2, .156);
  const shape = {vertices: box.attributes.position.array, normals: box.attributes.normal.array,
    indices: box.index, depth: true, solid: true};
  const blocks = batch(scene, 7, vertex, fragment, uniforms, 1, false, shape);
  const mounts = instruments(scene, uniforms, software);
  const membranes = wings(scene, uniforms);
  blocks.mesh.layers.enable(1);
  box.dispose();
  const rows = [];
  // Fit a featured silhouette, including the moving antennae and wings,
  // against the four planes of the visible window. Eye coordinates include
  // the nearest corners when a figure leans toward us.
  function frameFigure(place, first, aspect) {
    const w = aspect * .464, h = .464;
    let left = 0, right = 0, top = 0, bottom = 0;
    for (let i = first; i < rows.length; i += 28) {
      const a = rows[i + 12], b = rows[i + 13], c = rows[i + 14];
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
      for (let mask = 0; mask < 8; mask++) {
        const x = rows[i + 4] + (mask & 1 ? .5 : -.5) * rows[i + 8];
        const y = rows[i + 5] + (mask & 2 ? .5 : -.5) * rows[i + 9];
        const z = rows[i + 6] + (mask & 4 ? .5 : -.5) * rows[i + 10];
        const ty = y * ca - z * sa, tz = y * sa + z * ca;
        const tx = x * cb - tz * sb, dz = (x * sb + tz * cb) / 1.45;
        const dx = tx * cc - ty * sc, dy = tx * sc + ty * cc;
        left = Math.max(left, w * dz - dx);
        right = Math.max(right, w * dz + dx);
        top = Math.max(top, h * dz + dy);
        bottom = Math.max(bottom, h * dz - dy);
      }
    }
    const unit = Math.min(place.size / 5, 2 * w / (left + right), 2 * h / (bottom + top));
    place.size = unit * 5;
    place.u = Math.max(unit * left - w, Math.min(w - unit * right, place.u));
    place.y = Math.max(unit * bottom - h, Math.min(h - unit * top, place.y));
    for (let i = first; i < rows.length; i += 28) {
      rows[i] = place.u * place.depth;
      rows[i + 1] = place.y * place.depth;
      rows[i + 3] = unit * place.depth;
    }
  }
  function figure(place, frame, motion, turn, tilt) {
    const {player, icon, primary, depth, size, u, y, visibility} = place;
    const {voice, fx, energy, bounce, body, patch, height: noteHeight} = player;
    if (visibility < .001) return;
    const {beat, tail} = frame;
    const t = frame.t * motion, phase = icon.phase;
    const amp = bounce * motion;
    const hue = voice.ink;
    const light = visibility * (.56 + energy * .52 + player.room * .54 + .45 * player.echo);
    const unit = size * depth / 5;
    const pulse = motion * (body - .45);
    const lift = motion * (.13 * Math.sin(beat * Math.PI + phase) + amp * .29);
    const distort = fx.drive + fx.fold * .52;
    const offset = motion * (fx.fold * .17 + (patch.warp ?? 0) * .086);
    const side = 1 + (fx.width - 1) * .5 * motion;
    const resonance = (patch.res ?? 0) * .42 + fx.resonance + fx.lift;
    const tone = .84 + .23 * fx.treble + .12 * fx.mid - .22 * fx.lowPass + .21*Math.min(1,(patch.cutoff ?? 4900)/6000);
    const grain = timbre(patch) / 5;
    const disperse = motion * fx.dispersion * Math.sin(t * 4 - phase + fx.frequency / 230);
    const fade = motion * smooth(.14, 2.88, tail);
    const gesture = articulation(place, frame, motion);
    const angle = place.yaw + turn * 2.4, pitch = place.tilt + tilt * 2.2;
    const wide = 1 + .125 * pulse + .21 * (side - 1) + .06 * fx.bass * motion;
    const squash = 1 + .14 * pulse - (icon.drum || icon.bass ? .19 : .06) * amp;
    let spread = 0, spin = 0;
    function cell(x, y0, z, w, h, d, type, glow, lit = 1, rotate = 0) {
      const close = (1 - fade * .88) * (1 - .38 * spread);
      rows.push(u * depth, y * depth, -1.45 * depth, unit,
        x * wide, y0 * squash, z, type,
        w * close, h * close, d * close, glow + spread*.67,
        pitch + fade * y0 + .15*spin, angle + rotate + fade * x + spin, place.roll, light * lit,
        ...hue, energy,
        fx.lowPass, distort, fx.highPass, t * 3 + phase,
        tone, 2 * y0 + x + .12 * (patch.detune ?? 0), resonance, grain);
    }
    for (const {x, y: row, z, front} of icon.cells) {
      const sign = Math.sign(x), arm = Math.abs(x) === 2, tip = row === 2, foot = row === -2;
      const sideBeat = Math.sin(.5 * tau * beat + phase + sign * Math.PI / 2);
      const wing = arm ? motion * ((icon.pad ? .43 : .17) * Math.sin(t * 2.5 + phase + row * .52) + .21 * amp) : 0;
      let dx = x + sign * (wing + (arm ? .16 * side : 0) + fade * (2 + row * row)) + motion * fx.crush * .23 * Math.round(Math.sin(t * 13 + row * 4));
      let dy = row + (tip ? lift : foot ? sideBeat * motion * .24 : arm ? lift * .45 : 0) +
        fade * (row * 2 + Math.sin(phase + x + z)) + (icon.keys && foot ? amp * Math.cos(phase + x * x) * .4 : 0);
      let dz = z + (tip ? -.08 : 0) + (arm ? .15 * disperse + offset * Math.sin(beat * Math.PI + row + phase) : 0)
        + (foot ? motion * .21 * sideBeat : 0) + .6 * fade * (z + row);
      if (gesture) {
        const {kick, open, column, age} = gesture;
        const rank = Math.abs(column - x);
        const ripple = .5 + .5*Math.cos(7*age - 1.63*rank - row*.61);
        const rake = icon.strings || icon.keys;
        const travel = open*(rake ? .58+.37*ripple+.28/(1+rank) : .91+.12*ripple);
        spread = Math.min(1, travel);
        spin = (front ? .16 : -.27)*travel*sign;
        dx += travel*(x*(icon.bass ? .77 : kick ? .66 : .46) + sign*(arm ? .26 : .12));
        dy += travel*(row*(icon.bass ? .18 : icon.pad ? .49 : kick ? .65 : .39)
          + (rake && row > 0 ? .68*ripple : 0));
        dz += travel*(z*(kick || icon.bass ? 1.15 : .89) + (front ? .22 : -.29));
      }
      const glow = tip ? .13 + .58 * energy : front && arm ? .24 * energy : .014 * pulse;
      const breadth = arm && icon.bass ? 1.04 : tip && icon.lead ? .73 : icon.keys && foot ? .82 : .954;
      const height = tip ? icon.pad ? .58 : icon.lead ? 1.17 : .88 : foot ? icon.keys ? 1.18 : .8 : .944;
      const shell = !front && (tip || foot || arm || z < -.5) || (arm && row === 0) || (icon.drum && foot);
      cell(dx, dy, dz, breadth, height, .95, shell ? 1 : 0, glow, front ? 1 : .64, arm ? sign * offset : 0);
      if (front && icon.bass && arm && !tip) {
        // A bank of small level lights down each side of the sub.
        for (let i = -1; i <= 1; i++)
          cell(dx, dy + i * .19, dz + .48, .7, .074, .044, 2, .21 + 4 * smooth(.2 * i + .22, .2 * i + .58, energy));
      } else if (front && (tip || arm && row === 0 || foot && icon.bass)) {
        cell(dx, dy + (tip ? .12 : -.14), dz + .48, breadth * .63, .072, .045, 2, 1.8 + 4 * energy, 1, sign * offset);
      }
      if (front && arm && row === 0 && icon.drum) {
        cell(dx + sign * .49, dy, dz, .27, 1.74, 1.48, 3, 0);
        cell(dx + sign * .67, dy, dz, .19 + amp * .3, 1.16, 1.12, 0, energy);
        cell(dx + sign * .78, dy, dz, .06, .65, .58, 2, 1.4 + energy * 5);
      }
      if (front && arm && icon.pad && row !== 0) {
        const sweep = .27 * motion * Math.sin(phase + t * 2.2 + row);
        cell(dx + sign * .83, dy + sweep, dz - .52, .44, height * .72, .7, 0, energy);
        cell(dx + sign * 1.28, dy + sweep * 2, dz - .94, .23, height * .42, .42, 2, .42 + energy);
      }
      if (tip && front && icon.lead) {
        const mast = .4 + amp * .32;
        cell(dx, dy + .53 + mast * .5, dz, .06, mast, .06, 1, .5);
        cell(dx, dy + .57 + mast, dz, .16, .16, .16, 2, 1.9 + 6 * energy);
      }
    }
    spread = spin = 0;
    // Keep the frames rigid. Only the keys, hammers and strings move.
    const mount = (x, y, z, w, h, d, type = 0, glow = .04) => cell(x/wide, y/squash, z, w, h, d, type, glow);
    if (icon.bell) {
      mount(0,-.621,1.79,4.14,.172,.32);
      for (const x of [-1.47,0,1.47]) mount(x,-.659,1.844,.218,.368,.236,2,.84+energy);
    } else if (icon.strings) {
      mount(0, -1.51, 1.571, 3.8, 1.56, .1, 1);
      for (const sign of [-1,1]) {
        mount(2.014*sign, -1.15, 1.76, .217, 2.19, .31);
        mount(2.014*sign, .08, 1.78, .319, .24, .38, 2, 1.32 + energy);
      }
      mount(0,-.602,1.74,4.17,.16,.32);
      for (let i=-5; i<=5; i++) {
        const [x, y, z] = stringEnd(i);
        mount(x,y,1.799,.412,.196,.365);
        if (primary) for (const end of [-.6,y]) mount(x,end,z,.104,.105,.099,2,.81+energy);
      }
    } else if (voice.part.family === 'winds') {
      // A rack of graduated pipes, each stopped at its own pitch.
      for (let i=0; i<9; i++) {
        const h = 1.94-.134*i;
        const pressed = player.strikes.some(s => Math.round(s.pitch)%9 === i && s.held > .08);
        mount((i-4)*.45,-.54-h*.5,1.68,.399,h,.36);
        mount((i-4)*.45,-.54-h,1.71,.426,.147,.39,2,pressed ? 3.31 : .36);
      }
    } else if (icon.lead && voice.part.family !== 'brass') {
      mount(0, -1.35, 1.62, 3.98, 1.57, .34, 3);
    } else if (voice.part.family === 'mallets') {
      mount(0,-1.38,1.55,4.39,1.04,.22,1);
      for(let i=0;i<8;i++){
        const x = (i-3.5)*.53;
        const struck = player.strikes.find(s => Math.round(s.pitch)%8 === i);
        const hit = struck?.hit ?? 0;
        mount(x,-1.38-.24*hit*motion,1.78,.456,1.94-.143*i,.22,0,hit*3.1);
        mount(x,-1.37,1.903,.062,.067,.033,2,.48+hit);
      }
    } else if (icon.keys) {
      mount(0, -1.38, 1.52, 4.28, 1.67, .38, 1);
      const sounding = note => player.strikes.some(s => s.held > .11 && Math.round(s.pitch)%12 === note);
      for (const [i, pitch] of [0,2,4,5,7,9,11].entries()) {
        const x = (i-3)*.58, pressed = sounding(pitch);
        mount(x, -1.38, 1.78 - .12 * motion * Number(pressed), .552, 1.43, .16, 2, pressed ? 3.35 : .65);
        if (pitch !== 4 && pitch !== 11) mount(x+.29, -1.09, 1.98, .296, .832, .17, sounding(pitch+1) ? 2 : 1, 1.85);
      }
    } else if (icon.drum && icon.drumType === 3) {
      for (const sign of [-1, 1]) {
        mount(sign*1.9, .74, 1.15, .096, 3.48, .085, 3);
        mount(sign*1.9,1.55+amp*.72,1.61,.235,.28,.197,3);
      }
    } else if (voice.part.family === 'voice') {
      // Draw each syllable as two rows of light behind a mic grille.
      // A note crossing a scene boundary keeps the vowels it started with.
      const strike = player.strikes[0], note = strike && voice.notes[strike.index];
      const shape = note ? voice.patches[note.section] : patch;
      const level = strike ? motion * Math.min(1, strike.held * 1.48) : 0;
      const {width, height} = mouth(shape, note?.d ?? 0, strike?.age ?? 0, level);
      mount(0,-1.383,1.606,3.99,1.68,.32,3);
      mount(0,-1.383,1.784,3.75,1.55,.116,1);
      const half = primary ? 8 : 4;
      for (let i=-half; i<=half; i++) {
        const x = i/half;
        const y = height * Math.sqrt(1-x*x);
        for (const sign of [-1,1]) {
          if (sign < 0 && y < .044) continue;
          mount(x*width,-1.38+sign*y,1.889,.87*width/half,.137,.093,2,.72+2.73*energy);
        }
      }
      for (const sign of [-1,1]) {
        mount(sign*2.42,.17,.12,.53,1.73,1.96,3);
        mount(sign*2.74,.17,.12,.16,1.28,1.53,2,.52+1.6*energy);
      }
    } else if (icon.pad || voice.part.family === 'field') {
      // Resonators fan out as a chord blooms. Each tube lights up for its
      // own pitch class, including when several keys sound at once.
      mount(0,-1.39,1.55,4.31,1.64,.211,1);
      for (let i=0; i<12; i++) {
        const x = (i-5.5)*.337;
        const hit = player.strikes.find(s => Math.round(s.pitch)%12 === i);
        const active = hit ? hit.vel*Math.max(hit.held,hit.hit) : 0;
        const h = .422+.28*Math.cos(i*.71+phase+t*1.9)+.51*energy*motion+.57*motion*active;
        mount(x,-1.36,1.77,.217,Math.min(1.47,h),.142,2,.19+.46*energy+3.52*active);
      }
      for (const sign of [-1,1]) for (let i=0;i<4;i++) {
        const flutter = .46*motion*Math.sin(t*3.4+i*.94+phase)+body*motion*.72;
        const x = sign*(2.22+i*(.274+motion*.069*fx.width));
        mount(x, .3+flutter, -.26-i*.28, .203, 2.69-i*.37+flutter, .28,0,.24+energy);
        mount(x, 1.66+flutter*1.5-i*.185, -.26-i*.28,.247,.142,.31,2,.82+energy);
      }
    }
    // The face sits inside the gap in the middle row. Lids follow the
    // rhythm and close at the end of the sound's release.
    const blink = 1 - .83 * smooth(.87, 1, Math.cos(phase + beat * Math.PI / 4)) * motion;
    cell(0, 0, .17, 3.18, 1.035, 2.49, 3, 0);
    cell(0, 0, 1.434, 3.01, .792, .086, 1, 0);
    for (const x of [-1, 1]) {
      const lightX = x * (.83 + motion * .07 * Math.sin(phase + beat * .83)) + .1 * fx.pan * motion;
      const gaze = motion * .1 * noteHeight;
      const h = (icon.drum ? .22 : icon.bass ? .24 : .47) * (.89 + .21 * pulse) * blink;
      const w = icon.drum || icon.bass ? .57 : icon.pad ? .24 : .314;
      cell(lightX, gaze, 1.49, w, h, .095, 2, 3.9 + 7 * energy);
      if (primary) cell(lightX + x * .315, -.15, 1.488, .062, .067, .05, 2, .52 + energy);
    }
  }
  return {
    draw(places, frame, motion, turn, tilt, aspect) {
      rows.length = 0;
      for (const place of places) {
        const first = rows.length;
        figure(place, frame, motion, turn, tilt);
        if (place.primary && !frame.tail && rows.length > first) frameFigure(place, first, aspect);
      }
      blocks.set(rows);
      mounts.draw(places, frame, motion, turn, tilt);
      membranes.draw(places, frame, motion, turn, tilt, aspect);
    },
    dispose() { blocks.dispose(); mounts.dispose(); membranes.dispose(); },
  };
}
