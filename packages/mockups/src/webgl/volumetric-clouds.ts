/**
 * Real-time volumetric cloud & atmospheric scattering renderer for WebGL 2,
 * adapted from Cloud Lab (https://github.com/lovisdotio/cloud-lab) for the
 * Vapor Town 3D coastal seascape.
 *
 * Pipeline (heavy stages bake once per cloud/mood change, never per frame):
 *  1. GPU-baked 96^3 (48^3 on software WebGL) tileable FBM + 3-freq Worley
 *     noise volume (zero binary assets).
 *  2. CPU smooth-union ellipsoidal SDF scaffold (Cumulus & Stratocumulus).
 *  3. GPU 4-slice MRT eroded density volume (RG8 + mipmaps).
 *  4. GPU 4-slice MRT 3D lighting & visibility cache (RGBA8 + mipmaps):
 *     R = sun/moon optical depth cone (even in clear air for 3D shafts),
 *     G = upper sky ambient occlusion cone,
 *     B = illuminated mass (sampled at mip 2.0 & 3.6 for multi-bounce fill),
 *     A = lower/side hemisphere ocean-bounce visibility.
 *  5. Adaptive half-res raymarch with Wrenninge multi-order anisotropic
 *     scattering, 4-lobe Henyey-Greenstein phase, selenographic Moon + Milky
 *     Way behind the clouds at night, temporal accumulation, and radial
 *     transmittance light shafts.
 */

import * as THREE from "three";
import { buildCloudScaffold as buildCoastalScaffold } from "@vaportown/seascape/cloud-lab-forms";
import { TwilightGlBuffer, type TwilightFrame } from "@vaportown/seascape/twilight";
import { TWILIGHT_CLOUD_GLSL, TWILIGHT_SKY_GLSL } from "@vaportown/seascape/twilight-shaders";
import type { CloudLightingRig, CloudPresetId } from "./seascape-sim.js";

export type { CloudLightingRig, CloudPresetId };

export interface CloudRenderParams {
  readonly preset: CloudPresetId;
  readonly seed: number;
  readonly lightDir: THREE.Vector3; // Unit vector in Three.js world space (+X right, +Y up, -Z forward)
  readonly moonDir: THREE.Vector3;
  readonly moonSunDir: THREE.Vector3;
  readonly poleDir: THREE.Vector3;
  readonly celToWorld: THREE.Matrix3;
  readonly rig: CloudLightingRig;
  readonly twilight?: TwilightFrame | undefined;
  readonly resetHistory?: boolean;
  readonly nightFactor: number;
  readonly darkClarity: number;
  readonly windSpeed: number;
  readonly seconds: number;
}

export interface CloudFormSpec {
  readonly kind: 0 | 5;
  readonly label: string;
  readonly span: readonly [number, number, number];
  readonly center: number;
  readonly extinction: number;
  readonly erosion: number;
  readonly density: number;
  readonly eyeY: number;
  readonly eyeZ: number;
  readonly shear: number;
  readonly lift: number;
  readonly swirl: number;
}

export const CLOUD_PRESETS: Record<CloudPresetId, CloudFormSpec> = {
  cumulus: {
    kind: 0,
    label: "Cumulus",
    span: [22.0, 8.2, 16.0],
    center: 2.35,
    extinction: 13.5,
    erosion: 1.48,
    density: 0.92,
    eyeY: 0.62,
    eyeZ: -12.8,
    shear: 0.36,
    lift: 0.55,
    swirl: 0.32,
  },
  stratocumulus: {
    kind: 5,
    label: "Marine Deck",
    span: [22.0, 6.4, 22.0],
    center: 3.1,
    extinction: 10.5,
    erosion: 1.42,
    density: 0.9,
    eyeY: 0.35,
    eyeZ: 0.0,
    shear: 0.42,
    lift: 0.32,
    swirl: 0.24,
  },
};

export const CLOUD_PRESET_ORDER: readonly CloudPresetId[] = [
  "cumulus",
  "stratocumulus",
];

// ---------------------------------------------------------------------------
// Pure CPU deterministic scaffold builder (exact Cloud Lab forms.mjs math)
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let v = Math.imul(n ^ (n >>> 15), 1 | n);
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CloudScaffoldData {
  readonly data: Uint8Array;
  readonly offset: readonly [number, number, number];
  readonly grid: readonly [number, number, number];
}

export function buildCloudScaffold(
  preset: CloudPresetId,
  seed: number,
  grid: readonly [number, number, number] = [112, 80, 112],
): CloudScaffoldData {
  const spec = CLOUD_PRESETS[preset];
  const [nx, ny, nz] = grid;
  const data = new Uint8Array(nx * ny * nz);
  const [sx, sy, sz] = [
    nx / spec.span[0],
    ny / spec.span[1],
    nz / spec.span[2],
  ];
  const center = spec.center;

  function puff(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    k = 0.095,
  ): void {
    const r = Math.min(rx, ry, rz);
    const gain = 127.5 / 0.84;
    const rel = 1 + Math.min(0.86, 0.49 / r);
    const cx = x * sx + nx * 0.5 - 0.5;
    const cy = (y - center) * sy + ny * 0.5 - 0.5;
    const cz = z * sz + nz * 0.5 - 0.5;
    const ax = rx * sx;
    const ay = ry * sy;
    const az = rz * sz;
    const x0 = Math.max(0, Math.floor(cx - ax * rel));
    const x1 = Math.min(nx, Math.ceil(cx + ax * rel) + 1);
    const y0 = Math.max(0, Math.floor(cy - ay * rel));
    const y1 = Math.min(ny, Math.ceil(cy + ay * rel) + 1);
    const z0 = Math.max(0, Math.floor(cz - az * rel));
    const z1 = Math.min(nz, Math.ceil(cz + az * rel) + 1);
    const width = k * gain;
    const rel2 = rel * rel;
    for (let l = z0; l < z1; l++) {
      const dz = ((l - cz) / az) ** 2;
      for (let j = y0; j < y1; j++) {
        const d = dz + ((j - cy) / ay) ** 2;
        if (d > rel2) continue;
        let idx = (l * ny + j) * nx + x0;
        for (let m = x0; m < x1; m++, idx++) {
          const dist = d + ((m - cx) / ax) ** 2;
          if (dist > rel2) continue;
          const v = 127.5 + gain * r * (1 - Math.sqrt(dist));
          const b = data[idx]!;
          const t = Math.max(0, width - Math.abs(b - v));
          data[idx] = Math.min(255, Math.max(v, b) + (0.25 * t * t) / width + 0.5);
        }
      }
    }
  }

  const rand = mulberry32(seed);
  const jitter = (amount: number): number => (2 * rand() - 1) * amount;
  const offset: readonly [number, number, number] = [rand(), rand(), rand()];

  if (preset === "cumulus") {
    const tilt = jitter(0.17);
    const crown = jitter(0.42);
    const head = (
      x: number,
      y: number,
      z: number,
      r: number,
      h: number,
      d: number,
      n: number,
    ): void => {
      puff(x, y, z, r, h, d);
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        const v = rand() * 1.44 - 0.52;
        const u = Math.sqrt(Math.max(0, 1 - v * v));
        const size = 0.19 + rand() * 0.34;
        const spread = 1 - size * 0.67 + rand() * 0.23;
        const b = r * size;
        puff(
          x + r * spread * u * Math.cos(a),
          y + h * v * spread,
          z + d * u * Math.sin(a) * spread,
          b,
          b * (0.78 + rand() * 0.51),
          b * (0.84 + rand() * 0.3),
          0.063,
        );
      }
    };
    puff(0, 0.48, 0.05, 2.9, 0.63, 1.63);
    for (let i = 0; i < 23; i++) {
      const x = jitter(3.12);
      const r = 0.38 + rand() * 0.65;
      const z = jitter(1.35) * Math.sqrt(Math.max(0, 1 - (x / 3.5) ** 2));
      puff(x, 0.32 + rand() * 0.28, z, r * 1.33, 0.36 + r * 0.25, r * 0.96);
    }
    const towers: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
      [-2.47, 0.84, 0.07, 0.83, 0.68, 0.83, 13],
      [-1.84, 1.27, 0.35, 0.85, 0.84, 0.89, 12],
      [-1.25, 1.18, -0.61, 0.77, 0.9, 0.83, 13],
      [-0.72, 1.87, 0.11, 1.16, 1.46, 1.15, 19],
      [-0.58, 3.0, 0.22, 1.02, 1.12, 0.97, 18],
      [0.47, 1.85, 0.43, 1.27, 1.54, 1.34, 18],
      [0.75, 2.78, 0.53, 0.86, 0.91, 0.98, 15],
      [0.17, 1.21, -1.03, 1.03, 1.14, 0.89, 17],
      [1.51, 1.5, -0.44, 1.06, 1.11, 0.96, 17],
      [2.3, 1.0, 0.3, 0.88, 0.89, 0.72, 14],
      [3.1, 0.6, 0.25, 0.62, 0.48, 0.57, 8],
      // Far-left coastal trade cumulus flanking the horizon
      [-6.8, 1.35, 1.8, 1.85, 0.92, 1.45, 12],
      [-7.6, 2.15, 1.6, 1.25, 0.88, 1.15, 10],
      // Right-horizon cumulus cluster balancing the open ocean sky
      [6.4, 1.55, 1.2, 2.15, 1.05, 1.65, 14],
      [5.2, 2.38, 1.0, 1.42, 1.08, 1.25, 12],
      [7.8, 2.05, 1.4, 1.35, 0.92, 1.18, 10],
      // High airy cloudlets bridging across the sky
      [3.2, 3.15, -1.4, 1.15, 0.55, 0.98, 7],
      [-4.1, 2.95, -1.1, 1.22, 0.58, 1.02, 7],
    ];
    for (const [x, y, z, r, h, d, n] of towers) {
      const s = 1 + jitter(0.135);
      head(
        x + jitter(0.23) + tilt * y,
        y + jitter(0.15) + crown * Math.max(0, y - 1) * 0.5,
        z + jitter(0.26),
        r * s,
        h * s,
        d * s,
        n,
      );
    }
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2;
      const b = 0.16 + 0.43 * rand();
      puff(
        3.57 * Math.cos(a) + jitter(0.46),
        rand() * 0.76,
        1.92 * Math.sin(a) + jitter(0.32),
        b,
        0.47 * b,
        b * 0.7,
      );
    }
  } else {
    // Stratocumulus: broken rows of shallow coastal cells with clear slots
    for (let i = -5; i <= 5; i++) {
      for (let j = -6; j <= 6; j++) {
        if (rand() < 0.21) continue;
        const x = i * 2.12 + jitter(0.73);
        const z = j * 1.86 + 0.48 * Math.sin(x * 0.92 + j * 0.8) + jitter(0.23);
        const r = 0.66 + rand() * 0.84;
        puff(x, 2.85 + jitter(0.16), z, 1.36 * r, 0.54 * r, 0.75 * r, 0.14);
        puff(x - 0.63, 2.96 + jitter(0.24), z + 0.16, r, 0.47 * r, 0.57 * r);
      }
    }
  }

  return { data, offset, grid };
}

