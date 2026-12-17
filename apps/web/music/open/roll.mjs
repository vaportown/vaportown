// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The piano roll. Time runs toward the listener and pitch runs across; a note
// sounds as it crosses the bright line above the keyboard. Nothing about the
// sound is shown anywhere else: every effect on a part is drawn on its notes.
//
//   solid bar            a held note               head with a fading tail   a note left to ring
//   round pad            a drum hit                grey, soft edges          low-pass filter closed
//   hollow outline       high-pass filter          hot jagged edge           drive
//   broken into blocks   bit crusher               wavy sides                tremolo
//   dashes               stutter                   pinched on each beat      ducking under the kick
//   faint side copies    chorus                    moving diagonal stripes   phaser, flanger
//   bright on one side   panned                    sparks around it          granular cloud
//   outlines after it    echo repeats              smoke above the line      reverb
//   white rim            new or changed here       dashed outline            what just dropped out
import * as T from '../runtime/three.mjs';
import {describeSound, describeBuses, sceneTime, sceneChanges, lanes as laneNames} from '../index.mjs';
import {partColours, cssColour as css, closed, opened} from './part-art.mjs';
import {changeLabel} from './text.mjs';
import {batch} from './stage.mjs';
import {lyricLines, lyricWindow, placeLyrics} from './live-lines.mjs';

const padDepth = 1.75;                               // drum pads are long enough to carry their names
const speed = 4;                                     // world units per second of music
const laneOrder = ['k', 's', 'c', 'r', 'h', 'o', 'p', 'lt', 'mt', 'ht', 'rd', 'rb', 'cr', 'sh', 'tb', 'cb', 'cl', 'wb', 'tr', 'cgl', 'cgh', 'bgl', 'bgh', 'gu', 'sn', 'tk'];

const head = `precision highp float;
uniform mat4 projectionMatrix, modelViewMatrix;
uniform float uNow, uSpeed, uClock, uFocus, uFar, uPixel;`;

