// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Raw WebGPU (Apple Metal-native) Nanite-Inspired 4×4×4 64-Bit Sparse Voxel
 * Brickmap & Compute Visibility Buffer Engine.
 *
 * Pipeline (compiled directly to Apple Metal Shading Language via Dawn/WebKit):
 *   1. GPU Procedural Voxelizer (@compute 4×4×4) -> 32×16×32 macro grid of 4×4×4
 *      64-bit occupancy bitmask bricks (1,048,576 addressable micro-voxels in 256 KB).
 *   2. GPU-Driven Nanite Culler & SSE LOD Classifier (@compute 64) -> frustum culls
 *      every occupied brick and promotes/demotes between Fine (1×1×1 micro-voxels)
 *      and Coarse (4×4×4 Nanite proxy) using exact projected screen-space pixel error.
 *   3. 2-Level Hierarchical 64-Bit DDA Tracer (@compute 8×8) -> skips empty bricks in
 *      1 bitwise check (`maskLo == 0u && maskHi == 0u`) and writes an 8-byte/pixel
 *      Compute Visibility Buffer (brickId, voxelIdx, faceNormal, lodTier, depth, steps).
 *   4. Decoupled Physical Shading Pass (@compute 8×8, optional f16 Metal path) ->
 *      resolves the Visibility Buffer once per visible pixel with 64-bit brickmap
 *      shadow rays, neighbor bitmask voxel AO, atmospheric sky, bioluminescent spray,
 *      and 6 Nanite inspection modes.
 *   5. Fullscreen Blit Render Pass -> ACES Filmic tone map onto native bgra8unorm swapchain.
 */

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

export type NaniteSceneId = "coastal-island" | "breaking-wave" | "vapor-citadel";

export type NaniteDebugView =
  | "lit"
  | "lod"
  | "visbuffer"
  | "dda-steps"
  | "clusters"
  | "bitmask-wire";

export interface NaniteVoxelParams {
  readonly timeOfDayHours: number;
  readonly sseThresholdPx: number;
  readonly pitchDeg: number;
  readonly aoEnabled: boolean;
  readonly animateWaves: boolean;
  readonly zoomDist: number;
  readonly sceneId: NaniteSceneId;
  readonly yawDeg: number;
  readonly shadowsEnabled: boolean;
  readonly debugView: NaniteDebugView;
}

export interface NaniteTelemetry {
  readonly fps: number;
  readonly backendLabel: string;
  readonly hasSubgroups: boolean;
  readonly coarseBricks: number;
  readonly fineBricks: number;
  readonly isAppleMetal: boolean;
  readonly culledBricks: number;
  readonly resolution: string;
  readonly gpuTotalUs: number | null;
  readonly hasTimestampQuery: boolean;
  readonly totalVoxels: number;
  readonly occupiedBricks: number;
  readonly hasF16: boolean;
  readonly visibleBricks: number;
}

export const DEFAULT_NANITE_PARAMS: NaniteVoxelParams = {
  sceneId: "coastal-island",
  debugView: "lit",
  timeOfDayHours: 18.35,
  sseThresholdPx: 6.2,
  animateWaves: true,
  shadowsEnabled: true,
  aoEnabled: true,
  yawDeg: 36,
  pitchDeg: 22,
  zoomDist: 96,
};

const MACRO_X = 32;
const MACRO_Y = 16;
const MACRO_Z = 32;
const TOTAL_BRICKS = MACRO_X * MACRO_Y * MACRO_Z; // 16,384 bricks -> 1,048,576 micro-voxels!

const SCENE_INDEX: Record<NaniteSceneId, number> = {
  "coastal-island": 0,
  "breaking-wave": 1,
  "vapor-citadel": 2,
};

const DEBUG_INDEX: Record<NaniteDebugView, number> = {
  lit: 0,
  clusters: 1,
  lod: 2,
  "dda-steps": 3,
  visbuffer: 4,
  "bitmask-wire": 5,
};

const COMMON_STRUCTS_WGSL = /* wgsl */ `
const MACRO_X : u32 = 32u;
const MACRO_Y : u32 = 16u;
const MACRO_Z : u32 = 32u;
const TOTAL_BRICKS : u32 = 16384u;

struct Uniforms {
  camPos     : vec4<f32>, // xyz = camera pos in voxel space, w = timeSec
  camRight   : vec4<f32>, // xyz = basis right, w = tanHalfFov
  camUp      : vec4<f32>, // xyz = basis up, w = aspect
  camForward : vec4<f32>, // xyz = basis forward, w = sseThresholdPx
  sunDir     : vec4<f32>, // xyz = sun dir, w = timeOfDayHours
  screen     : vec4<f32>, // xy = width/height, z = sceneIdx, w = debugViewIdx
  flags      : vec4<f32>, // x = shadows, y = ao, z = animateWaves, w = nightFactor
};

struct Brick {
  maskLo    : u32,
  maskHi    : u32,
  matPacked : u32, // bits 0..7 = matId, 8..15 = tint, 16..23 = emissive, 24..31 = heightByte
  lodFlags  : u32, // bit 0 = visible, bit 1 = coarseProxy, bit 2 = animated
};

struct Stats {
  occupiedBricks : atomic<u32>,
  visibleBricks  : atomic<u32>,
  fineBricks     : atomic<u32>,
  coarseBricks   : atomic<u32>,
  culledBricks   : atomic<u32>,
  totalVoxels    : atomic<u32>,
  pad0           : u32,
  pad1           : u32,
};

struct VisPixel {
  packedId   : u32, // bits 0..13 = brickIdx (16384), 14..19 = voxelIdx (64), 20..22 = face (0..5), 23 = coarse, 24 = hit
  depthSteps : u32, // bits 0..23 = depth16.8 fixed point, 24..31 = ddaSteps (0..255)
};

fn brickIndex(bx: u32, by: u32, bz: u32) -> u32 {
  return bx + bz * MACRO_X + by * (MACRO_X * MACRO_Z);
}

fn brickHasVoxel(b: Brick, lx: u32, ly: u32, lz: u32) -> bool {
  let idx = lx + (ly << 2u) + (lz << 4u);
  if (idx < 32u) {
    return (b.maskLo & (1u << idx)) != 0u;
  }
  return (b.maskHi & (1u << (idx - 32u))) != 0u;
}
`;

