// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Shared WebGPU (Apple Metal-native) Compute Ocean + Nanite 4×4×4 64-Bit
 * Volumetric Cloud Brickmap + PBR Mesh Composite Engine.
 *
 * Powers BOTH:
 *   1. `/lab/ripple` (Leonida Hyperreal Ocean, Sky & Volumetric Cloud Engine)
 *   2. `/` Footer ("Laptop by the Sea" — CAD MacBook Air + teak ledge composited
 *      with hardware depth buffer directly over the Metal Compute Ocean & Clouds!)
 *
 * Metal / WebGPU Close-to-the-Metal Pipeline:
 *   - Pass 1 (Workgroup Shared-Memory 64×64 FFT, horizontal + vertical, 3 cascades):
 *     Computes Horvath JONSWAP/TMA ocean height, choppy displacement, and exact
 *     surface slopes/Jacobian foam in Metal `var<workgroup>` threadgroup memory.
 *   - Pass 2 (Nanite Cloud Brickmap Builder, 32×8×32 macro bricks of 4×4×4 64-bit masks):
 *     Voxelizes wind-advected 3D volumetric cloud formations into 64-bit occupancy
 *     bitmasks (`maskLo`, `maskHi`) + max density bounds.
 *   - Pass 3 (Primary Ray Sky + Hierarchical 64-Bit DDA Cloud Brickmap + Analytical/FFT
 *     Ocean Surface + Sandbar Bathymetry + Bioluminescence + Vapor Fog + Rain):
 *     Skips empty cloud bricks in 1 bitwise check, runs blue-noise jittered multi-
 *     scattering inside occupied bricks, evaluates reflected sky/clouds on 3-cascade
 *     FFT ocean normals, and writes HDR `rgba16float`.
 *   - Pass 4 (Optional Hardware Depth-Tested PBR Mesh Pass on Apple Metal):
 *     Renders the 3D CAD MacBook Air + teak ledge + live 2K Vapor Menu Bar / Rex
 *     CanvasTexture (`copyExternalImageToTexture`) directly in the same command buffer!
 *   - Pass 5 (ACES / AgX / Post-Processing Tone Map Present onto native swapchain).
 */

import {
  CLOUD_FORMATION_PROFILES,
  evaluateSolarState,
  type CloudFormationId,
  type LeonidaDisplayMode,
  type LeonidaOceanParams,
} from "./leonida-ocean.js";
import { TWILIGHT_FLOATS, TWILIGHT_VECTORS, type TwilightFrame } from "./twilight.js";
import { TWILIGHT_SKY_WGSL } from "./twilight-shaders.js";
import { CloudLabWebGpuEngine } from "./cloud-lab-webgpu.js";
import type { CloudLabPresetId } from "./cloud-lab-forms.js";
import {
  GALACTIC_CENTER_EQ,
  GALACTIC_NORTH_EQ,
  getAllSkyStarCatalog,
} from "./celestial-sky.js";
import {
  acquireMetalWebGpuDevice,
  createComputePipelineCompat,
  createRenderPipelineCompat,
  GPU_BUFFER_USAGE,
  GPU_MAP_MODE_READ,
  GPU_TEXTURE_USAGE,
  type GPUBufferLike,
  type GPUCanvasContextLike,
  type GPUComputePipelineLike,
  type GPUDeviceLike,
  type GPURenderPipelineLike,
  type GPUTextureLike,
  type MetalWebGpuCapabilities,
} from "./webgpu-metal-device.js";

export interface MetalMeshMaterialSpec {
  readonly baseColor: readonly [number, number, number];
  readonly metalness: number;
  readonly roughness: number;
  readonly emissive: readonly [number, number, number];
  readonly isScreen?: boolean;
  readonly isBacklitKey?: boolean;
  readonly isWood?: boolean;
  readonly albedoCanvas?: HTMLCanvasElement | undefined;
  readonly bumpCanvas?: HTMLCanvasElement | undefined;
  readonly emissiveCanvas?: HTMLCanvasElement | undefined;
  readonly bumpScale?: number | undefined;
  readonly uvRepeat?: readonly [number, number] | undefined;
  readonly tag?: string | undefined;
}

export interface MetalMeshUploadSpec {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly indices: Uint32Array;
  readonly material: MetalMeshMaterialSpec;
}

export interface MetalOceanCamera {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fovDeg: number;
}

export interface MetalGlassConfig {
  readonly tableZ?: readonly [number, number];
  readonly position: readonly [number, number, number];
  readonly scale: number;
}

export interface MetalOceanTelemetry {
  readonly backendLabel: string;
  readonly isAppleMetal: boolean;
  readonly hasF16: boolean;
  readonly hasSubgroups: boolean;
  readonly hasTimestampQuery: boolean;
  readonly gpuUs: number | null;
  readonly occupiedCloudBricks: number;
  readonly totalCloudBricks: number;
  readonly resolution: string;
}

const CLOUD_MX = 32;
const CLOUD_MY = 8;
const CLOUD_MZ = 32;
const TOTAL_CLOUD_BRICKS = CLOUD_MX * CLOUD_MY * CLOUD_MZ; // 8,192 4×4×4 bricks = 524,288 cloud voxels

const FORMATION_INDEX: Record<CloudFormationId, number> = {
  "clear-halo": 0,
  "trade-cumulus": 1,
  "towering-cumulonimbus": 2,
  "altocumulus-mackerel": 3,
  stratocumulus: 4,
  "cirrus-mares-tails": 5,
  "tropical-squall": 6,
};

const DISPLAY_MODE_INDEX: Record<LeonidaDisplayMode, number> = {
  "cinema-agx": 0,
  "pbr-neutral": 1,
  "inspect-bathymetry": 2,
  "inspect-seabed": 3,
  "inspect-normals": 4,
  "inspect-biolum": 5,
};

/* ---------------- Pass 1: Workgroup Shared-Memory 64×64 FFT --------------- */
const OCEAN_FFT_WGSL = /* wgsl */ `
struct FftUniforms {
  wind       : vec4<f32>, // x = windSpeed, y = windAngleRad, z = timeSec, w = choppiness
  cascades   : vec4<f32>, // x = L0, y = L1, z = L2, w = swell
};

@group(0) @binding(0) var<uniform> fu : FftUniforms;
// 3 cascades × 64 × 64 × vec4<f32>(height, dispX, dispZ, slopeMag)
@group(0) @binding(1) var<storage, read_write> tmpBuf : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read_write> outBuf : array<vec4<f32>>;

const N : u32 = 64u;
const PI : f32 = 3.14159265359;
const TAU : f32 = 6.28318530718;

var<workgroup> smemH : array<vec2<f32>, 64>;
var<workgroup> smemX : array<vec2<f32>, 64>;

fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
  return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

fn hash2(p: vec2<f32>) -> vec2<f32> {
  let q = vec2<f32>(dot(p, vec2<f32>(127.1, 311.7)), dot(p, vec2<f32>(269.5, 183.3)));
  return fract(sin(q) * 43758.5453123);
}

fn jonswapSpectrum(kVec: vec2<f32>, windDir: vec2<f32>, U: f32, swell: f32) -> f32 {
  let k = length(kVec);
  if (k < 1e-4) { return 0.0; }
  let g = 9.81;
  let w = sqrt(g * k);
  let wp = max(0.28, 0.855 * g / max(U, 1.5));
  let alpha = 0.0081 * pow(max(U, 1.5) / 10.0, 0.35);
  let r = w / wp;
  let sigma = select(0.09, 0.07, w <= wp);
  let peakBoost = exp(-0.5 * pow((w - wp) / (sigma * wp), 2.0));
  let gamma = mix(1.8, 3.3, clamp(swell, 0.0, 1.0));
  let pm = (alpha * g * g / pow(max(w, 0.05), 5.0)) * exp(-1.25 * pow(wp / max(w, 0.05), 4.0));
  let S = pm * pow(gamma, peakBoost);
  let kHat = kVec / k;
  let align = max(dot(kHat, windDir), 0.0);
  let dirSpread = mix(0.18, pow(align, 2.0 + swell * 3.0), 0.85);
  return sqrt(max(S * dirSpread / (k * k + 0.02), 0.0)) * 0.24;
}

fn bitReverse6(v: u32) -> u32 {
  var r : u32 = 0u;
  for (var i : u32 = 0u; i < 6u; i = i + 1u) {
    r = (r << 1u) | ((v >> i) & 1u);
  }
  return r;
}

fn radix2Butterfly(tid: u32) {
  for (var s : u32 = 1u; s <= 6u; s = s + 1u) {
    let m = 1u << s;
    let half = m >> 1u;
    let group = tid / m;
    let j = tid % m;
    let isLower = j < half;
    let partner = select(tid - half, tid + half, isLower);
    let kIdx = j % half;
    let ang = -TAU * f32(kIdx) / f32(m);
    let tw = vec2<f32>(cos(ang), sin(ang));

    let aH = smemH[tid];
    let bH = smemH[partner];
    let aX = smemX[tid];
    let bX = smemX[partner];
    workgroupBarrier();

    if (isLower) {
      smemH[tid] = aH + cmul(tw, bH);
      smemX[tid] = aX + cmul(tw, bX);
    } else {
      smemH[tid] = bH - cmul(tw, aH);
      smemX[tid] = bX - cmul(tw, aX);
    }
    workgroupBarrier();
  }
}

@compute @workgroup_size(64, 1, 1)
fn fftHorizontal(@builtin(local_invocation_id) lid : vec3<u32>, @builtin(workgroup_id) wid : vec3<u32>) {
  let x = lid.x;
  let y = wid.y;
  let cascade = wid.z;
  let L = select(select(fu.cascades.z, fu.cascades.y, cascade == 1u), fu.cascades.x, cascade == 0u);
  let windDir = vec2<f32>(cos(fu.wind.y), sin(fu.wind.y));

  let rx = bitReverse6(x);
  let kx = f32(i32(rx) - 32) * TAU / max(L, 1.0);
  let ky = f32(i32(y) - 32) * TAU / max(L, 1.0);
  let kVec = vec2<f32>(kx, ky);
  let kLen = length(kVec);

  let rnd = hash2(vec2<f32>(f32(rx) + f32(cascade) * 71.0, f32(y) + f32(cascade) * 37.0));
  let amp = jonswapSpectrum(kVec, windDir, fu.wind.x, fu.cascades.w) * (0.45 + 0.9 * rnd.x);
  let omega = sqrt(9.81 * max(kLen, 0.001));
  let phase = rnd.y * TAU + omega * fu.wind.z;
  let hK = vec2<f32>(cos(phase), sin(phase)) * amp;
  // Horizontal choppy displacement (-i * kHat * hK)
  let kHat = kVec / max(kLen, 1e-4);
  let dK = vec2<f32>(hK.y, -hK.x) * (kHat.x + kHat.y) * 0.7;

  smemH[x] = hK;
  smemX[x] = dK;
  workgroupBarrier();

  radix2Butterfly(x);

  let idx = cascade * 4096u + y * 64u + x;
  tmpBuf[idx] = vec4<f32>(smemH[x], smemX[x]);
}

@compute @workgroup_size(64, 1, 1)
fn fftVertical(@builtin(local_invocation_id) lid : vec3<u32>, @builtin(workgroup_id) wid : vec3<u32>) {
  let y = lid.x;
  let x = wid.y;
  let cascade = wid.z;
  let ry = bitReverse6(y);

  let src = tmpBuf[cascade * 4096u + ry * 64u + x];
  smemH[y] = src.xy;
  smemX[y] = src.zw;
  workgroupBarrier();

  radix2Butterfly(y);

  let sign = select(-1.0, 1.0, ((x + y) & 1u) == 0u);
  let scale = sign / 4096.0;
  let h = smemH[y].x * scale * 280.0;
  let d = smemX[y].x * scale * 280.0 * fu.wind.w;
  let idx = cascade * 4096u + y * 64u + x;
  outBuf[idx] = vec4<f32>(h, d, smemH[y].y * scale * 280.0, 0.0);
}
`;

