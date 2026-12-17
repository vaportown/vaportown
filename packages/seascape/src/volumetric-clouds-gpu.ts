// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * True 3D Raymarched Volumetric Cloud Engine (Guerrilla Games Nubis / Horizon
 * Forbidden West + Frostbite / UE5 Architecture) & Real-Time Mipmapped Hemisphere
 * Sky+Cloud Reflection EnvMap (`skyEnvRT`).
 *
 * Features:
 *   - Deterministic tileable 3D GPU noise volumes (THREE.Data3DTexture):
 *       * 64^3 RGBA8 Perlin-Worley base shape + 3-octave 3D Worley fBm
 *       * 32^3 RGBA8 high-frequency 3D Worley cauliflower erosion detail
 *   - 256^2 meteorological 2D Weather Map tailored per cloud formation
 *     (Trade-Wind Cumulus, Towering Cumulonimbus Anvils, Coastal Stratocumulus,
 *      Altocumulus Mackerel, Cirrus Mares' Tails, Tropical Squall, Clear Halo)
 *   - Curved planetary atmosphere shell intersection (R_earth = 6360 km)
 *   - Wrenninge (2013) multi-octave multiple-scattering approximation + dual-lobe
 *     Henyey-Greenstein silver linings + powder-sugar billow lighting + Hillaire LUT
 *     physical sunset/moonlight illumination
 *   - Adaptive-resolution viewport cloud buffer (`cloudViewRT`) + mipmapped 384x192
 *     hemisphere reflection map (`skyEnvRT`) so the ocean reflects real 3D clouds
 *     with LEADR roughness mip blurring in a single texture fetch!
 */

import * as THREE from "three";
import { TwilightGlBuffer, type TwilightFrame } from "./twilight.js";
import { TWILIGHT_CLOUD_GLSL, TWILIGHT_SKY_GLSL } from "./twilight-shaders.js";
import {
  CLOUD_FORMATION_PROFILES,
  evaluateSolarState,
  type CloudFormationId,
  type LeonidaOceanParams,
} from "./leonida-ocean.js";
import { HILLAIRE_SKY_LOOKUP_GLSL } from "./sky-atmosphere-gpu.js";

// --- Fast Deterministic Tileable 3D Perlin-Worley & Worley Volume Generators ---

function hash3Int(x: number, y: number, z: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function buildWorleyGrid(period: number, seed: number): Float32Array {
  const pts = new Float32Array(period * period * period * 3);
  let idx = 0;
  for (let z = 0; z < period; z++) {
    for (let y = 0; y < period; y++) {
      for (let x = 0; x < period; x++) {
        pts[idx++] = x + hash3Int(x, y, z, seed + 1);
        pts[idx++] = y + hash3Int(x, y, z, seed + 7);
        pts[idx++] = z + hash3Int(x, y, z, seed + 19);
      }
    }
  }
  return pts;
}

function sampleTileableWorley3D(
  u: number,
  v: number,
  w: number,
  period: number,
  pts: Float32Array,
): number {
  const px = u * period;
  const py = v * period;
  const pz = w * period;
  const cx = Math.floor(px);
  const cy = Math.floor(py);
  const cz = Math.floor(pz);
  let minD2 = 9.0;

  for (let dz = -1; dz <= 1; dz++) {
    const nz = cz + dz;
    const wz = ((nz % period) + period) % period;
    const offZ = nz - wz;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = cy + dy;
      const wy = ((ny % period) + period) % period;
      const offY = ny - wy;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const wx = ((nx % period) + period) % period;
        const offX = nx - wx;
        const o3 = ((wz * period + wy) * period + wx) * 3;
        const fx = pts[o3]! + offX - px;
        const fy = pts[o3 + 1]! + offY - py;
        const fz = pts[o3 + 2]! + offZ - pz;
        const d2 = fx * fx + fy * fy + fz * fz;
        if (d2 < minD2) minD2 = d2;
      }
    }
  }
  // Inverted cellular Worley: 1.0 at billow centers, 0.0 at cellular creases
  return Math.max(0, Math.min(1, 1.0 - Math.sqrt(minD2)));
}

function tileableValue3D(u: number, v: number, w: number, period: number, seed: number): number {
  const px = u * period;
  const py = v * period;
  const pz = w * period;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const z0 = Math.floor(pz);
  const fx = px - x0;
  const fy = py - y0;
  const fz = pz - z0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const iz0 = ((z0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;
  const iz1 = (iz0 + 1) % period;

  const c000 = hash3Int(ix0, iy0, iz0, seed);
  const c100 = hash3Int(ix1, iy0, iz0, seed);
  const c010 = hash3Int(ix0, iy1, iz0, seed);
  const c110 = hash3Int(ix1, iy1, iz0, seed);
  const c001 = hash3Int(ix0, iy0, iz1, seed);
  const c101 = hash3Int(ix1, iy0, iz1, seed);
  const c011 = hash3Int(ix0, iy1, iz1, seed);
  const c111 = hash3Int(ix1, iy1, iz1, seed);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0v = x00 + (x10 - x00) * uy;
  const y1v = x01 + (x11 - x01) * uy;
  return y0v + (y1v - y0v) * uz;
}

const baseShapeCache = new Map<number, Uint8Array<ArrayBuffer>>();
const detailShapeCache = new Map<number, Uint8Array<ArrayBuffer>>();
const weatherMapCache = new Map<string, Uint8Array<ArrayBuffer>>();

function createBaseShape3DTexture(size = 64): THREE.Data3DTexture {
  let data = baseShapeCache.get(size);
  if (!data) {
    data = new Uint8Array(size * size * size * 4);
    const g4 = buildWorleyGrid(4, 11);
    const g8 = buildWorleyGrid(8, 29);
    const g14 = buildWorleyGrid(14, 53);

    let ptr = 0;
    for (let z = 0; z < size; z++) {
      const w = z / size;
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          // Tileable 3-octave Perlin-like smooth fBm
          const pFbm =
            tileableValue3D(u, v, w, 4, 101) * 0.56 +
            tileableValue3D(u, v, w, 8, 137) * 0.29 +
            tileableValue3D(u, v, w, 16, 179) * 0.15;

          const w4 = sampleTileableWorley3D(u, v, w, 4, g4);
          const w8 = sampleTileableWorley3D(u, v, w, 8, g8);
          const w14 = sampleTileableWorley3D(u, v, w, 14, g14);
          const wFbm = w4 * 0.625 + w8 * 0.25 + w14 * 0.125;

          // Schneider (2015) Perlin-Worley billow remap
          const lo = 1.0 - wFbm;
          const pw = Math.max(0, Math.min(1, (pFbm - lo * 0.58) / Math.max(1.0 - lo * 0.58, 0.12)));

          data[ptr++] = Math.round(pw * 255);
          data[ptr++] = Math.round(w4 * 255);
          data[ptr++] = Math.round(w8 * 255);
          data[ptr++] = Math.round(w14 * 255);
        }
      }
    }
    if (baseShapeCache.size >= 3) baseShapeCache.clear();
    baseShapeCache.set(size, data);
  }

  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createDetail3DTexture(size = 32): THREE.Data3DTexture {
  let data = detailShapeCache.get(size);
  if (!data) {
    data = new Uint8Array(size * size * size * 4);
    const g4 = buildWorleyGrid(4, 211);
    const g8 = buildWorleyGrid(8, 251);
    const g12 = buildWorleyGrid(12, 293);

    let ptr = 0;
    for (let z = 0; z < size; z++) {
      const w = z / size;
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const w4 = sampleTileableWorley3D(u, v, w, 4, g4);
          const w8 = sampleTileableWorley3D(u, v, w, 8, g8);
          const w12 = sampleTileableWorley3D(u, v, w, 12, g12);
          const curl = tileableValue3D(u, v, w, 6, 317);
          data[ptr++] = Math.round(w4 * 255);
          data[ptr++] = Math.round(w8 * 255);
          data[ptr++] = Math.round(w12 * 255);
          data[ptr++] = Math.round(curl * 255);
        }
      }
    }
    if (detailShapeCache.size >= 3) detailShapeCache.clear();
    detailShapeCache.set(size, data);
  }

  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function copyCachedWeatherMap(formation: CloudFormationId, out: Uint8Array, size: number): void {
  const key = `${formation}:${size}`;
  let cached = weatherMapCache.get(key);
  if (!cached) {
    cached = new Uint8Array(size * size * 4);
    writeWeatherMap(formation, cached, size);
    if (weatherMapCache.size >= 8) weatherMapCache.clear();
    weatherMapCache.set(key, cached);
  }
  out.set(cached);
}