// ---------------------------------------------------------------------------
// GLSL 300 es Shaders
// ---------------------------------------------------------------------------

const GLSL_HEADER = "#version 300 es\n";

const FULLSCREEN_VERT = `${GLSL_HEADER}
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}
`;

// GPU generator for the 96^3 (or 48^3) seamless tileable FBM + 3-freq Worley volume.
const NOISE_BAKE_FRAG = `${GLSL_HEADER}
precision highp float;
uniform vec3 texel;
uniform float slice;
layout(location = 0) out vec4 a;
layout(location = 1) out vec4 b;
layout(location = 2) out vec4 c;
layout(location = 3) out vec4 d;

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float tileValue(vec3 uvw, float period) {
  vec3 p = uvw * period;
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  vec3 i0 = mod(i, period);
  vec3 i1 = mod(i + 1.0, period);
  float n000 = hash13(vec3(i0.x, i0.y, i0.z));
  float n100 = hash13(vec3(i1.x, i0.y, i0.z));
  float n010 = hash13(vec3(i0.x, i1.y, i0.z));
  float n110 = hash13(vec3(i1.x, i1.y, i0.z));
  float n001 = hash13(vec3(i0.x, i0.y, i1.z));
  float n101 = hash13(vec3(i1.x, i0.y, i1.z));
  float n011 = hash13(vec3(i0.x, i1.y, i1.z));
  float n111 = hash13(vec3(i1.x, i1.y, i1.z));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

float tileWorley(vec3 uvw, float period) {
  vec3 p = uvw * period;
  vec3 cell = floor(p);
  vec3 f = fract(p);
  float minD2 = 1.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 off = vec3(float(x), float(y), float(z));
        vec3 nb = mod(cell + off, period);
        vec3 pt = off + hash33(nb + period * 1.37) - f;
        minD2 = min(minD2, dot(pt, pt));
      }
    }
  }
  return clamp(1.0 - sqrt(minD2), 0.0, 1.0);
}

vec4 evalNoise(vec3 uvw) {
  float fbm = 0.58 * tileValue(uvw, 4.0)
            + 0.25 * tileValue(uvw, 8.0)
            + 0.12 * tileValue(uvw, 16.0)
            + 0.05 * tileValue(uvw, 32.0);
  float w0 = tileWorley(uvw, 5.0);
  float w1 = tileWorley(uvw, 11.0);
  float w2 = tileWorley(uvw, 23.0);
  return vec4(fbm, w0, w1, w2);
}

void main() {
  vec3 v = vec3(gl_FragCoord.xy, slice + 0.5) * texel;
  a = evalNoise(v);
  v.z += texel.z; b = evalNoise(v);
  v.z += texel.z; c = evalNoise(v);
  v.z += texel.z; d = evalNoise(v);
}
`;

// Shared volume helpers (adapted directly from Cloud Lab volume.glsl)
const VOLUME_SHARED_GLSL = /* glsl */ `
precision highp float;
precision highp sampler3D;
precision highp sampler2D;

uniform sampler3D cells;
uniform sampler3D form;
uniform sampler3D field;
uniform sampler3D lighting;
uniform vec3 span;
uniform vec3 origin;
uniform vec3 offset;
uniform vec3 sun;
uniform float extinction;
uniform float erosion;
uniform int kind;

const vec3 UP = vec3(0.0, 1.0, 0.0);

bool blanket() { return kind == 5; }
float sat(float v) { return clamp(v, 0.0, 1.0); }
vec4 noise3(vec3 p) { return textureLod(cells, p + offset, 0.0); }
vec3 coord(vec3 p) { return (p - origin) / span + 0.5; }
vec3 world(vec3 uv) { return (uv - 0.5) * span + origin; }
float mask(float d) { return smoothstep(-0.045, 0.25, d); }
float cell(vec4 a) { return dot(a.gba, vec3(0.64, 0.265, 0.095)) - 0.485; }
float macro(vec3 p) { return (textureLod(form, coord(p), 0.0).x - 0.5) * 1.68; }

float structure(vec3 p) {
  float base = macro(p);
  if (base < -0.61) return -0.5;
  vec4 m = noise3(p * 0.077);
  vec4 a = noise3(0.147 * p + 0.064 * (m.brg - 0.5));
  vec4 b = noise3(0.359 * p + 0.046 * (a.rab - 0.5));
  vec4 c = noise3(0.782 * p + 0.041 * (b.rga - 0.5));

  vec3 q = p + 0.49 * (a.rbg - 0.5) + 0.28 * (m.gbr - 0.5);
  float d = macro(q);
  d += 0.58 * (m.r - 0.5) + 0.52 * cell(a) + 0.23 * (a.r - 0.5);
  d += erosion * (0.43 * cell(b) + 0.275 * cell(c) + 0.24 * (b.r - 0.5) - 0.045);

  if (kind != 0) {
    return min(d, (p.y - 1.75) + 0.08 + 0.14 * (m.g - 0.5) + 0.15 * cell(b));
  }
  // Dry air entrained between rising cumulus columns leaves connected clefts
  // that admit sunlight right through the middle of the formation.
  vec3 axis = vec3(
    0.48 + 0.27 * sin(1.8 * p.z + offset.y * 5.0),
    1.99 + 0.24 * sin(1.47 * p.z + 0.3) + 0.15 * p.x,
    0.0
  );
  vec2 gap = (p.xy - axis.xy) + 0.57 * (m.br - 0.5) + 0.33 * (a.rb - 0.5);
  float ch = length(gap * vec2(0.91, 1.24)) - 0.54 - 0.18 * sin(p.z * 2.1 + offset.x * 6.0);
  float cleft = length(vec2(p.y - axis.y + 0.26 * (a.g - 0.5), p.z - 0.6 * p.x + 0.34 * (m.r - 0.5))) - 0.48;
  d = min(d, min(ch, cleft) + 0.56 * (a.r - 0.5) + 0.31 * cell(b) + 0.17 * cell(c));
  // Condensation level flattens only the underside.
  d = min(d, p.y + 0.095 + 0.18 * (m.g - 0.5) + 0.11 * cell(b));
  return d;
}
`;

