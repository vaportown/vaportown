// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The score view: the piece laid out left to right like a printed score that moves. The playhead
// stands still a little left of centre and the music runs through it.
//
//   form ribbon      scenes, repeats (a scene name keeps its colour), key and tempo changes, how busy it is
//   bar ruler        bar numbers
//   chord track      each chord with its name and numeral, coloured by what it does in the key
//   words            vocal attacks in the part's colour, with the sung word held at the playhead
//   lanes            melody, harmony, bass, drums and texture; each part has its own colour
//                    rows in the key are lighter, rows of the sounding chord tinted; keys on the left light up
//   notes            brightness is how hard; a white dot is a colour tone, an outline a passing or
//                    neighbour note, hatching a note outside the key; a fading tail rings on;
//                    a curve is a glide; a bracket and a letter mark a melodic idea that returns
//   lane header      what is on each part in each scene: effects, and parts coming in or leaving
//   automation       filter and level curves where a part sweeps
//   minimap          the whole piece, with the window in view
//
// Drawn with WebGL 2 instancing. Everything is laid out once in `show` (and again on resize) into
// static buffers keyed by time; a frame sets a few uniforms, finds the visible run of each buffer
// by binary search, and writes a small overlay buffer. Text is drawn from a glyph atlas made from the
// site's own font at the screen's pixel density, so labels move with the music at no cost.
import {describeSound, sceneTime, theory} from '../index.mjs';
import {createScrubber, formatTime, barStarts} from './scrubber.mjs';
import {partColours} from './part-art.mjs';
import {drumName, lyricLines, scoreLyrics} from './live-lines.mjs';
import {chordTimeline, chordAt, classifyNotes, findMotifs, energyCurve, drumFigures, laneOf, laneKinds, tone, fnNames, toneNames} from './analysis.mjs';

// ---- palette
const bg = [.067, .068, .072];
const ink = [.93, .93, .91], muted = [.62, .62, .6], faint = [.42, .42, .42];
const fnColour = [[.4, .67, .96], [.5, .82, .58], [.98, .65, .34], [.72, .58, .99], [.97, .44, .58]];
const sceneHue = [[.56, .66, .86], [.86, .7, .5], [.55, .8, .72], [.84, .6, .78], [.76, .78, .52], [.62, .58, .9], [.88, .58, .54], [.5, .74, .86]];
const motifHue = [[1, .86, .55], [.55, .9, 1], [.85, .7, 1], [.7, 1, .7], [1, .7, .6], [.95, .95, .8]];
const laneTitle = {melody: 'MELODY', harmony: 'HARMONY', bass: 'BASS', drums: 'DRUMS', texture: 'TEXTURE'};
const drumOrder = ['rise', 'fall', 'rev', 'imp', 'nz', 'cr', 'rd', 'rb', 'o', 'h', 'p', 'sh', 'tb', 'tr', 'cb', 'wb', 'cl', 'gu', 'sn', 'bgh', 'bgl', 'cgh', 'cgl', 'ht', 'mt', 'lt', 'tk', 'r', 'c', 's', 'k'];
const drumShape = id => /^(k|lt|mt|ht|tk|cg|bg)/.test(id) ? 0 : /^(s|c|r|cl|sn|wb)$/.test(id) ? 1 : 2;      // round skins, square snaps, diamond metal
const sweepLanes = new Set(['rise', 'fall', 'rev', 'nz']);
const effectWords = {lp: 'filter', hp: 'thin', drive: 'drive', crush: 'crush', cho: 'chorus', pha: 'phaser', fla: 'flanger', rotary: 'rotary', trem: 'trem',
  stut: 'stutter', duck: 'duck', rev: 'verb', dly: 'echo', grain: 'cloud', wow: 'wow', apan: 'autopan'};
const K = {rect: 0, note: 1, hit: 2, laneBg: 3, grid: 4, area: 5, bracket: 6, echo: 7, glow: 8};