function tileableValue2D(u: number, v: number, period: number, seed: number): number {
  const px = u * period;
  const py = v * period;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = px - x0;
  const fy = py - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;
  const a = hash3Int(ix0, iy0, 0, seed);
  const b = hash3Int(ix1, iy0, 0, seed);
  const c = hash3Int(ix0, iy1, 0, seed);
  const d = hash3Int(ix1, iy1, 0, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2Tile(u: number, v: number, basePeriod: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableValue2D(u, v, p, seed + i * 37);
    norm += amp;
    p *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

function worley2Tile(u: number, v: number, period: number, seed: number): number {
  const px = u * period;
  const py = v * period;
  const cx = Math.floor(px);
  const cy = Math.floor(py);
  let minD2 = 9.0;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = cy + dy;
    const wy = ((ny % period) + period) % period;
    const offY = ny - wy;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx;
      const wx = ((nx % period) + period) % period;
      const offX = nx - wx;
      const fx = wx + hash3Int(wx, wy, 1, seed) + offX - px;
      const fy = wy + hash3Int(wx, wy, 2, seed + 17) + offY - py;
      const d2 = fx * fx + fy * fy;
      if (d2 < minD2) minD2 = d2;
    }
  }
  return Math.max(0, Math.min(1, 1.0 - Math.sqrt(minD2)));
}

/**
 * Builds an organic, non-regular tileable 256x256 RGBA8 meteorological Weather Map
 * using 2-level curl/domain-warped Worley cells & fBm (Nubis 2022–2023 architecture —
 * zero artificial periodic sine-grid stripes!):
 *   R = coverage distribution
 *   G = local precipitation / optical thickness modulation
 *   B = cloud-top buoyancy height type
 *   A = high-altitude wispy Cirrus Uncinus streaks
 */
export function writeWeatherMap(formation: CloudFormationId, out: Uint8Array, size = 256): void {
  let ptr = 0;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Two-level organic domain warp breaks up ALL periodicity & creates curved airmass fronts
      const w1x = fbm2Tile(u + 0.13, v + 0.41, 3, 19, 3) - 0.5;
      const w1y = fbm2Tile(u + 0.67, v + 0.23, 3, 59, 3) - 0.5;
      const du = ((u + w1x * 0.24) % 1 + 1) % 1;
      const dv = ((v + w1y * 0.24) % 1 + 1) % 1;

      const nLow = fbm2Tile(du, dv, 3, 41, 4);
      const nMid = fbm2Tile(du, dv, 6, 89, 4);
      const nFine = fbm2Tile(du, dv, 12, 131, 3);
      const cellMacro = worley2Tile(du, dv, 3, 193);
      const cellMid = worley2Tile(du, dv, 6, 227);
      const cellSmall = worley2Tile(du, dv, 11, 263);

      // Swept high-altitude cirrus mares'-tail streaks (domain-warped along upper jetstream;
      // integer v multiplier preserves exact 1.0-periodic wrap across weatherTex boundaries)
      const cWarp = fbm2Tile(u, v, 4, 211, 3) - 0.5;
      const cirrus = Math.max(
        0,
        Math.min(
          1,
          (fbm2Tile(((u + cWarp * 0.28) % 1 + 1) % 1, ((v * 2.0 + cWarp * 0.18) % 1 + 1) % 1, 4, 271, 4) - 0.34) * 2.1,
        ),
      );

      let cov = nLow;
      let precip = 0.35;
      let topType = 0.5;

      if (formation === "trade-cumulus") {
        // Organic Voronoi-clustered tropical cumulus groups with clear azure lanes between
        const raw = cellMid * 0.52 + nLow * 0.48;
        const cluster = Math.max(0, Math.min(1, (raw - 0.30) / 0.48));
        cov = cluster * cluster * (3 - 2 * cluster);
        precip = 0.25 + cov * 0.38 + nFine * 0.14;
        topType = 0.36 + cellMacro * 0.56;
      } else if (formation === "towering-cumulonimbus") {
        // Dramatic sculpted multi-cell convective supercell towers + flanking cumulus turrets!
        const rawCell = cellMacro * 0.58 + nLow * 0.50;
        const tCore = Math.max(0, Math.min(1, (rawCell - 0.38) / 0.38));
        const supercell = tCore * tCore * (3 - 2 * tCore);
        const tTurret = Math.max(0, Math.min(1, (cellMid * 0.62 + nMid * 0.45 - 0.44) / 0.36));
        const turrets = tTurret * tTurret * (3 - 2 * tTurret) * 0.65;
        cov = Math.max(0, Math.min(1, Math.max(supercell, turrets * (0.45 + 0.55 * nLow))));
        precip = Math.max(0.28, Math.min(1, supercell * 0.85 + 0.22));
        topType = Math.max(0.32, Math.min(1, 0.30 + supercell * 0.72 + turrets * 0.25));
      } else if (formation === "stratocumulus") {
        // Curved organic coastal airmass sheets with wind-torn sunlit gaps (integer shears tile seamlessly)
        const band = fbm2Tile(((du * 2.0 + dv) % 1 + 1) % 1, ((dv * 2.0) % 1 + 1) % 1, 4, 307, 4);
        const raw = band * 0.56 + cellMid * 0.24 + nMid * 0.28;
        const tS = Math.max(0, Math.min(1, (raw - 0.28) / 0.48));
        cov = tS * tS * (3 - 2 * tS);
        precip = 0.35 + nLow * 0.38;
        topType = 0.34 + band * 0.34;
      } else if (formation === "altocumulus-mackerel") {
        // Organic domain-warped gravity-wave packets (NO periodic checkerboard grid!)
        const packetEnv = Math.max(0, Math.min(1, (fbm2Tile(du, dv, 3, 353, 3) - 0.22) / 0.52));
        const puffCell = cellSmall * 0.60 + worley2Tile(((du + 0.31) % 1 + 1) % 1, ((dv + 0.17) % 1 + 1) % 1, 15, 389) * 0.40;
        const rippleWarp = 0.5 + 0.5 * Math.sin((du * 6.0 + w1x * 5.4 + w1y * 4.2) * Math.PI * 2);
        const rawM = packetEnv * (puffCell * 0.72 + rippleWarp * 0.28 * nFine) * 1.45;
        const tM = Math.max(0, Math.min(1, (rawM - 0.24) / 0.52));
        cov = tM * tM * (3 - 2 * tM);
        precip = 0.22 + nFine * 0.24;
        topType = 0.45 + puffCell * 0.32;
      } else if (formation === "cirrus-mares-tails") {
        cov = Math.max(0, Math.min(1, cirrus * 0.75 + nLow * 0.25));
        precip = 0.14;
        topType = 0.65;
      } else if (formation === "tropical-squall") {
        // Curved meso-scale squall arc with heavy dark rain cores (integer v frequency tiles seamlessly)
        const front = fbm2Tile(du, ((dv * 2.0) % 1 + 1) % 1, 3, 419, 4);
        cov = Math.max(0, Math.min(1, 0.42 + front * 0.48 + cellMid * 0.24));
        precip = Math.max(0.55, Math.min(1, 0.52 + front * 0.44 + cellMacro * 0.18));
        topType = 0.58 + front * 0.42;
      } else {
        cov = Math.max(0, Math.min(1, (cellMacro * 0.5 + nLow * 0.5 - 0.42) * 1.35));
        precip = 0.14;
        topType = 0.35;
      }

      out[ptr++] = Math.round(cov * 255);
      out[ptr++] = Math.round(precip * 255);
      out[ptr++] = Math.round(topType * 255);
      out[ptr++] = Math.round(cirrus * 255);
    }
  }
}