/* ----------- Shared Atmosphere & Continuous Volumetric Cloud Core --------- */
const CLOUD_COMMON_WGSL = /* wgsl */ `
struct SceneUniforms {
  camPos      : vec4<f32>, // xyz = camera pos, w = timeSec
  camRight    : vec4<f32>, // xyz = right, w = tanHalfFov
  camUp       : vec4<f32>, // xyz = up, w = aspect
  camForward  : vec4<f32>, // xyz = forward, w = exposureGain
  sunDir      : vec4<f32>, // xyz = sunDir, w = sunElevDeg
  moonDir     : vec4<f32>, // xyz = moonDir, w = moonIllum
  nightAndBio : vec4<f32>, // x = nightFactor, y = biolumIntensity, z = biolumMoonContrast, w = rainAmount
  cloudSpec   : vec4<f32>, // x = coverage, y = density, z = baseKm, w = topKm
  cloudWind   : vec4<f32>, // x = windOffX, y = windOffZ, z = formationIdx, w = naniteBrickDebug
  oceanSpec   : vec4<f32>, // x = windSpeed, y = windAngleRad, z = swell, w = choppiness
  oceanOptics : vec4<f32>, // x = crestBreaking, y = foamIntensity, z = fogDensity, w = renderModeIdx
  sandColor   : vec4<f32>, // rgb = sand linear, w = turbidity
  bioColor    : vec4<f32>, // rgb = biolum linear, w = starsOpacity
  screen      : vec4<f32>, // xy = width/height, z = L0, w = L1
  eqRow0      : vec4<f32>, // xyz = localToEq row 0, w = L2
  eqRow1      : vec4<f32>, // xyz = localToEq row 1, w = twilightFactor
  eqRow2      : vec4<f32>, // xyz = localToEq row 2, w = depthScaleM
  cloudExtra  : vec4<f32>, // x = framePhase, y = cloudW, z = cloudH, w = silverLining
  tw          : array<vec4<f32>, ${TWILIGHT_VECTORS}>,
};

struct CloudBrick {
  maskLo     : u32,
  maskHi     : u32,
  maxDensity : f32,
  avgDensity : f32,
};

const CMX : u32 = 32u;
const CMY : u32 = 8u;
const CMZ : u32 = 32u;
const PI : f32 = 3.14159265359;
const R_EARTH_KM : f32 = 2800.0;
const BRICK_SPAN_XZ_KM : f32 = 80.0;

fn hash21(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn hash31(p: vec3<f32>) -> f32 {
  var p3 = fract(p * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn noise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  // Quintic C2-continuous Hermite curve prevents all value-noise lattice seams!
  let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(
      mix(hash31(i + vec3<f32>(0.0, 0.0, 0.0)), hash31(i + vec3<f32>(1.0, 0.0, 0.0)), w.x),
      mix(hash31(i + vec3<f32>(0.0, 1.0, 0.0)), hash31(i + vec3<f32>(1.0, 1.0, 0.0)), w.x),
      w.y,
    ),
    mix(
      mix(hash31(i + vec3<f32>(0.0, 0.0, 1.0)), hash31(i + vec3<f32>(1.0, 0.0, 1.0)), w.x),
      mix(hash31(i + vec3<f32>(0.0, 1.0, 1.0)), hash31(i + vec3<f32>(1.0, 1.0, 1.0)), w.x),
      w.y,
    ),
    w.z,
  );
}

// Orthonormal 3D octave rotation breaks all axis-aligned lattice periodicity
fn rotOctave3(p: vec3<f32>) -> vec3<f32> {
  return vec3<f32>(
    p.x * 0.80 - p.y * 0.48 + p.z * 0.36,
    p.x * 0.60 + p.y * 0.64 - p.z * 0.48,
    p.y * 0.60 + p.z * 0.80,
  );
}

fn fbmCloud2(p: vec3<f32>) -> f32 {
  var q = p;
  var s = 0.6667 * noise3(q);
  q = rotOctave3(q) * 2.04 + vec3<f32>(13.7, 7.3, 21.1);
  s += 0.3333 * noise3(q);
  return s;
}

fn fbmCloud4(p: vec3<f32>) -> f32 {
  var q = p;
  var s = 0.5333 * noise3(q);
  q = rotOctave3(q) * 2.03 + vec3<f32>(13.7, 7.3, 21.1);
  s += 0.2667 * noise3(q);
  q = rotOctave3(q) * 2.06 + vec3<f32>(7.1, 19.3, 11.7);
  s += 0.1333 * noise3(q);
  q = rotOctave3(q) * 2.04 + vec3<f32>(23.9, 5.1, 17.3);
  s += 0.0667 * noise3(q);
  return s;
}

// Soft inverted-ridge Worley-like billow noise for crisp sculpted cauliflower cumulus domes
fn billowNoise3(p: vec3<f32>) -> f32 {
  let n1 = noise3(p);
  let p2 = rotOctave3(p) * 2.09 + vec3<f32>(9.4, 3.7, 15.2);
  let n2 = noise3(p2);
  let p3 = rotOctave3(p2) * 2.11 + vec3<f32>(4.1, 13.8, 7.6);
  let n3 = noise3(p3);
  let b1 = 1.0 - abs(n1 * 2.0 - 1.0);
  let b2 = 1.0 - abs(n2 * 2.0 - 1.0);
  let b3 = 1.0 - abs(n3 * 2.0 - 1.0);
  return b1 * b1 * 0.56 + b2 * b2 * 0.29 + b3 * b3 * 0.15;
}

fn intersectPlanetShell(ro: vec3<f32>, rd: vec3<f32>, r: f32) -> vec2<f32> {
  let b = dot(ro, rd);
  let c = dot(ro, ro) - r * r;
  let d = b * b - c;
  if (d < 0.0) { return vec2<f32>(-1.0, -1.0); }
  let s = sqrt(d);
  return vec2<f32>(-b - s, -b + s);
}

// Cloud Lab 4-lobe Henyey-Greenstein forward/backscatter phase function:
// isotropic base + warm forward glow (g=0.64) + tight silver-lining spike (g=0.89) + backscatter (-0.28).
fn hgLab(mu: f32, g: f32) -> f32 {
  let d = max(1.0 + g * g - 2.0 * g * mu, 0.0008);
  return (1.0 - g * g) / (d * sqrt(d));
}

fn cloudLabPhase(mu: f32) -> f32 {
  return 0.22
    + 0.335 * hgLab(mu, 0.64)
    + 0.043 * hgLab(mu, 0.89)
    + 0.130 * hgLab(mu, -0.28);
}

// 2D smooth quintic value noise + 4-octave rotated fBm for organic non-lattice weather fronts
fn noise2(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = hash21(i);
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let c = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
}

fn fbm2Rot(p: vec2<f32>) -> f32 {
  var q = p;
  var s = 0.5333 * noise2(q);
  q = vec2<f32>(q.x * 0.80 - q.y * 0.60, q.x * 0.60 + q.y * 0.80) * 2.03 + vec2<f32>(13.7, 7.3);
  s += 0.2667 * noise2(q);
  q = vec2<f32>(q.x * 0.80 - q.y * 0.60, q.x * 0.60 + q.y * 0.80) * 2.06 + vec2<f32>(5.1, 19.3);
  s += 0.1333 * noise2(q);
  q = vec2<f32>(q.x * 0.80 - q.y * 0.60, q.x * 0.60 + q.y * 0.80) * 2.04 + vec2<f32>(21.9, 11.7);
  s += 0.0667 * noise2(q);
  return s;
}

// 100% continuous (C1) 3D volumetric cloud density at planet-relative position p (in km).
// Uses a 2-level domain-warped 2D weather front + 3D sculpted Perlin-billow cauliflower clouds.
// Never clipped to any voxel grid or finite box -> mathematically zero square block artifacts!
fn sampleCloudDensityPlanet(p: vec3<f32>, withDetail: bool, hNormOut: ptr<function, f32>) -> f32 {
  let rain = u.nightAndBio.w;
  let form = u32(u.cloudWind.z + 0.5);
  let effCov = clamp(u.cloudSpec.x + rain * 0.22, 0.0, 1.0);
  if (effCov < 0.015) {
    *hNormOut = 0.0;
    return 0.0;
  }

  let baseKm = u.cloudSpec.z;
  let topKm = max(baseKm + 0.8, u.cloudSpec.w);
  let altKm = length(p) - R_EARTH_KM;
  let hNorm = clamp((altKm - baseKm) / (topKm - baseKm), 0.0, 1.0);
  *hNormOut = hNorm;
  if (hNorm <= 0.002 || hNorm >= 0.998) {
    return 0.0;
  }

  // Physical wind advection + subtle upper-troposphere shear
  let shear = 0.55 + hNorm * 0.55;
  let wx = p.x + u.cloudWind.x * shear;
  let wz = p.z + u.cloudWind.y * shear;
  let xz = vec2<f32>(wx, wz);

  var weatherFreq = 0.14;
  var shapeFreq = 0.42;
  var vertYScale = 0.62;
  var anvilBoost = 0.0;
  var covThreshold = mix(0.76, 0.30, effCov);
  var densScale = 1.0;

  if (form == 0u) {
    // Clear Halo: 90%+ open sky, only rare wispy high cloudlets (zero dark puffs!)
    weatherFreq = 0.18;
    shapeFreq = 0.48;
    covThreshold = mix(0.84, 0.58, effCov);
    densScale = 0.26;
  } else if (form == 1u) {
    // Trade-Wind Cumulus: scattered crisp puffs with generous open blue sky
    weatherFreq = 0.16;
    shapeFreq = 0.46;
    vertYScale = 0.72;
    covThreshold = mix(0.74, 0.32, effCov);
  } else if (form == 2u) {
    // Towering Cumulonimbus: sculpted distinct cumulus towers & dramatic open-sky corridors
    weatherFreq = 0.135;
    shapeFreq = 0.38;
    vertYScale = 0.52;
    covThreshold = mix(0.76, 0.36, effCov);
  } else if (form == 3u) {
    // Altocumulus Mackerel: domain-warped ripples
    weatherFreq = 0.28;
    shapeFreq = 0.72;
    vertYScale = 0.95;
    covThreshold = mix(0.72, 0.32, effCov);
  } else if (form == 4u) {
    // Coastal Stratocumulus: layered coastal sheets with sunlit breaks
    weatherFreq = 0.13;
    shapeFreq = 0.40;
    vertYScale = 0.95;
    covThreshold = mix(0.70, 0.28, effCov);
  } else if (form == 5u) {
    // Cirrus Mares' Tails: thin swept filaments
    weatherFreq = 0.11;
    shapeFreq = 0.36;
    vertYScale = 0.95;
    covThreshold = mix(0.78, 0.42, effCov);
    densScale = 0.42;
  } else if (form == 6u) {
    // Tropical Squall: brooding thick maritime storm deck
    weatherFreq = 0.11;
    shapeFreq = 0.34;
    vertYScale = 0.58;
    covThreshold = mix(0.62, 0.22, effCov);
    densScale = 1.25;
  }

  // Two-level organic domain warp on 2D horizontal weather front (zero lattice humps!)
  let wBase = xz * weatherFreq;
  let wWarp = vec2<f32>(
    fbm2Rot(wBase * 0.72 + vec2<f32>(3.1, 7.4)) - 0.5,
    fbm2Rot(wBase * 0.72 + vec2<f32>(11.7, 2.3)) - 0.5,
  );
  let wSample = fbm2Rot(wBase + wWarp * 1.35);
  let topType = clamp((fbm2Rot(wBase * 0.65 + vec2<f32>(19.2, 5.8)) - 0.30) / 0.42, 0.0, 1.0);

  // Per-column height envelope: crisp flat condensation base + varied buoyant tower tops!
  let effTop = mix(0.44, 1.0, topType);
  let hLocal = clamp(hNorm / max(effTop, 0.24), 0.0, 1.0);
  var vertProfile = smoothstep(0.0, 0.13, hLocal) * (1.0 - smoothstep(0.50, 1.0, hLocal));
  if (form == 2u) {
    let anvil = smoothstep(0.66, 0.85, hNorm) * (1.0 - smoothstep(0.88, 1.0, hNorm)) * 0.52 * topType;
    vertProfile = max(vertProfile, anvil);
    anvilBoost = anvil * 0.18;
  } else if (form == 4u || form == 6u) {
    vertProfile = smoothstep(0.0, 0.12, hLocal) * (1.0 - smoothstep(0.66, 1.0, hLocal));
  }
  if (vertProfile <= 0.004) {
    return 0.0;
  }

  let cov = smoothstep(covThreshold, min(0.96, covThreshold + 0.19), wSample + anvilBoost);
  if (cov <= 0.004) {
    return 0.0;
  }

  // 3D sculpted Perlin-billow base cloud shape
  let p3 = vec3<f32>(wx + wWarp.x * 2.2, altKm * vertYScale, wz + wWarp.y * 2.2) * shapeFreq;
  let baseN = fbmCloud4(p3);
  let puffN = billowNoise3(p3 * 1.45);
  let shape = clamp((baseN * 0.56 + puffN * 0.44 - 0.24) / 0.52, 0.0, 1.0);
  var d = clamp((shape * vertProfile - (1.0 - cov) * 0.55) / max(0.45 + cov * 0.55, 0.2), 0.0, 1.0);
  d *= (0.48 + 0.52 * cov);
  if (d <= 0.003) {
    return 0.0;
  }

  if (withDetail) {
    // Cloud Lab multi-scale 3D cauliflower erosion carves crisp backlit wisps & clefts!
    let updraft = u.camPos.w * 0.024;
    let detP = vec3<f32>(wx + wWarp.x * 2.2, altKm - updraft, wz + wWarp.y * 2.2) * (shapeFreq * 2.55);
    let billowA = billowNoise3(detP);
    let billowB = billowNoise3(detP * 2.35 + vec3<f32>(billowA * 0.45, -billowA * 0.35, billowA * 0.28));
    let billowDet = billowA * 0.68 + billowB * 0.32;
    let detMod = mix(billowDet, 1.0 - billowDet, smoothstep(0.12, 0.74, hNorm));
    let erodeStrength = (1.0 - d * 0.30) * 0.50;
    d = clamp((d - detMod * erodeStrength) / max(1.0 - detMod * erodeStrength, 0.14), 0.0, 1.0);
  }

  return d * u.cloudSpec.y * densScale * (1.05 + rain * 0.35);
}

${TWILIGHT_SKY_WGSL}

fn evalAtmosphereSky(rd: vec3<f32>, includeStars: bool) -> vec3<f32> {
  if (u.tw[0].w > 0.0) { return twilightSky(normalize(rd), includeStars, 2.0 * u.camRight.w / u.screen.y); }
  let sunDir = normalize(u.sunDir.xyz);
  let moonDir = normalize(u.moonDir.xyz);
  let night = u.nightAndBio.x;
  let twilight = u.eqRow1.w;
  let turb = u.sandColor.w;
  let rain = u.nightAndBio.w;
  let y = clamp(rd.y, 0.0, 1.0);
  let sunEl = sunDir.y;

  // Physical daylight radiance scales up with high sun to match Sunny-16 autoExposureGain (~0.20 at noon vs ~0.95 at sunset!)
  let dayIrrad = mix(1.0, 4.95, smoothstep(0.03, 0.50, sunEl));

  let dayZen = vec3<f32>(0.052, 0.240, 0.720) * dayIrrad;
  let dayMid = vec3<f32>(0.180, 0.495, 0.915) * dayIrrad;
  let dayHor = vec3<f32>(0.565, 0.785, 0.960) * ((0.94 + turb * 0.04) * dayIrrad);
  var skyDay = mix(dayHor, dayMid, smoothstep(0.01, 0.26, y));
  skyDay = mix(skyDay, dayZen, smoothstep(0.20, 0.80, y));

  let horizDir = normalize(vec2<f32>(rd.x, rd.z) + vec2<f32>(1e-5, 0.0));
  let sunHoriz = normalize(vec2<f32>(sunDir.x, sunDir.z) + vec2<f32>(1e-5, 0.0));
  let sunAz = clamp(0.5 + 0.5 * dot(horizDir, sunHoriz), 0.0, 1.0);

  let twiZen = vec3<f32>(0.032, 0.068, 0.220);
  let twiMid = mix(vec3<f32>(0.24, 0.14, 0.28), vec3<f32>(0.76, 0.30, 0.09), pow(sunAz, 1.15));
  let twiHor = mix(vec3<f32>(0.48, 0.21, 0.13), vec3<f32>(1.04, 0.38, 0.08), pow(sunAz, 1.05));
  var skyTwi = mix(twiHor, twiMid, smoothstep(0.01, 0.26, y));
  skyTwi = mix(skyTwi, twiZen, smoothstep(0.22, 0.80, y));

  // Soft rose-violet Belt of Venus opposite the low sun
  let antiSolar = 1.0 - sunAz;
  let beltBand = exp(-pow((y - 0.10) / 0.070, 2.0)) * pow(antiSolar, 1.35) * twilight;
  skyTwi += vec3<f32>(0.24, 0.115, 0.14) * beltBand;

  let nitZen = vec3<f32>(0.0026, 0.0058, 0.0165);
  let nitHor = vec3<f32>(0.0105, 0.0220, 0.0470);
  let skyNit = mix(nitHor, nitZen, smoothstep(0.0, 0.46, y));

  var col = mix(mix(skyDay, skyTwi, twilight), skyNit, night);

  // Physical Chappuis ozone-absorption Blue Hour dome (-0.8° .. -10.5°, peaking around -4.6° solar depression)
  let blueHour = (1.0 - smoothstep(-0.055, 0.015, sunEl)) * smoothstep(-0.185, -0.090, sunEl);
  if (blueHour > 0.002) {
    let blueZen = vec3<f32>(0.005, 0.022, 0.135);
    let blueMid = mix(vec3<f32>(0.012, 0.056, 0.245), vec3<f32>(0.028, 0.088, 0.305), pow(sunAz, 1.25));
    let blueHor = mix(vec3<f32>(0.032, 0.110, 0.310), vec3<f32>(0.110, 0.105, 0.285), pow(sunAz, 1.55));
    var skyBlue = mix(blueHor, blueMid, smoothstep(0.01, 0.28, y));
    skyBlue = mix(skyBlue, blueZen, smoothstep(0.22, 0.80, y));
    // Delicate low violet-indigo afterglow ribbon right along the western horizon
    let afterglow = exp(-pow(y / 0.055, 2.0)) * pow(sunAz, 2.0);
    skyBlue += vec3<f32>(0.12, 0.065, 0.175) * afterglow;
    col = mix(col, skyBlue, blueHour * 0.94);
  }

  // Warm golden-hour Mie scattering band near the solar horizon (dampens cleanly into Blue Hour cobalt!)
  let sunDot = max(dot(rd, sunDir), 0.0);
  let horizFactor = pow(1.0 - y, 3.6);
  let sunGlowVis = smoothstep(-0.08, 0.035, sunEl);
  let rainVeil = 1.0 - clamp(rain * 0.88, 0.0, 0.88);
  col += vec3<f32>(0.76, 0.27, 0.05) * (twilight * (1.0 - blueHour * 0.82) * horizFactor * (0.18 + 0.58 * pow(sunDot, 2.2)) * sunGlowVis * rainVeil);

  // Soft Mie solar aureole & crisp limb-darkened disc
  let sunUp = smoothstep(-0.06, 0.035, sunEl);
  let mie = (pow(sunDot, 10.0) * 0.14 + pow(sunDot, 72.0) * 0.62) * sunUp * rainVeil * mix(1.0, 2.2, smoothstep(0.05, 0.45, sunEl));
  let disc = smoothstep(0.99938, 0.99974, sunDot) * 9.5 * sunUp * rainVeil * mix(1.0, 2.4, smoothstep(0.05, 0.45, sunEl));
  let sunTint = mix(vec3<f32>(1.0, 0.95, 0.86), vec3<f32>(1.30, 0.48, 0.14), twilight);
  col += sunTint * (mie + disc);

  // Overcast rain/squall softly greys and deepens the sky dome
  if (rain > 0.02) {
    let luma = dot(col, vec3<f32>(0.299, 0.587, 0.114));
    let stormSky = vec3<f32>(luma) * vec3<f32>(0.76, 0.84, 0.96) * (1.0 - 0.26 * rain);
    col = mix(col, stormSky, clamp(rain * 0.72, 0.0, 0.72));
  }

  // Orbiting Moon with physical crescent/quarter/full phase shading & earthshine
  let moonDot = max(dot(rd, moonDir), 0.0);
  let moonUp = smoothstep(-0.03, 0.05, moonDir.y);
  let moonIllum = u.moonDir.w;
  let moonHalo = (pow(moonDot, 16.0) * 0.06 + pow(moonDot, 130.0) * 0.26) * moonUp * (0.18 + moonIllum * 0.82) * night * rainVeil;
  col += vec3<f32>(0.68, 0.80, 1.0) * moonHalo;
  if (moonUp > 0.005 && moonDot > 0.9992) {
    let mRad = 0.0165;
    let mAng = acos(clamp(moonDot, -1.0, 1.0));
    if (mAng < mRad * 1.15) {
      let mEdge = 1.0 - smoothstep(mRad * 0.86, mRad * 1.04, mAng);
      let mRight = normalize(cross(vec3<f32>(0.0, 1.0, 0.0), moonDir));
      let mUp = cross(moonDir, mRight);
      let mUv = vec2<f32>(dot(rd - moonDir, mRight), dot(rd - moonDir, mUp)) / mRad;
      let nz = sqrt(max(0.0, 1.0 - dot(mUv, mUv)));
      let mNorm = normalize(mRight * mUv.x + mUp * mUv.y - moonDir * nz);
      let lit = smoothstep(-0.04, 0.16, dot(mNorm, sunDir));
      let maria = 0.78 + 0.22 * noise3(mNorm * 4.5 + vec3<f32>(2.1, 1.3, 3.7));
      let earthshine = 0.025 * night;
      col += vec3<f32>(0.90, 0.94, 1.0) * (mEdge * (earthshine + 0.98 * lit) * maria * 3.8 * moonUp * (0.28 + 0.72 * night) * rainVeil);
    }
  }

  // Authentic J2000 Galactic-Plane Milky Way (Sagittarius core bulge, Cygnus star cloud & dark Great Rift dust lane).
  // Real J2000 catalog stars (~6,500 pinpoint stars) are rendered in the dedicated Pass 3b hardware star pass!
  let starEmergence = smoothstep(0.28, 0.88, night) * (1.0 - clamp(rain * 0.85, 0.0, 0.85));
  if (includeStars && starEmergence > 0.01 && rd.y > 0.008) {
    let eq = normalize(vec3<f32>(
      dot(u.eqRow0.xyz, rd),
      dot(u.eqRow1.xyz, rd),
      dot(u.eqRow2.xyz, rd),
    ));
    let galNorth = vec3<f32>(${GALACTIC_NORTH_EQ[0].toFixed(6)}, ${GALACTIC_NORTH_EQ[1].toFixed(6)}, ${GALACTIC_NORTH_EQ[2].toFixed(6)});
    let galCenter = vec3<f32>(${GALACTIC_CENTER_EQ[0].toFixed(6)}, ${GALACTIC_CENTER_EQ[1].toFixed(6)}, ${GALACTIC_CENTER_EQ[2].toFixed(6)});
    let galEast = normalize(cross(galNorth, galCenter));

    // Galactic unit vector in (Center, East, North) basis — C^∞ everywhere on S^2 (zero atan2 branch-cut seam!)
    let gx = dot(eq, galCenter);
    let gy = dot(eq, galEast);
    let gz = dot(eq, galNorth);
    let galB = asin(clamp(gz, -1.0, 1.0));

    let band = exp(-pow(galB / 0.165, 2.0));
    let coreLon2 = 2.0 * max(0.0, 1.0 - gx);
    let coreBulge = exp(-pow(galB / 0.21, 2.0)) * exp(-coreLon2 / (0.48 * 0.48));
    // Cygnus star cloud at l ≈ +1.32 rad (cos 1.32 = 0.248175, sin 1.32 = 0.968715)
    let cygnusDot = gx * 0.248175 + gy * 0.968715;
    let cygnusLon2 = 2.0 * max(0.0, 1.0 - cygnusDot);
    let cygnusCloud = exp(-pow(galB / 0.15, 2.0)) * exp(-cygnusLon2 / (0.52 * 0.52)) * 0.52;

    // 2-level anisotropic 3D domain-warped star-cloud wisps + dark interstellar Great Rift dust lane
    // Sampling 3D fBm on (gx, gy, gz) eliminates the galL = ±π anticenter discontinuity across the sky.
    let gPos = vec3<f32>(gx * 3.1, gy * 3.1, gz * 7.2);
    let w1 = fbmCloud2(gPos * 0.85 + vec3<f32>(3.1, 1.7, -1.3));
    let w2 = fbmCloud2(gPos * 1.45 + vec3<f32>(-2.4, 5.3, 2.7));
    let starClouds = pow(
      clamp(fbmCloud4(gPos * 1.95 + vec3<f32>(w1 * 1.5, -w2 * 1.1, (w1 - w2) * 0.9)), 0.0, 1.0),
      1.30,
    );
    let fineFilament = fbmCloud2(
      vec3<f32>(gx * 7.8, gy * 7.8, gz * 18.0) + vec3<f32>(w1 * 1.8, -w2 * 1.4, (w2 - w1) * 1.1),
    );
    let sin3L = 3.0 * gy * gx * gx - gy * gy * gy;
    let riftCenter = 0.016 * sin3L + (w2 - 0.5) * 0.035;
    let rift = smoothstep(0.32, 0.72, fineFilament) * exp(-pow((galB - riftCenter) / 0.062, 2.0));

    let brightness = (
      band * (0.34 + 1.32 * starClouds) +
      (coreBulge + cygnusCloud) * (1.12 + 1.38 * starClouds)
    ) * (1.0 - rift * 0.86);

    let outerArmCol = vec3<f32>(0.068, 0.102, 0.188);
    let coreCol = vec3<f32>(0.275, 0.210, 0.145);
    let mwCol = mix(outerArmCol, coreCol, clamp(coreBulge * 1.15, 0.0, 1.0)) * brightness;

    let moonDarkness = mix(1.32, 0.24, moonIllum * smoothstep(-0.05, 0.25, moonDir.y));
    let horizonFade = smoothstep(0.01, 0.18, rd.y);
    col += mwCol * (starEmergence * moonDarkness * horizonFade * u.bioColor.w);
  }
  return col;
}

// High-altitude 9.8 km wispy Cirrus Uncinus veil layered seamlessly behind the cumulus slab
fn compositeCirrusVeil(
  ro: vec3<f32>,
  rd: vec3<f32>,
  lightCol: vec3<f32>,
  ambTop: vec3<f32>,
  cosTheta: f32,
  accumLight: ptr<function, vec3<f32>>,
  trans: ptr<function, f32>,
) {
  let cov = u.cloudSpec.x;
  let form = u32(u.cloudWind.z + 0.5);
  let cirrusWeight = select(0.32, 0.85, form == 5u);
  if (cov < 0.04 || rd.y < 0.012) { return; }
  let hit = intersectPlanetShell(ro, rd, R_EARTH_KM + 9.8);
  if (hit.y <= 0.0) { return; }
  let p = ro + rd * hit.y;
  let cPos = vec3<f32>(p.x * 0.055 + u.cloudWind.x * 0.14, 1.7, p.z * 0.13 + u.cloudWind.y * 0.14);
  let w = noise3(cPos * 0.85 + vec3<f32>(3.1, 0.0, 7.4)) - 0.5;
  let c1 = fbmCloud2(cPos + vec3<f32>(w * 1.4, 0.0, -w * 0.9));
  let lo = mix(0.68, 0.44, cov);
  let cDens = smoothstep(lo, lo + 0.28, c1) * cirrusWeight * smoothstep(0.012, 0.12, rd.y);
  if (cDens <= 0.002) { return; }

  let alpha = clamp(cDens * 0.44, 0.0, 0.68);
  let phase = mix(0.55, 1.65, pow(max(cosTheta, 0.0), 4.0));
  let col = lightCol * (phase * 0.34) + ambTop * 0.72;
  let distFade = exp(-hit.y * 0.0045);
  *accumLight += (*trans) * col * (alpha * distFade);
  *trans *= (1.0 - alpha * distFade * 0.65);
}

// Cloud Lab multi-order anisotropic scattering:
// 5-step exponentially expanding light cone + Wrenninge multi-order optical depth +
// upper sky AO cone + lower ocean-bounce cone + lobe-to-lobe indirect irradiance + frontal relief shoulder.
fn evalCloudLighting(
  p: vec3<f32>,
  lightDir: vec3<f32>,
  lightCol: vec3<f32>,
  ambTop: vec3<f32>,
  ambBot: vec3<f32>,
  cosTheta: f32,
  hFrac: f32,
  localDensity: f32,
) -> vec3<f32> {
  var lightSteps = array<f32, 5>(0.11, 0.32, 0.78, 1.78, 3.85);
  var tau = localDensity * 0.08;
  var prevD = 0.0;
  var dummyH = 0.0;
  for (var i : u32 = 0u; i < 5u; i = i + 1u) {
    let dist = lightSteps[i];
    let seg = dist - prevD;
    prevD = dist;
    let sd = sampleCloudDensityPlanet(p + lightDir * dist, i < 2u, &dummyH);
    tau += sd * seg;
  }

  let rain = u.nightAndBio.w;
  let absScale = mix(0.88, 1.75, rain);
  tau *= absScale;

  // Cloud Lab upward sky ambient occlusion cone & lower ocean-bounce visibility cone
  let upDir = normalize(p);
  let upCover = 0.45 * sampleCloudDensityPlanet(p + upDir * 0.28, false, &dummyH)
              + 0.35 * sampleCloudDensityPlanet(p + upDir * 0.78, false, &dummyH)
              + 0.20 * sampleCloudDensityPlanet(p + upDir * 1.65, false, &dummyH);
  let openSky = exp(-3.4 * upCover);

  let downCover = 0.55 * sampleCloudDensityPlanet(p - upDir * 0.26, false, &dummyH)
                + 0.45 * sampleCloudDensityPlanet(p - upDir * 0.72, false, &dummyH);
  let openBelow = exp(-3.6 * downCover);

  // Cloud Lab 4-lobe HG direct beam + 3 successive Wrenninge multiple-scattering orders
  let mu = clamp(cosTheta, -1.0, 1.0);
  let phase = cloudLabPhase(mu);
  let beam = phase * exp(-tau);
  let multiple = (0.406 + 0.103 * mu) * exp(-0.32 * tau)
               + (0.221 + 0.020 * mu) * exp(-0.094 * tau)
               + 0.068 * exp(-0.034 * tau);

  // Neighboring sunlit lobe indirect bounce approximation
  let indirect = (0.67 * exp(-0.21 * tau) + 0.33 * exp(-0.047 * tau)) * (0.26 + 0.34 * openSky);

  // Decoupled sky fill & lower ocean/horizon bounce
  let fill = ambTop * (0.09 + 0.16 * hFrac + (0.22 + 0.42 * hFrac) * openSky)
           + ambBot * (0.22 + 0.20 * (1.0 - hFrac) + 0.26 * openBelow);

  // Cloud Lab frontal relief headroom: prevents front-lit clouds from washing out flat
  let back = smoothstep(0.03, 0.91, -mu);
  let relief = mix(0.42, 1.0, openSky);
  let shoulder = mix(1.0, 0.52 * relief + 0.08, back);

  let silverBoost = max(u.cloudExtra.w, 0.65);
  let directTerm = lightCol * (beam * (0.62 + 0.24 * silverBoost) + (multiple + indirect * 0.55) * 0.92);
  return (directTerm + fill) * shoulder;
}

// Smooth 2-tier continuous volumetric cloud raymarch (ZERO brick clipping, ZERO box walls!)
fn traceContinuousClouds(rd: vec3<f32>, jitter: f32, maxIter: u32, forReflection: bool) -> vec4<f32> {
  let rain = u.nightAndBio.w;
  let effCov = clamp(u.cloudSpec.x + rain * 0.24, 0.0, 1.0);
  if (rd.y < 0.002 || effCov < 0.015) {
    return vec4<f32>(0.0, 0.0, 0.0, 1.0);
  }

  let baseKm = u.cloudSpec.z;
  let topKm = max(baseKm + 0.8, u.cloudSpec.w);
  let ro = vec3<f32>(0.0, R_EARTH_KM + 0.04, 0.0);
  let hitBase = intersectPlanetShell(ro, rd, R_EARTH_KM + baseKm);
  let hitTop = intersectPlanetShell(ro, rd, R_EARTH_KM + topKm);

  let tStart = max(hitBase.y, 0.0);
  let maxSlabDist = select(28.0, 24.0, forReflection);
  let tEnd = min(hitTop.y, tStart + maxSlabDist);
  if (tEnd <= tStart + 0.05) {
    return vec4<f32>(0.0, 0.0, 0.0, 1.0);
  }

  let horizFade = smoothstep(0.002, 0.042, rd.y);
  if (horizFade <= 0.002) {
    return vec4<f32>(0.0, 0.0, 0.0, 1.0);
  }

  let sunDir = normalize(u.sunDir.xyz);
  let moonDir = normalize(u.moonDir.xyz);
  let night = u.nightAndBio.x;
  let twilight = u.eqRow1.w;
  let isNightLight = night > 0.65;
  let lightDir = select(sunDir, moonDir, isNightLight);

  // Physically scaled solar irradiance matched 1:1 to Sunny-16 autoExposureGain!
  // Low sun (17:35, exp ~0.94) -> rich molten coral-gold (~2.4); high noon (exp ~0.20) -> bright daylight (~11.5)!
  let highSun = smoothstep(0.03, 0.52, sunDir.y);
  let sunVis = smoothstep(-0.095, 0.035, sunDir.y);
  let sunTint = mix(vec3<f32>(1.04, 1.00, 0.94), vec3<f32>(1.48, 0.56, 0.16), twilight);
  let sunPower = mix(2.05, 12.8, highSun) * mix(1.0, 0.36, rain);
  let sunCol = sunTint * (sunPower * sunVis);
  let moonVis = smoothstep(-0.04, 0.08, moonDir.y);
  let moonCol = vec3<f32>(0.55, 0.72, 1.0) * ((0.05 + 0.58 * u.moonDir.w) * moonVis * night);
  let lightCol = select(sunCol + moonCol * 0.35, moonCol, isNightLight);

  let skyZenith = evalAtmosphereSky(vec3<f32>(0.0, 1.0, 0.0), false);
  let skyHoriz = evalAtmosphereSky(normalize(vec3<f32>(rd.x, 0.05, rd.z)), false);
  let blueHour = (1.0 - smoothstep(-0.055, 0.015, sunDir.y)) * smoothstep(-0.185, -0.090, sunDir.y);
  let dayGain = (1.0 - night) * (1.0 - rain * 0.45) * (1.0 - blueHour * 0.65);
  let twiWarm = twilight * (1.0 - rain * 0.65) * (1.0 - blueHour * 0.78) * smoothstep(-0.10, 0.04, sunDir.y);
  let ambTop = skyZenith * 0.92
    + vec3<f32>(0.42, 0.48, 0.58) * (dayGain * mix(0.35, 2.2, highSun))
    + vec3<f32>(0.34, 0.18, 0.22) * twiWarm
    + vec3<f32>(0.026, 0.068, 0.205) * (blueHour * (1.0 - rain * 0.45))
    + vec3<f32>(0.008, 0.015, 0.030) * night;
  let ambBot = mix(skyHoriz * 0.48, skyZenith * 0.42, 0.42)
    + vec3<f32>(0.18, 0.24, 0.34) * (dayGain * mix(0.28, 1.65, highSun))
    + vec3<f32>(0.18, 0.11, 0.18) * twiWarm
    + vec3<f32>(0.012, 0.032, 0.105) * (blueHour * (1.0 - rain * 0.45))
    + vec3<f32>(0.004, 0.009, 0.020) * night;

  let cosTheta = dot(rd, lightDir);
  let totalSpan = tEnd - tStart;
  let fineDt = max(totalSpan / f32(maxIter), 0.04);
  let coarseDt = fineDt * 2.35;

  var accumLight = vec3<f32>(0.0);
  var trans = 1.0;
  var weightedDist = 0.0;
  var weightSum = 0.0;

  var t = tStart + jitter * coarseDt;
  var inCloud = false;
  var emptyCount : u32 = 0u;

  for (var i : u32 = 0u; i < 88u; i = i + 1u) {
    if (i >= maxIter || t >= tEnd || trans < 0.018) { break; }

    if (!inCloud) {
      let p = ro + rd * t;
      var hFrac = 0.0;
      let coarseDens = sampleCloudDensityPlanet(p, false, &hFrac);
      if (coarseDens > 0.002) {
        t = max(tStart + jitter * fineDt, t - coarseDt * 0.72);
        inCloud = true;
        emptyCount = 0u;
        continue;
      }
      t += coarseDt;
    } else {
      let dt = min(fineDt, tEnd - t);
      let p = ro + rd * (t + dt * 0.5);
      var hFrac = 0.0;
      let dens = sampleCloudDensityPlanet(p, !forReflection, &hFrac);
      if (dens > 0.002) {
        emptyCount = 0u;
        let sigma = dens * 1.48;
        let stepTrans = exp(-sigma * dt);
        let lum = evalCloudLighting(p, lightDir, lightCol, ambTop, ambBot, cosTheta, hFrac, dens);
        let stepAlpha = 1.0 - stepTrans;
        accumLight += lum * (trans * stepAlpha);
        weightedDist += t * (trans * stepAlpha);
        weightSum += trans * stepAlpha;
        trans *= stepTrans;
      } else {
        emptyCount = emptyCount + 1u;
        if (emptyCount >= 3u) {
          inCloud = false;
          emptyCount = 0u;
        }
      }
      t += fineDt;
    }
  }

  if (!forReflection) {
    compositeCirrusVeil(ro, rd, lightCol, ambTop, cosTheta, &accumLight, &trans);
  }

  // Smooth aerial perspective dissolves distant clouds organically into horizon haze
  if (weightSum > 0.001) {
    let avgDistKm = weightedDist / weightSum;
    let aerial = 1.0 - exp(-avgDistKm * 0.015);
    let hazeCol = evalAtmosphereSky(rd, false);
    accumLight = mix(accumLight, hazeCol * (1.0 - trans), aerial * 0.52);
  }

  // Cloud Lab forward-scattering crepuscular shafts streaming through sunlit/moonlit gaps
  if (!forReflection) {
    let fwdShaft = pow(max(cosTheta, 0.0), 7.0);
    if (fwdShaft > 0.01) {
      let gapTransmission = trans * (1.0 - smoothstep(0.0, 0.88, trans) * 0.35);
      let shaftIntensity = fwdShaft * (0.14 + 0.42 * gapTransmission) * (1.0 - rain * 0.75);
      accumLight += lightCol * shaftIntensity * 0.24;
    }
  }

  let finalTrans = mix(1.0, trans, horizFade);
  let finalLight = accumLight * horizFade;
  return vec4<f32>(finalLight, finalTrans);
}
`;

/* ------------- Pass 2: Nanite 4×4×4 64-Bit Cloud Brickmap Builder --------- */
const CLOUD_BRICK_WGSL = /* wgsl */ `
${CLOUD_COMMON_WGSL}

@group(0) @binding(0) var<uniform> u : SceneUniforms;
@group(0) @binding(1) var<storage, read_write> cloudBricks : array<CloudBrick>;
@group(0) @binding(2) var<storage, read_write> brickCounter : array<atomic<u32>>;

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= CMX || gid.y >= CMY || gid.z >= CMZ) { return; }

  let bIdx = gid.x + gid.z * CMX + gid.y * (CMX * CMZ);
  let baseKm = u.cloudSpec.z;
  let topKm = max(baseKm + 0.8, u.cloudSpec.w);
  let brickXZ = BRICK_SPAN_XZ_KM / f32(CMX);
  let brickY = (topKm - baseKm) / f32(CMY);

  let bMin = vec3<f32>(
    -BRICK_SPAN_XZ_KM * 0.5 + f32(gid.x) * brickXZ,
    baseKm + f32(gid.y) * brickY,
    -BRICK_SPAN_XZ_KM * 0.5 + f32(gid.z) * brickXZ,
  );

  var maskLo : u32 = 0u;
  var maskHi : u32 = 0u;
  var maxD : f32 = 0.0;
  var sumD : f32 = 0.0;

  for (var lz : u32 = 0u; lz < 4u; lz = lz + 1u) {
    for (var ly : u32 = 0u; ly < 4u; ly = ly + 1u) {
      for (var lx : u32 = 0u; lx < 4u; lx = lx + 1u) {
        let posLocal = bMin + vec3<f32>(
          (f32(lx) + 0.5) * (brickXZ * 0.25),
          (f32(ly) + 0.5) * (brickY * 0.25),
          (f32(lz) + 0.5) * (brickXZ * 0.25),
        );
        // Lift local planar coords onto planetary shell so brick stats match traced clouds
        let pPlanet = vec3<f32>(posLocal.x, R_EARTH_KM + posLocal.y, posLocal.z);
        var dummyH = 0.0;
        let d = sampleCloudDensityPlanet(pPlanet, false, &dummyH);
        if (d > 0.008) {
          let bitIdx = lx + (ly << 2u) + (lz << 4u);
          if (bitIdx < 32u) {
            maskLo = maskLo | (1u << bitIdx);
          } else {
            maskHi = maskHi | (1u << (bitIdx - 32u));
          }
          maxD = max(maxD, d);
          sumD += d;
        }
      }
    }
  }

  if (maskLo != 0u || maskHi != 0u) {
    atomicAdd(&brickCounter[0], 1u);
  }
  cloudBricks[bIdx] = CloudBrick(maskLo, maskHi, maxD, sumD / 64.0);
}
`;

/* ---- Pass 2b: Adaptive-Res Continuous 3D Volumetric Cloud Compute Pass --- */
const CLOUD_TRACE_WGSL = /* wgsl */ `
${CLOUD_COMMON_WGSL}

@group(0) @binding(0) var<uniform> u : SceneUniforms;
@group(0) @binding(1) var<storage, read> cloudBricks : array<CloudBrick>;
@group(0) @binding(2) var outCloudRaw : texture_storage_2d<rgba16float, write>;

// Spatio-temporal Interleaved Gradient Noise (Jorge Jimenez + Golden Ratio sequence)
fn ignTemporal(p: vec2<f32>, phase: f32) -> f32 {
  return fract(52.9829189 * fract(dot(p + vec2<f32>(5.588238 * phase, 7.131912 * phase), vec2<f32>(0.06711056, 0.00583715))) + phase * 0.61803398875);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let cw = u32(u.cloudExtra.y);
  let ch = u32(u.cloudExtra.z);
  if (gid.x >= cw || gid.y >= ch) { return; }

  let uv01 = (vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5)) / vec2<f32>(f32(cw), f32(ch));
  let ndc = vec2<f32>(uv01.x * 2.0 - 1.0, 1.0 - uv01.y * 2.0);
  let rd = normalize(
    u.camForward.xyz
    + u.camRight.xyz * (ndc.x * u.camRight.w * u.camUp.w)
    + u.camUp.xyz * (ndc.y * u.camRight.w)
  );

  if (rd.y < 0.001) {
    textureStore(outCloudRaw, vec2<i32>(gid.xy), vec4<f32>(0.0, 0.0, 0.0, 1.0));
    return;
  }

  let jitter = ignTemporal(vec2<f32>(f32(gid.x), f32(gid.y)), u.cloudExtra.x);
  let cloudSteps = select(48u, 28u, u.cloudSpec.x < 0.12 && u.nightAndBio.w < 0.05);
  var cloud = traceContinuousClouds(rd, jitter, cloudSteps, false);

  // Optional Nanite brick debug tint on /lab/ripple (never active in normal rendering)
  if (u.cloudWind.w > 0.5 && cloud.a < 0.98) {
    let midKm = (u.cloudSpec.z + u.cloudSpec.w) * 0.5;
    let pDbg = rd * min(midKm / max(rd.y, 0.04), BRICK_SPAN_XZ_KM * 0.48);
    let brickXZ = BRICK_SPAN_XZ_KM / f32(CMX);
    let bx = u32(clamp((pDbg.x + BRICK_SPAN_XZ_KM * 0.5) / brickXZ, 0.0, f32(CMX - 1u)));
    let bz = u32(clamp((pDbg.z + BRICK_SPAN_XZ_KM * 0.5) / brickXZ, 0.0, f32(CMZ - 1u)));
    let bIdx = bx + bz * CMX;
    let b = cloudBricks[bIdx];
    let occ = select(0.25, 1.0, b.maskLo != 0u || b.maskHi != 0u);
    let tint = vec3<f32>(
      fract(sin(f32(bIdx) * 12.9898) * 43758.5453),
      fract(sin(f32(bIdx) * 78.233) * 23421.631),
      fract(sin(f32(bIdx) * 39.425) * 19191.231),
    );
    cloud = vec4<f32>(mix(cloud.rgb, (0.25 + 0.85 * tint) * occ * (1.0 - cloud.a), 0.65), cloud.a);
  }

  textureStore(outCloudRaw, vec2<i32>(gid.xy), cloud);
}
`;

/* ---- Pass 2c: 9-Tap Spatial Denoise + Reprojected Temporal Accumulation -- */
const CLOUD_RESOLVE_WGSL = /* wgsl */ `
struct CloudTemporalUniforms {
  prevViewProjRot : mat4x4<f32>,
  camRight        : vec4<f32>, // xyz = right, w = tanHalfFov
  camUp           : vec4<f32>, // xyz = up, w = aspect
  camForward      : vec4<f32>, // xyz = forward, w = historyBlend
  dims            : vec4<f32>, // x = cloudW, y = cloudH, z = framePhase, w = pad
};

@group(0) @binding(0) var<uniform> tu : CloudTemporalUniforms;
@group(0) @binding(1) var rawCloudTex : texture_2d<f32>;
@group(0) @binding(2) var histCloudTex : texture_2d<f32>;
@group(0) @binding(3) var linSamp : sampler;
@group(0) @binding(4) var outCloudHist : texture_storage_2d<rgba16float, write>;

fn loadRaw(c: vec2<i32>, maxC: vec2<i32>) -> vec4<f32> {
  return textureLoad(rawCloudTex, clamp(c, vec2<i32>(0), maxC), 0);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let cw = i32(tu.dims.x);
  let ch = i32(tu.dims.y);
  let p = vec2<i32>(gid.xy);
  if (p.x >= cw || p.y >= ch) { return; }

  let maxC = vec2<i32>(cw - 1, ch - 1);
  let s0 = loadRaw(p, maxC);
  let s1 = loadRaw(p + vec2<i32>( 1,  0), maxC);
  let s2 = loadRaw(p + vec2<i32>(-1,  0), maxC);
  let s3 = loadRaw(p + vec2<i32>( 0,  1), maxC);
  let s4 = loadRaw(p + vec2<i32>( 0, -1), maxC);
  let s5 = loadRaw(p + vec2<i32>( 1,  1), maxC);
  let s6 = loadRaw(p + vec2<i32>(-1,  1), maxC);
  let s7 = loadRaw(p + vec2<i32>( 1, -1), maxC);
  let s8 = loadRaw(p + vec2<i32>(-1, -1), maxC);

  // Crisp center-weighted 9-tap spatial filter removes IGN stippling while preserving sharp cauliflower rims!
  let filtered = (s0 * 8.0 + (s1 + s2 + s3 + s4) * 2.0 + (s5 + s6 + s7 + s8)) * (1.0 / 20.0);
  let curSmooth = mix(filtered, s0, tu.dims.w);

  let blend = tu.camForward.w;
  if (blend <= 0.01) {
    textureStore(outCloudHist, p, curSmooth);
    return;
  }

  // Reproject world sky ray into previous frame's texture coordinates (WebGPU Y-down)
  let uv01 = (vec2<f32>(f32(p.x) + 0.5, f32(p.y) + 0.5)) / tu.dims.xy;
  let ndc = vec2<f32>(uv01.x * 2.0 - 1.0, 1.0 - uv01.y * 2.0);
  let rd = normalize(
    tu.camForward.xyz
    + tu.camRight.xyz * (ndc.x * tu.camRight.w * tu.camUp.w)
    + tu.camUp.xyz * (ndc.y * tu.camRight.w)
  );
  let prevClip = tu.prevViewProjRot * vec4<f32>(rd, 1.0);
  let prevNdc = prevClip.xy / max(prevClip.w, 1e-4);
  let prevUv = vec2<f32>(prevNdc.x * 0.5 + 0.5, 0.5 - prevNdc.y * 0.5);

  if (prevClip.w <= 0.0 || prevUv.x <= 0.002 || prevUv.x >= 0.998 || prevUv.y <= 0.002 || prevUv.y >= 0.998) {
    textureStore(outCloudHist, p, curSmooth);
    return;
  }

  // 3x3 neighborhood variance-clamped AABB prevents ghosting during orbit or wind advection
  let m1 = (s0 + s1 + s2 + s3 + s4 + s5 + s6 + s7 + s8) * (1.0 / 9.0);
  let m2 = (s0*s0 + s1*s1 + s2*s2 + s3*s3 + s4*s4 + s5*s5 + s6*s6 + s7*s7 + s8*s8) * (1.0 / 9.0);
  let sigma = sqrt(max(m2 - m1 * m1, vec4<f32>(0.0)));
  let boxMin = m1 - sigma * 1.45;
  let boxMax = m1 + sigma * 1.45;

  let hist = clamp(textureSampleLevel(histCloudTex, linSamp, prevUv, 0.0), boxMin, boxMax);
  textureStore(outCloudHist, p, mix(curSmooth, hist, blend));
}
`;

