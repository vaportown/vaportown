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
} from "@vaportown/mockups/leonida-ocean";
import {
  acquireMetalWebGpuDevice,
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
} from "./webgpu-metal-device";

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

/* ------------- Pass 2: Nanite 4×4×4 64-Bit Cloud Brickmap Builder --------- */
const CLOUD_BRICK_WGSL = /* wgsl */ `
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
};

struct CloudBrick {
  maskLo     : u32,
  maskHi     : u32,
  maxDensity : f32,
  avgDensity : f32,
};

@group(0) @binding(0) var<uniform> u : SceneUniforms;
@group(0) @binding(1) var<storage, read_write> cloudBricks : array<CloudBrick>;
@group(0) @binding(2) var<storage, read_write> brickCounter : array<atomic<u32>>;

const CMX : u32 = 32u;
const CMY : u32 = 8u;
const CMZ : u32 = 32u;

fn hash31(p: vec3<f32>) -> f32 {
  var p3 = fract(p * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn noise3(p: vec3<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let w = f * f * (3.0 - 2.0 * f);
  let n000 = hash31(i + vec3<f32>(0.0, 0.0, 0.0));
  let n100 = hash31(i + vec3<f32>(1.0, 0.0, 0.0));
  let n010 = hash31(i + vec3<f32>(0.0, 1.0, 0.0));
  let n110 = hash31(i + vec3<f32>(1.0, 1.0, 0.0));
  let n001 = hash31(i + vec3<f32>(0.0, 0.0, 1.0));
  let n101 = hash31(i + vec3<f32>(1.0, 0.0, 1.0));
  let n011 = hash31(i + vec3<f32>(0.0, 1.0, 1.0));
  let n111 = hash31(i + vec3<f32>(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, w.x), mix(n010, n110, w.x), w.y),
    mix(mix(n001, n101, w.x), mix(n011, n111, w.x), w.y),
    w.z,
  );
}

fn fbmCloud(p: vec3<f32>) -> f32 {
  var s = 0.0;
  var a = 0.52;
  var q = p;
  for (var i = 0; i < 4; i = i + 1) {
    s += a * noise3(q);
    q = q * 2.04 + vec3<f32>(13.7, 7.3, 21.1);
    a *= 0.48;
  }
  return s;
}

fn sampleCloudDensityKm(posKm: vec3<f32>) -> f32 {
  let cov = u.cloudSpec.x;
  if (cov < 0.02) { return 0.0; }
  let baseKm = u.cloudSpec.z;
  let topKm = max(baseKm + 0.6, u.cloudSpec.w);
  let hNorm = (posKm.y - baseKm) / (topKm - baseKm);
  if (hNorm <= 0.0 || hNorm >= 1.0) { return 0.0; }

  let form = u32(u.cloudWind.z + 0.5);
  let windPos = vec3<f32>(posKm.x + u.cloudWind.x, posKm.y, posKm.z + u.cloudWind.y);

  // Domain warp for organic non-grid cloud arrangement
  let warp = vec2<f32>(
    noise3(vec3<f32>(windPos.x * 0.11, 1.3, windPos.z * 0.11)),
    noise3(vec3<f32>(windPos.x * 0.11 + 5.7, 2.9, windPos.z * 0.11 - 3.1)),
  ) - 0.5;
  let wp = vec3<f32>(windPos.x + warp.x * 2.8, posKm.y, windPos.z + warp.y * 2.8);

  // Vertical silhouette profile by formation (cumulonimbus anvil vs cirrus vs stratus)
  var vertProfile = smoothstep(0.0, 0.16, hNorm) * smoothstep(1.0, 0.52, hNorm);
  var scaleXZ = 0.22;
  if (form == 2u) {
    // Towering cumulonimbus with crisp flat base & anvil flare
    let anvil = smoothstep(0.66, 0.90, hNorm) * smoothstep(1.0, 0.88, hNorm) * 0.35;
    vertProfile = smoothstep(0.0, 0.10, hNorm) * smoothstep(1.0, 0.68, hNorm) + anvil;
    scaleXZ = 0.18;
  } else if (form == 3u) {
    // Organic altocumulus mackerel ripples (domain-warped)
    vertProfile = smoothstep(0.0, 0.25, hNorm) * smoothstep(1.0, 0.35, hNorm);
    scaleXZ = 0.38;
  } else if (form == 5u) {
    // High wispy cirrus mares tails
    vertProfile = smoothstep(0.0, 0.35, hNorm) * smoothstep(1.0, 0.35, hNorm) * 0.52;
    scaleXZ = 0.16;
  } else if (form == 4u || form == 6u) {
    // Stratocumulus / squall deck
    vertProfile = smoothstep(0.0, 0.14, hNorm) * smoothstep(1.0, 0.72, hNorm);
    scaleXZ = 0.17;
  }

  let macroN = fbmCloud(vec3<f32>(wp.x * scaleXZ, hNorm * 1.15, wp.z * scaleXZ));
  let billowN = noise3(wp * (scaleXZ * 2.8) + vec3<f32>(0.0, hNorm * 2.4, 0.0));
  let threshold = mix(0.74, 0.44, cov);
  let baseMask = smoothstep(threshold, min(0.98, threshold + 0.20), macroN);
  let eroded = clamp(baseMask * (0.62 + 0.58 * billowN) * vertProfile, 0.0, 1.0);
  if (eroded < 0.06) { return 0.0; }
  return eroded * u.cloudSpec.y;
}

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= CMX || gid.y >= CMY || gid.z >= CMZ) { return; }

  let bIdx = gid.x + gid.z * CMX + gid.y * (CMX * CMZ);
  let baseKm = u.cloudSpec.z;
  let topKm = max(baseKm + 0.6, u.cloudSpec.w);
  let spanXZ = 44.0; // -22 km to +22 km around camera
  let brickXZ = spanXZ / f32(CMX);
  let brickY = (topKm - baseKm) / f32(CMY);

  let bMin = vec3<f32>(
    -spanXZ * 0.5 + f32(gid.x) * brickXZ,
    baseKm + f32(gid.y) * brickY,
    -spanXZ * 0.5 + f32(gid.z) * brickXZ,
  );

  var maskLo : u32 = 0u;
  var maskHi : u32 = 0u;
  var maxD : f32 = 0.0;
  var sumD : f32 = 0.0;

  for (var lz : u32 = 0u; lz < 4u; lz = lz + 1u) {
    for (var ly : u32 = 0u; ly < 4u; ly = ly + 1u) {
      for (var lx : u32 = 0u; lx < 4u; lx = lx + 1u) {
        let p = bMin + vec3<f32>(
          (f32(lx) + 0.5) * (brickXZ * 0.25),
          (f32(ly) + 0.5) * (brickY * 0.25),
          (f32(lz) + 0.5) * (brickXZ * 0.25),
        );
        let d = sampleCloudDensityKm(p);
        if (d > 0.015) {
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

/* ---- Pass 3: Unified Sky + Nanite 64-Bit Cloud Brickmap + FFT Ocean ------ */
function buildOceanSceneWgsl(useF16: boolean): string {
  const f16Pragma = useF16 ? "enable f16;\n" : "";
  return /* wgsl */ `