const FULLSCREEN_VERT = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Core 3D Volumetric Cloud Raymarching GLSL shared between:
 *   1. Viewport 3D Cloud Pass (`cloudViewRT`, raymarched along exact camera rays)
 *   2. Hemisphere Reflection EnvMap (`skyEnvRT`, renders sky + stars + moon + 3D clouds)
 */
const VOLUMETRIC_CLOUD_CORE_GLSL = /* glsl */ `
uniform highp sampler3D uShape3DTex;
uniform highp sampler3D uDetail3DTex;
uniform sampler2D uWeatherTex;
uniform sampler2D uSkyViewTex;
uniform sampler2D uTransmittanceTex;

uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uMoonIllum;
uniform float uNightFactor;
uniform float uRainAmount;
uniform float uCloudBaseKm;
uniform float uCloudTopKm;
uniform float uWeatherScale;
uniform float uShapeFreq;
uniform float uDetailFreq;
uniform float uAnvilSpread;
uniform float uStratusFactor;
uniform float uCirrusWeight;
uniform float uCloudCoverage;
uniform float uCloudDensity;
uniform float uCloudErosion;
uniform float uSilverLining;
uniform vec2 uCloudWindOffset;
uniform float uUpdraftOffset;
uniform int uMaxSteps;
uniform float uTime;

const float R_EARTH = 2800.0;

float remap(float v, float lo1, float hi1, float lo2, float hi2) {
  return lo2 + (v - lo1) * (hi2 - lo2) / max(hi1 - lo1, 1e-5);
}

float hgCloud(float cosT, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.56637 * pow(max(1.0 + g2 - 2.0 * g * cosT, 0.001), 1.5));
}

#ifdef SEASIDE_TWILIGHT
${TWILIGHT_SKY_GLSL}
vec4 noise3(vec3 v) { return textureLod(uShape3DTex, v, 0.0); }
float forwardPhase(float mu, float g) { return 12.56637 * hgCloud(mu, g); }
${TWILIGHT_CLOUD_GLSL}
#endif

// Dual-lobe Henyey-Greenstein phase (bright forward silver-lining + gentle back-scatter)
float cloudPhase(float cosT, float eccScale) {
  float fwd = hgCloud(cosT, clamp(0.80 * eccScale, 0.05, 0.90));
  float bwd = hgCloud(cosT, -0.28 * eccScale);
  return mix(fwd, bwd, 0.26);
}

vec2 intersectShell(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float d = b * b - c;
  if (d < 0.0) return vec2(-1.0);
  float s = sqrt(d);
  return vec2(-b - s, -b + s);
}

float heightProfile(float hFrac, float topType) {
  float effectiveTop = mix(0.45, 1.0, topType);
  float h = clamp(hFrac / max(effectiveTop, 0.22), 0.0, 1.0);
  // Crisp flat condensation base
  float baseGrad = smoothstep(0.0, 0.14, h);
  // Cumulus dome taper vs Cumulonimbus incus anvil flare near top
  float domeTaper = 1.0 - smoothstep(mix(0.48, 0.72, uStratusFactor), 1.0, h);
  float anvilFlare = smoothstep(0.68, 0.86, h) * (1.0 - smoothstep(0.90, 1.0, h)) * uAnvilSpread * 0.85;
  return baseGrad * max(domeTaper, anvilFlare);
}

float sampleCloudDensity(vec3 p, bool withDetail, out float hFrac, out float precip) {
  float altKm = length(p) - R_EARTH;
  float layerThick = max(uCloudTopKm - uCloudBaseKm, 0.4);
  hFrac = clamp((altKm - uCloudBaseKm) / layerThick, 0.0, 1.0);
  if (hFrac <= 0.001 || hFrac >= 0.999) {
    precip = 0.3;
    return 0.0;
  }

  vec2 wUv = p.xz * uWeatherScale - uCloudWindOffset * 0.022;
  vec4 weather = texture(uWeatherTex, wUv);
  precip = clamp(weather.g + uRainAmount * 0.42, 0.0, 1.0);

  // Coverage remap controlled smoothly by user's uCloudCoverage + rain overcast coupling
  float effCov = clamp(uCloudCoverage + uRainAmount * 0.24, 0.0, 1.0);
  float covMap = weather.r;
  float cov = clamp(remap(covMap, 1.0 - effCov * 1.18, 1.0, 0.0, 1.0), 0.0, 1.0);
  // Anvil spreading widens coverage downwind near the top of cumulonimbus towers
  float anvilBoost = smoothstep(0.60, 0.86, hFrac) * (1.0 - smoothstep(0.92, 1.0, hFrac)) * uAnvilSpread * 0.52 * weather.b;
  cov = clamp(cov + anvilBoost, 0.0, 1.0);
  if (cov <= 0.01) return 0.0;

  float hGrad = heightProfile(hFrac, weather.b);
  if (hGrad <= 0.005) return 0.0;

  // Physical wind advection + upper-troposphere wind shear + vertical convective updraft boiling!
  vec3 windAdvect = vec3(-uCloudWindOffset.x, 0.0, -uCloudWindOffset.y) * (0.48 + hFrac * 0.62);
  vec3 shapeCoord = (p + windAdvect) * uShapeFreq;
  shapeCoord.y = shapeCoord.y * mix(1.0, 1.85, uStratusFactor) - uUpdraftOffset;
  vec4 shapeN = texture(uShape3DTex, shapeCoord);

  float lowWorleyFbm = shapeN.g * 0.625 + shapeN.b * 0.25 + shapeN.a * 0.125;
  // Schneider (2015/2022) canonical Nubis billow density (preserves dense sculpted cauliflower cores!)
  float baseShape = clamp(remap(shapeN.r, (1.0 - lowWorleyFbm) * 0.36, 1.0, 0.0, 1.0), 0.0, 1.0);
  float d = clamp(remap(baseShape * hGrad, 1.0 - cov * 0.94, 1.0, 0.0, 1.0) * (0.42 + 0.58 * cov), 0.0, 1.0);
  if (d <= 0.001) return 0.0;

  // High-frequency 3D Worley cauliflower erosion evolving with wind shear & updraft
  if (withDetail && uCloudErosion > 0.02) {
    vec3 detCoord = (p + windAdvect * 1.22) * uDetailFreq;
    detCoord.y -= uUpdraftOffset * 1.65;
    vec3 detN = texture(uDetail3DTex, detCoord).rgb;
    float detFbm = detN.r * 0.625 + detN.g * 0.25 + detN.b * 0.125;
    float detMod = mix(detFbm, 1.0 - detFbm, smoothstep(0.15, 0.78, hFrac));
    d = clamp(remap(d, detMod * 0.28 * uCloudErosion, 1.0, 0.0, 1.0), 0.0, 1.0);
  }

  return max(d, 0.0) * uCloudDensity * (1.28 + uRainAmount * 0.35);
}

// 5-step sun/moon light march + Wrenninge (2013) multi-octave scattering + powder sugar effect
vec3 marchCloudLighting(vec3 p, vec3 lightDir, vec3 lightCol, vec3 ambTop, vec3 ambBot, float cosTheta, float hFrac, float localDensity, float precip, float stepKm) {
  float lightSteps[5];
  lightSteps[0] = 0.18;
  lightSteps[1] = 0.45;
  lightSteps[2] = 0.95;
  lightSteps[3] = 2.05;
  lightSteps[4] = 4.60;

  float tau = 0.0;
  float dummyH = 0.0;
  float dummyP = 0.0;
  float prevD = 0.0;
  for (int i = 0; i < 5; i++) {
    float dist = lightSteps[i];
    float seg = dist - prevD;
    prevD = dist;
    float sd = sampleCloudDensity(p + lightDir * dist, i < 2, dummyH, dummyP);
    tau += sd * seg;
  }

  // Precipitation absorption slightly darkens heavy thunderhead & squall cores for rich 3D contrast
  float absScale = mix(1.25, 2.55, precip);
  tau *= absScale;

  // Wrenninge (2013) 3-octave multi-scattering approximation
  vec3 direct = vec3(0.0);
  float a = 1.0;
  float b = 1.0;
  float c = 1.0;
  for (int oct = 0; oct < 3; oct++) {
    float ph = cloudPhase(cosTheta, c);
    direct += b * exp(-tau * a) * ph;
    a *= 0.45;
    b *= 0.54;
    c *= 0.50;
  }

  // Step-size-independent Schneider powder-sugar effect: carves crisp cauliflower creases without slice banding!
  float powder = mix(1.0, 1.0 - exp(-localDensity * 1.15 - tau * 0.35), 0.42 * (1.0 - clamp(cosTheta, 0.0, 1.0) * 0.50));
  float silver = pow(max(cosTheta, 0.0), 7.0) * exp(-tau * 0.38) * 1.45 * uSilverLining;

  vec3 directLight = lightCol * (direct * (1.58 + 0.58 * uSilverLining) + silver) * powder;

  // Deep sculptural 3D ambient shading: bright sunlit tops vs cool-violet / slate underbellies
  float ambOcc = mix(0.24, 1.0, smoothstep(0.0, 0.82, hFrac)) * exp(-tau * 0.22);
  vec3 ambient = mix(ambBot * 0.70, ambTop * 1.08, smoothstep(0.08, 0.86, hFrac)) * ambOcc;

  return directLight + ambient;
}

// High-altitude 9.5 km icy Cirrus Uncinus wisps layered above the main 3D cloud slab
void compositeCirrusLayer(vec3 ro, vec3 rd, vec3 lightDir, vec3 lightCol, vec3 ambTop, float cosTheta, inout vec3 accumLight, inout float trans) {
  if (uCirrusWeight <= 0.02 || uCloudCoverage <= 0.03 || rd.y < 0.015) return;
  vec2 hit = intersectShell(ro, rd, R_EARTH + 9.8);
  if (hit.y <= 0.0) return;
  vec3 p = ro + rd * hit.y;
  vec2 cUv = p.xz * 0.019 + uCloudWindOffset * 0.024;
  float c1 = texture(uWeatherTex, cUv).a;
  float c2 = texture(uWeatherTex, cUv * 2.3 - vec2(0.17, 0.31)).a;
  float cDens = smoothstep(0.42 - uCloudCoverage * 0.25, 0.92, c1 * 0.72 + c2 * 0.42) * uCirrusWeight * smoothstep(0.015, 0.14, rd.y);
  if (cDens <= 0.002) return;

  float alpha = clamp(cDens * 0.46, 0.0, 0.72);
  float phase = mix(0.55, 1.65, pow(max(cosTheta, 0.0), 4.0));
  vec3 col = lightCol * phase * 0.45 + ambTop * 0.65;
  // Distant aerial perspective fade on cirrus
  float distFade = exp(-hit.y * 0.0055);
  accumLight += trans * col * alpha * distFade;
  trans *= (1.0 - alpha * distFade * 0.65);
}

// Full 3D volumetric cloud integration along view ray rd (returns vec4(inScatteredRGB, transmittance))
vec4 traceVolumetricClouds(vec3 rd, float jitter) {
  if (rd.y < 0.002 || uCloudCoverage <= 0.01) {
    return vec4(0.0, 0.0, 0.0, 1.0);
  }

  vec3 ro = vec3(0.0, R_EARTH + 0.04, 0.0);
  vec2 hitBase = intersectShell(ro, rd, R_EARTH + uCloudBaseKm);
  vec2 hitTop  = intersectShell(ro, rd, R_EARTH + uCloudTopKm);

  float tStart = max(hitBase.y, 0.0);
  float maxSlabDist = mix(30.0, 38.0, uAnvilSpread);
  float tEnd = min(hitTop.y, tStart + maxSlabDist);
  if (tEnd <= tStart + 0.05) {
    return vec4(0.0, 0.0, 0.0, 1.0);
  }

  // Horizon perspective fade prevents aliasing right on the mathematical horizon
  float horizonFade = smoothstep(0.002, 0.048, rd.y);
  if (horizonFade <= 0.002) {
    return vec4(0.0, 0.0, 0.0, 1.0);
  }

  // Active light source: reddened Hillaire sun in daytime/twilight, silver moon at night!
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  bool isNightLight = uNightFactor > 0.68;
  vec3 lightDir = isNightLight ? moonDir : sunDir;

  vec3 sunTrans = sampleHillaireTransmittance(uTransmittanceTex, 2.0, max(sunDir.y, -0.05));
  float sunVis = smoothstep(-0.075, 0.025, sunDir.y);
  vec3 sunCol = sunTrans * 8.6 * sunVis;
  float moonVis = smoothstep(-0.04, 0.08, moonDir.y);
  vec3 moonCol = vec3(0.62, 0.76, 1.0) * (0.04 + 0.68 * uMoonIllum) * moonVis * uNightFactor;
  vec3 lightCol = isNightLight ? moonCol : (sunCol + moonCol * 0.35);

  vec3 skyZenith = sampleHillaireSky(uSkyViewTex, vec3(0.0, 1.0, 0.0));
  vec3 skyHoriz  = sampleHillaireSky(uSkyViewTex, normalize(vec3(rd.x, 0.05, rd.z)));
  vec3 ambTop = skyZenith * 0.72 + vec3(0.008, 0.014, 0.028) * uNightFactor;
  vec3 ambBot = mix(skyHoriz * 0.58, skyZenith * 0.25, 0.42) + vec3(0.005, 0.010, 0.020) * uNightFactor;

  float cosTheta = dot(rd, lightDir);
  #ifdef SEASIDE_TWILIGHT
  if (tw[0].w > 0.0) {
    ambTop = tw[6].rgb;
    ambBot = tw[6].rgb * vec3(0.34, 0.40, 0.5);
  }
  #endif
  int steps = uMaxSteps;
  float totalSpan = tEnd - tStart;

  // Adaptive 2-tier empty-space-skipping + half-step surface backtrack (Nubis / Frostbite standard):
  // Skips empty sky cheaply at coarseDt, then switches to 2.5x finer fineDt right on cloud surfaces
  // to completely eliminate concentric raymarch slice ripples!
  float fineDt = max(totalSpan / float(steps * 2), 0.035);
  float coarseDt = fineDt * 2.5;

  vec3 accumLight = vec3(0.0);
  float trans = 1.0;
  float weightedDist = 0.0;
  float weightSum = 0.0;

  float t = tStart + jitter * coarseDt;
  bool inCloud = false;
  int emptyCount = 0;

  for (int i = 0; i < 96; i++) {
    if (t >= tEnd || trans < 0.015) break;

    if (!inCloud) {
      vec3 p = ro + rd * t;
      float hFrac = 0.0;
      float precip = 0.3;
      float coarseDens = sampleCloudDensity(p, false, hFrac, precip);
      if (coarseDens > 0.0015) {
        // Backtrack to catch exact cloud boundary at fine resolution (eliminates entry slice step!)
        t = max(tStart + jitter * fineDt, t - coarseDt * 0.72);
        inCloud = true;
        emptyCount = 0;
        continue;
      }
      t += coarseDt;
    } else {
      float dt = min(fineDt, tEnd - t);
      vec3 p = ro + rd * (t + dt * 0.5);
      float hFrac = 0.0;
      float precip = 0.3;
      float dens = sampleCloudDensity(p, true, hFrac, precip);
      if (dens > 0.0015) {
        emptyCount = 0;
        float sigma = dens * 1.72;
        float stepTrans = exp(-sigma * dt);
        #ifdef SEASIDE_TWILIGHT
        if (tw[0].w > 0.0) lightCol = mix(tw[2].rgb, tw[3].rgb, hFrac);
        #endif
        vec3 lum = marchCloudLighting(p, lightDir, lightCol, ambTop, ambBot, cosTheta, hFrac, dens, precip, dt);
        vec3 stepScatter = lum * (1.0 - stepTrans);
        accumLight += trans * stepScatter;
        weightedDist += t * (trans * (1.0 - stepTrans));
        weightSum += trans * (1.0 - stepTrans);
        trans *= stepTrans;
      } else {
        emptyCount++;
        if (emptyCount >= 3) {
          inCloud = false;
          emptyCount = 0;
        }
      }
      t += fineDt;
    }
  }

  // Layer high-altitude cirrus wisps behind the cumulus deck
  #ifdef SEASIDE_TWILIGHT
  if (tw[0].w > 0.0) {
    vec4 upper = upperLayers(rd, uTime, 0.005);
    accumLight += trans * upper.rgb;
    trans *= upper.a;
  } else
  #endif
  compositeCirrusLayer(ro, rd, lightDir, lightCol, ambTop, cosTheta, accumLight, trans);

  // Physical aerial perspective blending distant clouds into Hillaire horizon haze
  if (weightSum > 0.001) {
    float avgDistKm = weightedDist / weightSum;
    float aerial = 1.0 - exp(-avgDistKm * 0.012);
    vec3 inScatterHaze = sampleHillaireSky(uSkyViewTex, rd);
    #ifdef SEASIDE_TWILIGHT
    if (tw[0].w > 0.0) inScatterHaze = tw[4].rgb;
    #endif
    accumLight = mix(accumLight, inScatterHaze * (1.0 - trans), aerial * 0.52);
  }

  // Smooth horizon attenuation so cloud layer dissolves gracefully into distant horizon mist
  float finalTrans = mix(1.0, trans, horizonFade);
  vec3 finalLight = accumLight * horizonFade;
  return vec4(finalLight, finalTrans);
}
`;