const noteVS = head + `
attribute vec3 position;
attribute vec4 a0, a1, a2, a3, a4, a5, a6;
varying vec2 vP; varying vec4 vInk, vFx, vMod, vKind, vBeat, vMore; varying vec3 vSize; varying float vT, vFade, vPx;
const float margin = 1.9;
void main() {
  float tt = a0.y + position.y * a0.z;
  vec4 view = modelViewMatrix * vec4(a0.x + position.x * a0.w * margin, a5.x, -(tt - uNow) * uSpeed, 1.);
  gl_Position = projectionMatrix * view;
  vP = vec2(position.x * a0.w * margin, position.y * a0.z * uSpeed);     // world units from the note's centre line and from its head
  vSize = vec3(a0.w * .5, a0.z * uSpeed, a0.y);
  vT = tt; vInk = a1; vFx = a2; vMod = a3; vKind = a4; vBeat = a5; vMore = a6;
  vFade = 1. - smoothstep(uFar * .55, uFar, -view.z);
  vPx = uPixel * gl_Position.w;                                            // world units covered by one pixel here
}`;
const noteFS = head + `
varying vec2 vP; varying vec4 vInk, vFx, vMod, vKind, vBeat, vMore; varying vec3 vSize; varying float vT, vFade, vPx;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  if (vT < uNow) discard;                                 // a note is used up as it crosses the line
  float half0 = vSize.x, len = vSize.y, t0 = vSize.z, kind = vKind.x;
  float lp = vFx.x, hp = vFx.y, drive = vFx.z, crush = vFx.w;
  float rate = vMod.x, depth = vMod.y, cho = vMod.z, duck = vMod.w;
  float px = vP.x, py = vP.y, ax = abs(px);
  float soft = vPx * (1.2 + lp * 7.);
  vec3 col = vInk.rgb; float alpha = 0.;
  if (kind > 1.5 && kind < 2.5) {                         // a drum hit: a rimmed pad sized by how hard it is struck
    float r = length(vec2(px / half0, (py - len * .5) / (len * .5)));
    float aa = max(2.2 * vPx / half0, .06);
    float body = 1. - smoothstep(1. - aa, 1., r);
    float rim = (1. - smoothstep(.08, .08 + aa, abs(r - .76))) * body;
    float core = (1. - smoothstep(.32, .32 + aa, r)) * .45;
    alpha = body * (.48 + .52 * vInk.a);
    col = col * (.45 + .55 * vInk.a + rim * .7 + core) + vec3(.22) * rim * vInk.a;
    alpha = mix(alpha, alpha * step(.3, fract(py / .07)), step(.01, crush));
  } else {
    float hw = half0;
    if (depth > 0. && depth < 1.5) hw *= 1. - depth * .45 * (.5 + .5 * sin(6.2832 * rate * vT));
    float beat = vBeat.z + (vT - t0) / max(.05, vBeat.y);
    hw *= 1. - duck * .6 * exp(-fract(beat) * 5.);
    hw += drive * half0 * .24 * (abs(fract(py * 3.2) - .5) * 2. - .5);
    float ex = hw - ax, ey = min(py, len - py);
    float corner = min(hw * .32, len * .35);
    float bevel = smoothstep(0., max(corner, .001), max(0., corner - ey)) * hw * .18;
    float exb = ex - bevel;
    float body = smoothstep(0., soft, exb) * smoothstep(0., soft, ey);
    float line = max(2.2 * vPx, half0 * .2);
    float inner = smoothstep(0., soft, exb - line) * smoothstep(0., soft, ey - line);
    float hollow = kind > 2.5 ? 1. : hp;
    float fill = body - inner * hollow * .92;
    if (crush > 0.) fill *= step(fract(py / .13), 1. - .4 * crush) * step(fract((px / half0 * .5 + .5) * 3.), 1. - .34 * crush);
    if (depth > 1.5) fill *= step(.5, fract(rate * vT));
    if (kind > .5 && kind < 1.5) fill *= .22 + 1.1 * exp(-py * 1.5);                  // ringing: bright head, fading tail
    if (kind > 3.5) fill *= step(.5, fract(py * 3.5)) * .7;                           // dropped out: dashes
    alpha = fill;
    float level = .5 + .7 * vInk.a;
    float u = clamp(px / max(hw, .001), -1., 1.);
    float sheen = max(0., 1. - u * u) * .22 + pow(max(0., 1. - abs(u + .42)), 5.) * .24;
    float edgeGlow = (body - inner) * .28;
    float attack = exp(-max(0., py) * 6.5) * .32;
    col = mix(col, vec3(dot(col, vec3(.3333))), lp * .7) * (1. - .45 * lp) * level;
    col = col * (.86 + sheen + edgeGlow + attack) + vec3(.14) * (sheen + attack) * (1. - lp * .6);
    col += vec3(1., .42, .08) * drive * (1. - smoothstep(0., line * 2.4, exb)) * body;
    float ringMod = vBeat.w;
    if (ringMod > 0.) col += vec3(.92, .38, .12) * ringMod * (body - inner) * (.5 + .5 * sin(py * 28. + uClock * 8.));
    float stripes = vMore.x;
    if (stripes > 0.) { float s = .5 + .5 * sin(6.2832 * (px / half0 * .7 + py * 1.5 - uClock * .7)); col *= 1. + stripes * (s - .5); alpha *= 1. - stripes * .4 * (1. - s); }
    col *= 1. + vKind.w * (px / half0) * .55;
    if (cho > 0.) {                                                                   // chorus: a faint copy either side
      float off = half0 * (1.25 + .5 * cho), copy = smoothstep(0., soft, half0 * .55 - abs(ax - off)) * smoothstep(0., soft, ey);
      alpha = max(alpha, copy * cho * .42);
    }
    float grain = vMore.y;
    if (grain > 0.) {
      float h = hash(floor(vec2(px, py) * 16.) + vMore.w);
      alpha = max(alpha, step(1. - grain * .3, h) * (.4 + .6 * sin(uClock * 7. + h * 50.)) * step(-len * .1, ey + len * .1) * .8);
    }
    float sounding = step(t0, uNow);
    float nearLine = exp(-max(0., vT - uNow) * 18.) * sounding;
    col = mix(col, mix(col * 1.15, vec3(1.), .32), sounding) + col * nearLine * .55 + vec3(.25) * nearLine;
    float rim = (body - inner) * vKind.z * (.65 + .35 * sin(uClock * 5.));
    col = mix(col, vec3(1.), rim * .85); alpha = max(alpha, rim);
  }
  float born = clamp((uClock - vKind.y) / 1.5, 0., 1.);
  alpha *= born * vMore.z * vFade;
  if (uFocus > -.5 && abs(vMore.w - uFocus) > .5) alpha *= .16;
  if (alpha < .004) discard;
  gl_FragColor = vec4(col, alpha);
}`;