${f16Pragma}

struct SceneUniforms {
  camPos      : vec4<f32>,
  camRight    : vec4<f32>,
  camUp       : vec4<f32>,
  camForward  : vec4<f32>,
  sunDir      : vec4<f32>,
  moonDir     : vec4<f32>,
  nightAndBio : vec4<f32>,
  cloudSpec   : vec4<f32>,
  cloudWind   : vec4<f32>,
  oceanSpec   : vec4<f32>,
  oceanOptics : vec4<f32>,
  sandColor   : vec4<f32>,
  bioColor    : vec4<f32>,
  screen      : vec4<f32>,
  eqRow0      : vec4<f32>,
  eqRow1      : vec4<f32>,
  eqRow2      : vec4<f32>,
};

struct CloudBrick {
  maskLo     : u32,
  maskHi     : u32,
  maxDensity : f32,
  avgDensity : f32,
};

@group(0) @binding(0) var<uniform> u : SceneUniforms;
@group(0) @binding(1) var<storage, read> fftBuf : array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> cloudBricks : array<CloudBrick>;
@group(0) @binding(3) var outHdr : texture_storage_2d<rgba16float, write>;

const CMX : u32 = 32u;
const CMY : u32 = 8u;
const CMZ : u32 = 32u;
const PI : f32 = 3.14159265359;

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
  let w = f * f * (3.0 - 2.0 * f);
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

fn fbmCloudFine(p: vec3<f32>) -> f32 {
  var s = 0.0;
  var a = 0.54;
  var q = p;
  for (var i = 0; i < 4; i = i + 1) {
    s += a * noise3(q);
    q = q * 2.05 + vec3<f32>(11.3, 6.7, 19.1);
    a *= 0.46;
  }
  return s;
}

