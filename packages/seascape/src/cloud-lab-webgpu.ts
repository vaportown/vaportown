// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Native WebGPU / Apple Metal implementation of Cloud Lab's 3D volumetric
 * cloud engine:
 *   1. 96³ tileable 3D Perlin-FBM + 3-octave inverted Worley noise volume
 *      baked once on the GPU (zero binary assets).
 *   2. 112×80×112 CPU smooth-union ellipsoidal scaffold uploaded to `r8unorm`.
 *   3. 160×112×160 eroded density field (`rgba8unorm`) with dry-air entrained
 *      clefts (`ch` & `cleft`) that admit sunlight deep inside the formation.
 *   4. 96×72×96 3D lighting & visibility cache + 48×36×48 downsampled indirect
 *      lobe-bounce cache (R: sun transmittance cone even in clear air for 3D
 *      volumetric shafts, G: upper sky aperture, B: outgoing lobe radiance,
 *      A: lower ocean-bounce aperture).
 *   5. Volumetric raymarch with 3-octave fine Worley boundary erosion,
 *      Wrenninge multi-order scattering, 4-lobe Henyey-Greenstein phase
 *      (g = 0.64, 0.89, -0.28), frontal relief shoulder, and 3D volumetric
 *      crepuscular air shafts.
 */

import { SKY_HEADER, type TwilightFrame } from "./twilight.js";
import { TWILIGHT_CLOUD_WGSL } from "./twilight-shaders.js";
import {
  CLOUD_LAB_PRESETS,
  buildCloudScaffold,
  type CloudLabPresetId,
} from "./cloud-lab-forms.js";
import {
  GPU_BUFFER_USAGE,
  GPU_TEXTURE_USAGE,
  createComputePipelineCompat,
  type GPUBufferLike,
  type GPUCommandEncoderLike,
  type GPUComputePipelineLike,
  type GPUDeviceLike,
  type GPUTextureLike,
} from "./webgpu-metal-device.js";

const NOISE_DIM = 96;
const FORM_GRID: readonly [number, number, number] = [112, 80, 112];
const FIELD_SIZE: readonly [number, number, number] = [160, 112, 160];
const LIGHT_SIZE: readonly [number, number, number] = [96, 72, 96];
const BLUR_SIZE: readonly [number, number, number] = [48, 36, 48];

/* ---- WGSL 1: GPU-baked 96³ tileable 3D Perlin-FBM + 3-octave Worley ------ */
const CLOUD_LAB_NOISE_WGSL = /* wgsl */ `
@group(0) @binding(0) var outCells : texture_storage_3d<rgba8unorm, write>;

fn hash3(p: vec3<f32>) -> vec3<f32> {
  var q = vec3<f32>(
    dot(p, vec3<f32>(127.1, 311.7, 74.7)),
    dot(p, vec3<f32>(269.5, 183.3, 246.1)),
    dot(p, vec3<f32>(113.5, 271.9, 124.6))
  );
  return fract(sin(q) * 43758.5453123);
}

fn tileWrap(p: vec3<f32>, period: f32) -> vec3<f32> {
  return p - period * floor(p / period);
}

fn tileGradient(p: vec3<f32>, period: f32) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let g000 = hash3(tileWrap(i + vec3<f32>(0.0, 0.0, 0.0), period)) * 2.0 - 1.0;
  let g100 = hash3(tileWrap(i + vec3<f32>(1.0, 0.0, 0.0), period)) * 2.0 - 1.0;
  let g010 = hash3(tileWrap(i + vec3<f32>(0.0, 1.0, 0.0), period)) * 2.0 - 1.0;
  let g110 = hash3(tileWrap(i + vec3<f32>(1.0, 1.0, 0.0), period)) * 2.0 - 1.0;
  let g001 = hash3(tileWrap(i + vec3<f32>(0.0, 0.0, 1.0), period)) * 2.0 - 1.0;
  let g101 = hash3(tileWrap(i + vec3<f32>(1.0, 0.0, 1.0), period)) * 2.0 - 1.0;
  let g011 = hash3(tileWrap(i + vec3<f32>(0.0, 1.0, 1.0), period)) * 2.0 - 1.0;
  let g111 = hash3(tileWrap(i + vec3<f32>(1.0, 1.0, 1.0), period)) * 2.0 - 1.0;

  let n000 = dot(g000, f - vec3<f32>(0.0, 0.0, 0.0));
  let n100 = dot(g100, f - vec3<f32>(1.0, 0.0, 0.0));
  let n010 = dot(g010, f - vec3<f32>(0.0, 1.0, 0.0));
  let n110 = dot(g110, f - vec3<f32>(1.0, 1.0, 0.0));
  let n001 = dot(g001, f - vec3<f32>(0.0, 0.0, 1.0));
  let n101 = dot(g101, f - vec3<f32>(1.0, 0.0, 1.0));
  let n011 = dot(g011, f - vec3<f32>(0.0, 1.0, 1.0));
  let n111 = dot(g111, f - vec3<f32>(1.0, 1.0, 1.0));

  let nx00 = mix(n000, n100, u.x);
  let nx10 = mix(n010, n110, u.x);
  let nx01 = mix(n001, n101, u.x);
  let nx11 = mix(n011, n111, u.x);
  let nxy0 = mix(nx00, nx10, u.y);
  let nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

fn tileFbm(uvw: vec3<f32>) -> f32 {
  var sum = 0.0;
  var amp = 0.52;
  var freq = 4.0;
  for (var i = 0; i < 4; i = i + 1) {
    sum += amp * tileGradient(uvw * freq, freq);
    freq *= 2.0;
    amp *= 0.5;
  }
  return clamp(sum * 0.62 + 0.5, 0.0, 1.0);
}

fn tileWorley(uvw: vec3<f32>, period: f32) -> f32 {
  let p = uvw * period;
  let cell = floor(p);
  let f = fract(p);
  var minD2 = 8.0;
  for (var dz = -1; dz <= 1; dz = dz + 1) {
    for (var dy = -1; dy <= 1; dy = dy + 1) {
      for (var dx = -1; dx <= 1; dx = dx + 1) {
        let off = vec3<f32>(f32(dx), f32(dy), f32(dz));
        let wrapped = tileWrap(cell + off, period);
        let pt = off + hash3(wrapped) - f;
        minD2 = min(minD2, dot(pt, pt));
      }
    }
  }
  return clamp(1.0 - sqrt(minD2), 0.0, 1.0);
}

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= 96u || gid.y >= 96u || gid.z >= 96u) { return; }
  let uvw = (vec3<f32>(gid) + 0.5) / 96.0;
  let perlin = tileFbm(uvw);
  let w0 = tileWorley(uvw, 4.0);
  let w1 = tileWorley(uvw, 8.0);
  let w2 = tileWorley(uvw, 16.0);
  let r = clamp(mix(perlin, w0, 0.24), 0.0, 1.0);
  textureStore(outCells, vec3<i32>(gid), vec4<f32>(r, w0, w1, w2));
}
`;

