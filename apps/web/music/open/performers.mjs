// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from '../runtime/three.mjs';
import {batch} from './stage.mjs';
import {smooth, tau} from './motion.mjs';

const vertex = `
precision highp float;
uniform mat4 projectionMatrix;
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
  paint=a4;
  material=vec4(a1.w,a2.w,a3.w,a6.x);
  fx=a5;
  panelData=a6;
}`;

const fragment = `
precision highp float;
uniform vec3 keyLight, fillLight;
varying vec3 n, v, local;
varying vec4 paint, material, fx, panelData;
float strip(float x, float w) { return 1.-smoothstep(w,w+.046,abs(x)); }
void main(){
  vec3 N=normalize(n), V=normalize(-v);
  vec3 base=paint.rgb;
  float type=material.x, emission=material.y, activity=paint.w;
  vec3 bs=abs(local);
  float dist=max(min(bs.x,bs.y),max(min(bs.y,bs.z),min(bs.x,bs.z)));
  float seam=smoothstep(.35,.49,dist);
  // A slight crown bends the reflections toward the rim of each tile.
  vec3 R=reflect(-V,normalize(N+.17*local));
  float f=1.-max(0.,dot(N,V)), edge=f*f*f;
  float phase=fx.w+panelData.y*.46;
  float environment=.52+.48*sin(phase*.48);
  vec3 L=normalize(vec3(-.55,.93,.38+.31*environment));
  float diffuse=.042+.39*max(0.,dot(N,L))+.029*(.5+.5*N.y);
  vec3 tint=mix(vec3(.77,.89,1.),base,.39);
  // Soft boxes above the stage and a continuous strip along either side
  // move through the reflection as the performer banks.
  float q=R.y+.27*R.x;
  float panel=strip(q-.57,.09) + .37*strip(R.x-.085*R.y+.81,.067);
  float seamLight=strip(q-.42,.005);
  float sun=pow(max(0.,dot(R,L)),60.);
  vec3 spec=tint*(panel*.98+sun*3.3+.53*seamLight);
  spec+=keyLight*(strip(R.x-.83,.042)*1.85+max(0.,R.x)*.12);
  spec+=fillLight*(strip(R.y+.73,.075)*1.3+.135*max(0.,-R.y));
  spec+=mix(fillLight,keyLight,.5+.5*N.x)*(.01+edge*1.9);
  float ao=1.-.7*smoothstep(.21,.46,dist);
  float illuminance=.27+activity*.65+emission;
  vec3 col=base*(diffuse+.044+.13*illuminance)*(.4+.6*ao);
  col+=spec*(.24+.61*seam+edge);
  col+=base*(.04+activity*.22+emission*.31)*(1.-fx.x*.81);
  // A smoked enamel inset has a hairline metal bezel. A travelling
  // interference band follows the pitch and phase of each part.
  float bezel=1.-smoothstep(.005,.015,abs(dist-.395));
  float interior=1.-smoothstep(.391,.416,dist);
  float band=.5+.5*cos(local.y*5.+local.x*2.+phase);
  float sweep=pow(band,6.);
  vec3 foil=mix(base,fillLight,.19+.16*sin(phase));
  if(type<.5){
    float filaments=abs(sin((local.x+.4*local.y)*17.+phase));
    col*=.48+.49*interior;
    col+=spec*(.11+.25*bezel);
    col+=mix(keyLight,tint,.43)*fx.y*seam*(.055+.42*filaments);
    col+=foil * interior * (.03+.16*activity+.17*panelData.z) * sweep;
    col+=bezel*(base+.18*tint)*(.1+.36*activity+.25*fx.z+.14*band);
    col*=1.-fx.z*.51*interior;
    col+=mix(fillLight,keyLight,environment)*(.031+.12*edge)*band;
  }else if(type<1.5){
    col=base*.007+vec3(.004,.005,.009)*diffuse+spec*(.22+edge*.8);
    col+=base*.075*bezel;
  }else if(type<2.5){
    col=(tint+.14)*emission*(.77+.23*max(0.,N.z));
  }else{
    col=base*.025+spec*.24+vec3(.005,.008,.018);
    col+=.49*base*edge;
  }
  col*=material.z;
  col*=.5+.5*material.w;
  col+=mix(fillLight,keyLight,.46) * panelData.w * .026;
  gl_FragColor=vec4(col,1.);
}`;

