// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * 3D Biomimetic Metropolis — Smooth Parametric Maritime, Aerial & Star-Yacht Fleets.
 *
 * Compiled into 4 lightweight GPU draw calls (7 total with the 3 architecture meshes):
 *   1. Foiling Carbon-Ivory Catamarans (`InstancedMesh`, 14 high / 7 low)
 *      Unlocks with `buildWeights[7]`, `[10]`, `[15]` (skimming the bay & Wave-Arch).
 *   2. Streamlined Pearl & Aquamarine Delta Gliders (`InstancedMesh`, 44 high / 20 low)
 *      Unlocks with `buildWeights[28]` along 5 smooth 3D laminar sky-ribbons weaving
 *      around the 360° island skyline and twisting Crown Spires.
 *   3. Needle-Hulled Silver Star-Clippers with Crescent Golden Solar-Wings
 *      (`InstancedMesh`, 12 high / 6 low) — unlocks with `buildWeights[35]` / `[39]`,
 *      ascending from the Crescent Marina and gliding around the Harmonic Ark & Sea-Portal.
 *   4. Minimal Tasteful Atmospheric Accents (`THREE.Points`, 1 draw call):
 *      Space-elevator climber lights on the orbital ribbon (`[35]`) and waterfall mist
 *      at the Nautilus Sea-Atoll (`[22]`) & Euler-Spiral Sky-Park (`[27]`).
 */
import * as THREE from "three";
import { SEA_LEVEL_Y, type QualityTier } from "./ocean-deck.js";
import { PROP_LIGHT_GLSL, type PropLightUniforms } from "./prop-lighting.js";
import { townToWorld } from "./village-site.js";

export interface SingularityTrafficStats {
  readonly aerodynes: number;
  readonly waterCraft: number;
  readonly starGalleons: number;
  readonly drawCalls: number;
  readonly particles: number;
}

export interface SingularityTrafficAssembly {
  readonly stats: SingularityTrafficStats;
  readonly group: THREE.Group;
  readonly update: (
    elapsedSec: number,
    buildWeights: readonly number[],
    nightFactor: number,
  ) => void;
  readonly dispose: () => void;
}

type Rgb = readonly [number, number, number];
type Vec3 = readonly [number, number, number];

function hexLinear(hex: number, scale = 0.66): Rgb {
  const sr = ((hex >> 16) & 0xff) / 255;
  const sg = ((hex >> 8) & 0xff) / 255;
  const sb = (hex & 0xff) / 255;
  return [
    Math.pow(sr, 2.2) * scale,
    Math.pow(sg, 2.2) * scale,
    Math.pow(sb, 2.2) * scale,
  ];
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

const PEARL_IVORY = hexLinear(0xf4efe6, 0.78);
const SILVER_PEARL = hexLinear(0xeef3f7, 0.82);
const CARBON_SLATE = hexLinear(0x1f3547, 0.54);
const AQUA_FOIL = hexLinear(0x56a39c, 0.66);
const CHAMPAGNE_TITANIUM = hexLinear(0xd8ba84, 0.74);
const CHAMPAGNE_WING = hexLinear(0xeac987, 0.84);
const GOSSAMER_GOLD = hexLinear(0xf3da9b, 0.86);

// High-value marker colors (> 0.92 in R or G triggers emissive glow in shader)
const HEADLIGHT_PEARL: Rgb = [0.98, 0.95, 0.86];
const CHAMPAGNE_WAKE: Rgb = [0.98, 0.82, 0.42];
const AQUA_WAKE: Rgb = [0.34, 0.96, 0.88];

// ---------------------------------------------------------------------------
// Smooth Parametric Craft Mesh Builder (explicit smooth C1 normals!)
// ---------------------------------------------------------------------------

class SmoothCraftBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  addVertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: Rgb): number {
    const len = Math.hypot(nx, ny, nz);
    const inv = len > 1e-7 ? 1 / len : 0;
    this.positions.push(x, y, z);
    this.normals.push(len > 1e-7 ? nx * inv : 0, len > 1e-7 ? ny * inv : 1, len > 1e-7 ? nz * inv : 0);
    this.colors.push(color[0], color[1], color[2]);
    return this.positions.length / 3 - 1;
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  /**
   * Smooth `(uSegs + 1) x (vSegs + 1)` parametric patch with central-difference normals.
   */
  addSmoothGrid(
    uSegs: number,
    vSegs: number,
    evalFn: (u: number, v: number) => { pos: Vec3; color: Rgb },
    wrapU = false,
  ): void {
    const nu = Math.max(2, Math.round(uSegs));
    const nv = Math.max(1, Math.round(vSegs));
    const grid: { pos: Vec3; color: Rgb }[][] = [];

    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const row: { pos: Vec3; color: Rgb }[] = [];
      for (let i = 0; i <= nu; i++) {
        const u = wrapU && i === nu ? 0 : i / nu;
        row.push(evalFn(u, v));
      }
      grid.push(row);
    }