// Reverb as smoke: each note leaves a plume above the line that lingers as long as the room does.
const plumeVS = head + `
attribute vec3 position;
attribute vec4 a0, a1;
varying vec2 vUV; varying vec4 vInk; varying float vAge;
void main() {
  float age = (uNow - a0.y) / max(.05, a0.z), on = step(0., age) * step(age, 1.);
  float w = a0.w * (1. + age * 2.6), h = (.7 + age * 3.4) * on;
  vec4 view = modelViewMatrix * vec4(a0.x + (position.x) * w, .05 + position.y * h + age * .8, .02, 1.);
  gl_Position = projectionMatrix * view;
  vUV = vec2(position.x * 2., position.y); vInk = a1; vAge = on > 0. ? age : 2.;
}`;
const plumeFS = head + `
varying vec2 vUV; varying vec4 vInk; varying float vAge;
void main() {
  if (vAge > 1.) discard;
  float wisp = .75 + .25 * sin(vUV.y * 9. - uClock * 1.3 + vUV.x * 4.);
  float shape = (1. - smoothstep(.15, 1., abs(vUV.x))) * smoothstep(0., .12, vUV.y) * (1. - smoothstep(.35, 1., vUV.y));
  float alpha = shape * wisp * vInk.a * (1. - vAge) * (1. - vAge);
  if (uFocus > -.5) alpha *= .5;
  gl_FragColor = vec4(vInk.rgb, alpha);
}`;

// Flat rectangles and words on the floor. Mode 0 runs along time for a duration, mode 1 is
// pinned to a moment with a fixed depth (a label), mode 2 does not move (the keyboard).
const rectVS = head + `
attribute vec3 position;
attribute vec4 a0, a1, a2, a3;
varying vec2 vUV; varying vec4 vInk; varying float vFade, vPast;
void main() {
  float mode = a2.x, z;
  if (mode < .5) z = -((a0.y + position.y * a0.w) - uNow) * uSpeed;
  else if (mode < 1.5) z = -(a0.y - uNow) * uSpeed - position.y * a0.w;
  else z = a0.y + (1. - position.y) * a0.w;
  vec4 view = modelViewMatrix * vec4(a0.x + position.x * a0.z, a2.y, z, 1.);
  gl_Position = projectionMatrix * view;
  vUV = vec2(position.x + .5, position.y); vInk = a1;
  vFade = mode > 1.5 ? 1. : 1. - smoothstep(uFar * .55, uFar, -view.z);
  vPast = mode > 1.5 ? 0. : step(0., z);
}`;
const rectFS = head + `
varying vec2 vUV; varying vec4 vInk; varying float vFade, vPast;
void main() {
  if (vPast > .5) discard;
  float alpha = vInk.a * vFade;
  if (alpha < .004) discard;
  gl_FragColor = vec4(vInk.rgb, alpha);
}`;

// Beveled piano keys, rimmed drum pads, and the strike rail at z = 0.
const boardVS = head + `
attribute vec3 position;
attribute vec4 a0, a1, a2;
varying vec2 vUV; varying vec4 vInk, vMeta;
void main() {
  float z = a0.y + (1. - position.y) * a0.w;
  float press = a2.x < 1.5 ? a1.a * .009 * (1. - position.y) : 0.;
  vec4 view = modelViewMatrix * vec4(a0.x + position.x * a0.z, a2.y - press, z, 1.);
  gl_Position = projectionMatrix * view;
  vUV = vec2(position.x * 2., position.y);
  vInk = a1; vMeta = a2;
}`;
const boardFS = head + `
varying vec2 vUV; varying vec4 vInk, vMeta;
float band(float x, float w) { return 1. - smoothstep(w, w + .03, abs(x)); }
void main() {
  float u = vUV.x, v = vUV.y, ax = abs(u), kind = vMeta.x, on = vInk.a;
  vec3 neon = vInk.rgb;
  if (kind > 2.5) {
    float core = 1. - smoothstep(.18, .92, abs(v - .5) * 2.);
    gl_FragColor = vec4(vInk.rgb, vInk.a * (.35 + .65 * core));
    return;
  }
  if (kind > 1.5) {
    // Tactile drum pad with a subtle rim and concentric groove; stays dark behind the lane label.
    vec2 p = vec2(u, (v - .5) * 2.);
    float r = length(p);
    float frame = 1. - smoothstep(.88, .98, max(ax, abs(p.y)));
    float rim = band(r - .76, .035);
    float groove = .5 + .5 * cos(r * 28.);
    vec3 col = vec3(.11, .115, .13) * (.72 + .28 * frame);
    col += vec3(.14, .16, .2) * rim * (.45 + .55 * abs(p.y));
    col += neon * on * (.26 + .16 * groove + .68 * exp(-3.4 * r)) * step(r, .84);
    col += neon * on * rim * .95;
    col += neon * on * band(v - .96, .025) * 1.1;
    gl_FragColor = vec4(col, 1.);
    return;
  }
  // Beveled piano key with specular sheen, subtle C-octave tick, and hot strike-line highlight.
  float black = kind;
  float edge = 1. - smoothstep(.78, .94, ax);
  float cap = smoothstep(.04, .1, v);
  float gleam = band(ax - .85, .035);
  float stripe = band(v - .08, .016);
  float spec = pow(.5 + .5 * cos(vMeta.w * 12. + v * 2.2), 6.);
  vec3 ivory = vec3(.34, .36, .41) * (.72 + .26 * edge + .18 * v + .16 * spec);
  vec3 ebony = vec3(.065, .072, .092) * (.76 + .24 * edge + .22 * spec);
  vec3 col = mix(ivory, ebony, black) * (.48 + .52 * cap);
  col *= .74 + .26 * smoothstep(.04, .22, 1. - v);
  col += vec3(.22, .23, .25) * stripe * (.5 + .5 * spec) * (1. - black * .65);
  col += mix(vec3(.14, .15, .18), vec3(.12, .13, .16), black) * gleam * (.35 + .65 * cap);
  if (vMeta.z > .5) col += vec3(.48, .34, .1) * band(v - .16, .014) * step(ax, .46);
  col = mix(col, neon * (.52 + .34 * edge + .85 * v * v + .22 * gleam), smoothstep(0., .72, on));
  col += neon * on * (gleam * .35 + 1.35 * band(v - .95, .028));
  col *= .14 + .86 * (1. - smoothstep(.93, 1., ax));
  gl_FragColor = vec4(col, 1.);
}`;