/* ---- Shared WGSL volume helpers (exact Cloud Lab volume.glsl) ------------ */
const CLOUD_LAB_SHARED_WGSL = /* wgsl */ `
struct CloudBakeUniforms {
  spanAndExt   : vec4<f32>, // xyz = span, w = extinction
  originAndEro : vec4<f32>, // xyz = origin, w = erosion
  offsetAndKnd : vec4<f32>, // xyz = offset, w = kind (0 = cumulus, 5 = stratocumulus)
  sunAndPad    : vec4<f32>, // xyz = sunLocal, w = 0
};

fn sat(v: f32) -> f32 { return clamp(v, 0.0, 1.0); }
fn clMask(d: f32) -> f32 { return smoothstep(-0.045, 0.25, d); }
fn clCell(a: vec4<f32>) -> f32 { return dot(a.gba, vec3<f32>(0.64, 0.265, 0.095)) - 0.485; }
fn clCoord(p: vec3<f32>, origin: vec3<f32>, span: vec3<f32>) -> vec3<f32> {
  return (p - origin) / span + 0.5;
}
fn clWorld(uv: vec3<f32>, origin: vec3<f32>, span: vec3<f32>) -> vec3<f32> {
  return (uv - 0.5) * span + origin;
}
`;

/* ---- WGSL 2: Bake 160×112×160 eroded density field ----------------------- */
const CLOUD_LAB_FIELD_WGSL = /* wgsl */ `
${CLOUD_LAB_SHARED_WGSL}

@group(0) @binding(0) var<uniform> bu : CloudBakeUniforms;
@group(0) @binding(1) var cellsTex : texture_3d<f32>;
@group(0) @binding(2) var cellsSamp : sampler;
@group(0) @binding(3) var formTex : texture_3d<f32>;
@group(0) @binding(4) var formSamp : sampler;
@group(0) @binding(5) var outField : texture_storage_3d<rgba8unorm, write>;

fn noise3(p: vec3<f32>) -> vec4<f32> {
  return textureSampleLevel(cellsTex, cellsSamp, p + bu.offsetAndKnd.xyz, 0.0);
}

fn macroSdf(p: vec3<f32>) -> f32 {
  let uv = clCoord(p, bu.originAndEro.xyz, bu.spanAndExt.xyz);
  return (textureSampleLevel(formTex, formSamp, uv, 0.0).x - 0.5) * 1.68;
}

fn structure(p: vec3<f32>) -> f32 {
  let base = macroSdf(p);
  if (base < -0.61) { return -0.5; }
  let m = noise3(p * 0.077);
  let a = noise3(0.147 * p + 0.064 * (m.brg - 0.5));
  let b = noise3(0.359 * p + 0.046 * (a.rab - 0.5));
  let c = noise3(0.782 * p + 0.041 * (b.rga - 0.5));
  let q = p + 0.49 * (a.rbg - 0.5) + 0.28 * (m.gbr - 0.5);
  var d = macroSdf(q);
  let erosion = bu.originAndEro.w;
  d += 0.58 * (m.r - 0.5) + 0.52 * clCell(a) + 0.23 * (a.r - 0.5);
  d += erosion * (0.43 * clCell(b) + 0.275 * clCell(c) + 0.24 * (b.r - 0.5) - 0.045);

  let isBlanket = bu.offsetAndKnd.w > 2.5;
  if (isBlanket) {
    return min(d, p.y + 0.08 + 0.14 * (m.g - 0.5) + 0.15 * clCell(b));
  }

  // Dry air entrained between rising cumulus towers: connected low-density
  // clefts that admit direct sunlight & god rays right through the cloud heart!
  let off = bu.offsetAndKnd.xyz;
  let axis = vec3<f32>(
    0.42 + 0.27 * sin(1.8 * p.z + off.y * 5.0),
    1.99 + 0.24 * sin(1.47 * p.z + 0.3) + 0.15 * p.x,
    0.0
  );
  let gap = (p.xy - axis.xy) + 0.57 * (m.br - 0.5) + 0.33 * (a.rb - 0.5);
  let ch = length(gap * vec2<f32>(0.88, 1.22)) - 0.58 - 0.18 * sin(p.z * 2.1 + off.x * 6.0);
  let cleft = length(vec2<f32>(p.y - axis.y + 0.26 * (a.g - 0.5), p.z - 0.6 * p.x + 0.34 * (m.r - 0.5))) - 0.52;
  d = min(d, min(ch, cleft) + 0.56 * (a.r - 0.5) + 0.31 * clCell(b) + 0.17 * clCell(c));
  // Condensation level gently flattens the underside
  d = min(d, p.y + 0.095 + 0.18 * (m.g - 0.5) + 0.11 * clCell(b));
  return d;
}

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= 160u || gid.y >= 112u || gid.z >= 160u) { return; }
  let uv = (vec3<f32>(gid) + 0.5) / vec3<f32>(160.0, 112.0, 160.0);
  let p = clWorld(uv, bu.originAndEro.xyz, bu.spanAndExt.xyz);
  let d = structure(p);
  textureStore(outField, vec3<i32>(gid), vec4<f32>(sat(d + 0.5), clMask(d), 0.0, 1.0));
}
`;