// ---- shaders
const shapeVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 s0; layout(location=2) in vec4 s1; layout(location=3) in vec4 s2; layout(location=4) in vec4 s3; layout(location=5) in vec4 s4;
uniform vec2 uRes; uniform float uNow, uPps, uX0, uMapL, uMapW, uSec;
out vec2 vLocal, vSize; out vec4 vCol, vK, vP, vE; out float vScreenX, vX1;
void main() {
  float mode = s4.z, kind = s2.x, x0, w;
  if (mode < .5) { x0 = uX0 + (s0.x - uNow) * uPps; w = s0.y * uPps; }
  else if (mode < 1.5) { x0 = uMapL + s0.x / uSec * uMapW; w = s0.y / uSec * uMapW; }
  else { x0 = s0.x; w = s0.y; }
  float y0 = s0.z, h = s0.w, pad = 1., extra = 0.;
  vX1 = x0 + w;
  if (kind == 1.) { w = max(w - .75, 2.); extra = s3.x * uPps; pad = 6.; }
  else if (kind == 2.) { x0 -= h * .5; w = h; pad = 6.; }
  else if (kind == 4.) { x0 -= .5; w = 1.; }
  else if (kind == 0. && mode < 1.5) w = max(w, s3.w);
  vec2 p = vec2(x0 - pad, y0 - pad) + aCorner * vec2(w + extra + 2. * pad, h + 2. * pad);
  vLocal = p - vec2(x0, y0); vSize = vec2(w, h); vScreenX = p.x;
  vCol = s1; vK = s2; vP = s3; vE = s4;
  gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.);
}`;
const shapeFS = `#version 300 es
precision highp float;
in vec2 vLocal, vSize; in vec4 vCol, vK, vP, vE; in float vScreenX, vX1;
uniform float uNow, uPps, uX0, uClock, uFocus; uniform vec3 uFn[5];
out vec4 outColor;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  int kind = int(vK.x + .5), flags = int(vK.w + .5);
  vec3 col = vCol.rgb; float a = 0.;
  vec2 c = vSize * .5, p = vLocal - c;
  float t0 = vE.w;                                                       // start time, for kinds that light up
  if (kind == 1) {                                                       // a pitched note
    float vel = vK.y, cls = vK.z, tail = vP.x * uPps, lp = vP.y, tEnd = vP.z;
    float r = min(c.y, 2.5), d = box(p, c, r);
    float body = clamp(.5 - d, 0., 1.);
    col *= mix(.5, 1.1, vel);
    col = mix(col, vec3(dot(col, vec3(.333))), lp * .65) * (1. - lp * .3);
    a = body * .95;
    if (cls > 2.5 && cls < 3.5) { float inner = clamp(.5 - (d + 1.25), 0., 1.); a = body - inner * .72; }   // passing or neighbour: outline
    if (cls > 3.5) { float s = step(.5, fract((vLocal.x + vLocal.y) / 4.)); a = body * mix(.42, 1., s); }  // chromatic: hatched
    if ((flags & 1) == 1) col = mix(col, vec3(1.), .55 * (1. - smoothstep(0., 3., vLocal.x)) * body);  // accent: a bright attack
    if ((flags & 4) == 4) { float dot_ = length(vec2(vLocal.x - c.x, vLocal.y + 2.6)) - 1.1; float s = clamp(.5 - dot_, 0., 1.); a = max(a, s * .9); col = mix(col, col * 1.2 + .15, s); }  // staccato: a dot above
    if (tail > 0. && vLocal.x > vSize.x) {                              // left to ring
      float u = (vLocal.x - vSize.x) / tail, th = c.y * .42;
      float td = max(abs(p.y) - th, 0.);
      a = max(a, clamp(.5 - td, 0., 1.) * (1. - u) * (1. - u) * .55 * step(u, 1.));
    }
    if (cls > 1.5 && cls < 2.5 && c.y >= 1.5) {                         // colour tone: a white dot at the head
      float dot_ = length(vec2(vLocal.x - min(3.2, c.x), p.y)) - min(1.5, c.y * .55);
      col = mix(col, vec3(1.), clamp(.5 - dot_, 0., 1.) * .95);
    }
    float sounding = step(t0, uNow) * step(uNow, tEnd);
    float fresh = sounding * (1. - clamp((uNow - t0) / .22, 0., 1.));
    col = mix(col, col * 1.3 + .1, sounding) + fresh * .45;
    float glow = sounding * exp(-max(d, 0.) / 2.) * step(0., d) * (.28 + fresh * .5);
    a = max(a, glow);
    a *= mix(.36, 1., smoothstep(uX0 - 3., uX0 + 1., vScreenX));          // what has been played sinks back
  } else if (kind == 2) {                                                // a drum hit
    float vel = vK.y, shape = vP.x, rr = c.x;
    float d = shape < .5 ? length(p) - rr : shape < 1.5 ? box(p, vec2(rr * .86), rr * .3) : (abs(p.x) + abs(p.y)) * .78 - rr * .82;
    float body = clamp(.5 - d, 0., 1.);
    a = body;
    if ((flags & 4) == 4) a = body - clamp(.5 - (d + 1.2), 0., 1.) * .85;     // ghost note: hollow
    if ((flags & 1) == 1) a = max(a, clamp(.5 - abs(d - 2.2), 0., 1.) * .7); // accent: a ring
    col *= mix(.55, 1.15, vel);
    float since = uNow - t0, flash = step(0., since) * (1. - clamp(since / .28, 0., 1.));
    col = mix(col, vec3(1.), flash * .6);
    a = max(a, flash * exp(-max(d, 0.) / 2.5) * step(0., d) * .7);
    a *= mix(.4, 1., smoothstep(uX0 - 3., uX0 + 1., vScreenX));
  } else if (kind == 3) {                                                // a lane: rows of the key and of the chord
    int scale = int(vP.x + .5), chord = int(vP.y + .5);
    float low = vP.z, row = vP.w;
    float fromBottom = vSize.y - vLocal.y, idx = floor(fromBottom / row);
    int pc = int(mod(low + idx, 12.));
    float inScale = float((scale >> pc) & 1), inChord = float((chord >> pc) & 1);
    float edge = fract(fromBottom / row);
    col = vCol.rgb + inScale * .028;
    col = mix(col, uFn[int(vE.x + .5)] * .5, inChord * .16);
    if (pc == 0) col += (1. - smoothstep(0., 1.2 / row, edge)) * .07;
    else if (row >= 5.) col -= (1. - smoothstep(0., .8 / row, edge)) * .012;
    float inside = step(0., vLocal.x) * step(vLocal.x, vSize.x) * step(0., vLocal.y) * step(vLocal.y, vSize.y);
    a = inside * vCol.a;
  } else if (kind == 4) {                                                // a grid line, shown when its spacing is wide enough
    float room = vP.x * uPps;
    a = clamp(.5 - abs(p.x) * 2. + .5, 0., 1.) * smoothstep(vP.y, vP.y * 2. + .001, room) * step(0., vLocal.y) * step(vLocal.y, vSize.y);
    a *= vCol.a;
  } else if (kind == 5) {                                                // a filled curve between two values
    float u = clamp(vLocal.x / max(vSize.x, .001), 0., 1.), v = mix(vP.x, vP.y, u) * vSize.y;
    float above = (vSize.y - vLocal.y) - v;
    float inside = step(0., vLocal.x) * step(vLocal.x, vSize.x) * step(vLocal.y, vSize.y);
    a = inside * (clamp(.5 - above, 0., 1.) * vCol.a + clamp(1. - abs(above + .5), 0., 1.) * vP.z);
  } else if (kind == 6) {                                                // a motif bracket
    float top = clamp(1. - abs(vLocal.y - .5), 0., 1.) * step(0., vLocal.x) * step(vLocal.x, vSize.x);
    float ticks = clamp(1. - min(abs(vLocal.x - .5), abs(vLocal.x - vSize.x + .5)), 0., 1.) * step(0., vLocal.y) * step(vLocal.y, vSize.y);
    a = max(top, ticks) * vCol.a;
  } else if (kind == 7) {                                                // an echo repeat: an outline
    float d = box(p, c, min(c.y, 2.));
    a = clamp(.5 - abs(d + .5), 0., 1.) * vCol.a;
    a *= mix(.5, 1., smoothstep(uX0 - 3., uX0 + 1., vScreenX));
  } else if (kind == 8) {                                                // a soft glow across x
    a = exp(-p.x * p.x / max(1., c.x * c.x) * 4.) * vCol.a * step(0., vLocal.y) * step(vLocal.y, vSize.y);
  } else {                                                               // a rounded rectangle
    float r = min(vP.x, min(c.x, c.y)), d = box(p, c, r);
    float body = clamp(.5 - d, 0., 1.);
    a = body * vCol.a;
    if ((flags & 2) == 2) a = clamp(.5 - abs(d + .5), 0., 1.) * vCol.a;
    if (vP.y > 0.) { float bar = step(vLocal.x, vP.y) * body; col = mix(col, col * 1.6 + .1, bar); a = max(a, bar * min(1., vCol.a * 4.)); }
    if ((flags & 1) == 1) { float on = step(t0, uNow) * step(uNow, vX1 > 0. ? vE.w + vP.z : 0.); a *= 1. + on * 1.2; col = mix(col, col * 1.3, on); }
  }
  if (uFocus > -.5 && vE.x > -.5 && kind != 3 && abs(vE.x - uFocus) > .5) a *= .16;
  if (vE.y > 0.) a *= clamp((uClock - vE.y) / 1.2, 0., 1.);
  if (a < .003) discard;
  outColor = vec4(col * a, a);
}`;

const segVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 g0; layout(location=2) in vec4 g1; layout(location=3) in vec4 g2;
uniform vec2 uRes; uniform float uNow, uPps, uX0, uMapL, uMapW, uSec;
out vec2 vA; out float vLen, vHw, vPart, vBorn, vSX; out vec4 vCol;
vec2 at(float t, float y, float mode) { return vec2(mode < .5 ? uX0 + (t - uNow) * uPps : mode < 1.5 ? uMapL + t / uSec * uMapW : t, y); }
void main() {
  vec2 a = at(g0.x, g0.y, g2.w), b = at(g0.z, g0.w, g2.w), d = b - a;
  float len = length(d); vec2 dir = len > .001 ? d / len : vec2(1., 0.), n = vec2(-dir.y, dir.x);
  float hw = g2.x * .5, ext = hw + 1.;
  float along = mix(-ext, len + ext, aCorner.x), across = mix(-ext, ext, aCorner.y);
  vec2 p = a + dir * along + n * across;
  vA = vec2(along, across); vLen = len; vHw = hw; vCol = g1; vPart = g2.y; vBorn = g2.z; vSX = p.x;
  gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.);
}`;
const segFS = `#version 300 es
precision highp float;
in vec2 vA; in float vLen, vHw, vPart, vBorn, vSX; in vec4 vCol;
uniform float uFocus, uClock, uX0;
out vec4 outColor;
void main() {
  float dx = max(-vA.x, 0.) + max(vA.x - vLen, 0.), d = length(vec2(dx, vA.y)) - vHw;
  float a = clamp(.5 - d, 0., 1.) * vCol.a;
  if (uFocus > -.5 && vPart > -.5 && abs(vPart - uFocus) > .5) a *= .16;
  if (vBorn > 0.) a *= clamp((uClock - vBorn) / 1.2, 0., 1.);
  if (a < .003) discard;
  outColor = vec4(vCol.rgb * a, a);
}`;

const glyphVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 q0; layout(location=2) in vec4 q1; layout(location=3) in vec4 q2; layout(location=4) in vec4 q3;
uniform vec2 uRes; uniform float uNow, uPps, uX0, uDpr, uPlotL; uniform vec4 uCell[3]; uniform vec2 uAtlas;
out vec2 vUV; out vec4 vCol; out float vVis, vPart, vBorn;
void main() {
  float t0 = q0.x, t1 = q0.y, width = q0.z, dx = q0.w, flags = q1.w, mode = q3.z, lead = q3.w;
  int size = int(q1.z + .5); vec4 cell = uCell[size];
  float lx, vis = 1.;
  if (mode > 1.5) lx = t0 + lead;
  else {
    float sx = uX0 + (t0 - uNow) * uPps, ex = uX0 + (t1 - uNow) * uPps;
    if (mod(flags, 2.) > .5) {                                           // sticky: rides the left edge while its span is in view
      float lo = sx + 3. + lead, hi = ex - 3. - width;
      float stick = max(uPlotL + 3. + lead, lo);
      lx = min(stick, hi);
      vis = smoothstep(0., 14., hi - stick + 8.);
    } else {
      lx = sx + lead;
      if (mod(floor(flags / 2.), 2.) > .5) vis = smoothstep(0., 6., ex - sx - width - 4.);
    }
  }
  vec2 sizePx = cell.xy / uDpr;
  vec2 p = vec2(floor((lx + dx) * uDpr + .5) / uDpr, floor(q1.x * uDpr + .5) / uDpr) + aCorner * sizePx;
  float idx = q1.y, col = mod(idx, cell.w), row = floor(idx / cell.w);
  vUV = (vec2(col * cell.x, cell.z + row * cell.y) + aCorner * cell.xy) / uAtlas;
  vCol = q2; vVis = vis; vPart = q3.x; vBorn = q3.y;
  gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.);
}`;
const glyphFS = `#version 300 es
precision highp float;
in vec2 vUV; in vec4 vCol; in float vVis, vPart, vBorn;
uniform sampler2D uTex; uniform float uFocus, uClock;
out vec4 outColor;
void main() {
  float a = texture(uTex, vUV).a * vCol.a * vVis;
  if (uFocus > -.5 && vPart > -.5 && abs(vPart - uFocus) > .5) a *= .3;
  if (vBorn > 0.) a *= clamp((uClock - vBorn) / 1.2, 0., 1.);
  if (a < .003) discard;
  outColor = vec4(vCol.rgb * a, a);
}`;

// ---- small GL helpers
function compile(gl, vs, fs) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('Score view shader: ' + gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Score view program: ' + gl.getProgramInfoLog(program));
  const uniforms = {}, count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) { const info = gl.getActiveUniform(program, i), name = info.name.replace(/\[0\]$/, ''); uniforms[name] = gl.getUniformLocation(program, info.name); }
  return {program, uniforms};
}

/** Rows of instance data, grown as needed, each with a time key for culling. */
// A row longer than this (a lane panel, an automation strip, a drone) is drawn every frame, so it cannot stretch every buffer's lookback to the whole piece.
const LONG = 8;

class Rows {
  constructor(width) { this.width = width; this.data = new Float32Array(width * 256); this.keys = new Float64Array(256); this.long = new Uint8Array(256); this.n = 0; this.lookback = 0; }
  push(key, span, ...values) {
    if (this.n === this.keys.length) {
      const data = new Float32Array(this.data.length * 2); data.set(this.data); this.data = data;
      const keys = new Float64Array(this.keys.length * 2); keys.set(this.keys); this.keys = keys;
      const long = new Uint8Array(this.long.length * 2); long.set(this.long); this.long = long;
    }
    this.data.set(values, this.n * this.width); this.keys[this.n++] = key;
    this.long[this.n - 1] = span > LONG ? 1 : 0;
    if (span <= LONG && span > this.lookback) this.lookback = span;
  }
  /** Sort rows by key so a time window is one contiguous run. */
  sorted() {
    const n = this.n, w = this.width, order = new Uint32Array(n);
    for (let i = 0; i < n; i++) order[i] = i;
    const keys = this.keys, long = this.long;
    // Long rows first, in the order they were written; then the rest by time.
    order.sort((a, b) => long[b] - long[a] || (long[a] ? a - b : keys[a] - keys[b] || a - b));
    let longCount = 0; for (let i = 0; i < n; i++) longCount += long[i];
    const data = new Float32Array(n * w), sortedKeys = new Float64Array(n);
    for (let i = 0; i < n; i++) { const j = order[i]; data.set(this.data.subarray(j * w, j * w + w), i * w); sortedKeys[i] = long[j] ? -Infinity : keys[j]; }
    return {data, keys: sortedKeys, n, longCount, lookback: this.lookback};
  }
}

function lowerBound(keys, n, value) { let lo = 0, hi = n; while (lo < hi) { const mid = (lo + hi) >> 1; if (keys[mid] < value) lo = mid + 1; else hi = mid; } return lo; }

export function createScoreView(canvas, {onSeek} = {}) {
  const gl = canvas.getContext('webgl2', {antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false});
  if (!gl) throw Error('WebGL 2 is not available');
  const main = canvas.parentElement;
  // Programs, buffers and the atlas texture are made here, and made again if the context is lost and comes back.
  const shapes = {}, segs = {}, glyphs = {};
  let quad = null, texture = null;
  function createResources() {
    Object.assign(shapes, compile(gl, shapeVS, shapeFS)); Object.assign(segs, compile(gl, segVS, segFS)); Object.assign(glyphs, compile(gl, glyphVS, glyphFS));
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    texture = gl.createTexture();
  }
  createResources();

  function layer(program, vec4s, dynamic = 0) {
    const stride = vec4s * 16;
    let vao = null, buffer = null;
    function init() {
      vao = gl.createVertexArray(); buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (let i = 0; i < vec4s; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribDivisor(1 + i, 1); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, stride, i * 16); }
      gl.bindVertexArray(null);
    }
    init();
    const run = (first, count) => {
      if (count <= 0) return;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (let i = 0; i < vec4s; i++) gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, stride, first * stride + i * 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    };
    const self = {program, stride, vec4s, keys: new Float64Array(0), n: 0, longCount: 0, lookback: 0, drawn: 0,
      data: dynamic ? new Float32Array(dynamic * vec4s * 4) : null,
      init() { init(); self.n = 0; self.longCount = 0; self.drawn = 0; },
      set({data, keys, n, longCount, lookback}) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        self.keys = keys; self.n = n; self.longCount = longCount; self.lookback = lookback;
      },
      /** Draw the long rows, then the rows whose time falls in [from, to]; `cull` false draws all. */
      draw(from, to, cull = true) {
        if (!cull) { self.drawn = self.n; run(0, self.n); return; }
        const long = self.longCount, first = Math.max(long, lowerBound(self.keys, self.n, from - self.lookback)), last = lowerBound(self.keys, self.n, to);
        self.drawn = long + Math.max(0, last - first);
        run(0, long);
        run(first, last - first);
      },
      /** Upload the first `count` rows of the dynamic array and draw them. */
      flush(count) {
        self.drawn = count;
        if (!count) return;
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, self.data.byteLength, gl.STREAM_DRAW);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, self.data, 0, count * vec4s * 4);
        for (let i = 0; i < vec4s; i++) gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, stride, i * 16);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      },
    };
    return self;
  }
  const L = {
    back: layer(shapes, 5), frame: layer(shapes, 5), notes: layer(shapes, 5), curves: layer(segs, 3),
    text: layer(glyphs, 4), fixedText: layer(glyphs, 4), overlay: layer(shapes, 5, 640), lyrics: layer(glyphs, 4),
  };
  const lyricRows = new Rows(16);

  // ---- the glyph atlas: the site's monospace face at this screen's pixel density
  const charset = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~♭♯°ø·–→↗↘′×♩−↑↓';
  const charIndex = new Map([...charset].map((c, i) => [c, i]));
  const sizes = [{px: 9, weight: 500}, {px: 10.5, weight: 600}, {px: 12, weight: 700}];
  let atlas = null;
  const family = () => getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() || 'ui-monospace, monospace';
  function buildAtlas(dpr) {
    const width = 1024, paper = document.createElement('canvas'), context = paper.getContext('2d');
    const metrics = sizes.map(({px, weight}) => {
      context.font = `${weight} ${px * dpr}px ${family()}`;
      const advance = context.measureText('M').width;
      const cellW = Math.ceil(advance) + 2, cellH = Math.ceil(px * dpr * 1.32) + 2, cols = Math.floor(width / cellW);
      return {px, weight, advance: advance / dpr, cellW, cellH, cols, rows: Math.ceil(charset.length / cols)};
    });
    let y = 0;
    for (const m of metrics) { m.y = y; y += m.rows * m.cellH; }
    paper.width = width; paper.height = 2 ** Math.ceil(Math.log2(Math.max(64, y)));
    context.fillStyle = '#fff'; context.textBaseline = 'middle';
    for (const m of metrics) {
      context.font = `${m.weight} ${m.px * dpr}px ${family()}`;
      [...charset].forEach((ch, i) => {
        const col = i % m.cols, row = Math.floor(i / m.cols);
        context.save();
        context.beginPath(); context.rect(col * m.cellW, m.y + row * m.cellH, m.cellW, m.cellH); context.clip();
        context.fillText(ch, col * m.cellW + 1, m.y + row * m.cellH + m.cellH / 2 + .5);
        context.restore();
      });
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    atlas = {dpr, metrics, width: paper.width, height: paper.height, cells: new Float32Array(metrics.flatMap(m => [m.cellW, m.cellH, m.y, m.cols]))};
  }
  const textWidth = (text, size) => [...text].length * atlas.metrics[size].advance;
  // A label: one glyph row per character. Sticky labels ride the left edge while their span shows.
  const label = (rows, str, t0, t1, y, size, colour, {sticky = false, roomy = false, lead = 0, part = -1, b = 0, mode = 0, align = 0} = {}) => {
    const w = textWidth(str, size), m = atlas.metrics[size];
    const offset = align === 1 ? -w / 2 : align === 2 ? -w : 0;
    let i = 0;
    for (const ch of str) {
      if (ch !== ' ') rows.push(mode === 0 ? t0 : 0, mode === 0 ? t1 - t0 : 0, t0, t1, w, i * m.advance, y, charIndex.get(ch) ?? charIndex.get('?'), size, (sticky ? 1 : 0) + (roomy ? 2 : 0), colour[0], colour[1], colour[2], colour[3] ?? 1, part, b, mode, lead + offset);
      i++;
    }
    return w;
  };
  const cy = (size) => -atlas.metrics[size].cellH / dpr / 2;             // offset to centre a line of type on y

  // ---- state
  let performance = null, colours = [], analysis = null, sound = [], built = null;
  let width = 1, height = 1, dpr = 1, dirty = true, active = true, focus = -1;
  const inset = {left: 0, right: 0, bottom: 0, top: 64, readout: 0, sidebar: 0};
  const view = {pps: 0, zoom: 1, tLeft: 0, x0: 0, span: 1, lastClock: 0, scrub: null, scrubUntil: 0, now: 0};
  const stats = {frames: 0, cpu: 0, worst: 0, build: 0, instances: 0};

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (w === width && h === height && ratio === dpr) return;
    width = w; height = h; dpr = ratio;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    dirty = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  // A change of pixel density alone (dragging the window to another screen, browser zoom) does not resize the canvas box.
  let densityQuery = null;
  function watchDensity() {
    densityQuery?.removeEventListener('change', onDensity);
    densityQuery = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`) ?? null;
    densityQuery?.addEventListener('change', onDensity);
  }
  function onDensity() { resize(); watchDensity(); }
  watchDensity();
  // If the GPU drops the context, stop drawing; when it comes back, make everything again and rebuild.
  let lost = false;
  function onLost(event) { event.preventDefault(); lost = true; }
  function onRestored() {
    lost = false;
    createResources();
    for (const l of Object.values(L)) l.init();
    atlas = null; dirty = true;
  }
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  document.fonts?.ready.then(() => { atlas = null; dirty = true; });

  // ---- layout: where each band sits, in CSS pixels
  function layout() {
    const phone = width <= 720 || inset.sidebar > 0;
    const left = (inset.sidebar || inset.left) + (phone ? 6 : 4), right = width - inset.right - (phone ? 6 : 14);
    const reserved = inset.readout ? inset.readout + 6 : 34;
    const top = inset.sidebar ? 6 : phone ? Math.max(inset.top + reserved, 150) : Math.max(inset.top, 60);
    const bottom = height - inset.bottom - 2;
    const gutter = phone ? 26 : 38, plotL = left + gutter, plotR = Math.max(plotL + 40, right);
    // When tools leave little room, Live score already shows the scene and bar.
    const compact = phone && (inset.sidebar || inset.readout) && bottom - top < 176;
    const ribbon = {y: top, h: compact ? 0 : phone ? 20 : 24};
    const ruler = {y: ribbon.y + ribbon.h + 1, h: compact ? 0 : 13};
    const chords = {y: ruler.y + ruler.h + 1, h: compact ? 15 : phone ? 26 : 30};
    const minimap = {h: 24}; minimap.y = bottom - minimap.h;
    const lanesBottom = minimap.y - 24;
    // On short screens keep chord names and give the numeral row to the words.
    const vocal = analysis.lyrics.length > 0 && lanesBottom - chords.y >= 52;
    if (vocal && lanesBottom - chords.y < 180) chords.h = 15;
    const lyrics = vocal ? {y: chords.y + chords.h + 2, h: 18} : null;
    const lanesTop = (lyrics ? lyrics.y + lyrics.h : chords.y + chords.h) + (phone ? 6 : 8);
    return {phone, left, right, top, bottom, gutter, plotL, plotR, plotW: plotR - plotL, ribbon, ruler, chords, lyrics, minimap, lanesTop, lanesBottom,
      kbW: phone ? 7 : 9, header: phone ? 0 : 13, strip: phone ? 11 : 22, playhead: phone ? .24 : .27};
  }

  /** Parts sorted into lanes, with the pitch range or drum rows each lane needs. */
  function planLanes(box) {
    const {parts, events, sections} = performance, lanes = [];
    for (const kind of laneKinds) {
      const members = parts.filter(p => !p.hidden && laneOf(p) === kind && (p.kind === 'kit' || p.kind === 'pitched' || p.kind === 'field'));
      if (!members.length) continue;
      const idx = new Set(members.map(p => p.index));
      const lane = {kind, parts: [...idx], low: 127, high: 0, rows: [], automation: []};
      for (const e of events) {
        if (!idx.has(e.part)) continue;
        if (kind === 'drums') { if (e.lane != null && !lane.rows.includes(e.lane)) lane.rows.push(e.lane); }
        else if (e.pitch != null) {
          lane.low = Math.min(lane.low, e.pitch, e.glideFrom ?? 127); lane.high = Math.max(lane.high, e.pitch, e.glideFrom ?? 0);
        }
      }
      if (kind === 'drums') {
        if (!lane.rows.length) continue;
        lane.rows.sort((a, b) => (drumOrder.indexOf(a) + 99) % 130 - (drumOrder.indexOf(b) + 99) % 130);
      } else if (kind !== 'texture') {
        if (lane.low > lane.high) continue;
        lane.low -= 1; lane.high += 1;
        while (lane.high - lane.low + 1 < (box.phone ? 10 : 13)) { lane.low--; if (lane.high - lane.low + 1 < 13) lane.high++; }
      }
      // Sweeps worth a curve: a filter or level that moves within a scene or between scenes.
      for (const p of lane.parts) for (const name of ['lp', 'vol']) {
        const values = sections.map((_, s) => sound[p]?.[s]?.[name] ?? null);
        const flat = values.every(v => !v || (v[0] === v[1] && JSON.stringify(v) === JSON.stringify(values.find(Boolean))));
        if (!flat && values.some(Boolean)) lane.automation.push({part: p, name});
      }
      lanes.push(lane);
    }
    // Share the height: a semitone is the same height in every pitched lane, drum rows a little taller.
    const avail = box.lanesBottom - box.lanesTop;
    let fixed = 0, weight = 0, drumRows = 0;
    for (const lane of lanes) {
      fixed += box.header + lane.automation.length * box.strip + (lane.automation.length ? 2 : 0) + (box.phone ? 5 : 7);
      if (lane.kind === 'texture') fixed += box.phone ? 8 : 12;
      else if (lane.kind === 'drums') drumRows += lane.rows.length;
      else weight += lane.high - lane.low + 1;
    }
    // On a short phone with notation open, keep notes above the scrubber even at the minimum row height.
    if (box.phone && (inset.sidebar || inset.readout) && fixed + (weight + drumRows) * .5 > avail) {
      for (const lane of lanes) if (lane.automation.length) {
        fixed -= lane.automation.length * box.strip + 2;
        lane.automation = [];
      }
    }
    // Drum rows carry names, so they keep a readable height; pitched lanes share what is left.
    const first = (avail - fixed) / Math.max(1, weight + drumRows * 1.7);
    // In a short viewport, compress the rows before they overlap the seek control.
    const drumRow = Math.max(.5, Math.min(Math.max(box.phone ? 9 : 11, first * 1.7), box.phone ? 12 : 17,
      (avail - fixed - weight) / Math.max(1, drumRows)));
    const unit = Math.max(.5, Math.min(box.phone ? 8 : 13, (avail - fixed - drumRows * drumRow) / Math.max(1, weight)));
    let used = fixed;
    for (const lane of lanes) used += lane.kind === 'drums' ? lane.rows.length * drumRow : lane.kind === 'texture' ? 0 : (lane.high - lane.low + 1) * unit;
    const spare = Math.max(0, avail - used), gapExtra = lanes.length > 1 ? Math.min(18, spare / (lanes.length - 1)) : 0;
    let y = box.lanesTop + Math.max(0, (spare - gapExtra * (lanes.length - 1)) * .25);
    for (const lane of lanes) {
      lane.headerY = y; y += box.header;
      lane.row = lane.kind === 'drums' ? drumRow : unit;
      lane.h = lane.kind === 'drums' ? lane.rows.length * drumRow : lane.kind === 'texture' ? (box.phone ? 8 : 12) : (lane.high - lane.low + 1) * unit;
      lane.y = y; y += lane.h;
      if (lane.automation.length) { lane.stripY = y + 3; y += lane.automation.length * box.strip + 2; }
      y += (box.phone ? 5 : 7) + gapExtra;
    }
    return lanes;
  }

  // ---- build every static buffer for the current performance and size
  function build() {
    if (!performance || width < 2) return;
    const started = globalThis.performance.now();
    if (!atlas || atlas.dpr !== dpr) buildAtlas(dpr);
    const box = layout(), {events, parts, sections, seconds} = performance;
    const lanes = planLanes(box);
    const back = new Rows(20), frame = new Rows(20), notes = new Rows(20), curves = new Rows(12), text = new Rows(16), fixedText = new Rows(16);
    const born = t => (t >= bornFrom ? bornClock : 0);
    // A shape row: t, d, y, h | rgba | kind, vel, cls, flags | p0..p3 | part, born, mode, start.
    const shape = (rows, mode, t, d, y, h, rgba, kind = K.rect, p = [0, 0, 0, 0], extra = [0, 0, 0], part = -1, b = 0) =>
      rows.push(mode === 0 ? t : 0, mode === 0 ? d : 0, t, d, y, h, rgba[0], rgba[1], rgba[2], rgba[3], kind, extra[0], extra[1], extra[2], p[0], p[1], p[2], p[3], part, b, mode, t);
    const rgba = (c, a) => [c[0], c[1], c[2], a];

    // Frame: the gutter, the keyboards, lane titles, the minimap.
    shape(frame, 2, box.left, box.gutter - 2, box.lanesTop - 4, box.lanesBottom - box.lanesTop + 8, rgba(bg, 1));

    // Ribbon: scenes coloured by name, so a repeat reads as a repeat; key and tempo where they change.
    const names = [...new Set(sections.map(s => s.name))];
    const hueOf = name => sceneHue[names.indexOf(name) % sceneHue.length];
    const energy = analysis.energy;
    if (box.ribbon.h) for (let i = 0; i + 1 < energy.values.length && i * energy.step < seconds; i++) {
      const t = i * energy.step;
      shape(back, 0, t, Math.min(energy.step, seconds - t), box.ribbon.y + 2, box.ribbon.h - 3, [.85, .85, .85, .1], K.area, [energy.values[i] * .9, energy.values[i + 1] * .9, .28, 0], [0, 0, 0], -1, born(t));
    }
    if (box.ribbon.h) sections.forEach((sec, i) => {
      const hue = hueOf(sec.name), prev = sections[i - 1], b = born(sec.start);
      shape(back, 0, sec.start, sec.end - sec.start, box.ribbon.y, box.ribbon.h, rgba(hue, .1), K.rect, [2, 0, sec.end - sec.start, 2], [0, 0, 1], -1, b);
      shape(back, 0, sec.start, sec.end - sec.start, box.ribbon.y, 2, rgba(hue, .75), K.rect, [1, 0, sec.end - sec.start, 0], [0, 0, 0], -1, b);
      const repeat = sections.slice(0, i).filter(s => s.name === sec.name).length;
      const name = sec.name + (repeat ? ' ×' + (repeat + 1) : '');
      const nameW = label(text, name, sec.start, sec.end, box.ribbon.y + 4 + (box.ribbon.h - 4) / 2 + cy(2), 2, rgba(hue.map(v => v * .35 + .62), 1), {sticky: true, b});
      const changes = [];
      if (!prev || prev.keyLabel !== sec.keyLabel) changes.push(sec.keyLabel);
      if (!prev || prev.meter.join() !== sec.meter.join()) changes.push(sec.meter.join('/'));
      if (!prev || Math.round(prev.tempo) !== Math.round(sec.tempo)) changes.push('♩' + Math.round(sec.tempo));
      if (changes.length && !box.phone) {
        const meta = changes.join(' · '), metaW = textWidth(meta, 0);
        // Sticky after the name: the label is as wide as name and meta together, drawn from the meta's place.
        label(text, meta, sec.start, sec.end, box.ribbon.y + 4 + (box.ribbon.h - 4) / 2 + cy(0) + .5, 0, rgba(prev ? fnColour[2].map(v => v * .5 + .45) : muted, prev ? 1 : .9), {sticky: true, lead: nameW + 10, b});
        void metaW;
      }
    });

    // Bars, beats and the ruler.
    const plotTop = box.ruler.y, plotBottom = box.lanesBottom;
    sections.forEach(sec => {
      const bar = (sec.end - sec.start) / Math.max(1, sec.bars), perBar = sec.meter[0], beat = bar / perBar;
      for (let k = 0; k < sec.bars; k++) {
        const t = sec.start + k * bar, n = (sec.startBar ?? 0) + k + 1, b = born(t);
        const level = k === 0 ? 64 : 2 ** Math.min(6, Math.log2(((n - 1) & -(n - 1)) || 64));
        shape(back, 0, t, 0, box.ruler.y + (k ? 7 : 0), plotBottom - box.ruler.y - (k ? 7 : 0), k ? [1, 1, 1, .09] : [1, 1, 1, .2], K.grid, [k ? bar : 1e3, 6, 0, 0], [0, 0, 0], -1, b);
        for (let q = 1; q < perBar; q++) shape(back, 0, sceneTime((k + q / perBar) * sec.beatsPerBar, sec, performance.track), 0, box.chords.y + box.chords.h + 2, plotBottom - box.chords.y - box.chords.h - 2, [1, 1, 1, .035], K.grid, [beat, 9, 0, 0], [0, 0, 0], -1, b);
        const numW = textWidth(String(n), 0);
        if (box.ruler.h) label(text, String(n), t, t + bar * Math.min(level, 64), box.ruler.y + 6.5 + cy(0), 0, rgba(faint, k ? .95 : 1), {roomy: true, lead: 3, b});
        void numW;
      }
    });

    // Chord track.
    const chords = analysis.chords;
    chords.forEach(ch => {
      const c = fnColour[ch.fn], d = ch.end - ch.start, b = born(ch.start);
      shape(back, 0, ch.start, d, box.chords.y + 1, box.chords.h - 2, rgba(c, .13), K.rect, [3, 2, d, 3], [0, 0, 1], -1, b);
      const two = box.chords.h >= 26;
      const nameY = box.chords.y + (two ? 9 : box.chords.h / 2) + cy(1);
      label(text, ch.name, ch.start, ch.end, nameY, 1, rgba(c.map(v => v * .45 + .55), 1), {sticky: true, lead: 4, b});
      if (two && ch.roman) label(text, ch.roman, ch.start, ch.end, box.chords.y + 21 + cy(0), 0, rgba(c.map(v => v * .5 + .3), 1), {sticky: true, lead: 4, b});
    });
    if (box.lyrics) {
      const {y, h} = box.lyrics;
      shape(frame, 2, box.plotL, box.plotW, y, h, rgba(ink, .035));
      if (!box.phone) label(fixedText, 'Words', box.plotL - 4, 0, y + h / 2 + cy(0), 0, rgba(muted, 1), {mode: 2, align: 2});
    }

    // Lanes.
    const laneOfPart = new Map(), rowOfLane = [];
    for (const lane of lanes) for (const p of lane.parts) laneOfPart.set(p, lane);
    const pitchY = (lane, pitch) => lane.y + lane.h - (pitch - lane.low + .5) * lane.row;
    const drumY = (lane, id) => lane.y + (lane.rows.indexOf(id) + .5) * lane.row;
    const plays = sections.map(() => new Set());
    for (const e of events) plays[e.section]?.add(e.part);
    for (const lane of lanes) {
      const title = laneTitle[lane.kind];
      // Lane panels under the notes: for pitched lanes, one per chord, shaded by key and chord.
      if (lane.kind === 'drums' || lane.kind === 'texture') {
        shape(back, 0, 0, seconds, lane.y, lane.h, [.095, .096, .1, 1], K.rect, [2, 0, 0, 0]);
        if (lane.kind === 'drums') lane.rows.forEach((id, r) => {
          if (r % 2) shape(back, 0, 0, seconds, lane.y + r * lane.row, lane.row, [1, 1, 1, .018], K.rect);
          const short = box.phone ? (drumName[id] ?? id).slice(0, 3) : drumName[id] ?? id;
          if (lane.row >= 8) label(fixedText, short, box.plotL - 4, box.plotL - 4, drumY(lane, id) + cy(0), 0, rgba(muted, .9), {mode: 2, align: 2});
        });
      } else {
        for (const ch of chords) shape(back, 0, ch.start, ch.end - ch.start, lane.y, lane.h, [.088, .089, .094, 1], K.laneBg, [ch.scaleMask, ch.triadMask, lane.low, lane.row], [0, 0, 0], ch.fn, 0);
        // The keyboard edge, and C at each octave.
        const kx = box.plotL - box.kbW - 1;
        shape(frame, 2, kx, box.kbW, lane.y, lane.h, [.52, .52, .5, 1], K.rect, [1.5, 0, 0, 0]);
        for (let p = lane.low; p <= lane.high; p++) {
          const pc = ((p % 12) + 12) % 12, black = [1, 3, 6, 8, 10].includes(pc), y = pitchY(lane, p);
          if (black) shape(frame, 2, kx, box.kbW * .62, y - lane.row / 2 + .5, lane.row - 1, [.13, .13, .14, 1], K.rect, [1, 0, 0, 0]);
          else if ((pc === 4 || pc === 11) && lane.row >= 3) shape(frame, 2, kx, box.kbW, y - lane.row / 2 - .5, 1, [.25, .25, .25, 1]);
          if (p % 12 === 0 && lane.row * 12 >= 16) label(fixedText, 'C' + (p / 12 - 1), box.plotL - box.kbW - 4, 0, pitchY(lane, p) + cy(0), 0, rgba(faint, 1), {mode: 2, align: 2});
        }
      }
      // Header: the lane's name and its parts, then what each part has on in each scene.
      if (box.header) {
        let x = box.plotL + 2;
        x += label(fixedText, title, x, 0, lane.headerY + 6 + cy(0), 0, rgba(faint, 1), {mode: 2}) + 8;
        for (const p of lane.parts) x += label(fixedText, parts[p].id, x, 0, lane.headerY + 6 + cy(0), 0, rgba(colours[p], .95), {mode: 2, part: p}) + 7;
        const lead = x - box.plotL + 6;
        sections.forEach((sec, s) => {
          let offset = 0;
          for (const p of lane.parts) {
            const table = sound[p]?.[s] ?? {}, words = [];
            const was = s > 0 && plays[s - 1].has(p), now_ = plays[s].has(p);
            if (now_ && s > 0 && !was) words.push('+in');
            if (!now_ && was) words.push('out');
            if (now_) for (const [name, pair] of Object.entries(table)) {
              if (!effectWords[name]) continue;
              const top = Math.max(...pair);
              if ((name === 'rev' && top < 12) || (name === 'dly' && top < 8) || top <= 0) continue;
              words.push(effectWords[name] + (pair[0] !== pair[1] ? (pair[1] > pair[0] ? '↗' : '↘') : ''));
            }
            if (!words.length) continue;
            const str = (lane.parts.length > 1 ? parts[p].id + ' ' : '') + words.join(' ');
            label(text, str, sec.start, sec.end, lane.headerY + 6 + cy(0), 0, rgba(colours[p].map(v => v * .55 + .25), now_ ? 1 : .6), {sticky: true, lead: lead + offset, part: p, b: born(sec.start)});
            offset += textWidth(str, 0) + 12;
          }
        });
      }
      // Automation: a row per swept setting, filled under its curve, with the sweep's range written where it moves.
      lane.automation.forEach(({part, name}, k) => {
        const y0 = lane.stripY + k * box.strip, h = box.strip - 3, c = colours[part];
        shape(back, 0, 0, seconds, y0, h, [1, 1, 1, .022], K.rect, [1.5, 0, 0, 0]);
        label(fixedText, name === 'lp' ? 'filt' : 'lvl', box.plotL - 4, 0, y0 + h / 2 + cy(0), 0, rgba(c.map(v => v * .5 + .25), 1), {mode: 2, align: 2, part});
        const value = v => name === 'lp' ? (v ? Math.min(1, Math.max(0, Math.log2(v / 150) / Math.log2(12000 / 150))) : 1) : Math.min(1, Math.max(0, (v + 30) / 36));
        const say = v => name === 'lp' ? (v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(Math.round(v))) : (v > 0 ? '+' : '') + Math.round(v);
        let last = null;
        sections.forEach((sec, s) => {
          const pair = sound[part]?.[s]?.[name], a = value(pair ? pair[0] : 0), b2 = value(pair ? pair[1] : 0), d = sec.end - sec.start, b = born(sec.start);
          const ya = y0 + h - a * h, yb = y0 + h - b2 * h;
          shape(back, 0, sec.start, d, y0, h, rgba(c, .2), K.area, [a, b2, 0, 0], [0, 0, 0], part, b);
          if (last != null && Math.abs(last - ya) > .2) curves.push(sec.start, 0, sec.start, last, sec.start, ya, c[0], c[1], c[2], .6, 1.25, part, b, 0);
          curves.push(sec.start, d, sec.start, ya, sec.end, yb, c[0], c[1], c[2], .95, 1.5, part, b, 0);
          last = yb;
          if (pair && pair[0] !== pair[1] && box.strip >= 12)
            label(text, say(pair[0]) + '→' + say(pair[1]) + (name === 'lp' ? ' Hz' : ' dB'), sec.start, sec.end, (b2 >= a ? y0 + 5.5 : y0 + h - 5) + cy(0), 0, rgba(c.map(v => v * .4 + .55), 1), {sticky: true, lead: 2, part, b});
        });
      });
      rowOfLane.push(lane);
    }

    // Notes and hits.
    const cls = analysis.classes, figures = analysis.drums;
    const keyY = new Float32Array(events.length).fill(-1), keyH = new Float32Array(events.length), hitY = new Float32Array(events.length).fill(-1);
    let lastMelody = new Map();
    events.forEach((e, i) => {
      const part = parts[e.part], lane = laneOfPart.get(e.part);
      if (!lane || part.hidden) return;
      const c = colours[e.part], b = born(e.t), sec = sections[e.section], table = sound[e.part]?.[e.section] ?? {};
      const x01 = Math.min(1, Math.max(0, (e.t - sec.start) / Math.max(.01, sec.end - sec.start)));
      const fx = name => { const pair = table[name]; return pair ? pair[0] + (pair[1] - pair[0]) * x01 : 0; };
      if (lane.kind === 'drums') {
        if (!lane.rows.includes(e.lane)) return;
        const y = drumY(lane, e.lane), flag = figures.flags[i];
        if (sweepLanes.has(e.lane)) {
          shape(notes, 0, e.t, Math.max(e.d, .2), y - lane.row * .4, lane.row * .8, rgba(c, .5), K.area, [e.lane === 'fall' ? .9 : .05, e.lane === 'fall' ? .05 : .9, .5, 0], [e.vel, 0, 0], e.part, b);
          return;
        }
        const grace = flag & 1, size = lane.row * (grace ? .42 : .38 + .5 * e.vel);
        const flags = (e.vel >= .86 && !grace ? 1 : 0) + (e.vel < .36 ? 4 : 0);
        hitY[i] = y; keyH[i] = lane.row;
        shape(notes, 0, e.t, 0, y - size / 2, size, rgba(c, grace ? .65 : 1), K.hit, [drumShape(e.lane), 0, 0, 0], [e.vel, 0, flags], e.part, b);
      } else if (lane.kind === 'texture') {
        shape(notes, 0, e.t, e.d, lane.y + 1, lane.h - 2, rgba(c, .16 + .2 * e.vel), K.rect, [3, 0, 0, 2], [0, 0, 0], e.part, b);
      } else {
        const y = pitchY(lane, e.pitch), h = Math.max(1.6, Math.min(lane.row - (lane.row > 4 ? 1 : .3), lane.row * (e.vel >= .86 ? 1 : .86)));
        const lp = fx('lp') ? Math.min(1, Math.max(0, 1 - Math.log2(fx('lp') / 220) / Math.log2(11000 / 220))) : 0;
        const tail = e.ring ? Math.max(.5, Math.min(2.4, e.d * 1.5)) : 0;
        const melodic = part.role === 'melody' || part.role === 'bass' || part.role === 'arp';
        // Staccato: struck short and let go well before the part's next note.
        const nextOnset = analysis.next[i] >= 0 ? events[analysis.next[i]].t : Infinity, beat = 60 / sec.tempo;
        const staccato = e.d < beat * .45 && nextOnset - e.t > e.d * 2.2 && !e.ring && lane.row >= 4;
        const flags = (e.vel >= .86 ? 1 : 0) + (staccato ? 4 : 0);
        notes.push(e.t, e.d + tail, e.t, e.d, y - h / 2, h, c[0], c[1], c[2], 1, K.note, e.vel, melodic ? cls[i] : tone.none, flags, tail, lp, e.t + e.d + tail * .5, 0, e.part, b, 0, e.t);
        keyY[i] = y; keyH[i] = lane.row; hitY[i] = y;
        // A glide: the line bends from the pitch it left.
        if (e.glideFrom != null && e.glideFrom !== e.pitch) {
          const y0 = pitchY(lane, e.glideFrom), slide = Math.min(e.d * .7, .16), steps = 8;
          for (let k = 0; k < steps; k++) {
            const u0 = k / steps, u1 = (k + 1) / steps, s = u => u * u * (3 - 2 * u);
            curves.push(e.t, slide, e.t + u0 * slide, y0 + (y - y0) * s(u0), e.t + u1 * slide, y0 + (y - y0) * s(u1), Math.min(1, c[0] * 1.2 + .1), Math.min(1, c[1] * 1.2 + .1), Math.min(1, c[2] * 1.2 + .1), .95, 1.6, e.part, b, 0);
          }
        }
        // The melody's contour: a hairline from each note to the next.
        if (part.role === 'melody') {
          const prev = lastMelody.get(e.part);
          if (prev && e.t - (prev.t + prev.d) < .6 && e.t - prev.t > .03 && e.glideFrom == null) {
            curves.push(prev.t + prev.d, e.t - prev.t - prev.d, prev.t + prev.d, pitchY(lane, prev.pitch), e.t, y, c[0], c[1], c[2], .22, 1, e.part, b, 0);
          }
          if (!prev || e.t - prev.t > .03 || e.pitch > prev.pitch) lastMelody.set(e.part, e);
          // Echo: the repeats drawn where they will sound.
          const send = fx('dly') / 100;
          if (send >= .12) {
            const spb = 60 / sec.tempo, gap = spb * .75;
            for (let k = 1, level = Math.min(.5, send * 1.2); k <= 3 && level > .08; k++, level *= .55)
              shape(notes, 0, e.t + k * gap, Math.min(e.d, gap * .9), y - h / 2, h, rgba(c, level), K.echo, [0, 0, 0, 0], [0, 0, 0], e.part, b);
          }
        }
      }
    });
    for (const roll of figures.rolls) {
      const lane = laneOfPart.get(roll.part);
      if (!lane || lane.kind !== 'drums' || !lane.rows.includes(roll.lane)) continue;
      shape(back, 0, roll.start, roll.end - roll.start, drumY(lane, roll.lane) - 1, 2, rgba(colours[roll.part], .45), K.rect, [1, 0, 0, 0], [0, 0, 0], roll.part, born(roll.start));
    }

    // Motifs: a bracket over each occurrence and its letter, A′ for a transposed return.
    const lastEnd = new Map();
    analysis.motifs.forEach(m => {
      const lane = laneOfPart.get(m.part);
      if (!lane) return;
      // An idea played again straight away is one bracket after another; only the first carries its letter.
      const key = m.part + m.letter + (m.prime ? '′' : ''), again = m.start - (lastEnd.get(key) ?? -9) < .7;
      lastEnd.set(key, m.end);
      const hue = motifHue[(m.letter.charCodeAt(0) - 65) % motifHue.length];
      const y = Math.max(lane.y + 9, pitchY(lane, m.high) - lane.row / 2 - 5), b = born(m.start);
      shape(back, 0, m.start, m.end - m.start, y, 4, rgba(hue, .8), K.bracket, [0, 0, 0, 0], [0, 0, 0], m.part, b);
      if (!again) label(text, m.letter + (m.prime ? '′' : ''), m.start, m.end, y - 10.5, 1, rgba(hue, .95), {lead: 1, part: m.part, b});
    });

    // Minimap: scenes, how busy each lane is in each bar, and (per frame) the window.
    const mm = box.minimap;
    Object.assign(overview.style, {left: box.plotL + 'px', top: (mm.y - 20) + 'px', width: box.plotW + 'px'});
    shape(frame, 2, box.plotL, box.plotW, mm.y, mm.h, [.11, .11, .115, 1], K.rect, [3, 0, 0, 0]);
    sections.forEach(sec => shape(frame, 1, sec.start, sec.end - sec.start, mm.y, mm.h, rgba(hueOf(sec.name), .16), K.rect, [0, 0, 0, 1]));
    sections.forEach(sec => shape(frame, 1, sec.start, 0, mm.y, mm.h, [1, 1, 1, .18], K.grid, [1e3, 0, 0, 0]));
    const mapRows = lanes.filter(l => l.kind !== 'texture'), rowH = (mm.h - 4) / Math.max(1, mapRows.length);
    const binDur = Math.max(seconds / 400, .25), bins = Math.ceil(seconds / binDur) + 1;
    mapRows.forEach((lane, r) => {
      const density = new Float32Array(bins), idx = new Set(lane.parts);
      for (const e of events) if (idx.has(e.part)) density[Math.min(bins - 1, Math.floor(e.t / binDur))] += e.vel;
      let max = 1e-6; for (const v of density) max = Math.max(max, v);
      const c = colours[lane.parts[0]];
      for (let k = 0; k < bins; k++) if (density[k] > 0) shape(frame, 1, k * binDur, binDur, mm.y + 2 + r * rowH, Math.max(1, rowH - .6), rgba(c, .25 + .6 * Math.sqrt(density[k] / max)), K.rect, [0, 0, 0, 1]);
    });

    const sets = {back, frame, notes, curves, text, fixedText};
    stats.instances = 0;
    for (const [name, rows] of Object.entries(sets)) { const s = rows.sorted(); L[name].set(s); stats.instances += s.n; }
    // Notes are found by searching back from now over the longest note; the few longer than 12 s are kept apart and checked on their own.
    const longNotes = [];
    events.forEach((e, i) => { if (e.d > 12) longNotes.push(i); });
    built = {box, lanes, keyY, keyH, hitY, maxD: events.reduce((m, e) => Math.max(m, Math.min(e.d, 12)), 0), longNotes: Int32Array.from(longNotes)};
    dirty = false;
    stats.build = globalThis.performance.now() - started;
  }

  let bornFrom = Infinity, bornClock = 0;
  function show(next, {bornFrom: from = Infinity, clock = 0} = {}) {
    cancelDrag();
    performance = next; bornFrom = from; bornClock = clock;
    overview.hidden = !active || !performance.events.length;
    overview.querySelector('.duration').textContent = formatTime(next.seconds);
    scrubber.reset(next.seconds, barStarts(next.sections));
    colours = partColours(next.parts);
    sound = describeSound(next);
    const chords = chordTimeline(next, theory.parseChord);
    // The next onset of the same part after each note (notes struck together share it).
    const following = new Int32Array(next.events.length).fill(-1), cluster = new Map();
    next.events.forEach((e, i) => {
      const group = cluster.get(e.part);
      if (group && e.t - next.events[group[0]].t <= .02) { group.push(i); return; }
      if (group) for (const j of group) following[j] = i;
      cluster.set(e.part, [i]);
    });
    analysis = {next: following, chords, classes: classifyNotes(next, chords), motifs: findMotifs(next), energy: energyCurve(next), drums: drumFigures(next), lyrics: lyricLines(next)};
    canvas.dataset.notes = String(next.events.length);
    dirty = true;
  }

  // ---- interaction: click or drag to scrub and seek, wheel or pinch to zoom
  const overview = main.querySelector('#score-seek');
  const scrubber = createScrubber(overview, {
    elapsed: overview.querySelector('.elapsed'),
    preview(at) { clearTimeout(swipeTimer); view.scrub = at; view.scrubUntil = Infinity; },
    seek: at => onSeek?.(at),
  });
  const pointers = new Map();
  let gesture = null;
  const timeAt = x => view.tLeft + (x - built.box.plotL) / view.pps;
  function cancelDrag() {
    pointers.clear();
    gesture = null;
    view.scrub = null;
    clearTimeout(swipeTimer);
    scrubber.cancel();
  }
  function local(event) { const r = canvas.getBoundingClientRect(); return [event.clientX - r.left, event.clientY - r.top]; }
  function onDown(event) {
    if (!active || !built || !performance || event.button !== 0) return;
    clearTimeout(swipeTimer);
    view.scrub = null;
    canvas.setPointerCapture(event.pointerId);
    const [x, y] = local(event);
    pointers.set(event.pointerId, [x, y]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gesture = {kind: 'pinch', distance: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: view.zoom};
      return;
    }
    gesture = {kind: 'scrub', x, y, start: view.now, moved: false};
  }
  // Pointing at something says what it is: a note against its chord, a hit, a chord, a scene.
  const tip = Object.assign(document.createElement('div'), {className: 'score-tip'});
  tip.setAttribute('aria-hidden', 'true'); tip.hidden = true;
  main.append(tip);
  const degreeNames = ['root', '♭9', '9', '♭3', '3', '11', '♯11', '5', '♭13', '13', '♭7', '7'];
  function describeAt(x, y) {
    if (!built || !performance || x < built.box.plotL) return '';
    const box = built.box, t = timeAt(x), {events, parts, sections} = performance;
    if (y >= box.chords.y && y < box.chords.y + box.chords.h) {
      const ch = analysis.chords[chordAt(analysis.chords, t)];
      return ch && t >= ch.start && t < ch.end ? `${ch.name}  ${ch.roman}\n${fnNames[ch.fn]} in ${sections[ch.section]?.keyLabel ?? ''}` : '';
    }
    if (y >= box.ribbon.y && y < box.ribbon.y + box.ribbon.h) {
      const sec = sections.find(s => t >= s.start && t < s.end);
      return sec ? `${sec.name} · ${sec.bars} bars\n${sec.keyLabel} · ${sec.meter.join("/")} · ${Math.round(sec.tempo)} bpm` : '';
    }
    if (y < box.lanesTop || y > box.lanesBottom) return '';
    // Notes near the pointer, by binary search on onset.
    let lo = 0, hi = events.length;
    const from = t - built.maxD - .05;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (events[mid].t < from) lo = mid + 1; else hi = mid; }
    let best = -1, bestDistance = 6;
    const candidates = [...built.longNotes].filter(i => events[i].t < from);
    for (let i = lo; i < events.length && events[i].t <= t + 8 / view.pps; i++) candidates.push(i);
    for (const i of candidates) {
      if (built.hitY[i] < 0) continue;
      const e = events[i], dy = Math.abs(built.hitY[i] - y), x0 = view.x0 + (e.t - view.now) * view.pps, x1 = x0 + Math.max(e.d * view.pps, 6);
      const dx = x < x0 - 4 ? x0 - 4 - x : x > x1 ? x - x1 : 0;
      const distance = dy - built.keyH[i] / 2 + dx;
      if (distance < bestDistance) { bestDistance = distance; best = i; }
    }
    if (best < 0) return '';
    const e = events[best], part = parts[e.part];
    if (part.kind === 'kit') {
      const f = analysis.drums.flags[best];
      return `${drumName[e.lane] ?? e.lane} · ${part.id}\nvelocity ${e.vel.toFixed(2)}${e.vel >= .86 ? ' · accent' : e.vel < .36 ? ' · ghost' : ''}${f & 1 ? ' · flam' : ''}${f & 2 ? ' · roll' : ''}`;
    }
    const ch = analysis.chords[chordAt(analysis.chords, e.t)], cls = analysis.classes[best];
    const degree = ch ? degreeNames[((e.pitch - ch.root) % 12 + 12) % 12] : '';
    return `${e.word ? e.word + ' · ' : ''}${theory.displayNote(e.pitch)} · ${part.id}\n${cls ? toneNames[cls] + ' · ' : ''}${degree} of ${ch?.name ?? ''}\nvelocity ${e.vel.toFixed(2)}${e.glideFrom != null ? ' · glide from ' + theory.displayNote(e.glideFrom) : ''}${e.ring ? ' · rings' : ''}`;
  }
  function hover(event) {
    if (gesture || event.pointerType === 'touch' || !active) { tip.hidden = true; return; }
    const [x, y] = local(event), text = describeAt(x, y);
    if (!text) { tip.hidden = true; return; }
    if (tip.textContent !== text) tip.textContent = text;
    tip.hidden = false;
    const r = canvas.getBoundingClientRect();
    tip.style.transform = `translate(${Math.round(Math.min(x + 14, r.width - tip.offsetWidth - 8))}px, ${Math.round(y + 16 + tip.offsetHeight > r.height ? y - tip.offsetHeight - 10 : y + 16)}px)`;
  }
  const unhover = () => { tip.hidden = true; };
  canvas.addEventListener('pointermove', hover);
  canvas.addEventListener('pointerleave', unhover);
  function onMove(event) {
    if (!gesture || !pointers.has(event.pointerId)) return;
    const [x, y] = local(event);
    pointers.set(event.pointerId, [x, y]);
    if (gesture.kind === 'pinch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      setZoom(gesture.zoom * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(1, gesture.distance));
    } else if (gesture.kind === 'scrub') {
      if (Math.abs(x - gesture.x) > 4) gesture.moved = true;
      if (gesture.moved) { view.scrub = Math.max(0, Math.min(performance.seconds - .05, gesture.start - (x - gesture.x) / view.pps)); view.scrubUntil = Infinity; }
    }
  }
  function onUp(event) {
    if (!pointers.has(event.pointerId) || !gesture) return;
    if (event.type !== 'pointerup') { cancelDrag(); return; }
    onMove(event);
    pointers.delete(event.pointerId);
    const g = gesture;
    gesture = pointers.size ? gesture : null;
    if (g.kind === 'pinch') { if (!pointers.size) gesture = null; return; }
    let target = null;
    if (g.moved) target = view.scrub;
    else if (g.y < built.box.lanesBottom && g.x >= built.box.plotL) target = Math.max(0, timeAt(g.x));
    if (target != null && performance) {
      view.scrub = target; view.scrubUntil = globalThis.performance.now() / 1000 + 1.5;
      onSeek?.(Math.min(performance.seconds - .05, target));
    } else { view.scrub = null; }
  }
  function setZoom(zoom) {
    if (!built || !performance) return;
    const bars = built.box.phone ? 4 : 6, bar = barAt(view.now);
    // From about one bar to the whole piece.
    const least = Math.min(1, bar * bars / (performance.seconds * 1.08));
    view.zoom = Math.max(least, Math.min(bars, zoom));
  }
  // A wheel or pinch zooms; a sideways swipe on a trackpad scrubs, and the music follows when the swipe stops.
  let swipeTimer = 0;
  function onWheel(event) {
    if (!active || !built || !performance) return;
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : 1;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.2 && !event.ctrlKey) {
      view.scrub = Math.max(0, Math.min(performance.seconds - .05, (view.scrub ?? view.now) + event.deltaX * scale / view.pps));
      view.scrubUntil = Infinity;
      clearTimeout(swipeTimer);
      swipeTimer = setTimeout(() => { if (view.scrub == null) return; view.scrubUntil = globalThis.performance.now() / 1000 + 1.5; onSeek?.(view.scrub); }, 260);
      return;
    }
    setZoom(view.zoom * Math.exp(-event.deltaY * scale * (event.ctrlKey ? .01 : .0018)));
  }
  function onKey(event) {
    if (!active || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') { setZoom(view.zoom * 1.25); event.preventDefault(); }
    else if (event.key === '-' || event.key === '_') { setZoom(view.zoom / 1.25); event.preventDefault(); }
  }
  canvas.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('lostpointercapture', onUp);
  canvas.addEventListener('wheel', onWheel, {passive: false});

  function barAt(t) {
    const sections = performance.sections;
    let lo = 0, hi = sections.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (sections[mid].start <= t) lo = mid; else hi = mid - 1; }
    const sec = sections[lo];
    return sec ? (sec.end - sec.start) / Math.max(1, sec.bars) : 2;
  }

  // ---- the frame
  const fnFlat = new Float32Array(fnColour.flat());
  function uniforms(program, now, clock) {
    const u = program.uniforms, box = built.box;
    gl.useProgram(program.program);
    if (u.uRes) gl.uniform2f(u.uRes, width, height);
    if (u.uNow) gl.uniform1f(u.uNow, now);
    if (u.uPps) gl.uniform1f(u.uPps, view.pps);
    if (u.uX0) gl.uniform1f(u.uX0, view.x0);
    if (u.uMapL) gl.uniform1f(u.uMapL, box.plotL);
    if (u.uMapW) gl.uniform1f(u.uMapW, box.plotW);
    if (u.uSec) gl.uniform1f(u.uSec, Math.max(.01, performance.seconds));
    if (u.uClock) gl.uniform1f(u.uClock, clock);
    if (u.uFocus) gl.uniform1f(u.uFocus, focus);
    if (u.uFn) gl.uniform3fv(u.uFn, fnFlat);
    if (u.uDpr) gl.uniform1f(u.uDpr, dpr);
    if (u.uPlotL) gl.uniform1f(u.uPlotL, box.plotL);
    if (u.uCell) gl.uniform4fv(u.uCell, atlas.cells);
    if (u.uAtlas) gl.uniform2f(u.uAtlas, atlas.width, atlas.height);
    if (u.uTex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texture); gl.uniform1i(u.uTex, 0); }
  }

  /** Per frame: where the window is. The playhead stands still; zoomed out to the whole piece, the page stands still instead. */
  function frameView(now, clock) {
    const box = built.box, dt = Math.min(.1, Math.max(0, clock - view.lastClock));
    view.lastClock = clock;
    const target = box.plotW / (barAt(now) * (box.phone ? 4 : 6)) * view.zoom;
    view.pps = view.pps ? view.pps + (target - view.pps) * (1 - Math.exp(-dt * 10)) : target;
    view.span = box.plotW / view.pps;
    // At the very start the playhead walks in from the left edge until it reaches its place.
    const fixedLeft = Math.max(now - box.playhead * view.span, -view.span * .01);
    const whole = performance.seconds, overview = -view.span * .01 - Math.max(0, view.span - whole * 1.02) * 0;
    const k = Math.min(1, Math.max(0, (view.span / Math.max(.01, whole) - .7) / .3));
    const blend = k * k * (3 - 2 * k);
    view.tLeft = fixedLeft + (overview - fixedLeft) * blend;
    view.x0 = box.plotL + (now - view.tLeft) * view.pps;
  }

  // The playhead, key lights, and word backgrounds share a preallocated overlay.
  let overlayCount = 0;
  function put(mode, t, d, y, h, r, g, b, a, kind = K.rect, p0 = 0, flags = 0, p3 = 0) {
    if (overlayCount >= 640) return;
    const data = L.overlay.data, o = overlayCount++ * 20;
    data[o] = t; data[o + 1] = d; data[o + 2] = y; data[o + 3] = h; data[o + 4] = r; data[o + 5] = g; data[o + 6] = b; data[o + 7] = a;
    data[o + 8] = kind; data[o + 9] = 0; data[o + 10] = 0; data[o + 11] = flags; data[o + 12] = p0; data[o + 13] = 0; data[o + 14] = 0; data[o + 15] = p3;
    data[o + 16] = -1; data[o + 17] = 0; data[o + 18] = mode; data[o + 19] = t;
  }
  function lightKey(i, now) {
    const e = performance.events[i], keyY = built.keyY, keyH = built.keyH, box = built.box;
    if (keyY[i] < 0 || e.t > now || e.t + e.d < now || (focus >= 0 && e.part !== focus)) return;
    const c = colours[e.part], black = (0b10101001010 >> (e.pitch % 12)) & 1;
    put(2, box.plotL - box.kbW - 1, box.kbW * (black ? .62 : 1), keyY[i] - keyH[i] / 2 + .25, keyH[i] - .5, Math.min(1, c[0] * 1.1 + .1), Math.min(1, c[1] * 1.1 + .1), Math.min(1, c[2] * 1.1 + .1), 1, K.rect, 1);
  }
  function writeLyrics(now) {
    const {box} = built;
    lyricRows.n = 0;
    if (!box.lyrics) return;
    const {y, h} = box.lyrics, size = box.phone ? 1 : 2;
    for (const {cue, x, w, current} of scoreLyrics(analysis.lyrics, now, focus, box, view, atlas.metrics[size].advance)) {
      const colour = colours[cue.part];
      if (current) put(2, x, w, y + 1, h - 2, ...colour, 1, K.rect, 2);
      label(lyricRows, cue.word, x + 4, 0, y + h / 2 + cy(size), size,
        current ? bg : [...colour, cue.t > now ? .85 : .55], {mode: 2, part: cue.part});
    }
  }
  function writeOverlay(now) {
    const box = built.box, data = L.overlay.data;
    overlayCount = 0;
    // The keys of the notes sounding now.
    const events = performance.events;
    if (cursor > events.length) cursor = 0;
    while (cursor > 0 && events[cursor - 1].t > now) cursor--;
    while (cursor < events.length && events[cursor].t <= now) cursor++;
    const reach = now - built.maxD - .05;
    for (let i = cursor - 1; i >= 0 && events[i].t >= reach && overlayCount < 600; i--) lightKey(i, now);
    // Notes longer than the search window, kept apart.
    const longNotes = built.longNotes;
    for (let k = 0; k < longNotes.length; k++) if (events[longNotes[k]].t < reach) lightKey(longNotes[k], now);
    // The playhead: a soft band and a hairline.
    const top = box.ruler.y, h = box.lanesBottom - top;
    put(2, view.x0 - 14, 28, top, h, .95, .9, .8, .06, K.glow);
    put(2, view.x0 - .75, 1.5, top - 2, h + 2, 1, .97, .92, .82);
    put(2, view.x0 - 4, 8, top - 4, 4, 1, .97, .92, .9, K.rect, 1.5);
    // The minimap's window and playhead.
    const mm = box.minimap;
    put(1, Math.max(0, view.tLeft), Math.max(0, Math.min(performance.seconds, view.tLeft + view.span) - Math.max(0, view.tLeft)), mm.y - 1, mm.h + 2, 1, 1, 1, .14, K.rect, 2, 0, 1);
    put(1, Math.max(0, view.tLeft), Math.max(0, Math.min(performance.seconds, view.tLeft + view.span) - Math.max(0, view.tLeft)), mm.y - 1, mm.h + 2, 1, 1, 1, .75, K.rect, 2, 2, 1);
    put(1, now, 0, mm.y - 2, mm.h + 4, 1, .97, .92, .9, K.grid, 1e3);
    data[(overlayCount - 1) * 20 + 12] = 1e3;
    writeLyrics(now);
    return overlayCount;
  }
  let cursor = 0;

  function paint(now, clock) {
    if (!active || lost) return;
    const started = globalThis.performance.now();
    if (dirty) build();
    if (!built || !performance) { gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
    scrubber.update(now);
    // While scrubbing, and briefly after a seek while the audio catches up, the view follows the scrub.
    if (view.scrub != null) {
      // Mid-drag the scrub holds wherever it is; after a seek it lets go once playback reaches it.
      if ((view.scrubUntil !== Infinity && Math.abs(now - view.scrub) < .25) || clock > view.scrubUntil) view.scrub = null;
      else now = view.scrub;
    }
    view.now = now;
    frameView(now, clock);
    const box = built.box, from = view.tLeft, to = view.tLeft + view.span;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.floor(box.plotL * dpr), Math.floor((height - box.bottom) * dpr), Math.ceil(box.plotW * dpr + 2), Math.ceil((box.bottom - box.top + 2) * dpr));
    uniforms(shapes, now, clock);
    L.back.draw(from, to);
    uniforms(segs, now, clock);
    gl.blendEquation(gl.MAX);
    L.curves.draw(from, to);
    gl.blendEquation(gl.FUNC_ADD);
    uniforms(shapes, now, clock);
    L.notes.draw(from, to);
    uniforms(glyphs, now, clock);
    L.text.draw(from, to);
    gl.disable(gl.SCISSOR_TEST);
    uniforms(shapes, now, clock);
    L.frame.draw(0, 0, false);
    L.overlay.flush(writeOverlay(now));
    uniforms(glyphs, now, clock);
    L.fixedText.draw(0, 0, false);
    L.lyrics.data = lyricRows.data;
    L.lyrics.flush(lyricRows.n);
    const spent = globalThis.performance.now() - started;
    stats.frames++; stats.cpu += (spent - stats.cpu) * .05; stats.worst = Math.max(stats.worst * .995, spent);
  }

  return {
    show, paint,
    focus(part) { focus = part ?? -1; },
    inset({left = 0, right = 0, bottom = 0, top = inset.top, readout = 0, sidebar = 0}) {
      const next = {left, right, bottom, top, readout, sidebar};
      if (Object.keys(next).some(key => inset[key] !== next[key])) {
        Object.assign(inset, next);
        dirty = true;
      }
    },
    colours: () => colours,
    turn() {},
    home() { view.zoom = 1; },
    resize,
    /** Pause drawing while the other view is shown. */
    set active(on) {
      active = on;
      overview.hidden = !on || !performance?.events.length;
      if (on) { dirty = true; resize(); } else { cancelDrag(); tip.hidden = true; }
    },
    get active() { return active; },
    stats: () => ({...stats, drawn: Object.fromEntries(Object.entries(L).map(([k, l]) => [k, l.drawn])), pps: view.pps, span: view.span, box: built?.box}),
    dispose() {
      observer.disconnect(); densityQuery?.removeEventListener('change', onDensity);
    canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onRestored);
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); canvas.removeEventListener('wheel', onWheel); canvas.removeEventListener('keydown', onKey); canvas.removeEventListener('pointermove', hover); canvas.removeEventListener('pointerleave', unhover); tip.remove(); clearTimeout(swipeTimer);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