/* --------------------- Pass 1: GPU Procedural Voxelizer ------------------- */
const VOXEL_BUILD_WGSL = /* wgsl */ `
${COMMON_STRUCTS_WGSL}

@group(0) @binding(0) var<uniform> u : Uniforms;
@group(0) @binding(1) var<storage, read_write> bricks : array<Brick>;

fn hash21(p: vec2<f32>) -> f32 {
  let p3 = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031);
  let p3b = p3 + dot(p3, p3.yzx + 33.33);
  return fract((p3b.x + p3b.y) * p3b.z);
}

fn noise2(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u2 = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2<f32>(1.0, 0.0));
  let c = hash21(i + vec2<f32>(0.0, 1.0));
  let d = hash21(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, u2.x), mix(c, d, u2.x), u2.y);
}

fn fbm2(p: vec2<f32>) -> f32 {
  var v = 0.0;
  var a = 0.5;
  var q = p;
  for (var i = 0; i < 4; i = i + 1) {
    v += a * noise2(q);
    q = q * 2.03 + vec2<f32>(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

// Returns material ID:
// 0 = empty, 1 = basalt rock, 2 = warm sand/limestone, 3 = coastal pine canopy,
// 4 = pine trunk/wood, 5 = ocean water, 6 = breaking foam/spray, 7 = white plaster/stone,
// 8 = terracotta roof, 9 = glowing beacon/lantern
fn sampleVoxelMaterial(vx: f32, vy: f32, vz: f32, sceneIdx: u32, t: f32) -> u32 {
  let cx = vx - 64.0;
  let cz = vz - 64.0;
  let rad = length(vec2<f32>(cx, cz));

  if (sceneIdx == 1u) {
    // Scene 1: Massive Curling Ocean Barrel Wave + Micro-Voxel Spray & Bioluminescence
    let waveCenterZ = cz + sin(cx * 0.055 + t * 1.1) * 7.5;
    let baseSea = 10.0 + sin(vx * 0.14 + t * 1.6) * 1.6 + cos(vz * 0.11 - t * 1.2) * 1.3;
    if (vy <= baseSea) {
      let foamTop = vy > baseSea - 1.2 && fbm2(vec2<f32>(vx * 0.16, vz * 0.16 - t * 0.6)) > 0.63;
      return select(5u, 6u, foamTop);
    }
    // Curling tube profile around waveCenterZ in [-22..24]
    let curl = exp(-pow((waveCenterZ - 2.0) * 0.068, 2.0)) * 28.0;
    let lipOffset = smoothstep(14.0, 38.0, vy) * 16.0;
    let zBack = -14.0 + lipOffset - curl * 0.42;
    let zFront = 10.0 + lipOffset * 1.18;
    // Hollow barrel cavity
    let tubeCenter = vec2<f32>(19.5, 4.5);
    let tubeDist = length((vec2<f32>(vy, waveCenterZ) - tubeCenter) * vec2<f32>(1.05, 0.85));
    let inCrest = vy < (10.0 + curl + sin(cx * 0.12 + t * 2.2) * 2.5)
      && waveCenterZ > zBack && waveCenterZ < zFront && tubeDist > 7.6;
    if (inCrest) {
      let nSpray = fbm2(vec2<f32>(vx * 0.22 + t * 0.8, vy * 0.24 - t * 0.5));
      if (vy > 28.0 || (waveCenterZ > zFront - 3.2 && nSpray > 0.46)) {
        return 6u;
      }
      return 5u;
    }
    // Airborne micro-voxel spray droplets blown off the breaking lip
    if (vy > 14.0 && vy < 44.0 && waveCenterZ > 8.0 && waveCenterZ < 34.0) {
      let sprayField = fbm2(vec2<f32>(vx * 0.28 - t * 1.4, vz * 0.26 + vy * 0.18));
      let droplet = hash21(vec2<f32>(vx + floor(t * 6.0), vz * 1.7 + vy * 3.1));
      if (sprayField > 0.66 && droplet > 0.72) {
        return 6u;
      }
    }
    return 0u;
  }

  if (sceneIdx == 2u) {
    // Scene 2: Vapor Coastal Citadel — stepped limestone monolith, lantern plaza, hanging pines
    let seaY = 6.5 + sin(vx * 0.13 + t * 1.3) * 0.9 + cos(vz * 0.11 - t * 0.9) * 0.8;
    if (rad < 44.0) {
      let stepRad = max(abs(cx), abs(cz));
      var platH = 0.0;
      if (stepRad < 34.0) { platH = 12.0; }
      if (stepRad < 24.0) { platH = 22.0; }
      if (stepRad < 14.0) { platH = 34.0; }
      if (stepRad < 7.0)  { platH = 48.0; }
      let rough = (fbm2(vec2<f32>(vx * 0.12, vz * 0.12)) - 0.5) * 2.4;
      if (vy <= platH + select(0.0, rough, vy < 10.0)) {
        // Recessed glowing architectural light slits
        if (vy > 13.0 && (u32(vy) % 6u == 2u) && (abs(abs(cx) - stepRad) < 1.2 || abs(abs(cz) - stepRad) < 1.2)) {
          if ((u32(vx + vz) % 4u) < 2u) { return 9u; }
        }
        if (vy > platH - 1.5 && stepRad < 7.0) { return 9u; }
        if (vy < 10.0) { return 1u; }
        return 7u;
      }
      // Hanging pine trees on terrace corners
      let gx = abs(cx) - 18.0;
      let gz = abs(cz) - 18.0;
      let cornerD = length(vec2<f32>(gx, gz));
      if (cornerD < 6.0 && vy > 22.0 && vy < 35.0) {
        let crownR = (35.0 - vy) * 0.45;
        let foliageNoise = hash21(vec2<f32>(vx * 1.3 + vy * 2.1, vz * 1.7));
        if (cornerD < crownR && foliageNoise > 0.25) {
          return 3u;
        }
        if (cornerD < 1.2 && vy < 27.0) { return 4u; }
      }
    }
    if (vy <= seaY) {
      return select(5u, 6u, rad > 32.0 && rad < 37.0 && vy > seaY - 1.1);
    }
    return 0u;
  }

  // Scene 0 (Default): Coastal Basalt Cliff Island + Nanite Pine Forest + Beacon Lighthouse + Waves
  let nTerrain = fbm2(vec2<f32>(vx * 0.045, vz * 0.045));
  let nDetail = fbm2(vec2<f32>(vx * 0.14 + 9.2, vz * 0.14 - 4.1));
  let islandMask = smoothstep(52.0, 14.0, rad + (nTerrain - 0.5) * 22.0);
  let cliffHeight = islandMask * (26.0 + nTerrain * 16.0 + nDetail * 6.0);

  // Carved sea cove on front-right quadrant
  let coveDist = length(vec2<f32>(cx - 18.0, cz - 18.0));
  let coveCarve = smoothstep(22.0, 6.0, coveDist) * 18.0;
  let terrainH = max(0.0, cliffHeight - coveCarve);

  let seaLevel = 7.5 + sin(vx * 0.15 + t * 1.5) * 0.85 + cos(vz * 0.13 - t * 1.1) * 0.75;

  // Beacon Lighthouse perched on peak near (-8, -6)
  let lhDist = length(vec2<f32>(cx + 8.0, cz + 6.0));
  let lhBase = 26.0;
  if (lhDist < 5.2 && vy >= lhBase && vy <= lhBase + 22.0) {
    let taper = 4.6 - (vy - lhBase) * 0.09;
    if (lhDist <= taper) {
      if (vy >= lhBase + 16.5 && vy <= lhBase + 19.5) { return 9u; } // Glowing Fresnel lantern
      if (vy > lhBase + 19.5) { return 8u; } // Terracotta cupola
      if ((u32(vy) % 5u) == 0u) { return 8u; } // Red coastal stripes
      return 7u;
    }
  }

  // Small harbor cottages near the cove
  let cot1 = max(abs(cx - 10.0), abs(cz + 8.0));
  if (cot1 < 4.5 && vy >= 12.0 && vy <= 21.0) {
    if (vy > 18.0) {
      if (cot1 < (21.5 - vy) * 1.45) { return 8u; }
    } else {
      let win = (vy > 14.5 && vy < 16.5) && (abs(cx - 10.0) < 1.2 || abs(cz + 8.0) < 1.2);
      return select(7u, 9u, win);
    }
  }

  // Terrain voxels
  if (vy <= terrainH && terrainH > 1.0) {
    if (vy < seaLevel + 2.4 && rad > 18.0) { return 2u; } // Warm sand beach
    if (vy > terrainH - 2.2 && terrainH > 12.0 && nDetail > 0.35) { return 3u; } // Mossy cliff top
    return 1u; // Sculpted coastal basalt rock
  }

  // Dense Nanite Foliage: procedural coastal pine clusters across the hillside
  if (terrainH > 11.0 && vy > terrainH && vy < terrainH + 13.0 && lhDist > 7.5 && cot1 > 6.5) {
    let cell = floor(vec2<f32>(vx, vz) / 7.0);
    let jitter = vec2<f32>(hash21(cell), hash21(cell + vec2<f32>(19.3, 7.1))) * 3.8 + 1.6;
    let treeCenter = cell * 7.0 + jitter;
    let treeRad = length(vec2<f32>(vx, vz) - treeCenter);
    let treeSeed = hash21(cell + vec2<f32>(41.0, 13.0));
    if (treeSeed > 0.36) {
      let treeH = 6.0 + treeSeed * 6.5;
      let relY = vy - terrainH;
      if (relY < treeH) {
        if (relY < 2.2 && treeRad < 0.9) { return 4u; }
        let coneR = (1.0 - relY / treeH) * 3.4 + 0.5;
        let needleBreakup = hash21(vec2<f32>(vx * 1.7 + vy * 2.9, vz * 2.3));
        if (relY >= 1.6 && treeRad < coneR && needleBreakup > 0.24) {
          return 3u;
        }
      }
    }
  }

  // Animated ocean + breaking shoreline foam spray
  if (vy <= seaLevel) {
    let shoreProx = abs(terrainH - seaLevel);
    let foamWave = sin(rad * 0.7 - t * 2.4 + nDetail * 4.0);
    if (vy > seaLevel - 1.15 && ((shoreProx < 2.6 && foamWave > -0.1) || nDetail > 0.74)) {
      return 6u;
    }
    return 5u;
  }

  return 0u;
}

@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  if (gid.x >= MACRO_X || gid.y >= MACRO_Y || gid.z >= MACRO_Z) {
    return;
  }

  let bIdx = brickIndex(gid.x, gid.y, gid.z);
  let sceneIdx = u32(u.screen.z + 0.5);
  let t = select(0.0, u.camPos.w, u.flags.z > 0.5);

  let baseX = gid.x * 4u;
  let baseY = gid.y * 4u;
  let baseZ = gid.z * 4u;

  var maskLo : u32 = 0u;
  var maskHi : u32 = 0u;
  var dominantMat : u32 = 0u;
  var hasEmissive : u32 = 0u;
  var hasWater : u32 = 0u;
  var occCount : u32 = 0u;

  for (var lz : u32 = 0u; lz < 4u; lz = lz + 1u) {
    for (var ly : u32 = 0u; ly < 4u; ly = ly + 1u) {
      for (var lx : u32 = 0u; lx < 4u; lx = lx + 1u) {
        let mat = sampleVoxelMaterial(
          f32(baseX + lx) + 0.5,
          f32(baseY + ly) + 0.5,
          f32(baseZ + lz) + 0.5,
          sceneIdx,
          t,
        );
        if (mat != 0u) {
          let bitIdx = lx + (ly << 2u) + (lz << 4u);
          if (bitIdx < 32u) {
            maskLo = maskLo | (1u << bitIdx);
          } else {
            maskHi = maskHi | (1u << (bitIdx - 32u));
          }
          occCount = occCount + 1u;
          if (mat == 9u) {
            hasEmissive = 1u;
            dominantMat = 9u;
          } else if (dominantMat != 9u) {
            if (mat == 6u || dominantMat == 0u || mat == 3u || mat == 7u || mat == 8u) {
              dominantMat = mat;
            }
          }
          if (mat == 5u || mat == 6u) {
            hasWater = 1u;
          }
        }
      }
    }
  }

  let tintSeed = u32(hash21(vec2<f32>(f32(gid.x * 7u + gid.y), f32(gid.z * 11u + gid.y))) * 255.0) & 255u;
  let heightByte = min(255u, (baseY * 4u) & 255u);
  let matPacked = (dominantMat & 255u) | (tintSeed << 8u) | (hasEmissive << 16u) | (heightByte << 24u);
  let animFlag = select(0u, 4u, hasWater != 0u);

  bricks[bIdx] = Brick(maskLo, maskHi, matPacked, animFlag);
}
`;