const CLOUD_VIEWPORT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform mat4 uInvProj;
uniform mat4 uInvViewRot;
uniform vec2 uViewportRes;
uniform float uFramePhase;

${HILLAIRE_SKY_LOOKUP_GLSL}
${VOLUMETRIC_CLOUD_CORE_GLSL}

// Spatio-temporal Interleaved Gradient Noise (Jorge Jimenez + Golden Ratio temporal sequence)
float ignTemporal(vec2 p, float phase) {
  return fract(52.9829189 * fract(dot(p + vec2(5.588238 * phase, 7.131912 * phase), vec2(0.06711056, 0.00583715))) + phase * 0.61803398875);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 viewPos = uInvProj * vec4(ndc, 1.0, 1.0);
  vec3 rd = normalize((uInvViewRot * vec4(normalize(viewPos.xyz), 0.0)).xyz);

  float jitter = ignTemporal(gl_FragCoord.xy, uFramePhase);
  #ifdef SEASIDE_TWILIGHT
  if (tw[0].w > 0.0) rd = foldedRay(rd, tw[0].xyz, tw[7], tw[9]);
  #endif
  fragColor = traceVolumetricClouds(rd, jitter);
}
`;

const SKY_ENVMAP_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

${HILLAIRE_SKY_LOOKUP_GLSL}
${VOLUMETRIC_CLOUD_CORE_GLSL}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 sampleEnvStars(vec3 d) {
  if (uNightFactor <= 0.05 || d.y < 0.03) return vec3(0.0);
  vec2 cell = floor(d.xz / (d.y + 0.14) * 120.0);
  vec2 f = fract(d.xz / (d.y + 0.14) * 120.0) - 0.5;
  float h = hash21(cell);
  if (h < 0.972) return vec3(0.0);
  float core = smoothstep(0.24, 0.02, length(f));
  vec3 tint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.92, 0.80), fract(h * 37.3));
  return tint * core * uNightFactor * smoothstep(0.03, 0.22, d.y) * 1.4;
}

void main() {
  // Upper-hemisphere equirectangular mapping (u = azimuth [-pi, pi], v = elevation [0, pi/2])
  float az = (vUv.x - 0.5) * 6.28318530718;
  float el = max(vUv.y, 0.002) * 1.57079632679;
  float cosEl = cos(el);
  vec3 rd = normalize(vec3(sin(az) * cosEl, sin(el), -cos(az) * cosEl));

  vec3 sky = sampleHillaireSky(uSkyViewTex, rd);
  // Subtle midnight blue astronomical sky floor + stars + lunar aureole
  sky += vec3(0.005, 0.011, 0.026) * uNightFactor * (0.4 + 0.6 * (1.0 - rd.y));
  sky += sampleEnvStars(rd);

  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  float sunCos = max(dot(rd, sunDir), 0.0);
  float moonCos = max(dot(rd, moonDir), 0.0);

  // Soft solar & orbiting lunar reflection aureoles (sharp GGX handles pinpoint glint separately)
  vec3 sunTrans = sampleHillaireTransmittance(uTransmittanceTex, 0.05, max(sunDir.y, -0.05));
  sky += sunTrans * pow(sunCos, 90.0) * 2.2 * smoothstep(-0.06, 0.02, sunDir.y);
  float moonVis = smoothstep(-0.03, 0.06, moonDir.y);
  sky += vec3(0.72, 0.84, 1.0) * (pow(moonCos, 160.0) * 1.6 + pow(moonCos, 14.0) * 0.07) * (0.04 + 0.96 * uMoonIllum) * moonVis * uNightFactor;

  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec4 cloud = traceVolumetricClouds(rd, jitter);
  vec3 col = sky * cloud.a + cloud.rgb;

  fragColor = vec4(col, 1.0);
}
`;