    const ids: number[][] = [];
    for (let j = 0; j <= nv; j++) {
      const rowIds: number[] = [];
      for (let i = 0; i <= nu; i++) {
        const cell = grid[j]![i]!;
        const iPrev = wrapU ? (i === 0 || i === nu ? nu - 1 : i - 1) : Math.max(0, i - 1);
        const iNext = wrapU ? (i === nu ? 1 : i + 1) : Math.min(nu, i + 1);
        const jPrev = Math.max(0, j - 1);
        const jNext = Math.min(nv, j + 1);

        const pL = grid[j]![iPrev]!.pos;
        const pR = grid[j]![iNext]!.pos;
        const pD = grid[jPrev]![i]!.pos;
        const pU = grid[jNext]![i]!.pos;

        const dux = pR[0] - pL[0];
        const duy = pR[1] - pL[1];
        const duz = pR[2] - pL[2];
        const dvx = pU[0] - pD[0];
        const dvy = pU[1] - pD[1];
        const dvz = pU[2] - pD[2];

        let nx = duy * dvz - duz * dvy;
        let ny = duz * dvx - dux * dvz;
        let nz = dux * dvy - duy * dvx;

        if (nx * nx + ny * ny + nz * nz < 1e-9) {
          nx = 0;
          ny = j === 0 ? -1 : 1;
          nz = 0;
        }

        rowIds.push(this.addVertex(cell.pos[0], cell.pos[1], cell.pos[2], nx, ny, nz, cell.color));
      }
      ids.push(rowIds);
    }

    for (let j = 0; j < nv; j++) {
      const r0 = ids[j]!;
      const r1 = ids[j + 1]!;
      for (let i = 0; i < nu; i++) {
        this.quad(r0[i]!, r0[i + 1]!, r1[i + 1]!, r1[i]!);
      }
    }
  }

  /**
   * Streamlined Sears-Haack spindle / fuselage aligned along `+Z` (bow = `+Z`, stern = `-Z`).
   */
  spindleZ(opts: {
    readonly cx: number;
    readonly cy: number;
    readonly cz: number;
    readonly halfLen: number;
    readonly rx: number;
    readonly ry: number;
    readonly noseBias?: number;
    readonly camberY?: number;
    readonly uSegs: number;
    readonly vSegs: number;
    readonly colorFn: (u: number, v: number) => Rgb;
  }): void {
    const bias = opts.noseBias ?? 0.16;
    const camber = opts.camberY ?? 0.0;
    this.addSmoothGrid(
      opts.uSegs,
      opts.vSegs,
      (u, v) => {
        const s = v * 2 - 1; // -1 stern .. +1 bow
        const env = Math.pow(Math.max(0, 1 - s * s), 0.66) * (1 + bias * s);
        const a = -u * Math.PI * 2;
        const x = opts.cx + Math.cos(a) * opts.rx * env;
        const y = opts.cy + Math.sin(a) * opts.ry * env + camber * (1 - s * s);
        const z = opts.cz + s * opts.halfLen;
        return {
          pos: [x, y, z],
          color: opts.colorFn(u, v),
        };
      },
      true,
    );
  }

  /**
   * Swept Crescent Wing / Gossamer Solar-Wing Foil (`v = 0` root -> `v = 1` swept tip).
   */
  sweptCrescentWing(opts: {
    readonly rootX: number;
    readonly rootY: number;
    readonly rootZ: number;
    readonly spanX: number;
    readonly riseY: number;
    readonly sweepZ: number;
    readonly rootChord: number;
    readonly camber: number;
    readonly thickness: number;
    readonly uSegs: number;
    readonly vSegs: number;
    readonly colorInner: Rgb;
    readonly colorOuter: Rgb;
    readonly leadingEdgeColor?: Rgb;
  }): void {
    this.addSmoothGrid(
      opts.uSegs,
      opts.vSegs,
      (u, v) => {
        // Closed thin airfoil section around `u = 0..1`
        const a = -u * Math.PI * 2;
        const chordFrac = Math.cos(a) * 0.5; // -0.5 trailing .. +0.5 leading (+Z)
        const thickFrac = Math.sin(a);

        const chord = opts.rootChord * Math.pow(Math.max(0.03, 1 - v * 0.94), 0.65);
        const thick = opts.thickness * Math.pow(Math.max(0.04, 1 - v * 0.85), 0.7);
        const x = opts.rootX + opts.spanX * Math.pow(v, 0.92);
        const y =
          opts.rootY +
          opts.riseY * Math.pow(v, 1.15) +
          thickFrac * thick +
          opts.camber * (0.25 - chordFrac * chordFrac) * Math.sin(v * Math.PI);
        const z =
          opts.rootZ +
          opts.sweepZ * v * v +
          chordFrac * chord;

        const isLeading = opts.leadingEdgeColor !== undefined && chordFrac > 0.36;
        const col = isLeading
          ? opts.leadingEdgeColor!
          : mixRgb(opts.colorInner, opts.colorOuter, v);
        return { pos: [x, y, z], color: col };
      },
      true,
    );
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    geo.computeBoundingSphere();
    return geo;
  }
}

// ---------------------------------------------------------------------------
// Instanced Craft Shader (PROP_LIGHT_GLSL + Fresnel + Champagne Specular)
// ---------------------------------------------------------------------------

const INSTANCED_CRAFT_VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;