export function performers(scene, uniforms) {
  const box = new T.RoundedBoxGeometry(1, 1, 1, 2, .105);
  const shape = {vertices: box.attributes.position.array, normals: box.attributes.normal.array,
    indices: null, depth: true, solid: true};
  const blocks = batch(scene, 7, vertex, fragment, uniforms, 1, false, shape);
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
    const hue = voice.colour.map(c => c ** 3.16);
    const light = visibility * (.56 + energy * .52 + player.room * .54 + .45 * player.echo);
    const unit = size * depth / 5;
    const pulse = motion * (body - .45);
    const lift = motion * (.13 * Math.sin(beat * Math.PI + phase) + amp * .29);
    const distort = fx.drive + fx.fold * .52;
    const offset = motion * (fx.fold * .17 + (patch.warp ?? 0) * .086);
    const side = 1 + (fx.width - 1) * .5 * motion;
    const resonance = (patch.res ?? 0) * .42 + fx.resonance + fx.lift;
    const tone = 1 + .23 * fx.treble + .12 * fx.mid - .22 * fx.lowPass;
    const disperse = motion * fx.dispersion * Math.sin(t * 4 - phase + fx.frequency / 230);
    const fade = motion * smooth(.14, 2.88, tail);
    const angle = place.yaw + turn * 2.4, pitch = place.tilt + tilt * 2.2;
    const wide = 1 + .125 * pulse + .21 * (side - 1) + .06 * fx.bass * motion;
    const squash = 1 + .14 * pulse - (icon.drum || icon.bass ? .19 : .06) * amp;
    function cell(x, y0, z, w, h, d, type, glow, lit = 1, rotate = 0) {
      const close = 1 - fade * .88;
      rows.push(u * depth, y * depth, -1.45 * depth, unit,
        x * wide, y0 * squash, z, type,
        w * close, h * close, d * close, glow,
        pitch + fade * y0, angle + rotate + fade * x, place.roll, light * lit,
        ...hue, energy,
        fx.lowPass, distort, fx.highPass, t * 3 + phase,
        tone, 2 * y0 + x + .12 * (patch.detune ?? 0), resonance, depth - 1);
    }
    for (const {x, y: row, z, front} of icon.cells) {
      const sign = Math.sign(x), arm = Math.abs(x) === 2, tip = row === 2, foot = row === -2;
      const sideBeat = Math.sin(.5 * tau * beat + phase + sign * Math.PI / 2);
      const wing = arm ? motion * ((icon.pad ? .43 : .17) * Math.sin(t * 2.5 + phase + row * .52) + .21 * amp) : 0;
      const dx = x + sign * (wing + (arm ? .16 * side : 0) + fade * (2 + row * row)) + motion * fx.crush * .23 * Math.round(Math.sin(t * 13 + row * 4));
      const dy = row + (tip ? lift : foot ? sideBeat * motion * .24 : arm ? lift * .45 : 0) +
        fade * (row * 2 + Math.sin(phase + x + z)) + (icon.keys && foot ? amp * Math.cos(phase + x * x) * .4 : 0);
      const dz = z + (tip ? -.08 : 0) + (arm ? .15 * disperse + offset * Math.sin(beat * Math.PI + row + phase) : 0)
        + (foot ? motion * .21 * sideBeat : 0) + .6 * fade * (z + row);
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
    },
    dispose() { blocks.dispose(); },
  };
}