const CLOUD_TEMPORAL_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uCloudTex;
uniform sampler2D uHistoryTex;
uniform vec2 uTexelSize;
uniform mat4 uInvProj;
uniform mat4 uInvViewRot;
uniform mat4 uPrevViewProjRot;
uniform float uHistoryBlend;

// Combined 9-tap spatial denoise + camera-reprojected temporal variance-clamped accumulation:
// Averages multiple golden-ratio raymarch offsets per pixel -> silky-smooth zero-ripple volumetric clouds!
void main() {
  vec4 s0 = texture(uCloudTex, vUv);
  vec4 s1 = texture(uCloudTex, vUv + vec2( uTexelSize.x,  0.0));
  vec4 s2 = texture(uCloudTex, vUv + vec2(-uTexelSize.x,  0.0));
  vec4 s3 = texture(uCloudTex, vUv + vec2( 0.0,  uTexelSize.y));
  vec4 s4 = texture(uCloudTex, vUv + vec2( 0.0, -uTexelSize.y));
  vec4 s5 = texture(uCloudTex, vUv + vec2( uTexelSize.x,  uTexelSize.y));
  vec4 s6 = texture(uCloudTex, vUv + vec2(-uTexelSize.x,  uTexelSize.y));
  vec4 s7 = texture(uCloudTex, vUv + vec2( uTexelSize.x, -uTexelSize.y));
  vec4 s8 = texture(uCloudTex, vUv + vec2(-uTexelSize.x, -uTexelSize.y));

  vec4 curSmooth = (s0 * 4.0 + (s1 + s2 + s3 + s4) * 2.0 + (s5 + s6 + s7 + s8)) * (1.0 / 16.0);

  if (uHistoryBlend <= 0.01) {
    fragColor = curSmooth;
    return;
  }

  // Reproject world sky ray into previous frame clip coordinates
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 viewPos = uInvProj * vec4(ndc, 1.0, 1.0);
  vec3 rd = normalize((uInvViewRot * vec4(normalize(viewPos.xyz), 0.0)).xyz);
  vec4 prevClip = uPrevViewProjRot * vec4(rd, 1.0);
  vec2 prevUv = (prevClip.xy / max(prevClip.w, 1e-4)) * 0.5 + 0.5;

  if (prevClip.w <= 0.0 || prevUv.x <= 0.002 || prevUv.x >= 0.998 || prevUv.y <= 0.002 || prevUv.y >= 0.998) {
    fragColor = curSmooth;
    return;
  }

  // 3x3 neighborhood variance-clamped AABB prevents ghosting during fast wind or orbit
  vec4 m1 = (s0 + s1 + s2 + s3 + s4 + s5 + s6 + s7 + s8) * (1.0 / 9.0);
  vec4 m2 = (s0*s0 + s1*s1 + s2*s2 + s3*s3 + s4*s4 + s5*s5 + s6*s6 + s7*s7 + s8*s8) * (1.0 / 9.0);
  vec4 sigma = sqrt(max(m2 - m1 * m1, vec4(0.0)));
  vec4 boxMin = m1 - sigma * 1.45;
  vec4 boxMax = m1 + sigma * 1.45;

  vec4 hist = clamp(texture(uHistoryTex, prevUv), boxMin, boxMax);
  fragColor = mix(curSmooth, hist, uHistoryBlend);
}
`;

/** Shared GLSL helper to sample the mipmapped 3D-cloud + Hillaire sky hemisphere envmap. */
export const SKY_ENVMAP_LOOKUP_GLSL = /* glsl */ `
vec2 dirToSkyEnvUv(vec3 dir) {
  vec3 d = normalize(dir);
  float az = atan(d.x, -d.z);
  float el = asin(clamp(d.y, 0.0, 1.0));
  return vec2(fract(az / 6.28318530718 + 0.5), clamp(el / 1.57079632679, 0.004, 0.996));
}
`;

export interface VolumetricCloudsOptions {
  readonly initialFormation?: CloudFormationId | undefined;
  readonly shapeSize?: number | undefined;
  readonly detailSize?: number | undefined;
  readonly weatherSize?: number | undefined;
  readonly envWidth?: number | undefined;
  readonly envHeight?: number | undefined;
  readonly skipViewportTargets?: boolean | undefined;
  readonly twilight?: boolean;
}

export interface VolumetricCloudsUpdateOptions {
  readonly skipViewportPass?: boolean | undefined;
  readonly twilight?: TwilightFrame | undefined;
  readonly envRefreshInterval?: number | undefined;
  readonly envMaxSteps?: number | undefined;
}

export class VolumetricCloudsGpuEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly quadScene: THREE.Scene;
  private readonly quadCamera: THREE.OrthographicCamera;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly quadMesh: THREE.Mesh;

  readonly shape3DTex: THREE.Data3DTexture;
  readonly detail3DTex: THREE.Data3DTexture;
  readonly weatherTex: THREE.DataTexture;
  private readonly weatherRgba: Uint8Array;
  private readonly weatherSize: number;
  private readonly skipViewportTargets: boolean;
  private lastFormation: CloudFormationId | null = null;

  private readonly cloudRawRT: THREE.WebGLRenderTarget;
  private readonly cloudHistoryRTs: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private historyWriteIdx: 0 | 1 = 0;
  private historyValid = false;
  private lastHistoryKey = "";
  private readonly twilightBuffer?: TwilightGlBuffer;
  readonly twilightUniforms?: {
    tw: { value: Float32Array };
    uTwilightTable: { value: THREE.DataTexture };
  };
  private readonly prevViewProjRot = new THREE.Matrix4();
  private readonly tmpViewRot = new THREE.Matrix4();
  readonly skyEnvRT: THREE.WebGLRenderTarget;

  private readonly cloudViewMat: THREE.ShaderMaterial;
  private readonly cloudTemporalMat: THREE.ShaderMaterial;
  private readonly skyEnvMat: THREE.ShaderMaterial;

  private viewW = 512;
  private viewH = 288;
  private frameCounter = 0;
  private envFrameCounter = 0;

  get cloudViewRT(): THREE.WebGLRenderTarget {
    return this.cloudHistoryRTs[this.historyWriteIdx];
  }

  constructor(
    renderer: THREE.WebGLRenderer,
    viewportW: number,
    viewportH: number,
    opts?: VolumetricCloudsOptions,
  ) {
    this.renderer = renderer;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const hasFloat = Boolean(
      renderer.capabilities.isWebGL2 &&
        (gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")),
    );
    const texType = hasFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const shapeSize = opts?.shapeSize ?? 48;
    const detailSize = opts?.detailSize ?? 24;
    const weatherSize = opts?.weatherSize ?? 192;
    const initialFormation = opts?.initialFormation ?? "towering-cumulonimbus";
    const envWidth = opts?.envWidth ?? 256;
    const envHeight = opts?.envHeight ?? 128;
    this.weatherSize = weatherSize;
    this.skipViewportTargets = Boolean(opts?.skipViewportTargets);

    // 1. One-time cached deterministic 3D Perlin-Worley + 3D Worley Detail volume textures
    this.shape3DTex = createBaseShape3DTexture(shapeSize);
    this.detail3DTex = createDetail3DTexture(detailSize);

    this.weatherRgba = new Uint8Array(weatherSize * weatherSize * 4);
    copyCachedWeatherMap(initialFormation, this.weatherRgba, weatherSize);
    this.lastFormation = initialFormation;
    this.weatherTex = new THREE.DataTexture(
      this.weatherRgba,
      weatherSize,
      weatherSize,
      THREE.RGBAFormat,
    );
    this.weatherTex.minFilter = THREE.LinearFilter;
    this.weatherTex.magFilter = THREE.LinearFilter;
    this.weatherTex.wrapS = THREE.RepeatWrapping;
    this.weatherTex.wrapT = THREE.RepeatWrapping;
    this.weatherTex.needsUpdate = true;

    this.viewW = this.skipViewportTargets ? 4 : Math.max(128, Math.round(viewportW * 0.72));
    this.viewH = this.skipViewportTargets ? 4 : Math.max(72, Math.round(viewportH * 0.72));

    const viewRtOpts: THREE.RenderTargetOptions = {
      type: texType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.cloudRawRT = new THREE.WebGLRenderTarget(this.viewW, this.viewH, viewRtOpts);
    this.cloudHistoryRTs = [
      new THREE.WebGLRenderTarget(this.viewW, this.viewH, viewRtOpts),
      new THREE.WebGLRenderTarget(this.viewW, this.viewH, viewRtOpts),
    ];

    // Real-time mipmapped upper-hemisphere HDR sky + 3D cloud reflection map!
    this.skyEnvRT = new THREE.WebGLRenderTarget(envWidth, envHeight, {
      type: texType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: true,
    });

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    const defines = opts?.twilight ? { SEASIDE_TWILIGHT: 1 } : {};
    if (opts?.twilight) {
      const buffer = new TwilightGlBuffer();
      const texture = new THREE.DataTexture(
        buffer.table, TwilightGlBuffer.width, 1, THREE.RGBAFormat, THREE.FloatType,
      );
      texture.needsUpdate = true;
      this.twilightBuffer = buffer;
      this.twilightUniforms = { tw: { value: buffer.header }, uTwilightTable: { value: texture } };
    }
    const makeSharedUniforms = () => ({
      ...this.twilightUniforms,
      uShape3DTex: { value: this.shape3DTex },
      uDetail3DTex: { value: this.detail3DTex },
      uWeatherTex: { value: this.weatherTex },
      uSkyViewTex: { value: null as THREE.Texture | null },
      uTransmittanceTex: { value: null as THREE.Texture | null },
      uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
      uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
      uMoonIllum: { value: 0.2 },
      uNightFactor: { value: 0 },
      uRainAmount: { value: 0 },
      uCloudBaseKm: { value: 0.8 },
      uCloudTopKm: { value: 7.8 },
      uWeatherScale: { value: 0.036 },
      uShapeFreq: { value: 0.19 },
      uDetailFreq: { value: 1.25 },
      uAnvilSpread: { value: 0.92 },
      uStratusFactor: { value: 0.05 },
      uCirrusWeight: { value: 0.48 },
      uCloudCoverage: { value: 0.58 },
      uCloudDensity: { value: 1.38 },
      uCloudErosion: { value: 0.58 },
      uSilverLining: { value: 1.55 },
      uCloudWindOffset: { value: new THREE.Vector2(0, 0) },
      uUpdraftOffset: { value: 0 },
      uMaxSteps: { value: 32 },
      uTime: { value: 0 },
    });

    this.cloudViewMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      defines,
      fragmentShader: CLOUD_VIEWPORT_FRAG,
      uniforms: {
        ...makeSharedUniforms(),
        uInvProj: { value: new THREE.Matrix4() },
        uInvViewRot: { value: new THREE.Matrix4() },
        uViewportRes: { value: new THREE.Vector2(this.viewW, this.viewH) },
        uFramePhase: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.cloudTemporalMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: CLOUD_TEMPORAL_FRAG,
      uniforms: {
        uCloudTex: { value: this.cloudRawRT.texture },
        uHistoryTex: { value: this.cloudHistoryRTs[0].texture },
        uTexelSize: { value: new THREE.Vector2(1 / this.viewW, 1 / this.viewH) },
        uInvProj: { value: new THREE.Matrix4() },
        uInvViewRot: { value: new THREE.Matrix4() },
        uPrevViewProjRot: { value: new THREE.Matrix4() },
        uHistoryBlend: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.skyEnvMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: SKY_ENVMAP_FRAG,
      uniforms: makeSharedUniforms(),
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.cloudViewMat);
    this.quadScene.add(this.quadMesh);
  }

  resize(viewportW: number, viewportH: number, quality: LeonidaOceanParams["cloudQuality"]): void {
    if (this.skipViewportTargets) return;
    const scale = quality === "ultra" ? 0.92 : quality === "balanced" ? 0.68 : 0.48;
    const w = Math.max(128, Math.round(viewportW * scale));
    const h = Math.max(72, Math.round(viewportH * scale));
    if (w === this.viewW && h === this.viewH) return;
    this.viewW = w;
    this.viewH = h;
    this.cloudRawRT.setSize(w, h);
    this.cloudHistoryRTs[0].setSize(w, h);
    this.cloudHistoryRTs[1].setSize(w, h);
    this.historyValid = false;
    this.cloudViewMat.uniforms.uViewportRes!.value.set(w, h);
    this.cloudTemporalMat.uniforms.uTexelSize!.value.set(1 / w, 1 / h);
  }

  getWindOffset(timeSec: number, params: LeonidaOceanParams): readonly [number, number] {
    // Physical wind-coupled advection strictly aligned with ocean wind vector!
    const wRad = (params.windAngleDeg * Math.PI) / 180;
    const spd = (0.025 + params.windSpeedMps * 0.015) * params.cloudWindSpeed;
    return [Math.cos(wRad) * timeSec * spd, Math.sin(wRad) * timeSec * spd];
  }

  update(
    camera: THREE.PerspectiveCamera,
    params: LeonidaOceanParams,
    timeSec: number,
    skyViewTex: THREE.Texture,
    transmittanceTex: THREE.Texture,
    forceEnvRefresh: boolean,
    updateOpts?: VolumetricCloudsUpdateOptions,
  ): void {
    if (params.cloudFormation !== this.lastFormation) {
      this.lastFormation = params.cloudFormation;
      copyCachedWeatherMap(params.cloudFormation, this.weatherRgba, this.weatherSize);
      this.weatherTex.needsUpdate = true;
      forceEnvRefresh = true;
    }

    const skipViewportPass = this.skipViewportTargets || Boolean(updateOpts?.skipViewportPass);
    const envRefreshInterval = Math.max(1, Math.floor(updateOpts?.envRefreshInterval ?? 2));
    const envMaxSteps = Math.max(8, Math.floor(updateOpts?.envMaxSteps ?? 20));

    const twilight = updateOpts?.twilight;
    // The ocean reads these bindings even when Cloud Lab renders the sky.
    this.twilightBuffer?.update(twilight);
    if (twilight && this.twilightUniforms) this.twilightUniforms.uTwilightTable.value.needsUpdate = true;
    if (twilight && skipViewportPass) return; // Reflect the actual Cloud Lab sky instead.
    const solar = evaluateSolarState(params);
    const prof = CLOUD_FORMATION_PROFILES[params.cloudFormation];
    const [wx, wz] = this.getWindOffset(timeSec, params);
    const viewSteps =
      params.cloudQuality === "ultra" ? 48 : params.cloudQuality === "balanced" ? 36 : 14;

    // Detect abrupt parameter jumps (preset/slider scrub) so temporal history resets cleanly with zero ghosting
    const histKey = `${params.cloudFormation}|${params.timeOfDayHours.toFixed(2)}|${params.cloudCoverage.toFixed(2)}|${params.cloudDensity.toFixed(2)}|${params.cloudHeightScale.toFixed(2)}|${params.rainAmount.toFixed(2)}`;
    if (histKey !== this.lastHistoryKey || (twilight && forceEnvRefresh)) {
      this.lastHistoryKey = histKey;
      this.historyValid = false;
    }

    const topKm = prof.baseKm + (prof.topKm - prof.baseKm) * params.cloudHeightScale;

    const syncCommon = (mat: THREE.ShaderMaterial, steps: number) => {
      mat.uniforms.uSkyViewTex!.value = skyViewTex;
      mat.uniforms.uTransmittanceTex!.value = transmittanceTex;
      const sun = twilight?.sunDir ?? solar.sunDir;
      mat.uniforms.uSunDir!.value.set(sun[0], sun[1], sun[2]);
      mat.uniforms.uMoonDir!.value.set(solar.moonDir[0], solar.moonDir[1], solar.moonDir[2]);
      mat.uniforms.uMoonIllum!.value = solar.moonIllumination;
      mat.uniforms.uNightFactor!.value = twilight ? 0 : solar.nightFactor;
      mat.uniforms.uRainAmount!.value = params.rainAmount;
      mat.uniforms.uCloudBaseKm!.value = Math.max(0.55, prof.baseKm - params.rainAmount * 0.25);
      mat.uniforms.uCloudTopKm!.value = topKm;
      mat.uniforms.uWeatherScale!.value = prof.weatherScale;
      mat.uniforms.uShapeFreq!.value = prof.shapeFreq;
      mat.uniforms.uDetailFreq!.value = prof.detailFreq;
      mat.uniforms.uAnvilSpread!.value = prof.anvilSpread;
      mat.uniforms.uStratusFactor!.value = prof.stratusFactor;
      mat.uniforms.uCirrusWeight!.value = prof.cirrusWeight;
      mat.uniforms.uCloudCoverage!.value = params.cloudCoverage + (twilight ? (twilight.uniforms[11]! - 0.44) * 0.62 : 0);
      mat.uniforms.uCloudDensity!.value = params.cloudDensity * prof.densityBias;
      mat.uniforms.uCloudErosion!.value = params.cloudErosion;
      mat.uniforms.uSilverLining!.value = params.cloudSilverLining;
      mat.uniforms.uCloudWindOffset!.value.set(wx, wz);
      mat.uniforms.uUpdraftOffset!.value = timeSec * (0.008 + prof.anvilSpread * 0.014) * params.cloudWindSpeed;
      mat.uniforms.uMaxSteps!.value = steps;
      mat.uniforms.uTime!.value = timeSec;
    };

    // Both twilight renderers reflect their resolved viewport. Do not trace
    // a second cloud hemisphere, particularly on software WebGL.
    const shouldRefreshEnv = !twilight &&
      (forceEnvRefresh || this.envFrameCounter === 0 || this.envFrameCounter % envRefreshInterval === 0);
    this.envFrameCounter += 1;

    if (skipViewportPass && !shouldRefreshEnv) {
      return;
    }

    const prevTarget = this.renderer.getRenderTarget();
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;

    if (!skipViewportPass) {
      // 1. Render view-aligned 3D volumetric cloud buffer (`cloudRawRT`) with animated golden-ratio jitter
      this.frameCounter = (this.frameCounter + 1) % 64;
      syncCommon(this.cloudViewMat, viewSteps);
      const invProj = (this.cloudViewMat.uniforms.uInvProj!.value as THREE.Matrix4)
        .copy(camera.projectionMatrix)
        .invert();
      const invViewRot = this.cloudViewMat.uniforms.uInvViewRot!.value as THREE.Matrix4;
      invViewRot.copy(camera.matrixWorld);
      invViewRot.setPosition(0, 0, 0);
      this.cloudViewMat.uniforms.uFramePhase!.value = this.frameCounter;

      this.quadMesh.material = this.cloudViewMat;
      this.renderer.setRenderTarget(this.cloudRawRT);
      this.renderer.render(this.quadScene, this.quadCamera);

      // 2. Combined 9-tap spatial denoise + camera-reprojected temporal variance-clamped accumulation
      const readIdx: 0 | 1 = this.historyWriteIdx;
      const writeIdx: 0 | 1 = readIdx === 0 ? 1 : 0;
      this.cloudTemporalMat.uniforms.uCloudTex!.value = this.cloudRawRT.texture;
      this.cloudTemporalMat.uniforms.uHistoryTex!.value = this.cloudHistoryRTs[readIdx].texture;
      (this.cloudTemporalMat.uniforms.uInvProj!.value as THREE.Matrix4).copy(invProj);
      (this.cloudTemporalMat.uniforms.uInvViewRot!.value as THREE.Matrix4).copy(invViewRot);
      (this.cloudTemporalMat.uniforms.uPrevViewProjRot!.value as THREE.Matrix4).copy(this.prevViewProjRot);
      this.cloudTemporalMat.uniforms.uHistoryBlend!.value = this.historyValid ? 0.80 : 0.0;

      this.quadMesh.material = this.cloudTemporalMat;
      this.renderer.setRenderTarget(this.cloudHistoryRTs[writeIdx]);
      this.renderer.render(this.quadScene, this.quadCamera);
      this.historyWriteIdx = writeIdx;
      this.historyValid = true;

      // Save current rotation-only ViewProj for next frame's reprojection
      this.tmpViewRot.copy(camera.matrixWorldInverse);
      this.tmpViewRot.setPosition(0, 0, 0);
      this.prevViewProjRot.multiplyMatrices(camera.projectionMatrix, this.tmpViewRot);
    }

    // 3. Render mipmapped sky+3D-cloud reflection hemisphere (`skyEnvRT`)
    if (shouldRefreshEnv) {
      syncCommon(this.skyEnvMat, envMaxSteps);
      this.quadMesh.material = this.skyEnvMat;
      this.renderer.setRenderTarget(this.skyEnvRT);
      this.renderer.render(this.quadScene, this.quadCamera);
    }

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.autoClear = prevAutoClear;
  }

  dispose(): void {
    this.twilightUniforms?.uTwilightTable.value.dispose();
    this.shape3DTex.dispose();
    this.detail3DTex.dispose();
    this.weatherTex.dispose();
    this.cloudRawRT.dispose();
    this.cloudHistoryRTs[0].dispose();
    this.cloudHistoryRTs[1].dispose();
    this.skyEnvRT.dispose();
    this.quadGeo.dispose();
    this.cloudViewMat.dispose();
    this.cloudTemporalMat.dispose();
    this.skyEnvMat.dispose();
  }
}