void main() {
  vColor = color;
  mat4 instModel = modelMatrix * instanceMatrix;
  vNormal = normalize(mat3(instModel) * normal);
  vec4 worldPos = instModel * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const INSTANCED_CRAFT_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
uniform float uTrafficNight;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;

void main() {
  // Luminous navigation & laminar ion trails encoded with R or G > 0.92
  float isLight = step(0.92, max(vColor.r, vColor.g));
  if (isLight > 0.5) {
    float boost = 0.95 + 0.9 * max(uNight, uTrafficNight) + 0.35 * uGolden;
    gl_FragColor = propFinish(vColor * boost * 1.45, vWorldPos);
    return;
  }

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uKeyDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 H = normalize(L + V);
  float ndl = max(dot(N, L), 0.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  vec3 keyRad = propKeyRadiance();
  vec3 lit = vColor * (keyRad * (0.24 + 0.82 * ndl) + propSkyFill(N) * 1.08);
  float spec = pow(max(dot(N, H), 0.0), 54.0);
  lit += keyRad * spec * 0.42 + uSkyAmbient * fresnel * 0.38;
  lit += vColor * vec3(1.12, 0.84, 0.48) * max(uNight, uTrafficNight) * 0.12;
  gl_FragColor = propFinish(lit, vWorldPos);
}
`;

// ---------------------------------------------------------------------------
// Minimal Atmospheric Accents Shader (Elevator Climbers + Waterfall Mist ONLY)
// ---------------------------------------------------------------------------

const ACCENT_VERT = /* glsl */ `
attribute float aKind;
attribute vec4 aParams;
attribute vec3 aColor;
attribute float aSize;

uniform float uTime;
uniform float uViewportHeight;
uniform vec3 uAccentWeights;
uniform vec3 uElevatorAnchor;
uniform vec3 uZigguratBase;
uniform vec3 uSkyParkMist;

varying vec4 vColor;

void main() {
  int kind = int(aKind + 0.5);
  float w = 0.0;
  if (kind == 0) w = uAccentWeights.x;
  else if (kind == 1) w = uAccentWeights.y;
  else w = uAccentWeights.z;

  if (w <= 0.002) {
    gl_Position = vec4(0.0, -9999.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec4(0.0);
    return;
  }

  float phase = aParams.x;
  float speed = aParams.y;
  float rad = aParams.z;
  float alt = aParams.w;

  vec3 pos = vec3(0.0);
  float alpha = w;

  if (kind == 0) {
    float cyc = fract(uTime * speed * 0.085 + phase);
    float dir = mod(floor(phase * 10.0), 2.0) < 0.5 ? 1.0 : -1.0;
    float frac = dir > 0.0 ? cyc : (1.0 - cyc);
    pos.x = uElevatorAnchor.x + dir * 0.42;
    pos.z = uElevatorAnchor.z + cos(phase * 6.2831) * 0.28;
    pos.y = uElevatorAnchor.y + 18.0 + frac * 125.0;
    alpha *= smoothstep(0.0, 0.08, frac) * (1.0 - smoothstep(0.92, 1.0, frac));
  } else if (kind == 1) {
    float cyc = fract(uTime * speed * 0.22 + phase);
    float ang = phase * 6.2831;
    pos.x = uZigguratBase.x + cos(ang) * (15.0 + cyc * rad);
    pos.z = uZigguratBase.z + sin(ang) * (15.0 + cyc * rad);
    pos.y = uZigguratBase.y + 0.5 + cyc * alt;
    alpha *= 0.34 * sin(cyc * 3.14159);
  } else {
    float cyc = fract(uTime * speed * 0.24 + phase);
    float ang = phase * 6.2831;
    pos.x = uSkyParkMist.x + cos(ang) * rad;
    pos.z = uSkyParkMist.z + sin(ang) * rad * 0.6;
    pos.y = uSkyParkMist.y + cyc * alt;
    alpha *= 0.30 * sin(cyc * 3.14159);
  }

  vec4 mv = viewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float px = aSize * projectionMatrix[1][1] * uViewportHeight * 0.5 / max(-mv.z, 0.1);
  gl_PointSize = clamp(max(px, 2.0 * uViewportHeight / 600.0), 0.0, 32.0);
  vColor = vec4(aColor, alpha);
}
`;

const ACCENT_FRAG = /* glsl */ `
uniform float uTrafficNight;
uniform float uGolden;
varying vec4 vColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 5.4) + exp(-r2 * 1.9) * 0.24;
  float boost = 0.78 + 0.38 * uTrafficNight + 0.22 * uGolden;
  gl_FragColor = vec4(vColor.rgb * core * vColor.a * boost, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Smooth Parametric Craft Builders (+Z forward)
// ---------------------------------------------------------------------------

/**
 * 1. Sleek Foiling Carbon-Ivory Catamaran (`+Z` bow, `-Z` stern).
 */
function buildFoilingCatamaranGeometry(high: boolean): THREE.BufferGeometry {
  const b = new SmoothCraftBuilder();
  const uS = high ? 12 : 8;
  const vS = high ? 10 : 7;

  // Twin wave-piercing carbon-ivory catamaran hulls
  for (const side of [-0.82, 0.82]) {
    b.spindleZ({
      cx: side,
      cy: 0.24,
      cz: 0,
      halfLen: 2.55,
      rx: 0.22,
      ry: 0.28,
      noseBias: 0.22,
      camberY: 0.04,
      uSegs: uS,
      vSegs: vS,
      colorFn: (_u, v) => (v > 0.88 ? CHAMPAGNE_TITANIUM : PEARL_IVORY),
    });

    // Submerged champagne-bronze hydrofoil T-struts
    b.sweptCrescentWing({
      rootX: side,
      rootY: 0.15,
      rootZ: 0.45,
      spanX: side > 0 ? -0.18 : 0.18,
      riseY: -0.58,
      sweepZ: -0.18,
      rootChord: 0.32,
      camber: 0.0,
      thickness: 0.04,
      uSegs: 6,
      vSegs: 3,
      colorInner: CHAMPAGNE_TITANIUM,
      colorOuter: CHAMPAGNE_TITANIUM,
    });
  }

  // Cambered aerodynamic cross-bridge wing & teardrop sapphire cabin pod
  b.sweptCrescentWing({
    rootX: -0.85,
    rootY: 0.46,
    rootZ: -0.15,
    spanX: 1.7,
    riseY: 0.0,
    sweepZ: 0.0,
    rootChord: 2.35,
    camber: 0.14,
    thickness: 0.09,
    uSegs: 8,
    vSegs: 6,
    colorInner: SILVER_PEARL,
    colorOuter: PEARL_IVORY,
  });

  b.spindleZ({
    cx: 0,
    cy: 0.68,
    cz: -0.1,
    halfLen: 1.35,
    rx: 0.62,
    ry: 0.32,
    noseBias: 0.12,
    camberY: 0.08,
    uSegs: uS,
    vSegs: 8,
    colorFn: (u) => (Math.sin(u * Math.PI * 2) < -0.15 ? CARBON_SLATE : SILVER_PEARL),
  });

  // Subtle pearl bow beacon & aquamarine hydrofoil wake glint
  b.spindleZ({
    cx: 0,
    cy: 0.56,
    cz: 1.28,
    halfLen: 0.18,
    rx: 0.16,
    ry: 0.08,
    uSegs: 6,
    vSegs: 3,
    colorFn: () => HEADLIGHT_PEARL,
  });
  b.spindleZ({
    cx: 0,
    cy: 0.48,
    cz: -1.65,
    halfLen: 0.32,
    rx: 0.24,
    ry: 0.06,
    uSegs: 6,
    vSegs: 3,
    colorFn: () => AQUA_WAKE,
  });

  return b.build();
}

/**
 * 2. Streamlined Pearl & Aquamarine Blended-Wing-Body Delta Glider (`+Z` forward).
 */
function buildDeltaAerodyneGeometry(high: boolean): THREE.BufferGeometry {
  const b = new SmoothCraftBuilder();
  const uS = high ? 14 : 10;
  const vS = high ? 10 : 7;

  // Lifting-body pearl-silver teardrop fuselage with flush sapphire dorsal canopy
  b.spindleZ({
    cx: 0,
    cy: 0,
    cz: 0,
    halfLen: 2.35,
    rx: 0.62,
    ry: 0.34,
    noseBias: 0.24,
    camberY: 0.07,
    uSegs: uS,
    vSegs: vS,
    colorFn: (u, v) => {
      const topSide = -Math.sin(u * Math.PI * 2);
      if (v > 0.38 && v < 0.82 && topSide > 0.32) return CARBON_SLATE;
      return SILVER_PEARL;
    },
  });

  // Swept dihedral pearl-and-aquamarine crescent delta wings
  for (const side of [-1, 1]) {
    b.sweptCrescentWing({
      rootX: side * 0.42,
      rootY: -0.02,
      rootZ: 0.15,
      spanX: side * 1.55,
      riseY: 0.28,
      sweepZ: -1.15,
      rootChord: 1.65,
      camber: 0.08,
      thickness: 0.06,
      uSegs: 8,
      vSegs: 6,
      colorInner: SILVER_PEARL,
      colorOuter: AQUA_FOIL,
      leadingEdgeColor: CHAMPAGNE_TITANIUM,
    });

    // Slender luminous aquamarine wingtip laminar trail
    b.spindleZ({
      cx: side * 1.92,
      cy: 0.25,
      cz: -1.55,
      halfLen: 0.95,
      rx: 0.08,
      ry: 0.06,
      noseBias: 0.3,
      uSegs: 6,
      vSegs: 4,
      colorFn: () => AQUA_WAKE,
    });
  }

  // Nose light + warm champagne center ion wake
  b.spindleZ({
    cx: 0,
    cy: 0.02,
    cz: 2.28,
    halfLen: 0.22,
    rx: 0.2,
    ry: 0.09,
    uSegs: 6,
    vSegs: 3,
    colorFn: () => HEADLIGHT_PEARL,
  });
  b.spindleZ({
    cx: 0,
    cy: 0.02,
    cz: -2.75,
    halfLen: 0.85,
    rx: 0.18,
    ry: 0.1,
    noseBias: 0.35,
    uSegs: 6,
    vSegs: 4,
    colorFn: () => CHAMPAGNE_WAKE,
  });

  return b.build();
}

/**
 * 3. Needle-Hulled Silver Star-Clipper with Swept Crescent Golden Gossamer Solar-Wings!
 * Replaces any boxy galleon shapes with museum-grade sculptural solar-sail elegance.
 */
function buildStarYachtGeometry(high: boolean): THREE.BufferGeometry {
  const b = new SmoothCraftBuilder();
  const uS = high ? 16 : 12;
  const vS = high ? 14 : 10;

  // Ultra-sleek silver-pearl & champagne-titanium needle hull (`L = 11.2u`)
  b.spindleZ({
    cx: 0,
    cy: 0,
    cz: 0.2,
    halfLen: 5.6,
    rx: 0.68,
    ry: 0.56,
    noseBias: 0.22,
    camberY: 0.12,
    uSegs: uS,
    vSegs: vS,
    colorFn: (u, v) => {
      const topSide = -Math.sin(u * Math.PI * 2);
      if (v > 0.88) return CHAMPAGNE_TITANIUM;
      if (v > 0.45 && v < 0.76 && topSide > 0.42) return CARBON_SLATE;
      return SILVER_PEARL;
    },
  });

  // Twin vast swept double-curved crescent golden gossamer solar-wings (port & starboard)!
  for (const side of [-1, 1]) {
    b.sweptCrescentWing({
      rootX: side * 0.45,
      rootY: 0.18,
      rootZ: 0.65,
      spanX: side * 5.8,
      riseY: 2.65,
      sweepZ: -3.2,
      rootChord: 3.4,
      camber: 0.42,
      thickness: 0.055,
      uSegs: high ? 10 : 8,
      vSegs: high ? 10 : 7,
      colorInner: CHAMPAGNE_WING,
      colorOuter: GOSSAMER_GOLD,
      leadingEdgeColor: CHAMPAGNE_TITANIUM,
    });

    // Secondary lower stabilizing crescent solar-vane
    b.sweptCrescentWing({
      rootX: side * 0.35,
      rootY: -0.12,
      rootZ: -0.8,
      spanX: side * 2.8,
      riseY: -1.15,
      sweepZ: -1.85,
      rootChord: 1.85,
      camber: -0.2,
      thickness: 0.045,
      uSegs: 8,
      vSegs: 6,
      colorInner: CHAMPAGNE_TITANIUM,
      colorOuter: GOSSAMER_GOLD,
    });
  }

  // Tall graceful dorsal crescent solar-fin arching aft from the spine!
  b.addSmoothGrid(
    8,
    high ? 10 : 7,
    (u, v) => {
      const a = -u * Math.PI * 2;
      const chordFrac = Math.cos(a) * 0.5;
      const thickFrac = Math.sin(a);
      const chord = 2.8 * Math.pow(Math.max(0.04, 1 - v * 0.92), 0.65);
      const thick = 0.05 * (1 - v * 0.75);
      const x = thickFrac * thick;
      const y = 0.42 + 5.2 * Math.pow(v, 0.92);
      const z = 0.35 - 2.65 * v * v + chordFrac * chord;
      const col = chordFrac > 0.36 ? CHAMPAGNE_TITANIUM : mixRgb(CHAMPAGNE_WING, GOSSAMER_GOLD, v);
      return { pos: [x, y, z], color: col };
    },
    true,
  );

  // Luminous aquamarine-gold ion drive star at stern + needle bow light
  b.spindleZ({
    cx: 0,
    cy: 0.04,
    cz: -5.65,
    halfLen: 1.15,
    rx: 0.28,
    ry: 0.28,
    noseBias: 0.3,
    uSegs: 8,
    vSegs: 4,
    colorFn: () => AQUA_WAKE,
  });
  b.spindleZ({
    cx: 0,
    cy: 0.08,
    cz: 5.75,
    halfLen: 0.25,
    rx: 0.12,
    ry: 0.12,
    uSegs: 6,
    vSegs: 3,
    colorFn: () => CHAMPAGNE_WAKE,
  });

  return b.build();
}

// ---------------------------------------------------------------------------
// Deterministic PRNG
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Main Traffic Builder
// ---------------------------------------------------------------------------

export function buildSingularityTraffic(
  lightUniforms: PropLightUniforms,
  qualityTier: QualityTier,
): SingularityTrafficAssembly {
  const high = qualityTier === "high";
  const waterCount = high ? 14 : 7;
  const aeroCount = high ? 44 : 20;
  const galleonCount = high ? 12 : 6;
  const rand = mulberry32(0x501a4902);

  const uTrafficNight = { value: 0 };
  const craftUniforms: Record<string, THREE.IUniform> = {
    ...lightUniforms,
    uTrafficNight,
  };

  const craftMat = new THREE.ShaderMaterial({
    vertexShader: INSTANCED_CRAFT_VERT,
    fragmentShader: INSTANCED_CRAFT_FRAG,
    uniforms: craftUniforms,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  // -------------------------------------------------------------------------
  // 1. Foiling Carbon-Ivory Catamarans (slots 7, 10, 15)
  // -------------------------------------------------------------------------
  const hydroGeo = buildFoilingCatamaranGeometry(high);
  const hydroMesh = new THREE.InstancedMesh(hydroGeo, craftMat, waterCount);
  hydroMesh.frustumCulled = false;
  hydroMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const [gateX, gateZ] = townToWorld(16, -44);

  interface WaterRoute {
    readonly rz: number;
    readonly cx: number;
    readonly tilt: number;
    readonly speed: number;
    readonly rx: number;
    readonly slot: 7 | 10 | 15;
    readonly scale: number;
    readonly phase: number;
    readonly cz: number;
  }

  const waterRoutes: WaterRoute[] = [];
  for (let i = 0; i < waterCount; i++) {
    const frac = i / waterCount;
    const slot: 7 | 10 | 15 = frac < 0.28 ? 7 : frac < 0.65 ? 10 : 15;
    const band = i % 3;
    const cx = band === 0 ? 156 : band === 1 ? 186 : gateX + 10;
    const cz = band === 0 ? -198 : band === 1 ? -214 : gateZ + 6;
    const rx = 16 + (i % 4) * 6.5;
    const rz = 8.5 + (i % 3) * 4.2;
    waterRoutes.push({
      cx,
      cz,
      rx,
      rz,
      tilt: 0.25 + (i % 3) * 0.16,
      speed: (slot === 10 ? 0.26 : slot === 15 ? 0.18 : 0.14) * (i % 2 === 0 ? 1 : -1),
      phase: rand() * Math.PI * 2,
      scale: slot === 15 ? 1.24 : slot === 10 ? 0.96 : 0.85,
      slot,
    });
  }

  // -------------------------------------------------------------------------
  // 2. Streamlined Delta Gliders along 5 Smooth 3D Laminar Sky-Ribbons (slot 28)
  // -------------------------------------------------------------------------
  const aeroGeo = buildDeltaAerodyneGeometry(high);
  const aeroMesh = new THREE.InstancedMesh(aeroGeo, craftMat, aeroCount);
  aeroMesh.frustumCulled = false;
  aeroMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const [spireCx, spireCz] = townToWorld(4, 64);

  interface AeroSpec {
    readonly lane: number;
    readonly yOff: number;
    readonly phase: number;
    readonly scale: number;
    readonly upperTier: boolean;
    readonly speed: number;
    readonly radialOff: number;
  }

  const aeroSpecs: AeroSpec[] = [];
  for (let i = 0; i < aeroCount; i++) {
    const lane = i % 5;
    const dir = lane % 2 === 0 ? 1 : -1;
    aeroSpecs.push({
      lane,
      phase: (i / aeroCount) * Math.PI * 2 + rand() * 0.4,
      speed: (0.14 + lane * 0.024 + rand() * 0.022) * dir,
      radialOff: (rand() - 0.5) * 6.5,
      yOff: (rand() - 0.5) * 2.2,
      scale: (0.94 + rand() * 0.24) * 0.5, // 0.50x true-scale (~2.3u sleek pearl-aquamarine darts!)
      upperTier: lane >= 3,
    });
  }

  // 5 smooth 3D laminar sky-ribbons wrapping 360° around Pine Island & weaving between the Crown Spires!
  const evalSkyway = (
    lane: number,
    t: number,
    radOff: number,
    yOff: number,
    out: THREE.Vector3,
  ): void => {
    if (lane === 0) {
      // Full 360° perimeter coastal sky-ribbon encircling South Harbor, East Ridge, North Cliff & West Bluff!
      const rx = 74 + radOff;
      const rz = 56 + radOff * 0.7;
      out.set(
        spireCx - 4 + Math.cos(t) * rx,
        12.5 + yOff * 0.6 + Math.sin(t * 2) * 2.2,
        spireCz + 6 + Math.sin(t) * rz,
      );
    } else if (lane === 1) {
      // Figure-8 laminar ribbon weaving directly around the 3 Crown Spires & Supertree!
      const rx = 56 + radOff;
      const rz = 32 + radOff * 0.5;
      out.set(
        spireCx + Math.sin(t) * rx,
        18.5 + yOff * 0.55 + Math.cos(t * 2) * 2.2,
        spireCz + 6 + Math.sin(t * 2) * rz * 0.62,
      );
    } else if (lane === 2) {
      // Grand trans-bay skyway linking the Cumulus Aero-Atolls & Pine Island skyline
      const rx = 144 + radOff * 1.1;
      const rz = 28 + radOff * 0.5;
      out.set(
        46 + Math.cos(t) * rx,
        22.5 + yOff * 0.55 + Math.sin(t) * 2.2,
        -304 + Math.sin(t) * rz,
      );
    } else if (lane === 3) {
      // High-altitude 360° crown circuit embracing both South & North Helical Towers!
      const rx = 62 + radOff;
      const rz = 46 + radOff * 0.6;
      out.set(
        spireCx - 2 + Math.cos(t) * rx,
        28.5 + yOff * 0.5 + Math.sin(t * 3) * 1.6,
        spireCz - 4 + Math.sin(t) * rz,
      );
    } else {
      // Upper laminar ribbon linking East & West Aero-Atolls across the Crown Spires
      const rx = 124 + radOff;
      const rz = 24 + radOff * 0.45;
      out.set(
        58 + Math.sin(t) * rx,
        34.0 + yOff * 0.45 + Math.cos(t * 2) * 1.5,
        -312 + Math.sin(t * 2) * rz * 0.65,
      );
    }
  };

  // -------------------------------------------------------------------------
  // 3. Needle-Hulled Silver Star-Clippers with Crescent Golden Solar-Wings
  // -------------------------------------------------------------------------
  const galleonGeo = buildStarYachtGeometry(high);
  const galleonMesh = new THREE.InstancedMesh(galleonGeo, craftMat, galleonCount);
  galleonMesh.frustumCulled = false;
  galleonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  interface StarYachtSpec {
    readonly altOff: number;
    readonly speed: number;
    readonly phase: number;
    readonly radOff: number;
    readonly scale: number;
    readonly routeKind: 0 | 1 | 2;
    readonly earlyUnlock: boolean;
  }

  const yachtSpecs: StarYachtSpec[] = [];
  for (let i = 0; i < galleonCount; i++) {
    const routeKind = (i % 3) as 0 | 1 | 2;
    yachtSpecs.push({
      routeKind,
      phase: (i / galleonCount) * Math.PI * 2 + rand() * 0.35,
      speed: 0.082 + rand() * 0.036,
      altOff: (rand() - 0.5) * 5.0,
      radOff: (rand() - 0.5) * 11.0,
      scale: (1.08 + rand() * 0.28) * 0.48, // 0.48x true-scale!
      earlyUnlock: i < Math.ceil(galleonCount / 3),
    });
  }

  const evalStarYachtRoute = (
    sp: StarYachtSpec,
    t: number,
    out: THREE.Vector3,
  ): void => {
    if (sp.routeKind === 0) {
      // High-altitude spiral ascent offshore (strictly y >= 22, z <= -230 so it never photobombs south harbor!)
      const frac = (((t * 0.3 + sp.phase / (Math.PI * 2)) % 1) + 1) % 1;
      const ang = frac * Math.PI * 2.2 + sp.phase;
      const spiralR = 12 + frac * (28 + sp.radOff);
      out.set(
        205 - frac * 240 + Math.cos(ang) * spiralR,
        23.0 + frac * 54.0 + Math.max(0, sp.altOff * 0.5),
        -246 - frac * 195 + Math.sin(ang) * 14.0,
      );
    } else if (sp.routeKind === 1) {
      // Serene orbital circuit around the Twin-Crescent Harmonic Ark (-154, +38, -435)
      const rx = 52 + sp.radOff;
      const rz = 38 + sp.radOff * 0.6;
      out.set(
        -154 + Math.cos(t) * rx,
        38.0 + sp.altOff * 0.6 + Math.sin(t * 2) * 4.5,
        -435 + Math.sin(t) * rz,
      );
    } else {
      // High celestial loop linking the Möbius Sea-Portal & Garden Moon (strictly y >= 22, z <= -255)
      const rx = 48 + sp.radOff * 0.7;
      const rz = 36 + sp.radOff * 0.5;
      out.set(
        -112 + Math.cos(t) * rx,
        28.5 + sp.altOff * 0.5 + Math.sin(t) * 4.5,
        -310 + Math.sin(t) * rz,
      );
    }
    if (out.y < 20.5) out.y = 20.5;
    if (out.z > -226.0) out.z = -226.0;
  };

  // -------------------------------------------------------------------------
  // 4. Minimal Tasteful Atmospheric Accents (Elevator Climbers + Waterfall Mist)
  // -------------------------------------------------------------------------
  const climberCount = high ? 6 : 4;
  const zigMistCount = high ? 16 : 8;
  const skyMistCount = high ? 14 : 7;
  const totalParticles = climberCount + zigMistCount + skyMistCount;

  const pPos = new Float32Array(totalParticles * 3);
  const pKind = new Float32Array(totalParticles);
  const pParams = new Float32Array(totalParticles * 4);
  const pColor = new Float32Array(totalParticles * 3);
  const pSize = new Float32Array(totalParticles);

  let idx = 0;
  const pushAccent = (
    kind: number,
    phase: number,
    speed: number,
    rad: number,
    alt: number,
    r: number,
    g: number,
    b: number,
    size: number,
  ): void => {
    pKind[idx] = kind;
    pParams[idx * 4] = phase;
    pParams[idx * 4 + 1] = speed;
    pParams[idx * 4 + 2] = rad;
    pParams[idx * 4 + 3] = alt;
    pColor[idx * 3] = r;
    pColor[idx * 3 + 1] = g;
    pColor[idx * 3 + 2] = b;
    pSize[idx] = size;
    idx++;
  };

  for (let i = 0; i < climberCount; i++) {
    pushAccent(0, i / climberCount + rand() * 0.02, 0.62 + rand() * 0.22, 0, 0, 1.0, 0.92, 0.68, 1.05 + rand() * 0.35);
  }
  for (let i = 0; i < zigMistCount; i++) {
    pushAccent(1, rand(), 0.7 + rand() * 0.5, 4.5 + rand() * 4.0, 4.0 + rand() * 3.5, 0.78, 0.94, 0.98, 4.0 + rand() * 2.2);
  }
  for (let i = 0; i < skyMistCount; i++) {
    pushAccent(2, rand(), 0.65 + rand() * 0.5, 8.0 + rand() * 10.0, 5.5 + rand() * 3.5, 0.8, 0.95, 0.98, 3.8 + rand() * 2.0);
  }

  const accentGeo = new THREE.BufferGeometry();
  accentGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  accentGeo.setAttribute("aKind", new THREE.BufferAttribute(pKind, 1));
  accentGeo.setAttribute("aParams", new THREE.BufferAttribute(pParams, 4));
  accentGeo.setAttribute("aColor", new THREE.BufferAttribute(pColor, 3));
  accentGeo.setAttribute("aSize", new THREE.BufferAttribute(pSize, 1));

  const [elevX, elevZ] = townToWorld(86, 26);
  const uViewportHeight = { value: 600 };
  const uAccentWeights = { value: new THREE.Vector3(0, 0, 0) };

  const accentMat = new THREE.ShaderMaterial({
    vertexShader: ACCENT_VERT,
    fragmentShader: ACCENT_FRAG,
    uniforms: {
      uTime: lightUniforms.uTime,
      uGolden: lightUniforms.uGolden,
      uTrafficNight,
      uViewportHeight,
      uAccentWeights,
      uElevatorAnchor: { value: new THREE.Vector3(elevX, SEA_LEVEL_Y, elevZ) },
      uZigguratBase: { value: new THREE.Vector3(-46, SEA_LEVEL_Y, -235) },
      uSkyParkMist: { value: new THREE.Vector3(spireCx, 3.5, spireCz + 6) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const accentPoints = new THREE.Points(accentGeo, accentMat);
  accentPoints.frustumCulled = false;
  accentPoints.renderOrder = 4;
  const vpSize = new THREE.Vector2();
  accentPoints.onBeforeRender = (renderer) => {
    uViewportHeight.value = renderer.getDrawingBufferSize(vpSize).y;
  };

  const group = new THREE.Group();
  group.name = "SingularityTraffic";
  group.add(hydroMesh, aeroMesh, galleonMesh, accentPoints);

  const dummy = new THREE.Object3D();
  const posNow = new THREE.Vector3();
  const posAhead = new THREE.Vector3();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  const stats: SingularityTrafficStats = {
    waterCraft: waterCount,
    aerodynes: aeroCount,
    starGalleons: galleonCount,
    particles: totalParticles,
    drawCalls: 4,
  };

  const update = (
    elapsedSec: number,
    buildWeights: readonly number[],
    nightFactor: number,
  ): void => {
    uTrafficNight.value = nightFactor;
    const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;

    // 1. Update Foiling Carbon-Ivory Catamarans
    const w7 = buildWeights[7] ?? 0;
    const w10 = buildWeights[10] ?? 0;
    const w15 = buildWeights[15] ?? 0;
    const anyWater = w7 > 0.002 || w10 > 0.002 || w15 > 0.002;
    hydroMesh.visible = anyWater;

    if (anyWater) {
      for (let i = 0; i < waterCount; i++) {
        const r = waterRoutes[i]!;
        const w = r.slot === 7 ? w7 : r.slot === 10 ? w10 : w15;
        if (w <= 0.002) {
          hydroMesh.setMatrixAt(i, zeroMat);
          continue;
        }
        const a0 = t * r.speed + r.phase;
        const a1 = a0 + (r.speed >= 0 ? 0.08 : -0.08);
        const ct = Math.cos(r.tilt);
        const st = Math.sin(r.tilt);

        const lx0 = Math.cos(a0) * r.rx;
        const lz0 = Math.sin(a0) * r.rz;
        const x0 = r.cx + lx0 * ct - lz0 * st;
        const z0 = r.cz + lx0 * st + lz0 * ct;

        const lx1 = Math.cos(a1) * r.rx;
        const lz1 = Math.sin(a1) * r.rz;
        const x1 = r.cx + lx1 * ct - lz1 * st;
        const z1 = r.cz + lx1 * st + lz1 * ct;

        const y = SEA_LEVEL_Y + (r.slot === 10 ? 0.42 : 0.22) + Math.sin(t * 2.1 + r.phase) * 0.08;
        const s = r.scale * (1 - Math.pow(1 - Math.min(1, w), 3));

        dummy.position.set(x0, y, z0);
        dummy.lookAt(x1, y, z1);
        dummy.rotateZ(r.speed >= 0 ? -0.06 : 0.06);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        hydroMesh.setMatrixAt(i, dummy.matrix);
      }
      hydroMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update Streamlined Delta Gliders / Aerodynes
    const w28 = buildWeights[28] ?? 0;
    const w29 = buildWeights[29] ?? 0;
    const anyAero = w28 > 0.002 || w29 > 0.002;
    aeroMesh.visible = anyAero;

    if (anyAero) {
      for (let i = 0; i < aeroCount; i++) {
        const sp = aeroSpecs[i]!;
        const w = sp.upperTier ? Math.max(w28 * 0.65, w29) : w28;
        if (w <= 0.002) {
          aeroMesh.setMatrixAt(i, zeroMat);
          continue;
        }
        const a0 = t * sp.speed + sp.phase;
        const a1 = a0 + (sp.speed >= 0 ? 0.04 : -0.04);
        evalSkyway(sp.lane, a0, sp.radialOff, sp.yOff, posNow);
        evalSkyway(sp.lane, a1, sp.radialOff, sp.yOff, posAhead);

        const s = sp.scale * (1 - Math.pow(1 - Math.min(1, w), 3));
        dummy.position.copy(posNow);
        dummy.lookAt(posAhead);
        dummy.rotateZ(sp.speed >= 0 ? -0.18 : 0.18);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        aeroMesh.setMatrixAt(i, dummy.matrix);
      }
      aeroMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Update Needle-Hulled Silver Star-Clippers
    const w35 = buildWeights[35] ?? 0;
    const w39 = buildWeights[39] ?? 0;
    const anyGalleon = w35 > 0.002 || w39 > 0.002;
    galleonMesh.visible = anyGalleon;

    if (anyGalleon) {
      for (let i = 0; i < galleonCount; i++) {
        const sp = yachtSpecs[i]!;
        const w = sp.earlyUnlock ? Math.max(w35, w39) : w39;
        if (w <= 0.002) {
          galleonMesh.setMatrixAt(i, zeroMat);
          continue;
        }
        const a0 = t * sp.speed + sp.phase;
        const a1 = a0 + 0.05;
        evalStarYachtRoute(sp, a0, posNow);
        evalStarYachtRoute(sp, a1, posAhead);

        const s = sp.scale * (1 - Math.pow(1 - Math.min(1, w), 3));
        dummy.position.copy(posNow);
        dummy.lookAt(posAhead);
        dummy.rotateZ(Math.sin(t * 0.65 + sp.phase) * 0.12);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        galleonMesh.setMatrixAt(i, dummy.matrix);
      }
      galleonMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Update minimal atmospheric accents
    const w22 = Math.min(1, Math.max(0, buildWeights[22] ?? 0));
    const w27 = Math.min(1, Math.max(0, buildWeights[27] ?? 0));
    const w35Clamped = Math.min(1, Math.max(0, w35));
    uAccentWeights.value.set(w35Clamped, w22, w27);
    accentPoints.visible = w35Clamped > 0.002 || w22 > 0.002 || w27 > 0.002;

    group.visible =
      hydroMesh.visible || aeroMesh.visible || galleonMesh.visible || accentPoints.visible;
  };

  const dispose = (): void => {
    hydroGeo.dispose();
    aeroGeo.dispose();
    galleonGeo.dispose();
    craftMat.dispose();
    accentGeo.dispose();
    accentMat.dispose();
  };

  return { group, stats, update, dispose };
}