/* ---- WGSL 3: Bake 96×72×96 3D lighting & visibility cache ---------------- */
const CLOUD_LAB_LIGHT_WGSL = /* wgsl */ `
${CLOUD_LAB_SHARED_WGSL}

@group(0) @binding(0) var<uniform> bu : CloudBakeUniforms;
@group(0) @binding(1) var fieldTex : texture_3d<f32>;
@group(0) @binding(2) var fieldSamp : sampler;
@group(0) @binding(3) var outLight : texture_storage_3d<rgba8unorm, write>;

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= 96u || gid.y >= 72u || gid.z >= 96u) { return; }
  let uv = (vec3<f32>(gid) + 0.5) / vec3<f32>(96.0, 72.0, 96.0);
  let span = bu.spanAndExt.xyz;
  let ext = bu.spanAndExt.w;
  let sun = bu.sunAndPad.xyz;
  let isBlanket = bu.offsetAndKnd.w > 2.5;
  let dir = sun / span;

  // March sun transmittance even in clear air so 3D volumetric air shafts work!
  var tau = 0.0;
  var prev = 0.0;
  for (var i = 0; i < 16; i = i + 1) {
    let fi = f32(i);
    let dist = 0.068 * fi + 0.011 * fi * fi;
    let q = uv + dir * dist;
    if (q.y < 0.0 || q.y > 1.0 || (!isBlanket && (q.x < 0.0 || q.x > 1.0 || q.z < 0.0 || q.z > 1.0))) {
      break;
    }
    let k = textureSampleLevel(fieldTex, fieldSamp, q, 0.0).g;
    tau += k * (dist - prev) * ext;
    prev = dist;
  }

  let here = textureSampleLevel(fieldTex, fieldSamp, uv, 0.0).g;
  let sunVis = 1.0 / (1.0 + 0.24 * tau);
  let radOut = here * (exp(-tau) + 0.42 * exp(-0.24 * tau));

  var upCover = 0.0;
  var downCover = 0.0;
  let upStep = 1.0 / span.y;
  for (var j = 1; j <= 6; j = j + 1) {
    let fj = f32(j);
    let dUp = 0.22 * fj * fj * 0.24 * upStep;
    let w = 0.35 / fj;
    if (uv.y + dUp <= 1.0) {
      upCover += textureSampleLevel(fieldTex, fieldSamp, uv + vec3<f32>(0.0, dUp, 0.0), 0.0).g * w;
    }
    if (uv.y - dUp >= 0.0) {
      downCover += textureSampleLevel(fieldTex, fieldSamp, uv - vec3<f32>(0.0, dUp, 0.0), 0.0).g * w;
    }
  }
  let openSky = exp(-3.4 * upCover);
  let openBelow = exp(-3.6 * downCover);
  textureStore(outLight, vec3<i32>(gid), vec4<f32>(sat(sunVis), sat(openSky), sat(radOut), sat(openBelow)));
}
`;

/* ---- WGSL 4: 2× downsample light cache for lobe-to-lobe indirect bounce -- */
const CLOUD_LAB_BLUR_WGSL = /* wgsl */ `
@group(0) @binding(0) var lightTex : texture_3d<f32>;
@group(0) @binding(1) var linSamp : sampler;
@group(0) @binding(2) var outBlur : texture_storage_3d<rgba8unorm, write>;

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= 48u || gid.y >= 36u || gid.z >= 48u) { return; }
  let uv = (vec3<f32>(gid) + 0.5) / vec3<f32>(48.0, 36.0, 48.0);
  let step = 1.0 / vec3<f32>(48.0, 36.0, 48.0);
  var acc = textureSampleLevel(lightTex, linSamp, uv, 0.0) * 0.4;
  acc += textureSampleLevel(lightTex, linSamp, uv + vec3<f32>( step.x, 0.0, 0.0), 0.0) * 0.1;
  acc += textureSampleLevel(lightTex, linSamp, uv + vec3<f32>(-step.x, 0.0, 0.0), 0.0) * 0.1;
  acc += textureSampleLevel(lightTex, linSamp, uv + vec3<f32>(0.0,  step.y, 0.0), 0.0) * 0.1;
  acc += textureSampleLevel(lightTex, linSamp, uv + vec3<f32>(0.0, -step.y, 0.0), 0.0) * 0.1;
  acc += textureSampleLevel(lightTex, linSamp, uv + vec3<f32>(0.0, 0.0,  step.z), 0.0) * 0.1;
  acc += textureSampleLevel(lightTex, linSamp, uv + vec3<f32>(0.0, 0.0, -step.z), 0.0) * 0.1;
  textureStore(outBlur, vec3<i32>(gid), acc);
}
`;