/* --------------- Pass 2: GPU-Driven Nanite Culling & SSE LOD -------------- */
const NANITE_CULL_WGSL = /* wgsl */ `
${COMMON_STRUCTS_WGSL}

@group(0) @binding(0) var<uniform> u : Uniforms;
@group(0) @binding(1) var<storage, read_write> bricks : array<Brick>;
@group(0) @binding(2) var<storage, read_write> stats : Stats;

@compute @workgroup_size(64, 1, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let bIdx = gid.x;
  if (bIdx >= TOTAL_BRICKS) {
    return;
  }

  var b = bricks[bIdx];
  if (b.maskLo == 0u && b.maskHi == 0u) {
    b.lodFlags = b.lodFlags & 4u;
    bricks[bIdx] = b;
    return;
  }

  let voxelCount = countOneBits(b.maskLo) + countOneBits(b.maskHi);
  atomicAdd(&stats.occupiedBricks, 1u);
  atomicAdd(&stats.totalVoxels, voxelCount);

  let bx = bIdx % MACRO_X;
  let rem = bIdx / MACRO_X;
  let bz = rem % MACRO_Z;
  let by = rem / MACRO_Z;

  let center = vec3<f32>(f32(bx) * 4.0 + 2.0, f32(by) * 4.0 + 2.0, f32(bz) * 4.0 + 2.0);
  let toBrick = center - u.camPos.xyz;
  let zCam = dot(toBrick, u.camForward.xyz);
  let xCam = dot(toBrick, u.camRight.xyz);
  let yCam = dot(toBrick, u.camUp.xyz);

  // Conservative bounding sphere radius for a 4x4x4 voxel brick = sqrt(12) ~ 3.464
  let radius = 3.8;
  let tanHalfFov = u.camRight.w;
  let aspect = u.camUp.w;

  let behind = (zCam + radius) < 0.2;
  let halfH = max(zCam, 0.2) * tanHalfFov + radius * 1.45;
  let halfW = halfH * aspect + radius * 0.4;
  let outside = behind || abs(xCam) > halfW || abs(yCam) > halfH;

  if (outside) {
    b.lodFlags = b.lodFlags & 4u;
    bricks[bIdx] = b;
    atomicAdd(&stats.culledBricks, 1u);
    return;
  }

  atomicAdd(&stats.visibleBricks, 1u);

  // Exact Nanite Screen-Space Error (SSE): projected pixel size of 1 fine micro-voxel
  let focalPx = (u.screen.y * 0.5) / max(tanHalfFov, 0.001);
  let depth = max(length(toBrick) - radius, 1.0);
  let microVoxelPx = focalPx / depth;
  let useCoarse = microVoxelPx < u.camForward.w;

  var flags = (b.lodFlags & 4u) | 1u;
  if (useCoarse) {
    flags = flags | 2u;
    atomicAdd(&stats.coarseBricks, 1u);
  } else {
    atomicAdd(&stats.fineBricks, 1u);
  }
  b.lodFlags = flags;
  bricks[bIdx] = b;
}
`;