/* ---- Pass 3: Unified Sky + Resolved Volumetric Clouds + Smooth FFT Ocean - */
function buildOceanSceneWgsl(useF16: boolean): string {
  const f16Pragma = useF16 ? "enable f16;\n" : "";
  return /* wgsl */ `
${f16Pragma}
${CLOUD_COMMON_WGSL}

@group(0) @binding(0) var<uniform> u : SceneUniforms;
@group(0) @binding(1) var<storage, read> fftBuf : array<vec4<f32>>;
@group(0) @binding(2) var cloudResolvedTex : texture_2d<f32>;
@group(0) @binding(3) var cloudSamp : sampler;
@group(0) @binding(4) var outHdr : texture_storage_2d<rgba16float, write>;

// Smooth cubic-Hermite interpolated FFT cascade lookup eliminates piecewise bilinear faceting!
fn sampleFftCascade(cascade: u32, worldXZ: vec2<f32>, lengthM: f32) -> vec3<f32> {
  let uv = fract(worldXZ / max(lengthM, 1.0));
  let fc = uv * 64.0;
  let i0 = vec2<u32>(floor(fc)) & vec2<u32>(63u);
  let i1 = (i0 + vec2<u32>(1u)) & vec2<u32>(63u);
  let fRaw = fract(fc);
  let f = fRaw * fRaw * (3.0 - 2.0 * fRaw);
  let base = cascade * 4096u;
  let c00 = fftBuf[base + i0.y * 64u + i0.x].xyz;
  let c10 = fftBuf[base + i0.y * 64u + i1.x].xyz;
  let c01 = fftBuf[base + i1.y * 64u + i0.x].xyz;
  let c11 = fftBuf[base + i1.y * 64u + i1.x].xyz;
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

fn evalOceanHeight(worldXZ: vec2<f32>, dist: f32) -> vec2<f32> {
  let L0 = u.screen.z;
  let L1 = u.screen.w;
  let L2 = u.eqRow0.w;
  let c0 = sampleFftCascade(0u, worldXZ, L0);
  let c1 = sampleFftCascade(1u, worldXZ, L1);
  let c2 = sampleFftCascade(2u, worldXZ, L2);
  let distAtten1 = exp(-dist * 0.0014);
  let distAtten2 = exp(-dist * 0.0045);
  let windEnergy = clamp(u.oceanSpec.x / 5.5, 0.20, 2.80);
  let amp = (0.14 + u.oceanSpec.z * 0.72) * pow(windEnergy, 0.66);
  let chopBoost = clamp(0.42 + u.oceanSpec.w * 0.72, 0.30, 2.25);
  var h = (c0.x * 0.68 + c1.x * 0.42 * chopBoost * distAtten1 + c2.x * 0.22 * chopBoost * distAtten2) * amp;
  var crestSignal = c0.y * chopBoost;

  // Steep multi-directional trochoidal storm waves (sharp peaked crests & deep bowls for Breezy/Rough/Stormy!)
  let turbAmt = smoothstep(5.0, 22.0, u.oceanSpec.x);
  if (turbAmt > 0.005) {
    let t = u.camPos.w;
    let wDir = vec2<f32>(cos(u.oceanSpec.y), sin(u.oceanSpec.y));
    let nearStormFade = exp(-dist * 0.0032);
    var sDirs = array<vec2<f32>, 4>(
      normalize(vec2<f32>(wDir.x * 0.92 - wDir.y * 0.39, wDir.x * 0.39 + wDir.y * 0.92)),
      normalize(vec2<f32>(wDir.x * 0.74 + wDir.y * 0.67, -wDir.x * 0.67 + wDir.y * 0.74)),
      normalize(vec2<f32>(wDir.x * 0.45 - wDir.y * 0.89, wDir.x * 0.89 + wDir.y * 0.45)),
      normalize(vec2<f32>(-wDir.x * 0.28 + wDir.y * 0.96, -wDir.x * 0.96 - wDir.y * 0.28)),
    );
    var sK    = array<f32, 4>(0.15, 0.28, 0.52, 0.92);
    var sAmp  = array<f32, 4>(0.54, 0.36, 0.21, 0.11);
    for (var si : u32 = 0u; si < 4u; si = si + 1u) {
      let dir = sDirs[si];
      let k = sK[si];
      let omega = sqrt(9.81 * k) * 0.88;
      let ph = dot(worldXZ, dir) * k - t * omega + f32(si) * 2.31;
      let peak = pow(0.5 + 0.5 * sin(ph), 2.35);
      let waveH = (peak * 2.0 - 0.85) * sAmp[si] * turbAmt * nearStormFade;
      h += waveH;
      crestSignal += peak * peak * sAmp[si] * turbAmt * 1.45;
    }
  }

  return vec2<f32>(h, crestSignal);
}

// Organic staggered raindrop capillary rings + impact micro-splash crown (zero grid donuts!)
// Returns vec3(slopeX, slopeZ, splashCrown)
fn sampleRainImpacts(worldXZ: vec2<f32>, rt: f32, scale: f32, rate: f32, density: f32, seedOff: vec2<f32>) -> vec3<f32> {
  let p = worldXZ * scale + seedOff;
  let cell = floor(p);
  let local = fract(p);
  let seed = hash21(cell);
  // Cycle drop identity per life so impacts strike fresh organic positions every beat
  let life = rt * rate * (0.78 + seed * 0.44) + seed * 11.7;
  let cycle = floor(life);
  let rAge = fract(life);
  let activeRnd = hash21(cell + vec2<f32>(cycle * 13.7, cycle * 7.3 + 4.1));
  if (activeRnd > density) {
    return vec3<f32>(0.0);
  }
  let center = vec2<f32>(
    0.20 + 0.60 * hash21(cell + vec2<f32>(11.3 + cycle * 3.1, 4.7)),
    0.20 + 0.60 * hash21(cell + vec2<f32>(27.1, 19.3 + cycle * 5.7)),
  );
  let delta = local - center;
  let rDist = length(delta);

  // Expanding concentric two-crest capillary ring (clearly readable at 14-120 m!)
  let front = rAge * 0.43;
  let ringEnv = exp(-abs(rDist - front) * 16.5)
    * (1.0 - rAge)
    * smoothstep(0.015, 0.08, rAge)
    * (1.0 - smoothstep(0.32, 0.46, rDist));
  let ringWave = sin((rDist - front) * 32.0) * ringEnv;
  let dir = delta / max(rDist, 0.015);

  // Crisp glistening micro-splash crown right as the drop strikes the surface
  let crownT = clamp(rAge / 0.17, 0.0, 1.0);
  let crownEnv = select(0.0, sin(crownT * PI), rAge < 0.17);
  let splash = exp(-(rDist * rDist) / 0.0026) * crownEnv * (0.65 + 0.35 * fract(activeRnd * 19.3));

  return vec3<f32>(dir.x * ringWave, dir.y * ringWave, splash);
}

// Continuous silky wind-slanted rain threads rendered in Pass 3 (strictly BEHIND MacBook, desk & glass!)
fn evalOceanRainLayer(uv: vec2<f32>, cols: f32, rows: f32, speed: f32, tilt: f32, density: f32, softW: f32, rt: f32, seed: f32) -> f32 {
  let gust = (noise2(vec2<f32>(uv.x * 2.0 - rt * 0.22, uv.y * 1.3)) - 0.5) * 0.04;
  let p = vec2<f32>((uv.x + uv.y * (tilt + gust)) * cols, uv.y);
  let colId = floor(p.x);
  let colRnd = hash21(vec2<f32>(colId, seed));

  let y = p.y * rows - rt * speed * (0.86 + colRnd * 0.28) + colRnd * 53.7;
  let rowId = floor(y);
  let cellRnd = hash21(vec2<f32>(colId, rowId + seed * 31.7));
  if (cellRnd > density) { return 0.0; }

  let cellRnd2 = hash21(vec2<f32>(colId * 1.7 + 3.1, rowId * 2.3 + seed * 11.1));
  let fx = fract(p.x) - (0.18 + 0.64 * cellRnd2);
  let fy = fract(y);
  let streakX = exp(-(fx * fx) / max(softW * softW, 1e-4));

  // Long silky motion-blurred diagonal thread (zero choppy staccato dashes!)
  let len = 0.44 + 0.34 * fract(cellRnd * 19.7);
  let startY = (1.0 - len) * fract(cellRnd2 * 23.1);
  let localY = (fy - startY) / max(len, 0.05);
  let inStreak = step(0.0, localY) * step(localY, 1.0);
  let streakY = inStreak * smoothstep(0.0, 0.18, localY) * pow(1.0 - clamp(localY, 0.0, 1.0), 1.25);
  return streakX * streakY * (0.42 + 0.58 * fract(cellRnd * 13.7));
}

fn compositeOceanRain(baseCol: vec3<f32>, uv01: vec2<f32>, distFactor: f32) -> vec3<f32> {
  let rainAmt = u.nightAndBio.w;
  let modeIdx = u32(u.oceanOptics.w + 0.5);
  if (rainAmt <= 0.01 || modeIdx >= 2u) { return baseCol; }

  // True terminal-velocity rain time (decoupled from 0.56x slow ocean swell!)
  let rt = u.camPos.w * 2.45;
  let windRad = u.oceanSpec.y;
  let tilt = clamp(cos(windRad) * (0.04 + u.oceanSpec.x * 0.012), -0.26, 0.26);
  let spd = 0.92 + rainAmt * 0.42;
  let night = u.nightAndBio.x;
  let twi = u.eqRow1.w;
  let a = smoothstep(0.01, 0.22, rainAmt);

  // 3 depth-staged fine rain curtains strictly outside over the ocean & sky
  let nearGate = smoothstep(0.04, 0.22, distFactor);
  let midGate = smoothstep(0.16, 0.48, distFactor);
  let farGate = smoothstep(0.38, 0.85, distFactor);

  let dNear = clamp(0.12 + rainAmt * 0.30, 0.0, 0.44);
  let dMid  = clamp(0.22 + rainAmt * 0.46, 0.0, 0.68);
  let dFar  = clamp(0.32 + rainAmt * 0.54, 0.0, 0.84);

  let rNear = evalOceanRainLayer(uv01, 64.0, 3.8, 7.6 * spd, tilt * 1.08, dNear, 0.036, rt, 1.1) * 0.26 * nearGate;
  let rMid  = evalOceanRainLayer(uv01 + vec2<f32>(0.37, 0.19), 118.0, 6.8, 9.4 * spd, tilt * 0.95, dMid, 0.034, rt, 4.7) * 0.30 * midGate;
  let rFar  = evalOceanRainLayer(uv01 + vec2<f32>(0.71, 0.53), 186.0, 11.5, 11.2 * spd, tilt * 0.82, dFar, 0.040, rt, 9.3) * 0.22 * farGate;
  let streaks = clamp((rNear + rMid + rFar) * a, 0.0, 0.85);

  // Soft drifting ocean squall mist veil
  let cUv = vec2<f32>((uv01.x + uv01.y * tilt * 0.7) * 3.2 - rt * spd * 0.10, uv01.y * 1.4 - rt * spd * 0.22);
  let c1 = noise2(cUv);
  let c2 = noise2(cUv * 2.2 + vec2<f32>(4.7, -2.3));
  let curtain = smoothstep(0.32, 0.88, c1 * 0.65 + c2 * 0.35) * rainAmt * a * farGate;

  // Exposure-balanced HDR sky/mist tint so rain reads naturally at Dawn, Noon, Golden Hour & Night
  let expInv = 1.0 / max(u.camForward.w, 0.20);
  let rainLight = mix(
    mix(vec3<f32>(0.70, 0.80, 0.92) * expInv, vec3<f32>(0.88, 0.66, 0.56) * expInv, twi),
    vec3<f32>(0.15, 0.22, 0.36),
    night,
  );
  var col = baseCol * (1.0 - rainAmt * 0.10);
  col = mix(col, rainLight * 0.42 + vec3<f32>(0.02, 0.04, 0.07), clamp(curtain * 0.22, 0.0, 0.26));
  let dropCol = mix(col * 1.26 + rainLight * 0.10, rainLight * 1.05, 0.58);
  let dropAlpha = clamp(streaks * (0.28 + 0.36 * rainAmt), 0.0, 0.52);
  return mix(col, dropCol, dropAlpha);
}

struct OceanSample {
  height     : f32,
  slope      : vec2<f32>,
  waveSlope  : vec2<f32>, // slope without rain ripples (used for clean bioluminescence!)
  foam       : f32,
  rainSplash : f32,       // bright glistening raindrop splash crowns & ring highlights
};

fn evalOceanSurface(worldXZ: vec2<f32>, dist: f32) -> OceanSample {
  let hSample = evalOceanHeight(worldXZ, dist);
  let h = hSample.x;

  // Symmetric central-difference gradient scaled smoothly with distance -> crisp steep storm crests!
  let eps = max(mix(0.55, 0.28, smoothstep(5.0, 20.0, u.oceanSpec.x)), dist * 0.0048);
  let hxp = evalOceanHeight(worldXZ + vec2<f32>(eps, 0.0), dist).x;
  let hxm = evalOceanHeight(worldXZ - vec2<f32>(eps, 0.0), dist).x;
  let hzp = evalOceanHeight(worldXZ + vec2<f32>(0.0, eps), dist).x;
  let hzm = evalOceanHeight(worldXZ - vec2<f32>(0.0, eps), dist).x;

  var sx = (hxp - hxm) / (2.0 * eps);
  var sz = (hzp - hzm) / (2.0 * eps);

  // Multi-directional organic Gerstner/capillary micro-waves (6 non-harmonic angles)
  let t = u.camPos.w;
  let wDir = vec2<f32>(cos(u.oceanSpec.y), sin(u.oceanSpec.y));
  let capFade = exp(-dist * mix(0.0095, 0.0042, clamp(u.oceanSpec.x / 18.0, 0.0, 1.0)));
  let windScale = clamp(clamp(0.10 + u.oceanSpec.x * 0.115, 0.10, 2.75) * (0.28 + u.oceanSpec.w * 0.66), 0.08, 3.60);
  var waveDirs = array<vec2<f32>, 6>(
    normalize(wDir + vec2<f32>(0.28, -0.19)),
    normalize(vec2<f32>(wDir.x * 0.72 - wDir.y * 0.69, wDir.x * 0.69 + wDir.y * 0.72)),
    normalize(vec2<f32>(wDir.x * 0.41 + wDir.y * 0.91, -wDir.x * 0.91 + wDir.y * 0.41)),
    normalize(vec2<f32>(-wDir.x * 0.35 + wDir.y * 0.93, -wDir.x * 0.93 - wDir.y * 0.35)),
    normalize(vec2<f32>(wDir.x * 0.89 + wDir.y * 0.45, -wDir.x * 0.45 + wDir.y * 0.89)),
    normalize(vec2<f32>(wDir.x * 0.56 - wDir.y * 0.83, wDir.x * 0.83 + wDir.y * 0.56)),
  );
  var waveFreqs = array<f32, 6>(0.21, 0.39, 0.78, 1.48, 2.65, 4.40);
  var waveAmps  = array<f32, 6>(0.072, 0.054, 0.040, 0.028, 0.017, 0.010);
  for (var wi : u32 = 0u; wi < 6u; wi = wi + 1u) {
    let dir = waveDirs[wi];
    let k = waveFreqs[wi];
    let omega = sqrt(9.81 * k) * 0.62;
    let ph = dot(worldXZ, dir) * k - t * omega + f32(wi) * 1.97;
    var dSlope = cos(ph) * waveAmps[wi] * windScale * capFade;
    if (u.tw[0].w > 0.0) {
      let projected = dot(dir, normalize(worldXZ - u.camPos.xz));
      let span = 2.0 * u.camRight.w * dist / u.screen.y;
      let width = k * span * (1.0 + dist * abs(projected) / max(0.5, u.camPos.y));
      dSlope *= exp(-0.17 * width * width);
    }
    sx += dir.x * dSlope;
    sz += dir.y * dSlope;
  }

  if (u.tw[0].w > 0.0 && dist < 95.0) {
    // Resolve the centimetre-to-metre waves missing between the FFT and
    // the statistical glint lobe. Deep-water gravity/capillary dispersion:
    // omega² = g k + (surface tension / density) k³. Wave numbers in rad/m.
    // As grazing footprints grow, smoothly hand energy back to the lobe.
    let along = dot(worldXZ, wDir);
    let crossWind = vec2<f32>(-wDir.y, wDir.x);
    let across = dot(worldXZ, crossWind);
    let projectedDir = normalize(worldXZ - u.camPos.xz);
    let gust = noise2(vec2<f32>(along * 0.72 - t * 0.21, across * 0.38));
    let drift = noise2(worldXZ * 1.76 - wDir * t * 0.51);
    let wind = smoothstep(1.0, 11.0, u.oceanSpec.x);
    let gain = (0.29 + 1.18 * wind) * (0.52 + 1.17 * gust) * (1.0 - smoothstep(46.0, 94.0, dist));
    let footprint = 2.0 * u.camRight.w * dist / u.screen.y;
    var shortSlope = vec2<f32>(0.0);
    for (var j = 0; j < 12; j++) {
      let band = f32(j);
      let k = 5.14 * exp2(0.41 * band);
      let theta = 1.21 * sin(2.43 * band + 0.61);
      let dir = wDir * cos(theta) + crossWind * sin(theta);
      let omega = sqrt(k * (9.81 + 0.000074 * k * k));
      let angle = dot(dir, worldXZ) * k - t * omega * 0.62 + band * 0.91
        + sin(3.71 * band) * (4.5 * gust + 1.65 * drift);
      let filterWidth = footprint * k * (1.0 + dist * abs(dot(dir, projectedDir)) / max(0.5, u.camPos.y));
      let amplitude = 0.034 * exp(-0.058 * band - 0.18 * filterWidth * filterWidth);
      shortSlope += dir * (cos(angle) * amplitude);
    }
    sx += gain * shortSlope.x;
    sz += gain * shortSlope.y;
  }

  let waveSlope = vec2<f32>(sx, sz);

  // Multi-scale physical raindrop ripples + micro-splash crowns calibrated for 14-125 m ocean distance!
  let rain = u.nightAndBio.w;
  var rainSplash = 0.0;
  if (rain > 0.02 && dist < 135.0) {
    let rt = t * 1.95;
    let rainEff = sqrt(clamp(rain, 0.0, 1.0));
    let dens = clamp(0.42 + rain * 0.56, 0.0, 0.96);

    let r1 = sampleRainImpacts(worldXZ, rt, 0.96, 1.65, dens, vec2<f32>(0.0, 0.0));
    let rotXZ1 = vec2<f32>(worldXZ.x * 0.80 - worldXZ.y * 0.60, worldXZ.x * 0.60 + worldXZ.y * 0.80);
    let r2 = sampleRainImpacts(rotXZ1, rt + 2.3, 0.64, 1.38, dens * 0.90, vec2<f32>(17.4, 9.2));
    let rotXZ2 = vec2<f32>(worldXZ.x * 0.87 + worldXZ.y * 0.49, -worldXZ.x * 0.49 + worldXZ.y * 0.87);
    let r3 = sampleRainImpacts(rotXZ2, rt + 5.1, 0.42, 1.15, dens * 0.78, vec2<f32>(-11.8, 23.5));

    let nearFade = exp(-dist * 0.022);
    let midFade = exp(-dist * 0.013);
    let farFade = exp(-dist * 0.0085) * smoothstep(16.0, 32.0, dist);

    let rSlopeX = r1.x * nearFade * 0.72 + r2.x * midFade * 0.62 + r3.x * farFade * 0.36;
    let rSlopeZ = r1.y * nearFade * 0.72 + r2.y * midFade * 0.62 + r3.y * farFade * 0.36;
    let rWeight = rainEff * 0.62;
    sx += rSlopeX * rWeight;
    sz += rSlopeZ * rWeight;

    let ringGlint = (length(r1.xy) * nearFade * 0.52 + length(r2.xy) * midFade * 0.44 + length(r3.xy) * farFade * 0.24);
    let crown = r1.z * nearFade * 0.95 + r2.z * midFade * 0.82 + r3.z * farFade * 0.45;
    rainSplash = (crown * 0.90 + ringGlint * 0.55) * rainEff;
  }

  // Crest breaking whitecap foam lace & wind-whipped downwind spume streaks on turbulent seas
  let waveSlopeMag = length(waveSlope);
  var foam = 0.0;
  if (u.oceanOptics.y > 0.04) {
    let breakThresh = max(0.16, 0.42 - u.oceanOptics.x * 0.21);
    let crestHeightBoost = smoothstep(0.12, 0.95, h) * 0.68 * clamp(u.oceanOptics.x - 0.30, 0.0, 1.0);
    let crestRaw = clamp(
      (waveSlopeMag - breakThresh) * 1.95
        + max(hSample.y - 0.15, 0.0) * 0.62
        + crestHeightBoost,
      0.0,
      1.0,
    );
    let wPerp = vec2<f32>(-wDir.y, wDir.x);
    let windCoord = vec2<f32>(dot(worldXZ, wDir) * 0.075 - t * 0.22, dot(worldXZ, wPerp) * 0.36);
    let laceA = noise2(worldXZ * 0.55 - wDir * (t * 0.48));
    let laceB = noise2(worldXZ * 1.65 + wPerp * 0.45 - wDir * (t * 0.72));
    let lace = smoothstep(0.24, 0.78, laceA * 0.58 + laceB * 0.42);
    let whitecap = smoothstep(0.12, 0.92, crestRaw) * (0.32 + 0.95 * lace);
    let spumeGate = smoothstep(0.45, 1.25, u.oceanOptics.y);
    let streakN = smoothstep(0.52, 0.84, noise2(windCoord) * 0.62 + laceA * 0.38);
    let spume = streakN * spumeGate * (0.24 + 0.60 * crestRaw) * exp(-dist * 0.0048);
    foam = clamp((whitecap * u.oceanOptics.y * 1.32 + spume * 0.62) * exp(-dist * 0.0018), 0.0, 0.96);
  }
  return OceanSample(h, vec2<f32>(sx, sz), waveSlope, foam, rainSplash);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let w = u32(u.screen.x);
  let h = u32(u.screen.y);
  if (gid.x >= w || gid.y >= h) { return; }

  let uv01 = (vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5)) / u.screen.xy;
  let ndc = vec2<f32>(uv01.x * 2.0 - 1.0, 1.0 - uv01.y * 2.0);
  let rd = normalize(
    u.camForward.xyz
    + u.camRight.xyz * (ndc.x * u.camRight.w * u.camUp.w)
    + u.camUp.xyz * (ndc.y * u.camRight.w)
  );

  let ign = fract(52.9829189 * fract(0.06711056 * f32(gid.x) + 0.00583715 * f32(gid.y) + u.cloudExtra.x * 0.61803398875));

  if (rd.y >= 0.0) {
    let skyBase = evalAtmosphereSky(rd, true);
    // Single hardware-bilinear fetch from spatially & temporally denoised 3D cloud buffer!
    let clouds = textureSampleLevel(cloudResolvedTex, cloudSamp, uv01, 0.0);
    var col = skyBase * clouds.a + clouds.rgb;

    // Soft layered coastal vapor mist hugging the horizon
    let fogDens = u.oceanOptics.z;
    if (fogDens > 0.01) {
      let mistN = 0.72 + 0.28 * noise3(vec3<f32>(rd.x * 4.5 + u.cloudWind.x * 0.25, rd.y * 12.0, rd.z * 4.5 + u.cloudWind.y * 0.25));
      let fogBand = exp(-rd.y * (14.5 - fogDens * 7.2)) * fogDens * 0.86 * mistN;
      let horizRef = evalAtmosphereSky(normalize(vec3<f32>(rd.x, 0.03, rd.z)), false);
      let fogCol = mix(horizRef, mix(vec3<f32>(0.58, 0.66, 0.76), vec3<f32>(0.035, 0.065, 0.115), u.nightAndBio.x), 0.52);
      col = mix(col, fogCol, clamp(fogBand, 0.0, 0.92));
    }
    col = compositeOceanRain(col, uv01, 1.0);
    textureStore(outHdr, vec2<i32>(gid.xy), vec4<f32>(col, 1.0));
    return;
  }

  // Ocean Surface Intersection (analytical plane y = 0 + height refinement; multi-step on rough/stormy swells!)
  let tPlane = -u.camPos.y / min(rd.y, -1e-4);
  var dist = min(tPlane, 2200.0);
  var hitXZ = u.camPos.xz + rd.xz * dist;
  let h0 = evalOceanHeight(hitXZ, dist).x;
  dist = min(max(0.2, (h0 - u.camPos.y) / min(rd.y, -1e-4)), 2200.0);
  if (u.oceanSpec.x > 6.5 && dist < 240.0) {
    for (var ri : u32 = 0u; ri < 3u; ri = ri + 1u) {
      hitXZ = u.camPos.xz + rd.xz * dist;
      let hi = evalOceanHeight(hitXZ, dist).x;
      let tTarget = max(0.2, (hi - u.camPos.y) / min(rd.y, -1e-4));
      dist = min(mix(dist, tTarget, 0.62), 2200.0);
    }
  }
  hitXZ = u.camPos.xz + rd.xz * dist;
  let surf = evalOceanSurface(hitXZ, dist);

  let N = normalize(vec3<f32>(-surf.slope.x, 1.0, -surf.slope.y));
  let V = -rd;
  let NdotV = max(dot(N, V), 0.002);
  let fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);

  // Reflected Sky + Screen-Space Reprojected Volumetric Clouds (1 bilinear fetch -> 5x faster GPU!)
  var reflDir = reflect(rd, N);
  if (u.tw[0].w > 0.0) {
    // A second facet occludes a ray directed below the horizon. Approximate
    // this interreflection without smearing the solar image across troughs.
    reflDir.y = abs(reflDir.y);
  }
  reflDir.y = max(reflDir.y, 0.014);
  // Blend out undersampled facets as the water footprint stretches to the horizon.
  if (u.tw[0].w > 0.0) {
    let grazing = smoothstep(48.0, 360.0, dist);
    reflDir = normalize(mix(reflDir, vec3<f32>(rd.x, 0.035, rd.z), 0.87 * grazing));
  }
  let reflSky = evalAtmosphereSky(reflDir, false);
  var reflClouds = vec4<f32>(0.0, 0.0, 0.0, 1.0);
  let rFwd = dot(reflDir, u.camForward.xyz);
  if (rFwd > 0.05) {
    let rNdcX = dot(reflDir, u.camRight.xyz) / (rFwd * u.camRight.w * u.camUp.w);
    let rNdcY = dot(reflDir, u.camUp.xyz) / (rFwd * u.camRight.w);
    let rUv = vec2<f32>(rNdcX * 0.5 + 0.5, 0.5 - rNdcY * 0.5);
    if (rUv.x > 0.0 && rUv.x < 1.0 && rUv.y > 0.0 && rUv.y < 1.0) {
      let edgeW = smoothstep(0.0, 0.08, rUv.x) * smoothstep(0.0, 0.08, 1.0 - rUv.x)
        * smoothstep(0.0, 0.08, rUv.y) * smoothstep(0.0, 0.08, 1.0 - rUv.y);
      let cSample = textureSampleLevel(cloudResolvedTex, cloudSamp, rUv, 0.0);
      reflClouds = mix(vec4<f32>(0.0, 0.0, 0.0, 1.0), cSample, edgeW);
    }
  }
  let envRefl = reflSky * reflClouds.a + reflClouds.rgb;

  // Spatially-varying shallow turquoise sandbar bathymetry + Beer-Lambert water optics
  let sandNoise = noise3(vec3<f32>(hitXZ.x * 0.014, 0.5, hitXZ.y * 0.014));
  let waterDepthM = max(0.8, (2.2 + dist * 0.045 + sandNoise * 9.5) * u.eqRow2.w * 0.15);
  let absorb = exp(-vec3<f32>(0.36, 0.085, 0.045) * waterDepthM);
  let sunDir = normalize(u.sunDir.xyz);
  let moonDir = normalize(u.moonDir.xyz);
  let night = u.nightAndBio.x;
  let twilight = u.eqRow1.w;
  let rain = u.nightAndBio.w;
  let lightDir = select(sunDir, moonDir, night > 0.65);

  let blueHour = (1.0 - smoothstep(-0.055, 0.015, sunDir.y)) * smoothstep(-0.185, -0.090, sunDir.y);
  let dayWaterScale = mix(1.0, 4.4, smoothstep(0.05, 0.50, sunDir.y));
  let sandLit = u.sandColor.rgb * absorb * select(max(sunDir.y, 0.12) * dayWaterScale * 1.18 * (1.0 - rain * 0.45) * (1.0 - blueHour * 0.65), 0.04, night > 0.65);
  let deepDay = mix(vec3<f32>(0.016, 0.168, 0.285) * dayWaterScale, vec3<f32>(0.022, 0.068, 0.118), twilight);
  let deepWater = select(
    mix(deepDay, vec3<f32>(0.004, 0.022, 0.082), blueHour * 0.90),
    vec3<f32>(0.003, 0.012, 0.028),
    night > 0.65,
  );
  // Subsurface wave crest emerald scatter & deep stormy trough shading for rich 3D wave relief
  let stormRelief = smoothstep(5.0, 20.0, u.oceanSpec.x);
  let troughAO = mix(1.0, mix(0.46, 1.08, smoothstep(-0.75, 0.55, surf.height)), stormRelief);
  let swellSssBoost = 1.0 + clamp((u.oceanSpec.z - 0.55) * 0.95, 0.0, 1.15);
  let sss = pow(max(dot(V, -lightDir + N * 0.5), 0.0), 3.6) * max(surf.height * 0.95 + 0.28, 0.0) * swellSssBoost * select(0.58 * dayWaterScale * (1.0 - rain * 0.50) * (1.0 - blueHour * 0.65), 0.04, night > 0.65);
  let bodyCol = mix(deepWater, sandLit, clamp(absorb.g * 0.62, 0.0, 0.68)) * troughAO + vec3<f32>(0.02, 0.42, 0.44) * sss;

  // Crisp GGX-like sun/moon specular glint ribbon (strictly gated above horizon so submerged sun never streaks!)
  let specLightVis = select(
    smoothstep(-0.015, 0.045, sunDir.y),
    smoothstep(-0.015, 0.05, moonDir.y),
    night > 0.65,
  );
  let H = normalize(lightDir + V);
  let NdotH = max(dot(N, H), 0.0);
  let rough = clamp(0.038 + dist * 0.00024 + u.oceanSpec.x * 0.004 + rain * 0.04, 0.032, 0.30);
  let specPow = mix(920.0, 44.0, rough * 3.0);
  let noonSpecBoost = mix(1.0, 2.3, smoothstep(0.05, 0.50, sunDir.y));
  let specTint = select(
    mix(vec3<f32>(1.18, 1.10, 0.98), vec3<f32>(1.65, 0.72, 0.28), twilight) * (noonSpecBoost * (1.0 - rain * 0.72)),
    vec3<f32>(0.55, 0.72, 1.0) * ((0.25 + u.moonDir.w * 0.9) * (1.0 - rain * 0.70)),
    night > 0.65,
  );
  var spec = pow(NdotH, specPow) * specTint * (1.7 / (rough * 12.0 + 0.4)) * specLightVis;
  if (u.tw[0].w > 0.0) {
    // Cox-Munk isotropic mean square slope. The FFT already resolves the
    // larger facets. Only the unresolved fraction broadens the sun image.
    let variance = (0.003 + 0.00512 * u.oceanSpec.x) * mix(0.047, 0.91, smoothstep(6.0, 214.0, dist));
    let cos2 = max(NdotH * NdotH, 0.001);
    let slope2 = (1.0 - cos2) / cos2;
    let ribbon = exp(-slope2 / variance) / (cos2 * cos2);
    let depth = dot(sunDir, u.camForward.xyz);
    let proj = vec2<f32>(dot(sunDir, u.camRight.xyz) / u.camUp.w, -dot(sunDir, u.camUp.xyz));
    let sunUv = vec2<f32>(0.5) + 0.5 * proj / (max(0.05, depth) * u.camRight.w);
    let visibility = textureSampleLevel(cloudResolvedTex, cloudSamp, clamp(sunUv, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).a;
    spec = u.tw[1].rgb * u.tw[1].w * ribbon * (0.04 + 8.1 * visibility);
  }

  let reflCap = mix(0.92, 0.72, smoothstep(0.08, 0.48, sunDir.y));
  var waterCol = mix(bodyCol, envRefl, clamp(fresnel * reflCap, 0.04, reflCap)) + spec;
  if (u.tw[0].w > 0.0) {
    let incident = u.tw[6].rgb * 2.3 + u.tw[2].rgb * 0.38;
    waterCol = mix(bodyCol * incident, envRefl, clamp(fresnel, 0.055, 0.98)) + spec;
  }

  // Breaking wave crest foam & glistening ocean raindrop splash crowns/ripples (diurnal tinted & exposure-matched)
  let dayFoamScale = mix(1.0, 2.35, smoothstep(0.08, 0.48, sunDir.y));
  let foamDay = mix(vec3<f32>(0.90, 0.94, 0.98) * dayFoamScale, vec3<f32>(1.08, 0.78, 0.58), twilight * (1.0 - blueHour));
  let foamTwi = mix(foamDay, vec3<f32>(0.36, 0.52, 0.82), blueHour * 0.88);
  var foamCol = mix(foamTwi * (1.0 - rain * 0.25), vec3<f32>(0.08, 0.13, 0.20), night);
  if (u.tw[0].w > 0.0) { foamCol = u.tw[6].rgb + 0.57 * u.tw[2].rgb; }
  waterCol = mix(waterCol, foamCol, surf.foam * 0.82);
  if (surf.rainSplash > 0.002) {
    let expInv = 1.0 / max(u.camForward.w, 0.20);
    let splashCol = mix(
      mix(vec3<f32>(0.76, 0.86, 0.96) * expInv, vec3<f32>(0.92, 0.72, 0.62) * expInv, twilight),
      vec3<f32>(0.18, 0.28, 0.44),
      night,
    );
    waterCol += splashCol * (surf.rainSplash * (0.48 + 0.34 * rain));
  }

  // Midnight bioluminescent dinoflagellate glow — strictly in true dark night (never Blue Hour dusk!)
  let bioIntensity = u.nightAndBio.y * u.nightAndBio.z * smoothstep(0.62, 0.92, night);
  if (bioIntensity > 0.02) {
    let slopeNorm = length(surf.waveSlope) / (1.0 + max(u.oceanSpec.x - 5.0, 0.0) * 0.09);
    let crestShear = pow(smoothstep(0.085, 0.38, slopeNorm + surf.foam * 0.55), 1.45);
    let flowT = u.camPos.w * 0.12;
    let driftA = noise3(vec3<f32>(hitXZ.x * 0.045 + flowT * 0.3, flowT * 0.18, hitXZ.y * 0.045 - flowT * 0.18));
    let driftB = noise3(vec3<f32>(hitXZ.x * 0.14 - flowT * 0.22, flowT * 0.32, hitXZ.y * 0.14 + flowT * 0.24));
    let driftFine = noise3(vec3<f32>(hitXZ.x * 0.42 + flowT * 0.4, flowT * 0.45, hitXZ.y * 0.42));
    let bioPocket = pow(smoothstep(0.42, 0.82, driftA * 0.62 + driftB * 0.38), 1.6);
    let filament = crestShear * (0.28 + 0.95 * bioPocket) * (0.65 + 0.55 * driftFine);
    let subtleSwirl = bioPocket * smoothstep(0.035, 0.18, slopeNorm) * (0.35 + 0.65 * driftFine) * 0.24;
    let nearFade = exp(-dist * 0.0085) * smoothstep(0.8, 4.5, dist);
    let nightExpComp = 1.0 / max(u.camForward.w, 1.0);
    let bioGlow = (filament * 2.9 + subtleSwirl * 2.0) * bioIntensity * nearFade * nightExpComp;
    let bioHue = mix(vec3<f32>(0.02, 0.56, 1.0), vec3<f32>(0.10, 1.0, 0.94), clamp(crestShear * 1.25, 0.0, 1.0));
    waterCol += bioHue * bioGlow;
  }

  // Horizon aerial fog & coastal mist matching sky horizon seamlessly
  let fogDens = u.oceanOptics.z;
  let fogT = 1.0 - exp(-dist * (0.00055 + fogDens * 0.011));
  let horizSky = evalAtmosphereSky(normalize(vec3<f32>(rd.x, 0.025, rd.z)), false);
  let fogCol = mix(horizSky, mix(vec3<f32>(0.58, 0.66, 0.76), vec3<f32>(0.035, 0.065, 0.115), night), fogDens * 0.52);
  waterCol = mix(waterCol, fogCol, clamp(fogT, 0.0, 0.98));

  // Rain & drizzle shafts over the ocean surface (depth-staged, strictly BEHIND MacBook, desk & glass!)
  waterCol = compositeOceanRain(waterCol, uv01, clamp(dist / 65.0, 0.08, 1.0));

  // Optional inspection modes on /lab/ripple
  let modeIdx = u32(u.oceanOptics.w + 0.5);
  if (modeIdx == 2u) {
    let dNorm = clamp(waterDepthM / 20.0, 0.0, 1.0);
    waterCol = mix(vec3<f32>(0.12, 0.92, 0.85), vec3<f32>(0.02, 0.08, 0.35), dNorm);
  } else if (modeIdx == 3u) {
    waterCol = u.sandColor.rgb * (0.35 + 0.65 * sandNoise);
  } else if (modeIdx == 4u) {
    waterCol = N * 0.5 + 0.5;
  } else if (modeIdx == 5u) {
    let bioOnly = smoothstep(0.12, 0.52, length(surf.waveSlope) + surf.foam * 0.9);
    waterCol = u.bioColor.rgb * (bioOnly * 2.4);
  }

  // Distinguish water from sky (1) and the opaque desk pass (0) when
  // filtering subpixel glitter. The HDR buffer never leaves this pipeline.
  let mask = select(1.0, 0.5, u.tw[0].w > 0.0);
  textureStore(outHdr, vec2<i32>(gid.xy), vec4<f32>(waterCol, mask));
}
`;
}