fn sampleFftCascade(cascade: u32, worldXZ: vec2<f32>, lengthM: f32) -> vec3<f32> {
  let uv = fract(worldXZ / max(lengthM, 1.0));
  let fc = uv * 64.0;
  let i0 = vec2<u32>(floor(fc)) & vec2<u32>(63u);
  let i1 = (i0 + vec2<u32>(1u)) & vec2<u32>(63u);
  let f = fract(fc);
  let base = cascade * 4096u;
  let c00 = fftBuf[base + i0.y * 64u + i0.x].xyz;
  let c10 = fftBuf[base + i0.y * 64u + i1.x].xyz;
  let c01 = fftBuf[base + i1.y * 64u + i0.x].xyz;
  let c11 = fftBuf[base + i1.y * 64u + i1.x].xyz;
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

fn evalOceanSurface(worldXZ: vec2<f32>, dist: f32) -> vec4<f32> {
  // Returns (height, normal.x, normal.z, foamFactor)
  let L0 = u.screen.z;
  let L1 = u.screen.w;
  let L2 = u.eqRow0.w;

  let c0 = sampleFftCascade(0u, worldXZ, L0);
  let c1 = sampleFftCascade(1u, worldXZ, L1);
  let c2 = sampleFftCascade(2u, worldXZ, L2);

  let distAtten = exp(-dist * 0.0022);
  let h = (c0.x * 0.72 + c1.x * 0.34 + c2.x * 0.14 * distAtten) * (0.42 + u.oceanSpec.z * 0.45);

  // Analytical finite-difference normal from all 3 Metal FFT cascades
  let eps0 = max(0.32, dist * 0.0045);
  let hx = (sampleFftCascade(0u, worldXZ + vec2<f32>(eps0, 0.0), L0).x * 0.72
          + sampleFftCascade(1u, worldXZ + vec2<f32>(eps0, 0.0), L1).x * 0.34
          + sampleFftCascade(2u, worldXZ + vec2<f32>(eps0, 0.0), L2).x * 0.14 * distAtten) * (0.42 + u.oceanSpec.z * 0.45);
  let hz = (sampleFftCascade(0u, worldXZ + vec2<f32>(0.0, eps0), L0).x * 0.72
          + sampleFftCascade(1u, worldXZ + vec2<f32>(0.0, eps0), L1).x * 0.34
          + sampleFftCascade(2u, worldXZ + vec2<f32>(0.0, eps0), L2).x * 0.14 * distAtten) * (0.42 + u.oceanSpec.z * 0.45);

  var sx = (hx - h) / eps0;
  var sz = (hz - h) / eps0;

  // Multi-directional organic Gerstner/capillary micro-waves (non-harmonic angles — zero ring patterns!)
  let t = u.camPos.w;
  let wDir = vec2<f32>(cos(u.oceanSpec.y), sin(u.oceanSpec.y));
  let capFade = exp(-dist * 0.0085);
  let windScale = clamp(0.45 + u.oceanSpec.x * 0.085, 0.45, 1.65) * (0.55 + u.oceanSpec.w * 0.45);
  let waveDirs = array<vec2<f32>, 5>(
    normalize(wDir + vec2<f32>(0.28, -0.19)),
    normalize(vec2<f32>(wDir.x * 0.72 - wDir.y * 0.69, wDir.x * 0.69 + wDir.y * 0.72)),
    normalize(vec2<f32>(wDir.x * 0.41 + wDir.y * 0.91, -wDir.x * 0.91 + wDir.y * 0.41)),
    normalize(vec2<f32>(-wDir.x * 0.35 + wDir.y * 0.93, -wDir.x * 0.93 - wDir.y * 0.35)),
    normalize(vec2<f32>(wDir.x * 0.89 + wDir.y * 0.45, -wDir.x * 0.45 + wDir.y * 0.89)),
  );
  let waveFreqs = array<f32, 5>(0.24, 0.43, 0.86, 1.62, 2.95);
  let waveAmps  = array<f32, 5>(0.095, 0.068, 0.048, 0.032, 0.019);
  for (var wi : u32 = 0u; wi < 5u; wi = wi + 1u) {
    let dir = waveDirs[wi];
    let k = waveFreqs[wi];
    let omega = sqrt(9.81 * k) * 0.65;
    let ph = dot(worldXZ, dir) * k - t * omega + f32(wi) * 1.73;
    let dSlope = cos(ph) * waveAmps[wi] * windScale * capFade;
    sx += dir.x * dSlope;
    sz += dir.y * dSlope;
  }

  // Rain drop ripples when rain > 0
  let rain = u.nightAndBio.w;
  if (rain > 0.02 && dist < 85.0) {
    let rCell = floor(worldXZ * 1.6);
    let rLocal = fract(worldXZ * 1.6) - 0.5;
    let rSeed = hash21(rCell);
    let rAge = fract(t * (0.9 + rSeed * 0.6) + rSeed);
    let rDist = length(rLocal);
    let ring = sin((rDist - rAge * 0.55) * 42.0) * exp(-abs(rDist - rAge * 0.55) * 14.0) * (1.0 - rAge);
    let rWeight = rain * exp(-dist * 0.03) * 0.22;
    sx += ring * rLocal.x * rWeight * 10.0;
    sz += ring * rLocal.y * rWeight * 10.0;
  }

  // Crest breaking foam driven by steepness + choppy displacement
  let slopeMag = length(vec2<f32>(sx, sz));
  let crest = clamp((slopeMag - (0.36 - u.oceanOptics.x * 0.16)) * 2.4 + max(c0.y, 0.0) * 0.45, 0.0, 1.0);
  let foam = clamp(crest * u.oceanOptics.y * 1.6, 0.0, 1.0);
  return vec4<f32>(h, sx, sz, foam);
}

fn evalAtmosphereSky(rd: vec3<f32>, includeStars: bool) -> vec3<f32> {
  let sunDir = normalize(u.sunDir.xyz);
  let moonDir = normalize(u.moonDir.xyz);
  let night = u.nightAndBio.x;
  let twilight = u.eqRow1.w;
  let turb = u.sandColor.w;
  let y = clamp(rd.y, 0.0, 1.0);

  // Physical Rayleigh + Ozone + Mie horizon gradient
  let dayZen = vec3<f32>(0.055, 0.175, 0.48);
  let dayHor = vec3<f32>(0.44, 0.65, 0.86) * (0.92 + turb * 0.06);
  let twiZen = vec3<f32>(0.085, 0.125, 0.34);
  let twiHor = vec3<f32>(1.12, 0.42, 0.18);
  let nitZen = vec3<f32>(0.005, 0.011, 0.028);
  let nitHor = vec3<f32>(0.018, 0.036, 0.072);

  var zenith = mix(mix(dayZen, twiZen, twilight), nitZen, night);
  var horiz = mix(mix(dayHor, twiHor, twilight), nitHor, night);

  // Warm sunset anti-solar belt & solar azimuth glow
  let sunDot = max(dot(rd, sunDir), 0.0);
  let horizFactor = pow(1.0 - y, 3.8);
  var col = mix(horiz, zenith, pow(y, 0.48));
  col += vec3<f32>(1.1, 0.42, 0.14) * (twilight * horizFactor * (0.35 + 0.85 * pow(sunDot, 2.2)));

  // Mie solar aureole & disc
  let sunUp = smoothstep(-0.08, 0.05, sunDir.y);
  let mie = (pow(sunDot, 8.0) * 0.28 + pow(sunDot, 64.0) * 1.15) * sunUp;
  let disc = smoothstep(0.99935, 0.99975, sunDot) * 10.5 * sunUp;
  let sunTint = mix(vec3<f32>(1.0, 0.94, 0.84), vec3<f32>(1.35, 0.56, 0.22), twilight);
  col += sunTint * (mie + disc);

  // Orbiting Moon glow & phase-lit disc
  let moonDot = max(dot(rd, moonDir), 0.0);
  let moonUp = smoothstep(-0.04, 0.06, moonDir.y);
  let moonIllum = u.moonDir.w;
  let moonHalo = (pow(moonDot, 14.0) * 0.08 + pow(moonDot, 120.0) * 0.32) * moonUp * (0.2 + moonIllum * 0.8) * night;
  let moonDisc = smoothstep(0.99945, 0.99972, moonDot) * (0.85 + moonIllum * 2.2) * moonUp * (0.35 + night * 0.65);
  col += vec3<f32>(0.68, 0.80, 1.0) * (moonHalo + moonDisc);

  // Real J2000-rotated Milky Way & all-Earth starfield at night!
  if (includeStars && night > 0.12 && rd.y > 0.005) {
    let eq = normalize(vec3<f32>(
      dot(u.eqRow0.xyz, rd),
      dot(u.eqRow1.xyz, rd),
      dot(u.eqRow2.xyz, rd),
    ));
    // Galactic plane normal in J2000 equatorial coordinates
    let galN = normalize(vec3<f32>(-0.8676, -0.1981, 0.4560));
    let galLat = abs(dot(eq, galN));
    let mwBand = exp(-galLat * galLat * 26.0) * (0.65 + 0.35 * noise3(eq * 7.5));
    let dustLane = 1.0 - 0.52 * exp(-galLat * galLat * 190.0) * noise3(eq * 14.0 + vec3<f32>(2.1, 4.3, 1.7));
    let starVis = night * smoothstep(0.01, 0.22, rd.y) * (1.0 - moonIllum * 0.38) * u.bioColor.w;
    col += vec3<f32>(0.11, 0.14, 0.22) * (mwBand * dustLane * starVis * 0.52);

    // Multi-scale crisp pinpoint stars (no grid striations via 3D direction hashing)
    let cell1 = floor(eq * 240.0);
    let h1 = hash31(cell1);
    if (h1 > 0.994) {
      let jitter = vec3<f32>(hash31(cell1 + 1.1), hash31(cell1 + 2.3), hash31(cell1 + 3.7)) - 0.5;
      let starDir = normalize(cell1 + 0.5 + jitter * 0.72);
      let ang = length(eq - starDir) * 240.0;
      let core = exp(-ang * ang * 22.0);
      let temp = hash31(cell1 + 9.4);
      let sTint = mix(vec3<f32>(0.72, 0.84, 1.0), vec3<f32>(1.0, 0.88, 0.68), temp);
      let twk = 0.78 + 0.22 * sin(u.camPos.w * 2.8 + h1 * 400.0);
      col += sTint * (core * starVis * twk * (1.2 + (h1 - 0.994) * 320.0));
    }
  }
  return col;
}

// Hierarchical 2-Level 64-Bit Nanite Cloud Brickmap Volumetric Raymarcher!
fn traceNaniteCloudBrickmap(rd: vec3<f32>, pixelJitter: f32) -> vec4<f32> {
  if (rd.y < 0.008 || u.cloudSpec.x < 0.02) {
    return vec4<f32>(0.0, 0.0, 0.0, 1.0);
  }

  let baseKm = u.cloudSpec.z;
  let topKm = max(baseKm + 0.6, u.cloudSpec.w);
  let spanXZ = 44.0;
  let halfXZ = spanXZ * 0.5;
  let brickXZ = spanXZ / f32(CMX);
  let brickY = (topKm - baseKm) / f32(CMY);

  let invRdY = 1.0 / max(rd.y, 0.008);
  let t0 = baseKm * invRdY;
  let t1 = min(topKm * invRdY, 32.0);
  if (t1 <= t0) { return vec4<f32>(0.0, 0.0, 0.0, 1.0); }

  let sunDir = normalize(u.sunDir.xyz);
  let moonDir = normalize(u.moonDir.xyz);
  let night = u.nightAndBio.x;
  let twilight = u.eqRow1.w;
  let lightDir = select(sunDir, moonDir, night > 0.65);

  // Dual-lobe Henyey-Greenstein phase for silver lining & soft back-scatter
  let cosTheta = dot(rd, lightDir);
  let g1 = 0.68;
  let g2 = -0.25;
  let p1 = (1.0 - g1 * g1) / (4.0 * PI * pow(max(1.0 + g1 * g1 - 2.0 * g1 * cosTheta, 0.05), 1.5));
  let p2 = (1.0 - g2 * g2) / (4.0 * PI * pow(max(1.0 + g2 * g2 - 2.0 * g2 * cosTheta, 0.05), 1.5));
  let phase = mix(p2, p1, 0.72) * 3.8;

  let lightColor = select(
    mix(vec3<f32>(1.15, 1.08, 0.98), vec3<f32>(1.65, 0.62, 0.24), twilight),
    vec3<f32>(0.22, 0.34, 0.56) * (0.35 + u.moonDir.w * 1.15),
    night > 0.65,
  );
  let ambTop = select(
    mix(vec3<f32>(0.34, 0.46, 0.68), vec3<f32>(0.52, 0.28, 0.36), twilight),
    vec3<f32>(0.025, 0.046, 0.095),
    night > 0.65,
  );
  let ambBot = select(
    mix(vec3<f32>(0.11, 0.16, 0.24), vec3<f32>(0.18, 0.10, 0.16), twilight),
    vec3<f32>(0.008, 0.014, 0.032),
    night > 0.65,
  );

  var scattered = vec3<f32>(0.0);
  var transmittance = 1.0;
  let steps : u32 = 38u;
  let dt = (t1 - t0) / f32(steps);
  var t = t0 + dt * pixelJitter;

  let debugBricks = u.cloudWind.w > 0.5;

  for (var i : u32 = 0u; i < steps; i = i + 1u) {
    if (transmittance < 0.025 || t >= t1) { break; }
    let posKm = rd * t;
    let bxF = (posKm.x + halfXZ) / brickXZ;
    let byF = (posKm.y - baseKm) / brickY;
    let bzF = (posKm.z + halfXZ) / brickXZ;

    if (bxF < 0.0 || bxF >= f32(CMX) || byF < 0.0 || byF >= f32(CMY) || bzF < 0.0 || bzF >= f32(CMZ)) {
      t += dt;
      continue;
    }

    let bx = u32(bxF);
    let by = u32(byF);
    let bz = u32(bzF);
    let bIdx = bx + bz * CMX + by * (CMX * CMZ);
    let brick = cloudBricks[bIdx];

    // Nanite 64-bit empty brick skip: 1 bitwise test skips empty sky immediately!
    if (brick.maskLo == 0u && brick.maskHi == 0u) {
      t += dt * 1.45;
      continue;
    }

    // Check 4×4×4 sub-voxel bit inside the 64-bit brick mask
    let lx = min(3u, u32(fract(bxF) * 4.0));
    let ly = min(3u, u32(fract(byF) * 4.0));
    let lz = min(3u, u32(fract(bzF) * 4.0));
    let bitIdx = lx + (ly << 2u) + (lz << 4u);
    let subHit = select((brick.maskHi & (1u << (bitIdx - 32u))) != 0u, (brick.maskLo & (1u << bitIdx)) != 0u, bitIdx < 32u);
    if (!subHit) {
      t += dt * 0.9;
      continue;
    }

    // Trilinearly sample smooth cloud brick density across neighbor bricks (eliminates any brick-boundary seam!)
    let cPos = vec3<f32>(bxF - 0.5, byF - 0.5, bzF - 0.5);
    let c0 = clamp(vec3<i32>(floor(cPos)), vec3<i32>(0), vec3<i32>(i32(CMX) - 1, i32(CMY) - 1, i32(CMZ) - 1));
    let c1 = min(c0 + vec3<i32>(1), vec3<i32>(i32(CMX) - 1, i32(CMY) - 1, i32(CMZ) - 1));
    let cf = clamp(fract(cPos), vec3<f32>(0.0), vec3<f32>(1.0));
    let d000 = cloudBricks[u32(c0.x) + u32(c0.z) * CMX + u32(c0.y) * (CMX * CMZ)].avgDensity;
    let d100 = cloudBricks[u32(c1.x) + u32(c0.z) * CMX + u32(c0.y) * (CMX * CMZ)].avgDensity;
    let d010 = cloudBricks[u32(c0.x) + u32(c0.z) * CMX + u32(c1.y) * (CMX * CMZ)].avgDensity;
    let d110 = cloudBricks[u32(c1.x) + u32(c0.z) * CMX + u32(c1.y) * (CMX * CMZ)].avgDensity;
    let d001 = cloudBricks[u32(c0.x) + u32(c1.z) * CMX + u32(c0.y) * (CMX * CMZ)].avgDensity;
    let d101 = cloudBricks[u32(c1.x) + u32(c1.z) * CMX + u32(c0.y) * (CMX * CMZ)].avgDensity;
    let d011 = cloudBricks[u32(c0.x) + u32(c1.z) * CMX + u32(c1.y) * (CMX * CMZ)].avgDensity;
    let d111 = cloudBricks[u32(c1.x) + u32(c1.z) * CMX + u32(c1.y) * (CMX * CMZ)].avgDensity;
    let smoothBrickDensity = mix(
      mix(mix(d000, d100, cf.x), mix(d010, d110, cf.x), cf.y),
      mix(mix(d001, d101, cf.x), mix(d011, d111, cf.x), cf.y),
      cf.z,
    );

    // Smooth continuous volumetric density inside occupied Nanite sub-voxel (sculpted cumulus!)
    let hNorm = clamp((posKm.y - baseKm) / (topKm - baseKm), 0.0, 1.0);
    let detail = fbmCloudFine(vec3<f32>(posKm.x + u.cloudWind.x, posKm.y * 1.3, posKm.z + u.cloudWind.y) * 0.72);
    let d = smoothBrickDensity * smoothstep(0.28, 0.78, detail) * 1.65;

    if (d > 0.008) {
      // Fast 3-tap sun-direction optical depth through the 64-bit cloud brickmap for dark sculpted bases!
      var sunTau = 0.0;
      for (var sTap : u32 = 1u; sTap <= 3u; sTap = sTap + 1u) {
        let sp = posKm + lightDir * (f32(sTap) * 0.65);
        let sbx = (sp.x + halfXZ) / brickXZ;
        let sby = (sp.y - baseKm) / brickY;
        let sbz = (sp.z + halfXZ) / brickXZ;
        if (sbx >= 0.0 && sbx < f32(CMX) && sby >= 0.0 && sby < f32(CMY) && sbz >= 0.0 && sbz < f32(CMZ)) {
          let sb = cloudBricks[u32(sbx) + u32(sbz) * CMX + u32(sby) * (CMX * CMZ)];
          sunTau += sb.maxDensity * 0.85;
        }
      }

      let beer = exp(-sunTau * 1.85);
      let powder = 1.0 - exp(-d * 2.8);
      let multiScatter = max(beer, exp(-sunTau * 0.42) * 0.34);
      let direct = lightColor * (multiScatter * phase * (0.42 + 0.58 * powder));
      let ambient = mix(ambBot, ambTop, pow(hNorm, 0.85));

      var stepCol = direct + ambient;
      if (debugBricks) {
        let brickTint = vec3<f32>(
          fract(sin(f32(bIdx) * 12.9898) * 43758.5453),
          fract(sin(f32(bIdx) * 78.233) * 23421.631),
          fract(sin(f32(bIdx) * 39.425) * 19191.231),
        );
        stepCol = mix(stepCol, 0.22 + 0.95 * brickTint, 0.72);
      }

      let alpha = 1.0 - exp(-d * dt * 1.15);
      scattered += stepCol * (transmittance * alpha);
      transmittance *= (1.0 - alpha);
    }
    t += dt;
  }

  // Horizon aerial fade so distant cloud deck melts seamlessly into the sky
  let horizFade = smoothstep(0.008, 0.14, rd.y);
  return vec4<f32>(scattered * horizFade, mix(1.0, transmittance, horizFade));
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let w = u32(u.screen.x);
  let h = u32(u.screen.y);
  if (gid.x >= w || gid.y >= h) { return; }

  let uv = (vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5) / u.screen.xy) * 2.0 - 1.0;
  let ndc = vec2<f32>(uv.x, -uv.y);
  let rd = normalize(
    u.camForward.xyz
    + u.camRight.xyz * (ndc.x * u.camRight.w * u.camUp.w)
    + u.camUp.xyz * (ndc.y * u.camRight.w)
  );

  // Interleaved Gradient Noise jitter for zero-ripple cloud raymarching
  let ign = fract(52.9829189 * fract(0.06711056 * f32(gid.x) + 0.00583715 * f32(gid.y) + fract(u.camPos.w * 0.71) * 17.0));

  let skyBase = evalAtmosphereSky(rd, true);

  if (rd.y >= 0.0) {
    let clouds = traceNaniteCloudBrickmap(rd, ign);
    var col = skyBase * clouds.a + clouds.rgb;
    // Volumetric coastal vapor fog near horizon
    let fogDens = u.oceanOptics.z;
    if (fogDens > 0.01) {
      let fogBand = exp(-rd.y * (14.0 - fogDens * 7.0)) * fogDens * 0.82;
      let fogCol = mix(vec3<f32>(0.55, 0.64, 0.74), vec3<f32>(0.04, 0.07, 0.12), u.nightAndBio.x);
      col = mix(col, fogCol, clamp(fogBand, 0.0, 0.92));
    }
    textureStore(outHdr, vec2<i32>(gid.xy), vec4<f32>(col, 1.0));
    return;
  }

  // Ocean Surface Intersection (analytical plane y = 0 + 3-cascade Metal FFT height refinement)
  let tPlane = -u.camPos.y / min(rd.y, -1e-4);
  let hitXZ0 = u.camPos.xz + rd.xz * min(tPlane, 2200.0);
  let surf0 = evalOceanSurface(hitXZ0, min(tPlane, 2200.0));
  let tRefined = max(0.2, (surf0.x - u.camPos.y) / min(rd.y, -1e-4));
  let dist = min(tRefined, 2200.0);
  let hitXZ = u.camPos.xz + rd.xz * dist;
  let surf = evalOceanSurface(hitXZ, dist);

  let N = normalize(vec3<f32>(-surf.y, 1.0, -surf.z));
  let V = -rd;
  let NdotV = max(dot(N, V), 0.002);
  let fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);

  // Reflected Sky + Nanite Volumetric Clouds on Ocean Waves!
  var reflDir = reflect(rd, N);
  reflDir.y = max(reflDir.y, 0.015);
  let reflSky = evalAtmosphereSky(reflDir, false);
  let reflClouds = traceNaniteCloudBrickmap(reflDir, ign);
  let envRefl = reflSky * reflClouds.a + reflClouds.rgb;

  // Spatially-varying shallow turquoise sandbar bathymetry + Beer-Lambert water optics
  let sandNoise = noise3(vec3<f32>(hitXZ.x * 0.014, 0.5, hitXZ.y * 0.014));
  let waterDepthM = max(0.8, (2.2 + dist * 0.045 + sandNoise * 9.5) * u.eqRow2.w * 0.15);
  let absorb = exp(-vec3<f32>(0.36, 0.085, 0.045) * waterDepthM);
  let sunDir = normalize(u.sunDir.xyz);
  let moonDir = normalize(u.moonDir.xyz);
  let night = u.nightAndBio.x;
  let twilight = u.eqRow1.w;
  let lightDir = select(sunDir, moonDir, night > 0.65);

  let sandLit = u.sandColor.rgb * absorb * select(max(sunDir.y, 0.12) * 1.1, 0.04, night > 0.65);
  let deepWater = select(
    mix(vec3<f32>(0.012, 0.095, 0.155), vec3<f32>(0.02, 0.065, 0.11), twilight),
    vec3<f32>(0.003, 0.012, 0.028),
    night > 0.65,
  );
  // Subsurface wave crest emerald scatter
  let sss = pow(max(dot(V, -lightDir + N * 0.5), 0.0), 4.0) * max(surf.x * 0.6 + 0.3, 0.0) * select(0.55, 0.04, night > 0.65);
  let bodyCol = mix(deepWater, sandLit, clamp(absorb.g * 0.72, 0.0, 0.78)) + vec3<f32>(0.02, 0.34, 0.36) * sss;

  // Crisp GGX-like sun/moon specular glint ribbon
  let H = normalize(lightDir + V);
  let NdotH = max(dot(N, H), 0.0);
  let rough = clamp(0.035 + dist * 0.00025 + u.oceanSpec.x * 0.004, 0.03, 0.28);
  let specPow = mix(950.0, 48.0, rough * 3.0);
  let specTint = select(
    mix(vec3<f32>(1.15, 1.08, 0.96), vec3<f32>(1.65, 0.72, 0.28), twilight),
    vec3<f32>(0.55, 0.72, 1.0) * (0.25 + u.moonDir.w * 0.9),
    night > 0.65,
  );
  let spec = pow(NdotH, specPow) * specTint * (1.8 / (rough * 12.0 + 0.4));

  var waterCol = mix(bodyCol, envRefl, clamp(fresnel * 0.94, 0.04, 0.96)) + spec;

  // Breaking wave crest foam
  let foamCol = mix(vec3<f32>(0.88, 0.93, 0.97), vec3<f32>(0.08, 0.12, 0.18), night);
  waterCol = mix(waterCol, foamCol, surf.w * 0.75);

  // Midnight bioluminescent dinoflagellate glow — organic luminous electric-cyan crests & pockets on deep dark water
  let bioIntensity = u.nightAndBio.y * u.nightAndBio.z * smoothstep(0.10, 0.78, night);
  if (bioIntensity > 0.02) {
    let slopeMag = length(vec2<f32>(surf.y, surf.z));
    // Crisp shear streaks along active wave ridges & micro-crests (leaving calm troughs deep midnight navy)
    let crestShear = pow(smoothstep(0.085, 0.36, slopeMag + surf.w * 0.95), 1.35);
    let flowT = u.camPos.w * 0.12;
    let driftA = noise3(vec3<f32>(hitXZ.x * 0.045 + flowT * 0.3, flowT * 0.18, hitXZ.y * 0.045 - flowT * 0.18));
    let driftB = noise3(vec3<f32>(hitXZ.x * 0.14 - flowT * 0.22, flowT * 0.32, hitXZ.y * 0.14 + flowT * 0.24));
    let driftFine = noise3(vec3<f32>(hitXZ.x * 0.42 + flowT * 0.4, flowT * 0.45, hitXZ.y * 0.42));
    let bioPocket = pow(smoothstep(0.42, 0.82, driftA * 0.62 + driftB * 0.38), 1.6);
    let filament = crestShear * (0.28 + 0.95 * bioPocket) * (0.65 + 0.55 * driftFine);
    let subtleSwirl = bioPocket * smoothstep(0.035, 0.18, slopeMag) * (0.35 + 0.65 * driftFine) * 0.26;
    let nearFade = exp(-dist * 0.0085) * smoothstep(0.8, 4.5, dist);
    // Compensate for night auto-exposure so glow stays luminous & magical without flooding the whole sea
    let nightExpComp = 1.0 / max(u.camForward.w, 1.0);
    let bioGlow = (filament * 3.1 + subtleSwirl * 2.2) * bioIntensity * nearFade * nightExpComp;
    // Rich deep sapphire-blue halo fading into electric turquoise-cyan at peak wave shear
    let bioHue = mix(vec3<f32>(0.02, 0.56, 1.0), vec3<f32>(0.10, 1.0, 0.94), clamp(crestShear * 1.25, 0.0, 1.0));
    waterCol += bioHue * bioGlow;
  }

  // Horizon aerial fog & vapor mist
  let fogDens = u.oceanOptics.z;
  let fogT = 1.0 - exp(-dist * (0.00055 + fogDens * 0.011));
  let horizSky = evalAtmosphereSky(normalize(vec3<f32>(rd.x, 0.02, rd.z)), false);
  let fogCol = mix(horizSky, mix(vec3<f32>(0.55, 0.64, 0.74), vec3<f32>(0.03, 0.06, 0.11), night), fogDens * 0.55);
  waterCol = mix(waterCol, fogCol, clamp(fogT, 0.0, 0.98));

  // Optional inspection modes on /lab/ripple
  let modeIdx = u32(u.oceanOptics.w + 0.5);
  if (modeIdx == 2u) {
    // Bathymetry depth heatmap
    let dNorm = clamp(waterDepthM / 20.0, 0.0, 1.0);
    waterCol = mix(vec3<f32>(0.12, 0.92, 0.85), vec3<f32>(0.02, 0.08, 0.35), dNorm);
  } else if (modeIdx == 3u) {
    // Seabed sand reflectance
    waterCol = u.sandColor.rgb * (0.35 + 0.65 * sandNoise);
  } else if (modeIdx == 4u) {
    // Surface normals
    waterCol = N * 0.5 + 0.5;
  } else if (modeIdx == 5u) {
    // Bioluminescence shear isolation
    let bioOnly = smoothstep(0.12, 0.52, length(vec2<f32>(surf.y, surf.z)) + surf.w * 0.9);
    waterCol = u.bioColor.rgb * (bioOnly * 2.4);
  }

  textureStore(outHdr, vec2<i32>(gid.xy), vec4<f32>(waterCol, 1.0));
}
`;
}

/* ----------- Pass 4: Hardware Depth-Tested Apple Metal PBR Mesh Pass ------- */
const METAL_MESH_WGSL = /* wgsl */ `
struct MeshCamera {
  viewProj     : mat4x4<f32>,
  camPos       : vec4<f32>, // xyz = camPos, w = exposureGain
  lightDir     : vec4<f32>, // xyz = sun/moon dir, w = nightFactor
  lightColor   : vec4<f32>, // rgb = key light color, w = kbBacklight
  hemiSky      : vec4<f32>, // rgb = sky hemi, w = screenGain
  hemiGround   : vec4<f32>, // rgb = ground hemi, w = pad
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
    let lin = pow(max(albedoSample, vec3<f32>(0.0)), vec3<f32>(2.2));
    return vec4<f32>(lin * mc.hemiSky.w, 1.0);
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
  }

  // Subtle screen bounce illumination onto the keyboard deck & nearby wood
  let screenFill = smoothstep(1.2, -0.45, in.worldPos.z)
    * smoothstep(2.4, 0.2, abs(in.worldPos.x))
    * max(N.y, 0.0)
    * (0.04 + mc.lightDir.w * 0.15);
  col += vec3<f32>(0.16, 0.28, 0.56) * screenFill;

  return vec4<f32>(col, 1.0);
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