/* ---- WGSL 5: Volumetric raymarch + multi-scattering + 3D air shafts ------ */
const CLOUD_LAB_TRACE_WGSL = /* wgsl */ `
${CLOUD_LAB_SHARED_WGSL}

struct CloudTraceUniforms {
  spanAndExt    : vec4<f32>, // xyz = span, w = extinction
  originAndEro  : vec4<f32>, // xyz = origin, w = erosion
  offsetAndKnd  : vec4<f32>, // xyz = offset, w = kind
  sunLocalAndSc : vec4<f32>, // xyz = sunLocal, w = scattering
  eyeAndSec     : vec4<f32>, // xyz = eye, w = seconds
  flowAndRays   : vec4<f32>, // xyz = flow(shear,lift,swirl), w = rays
  directAndHaze : vec4<f32>, // xyz = direct linear RGB, w = haze
  skyAndHalo    : vec4<f32>, // xyz = sky fill RGB, w = halo
  bounceAndSeq  : vec4<f32>, // xyz = bounce RGB, w = ignPhase
  camRight      : vec4<f32>, // xyz = camRight, w = tanHalfFov
  camUp         : vec4<f32>, // xyz = camUp, w = aspect
  camForward    : vec4<f32>, // xyz = camForward, w = cloudW
  cloudBasisFwd : vec4<f32>, // xyz = horizontal cloud forward in world XZ, w = cloudH
  cloudBasisRgt : vec4<f32>, // xyz = horizontal cloud right in world XZ, w = exposureScale
  tw            : array<vec4<f32>, ${SKY_HEADER}>,
};

@group(0) @binding(0) var<uniform> tu : CloudTraceUniforms;
@group(0) @binding(1) var cellsTex : texture_3d<f32>;
@group(0) @binding(2) var cellsSamp : sampler;
@group(0) @binding(3) var fieldTex : texture_3d<f32>;
@group(0) @binding(4) var lightTex : texture_3d<f32>;
@group(0) @binding(5) var lightBlurTex : texture_3d<f32>;
@group(0) @binding(6) var volSamp : sampler;
@group(0) @binding(7) var outCloudRaw : texture_storage_2d<rgba16float, write>;

fn ignTemporal(p: vec2<f32>, phase: f32) -> f32 {
  return fract(52.9829189 * fract(dot(p, vec2<f32>(0.06711056, 0.00583715))) + phase * 0.61803398875);
}

fn noise3(p: vec3<f32>) -> vec4<f32> {
  return textureSampleLevel(cellsTex, cellsSamp, p + tu.offsetAndKnd.xyz, 0.0);
}

fn advect(p: vec3<f32>) -> vec3<f32> {
  let isBlanket = tu.offsetAndKnd.w > 2.5;
  let seconds = tu.eyeAndSec.w;
  let flow = tu.flowAndRays.xyz;
  let uv0 = clCoord(p, tu.originAndEro.xyz, tu.spanAndExt.xyz);
  let h = uv0.y;
  let t = seconds * 0.018;
  var q = p;
  let drift = select(sin(t) * 0.84, t * 1.6, isBlanket);
  q.x -= flow.x * drift * (0.1 + h * h);
  let spin = flow.z * 0.23 * sin(t * 0.86) * (0.4 + 0.7 * h);
  let cs = cos(spin);
  let sn = sin(spin);
  q = vec3<f32>(cs * q.x - sn * q.z, q.y, sn * q.x + cs * q.z);
  let w = noise3(q * 0.126 + seconds * vec3<f32>(-0.0011, -0.00053, 0.00034));
  let billow = sin(t * 1.27 + 0.54 * q.x + 0.75 * q.z) - sin(0.54 * q.x + 0.75 * q.z);
  q.y -= flow.y * (0.22 * sin(t * 1.67) * (0.5 + w.r) + 0.142 * billow) * smoothstep(0.05, 0.52, h);
  q += (0.174 + 0.21 * flow.z * sin(0.68 * t)) * (w.rgb - 0.5);
  q.x += 0.09 * sin(0.017 * seconds + 0.8 * p.y);
  if (isBlanket) {
    q.y += 0.34 * sin(q.x * 0.43 + q.z * 0.13 + seconds * 0.002);
  }
  if (tu.tw[0].w > 0.0) {
    // Advect the same density and light fields through a sheared updraft.
    let growth = tu.tw[2].w;
    let thermal = sin(0.61 * p.x + 0.78 * p.z + 2.8 * tu.tw[7].w + 1.9 * tu.tw[7].z);
    q.y += (0.54 - growth + 0.20 * thermal) * (1.18 * (p.y - 1.0) + 0.62 * (w.g - 0.5));
    q.x += 1.12 * tu.tw[7].z + (h - 0.46) * tu.tw[7].w * 2.9;
  }
  let edge = abs(uv0 - 0.5);
  let wall = select(max(max(edge.x, edge.y), edge.z), edge.y, isBlanket);
  return mix(q, p, smoothstep(0.396, 0.499, wall));
}

fn boundary(p: vec3<f32>, d: f32, fine: bool) -> f32 {
  let scroll = tu.eyeAndSec.w * vec3<f32>(-0.0031, -0.0018, 0.00048);
  let a = noise3(p * 1.48 + scroll);
  let b = noise3(p * 3.84 + 0.047 * (a.brg - 0.5) + scroll * 1.72);
  var ripple = 0.207 * clCell(a) + 0.101 * (a.r - 0.5) + 0.096 * clCell(b);
  if (fine) {
    let c = noise3(p * 9.5 + 0.052 * (b.rab - 0.5) + scroll * 2.96);
    ripple += 0.052 * clCell(c) + 0.029 * (c.r - 0.5);
  }
  return d + tu.originAndEro.w * ripple;
}

fn forwardPhase(mu: f32, g: f32) -> f32 {
  let d = 1.0 + g * g - 2.0 * g * mu;
  return (1.0 - g * g) / (d * sqrt(max(d, 1e-5)));
}

${TWILIGHT_CLOUD_WGSL}

fn scatter(p: vec3<f32>, mu: f32, k: f32, phase: f32, liquid: f32) -> vec3<f32> {
  let span = tu.spanAndExt.xyz;
  let ext = tu.spanAndExt.w;
  let origin = tu.originAndEro.xyz;
  let sun = tu.sunLocalAndSc.xyz;
  let uv = clCoord(p, origin, span);
  let dir = sun / span;

  // Resolve the first 200 m at actual erosion frequency for crisp silver linings
  let nearP = p + 0.035 * sun;
  var d = textureSampleLevel(fieldTex, volSamp, clCoord(nearP, origin, span), 0.0).r - 0.5;
  if (abs(d) < 0.28) { d = boundary(nearP, d, false); }
  let k1 = clMask(d);
  let k2 = textureSampleLevel(fieldTex, volSamp, uv + 0.128 * dir, 0.0).g;
  let cache = textureSampleLevel(lightTex, volSamp, uv + 0.205 * dir, 0.0);
  let tau = (0.014 * k + 0.063 * k1 * liquid + 0.128 * k2 * liquid) * ext
          + liquid * (1.0 / max(0.022, cache.r) - 1.0) / 0.24;

  let h = sat((p.y + 0.22) / max(origin.y * 2.2, 0.1));
  let aperture = textureSampleLevel(lightTex, volSamp, uv, 0.0);
  let openSky = aperture.g;

  // Direct beam + Wrenninge 3-order multiple scattering
  let beam = phase * exp(-tau);
  let multiple = (0.406 + 0.103 * mu) * exp(-0.32 * tau)
               + (0.221 + 0.020 * mu) * exp(-0.094 * tau)
               + 0.068 * exp(-0.034 * tau);

  // Lobe-to-lobe indirect bounce from blurred lighting cache
  let local = textureSampleLevel(lightBlurTex, volSamp, uv, 0.0);
  let wide = textureSampleLevel(lightBlurTex, volSamp, uv + vec3<f32>(0.0, 0.042, 0.0), 0.0);
  let indirect = local.b * 0.31 + wide.b * 0.52;

  var direct = tu.directAndHaze.xyz;
  if (tu.tw[0].w > 0.0) {
    direct = mix(tu.tw[2].rgb, tu.tw[3].rgb, smoothstep(0.6, 3.5, p.y));
  }
  let skyCol = tu.skyAndHalo.xyz;
  let bounce = tu.bounceAndSeq.xyz;
  var fill = skyCol * (0.038 + 0.095 * h + (0.16 + 0.34 * h) * openSky)
           + bounce * (0.245 + 0.19 * (1.0 - h));
  fill += aperture.a * 0.26 * (bounce * 0.76 + direct * 0.041 + skyCol * 0.092);

  let reflected = direct * (multiple + indirect) + fill;
  let back = smoothstep(0.03, 0.91, -mu);
  let relief = mix(0.42, 1.0, openSky);
  let shoulder = mix(1.0, 0.49 * relief + 0.06, back);
  return (direct * beam + tu.sunLocalAndSc.w * reflected) * shoulder;
}

fn intersectBox(p: vec3<f32>, rd: vec3<f32>) -> vec2<f32> {
  let isBlanket = tu.offsetAndKnd.w > 2.5;
  let r = select(vec3<f32>(-1.0), vec3<f32>(1.0), rd >= vec3<f32>(0.0)) / max(abs(rd), vec3<f32>(1e-6));
  var box = tu.spanAndExt.xyz;
  if (isBlanket) { box = vec3<f32>(140.0, box.y, 140.0); }
  let origin = tu.originAndEro.xyz;
  let a = (origin - 0.5 * box - p) * r;
  let b = (origin + 0.5 * box - p) * r;
  let lo = min(a, b);
  let hi = max(a, b);
  return vec2<f32>(max(0.0, max(lo.x, max(lo.y, lo.z))), min(hi.x, min(hi.y, hi.z)));
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let cw = u32(tu.camForward.w);
  let ch = u32(tu.cloudBasisFwd.w);
  if (gid.x >= cw || gid.y >= ch) { return; }

  let uv01 = (vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5)) / vec2<f32>(f32(cw), f32(ch));
  let ndc = vec2<f32>(uv01.x * 2.0 - 1.0, 1.0 - uv01.y * 2.0);
  let cameraRay = normalize(
    tu.camForward.xyz
    + tu.camRight.xyz * (ndc.x * tu.camRight.w * tu.camUp.w)
    + tu.camUp.xyz * (ndc.y * tu.camRight.w)
  );

  let twilight = tu.tw[0].w > 0.0;
  let rdWorld = foldedRay(cameraRay, tu.tw[0].xyz, tu.tw[7], tu.tw[9]);
  if (rdWorld.y < -0.02) {
    textureStore(outCloudRaw, vec2<i32>(gid.xy), vec4<f32>(0.0, 0.0, 0.0, 1.0));
    return;
  }

  // Transform world ray into Cloud Lab local frame (+Z toward hero cloud)
  let rd = normalize(vec3<f32>(
    dot(rdWorld, tu.cloudBasisRgt.xyz),
    rdWorld.y,
    dot(rdWorld, tu.cloudBasisFwd.xyz)
  ));

  let eye = tu.eyeAndSec.xyz;
  let sun = tu.sunLocalAndSc.xyz;
  let mu = clamp(dot(rd, sun), -1.0, 1.0);
  let jitter = ignTemporal(vec2<f32>(f32(gid.x), f32(gid.y)), tu.bounceAndSeq.w);
  let isBlanket = tu.offsetAndKnd.w > 2.5;

  var bounds = intersectBox(eye, rd);
  var limit = max(length(tu.originAndEro.xyz - eye) + 0.54 * length(tu.spanAndExt.xyz), 1.0);
  if (isBlanket) {
    limit = 42.0;
    bounds.y = min(bounds.y, limit);
  }

  // Cloud Lab 4-lobe HG phase (crisp forward silver lining + back-scatter)
  var phase = 0.22 + 0.345 * forwardPhase(mu, 0.64) + 0.048 * forwardPhase(mu, 0.89) + 0.13 * forwardPhase(mu, -0.28);
  if (twilight) { phase = 0.48 * dropletPhase(mu, tu.tw[8]); }
  let shower = select(0.0, showerStrength(tu.tw[7].z), twilight && !isBlanket);
  let streakLight = 0.274 * tu.tw[4].rgb + tu.tw[2].rgb * (0.115 + 0.68 * pow(max(mu, 0.0), 24.0));
  var T = 1.0;
  var sum = vec3<f32>(0.0);
  var t = bounds.x;
  var first = 0.0;
  let stepSize = 0.042;
  let ext = tu.spanAndExt.w;
  let skirt = 0.15 * min(1.48, tu.originAndEro.w * 0.74);

  if (bounds.x < bounds.y) {
    for (var i = 0; i < 380; i = i + 1) {
      if (t >= bounds.y || T < 0.004) { break; }
      var ds = stepSize * (0.55 + 0.45 * smoothstep(0.0, 0.72, t) + 0.04 * t);
      if (isBlanket) { ds += max(0.0, t - 6.0) * 0.019; }
      let height = eye.y + (t + jitter * ds) * rd.y;
      if (shower > 0.0 && height < 1.08 && height > 0.03) {
        let source = advect(fallSource(eye + (t + jitter * ds) * rd));
        let core = textureSampleLevel(fieldTex, volSamp, clCoord(source, tu.originAndEro.xyz, tu.spanAndExt.xyz), 0.0).r;
        let rain = shower * virga(source, height, core, tu.eyeAndSec.w);
        let r = T * (1.0 - exp(-2.64 * rain * ds));
        first += r * t;
        sum += r * streakLight;
        T -= r;
      }
      let p = advect(eye + (t + jitter * ds) * rd);
      var d = textureSampleLevel(fieldTex, volSamp, clCoord(p, tu.originAndEro.xyz, tu.spanAndExt.xyz), 0.0).r - 0.5;
      if (d < -skirt - 0.016) {
        t += ds;
        continue;
      }
      if (d < 0.39) {
        d = boundary(p, d, true);
      }
      var liquid = 1.0;
      if (twilight && !isBlanket) {
        let dry = dryAir(p);
        // Below cloud base droplets evaporate. Small gaps keep wisps of scud.
        let base = 0.73 + 0.22 * dry + 0.039 * sin(p.z * 1.93 + p.x);
        d = min(d - dry * 0.84, 1.86 * (height - base));
        liquid = exp(-3.1 * dry);
      }
      let k = clMask(d) * liquid;
      if (k > 0.0002) {
        let light = scatter(p, mu, k, phase, liquid);
        let w = T * (1.0 - exp(-k * ext * ds));
        first += w * t;
        sum += w * light;
        T -= w;
      }
      t += ds;
    }
  }

  T *= smoothstep(0.004, 0.008, T);
  let travel = first + T * limit;
  let haze = tu.directAndHaze.w;
  let rays = tu.flowAndRays.w;

  // 3D volumetric air shafts in unoccupied air (crepuscular shadow & sunlit corridors)
  let airLen = min(22.0, travel);
  var shaftAdd = vec3<f32>(0.0);
  if (airLen > 0.0 && rays > 0.0) {
    var occluded = 0.0;
    let nSteps = 20;
    for (var j = 0; j < 20; j = j + 1) {
      let q = eye + airLen * ((f32(j) + jitter) / f32(nSteps)) * rd;
      let interval = intersectBox(q, sun);
      if (interval.x >= interval.y) { continue; }
      let uvS = clCoord(advect(q + sun * interval.x), tu.originAndEro.xyz, tu.spanAndExt.xyz);
      let vis = textureSampleLevel(lightTex, volSamp, uvS, 0.0).r;
      occluded += (1.0 - vis * vis) * exp(-0.093 * interval.x);
    }
    let path = occluded * airLen / f32(nSteps);
    let forward = pow(max(0.0, mu), 6.0);
    // Bright sunlit volumetric shafts in unoccluded air corridors
    shaftAdd = tu.directAndHaze.xyz * rays * haze * (0.0006 + 0.0115 * forward)
             * max(0.0, airLen - path) * exp(-0.085 * path);
    // Subtle volumetric shadow darkening on cloud radiance
    let shadowStr = rays * haze * path;
    sum *= exp(-min(0.65, shadowStr * (0.045 + forward * 0.065) * (0.66 + 0.34 * T)));
  }

  if (twilight) {
    sum = coastalMist(sum, T, travel, mu);
    // Mid-level tufts and fibrous cirrus sit behind the near volume. Their
    // transmittance masks both the solar limb and its reflection.
    let upper = upperLayers(rdWorld, tu.eyeAndSec.w, 2.0 * tu.camRight.w / tu.cloudBasisFwd.w);
    sum += T * upper.rgb;
    T *= upper.a;
  }

  // Horizon fade so clouds never clip harshly below the sea line
  let horizMask = smoothstep(-0.015, 0.025, rdWorld.y);
  let outRgb = (sum + shaftAdd) * tu.cloudBasisRgt.w * horizMask;
  let outT = mix(1.0, T, horizMask);
  textureStore(outCloudRaw, vec2<i32>(gid.xy), vec4<f32>(outRgb, outT));
}
`;