/* ------ Pass 3b: Hardware Additive Real J2000 Starfield Render Pass ------ */
const METAL_STARS_WGSL = /* wgsl */ `
struct StarUniforms {
  rotViewProj : mat4x4<f32>,
  eqCol0      : vec4<f32>, // xyz = eqToLocal col 0, w = nightFactor
  eqCol1      : vec4<f32>, // xyz = eqToLocal col 1, w = moonIllum
  eqCol2      : vec4<f32>, // xyz = eqToLocal col 2, w = rainAmount
  params      : vec4<f32>, // x = width, y = height, z = timeSec, w = fogDensity
  extra       : vec4<f32>, // x = dprScale, y = fluxGain, z = pad, w = pad
};

struct StarData {
  dirMag : vec4<f32>, // xyz = J2000 equatorial unit vector, w = visual magnitude
  colRnd : vec4<f32>, // rgb = linear blackbody tint, w = scintillation phase seed
};

@group(0) @binding(0) var<uniform> su : StarUniforms;
@group(0) @binding(1) var<storage, read> stars : array<StarData>;
@group(0) @binding(2) var cloudResolvedTex : texture_2d<f32>;
@group(0) @binding(3) var linSamp : sampler;

struct VsOut {
  @builtin(position) clipPos : vec4<f32>,
  @location(0) quadUv   : vec2<f32>,
  @location(1) color    : vec3<f32>,
  @location(2) starInfo : vec3<f32>, // x = mag, y = elev, z = seed
};

@vertex
fn vsMain(
  @builtin(vertex_index) vIdx : u32,
  @builtin(instance_index) instIdx : u32,
) -> VsOut {
  var out : VsOut;
  let night = su.eqCol0.w;
  if (night < 0.04) {
    out.clipPos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    return out;
  }

  let st = stars[instIdx];
  let eq = st.dirMag.xyz;
  let localDir = normalize(
    su.eqCol0.xyz * eq.x +
    su.eqCol1.xyz * eq.y +
    su.eqCol2.xyz * eq.z,
  );

  if (localDir.y < 0.004) {
    out.clipPos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    return out;
  }

  let clip = su.rotViewProj * vec4<f32>(localDir, 1.0);
  if (clip.w <= 0.0) {
    out.clipPos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    return out;
  }

  let ndc = clip.xy / clip.w;
  if (abs(ndc.x) > 1.08 || abs(ndc.y) > 1.08) {
    out.clipPos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    return out;
  }

  var corners = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0),
  );
  let corner = corners[vIdx];

  // Authentic physical magnitude-to-pixel hierarchy:
  // faint mag 5.5..7.3 -> razor-sharp 0.85..1.15px pinpoints; Sirius/Vega/Rigel -> crisp 2.4..3.4px Airy cores!
  let mag = st.dirMag.w;
  let radPx = clamp(2.50 - mag * 0.27, 0.85, 3.45) * su.extra.x;
  let offsetNdc = corner * (radPx * 2.0 / max(su.params.xy, vec2<f32>(1.0)));

  out.clipPos = vec4<f32>(ndc + offsetNdc, 0.5, 1.0);
  out.quadUv = corner;
  out.color = st.colRnd.rgb;
  out.starInfo = vec3<f32>(mag, localDir.y, st.colRnd.w);
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.quadUv, in.quadUv);
  if (r2 > 1.0) { discard; }

  let night = smoothstep(0.18, 0.85, su.eqCol0.w);
  let mag = in.starInfo.x;
  let elev = in.starInfo.y;
  let seed = in.starInfo.z;

  // Tight Airy pinpoint core + delicate optical bloom only on bright magnitude < 2.2 hero stars
  let brightW = smoothstep(2.4, -1.2, mag);
  let core = exp(-r2 * mix(9.2, 6.8, brightW)) + 0.13 * brightW * exp(-r2 * 2.1);

  let screenUv = clamp(in.clipPos.xy / max(su.params.xy, vec2<f32>(1.0)), vec2<f32>(0.0), vec2<f32>(1.0));
  let cloudTrans = textureSampleLevel(cloudResolvedTex, linSamp, screenUv, 0.0).a;

  let horizonVis = smoothstep(0.008, 0.16, elev);
  let fogVis = 1.0 - smoothstep(0.15, 0.92, su.params.w) * (1.0 - smoothstep(0.05, 0.45, elev));
  let rainVis = 1.0 - clamp(su.eqCol2.w * 0.88, 0.0, 0.88);
  let scintAmp = mix(0.26, 0.05, smoothstep(0.05, 0.55, elev));
  let twinkle = 1.0 - scintAmp + scintAmp * sin(su.params.z * (2.4 + fract(seed) * 3.8) + seed * 60.0);

  let moonDim = mix(1.0, 0.36, su.eqCol1.w);
  let flux = pow(10.0, -0.22 * (mag - 2.65)) * 2.85 * moonDim * su.extra.y;
  let alpha = core * horizonVis * cloudTrans * fogVis * rainVis * night * twinkle;
  if (alpha < 0.002) { discard; }

  return vec4<f32>(in.color * (flux * alpha), 0.0);
}
`;

/* -------- Shared Analytical Optical Water Glass Physics Core (cm) -------- */
const CAUSTIC_RES = 256;
const PHOTON_GRID = 96;

const GLASS_OPTICS_WGSL = /* wgsl */ `
struct GlassUniforms {
  viewProj   : mat4x4<f32>, // world -> clip
  camPos     : vec4<f32>,   // xyz = world camPos, w = timeSec
  glassPos   : vec4<f32>,   // xyz = world glass base center, w = scale
  lightDir   : vec4<f32>,   // xyz = unit caustic light dir, w = sinEl
  lightCol   : vec4<f32>,   // rgb = linear light color, w = causticGain
  su         : vec4<f32>,   // xyz = photon plane U, w = umax (cm)
  sv         : vec4<f32>,   // xyz = photon plane V, w = vmin (cm)
  dom        : vec4<f32>,   // xy = domCenterCm, z = domSizeCm, w = vmax (cm)
  tilt       : vec4<f32>,   // xy = slosh tilt, z = wavyAmt, w = nightFactor
  hemiSky    : vec4<f32>,   // rgb = sky hemi, w = exposureGain
  hemiGround : vec4<f32>,   // rgb = ground hemi, w = rainAmount
  tableInfo  : vec4<f32>,   // x = halfW (6.1), y = zMin, z = zMax, w = twilightFactor
};

const G_R0 : f32 = 2.75;
const G_R1 : f32 = 3.30;
const G_H  : f32 = 8.40;
const G_T  : f32 = 0.20;
const G_B  : f32 = 1.15;
const G_W  : f32 = 5.60;
const G_SLOPE : f32 = (3.30 - 2.75) / 8.40;
const G_TEPS : f32 = 1e-4;
const G_ROT : f32 = 0.4;

const GM_AIR   : u32 = 0u;
const GM_GLASS : u32 = 1u;
const GM_WATER : u32 = 2u;
const GM_CAV   : u32 = 3u;

fn gROut(y: f32) -> f32 { return G_R0 + G_SLOPE * y; }
fn gRIn(y: f32) -> f32 { return gROut(y) - G_T; }

fn gHash22(p: vec2<f32>) -> vec2<f32> {
  var p3 = fract(vec3<f32>(p.x, p.y, p.x) * vec3<f32>(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

fn gWaterS(xz: vec2<f32>, tilt: vec2<f32>, t: f32) -> vec3<f32> {
  let a = 0.0046;
  let p1 = xz.x * 3.1 + t * 2.15;
  let p2 = xz.y * 2.7 - t * 1.80;
  let p3 = (xz.x + xz.y) * 2.2 + t * 2.65;
  let p4 = (xz.x - xz.y) * 2.9 - t * 2.25;
  var h = dot(tilt, xz) + a * (sin(p1) + sin(p2) + 0.85 * sin(p3) + 0.55 * sin(p4));
  var g = tilt + a * vec2<f32>(
    3.1 * cos(p1) + 0.85 * 2.2 * cos(p3) + 0.55 * 2.9 * cos(p4),
    2.7 * cos(p2) + 0.85 * 2.2 * cos(p3) - 0.55 * 2.9 * cos(p4),
  );
  let rho = length(xz);
  let ri = gRIn(G_W);
  let e = exp(-max(ri - rho, 0.0) / 0.085);
  h += 0.07 * e;
  g += (xz / max(rho, 1e-3)) * ((0.07 / 0.085) * e);
  return vec3<f32>(G_W + h, g.x, g.y);
}

fn gHitCone(o: vec3<f32>, d: vec3<f32>, a: f32, b: f32, y0: f32, y1: f32, sgn: f32) -> f32 {
  let ra = a + b * o.y;
  let A = d.x * d.x + d.z * d.z - b * b * d.y * d.y;
  let Bq = o.x * d.x + o.z * d.z - ra * b * d.y;
  let C = o.x * o.x + o.z * o.z - ra * ra;
  let disc = Bq * Bq - A * C;
  if (disc < 0.0 || abs(A) < 1e-9) { return 1e9; }
  let s = sqrt(disc);
  var t1 = (-Bq - s) / A;
  var t2 = (-Bq + s) / A;
  if (t1 > t2) {
    let tt = t1;
    t1 = t2;
    t2 = tt;
  }
  let p1 = o + d * t1;
  let r1 = a + b * p1.y;
  if (t1 > G_TEPS && p1.y >= y0 && p1.y <= y1 && r1 > 0.0 && sgn * dot(d, vec3<f32>(p1.x, -r1 * b, p1.z)) > 0.0) {
    return t1;
  }
  let p2 = o + d * t2;
  let r2 = a + b * p2.y;
  if (t2 > G_TEPS && p2.y >= y0 && p2.y <= y1 && r2 > 0.0 && sgn * dot(d, vec3<f32>(p2.x, -r2 * b, p2.z)) > 0.0) {
    return t2;
  }
  return 1e9;
}

fn gHitWater(o: vec3<f32>, d: vec3<f32>, tilt: vec2<f32>, tm: f32) -> f32 {
  if (abs(d.y) < 1e-4) { return 1e9; }
  var t = (G_W - o.y) / d.y;
  for (var i : u32 = 0u; i < 3u; i = i + 1u) {
    let p = o + d * t;
    t = (gWaterS(p.xz, tilt, tm).x - o.y) / d.y;
  }
  if (t < G_TEPS) { return 1e9; }
  let p = o + d * t;
  if (length(p.xz) > gRIn(p.y) || p.y < G_B) { return 1e9; }
  return t;
}

struct GEvent {
  t   : f32,
  sid : u32,
};

// sid: 0 none, 1 outer cone, 2 inner cone, 3 table plane, 4 cavity floor, 5 rim plane, 6 water
fn gNextEvent(o: vec3<f32>, d: vec3<f32>, m: u32, tilt: vec2<f32>, tm: f32) -> GEvent {
  let ai = G_R0 - G_T;
  var tb = 1e9;
  var sid : u32 = 0u;
  if (m == GM_AIR) {
    var t = gHitCone(o, d, G_R0, G_SLOPE, 0.0, G_H, -1.0);
    if (t < tb) { tb = t; sid = 1u; }
    if (d.y < 0.0) {
      t = (G_H - o.y) / d.y;
      if (t > G_TEPS && t < tb) {
        let p = o + d * t;
        if (length(p.xz) < gROut(G_H)) { tb = t; sid = 5u; }
      }
      t = -o.y / d.y;
      if (t > G_TEPS && t < tb) { tb = t; sid = 3u; }
    }
  } else if (m == GM_GLASS) {
    var t = gHitCone(o, d, G_R0, G_SLOPE, 0.0, G_H, 1.0);
    if (t < tb) { tb = t; sid = 1u; }
    t = gHitCone(o, d, ai, G_SLOPE, G_B, G_H, -1.0);
    if (t < tb) { tb = t; sid = 2u; }
    if (d.y < 0.0) {
      t = -o.y / d.y;
      if (t > G_TEPS && t < tb) { tb = t; sid = 3u; }
    } else if (d.y > 0.0) {
      t = (G_B - o.y) / d.y;
      if (t > G_TEPS && t < tb) {
        let p = o + d * t;
        if (length(p.xz) < gRIn(G_B)) { tb = t; sid = 4u; }
      }
      t = (G_H - o.y) / d.y;
      if (t > G_TEPS && t < tb) { tb = t; sid = 5u; }
    }
  } else {
    var t = gHitCone(o, d, ai, G_SLOPE, G_B, G_H, 1.0);
    if (t < tb) { tb = t; sid = 2u; }
    t = gHitWater(o, d, tilt, tm);
    if (t < tb) { tb = t; sid = 6u; }
    if (m == GM_WATER && d.y < 0.0) {
      t = (G_B - o.y) / d.y;
      if (t > G_TEPS && t < tb) { tb = t; sid = 4u; }
    }
    if (m == GM_CAV && d.y > 0.0) {
      t = (G_H - o.y) / d.y;
      if (t > G_TEPS && t < tb) { tb = t; sid = 5u; }
    }
  }
  return GEvent(tb, sid);
}

fn gWavy(p: vec3<f32>, n: vec3<f32>, ph: f32, wavyAmt: f32) -> vec3<f32> {
  let a = atan2(p.x, p.z) + G_ROT;
  let y = p.y;
  let lo = 0.026 * sin(5.0 * a + 0.55 * y + 1.3 + ph)
         + 0.020 * sin(8.0 * a - 0.85 * y + 4.1 + ph * 2.0)
         + 0.012 * sin(13.0 * a + 1.35 * y + 2.2 - ph);
  let env = 0.55 + 0.45 * sin(4.0 * a + 0.9 * y + 0.4 + ph) * sin(7.0 * a - 0.6 * y + 2.0);
  let hi = 0.0105 * sin(19.0 * a + 0.7 * y + 0.6 + ph)
         + 0.0090 * sin(31.0 * a - 1.1 * y + 3.3 - ph)
         + 0.0070 * sin(47.0 * a + 1.6 * y + 5.0 + ph * 2.0)
         + 0.0045 * sin(67.0 * a - 2.2 * y + 1.1);
  let above = smoothstep(G_W + 0.2, G_W + 1.5, p.y);
  let dd = (lo + hi * env * 1.22) * wavyAmt * (1.0 - 0.45 * above);
  let dv = (0.016 * sin(3.0 * a + 1.7 * y + ph) + 0.011 * sin(7.0 * a - 2.6 * y + 1.0)) * wavyAmt;
  let t1 = normalize(vec3<f32>(p.z, 0.0, -p.x) + vec3<f32>(1e-5, 0.0, 0.0));
  return normalize(n + t1 * dd + vec3<f32>(0.0, 1.0, 0.0) * dv);
}

fn gDropletNormal(p: vec3<f32>, nOut: vec3<f32>, wy: f32, forPhoton: bool, hitDropOut: ptr<function, bool>) -> vec3<f32> {
  *hitDropOut = false;
  let yl = p.y - wy;
  if (yl < 0.15 || p.y > G_H - 0.35) { return nOut; }
  var ang = atan2(p.x, p.z) + G_ROT;
  ang = ang - 6.2831853 * floor((ang + 3.14159265) / 6.2831853);
  let NC = 40.0;
  let q = vec2<f32>((ang / 6.2831853 + 0.5) * NC, p.y / 0.5);
  let c = floor(q);
  let f = fract(q);
  var best = vec2<f32>(0.0);
  var hit = false;
  let dens = smoothstep(0.15, 0.6, yl) * (1.0 - smoothstep(G_H - 1.4, G_H - 0.35, p.y) * 0.7);
  for (var j : i32 = -1; j <= 1; j = j + 1) {
    for (var i : i32 = -1; i <= 1; i = i + 1) {
      let cc = c + vec2<f32>(f32(i), f32(j));
      let keyX = cc.x - NC * floor(cc.x / NC);
      let key = vec2<f32>(keyX, cc.y);
      let h = gHash22(key);
      let h2 = gHash22(key + vec2<f32>(17.31, 17.31));
      if (h2.x > 0.80 * dens) { continue; }
      let cp = vec2<f32>(f32(i), f32(j)) + vec2<f32>(0.2) + 0.6 * h;
      let r = mix(0.12, 0.48, h2.y * h2.y);
      let dv = f - cp;
      let dd = length(dv);
      if (dd < r) {
        best = dv / r;
        hit = true;
      }
    }
  }
  if (!hit) { return nOut; }
  *hitDropOut = true;
  if (forPhoton) { return nOut; }
  let t1 = normalize(vec3<f32>(p.z, 0.0, -p.x) + vec3<f32>(1e-5, 0.0, 0.0));
  let nc = normalize(-nOut + (best.x * t1 + best.y * vec3<f32>(0.0, 1.0, 0.0)) * (0.9 * smoothstep(0.0, 1.0, 1.0 - dot(best, best) * 0.3)));
  return -nc;
}

struct GIface {
  n       : vec3<f32>,
  m2      : u32,
  kind    : u32, // 0 refract/reflect, 1 pass-through, 2 table
  hitDrop : bool,
};

fn gIface(p: vec3<f32>, sid: u32, m: u32, tilt: vec2<f32>, tm: f32, wavyAmt: f32, forPhoton: bool) -> GIface {
  var n = vec3<f32>(0.0, 1.0, 0.0);
  var m2 = m;
  var hitDrop = false;
  if (sid == 1u) {
    n = normalize(vec3<f32>(p.x, -gROut(p.y) * G_SLOPE, p.z));
    n = gWavy(p, n, 0.0, wavyAmt);
    m2 = select(GM_AIR, GM_GLASS, m == GM_AIR);
    return GIface(n, m2, 0u, false);
  }
  if (sid == 2u) {
    n = normalize(vec3<f32>(p.x, -gRIn(p.y) * G_SLOPE, p.z));
    n = normalize(gWavy(p, n, 1.7, wavyAmt) * 0.35 + n * 0.65);
    let wy = gWaterS(p.xz, tilt, tm).x;
    n = gDropletNormal(p, n, wy, forPhoton, &hitDrop);
    if (m == GM_GLASS) {
      m2 = select(GM_CAV, GM_WATER, p.y < wy);
    } else {
      m2 = GM_GLASS;
    }
    return GIface(n, m2, 0u, hitDrop);
  }
  if (sid == 4u) {
    m2 = select(GM_GLASS, GM_WATER, m == GM_GLASS);
    return GIface(n, m2, 0u, false);
  }
  if (sid == 5u) {
    let rho = length(p.xz);
    if (m == GM_CAV) { return GIface(n, GM_AIR, 1u, false); }
    if (m == GM_AIR && rho < gRIn(G_H)) { return GIface(n, GM_CAV, 1u, false); }
    let ri = gRIn(G_H);
    let ro = gROut(G_H);
    let s = clamp((rho - (ri + ro) * 0.5) / ((ro - ri) * 0.5), -1.0, 1.0);
    let rad = vec3<f32>(p.x, 0.0, p.z) / max(rho, 1e-4);
    n = normalize(vec3<f32>(0.0, 1.0, 0.0) * sqrt(max(1.0 - s * s, 0.03)) + rad * s);
    m2 = select(GM_AIR, GM_GLASS, m == GM_AIR);
    return GIface(n, m2, 0u, false);
  }
  if (sid == 6u) {
    let w = gWaterS(p.xz, tilt, tm);
    n = normalize(vec3<f32>(-w.y, 1.0, -w.z));
    m2 = select(GM_WATER, GM_CAV, m == GM_WATER);
    return GIface(n, m2, 0u, false);
  }
  return GIface(n, m2, 2u, false);
}

fn gFresnelU(ci: f32, eta: f32) -> f32 {
  let st2 = eta * eta * (1.0 - ci * ci);
  if (st2 >= 1.0) { return 1.0; }
  let ct = sqrt(1.0 - st2);
  let rs = (eta * ci - ct) / max(eta * ci + ct, 1e-5);
  let rp = (ci - eta * ct) / max(ci + eta * ct, 1e-5);
  return 0.5 * (rs * rs + rp * rp);
}
`;