// Volume & lighting baker (exact Cloud Lab bake.glsl)
const BAKE_BODY_GLSL = /* glsl */ `
uniform vec3 texel;
uniform float slice;
layout(location = 0) out vec4 a;
layout(location = 1) out vec4 b;
layout(location = 2) out vec4 c;
layout(location = 3) out vec4 d;

#ifdef BUILD_FIELD
vec4 sampleVolume(vec3 uv) {
  float f = structure(world(uv));
  vec3 edge = abs(uv - 0.5);
  float wall = blanket() ? edge.y : max(max(edge.x, edge.z), edge.y);
  f = mix(f, -0.5, smoothstep(0.456, 0.498, wall));
  return vec4(sat(f + 0.5), mask(f), 0.0, 1.0);
}
#else
float densityAt(vec3 uv, float lod) {
  return textureLod(field, uv, lod).g;
}
vec4 sampleVolume(vec3 uv) {
  // Exponentially expanding light cone, evaluated even in clear air so
  // shadowed air shafts can be integrated along the view ray.
  vec3 v = uv;
  vec3 dir = sun / span;
  float tau = 0.0;
  float s = 0.063;
  for (int i = 0; i < 15; ++i) {
    tau += s * densityAt(uv + dir * (0.49 * s), max(0.0, float(i) * 0.28 - 0.8));
    if (tau * extinction > 85.0) break;
    uv += dir * s;
    s *= 1.304;
  }
  tau *= extinction;

  vec3 up = UP / span;
  float cover = 0.31 * densityAt(v + up * 0.11, 1.0)
              + 0.30 * densityAt(v + up * 0.32, 2.0)
              + 0.23 * densityAt(v + up * 0.74, 3.0)
              + 0.16 * densityAt(v + up * 1.54, 4.0);
  float openSky = exp(-3.8 * cover);

  float mass = densityAt(v, 1.0);
  float reflected = mass * (exp(-0.21 * tau) * 0.67 + 0.33 * exp(-0.047 * tau));

  vec3 side = normalize(vec3(sun.x, 0.001, sun.z)) / span;
  float lower = 0.26 * densityAt(v - up * 0.12, 1.0)
              + 0.28 * densityAt(v - up * 0.29, 2.0)
              + 0.24 * densityAt(v + side * 0.38 - up * 0.16, 2.0)
              + 0.22 * densityAt(v + side * 0.89 - up * 0.30, 3.0);

  return vec4(1.0 / (1.0 + 0.24 * tau), openSky, reflected, exp(-4.15 * lower));
}
#endif

void main() {
  vec3 v = vec3(gl_FragCoord.xy, slice + 0.5) * texel;
  a = sampleVolume(v);
  v.z += texel.z; b = sampleVolume(v);
  v.z += texel.z; c = sampleVolume(v);
  v.z += texel.z; d = sampleVolume(v);
}
`;

// Near-side lunar maria (compact selenographic moon for Night behind the clouds)
const MOON_HELPER_GLSL = /* glsl */ `
float sq(float x) { return x * x; }

float hash31m(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float n3m(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31m(i), hash31m(i + vec3(1,0,0)), u.x),
        mix(hash31m(i + vec3(0,1,0)), hash31m(i + vec3(1,1,0)), u.x), u.y),
    mix(mix(hash31m(i + vec3(0,0,1)), hash31m(i + vec3(1,0,1)), u.x),
        mix(hash31m(i + vec3(0,1,1)), hash31m(i + vec3(1,1,1)), u.x), u.y),
    u.z
  );
}

const vec4 MARIA[10] = vec4[10](
  vec4(-0.2312, 0.5446, 0.8062, 0.3229),
  vec4( 0.2654, 0.4695, 0.8421, 0.2007),
  vec4( 0.5094, 0.1478, 0.8477, 0.2356),
  vec4( 0.8197, 0.2924, 0.4926, 0.1431),
  vec4( 0.7696,-0.1392, 0.6232, 0.2094),
  vec4(-0.7977, 0.3090, 0.5179, 0.3316),
  vec4(-0.7192, 0.0175, 0.6946, 0.2443),
  vec4(-0.2728,-0.3584, 0.8928, 0.1920),
  vec4(-0.5749,-0.4067, 0.7099, 0.1222),
  vec4(-0.2452, 0.8387, 0.4863, 0.1222)
);

vec3 shadeMoonDisk(vec2 d, vec3 mRight, vec3 mUp, vec3 mDir, vec3 mSunDir) {
  float rSq = clamp(dot(d, d), 0.0, 1.0);
  float z = sqrt(max(1.0 - rSq, 0.0));
  vec3 p = vec3(d.x, d.y, z);
  float eN = n3m(p * 4.3 + vec3(7.3, 1.1, 2.9));
  float mare = 0.0;
  for (int i = 0; i < 10; i++) {
    float ang = acos(clamp(dot(p, MARIA[i].xyz), -1.0, 1.0));
    float r = MARIA[i].w * (0.82 + 0.38 * eN);
    mare = max(mare, 1.0 - smoothstep(r * 0.60, r, ang));
  }
  float relief = n3m(p * 8.0) * 0.55 + n3m(p * 19.0 + 4.1) * 0.30 + n3m(p * 37.0) * 0.15;
  float albedo = mix(0.82 + (relief - 0.5) * 0.24, 0.41 + (relief - 0.5) * 0.10, mare);
  vec3 N = normalize(mRight * p.x + mUp * p.y - mDir * p.z);
  float lit = max(dot(N, mSunDir), 0.0);
  float lommel = 2.0 * lit / (lit + max(z, 0.05));
  float sunlit = mix(lommel, lit, 0.28) * smoothstep(-0.04, 0.07, dot(N, mSunDir));
  vec3 tint = mix(vec3(1.0, 0.985, 0.955), vec3(0.92, 0.95, 1.0), mare);
  vec3 earthshine = vec3(0.025, 0.036, 0.062) * (1.0 - smoothstep(-0.05, 0.25, dot(N, mSunDir)));
  return tint * albedo * sunlit + earthshine * albedo;
}
`;