export interface CloudLabWebGpuParams {
  readonly preset: CloudLabPresetId;
  readonly seed: number;
  readonly lightDirWorld: readonly [number, number, number];
  readonly directRgb: readonly [number, number, number];
  readonly skyRgb: readonly [number, number, number];
  readonly bounceRgb: readonly [number, number, number];
  readonly scattering: number;
  readonly rays: number;
  readonly haze: number;
  readonly halo: number;
  readonly exposureScale: number;
  readonly seconds: number;
  readonly camRight: readonly [number, number, number];
  readonly camUp: readonly [number, number, number];
  readonly camForward: readonly [number, number, number];
  readonly tanHalfFov: number;
  readonly aspect: number;
  readonly cloudW: number;
  readonly cloudH: number;
  readonly ignPhase: number;
  readonly twilight?: TwilightFrame | undefined;
}

interface CloudLabPipelines {
  readonly noisePipeline: GPUComputePipelineLike;
  readonly fieldPipeline: GPUComputePipelineLike;
  readonly lightPipeline: GPUComputePipelineLike;
  readonly blurPipeline: GPUComputePipelineLike;
  readonly tracePipeline: GPUComputePipelineLike;
}

export class CloudLabWebGpuEngine {
  private readonly device: GPUDeviceLike;
  private readonly cellsTex: GPUTextureLike;
  private readonly formTex: GPUTextureLike;
  private readonly fieldTex: GPUTextureLike;
  private readonly lightTex: GPUTextureLike;
  private readonly lightBlurTex: GPUTextureLike;
  private readonly cellsSamp: unknown;
  private readonly clampSamp: unknown;
  private readonly mirrorSamp: unknown;