/* -------- Pass 4a-1: Clear Atomic Caustic Accumulation Buffer ------------- */
const GLASS_CAUSTIC_CLEAR_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> accum : array<u32>;

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let total = ${CAUSTIC_RES * CAUSTIC_RES * 3}u;
  if (gid.x >= total) { return; }
  accum[gid.x] = 0u;
}
`;

/* -------- Pass 4a-2: Dispersive RGB Optical Photon Splat Compute ---------- */
const GLASS_CAUSTIC_PHOTON_WGSL = /* wgsl */ `
${GLASS_OPTICS_WGSL}

@group(0) @binding(0) var<uniform> gu : GlassUniforms;
@group(0) @binding(1) var<storage, read_write> accum : array<atomic<u32>>;

fn splatPhoton(landXZ: vec2<f32>, rgbWeight: vec3<f32>) {
  let uv = (landXZ - gu.dom.xy) / gu.dom.z + vec2<f32>(0.5);
  if (uv.x <= 0.004 || uv.y <= 0.004 || uv.x >= 0.996 || uv.y >= 0.996) { return; }

  let fPos = uv * f32(${CAUSTIC_RES}u) - vec2<f32>(0.5);
  let ix = i32(floor(fPos.x));
  let iy = i32(floor(fPos.y));
  let fx = fract(fPos.x);
  let fy = fract(fPos.y);

  var wts = array<f32, 4>(
    (1.0 - fx) * (1.0 - fy),
    fx * (1.0 - fy),
    (1.0 - fx) * fy,
    fx * fy,
  );
  var offs = array<vec2<i32>, 4>(
    vec2<i32>(0, 0),
    vec2<i32>(1, 0),
    vec2<i32>(0, 1),
    vec2<i32>(1, 1),
  );

  for (var k : u32 = 0u; k < 4u; k = k + 1u) {
    let px = ix + offs[k].x;
    let py = iy + offs[k].y;
    if (px < 0 || py < 0 || px >= i32(${CAUSTIC_RES}u) || py >= i32(${CAUSTIC_RES}u)) { continue; }
    let base = (u32(py) * ${CAUSTIC_RES}u + u32(px)) * 3u;
    let w = wts[k];
    let rFp = u32(clamp(rgbWeight.r * w * 4096.0, 0.0, 65535.0));
    let gFp = u32(clamp(rgbWeight.g * w * 4096.0, 0.0, 65535.0));
    let bFp = u32(clamp(rgbWeight.b * w * 4096.0, 0.0, 65535.0));
    if (rFp > 0u) { atomicAdd(&accum[base + 0u], rFp); }
    if (gFp > 0u) { atomicAdd(&accum[base + 1u], gFp); }
    if (bFp > 0u) { atomicAdd(&accum[base + 2u], bFp); }
  }
}

fn tracePhotonRay(s: vec2<f32>, ng: f32, nw: f32, modeReflect: bool, normWeight: f32, channelMask: vec3<f32>) {
  let L = normalize(gu.lightDir.xyz);
  var o = gu.su.xyz * s.x + gu.sv.xyz * s.y + L * 60.0;
  var d = -L;
  var m : u32 = GM_AIR;
  var thr = 1.0;
  var touched = false;
  let tilt = gu.tilt.xy;
  let tm = gu.camPos.w;
  let wavyAmt = select(gu.tilt.z, gu.tilt.z * 0.25, modeReflect);

  for (var k : u32 = 0u; k < 12u; k = k + 1u) {
    let ev = gNextEvent(o, d, m, tilt, tm);
    if (ev.sid == 0u) { return; }
    let p = o + d * ev.t;

    if (ev.sid == 3u && m == GM_GLASS) {
      let ci0 = -d.y;
      let F0 = gFresnelU(ci0, ng);
      if (F0 >= 1.0) {
        d = reflect(d, vec3<f32>(0.0, 1.0, 0.0));
        o = p + vec3<f32>(0.0, 2e-3, 0.0);
        continue;
      }
      thr *= (1.0 - F0);
    }

    if (ev.sid == 3u) {
      if (touched && thr > 0.005) {
        splatPhoton(p.xz, channelMask * (thr * normWeight));
      }
      return;
    }

    let iv = gIface(p, ev.sid, m, tilt, tm, wavyAmt, true);
    if (iv.hitDrop) { thr *= 0.42; }
    if (iv.kind == 1u) {
      m = iv.m2;
      o = p + d * 2e-3;
      continue;
    }
    if (modeReflect && touched) { return; }
    touched = true;

    let n1 = select(select(1.0, nw, m == GM_WATER), ng, m == GM_GLASS);
    let n2 = select(select(1.0, nw, iv.m2 == GM_WATER), ng, iv.m2 == GM_GLASS);
    let nn = select(-iv.n, iv.n, dot(d, iv.n) < 0.0);
    let ci = -dot(d, nn);
    let eta = n1 / n2;
    let F = gFresnelU(ci, eta);

    if (modeReflect) {
      if (ev.sid != 1u) { return; }
      d = reflect(d, nn);
      o = p + nn * 2e-3;
      thr = F;
      continue;
    }

    let td = refract(d, nn, eta);
    if (dot(td, td) < 0.5) {
      d = reflect(d, nn);
      o = p + nn * 2e-3;
      continue;
    }

    thr *= (1.0 - F);
    if (m == GM_GLASS) { thr *= exp(-ev.t * 0.014); }
    d = td;
    o = p - nn * 2e-3;
    m = iv.m2;
  }
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= ${PHOTON_GRID}u || gid.y >= ${PHOTON_GRID}u) { return; }

  let j = gHash22(vec2<f32>(f32(gid.x) + 1.3, f32(gid.y) + 7.1)) - vec2<f32>(0.5);
  let uv = (vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5) + j * 0.72) / f32(${PHOTON_GRID}u);
  let umax = gu.su.w;
  let vmin = gu.sv.w;
  let vmax = gu.dom.w;
  let s = vec2<f32>(mix(-umax, umax, uv.x), mix(vmin, vmax, uv.y));

  let srcArea = (2.0 * umax) * max(vmax - vmin, 0.1);
  let texelCm = gu.dom.z / f32(${CAUSTIC_RES}u);
  let normWeight = (srcArea / f32(${PHOTON_GRID * PHOTON_GRID}u)) / max(texelCm * texelCm, 1e-4);

  // 3 dispersive RGB wavelengths for authentic rainbow-edged optical refraction caustics!
  tracePhotonRay(s, 1.498, 1.322, false, normWeight, vec3<f32>(1.0, 0.0, 0.0));
  tracePhotonRay(s, 1.519, 1.334, false, normWeight, vec3<f32>(0.0, 1.0, 0.0));
  tracePhotonRay(s, 1.544, 1.348, false, normWeight, vec3<f32>(0.0, 0.0, 1.0));

  // Subtle outer-wall specular reflection crescent onto the desk
  tracePhotonRay(s, 1.519, 1.334, true, normWeight * 0.62, vec3<f32>(1.0, 1.0, 1.0));
}
`;

/* -------- Pass 4a-3: Crisp 3×3 Gaussian Resolve Atomic Buffer -> HDR Tex -- */
const GLASS_CAUSTIC_RESOLVE_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> accum : array<u32>;
@group(0) @binding(1) var outCaustic : texture_storage_2d<rgba16float, write>;

fn readAccum(x: i32, y: i32) -> vec3<f32> {
  let cx = clamp(x, 0, i32(${CAUSTIC_RES}u) - 1);
  let cy = clamp(y, 0, i32(${CAUSTIC_RES}u) - 1);
  let base = (u32(cy) * ${CAUSTIC_RES}u + u32(cx)) * 3u;
  return vec3<f32>(f32(accum[base + 0u]), f32(accum[base + 1u]), f32(accum[base + 2u])) * (1.0 / 4096.0);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= ${CAUSTIC_RES}u || gid.y >= ${CAUSTIC_RES}u) { return; }
  let p = vec2<i32>(gid.xy);
  var sum = vec3<f32>(0.0);
  var wSum = 0.0;
  for (var dy : i32 = -1; dy <= 1; dy = dy + 1) {
    for (var dx : i32 = -1; dx <= 1; dx = dx + 1) {
      let w = exp(-0.78 * f32(dx * dx + dy * dy));
      sum += readAccum(p.x + dx, p.y + dy) * w;
      wSum += w;
    }
  }
  let col = sum / max(wSum, 1e-4);
  textureStore(outCaustic, p, vec4<f32>(col, 1.0));
}
`;

/* -------- Pass 4b: Hardware Depth-Tested Ray-Traced Optical Water Glass --- */
const METAL_GLASS_WGSL = /* wgsl */ `
${CLOUD_COMMON_WGSL}
${GLASS_OPTICS_WGSL}

@group(0) @binding(0) var<uniform> u : SceneUniforms;
@group(0) @binding(1) var<uniform> gu : GlassUniforms;
@group(0) @binding(2) var causticTex : texture_2d<f32>;
@group(0) @binding(3) var woodAlbedoTex : texture_2d<f32>;
@group(0) @binding(4) var linSamp : sampler;
@group(0) @binding(5) var repeatSamp : sampler;

struct VsIn {
  @location(0) pos : vec3<f32>,
};

struct VsOut {
  @builtin(position) clipPos : vec4<f32>,
  @location(0) worldPos : vec3<f32>,
};

@vertex
fn vsMain(in: VsIn) -> VsOut {
  var out : VsOut;
  out.clipPos = gu.viewProj * vec4<f32>(in.pos, 1.0);
  out.worldPos = in.pos;
  return out;
}

fn evalGlassSeasideEnv(dir: vec3<f32>) -> vec3<f32> {
  if (dir.y >= 0.0) {
    var sky = evalAtmosphereSky(dir, false);
    // Bright crisp solar/lunar rim highlight on wet curved glass
    let L = normalize(gu.lightDir.xyz);
    let sd = max(dot(dir, L), 0.0);
    let rainDim = 1.0 - clamp(gu.hemiGround.w * 0.72, 0.0, 0.72);
    sky += gu.lightCol.rgb * ((pow(sd, 640.0) * 6.5 + pow(sd, 52.0) * 0.65) * rainDim);
    return sky;
  }

  // Refracted/reflected live coastal ocean below horizon with crisp wave striations & sun shimmer!
  let night = gu.tilt.w;
  let twilight = gu.tableInfo.w;
  let sunEl = normalize(u.sunDir.xyz).y;
  let dayWaterScale = mix(1.0, 4.2, smoothstep(0.05, 0.50, sunEl));
  let deepCol = select(
    mix(vec3<f32>(0.015, 0.165, 0.295) * dayWaterScale, vec3<f32>(0.025, 0.068, 0.125), twilight),
    vec3<f32>(0.004, 0.015, 0.036),
    night > 0.65,
  );
  let horizSky = evalAtmosphereSky(normalize(vec3<f32>(dir.x, 0.04, dir.z)), false);
  let downAmt = clamp(-dir.y, 0.0, 1.0);
  // Subtle perspective ocean swell bands so refracted water shows authentic moving coastal texture!
  let oceanDist = 1.6 / max(downAmt, 0.035);
  let wavePhase = oceanDist * 1.45 - gu.camPos.w * 1.6 + sin(dir.x * 9.0) * 0.7;
  let waveBand = 0.5 + 0.5 * sin(wavePhase);
  let waveRip = 0.5 + 0.5 * sin(oceanDist * 3.1 + dir.x * 16.0 + gu.camPos.w * 2.1);
  let fres = clamp(pow(1.0 - downAmt, 3.4) * (0.72 + 0.28 * waveBand), 0.06, 0.86);
  var waterCol = mix(deepCol * (0.78 + 0.36 * waveRip), horizSky * 0.88, fres);
  let L = normalize(gu.lightDir.xyz);
  let reflL = normalize(vec3<f32>(L.x, -L.y * 0.45, L.z));
  let glint = pow(max(dot(dir, reflL), 0.0), 42.0) * (0.45 + 0.55 * waveBand) * (1.0 - clamp(gu.hemiGround.w * 0.7, 0.0, 0.7));
  waterCol += gu.lightCol.rgb * (glint * 0.85);
  return waterCol;
}

fn shadeGlassTable(plCm: vec3<f32>, rd: vec3<f32>) -> vec3<f32> {
  let worldXZ = gu.glassPos.xz + plCm.xz * (gu.glassPos.w * 0.1);
  // If ray exits beyond the walnut tabletop edge, reveal the ocean beyond the desk!
  if (
    abs(worldXZ.x) > gu.tableInfo.x ||
    worldXZ.y < gu.tableInfo.y ||
    worldXZ.y > gu.tableInfo.z
  ) {
    return evalGlassSeasideEnv(rd);
  }

  // Match createBeveledTableGeometry planar wood UVs + repeat [2.2, 1.0]
  let uRaw = (worldXZ.x + 6.1) / 12.2;
  let vRaw = (worldXZ.y - gu.tableInfo.y) / (gu.tableInfo.z - gu.tableInfo.y);
  let uv = fract(vec2<f32>(uRaw, 1.0 - vRaw) * vec2<f32>(2.2, 1.0));
  let woodSrgb = textureSampleLevel(woodAlbedoTex, repeatSamp, uv, 0.0).rgb;
  let albedo = pow(max(woodSrgb, vec3<f32>(0.0)), vec3<f32>(2.2));

  let rho = length(plCm.xz);
  let ao = select(
    1.0 - 0.30 * exp(-max(rho - G_R0, 0.0) / 0.55) - 0.12 * exp(-max(rho - G_R0, 0.0) / 2.8),
    0.84,
    rho < G_R0,
  );

  // Sample live photon-splatted dispersive caustics on the wood directly under & beside the glass!
  let cuv = (plCm.xz - gu.dom.xy) / gu.dom.z + vec2<f32>(0.5);
  var caustic = vec3<f32>(0.0);
  if (cuv.x > 0.005 && cuv.y > 0.005 && cuv.x < 0.995 && cuv.y < 0.995) {
    caustic = textureSampleLevel(causticTex, linSamp, cuv, 0.0).rgb;
  }

  let L = normalize(gu.lightDir.xyz);
  let directVis = select(
    select(1.0, 0.45, gHitCone(vec3<f32>(plCm.x, 0.05, plCm.z), L, G_R0, G_SLOPE, 0.0, G_H, -1.0) < 1e8),
    0.72,
    rho < G_R0,
  );

  let hemi = mix(gu.hemiGround.rgb, gu.hemiSky.rgb, 0.82) * ao;
  let directCol = gu.lightCol.rgb * (max(L.y, 0.2) * directVis);
  var col = albedo * (hemi + directCol);
  // Glowing refracted caustics visible right through the glass bottom and water lens!
  let causticIrrad = caustic * gu.lightCol.rgb * gu.lightCol.w;
  col += albedo * causticIrrad * 1.15 + causticIrrad * 0.12;
  return col;
}

fn envOrGlassTable(pl: vec3<f32>, d: vec3<f32>) -> vec3<f32> {
  if (d.y < -0.01) {
    let t = -pl.y / d.y;
    return shadeGlassTable(pl + d * t, d);
  }
  return evalGlassSeasideEnv(d);
}

// Analytical multi-bounce optical tracer for a single wavelength (ng, nw) -> returns RGB radiance
fn traceGlassRay(oIn: vec3<f32>, dIn: vec3<f32>, ng: f32, nw: f32) -> vec3<f32> {
  var o = oIn;
  var d = dIn;
  var m : u32 = GM_AIR;
  var thr = vec3<f32>(1.0);
  var acc = vec3<f32>(0.0);
  let tilt = gu.tilt.xy;
  let tm = gu.camPos.w;
  let wavyAmt = gu.tilt.z;

  for (var k : u32 = 0u; k < 8u; k = k + 1u) {
    let ev = gNextEvent(o, d, m, tilt, tm);
    if (ev.sid == 0u) {
      if (m == GM_AIR) {
        acc += thr * evalGlassSeasideEnv(d);
      } else {
        acc += thr * envOrGlassTable(o, d) * 0.72;
      }
      return acc;
    }

    let p = o + d * ev.t;
    if (m == GM_GLASS) { thr *= exp(-ev.t * vec3<f32>(0.052, 0.017, 0.030)); }
    if (m == GM_WATER) { thr *= exp(-ev.t * vec3<f32>(0.011, 0.004, 0.003)); }

    if (ev.sid == 3u && m == GM_GLASS) {
      thr *= (1.0 - 0.55 * gFresnelU(-d.y, ng));
    }
    if (ev.sid == 3u) {
      acc += thr * shadeGlassTable(p, d);
      return acc;
    }

    let iv = gIface(p, ev.sid, m, tilt, tm, wavyAmt, false);
    if (iv.kind == 1u) {
      m = iv.m2;
      o = p + d * 2e-3;
      continue;
    }

    let n1 = select(select(1.0, nw, m == GM_WATER), ng, m == GM_GLASS);
    let n2 = select(select(1.0, nw, iv.m2 == GM_WATER), ng, iv.m2 == GM_GLASS);
    let nn = select(-iv.n, iv.n, dot(d, iv.n) < 0.0);
    let ci = -dot(d, nn);
    let eta = n1 / n2;
    let F = gFresnelU(ci, eta);
    let rdR = reflect(d, nn);
    let td = refract(d, nn, eta);

    if (dot(td, td) < 0.5) {
      d = rdR;
      o = p + nn * 2e-3;
      continue;
    }

    let rc = select(envOrGlassTable(p, rdR) * 0.82, envOrGlassTable(p, rdR), m == GM_AIR);
    acc += thr * (F * rc);
    thr *= (1.0 - F);
    d = td;
    o = p - nn * 2e-3;
    m = iv.m2;
  }

  acc += thr * envOrGlassTable(o, d) * 0.6;
  return acc;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4<f32> {
  let scaleCm = 10.0 / max(gu.glassPos.w, 0.01);
  let o = (gu.camPos.xyz - gu.glassPos.xyz) * scaleCm;
  let d = normalize(in.worldPos - gu.camPos.xyz);

  // Exact analytical silhouette test against outer glass cylinder & rim -> pixel-perfect anti-aliased shape!
  let firstHit = gNextEvent(o, d, GM_AIR, gu.tilt.xy, gu.camPos.w);
  if (firstHit.sid == 0u || firstHit.sid == 3u) {
    discard;
  }

  // Full 3-channel chromatic dispersion across R/G/B refractive indices for crisp prism glints!
  // Alpha = 0.0 marks foreground geometry so post-process sky god rays never bleed through.
  let colR = traceGlassRay(o, d, 1.506, 1.326).r;
  let colG = traceGlassRay(o, d, 1.519, 1.334).g;
  let colB = traceGlassRay(o, d, 1.535, 1.344).b;
  return vec4<f32>(max(vec3<f32>(colR, colG, colB), vec3<f32>(0.0)), 0.0);
}
`;

/* ----------- Pass 4: Hardware Depth-Tested Apple Metal PBR Mesh Pass ------- */
const METAL_MESH_WGSL = /* wgsl */ `
struct MeshCamera {
  viewProj      : mat4x4<f32>,
  camPos        : vec4<f32>, // xyz = camPos, w = exposureGain
  lightDir      : vec4<f32>, // xyz = sun/moon dir, w = nightFactor
  lightColor    : vec4<f32>, // rgb = key light color, w = kbBacklight
  hemiSky       : vec4<f32>, // rgb = sky hemi, w = screenGain
  hemiGround    : vec4<f32>, // rgb = ground hemi, w = pad
  glassPosScale : vec4<f32>, // xyz = glass world base center, w = scale (0 when disabled)
  causticDom    : vec4<f32>, // xy = domCenterCm, z = domSizeCm, w = causticGain
  causticColor  : vec4<f32>, // rgb = caustic light color, w = causticDirY
  causticDir    : vec4<f32>, // xyz = caustic light dir, w = pad
};

struct MeshMat {
  baseColor : vec4<f32>, // rgb = albedo, w = metalness
  emissive  : vec4<f32>, // rgb = emissive, w = roughness
  flags     : vec4<f32>, // x = isScreen, y = hasAlbedoTex, z = hasBumpTex, w = hasEmissiveTex
  extra     : vec4<f32>, // x = bumpScale, y = uvRepeatX, z = uvRepeatY, w = isWood
};

@group(0) @binding(0) var<uniform> mc : MeshCamera;
@group(0) @binding(1) var<uniform> mat : MeshMat;
@group(0) @binding(2) var albedoTex : texture_2d<f32>;
@group(0) @binding(3) var bumpTex : texture_2d<f32>;
@group(0) @binding(4) var emissiveTex : texture_2d<f32>;
@group(0) @binding(5) var texSamp : sampler;
@group(0) @binding(6) var causticTex : texture_2d<f32>;
@group(0) @binding(7) var clampSamp : sampler;

fn evalGlassSoftShadow(glCm: vec2<f32>, cDir: vec3<f32>) -> f32 {
  // Analytical soft-penumbra shadow of the tapered tumbler projected onto y = 0 (zero hard rectangle seams!)
  let lh = max(length(cDir.xz), 1e-4);
  let sDir = -cDir.xz / lh; // horizontal shadow projection direction
  let slen = 8.40 * lh / max(cDir.y, 0.22);
  let along = dot(glCm, sDir);
  let perp = abs(glCm.x * (-sDir.y) + glCm.y * sDir.x);

  // Tapered radius along the shadow length (2.75 cm base -> 3.30 cm rim)
  let frac = clamp(along / max(slen, 0.5), 0.0, 1.0);
  let rad = mix(2.75, 3.30, frac);
  // Penumbra widens gently with distance from the glass base (finite solar disc!)
  let penumbra = 0.55 + frac * 1.15;
  let latMask = 1.0 - smoothstep(rad - penumbra * 0.45, rad + penumbra, perp);
  let lenMask = smoothstep(-1.4, 1.2, along) * (1.0 - smoothstep(slen - penumbra * 0.6, slen + penumbra * 1.2, along));
  let distFade = mix(1.0, 0.55, frac);
  return latMask * lenMask * distFade;
}

struct VsIn {
  @location(0) pos : vec3<f32>,
  @location(1) nrm : vec3<f32>,
  @location(2) uv  : vec2<f32>,
};

struct VsOut {
  @builtin(position) clipPos : vec4<f32>,
  @location(0) worldPos : vec3<f32>,
  @location(1) worldNrm : vec3<f32>,
  @location(2) uv       : vec2<f32>,
};

@vertex
fn vsMain(in: VsIn) -> VsOut {
  var out : VsOut;
  out.clipPos = mc.viewProj * vec4<f32>(in.pos, 1.0);
  out.worldPos = in.pos;
  out.worldNrm = in.nrm;
  out.uv = in.uv;
  return out;
}

fn perturbNormalBump(
  N: vec3<f32>,
  worldPos: vec3<f32>,
  uv: vec2<f32>,
  bumpStrength: f32,
) -> vec3<f32> {
  let dims = vec2<f32>(textureDimensions(bumpTex));
  let duv = 1.0 / max(dims, vec2<f32>(1.0));
  let hC = textureSample(bumpTex, texSamp, uv).r;
  let hU = textureSample(bumpTex, texSamp, uv + vec2<f32>(duv.x, 0.0)).r;
  let hV = textureSample(bumpTex, texSamp, uv + vec2<f32>(0.0, duv.y)).r;
  let dHdU = (hU - hC) * bumpStrength;
  let dHdV = (hV - hC) * bumpStrength;

  let dp1 = dpdx(worldPos);
  let dp2 = dpdy(worldPos);
  let duv1 = dpdx(uv);
  let duv2 = dpdy(uv);

  let dp2perp = cross(dp2, N);
  let dp1perp = cross(N, dp1);
  let T = dp2perp * duv1.x + dp1perp * duv2.x;
  let B = dp2perp * duv1.y + dp1perp * duv2.y;
  let invMax = inverseSqrt(max(dot(T, T), dot(B, B)) + 1e-8);
  return normalize(N - (T * dHdU + B * dHdV) * invMax);
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4<f32> {
  let uvRaw = vec2<f32>(in.uv.x, 1.0 - in.uv.y) * vec2<f32>(mat.extra.y, mat.extra.z);
  let uvSample = select(clamp(uvRaw, vec2<f32>(0.0005), vec2<f32>(0.9995)), fract(uvRaw), mat.extra.w > 0.5);

  // Sample all 3 textures unconditionally in uniform control flow (WGSL requirement!)
  let albedoSample = textureSample(albedoTex, texSamp, uvSample).rgb;
  let emissiveSample = textureSample(emissiveTex, texSamp, uvSample).rgb;
  let bumpNorm = perturbNormalBump(normalize(in.worldNrm), in.worldPos, uvSample, mat.extra.x);

  if (mat.flags.x > 0.5) {
    // Crisp 2K Vapor Menu Bar + Rex display texture (exposure-compensated for day & night!)
    // Alpha = 0.0 masks out sky god rays so sunlight never shines through the laptop screen.
    let lin = pow(max(albedoSample, vec3<f32>(0.0)), vec3<f32>(2.2));
    return vec4<f32>(lin * mc.hemiSky.w, 0.0);
  }

  let N = select(normalize(in.worldNrm), bumpNorm, mat.flags.z > 0.5);
  let V = normalize(mc.camPos.xyz - in.worldPos);
  let L = normalize(mc.lightDir.xyz);
  let H = normalize(L + V);

  let texLin = pow(max(albedoSample, vec3<f32>(0.0)), vec3<f32>(2.2));
  var albedo = select(mat.baseColor.rgb, mat.baseColor.rgb * texLin, mat.flags.y > 0.5);

  let isWood = mat.extra.w > 0.5;
  let metal = mat.baseColor.w;
  var rough = clamp(mat.emissive.w, 0.08, 0.96);
  if (isWood && mat.flags.z > 0.5) {
    // Subtle hand-rubbed satin Danish oil sheen variation along wood pores & grain
    let pore = textureSample(bumpTex, texSamp, uvSample).r;
    rough = clamp(0.84 - pore * 0.28, 0.48, 0.92);
  }

  let ndl = max(dot(N, L), 0.0);
  let ndh = max(dot(N, H), 0.0);
  let ndv = max(dot(N, V), 0.02);

  let f0 = mix(vec3<f32>(0.035), albedo, metal);
  let fres = f0 + (1.0 - f0) * pow(1.0 - ndv, 5.0);
  let specExp = mix(240.0, 14.0, rough);
  let specStrength = select(1.15 + metal * 1.65, 0.42, isWood);
  let spec = pow(ndh, specExp) * fres * specStrength * mc.lightColor.rgb;

  let hemi = mix(mc.hemiGround.rgb, mc.hemiSky.rgb, N.y * 0.5 + 0.5);
  let diff = albedo * (1.0 - metal * 0.82) * (hemi + mc.lightColor.rgb * ndl);

  // Anodized aluminum & satin wood sky reflection
  let envWeight = select(0.24 + metal * 0.46, 0.09, isWood);
  let envCol = mix(mc.hemiGround.rgb, mc.hemiSky.rgb * 1.35, clamp(reflect(-V, N).y * 0.5 + 0.5, 0.0, 1.0));
  var col = diff + spec + envCol * fres * envWeight + mat.emissive.rgb;

  // Authentic Apple Magic Keyboard laser-etched legend + per-key under-skirt LED backlight!
  if (mat.flags.w > 0.5) {
    let emLin = pow(max(emissiveSample, vec3<f32>(0.0)), vec3<f32>(2.2));
    // Crisp legible legends even in daylight (subtle 0.14), glowing smoothly at dusk/night!
    let kbGlow = 0.12 + mc.lightColor.w * 1.35;
    col += emLin * vec3<f32>(0.86, 0.92, 1.0) * kbGlow;
  }

  // Soft physical contact ambient-occlusion shadow directly beneath the MacBook Air chassis on wood!
  if (isWood) {
    let p = vec2<f32>(in.worldPos.x, in.worldPos.z - 0.35);
    let boxHalf = vec2<f32>(1.52, 1.08);
    let q = abs(p) - boxHalf;
    let sdf = length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0);
    let contactAo = mix(0.26, 1.0, smoothstep(-0.08, 0.42, sdf));
    let softPenumbra = mix(0.68, 1.0, smoothstep(-0.15, 1.15, sdf));
    col *= contactAo * softPenumbra;

    // Refractive water glass contact shadow, directional glass-body shadow & GPU photon-splatted dispersive caustics!
    if (mc.glassPosScale.w > 0.01) {
      let glCm = (in.worldPos.xz - mc.glassPosScale.xz) * (10.0 / mc.glassPosScale.w);
      let rho = length(glCm);
      let glassAo = 1.0 - 0.34 * exp(-max(rho - 2.75, 0.0) / 0.52) - 0.14 * exp(-max(rho - 2.75, 0.0) / 2.6);
      col *= select(glassAo, 0.78, rho < 2.75);

      let cDir = normalize(mc.causticDir.xyz);
      let bodyShad = evalGlassSoftShadow(glCm, cDir) * smoothstep(2.45, 3.15, rho);
      // Translucent glass casts a soft feathered shadow so glowing refracted caustics pop naturally!
      col *= 1.0 - bodyShad * mix(0.32, 0.14, mc.lightDir.w);

      let cuv = (glCm - mc.causticDom.xy) / max(mc.causticDom.z, 1.0) + vec2<f32>(0.5);
      if (cuv.x > 0.005 && cuv.y > 0.005 && cuv.x < 0.995 && cuv.y < 0.995) {
        let edgeFade = smoothstep(0.005, 0.06, cuv.x)
          * smoothstep(0.005, 0.06, cuv.y)
          * smoothstep(0.005, 0.06, 1.0 - cuv.x)
          * smoothstep(0.005, 0.06, 1.0 - cuv.y);
        let cSample = textureSampleLevel(causticTex, clampSamp, cuv, 0.0).rgb * edgeFade;
        let cIrrad = cSample * mc.causticColor.rgb * mc.causticDom.w;
        // Diffuse warm bounce into walnut grain + crisp glossy oil sheen highlight!
        col += albedo * cIrrad * 1.48 + cIrrad * (0.24 * (1.0 - rough * 0.45));
      }
    }
  }

  // Subtle screen bounce illumination onto the keyboard deck & nearby wood
  let screenFill = smoothstep(1.2, -0.45, in.worldPos.z)
    * smoothstep(2.4, 0.2, abs(in.worldPos.x))
    * max(N.y, 0.0)
    * (0.04 + mc.lightDir.w * 0.15);
  col += vec3<f32>(0.16, 0.28, 0.56) * screenFill;

  return vec4<f32>(col, 0.0);
}
`;