// Volumetric raymarch + multi-order scattering + 3D air shafts + temporal accumulation
const TRACE_BODY_GLSL = /* glsl */ `
uniform vec2 resolution;
uniform vec2 subpixel;
uniform mat3 camBasis; // columns: right, up, back (+Z) from camera.matrixWorld
uniform mat4 invProj;  // camera.projectionMatrixInverse (handles FOV, aspect, setViewOffset)
uniform float cloudYaw; // horizontal alignment placing hero cloud in the bay sky window
uniform vec3 eye;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 below;
uniform vec3 direct;
uniform vec3 sky;
uniform vec3 bounce;
uniform vec3 worldMoonDir;
uniform vec3 worldMoonSunDir;
uniform vec3 worldPoleDir;
uniform mat3 celToWorld;
uniform float nightFactor;
uniform float darkClarity;
uniform float seconds;
uniform float scattering;
uniform float rays;
uniform float haze;
uniform float halo;
uniform float exposure;
uniform float sequence;
uniform float blend;
uniform sampler2D history;
uniform int quality;
uniform vec3 flow;

out vec4 frag;

${MOON_HELPER_GLSL}
#ifdef SEASIDE_TWILIGHT
${TWILIGHT_SKY_GLSL}
#endif

// Rotate world ray (+X right, +Y up, -Z forward) into Cloud Lab space (+Z forward).
vec3 worldToCloudDir(vec3 w) {
  float c = cos(cloudYaw);
  float s = sin(cloudYaw);
  // Flip Z so Three.js -Z forward becomes Cloud Lab +Z forward.
  vec3 f = vec3(w.x, w.y, -w.z);
  return vec3(c * f.x + s * f.z, f.y, -s * f.x + c * f.z);
}

vec3 skyLight(vec3 cloudRay, vec3 worldRay, float mu, out vec3 air) {
  float y = cloudRay.y + 0.047;
  float fall = sqrt(0.0009 + y * y);
  vec3 high = mix(zenith, horizon, exp(-9.1 * fall));
  vec3 low = mix(below, horizon, exp(-6.5 * fall));
  vec3 color = mix(low, high, smoothstep(-0.09, 0.06, y));

  float a = max(0.0, 1.0 - mu);
  vec3 haloColor = direct * halo;
  color += haloColor * (0.028 * exp(-4.9 * a) + 0.152 * exp(-30.0 * a));

  // Wind-streaked high tropopause vapour
  vec3 uv = cloudRay * vec3(1.16, 5.7, 1.85) + eye * 0.011 - vec3(seconds * 0.00027, 0.0, 0.0);
  vec4 a0 = noise3(uv * 0.51);
  vec4 a1 = noise3(uv * 1.45 + 0.23 * (a0.rga - 0.5));
  vec4 a2 = noise3(uv * 4.7 + 0.19 * (a1.rbg - 0.5));
  float vapour = smoothstep(0.52, 0.81, a0.r * 0.53 + a1.r * 0.29 + a2.r * 0.18);
  color += vapour * (0.028 + halo * 0.018) * (direct * 0.33 + sky) * (0.43 + 0.57 * exp(-9.0 * abs(y)));

  // Subtle Milky Way band at night behind the clouds
  if (nightFactor > 0.05 && worldRay.y > 0.01 && darkClarity > 0.05) {
    vec3 cel = worldRay * celToWorld;
    const vec3 galPole = vec3(-0.8676, -0.1981, 0.4560);
    const vec3 galCenter = vec3(-0.0549, -0.8734, -0.4838);
    vec3 galEast = cross(galPole, galCenter);
    float galLat = asin(clamp(dot(cel, galPole), -1.0, 1.0));
    float galLon = atan(dot(cel, galEast), dot(cel, galCenter));
    float band = exp(-sq(galLat / 0.18));
    if (band > 0.02) {
      float starCloud = n3m(cel * 6.5) * 0.55 + n3m(cel * 15.0 + 2.3) * 0.45;
      float rift = 1.0 - 0.72 * exp(-sq(galLat / 0.055)) * smoothstep(0.35, 0.75, n3m(cel * 12.0));
      vec3 mwCol = mix(vec3(0.06, 0.09, 0.17), vec3(0.22, 0.17, 0.13), exp(-sq(galLon / 0.8)));
      float hFade = smoothstep(0.01, 0.12, worldRay.y);
      color += mwCol * band * smoothstep(0.2, 0.82, starCloud) * rift * nightFactor * darkClarity * hFade * 0.9;
    }
  }

  air = color;
  color += haloColor * (0.34 * exp(-170.0 * a) + 1.5 * exp(-1470.0 * a) + 7.0 * exp(-14500.0 * a));

  if (nightFactor > 0.5) {
    // Selenographic Moon disk nestled in the clouds
    vec3 mDir = normalize(worldMoonDir);
    float mCos = dot(worldRay, mDir);
    float mAng = acos(clamp(mCos, -1.0, 1.0));
    const float MOON_R = 0.0145;
    if (mAng < MOON_R * 1.25 && worldRay.y > -0.02) {
      vec3 mUp = normalize(worldPoleDir - mDir * dot(worldPoleDir, mDir));
      vec3 mRight = cross(mDir, mUp);
      vec3 mRel = worldRay - mDir;
      vec2 mDisk = vec2(dot(mRel, mRight), dot(mRel, mUp)) / MOON_R;
      float mR = length(mDisk);
      float disk = 1.0 - smoothstep(0.95, 1.03, mR);
      if (disk > 0.001) {
        vec3 moonCol = shadeMoonDisk(mDisk / max(mR, 1.0), mRight, mUp, mDir, normalize(worldMoonSunDir));
        color += moonCol * vec3(1.15, 1.28, 1.55) * 4.8 * disk;
      }
    }
  } else {
    // Crisp solar disk burning through cloud clefts
    float disk = smoothstep(0.99988, 0.99995, mu);
    color += direct * 28.0 * disk;
  }
  return color;
}

vec3 advect(vec3 p) {
  float h = coord(p).y;
  float t = seconds * 0.018;
  vec3 q = p;
  float drift = blanket() ? t * 1.6 : sin(t) * 0.84;
  q.x -= flow.x * drift * (0.1 + h * h);
  float spin = flow.z * 0.23 * sin(t * 0.86) * (0.4 + 0.7 * h);
  q.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * q.xz;
  vec4 w = noise3(q * 0.126 + seconds * vec3(-0.0011, -0.00053, 0.00034));
  float billow = sin(t * 1.27 + 0.54 * q.x + 0.75 * q.z) - sin(0.54 * q.x + 0.75 * q.z);
  q.y -= flow.y * (0.22 * sin(t * 1.67) * (0.5 + w.r) + 0.142 * billow) * smoothstep(0.05, 0.52, h);
  q += (0.174 + 0.21 * flow.z * sin(0.68 * t)) * (w.rgb - 0.5);
  q.x += 0.09 * sin(0.017 * seconds + 0.8 * p.y);
#ifdef SEASIDE_TWILIGHT
  if (tw[0].w > 0.0) {
    float growth = tw[2].w;
    float thermal = sin(0.61 * p.x + 0.78 * p.z + 2.8 * tw[7].w + 1.9 * tw[7].z);
    q.y += (0.54 - growth + 0.20 * thermal) * (1.18 * (p.y - 1.0) + 0.62 * (w.g - 0.5));
    q.x += 1.12 * tw[7].z + (h - 0.46) * tw[7].w * 2.9;
  }
#endif
  vec3 edge = abs(coord(p) - 0.5);
  float wall = blanket() ? edge.y : max(max(edge.x, edge.y), edge.z);
  return mix(q, p, smoothstep(0.396, 0.499, wall));
}

float boundary(vec3 p, float d, bool fine) {
  vec3 scroll = seconds * vec3(-0.0031, -0.0018, 0.00048);
  vec4 a = noise3(p * 1.48 + scroll);
  vec4 b = noise3(p * 3.84 + 0.047 * (a.brg - 0.5) + scroll * 1.72);
  float ripple = 0.207 * cell(a) + 0.101 * (a.r - 0.5) + 0.096 * cell(b);
  if (fine) {
    vec4 c = noise3(p * 9.5 + 0.052 * (b.rab - 0.5) + scroll * 2.96);
    ripple += 0.052 * cell(c) + 0.029 * (c.r - 0.5);
  }
  return d + erosion * ripple;
}

float forwardPhase(float mu, float g) {
  float d = 1.0 + g * g - 2.0 * g * mu;
  return (1.0 - g * g) / (d * sqrt(d));
}

#ifdef SEASIDE_TWILIGHT
${TWILIGHT_CLOUD_GLSL}
#endif

vec3 scatter(vec3 p, float mu, float k, float phase, float liquid) {
  vec3 uv = coord(p);
  vec3 dir = sun / span;
  vec3 nearP = p + 0.035 * sun;
  float d = textureLod(field, coord(nearP), 0.0).r - 0.5;
  if (quality > 0 && abs(d) < 0.28) d = boundary(nearP, d, false);
  float k1 = mask(d);
  float k2 = textureLod(field, uv + 0.128 * dir, 0.0).g;
  vec4 cache = textureLod(lighting, uv + 0.205 * dir, 0.0);
  float tau = (0.014 * k + 0.063 * k1 * liquid + 0.128 * k2 * liquid) * extinction
            + liquid * (1.0 / max(0.022, cache.r) - 1.0) / 0.24;
  float h = sat((p.y + 0.22) / (origin.y * 2.2));
  vec4 aperture = textureLod(lighting, uv, 0.0);
  float openSky = aperture.g;

  float beam = phase * exp(-tau);
  float multiple = (0.406 + 0.103 * mu) * exp(-0.32 * tau)
                 + (0.221 + 0.020 * mu) * exp(-0.094 * tau)
                 + 0.068 * exp(-0.034 * tau);
  vec4 local = textureLod(lighting, uv, 2.0);
  vec4 wide = textureLod(lighting, uv + UP * 0.042, 3.6);
  float indirect = local.b * 0.31 + wide.b * 0.52;

  vec3 beamColor = direct;
#ifdef SEASIDE_TWILIGHT
  if (tw[0].w > 0.0) beamColor = mix(tw[2].rgb, tw[3].rgb, smoothstep(0.6, 3.5, p.y));
#endif
  vec3 fill = sky * (0.038 + 0.095 * h + (0.16 + 0.34 * h) * openSky)
            + bounce * (0.245 + 0.19 * (1.0 - h));
  fill += aperture.a * 0.24 * (bounce * 0.76 + direct * 0.041 + sky * 0.092);

  vec3 reflected = beamColor * (multiple + indirect) + fill;
  float back = smoothstep(0.03, 0.91, -mu);
  float relief = mix(0.42, 1.0, openSky);
  float shoulder = mix(1.0, 0.49 * relief + 0.06, back);
  return (beamColor * beam + scattering * reflected) * shoulder;
}

vec2 intersect(vec3 p, vec3 rd) {
  vec3 r = mix(vec3(-1.0), vec3(1.0), step(0.0, rd)) / max(abs(rd), vec3(1e-6));
  vec3 box = span;
  if (blanket()) box.xz = vec2(140.0);
  vec3 a = (origin - 0.5 * box - p) * r;
  vec3 b = (origin + 0.5 * box - p) * r;
  vec3 lo = min(a, b);
  vec3 hi = max(a, b);
  return vec2(max(0.0, max(lo.x, max(lo.y, lo.z))), min(hi.x, min(hi.y, hi.z)));
}

vec3 integrate(vec3 rd, float mu, float jitter, vec3 background, vec3 air, out float transmittance) {
  if (rd.y < -0.06) {
    transmittance = 1.0;
    return background;
  }
  vec2 bounds = intersect(eye, rd);
  float limit = max(length(origin - eye) + 0.54 * length(span), 1.0);
  if (blanket()) {
    limit = 42.0;
    bounds.y = min(bounds.y, limit);
  }
  float phase = 0.22
              + 0.335 * forwardPhase(mu, 0.64)
              + 0.043 * forwardPhase(mu, 0.89)
              + 0.130 * forwardPhase(mu, -0.28);
#ifdef SEASIDE_TWILIGHT
  if (tw[0].w > 0.0) phase = 0.48 * dropletPhase(mu, tw[8]);
  float shower = tw[0].w > 0.0 && !blanket() ? showerStrength(tw[7].z) : 0.0;
  vec3 streakLight = 0.274 * tw[4].rgb + tw[2].rgb * (0.115 + 0.68 * pow(max(mu, 0.0), 24.0));
#endif
  float T = 1.0;
  vec3 sum = vec3(0.0);
  float t = bounds.x;
  float stepSize = quality == 2 ? 0.032 : (quality == 1 ? 0.056 : 0.125);
  int maxSteps = quality == 2 ? 420 : (quality == 1 ? 260 : 96);
  float first = 0.0;

  for (int i = 0; i < 420; ++i) {
    if (i >= maxSteps || t >= bounds.y || T < 0.004) break;
    float ds = stepSize * (0.55 + 0.45 * smoothstep(0.0, 0.72, t) + 0.04 * t);
    if (blanket()) ds += max(0.0, t - 6.0) * 0.022;
#ifdef SEASIDE_TWILIGHT
    float height = eye.y + (t + jitter * ds) * rd.y;
    if (shower > 0.0 && height < 1.08 && height > 0.03) {
      vec3 source = advect(fallSource(eye + (t + jitter * ds) * rd));
      float core = textureLod(field, coord(source), 0.0).r;
      float rain = shower * virga(source, height, core, seconds);
      float r = T * (1.0 - exp(-2.64 * rain * ds));
      first += r * t;
      sum += r * streakLight;
      T -= r;
    }
#endif
    vec3 p = advect(eye + (t + jitter * ds) * rd);
    float d = textureLod(field, coord(p), 0.0).r - 0.5;
    float skirt = 0.15 * min(1.48, erosion * 0.74);
    if (d < -skirt - 0.016) {
      t += ds;
      continue;
    }
    if (d < 0.39) d = boundary(p, d, quality > 1);
    float liquid = 1.0;
#ifdef SEASIDE_TWILIGHT
    if (tw[0].w > 0.0 && !blanket()) {
      float dry = dryAir(p);
      // Below cloud base droplets evaporate. Small gaps keep wisps of scud.
      float base = 0.73 + 0.22 * dry + 0.039 * sin(p.z * 1.93 + p.x);
      d = min(d - dry * 0.84, 1.86 * (height - base));
      liquid = exp(-3.1 * dry);
    }
#endif
    float k = mask(d) * liquid;
    if (k > 0.0002) {
      vec3 light = scatter(p, mu, k, phase, liquid);
      float w = T * (1.0 - exp(-k * extinction * ds));
      first += w * t;
      sum += w * light;
      T -= w;
    }
    t += ds;
  }
  T *= smoothstep(0.004, 0.008, T);
  transmittance = T;

  float travel = first + T * limit;
  float fog = 1.0 - exp(-0.0062 * haze * travel);
  if (blanket()) fog = 1.0 - (1.0 - fog) * (1.0 - smoothstep(7.0, 38.0, travel));
  vec3 front = mix(sum, air * (1.0 - T), fog);
#ifdef SEASIDE_TWILIGHT
  if (tw[0].w > 0.0) front = coastalMist(sum, T, travel, mu);
#endif
  vec3 rad = front + T * background;

  // 3D volumetric air shafts in unoccupied air (always active for crepuscular rays)
  float len = min(23.0, travel);
  if (len > 0.0 && rays > 0.0) {
    float occluded = 0.0;
    int n = quality >= 1 ? 22 : 14;
    for (int i = 0; i < 22; ++i) {
      if (i >= n) break;
      vec3 q = eye + len * ((float(i) + jitter) / float(n)) * rd;
      vec2 interval = intersect(q, sun);
      if (interval.x >= interval.y) continue;
      vec3 uv = coord(advect(q + sun * interval.x));
      float visibility = textureLod(lighting, uv, 0.0).r;
      occluded += (1.0 - visibility * visibility) * exp(-0.093 * interval.x);
    }
    float path = occluded * len / float(n);
    float strength = rays * haze * path;
    float forward = pow(max(0.0, mu), 6.0);
    rad *= exp(-min(1.28, strength * (0.072 + forward * 0.095) * (0.66 + 0.34 * T)));
    rad += direct * rays * haze * (0.0006 + 0.0115 * forward)
         * max(0.0, len - path) * exp(-0.084 * path);
  }
  return rad;
}

vec3 film(vec3 x) {
  x *= exp2(exposure);
  vec3 v = x * (1.32 * x + 0.159) / (x * (1.32 * x + 0.95) + 0.224);
  return pow(max(v, vec3(0.0)), vec3(0.48));
}

void main() {
  vec2 ndc = 2.0 * (gl_FragCoord.xy + subpixel) / resolution - 1.0;
  vec4 viewPos = invProj * vec4(ndc, 1.0, 1.0);
  vec3 worldRd = normalize(camBasis * (viewPos.xyz / viewPos.w));
  bool spectral = false;
  vec3 skyRay = worldRd;
#ifdef SEASIDE_TWILIGHT
  spectral = tw[0].w > 0.0;
  skyRay = foldedRay(worldRd, tw[0].xyz, tw[7], tw[9]);
#endif
  vec3 rd = worldToCloudDir(skyRay);

  float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + sequence);
  float mu = clamp(dot(rd, sun), -1.0, 1.0);
  vec3 air;
  vec3 bg;
  float highTrans = 1.0;
#ifdef SEASIDE_TWILIGHT
  if (spectral) {
    air = vec3(0.0); // coastalMist gets the in-scattered radiance from the table
    vec4 upper = upperLayers(skyRay, seconds, 2.0 * invProj[1][1] / resolution.y);
    bg = twilightSky(worldRd, true, 2.0 * invProj[1][1] / resolution.y) * upper.a + upper.rgb;
    highTrans = upper.a;
  } else
#endif
  {
    bg = skyLight(rd, worldRd, mu, air);
  }
  float transmittance = 1.0;
  vec3 rad = integrate(rd, mu, jitter, bg, air, transmittance);
  // Preserve relative radiance through the RGBA8 temporal pass. The sky
  // quad and reflected rays decode this before the scene's display transform.
  vec3 color = spectral ? sqrt(rad / (1.0 + rad)) : film(rad);
  transmittance *= highTrans;

  vec4 old = textureLod(history, gl_FragCoord.xy / resolution, 0.0);
  frag = mix(vec4(color, transmittance), old, blend) + vec4(vec3((jitter - 0.5) / 255.0), 0.0);
}
`;