/* -------- Pass 3: 2-Level Hierarchical 64-Bit DDA -> Visibility Buffer ---- */
const VIS_TRACE_WGSL = /* wgsl */ `
${COMMON_STRUCTS_WGSL}

@group(0) @binding(0) var<uniform> u : Uniforms;
@group(0) @binding(1) var<storage, read> bricks : array<Brick>;
@group(0) @binding(2) var<storage, read_write> visBuf : array<VisPixel>;

fn intersectBox(ro: vec3<f32>, invRd: vec3<f32>, bmin: vec3<f32>, bmax: vec3<f32>) -> vec2<f32> {
  let t0 = (bmin - ro) * invRd;
  let t1 = (bmax - ro) * invRd;
  let tsmall = min(t0, t1);
  let tbig = max(t0, t1);
  let tNear = max(max(tsmall.x, tsmall.y), tsmall.z);
  let tFar = min(min(tbig.x, tbig.y), tbig.z);
  return vec2<f32>(tNear, tFar);
}

fn encodeFace(stepDir: i32, axis: u32) -> u32 {
  // 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
  return axis * 2u + select(0u, 1u, stepDir > 0);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let width = u32(u.screen.x);
  let height = u32(u.screen.y);
  if (gid.x >= width || gid.y >= height) {
    return;
  }

  let pxIdx = gid.y * width + gid.x;
  let uv = (vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5) / u.screen.xy) * 2.0 - 1.0;
  let ndc = vec2<f32>(uv.x, -uv.y);

  let rd = normalize(
    u.camForward.xyz
    + u.camRight.xyz * (ndc.x * u.camRight.w * u.camUp.w)
    + u.camUp.xyz * (ndc.y * u.camRight.w)
  );
  let safeRd = select(rd, vec3<f32>(1e-6), abs(rd) < vec3<f32>(1e-6));
  let invRd = 1.0 / safeRd;

  let worldMax = vec3<f32>(f32(MACRO_X * 4u), f32(MACRO_Y * 4u), f32(MACRO_Z * 4u));
  let hitBounds = intersectBox(u.camPos.xyz, invRd, vec3<f32>(0.0), worldMax);
  if (hitBounds.y < max(hitBounds.x, 0.0)) {
    visBuf[pxIdx] = VisPixel(0u, 0u);
    return;
  }

  let tStart = max(hitBounds.x, 0.0) + 0.001;
  let posStart = clamp(u.camPos.xyz + rd * tStart, vec3<f32>(0.001), worldMax - vec3<f32>(0.001));

  // Level-1 Macro Grid DDA (32×16×32 bricks, step size = 4.0 voxels)
  let macroPos = posStart * 0.25;
  var cell = vec3<i32>(floor(macroPos));
  let stepSign = vec3<i32>(select(-1, 1, rd.x >= 0.0), select(-1, 1, rd.y >= 0.0), select(-1, 1, rd.z >= 0.0));
  let tDeltaMacro = abs(4.0 * invRd);

  let nextMacroBound = (vec3<f32>(cell) + vec3<f32>(select(0.0, 1.0, rd.x >= 0.0), select(0.0, 1.0, rd.y >= 0.0), select(0.0, 1.0, rd.z >= 0.0))) * 4.0;
  var tMaxMacro = (nextMacroBound - posStart) * invRd;

  var hitPacked : u32 = 0u;
  var hitDepth : f32 = 0.0;
  var steps : u32 = 0u;
  var lastAxis : u32 = 1u;
  var tMacroCur : f32 = 0.0;

  // Determine initial entry face on world box
  let entryT = (vec3<f32>(0.0) - u.camPos.xyz) * invRd;
  let entryT2 = (worldMax - u.camPos.xyz) * invRd;
  let entryMin = min(entryT, entryT2);
  if (entryMin.x > entryMin.y && entryMin.x > entryMin.z) { lastAxis = 0u; }
  else if (entryMin.y > entryMin.z) { lastAxis = 1u; }
  else { lastAxis = 2u; }

  for (var mStep : u32 = 0u; mStep < 96u; mStep = mStep + 1u) {
    if (cell.x < 0 || cell.x >= i32(MACRO_X) || cell.y < 0 || cell.y >= i32(MACRO_Y) || cell.z < 0 || cell.z >= i32(MACRO_Z)) {
      break;
    }
    steps = steps + 1u;

    let bIdx = brickIndex(u32(cell.x), u32(cell.y), u32(cell.z));
    let brick = bricks[bIdx];

    if (brick.maskLo != 0u || brick.maskHi != 0u) {
      let isCoarse = (brick.lodFlags & 2u) != 0u;

      if (isCoarse) {
        // Nanite Coarse Voxel Proxy: immediate hit on 4×4×4 brick without fine sub-DDA!
        let stepAxis = select(select(stepSign.z, stepSign.y, lastAxis == 1u), stepSign.x, lastAxis == 0u);
        let face = encodeFace(stepAxis, lastAxis);
        hitPacked = (bIdx & 16383u) | (0u << 14u) | ((face & 7u) << 20u) | (1u << 23u) | (1u << 24u);
        hitDepth = tStart + tMacroCur;
        break;
      }

      // Level-2 Fine 4×4×4 64-Bit Bitmask DDA!
      let bMin = vec3<f32>(f32(cell.x) * 4.0, f32(cell.y) * 4.0, f32(cell.z) * 4.0);
      let bHit = intersectBox(u.camPos.xyz, invRd, bMin, bMin + vec3<f32>(4.0));
      let tFineStart = max(bHit.x, tStart) + 0.0005;
      let localStart = clamp(u.camPos.xyz + rd * tFineStart - bMin, vec3<f32>(0.0005), vec3<f32>(3.9995));

      var fCell = vec3<i32>(floor(localStart));
      let tDeltaFine = abs(invRd);
      let nextFine = vec3<f32>(fCell) + vec3<f32>(select(0.0, 1.0, rd.x >= 0.0), select(0.0, 1.0, rd.y >= 0.0), select(0.0, 1.0, rd.z >= 0.0));
      var tMaxFine = (nextFine - localStart) * invRd;
      var fAxis = lastAxis;
      var tFineCur = 0.0;

      var fineHit = false;
      for (var fStep : u32 = 0u; fStep < 13u; fStep = fStep + 1u) {
        if (fCell.x < 0 || fCell.x >= 4 || fCell.y < 0 || fCell.y >= 4 || fCell.z < 0 || fCell.z >= 4) {
          break;
        }
        steps = steps + 1u;
        let lx = u32(fCell.x);
        let ly = u32(fCell.y);
        let lz = u32(fCell.z);
        if (brickHasVoxel(brick, lx, ly, lz)) {
          let vIdx = lx + (ly << 2u) + (lz << 4u);
          let stepAxis = select(select(stepSign.z, stepSign.y, fAxis == 1u), stepSign.x, fAxis == 0u);
          let face = encodeFace(stepAxis, fAxis);
          hitPacked = (bIdx & 16383u) | ((vIdx & 63u) << 14u) | ((face & 7u) << 20u) | (1u << 24u);
          hitDepth = tFineStart + tFineCur;
          fineHit = true;
          break;
        }

        if (tMaxFine.x < tMaxFine.y && tMaxFine.x < tMaxFine.z) {
          tFineCur = tMaxFine.x;
          tMaxFine.x += tDeltaFine.x;
          fCell.x += stepSign.x;
          fAxis = 0u;
        } else if (tMaxFine.y < tMaxFine.z) {
          tFineCur = tMaxFine.y;
          tMaxFine.y += tDeltaFine.y;
          fCell.y += stepSign.y;
          fAxis = 1u;
        } else {
          tFineCur = tMaxFine.z;
          tMaxFine.z += tDeltaFine.z;
          fCell.z += stepSign.z;
          fAxis = 2u;
        }
      }

      if (fineHit) {
        break;
      }
    }

    // Advance macro DDA
    if (tMaxMacro.x < tMaxMacro.y && tMaxMacro.x < tMaxMacro.z) {
      tMacroCur = tMaxMacro.x;
      tMaxMacro.x += tDeltaMacro.x;
      cell.x += stepSign.x;
      lastAxis = 0u;
    } else if (tMaxMacro.y < tMaxMacro.z) {
      tMacroCur = tMaxMacro.y;
      tMaxMacro.y += tDeltaMacro.y;
      cell.y += stepSign.y;
      lastAxis = 1u;
    } else {
      tMacroCur = tMaxMacro.z;
      tMaxMacro.z += tDeltaMacro.z;
      cell.z += stepSign.z;
      lastAxis = 2u;
    }
  }

  let depthFixed = min(16777215u, u32(max(hitDepth, 0.0) * 256.0));
  let stepClamped = min(255u, steps);
  visBuf[pxIdx] = VisPixel(hitPacked, depthFixed | (stepClamped << 24u));
}
`;