const MIP_BLIT_WGSL = /* wgsl */ `
@group(0) @binding(0) var srcTex : texture_2d<f32>;
@group(0) @binding(1) var srcSamp : sampler;

struct VsOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv : vec2<f32>,
};

@vertex
fn vsMain(@builtin(vertex_index) idx : u32) -> VsOut {
  var pts = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0),
  );
  var out : VsOut;
  let p = pts[idx];
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4<f32> {
  return textureSample(srcTex, srcSamp, in.uv);
}
`;

/* --------- Pass 5: HDR Blit + Rain Curtain + Exposure + ACES/sRGB --------- */
const OCEAN_PRESENT_WGSL = /* wgsl */ `
struct PresentUniforms {
  exposure : vec4<f32>, // x = exposureLin, y = renderModeIdx, z = rainAmount, w = timeSec
  rain     : vec4<f32>, // x = rainTilt, y = rainSpeed, z = nightFactor, w = twilightFactor
  emitter  : vec4<f32>, // xy = sun/moon screen UV [0..1], z = horizonUvY, w = aspect
  shaft    : vec4<f32>, // xyz = radial god-ray linear RGB, w = bloomScale
};

@group(0) @binding(0) var<uniform> pu : PresentUniforms;
@group(0) @binding(1) var hdrTex : texture_2d<f32>;
@group(0) @binding(2) var cloudTex : texture_2d<f32>;
@group(0) @binding(3) var cloudSamp : sampler;

struct VsOut {
  @builtin(position) pos : vec4<f32>,
};

@vertex
fn vsMain(@builtin(vertex_index) idx : u32) -> VsOut {
  var pts = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0),
  );
  var out : VsOut;
  out.pos = vec4<f32>(pts[idx], 0.0, 1.0);
  return out;
}

fn acesFilm(x: vec3<f32>) -> vec3<f32> {
  let a = 2.51;
  let b = 0.03;
  let c = 2.43;
  let d = 0.59;
  let e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3<f32>(0.0), vec3<f32>(1.0));
}

fn linearToSrgb(c: vec3<f32>) -> vec3<f32> {
  let lo = c * 12.92;
  let hi = 1.055 * pow(max(c, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.4)) - 0.055;
  return clamp(select(hi, lo, c <= vec3<f32>(0.0031308)), vec3<f32>(0.0), vec3<f32>(1.0));
}

// Cloud Lab transmittance-based radial crepuscular god rays.
// Samples actual cloud transmittance (cloudTex.a) along 24 radial steps toward
// the projected sun/moon emitter, extracting high-frequency openings & clefts.
fn lightShafts(uv: vec2<f32>, noise: f32) -> vec3<f32> {
  let shaftCol = pu.shaft.xyz;
  if (max(shaftCol.r, max(shaftCol.g, shaftCol.b)) <= 0.0001) {
    return vec3<f32>(0.0);
  }
  let ray = pu.emitter.xy - uv;
  let r = length(ray * vec2<f32>(pu.emitter.w, 1.0));
  if (r > 1.08) {
    return vec3<f32>(0.0);
  }
  // Full strength across the sky, softly feathering just below the horizon line
  let skyFade = 1.0 - smoothstep(pu.emitter.z - 0.025, pu.emitter.z + 0.14, uv.y);
  if (skyFade <= 0.001) {
    return vec3<f32>(0.0);
  }
  let stop = min(0.99, 0.52 / max(r, 0.001));
  var flux = 0.0;
  let blurOff = vec2<f32>(0.024 / max(pu.emitter.w, 0.5), 0.024);
  for (var i = 0; i < 24; i = i + 1) {
    let t = (f32(i) + noise) / 24.0;
    let p = clamp(uv + ray * (t * stop), vec2<f32>(0.002), vec2<f32>(0.998));
    let aperture = textureSampleLevel(cloudTex, cloudSamp, p, 0.0).a;
    // Wide local transmittance baseline isolates crisp sunbeams through clefts & rims
    let b0 = textureSampleLevel(cloudTex, cloudSamp, clamp(p + vec2<f32>( blurOff.x, 0.0), vec2<f32>(0.002), vec2<f32>(0.998)), 0.0).a;
    let b1 = textureSampleLevel(cloudTex, cloudSamp, clamp(p - vec2<f32>( blurOff.x, 0.0), vec2<f32>(0.002), vec2<f32>(0.998)), 0.0).a;
    let b2 = textureSampleLevel(cloudTex, cloudSamp, clamp(p + vec2<f32>(0.0,  blurOff.y), vec2<f32>(0.002), vec2<f32>(0.998)), 0.0).a;
    let b3 = textureSampleLevel(cloudTex, cloudSamp, clamp(p - vec2<f32>(0.0,  blurOff.y), vec2<f32>(0.002), vec2<f32>(0.998)), 0.0).a;
    let base = (b0 + b1 + b2 + b3) * 0.25;
    // Combine sharp cleft openings with broad backlit halo transmission
    let beam = max(0.0, aperture - 0.66 * base) + aperture * 0.16 * exp(-3.2 * r);
    flux += beam * (0.45 + t);
  }
  let falloff = exp(-2.2 * r) * (1.0 - smoothstep(0.76, 1.12, r));
  return shaftCol * (flux / 24.0) * falloff * skyFade;
}

@fragment
fn fsMain(@builtin(position) fragPos : vec4<f32>) -> @location(0) vec4<f32> {
  let dims = vec2<i32>(textureDimensions(hdrTex));
  let coord = clamp(vec2<i32>(fragPos.xy), vec2<i32>(0), dims - vec2<i32>(1));
  let uv = fragPos.xy / max(vec2<f32>(dims), vec2<f32>(1.0));
  let hdrSample = textureLoad(hdrTex, coord, 0);
  var lin = hdrSample.rgb * pu.exposure.x;
  let skyMask = select(0.0, 1.0, hdrSample.a == 1.0);
  if (hdrSample.a == 0.5) {
    // A short elliptical reconstruction kernel along wave crests. Reject
    // foreground taps so the glass, laptop and skyline keep a clean edge.
    var radiance = hdrSample.rgb * 8.0;
    var weight = 8.0;
    for (var y = -1; y <= 1; y++) {
      for (var x = -1; x <= 1; x++) {
        if (x == 0 && y == 0) { continue; }
        let tap = textureLoad(hdrTex, clamp(coord + vec2<i32>(x, y), vec2<i32>(0), dims - vec2<i32>(1)), 0);
        let w = select(0.0, 1.0 / (0.75 * f32(abs(x)) + 1.25 * f32(abs(y))), tap.a == 0.5);
        radiance += w * tap.rgb;
        weight += w;
      }
    }
    lin = pu.exposure.x * radiance / weight;
  }

  let grain = fract(52.9829189 * fract(dot(fragPos.yx, vec2<f32>(0.06711056, 0.00583715))));
  if (skyMask > 0.0) { lin += lightShafts(uv, grain); }

  var mapped = acesFilm(lin);
  // Subtle filmic saturation balance & soft optical vignette
  let g = dot(mapped, vec3<f32>(0.2126, 0.7152, 0.0722));
  mapped = clamp(mix(vec3<f32>(g), mapped, 1.06), vec3<f32>(0.0), vec3<f32>(1.0));
  let vc = uv - vec2<f32>(0.5);
  mapped *= 1.0 - smoothstep(0.42, 1.08, sqrt(dot(vc, vc) * 2.0)) * 0.11;

  let srgb = linearToSrgb(mapped);
  return vec4<f32>(srgb, 1.0);
}
`;

function hexToLinearRgb(hex: string): readonly [number, number, number] {
  const clean = hex.replace(/^#/, "");
  const r = parseInt(clean.slice(0, 2) || "d8", 16) / 255;
  const g = parseInt(clean.slice(2, 4) || "c8", 16) / 255;
  const b = parseInt(clean.slice(4, 6) || "a8", 16) / 255;
  return [Math.pow(r, 2.2), Math.pow(g, 2.2), Math.pow(b, 2.2)];
}

function buildViewProjMat4(
  pos: readonly [number, number, number],
  target: readonly [number, number, number],
  fovDeg: number,
  aspect: number,
  near: number,
  far: number,
): Float32Array {
  let fx = target[0] - pos[0];
  let fy = target[1] - pos[1];
  let fz = target[2] - pos[2];
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen;
  fy /= fLen;
  fz /= fLen;

  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  // View matrix (column-major)
  const v = new Float32Array(16);
  v[0] = rx; v[4] = ry; v[8] = rz; v[12] = -(rx * pos[0] + ry * pos[1] + rz * pos[2]);
  v[1] = ux; v[5] = uy; v[9] = uz; v[13] = -(ux * pos[0] + uy * pos[1] + uz * pos[2]);
  v[2] = -fx; v[6] = -fy; v[10] = -fz; v[14] = fx * pos[0] + fy * pos[1] + fz * pos[2];
  v[3] = 0; v[7] = 0; v[11] = 0; v[15] = 1;

  // WebGPU [0, 1] depth perspective projection matrix (column-major)
  const f = 1 / Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const p = new Float32Array(16);
  p[0] = f / Math.max(aspect, 0.1);
  p[5] = f;
  p[10] = far / (near - far);
  p[11] = -1;
  p[14] = (far * near) / (near - far);

  // Multiply p * v
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[col * 4 + row] =
        p[0 * 4 + row]! * v[col * 4 + 0]! +
        p[1 * 4 + row]! * v[col * 4 + 1]! +
        p[2 * 4 + row]! * v[col * 4 + 2]! +
        p[3 * 4 + row]! * v[col * 4 + 3]!;
    }
  }
  return out;
}

function buildStarCatalogBufferData(): { readonly data: Float32Array; readonly count: number } {
  const catalog = getAllSkyStarCatalog();
  const extraFaintCount = 5800;
  const totalCount = catalog.length + extraFaintCount;
  const data = new Float32Array(totalCount * 8);

  let offset = 0;
  for (let i = 0; i < catalog.length; i += 1) {
    const s = catalog[i]!;
    data[offset + 0] = s.x;
    data[offset + 1] = s.y;
    data[offset + 2] = s.z;
    data[offset + 3] = s.magnitude;
    data[offset + 4] = s.r;
    data[offset + 5] = s.g;
    data[offset + 6] = s.b;
    data[offset + 7] = ((i * 2654435761) >>> 0) / 4294967296;
    offset += 8;
  }

  // Deterministic J2000 Galactic-plane basis for delicate mag 5.4..7.3 pinpoint star dust
  const gn = GALACTIC_NORTH_EQ;
  const gc = GALACTIC_CENTER_EQ;
  const geX = gn[1] * gc[2] - gn[2] * gc[1];
  const geY = gn[2] * gc[0] - gn[0] * gc[2];
  const geZ = gn[0] * gc[1] - gn[1] * gc[0];
  const geLen = Math.hypot(geX, geY, geZ) || 1;
  const ge0 = geX / geLen;
  const ge1 = geY / geLen;
  const ge2 = geZ / geLen;

  let seed = 0x51a7f391;
  const nextRand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < extraFaintCount; i += 1) {
    const inBand = i < Math.floor(extraFaintCount * 0.58);
    let x: number;
    let y: number;
    let z: number;
    if (inBand) {
      // Soft Gaussian concentration along the real J2000 Milky Way band
      const galL = (nextRand() - 0.5) * Math.PI * 2;
      const g1 = nextRand() + nextRand() + nextRand() - 1.5;
      const galB = g1 * 0.24;
      const cb = Math.cos(galB);
      const sb = Math.sin(galB);
      const cl = Math.cos(galL);
      const sl = Math.sin(galL);
      x = cb * (cl * gc[0] + sl * ge0) + sb * gn[0];
      y = cb * (cl * gc[1] + sl * ge1) + sb * gn[1];
      z = cb * (cl * gc[2] + sl * ge2) + sb * gn[2];
    } else {
      const u = nextRand() * 2 - 1;
      const phi = nextRand() * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - u * u));
      x = r * Math.cos(phi);
      y = r * Math.sin(phi);
      z = u;
    }
    const invLen = 1 / (Math.hypot(x, y, z) || 1);
    const mag = 4.65 + Math.pow(nextRand(), 0.70) * 2.55;
    const tint = nextRand();
    const rCol = tint < 0.35 ? 0.76 + tint * 0.6 : 0.96;
    const gCol = tint < 0.35 ? 0.86 + tint * 0.35 : 0.94 - (tint - 0.35) * 0.16;
    const bCol = tint < 0.35 ? 1.0 : 1.0 - (tint - 0.35) * 0.42;

    data[offset + 0] = x * invLen;
    data[offset + 1] = y * invLen;
    data[offset + 2] = z * invLen;
    data[offset + 3] = mag;
    data[offset + 4] = rCol;
    data[offset + 5] = gCol;
    data[offset + 6] = bCol;
    data[offset + 7] = nextRand();
    offset += 8;
  }

  return { data, count: totalCount };
}

function buildGlassBoundingCylinder(
  pos: readonly [number, number, number],
  scale: number,
): { readonly vertices: Float32Array; readonly indices: Uint32Array } {
  const segs = 40;
  const r = (3.55 * scale) / 10;
  const h = (8.65 * scale) / 10;
  const cx = pos[0];
  const cy = pos[1];
  const cz = pos[2];

  // 2 rings (bottom + top) + 2 cap centers
  const verts = new Float32Array((segs * 2 + 2) * 3);
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    verts[i * 3 + 0] = x;
    verts[i * 3 + 1] = cy;
    verts[i * 3 + 2] = z;
    verts[(segs + i) * 3 + 0] = x;
    verts[(segs + i) * 3 + 1] = cy + h;
    verts[(segs + i) * 3 + 2] = z;
  }
  const botCenter = segs * 2;
  const topCenter = segs * 2 + 1;
  verts[botCenter * 3 + 0] = cx;
  verts[botCenter * 3 + 1] = cy;
  verts[botCenter * 3 + 2] = cz;
  verts[topCenter * 3 + 0] = cx;
  verts[topCenter * 3 + 1] = cy + h;
  verts[topCenter * 3 + 2] = cz;

  const idx: number[] = [];
  for (let i = 0; i < segs; i += 1) {
    const ni = (i + 1) % segs;
    const b0 = i;
    const b1 = ni;
    const t0 = segs + i;
    const t1 = segs + ni;
    // Outward-facing CCW triangles (viewed from outside)
    idx.push(b0, t0, b1);
    idx.push(b1, t0, t1);
    // Top cap (+Y)
    idx.push(topCenter, t1, t0);
    // Bottom cap (-Y)
    idx.push(botCenter, b0, b1);
  }
  return { vertices: verts, indices: Uint32Array.from(idx) };
}

interface UploadedMetalMesh {
  readonly vBuf: GPUBufferLike;
  readonly iBuf: GPUBufferLike;
  readonly indexCount: number;
  readonly matBuf: GPUBufferLike;
  readonly bindGroup: unknown;
  readonly ownedTextures: GPUTextureLike[];
  readonly albedoTex?: GPUTextureLike | undefined;
  readonly albedoMips?: number | undefined;
  readonly bumpTex?: GPUTextureLike | undefined;
  readonly bumpMips?: number | undefined;
  readonly emissiveTex?: GPUTextureLike | undefined;
  readonly emissiveMips?: number | undefined;
  readonly tag?: string | undefined;
}

export class WebGpuMetalOceanEngine {
  readonly caps: MetalWebGpuCapabilities;
  private readonly device: GPUDeviceLike;
  private readonly ctx: GPUCanvasContextLike;

  private readonly fftUniformBuf: GPUBufferLike;
  private readonly fftTmpBuf: GPUBufferLike;
  private readonly fftOutBuf: GPUBufferLike;
  private readonly sceneUniformBuf: GPUBufferLike;
  private readonly cloudTemporalUniformBuf: GPUBufferLike;
  private readonly cloudBrickBuf: GPUBufferLike;
  private readonly brickCounterBuf: GPUBufferLike;
  private readonly brickCounterReadBuf: GPUBufferLike;
  private readonly brickCounterZero = new Uint32Array(1);
  private readonly presentUniformBuf: GPUBufferLike;
  private readonly meshCamUniformBuf: GPUBufferLike;
  private readonly starUniformBuf: GPUBufferLike;
  private readonly starBuf: GPUBufferLike;
  private readonly starCount: number;
  private readonly glassUniformBuf: GPUBufferLike;
  private readonly causticAccumBuf: GPUBufferLike;
  private readonly causticTex: GPUTextureLike;

  private readonly fftHorizPipeline: GPUComputePipelineLike;
  private readonly fftVertPipeline: GPUComputePipelineLike;
  private readonly cloudBrickPipeline: GPUComputePipelineLike;
  private readonly cloudTracePipeline: GPUComputePipelineLike;
  private readonly cloudResolvePipeline: GPUComputePipelineLike;
  private readonly oceanScenePipeline: GPUComputePipelineLike;
  private readonly starPipeline: GPURenderPipelineLike;
  private readonly causticClearPipeline: GPUComputePipelineLike;
  private readonly causticPhotonPipeline: GPUComputePipelineLike;
  private readonly causticResolvePipeline: GPUComputePipelineLike;
  private readonly glassPipeline: GPURenderPipelineLike;
  private readonly meshPipeline: GPURenderPipelineLike;
  private readonly mipBlitPipeline: GPURenderPipelineLike;
  private readonly presentPipeline: GPURenderPipelineLike;

  private readonly fftHorizBindGroup: unknown;
  private readonly fftVertBindGroup: unknown;
  private readonly cloudBrickBindGroup: unknown;
  private readonly causticClearBindGroup: unknown;
  private readonly causticPhotonBindGroup: unknown;
  private readonly causticResolveBindGroup: unknown;

  private hdrTex!: GPUTextureLike;
  private depthTex!: GPUTextureLike;
  private cloudRawTex!: GPUTextureLike;
  private cloudHistoryTex0!: GPUTextureLike;
  private cloudHistoryTex1!: GPUTextureLike;
  private readonly cloudLab: CloudLabWebGpuEngine;
  private cloudTraceBindGroup: unknown;
  private cloudResolveBindGroups: [unknown, unknown] = [null, null];
  private oceanSceneBindGroups: [unknown, unknown] = [null, null];
  private starBindGroups: [unknown, unknown] = [null, null];
  private presentBindGroups: [unknown, unknown] = [null, null];

  private glassConfig: MetalGlassConfig | null = null;
  private glassVBuf: GPUBufferLike | null = null;
  private glassIBuf: GPUBufferLike | null = null;
  private glassIndexCount = 0;
  private glassBindGroup: unknown = null;
  private woodAlbedoView: unknown = null;
  private lastCausticTimeSec = -999;
  private lastCausticKey = "";

  private cloudW = 1;
  private cloudH = 1;
  private cloudHistoryWriteIdx: 0 | 1 = 0;
  private cloudHistoryValid = false;
  private lastCloudHistKey = "";
  private cloudFrameCounter = 0;
  private prevRotViewProj = new Float32Array(16);

  private screenTex: GPUTextureLike;
  private readonly whiteTex: GPUTextureLike;
  private readonly flatBumpTex: GPUTextureLike;
  private readonly blackTex: GPUTextureLike;
  private readonly screenSampler: unknown;
  private readonly mipSampler: unknown;
  private meshes: UploadedMetalMesh[] = [];

  private readonly tsQuerySet: unknown | null = null;
  private readonly tsResolveBuf: GPUBufferLike | null = null;
  private readonly tsReadBuf: GPUBufferLike | null = null;
  private tsPending = false;
  private lastGpuUs: number | null = null;

  private brickReadPending = false;
  private lastOccupiedCloudBricks = 0;

  private width = 1;
  private height = 1;
  private disposed = false;
  private cloudScale = 0.5;
  private causticIntervalSec = 0.05;
  private enableReadbacks = true;
  private readonly maxInFlightFrames: number;
  private inFlightFrames = 0;
  private submittedFrames = 0;

  // Reusable per-frame uniform staging buffers (zero per-frame Float32Array GC)
  private readonly fftDataBuf = new Float32Array(8);
  private readonly sceneDataBuf = new Float32Array(72 + TWILIGHT_FLOATS);
  private readonly cloudTempDataBuf = new Float32Array(32);
  private readonly presentDataBuf = new Float32Array(16);
  private readonly starDataBuf = new Float32Array(36);
  private readonly meshCamDataBuf = new Float32Array(52);
  private readonly glassDataBuf = new Float32Array(60);