// Finish pass: bilateral denoise + transmittance-based radial light shafts + soft bloom
const FINISH_FRAG = `${GLSL_HEADER}
precision highp float;
uniform highp sampler2D imageTex;
uniform vec2 resolution;
uniform float filtering;
uniform vec2 emitter;
uniform vec3 shaft;
out vec4 frag;

vec3 denoise(vec2 uv, vec3 center) {
  vec3 sum = center;
  float total = 1.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      vec3 next = textureLod(imageTex, uv + vec2(x, y) / resolution, 0.0).rgb;
      vec3 delta = next - center;
      float w = 1.0 / (1.0 + dot(delta, delta) * 17.0);
      sum += w * next;
      total += w;
    }
  }
  return sum / total;
}

vec3 lightShafts(vec2 uv, float noise) {
  vec2 ray = emitter - uv;
  float r = length(ray * vec2(resolution.x / resolution.y, 1.0));
  if (max(shaft.r, max(shaft.g, shaft.b)) <= 0.0001 || r > 1.06) return vec3(0.0);
  float stop = min(0.99, 0.52 / max(r, 0.001));
  float flux = 0.0;
  float lod = clamp(log2(resolution.y * 0.0018), 0.0, 3.0);
  for (int i = 0; i < 24; i++) {
    float t = (float(i) + noise) / 24.0;
    vec2 p = clamp(uv + ray * (t * stop), vec2(0.002), vec2(0.998));
    float aperture = textureLod(imageTex, p, lod).a;
    float base = textureLod(imageTex, p, lod + 4.0).a;
    float beam = max(0.0, aperture - 0.74 * base) + aperture * 0.13 * exp(-3.6 * r);
    flux += beam * (0.42 + t);
  }
  return shaft * (flux / 24.0) * exp(-3.0 * r) * (1.0 - smoothstep(0.70, 1.06, r));
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  vec4 centerSample = textureLod(imageTex, uv, 0.0);
  vec3 image = centerSample.rgb;
  vec3 soft = textureLod(imageTex, uv, 1.35).rgb;
  vec3 bloom = textureLod(imageTex, uv, 3.0).rgb * 0.64 + textureLod(imageTex, uv, 5.0).rgb * 0.36;
  float grain = fract(52.982 * fract(dot(gl_FragCoord.yx, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 glow = max(bloom - 0.57, 0.0) * 0.21;
  if (filtering > 0.0) image = mix(image, denoise(uv, image), filtering);
  vec3 beams = lightShafts(uv, grain + 0.5);
  vec3 finalRgb = image + 0.28 * (1.0 - filtering) * (image - soft) + (glow + beams) * (1.0 - image) + grain * 0.005;
  // Preserve exact cloud transmittance in alpha so stars and ocean reflections can read it.
  frag = vec4(clamp(finalRgb, 0.0, 1.0), centerSample.a);
}
`;