/* ------------ Pass 4: Decoupled Visibility Buffer Shading Pass ------------ */
function buildVisShadeWgsl(useF16: boolean): string {
  const f16Enable = useF16 ? "enable f16;\n" : "";
  const halfVec3 = useF16 ? "vec3<f16>" : "vec3<f32>";
  return /* wgsl */ `
${f16Enable}
${COMMON_STRUCTS_WGSL}

@group(0) @binding(0) var<uniform> u : Uniforms;
@group(0) @binding(1) var<storage, read> bricks : array<Brick>;
@group(0) @binding(2) var<storage, read> visBuf : array<VisPixel>;
@group(0) @binding(3) var outTex : texture_storage_2d<rgba16float, write>;

fn decodeNormal(face: u32) -> vec3<f32> {
  switch (face) {
    case 0u: { return vec3<f32>(1.0, 0.0, 0.0); }
    case 1u: { return vec3<f32>(-1.0, 0.0, 0.0); }
    case 2u: { return vec3<f32>(0.0, 1.0, 0.0); }
    case 3u: { return vec3<f32>(0.0, -1.0, 0.0); }
    case 4u: { return vec3<f32>(0.0, 0.0, 1.0); }
    default: { return vec3<f32>(0.0, 0.0, -1.0); }
  }
}

fn isVoxelSolidWorld(p: vec3<i32>) -> bool {
  if (p.x < 0 || p.x >= i32(MACRO_X * 4u) || p.y < 0 || p.y >= i32(MACRO_Y * 4u) || p.z < 0 || p.z >= i32(MACRO_Z * 4u)) {
    return false;
  }
  let bx = u32(p.x) >> 2u;
  let by = u32(p.y) >> 2u;
  let bz = u32(p.z) >> 2u;
  let b = bricks[brickIndex(bx, by, bz)];
  if (b.maskLo == 0u && b.maskHi == 0u) {
    return false;
  }
  return brickHasVoxel(b, u32(p.x) & 3u, u32(p.y) & 3u, u32(p.z) & 3u);
}

fn traceShadow64(ro: vec3<f32>, rd: vec3<f32>) -> f32 {
  var t = 1.2;
  for (var i = 0; i < 34; i = i + 1) {
    let p = ro + rd * t;
    if (p.x < 0.0 || p.x >= 128.0 || p.y < 0.0 || p.y >= 64.0 || p.z < 0.0 || p.z >= 128.0) {
      return 1.0;
    }
    let bx = u32(p.x) >> 2u;
    let by = u32(p.y) >> 2u;
    let bz = u32(p.z) >> 2u;
    let b = bricks[brickIndex(bx, by, bz)];
    if (b.maskLo == 0u && b.maskHi == 0u) {
      // Empty 4×4×4 brick skip!
      t += 3.2;
      continue;
    }
    if (brickHasVoxel(b, u32(p.x) & 3u, u32(p.y) & 3u, u32(p.z) & 3u)) {
      return 0.16;
    }
    t += 0.9;
  }
  return 1.0;
}

fn evalSky(rd: vec3<f32>) -> vec3<f32> {
  let sunDir = normalize(u.sunDir.xyz);
  let night = u.flags.w;
  let y = clamp(rd.y, 0.0, 1.0);
  let sunElev = sunDir.y;
  let golden = exp(-pow((sunElev - 0.09) * 5.2, 2.0));

  let dayZenith = vec3<f32>(0.09, 0.25, 0.58);
  let dayHoriz  = vec3<f32>(0.55, 0.72, 0.90);
  let goldZenith = vec3<f32>(0.11, 0.16, 0.36);
  let goldHoriz  = vec3<f32>(1.15, 0.50, 0.24);
  let nightZenith = vec3<f32>(0.008, 0.015, 0.036);
  let nightHoriz  = vec3<f32>(0.024, 0.044, 0.088);

  var zenith = mix(dayZenith, goldZenith, golden);
  var horiz  = mix(dayHoriz, goldHoriz, golden);
  zenith = mix(zenith, nightZenith, night);
  horiz  = mix(horiz, nightHoriz, night);

  var col = mix(horiz, zenith, pow(y, 0.52));

  // Mie solar/lunar scatter halo + disc
  let cosTheta = max(dot(rd, sunDir), 0.0);
  let sunGlow = pow(cosTheta, 10.0) * mix(0.45, 0.08, night) + pow(cosTheta, 96.0) * mix(1.4, 0.35, night);
  let sunDisc = smoothstep(0.9992, 0.9997, cosTheta) * mix(6.0, 1.4, night);
  let glowTint = mix(mix(vec3<f32>(1.0, 0.95, 0.85), vec3<f32>(1.3, 0.55, 0.22), golden), vec3<f32>(0.55, 0.72, 1.0), night);
  col += glowTint * (sunGlow + sunDisc);

  // Subtle starfield at night
  if (night > 0.25 && rd.y > 0.02) {
    let sc = floor(rd * 260.0);
    let h = fract(sin(dot(sc, vec3<f32>(12.9898, 78.233, 37.719))) * 43758.5453);
    if (h > 0.9965) {
      let twinkle = 0.65 + 0.35 * sin(u.camPos.w * 2.5 + h * 900.0);
      col += vec3<f32>(0.85, 0.92, 1.0) * (night * twinkle * smoothstep(0.02, 0.25, rd.y) * 1.4);
    }
  }
  return col;
}

fn materialAlbedo(matId: u32, tint: f32) -> vec3<f32> {
  let v = 0.86 + tint * 0.28;
  switch (matId) {
    case 1u: { return vec3<f32>(0.16, 0.18, 0.21) * v; }      // Coastal basalt cliff
    case 2u: { return vec3<f32>(0.76, 0.67, 0.52) * v; }      // Warm sand beach
    case 3u: { return vec3<f32>(0.09, 0.28, 0.16) * v; }      // Coastal pine canopy
    case 4u: { return vec3<f32>(0.28, 0.18, 0.11) * v; }      // Pine bark
    case 5u: { return vec3<f32>(0.03, 0.24, 0.34) * v; }      // Turquoise ocean water
    case 6u: { return vec3<f32>(0.82, 0.92, 0.97) * v; }      // Breaking foam / spray
    case 7u: { return vec3<f32>(0.86, 0.83, 0.77) * v; }      // Coastal white stone
    case 8u: { return vec3<f32>(0.68, 0.25, 0.17) * v; }      // Terracotta roof
    case 9u: { return vec3<f32>(1.0, 0.86, 0.56); }           // Lighthouse / lantern glow
    default: { return vec3<f32>(0.42, 0.45, 0.50); }
  }
}

fn clusterColor(id: u32) -> vec3<f32> {
  let r = fract(sin(f32(id) * 12.9898) * 43758.5453);
  let g = fract(sin(f32(id) * 78.233 + 1.7) * 23421.631);
  let b = fract(sin(f32(id) * 39.425 + 4.3) * 19191.231);
  return 0.22 + 0.72 * vec3<f32>(r, g, b);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid : vec3<u32>) {
  let width = u32(u.screen.x);
  let height = u32(u.screen.y);
  if (gid.x >= width || gid.y >= height) {
    return;
  }

  let pxIdx = gid.y * width + gid.x;
  let uv = (vec2<f32>(f32(gid.x) + 0.5, f32(gid.y) + 0.5) / u.screen.xy) * 2.0 - 1.0;
  let ndc = vec2<f32>(uv.x, -uv.y);
  let rd = normalize(
    u.camForward.xyz
    + u.camRight.xyz * (ndc.x * u.camRight.w * u.camUp.w)
    + u.camUp.xyz * (ndc.y * u.camRight.w)
  );

  let vis = visBuf[pxIdx];
  let hit = (vis.packedId & (1u << 24u)) != 0u;
  let debugIdx = u32(u.screen.w + 0.5);
  let ddaSteps = f32((vis.depthSteps >> 24u) & 255u);

  if (debugIdx == 3u) {
    // DDA traversal / overdraw heatmap
    let t = clamp(ddaSteps / 68.0, 0.0, 1.0);
    let heat = mix(vec3<f32>(0.04, 0.10, 0.24), mix(vec3<f32>(0.10, 0.82, 0.55), vec3<f32>(1.15, 0.25, 0.12), smoothstep(0.35, 1.0, t)), t);
    textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(heat, 1.0));
    return;
  }

  let sky = evalSky(rd);
  if (!hit) {
    let missCol = select(sky, vec3<f32>(0.02, 0.03, 0.05), debugIdx == 4u);
    textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(missCol, 1.0));
    return;
  }

  let bIdx = vis.packedId & 16383u;
  let vIdx = (vis.packedId >> 14u) & 63u;
  let face = (vis.packedId >> 20u) & 7u;
  let isCoarse = ((vis.packedId >> 23u) & 1u) != 0u;
  let depth = f32(vis.depthSteps & 16777215u) / 256.0;

  let brick = bricks[bIdx];
  let matId = brick.matPacked & 255u;
  let tint = f32((brick.matPacked >> 8u) & 255u) / 255.0;
  let n = decodeNormal(face);
  let hitPos = u.camPos.xyz + rd * depth;

  if (debugIdx == 1u) {
    // Unreal Nanite-style 4×4×4 Brick Clusters
    let cCol = clusterColor(bIdx);
    let shade = 0.58 + 0.42 * max(dot(n, normalize(vec3<f32>(0.4, 0.85, 0.35))), 0.0);
    textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(cCol * shade, 1.0));
    return;
  }

  if (debugIdx == 2u) {
    // Nanite SSE LOD Heatmap: Emerald = Fine 1×1×1 micro-voxels, Amber = Coarse 4×4×4 Brick Proxy
    let lodCol = select(vec3<f32>(0.08, 0.86, 0.62), vec3<f32>(1.05, 0.58, 0.12), isCoarse);
    let shade = 0.55 + 0.45 * max(dot(n, normalize(vec3<f32>(0.4, 0.85, 0.35))), 0.0);
    textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(lodCol * shade, 1.0));
    return;
  }

  if (debugIdx == 4u) {
    // Raw Visibility Buffer payload visualization
    let visCol = vec3<f32>(
      f32(bIdx % 64u) / 64.0,
      f32(vIdx) / 63.0,
      clamp(1.0 - depth / 180.0, 0.0, 1.0),
    );
    textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(visCol, 1.0));
    return;
  }

  // Physical Shading (Lit PBR + 64-bit Brickmap Shadows + Neighbor Bitmask AO)
  let sunDir = normalize(u.sunDir.xyz);
  let night = u.flags.w;
  let golden = exp(-pow((sunDir.y - 0.09) * 5.2, 2.0));
  let albedo = materialAlbedo(matId, tint);

  let ndl = max(dot(n, sunDir), 0.0);
  var shadow = 1.0;
  if (u.flags.x > 0.5 && ndl > 0.02 && matId != 9u) {
    shadow = traceShadow64(hitPos + n * 0.25, sunDir);
  }

  // Fast 6-tap neighbor bitmask voxel AO
  var ao = 1.0;
  if (u.flags.y > 0.5 && !isCoarse) {
    let vp = vec3<i32>(floor(hitPos + n * 0.5));
    let t1 = select(vec3<i32>(1, 0, 0), vec3<i32>(0, 1, 0), abs(n.x) > 0.5);
    let t2 = vec3<i32>(i32(n.y * f32(t1.z) - n.z * f32(t1.y)), i32(n.z * f32(t1.x) - n.x * f32(t1.z)), i32(n.x * f32(t1.y) - n.y * f32(t1.x)));
    var occ = 0.0;
    if (isVoxelSolidWorld(vp + t1)) { occ += 1.0; }
    if (isVoxelSolidWorld(vp - t1)) { occ += 1.0; }
    if (isVoxelSolidWorld(vp + t2)) { occ += 1.0; }
    if (isVoxelSolidWorld(vp - t2)) { occ += 1.0; }
    if (isVoxelSolidWorld(vp + t1 + t2)) { occ += 0.5; }
    if (isVoxelSolidWorld(vp - t1 - t2)) { occ += 0.5; }
    ao = clamp(1.0 - occ * 0.13, 0.34, 1.0);
  }

  let sunColor = mix(mix(vec3<f32>(1.18, 1.12, 1.02), vec3<f32>(1.55, 0.72, 0.32), golden), vec3<f32>(0.24, 0.36, 0.62), night);
  let ambSky = mix(vec3<f32>(0.26, 0.36, 0.52), vec3<f32>(0.04, 0.07, 0.14), night);
  let ambGround = mix(vec3<f32>(0.10, 0.13, 0.14), vec3<f32>(0.02, 0.03, 0.05), night);
  let hemi = mix(ambGround, ambSky, n.y * 0.5 + 0.5);

  // Accumulate lighting in half-precision f16 on Apple Silicon Metal when enabled!
  var lit = ${halfVec3}(albedo * (hemi * ao + sunColor * (ndl * shadow * 1.15)));

  // Water specular + sky reflection + midnight bioluminescent spray!
  if (matId == 5u || matId == 6u) {
    let refl = reflect(rd, n);
    let fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(n, -rd), 0.0), 4.0);
    let envRefl = evalSky(refl);
    let hVec = normalize(sunDir - rd);
    let spec = pow(max(dot(n, hVec), 0.0), 64.0) * shadow * mix(1.4, 0.4, night);
    lit = mix(lit, ${halfVec3}(envRefl), ${useF16 ? "f16(fresnel * 0.72)" : "fresnel * 0.72"}) + ${halfVec3}(sunColor * spec);
    if (matId == 6u && night > 0.25) {
      let bioPulse = 0.75 + 0.25 * sin(hitPos.x * 0.4 + hitPos.z * 0.35 + u.camPos.w * 2.2);
      lit += ${halfVec3}(vec3<f32>(0.08, 0.92, 1.45) * (night * bioPulse * 1.25));
    }
  }

  // Emissive lighthouse beacon & harbor lanterns
  if (matId == 9u) {
    let beaconBoost = mix(1.2, 4.2, night);
    lit += ${halfVec3}(vec3<f32>(1.15, 0.82, 0.34) * beaconBoost);
  }

  var finalCol = vec3<f32>(lit);

  // Bitmask Brick Wireframe Overlay (debugIdx == 5)
  if (debugIdx == 5u) {
    let brickFrac = fract(hitPos * 0.25);
    let edge = min(min(min(brickFrac.x, 1.0 - brickFrac.x), min(brickFrac.y, 1.0 - brickFrac.y)), min(brickFrac.z, 1.0 - brickFrac.z));
    let wire = 1.0 - smoothstep(0.0, 0.045, edge);
    let wireCol = select(vec3<f32>(0.18, 0.92, 0.85), vec3<f32>(1.0, 0.65, 0.15), isCoarse);
    finalCol = mix(finalCol, wireCol * 1.25, wire * 0.88);
  }

  // Atmospheric aerial perspective blend
  let fogAmt = 1.0 - exp(-depth * 0.0042);
  finalCol = mix(finalCol, sky, clamp(fogAmt * 0.65, 0.0, 0.72));

  textureStore(outTex, vec2<i32>(gid.xy), vec4<f32>(finalCol, 1.0));
}
`;
}