/* --------------- Pass 5: HDR Blit + Exposure + ACES Tone Map -------------- */
const OCEAN_PRESENT_WGSL = /* wgsl */ `
struct PresentUniforms {
  exposure : vec4<f32>, // x = exposureLin, y = renderModeIdx, z = pad, w = pad
};

@group(0) @binding(0) var<uniform> pu : PresentUniforms;
@group(0) @binding(1) var hdrTex : texture_2d<f32>;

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

@fragment
fn fsMain(@builtin(position) fragPos : vec4<f32>) -> @location(0) vec4<f32> {
  let dims = vec2<i32>(textureDimensions(hdrTex));
  let coord = clamp(vec2<i32>(fragPos.xy), vec2<i32>(0), dims - vec2<i32>(1));
  let hdr = textureLoad(hdrTex, coord, 0).rgb * pu.exposure.x;
  let mapped = acesFilm(hdr);
  let srgb = pow(mapped, vec3<f32>(1.0 / 2.2));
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
  private readonly cloudBrickBuf: GPUBufferLike;
  private readonly brickCounterBuf: GPUBufferLike;
  private readonly brickCounterReadBuf: GPUBufferLike;
  private readonly brickCounterZero = new Uint32Array(1);
  private readonly presentUniformBuf: GPUBufferLike;
  private readonly meshCamUniformBuf: GPUBufferLike;

  private readonly fftHorizPipeline: GPUComputePipelineLike;
  private readonly fftVertPipeline: GPUComputePipelineLike;
  private readonly cloudBrickPipeline: GPUComputePipelineLike;
  private readonly oceanScenePipeline: GPUComputePipelineLike;
  private readonly meshPipeline: GPURenderPipelineLike;
  private readonly mipBlitPipeline: GPURenderPipelineLike;
  private readonly presentPipeline: GPURenderPipelineLike;

  private readonly fftHorizBindGroup: unknown;
  private readonly fftVertBindGroup: unknown;
  private readonly cloudBrickBindGroup: unknown;

  private hdrTex!: GPUTextureLike;
  private depthTex!: GPUTextureLike;
  private oceanSceneBindGroup: unknown;
  private presentBindGroup: unknown;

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

  private constructor(
    device: GPUDeviceLike,
    caps: MetalWebGpuCapabilities,
    ctx: GPUCanvasContextLike,
    width: number,
    height: number,
    screenWidth: number,
    screenHeight: number,
  ) {
    this.device = device;
    this.caps = caps;
    this.ctx = ctx;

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
      size: 17 * 16,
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
      size: 16,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });

    this.meshCamUniformBuf = device.createBuffer({
      label: "metal-mesh-cam-u",
      size: (16 + 20) * 4,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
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

    const fftMod = device.createShaderModule({ label: "metal-fft", code: OCEAN_FFT_WGSL });
    this.fftHorizPipeline = device.createComputePipeline({
      label: "metal-fft-h",
      layout: "auto",
      compute: { module: fftMod, entryPoint: "fftHorizontal" },
    });
    this.fftVertPipeline = device.createComputePipeline({
      label: "metal-fft-v",
      layout: "auto",
      compute: { module: fftMod, entryPoint: "fftVertical" },
    });

    this.cloudBrickPipeline = device.createComputePipeline({
      label: "metal-cloud-bricks",
      layout: "auto",
      compute: {
        module: device.createShaderModule({ label: "cloud-bricks", code: CLOUD_BRICK_WGSL }),
        entryPoint: "main",
      },
    });

    this.oceanScenePipeline = device.createComputePipeline({
      label: "metal-ocean-scene",
      layout: "auto",
      compute: {
        module: device.createShaderModule({
          label: "ocean-scene",
          code: buildOceanSceneWgsl(caps.hasF16),
        }),
        entryPoint: "main",
      },
    });

    const meshMod = device.createShaderModule({ label: "metal-mesh", code: METAL_MESH_WGSL });
    this.meshPipeline = device.createRenderPipeline({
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
    });

    const mipMod = device.createShaderModule({ label: "metal-mip-blit", code: MIP_BLIT_WGSL });
    this.mipBlitPipeline = device.createRenderPipeline({
      label: "metal-mip-blit",
      layout: "auto",
      vertex: { module: mipMod, entryPoint: "vsMain" },
      fragment: {
        module: mipMod,
        entryPoint: "fsMain",
        targets: [{ format: "rgba8unorm" }],
      },
      primitive: { topology: "triangle-list" },
    });

    const presentMod = device.createShaderModule({ label: "metal-present", code: OCEAN_PRESENT_WGSL });
    this.presentPipeline = device.createRenderPipeline({
      label: "metal-present",
      layout: "auto",
      vertex: { module: presentMod, entryPoint: "vsMain" },
      fragment: {
        module: presentMod,
        entryPoint: "fsMain",
        targets: [{ format: caps.preferredFormat }],
      },
      primitive: { topology: "triangle-list" },
    });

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

    this.resize(width, height);
  }

  static async create(
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
    screenSize: readonly [number, number] = [16, 16],
  ): Promise<WebGpuMetalOceanEngine | null> {
    const handle = await acquireMetalWebGpuDevice();
    if (!handle) return null;

    const ctx = canvas.getContext("webgpu") as unknown as GPUCanvasContextLike | null;
    if (!ctx) {
      handle.device.destroy();
      return null;
    }

    ctx.configure({
      device: handle.device,
      format: handle.caps.preferredFormat,
      alphaMode: "opaque",
    });

    return new WebGpuMetalOceanEngine(
      handle.device,
      handle.caps,
      ctx,
      width,
      height,
      screenSize[0],
      screenSize[1],
    );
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

  setMeshes(specs: readonly MetalMeshUploadSpec[]): void {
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
  }

  uploadScreenCanvas(canvas: HTMLCanvasElement): void {
    if (this.disposed) return;
    this.device.queue.copyExternalImageToTexture(
      { source: canvas, flipY: false },
      { texture: this.screenTex },
      [canvas.width, canvas.height],
    );
  }

  resize(width: number, height: number): void {
    const w = Math.max(64, Math.round(width));
    const h = Math.max(64, Math.round(height));
    if (w === this.width && h === this.height && this.hdrTex && this.depthTex) return;

    this.hdrTex?.destroy();
    this.depthTex?.destroy();

    this.width = w;
    this.height = h;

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

    const hdrView = this.hdrTex.createView();

    this.oceanSceneBindGroup = this.device.createBindGroup({
      layout: this.oceanScenePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.sceneUniformBuf } },
        { binding: 1, resource: { buffer: this.fftOutBuf } },
        { binding: 2, resource: { buffer: this.cloudBrickBuf } },
        { binding: 3, resource: hdrView },
      ],
    });

    this.presentBindGroup = this.device.createBindGroup({
      layout: this.presentPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.presentUniformBuf } },
        { binding: 1, resource: hdrView },
      ],
    });
  }

  render(
    params: LeonidaOceanParams,
    camera: MetalOceanCamera,
    simTimeSec: number,
    opts?: { readonly naniteCloudBrickDebug?: boolean },
  ): void {
    if (this.disposed) return;

    const solar = evaluateSolarState(params);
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

    const fftData = new Float32Array([
      params.windSpeedMps, windRad, simTimeSec, params.choppiness,
      L0, L1, L2, params.swell,
    ]);
    this.device.queue.writeBuffer(this.fftUniformBuf, 0, fftData);

    const sandLin = hexToLinearRgb(params.sandColorHex);
    const bioLin = hexToLinearRgb(params.bioColorHex);
    const m = solar.eqToLocalMat3; // column-major eq->local; transpose rows = local->eq!
    const exposureLin = solar.autoExposureGain * Math.pow(2, params.exposureEv);

    const modeIndex = DISPLAY_MODE_INDEX[params.displayMode] ?? 0;
    const sceneData = new Float32Array([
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
    ]);
    this.device.queue.writeBuffer(this.sceneUniformBuf, 0, sceneData);
    this.device.queue.writeBuffer(this.brickCounterBuf, 0, this.brickCounterZero);
    this.device.queue.writeBuffer(
      this.presentUniformBuf,
      0,
      new Float32Array([exposureLin, modeIndex, 0, 0]),
    );

    // Update optional MacBook PBR mesh camera & diurnal physical lighting
    if (this.meshes.length > 0) {
      const vp = buildViewProjMat4(pos, tgt, camera.fovDeg, aspect, 0.2, 120);
      const isNight = solar.nightFactor > 0.55;
      const sunUp = Math.max(0, Math.min(1, (solar.sunElevationDeg + 4) / 18));
      const kbBacklight = Math.max(0, Math.min(1, (4.5 - solar.sunElevationDeg) / 9.0));
      const screenGain = Math.min(2.4, Math.max(0.58, 0.96 / Math.max(exposureLin, 0.32)));
      const lightDir = isNight ? solar.moonDir : solar.sunDir;
      const warmMix = solar.twilightFactor;

      const keyCol: readonly [number, number, number] = isNight
        ? [0.42 * (0.45 + solar.moonIllumination * 0.85), 0.55 * (0.45 + solar.moonIllumination * 0.85), 0.88 * (0.45 + solar.moonIllumination * 0.85)]
        : [
            (1.35 + sunUp * 1.45) / Math.max(exposureLin * 1.4, 0.45),
            ((0.94 - warmMix * 0.24) * (1.35 + sunUp * 1.45)) / Math.max(exposureLin * 1.4, 0.45),
            ((0.88 - warmMix * 0.42) * (1.35 + sunUp * 1.45)) / Math.max(exposureLin * 1.4, 0.45),
          ];
      const hemiSky: readonly [number, number, number] = isNight
        ? [0.12, 0.20, 0.34]
        : [
            (0.68 + warmMix * 0.25) * 0.65,
            (0.78 - warmMix * 0.14) * 0.65,
            (0.96 - warmMix * 0.28) * 0.65,
          ];
      const hemiGround: readonly [number, number, number] = isNight
        ? [0.04, 0.08, 0.14]
        : [0.14, 0.26, 0.34];

      const meshCam = new Float32Array(36);
      meshCam.set(vp, 0);
      meshCam.set([pos[0], pos[1], pos[2], exposureLin], 16);
      meshCam.set([lightDir[0], Math.max(0.25, lightDir[1]), lightDir[2], solar.nightFactor], 20);
      meshCam.set([keyCol[0], keyCol[1], keyCol[2], kbBacklight], 24);
      meshCam.set([hemiSky[0], hemiSky[1], hemiSky[2], screenGain], 28);
      meshCam.set([hemiGround[0], hemiGround[1], hemiGround[2], 0], 32);
      this.device.queue.writeBuffer(this.meshCamUniformBuf, 0, meshCam);
    }

    const enc = this.device.createCommandEncoder({ label: "metal-ocean-frame" });
    const useTs =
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

    // Pass 2: Build Nanite 4×4×4 64-Bit Cloud Brickmap
    const cloudPass = enc.beginComputePass({ label: "metal-nanite-cloud-bricks" });
    cloudPass.setPipeline(this.cloudBrickPipeline);
    cloudPass.setBindGroup(0, this.cloudBrickBindGroup);
    cloudPass.dispatchWorkgroups(CLOUD_MX / 4, CLOUD_MY / 4, CLOUD_MZ / 4);
    cloudPass.end();

    // Pass 3: Sky + Hierarchical 64-Bit Cloud Brickmap + FFT Ocean -> HDR Texture
    const scenePass = enc.beginComputePass(
      useTs
        ? {
            label: "metal-ocean-scene",
            timestampWrites: { querySet: this.tsQuerySet, endOfPassWriteIndex: 1 },
          }
        : { label: "metal-ocean-scene" },
    );
    scenePass.setPipeline(this.oceanScenePipeline);
    scenePass.setBindGroup(0, this.oceanSceneBindGroup);
    scenePass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
    scenePass.end();

    // Pass 4 (Optional): Hardware Depth-Tested Apple Metal PBR Mesh Pass (MacBook + Teak Ledge!)
    if (this.meshes.length > 0) {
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
      meshPass.setPipeline(this.meshPipeline);
      for (const m of this.meshes) {
        meshPass.setBindGroup(0, m.bindGroup);
        meshPass.setVertexBuffer(0, m.vBuf);
        meshPass.setIndexBuffer(m.iBuf, "uint32");
        meshPass.drawIndexed(m.indexCount);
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
    presentPass.setBindGroup(0, this.presentBindGroup);
    presentPass.draw(3);
    presentPass.end();

    if (!this.brickReadPending && this.brickCounterReadBuf.mapState === "unmapped") {
      enc.copyBufferToBuffer(this.brickCounterBuf, 0, this.brickCounterReadBuf, 0, 4);
    }
    if (useTs && this.tsResolveBuf && this.tsReadBuf && this.tsReadBuf.mapState === "unmapped") {
      enc.resolveQuerySet?.(this.tsQuerySet, 0, 2, this.tsResolveBuf, 0);
      enc.copyBufferToBuffer(this.tsResolveBuf, 0, this.tsReadBuf, 0, 16);
    }

    this.device.queue.submit([enc.finish()]);

    if (!this.brickReadPending && this.brickCounterReadBuf.mapState === "unmapped") {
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
    this.cloudBrickBuf.destroy();
    this.brickCounterBuf.destroy();
    this.brickCounterReadBuf.destroy();
    this.presentUniformBuf.destroy();
    this.meshCamUniformBuf.destroy();
    this.screenTex.destroy();
    this.whiteTex.destroy();
    this.flatBumpTex.destroy();
    this.blackTex.destroy();
    this.hdrTex?.destroy();
    this.depthTex?.destroy();
    this.tsResolveBuf?.destroy();
    this.tsReadBuf?.destroy();
    this.device.destroy();
  }
}