// ---------------------------------------------------------------------------
// WebGL 2 Volumetric Cloud Pass (runs inside Three.js's shared WebGL2 context)
// ---------------------------------------------------------------------------

type UniformSetter = (values: Record<string, unknown>) => void;

export interface VolumetricCloudsAssembly {
  readonly outputTexture: THREE.Texture;
  readonly render: (
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    params: CloudRenderParams,
  ) => void;
  readonly dispose: () => void;
}

const HERO_CLOUD_YAW_RAD = THREE.MathUtils.degToRad(19.0);

export function createVolumetricClouds(
  renderer: THREE.WebGLRenderer,
  qualityTier: "low" | "high",
  softwareRenderer: boolean,
  options: { readonly twilight?: boolean } = {},
): VolumetricCloudsAssembly | null {
  const rawGl = renderer.getContext();
  if (
    typeof WebGL2RenderingContext === "undefined" ||
    !(rawGl instanceof WebGL2RenderingContext) ||
    rawGl.isContextLost()
  ) {
    return null;
  }
  const gl = rawGl;

  const noiseN = softwareRenderer ? 48 : 96;
  const formGrid: readonly [number, number, number] = softwareRenderer
    ? [56, 40, 56]
    : [112, 80, 112];
  const shapeSize: readonly [number, number, number] = softwareRenderer
    ? [80, 56, 80]
    : [160, 112, 160];
  const lightSize: readonly [number, number, number] = softwareRenderer
    ? [48, 36, 48]
    : [96, 72, 96];

  const resources: Array<() => void> = [];
  const releaseAll = (): void => {
    for (const release of resources.splice(0)) release();
  };
  const makeProgram = (fragment: string, name: string): UniformSetter => {
    const prog = gl.createProgram();
    if (!prog) throw new Error(`VolumetricClouds ${name} failed to create program`);
    resources.push(() => gl.deleteProgram(prog));
    for (const [type, src] of [
      [gl.VERTEX_SHADER, FULLSCREEN_VERT],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const sh = gl.createShader(type);
      if (!sh) throw new Error(`VolumetricClouds ${name} failed to create shader`);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh) ?? "unknown";
        gl.deleteShader(sh);
        throw new Error(`VolumetricClouds ${name} shader compile failed: ${log}`);
      }
      gl.attachShader(prog, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`VolumetricClouds ${name} link failed: ${gl.getProgramInfoLog(prog) ?? ""}`);
    }
    const uniforms: Record<string, readonly [WebGLUniformLocation, number]> = {};
    const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(prog, i);
      if (!info) continue;
      const loc = gl.getUniformLocation(prog, info.name);
      if (loc) uniforms[info.name] = [loc, info.type];
    }
    return (values: Record<string, unknown>): void => {
      gl.useProgram(prog);
      for (const [key, [loc, type]] of Object.entries(uniforms)) {
        const value = values[key];
        if (value === undefined) continue;
        if (type === gl.FLOAT) gl.uniform1f(loc, value as number);
        else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, value as Float32List);
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, value as Float32List);
        else if (type === gl.FLOAT_VEC4) gl.uniform4fv(loc, value as Float32List);
        else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(loc, false, value as Float32List);
        else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(loc, false, value as Float32List);
        else gl.uniform1i(loc, value as number);
      }
    };
  };

  let bakeNoiseProg: UniformSetter;
  let prepareProg: UniformSetter;
  let illuminateProg: UniformSetter;
  let traceProg: UniformSetter;
  let finishProg: UniformSetter;
  let vao: WebGLVertexArrayObject;
  let cellsVol: { readonly tex: WebGLTexture; readonly size: readonly [number, number, number] };
  let formVol: { readonly tex: WebGLTexture; readonly size: readonly [number, number, number] };
  let fieldVol: { readonly tex: WebGLTexture; readonly size: readonly [number, number, number] };
  let lightVol: { readonly tex: WebGLTexture; readonly size: readonly [number, number, number] };
  let layersFb: WebGLFramebuffer;
  let traceTargets: Array<{ readonly fb: WebGLFramebuffer; readonly tex: WebGLTexture }>;
  let outputTarget: THREE.WebGLRenderTarget;
  const twilightBuffer = options.twilight ? new TwilightGlBuffer() : null;
  let twilightTexture: WebGLTexture | null = null;

  const V = gl.TEXTURE_3D;
  const T = gl.TEXTURE_2D;
  const F = gl.FRAMEBUFFER;
  const attachments = [
    gl.COLOR_ATTACHMENT0,
    gl.COLOR_ATTACHMENT1,
    gl.COLOR_ATTACHMENT2,
    gl.COLOR_ATTACHMENT3,
  ];

  try {
    bakeNoiseProg = makeProgram(NOISE_BAKE_FRAG, "Noise");
    prepareProg = makeProgram(
      `${GLSL_HEADER}#define BUILD_FIELD\n${VOLUME_SHARED_GLSL}${BAKE_BODY_GLSL}`,
      "Structure",
    );
    illuminateProg = makeProgram(
      `${GLSL_HEADER}${VOLUME_SHARED_GLSL}${BAKE_BODY_GLSL}`,
      "Sunlight",
    );
    // The town and Cloud Lab use the original lighting path. Keep their
    // shader compilation, context recovery and uniform limits independent.
    const defines = options.twilight ? "#define SEASIDE_TWILIGHT\n" : "";
    traceProg = makeProgram(
      `${GLSL_HEADER}${defines}${VOLUME_SHARED_GLSL}${TRACE_BODY_GLSL}`,
      "Trace",
    );
    finishProg = makeProgram(FINISH_FRAG, "Finish");

    const createdVao = gl.createVertexArray();
    if (!createdVao) throw new Error("VolumetricClouds failed to create VAO");
    vao = createdVao;
    resources.push(() => gl.deleteVertexArray(vao));

    const createTex = (
      target: number,
      mips: boolean,
      repeat = false,
    ): WebGLTexture => {
      const tex = gl.createTexture();
      if (!tex) throw new Error("VolumetricClouds failed to create texture");
      resources.push(() => gl.deleteTexture(tex));
      gl.bindTexture(target, tex);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
      if (target === V) gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrap);
      return tex;
    };

    if (twilightBuffer) {
      twilightTexture = createTex(T, false);
      gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage2D(T, 1, gl.RGBA32F, TwilightGlBuffer.width, 1);
    }

    const createVolume = (
      size: readonly [number, number, number],
      format: number,
      mips: boolean,
      repeat = false,
    ): { readonly tex: WebGLTexture; readonly size: readonly [number, number, number] } => {
      const tex = createTex(V, mips, repeat);
      const levels = mips ? 1 + Math.floor(Math.log2(Math.max(...size))) : 1;
      gl.texStorage3D(V, levels, format, size[0], size[1], size[2]);
      return { tex, size };
    };

    cellsVol = createVolume([noiseN, noiseN, noiseN], gl.RGBA8, false, true);
    formVol = createVolume(formGrid, gl.R8, false, false);
    fieldVol = createVolume(shapeSize, gl.RG8, true, false);
    lightVol = createVolume(lightSize, gl.RGBA8, true, false);

    const createdLayersFb = gl.createFramebuffer();
    if (!createdLayersFb) throw new Error("VolumetricClouds failed to create framebuffer");
    layersFb = createdLayersFb;
    resources.push(() => gl.deleteFramebuffer(layersFb));

    traceTargets = [0, 1].map(() => {
      const fb = gl.createFramebuffer();
      if (!fb) throw new Error("VolumetricClouds failed to create trace framebuffer");
      const tex = createTex(T, true, false);
      resources.push(() => gl.deleteFramebuffer(fb));
      gl.bindFramebuffer(F, fb);
      gl.framebufferTexture2D(F, gl.COLOR_ATTACHMENT0, T, tex, 0);
      return { fb, tex };
    });

    outputTarget = new THREE.WebGLRenderTarget(320, 180, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    outputTarget.texture.colorSpace = THREE.SRGBColorSpace;
    resources.push(() => outputTarget.dispose());

    renderer.setRenderTarget(outputTarget);
    renderer.setRenderTarget(null);
  } catch {
    releaseAll();
    renderer.resetState();
    return null;
  }

  const drawTri = (): void => {
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const bakeVolume = (
    vol: { readonly tex: WebGLTexture; readonly size: readonly [number, number, number] },
    use: UniformSetter,
    params: Record<string, unknown>,
    generateMips: boolean,
  ): void => {
    gl.bindFramebuffer(F, layersFb);
    gl.drawBuffers(attachments);
    gl.viewport(0, 0, vol.size[0], vol.size[1]);
    const values: Record<string, unknown> = {
      ...params,
      texel: [1 / vol.size[0], 1 / vol.size[1], 1 / vol.size[2]],
      slice: 0,
    };
    for (let z = 0; z < vol.size[2]; z += 4) {
      for (let a = 0; a < 4; a++) {
        gl.framebufferTextureLayer(F, attachments[a]!, vol.tex, 0, z + a);
      }
      values.slice = z;
      use(values);
      drawTri();
    }
    gl.bindFramebuffer(F, null);
    if (generateMips) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(V, vol.tex);
      gl.generateMipmap(V);
    }
  };

  // Bake the seamless 3D FBM+Worley noise volume once at startup.
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  bakeVolume(cellsVol, bakeNoiseProg, {}, false);
  renderer.resetState();

  let formKey = "";
  let fieldKey = "";
  let lightKey = "";
  let prevFrameKey = "";
  let offset: readonly [number, number, number] = [0, 0, 0];
  let sequence = 0;
  let targetW = 0;
  let targetH = 0;

  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camForward = new THREE.Vector3();
  const camBasisArr = new Float32Array(9);
  const celArr = new Float32Array(9);
  const tmpSunCloud = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const drawSizeVec = new THREE.Vector2();

  const render = (
    threeRenderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    params: CloudRenderParams,
  ): void => {
    if (gl.isContextLost()) return;
    const spec = CLOUD_PRESETS[params.preset];
    const drawSize = threeRenderer.getDrawingBufferSize(drawSizeVec);
    const scale = softwareRenderer ? 0.34 : qualityTier === "high" ? 0.56 : 0.45;
    const w = Math.max(160, Math.min(960, Math.round(drawSize.x * scale)));
    const h = Math.max(90, Math.min(540, Math.round(drawSize.y * scale)));

    if (w !== targetW || h !== targetH) {
      targetW = w;
      targetH = h;
      outputTarget.setSize(w, h);
      threeRenderer.setRenderTarget(outputTarget);
      threeRenderer.setRenderTarget(null);
      for (const { tex } of traceTargets) {
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(T, tex);
        gl.texImage2D(T, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.generateMipmap(T);
      }
      sequence = 0;
    }

    // Save/override raw WebGL2 state cleanly
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.colorMask(true, true, true, true);

    // The laptop canvas upload can leave Three's 2D unpack flags enabled.
    // WebGL rejects either flag for a 3D upload. The raw spectral table
    // must also preserve the RGB values independently of its alpha channel.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    // 1. CPU ellipsoidal scaffold (only when preset, arrangement or seed changes)
    const coastal = params.twilight && spec.kind === 0;
    const nextFormKey = `${params.preset}:${params.seed}:${coastal ? "coastal" : "lab"}`;
    if (nextFormKey !== formKey) {
      const scaffold = coastal
        ? buildCoastalScaffold(params.preset, params.seed, formGrid, "coastal")
        : buildCloudScaffold(params.preset, params.seed, formGrid);
      offset = scaffold.offset;
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(V, formVol.tex);
      gl.texSubImage3D(
        V,
        0,
        0,
        0,
        0,
        formGrid[0],
        formGrid[1],
        formGrid[2],
        gl.RED,
        gl.UNSIGNED_BYTE,
        scaffold.data,
      );
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      formKey = nextFormKey;
    }

    // Align hero cloud dynamically in front of the Sun/Moon (with a slight cleft offset for cumulus)
    const fx = params.lightDir.x;
    const fy = params.lightDir.y;
    const fz = -params.lightDir.z;
    const dynamicCloudYaw = params.twilight ? 0 :
      Math.hypot(fx, fz) > 1e-4
        ? Math.atan2(-fx, fz) + (spec.kind === 0 ? 0.042 : 0.0)
        : HERO_CLOUD_YAW_RAD;
    const cYaw = Math.cos(dynamicCloudYaw);
    const sYaw = Math.sin(dynamicCloudYaw);
    tmpSunCloud.set(cYaw * fx + sYaw * fz, fy, -sYaw * fx + cYaw * fz).normalize();

    // Bind shared 3D volumes
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(V, cellsVol.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(V, formVol.tex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(V, fieldVol.tex);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(V, lightVol.tex);

    const common: Record<string, unknown> = {
      span: spec.span,
      kind: spec.kind,
      origin: [0, spec.center, 0],
      offset,
      sun: [tmpSunCloud.x, tmpSunCloud.y, tmpSunCloud.z],
      extinction: spec.extinction * spec.density,
      erosion: spec.erosion,
      cells: 0,
      form: 1,
      field: 2,
      lighting: 3,
      history: 4,
    };

    // 2. GPU eroded density field (only when scaffold changes)
    const nextFieldKey = `${nextFormKey}:${spec.erosion}`;
    if (nextFieldKey !== fieldKey) {
      const wrap = spec.kind === 5 ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
      for (const [unit, tex] of [
        [2, fieldVol.tex],
        [3, lightVol.tex],
      ] as const) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(V, tex);
        gl.texParameteri(V, gl.TEXTURE_WRAP_S, wrap);
        gl.texParameteri(V, gl.TEXTURE_WRAP_R, wrap);
      }
      bakeVolume(fieldVol, prepareProg, common, true);
      fieldKey = nextFieldKey;
      // Re-bind after mipmap generation
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(V, cellsVol.tex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(V, fieldVol.tex);
    }

    // 3. GPU 3D lighting & visibility cache (only when field or sun/moon angle changes)
    const precision = params.twilight ? 2 : 3;
    const nextLightKey = `${nextFieldKey}:${tmpSunCloud.x.toFixed(precision)},${tmpSunCloud.y.toFixed(precision)},${tmpSunCloud.z.toFixed(precision)}`;
    if (nextLightKey !== lightKey) {
      bakeVolume(lightVol, illuminateProg, common, true);
      lightKey = nextLightKey;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(V, cellsVol.tex);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(V, lightVol.tex);
    }

    // Extract camera world basis & inverse projection for exact perspective lock with Three.js
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(camRight, camUp, camForward);
    camBasisArr[0] = camRight.x;
    camBasisArr[1] = camRight.y;
    camBasisArr[2] = camRight.z;
    camBasisArr[3] = camUp.x;
    camBasisArr[4] = camUp.y;
    camBasisArr[5] = camUp.z;
    camBasisArr[6] = camForward.x;
    camBasisArr[7] = camForward.y;
    camBasisArr[8] = camForward.z;

    // Reset temporal history when camera or mood moves significantly
    const camKey = `${nextLightKey}|${camForward.x.toFixed(4)},${camForward.y.toFixed(4)},${camForward.z.toFixed(4)}|${camRight.x.toFixed(4)}|${camera.fov.toFixed(2)}|${params.rig.exposure.toFixed(2)}|${params.rig.zenith[0].toFixed(3)}`;
    const cameraMoved = params.resetHistory || camKey !== prevFrameKey;
    prevFrameKey = camKey;
    if (cameraMoved) sequence = 0;

    const write = traceTargets[sequence % 2]!;
    const read = traceTargets[1 - (sequence % 2)]!;
    const historyBlend = softwareRenderer
      ? 0.0
      : cameraMoved
        ? 0.0
        : Math.min(0.84 - 0.5 * Math.abs(params.twilight?.warp ?? 0), sequence / (sequence + 1));

    const ce = params.celToWorld.elements;
    for (let i = 0; i < 9; i++) celArr[i] = ce[i]!;

    // 4. Raymarch volumetric clouds into ping-pong target
    if (twilightBuffer) {
      twilightBuffer.update(params.twilight);
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(T, twilightTexture);
      if (params.twilight) {
        gl.texSubImage2D(T, 0, 0, 0, TwilightGlBuffer.width, 1, gl.RGBA, gl.FLOAT, twilightBuffer.table);
      }
    }
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(T, read.tex);
    gl.bindFramebuffer(F, write.fb);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);

    const qLevel = softwareRenderer ? 0 : qualityTier === "high" ? 1 : 0;
    traceProg({
      ...common,
      resolution: [w, h],
      subpixel: softwareRenderer
        ? [0, 0]
        : [((sequence * 0.754877666 + 0.5) % 1) - 0.5, ((sequence * 0.56984029 + 0.5) % 1) - 0.5],
      camBasis: camBasisArr,
      invProj: camera.projectionMatrixInverse.elements,
      cloudYaw: dynamicCloudYaw,
      eye: coastal ? [0, 0, -19.4] : [0, spec.eyeY, spec.eyeZ],
      "tw[0]": twilightBuffer?.header,
      uTwilightTable: 5,
      zenith: params.rig.zenith,
      horizon: params.rig.horizon,
      below: params.rig.below,
      direct: params.rig.direct,
      sky: params.rig.sky,
      bounce: params.rig.bounce,
      worldMoonDir: [params.moonDir.x, params.moonDir.y, params.moonDir.z],
      worldMoonSunDir: [params.moonSunDir.x, params.moonSunDir.y, params.moonSunDir.z],
      worldPoleDir: [params.poleDir.x, params.poleDir.y, params.poleDir.z],
      celToWorld: celArr,
      nightFactor: params.nightFactor,
      darkClarity: params.darkClarity,
      seconds: params.twilight ? params.seconds : params.seconds * (0.65 + params.windSpeed * 0.09),
      scattering: params.rig.scattering,
      rays: params.rig.rays,
      haze: params.rig.haze * params.rig.mist,
      halo: params.rig.halo,
      exposure: params.rig.exposure,
      sequence: (sequence * 0.61803398875) % 1,
      blend: historyBlend,
      quality: qLevel,
      flow: [spec.shear, spec.lift, spec.swirl],
    });
    drawTri();

    // Generate mipmaps on the trace output for radial transmittance shafts & soft bloom
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(T, write.tex);
    gl.generateMipmap(T);

    // Project sun/moon into screen UV for transmittance-based radial light shafts
    tmpProj.copy(params.lightDir).multiplyScalar(1200).add(camera.position).project(camera);
    const emitterU = tmpProj.x * 0.5 + 0.5;
    const emitterV = tmpProj.y * 0.5 + 0.5;
    const inFront = tmpProj.z < 1.0 && tmpProj.z > -1.0;
    const edge = Math.min(emitterU, emitterV, 1 - emitterU, 1 - emitterV);
    const shaftEnergy = inFront
      ? Math.min(1, Math.max(0, (edge + 0.25) * 3.6)) * params.rig.rays * params.rig.haze * params.rig.halo
      : 0;
    const dRig = params.rig.direct;
    const shaftRgb = [
      Math.sqrt(Math.max(0, dRig[0])) * shaftEnergy * 1.68,
      Math.sqrt(Math.max(0, dRig[1])) * shaftEnergy * 1.68,
      Math.sqrt(Math.max(0, dRig[2])) * shaftEnergy * 1.68,
    ];

    // 5. Finish pass into Three.js outputTarget's underlying WebGLFramebuffer
    const rtProps = threeRenderer.properties.get(outputTarget) as {
      __webglFramebuffer?: WebGLFramebuffer;
    };
    const outFb = rtProps.__webglFramebuffer;
    if (outFb) {
      gl.bindFramebuffer(F, outFb);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.viewport(0, 0, w, h);
      finishProg({
        imageTex: 4,
        resolution: [w, h],
        emitter: [emitterU, emitterV],
        shaft: shaftRgb,
        filtering: qLevel === 0 || cameraMoved ? 0.68 : 0.18,
      });
      drawTri();
    }

    gl.bindVertexArray(null);
    gl.bindFramebuffer(F, null);
    threeRenderer.resetState();
    sequence++;
  };

  const dispose = (): void => {
    releaseAll();
  };

  return {
    outputTexture: outputTarget.texture,
    render,
    dispose,
  };
}