/* --------------- Pass 5: Fullscreen ACES Tone-Mapped Present -------------- */
const PRESENT_WGSL = /* wgsl */ `
@group(0) @binding(0) var hdrTex : texture_2d<f32>;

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
  let hdr = textureLoad(hdrTex, coord, 0).rgb;
  let mapped = acesFilm(hdr);
  let srgb = pow(mapped, vec3<f32>(1.0 / 2.2));
  return vec4<f32>(srgb, 1.0);
}
`;

export class NaniteVoxelWebGpuEngine {
  readonly caps: MetalWebGpuCapabilities;
  private readonly device: GPUDeviceLike;
  private readonly ctx: GPUCanvasContextLike;
  private readonly uniformBuffer: GPUBufferLike;
  private readonly brickBuffer: GPUBufferLike;
  private readonly statsBuffer: GPUBufferLike;
  private readonly statsZero = new Uint32Array(8);
  private readonly statsReadback: GPUBufferLike;
  private statsReadPending = false;
  private lastStats = {
    occupiedBricks: 0,
    visibleBricks: 0,
    fineBricks: 0,
    coarseBricks: 0,
    culledBricks: 0,
    totalVoxels: 0,
  };

  private readonly timestampQuerySet: unknown | null = null;
  private readonly timestampResolveBuf: GPUBufferLike | null = null;
  private readonly timestampReadBuf: GPUBufferLike | null = null;
  private timestampReadPending = false;
  private lastGpuTotalUs: number | null = null;