  private constructor(
    device: GPUDeviceLike,
    caps: MetalWebGpuCapabilities,
    ctx: GPUCanvasContextLike,
    width: number,
    height: number,
    screenWidth: number,
    screenHeight: number,
    cloudLab: CloudLabWebGpuEngine,
    pipelines: {
      readonly fftHorizPipeline: GPUComputePipelineLike;
      readonly fftVertPipeline: GPUComputePipelineLike;
      readonly cloudBrickPipeline: GPUComputePipelineLike;
      readonly cloudTracePipeline: GPUComputePipelineLike;
      readonly cloudResolvePipeline: GPUComputePipelineLike;
      readonly oceanScenePipeline: GPUComputePipelineLike;
      readonly starPipeline: GPURenderPipelineLike;
      readonly causticClearPipeline: GPUComputePipelineLike;
      readonly causticPhotonPipeline: GPUComputePipelineLike;
      readonly causticResolvePipeline: GPUComputePipelineLike;
      readonly glassPipeline: GPURenderPipelineLike;
      readonly meshPipeline: GPURenderPipelineLike;
      readonly mipBlitPipeline: GPURenderPipelineLike;
      readonly presentPipeline: GPURenderPipelineLike;
    },
    options?: {
      readonly cloudScale?: number | undefined;
      readonly causticIntervalSec?: number | undefined;
      readonly enableReadbacks?: boolean | undefined;
      readonly maxInFlightFrames?: number | undefined;
    },
  ) {
    this.device = device;
    this.caps = caps;
    this.ctx = ctx;
    this.cloudScale = Math.max(0.25, Math.min(0.65, options?.cloudScale ?? 0.5));
    this.causticIntervalSec = Math.max(0.03, options?.causticIntervalSec ?? 0.05);
    this.enableReadbacks = options?.enableReadbacks ?? true;
    this.maxInFlightFrames = Math.max(1, Math.min(4, Math.floor(options?.maxInFlightFrames ?? 2)));

    this.fftUniformBuf = device.createBuffer({
      label: "metal-fft-u",
      size: 32,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });
    this.fftTmpBuf = device.createBuffer({
      label: "metal-fft-tmp",
      size: 3 * 4096 * 16,
      usage: GPU_BUFFER_USAGE.STORAGE,
    });
    this.fftOutBuf = device.createBuffer({
      label: "metal-fft-out",
      size: 3 * 4096 * 16,
      usage: GPU_BUFFER_USAGE.STORAGE,
    });

    this.sceneUniformBuf = device.createBuffer({
      label: "metal-ocean-scene-u",
      size: this.sceneDataBuf.byteLength,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });

    this.cloudTemporalUniformBuf = device.createBuffer({
      label: "metal-cloud-temporal-u",
      size: 128,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });

    this.cloudBrickBuf = device.createBuffer({
      label: "metal-nanite-cloud-bricks",
      size: TOTAL_CLOUD_BRICKS * 16,
      usage: GPU_BUFFER_USAGE.STORAGE,
    });

    this.brickCounterBuf = device.createBuffer({
      label: "metal-cloud-brick-count",
      size: 4,
      usage: GPU_BUFFER_USAGE.STORAGE | GPU_BUFFER_USAGE.COPY_DST | GPU_BUFFER_USAGE.COPY_SRC,
    });
    this.brickCounterReadBuf = device.createBuffer({
      label: "metal-cloud-brick-read",
      size: 4,
      usage: GPU_BUFFER_USAGE.COPY_DST | GPU_BUFFER_USAGE.MAP_READ,
    });

    this.presentUniformBuf = device.createBuffer({
      label: "metal-present-u",
      size: 64,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });
    this.cloudLab = cloudLab;

    this.meshCamUniformBuf = device.createBuffer({
      label: "metal-mesh-cam-u",
      size: (16 + 36) * 4,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });

    const starCat = buildStarCatalogBufferData();
    this.starCount = starCat.count;
    this.starBuf = device.createBuffer({
      label: "metal-j2000-stars",
      size: starCat.data.byteLength,
      usage: GPU_BUFFER_USAGE.STORAGE | GPU_BUFFER_USAGE.COPY_DST,
    });
    device.queue.writeBuffer(this.starBuf, 0, starCat.data);
    this.starUniformBuf = device.createBuffer({
      label: "metal-stars-u",
      size: 36 * 4,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });

    this.glassUniformBuf = device.createBuffer({
      label: "metal-glass-u",
      size: 60 * 4,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });
    this.causticAccumBuf = device.createBuffer({
      label: "metal-caustic-accum",
      size: CAUSTIC_RES * CAUSTIC_RES * 3 * 4,
      usage: GPU_BUFFER_USAGE.STORAGE,
    });
    this.causticTex = device.createTexture({
      label: "metal-glass-caustics",
      size: [CAUSTIC_RES, CAUSTIC_RES],
      format: "rgba16float",
      usage: GPU_TEXTURE_USAGE.STORAGE_BINDING | GPU_TEXTURE_USAGE.TEXTURE_BINDING,
    });

    this.screenTex = device.createTexture({
      label: "metal-macbook-screen",
      size: [Math.max(4, screenWidth), Math.max(4, screenHeight)],
      format: "rgba8unorm",
      usage: GPU_TEXTURE_USAGE.TEXTURE_BINDING | GPU_TEXTURE_USAGE.COPY_DST | GPU_TEXTURE_USAGE.RENDER_ATTACHMENT,
    });
    const makeSolidTex = (label: string, rgba: readonly [number, number, number, number]): GPUTextureLike => {
      const tex = device.createTexture({
        label,
        size: [1, 1],
        format: "rgba8unorm",
        usage: GPU_TEXTURE_USAGE.TEXTURE_BINDING | GPU_TEXTURE_USAGE.COPY_DST,
      });
      device.queue.writeTexture?.(
        { texture: tex },
        new Uint8Array(rgba),
        { bytesPerRow: 4, rowsPerImage: 1 },
        [1, 1],
      );
      return tex;
    };
    this.whiteTex = makeSolidTex("metal-fallback-white", [255, 255, 255, 255]);
    this.flatBumpTex = makeSolidTex("metal-fallback-bump", [128, 128, 128, 255]);
    this.blackTex = makeSolidTex("metal-fallback-black", [0, 0, 0, 255]);

    this.screenSampler = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      mipmapFilter: "linear",
      maxAnisotropy: 8,
      addressModeU: "repeat",
      addressModeV: "repeat",
    });
    this.mipSampler = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
    });

    if (caps.hasTimestampQuery && typeof device.createQuerySet === "function") {
      try {
        this.tsQuerySet = device.createQuerySet({ type: "timestamp", count: 2 });
        this.tsResolveBuf = device.createBuffer({
          label: "metal-ocean-ts-resolve",
          size: 16,
          usage: GPU_BUFFER_USAGE.QUERY_RESOLVE | GPU_BUFFER_USAGE.COPY_SRC,
        });
        this.tsReadBuf = device.createBuffer({
          label: "metal-ocean-ts-read",
          size: 16,
          usage: GPU_BUFFER_USAGE.COPY_DST | GPU_BUFFER_USAGE.MAP_READ,
        });
      } catch {
        this.tsQuerySet = null;
      }
    }

    this.fftHorizPipeline = pipelines.fftHorizPipeline;
    this.fftVertPipeline = pipelines.fftVertPipeline;
    this.cloudBrickPipeline = pipelines.cloudBrickPipeline;
    this.cloudTracePipeline = pipelines.cloudTracePipeline;
    this.cloudResolvePipeline = pipelines.cloudResolvePipeline;
    this.oceanScenePipeline = pipelines.oceanScenePipeline;
    this.starPipeline = pipelines.starPipeline;
    this.causticClearPipeline = pipelines.causticClearPipeline;
    this.causticPhotonPipeline = pipelines.causticPhotonPipeline;
    this.causticResolvePipeline = pipelines.causticResolvePipeline;
    this.glassPipeline = pipelines.glassPipeline;
    this.meshPipeline = pipelines.meshPipeline;
    this.mipBlitPipeline = pipelines.mipBlitPipeline;
    this.presentPipeline = pipelines.presentPipeline;

    this.fftHorizBindGroup = device.createBindGroup({
      layout: this.fftHorizPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.fftUniformBuf } },
        { binding: 1, resource: { buffer: this.fftTmpBuf } },
      ],
    });

    this.fftVertBindGroup = device.createBindGroup({
      layout: this.fftVertPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.fftUniformBuf } },
        { binding: 1, resource: { buffer: this.fftTmpBuf } },
        { binding: 2, resource: { buffer: this.fftOutBuf } },
      ],
    });

    this.cloudBrickBindGroup = device.createBindGroup({
      layout: this.cloudBrickPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.sceneUniformBuf } },
        { binding: 1, resource: { buffer: this.cloudBrickBuf } },
        { binding: 2, resource: { buffer: this.brickCounterBuf } },
      ],
    });

    this.causticClearBindGroup = device.createBindGroup({
      layout: this.causticClearPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.causticAccumBuf } }],
    });
    this.causticPhotonBindGroup = device.createBindGroup({
      layout: this.causticPhotonPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.glassUniformBuf } },
        { binding: 1, resource: { buffer: this.causticAccumBuf } },
      ],
    });
    this.causticResolveBindGroup = device.createBindGroup({
      layout: this.causticResolvePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.causticAccumBuf } },
        { binding: 1, resource: this.causticTex.createView() },
      ],
    });

    this.woodAlbedoView = this.whiteTex.createView();
    this.rebuildGlassBindGroup();

    this.resize(width, height);
  }

  static async create(
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
    screenSize: readonly [number, number] = [16, 16],
    options?: {
      readonly onDeviceLost?: ((info: { readonly message: string; readonly reason?: string }) => void) | undefined;
      readonly cloudScale?: number | undefined;
      readonly causticIntervalSec?: number | undefined;
      readonly enableReadbacks?: boolean | undefined;
      readonly maxInFlightFrames?: number | undefined;
    },
  ): Promise<WebGpuMetalOceanEngine | null> {
    const handle = await acquireMetalWebGpuDevice();
    if (!handle) return null;

    const ctx = canvas.getContext("webgpu") as unknown as GPUCanvasContextLike | null;
    if (!ctx) {
      handle.device.destroy();
      return null;
    }

    const { device, caps } = handle;
    try {
      ctx.configure({
        device,
        format: caps.preferredFormat,
        alphaMode: "opaque",
      });

      const fftMod = device.createShaderModule({ label: "metal-fft", code: OCEAN_FFT_WGSL });
      const starMod = device.createShaderModule({ label: "metal-stars", code: METAL_STARS_WGSL });
      const glassMod = device.createShaderModule({ label: "metal-glass", code: METAL_GLASS_WGSL });
      const meshMod = device.createShaderModule({ label: "metal-mesh", code: METAL_MESH_WGSL });
      const mipMod = device.createShaderModule({ label: "metal-mip-blit", code: MIP_BLIT_WGSL });
      const presentMod = device.createShaderModule({ label: "metal-present", code: OCEAN_PRESENT_WGSL });

      // Compile all 17 compute/render pipelines off the main thread concurrently
      const [
        cloudLab,
        fftHorizPipeline,
        fftVertPipeline,
        cloudBrickPipeline,
        cloudTracePipeline,
        cloudResolvePipeline,
        oceanScenePipeline,
        starPipeline,
        causticClearPipeline,
        causticPhotonPipeline,
        causticResolvePipeline,
        glassPipeline,
        meshPipeline,
        mipBlitPipeline,
        presentPipeline,
      ] = await Promise.all([
        CloudLabWebGpuEngine.createAsync(device),
        createComputePipelineCompat(device, {
          label: "metal-fft-h",
          layout: "auto",
          compute: { module: fftMod, entryPoint: "fftHorizontal" },
        }),
        createComputePipelineCompat(device, {
          label: "metal-fft-v",
          layout: "auto",
          compute: { module: fftMod, entryPoint: "fftVertical" },
        }),
        createComputePipelineCompat(device, {
          label: "metal-cloud-bricks",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "cloud-bricks", code: CLOUD_BRICK_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "metal-cloud-trace",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "cloud-trace", code: CLOUD_TRACE_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "metal-cloud-resolve",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "cloud-resolve", code: CLOUD_RESOLVE_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "metal-ocean-scene",
          layout: "auto",
          compute: {
            module: device.createShaderModule({
              label: "ocean-scene",
              code: buildOceanSceneWgsl(caps.hasF16),
            }),
            entryPoint: "main",
          },
        }),
        createRenderPipelineCompat(device, {
          label: "metal-stars-j2000",
          layout: "auto",
          vertex: { module: starMod, entryPoint: "vsMain" },
          fragment: {
            module: starMod,
            entryPoint: "fsMain",
            targets: [
              {
                format: "rgba16float",
                blend: {
                  color: { srcFactor: "one", dstFactor: "one", operation: "add" },
                  alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
                },
              },
            ],
          },
          primitive: { topology: "triangle-list", cullMode: "none" },
        }),
        createComputePipelineCompat(device, {
          label: "metal-caustic-clear",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "caustic-clear", code: GLASS_CAUSTIC_CLEAR_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "metal-caustic-photon",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "caustic-photon", code: GLASS_CAUSTIC_PHOTON_WGSL }),
            entryPoint: "main",
          },
        }),
        createComputePipelineCompat(device, {
          label: "metal-caustic-resolve",
          layout: "auto",
          compute: {
            module: device.createShaderModule({ label: "caustic-resolve", code: GLASS_CAUSTIC_RESOLVE_WGSL }),
            entryPoint: "main",
          },
        }),
        createRenderPipelineCompat(device, {
          label: "metal-glass-raytrace",
          layout: "auto",
          vertex: {
            module: glassMod,
            entryPoint: "vsMain",
            buffers: [
              {
                arrayStride: 3 * 4,
                attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
              },
            ],
          },
          fragment: {
            module: glassMod,
            entryPoint: "fsMain",
            targets: [{ format: "rgba16float" }],
          },
          primitive: { topology: "triangle-list", cullMode: "back" },
          depthStencil: {
            format: "depth24plus",
            depthWriteEnabled: true,
            depthCompare: "less",
          },
        }),
        createRenderPipelineCompat(device, {
          label: "metal-mesh-pbr",
          layout: "auto",
          vertex: {
            module: meshMod,
            entryPoint: "vsMain",
            buffers: [
              {
                arrayStride: 8 * 4,
                attributes: [
                  { shaderLocation: 0, offset: 0, format: "float32x3" },
                  { shaderLocation: 1, offset: 3 * 4, format: "float32x3" },
                  { shaderLocation: 2, offset: 6 * 4, format: "float32x2" },
                ],
              },
            ],
          },
          fragment: {
            module: meshMod,
            entryPoint: "fsMain",
            targets: [{ format: "rgba16float" }],
          },
          primitive: { topology: "triangle-list", cullMode: "none" },
          depthStencil: {
            format: "depth24plus",
            depthWriteEnabled: true,
            depthCompare: "less",
          },
        }),
        createRenderPipelineCompat(device, {
          label: "metal-mip-blit",
          layout: "auto",
          vertex: { module: mipMod, entryPoint: "vsMain" },
          fragment: {
            module: mipMod,
            entryPoint: "fsMain",
            targets: [{ format: "rgba8unorm" }],
          },
          primitive: { topology: "triangle-list" },
        }),
        createRenderPipelineCompat(device, {
          label: "metal-present",
          layout: "auto",
          vertex: { module: presentMod, entryPoint: "vsMain" },
          fragment: {
            module: presentMod,
            entryPoint: "fsMain",
            targets: [{ format: caps.preferredFormat }],
          },
          primitive: { topology: "triangle-list" },
        }),
      ]);

      const engine = new WebGpuMetalOceanEngine(
        device,
        caps,
        ctx,
        width,
        height,
        screenSize[0],
        screenSize[1],
        cloudLab,
        {
          fftHorizPipeline,
          fftVertPipeline,
          cloudBrickPipeline,
          cloudTracePipeline,
          cloudResolvePipeline,
          oceanScenePipeline,
          starPipeline,
          causticClearPipeline,
          causticPhotonPipeline,
          causticResolvePipeline,
          glassPipeline,
          meshPipeline,
          mipBlitPipeline,
          presentPipeline,
        },
        options,
      );

      void device.lost
        ?.then((info) => {
          if (engine.disposed) return;
          engine.disposed = true;
          options?.onDeviceLost?.(info);
        })
        .catch(() => {});

      return engine;
    } catch {
      try {
        device.destroy();
      } catch {
        // ignore cleanup failure
      }
      return null;
    }
  }

  canAcceptFrame(): boolean {
    return !this.disposed && this.inFlightFrames < this.maxInFlightFrames;
  }

  private qualityResizePending = false;

  setQualityOptions(opts: {
    readonly cloudScale?: number | undefined;
    readonly causticIntervalSec?: number | undefined;
    readonly enableReadbacks?: boolean | undefined;
    readonly deferResize?: boolean | undefined;
  }): void {
    if (this.disposed) return;
    let needResize = false;
    if (typeof opts.cloudScale === "number" && Number.isFinite(opts.cloudScale)) {
      const next = Math.max(0.25, Math.min(0.65, opts.cloudScale));
      if (Math.abs(next - this.cloudScale) > 0.01) {
        this.cloudScale = next;
        needResize = true;
      }
    }
    if (typeof opts.causticIntervalSec === "number" && Number.isFinite(opts.causticIntervalSec)) {
      this.causticIntervalSec = Math.max(0.03, opts.causticIntervalSec);
    }
    if (typeof opts.enableReadbacks === "boolean") {
      this.enableReadbacks = opts.enableReadbacks;
    }
    if (needResize) {
      if (opts.deferResize) {
        this.qualityResizePending = true;
      } else {
        this.resize(this.width, this.height, true);
      }
    }
  }

  private createMipmappedCanvasTexture(
    label: string,
    canvas: HTMLCanvasElement,
  ): { readonly tex: GPUTextureLike; readonly mipCount: number } {
    const w = Math.max(2, canvas.width);
    const h = Math.max(2, canvas.height);
    const mipCount = Math.min(10, Math.floor(Math.log2(Math.max(w, h))) + 1);
    const tex = this.device.createTexture({
      label,
      size: [w, h],
      mipLevelCount: mipCount,
      format: "rgba8unorm",
      usage:
        GPU_TEXTURE_USAGE.TEXTURE_BINDING |
        GPU_TEXTURE_USAGE.COPY_DST |
        GPU_TEXTURE_USAGE.RENDER_ATTACHMENT,
    });
    this.uploadCanvasAndGenMips(tex, mipCount, canvas);
    return { tex, mipCount };
  }

  private uploadCanvasAndGenMips(
    tex: GPUTextureLike,
    mipCount: number,
    canvas: HTMLCanvasElement,
  ): void {
    this.device.queue.copyExternalImageToTexture(
      { source: canvas, flipY: false },
      { texture: tex, mipLevel: 0 },
      [canvas.width, canvas.height],
    );
    if (mipCount <= 1) return;

    const enc = this.device.createCommandEncoder({ label: "metal-gen-mips" });
    for (let level = 1; level < mipCount; level += 1) {
      const srcView = tex.createView({ baseMipLevel: level - 1, mipLevelCount: 1 });
      const dstView = tex.createView({ baseMipLevel: level, mipLevelCount: 1 });
      const bg = this.device.createBindGroup({
        layout: this.mipBlitPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: srcView },
          { binding: 1, resource: this.mipSampler },
        ],
      });
      const pass = enc.beginRenderPass({
        colorAttachments: [
          {
            view: dstView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
          },
        ],
      });
      pass.setPipeline(this.mipBlitPipeline);
      pass.setBindGroup(0, bg);
      pass.draw(3);
      pass.end();
    }
    this.device.queue.submit([enc.finish()]);
  }

  refreshTexturesByTag(
    tag: string,
    canvases: {
      readonly albedoCanvas?: HTMLCanvasElement | undefined;
      readonly bumpCanvas?: HTMLCanvasElement | undefined;
      readonly emissiveCanvas?: HTMLCanvasElement | undefined;
    },
  ): void {
    if (this.disposed) return;
    for (const m of this.meshes) {
      if (m.tag !== tag) continue;
      if (canvases.albedoCanvas && m.albedoTex && m.albedoMips) {
        this.uploadCanvasAndGenMips(m.albedoTex, m.albedoMips, canvases.albedoCanvas);
      }
      if (canvases.bumpCanvas && m.bumpTex && m.bumpMips) {
        this.uploadCanvasAndGenMips(m.bumpTex, m.bumpMips, canvases.bumpCanvas);
      }
      if (canvases.emissiveCanvas && m.emissiveTex && m.emissiveMips) {
        this.uploadCanvasAndGenMips(m.emissiveTex, m.emissiveMips, canvases.emissiveCanvas);
      }
    }
  }

  private rebuildGlassBindGroup(): void {
    this.glassBindGroup = this.device.createBindGroup({
      layout: this.glassPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.sceneUniformBuf } },
        { binding: 1, resource: { buffer: this.glassUniformBuf } },
        { binding: 2, resource: this.causticTex.createView() },
        { binding: 3, resource: this.woodAlbedoView ?? this.whiteTex.createView() },
        { binding: 4, resource: this.mipSampler },
        { binding: 5, resource: this.screenSampler },
      ],
    });
  }

  setGlassConfig(config: MetalGlassConfig | null): void {
    if (this.disposed) return;
    this.glassConfig = config;
    this.glassVBuf?.destroy();
    this.glassIBuf?.destroy();
    this.glassVBuf = null;
    this.glassIBuf = null;
    this.glassIndexCount = 0;

    if (!config) return;

    const cyl = buildGlassBoundingCylinder(config.position, config.scale);
    this.glassVBuf = this.device.createBuffer({
      label: "metal-glass-vb",
      size: cyl.vertices.byteLength,
      usage: GPU_BUFFER_USAGE.VERTEX | GPU_BUFFER_USAGE.COPY_DST,
    });
    this.device.queue.writeBuffer(this.glassVBuf, 0, cyl.vertices);

    this.glassIBuf = this.device.createBuffer({
      label: "metal-glass-ib",
      size: cyl.indices.byteLength,
      usage: GPU_BUFFER_USAGE.INDEX | GPU_BUFFER_USAGE.COPY_DST,
    });
    this.device.queue.writeBuffer(this.glassIBuf, 0, cyl.indices);
    this.glassIndexCount = cyl.indices.length;
    this.lastCausticKey = "";
    this.rebuildGlassBindGroup();
  }

  setMeshes(specs: readonly MetalMeshUploadSpec[]): void {
    if (this.disposed) return;
    for (const m of this.meshes) {
      m.vBuf.destroy();
      m.iBuf.destroy();
      m.matBuf.destroy();
      for (const tex of m.ownedTextures) tex.destroy();
    }
    this.meshes = [];

    const screenView = this.screenTex.createView();
    const whiteView = this.whiteTex.createView();
    const flatBumpView = this.flatBumpTex.createView();
    const blackView = this.blackTex.createView();
    const causticView = this.causticTex.createView();
    this.woodAlbedoView = whiteView;

    for (const spec of specs) {
      const vertCount = Math.floor(spec.positions.length / 3);
      if (vertCount === 0 || spec.indices.length === 0) continue;

      const interleaved = new Float32Array(vertCount * 8);
      for (let i = 0; i < vertCount; i += 1) {
        interleaved[i * 8 + 0] = spec.positions[i * 3 + 0] ?? 0;
        interleaved[i * 8 + 1] = spec.positions[i * 3 + 1] ?? 0;
        interleaved[i * 8 + 2] = spec.positions[i * 3 + 2] ?? 0;
        interleaved[i * 8 + 3] = spec.normals[i * 3 + 0] ?? 0;
        interleaved[i * 8 + 4] = spec.normals[i * 3 + 1] ?? 1;
        interleaved[i * 8 + 5] = spec.normals[i * 3 + 2] ?? 0;
        interleaved[i * 8 + 6] = spec.uvs[i * 2 + 0] ?? 0;
        interleaved[i * 8 + 7] = spec.uvs[i * 2 + 1] ?? 0;
      }

      const vBuf = this.device.createBuffer({
        label: "metal-mesh-vb",
        size: interleaved.byteLength,
        usage: GPU_BUFFER_USAGE.VERTEX | GPU_BUFFER_USAGE.COPY_DST,
      });
      this.device.queue.writeBuffer(vBuf, 0, interleaved);

      const iBuf = this.device.createBuffer({
        label: "metal-mesh-ib",
        size: spec.indices.byteLength,
        usage: GPU_BUFFER_USAGE.INDEX | GPU_BUFFER_USAGE.COPY_DST,
      });
      this.device.queue.writeBuffer(iBuf, 0, spec.indices);

      const ownedTextures: GPUTextureLike[] = [];
      let albedoView: unknown = spec.material.isScreen ? screenView : whiteView;
      let albedoTex: GPUTextureLike | undefined;
      let albedoMips: number | undefined;
      if (!spec.material.isScreen && spec.material.albedoCanvas) {
        const created = this.createMipmappedCanvasTexture("metal-mesh-albedo", spec.material.albedoCanvas);
        albedoTex = created.tex;
        albedoMips = created.mipCount;
        albedoView = created.tex.createView();
        ownedTextures.push(created.tex);
        if (spec.material.isWood) {
          this.woodAlbedoView = albedoView;
        }
      }

      let bumpView: unknown = flatBumpView;
      let bumpTex: GPUTextureLike | undefined;
      let bumpMips: number | undefined;
      if (spec.material.bumpCanvas) {
        const created = this.createMipmappedCanvasTexture("metal-mesh-bump", spec.material.bumpCanvas);
        bumpTex = created.tex;
        bumpMips = created.mipCount;
        bumpView = created.tex.createView();
        ownedTextures.push(created.tex);
      }

      let emissiveView: unknown = blackView;
      let emissiveTex: GPUTextureLike | undefined;
      let emissiveMips: number | undefined;
      if (spec.material.emissiveCanvas) {
        const created = this.createMipmappedCanvasTexture("metal-mesh-emissive", spec.material.emissiveCanvas);
        emissiveTex = created.tex;
        emissiveMips = created.mipCount;
        emissiveView = created.tex.createView();
        ownedTextures.push(created.tex);
      }

      const matBuf = this.device.createBuffer({
        label: "metal-mesh-mat",
        size: 64,
        usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
      });
      const uvRep = spec.material.uvRepeat ?? [1, 1];
      const matData = new Float32Array([
        spec.material.baseColor[0],
        spec.material.baseColor[1],
        spec.material.baseColor[2],
        spec.material.metalness,
        spec.material.emissive[0],
        spec.material.emissive[1],
        spec.material.emissive[2],
        spec.material.roughness,
        spec.material.isScreen ? 1 : 0,
        spec.material.albedoCanvas ? 1 : 0,
        spec.material.bumpCanvas ? 1 : 0,
        spec.material.emissiveCanvas ? 1 : 0,
        spec.material.bumpScale ?? 2.2,
        uvRep[0],
        uvRep[1],
        spec.material.isWood ? 1 : 0,
      ]);
      this.device.queue.writeBuffer(matBuf, 0, matData);

      const bindGroup = this.device.createBindGroup({
        layout: this.meshPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.meshCamUniformBuf } },
          { binding: 1, resource: { buffer: matBuf } },
          { binding: 2, resource: albedoView },
          { binding: 3, resource: bumpView },
          { binding: 4, resource: emissiveView },
          { binding: 5, resource: this.screenSampler },
          { binding: 6, resource: causticView },
          { binding: 7, resource: this.mipSampler },
        ],
      });

      this.meshes.push({
        vBuf,
        iBuf,
        indexCount: spec.indices.length,
        matBuf,
        bindGroup,
        ownedTextures,
        albedoTex,
        albedoMips,
        bumpTex,
        bumpMips,
        emissiveTex,
        emissiveMips,
        tag: spec.material.tag,
      });
    }
    this.rebuildGlassBindGroup();
  }

  uploadScreenCanvas(canvas: HTMLCanvasElement): void {
    if (this.disposed) return;
    this.device.queue.copyExternalImageToTexture(
      { source: canvas, flipY: false },
      { texture: this.screenTex },
      [canvas.width, canvas.height],
    );
  }

  resize(width: number, height: number, force = false): void {
    if (this.disposed) return;
    const w = Math.max(64, Math.round(width));
    const h = Math.max(64, Math.round(height));
    const mustResize = force || this.qualityResizePending;
    if (!mustResize && w === this.width && h === this.height && this.hdrTex && this.depthTex && this.cloudRawTex) return;
    this.qualityResizePending = false;

    this.hdrTex?.destroy();
    this.depthTex?.destroy();
    this.cloudRawTex?.destroy();
    this.cloudHistoryTex0?.destroy();
    this.cloudHistoryTex1?.destroy();

    this.width = w;
    this.height = h;
    this.cloudW = Math.max(128, Math.round(w * this.cloudScale));
    this.cloudH = Math.max(72, Math.round(h * this.cloudScale));
    this.cloudHistoryValid = false;

    this.hdrTex = this.device.createTexture({
      label: "metal-ocean-hdr",
      size: [w, h],
      format: "rgba16float",
      usage:
        GPU_TEXTURE_USAGE.STORAGE_BINDING |
        GPU_TEXTURE_USAGE.TEXTURE_BINDING |
        GPU_TEXTURE_USAGE.RENDER_ATTACHMENT,
    });

    this.depthTex = this.device.createTexture({
      label: "metal-ocean-depth",
      size: [w, h],
      format: "depth24plus",
      usage: GPU_TEXTURE_USAGE.RENDER_ATTACHMENT,
    });

    const cloudUsage = GPU_TEXTURE_USAGE.STORAGE_BINDING | GPU_TEXTURE_USAGE.TEXTURE_BINDING;
    this.cloudRawTex = this.device.createTexture({
      label: "metal-cloud-raw",
      size: [this.cloudW, this.cloudH],
      format: "rgba16float",
      usage: cloudUsage,
    });
    this.cloudHistoryTex0 = this.device.createTexture({
      label: "metal-cloud-hist-0",
      size: [this.cloudW, this.cloudH],
      format: "rgba16float",
      usage: cloudUsage,
    });
    this.cloudHistoryTex1 = this.device.createTexture({
      label: "metal-cloud-hist-1",
      size: [this.cloudW, this.cloudH],
      format: "rgba16float",
      usage: cloudUsage,
    });

    const hdrView = this.hdrTex.createView();
    const cloudRawView = this.cloudRawTex.createView();
    const cloudHist0View = this.cloudHistoryTex0.createView();
    const cloudHist1View = this.cloudHistoryTex1.createView();

    this.cloudTraceBindGroup = this.device.createBindGroup({
      layout: this.cloudTracePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.sceneUniformBuf } },
        { binding: 1, resource: { buffer: this.cloudBrickBuf } },
        { binding: 2, resource: cloudRawView },
      ],
    });

    // index 0: read hist1 -> write hist0; index 1: read hist0 -> write hist1
    this.cloudResolveBindGroups = [
      this.device.createBindGroup({
        layout: this.cloudResolvePipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.cloudTemporalUniformBuf } },
          { binding: 1, resource: cloudRawView },
          { binding: 2, resource: cloudHist1View },
          { binding: 3, resource: this.mipSampler },
          { binding: 4, resource: cloudHist0View },
        ],
      }),
      this.device.createBindGroup({
        layout: this.cloudResolvePipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.cloudTemporalUniformBuf } },
          { binding: 1, resource: cloudRawView },
          { binding: 2, resource: cloudHist0View },
          { binding: 3, resource: this.mipSampler },
          { binding: 4, resource: cloudHist1View },
        ],
      }),
    ];

    this.oceanSceneBindGroups = [
      this.device.createBindGroup({
        layout: this.oceanScenePipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.sceneUniformBuf } },
          { binding: 1, resource: { buffer: this.fftOutBuf } },
          { binding: 2, resource: cloudHist0View },
          { binding: 3, resource: this.mipSampler },
          { binding: 4, resource: hdrView },
        ],
      }),
      this.device.createBindGroup({
        layout: this.oceanScenePipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.sceneUniformBuf } },
          { binding: 1, resource: { buffer: this.fftOutBuf } },
          { binding: 2, resource: cloudHist1View },
          { binding: 3, resource: this.mipSampler },
          { binding: 4, resource: hdrView },
        ],
      }),
    ];

    this.starBindGroups = [
      this.device.createBindGroup({
        layout: this.starPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.starUniformBuf } },
          { binding: 1, resource: { buffer: this.starBuf } },
          { binding: 2, resource: cloudHist0View },
          { binding: 3, resource: this.mipSampler },
        ],
      }),
      this.device.createBindGroup({
        layout: this.starPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.starUniformBuf } },
          { binding: 1, resource: { buffer: this.starBuf } },
          { binding: 2, resource: cloudHist1View },
          { binding: 3, resource: this.mipSampler },
        ],
      }),
    ];

    this.presentBindGroups = [
      this.device.createBindGroup({
        layout: this.presentPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.presentUniformBuf } },
          { binding: 1, resource: hdrView },
          { binding: 2, resource: cloudHist0View },
          { binding: 3, resource: this.mipSampler },
        ],
      }),
      this.device.createBindGroup({
        layout: this.presentPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.presentUniformBuf } },
          { binding: 1, resource: hdrView },
          { binding: 2, resource: cloudHist1View },
          { binding: 3, resource: this.mipSampler },
        ],
      }),
    ];
  }

  render(
    params: LeonidaOceanParams,
    camera: MetalOceanCamera,
    simTimeSec: number,
    opts?: {
      readonly naniteCloudBrickDebug?: boolean;
      readonly curatedSunDir?: readonly [number, number, number];
      readonly curatedMoonDir?: readonly [number, number, number];
      readonly curatedMoonIllumination?: number;
      readonly curatedNightFactor?: number;
      readonly curatedTwilightFactor?: number;
      readonly curatedExposureGain?: number;
      readonly cloudLabPreset?: CloudLabPresetId;
      readonly cloudLabSeed?: number;
      readonly cloudLabSeconds?: number | undefined;
      readonly cloudLabDirect?: readonly [number, number, number];
      readonly cloudLabSky?: readonly [number, number, number];
      readonly cloudLabBounce?: readonly [number, number, number];
      readonly cloudLabRays?: number;
      readonly cloudLabHaze?: number;
      readonly cloudLabHalo?: number;
      readonly twilight?: TwilightFrame | undefined;
      readonly oceanOnly?: boolean;
      readonly resetHistory?: boolean;
      readonly bypassBackpressure?: boolean;
    },
  ): boolean {
    if (this.disposed) return false;
    if (!opts?.bypassBackpressure && this.inFlightFrames >= this.maxInFlightFrames) {
      return false;
    }

    const baseSolar = evaluateSolarState(params);
    const solar = opts?.curatedSunDir
      ? {
          ...baseSolar,
          sunDir: opts.curatedSunDir,
          sunElevationDeg: (Math.asin(Math.max(-1, Math.min(1, opts.curatedSunDir[1]))) * 180) / Math.PI,
          moonDir: opts.curatedMoonDir ?? baseSolar.moonDir,
          moonIllumination: opts.curatedMoonIllumination ?? baseSolar.moonIllumination,
          nightFactor: opts.curatedNightFactor ?? baseSolar.nightFactor,
          twilightFactor: opts.curatedTwilightFactor ?? baseSolar.twilightFactor,
          autoExposureGain: opts.curatedExposureGain ?? baseSolar.autoExposureGain,
        }
      : baseSolar;
    const prof = CLOUD_FORMATION_PROFILES[params.cloudFormation];
    const windRad = (params.windAngleDeg * Math.PI) / 180;
    const windSpeedCloud = (0.045 + params.windSpeedMps * 0.012) * params.cloudWindSpeed;
    const cloudOffX = Math.cos(windRad) * simTimeSec * windSpeedCloud;
    const cloudOffZ = Math.sin(windRad) * simTimeSec * windSpeedCloud;

    // Camera orthonormal basis
    const pos = camera.position;
    const tgt = camera.target;
    let fx = tgt[0] - pos[0];
    let fy = tgt[1] - pos[1];
    let fz = tgt[2] - pos[2];
    const fLen = Math.hypot(fx, fy, fz) || 1;
    fx /= fLen;
    fy /= fLen;
    fz /= fLen;

    let rx = -fz;
    let ry = 0;
    let rz = fx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;

    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;

    const tanHalfFov = Math.tan(((camera.fovDeg * Math.PI) / 180) * 0.5);
    const aspect = this.width / Math.max(1, this.height);

    const L0 = 190;
    const L1 = 44;
    const L2 = 11;

    const fftData = this.fftDataBuf;
    fftData[0] = params.windSpeedMps;
    fftData[1] = windRad;
    fftData[2] = simTimeSec;
    fftData[3] = params.choppiness;
    fftData[4] = L0;
    fftData[5] = L1;
    fftData[6] = L2;
    fftData[7] = params.swell;
    this.device.queue.writeBuffer(this.fftUniformBuf, 0, fftData);

    const sandLin = hexToLinearRgb(params.sandColorHex);
    const bioLin = hexToLinearRgb(params.bioColorHex);
    const m = solar.eqToLocalMat3; // column-major eq->local; transpose rows = local->eq!
    const exposureLin = solar.autoExposureGain * Math.pow(2, params.exposureEv);

    const modeIndex = DISPLAY_MODE_INDEX[params.displayMode] ?? 0;
    this.cloudFrameCounter = (this.cloudFrameCounter + 1) % 64;
    const histKey = `${params.cloudFormation}|${params.timeOfDayHours.toFixed(2)}|${params.cloudCoverage.toFixed(2)}|${params.cloudDensity.toFixed(2)}|${params.cloudHeightScale.toFixed(2)}|${params.rainAmount.toFixed(2)}|${opts?.naniteCloudBrickDebug ? 1 : 0}`;
    if (opts?.resetHistory || histKey !== this.lastCloudHistKey) {
      this.lastCloudHistKey = histKey;
      this.cloudHistoryValid = false;
    }

    const sceneData = this.sceneDataBuf;
    sceneData.set([
      pos[0], pos[1], pos[2], simTimeSec,
      rx, ry, rz, tanHalfFov,
      ux, uy, uz, aspect,
      fx, fy, fz, exposureLin,
      solar.sunDir[0], solar.sunDir[1], solar.sunDir[2], solar.sunElevationDeg,
      solar.moonDir[0], solar.moonDir[1], solar.moonDir[2], solar.moonIllumination,
      solar.nightFactor, params.bioluminescence, Math.max(0.95, solar.biolumMoonContrast), params.rainAmount,
      params.cloudCoverage, params.cloudDensity, Math.max(0.55, prof.baseKm - params.rainAmount * 0.25), prof.topKm * params.cloudHeightScale,
      cloudOffX, cloudOffZ, FORMATION_INDEX[params.cloudFormation], opts?.naniteCloudBrickDebug ? 1 : 0,
      params.windSpeedMps, windRad, params.swell, params.choppiness,
      params.crestBreaking, params.foamIntensity, params.fogDensity, modeIndex,
      sandLin[0], sandLin[1], sandLin[2], params.aerosolTurbidity,
      bioLin[0], bioLin[1], bioLin[2], 1.0,
      this.width, this.height, L0, L1,
      m[0]!, m[1]!, m[2]!, L2,
      m[3]!, m[4]!, m[5]!, solar.twilightFactor,
      m[6]!, m[7]!, m[8]!, params.shelfDepthScale * 18,
      this.cloudFrameCounter, this.cloudW, this.cloudH, params.cloudSilverLining,
    ]);
    if (opts?.twilight) sceneData.set(opts.twilight.uniforms, 72);
    else sceneData[75] = 0;
    this.device.queue.writeBuffer(this.sceneUniformBuf, 0, sceneData);
    this.device.queue.writeBuffer(this.brickCounterBuf, 0, this.brickCounterZero);

    // Rotation-only ViewProj for exact sky-ray temporal reprojection
    const curRotViewProj = buildViewProjMat4([0, 0, 0], [fx, fy, fz], camera.fovDeg, aspect, 0.2, 120);
    const historyBlend = this.cloudHistoryValid ? 0.78 - 0.42 * Math.abs(opts?.twilight?.warp ?? 0) : 0.0;
    const cloudTempData = this.cloudTempDataBuf;
    cloudTempData.set(this.cloudHistoryValid ? this.prevRotViewProj : curRotViewProj, 0);
    cloudTempData.set([rx, ry, rz, tanHalfFov], 16);
    cloudTempData.set([ux, uy, uz, aspect], 20);
    cloudTempData.set([fx, fy, fz, historyBlend], 24);
    cloudTempData.set([this.cloudW, this.cloudH, this.cloudFrameCounter, opts?.twilight ? 0.55 : 0], 28);
    this.device.queue.writeBuffer(this.cloudTemporalUniformBuf, 0, cloudTempData);

    const rainTilt = Math.max(-0.32, Math.min(0.32, Math.cos(windRad) * (0.04 + params.windSpeedMps * 0.015)));
    const rainSpeed = 0.85 + params.rainAmount * 0.55;
    // Project active Sun/Moon direction & horizon line into screen UV for Cloud Lab radial god rays
    const isNightCloud = solar.nightFactor > 0.55;
    const activeLightDir = isNightCloud ? solar.moonDir : solar.sunDir;
    const ldFwd = activeLightDir[0] * fx + activeLightDir[1] * fy + activeLightDir[2] * fz;
    const ldRgt = activeLightDir[0] * rx + activeLightDir[1] * ry + activeLightDir[2] * rz;
    const ldUp = activeLightDir[0] * ux + activeLightDir[1] * uy + activeLightDir[2] * uz;
    const emitterU = ldFwd > 0.01 ? 0.5 + (ldRgt / (ldFwd * tanHalfFov * aspect)) * 0.5 : 0.5;
    const emitterV = ldFwd > 0.01 ? 0.5 - (ldUp / (ldFwd * tanHalfFov)) * 0.5 : 0.25;

    // Project horizontal forward direction to screen V for horizon god-ray feathering
    const hFwdLen = Math.hypot(fx, fz) || 1;
    const hx = fx / hFwdLen;
    const hz = fz / hFwdLen;
    const hDotF = hx * fx + hz * fz;
    const hDotU = hx * ux + hz * uz;
    const horizonUvY = hDotF > 0.01 ? 0.5 - (hDotU / (hDotF * tanHalfFov)) * 0.5 : 0.52;

    // Derive rich Cloud Lab lighting spectra (use caller's curated rig when supplied)
    const warmTw = solar.twilightFactor;
    const cloudDirect: readonly [number, number, number] = opts?.cloudLabDirect
      ? opts.cloudLabDirect
      : isNightCloud
        ? [0.34, 0.56, 0.9]
        : [
            2.9 + warmTw * 2.95,
            2.6 - warmTw * 0.72,
            2.3 - warmTw * 1.68,
          ];
    const cloudSky: readonly [number, number, number] = opts?.cloudLabSky
      ? opts.cloudLabSky
      : isNightCloud
        ? [0.05, 0.095, 0.21]
        : [
            0.32 - warmTw * 0.06,
            0.48 - warmTw * 0.24,
            0.82 - warmTw * 0.34,
          ];
    const cloudBounce: readonly [number, number, number] = opts?.cloudLabBounce
      ? opts.cloudLabBounce
      : isNightCloud
        ? [0.012, 0.022, 0.044]
        : [
            0.12 + warmTw * 0.06,
            0.14 - warmTw * 0.06,
            0.2 - warmTw * 0.11,
          ];
    const cloudRays = opts?.cloudLabRays ?? (isNightCloud ? 0.95 : 1.55);
    const cloudHaze = opts?.cloudLabHaze ?? (isNightCloud ? 0.72 : 1.15);
    const cloudHalo = opts?.cloudLabHalo ?? (isNightCloud ? 0.62 : 1.18);

    const edgeMargin = Math.min(emitterU, emitterV, 1 - emitterU, 1 - emitterV);
    const inFront = ldFwd > 0.05;
    const shaftEnergy = inFront
      ? Math.min(1, Math.max(0, (edgeMargin + 0.28) * 3.2)) * cloudRays * cloudHaze * cloudHalo
      : 0;
    const shaftGain = opts?.twilight ? 0.72 : isNightCloud ? 0.85 : 2.15;
    const shaftR = Math.sqrt(Math.max(0, cloudDirect[0])) * shaftEnergy * shaftGain;
    const shaftG = Math.sqrt(Math.max(0, cloudDirect[1])) * shaftEnergy * shaftGain;
    const shaftB = Math.sqrt(Math.max(0, cloudDirect[2])) * shaftEnergy * shaftGain;

    const presentData = this.presentDataBuf;
    presentData[0] = exposureLin;
    presentData[1] = modeIndex;
    presentData[2] = params.rainAmount;
    presentData[3] = simTimeSec;
    presentData[4] = rainTilt;
    presentData[5] = rainSpeed;
    presentData[6] = solar.nightFactor;
    presentData[7] = solar.twilightFactor;
    presentData[8] = emitterU;
    presentData[9] = emitterV;
    presentData[10] = horizonUvY;
    presentData[11] = aspect;
    presentData[12] = shaftR;
    presentData[13] = shaftG;
    presentData[14] = shaftB;
    presentData[15] = 1.0;
    this.device.queue.writeBuffer(this.presentUniformBuf, 0, presentData);

    // Update real J2000 starfield uniforms (crisp pinpoint stars aligned with Milky Way)
    const dprScale = Math.max(1.0, Math.min(2.0, this.width / 1280));
    const starFluxGain = 1.0 / Math.max(exposureLin, 0.95);
    const starData = this.starDataBuf;
    starData.set(curRotViewProj, 0);
    starData.set([m[0]!, m[1]!, m[2]!, solar.nightFactor], 16);
    starData.set([m[3]!, m[4]!, m[5]!, solar.moonIllumination], 20);
    starData.set([m[6]!, m[7]!, m[8]!, params.rainAmount], 24);
    starData.set([this.width, this.height, simTimeSec, params.fogDensity], 28);
    starData.set([dprScale, starFluxGain, 0, 0], 32);
    this.device.queue.writeBuffer(this.starUniformBuf, 0, starData);

    // Update optional MacBook PBR mesh camera, diurnal physical lighting & glass optical caustics
    const hasGlass = !opts?.oceanOnly && this.glassConfig !== null && this.glassVBuf !== null && this.glassIBuf !== null;
    const showProps = !opts?.oceanOnly && (this.meshes.length > 0 || hasGlass);
    let shouldTraceCaustics = false;
    if (showProps) {
      const vp = buildViewProjMat4(pos, tgt, camera.fovDeg, aspect, 0.2, 120);
      const isNight = solar.nightFactor > 0.55;
      const sunUp = Math.max(0, Math.min(1, (solar.sunElevationDeg + 4) / 18));
      const kbBacklight = Math.max(0, Math.min(1, (4.5 - solar.sunElevationDeg) / 9.0));
      const expInv = 1 / Math.max(exposureLin, 0.18);
      const screenGain = Math.min(4.8, Math.max(0.58, 0.94 * expInv));
      const lightDir = isNight ? solar.moonDir : solar.sunDir;
      const sEl = solar.sunDir[1];
      const bh1 = Math.max(0, Math.min(1, (0.015 - sEl) / 0.07));
      const bh2 = Math.max(0, Math.min(1, (sEl + 0.185) / 0.095));
      const blueHour = bh1 * bh1 * (3 - 2 * bh1) * (bh2 * bh2 * (3 - 2 * bh2));
      const warmMix = solar.twilightFactor * (1 - blueHour * 0.92);
      const rainDim = 1 - params.rainAmount * 0.42;

      const dayKeyR = (1.15 + sunUp * 0.95) * rainDim * expInv;
      const dayKeyG = (0.95 - warmMix * 0.24) * dayKeyR;
      const dayKeyB = (0.89 - warmMix * 0.42) * dayKeyR;
      const bhKeyR = 0.46 * rainDim * expInv;
      const bhKeyG = 0.66 * rainDim * expInv;
      const bhKeyB = 1.16 * rainDim * expInv;

      const sky = opts?.twilight;
      const keyCol: readonly [number, number, number] = sky
        ? [sky.sunshine[0] * 1.65, sky.sunshine[1] * 1.65, sky.sunshine[2] * 1.65]
        : isNight
        ? [
            0.42 * (0.45 + solar.moonIllumination * 0.85),
            0.55 * (0.45 + solar.moonIllumination * 0.85),
            0.88 * (0.45 + solar.moonIllumination * 0.85),
          ]
        : [
            dayKeyR * (1 - blueHour) + bhKeyR * blueHour,
            dayKeyG * (1 - blueHour) + bhKeyG * blueHour,
            dayKeyB * (1 - blueHour) + bhKeyB * blueHour,
          ];
      const dayHemiR = (0.70 + warmMix * 0.22) * (0.50 + sunUp * 0.24) * expInv;
      const dayHemiG = (0.80 - warmMix * 0.14) * (0.50 + sunUp * 0.24) * expInv;
      const dayHemiB = (0.96 - warmMix * 0.26) * (0.50 + sunUp * 0.24) * expInv;
      const hemiSky: readonly [number, number, number] = sky
        ? [sky.ambient[0] * 2.2, sky.ambient[1] * 2.2, sky.ambient[2] * 2.2]
        : isNight
        ? [0.13, 0.21, 0.35]
        : [
            dayHemiR * (1 - blueHour) + 0.22 * expInv * blueHour,
            dayHemiG * (1 - blueHour) + 0.44 * expInv * blueHour,
            dayHemiB * (1 - blueHour) + 0.88 * expInv * blueHour,
          ];
      const hemiGround: readonly [number, number, number] = sky ? sky.bounce : isNight
        ? [0.04, 0.08, 0.14]
        : [0.16 * expInv * 0.55, 0.28 * expInv * 0.55, 0.38 * expInv * 0.55];

      // Compute glass optical caustic geometry & photon basis (clamped gently for pleasing low-sun & zenith caustics!)
      let cLx = lightDir[0];
      let cLy = Math.max(0.26, lightDir[1]);
      let cLz = lightDir[2];
      // Prevent exact vertical zenith (so caustics always cast a recognizable directional prism fan!)
      if (Math.hypot(cLx, cLz) < 0.22) {
        cLx = -0.32;
        cLz = -0.45;
      }
      const cLen = Math.hypot(cLx, cLy, cLz) || 1;
      cLx /= cLen;
      cLy /= cLen;
      cLz /= cLen;

      const sinEl = Math.max(0.24, cLy);
      const lh = Math.max(Math.hypot(cLx, cLz), 1e-4);
      const sdX = -cLx / lh;
      const sdZ = -cLz / lh;
      const tanEl = sinEl / lh;
      const slen = 8.4 / tanEl;
      const domSizeCm = Math.max(28.0, Math.min(62.0, slen * 1.35 + 2.0 * 3.3 + 8.0));
      const domCx = sdX * slen * 0.42;
      const domCz = sdZ * slen * 0.42;

      // Orthonormal photon plane basis (su, sv) perpendicular to caustic light vector cL
      let suX = -cLz;
      let suY = 0;
      let suZ = cLx;
      const suLen = Math.hypot(suX, suY, suZ) || 1;
      suX /= suLen;
      suY /= suLen;
      suZ /= suLen;
      const svX = suY * cLz - suZ * cLy;
      const svY = suZ * cLx - suX * cLz;
      const svZ = suX * cLy - suY * cLx;
      const svh = Math.hypot(svX, svZ);
      const umax = 3.3 + 0.08;
      const vmin = Math.min(-2.75 * svh, 8.4 * svY - 3.3 * svh) - 0.08;
      const vmax = 8.4 * svY + 3.3 * svh + 0.08;

      const cloudTrans = Math.max(0.32, (1 - params.cloudCoverage * 0.34) * (1 - params.rainAmount * 0.65));
      const causticGain = isNight
        ? (0.14 + solar.moonIllumination * 0.34) * cloudTrans
        : (1.18 + sunUp * 0.48) * cloudTrans;
      const causticCol: readonly [number, number, number] = isNight
        ? [0.46, 0.64, 1.0]
        : [
            keyCol[0] * 1.02,
            keyCol[1] * 0.98,
            keyCol[2] * 0.94,
          ];

      const gPos = this.glassConfig?.position ?? [0, 0, 0];
      const gScale = this.glassConfig?.scale ?? 0;

      const meshCam = this.meshCamDataBuf;
      meshCam.set(vp, 0);
      meshCam.set([pos[0], pos[1], pos[2], exposureLin], 16);
      meshCam.set([lightDir[0], Math.max(0.25, lightDir[1]), lightDir[2], solar.nightFactor], 20);
      meshCam.set([keyCol[0], keyCol[1], keyCol[2], kbBacklight], 24);
      meshCam.set([hemiSky[0], hemiSky[1], hemiSky[2], screenGain], 28);
      meshCam.set([hemiGround[0], hemiGround[1], hemiGround[2], 0], 32);
      meshCam.set([gPos[0], gPos[1], gPos[2], gScale], 36);
      meshCam.set([domCx, domCz, domSizeCm, causticGain], 40);
      meshCam.set([causticCol[0], causticCol[1], causticCol[2], sinEl], 44);
      meshCam.set([cLx, cLy, cLz, 0], 48);
      this.device.queue.writeBuffer(this.meshCamUniformBuf, 0, meshCam);

      if (hasGlass) {
        const gustBoost = 0.75 + 0.65 * Math.min(1, params.windSpeedMps / 14);
        const sloshAmp = 0.0038 * gustBoost;
        const tiltX = sloshAmp * (Math.sin(simTimeSec * 1.65) + 0.45 * Math.sin(simTimeSec * 2.9 + 1.1));
        const tiltZ = sloshAmp * (Math.cos(simTimeSec * 1.42 + 0.7) + 0.4 * Math.sin(simTimeSec * 2.55));

        const glassU = this.glassDataBuf;
        glassU.set(vp, 0);
        glassU.set([pos[0], pos[1], pos[2], simTimeSec], 16);
        glassU.set([gPos[0], gPos[1], gPos[2], gScale], 20);
        glassU.set([cLx, cLy, cLz, sinEl], 24);
        glassU.set([causticCol[0], causticCol[1], causticCol[2], causticGain], 28);
        glassU.set([suX, suY, suZ, umax], 32);
        glassU.set([svX, svY, svZ, vmin], 36);
        glassU.set([domCx, domCz, domSizeCm, vmax], 40);
        glassU.set([tiltX, tiltZ, 1.0, solar.nightFactor], 44);
        glassU.set([hemiSky[0], hemiSky[1], hemiSky[2], exposureLin], 48);
        glassU.set([hemiGround[0], hemiGround[1], hemiGround[2], params.rainAmount], 52);
        const table = this.glassConfig?.tableZ ?? [-1.155, 2.395];
        glassU.set([6.1, table[0], table[1], solar.twilightFactor], 56);
        this.device.queue.writeBuffer(this.glassUniformBuf, 0, glassU);

        // Throttle 36k-ray photon caustic updates per active quality tier (or immediately on light/weather change)
        const causticKey = `${cLx.toFixed(3)}|${cLy.toFixed(3)}|${cLz.toFixed(3)}|${params.rainAmount.toFixed(2)}`;
        if (
          causticKey !== this.lastCausticKey ||
          Math.abs(simTimeSec - this.lastCausticTimeSec) >= this.causticIntervalSec
        ) {
          shouldTraceCaustics = true;
          this.lastCausticKey = causticKey;
          this.lastCausticTimeSec = simTimeSec;
        }
      }
    }

    this.submittedFrames += 1;
    const sampleReadbackFrame =
      this.enableReadbacks &&
      (this.submittedFrames === 1 || this.submittedFrames % 30 === 0);

    const enc = this.device.createCommandEncoder({ label: "metal-ocean-frame" });
    const useTs =
      sampleReadbackFrame &&
      this.tsQuerySet !== null &&
      this.tsResolveBuf !== null &&
      this.tsReadBuf !== null &&
      !this.tsPending;

    // Pass 1: 3-Cascade Workgroup Shared-Memory FFT (2 single compute passes!)
    const fftPass = enc.beginComputePass(
      useTs
        ? {
            label: "metal-fft",
            timestampWrites: { querySet: this.tsQuerySet, beginningOfPassWriteIndex: 0 },
          }
        : { label: "metal-fft" },
    );
    fftPass.setPipeline(this.fftHorizPipeline);
    fftPass.setBindGroup(0, this.fftHorizBindGroup);
    fftPass.dispatchWorkgroups(1, 64, 3);
    fftPass.setPipeline(this.fftVertPipeline);
    fftPass.setBindGroup(0, this.fftVertBindGroup);
    fftPass.dispatchWorkgroups(1, 64, 3);
    fftPass.end();

    // Pass 2: Build Nanite 4×4×4 64-Bit Cloud Brickmap (every frame in debug mode; every 16 frames for telemetry)
    if (opts?.naniteCloudBrickDebug || this.cloudFrameCounter === 1 || this.cloudFrameCounter % 16 === 0) {
      const cloudPass = enc.beginComputePass({ label: "metal-nanite-cloud-bricks" });
      cloudPass.setPipeline(this.cloudBrickPipeline);
      cloudPass.setBindGroup(0, this.cloudBrickBindGroup);
      cloudPass.dispatchWorkgroups(CLOUD_MX / 4, CLOUD_MY / 4, CLOUD_MZ / 4);
      cloudPass.end();
    }

    // Pass 2b: Cloud Lab 3D Volumetric Hero Cloud + Multi-Order Scattering + 3D Air Shafts
    const cloudPreset: CloudLabPresetId =
      opts?.cloudLabPreset ??
      (params.cloudFormation === "stratocumulus" ? "stratocumulus" : "cumulus");
    const cloudSeed = opts?.cloudLabSeed ?? 18;
    const cloudExpScale = isNightCloud ? 0.78 : 1.18 / Math.max(0.45, exposureLin);
    this.cloudLab.encodeTrace(
      enc,
      {
        preset: cloudPreset,
        seed: cloudSeed,
        lightDirWorld: activeLightDir,
        directRgb: cloudDirect,
        skyRgb: cloudSky,
        bounceRgb: cloudBounce,
        scattering: 1.08,
        rays: cloudRays,
        haze: cloudHaze,
        halo: cloudHalo,
        twilight: opts?.twilight,
        exposureScale: opts?.twilight ? 1 : cloudExpScale,
        seconds: opts?.cloudLabSeconds ?? simTimeSec * (0.65 + params.windSpeedMps * 0.08),
        camRight: [rx, ry, rz],
        camUp: [ux, uy, uz],
        camForward: [fx, fy, fz],
        tanHalfFov,
        aspect,
        cloudW: this.cloudW,
        cloudH: this.cloudH,
        ignPhase: this.cloudFrameCounter % 64,
      },
      this.cloudRawTex,
    );

    // Pass 2c: 9-Tap Spatial Denoise + Reprojected Temporal Variance-Clamped Accumulation
    const writeIdx: 0 | 1 = this.cloudHistoryWriteIdx === 0 ? 1 : 0;
    const cloudResolvePass = enc.beginComputePass({ label: "metal-cloud-resolve" });
    cloudResolvePass.setPipeline(this.cloudResolvePipeline);
    cloudResolvePass.setBindGroup(0, this.cloudResolveBindGroups[writeIdx]);
    cloudResolvePass.dispatchWorkgroups(Math.ceil(this.cloudW / 8), Math.ceil(this.cloudH / 8));
    cloudResolvePass.end();

    this.cloudHistoryWriteIdx = writeIdx;
    this.cloudHistoryValid = true;
    this.prevRotViewProj.set(curRotViewProj);

    // Pass 3: Sky + Denoised Volumetric Clouds + Smooth 3-Cascade FFT Ocean -> HDR Texture
    const scenePass = enc.beginComputePass(
      useTs
        ? {
            label: "metal-ocean-scene",
            timestampWrites: { querySet: this.tsQuerySet, endOfPassWriteIndex: 1 },
          }
        : { label: "metal-ocean-scene" },
    );
    scenePass.setPipeline(this.oceanScenePipeline);
    scenePass.setBindGroup(0, this.oceanSceneBindGroups[writeIdx]);
    scenePass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
    scenePass.end();

    // Pass 3b: Hardware Additive Real J2000 Starfield Pass (~6,500 multi-scale pinpoint stars)
    if (solar.nightFactor > 0.04) {
      const starPass = enc.beginRenderPass({
        label: "metal-j2000-stars",
        colorAttachments: [
          {
            view: this.hdrTex.createView(),
            loadOp: "load",
            storeOp: "store",
          },
        ],
      });
      starPass.setPipeline(this.starPipeline);
      starPass.setBindGroup(0, this.starBindGroups[writeIdx]);
      starPass.draw(6, this.starCount);
      starPass.end();
    }

    // Pass 4a (Optional): GPU Photon-Splatted Dispersive Water Glass Caustics -> causticTex
    if (hasGlass && shouldTraceCaustics) {
      const causticPass = enc.beginComputePass({ label: "metal-glass-caustics" });
      causticPass.setPipeline(this.causticClearPipeline);
      causticPass.setBindGroup(0, this.causticClearBindGroup);
      causticPass.dispatchWorkgroups(Math.ceil((CAUSTIC_RES * CAUSTIC_RES * 3) / 64));

      causticPass.setPipeline(this.causticPhotonPipeline);
      causticPass.setBindGroup(0, this.causticPhotonBindGroup);
      causticPass.dispatchWorkgroups(Math.ceil(PHOTON_GRID / 8), Math.ceil(PHOTON_GRID / 8));

      causticPass.setPipeline(this.causticResolvePipeline);
      causticPass.setBindGroup(0, this.causticResolveBindGroup);
      causticPass.dispatchWorkgroups(Math.ceil(CAUSTIC_RES / 8), Math.ceil(CAUSTIC_RES / 8));
      causticPass.end();
    }

    // Pass 4 (Optional): Hardware Depth-Tested Apple Metal PBR Mesh Pass (MacBook + Walnut Ledge + Water Glass!)
    if (showProps) {
      const meshPass = enc.beginRenderPass({
        label: "metal-macbook-pbr",
        colorAttachments: [
          {
            view: this.hdrTex.createView(),
            loadOp: "load",
            storeOp: "store",
          },
        ],
        depthStencilAttachment: {
          view: this.depthTex.createView(),
          depthClearValue: 1.0,
          depthLoadOp: "clear",
          depthStoreOp: "store",
        },
      });
      if (this.meshes.length > 0) {
        meshPass.setPipeline(this.meshPipeline);
        for (const m of this.meshes) {
          meshPass.setBindGroup(0, m.bindGroup);
          meshPass.setVertexBuffer(0, m.vBuf);
          meshPass.setIndexBuffer(m.iBuf, "uint32");
          meshPass.drawIndexed(m.indexCount);
        }
      }
      // Pass 4b: Hardware Depth-Tested Analytical Multi-Bounce Optical Water Glass Tumbler!
      if (hasGlass && this.glassVBuf && this.glassIBuf && this.glassBindGroup) {
        meshPass.setPipeline(this.glassPipeline);
        meshPass.setBindGroup(0, this.glassBindGroup);
        meshPass.setVertexBuffer(0, this.glassVBuf);
        meshPass.setIndexBuffer(this.glassIBuf, "uint32");
        meshPass.drawIndexed(this.glassIndexCount);
      }
      meshPass.end();
    }

    // Pass 5: ACES Tone-Mapped Blit onto native Apple Metal bgra8unorm swapchain
    const presentPass = enc.beginRenderPass({
      label: "metal-present",
      colorAttachments: [
        {
          view: this.ctx.getCurrentTexture().createView(),
          clearValue: { r: 0.02, g: 0.03, b: 0.05, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    presentPass.setPipeline(this.presentPipeline);
    presentPass.setBindGroup(0, this.presentBindGroups[writeIdx]);
    presentPass.draw(3);
    presentPass.end();

    const shouldReadBricks =
      (sampleReadbackFrame || Boolean(opts?.naniteCloudBrickDebug)) &&
      !this.brickReadPending &&
      this.brickCounterReadBuf.mapState === "unmapped";
    if (shouldReadBricks) {
      enc.copyBufferToBuffer(this.brickCounterBuf, 0, this.brickCounterReadBuf, 0, 4);
    }
    if (useTs && this.tsResolveBuf && this.tsReadBuf && this.tsReadBuf.mapState === "unmapped") {
      enc.resolveQuerySet?.(this.tsQuerySet, 0, 2, this.tsResolveBuf, 0);
      enc.copyBufferToBuffer(this.tsResolveBuf, 0, this.tsReadBuf, 0, 16);
    }

    const cmdBuf = enc.finish();
    this.device.queue.submit([cmdBuf]);
    this.inFlightFrames += 1;
    if (typeof this.device.queue.onSubmittedWorkDone === "function") {
      void this.device.queue
        .onSubmittedWorkDone()
        .catch(() => {})
        .finally(() => {
          this.inFlightFrames = Math.max(0, this.inFlightFrames - 1);
        });
    } else {
      this.inFlightFrames = Math.max(0, this.inFlightFrames - 1);
    }

    if (shouldReadBricks && this.brickCounterReadBuf.mapState === "unmapped") {
      this.brickReadPending = true;
      void this.brickCounterReadBuf
        .mapAsync(GPU_MAP_MODE_READ)
        .then(() => {
          if (this.disposed) return;
          const copy = new Uint32Array(this.brickCounterReadBuf.getMappedRange().slice(0));
          this.brickCounterReadBuf.unmap();
          this.lastOccupiedCloudBricks = copy[0] ?? 0;
        })
        .catch(() => {})
        .finally(() => {
          this.brickReadPending = false;
        });
    }

    if (useTs && this.tsReadBuf && this.tsReadBuf.mapState === "unmapped") {
      this.tsPending = true;
      const rb = this.tsReadBuf;
      void rb
        .mapAsync(GPU_MAP_MODE_READ)
        .then(() => {
          if (this.disposed) return;
          const arr = new BigUint64Array(rb.getMappedRange().slice(0));
          rb.unmap();
          if (arr.length >= 2 && arr[1]! >= arr[0]!) {
            const deltaNs = Number(arr[1]! - arr[0]!);
            if (deltaNs > 0 && deltaNs < 250_000_000) {
              this.lastGpuUs = Math.round(deltaNs / 1000);
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          this.tsPending = false;
        });
    }
    return true;
  }

  getTelemetry(): MetalOceanTelemetry {
    return {
      backendLabel: this.caps.backendLabel,
      isAppleMetal: this.caps.isAppleMetal,
      hasF16: this.caps.hasF16,
      hasSubgroups: this.caps.hasSubgroups,
      hasTimestampQuery: this.caps.hasTimestampQuery,
      gpuUs: this.lastGpuUs,
      occupiedCloudBricks: this.lastOccupiedCloudBricks,
      totalCloudBricks: TOTAL_CLOUD_BRICKS,
      resolution: `${this.width}×${this.height}`,
    };
  }

  dispose(): void {
    this.disposed = true;
    for (const m of this.meshes) {
      m.vBuf.destroy();
      m.iBuf.destroy();
      m.matBuf.destroy();
      for (const tex of m.ownedTextures) tex.destroy();
    }
    this.meshes = [];
    this.fftUniformBuf.destroy();
    this.fftTmpBuf.destroy();
    this.fftOutBuf.destroy();
    this.sceneUniformBuf.destroy();
    this.cloudTemporalUniformBuf.destroy();
    this.cloudBrickBuf.destroy();
    this.brickCounterBuf.destroy();
    this.brickCounterReadBuf.destroy();
    this.presentUniformBuf.destroy();
    this.meshCamUniformBuf.destroy();
    this.starUniformBuf.destroy();
    this.starBuf.destroy();
    this.glassUniformBuf.destroy();
    this.causticAccumBuf.destroy();
    this.causticTex.destroy();
    this.glassVBuf?.destroy();
    this.glassIBuf?.destroy();
    this.screenTex.destroy();
    this.whiteTex.destroy();
    this.flatBumpTex.destroy();
    this.blackTex.destroy();
    this.hdrTex?.destroy();
    this.depthTex?.destroy();
    this.cloudRawTex?.destroy();
    this.cloudHistoryTex0?.destroy();
    this.cloudHistoryTex1?.destroy();
    this.cloudLab.dispose();
    this.tsResolveBuf?.destroy();
    this.tsReadBuf?.destroy();
    this.device.destroy();
  }
}