  private readonly bakeUniformBuf: GPUBufferLike;
  private readonly traceUniformBuf: GPUBufferLike;
  private readonly bakeData = new Float32Array(16);
  private readonly traceData = new Float32Array(56 + SKY_HEADER * 4);

  private readonly noisePipeline: GPUComputePipelineLike;
  private readonly fieldPipeline: GPUComputePipelineLike;
  private readonly lightPipeline: GPUComputePipelineLike;
  private readonly blurPipeline: GPUComputePipelineLike;
  private readonly tracePipeline: GPUComputePipelineLike;

  private noiseBaked = false;
  private formKey = "";
  private lightKey = "";
  private scaffoldOffset: readonly [number, number, number] = [0, 0, 0];
  private cachedTraceOutTex: GPUTextureLike | null = null;
  private cachedTraceIsBlanket = false;
  private cachedTraceBg: unknown = null;

  static async createAsync(device: GPUDeviceLike): Promise<CloudLabWebGpuEngine> {
    const [noisePipeline, fieldPipeline, lightPipeline, blurPipeline, tracePipeline] =
      await Promise.all([
        createComputePipelineCompat(device, {
          label: "cloud-lab-noise-bake",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "cloud-lab-noise", code: CLOUD_LAB_NOISE_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "cloud-lab-field-bake",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "cloud-lab-field", code: CLOUD_LAB_FIELD_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "cloud-lab-light-bake",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "cloud-lab-light", code: CLOUD_LAB_LIGHT_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "cloud-lab-light-blur",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "cloud-lab-blur", code: CLOUD_LAB_BLUR_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "cloud-lab-trace",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "cloud-lab-trace", code: CLOUD_LAB_TRACE_WGSL }),
            entryPoint: "main",
          },
        }),
      ]);
    return new CloudLabWebGpuEngine(device, {
      noisePipeline,
      fieldPipeline,
      lightPipeline,
      blurPipeline,
      tracePipeline,
    });
  }

  constructor(device: GPUDeviceLike, precompiled?: CloudLabPipelines) {
    this.device = device;

    this.cellsTex = device.createTexture({
      label: "cloud-lab-cells-96",
      size: [NOISE_DIM, NOISE_DIM, NOISE_DIM],
      dimension: "3d",
      format: "rgba8unorm",
      usage: GPU_TEXTURE_USAGE.STORAGE_BINDING | GPU_TEXTURE_USAGE.TEXTURE_BINDING,
    });

    this.formTex = device.createTexture({
      label: "cloud-lab-form-112x80x112",
      size: [FORM_GRID[0], FORM_GRID[1], FORM_GRID[2]],
      dimension: "3d",
      format: "r8unorm",
      usage: GPU_TEXTURE_USAGE.TEXTURE_BINDING | GPU_TEXTURE_USAGE.COPY_DST,
    });

    this.fieldTex = device.createTexture({
      label: "cloud-lab-field-160x112x160",
      size: [FIELD_SIZE[0], FIELD_SIZE[1], FIELD_SIZE[2]],
      dimension: "3d",
      format: "rgba8unorm",
      usage: GPU_TEXTURE_USAGE.STORAGE_BINDING | GPU_TEXTURE_USAGE.TEXTURE_BINDING,
    });

    this.lightTex = device.createTexture({
      label: "cloud-lab-light-96x72x96",
      size: [LIGHT_SIZE[0], LIGHT_SIZE[1], LIGHT_SIZE[2]],
      dimension: "3d",
      format: "rgba8unorm",
      usage: GPU_TEXTURE_USAGE.STORAGE_BINDING | GPU_TEXTURE_USAGE.TEXTURE_BINDING,
    });

    this.lightBlurTex = device.createTexture({
      label: "cloud-lab-light-blur-48x36x48",
      size: [BLUR_SIZE[0], BLUR_SIZE[1], BLUR_SIZE[2]],
      dimension: "3d",
      format: "rgba8unorm",
      usage: GPU_TEXTURE_USAGE.STORAGE_BINDING | GPU_TEXTURE_USAGE.TEXTURE_BINDING,
    });

    this.cellsSamp = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "repeat",
      addressModeV: "repeat",
      addressModeW: "repeat",
    });

    this.clampSamp = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
      addressModeW: "clamp-to-edge",
    });

    this.mirrorSamp = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "mirror-repeat",
      addressModeV: "clamp-to-edge",
      addressModeW: "mirror-repeat",
    });

    this.bakeUniformBuf = device.createBuffer({
      label: "cloud-lab-bake-uniforms",
      size: 64,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });

    this.traceUniformBuf = device.createBuffer({
      label: "cloud-lab-trace-uniforms",
      size: this.traceData.byteLength,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });

    this.noisePipeline =
      precompiled?.noisePipeline ??
      device.createComputePipeline({
        label: "cloud-lab-noise-bake",
        layout: "auto",
        compute: {
          module: device.createShaderModule({ label: "cloud-lab-noise", code: CLOUD_LAB_NOISE_WGSL }),
          entryPoint: "main",
        },
      });

    this.fieldPipeline =
      precompiled?.fieldPipeline ??
      device.createComputePipeline({
        label: "cloud-lab-field-bake",
        layout: "auto",
        compute: {
          module: device.createShaderModule({ label: "cloud-lab-field", code: CLOUD_LAB_FIELD_WGSL }),
          entryPoint: "main",
        },
      });

    this.lightPipeline =
      precompiled?.lightPipeline ??
      device.createComputePipeline({
        label: "cloud-lab-light-bake",
        layout: "auto",
        compute: {
          module: device.createShaderModule({ label: "cloud-lab-light", code: CLOUD_LAB_LIGHT_WGSL }),
          entryPoint: "main",
        },
      });

    this.blurPipeline =
      precompiled?.blurPipeline ??
      device.createComputePipeline({
        label: "cloud-lab-light-blur",
        layout: "auto",
        compute: {
          module: device.createShaderModule({ label: "cloud-lab-blur", code: CLOUD_LAB_BLUR_WGSL }),
          entryPoint: "main",
        },
      });

    this.tracePipeline =
      precompiled?.tracePipeline ??
      device.createComputePipeline({
        label: "cloud-lab-trace",
        layout: "auto",
        compute: {
          module: device.createShaderModule({ label: "cloud-lab-trace", code: CLOUD_LAB_TRACE_WGSL }),
          entryPoint: "main",
        },
      });
  }

  private uploadFormScaffold(data: Uint8Array): void {
    const [nx, ny, nz] = FORM_GRID;
    // WebGPU requires bytesPerRow to be a multiple of 256
    const bytesPerRow = 256;
    const padded = new Uint8Array(bytesPerRow * ny * nz);
    for (let z = 0; z < nz; z++) {
      for (let y = 0; y < ny; y++) {
        const srcOff = (z * ny + y) * nx;
        const dstOff = (z * ny + y) * bytesPerRow;
        padded.set(data.subarray(srcOff, srcOff + nx), dstOff);
      }
    }
    this.device.queue.writeTexture?.(
      { texture: this.formTex },
      padded,
      { bytesPerRow, rowsPerImage: ny },
      [nx, ny, nz],
    );
  }

  encodeTrace(
    enc: GPUCommandEncoderLike,
    params: CloudLabWebGpuParams,
    outCloudRaw: GPUTextureLike,
  ): void {
    const spec = CLOUD_LAB_PRESETS[params.preset];
    const isBlanket = spec.kind === 5;
    const volSamp = isBlanket ? this.mirrorSamp : this.clampSamp;

    // Align hero cloud right in front of the Sun/Moon azimuth (slightly offset
    // by +2.4° for cumulus so the sun peeks right behind the glowing cleft!)
    const lx = params.lightDirWorld[0];
    const ly = params.lightDirWorld[1];
    const lz = params.lightDirWorld[2];
    const hLen = Math.hypot(lx, lz);
    const baseFwdX = hLen > 1e-4 ? lx / hLen : 0;
    const baseFwdZ = hLen > 1e-4 ? lz / hLen : -1;
    const cleftAngle = isBlanket ? 0.0 : 0.042;
    const ca = Math.cos(cleftAngle);
    const sa = Math.sin(cleftAngle);
    // The moving sun passes through gaps in a geographically fixed bank.
    const cloudFwdX = params.twilight ? 0 : baseFwdX * ca - baseFwdZ * sa;
    const cloudFwdZ = params.twilight ? -1 : baseFwdX * sa + baseFwdZ * ca;
    // Right-handed horizontal right vector (cloudRight × UP = -cloudFwd -> wait:
    // we want dot(rd, cloudRight) = +X screen right when looking along cloudFwd)
    // In Three.js/WebGPU world (+Y up), looking along fwd = (fx, 0, fz),
    // screen right = normalize(cross(fwd, UP)) = (-fz, 0, fx).
    const cloudRgtX = -cloudFwdZ;
    const cloudRgtZ = cloudFwdX;

    const sunLocalX = lx * cloudRgtX + lz * cloudRgtZ;
    const sunLocalY = ly;
    const sunLocalZ = lx * cloudFwdX + lz * cloudFwdZ;
    const sLen = Math.hypot(sunLocalX, sunLocalY, sunLocalZ) || 1;
    const slx = sunLocalX / sLen;
    const sly = sunLocalY / sLen;
    const slz = sunLocalZ / sLen;

    // 1. One-time 96³ noise volume bake
    if (!this.noiseBaked) {
      const bg = this.device.createBindGroup({
        layout: this.noisePipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: this.cellsTex.createView() }],
      });
      const pass = enc.beginComputePass({ label: "cloud-lab-noise" });
      pass.setPipeline(this.noisePipeline);
      pass.setBindGroup(0, bg);
      pass.dispatchWorkgroups(NOISE_DIM / 4, NOISE_DIM / 4, NOISE_DIM / 4);
      pass.end();
      this.noiseBaked = true;
    }

    // 2. Rebuild scaffold & eroded field when preset or seed changes
    const arrangement = params.twilight && !isBlanket ? "coastal" : "lab";
    const nextFormKey = `${params.preset}|${params.seed}|${arrangement}`;
    let fieldRebuilt = false;
    if (nextFormKey !== this.formKey) {
      const scaffold = buildCloudScaffold(params.preset, params.seed, FORM_GRID, arrangement);
      this.scaffoldOffset = scaffold.offset;
      this.uploadFormScaffold(scaffold.data);
      this.formKey = nextFormKey;
      fieldRebuilt = true;
    }

    const nextLightKey = `${nextFormKey}|${slx.toFixed(2)},${sly.toFixed(2)},${slz.toFixed(2)}`;
    const needLight = fieldRebuilt || nextLightKey !== this.lightKey;

    if (fieldRebuilt || needLight) {
      const b = this.bakeData;
      b[0] = spec.span[0];
      b[1] = spec.span[1];
      b[2] = spec.span[2];
      b[3] = spec.extinction * spec.density;
      b[4] = 0;
      b[5] = spec.center;
      b[6] = 0;
      b[7] = spec.erosion;
      b[8] = this.scaffoldOffset[0];
      b[9] = this.scaffoldOffset[1];
      b[10] = this.scaffoldOffset[2];
      b[11] = spec.kind;
      b[12] = slx;
      b[13] = sly;
      b[14] = slz;
      b[15] = 0;
      this.device.queue.writeBuffer(this.bakeUniformBuf, 0, b);
    }

    if (fieldRebuilt) {
      const bg = this.device.createBindGroup({
        layout: this.fieldPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.bakeUniformBuf } },
          { binding: 1, resource: this.cellsTex.createView() },
          { binding: 2, resource: this.cellsSamp },
          { binding: 3, resource: this.formTex.createView() },
          { binding: 4, resource: volSamp },
          { binding: 5, resource: this.fieldTex.createView() },
        ],
      });
      const pass = enc.beginComputePass({ label: "cloud-lab-field" });
      pass.setPipeline(this.fieldPipeline);
      pass.setBindGroup(0, bg);
      pass.dispatchWorkgroups(FIELD_SIZE[0] / 4, FIELD_SIZE[1] / 4, FIELD_SIZE[2] / 4);
      pass.end();
    }

    if (needLight) {
      const lightBg = this.device.createBindGroup({
        layout: this.lightPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.bakeUniformBuf } },
          { binding: 1, resource: this.fieldTex.createView() },
          { binding: 2, resource: volSamp },
          { binding: 3, resource: this.lightTex.createView() },
        ],
      });
      const lPass = enc.beginComputePass({ label: "cloud-lab-light" });
      lPass.setPipeline(this.lightPipeline);
      lPass.setBindGroup(0, lightBg);
      lPass.dispatchWorkgroups(LIGHT_SIZE[0] / 4, LIGHT_SIZE[1] / 4, LIGHT_SIZE[2] / 4);
      lPass.end();

      const blurBg = this.device.createBindGroup({
        layout: this.blurPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.lightTex.createView() },
          { binding: 1, resource: volSamp },
          { binding: 2, resource: this.lightBlurTex.createView() },
        ],
      });
      const bPass = enc.beginComputePass({ label: "cloud-lab-blur" });
      bPass.setPipeline(this.blurPipeline);
      bPass.setBindGroup(0, blurBg);
      bPass.dispatchWorkgroups(BLUR_SIZE[0] / 4, BLUR_SIZE[1] / 4, BLUR_SIZE[2] / 4);
      bPass.end();

      this.lightKey = nextLightKey;
    }

    // 3. Per-frame volumetric raymarch + 3D air shafts into outCloudRaw
    const t = this.traceData;
    t[0] = spec.span[0];
    t[1] = spec.span[1];
    t[2] = spec.span[2];
    t[3] = spec.extinction * spec.density;
    t[4] = 0;
    t[5] = spec.center;
    t[6] = 0;
    t[7] = spec.erosion;
    t[8] = this.scaffoldOffset[0];
    t[9] = this.scaffoldOffset[1];
    t[10] = this.scaffoldOffset[2];
    t[11] = spec.kind;
    t[12] = slx;
    t[13] = sly;
    t[14] = slz;
    t[15] = params.scattering;
    t[16] = 0;
    t[17] = arrangement === "coastal" ? 0 : spec.eyeY;
    t[18] = arrangement === "coastal" ? -19.4 : spec.eyeZ;
    t[19] = params.seconds;
    t[20] = spec.shear;
    t[21] = spec.lift;
    t[22] = spec.swirl;
    t[23] = params.rays;
    t[24] = params.directRgb[0];
    t[25] = params.directRgb[1];
    t[26] = params.directRgb[2];
    t[27] = params.haze;
    t[28] = params.skyRgb[0];
    t[29] = params.skyRgb[1];
    t[30] = params.skyRgb[2];
    t[31] = params.halo;
    t[32] = params.bounceRgb[0];
    t[33] = params.bounceRgb[1];
    t[34] = params.bounceRgb[2];
    t[35] = params.ignPhase;
    t[36] = params.camRight[0];
    t[37] = params.camRight[1];
    t[38] = params.camRight[2];
    t[39] = params.tanHalfFov;
    t[40] = params.camUp[0];
    t[41] = params.camUp[1];
    t[42] = params.camUp[2];
    t[43] = params.aspect;
    t[44] = params.camForward[0];
    t[45] = params.camForward[1];
    t[46] = params.camForward[2];
    t[47] = params.cloudW;
    t[48] = cloudFwdX;
    t[49] = 0;
    t[50] = cloudFwdZ;
    t[51] = params.cloudH;
    t[52] = cloudRgtX;
    t[53] = 0;
    t[54] = cloudRgtZ;
    t[55] = params.exposureScale;
    if (params.twilight) t.set(params.twilight.uniforms.subarray(0, SKY_HEADER * 4), 56);
    else t.fill(0, 56);
    this.device.queue.writeBuffer(this.traceUniformBuf, 0, t);

    if (
      this.cachedTraceOutTex !== outCloudRaw ||
      this.cachedTraceIsBlanket !== isBlanket ||
      !this.cachedTraceBg
    ) {
      this.cachedTraceOutTex = outCloudRaw;
      this.cachedTraceIsBlanket = isBlanket;
      this.cachedTraceBg = this.device.createBindGroup({
        layout: this.tracePipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.traceUniformBuf } },
          { binding: 1, resource: this.cellsTex.createView() },
          { binding: 2, resource: this.cellsSamp },
          { binding: 3, resource: this.fieldTex.createView() },
          { binding: 4, resource: this.lightTex.createView() },
          { binding: 5, resource: this.lightBlurTex.createView() },
          { binding: 6, resource: volSamp },
          { binding: 7, resource: outCloudRaw.createView() },
        ],
      });
    }

    const tPass = enc.beginComputePass({ label: "cloud-lab-trace" });
    tPass.setPipeline(this.tracePipeline);
    tPass.setBindGroup(0, this.cachedTraceBg);
    tPass.dispatchWorkgroups(
      Math.ceil(params.cloudW / 8),
      Math.ceil(params.cloudH / 8),
      1,
    );
    tPass.end();
  }

  dispose(): void {
    this.cellsTex.destroy();
    this.formTex.destroy();
    this.fieldTex.destroy();
    this.lightTex.destroy();
    this.lightBlurTex.destroy();
    this.bakeUniformBuf.destroy();
    this.traceUniformBuf.destroy();
  }
}