  private readonly buildPipeline: GPUComputePipelineLike;
  private readonly cullPipeline: GPUComputePipelineLike;
  private readonly tracePipeline: GPUComputePipelineLike;
  private readonly shadePipeline: GPUComputePipelineLike;
  private readonly presentPipeline: GPURenderPipelineLike;

  private readonly buildBindGroup: unknown;
  private readonly cullBindGroup: unknown;
  private visBuffer!: GPUBufferLike;
  private outTex!: GPUTextureLike;
  private traceBindGroup: unknown;
  private shadeBindGroup: unknown;
  private presentBindGroup: unknown;

  private width = 1;
  private height = 1;
  private lastBuiltScene: NaniteSceneId | null = null;
  private disposed = false;

  private constructor(
    device: GPUDeviceLike,
    caps: MetalWebGpuCapabilities,
    ctx: GPUCanvasContextLike,
    width: number,
    height: number,
  ) {
    this.device = device;
    this.caps = caps;
    this.ctx = ctx;

    this.uniformBuffer = device.createBuffer({
      label: "nanite-uniforms",
      size: 7 * 16,
      usage: GPU_BUFFER_USAGE.UNIFORM | GPU_BUFFER_USAGE.COPY_DST,
    });

    this.brickBuffer = device.createBuffer({
      label: "nanite-bricks-64bit",
      size: TOTAL_BRICKS * 16,
      usage: GPU_BUFFER_USAGE.STORAGE,
    });

    this.statsBuffer = device.createBuffer({
      label: "nanite-stats",
      size: 32,
      usage: GPU_BUFFER_USAGE.STORAGE | GPU_BUFFER_USAGE.COPY_DST | GPU_BUFFER_USAGE.COPY_SRC,
    });

    this.statsReadback = device.createBuffer({
      label: "nanite-stats-readback",
      size: 32,
      usage: GPU_BUFFER_USAGE.COPY_DST | GPU_BUFFER_USAGE.MAP_READ,
    });

    if (caps.hasTimestampQuery && typeof device.createQuerySet === "function") {
      try {
        this.timestampQuerySet = device.createQuerySet({ type: "timestamp", count: 2 });
        this.timestampResolveBuf = device.createBuffer({
          label: "nanite-ts-resolve",
          size: 16,
          usage: GPU_BUFFER_USAGE.QUERY_RESOLVE | GPU_BUFFER_USAGE.COPY_SRC,
        });
        this.timestampReadBuf = device.createBuffer({
          label: "nanite-ts-read",
          size: 16,
          usage: GPU_BUFFER_USAGE.COPY_DST | GPU_BUFFER_USAGE.MAP_READ,
        });
      } catch {
        this.timestampQuerySet = null;
      }
    }

    this.buildPipeline = device.createComputePipeline({
      label: "nanite-voxel-build",
      layout: "auto",
      compute: {
        module: device.createShaderModule({ label: "voxel-build", code: VOXEL_BUILD_WGSL }),
        entryPoint: "main",
      },
    });

    this.cullPipeline = device.createComputePipeline({
      label: "nanite-cull",
      layout: "auto",
      compute: {
        module: device.createShaderModule({ label: "nanite-cull", code: NANITE_CULL_WGSL }),
        entryPoint: "main",
      },
    });

    this.tracePipeline = device.createComputePipeline({
      label: "nanite-vis-trace",
      layout: "auto",
      compute: {
        module: device.createShaderModule({ label: "vis-trace", code: VIS_TRACE_WGSL }),
        entryPoint: "main",
      },
    });

    this.shadePipeline = device.createComputePipeline({
      label: "nanite-vis-shade",
      layout: "auto",
      compute: {
        module: device.createShaderModule({
          label: "vis-shade",
          code: buildVisShadeWgsl(caps.hasF16),
        }),
        entryPoint: "main",
      },
    });

    const presentMod = device.createShaderModule({ label: "nanite-present", code: PRESENT_WGSL });
    this.presentPipeline = device.createRenderPipeline({
      label: "nanite-present",
      layout: "auto",
      vertex: { module: presentMod, entryPoint: "vsMain" },
      fragment: {
        module: presentMod,
        entryPoint: "fsMain",
        targets: [{ format: caps.preferredFormat }],
      },
      primitive: { topology: "triangle-list" },
    });

    this.buildBindGroup = device.createBindGroup({
      layout: this.buildPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.uniformBuffer } },
        { binding: 1, resource: { buffer: this.brickBuffer } },
      ],
    });

    this.cullBindGroup = device.createBindGroup({
      layout: this.cullPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.uniformBuffer } },
        { binding: 1, resource: { buffer: this.brickBuffer } },
        { binding: 2, resource: { buffer: this.statsBuffer } },
      ],
    });

    this.resize(width, height);
  }

  static async create(
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
  ): Promise<NaniteVoxelWebGpuEngine | null> {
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

    return new NaniteVoxelWebGpuEngine(handle.device, handle.caps, ctx, width, height);
  }

  resize(width: number, height: number): void {
    const w = Math.max(64, Math.round(width));
    const h = Math.max(64, Math.round(height));
    if (w === this.width && h === this.height && this.visBuffer && this.outTex) return;

    this.visBuffer?.destroy();
    this.outTex?.destroy();

    this.width = w;
    this.height = h;

    this.visBuffer = this.device.createBuffer({
      label: "nanite-vis-buffer",
      size: w * h * 8,
      usage: GPU_BUFFER_USAGE.STORAGE,
    });

    this.outTex = this.device.createTexture({
      label: "nanite-hdr-out",
      size: [w, h],
      format: "rgba16float",
      usage: GPU_TEXTURE_USAGE.STORAGE_BINDING | GPU_TEXTURE_USAGE.TEXTURE_BINDING,
    });

    const outView = this.outTex.createView();

    this.traceBindGroup = this.device.createBindGroup({
      layout: this.tracePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.uniformBuffer } },
        { binding: 1, resource: { buffer: this.brickBuffer } },
        { binding: 2, resource: { buffer: this.visBuffer } },
      ],
    });

    this.shadeBindGroup = this.device.createBindGroup({
      layout: this.shadePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.uniformBuffer } },
        { binding: 1, resource: { buffer: this.brickBuffer } },
        { binding: 2, resource: { buffer: this.visBuffer } },
        { binding: 3, resource: outView },
      ],
    });

    this.presentBindGroup = this.device.createBindGroup({
      layout: this.presentPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: outView }],
    });
  }

  render(params: NaniteVoxelParams, timeSec: number): void {
    if (this.disposed) return;

    // Camera orbit around center of 128×64×128 coastal island voxel world
    const target = [64, 18, 64] as const;
    const yaw = (params.yawDeg * Math.PI) / 180;
    const pitch = (params.pitchDeg * Math.PI) / 180;
    const dist = Math.max(26, Math.min(185, params.zoomDist));

    const camX = target[0] + Math.sin(yaw) * Math.cos(pitch) * dist;
    const camY = Math.max(8, target[1] + Math.sin(pitch) * dist);
    const camZ = target[2] + Math.cos(yaw) * Math.cos(pitch) * dist;

    let fx = target[0] - camX;
    let fy = target[1] - camY;
    let fz = target[2] - camZ;
    const fLen = Math.hypot(fx, fy, fz) || 1;
    fx /= fLen;
    fy /= fLen;
    fz /= fLen;

    // right = normalize(cross(forward, worldUp))
    let rx = -fz;
    let ry = 0;
    let rz = fx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;

    // up = cross(right, forward)
    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;

    // Solar direction + night factor from 24h local time
    const hour = ((params.timeOfDayHours % 24) + 24) % 24;
    const sunAngle = ((hour - 6) / 12) * Math.PI;
    const sunElev = Math.sin(sunAngle);
    const sunHoriz = Math.cos(sunAngle);
    const nightFactor = Math.max(0, Math.min(1, (-sunElev + 0.08) / 0.28));
    // Moon takes over illumination when sun dips below horizon
    const dirY = nightFactor > 0.65 ? Math.max(0.28, -sunElev * 0.85) : Math.max(0.05, sunElev);
    const dirX = Math.cos(sunAngle * 0.85 + 0.6) * Math.max(0.2, Math.abs(sunHoriz));
    const dirZ = -Math.sin(sunAngle * 0.6 + 0.4) * 0.72;
    const sLen = Math.hypot(dirX, dirY, dirZ) || 1;

    const tanHalfFov = Math.tan(((46 * Math.PI) / 180) * 0.5);
    const aspect = this.width / Math.max(1, this.height);

    const uData = new Float32Array([
      camX, camY, camZ, timeSec,
      rx, ry, rz, tanHalfFov,
      ux, uy, uz, aspect,
      fx, fy, fz, params.sseThresholdPx,
      dirX / sLen, dirY / sLen, dirZ / sLen, hour,
      this.width, this.height, SCENE_INDEX[params.sceneId], DEBUG_INDEX[params.debugView],
      params.shadowsEnabled ? 1 : 0,
      params.aoEnabled ? 1 : 0,
      params.animateWaves ? 1 : 0,
      nightFactor,
    ]);

    this.device.queue.writeBuffer(this.uniformBuffer, 0, uData);
    this.device.queue.writeBuffer(this.statsBuffer, 0, this.statsZero);

    const enc = this.device.createCommandEncoder({ label: "nanite-frame" });

    // Pass 1: Rebuild procedural 64-bit 4×4×4 voxel brickmap when scene changes or waves animate
    const needVoxelBuild = params.animateWaves || this.lastBuiltScene !== params.sceneId;
    if (needVoxelBuild) {
      this.lastBuiltScene = params.sceneId;
      const buildPass = enc.beginComputePass({ label: "nanite-build-bricks" });
      buildPass.setPipeline(this.buildPipeline);
      buildPass.setBindGroup(0, this.buildBindGroup);
      buildPass.dispatchWorkgroups(MACRO_X / 4, MACRO_Y / 4, MACRO_Z / 4);
      buildPass.end();
    }

    const useTs =
      this.timestampQuerySet !== null &&
      this.timestampResolveBuf !== null &&
      this.timestampReadBuf !== null &&
      !this.timestampReadPending;

    // Pass 2: GPU-Driven Frustum Culling + SSE LOD Classification
    const cullPass = enc.beginComputePass(
      useTs
        ? {
            label: "nanite-cull",
            timestampWrites: {
              querySet: this.timestampQuerySet,
              beginningOfPassWriteIndex: 0,
            },
          }
        : { label: "nanite-cull" },
    );
    cullPass.setPipeline(this.cullPipeline);
    cullPass.setBindGroup(0, this.cullBindGroup);
    cullPass.dispatchWorkgroups(Math.ceil(TOTAL_BRICKS / 64));
    cullPass.end();

    // Pass 3: Hierarchical 64-Bit DDA -> Compute Visibility Buffer
    const tracePass = enc.beginComputePass({ label: "nanite-vis-trace" });
    tracePass.setPipeline(this.tracePipeline);
    tracePass.setBindGroup(0, this.traceBindGroup);
    tracePass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
    tracePass.end();

    // Pass 4: Decoupled Visibility Buffer Shading (f16 Metal path when available)
    const shadePass = enc.beginComputePass(
      useTs
        ? {
            label: "nanite-vis-shade",
            timestampWrites: {
              querySet: this.timestampQuerySet,
              endOfPassWriteIndex: 1,
            },
          }
        : { label: "nanite-vis-shade" },
    );
    shadePass.setPipeline(this.shadePipeline);
    shadePass.setBindGroup(0, this.shadeBindGroup);
    shadePass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
    shadePass.end();

    // Pass 5: Fullscreen ACES Filmic Present onto native Apple Metal swapchain
    const colorView = this.ctx.getCurrentTexture().createView();
    const renderPass = enc.beginRenderPass({
      label: "nanite-present",
      colorAttachments: [
        {
          view: colorView,
          clearValue: { r: 0.02, g: 0.03, b: 0.05, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    renderPass.setPipeline(this.presentPipeline);
    renderPass.setBindGroup(0, this.presentBindGroup);
    renderPass.draw(3);
    renderPass.end();

    // Asynchronous non-blocking telemetry readbacks
    if (!this.statsReadPending && this.statsReadback.mapState === "unmapped") {
      enc.copyBufferToBuffer(this.statsBuffer, 0, this.statsReadback, 0, 32);
    }

    if (useTs && this.timestampResolveBuf && this.timestampReadBuf && this.timestampReadBuf.mapState === "unmapped") {
      enc.resolveQuerySet?.(this.timestampQuerySet, 0, 2, this.timestampResolveBuf, 0);
      enc.copyBufferToBuffer(this.timestampResolveBuf, 0, this.timestampReadBuf, 0, 16);
    }

    this.device.queue.submit([enc.finish()]);

    if (!this.statsReadPending && this.statsReadback.mapState === "unmapped") {
      this.statsReadPending = true;
      void this.statsReadback
        .mapAsync(GPU_MAP_MODE_READ)
        .then(() => {
          if (this.disposed) return;
          const copy = new Uint32Array(this.statsReadback.getMappedRange().slice(0));
          this.statsReadback.unmap();
          this.lastStats = {
            occupiedBricks: copy[0] ?? 0,
            visibleBricks: copy[1] ?? 0,
            fineBricks: copy[2] ?? 0,
            coarseBricks: copy[3] ?? 0,
            culledBricks: copy[4] ?? 0,
            totalVoxels: copy[5] ?? 0,
          };
        })
        .catch(() => {})
        .finally(() => {
          this.statsReadPending = false;
        });
    }

    if (useTs && this.timestampReadBuf && this.timestampReadBuf.mapState === "unmapped") {
      this.timestampReadPending = true;
      const readBuf = this.timestampReadBuf;
      void readBuf
        .mapAsync(GPU_MAP_MODE_READ)
        .then(() => {
          if (this.disposed) return;
          const arr = new BigUint64Array(readBuf.getMappedRange().slice(0));
          readBuf.unmap();
          if (arr.length >= 2 && arr[1]! >= arr[0]!) {
            const deltaNs = Number(arr[1]! - arr[0]!);
            if (deltaNs > 0 && deltaNs < 250_000_000) {
              this.lastGpuTotalUs = Math.round(deltaNs / 1000);
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          this.timestampReadPending = false;
        });
    }
  }

  getTelemetry(fps: number): NaniteTelemetry {
    return {
      backendLabel: this.caps.backendLabel,
      isAppleMetal: this.caps.isAppleMetal,
      hasF16: this.caps.hasF16,
      hasSubgroups: this.caps.hasSubgroups,
      hasTimestampQuery: this.caps.hasTimestampQuery,
      fps,
      gpuTotalUs: this.lastGpuTotalUs,
      occupiedBricks: this.lastStats.occupiedBricks,
      visibleBricks: this.lastStats.visibleBricks,
      fineBricks: this.lastStats.fineBricks,
      coarseBricks: this.lastStats.coarseBricks,
      culledBricks: this.lastStats.culledBricks,
      totalVoxels: this.lastStats.totalVoxels,
      resolution: `${this.width}×${this.height}`,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.uniformBuffer.destroy();
    this.brickBuffer.destroy();
    this.statsBuffer.destroy();
    this.statsReadback.destroy();
    this.timestampResolveBuf?.destroy();
    this.timestampReadBuf?.destroy();
    this.visBuffer?.destroy();
    this.outTex?.destroy();
    this.device.destroy();
  }
}