export function createRoll(canvas, stage3d) {
  const {renderer} = stage3d;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, .1, 600);
  const uniforms = {uNow: {value: 0}, uSpeed: {value: speed}, uClock: {value: 0}, uFocus: {value: -1}, uFar: {value: 60}, uPixel: {value: .002}};
  const floor = batch(scene, 4, rectVS, rectFS, uniforms, 0);
  const notes = batch(scene, 7, noteVS, noteFS, uniforms, 2);
  const board = batch(scene, 3, boardVS, boardFS, uniforms, 4);
  const plumes = batch(scene, 2, plumeVS, plumeFS, uniforms, 5, true);
  const layer = Object.assign(document.createElement('div'), {className: 'words'});
  layer.setAttribute('aria-hidden', 'true');
  canvas.after(layer);
  let stage = {left: -10, right: 10, rail: 3, keyW: .22, laneW: .6, px: 40, low: 36, high: 84, lanes: []}, keys = [], live = [], colours = [], performance = null;
  let yaw = 0, tilt = 0, width = 1, height = 1;

  // The camera looks down a long lens so lanes stay nearly parallel and a pitch can be read at any distance.
  // The line sits low in the picture; `inset` keeps the stage clear of the legend.
  const inset = {left: 0, right: 0, bottom: 0};
  function frameCamera() {
    const aspect = width / Math.max(1, height), fov = 30, tanV = Math.tan(fov * Math.PI / 360), tanH = tanV * aspect;
    camera.aspect = aspect; camera.fov = fov;
    // The stage, with its rail of words, fills whatever the legend and an open panel leave free; the keys end above the captions.
    const free = Math.max(.35, 1 - (inset.left + inset.right) / Math.max(1, width));
    const railRoom = width <= 420 ? 5.8 : width <= 720 ? 4.6 : stage.rail;
    const span = (stage.right - stage.left + railRoom + 1) / free, cx = stage.left - .5 - span * inset.left / Math.max(1, width) + span / 2;
    stage.px = width / span;
    const lineAt = Math.min(.86, Math.max(.5, (height - inset.bottom - padDepth * stage.px * .8 - 6) / Math.max(1, height)));
    const below = Math.atan((lineAt - .5) * 2 * tanV), pitch = (42 + tilt * 9) * Math.PI / 180;
    const depth = span / 2 / tanH, d = depth / Math.cos(below);
    const x = cx + Math.sin(yaw) * d * .5, y = d * Math.sin(pitch + below), z = d * Math.cos(pitch + below) * Math.cos(yaw);
    camera.position.set(x, y, z);
    camera.lookAt(cx, 0, z - y / Math.tan(pitch));
    camera.updateProjectionMatrix();
    uniforms.uFar.value = y / Math.tan(Math.max(.2, pitch - fov * Math.PI / 360)) * 1.25 + 4;
    uniforms.uPixel.value = 2 * tanV / Math.max(1, height);
  }
  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    width = w; height = h;
    stage3d.resize(w, h, ratio);
    frameCamera();
  }

  // Words are DOM text pinned to points on the floor: sharp at any size, and they shrink with distance like everything else.
  const point = new T.Vector3(), shown = new Map();
  let labels = [], lyrics = [];
  const captions = [];
  function place(x, z) {
    point.set(x, 0, z).applyMatrix4(camera.matrixWorldInverse);
    const depth = -point.z;
    point.applyMatrix4(camera.projectionMatrix);
    return [(point.x * .5 + .5) * width, (.5 - point.y * .5) * height, depth];
  }
  function paintLyrics(cues, now, reserved) {
    const bounds = {left: inset.left + 6, right: width - inset.right - 6, top: Math.max(64, height * .36), bottom: height - inset.bottom};
    const boxes = placeLyrics(cues, now, (pitch, ahead) => place(stage.pitchX(pitch), -ahead * speed), bounds, reserved);
    // Reuse a small set of labels. A long performance only adds data to the seek index.
    while (captions.length > boxes.length) captions.pop().remove();
    for (const [i, box] of boxes.entries()) {
      if (!captions[i]) {
        const span = document.createElement('span');
        span.className = 'lyric';
        layer.append(span); captions.push(span);
      }
      const span = captions[i], {cue, left, right, top} = box;
      if (span.textContent !== cue.word) span.textContent = cue.word;
      span.classList.toggle('sung', box.current);
      span.style.setProperty('--voice', css(colours[cue.part]));
      span.style.width = (right - left) + 'px';
      span.style.transform = `translate(${left}px,${top}px)`;
    }
  }
  function paintWords(now) {
    const far = uniforms.uFar.value, near = place(stage.right, 0)[2];
    const cues = lyrics.length ? lyricWindow(lyrics, now, uniforms.uFocus.value) : null;
    const reserved = cues?.length ? [] : null;
    for (const label of labels) {
      const heldScene = label.end != null && now > label.t && now < label.end - .6;
      const rawZ = -(label.t - now) * speed - label.lift;
      const z = label.fixed ? label.z : heldScene ? Math.min(.22, rawZ) : rawZ;
      // A caption about a change is only worth reading when the change is close; names and chords can be seen coming.
      const reach = far * (label.kind === 'change' ? .36 : .9);
      const [rawX, y, depth] = place(label.x, z);
      const scale = label.fixed ? 1 : Math.max(label.min ?? .5, Math.min(1.15, near / depth));
      const rawFade = label.fixed ? 1 : heldScene ? Math.min(1, (label.end - .6 - now) * 2) : Math.min(1, Math.max(0, (reach + z) / (far * .14))) * (z > 0 ? 1 - z / .25 : 1);
      const visible = label.fixed
        ? stage.laneW * stage.px >= 15
        : (heldScene || z < .25) && -z < reach && y >= 48 && (label.kind !== 'change' || rawFade >= .9);
      let element = shown.get(label);
      if (!visible) { if (element) { element.remove(); shown.delete(label); } continue; }
      if (!element) {
        element = document.createElement('span');
        element.textContent = label.text; element.className = label.kind; element.style.color = label.colour;
        if (label.sub) element.prepend(Object.assign(document.createElement('i'), {textContent: label.sub}));
        layer.append(element); shown.set(label, element);
      }
      const halfCentre = (label.text.length * 8 + 16) * scale * .5;
      // The mono scene names use 19 px on phones and 24 px elsewhere. Allow
      // a full column for each character without measuring DOM nodes per frame.
      const scene = label.kind.startsWith('scene');
      const columns = Math.max(label.text.length + (label.kind === 'scene written' ? 2 : 0), label.sub?.length ?? 0);
      const columnWidth = scene ? (width <= 720 ? 12 : 15) : 10;
      const maxRight = width - Math.max(columns * columnWidth, 44) * scale - 8;
      const x = label.fixed ? rawX : label.centre ? Math.max(halfCentre + 6, Math.min(rawX, width - halfCentre - 6)) : Math.max(8, Math.min(rawX, maxRight));
      const fade = label.kind === 'change' ? 1 : rawFade;
      element.style.opacity = fade.toFixed(2);
      element.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${scale.toFixed(3)}) ` + (label.fixed ? 'rotate(-90deg) translate(-50%,-50%)' : label.centre ? 'translate(-50%,-100%)' : 'translate(0,-100%)');
      if (reserved) {
        // Bound the mono text in screen pixels without forcing layout on every animation frame.
        const w = ((scene ? 16 : 10) * columns + 14) * scale;
        const left = label.centre ? x - w / 2 : x;
        reserved.push(label.fixed ? {left: x - 7, right: x + 7, top: y - w / 2, bottom: y + w / 2}
          : {left, right: left + w, top: y - (scene ? 50 : 21) * scale, bottom: y});
      }
    }
    if (cues) paintLyrics(cues, now, reserved);
  }
  function clearWords() {
    for (const element of shown.values()) element.remove();
    shown.clear();
    while (captions.length) captions.pop().remove();
  }

  /** Lay out a performance. Notes that begin at or after `bornFrom` seconds fade in from outlines. */
  function show(next, {bornFrom = Infinity, clock = 0} = {}) {
    performance = next;
    const {parts, events, sections, track} = next, sound = describeSound(next), buses = describeBuses(track);
    colours = partColours(parts);
    let low = 127, high = 0;
    const used = new Set();
    for (const e of events) {
      const part = parts[e.part];
      if (part.kind === 'kit') { if (!part.hidden) used.add(e.lane); }
      else if (part.kind === 'pitched') { if (e.pitch < low) low = e.pitch; if (e.pitch > high) high = e.pitch; }
    }
    if (low > high) { low = 48; high = 72; }
    while (high - low < 35) { low -= 1; high += 1; }
    low -= 2; high += 2;
    const keyW = 20 / (high - low + 1), lanes = laneOrder.filter(id => used.has(id)), laneW = Math.max(.58, keyW * 1.7);
    const x0 = -10, pitchX = p => x0 + (p - low + .5) * keyW, laneX = id => x0 - .7 - (lanes.indexOf(id) + .5) * laneW;
    stage = {left: lanes.length ? laneX(lanes.at(-1)) - laneW / 2 : x0, right: x0 + 20, rail: 3.2, keyW, low, high, lanes, laneW, pitchX, laneX};
    frameCamera();

    const N = [], P = [], F = [];
    labels = []; clearWords();
    lyrics = lyricLines(next);
    const sectionAt = events.map(e => e.section);
    const firstBar = sec => sec.start + (sec.end - sec.start) / Math.max(1, sec.bars);
    // What each part plays in the first bar of each section, to see what changes at a boundary.
    const signature = sections.map(() => parts.map(() => []));
    for (const e of events) {
      const at = e.section, sec = sections[at];
      if (e.t < firstBar(sec)) signature[at][e.part].push(Math.round((e.t - sec.start) * 24) + ':' + (e.lane ?? e.pitch));
    }
    const state = sections.map((sec, i) => parts.map((part, p) => {
      if (!i) return 0;
      const now = signature[i][p].join(' '), before = signature[i - 1][p].join(' ');
      return now === before ? 0 : !before ? 1 : !now ? -1 : 2;            // entered, left, or plays something new
    }));
    // Where each part sits across the stage in each section: the middle of what it plays there.
    const home = sections.map(() => parts.map(() => null)), sums = sections.map(() => parts.map(() => [0, 0]));
    events.forEach((e, index) => {
      const part = parts[e.part], x = part.kind === 'kit' ? (lanes.includes(e.lane) ? laneX(e.lane) : null) : part.kind === 'pitched' ? pitchX(e.pitch) : null;
      if (x != null && !part.hidden) { const sum = sums[sectionAt[index]][e.part]; sum[0] += x; sum[1]++; }
    });
    sums.forEach((row, i) => row.forEach(([sum, n], p) => { if (n) home[i][p] = sum / n; }));
    const push = (x, t, d, w, colour, level, fx, mod, kind, born, changed, pan, y, spb, phase, ringMod, stripes, grain, alpha, part) =>
      N.push(x, t, d, w, colour[0], colour[1], colour[2], level, fx[0], fx[1], fx[2], fx[3], mod[0], mod[1], mod[2], mod[3], kind, born, changed, pan, y, spb, phase, ringMod, stripes, grain, alpha, part);
    events.forEach((e, index) => {
      const part = parts[e.part];
      if (part.hidden) return;
      const at = sectionAt[index], sec = sections[at], colour = colours[e.part], spb = 60 / sec.tempo, y = .02 + e.part * .004;
      const table = sound[e.part][at], x01 = Math.min(1, Math.max(0, (e.t - sec.start) / Math.max(.01, sec.end - sec.start)));
      const fx = name => { const pair = table[name]; return pair ? pair[0] + (pair[1] - pair[0]) * x01 : 0; };
      const born = e.t >= bornFrom ? clock : -100;
      const changed = state[at][e.part] > 0 && e.t < firstBar(sec) ? 1 : 0;
      const volume = Math.min(1.25, Math.max(.3, 10 ** (fx('vol') / 20)));
      if (part.kind === 'field') { F.push((stage.left + stage.right) / 2, e.t, stage.right - stage.left, e.d, colour[0], colour[1], colour[2], .07, 0, .004, 0, 0, 0, 0, 0, 0); return; }
      const effects = [closed(fx('lp')), opened(fx('hp')), Math.min(1, (fx('drive') + fx('fold') * .5) / 70), Math.min(1, fx('crush') / 70)];
      const ringMod = Math.min(1, fx('ring') / 60);
      const stut = fx('stut'), trem = fx('trem');
      const mod = stut ? [4 / spb, 2, fx('cho') / 100, fx('duck') / 100] : [5.5, Math.min(1, trem / 60), Math.min(1, fx('cho') / 60), Math.min(1, fx('duck') / 60)];
      const stripes = Math.min(1, Math.max(fx('pha'), fx('fla'), fx('rotary')) / 60), grain = Math.min(1, fx('grain') / 50), pan = Math.max(-1, Math.min(1, fx('pan') / 100));
      const phase = (e.beat ?? 0) % 1;
      if (part.kind === 'kit') {
        if (!lanes.includes(e.lane)) return;
        push(laneX(e.lane), e.t, .085, laneW * (e.lane === 'k' ? .95 : .7), colour, e.vel, effects, mod, 2, born, changed, pan, y, spb, phase, ringMod, stripes, grain, volume, e.part);
      } else {
        const x = pitchX(e.pitch), w = keyW * .9, long = e.ring ? Math.max(e.d, .55) : e.d;
        push(x, e.t, long, w, colour, e.vel, effects, mod, e.ring ? 1 : 0, born, changed, pan, y, spb, phase, ringMod, stripes, grain, volume, e.part);
        // Echo: the repeats are drawn where they will sound.
        const send = fx('dly') / 100;
        if (send >= .08) {
          const gap = buses.echo.beats * spb, fb = Math.min(.9, (buses.echo.fb ?? 42) / 100);
          for (let k = 1, level = send * 1.4; k <= 4 && level > .1; k++, level *= fb)
            push(x + (buses.echo.ping === false ? 0 : (k % 2 ? 1 : -1) * keyW * .22), e.t + k * gap, Math.min(long, .32), w, colour, e.vel, [0, 0, 0, 0], [0, 0, 0, 0], 3, born, 0, 0, y, spb, 0, 0, 0, 0, Math.min(.8, level), e.part);
        }
        const room = fx('rev') / 100;
        if (room >= .08) {
          const life = Math.min(9, (buses.space.decay ?? 28) / 10 * (.4 + room)), strength = Math.min(.85, .1 + room * 1.5 * e.vel);
          for (let k = 0, steps = Math.min(48, 1 + Math.floor(e.d / .45)); k < steps; k++) P.push(x, e.t + k * .45, life, keyW * 1.6, colour[0], colour[1], colour[2], strength * (k ? .6 : 1));
        }
      }
      // What just stopped: one bar of the part's last pattern as dashes.
    });
    sections.forEach((sec, i) => parts.forEach((part, p) => {
      if (state[i][p] !== -1 || part.hidden || part.kind !== 'pitched') return;
      const before = sections[i - 1], bar = firstBar(before) - before.start;
      events.forEach((e, index) => {
        if (e.part !== p || sectionAt[index] !== i - 1 || e.t >= before.start + bar) return;
        push(pitchX(e.pitch), sec.start + (e.t - before.start), Math.min(e.d, bar), keyW * .9, colours[p], .5, [0, 0, 0, 0], [0, 0, 0, 0], 4, -100, 0, 0, .01, 1, 0, 0, 0, 0, .55, p);
      });
    }));

    // The floor: bars, beats, scene gates, and words for scenes, chords and changes.
    const ink = [.95, .95, .94], mid = (stage.left + stage.right) / 2, wide = stage.right - stage.left;
    sections.forEach((sec, i) => {
      const bar = (sec.end - sec.start) / Math.max(1, sec.bars);
      const [count, unit] = sec.meter;
      const beats = unit === 8 && count % 3 === 0 ? count / 3 : count;
      for (let b = 0; b < sec.bars; b++) {
        F.push(mid, sec.start + b * bar, wide, .012, ...ink, b ? .07 : .5, 0, .002, 0, 0, 0, 0, 0, 0);
        for (let q = 1; q < beats && bar / beats > .25; q++) F.push(mid, sceneTime((b + q / beats) * sec.beatsPerBar, sec, track), wide, .006, ...ink, .028, 0, .002, 0, 0, 0, 0, 0, 0);
      }
      const rail = stage.right + .45, written = sec.start >= bornFrom - .02;
      labels.push({kind: written ? 'scene written' : 'scene', text: sec.name, sub: sec.chords[0]?.name, t: sec.start, end: sec.end, x: rail, lift: .14, colour: css(ink), min: .55});
      // What changes here is written on the road just ahead of the gate, over the part it is about and in its colour.
      const changes = i ? sceneChanges(track, sections[i - 1].name, sec.name).filter(c => c.kind !== 'into' && c.kind !== 'harmony').slice(0, 6) : [];
      changes.forEach((change, n) => {
        const p = change.part ? parts.findIndex(part => part.id === change.part) : -1, x = p < 0 ? null : home[i][p] ?? home[i - 1][p];
        labels.push({kind: 'change', text: changeLabel(change), t: sec.start, x: x ?? rail, centre: x != null, lift: -(n + 1) * .66, colour: css(p < 0 ? ink : colours[p]), min: .62});
      });
      let last = sec.chords[0]?.name;
      for (const chord of sec.chords) {
        if (chord.name === last) continue;
        last = chord.name;
        labels.push({kind: 'chord', text: chord.name, t: chord.start, x: rail, lift: .12, colour: 'rgb(255 200 104)', min: .5});
      }
    });
    // Octave lines along the keys.
    for (let p = Math.ceil(low / 12) * 12; p <= high; p += 12) F.push(pitchX(p) - keyW / 2, 0, .012, next.seconds + 4, ...ink, .06, 0, .001, 0, 0, 0, 0, 0, 0);
    // Each drum pad carries the name of its lane.
    for (const id of lanes) labels.push({kind: 'pad', text: id === 'h' ? 'Hat' : laneNames[id]?.name ?? id, fixed: true, x: laneX(id), z: .06 + padDepth / 2, colour: ''});
    notes.set(N); plumes.set(P); floor.set(F);

    // The keyboard and the drum pads sit still at the line.
    keys = [];
    for (let p = low; p <= high; p++) keys.push({x: pitchX(p), w: keyW * .94, black: [1, 3, 6, 8, 10].includes(p % 12), pitch: p});
    for (const id of lanes) keys.push({x: laneX(id), w: laneW * .9, lane: id});
    live = keys.map(() => [0, 0, 0, 0]);
    cursor = 0;
    canvas.dataset.notes = String(events.length);
  }

  let cursor = 0;
  function paintBoard(now) {
    if (!performance) return;
    const {events, parts} = performance, B = [];
    if (cursor > events.length) cursor = events.length;
    // Light a key while one of its notes sounds.
    for (const cell of live) cell[3] *= .86;
    while (cursor > 0 && events[cursor - 1].t > now) cursor--;
    while (cursor < events.length && events[cursor].t <= now) cursor++;
    for (let i = cursor - 1; i >= 0 && i > cursor - 400; i--) {
      const e = events[i], part = parts[e.part];
      if (part.hidden || part.kind === 'field' || e.t + Math.max(e.d, .09) < now) continue;
      const index = part.kind === 'kit' ? keys.findIndex(k => k.lane === e.lane) : e.pitch - stage.low;
      if (index < 0 || index >= live.length) continue;
      const c = colours[e.part];
      live[index] = [c[0], c[1], c[2], 1];
    }
    B.push((stage.left + stage.right) / 2, -.045, stage.right - stage.left + .4, .09, 1, 1, 1, .92, 3, .03, 0, 0);
    const span = Math.max(1, stage.high - stage.low);
    keys.forEach((key, i) => {
      const lit = live[i], depth = key.lane ? padDepth : key.black ? .78 : 1.2;
      const kind = key.lane ? 2 : key.black ? 1 : 0;
      const octaveC = !key.lane && key.pitch % 12 === 0 ? 1 : 0;
      const pos = key.lane ? 0 : (key.pitch - stage.low) / span;
      B.push(key.x, .06, key.w, depth, lit[0], lit[1], lit[2], lit[3], kind, key.black ? .015 : .008, octaveC, pos);
    });
    board.set(B);
  }

  return {
    show,
    /** Draw one frame with the music at `now` seconds. */
    paint(now, clock) {
      uniforms.uNow.value = now; uniforms.uClock.value = clock;
      paintBoard(now);
      renderer.render(scene, camera);
      paintWords(now);
    },
    focus(part) { uniforms.uFocus.value = part ?? -1; },
    /** Keep the stage clear of whatever covers the left of the canvas, in CSS pixels. */
    inset({left = 0, right = 0, bottom = 0}) { if (inset.left !== left || inset.right !== right || inset.bottom !== bottom) { Object.assign(inset, {left, right, bottom}); frameCamera(); } },
    turn(dx, dy) { yaw = Math.max(-.6, Math.min(.6, yaw + dx)); tilt = Math.max(-1, Math.min(1.6, tilt + dy)); frameCamera(); },
    home() { yaw = 0; tilt = 0; frameCamera(); },
    colours: () => colours,
    resize,
    dispose() {
      for (const item of [floor, notes, board, plumes]) item.dispose();
      clearWords(); layer.remove();
    }
  };
}
