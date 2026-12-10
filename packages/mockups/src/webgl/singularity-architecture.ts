// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * 3D Biomimetic Metropolis — 48-Slot Parametric Architecture & Multi-Scale Shader Renderer.
 *
 * Inspired by Zaha Hadid, Santiago Calatrava, MAD Architects, Vincent Callebaut,
 * Gardens by the Bay, and Arrival — sculpted for both the coastal desk vista AND
 * close-up 360° City Orbit inspection (`distance = 30..120` units).
 *
 * All 48 architectural & narrative milestones (slots 0..47) compile into
 * just 3 batched GPU draw calls:
 *   1. Opaque Architecture (multi-scale procedural `aFacade` shader: carved pearl
 *      alabaster, 80-story illuminated curtain-wall glass & louver fins, brushed
 *      champagne-titanium diagrids, and layered Mediterranean sky-terraces)
 *   2. Translucent Architectural Glass & Flowing Water Veils (Fresnel sea-glass
 *      conservatory shells, fine mullions, cascading waterfalls & portal horizons)
 *   3. Photonic Champagne-Gold, Harmonic & Crisis Emissives (additive accents)
 */
import * as THREE from "three";
import { islandSurfaceY, SEA_LEVEL_Y, type QualityTier } from "./ocean-deck.js";
import { PROP_LIGHT_GLSL, type PropLightUniforms } from "./prop-lighting.js";
import { townToWorld } from "./village-site.js";

export const SINGULARITY_SLOT_COUNT = 48;

export interface SingularityArchitectureStats {
  readonly vertices: number;
  readonly triangles: number;
  readonly drawCalls: number;
}

export interface SingularityArchitectureAssembly {
  readonly group: THREE.Group;
  readonly stats: SingularityArchitectureStats;
  readonly update: (
    elapsedSec: number,
    buildWeights: readonly number[],
    nightFactor: number,
  ) => void;
  readonly dispose: () => void;
}

type Rgb = readonly [number, number, number];
type Vec3 = readonly [number, number, number];

/** Converts an sRGB hex color to linear reflectance calibrated to PROP_LIGHT_GLSL. */
function hexLinear(hex: number, scale = 0.64): Rgb {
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

function shade(c: Rgb, k: number): Rgb {
  return [c[0] * k, c[1] * k, c[2] * k];
}

// ---------------------------------------------------------------------------
// Facade Material Kinds (`aFacade.z`)
// ---------------------------------------------------------------------------
const MAT_SHELL = 0; // Pearl Alabaster / Carved Travertine Shell
const MAT_CURTAIN = 1; // Skyscraper Curtain-Wall Glass & 80-Story Illuminated Louvers
const MAT_METAL = 2; // Champagne Brushed Titanium / Bronze Structural Diagrid & Ribs
const MAT_FOLIAGE = 3; // Layered Mediterranean Botanical Sky-Terraces
const MAT_WATER_FLOW = 4; // Cascading Translucent Waterfalls, Mist Veils & Horizons

// ---------------------------------------------------------------------------
// Calibrated Biomimetic Metropolis Material Palette (ACES linear)
// ---------------------------------------------------------------------------
const PEARL_ALABASTER = hexLinear(0xf2ede4, 0.78);
const PEARL_BRIGHT = hexLinear(0xf7f3ec, 0.82);
const TRAVERTINE_WARM = hexLinear(0xe8dfd1, 0.7);
const TRAVERTINE_BASE = hexLinear(0xd9cebe, 0.6);
const SILVER_PEARL = hexLinear(0xeef2f5, 0.78);

const CURTAIN_SAPPHIRE = hexLinear(0x113654, 0.58);
const CURTAIN_AQUA = hexLinear(0x184c66, 0.62);
const CURTAIN_JADE = hexLinear(0x1e5a58, 0.62);

const CHAMPAGNE_TITANIUM = hexLinear(0xd8ba84, 0.74);
const CHAMPAGNE_GOLD = hexLinear(0xe5c78e, 0.8);
const BRONZE_WARM = hexLinear(0xc99e5a, 0.68);
const BRONZE_DEEP = hexLinear(0x8c6836, 0.56);
const CEDAR_LAM = hexLinear(0xa47449, 0.6);
const CEDAR_DEEP = hexLinear(0x734e30, 0.52);

const CYPRESS_DEEP = hexLinear(0x285e34, 0.72);
const EMERALD_TERRACE = hexLinear(0x3f7842, 0.76);
const OLIVE_CANOPY = hexLinear(0x588e48, 0.8);
const CITRUS_ACCENT = hexLinear(0xe8be54, 0.8);

const LUNAR_SELENITE = hexLinear(0xd8d0c2, 0.76);
const LUNAR_TRAVERTINE = hexLinear(0xbab0a0, 0.7);
const BASALT_CRATER = hexLinear(0x2c2829, 0.48);
const VOLCANIC_ASH = hexLinear(0x3b3639, 0.5);
const TOASTED_BRIOCHE = hexLinear(0xd69f56, 0.68);
const RUBY_TOMATO = hexLinear(0xb84032, 0.6);

// Translucent & Additive Linear Tints
const SEA_GLASS: Rgb = [0.52, 0.78, 0.84];
const JADE_GLASS: Rgb = [0.44, 0.82, 0.74];
const GOLD_LOTUS_GLASS: Rgb = [0.76, 0.84, 0.62];
const WATER_CASCADE: Rgb = [0.42, 0.84, 0.92];
const WATER_MIST: Rgb = [0.76, 0.92, 0.96];

const CHAMPAGNE_GLOW: Rgb = [1.0, 0.88, 0.62];
const GOLD_GLOW: Rgb = [1.0, 0.76, 0.38];
const AMBER_2700K: Rgb = [1.0, 0.68, 0.3];
const AQUA_HARMONIC: Rgb = [0.32, 0.9, 0.88];
const SOLAR_CORE: Rgb = [1.0, 0.95, 0.82];
const FLAME_AMBER: Rgb = [1.0, 0.48, 0.14];
const FLAME_GOLD: Rgb = [1.0, 0.82, 0.28];
const MAGMA_RED: Rgb = [1.0, 0.28, 0.09];

// ---------------------------------------------------------------------------
// Animation modes encoded in aAnim.y
// ---------------------------------------------------------------------------
const ANIM_STATIC = 0;
const ANIM_ROTOR = 1;
const ANIM_FLOAT = 2;
const ANIM_ORBIT = 3;

interface TagState {
  slot: number;
  baseY: number;
  mode: number;
  phase: number;
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  alpha: number;
}

export interface SmoothEvalPoint {
  readonly pos: Vec3;
  readonly normal?: Vec3 | undefined;
  readonly color: Rgb;
  readonly facade: Vec3;
  readonly alpha?: number | undefined;
}

/**
 * Smooth Parametric Multi-Attribute Mesh Builder.
 * Explicitly authors C1/C2 analytical & central-difference smooth normals alongside
 * `aFacade = vec3(uWrap, heightUnits, matKind)` for multi-scale architectural shading.
 */
class TaggedMeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly facades: number[] = [];
  private readonly slots: number[] = [];
  private readonly anims: number[] = [];
  private readonly pivots: number[] = [];
  private readonly alphas: number[] = [];
  private readonly indices: number[] = [];

  private tag: TagState = {
    slot: 0,
    baseY: SEA_LEVEL_Y,
    mode: ANIM_STATIC,
    phase: 0,
    pivotX: 0,
    pivotY: 0,
    pivotZ: 0,
    alpha: 1,
  };

  setTag(
    slot: number,
    baseY: number,
    pivotX: number,
    pivotY: number,
    pivotZ: number,
    mode = ANIM_STATIC,
    phase = 0,
    alpha = 1,
  ): void {
    this.tag.slot = slot;
    this.tag.baseY = baseY;
    this.tag.pivotX = pivotX;
    this.tag.pivotY = pivotY;
    this.tag.pivotZ = pivotZ;
    this.tag.mode = mode;
    this.tag.phase = phase;
    this.tag.alpha = alpha;
  }

  addVertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    color: Rgb,
    facade: Vec3 = [0, Math.max(0, y - this.tag.baseY), MAT_SHELL],
    alphaOverride?: number,
  ): number {
    const t = this.tag;
    const len = Math.hypot(nx, ny, nz);
    const inv = len > 1e-7 ? 1 / len : 0;
    this.positions.push(x, y, z);
    this.normals.push(len > 1e-7 ? nx * inv : 0, len > 1e-7 ? ny * inv : 1, len > 1e-7 ? nz * inv : 0);
    this.colors.push(color[0], color[1], color[2]);
    this.facades.push(facade[0], facade[1], facade[2]);
    this.slots.push(t.slot);
    this.anims.push(t.baseY, t.mode, t.phase);
    this.pivots.push(t.pivotX, t.pivotY, t.pivotZ);
    this.alphas.push(alphaOverride ?? t.alpha);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  /**
   * Evaluates a smooth `(uSegs + 1) x (vSegs + 1)` parametric surface patch `evalFn(u, v)`
   * (`u, v` in `[0, 1]`). Automatically computes smooth central-difference partial-derivative
   * normals `normalize(cross(dp/du, dp/dv))` (wrapping seamlessly across `u = 0..1` when
   * `wrapU = true` so closed towers, shells, rings, and hulls have zero normal seams!).
   */
  addSmoothGrid(
    uSegs: number,
    vSegs: number,
    evalFn: (u: number, v: number) => SmoothEvalPoint,
    wrapU = false,
  ): void {
    const nu = Math.max(2, Math.round(uSegs));
    const nv = Math.max(1, Math.round(vSegs));
    const grid: SmoothEvalPoint[][] = [];

    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const row: SmoothEvalPoint[] = [];
      for (let i = 0; i <= nu; i++) {
        const u = wrapU && i === nu ? 0 : i / nu;
        const sample = evalFn(u, v);
        // Keep uWrap monotonic (i / nu) across the seam so fwidth(vFacade.x) never spikes!
        if (wrapU && i === nu) {
          row.push({
            pos: sample.pos,
            normal: sample.normal,
            color: sample.color,
            facade: [1, sample.facade[1], sample.facade[2]],
            alpha: sample.alpha,
          });
        } else {
          row.push(sample);
        }
      }
      grid.push(row);
    }

    const ids: number[][] = [];
    for (let j = 0; j <= nv; j++) {
      const rowIds: number[] = [];
      for (let i = 0; i <= nu; i++) {
        const cell = grid[j]![i]!;
        let nx = 0;
        let ny = 1;
        let nz = 0;

        if (cell.normal) {
          nx = cell.normal[0];
          ny = cell.normal[1];
          nz = cell.normal[2];
        } else {
          const iPrev = wrapU ? (i === 0 ? nu - 1 : i === nu ? nu - 1 : i - 1) : Math.max(0, i - 1);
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

          // cross(dp/du, dp/dv) matches quad(r0[i], r0[i+1], r1[i+1], r1[i]) CCW winding!
          nx = duy * dvz - duz * dvy;
          ny = duz * dvx - dux * dvz;
          nz = dux * dvy - duy * dvx;

          // Smooth apex/pole fallback when a ring collapses to a point (r -> 0)
          if (nx * nx + ny * ny + nz * nz < 1e-9) {
            const adjJ = j === 0 ? Math.min(nv, 1) : Math.max(0, nv - 1);
            const iQuarter = Math.min(nu, Math.max(1, Math.floor(nu * 0.25)));
            const p0 = cell.pos;
            const s1 = grid[adjJ]![0]!.pos;
            const s2 = grid[adjJ]![iQuarter]!.pos;
            const e1x = s1[0] - p0[0];
            const e1y = s1[1] - p0[1];
            const e1z = s1[2] - p0[2];
            const e2x = s2[0] - p0[0];
            const e2y = s2[1] - p0[1];
            const e2z = s2[2] - p0[2];
            const sign = j === 0 ? -1 : 1;
            nx = (e1y * e2z - e1z * e2y) * sign;
            ny = (e1z * e2x - e1x * e2z) * sign;
            nz = (e1x * e2y - e1y * e2x) * sign;
          }
        }

        rowIds.push(
          this.addVertex(
            cell.pos[0],
            cell.pos[1],
            cell.pos[2],
            nx,
            ny,
            nz,
            cell.color,
            cell.facade,
            cell.alpha,
          ),
        );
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
   * Smooth surface of revolution around Y axis (`profileFn(v)` returns `[radius, y, color?, hUnits?]`).
   * Uses `a = -u * 2π` so `cross(dp/du, dp/dv)` points radially outward with CCW winding.
   */
  smoothRevolution(
    cx: number,
    cz: number,
    uSegs: number,
    vSegs: number,
    matKind: number,
    profileFn: (v: number) => { r: number; y: number; color: Rgb; h?: number; alpha?: number },
  ): void {
    const revU = Math.max(5, Math.min(uSegs, 32));
    const revV = Math.max(1, Math.min(vSegs, 18));
    this.addSmoothGrid(
      revU,
      revV,
      (u, v) => {
        const p = profileFn(v);
        const a = -u * Math.PI * 2;
        const r = Math.max(0, p.r);
        return {
          pos: [cx + Math.cos(a) * r, p.y, cz + Math.sin(a) * r],
          color: p.color,
          facade: [u, p.h ?? Math.max(0, p.y - this.tag.baseY), matKind],
          alpha: p.alpha,
        };
      },
      true,
    );
  }

  /**
   * Smooth ellipsoidal dome / spheroid / organic pod with analytical normals.
   */
  smoothDome(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    uSegs: number,
    vSegs: number,
    color: Rgb,
    matKind = MAT_SHELL,
    phiStart = 0,
    phiEnd = Math.PI * 0.5,
    rotY = 0,
  ): void {
    const cY = Math.cos(rotY);
    const sY = Math.sin(rotY);
    const maxR = Math.max(rx, ry, rz);
    const latSegs =
      maxR < 0.7 ? 4 : maxR < 2.2 ? 5 : maxR < 4.0 ? Math.max(5, Math.min(vSegs, 6)) : Math.max(7, Math.min(vSegs, 9));
    const lonSegs =
      maxR < 0.7
        ? 8
        : maxR < 2.2
          ? Math.max(10, Math.min(uSegs, 13))
          : maxR < 4.0
            ? Math.max(12, Math.min(uSegs, 16))
            : Math.max(18, Math.min(uSegs, 30));
    this.addSmoothGrid(
      lonSegs,
      latSegs,
      (u, v) => {
        const phi = phiStart + v * (phiEnd - phiStart);
        const theta = u * Math.PI * 2;
        const sp = Math.sin(phi);
        const cp = Math.cos(phi);
        const ct = Math.cos(theta);
        const st = -Math.sin(theta);

        const lx = ct * sp * rx;
        const ly = cp * ry;
        const lz = st * sp * rz;

        const lnx = (ct * sp) / Math.max(0.02, rx);
        const lny = cp / Math.max(0.02, ry);
        const lnz = (st * sp) / Math.max(0.02, rz);

        const wx = cx + lx * cY + lz * sY;
        const wz = cz - lx * sY + lz * cY;
        const wnx = lnx * cY + lnz * sY;
        const wnz = -lnx * sY + lnz * cY;

        return {
          pos: [wx, cy + ly, wz],
          normal: [wnx, lny, wnz],
          color,
          facade: [u, Math.max(0, cy + ly - this.tag.baseY), matKind],
        };
      },
      true,
    );
  }

  /**
   * High-subdivision smooth torus or orbital arc with analytical normals.
   */
  smoothTorus(
    cx: number,
    cy: number,
    cz: number,
    majorR: number,
    minorR: number,
    uSegs: number,
    _vSegs: number,
    color: Rgb,
    matKind = MAT_METAL,
    tiltX = 0,
    tiltZ = 0,
    arcStart = 0,
    arcEnd = Math.PI * 2,
    scaleY = 1,
  ): void {
    const closed = Math.abs(arcEnd - arcStart - Math.PI * 2) < 0.001;
    const cX = Math.cos(tiltX);
    const sX = Math.sin(tiltX);
    const cZ = Math.cos(tiltZ);
    const sZ = Math.sin(tiltZ);

    const rotVec = (x: number, y: number, z: number): Vec3 => {
      const y1 = y * cX - z * sX;
      const z1 = y * sX + z * cX;
      const x2 = x * cZ - y1 * sZ;
      const y2 = x * sZ + y1 * cZ;
      return [x2, y2, z1];
    };

    const minorSegs = minorR < 0.2 ? 4 : minorR < 0.36 ? 5 : 7;
    const majorSegs =
      majorR < 2.2
        ? Math.min(uSegs, 14)
        : majorR < 7.5
          ? Math.min(uSegs, 18)
          : majorR < 40.0
            ? Math.min(uSegs, 28)
            : Math.min(uSegs, 46);
    this.addSmoothGrid(
      majorSegs,
      minorSegs,
      (u, v) => {
        const angU = arcStart + u * (arcEnd - arcStart);
        const angV = v * Math.PI * 2;
        const cu = Math.cos(angU);
        const su = -Math.sin(angU);
        const cv = Math.cos(angV);
        const sv = Math.sin(angV);

        const r = majorR + minorR * cv;
        const p = rotVec(r * cu, minorR * sv * scaleY, r * su);
        const n = rotVec(cv * cu, sv / Math.max(0.15, scaleY), cv * su);
        return {
          pos: [cx + p[0], cy + p[1], cz + p[2]],
          normal: n,
          color,
          facade: [u * 4, v * minorR * Math.PI * 2, matKind],
        };
      },
      closed,
    );
  }

  /**
   * Parallel-transport (Bishop-frame) swept spline tube / elliptical airfoil rib.
   * Zero twist kinks even when passing straight through vertical apexes!
   */
  smoothTube(
    pts: ReadonlyArray<Vec3>,
    radialSegs: number,
    color: Rgb,
    matKind: number,
    radiusFn: (t: number) => readonly [number, number],
    closed = false,
  ): void {
    const nPts = pts.length;
    if (nPts < 2) return;

    const tangents: THREE.Vector3[] = [];
    for (let i = 0; i < nPts; i++) {
      const prev = pts[closed ? (i - 1 + nPts) % nPts : Math.max(0, i - 1)]!;
      const next = pts[closed ? (i + 1) % nPts : Math.min(nPts - 1, i + 1)]!;
      const t = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
      if (t.lengthSq() < 1e-10) t.set(0, 1, 0);
      else t.normalize();
      tangents.push(t);
    }

    const normals: THREE.Vector3[] = [];
    const binormals: THREE.Vector3[] = [];
    const t0 = tangents[0]!;
    const ref = Math.abs(t0.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const n0 = new THREE.Vector3().crossVectors(ref, t0).normalize();
    const b0 = new THREE.Vector3().crossVectors(t0, n0).normalize();
    normals.push(n0);
    binormals.push(b0);

    const rotAxis = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (let i = 1; i < nPts; i++) {
      const prevT = tangents[i - 1]!;
      const curT = tangents[i]!;
      const ni = normals[i - 1]!.clone();
      rotAxis.crossVectors(prevT, curT);
      const sinA = rotAxis.length();
      if (sinA > 1e-6) {
        rotAxis.multiplyScalar(1 / sinA);
        const angle = Math.atan2(sinA, THREE.MathUtils.clamp(prevT.dot(curT), -1, 1));
        q.setFromAxisAngle(rotAxis, angle);
        ni.applyQuaternion(q);
      }
      ni.addScaledVector(curT, -ni.dot(curT)).normalize();
      const bi = new THREE.Vector3().crossVectors(curT, ni).normalize();
      normals.push(ni);
      binormals.push(bi);
    }

    // Cumulative arc-length for facade coordinate
    const arcLen: number[] = [0];
    for (let i = 1; i < nPts; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      arcLen.push(arcLen[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }

    const [r0x, r0y] = radiusFn(0);
    const [rmx, rmy] = radiusFn(0.5);
    const [r1x, r1y] = radiusFn(1);
    const maxTubeR = Math.max(r0x, r0y, rmx, rmy, r1x, r1y);
    const rSegs =
      maxTubeR < 0.18
        ? 4
        : maxTubeR < 0.42
          ? 5
          : Math.max(6, Math.min(radialSegs, 8));
    this.addSmoothGrid(
      rSegs,
      nPts - 1,
      (u, v) => {
        const idx = Math.min(nPts - 1, Math.max(0, Math.round(v * (nPts - 1))));
        const p = pts[idx]!;
        const N = normals[idx]!;
        const B = binormals[idx]!;
        const [rx, ry] = radiusFn(v);
        const a = -u * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const px = p[0] + N.x * ca * rx + B.x * sa * ry;
        const py = p[1] + N.y * ca * rx + B.y * sa * ry;
        const pz = p[2] + N.z * ca * rx + B.z * sa * ry;

        const invRx = 1 / Math.max(0.02, rx);
        const invRy = 1 / Math.max(0.02, ry);
        const nx = N.x * ca * invRx + B.x * sa * invRy;
        const ny = N.y * ca * invRx + B.y * sa * invRy;
        const nz = N.z * ca * invRx + B.z * sa * invRy;

        return {
          pos: [px, py, pz],
          normal: [nx, ny, nz],
          color,
          facade: [u, arcLen[idx]!, matKind],
        };
      },
      true,
    );
  }

  /**
   * Sculpted Biomimetic Helical Twist Tower / Supertower Core (`loftHelicalBody`).
   * Smoothly twists `twistRad` with `lobes`-fold organic cross-section modulation,
   * curvilinear entasis, and oblique diagonal Calla-Lily crown slice!
   */
  loftHelicalBody(opts: {
    readonly cx: number;
    readonly y0: number;
    readonly cz: number;
    readonly height: number;
    readonly rBottom: number;
    readonly rTop: number;
    readonly lobes: number;
    readonly lobeAmp: number;
    readonly twistRad: number;
    readonly phase0: number;
    readonly entasis?: number;
    readonly ellipseRatio?: number;
    readonly crownTilt?: number;
    readonly crownPetalAmp?: number;
    readonly crownPhase?: number;
    readonly uSegs: number;
    readonly vSegs: number;
    readonly colorBot: Rgb;
    readonly colorTop: Rgb;
    readonly matKind: number;
    readonly capTop?: boolean;
  }): void {
    const ent = opts.entasis ?? 0.1;
    const ell = opts.ellipseRatio ?? 1.0;
    const cTilt = opts.crownTilt ?? 0;
    const cPetal = opts.crownPetalAmp ?? 0;
    const cPhase = opts.crownPhase ?? 0;

    const evalRadius = (u: number, v: number): { x: number; z: number; y: number; hActual: number } => {
      const twist = opts.phase0 + v * opts.twistRad;
      const localA = -u * Math.PI * 2;
      const taper = opts.rBottom + (opts.rTop - opts.rBottom) * Math.pow(v, 0.88);
      const swell = 1 + ent * Math.sin(v * Math.PI);
      const lobeMod = 1 + opts.lobeAmp * Math.cos(localA * opts.lobes);
      const r = Math.max(0.04, taper * swell * lobeMod);

      const lx = Math.cos(localA) * r * ell;
      const lz = Math.sin(localA) * r / ell;
      const ct = Math.cos(twist);
      const st = Math.sin(twist);
      const worldA = localA + twist;
      const crownScale =
        1 +
        cTilt * Math.pow(v, 1.55) * Math.cos(worldA - opts.twistRad - cPhase) +
        cPetal * Math.pow(v, 1.75) * Math.cos(localA * opts.lobes);
      const hActual = v * opts.height * crownScale;
      return {
        x: opts.cx + lx * ct - lz * st,
        y: opts.y0 + hActual,
        z: opts.cz + lx * st + lz * ct,
        hActual,
      };
    };

    const nu = Math.max(12, Math.min(opts.uSegs, 32));
    const verticalSegs =
      opts.height < 8
        ? Math.max(5, Math.min(opts.vSegs, 7))
        : opts.height < 22
          ? Math.max(7, Math.min(opts.vSegs, 10))
          : Math.max(12, Math.min(opts.vSegs, 18));
    this.addSmoothGrid(
      nu,
      verticalSegs,
      (u, v) => {
        const p = evalRadius(u, v);
        return {
          pos: [p.x, p.y, p.z],
          color: mixRgb(opts.colorBot, opts.colorTop, v),
          facade: [u, p.hActual, opts.matKind],
        };
      },
      true,
    );

    if (opts.capTop !== false && opts.rTop > 0.35) {
      const topCol = shade(opts.colorTop, 0.96);
      const rimPts: { x: number; y: number; z: number; hActual: number }[] = [];
      let avgY = 0;
      for (let i = 0; i <= nu; i++) {
        const p = evalRadius(i === nu ? 0 : i / nu, 1);
        rimPts.push(p);
        if (i < nu) avgY += p.y;
      }
      avgY /= nu;

      const p0 = rimPts[0]!;
      const p1 = rimPts[Math.floor(nu / 3)]!;
      const p2 = rimPts[Math.floor((2 * nu) / 3)]!;
      const e1x = p1.x - p0.x;
      const e1y = p1.y - p0.y;
      const e1z = p1.z - p0.z;
      const e2x = p2.x - p0.x;
      const e2y = p2.y - p0.y;
      const e2z = p2.z - p0.z;
      let cnx = e1y * e2z - e1z * e2y;
      let cny = e1z * e2x - e1x * e2z;
      let cnz = e1x * e2y - e1y * e2x;
      if (cny < 0) {
        cnx = -cnx;
        cny = -cny;
        cnz = -cnz;
      }
      if (cnx * cnx + cny * cny + cnz * cnz < 1e-8) {
        cnx = 0;
        cny = 1;
        cnz = 0;
      }

      const cId = this.addVertex(
        opts.cx,
        avgY - 0.12,
        opts.cz,
        cnx,
        cny,
        cnz,
        topCol,
        [0.5, Math.max(0, avgY - opts.y0), opts.matKind],
      );
      const rim: number[] = [];
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const p = rimPts[i]!;
        rim.push(this.addVertex(p.x, p.y, p.z, cnx, cny, cnz, topCol, [u, p.hActual, opts.matKind]));
      }
      for (let i = 0; i < nu; i++) {
        this.triangle(rim[i]!, rim[i + 1]!, cId);
      }
    }
  }

  /**
   * Sculpted Double-Curved Fibonacci Lotus / Biomimetic Shell Petal.
   * Thin sculptural upward-cupping shell — zero chunky discs!
   */
  sculptedPetal(opts: {
    readonly cx: number;
    readonly cy: number;
    readonly cz: number;
    readonly yaw: number;
    readonly rInner: number;
    readonly length: number;
    readonly maxHalfWidth: number;
    readonly rise: number;
    readonly cupDepth: number;
    readonly uSegs: number;
    readonly vSegs: number;
    readonly colorInner: Rgb;
    readonly colorOuter: Rgb;
    readonly matKind: number;
    readonly alpha?: number;
  }): void {
    const cY = Math.cos(opts.yaw);
    const sY = Math.sin(opts.yaw);

    this.addSmoothGrid(
      Math.max(5, Math.min(opts.uSegs, 10)),
      Math.max(5, Math.min(opts.vSegs, 10)),
      (u, v) => {
        const s = u * 2 - 1; // -1..+1 across width
        const widthEnv = Math.sin(Math.pow(v, 0.72) * Math.PI);
        const hw = opts.maxHalfWidth * widthEnv;
        const rad = opts.rInner + v * opts.length;
        const spineY = opts.rise * Math.pow(v, 0.82) - opts.rise * 0.16 * v * v * v;
        const cupY = opts.cupDepth * s * s * Math.sin(v * Math.PI * 0.92);
        const midrib = -0.08 * opts.cupDepth * Math.exp(-s * s * 14) * widthEnv;

        const localFwd = rad;
        const localSide = s * hw;
        const wy = opts.cy + spineY + cupY + midrib;
        const wx = opts.cx + localFwd * cY - localSide * sY;
        const wz = opts.cz + localFwd * sY + localSide * cY;

        return {
          pos: [wx, wy, wz],
          color: mixRgb(opts.colorInner, opts.colorOuter, Math.min(1, v * 0.7 + s * s * 0.45)),
          facade: [u, v * opts.length, opts.matKind],
          alpha: opts.alpha !== undefined ? opts.alpha * (1 - 0.18 * v * v) : undefined,
        };
      },
      false,
    );
  }

  /**
   * Sweeping Cambered S-Curve / Arch Sky-Ribbon Deck (wafer-thin aerodynamic soffit).
   */
  sweptSkyRibbon(opts: {
    readonly spineFn: (v: number) => Vec3;
    readonly widthFn: (v: number) => number;
    readonly thickness: number;
    readonly uSegs: number;
    readonly vSegs: number;
    readonly topColor: Rgb;
    readonly soffitColor: Rgb;
    readonly topMatKind: number;
  }): void {
    // Closed airfoil cross-section around `u in 0..1` so top deck & curved soffit form one sleek wing!
    const nv = Math.max(4, Math.min(opts.vSegs, 26));
    const samples: Vec3[] = [];
    for (let j = 0; j <= nv; j++) {
      samples.push(opts.spineFn(j / nv));
    }

    const sideVecs: Vec3[] = [];
    for (let j = 0; j <= nv; j++) {
      const p0 = samples[Math.max(0, j - 1)]!;
      const p1 = samples[Math.min(nv, j + 1)]!;
      const tx = p1[0] - p0[0];
      const tz = p1[2] - p0[2];
      const len = Math.hypot(tx, tz) || 1;
      sideVecs.push([-tz / len, 0, tx / len]);
    }

    const midW = opts.widthFn(0.5);
    const uRing = midW < 3.6 ? 5 : Math.max(6, Math.min(opts.uSegs, 8));
    this.addSmoothGrid(
      uRing,
      nv,
      (u, v) => {
        const j = Math.min(nv, Math.max(0, Math.round(v * nv)));
        const sp = samples[j]!;
        const sd = sideVecs[j]!;
        const halfW = opts.widthFn(v) * 0.5;
        const a = -u * Math.PI * 2;
        const ca = Math.cos(a); // lateral -1..+1
        const sa = Math.sin(a); // vertical: >0 is top deck, <0 is curved belly soffit!
        const yOff = sa >= 0 ? sa * opts.thickness * 0.22 : sa * opts.thickness;
        const isTop = sa > 0.15;
        return {
          pos: [sp[0] + sd[0] * ca * halfW, sp[1] + yOff, sp[2] + sd[2] * ca * halfW],
          color: isTop ? opts.topColor : opts.soffitColor,
          facade: [u, v * 28, isTop ? opts.topMatKind : MAT_SHELL],
        };
      },
      true,
    );
  }

  /**
   * Flowing Translucent Ribbon (waterfalls, mist trails, gossamer balustrades).
   */
  flowingRibbon(
    pts: ReadonlyArray<Vec3>,
    sideDir: Vec3,
    halfWStart: number,
    halfWEnd: number,
    color: Rgb,
    matKind = MAT_WATER_FLOW,
    alphaStart = 0.85,
    alphaEnd = 0.2,
  ): void {
    if (pts.length < 2) return;
    const totalLen = pts.reduce((acc, p, idx) => {
      if (idx === 0) return 0;
      const prev = pts[idx - 1]!;
      return acc + Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    }, 0);

    this.addSmoothGrid(
      2,
      pts.length - 1,
      (u, v) => {
        const idx = Math.min(pts.length - 1, Math.max(0, Math.round(v * (pts.length - 1))));
        const p = pts[idx]!;
        const s = u * 2 - 1;
        const hw = halfWStart + (halfWEnd - halfWStart) * v;
        const bulge = (1 - s * s) * hw * 0.16;
        const fwdX = -sideDir[2];
        const fwdZ = sideDir[0];
        return {
          pos: [
            p[0] + sideDir[0] * s * hw + fwdX * bulge,
            p[1],
            p[2] + sideDir[2] * s * hw + fwdZ * bulge,
          ],
          color,
          facade: [u, v * totalLen, matKind],
          alpha: (alphaStart + (alphaEnd - alphaStart) * v) * (1 - 0.25 * s * s) * this.tag.alpha,
        };
      },
      false,
    );
  }

  /**
   * Crisp architectural prism / stylobate step with exact outward face normals.
   */
  prism(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    color: Rgb,
    matKind = MAT_SHELL,
    topScaleX = 1,
    topScaleZ = 1,
    rotY = 0,
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const faces: ReadonlyArray<{
      readonly corners: readonly [number, number, number][];
      readonly n: Vec3;
    }> = [
      { corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], n: [0, 0, 1] },
      { corners: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], n: [0, 0, -1] },
      { corners: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], n: [1, 0, 0] },
      { corners: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], n: [-1, 0, 0] },
      { corners: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], n: [0, 1, 0] },
      { corners: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], n: [0, -1, 0] },
    ];
    for (const face of faces) {
      const wnx = face.n[0] * cos + face.n[2] * sin;
      const wny = face.n[1];
      const wnz = -face.n[0] * sin + face.n[2] * cos;
      const ids = face.corners.map(([dx, dy, dz], idx) => {
        const lx = dx * hx * (dy > 0 ? topScaleX : 1);
        const ly = dy * hy;
        const lz = dz * hz * (dy > 0 ? topScaleZ : 1);
        const wx = cx + lx * cos + lz * sin;
        const wz = cz - lx * sin + lz * cos;
        const wy = cy + ly;
        return this.addVertex(
          wx,
          wy,
          wz,
          wnx,
          wny,
          wnz,
          color,
          [idx === 1 || idx === 2 ? 0.5 : 0, Math.max(0, wy - this.tag.baseY), matKind],
        );
      });
      this.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
    }
  }

  /**
   * Organic Mediterranean cypress & layered cloud-pine botanical cluster (`MAT_FOLIAGE = 3`).
   */
  botanicalCluster(
    cx: number,
    y: number,
    cz: number,
    radius: number,
    height: number,
    color: Rgb,
    segs = 14,
  ): void {
    const s = Math.max(10, Math.min(segs, 14));
    // Slender bark trunk
    this.smoothRevolution(cx, cz, 5, 1, MAT_METAL, (v) => ({
      r: radius * (0.11 - v * 0.045),
      y: y - 0.35 + v * height * 0.42,
      color: CEDAR_DEEP,
    }));
    // Tapered Italian Cypress spire + two thin horizontal umbrella-pine cloud pads (never round billiard balls!)
    this.smoothRevolution(cx, cz, s, 4, MAT_FOLIAGE, (v) => ({
      r: radius * 0.38 * Math.sin(Math.pow(v, 0.65) * Math.PI * 0.96) + 0.04,
      y: y + height * 0.16 + v * height * 0.88,
      color: mixRgb(CYPRESS_DEEP, color, v * 0.75),
      h: v * height,
    }));
    this.smoothDome(
      cx + radius * 0.34,
      y + height * 0.34,
      cz - radius * 0.22,
      radius * 0.78,
      height * 0.17,
      radius * 0.68,
      s,
      4,
      mixRgb(color, OLIVE_CANOPY, 0.45),
      MAT_FOLIAGE,
      0,
      Math.PI * 0.65,
    );
    this.smoothDome(
      cx - radius * 0.28,
      y + height * 0.52,
      cz + radius * 0.24,
      radius * 0.62,
      height * 0.15,
      radius * 0.56,
      s,
      4,
      OLIVE_CANOPY,
      MAT_FOLIAGE,
      0,
      Math.PI * 0.65,
    );
  }

  /**
   * Smooth vertical disc in XY plane rotated by `rotY` (for portal horizons).
   */
  verticalDisc(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    segs: number,
    color: Rgb,
    matKind = MAT_WATER_FLOW,
    rotY = 0,
    innerAlpha = 0.95,
    outerAlpha = 0.5,
  ): void {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const nx = sin;
    const nz = cos;
    const cId = this.addVertex(
      cx,
      cy,
      cz,
      nx,
      0,
      nz,
      shade(color, 1.1),
      [0.5, 0, matKind],
      innerAlpha * this.tag.alpha,
    );
    const rim: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const a = u * Math.PI * 2;
      const lx = Math.cos(a) * radius;
      const ly = Math.sin(a) * radius;
      rim.push(
        this.addVertex(
          cx + lx * cos,
          cy + ly,
          cz - lx * sin,
          nx,
          0,
          nz,
          color,
          [u, radius, matKind],
          outerAlpha * this.tag.alpha,
        ),
      );
    }
    for (let i = 0; i < segs; i++) {
      this.triangle(cId, rim[i]!, rim[i + 1]!);
    }
  }

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  get triangleCount(): number {
    return this.indices.length / 3;
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute("aFacade", new THREE.Float32BufferAttribute(this.facades, 3));
    geo.setAttribute("aSlot", new THREE.Float32BufferAttribute(this.slots, 1));
    geo.setAttribute("aAnim", new THREE.Float32BufferAttribute(this.anims, 3));
    geo.setAttribute("aPivot", new THREE.Float32BufferAttribute(this.pivots, 3));
    geo.setAttribute("aAlpha", new THREE.Float32BufferAttribute(this.alphas, 1));
    geo.setIndex(this.indices);
    geo.computeBoundingSphere();
    return geo;
  }
}

// ---------------------------------------------------------------------------
// Shared Vertex Shader with Per-Slot Unfurl + Motion Modes (48 slots)
// ---------------------------------------------------------------------------

const ARCH_VERT_COMMON = /* glsl */ `
attribute vec3 color;
attribute vec3 aFacade;
attribute float aSlot;
attribute vec3 aAnim;
attribute vec3 aPivot;
attribute float aAlpha;

uniform float uBuild[${SINGULARITY_SLOT_COUNT}];
uniform float uTime;

varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vFacade;
varying float vAlpha;
varying float vPhase;
varying float vBuild;

void main() {
  int slot = clamp(int(aSlot + 0.5), 0, ${SINGULARITY_SLOT_COUNT - 1});
  float w = uBuild[slot];
  if (w <= 0.001) {
    gl_Position = vec4(0.0, -9999.0, 0.0, 1.0);
    vColor = vec3(0.0);
    vNormal = vec3(0.0, 1.0, 0.0);
    vWorldPos = vec3(0.0);
    vFacade = vec3(0.0);
    vAlpha = 0.0;
    vPhase = 0.0;
    vBuild = 0.0;
    return;
  }

  float ease = 1.0 - pow(1.0 - clamp(w, 0.0, 1.0), 3.0);
  vec3 p = position;
  vec3 n = normal;

  float mode = aAnim.y;
  float phase = aAnim.z;
  if (mode > 0.5 && mode < 1.5) {
    // Vertical-axis helical wind-harp rotation around local mast Y axis
    float ang = uTime * 2.15 + phase;
    float c = cos(ang);
    float s = sin(ang);
    vec3 rel = p - aPivot;
    p = aPivot + vec3(rel.x * c + rel.z * s, rel.y, -rel.x * s + rel.z * c);
    n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  } else if (mode >= 1.5 && mode < 2.5) {
    // Serene laminar levitation bobbing
    float bob = sin(uTime * 0.78 + phase) * 1.05;
    p.y += bob;
  } else if (mode >= 2.5) {
    // Slow majestic astronomical / armillary rotation around Y axis through aPivot
    float ang = uTime * 0.065 + phase;
    float c = cos(ang);
    float s = sin(ang);
    vec3 rel = p - aPivot;
    p = aPivot + vec3(rel.x * c + rel.z * s, rel.y, -rel.x * s + rel.z * c);
    n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  }

  // Smooth architectural unfurl from baseY around pivot XZ
  float baseY = aAnim.x;
  float xzScale = mix(0.24, 1.0, ease);
  p.x = aPivot.x + (p.x - aPivot.x) * xzScale;
  p.z = aPivot.z + (p.z - aPivot.z) * xzScale;
  p.y = baseY + (p.y - baseY) * ease;

  vColor = color;
  vNormal = normalize(mat3(modelMatrix) * n);
  vec4 worldPos = modelMatrix * vec4(p, 1.0);
  vWorldPos = worldPos.xyz;
  vFacade = aFacade;
  vAlpha = aAlpha * smoothstep(0.0, 0.22, w);
  vPhase = phase;
  vBuild = ease;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

// ---------------------------------------------------------------------------
// Multi-Scale Procedural Architectural Fragment Shaders (`aFacade`)
// ---------------------------------------------------------------------------

const OPAQUE_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vFacade;
varying float vAlpha;
varying float vPhase;
varying float vBuild;

float archHash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uKeyDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 H = normalize(L + V);
  float ndl = max(dot(N, L), 0.0);
  float ndv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndv, 3.0);

  vec3 keyRad = propKeyRadiance();
  vec3 skyFill = propSkyFill(N);
  float uWrap = vFacade.x;
  float hUnits = vFacade.y;
  float matKind = vFacade.z;

  vec3 lit = vec3(0.0);

  float grazeUp = 0.45 + 0.55 * clamp(1.0 - N.y * 0.65, 0.0, 1.0);
  float podiumWash = 0.58 + 0.62 * exp(-max(hUnits, 0.0) * 0.055);

  if (matKind < 0.5) {
    // matKind = 0.0: Pearl Alabaster / Carved Travertine Shell
    vec3 pearlBase = mix(vColor, vec3(0.72, 0.68, 0.61), 0.18);

    float courseCoord = hUnits / 1.45;
    float fwC = max(fwidth(courseCoord), 1e-4);
    float courseLine = (1.0 - smoothstep(0.022, 0.022 + fwC * 1.35, abs(fract(courseCoord + 0.5) - 0.5)))
                     * (1.0 - smoothstep(0.24, 0.58, fwC));

    float ribCoord = uWrap * 16.0;
    float fwR = max(fwidth(ribCoord), 1e-4);
    float ribLine = (1.0 - smoothstep(0.020, 0.020 + fwR * 1.35, abs(fract(ribCoord + 0.5) - 0.5)))
                  * (1.0 - smoothstep(0.24, 0.58, fwR));

    float seamShade = 1.0 - 0.055 * max(courseLine, ribLine * 0.65);
    float baseAO = mix(0.82, 1.04, smoothstep(0.0, 5.0, hUnits));
    float wrapNdl = smoothstep(-0.18, 0.92, dot(N, L));

    lit = pearlBase * seamShade * baseAO * (keyRad * (0.74 * ndl + 0.28 * wrapNdl) + skyFill * 1.08);
    float spec = pow(max(dot(N, H), 0.0), 32.0);
    lit += keyRad * spec * 0.20;
    vec3 rimCol = mix(uSkyAmbient * 0.52, vec3(1.25, 0.84, 0.46), 0.35 + 0.65 * uGolden);
    lit += rimCol * fresnel * (0.16 + 0.34 * uGolden);
    // Warm 2700K architectural grazing uplighting at night so wave-shells & bridges glow softly!
    lit += pearlBase * vec3(1.25, 0.90, 0.52) * uNight * 0.34 * grazeUp * podiumWash;
  } else if (matKind < 1.5) {
    // matKind = 1.0: Lustrous Oceanic-Sapphire Curtain-Wall Glass & Coherent Night Bands
    vec3 sapphireCore = mix(vec3(0.015, 0.058, 0.110), vec3(0.018, 0.096, 0.138), clamp(hUnits / 42.0, 0.0, 1.0));
    vec3 deepGlass = mix(sapphireCore, vColor * 0.42, 0.24);

    vec3 R = reflect(-V, N);
    float reflY = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 oceanTealBounce = vec3(0.028, 0.115, 0.165) * (0.35 + 0.85 * length(uSkyAmbient));
    vec3 skyGrad = mix(oceanTealBounce, uSkyAmbient * 1.62, smoothstep(0.14, 0.86, reflY));
    vec3 skyRefl = skyGrad + keyRad * (0.16 + 0.36 * uGolden) * pow(1.0 - ndv, 2.3);

    // Hairline horizontal louvers (0.022) & mullions (0.015) — 85%+ unobstructed sapphire glass!
    float floorCoord = max(hUnits, 0.0) / 0.52;
    float fwFloor = max(fwidth(floorCoord), 1e-4);
    float floorDist = abs(fract(floorCoord + 0.5) - 0.5);
    float detailVis = 1.0 - smoothstep(0.24, 0.60, fwFloor);
    float floorLouver = (1.0 - smoothstep(0.022, 0.022 + fwFloor * 1.2, floorDist)) * detailVis;

    float bayCoord = uWrap * 24.0;
    float fwBay = max(fwidth(bayCoord), 1e-4);
    float bayDist = abs(fract(bayCoord + 0.5) - 0.5);
    float bayVis = 1.0 - smoothstep(0.24, 0.60, fwBay);
    float mullion = (1.0 - smoothstep(0.015, 0.015 + fwBay * 1.2, bayDist)) * bayVis;

    float frameMask = clamp(max(floorLouver, mullion * 0.68), 0.0, 0.55);

    // Coherent horizontal floor bands + double-height sky-lobby rings every 14 floors + podium/crown wash!
    float floorIdx = floor(floorCoord);
    float suiteIdx = floor(bayCoord * 0.25); // 4-bay wide architectural office/suite bands
    float seed = floor(vPhase * 13.0 + 0.5);
    float floorHash = archHash21(vec2(floorIdx * 1.31 + seed * 4.7, seed * 2.3 + 1.1));
    float suiteHash = archHash21(vec2(floorIdx * 0.73 + seed * 3.1, suiteIdx * 2.17 + seed * 5.9));
    float hTint = archHash21(vec2(floorIdx * 1.9 + 3.7, suiteIdx * 1.3 + 2.1));

    // Coherent floor ribbons: whole stories glow together with gentle suite modulation
    float bandLit = smoothstep(0.26, 0.52, floorHash) * (0.58 + 0.42 * smoothstep(0.20, 0.55, suiteHash));
    // Luminous 360° double-height sky-lobby atrium ring every 14 stories
    float lobbyMod = mod(floorIdx + 3.0, 14.0);
    float skyLobby = (1.0 - step(1.85, lobbyMod)) * 1.28;
    // Warm architectural wash at podium lobby & upper Calla-Lily crown
    float podiumCrown = exp(-max(hUnits, 0.0) * 0.18) * 0.85 + smoothstep(26.0, 50.0, hUnits) * 0.48;

    float roomResolve = 1.0 - smoothstep(0.22, 0.62, max(fwFloor, fwBay));
    float structuredGlow = max(mix(0.48, bandLit, roomResolve), max(skyLobby, podiumCrown));
    float paneInterior = (1.0 - floorLouver * 0.85) * (1.0 - mullion * 0.75);
    float roomGrad = mix(0.88, 0.62 + 0.52 * smoothstep(0.06, 0.88, fract(floorCoord)), detailVis);

    vec3 warm2700K = mix(vec3(1.06, 0.68, 0.30), vec3(1.22, 0.92, 0.60), max(hTint, skyLobby * 0.65));
    // Near-zero (0.02) in daylight so towers read as rich oceanic-sapphire glass; ramps cleanly at dusk/night!
    float nightRamp = smoothstep(0.12, 0.85, max(uNight, uGolden * 0.52));
    float interiorStrength = mix(0.02, 1.06, nightRamp) * structuredGlow * roomGrad * paneInterior;

    vec3 glassLit = deepGlass * (keyRad * (0.28 + 0.58 * ndl) + skyFill * 0.95)
                  + skyRefl * (0.24 + 0.78 * fresnel)
                  + warm2700K * interiorStrength * (1.0 - 0.36 * fresnel);

    vec3 louverAlbedo = vec3(0.46, 0.52, 0.56);
    vec3 louverLit = louverAlbedo * (keyRad * (0.34 + 0.66 * ndl) + skyFill * 1.12)
                   + warm2700K * nightRamp * (0.22 + 0.35 * skyLobby);

    lit = mix(glassLit, louverLit, frameMask);
    float specBroad = pow(max(dot(N, H), 0.0), 46.0);
    float specCrisp = pow(max(dot(N, H), 0.0), 140.0);
    lit += keyRad * (specBroad * 0.34 + specCrisp * 0.68) * (1.0 - 0.55 * frameMask);
  } else if (matKind < 2.5) {
    // matKind = 2.0: Champagne Brushed Titanium / Bronze Structural Diagrid & Ribs
    vec3 metalAlbedo = mix(vColor, vec3(0.62, 0.49, 0.30), 0.28);
    float specMain = pow(max(dot(N, H), 0.0), 34.0);
    float specTight = pow(max(dot(N, H), 0.0), 96.0);
    vec3 envRefl = mix(skyFill * 1.38, keyRad * 0.58, fresnel * 0.65);
    lit = metalAlbedo * (keyRad * (0.30 + 0.78 * ndl) + envRefl)
        + metalAlbedo * keyRad * specMain * 0.88
        + keyRad * specTight * 0.38;
    lit += metalAlbedo * vec3(1.25, 0.90, 0.52) * (0.10 * uGolden + 0.28 * uNight * grazeUp);
  } else {
    // matKind = 3.0: Sunlit Mediterranean Cypress & Emerald Sky-Terraces (0x285e34 .. 0x588e48)
    float leafVar = sin(vWorldPos.x * 1.35 + vWorldPos.z * 1.15) * 0.5 + 0.5;
    float microClump = cos(vWorldPos.x * 3.4 - vWorldPos.z * 2.9 + vWorldPos.y * 2.1) * 0.5 + 0.5;
    vec3 cypressRich = vec3(0.044, 0.168, 0.070);
    vec3 emeraldSun = vec3(0.148, 0.325, 0.108);
    vec3 foliageBase = mix(cypressRich, emeraldSun, clamp(leafVar * 0.56 + microClump * 0.44, 0.0, 1.0));
    foliageBase = mix(foliageBase, vColor, 0.38);

    float topExposure = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    float wrapSun = smoothstep(-0.26, 0.84, dot(N, L));
    float canopyAO = mix(0.78, 1.14, smoothstep(0.12, 0.85, topExposure * 0.65 + microClump * 0.35));
    lit = foliageBase * canopyAO * (keyRad * (0.24 + 0.84 * wrapSun) + skyFill * (1.04 + 0.38 * topExposure));

    float backScatter = pow(max(dot(-V, L), 0.0), 2.2) * (1.0 - ndv);
    lit += vec3(0.24, 0.30, 0.09) * keyRad * (backScatter * 0.34 + fresnel * topExposure * 0.16);
    // Warm 2700K garden uplighting at night so Supertree & sky-terraces glow warmly!
    lit += foliageBase * vec3(1.25, 0.90, 0.52) * uNight * 0.34 * grazeUp * podiumWash;
  }

  gl_FragColor = propFinish(lit, vWorldPos);
}
`;

const GLASS_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vFacade;
varying float vAlpha;
varying float vPhase;
varying float vBuild;

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uKeyDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 H = normalize(L + V);
  float ndv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndv, 3.0);
  float spec = pow(max(dot(N, H), 0.0), 72.0);
  float ndl = max(dot(N, L), 0.0);

  vec3 keyRad = propKeyRadiance();
  vec3 base = vColor * (keyRad * (0.34 + 0.66 * ndl) + propSkyFill(N) * 1.2);
  float extraAlpha = 0.0;

  if (vFacade.z > 3.5) {
    // matKind = 4.0: Cascading waterfalls, mist curtains & event-horizon ripples
    float flow = sin(vFacade.y * 1.85 - uTime * 3.6 + vFacade.x * 6.28318) * 0.5 + 0.5;
    float lace = sin(vFacade.y * 4.1 - uTime * 5.2 - vFacade.x * 12.566) * 0.5 + 0.5;
    float foam = smoothstep(0.42, 0.94, flow * 0.65 + lace * 0.35);
    base = mix(base, vec3(0.88, 0.96, 0.99) * (keyRad * 0.55 + propSkyFill(N) * 1.35), foam * 0.42);
    extraAlpha = foam * 0.16;
  } else {
    // Architectural conservatory glass with ultra-fine anti-aliased mullions
    float mulU = vFacade.x * 18.0;
    float fwU = max(fwidth(mulU), 1e-4);
    float mLine = (1.0 - smoothstep(0.035, 0.035 + fwU * 1.4, abs(fract(mulU + 0.5) - 0.5)))
                * (1.0 - smoothstep(0.24, 0.62, fwU));
    base = mix(base, vec3(0.68, 0.60, 0.46) * (keyRad * 0.6 + propSkyFill(N)), mLine * 0.45);
    extraAlpha = mLine * 0.22;
  }

  vec3 lit = base + keyRad * spec * 0.82 + uSkyAmbient * fresnel * 0.62;
  lit += vec3(1.05, 0.78, 0.44) * (0.18 * uNight + 0.08 * uGolden);

  vec4 finished = propFinish(lit, vWorldPos);
  float alpha = clamp(vAlpha * (0.58 + 0.42 * fresnel + 0.24 * spec) + extraAlpha, 0.04, 0.93);
  gl_FragColor = vec4(finished.rgb, alpha);
}
`;

const EMISSIVE_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec3 vFacade;
varying float vAlpha;
varying float vPhase;
varying float vBuild;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float limb = pow(clamp(abs(dot(N, V)), 0.18, 1.0), 0.55);
  float pulse = 0.90 + 0.10 * sin(uTime * 1.65 + vPhase * 2.3);
  float boost = (0.42 + 0.68 * uNight + 0.32 * uGolden) * pulse * limb;
  float dist = length(cameraPosition - vWorldPos);
  float farAtten = 1.0 - smoothstep(480.0, 1200.0, dist) * 0.42;
  vec3 col = vColor * boost * vAlpha * farAtten;
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Main 48-Slot Biomimetic Metropolis Builder
// ---------------------------------------------------------------------------

export function buildSingularityArchitecture(
  lightUniforms: PropLightUniforms,
  qualityTier: QualityTier,
): SingularityArchitectureAssembly {
  const high = qualityTier === "high";
  const seg = (hi: number, lo: number): number => (high ? hi : lo);

  const opaque = new TaggedMeshBuilder();
  const glass = new TaggedMeshBuilder();
  const emissive = new TaggedMeshBuilder();

  const groundY = (x: number, z: number): number => islandSurfaceY(0, x, z, qualityTier);
  const atUV = (u: number, v: number): { x: number; z: number; y: number } => {
    const [x, z] = townToWorld(u, v);
    return { x, z, y: groundY(x, z) };
  };

  /**
   * Samples the terrain footprint around `(cx, cz)` so terraced plinths always plunge
   * `-5.0` units below the lowest slope edge — ZERO floating bases from any 360° orbit angle!
   */
  const groundFootprint = (
    cx: number,
    cz: number,
    radius: number,
  ): { minY: number; centerY: number; maxY: number } => {
    const centerY = groundY(cx, cz);
    let minY = centerY;
    let maxY = centerY;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const h = groundY(cx + Math.cos(a) * radius, cz + Math.sin(a) * radius);
      if (h < minY) minY = h;
      if (h > maxY) maxY = h;
    }
    return { minY, centerY, maxY };
  };

  /**
   * Sculpted flared white-alabaster & champagne-bronze amphitheater podium rooted `-5u` into terrain.
   */
  const addGroundedPodium = (
    cx: number,
    cz: number,
    topY: number,
    topR: number,
    radialSegs: number,
  ): number => {
    const fp = groundFootprint(cx, cz, topR * 1.25);
    const botY = Math.min(fp.minY - 5.0, topY - 5.5);
    const podiumH = Math.max(4.5, topY - botY);
    const pSegs = topR < 4.0 ? Math.min(radialSegs, 14) : Math.min(radialSegs, 20);
    opaque.smoothRevolution(cx, cz, pSegs, 2, MAT_SHELL, (v) => {
      const isLip = v > 0.88;
      const flare = isLip ? 1.02 : 1 + 0.28 * Math.pow(1 - v / 0.88, 1.7);
      return {
        r: topR * flare,
        y: botY + v * podiumH,
        color: isLip ? CHAMPAGNE_TITANIUM : mixRgb(TRAVERTINE_BASE, PEARL_ALABASTER, v),
        h: v * podiumH,
      };
    });
    return botY;
  };

  interface TowerAnchor {
    readonly x: number;
    readonly z: number;
    readonly baseY: number;
    readonly topY: number;
    readonly radius: number;
    readonly twistRad: number;
    readonly lobes: number;
    readonly phase0: number;
  }

  /**
   * Crowns spires & monuments with a slender tapered champagne-gold architectural needle
   * and delicate gossamer horizontal halo rings (ZERO solid white balls or Plumbob diamonds!).
   */
  const addCrownNeedleAndHalos = (
    slot: number,
    baseY: number,
    cx: number,
    yStart: number,
    cz: number,
    needleH: number,
    baseR: number,
    haloR: number,
    phase = 0.4,
    animMode = ANIM_STATIC,
    haloColor: Rgb = CHAMPAGNE_GLOW,
  ): void => {
    opaque.setTag(slot, baseY, cx, yStart, cz, animMode, phase);
    opaque.smoothRevolution(cx, cz, seg(10, 7), 3, MAT_METAL, (v) => ({
      r: baseR * Math.pow(1 - v, 1.55) + 0.022,
      y: yStart + v * needleH,
      color: mixRgb(CHAMPAGNE_TITANIUM, CHAMPAGNE_GOLD, v),
    }));
    if (haloR >= 0.72) {
      opaque.smoothTorus(cx, yStart + needleH * 0.24, cz, haloR, 0.055, seg(18, 14), 4, CHAMPAGNE_GOLD, MAT_METAL);
    }
    emissive.setTag(slot, baseY, cx, yStart, cz, animMode, phase, 0.65);
    emissive.smoothTorus(cx, yStart + needleH * 0.24, cz, haloR * 0.96, 0.038, seg(16, 12), 4, haloColor, MAT_METAL);
  };

  /**
   * Builds a Zaha Hadid / MAD Architects Waterfront Wave-Shell Cultural Pavilion & Opera Sail
   * (*Heydar Aliyev Center*, *Harbin Opera House*, *Wormhole Library*, *Sydney Opera House*):
   * - Sinuous ground-hugging double-curved Pearl-Alabaster shell (`MAT_SHELL`)
   * - Deep recessed Oceanic-Sapphire Curtain-Glass bay (`MAT_CURTAIN`) facing the harbor quay
   * - Cantilevered turquoise infinity pool & warm `2700K` illuminated waterfront arcade!
   */
  const townUx = Math.cos(0.375);
  const townUz = Math.sin(0.375);
  const townVx = Math.sin(0.375);
  const townVz = -Math.cos(0.375);

  const buildWaveShellPavilion = (opts: {
    readonly slot: number;
    readonly uCenter: number;
    readonly vCenter: number;
    readonly spanU: number;
    readonly depthV: number;
    readonly shellH: number;
    readonly crestShift: number;
    readonly phase: number;
    readonly hasSecondSail?: boolean;
  }): void => {
    const c = atUV(opts.uCenter, opts.vCenter);
    const halfU = opts.spanU * 0.5;
    const halfV = opts.depthV * 0.5;
    const fp = groundFootprint(c.x, c.z, Math.max(halfU, halfV));
    const terraceY = Math.max(c.y + 0.55, SEA_LEVEL_Y + 2.8);
    const botY = Math.min(fp.minY - 5.2, terraceY - 5.5);

    const toW = (du: number, dv: number): [number, number] => [
      c.x + du * townUx + dv * townVx,
      c.z + du * townUz + dv * townVz,
    ];

    opaque.setTag(opts.slot, botY, c.x, terraceY, c.z, ANIM_STATIC, opts.phase);

    // 1. Grounded Pearl-Travertine curvilinear esplanade plinth (leaves v < -8 quay open!)
    opaque.addSmoothGrid(
      seg(18, 12),
      2,
      (u, v) => {
        const a = -u * Math.PI * 2;
        const flare = 1 + 0.14 * Math.pow(1 - v, 1.6);
        const du = Math.cos(a) * halfU * 1.04 * flare;
        const dv = Math.sin(a) * halfV * 1.06 * flare;
        const [wx, wz] = toW(du, dv);
        const wy = botY + v * (terraceY - botY);
        return {
          pos: [wx, wy, wz],
          color: mixRgb(TRAVERTINE_BASE, PEARL_ALABASTER, v),
          facade: [u, v * (terraceY - botY), MAT_SHELL],
        };
      },
      true,
    );

    // 2. Cantilevered Turquoise Infinity Pool along the seaward (-V) terrace belvedere
    const poolU = halfU * 0.68;
    const poolPts: Vec3[] = [];
    for (let i = 0; i <= 12; i++) {
      const s = (i / 12) * 2 - 1;
      const dv = -halfV * 0.92 - (1 - s * s) * 1.35;
      const [wx, wz] = toW(s * poolU, dv);
      poolPts.push([wx, terraceY + 0.12, wz]);
    }
    opaque.smoothTube(poolPts, 6, PEARL_BRIGHT, MAT_SHELL, () => [0.28, 0.22]);

    glass.setTag(opts.slot, botY, c.x, terraceY, c.z, ANIM_STATIC, opts.phase, 0.72);
    glass.addSmoothGrid(
      seg(14, 10),
      4,
      (u, v) => {
        const s = u * 2 - 1;
        const dvOuter = -halfV * 0.9 - (1 - s * s) * 1.28;
        const dvInner = -halfV * 0.36;
        const dv = dvInner + (dvOuter - dvInner) * v;
        const [wx, wz] = toW(s * poolU * (1 - 0.08 * (1 - v)), dv);
        return {
          pos: [wx, terraceY + 0.16, wz],
          normal: [0, 1, 0],
          color: WATER_CASCADE,
          facade: [u, v * 3.5, MAT_WATER_FLOW],
          alpha: 0.78,
        };
      },
      false,
    );

    // 3. Deep Recessed Oceanic-Sapphire Curtain-Glass Bay facing the harbor (-V)
    const evalShellArchY = (sNorm: number, vFront: number): number => {
      const u01 = (sNorm + 1) * 0.5;
      const archU = Math.pow(Math.max(0, Math.sin(u01 * Math.PI)), 0.76);
      const asym = 1 + opts.crestShift * Math.sin(u01 * Math.PI * 2);
      const longV = Math.sin(Math.pow(vFront, 0.68) * Math.PI * 0.84);
      const waveRipple = 0.12 * Math.sin(vFront * Math.PI) * Math.cos(sNorm * Math.PI * 1.5);
      return terraceY + 0.08 + opts.shellH * archU * asym * (longV + waveRipple);
    };

    opaque.addSmoothGrid(
      seg(14, 10),
      seg(6, 4),
      (u, v) => {
        const s = (u * 2 - 1) * 0.84;
        const topH = Math.max(terraceY + 0.6, evalShellArchY(s, 0.82) - 0.28);
        const wy = terraceY + v * (topH - terraceY);
        const dvGlass = -halfV * 0.42 - (1 - s * s) * 0.85 + v * 0.35;
        const [wx, wz] = toW(s * halfU, dvGlass);
        return {
          pos: [wx, wy, wz],
          color: mixRgb(CURTAIN_SAPPHIRE, CURTAIN_AQUA, v),
          facade: [u * 0.65, wy - terraceY, MAT_CURTAIN],
        };
      },
      false,
    );

    // 4. Sinuous Ground-Hugging Double-Curved Pearl-Alabaster Wave-Shell (`MAT_SHELL`)
    const shellU = seg(20, 14);
    const shellV = seg(11, 8);
    const browPts: Vec3[] = [];
    const arcadeGlowPts: Vec3[] = [];

    opaque.addSmoothGrid(
      shellU,
      shellV,
      (u, v) => {
        const s = u * 2 - 1; // -1..+1 along harbor contour
        const wy = evalShellArchY(s, v);
        // Uphill (+halfV) sweeps forward into cantilevered harbor brow (-halfV)
        const browProtrude = (1 - s * s) * 1.85 * Math.pow(v, 1.3);
        const dv = halfV * 0.88 - v * (opts.depthV * 0.88) - browProtrude;
        const du = s * halfU * (1 - 0.08 * (1 - v));
        const [wx, wz] = toW(du, dv);
        return {
          pos: [wx, wy, wz],
          color: mixRgb(PEARL_ALABASTER, PEARL_BRIGHT, Math.min(1, v * 0.75 + (1 - s * s) * 0.25)),
          facade: [u, Math.max(0, wy - terraceY), MAT_SHELL],
        };
      },
      false,
    );

    for (let i = 0; i <= shellU; i++) {
      const u = i / shellU;
      const s = u * 2 - 1;
      const wy = evalShellArchY(s, 1.0);
      const dv = halfV * 0.88 - opts.depthV * 0.88 - (1 - s * s) * 1.85;
      const [wx, wz] = toW(s * halfU, dv);
      browPts.push([wx, wy, wz]);
      if (i >= 2 && i <= shellU - 2) {
        const [gx, gz] = toW(s * halfU * 0.88, dv + 0.65);
        arcadeGlowPts.push([gx, Math.max(terraceY + 0.45, wy - 0.32), gz]);
      }
    }

    // Crisp pearl-and-champagne sculpted arch cornice along the cantilevered seaward brow
    opaque.smoothTube(browPts, 8, PEARL_BRIGHT, MAT_SHELL, (t) => {
      const env = 0.55 + 0.45 * Math.sin(t * Math.PI);
      return [0.28 * env, 0.2 * env];
    });
    opaque.smoothTube(browPts, 6, CHAMPAGNE_GOLD, MAT_METAL, (t) => {
      const env = 0.5 + 0.5 * Math.sin(t * Math.PI);
      return [0.11 * env, 0.11 * env];
    });

    // Optional overlapping secondary Opera-Sail crest shell for multi-shell cultural landmarks!
    if (opts.hasSecondSail) {
      const sailYaw = Math.atan2(-townVz, -townVx) + opts.crestShift * 0.55;
      opaque.sculptedPetal({
        cx: c.x - opts.crestShift * 1.8 * townUx,
        cy: terraceY + 0.35,
        cz: c.z - opts.crestShift * 1.8 * townUz,
        yaw: sailYaw,
        rInner: 0.5,
        length: opts.depthV * 0.86,
        maxHalfWidth: halfU * 0.68,
        rise: opts.shellH * 1.16,
        cupDepth: -opts.shellH * 0.24,
        uSegs: seg(10, 8),
        vSegs: seg(10, 8),
        colorInner: TRAVERTINE_WARM,
        colorOuter: PEARL_BRIGHT,
        matKind: MAT_SHELL,
      });
    }

    // Slender champagne-titanium waterfront arcade colonnade mullions + warm 2700K cove glow!
    for (let k = -2; k <= 2; k++) {
      const s = k * 0.32;
      const colTopY = evalShellArchY(s, 0.84) - 0.18;
      if (colTopY - terraceY > 1.4) {
        const dvCol = -halfV * 0.52 - (1 - s * s) * 0.92;
        const [mx, mz] = toW(s * halfU, dvCol);
        opaque.smoothRevolution(mx, mz, 8, 2, MAT_METAL, (t) => ({
          r: 0.11 * (1 - 0.25 * t),
          y: terraceY + t * (colTopY - terraceY),
          color: CHAMPAGNE_TITANIUM,
        }));
      }
    }

    emissive.setTag(opts.slot, botY, c.x, terraceY + 2.0, c.z, ANIM_STATIC, opts.phase, 0.76);
    emissive.smoothTube(arcadeGlowPts, 5, AMBER_2700K, MAT_METAL, (t) => {
      const w = 0.11 * Math.sin(Math.max(0.08, t) * Math.PI) + 0.03;
      return [w, w * 0.65];
    });
  };

  /**
   * Builds a Slender Supertall Biomimetic Helical Tower (`5:1` slenderness, Oblique Calla-Lily Crown):
   * - Grounded flared pearl-alabaster podium (`-5u` into hillside)
   * - Liquid-smooth twisting Oceanic-Sapphire glass core (`MAT_CURTAIN = 1`) with oblique Calla-Lily slice
   * - ONLY 3 graceful sweeping continuous pearl/champagne S-curve structural mega-ribs (ZERO waffle-cages, ZERO salt-shaker domes!)
   */
  const buildHelicalTower = (
    slot: number,
    u: number,
    v: number,
    height: number,
    rad: number,
    twistRad: number,
    lobes: number,
    phase0: number,
  ): TowerAnchor => {
    const p = atUV(u, v);
    const baseY = Math.max(p.y + 0.6, SEA_LEVEL_Y + 2.5);
    opaque.setTag(slot, baseY - 5.5, p.x, baseY, p.z, ANIM_STATIC, phase0);
    addGroundedPodium(p.x, p.z, baseY, rad * 1.12, seg(28, 18));

    const rBot = rad * 0.94;
    const rTop = rad * 0.44;
    const crownTilt = 0.14;
    const crownPetalAmp = 0.035;

    // Lustrous multi-story oceanic-sapphire glass core with oblique Calla-Lily crown slice!
    opaque.loftHelicalBody({
      cx: p.x,
      y0: baseY,
      cz: p.z,
      height,
      rBottom: rBot,
      rTop,
      lobes,
      lobeAmp: 0.11,
      twistRad,
      phase0,
      entasis: 0.08,
      crownTilt,
      crownPetalAmp,
      crownPhase: phase0 * 0.5,
      uSegs: seg(16, 12),
      vSegs: 12,
      colorBot: CURTAIN_SAPPHIRE,
      colorTop: CURTAIN_AQUA,
      matKind: MAT_CURTAIN,
    });

    // ONLY 3 graceful continuous pearl-alabaster & champagne S-curve mega-ribs peeling into an open Calla-Lily finial!
    const ribCount = 3;
    const ribSteps = seg(10, 8);
    for (let r = 0; r < ribCount; r++) {
      const aBase = (r / ribCount) * Math.PI * 2;
      const pts: Vec3[] = [];
      for (let s = 0; s <= ribSteps; s++) {
        const f = s / ribSteps; // 0..1 along rib including crown peel
        const tCore = Math.min(1, f * 1.08);
        const peel = Math.max(0, f * 1.08 - 1) / 0.08;
        const twist = phase0 + tCore * twistRad + peel * twistRad * 0.12;
        const taper = rBot + (rTop - rBot) * Math.pow(tCore, 0.88);
        const swell = 1 + 0.08 * Math.sin(tCore * Math.PI);
        const lobeMod = 1 + 0.11 * Math.cos(-aBase * lobes);
        const rr = (taper * swell * lobeMod * 1.05 + 0.09) * (1 - peel * 0.72);
        const ang = -aBase + twist;
        const crownLift =
          1 +
          crownTilt * Math.pow(tCore, 1.55) * Math.cos(ang - twistRad - phase0 * 0.5) +
          crownPetalAmp * Math.pow(tCore, 1.75) * Math.cos(-aBase * lobes);
        const y = baseY - 0.5 + tCore * height * crownLift + peel * rad * 0.95;
        pts.push([p.x + Math.cos(ang) * rr, y, p.z + Math.sin(ang) * rr]);
      }
      opaque.smoothTube(pts, seg(8, 6), r === 0 ? CHAMPAGNE_GOLD : PEARL_BRIGHT, r === 0 ? MAT_METAL : MAT_SHELL, (t) => {
        const w = (1 - 0.58 * t) * rad * 0.095 + 0.035;
        return [w, w * 0.56];
      });
    }

    // Slender tapered champagne-gold architectural crown needle + gossamer halo ring (NO salt-shaker dome!)
    const crownPeakY = baseY + height * 1.06;
    addCrownNeedleAndHalos(slot, baseY - 5.5, p.x, crownPeakY - 0.4, p.z, rad * 1.45, rad * 0.085, rad * 0.36, phase0);

    return {
      x: p.x,
      z: p.z,
      baseY,
      topY: baseY + height,
      radius: rad,
      twistRad,
      lobes,
      phase0,
    };
  };

  // =========================================================================
  // SLOT 0: wooden_pier — Curved laminated-cedar & champagne-bronze harbor quay
  // =========================================================================
  {
    const pierSegs = seg(14, 9);
    const spine: Vec3[] = [];
    for (let i = 0; i <= pierSegs; i++) {
      const t = i / pierSegs;
      const u = 33 + Math.sin(t * Math.PI * 0.8) * 2.5;
      const v = -10 - t * 23;
      const [x, z] = townToWorld(u, v);
      spine.push([x, SEA_LEVEL_Y + 0.78 + Math.sin(t * Math.PI) * 0.32, z]);
    }
    const mid = spine[Math.floor(spine.length / 2)]!;
    opaque.setTag(0, SEA_LEVEL_Y - 3, mid[0], SEA_LEVEL_Y + 0.8, mid[2]);
    opaque.sweptSkyRibbon({
      spineFn: (t) => spine[Math.min(spine.length - 1, Math.round(t * (spine.length - 1)))]!,
      widthFn: (t) => (t > 0.82 ? 6.4 : 3.2 + 0.6 * Math.sin(t * Math.PI)),
      thickness: 0.42,
      uSegs: seg(16, 10),
      vSegs: pierSegs,
      topColor: CEDAR_LAM,
      soffitColor: CEDAR_DEEP,
      topMatKind: MAT_SHELL,
    });
    const tip = spine[spine.length - 1]!;
    for (let i = 1; i <= 5; i++) {
      const sp = spine[Math.min(spine.length - 1, Math.floor((i / 5) * (spine.length - 1)))]!;
      for (const side of [-1.25, 1.25]) {
        const px = sp[0] + side * Math.cos(0.375);
        const pz = sp[2] + side * Math.sin(0.375);
        opaque.smoothRevolution(px, pz, 10, 2, MAT_METAL, (v) => ({
          r: 0.2 - v * 0.03,
          y: SEA_LEVEL_Y - 4.5 + v * 5.3,
          color: CEDAR_DEEP,
        }));
        if (i === 3 || i === 5) {
          opaque.smoothRevolution(px, pz, 12, 3, MAT_METAL, (v) => ({
            r: 0.18 + 0.06 * Math.sin(v * Math.PI),
            y: sp[1] + 0.08 + v * 0.62,
            color: CHAMPAGNE_TITANIUM,
          }));
        }
      }
    }
    emissive.setTag(0, SEA_LEVEL_Y, tip[0], tip[1] + 1.0, tip[2], ANIM_STATIC, 0.3, 0.8);
    emissive.smoothDome(tip[0], tip[1] + 0.85, tip[2], 0.32, 0.32, 0.32, 10, 5, AMBER_2700K, MAT_METAL, 0, Math.PI);
  }

  // =========================================================================
  // SLOT 1 & 2: starter_cottages & solar_shingles — 6 Vaulted Eco-Shell Villas
  // Distributed across South, East, and West hillside terraces (`-5u` grounded!)
  // =========================================================================
  const villaCoords: ReadonlyArray<readonly [number, number, number]> = [
    [35, 10, 0.32],
    [43, 22, 0.52],
    [50, 8, 0.22],
    [-36, 12, -0.25],
    [54, 60, 0.85],
    [-48, 46, -0.55],
  ];
  for (let i = 0; i < villaCoords.length; i++) {
    const [u, v, rot] = villaCoords[i]!;
    const p = atUV(u, v);
    const vy = Math.max(p.y + 0.4, SEA_LEVEL_Y + 2.0);
    opaque.setTag(1, vy - 5, p.x, vy, p.z, ANIM_STATIC, i * 0.45);
    addGroundedPodium(p.x, p.z, vy, 3.3, seg(22, 14));

    // Smooth vaulted pearl-limestone & laminated-cedar organic shell villa
    opaque.smoothDome(p.x, vy + 0.1, p.z, 2.9, 2.5, 2.3, seg(22, 14), 7, PEARL_ALABASTER, MAT_SHELL, 0, Math.PI * 0.52, rot);
    opaque.smoothDome(p.x, vy + 1.55, p.z, 3.25, 1.35, 2.6, seg(22, 14), 6, CEDAR_LAM, MAT_SHELL, 0, Math.PI * 0.46, rot);
    glass.setTag(1, vy - 5, p.x, vy + 1.1, p.z, ANIM_STATIC, i * 0.45, 0.62);
    glass.smoothDome(p.x, vy + 0.15, p.z, 2.75, 2.2, 2.38, seg(18, 12), 5, SEA_GLASS, MAT_CURTAIN, Math.PI * 0.2, Math.PI * 0.48, rot);

    // SLOT 2: Curved sapphire photovoltaic roof shell + slender bronze reed lantern
    opaque.setTag(2, vy, p.x, vy + 2.8, p.z, ANIM_STATIC, i * 0.6);
    opaque.smoothDome(p.x, vy + 1.82, p.z, 2.8, 1.15, 2.2, seg(20, 12), 5, CURTAIN_SAPPHIRE, MAT_CURTAIN, 0, Math.PI * 0.4, rot);
    opaque.smoothTorus(p.x, vy + 2.22, p.z, 2.35, 0.09, seg(20, 12), 5, CHAMPAGNE_TITANIUM, MAT_METAL, 0.08, 0);

    const lx = p.x - Math.cos(rot) * 3.1;
    const lz = p.z + Math.sin(rot) * 3.1;
    const ly = Math.max(groundY(lx, lz), SEA_LEVEL_Y + 1.5);
    opaque.setTag(2, ly - 2, lx, ly, lz);
    opaque.smoothTube(
      [
        [lx, ly - 1.5, lz],
        [lx + 0.15, ly + 1.4, lz - 0.1],
        [lx + 0.35, ly + 2.7, lz - 0.2],
      ],
      8,
      BRONZE_WARM,
      MAT_METAL,
      (t) => [0.11 * (1 - 0.45 * t), 0.11 * (1 - 0.45 * t)],
    );
    emissive.setTag(2, ly, lx, ly + 2.75, lz, ANIM_STATIC, i * 1.1, 0.88);
    emissive.smoothDome(lx + 0.35, ly + 2.75, lz - 0.2, 0.36, 0.42, 0.36, 12, 6, AMBER_2700K, MAT_METAL, 0, Math.PI);
  }

  // =========================================================================
  // SLOT 3: coastal_lighthouse — Fluted Parabolic Pearl & Champagne Pharos
  // =========================================================================
  {
    const p = atUV(56, -4);
    const baseY = Math.max(p.y + 0.5, SEA_LEVEL_Y + 2.2);
    opaque.setTag(3, baseY - 5, p.x, baseY, p.z);
    addGroundedPodium(p.x, p.z, baseY, 3.2, seg(26, 18));

    opaque.loftHelicalBody({
      cx: p.x,
      y0: baseY,
      cz: p.z,
      height: 15.0,
      rBottom: 2.35,
      rTop: 1.25,
      lobes: 8,
      lobeAmp: 0.045,
      twistRad: 0.45,
      phase0: 0,
      entasis: 0.08,
      uSegs: seg(28, 18),
      vSegs: 12,
      colorBot: TRAVERTINE_WARM,
      colorTop: PEARL_BRIGHT,
      matKind: MAT_SHELL,
    });
    opaque.smoothTorus(p.x, baseY + 15.0, p.z, 1.56, 0.16, seg(26, 16), 6, CHAMPAGNE_TITANIUM, MAT_METAL);
    opaque.smoothDome(p.x, baseY + 17.3, p.z, 1.24, 1.15, 1.24, seg(24, 16), 8, CHAMPAGNE_GOLD, MAT_METAL);

    glass.setTag(3, baseY, p.x, baseY + 16.2, p.z, ANIM_STATIC, 0.2, 0.62);
    glass.smoothRevolution(p.x, p.z, seg(22, 14), 4, MAT_CURTAIN, (v) => ({
      r: 1.22,
      y: baseY + 15.0 + v * 2.35,
      color: SEA_GLASS,
    }));
    // Warm golden Fresnel lens rings inside lantern gallery + slender champagne-gold needle & halo
    emissive.setTag(3, baseY, p.x, baseY + 16.2, p.z, ANIM_STATIC, 0.6, 0.78);
    emissive.smoothTorus(p.x, baseY + 16.15, p.z, 0.82, 0.11, seg(20, 14), 5, GOLD_GLOW, MAT_METAL);
    addCrownNeedleAndHalos(3, baseY - 5, p.x, baseY + 18.35, p.z, 3.2, 0.15, 0.68, 0.6);
  }

  // =========================================================================
  // SLOT 4: citrus_groves — Curved Travertine Orchard Terraces (South + North!)
  // =========================================================================
  {
    const orchardArcs: ReadonlyArray<readonly [number, number, number, number]> = [
      [-40, 8, 4, 4.2],
      [-36, 15, 4, 4.2],
      [26, 74, 4, 4.4],
      [28, 82, 3, 4.8],
    ];
    for (let r = 0; r < orchardArcs.length; r++) {
      const [uStart, vRow, count, stepU] = orchardArcs[r]!;
      const terracePts: Vec3[] = [];
      for (let i = 0; i <= count * 2; i++) {
        const t = i / (count * 2);
        const tp = atUV(uStart + t * count * stepU, vRow + Math.sin(t * Math.PI) * 1.4);
        terracePts.push([tp.x, tp.y + 0.35, tp.z]);
      }
      const midPt = terracePts[Math.floor(terracePts.length / 2)]!;
      opaque.setTag(4, midPt[1] - 4, midPt[0], midPt[1], midPt[2]);
      opaque.smoothTube(terracePts, 10, TRAVERTINE_WARM, MAT_SHELL, () => [0.85, 2.2]);

      for (let i = 0; i < count; i++) {
        const tp = atUV(uStart + (i + 0.5) * stepU, vRow + 1.4);
        opaque.setTag(4, tp.y - 2, tp.x, tp.y, tp.z);
        opaque.botanicalCluster(
          tp.x,
          tp.y,
          tp.z,
          1.8,
          3.4,
          i % 2 === 0 ? OLIVE_CANOPY : EMERALD_TERRACE,
          seg(14, 10),
        );
        if (i % 2 === 0) {
          opaque.smoothDome(tp.x + 0.65, tp.y + 2.1, tp.z + 0.45, 0.28, 0.28, 0.28, 8, 4, CITRUS_ACCENT, MAT_METAL, 0, Math.PI);
        }
      }
    }
  }

  // =========================================================================
  // SLOT 5: stone_breakwater — Sweeping S-Curve Pearl-Alabaster Harbor Seawall
  // =========================================================================
  {
    const bwSegs = seg(26, 16);
    const bwSpine: Vec3[] = [];
    for (let i = 0; i <= bwSegs; i++) {
      const t = i / bwSegs;
      const u = 18 + t * 44;
      const v = -38 + Math.sin(t * Math.PI) * -8 + t * 14;
      const [x, z] = townToWorld(u, v);
      bwSpine.push([x, SEA_LEVEL_Y + 0.32, z]);
    }
    const mid = bwSpine[Math.floor(bwSegs / 2)]!;
    opaque.setTag(5, SEA_LEVEL_Y - 4.5, mid[0], SEA_LEVEL_Y, mid[2]);
    // Low-slung sculpted wave-deflecting pearl sea-promenade mole
    opaque.smoothTube(bwSpine, seg(14, 10), PEARL_ALABASTER, MAT_SHELL, (t) => {
      const swell = 1 + 0.18 * Math.sin(t * Math.PI);
      return [2.05 * swell, 1.35];
    });
    // Champagne-bronze promenade rail along seawall crest
    const crestSpine = bwSpine.map(([x, y, z]): Vec3 => [x, y + 0.85, z]);
    opaque.smoothTube(crestSpine, 8, CHAMPAGNE_TITANIUM, MAT_METAL, () => [0.52, 0.14]);

    const tip = bwSpine[0]!;
    opaque.smoothRevolution(tip[0], tip[2], seg(20, 12), 6, MAT_SHELL, (v) => ({
      r: 0.95 * (1 - 0.58 * v) + 0.1 * Math.sin(v * Math.PI),
      y: SEA_LEVEL_Y + 0.85 + v * 3.4,
      color: PEARL_BRIGHT,
    }));
    addCrownNeedleAndHalos(5, SEA_LEVEL_Y - 4.5, tip[0], SEA_LEVEL_Y + 4.2, tip[2], 1.9, 0.12, 0.52, 1.2, ANIM_STATIC, GOLD_GLOW);
  }

  // =========================================================================
  // SLOT 6: harbor_shipyard — Vaulted Cedar Shell Atelier & Calatrava Rib Cranes
  // =========================================================================
  {
    const p = atUV(44, -6);
    const y0 = Math.max(p.y + 0.2, SEA_LEVEL_Y + 1.6);
    opaque.setTag(6, y0 - 5, p.x, y0, p.z);
    addGroundedPodium(p.x, p.z, y0, 5.2, seg(24, 16));
    opaque.smoothDome(p.x, y0, p.z, 4.8, 3.8, 3.4, seg(24, 16), 8, CEDAR_LAM, MAT_SHELL, 0, Math.PI * 0.5, 0.375);
    opaque.smoothDome(p.x, y0 + 1.6, p.z, 5.1, 2.5, 3.6, seg(24, 16), 6, PEARL_ALABASTER, MAT_SHELL, 0, Math.PI * 0.38, 0.375);

    for (const du of [-5.0, 5.0]) {
      const [gx, gz] = townToWorld(44 + du, -14);
      const [tipX, tipZ] = townToWorld(44 + du * 0.85, -24);
      const cranePts: Vec3[] = [];
      for (let s = 0; s <= 10; s++) {
        const t = s / 10;
        cranePts.push([
          gx + (tipX - gx) * Math.pow(t, 1.25),
          SEA_LEVEL_Y - 2.0 + Math.sin(t * Math.PI * 0.68) * 12.8,
          gz + (tipZ - gz) * Math.pow(t, 1.25),
        ]);
      }
      opaque.smoothTube(cranePts, 10, CHAMPAGNE_TITANIUM, MAT_METAL, (t) => [
        0.52 * (1 - 0.62 * t),
        0.34 * (1 - 0.55 * t),
      ]);
    }
  }

  // =========================================================================
  // SLOT 7: sailboats_fleet — Smooth-Hulled Harbor Racing Sloops & Wave Buoys
  // =========================================================================
  {
    const moorings: ReadonlyArray<readonly [number, number, number]> = [
      [27, -28, 0.35],
      [35, -30, 0.55],
      [41, -29, 0.25],
      [48, -26, 0.65],
    ];
    for (let i = 0; i < moorings.length; i++) {
      const [u, v, yaw] = moorings[i]!;
      const [mx, mz] = townToWorld(u, v);
      const cY = Math.cos(yaw);
      const sY = Math.sin(yaw);
      opaque.setTag(7, SEA_LEVEL_Y - 1.5, mx, SEA_LEVEL_Y + 0.2, mz, ANIM_FLOAT, i * 1.4);
      // Smooth spindle yacht hull
      opaque.smoothDome(mx, SEA_LEVEL_Y + 0.25, mz, 0.68, 0.52, 2.25, seg(16, 10), 5, PEARL_BRIGHT, MAT_SHELL, 0, Math.PI, yaw);
      // Slender tapered carbon-bronze mast
      opaque.smoothRevolution(mx, mz, 8, 3, MAT_METAL, (t) => ({
        r: 0.08 * (1 - 0.6 * t),
        y: SEA_LEVEL_Y + 0.5 + t * 5.8,
        color: CHAMPAGNE_TITANIUM,
      }));
      // Curved Marconi wing-sail
      const sailSpine: Vec3[] = [
        [mx, SEA_LEVEL_Y + 0.9, mz],
        [mx - sY * 0.65, SEA_LEVEL_Y + 3.2, mz - cY * 0.65],
        [mx - sY * 0.15, SEA_LEVEL_Y + 6.1, mz - cY * 0.15],
      ];
      opaque.flowingRibbon(sailSpine, [sY, 0, cY], 0.95, 0.12, PEARL_BRIGHT, MAT_SHELL, 1, 1);
    }
    for (let i = 0; i < 4; i++) {
      const [bx, bz] = townToWorld(18 + i * 9, -34 - (i % 2) * 3);
      opaque.setTag(7, SEA_LEVEL_Y - 1, bx, SEA_LEVEL_Y, bz);
      opaque.smoothRevolution(bx, bz, 12, 4, MAT_METAL, (t) => ({
        r: 0.42 * Math.sin(t * Math.PI * 0.85 + 0.2),
        y: SEA_LEVEL_Y - 0.35 + t * 1.35,
        color: CHAMPAGNE_TITANIUM,
      }));
      emissive.setTag(7, SEA_LEVEL_Y, bx, SEA_LEVEL_Y + 1.15, bz, ANIM_STATIC, i * 0.8, 0.85);
      emissive.smoothDome(bx, SEA_LEVEL_Y + 1.12, bz, 0.24, 0.28, 0.24, 10, 5, AQUA_HARMONIC, MAT_METAL, 0, Math.PI);
    }
  }

  // =========================================================================
  // SLOT 8: ridge_wind_harps — 8 Aerodynamic Vertical-Axis Helical Wind-Harps
  // Crowning BOTH the South Ridge AND the North Overlook!
  // =========================================================================
  {
    const harpCoords: ReadonlyArray<readonly [number, number]> = [
      [-44, 58],
      [-18, 66],
      [26, 64],
      [46, 56],
      [-14, 92],
      [22, 90],
    ];
    for (let i = 0; i < harpCoords.length; i++) {
      const [u, v] = harpCoords[i]!;
      const p = atUV(u, v);
      const mastH = 16.5 + (i % 2) * 2.2;
      opaque.setTag(8, p.y - 4.5, p.x, p.y, p.z);
      addGroundedPodium(p.x, p.z, p.y + 0.3, 1.45, seg(12, 9));
      opaque.smoothRevolution(p.x, p.z, seg(12, 8), 3, MAT_SHELL, (t) => ({
        r: 0.92 * Math.pow(1 - t, 0.72) + 0.16,
        y: p.y + t * mastH,
        color: PEARL_ALABASTER,
      }));
      opaque.smoothDome(p.x, p.y + mastH + 0.2, p.z, 0.36, 0.65, 0.36, 10, 3, CHAMPAGNE_GOLD, MAT_METAL, 0, Math.PI);

      // 3 spinning vertical-axis Darrieus helical airfoil ribbons (`ANIM_ROTOR`)
      const rotorMidY = p.y + mastH * 0.66;
      opaque.setTag(8, p.y - 4.5, p.x, rotorMidY, p.z, ANIM_ROTOR, i * 1.05);
      for (let b = 0; b < 3; b++) {
        const a0 = (b / 3) * Math.PI * 2;
        const bladePts: Vec3[] = [];
        for (let s = 0; s <= 6; s++) {
          const t = s / 6;
          const bowR = Math.sin(t * Math.PI) * 2.65 + 0.22;
          const twist = a0 + t * 2.1;
          bladePts.push([
            p.x + Math.cos(twist) * bowR,
            p.y + mastH * 0.32 + t * mastH * 0.66,
            p.z + Math.sin(twist) * bowR,
          ]);
        }
        opaque.smoothTube(bladePts, 8, SILVER_PEARL, MAT_SHELL, (t) => {
          const env = 0.35 + 0.65 * Math.sin(t * Math.PI);
          return [0.28 * env, 0.08 * env];
        });
      }
    }
  }

  // =========================================================================
  // SLOT 9: hillside_aqueduct — Slender Multi-Arch Travertine Water-Ribbon
  // =========================================================================
  {
    const aqPiers = 9;
    const aqDeck: Vec3[] = [];
    for (let i = 0; i <= aqPiers * 3; i++) {
      const t = i / (aqPiers * 3);
      const u = -42 + t * 72;
      const v = 46 - t * 18 - Math.sin(t * Math.PI) * 4;
      const p = atUV(u, v);
      const deckY = Math.max(p.y + 5.8, SEA_LEVEL_Y + 23 + (1 - t) * 8);
      aqDeck.push([p.x, deckY, p.z]);
    }
    const midAq = aqDeck[Math.floor(aqDeck.length / 2)]!;
    opaque.setTag(9, midAq[1] - 14, midAq[0], midAq[1] - 6, midAq[2]);
    opaque.sweptSkyRibbon({
      spineFn: (t) => aqDeck[Math.min(aqDeck.length - 1, Math.round(t * (aqDeck.length - 1)))]!,
      widthFn: () => 2.15,
      thickness: 0.78,
      uSegs: seg(14, 10),
      vSegs: aqDeck.length - 1,
      topColor: PEARL_ALABASTER,
      soffitColor: TRAVERTINE_WARM,
      topMatKind: MAT_SHELL,
    });

    // Slender parabolic travertine piers + subtle arch spandrels
    for (let i = 0; i <= aqPiers; i++) {
      const pt = aqDeck[i * 3]!;
      const gy = groundY(pt[0], pt[2]);
      const botY = gy - 5.0;
      if (pt[1] - botY > 1.5) {
        opaque.smoothRevolution(pt[0], pt[2], seg(16, 10), 5, MAT_SHELL, (t) => ({
          r: 0.98 * (1 - 0.35 * Math.sin(t * Math.PI)) + 0.18 * (1 - t),
          y: botY + t * (pt[1] - botY),
          color: TRAVERTINE_WARM,
        }));
      }
      if (i < aqPiers) {
        const nxt = aqDeck[(i + 1) * 3]!;
        const archPts: Vec3[] = [];
        for (let s = 0; s <= 8; s++) {
          const f = s / 8;
          archPts.push([
            pt[0] + (nxt[0] - pt[0]) * f,
            pt[1] + (nxt[1] - pt[1]) * f - 2.6 + Math.sin(f * Math.PI) * 2.35,
            pt[2] + (nxt[2] - pt[2]) * f,
          ]);
        }
        opaque.smoothTube(archPts, 8, PEARL_ALABASTER, MAT_SHELL, () => [0.34, 0.38]);
      }
    }

    // Flowing turquoise water ribbon along the aqueduct trough + cascading pool
    const waterRibbonPts = aqDeck.map(([x, y, z]): Vec3 => [x, y + 0.24, z]);
    glass.setTag(9, midAq[1] - 14, midAq[0], midAq[1], midAq[2], ANIM_STATIC, 0.2, 0.74);
    glass.flowingRibbon(waterRibbonPts, [0, 0, 1], 0.72, 0.72, WATER_CASCADE, MAT_WATER_FLOW, 0.85, 0.85);

    const endAq = aqDeck[aqDeck.length - 1]!;
    const poolG = groundY(endAq[0], endAq[2]);
    addGroundedPodium(endAq[0], endAq[2], poolG + 1.2, 3.6, seg(24, 16));
    glass.flowingRibbon(
      [
        [endAq[0], endAq[1] + 0.1, endAq[2]],
        [endAq[0] + 0.4, (endAq[1] + poolG + 1.4) * 0.5, endAq[2] + 0.8],
        [endAq[0] + 0.6, poolG + 1.25, endAq[2] + 1.4],
      ],
      [1, 0, 0],
      0.75,
      1.45,
      WATER_CASCADE,
      MAT_WATER_FLOW,
      0.92,
      0.55,
    );
    glass.smoothDome(endAq[0], poolG + 1.3, endAq[2], 3.1, 0.35, 3.1, seg(20, 12), 4, WATER_CASCADE, MAT_WATER_FLOW);
  }

  // =========================================================================
  // SLOT 10: hydrofoil_fleet — Sinuous Floating Wave-Pier & Parabolic Arches
  // =========================================================================
  {
    const dockPts: Vec3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const [x, z] = townToWorld(22 - t * 7 + Math.sin(t * Math.PI) * 2.2, -23 - t * 17);
      dockPts.push([x, SEA_LEVEL_Y + 0.75, z]);
    }
    const midD = dockPts[6]!;
    opaque.setTag(10, SEA_LEVEL_Y - 3, midD[0], SEA_LEVEL_Y + 0.75, midD[2]);
    opaque.sweptSkyRibbon({
      spineFn: (t) => dockPts[Math.min(dockPts.length - 1, Math.round(t * (dockPts.length - 1)))]!,
      widthFn: (t) => 2.5 + 0.5 * Math.sin(t * Math.PI),
      thickness: 0.48,
      uSegs: seg(14, 10),
      vSegs: 12,
      topColor: PEARL_BRIGHT,
      soffitColor: TRAVERTINE_WARM,
      topMatKind: MAT_SHELL,
    });
    for (const idx of [3, 7, 11]) {
      const pt = dockPts[idx]!;
      opaque.smoothTorus(pt[0], pt[1] + 0.15, pt[2], 2.55, 0.16, seg(24, 14), 6, CHAMPAGNE_TITANIUM, MAT_METAL, Math.PI * 0.5, 0.38, 0, Math.PI);
      emissive.setTag(10, SEA_LEVEL_Y, pt[0], pt[1] + 2.5, pt[2], ANIM_STATIC, idx * 0.4, 0.85);
      emissive.smoothTorus(pt[0], pt[1] + 0.15, pt[2], 2.38, 0.07, seg(20, 12), 4, AQUA_HARMONIC, MAT_METAL, Math.PI * 0.5, 0.38, 0, Math.PI);
    }
  }

  // =========================================================================
  // SLOT 11: eco_towers_1 — First 5 Slender Helical Calla-Lily Towers (360° Ring)
  // =========================================================================
  const ecoTowerSpecs: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [-34, 24, 24.5, 2.95, 1.85, 3], // South-West upper amphitheater shoulder
    [-6, 42, 31.0, 3.3, -2.05, 3], // Central-South pyramidal crescendo shoulder
    [23, 26, 27.0, 3.1, 1.8, 3], // South-East upper amphitheater shoulder
    [-16, 80, 26.5, 3.05, -1.95, 3], // North-West bay terrace
    [22, 82, 29.0, 3.18, 2.1, 3], // North-East bay terrace
  ];
  const ecoAnchors: TowerAnchor[] = [];
  for (let i = 0; i < ecoTowerSpecs.length; i++) {
    const [u, v, h, rad, twist, lobes] = ecoTowerSpecs[i]!;
    ecoAnchors.push(buildHelicalTower(11, u, v, h, rad, twist, lobes, i * 0.72));
  }

  // =========================================================================
  // SLOT 12: ridge_wildfire — Twisting Flame Tongues & Billowing Smoke Plumes
  // (Transient crisis beat 12 -> smoothly fades to 0 on beat 13!)
  // =========================================================================
  {
    const fireSites: ReadonlyArray<readonly [number, number, number]> = [
      [-34, 54, 1.05],
      [-14, 60, 1.28],
      [6, 65, 1.38],
      [24, 60, 1.2],
      [38, 52, 1.0],
    ];
    for (let i = 0; i < fireSites.length; i++) {
      const [u, v, sc] = fireSites[i]!;
      const p = atUV(u, v);
      emissive.setTag(12, p.y - 2, p.x, p.y + 4 * sc, p.z, ANIM_STATIC, i * 1.3, 0.98);
      for (let f = 0; f < 3; f++) {
        const a = (f / 3) * Math.PI * 2 + i * 0.7;
        const ox = Math.cos(a) * 2.0 * sc;
        const oz = Math.sin(a) * 2.0 * sc;
        const fh = (7.2 + (f % 2) * 3.6) * sc;
        const flamePts: Vec3[] = [
          [p.x + ox, p.y - 0.8, p.z + oz],
          [p.x + ox * 0.7 + Math.sin(a) * 0.9, p.y + fh * 0.45, p.z + oz * 0.7],
          [p.x + ox * 0.3, p.y + fh, p.z + oz * 0.3],
        ];
        emissive.smoothTube(flamePts, 6, f % 2 === 0 ? FLAME_AMBER : FLAME_GOLD, MAT_METAL, (t) => [
          2.1 * sc * Math.pow(1 - t, 1.15) + 0.06,
          1.4 * sc * Math.pow(1 - t, 1.15) + 0.06,
        ]);
      }
      emissive.smoothDome(p.x, p.y - 0.4, p.z, 3.8 * sc, 1.8 * sc, 3.8 * sc, 12, 5, MAGMA_RED, MAT_METAL);

      opaque.setTag(12, p.y, p.x, p.y + 12 * sc, p.z, ANIM_FLOAT, i * 1.15);
      opaque.smoothDome(p.x - 0.8, p.y + 14.5 * sc, p.z - 0.5, 3.9 * sc, 4.4 * sc, 3.9 * sc, 14, 6, VOLCANIC_ASH, MAT_SHELL, 0, Math.PI);
    }
  }

  // =========================================================================
  // SLOT 13: hydro_zeppelins — 3 High-Altitude Silver-Pearl Laminar Flying Wings
  // Gliding at `y = 46..56` out over the bay (and retiring gracefully when Slot 28 unlocks!)
  // =========================================================================
  {
    const wingSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-36, -28, 48.0, 10.5, 0.22],
      [6, -38, 55.0, 11.8, -0.15],
      [48, -26, 50.5, 10.2, 0.34],
    ];
    for (let i = 0; i < wingSpecs.length; i++) {
      const [u, v, y, span, yaw] = wingSpecs[i]!;
      const [wx, wz] = townToWorld(u, v);
      const phase = i * 2.1;
      const cY = Math.cos(yaw);
      const sY = Math.sin(yaw);

      opaque.setTag(13, y + 12, wx, y, wz, ANIM_FLOAT, phase);
      // Wafer-thin swept silver-pearl laminar flying wing (`sweptSkyRibbon`)
      opaque.sweptSkyRibbon({
        spineFn: (t) => {
          const s = (t * 2 - 1) * span;
          const sweep = -(t * 2 - 1) * (t * 2 - 1) * span * 0.38;
          const dihedral = Math.cos((t * 2 - 1) * Math.PI * 0.5) * 0.65;
          return [wx + s * cY + sweep * sY, y + dihedral, wz - s * sY + sweep * cY];
        },
        widthFn: (t) => {
          const s = Math.abs(t * 2 - 1);
          return Math.max(0.3, span * 0.34 * Math.pow(1 - s, 0.68));
        },
        thickness: 0.48,
        uSegs: 8,
        vSegs: seg(20, 14),
        topColor: SILVER_PEARL,
        soffitColor: PEARL_BRIGHT,
        topMatKind: MAT_SHELL,
      });

      // Flush oceanic-sapphire dorsal canopy + fine champagne leading-edge trim
      opaque.smoothDome(wx, y + 0.72, wz, 1.25, 0.36, 2.45, seg(18, 12), 7, CURTAIN_SAPPHIRE, MAT_CURTAIN, 0, Math.PI * 0.5, yaw);
      emissive.setTag(13, y + 12, wx, y, wz, ANIM_FLOAT, phase, 0.68);
      emissive.smoothTorus(wx, y + 0.55, wz, 1.85, 0.05, seg(20, 14), 5, AQUA_HARMONIC, MAT_METAL, 0.08, 0);

      // Gossamer translucent rain-mist veil descending delicately over the bay
      glass.setTag(13, y + 12, wx, y - 1.2, wz, ANIM_FLOAT, phase, 0.28);
      glass.flowingRibbon(
        [
          [wx, y - 0.6, wz],
          [wx - 0.8, y - 10.5, wz + 0.5],
          [wx - 1.6, y - 21.0, wz + 1.1],
        ],
        [cY, 0, -sY],
        3.2,
        5.0,
        WATER_MIST,
        MAT_WATER_FLOW,
        0.52,
        0.04,
      );
    }
  }

  // =========================================================================
  // SLOT 14: prayer_temple — Circular Classical-Futuristic White-Marble Tholos
  // =========================================================================
  const templePos = atUV(-36, 34);
  {
    const p = templePos;
    const baseY = p.y + 0.8;
    const rotundaR = 6.8;
    opaque.setTag(14, baseY - 5.5, p.x, baseY, p.z);
    addGroundedPodium(p.x, p.z, baseY, rotundaR * 1.16, seg(34, 22));

    // 3-stepped circular white-alabaster tholos stylobate
    for (let s = 0; s < 3; s++) {
      const sr = rotundaR * (1.1 - s * 0.055);
      opaque.smoothRevolution(p.x, p.z, seg(34, 22), 2, MAT_SHELL, (v) => ({
        r: sr,
        y: baseY + s * 0.45 + v * 0.45,
        color: PEARL_BRIGHT,
      }));
    }

    const colBaseY = baseY + 1.35;
    const colH = 6.8;
    const colCount = 16;
    for (let c = 0; c < colCount; c++) {
      const a = (c / colCount) * Math.PI * 2;
      const cx = p.x + Math.cos(a) * (rotundaR * 0.88);
      const cz = p.z + Math.sin(a) * (rotundaR * 0.88);
      // Classical entasis-tapered column + gilded lotus capital
      opaque.smoothRevolution(cx, cz, seg(10, 7), 2, MAT_SHELL, (v) => ({
        r: (0.42 - 0.08 * v) * (1 + 0.06 * Math.sin(v * Math.PI)),
        y: colBaseY + v * colH,
        color: PEARL_BRIGHT,
      }));
      opaque.smoothTorus(cx, colBaseY + colH, cz, 0.44, 0.12, 8, 3, CHAMPAGNE_GOLD, MAT_METAL);
    }

    // Circular entablature, champagne frieze & open-oculus ribbed pearl dome
    const entY = colBaseY + colH + 0.12;
    opaque.smoothTorus(p.x, entY + 0.35, p.z, rotundaR * 0.88, 0.52, seg(36, 24), 8, PEARL_BRIGHT, MAT_SHELL, 0, 0, 0, Math.PI * 2, 0.85);
    opaque.smoothTorus(p.x, entY + 0.85, p.z, rotundaR * 0.91, 0.16, seg(36, 24), 6, CHAMPAGNE_GOLD, MAT_METAL);
    opaque.smoothDome(
      p.x,
      entY + 0.85,
      p.z,
      rotundaR * 0.86,
      3.8,
      rotundaR * 0.86,
      seg(34, 22),
      8,
      PEARL_ALABASTER,
      MAT_SHELL,
      Math.PI * 0.14, // Open celestial oculus at crown!
      Math.PI * 0.5,
    );
    opaque.smoothTorus(p.x, entY + 4.42, p.z, rotundaR * 0.37, 0.18, seg(28, 18), 6, CHAMPAGNE_GOLD, MAT_METAL);

    // Suspended golden harmonic bell inside the Tholos sanctuary
    opaque.smoothRevolution(p.x, p.z, seg(22, 14), 7, MAT_METAL, (v) => ({
      r: 1.35 * Math.pow(1 - v, 0.55) + 0.25 * Math.sin(v * Math.PI) + 0.08,
      y: colBaseY + 2.8 + v * 2.4,
      color: CHAMPAGNE_GOLD,
    }));
    opaque.smoothRevolution(p.x, p.z, 8, 2, MAT_METAL, (v) => ({
      r: 0.08,
      y: colBaseY + 5.2 + v * 3.8,
      color: BRONZE_WARM,
    }));
    emissive.setTag(14, baseY, p.x, colBaseY + 2.4, p.z, ANIM_STATIC, 0.5, 0.9);
    emissive.smoothDome(p.x, colBaseY + 1.8, p.z, 1.8, 1.2, 1.8, 16, 6, GOLD_GLOW, MAT_METAL, 0, Math.PI);
  }

  // =========================================================================
  // SLOT 15: sea_breaker_gate — Calatrava Parabolic Wave-Arch & Stay Cables
  // Spanning the harbor channel (`u = 16, v = -44`, 22u clear navigation span!)
  // =========================================================================
  const seaGateCenter = townToWorld(16, -44);
  {
    const [gx, gz] = seaGateCenter;
    const rot = 0.375;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const halfSpan = 12.5;
    const leftX = gx - halfSpan * cos;
    const leftZ = gz + halfSpan * sin;
    const rightX = gx + halfSpan * cos;
    const rightZ = gz - halfSpan * sin;

    opaque.setTag(15, SEA_LEVEL_Y - 6, gx, SEA_LEVEL_Y + 10, gz);

    // Sculpted hydrodynamic pearl-alabaster sea-buttresses at each end
    for (const [px, pz] of [[leftX, leftZ], [rightX, rightZ]] as const) {
      opaque.smoothRevolution(px, pz, seg(24, 16), 6, MAT_SHELL, (v) => ({
        r: 4.2 * Math.pow(1 - v * 0.55, 0.9),
        y: SEA_LEVEL_Y - 5.5 + v * 8.5,
        color: mixRgb(TRAVERTINE_BASE, PEARL_BRIGHT, v),
      }));
      opaque.smoothTorus(px, SEA_LEVEL_Y + 3.0, pz, 2.35, 0.2, seg(22, 14), 6, CHAMPAGNE_TITANIUM, MAT_METAL);
    }

    // Primary soaring tilted Calatrava parabolic wave-arch (`height = 24u`)
    const archSegs = seg(32, 20);
    const mainArchPts: Vec3[] = [];
    const deckArchPts: Vec3[] = [];
    for (let i = 0; i <= archSegs; i++) {
      const t = i / archSegs;
      const s = t * 2 - 1; // -1..+1
      const parabola = 1 - s * s;
      const tiltFwd = parabola * 3.8; // Graceful seaward lean!
      const ax = leftX + (rightX - leftX) * t + sin * tiltFwd;
      const az = leftZ + (rightZ - leftZ) * t + cos * tiltFwd;
      mainArchPts.push([ax, SEA_LEVEL_Y + 2.2 + parabola * 23.5, az]);

      const dx = leftX + (rightX - leftX) * t - sin * parabola * 1.4;
      const dz = leftZ + (rightZ - leftZ) * t - cos * parabola * 1.4;
      deckArchPts.push([dx, SEA_LEVEL_Y + 11.2 + parabola * 4.4, dz]);
    }

    opaque.smoothTube(mainArchPts, seg(16, 10), PEARL_BRIGHT, MAT_SHELL, (t) => {
      const env = 0.65 + 0.55 * Math.sin(t * Math.PI);
      return [0.92 * env, 0.58 * env];
    });
    opaque.sweptSkyRibbon({
      spineFn: (t) => deckArchPts[Math.min(archSegs, Math.round(t * archSegs))]!,
      widthFn: (t) => 2.8 - 0.6 * Math.sin(t * Math.PI),
      thickness: 0.55,
      uSegs: seg(14, 10),
      vSegs: archSegs,
      topColor: PEARL_ALABASTER,
      soffitColor: TRAVERTINE_WARM,
      topMatKind: MAT_SHELL,
    });

    // Harp of 15 ultra-fine champagne-bronze stay cables fanning between parabolic arch & lower ribbon!
    const cableCount = high ? 15 : 9;
    for (let c = 1; c <= cableCount; c++) {
      const t = c / (cableCount + 1);
      const idx = Math.round(t * archSegs);
      const topP = mainArchPts[idx]!;
      const botP = deckArchPts[idx]!;
      opaque.smoothTube([botP, topP], 6, CHAMPAGNE_GOLD, MAT_METAL, () => [0.075, 0.075]);
    }

    // Slender champagne-gold navigation finial & gossamer halo ring crowning the parabolic arch apex
    const apex = mainArchPts[Math.floor(archSegs / 2)]!;
    addCrownNeedleAndHalos(15, SEA_LEVEL_Y - 6, apex[0], apex[1] + 0.35, apex[2], 3.4, 0.16, 0.92, 0.5);
  }

  // =========================================================================
  // SLOT 16: vertical_farms — Cantilevered Spiraling Emerald Sky-Terraces
  // Hugging the lower/mid thirds of selected towers (ZERO chunky top domes!)
  // =========================================================================
  const addTowerSkyGardens = (slot: number, anchors: ReadonlyArray<TowerAnchor>): void => {
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i]!;
      const h = a.topY - a.baseY;
      opaque.setTag(slot, a.baseY, a.x, a.baseY + h * 0.4, a.z, ANIM_STATIC, a.phase0);

      // Lush spiraling cantilevered emerald sky-terrace hugging the lower/mid two-thirds (`t = 0.10..0.64`)!
      const spiralPts: Vec3[] = [];
      const lipPts: Vec3[] = [];
      const steps = seg(16, 10);
      for (let s = 0; s <= steps; s++) {
        const t = 0.1 + (s / steps) * 0.54;
        const ang = -(s / steps) * Math.PI * 2.4 + a.phase0 + t * a.twistRad;
        const taper = a.radius * 0.94 + (a.radius * 0.44 - a.radius * 0.94) * Math.pow(t, 0.88);
        const swell = 1 + 0.08 * Math.sin(t * Math.PI);
        const rr = taper * swell * 1.07;
        const y = a.baseY + t * h;
        spiralPts.push([a.x + Math.cos(ang) * rr, y + 0.18, a.z + Math.sin(ang) * rr]);
        lipPts.push([a.x + Math.cos(ang) * (rr + 0.14), y - 0.1, a.z + Math.sin(ang) * (rr + 0.14)]);
      }
      opaque.smoothTube(spiralPts, 7, i % 2 === 0 ? EMERALD_TERRACE : OLIVE_CANOPY, MAT_FOLIAGE, (f) => {
        const env = 0.72 + 0.28 * Math.sin(f * Math.PI);
        return [0.36 * env, 0.24 * env];
      });
      opaque.smoothTube(lipPts, 6, PEARL_BRIGHT, MAT_SHELL, () => [0.16, 0.11]);
    }
  };
  addTowerSkyGardens(16, ecoAnchors);

  // =========================================================================
  // SLOT 17: solar_concentrator — Fibonacci Heliostat Field & Hyperboloid Tower
  // =========================================================================
  {
    const p = atUV(-62, -2);
    const baseY = Math.max(p.y + 0.5, SEA_LEVEL_Y + 2.5);
    opaque.setTag(17, baseY - 5, p.x, baseY, p.z);
    addGroundedPodium(p.x, p.z, baseY, 3.6, seg(26, 18));

    // Slender concave hyperboloid pearl-and-champagne receiver needle
    opaque.smoothRevolution(p.x, p.z, seg(28, 18), 14, MAT_SHELL, (v) => {
      const waist = 2.6 * Math.pow(1 - v, 1.35) + 0.58 + 0.34 * Math.pow(v, 3.0);
      return {
        r: waist,
        y: baseY + v * 23.5,
        color: v > 0.84 ? CHAMPAGNE_GOLD : PEARL_BRIGHT,
      };
    });

    // Fibonacci golden-angle heliostat arcs curving gracefully around the tower
    const mirrorCount = high ? 14 : 9;
    const goldenAngle = 2.399963;
    for (let i = 0; i < mirrorCount; i++) {
      const r = 6.8 + Math.sqrt(i + 1) * 2.55;
      const a = -1.15 + ((i * goldenAngle) % 2.9);
      const mx = p.x + Math.cos(a) * r;
      const mz = p.z + Math.sin(a) * r;
      const my = Math.max(groundY(mx, mz), SEA_LEVEL_Y + 0.8);
      opaque.setTag(17, my - 2.5, mx, my, mz);
      opaque.smoothRevolution(mx, mz, 8, 2, MAT_METAL, (t) => ({
        r: 0.16 * (1 - 0.3 * t),
        y: my - 2.2 + t * 3.1,
        color: BRONZE_WARM,
      }));
      opaque.sculptedPetal({
        cx: mx,
        cy: my + 0.95,
        cz: mz,
        yaw: a + Math.PI,
        rInner: -0.9,
        length: 1.8,
        maxHalfWidth: 1.05,
        rise: 0.48,
        cupDepth: 0.16,
        uSegs: 6,
        vSegs: 5,
        colorInner: CURTAIN_SAPPHIRE,
        colorOuter: CHAMPAGNE_TITANIUM,
        matKind: MAT_CURTAIN,
      });
    }

    // Golden louver aperture rings + slender tapered champagne-gold crown needle & gossamer halos!
    emissive.setTag(17, baseY, p.x, baseY + 23.0, p.z, ANIM_STATIC, 0.4, 0.78);
    emissive.smoothTorus(p.x, baseY + 22.6, p.z, 0.96, 0.08, seg(22, 16), 5, GOLD_GLOW, MAT_METAL);
    emissive.smoothTorus(p.x, baseY + 23.2, p.z, 0.92, 0.07, seg(22, 16), 5, CHAMPAGNE_GLOW, MAT_METAL);
    addCrownNeedleAndHalos(17, baseY - 5, p.x, baseY + 23.5, p.z, 4.6, 0.28, 1.15, 0.4, ANIM_STATIC, GOLD_GLOW);
  }

  // =========================================================================
  // SLOT 18: hillside_funicular — Sinuous Pearl Monorail Ribbon (South -> North!)
  // =========================================================================
  {
    const funSegs = seg(26, 16);
    const funPts: Vec3[] = [];
    for (let i = 0; i <= funSegs; i++) {
      const t = i / funSegs;
      const u = 40 + Math.sin(t * Math.PI) * 6 - t * 8;
      const v = -4 + t * 88; // Curves gracefully along the East flank without cutting central Wave-Shells!
      const p = atUV(u, v);
      funPts.push([p.x, Math.max(p.y + 1.55, SEA_LEVEL_Y + 3.2), p.z]);
    }
    const midF = funPts[Math.floor(funSegs * 0.4)]!;
    opaque.setTag(18, midF[1] - 10, midF[0], midF[1], midF[2]);
    opaque.sweptSkyRibbon({
      spineFn: (t) => funPts[Math.min(funSegs, Math.round(t * funSegs))]!,
      widthFn: () => 1.22,
      thickness: 0.28,
      uSegs: seg(12, 8),
      vSegs: funSegs,
      topColor: PEARL_BRIGHT,
      soffitColor: CHAMPAGNE_TITANIUM,
      topMatKind: MAT_SHELL,
    });

    for (let i = 0; i <= funSegs; i += 3) {
      const pt = funPts[i]!;
      const gy = groundY(pt[0], pt[2]);
      const botY = gy - 4.8;
      opaque.smoothRevolution(pt[0], pt[2], 12, 3, MAT_SHELL, (t) => ({
        r: 0.65 * (1 - 0.35 * t) + 0.12,
        y: botY + t * (pt[1] - botY),
        color: PEARL_ALABASTER,
      }));
    }

    // 2 streamlined pearl-and-sapphire aerodynamic funicular pods gliding on the ribbon
    for (const idx of [Math.floor(funSegs * 0.32), Math.floor(funSegs * 0.74)]) {
      const pod = funPts[idx]!;
      const nxt = funPts[Math.min(funSegs, idx + 1)]!;
      const yaw = Math.atan2(nxt[0] - pod[0], nxt[2] - pod[2]);
      opaque.smoothDome(pod[0], pod[1] + 0.95, pod[2], 1.05, 0.85, 2.4, seg(18, 12), 6, PEARL_BRIGHT, MAT_SHELL, 0, Math.PI, -yaw);
      opaque.smoothDome(pod[0], pod[1] + 1.25, pod[2], 0.92, 0.62, 1.85, seg(16, 10), 5, CURTAIN_SAPPHIRE, MAT_CURTAIN, 0, Math.PI * 0.55, -yaw);
    }
  }

  // =========================================================================
  // SLOT 19: tensegrity_skybridges — Sweeping Euler-Spiral Sky-Ribbons
  // =========================================================================
  const addSkyRibbonBridge = (
    slot: number,
    a: TowerAnchor,
    b: TowerAnchor,
    fracH: number,
    swayAmp: number,
    sagLift: number,
    width: number,
  ): void => {
    const yA = a.baseY + (a.topY - a.baseY) * fracH;
    const yB = b.baseY + (b.topY - b.baseY) * fracH;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const my = (yA + yB) * 0.5;

    const spineSegs = seg(24, 14);
    const spine: Vec3[] = [];
    const cableArch: Vec3[] = [];
    for (let i = 0; i <= spineSegs; i++) {
      const t = i / spineSegs;
      const eulerS = Math.sin(t * Math.PI * 2) * swayAmp;
      const archY = Math.sin(t * Math.PI) * sagLift;
      const px = a.x + dx * t + nx * eulerS;
      const pz = a.z + dz * t + nz * eulerS;
      const py = yA + (yB - yA) * t + archY;
      spine.push([px, py, pz]);
      cableArch.push([px - nx * eulerS * 0.35, py + 0.4 + Math.sin(t * Math.PI) * 3.8, pz - nz * eulerS * 0.35]);
    }

    opaque.setTag(slot, Math.min(a.baseY, b.baseY), mx, my, mz);
    opaque.sweptSkyRibbon({
      spineFn: (t) => spine[Math.min(spineSegs, Math.round(t * spineSegs))]!,
      widthFn: (t) => width * (1 - 0.24 * Math.sin(t * Math.PI)),
      thickness: 0.46,
      uSegs: seg(14, 10),
      vSegs: spineSegs,
      topColor: EMERALD_TERRACE,
      soffitColor: PEARL_BRIGHT,
      topMatKind: MAT_FOLIAGE,
    });

    // Slender champagne-gold tensegrity arch cable + vertical hangers
    opaque.smoothTube(cableArch, 8, CHAMPAGNE_GOLD, MAT_METAL, () => [0.14, 0.14]);
    for (let k = 1; k <= 5; k++) {
      const idx = Math.round((k / 6) * spineSegs);
      opaque.smoothTube([spine[idx]!, cableArch[idx]!], 5, CHAMPAGNE_TITANIUM, MAT_METAL, () => [0.055, 0.055]);
    }

    // Gossamer curved sea-glass balustrades along both sides
    glass.setTag(slot, Math.min(a.baseY, b.baseY), mx, my, mz, ANIM_STATIC, 0.3, 0.48);
    for (const side of [-1, 1]) {
      const railPts = spine.map(([px, py, pz]): Vec3 => [
        px + nx * side * (width * 0.42),
        py + 0.55,
        pz + nz * side * (width * 0.42),
      ]);
      glass.flowingRibbon(railPts, [0, 1, 0], 0.42, 0.42, SEA_GLASS, MAT_CURTAIN, 0.62, 0.62);
    }
  };

  {
    addSkyRibbonBridge(19, ecoAnchors[0]!, ecoAnchors[1]!, 0.72, 3.6, 2.2, 2.4);
    addSkyRibbonBridge(19, ecoAnchors[1]!, ecoAnchors[2]!, 0.68, -2.8, 2.0, 2.2);
    addSkyRibbonBridge(19, ecoAnchors[3]!, ecoAnchors[4]!, 0.7, 4.2, 2.6, 2.3);
  }

  // =========================================================================
  // SLOT 20: geodesic_biodome + West Harbor Zaha Wave-Shell Gallery (#1 of 5)
  // =========================================================================
  {
    const p = atUV(-50, 12);
    const rad = 11.4;
    const baseY = Math.max(p.y + 0.6, SEA_LEVEL_Y + 3.0);
    opaque.setTag(20, baseY - 5.5, p.x, baseY, p.z);
    addGroundedPodium(p.x, p.z, baseY, rad * 1.06, seg(34, 22));

    // Sculpted pearl-alabaster base compression ring
    opaque.smoothTorus(p.x, baseY + 0.45, p.z, rad * 1.01, 0.38, seg(34, 22), 8, PEARL_BRIGHT, MAT_SHELL);

    // Intersecting clockwise & counter-clockwise spiral champagne-gold geodesic diagrid ribs!
    const spiralFamilies = high ? 10 : 7;
    const domeH = rad * 0.84;
    for (const dir of [-1, 1]) {
      for (let i = 0; i < spiralFamilies; i++) {
        const a0 = (i / spiralFamilies) * Math.PI * 2;
        const pts: Vec3[] = [];
        const steps = seg(12, 8);
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const phi = (1 - t * 0.92) * Math.PI * 0.5;
          const r = Math.sin(phi) * rad;
          const y = baseY + 0.45 + Math.cos(phi) * domeH;
          const a = a0 + dir * t * 1.35;
          pts.push([p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r]);
        }
        opaque.smoothTube(pts, 5, CHAMPAGNE_GOLD, MAT_METAL, (t) => [0.12 * (1 - 0.35 * t), 0.12 * (1 - 0.35 * t)]);
      }
    }
    opaque.smoothTorus(p.x, baseY + 0.45 + domeH * 0.985, p.z, rad * 0.16, 0.16, seg(24, 16), 6, CHAMPAGNE_GOLD, MAT_METAL);

    // Sunlit Mediterranean & tropical conservatory flora inside
    opaque.botanicalCluster(p.x, baseY + 0.4, p.z, 4.1, 7.6, CYPRESS_DEEP, seg(16, 12));
    opaque.botanicalCluster(p.x - 3.6, baseY + 0.4, p.z + 2.2, 2.9, 5.4, EMERALD_TERRACE, seg(14, 10));
    opaque.botanicalCluster(p.x + 3.5, baseY + 0.4, p.z - 2.2, 3.1, 5.8, OLIVE_CANOPY, seg(14, 10));

    // Smooth translucent sea-glass conservatory shell
    glass.setTag(20, baseY - 5.5, p.x, baseY + 0.45, p.z, ANIM_STATIC, 0.2, 0.44);
    glass.smoothDome(
      p.x,
      baseY + 0.45,
      p.z,
      rad * 0.992,
      domeH * 0.992,
      rad * 0.992,
      seg(32, 22),
      seg(10, 8),
      SEA_GLASS,
      MAT_CURTAIN,
      Math.PI * 0.05,
      Math.PI * 0.5,
    );

    emissive.setTag(20, baseY, p.x, baseY + 2.0, p.z, ANIM_STATIC, 0.8, 0.42);
    emissive.smoothTorus(p.x, baseY + 1.15, p.z, rad * 0.52, 0.12, seg(28, 18), 5, CHAMPAGNE_GLOW, MAT_METAL);

    // Wave-Shell #1 (Era 5 Waterfront Blossom): West Harbor Heydar-Aliyev Wave-Gallery
    buildWaveShellPavilion({
      slot: 20,
      uCenter: -25,
      vCenter: 3.0,
      spanU: 13.0,
      depthV: 8.6,
      shellH: 7.4,
      crestShift: -0.22,
      phase: 0.35,
    });
  }

  // =========================================================================
  // SLOT 21: sunken_obelisks — 6 Slender Twisted Pearl & Gold Crystal Needles
  // =========================================================================
  {
    const obelisks: ReadonlyArray<readonly [number, number, number, number]> = [
      [-18, -214, 24.5, 0.2],
      [24, -198, 22.0, 0.45],
      [62, -176, 20.5, 0.15],
      [108, -168, 23.0, 0.35],
      [158, -184, 25.5, 0.55],
      [196, -208, 24.0, 0.25],
    ];
    for (let i = 0; i < obelisks.length; i++) {
      const [ox, oz, height, phase] = obelisks[i]!;
      opaque.setTag(21, SEA_LEVEL_Y - 7, ox, SEA_LEVEL_Y, oz, ANIM_STATIC, phase);
      opaque.smoothRevolution(ox, oz, seg(16, 12), 3, MAT_SHELL, (v) => ({
        r: 3.0 * Math.pow(1 - v * 0.52, 0.85),
        y: SEA_LEVEL_Y - 5.5 + v * 7.2,
        color: mixRgb(TRAVERTINE_BASE, PEARL_BRIGHT, v),
      }));
      opaque.smoothTorus(ox, SEA_LEVEL_Y + 1.75, oz, 1.55, 0.14, seg(16, 12), 4, CHAMPAGNE_GOLD, MAT_METAL);

      // Slender high-aspect-ratio 3-fluted helical pearl-and-gold needle
      const needleH = height - 4.2;
      opaque.loftHelicalBody({
        cx: ox,
        y0: SEA_LEVEL_Y + 1.7,
        cz: oz,
        height: needleH,
        rBottom: 1.35,
        rTop: 0.14,
        lobes: 3,
        lobeAmp: 0.16,
        twistRad: 1.65 * (i % 2 === 0 ? 1 : -1),
        phase0: phase,
        entasis: 0.05,
        uSegs: 12,
        vSegs: 8,
        colorBot: PEARL_BRIGHT,
        colorTop: CHAMPAGNE_GOLD,
        matKind: MAT_SHELL,
        capTop: false,
      });

      // Slender champagne-gold finial needle + gossamer horizontal halo rings (ZERO white diamonds!)
      addCrownNeedleAndHalos(
        21,
        SEA_LEVEL_Y - 7,
        ox,
        SEA_LEVEL_Y + 1.7 + needleH - 0.2,
        oz,
        3.2,
        0.16,
        0.68,
        i * 0.9,
      );
    }
  }

  // =========================================================================
  // SLOT 22: sea_ziggurat — Fibonacci Logarithmic Nautilus Sea-Atoll (-46, -235)
  // Golden-spiral stepped pearl-marble reef pavilion + infinity-edge waterfalls!
  // =========================================================================
  const zigX = -46;
  const zigZ = -235;
  const zigTopY = SEA_LEVEL_Y + 23.5;
  {
    opaque.setTag(22, SEA_LEVEL_Y - 7, zigX, SEA_LEVEL_Y + 8, zigZ);

    // Submerged circular reef shelf anchoring the golden spiral atoll
    opaque.smoothRevolution(zigX, zigZ, seg(36, 24), 5, MAT_SHELL, (v) => ({
      r: 20.5 - v * 3.2,
      y: SEA_LEVEL_Y - 6.0 + v * 7.2,
      color: mixRgb(TRAVERTINE_BASE, PEARL_ALABASTER, v),
    }));

    const turns = 2.65;
    const spiralSegs = seg(36, 24);
    const spiralSpine: Vec3[] = [];
    const outerRimPts: Vec3[] = [];
    const gardenPts: Vec3[] = [];

    for (let i = 0; i <= spiralSegs; i++) {
      const t = i / spiralSegs;
      const theta = t * turns * Math.PI * 2 + 0.4;
      const rOuter = 18.2 * Math.pow(1 - t * 0.82, 0.88);
      const stepWave = t * 21.5 + Math.sin(t * Math.PI * 10) * 0.18;
      const y = SEA_LEVEL_Y + 1.1 + stepWave;
      const ca = Math.cos(theta);
      const sa = Math.sin(theta);

      spiralSpine.push([zigX + ca * (rOuter * 0.74), y, zigZ + sa * (rOuter * 0.74)]);
      outerRimPts.push([zigX + ca * rOuter, y + 0.25, zigZ + sa * rOuter]);
      gardenPts.push([zigX + ca * (rOuter * 0.88), y + 0.35, zigZ + sa * (rOuter * 0.88)]);
    }

    opaque.addSmoothGrid(
      8,
      spiralSegs,
      (u, v) => {
        const idx = Math.min(spiralSegs, Math.round(v * spiralSegs));
        const theta = v * turns * Math.PI * 2 + 0.4;
        const rOuter = 18.2 * Math.pow(1 - v * 0.82, 0.88);
        const rInner = Math.max(0.6, rOuter * 0.42);
        const yTop = spiralSpine[idx]![1];
        const yBot = SEA_LEVEL_Y - 1.5 + v * 10.5;
        const ca = Math.cos(theta);
        const sa = Math.sin(theta);

        const a = -u * Math.PI * 2;
        const rMid = (rInner + rOuter) * 0.5;
        const rHalf = (rOuter - rInner) * 0.5;
        const r = rMid + Math.cos(a) * rHalf;
        const y = Math.sin(a) >= 0 ? yTop + Math.sin(a) * 0.35 : yTop + Math.sin(a) * (yTop - yBot);
        return {
          pos: [zigX + ca * r, y, zigZ + sa * r],
          color: Math.sin(a) > 0.2 ? PEARL_BRIGHT : TRAVERTINE_WARM,
          facade: [u * 2, Math.max(0, y - SEA_LEVEL_Y), MAT_SHELL],
        };
      },
      true,
    );

    opaque.smoothTube(outerRimPts, 7, CHAMPAGNE_GOLD, MAT_METAL, (t) => [0.22 * (1 - 0.45 * t), 0.16 * (1 - 0.45 * t)]);
    opaque.smoothTube(gardenPts, 7, EMERALD_TERRACE, MAT_FOLIAGE, (t) => [0.64 * (1 - 0.5 * t), 0.36 * (1 - 0.45 * t)]);

    // Chambered Nautilus Pearl-and-Gold Crown Shell Pavilion + slender needle & gossamer halos!
    opaque.sculptedPetal({
      cx: zigX,
      cy: zigTopY - 1.2,
      cz: zigZ,
      yaw: 1.35,
      rInner: 0.4,
      length: 6.4,
      maxHalfWidth: 3.4,
      rise: 5.8,
      cupDepth: -1.5,
      uSegs: seg(10, 8),
      vSegs: seg(10, 8),
      colorInner: CHAMPAGNE_GOLD,
      colorOuter: PEARL_BRIGHT,
      matKind: MAT_SHELL,
    });
    addCrownNeedleAndHalos(22, SEA_LEVEL_Y - 7, zigX, zigTopY + 3.2, zigZ, 5.8, 0.32, 1.45, 0.6);

    glass.setTag(22, SEA_LEVEL_Y, zigX, SEA_LEVEL_Y + 10, zigZ, ANIM_STATIC, 0.4, 0.72);
    for (let w = 0; w < 4; w++) {
      const frac = 0.16 + w * 0.19;
      const idx = Math.round(frac * spiralSegs);
      const start = outerRimPts[idx]!;
      const dx = start[0] - zigX;
      const dz = start[2] - zigZ;
      const dLen = Math.hypot(dx, dz) || 1;
      const nx = dx / dLen;
      const nz = dz / dLen;
      const side: Vec3 = [-nz, 0, nx];
      const wfPts: Vec3[] = [
        [start[0], start[1] - 0.1, start[2]],
        [start[0] + nx * 2.1, (start[1] + SEA_LEVEL_Y) * 0.55, start[2] + nz * 2.1],
        [start[0] + nx * 3.8, SEA_LEVEL_Y + 0.15, start[2] + nz * 3.8],
      ];
      glass.flowingRibbon(wfPts, side, 1.35, 2.35, WATER_CASCADE, MAT_WATER_FLOW, 0.92, 0.58);
      const splash = wfPts[2]!;
      glass.smoothTorus(splash[0], SEA_LEVEL_Y + 0.2, splash[2], 2.3, 0.36, seg(18, 14), 5, WATER_MIST, MAT_WATER_FLOW, 0, 0, 0, Math.PI * 2, 0.45);
    }
  }

  // =========================================================================
  // SLOT 23: colossus_statue — Monumental Calatrava Twin-Wing Harbor Arch
  // Straddling the East pier (`u = 42, v = -18`) cradling a smooth golden sun-sphere!
  // =========================================================================
  {
    const [cx, cz] = townToWorld(42, -18);
    const baseY = SEA_LEVEL_Y + 1.4;
    const halfSpan = 6.8;
    opaque.setTag(23, SEA_LEVEL_Y - 6, cx, baseY + 10, cz);

    // Twin sculpted hydrodynamic pearl-alabaster sea-pedestals straddling the East pier
    for (const side of [-1, 1]) {
      const px = cx + side * halfSpan * townUx;
      const pz = cz + side * halfSpan * townUz;
      opaque.smoothRevolution(px, pz, seg(22, 16), 5, MAT_SHELL, (v) => ({
        r: 2.85 * Math.pow(1 - v * 0.48, 0.85),
        y: SEA_LEVEL_Y - 5.5 + v * 7.2,
        color: mixRgb(TRAVERTINE_BASE, PEARL_BRIGHT, v),
      }));
      opaque.smoothTorus(px, SEA_LEVEL_Y + 1.75, pz, 1.62, 0.14, seg(20, 14), 5, CHAMPAGNE_GOLD, MAT_METAL);

      // Sweeping Calatrava Pearl-Alabaster outer wing rib + Brushed-Gold inner wing spine!
      const wingSteps = seg(22, 14);
      const outerWing: Vec3[] = [];
      const innerGold: Vec3[] = [];
      for (let s = 0; s <= wingSteps; s++) {
        const t = s / wingSteps;
        // Sweeps inward from +/-6.8u at sea level, curving around the sun-sphere to flare slightly at wingtip!
        const latU = side * (halfSpan * Math.pow(1 - t, 1.32) + 1.25 + 1.35 * Math.pow(t, 3.2));
        const seaSweep = Math.sin(t * Math.PI * 0.85) * 2.8 * (side > 0 ? 1 : -0.65);
        const wy = baseY + Math.pow(t, 0.86) * 20.5;
        outerWing.push([
          cx + latU * townUx - seaSweep * townVx,
          wy,
          cz + latU * townUz - seaSweep * townVz,
        ]);
        const latInner = side * (halfSpan * 0.78 * Math.pow(1 - t, 1.4) + 1.65);
        innerGold.push([
          cx + latInner * townUx - seaSweep * 0.55 * townVx,
          baseY + 0.4 + Math.pow(t, 0.92) * 18.2,
          cz + latInner * townUz - seaSweep * 0.55 * townVz,
        ]);
      }

      opaque.smoothTube(outerWing, seg(9, 6), PEARL_BRIGHT, MAT_SHELL, (t) => {
        const env = (1 - 0.72 * t) * (0.75 + 0.45 * Math.sin(t * Math.PI)) + 0.04;
        return [0.72 * env, 0.34 * env];
      });
      opaque.smoothTube(innerGold, seg(8, 5), CHAMPAGNE_GOLD, MAT_METAL, (t) => {
        const env = (1 - 0.68 * t) + 0.06;
        return [0.28 * env, 0.18 * env];
      });

      // Delicate Calatrava golden harp filaments spanning between outer pearl wing & inner gold spine
      const featherCount = high ? 7 : 5;
      for (let f = 1; f <= featherCount; f++) {
        const idx = Math.round((f / (featherCount + 1)) * wingSteps);
        opaque.smoothTube([innerGold[idx]!, outerWing[idx]!], 5, CHAMPAGNE_TITANIUM, MAT_METAL, () => [0.048, 0.048]);
      }
    }

    // Smooth levitating brushed-gold sun-sphere cradled between the twin Calatrava wings!
    const sunY = baseY + 15.2;
    opaque.smoothDome(cx, sunY, cz, 1.38, 1.38, 1.38, seg(26, 18), 10, CHAMPAGNE_GOLD, MAT_METAL, 0, Math.PI);
    opaque.smoothTorus(cx, sunY, cz, 2.35, 0.08, seg(26, 18), 5, CHAMPAGNE_GOLD, MAT_METAL, 0.38, -0.26);
    opaque.smoothTorus(cx, sunY, cz, 2.02, 0.06, seg(24, 16), 5, PEARL_BRIGHT, MAT_SHELL, -0.42, 0.22);

    emissive.setTag(23, SEA_LEVEL_Y - 6, cx, sunY, cz, ANIM_STATIC, 0.4, 0.62);
    emissive.smoothTorus(cx, sunY, cz, 2.32, 0.048, seg(24, 16), 5, GOLD_GLOW, MAT_METAL, 0.38, -0.26);
    emissive.smoothTorus(cx, sunY, cz, 1.62, 0.055, seg(22, 16), 5, CHAMPAGNE_GLOW, MAT_METAL, 0.08, 0.12);
  }

  // =========================================================================
  // SLOT 24: agent_foundry — Waterfront Opera-Sail & Wormhole Library Shells (#2 & #3)
  // + East Ridge Compute Shell Pavilion
  // =========================================================================
  {
    // Wave-Shell #2: Lower-Central Harbor Opera-Sail Cultural Pavilion
    buildWaveShellPavilion({
      slot: 24,
      uCenter: -9.0,
      vCenter: 1.5,
      spanU: 14.8,
      depthV: 9.2,
      shellH: 9.2,
      crestShift: 0.24,
      phase: 0.55,
      hasSecondSail: true,
    });

    // Wave-Shell #3: East Waterfront Wormhole Library & Esplanade Shell
    buildWaveShellPavilion({
      slot: 24,
      uCenter: 9.2,
      vCenter: 1.0,
      spanU: 14.2,
      depthV: 9.0,
      shellH: 8.5,
      crestShift: -0.2,
      phase: 0.85,
    });

    // East Ridge Quantum-Compute Shell Pavilion
    const p = atUV(50, 50);
    const baseY = Math.max(p.y + 0.6, SEA_LEVEL_Y + 3.0);
    opaque.setTag(24, baseY - 5.5, p.x, baseY, p.z);
    addGroundedPodium(p.x, p.z, baseY, 7.6, seg(30, 20));

    opaque.loftHelicalBody({
      cx: p.x,
      y0: baseY,
      cz: p.z,
      height: 10.5,
      rBottom: 4.8,
      rTop: 3.1,
      lobes: 4,
      lobeAmp: 0.08,
      twistRad: 0.85,
      phase0: 0.3,
      crownTilt: 0.1,
      uSegs: seg(26, 18),
      vSegs: 12,
      colorBot: CURTAIN_SAPPHIRE,
      colorTop: CURTAIN_AQUA,
      matKind: MAT_CURTAIN,
    });

    for (let k = 0; k < 3; k++) {
      opaque.sculptedPetal({
        cx: p.x,
        cy: baseY + 0.4,
        cz: p.z,
        yaw: (k / 3) * Math.PI * 2 + 0.4,
        rInner: 1.6,
        length: 6.8,
        maxHalfWidth: 4.4,
        rise: 9.4 + k * 0.7,
        cupDepth: -1.9,
        uSegs: seg(10, 8),
        vSegs: seg(10, 7),
        colorInner: TRAVERTINE_WARM,
        colorOuter: PEARL_BRIGHT,
        matKind: MAT_SHELL,
      });
    }
    addCrownNeedleAndHalos(24, baseY - 5.5, p.x, baseY + 10.6, p.z, 3.8, 0.22, 1.15, 0.5);
  }

  // =========================================================================
  // SLOT 25: luminous_midrise — Waterfront Wave-Shells (#4 & #5) + 7 Slender Helical Towers!
  // Completing the central Zaha amphitheater AND pyramidal 360° crescendo!
  // =========================================================================
  buildWaveShellPavilion({
    slot: 25,
    uCenter: 25.0,
    vCenter: 3.5,
    spanU: 12.6,
    depthV: 8.6,
    shellH: 7.6,
    crestShift: 0.22,
    phase: 1.15,
  });
  buildWaveShellPavilion({
    slot: 25,
    uCenter: 1.0,
    vCenter: 14.5,
    spanU: 17.4,
    depthV: 9.6,
    shellH: 10.2,
    crestShift: -0.18,
    phase: 1.45,
    hasSecondSail: true,
  });

  const midriseSpecs: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [-54, 36, 25.5, 3.0, 2.1, 3], // West promontory
    [48, 18, 23.5, 2.9, -1.85, 3], // East harbor terrace
    [4, 94, 33.5, 3.4, 2.3, 3], // North sea-cliff central overlook (`midriseAnchors[2]`)!
    [18, 46, 35.5, 3.5, -2.15, 3], // Central-East inner pyramidal crescendo!
    [-38, 66, 29.0, 3.2, 2.0, 3], // North-West shoulder
    [46, 68, 28.0, 3.15, -2.05, 3], // North-East ridge
    [64, 28, 24.5, 2.95, 1.9, 2], // Far-East headland sleek elliptical twist
  ];
  const midriseAnchors: TowerAnchor[] = [];
  for (let i = 0; i < midriseSpecs.length; i++) {
    const [u, v, h, rad, twist, lobes] = midriseSpecs[i]!;
    midriseAnchors.push(buildHelicalTower(25, u, v, h, rad, twist, lobes, 0.4 + i * 0.85));
  }
  // Cantilevered emerald sky-gardens on lower/mid thirds of selected midrise towers (no top domes!)
  addTowerSkyGardens(25, [midriseAnchors[0]!, midriseAnchors[2]!, midriseAnchors[3]!, midriseAnchors[5]!]);

  // =========================================================================
  // SLOT 26: arcology_spires — The 3 Grand Supertall Biomimetic Crown Spires
  // True `5.2:1` Burj/Shanghai-Tower slenderness (`targetTopY = 62, 50, 46`),
  // Oblique Calla-Lily crowns & 3 continuous sweeping pearl/champagne S-curve mega-ribs!
  // =========================================================================
  const spireSpecs: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [4, 64, 62.0, 5.0, 1.05, 2.15], // Central Grand Spire (height ~52u, 5.2:1 slenderness!)
    [-26, 56, 46.0, 4.1, 0.92, -2.0], // West Spire
    [32, 56, 50.0, 4.3, 0.95, 1.95], // East Spire
  ];
  const spireAnchors: TowerAnchor[] = [];
  for (let i = 0; i < spireSpecs.length; i++) {
    const [u, v, targetTopY, rBot, rTop, twistRad] = spireSpecs[i]!;
    const p = atUV(u, v);
    const baseY = p.y + 0.8;
    const height = Math.max(36.0, targetTopY - baseY);
    const phase0 = i * 1.15 + 0.25;
    const crownTilt = 0.13;
    const crownPetalAmp = 0.04;

    spireAnchors.push({
      x: p.x,
      z: p.z,
      baseY,
      topY: baseY + height,
      radius: rBot,
      twistRad,
      lobes: 3,
      phase0,
    });

    opaque.setTag(26, baseY - 6.0, p.x, baseY, p.z, ANIM_STATIC, phase0);
    addGroundedPodium(p.x, p.z, baseY, rBot * 1.18, seg(34, 22));

    // Soaring 3-lobed twisting Oceanic-Sapphire supertower core with oblique Calla-Lily crown!
    opaque.loftHelicalBody({
      cx: p.x,
      y0: baseY,
      cz: p.z,
      height,
      rBottom: rBot,
      rTop,
      lobes: 3,
      lobeAmp: 0.14,
      twistRad,
      phase0,
      entasis: 0.09,
      crownTilt,
      crownPetalAmp,
      crownPhase: phase0 * 0.4,
      uSegs: seg(28, 20),
      vSegs: seg(16, 12),
      colorBot: CURTAIN_SAPPHIRE,
      colorTop: CURTAIN_AQUA,
      matKind: MAT_CURTAIN,
    });

    // ONLY 3 graceful sweeping continuous Pearl-Alabaster mega-ribs + 3 slender Champagne-Gold companion fillets
    // that peel smoothly upward above the oblique Calla-Lily rim into an open spire crown!
    const finSteps = seg(14, 10);
    for (let r = 0; r < 3; r++) {
      const aBase = (r / 3) * Math.PI * 2;
      const finPts: Vec3[] = [];
      const goldPts: Vec3[] = [];
      for (let s = 0; s <= finSteps; s++) {
        const f = s / finSteps;
        const tCore = Math.min(1, f * 1.1);
        const peel = Math.max(0, f * 1.1 - 1) / 0.1;
        const twist = phase0 + tCore * twistRad + peel * twistRad * 0.14;
        const coreTaper = rBot + (rTop - rBot) * Math.pow(tCore, 0.88);
        const swell = 1 + 0.09 * Math.sin(tCore * Math.PI);
        const lobeMod = 1 + 0.14 * Math.cos(-aBase * 3);
        const flare = rBot * 0.28 * Math.pow(1 - tCore, 2.4);
        const rr = (coreTaper * swell * lobeMod * 1.05 + flare + 0.08) * (1 - peel * 0.78);
        const ang = -aBase + twist;
        const crownLift =
          1 +
          crownTilt * Math.pow(tCore, 1.55) * Math.cos(ang - twistRad - phase0 * 0.4) +
          crownPetalAmp * Math.pow(tCore, 1.75) * Math.cos(-aBase * 3);
        const wy = baseY - 0.8 + tCore * height * crownLift + peel * (i === 0 ? 5.2 : 4.0);
        finPts.push([p.x + Math.cos(ang) * rr, wy, p.z + Math.sin(ang) * rr]);
        goldPts.push([p.x + Math.cos(ang + 0.06) * (rr + 0.06), wy + 0.08, p.z + Math.sin(ang + 0.06) * (rr + 0.06)]);
      }
      opaque.smoothTube(finPts, seg(9, 6), PEARL_BRIGHT, MAT_SHELL, (t) => {
        const w = (1 - 0.7 * t) * rBot * 0.105 + 0.045;
        return [w, w * 0.52];
      });
      opaque.smoothTube(goldPts, 6, CHAMPAGNE_GOLD, MAT_METAL, (t) => {
        const w = (1 - 0.68 * t) * 0.14 + 0.03;
        return [w, w];
      });
    }

    // Slender tapered champagne-gold architectural spire needle + gossamer horizontal halo rings!
    const needleH = i === 0 ? 9.8 : 7.6;
    addCrownNeedleAndHalos(26, baseY - 6.0, p.x, baseY + height + 0.8, p.z, needleH, rTop * 0.28, rTop * 0.88, phase0);
  }

  // =========================================================================
  // SLOT 27: suspended_sky_park — Wafer-Thin Euler-Spiral Sky-Park Ribbons
  // Sweeping S-curves at `y = +13..+17` + North Belvedere Loop + Mist Waterfalls!
  // =========================================================================
  {
    const central = spireAnchors[0]!;
    const west = spireAnchors[1]!;
    const east = spireAnchors[2]!;
    const northMid = midriseAnchors[2]!; // North sea-cliff tower `[4, 96]`

    const skyLinks: ReadonlyArray<{
      readonly a: TowerAnchor;
      readonly b: TowerAnchor;
      readonly yA: number;
      readonly yB: number;
      readonly sway: number;
      readonly lift: number;
      readonly width: number;
      readonly hasWaterfall: boolean;
    }> = [
      { a: west, b: central, yA: 21.0, yB: 25.0, sway: 5.4, lift: 2.2, width: 5.4, hasWaterfall: true },
      { a: central, b: east, yA: 25.0, yB: 22.5, sway: -5.2, lift: 2.0, width: 5.4, hasWaterfall: true },
      // Graceful sky-ribbon extending from Central Spire to the North Sea-Cliff Overlook for 360° City Orbit!
      { a: central, b: northMid, yA: 23.0, yB: 19.5, sway: 6.0, lift: 1.8, width: 4.0, hasWaterfall: false },
    ];

    for (let idx = 0; idx < skyLinks.length; idx++) {
      const link = skyLinks[idx]!;
      const dx = link.b.x - link.a.x;
      const dz = link.b.z - link.a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const mx = (link.a.x + link.b.x) * 0.5;
      const mz = (link.a.z + link.b.z) * 0.5;

      const sSegs = seg(28, 18);
      const spine: Vec3[] = [];
      for (let i = 0; i <= sSegs; i++) {
        const t = i / sSegs;
        const sCurve = Math.sin(t * Math.PI * 2) * link.sway;
        const arch = Math.sin(t * Math.PI) * link.lift;
        spine.push([
          link.a.x + dx * t + nx * sCurve,
          link.yA + (link.yB - link.yA) * t + arch,
          link.a.z + dz * t + nz * sCurve,
        ]);
      }

      opaque.setTag(27, central.baseY, mx, 15.0, mz, ANIM_STATIC, idx * 0.6);
      opaque.sweptSkyRibbon({
        spineFn: (t) => spine[Math.min(sSegs, Math.round(t * sSegs))]!,
        widthFn: (t) => link.width * (0.78 + 0.36 * Math.sin(t * Math.PI)),
        thickness: 0.72,
        uSegs: seg(18, 12),
        vSegs: sSegs,
        topColor: EMERALD_TERRACE,
        soffitColor: PEARL_BRIGHT,
        topMatKind: MAT_FOLIAGE,
      });

      // Champagne-gold edge trim + curated sky-cypress clusters
      for (const frac of [0.3, 0.52, 0.72]) {
        const pt = spine[Math.round(frac * sSegs)]!;
        opaque.botanicalCluster(pt[0], pt[1] + 0.15, pt[2], 1.65, 3.1, frac > 0.5 ? OLIVE_CANOPY : CYPRESS_DEEP, seg(12, 8));
      }

      // Gossamer sea-glass balustrades
      glass.setTag(27, central.baseY, mx, 15.0, mz, ANIM_STATIC, idx * 0.6, 0.5);
      for (const side of [-1, 1]) {
        const rail = spine.map(([px, py, pz], k): Vec3 => {
          const w = link.width * (0.78 + 0.36 * Math.sin((k / sSegs) * Math.PI)) * 0.46;
          return [px + nx * side * w, py + 0.65, pz + nz * side * w];
        });
        glass.flowingRibbon(rail, [0, 1, 0], 0.55, 0.55, SEA_GLASS, MAT_CURTAIN, 0.65, 0.65);
      }

      if (link.hasWaterfall) {
        const midPt = spine[Math.floor(sSegs / 2)]!;
        const wfBotY = Math.min(groundY(midPt[0], midPt[2]) + 0.8, midPt[1] - 8.5);
        glass.setTag(27, wfBotY, midPt[0], midPt[1], midPt[2], ANIM_STATIC, 0.5 + idx, 0.62);
        glass.flowingRibbon(
          [
            [midPt[0] + nx * 2.4, midPt[1] - 0.1, midPt[2] + nz * 2.4],
            [midPt[0] + nx * 3.4, (midPt[1] + wfBotY) * 0.5, midPt[2] + nz * 3.4],
            [midPt[0] + nx * 4.2, wfBotY, midPt[2] + nz * 4.2],
          ],
          [-nz, 0, nx],
          1.35,
          2.25,
          WATER_CASCADE,
          MAT_WATER_FLOW,
          0.92,
          0.42,
        );
        glass.smoothTorus(
          midPt[0] + nx * 4.2,
          wfBotY + 0.25,
          midPt[2] + nz * 4.2,
          2.4,
          0.38,
          seg(18, 12),
          5,
          WATER_MIST,
          MAT_WATER_FLOW,
          0,
          0,
          0,
          Math.PI * 2,
          0.45,
        );
      }
    }
  }

  // =========================================================================
  // SLOT 28: aerodyne_lanes — Cantilevered Lotus Sky-Docks & Elliptical Sky-Gates
  // =========================================================================
  {
    for (let i = 0; i < spireAnchors.length; i++) {
      const sp = spireAnchors[i]!;
      const h = sp.topY - sp.baseY;
      for (let k = 0; k < 2; k++) {
        const frac = 0.4 + k * 0.24;
        const ang = i * 2.1 + k * 2.09;
        const coreR = sp.radius * (0.92 - 0.68 * Math.pow(frac, 0.88));
        const ly = sp.baseY + h * frac;
        opaque.setTag(28, sp.baseY, sp.x + Math.cos(ang) * (coreR + 3), ly, sp.z + Math.sin(ang) * (coreR + 3));
        opaque.sculptedPetal({
          cx: sp.x,
          cy: ly,
          cz: sp.z,
          yaw: ang,
          rInner: coreR * 0.85,
          length: 5.4,
          maxHalfWidth: 2.6,
          rise: 0.35,
          cupDepth: 0.22,
          uSegs: seg(6, 5),
          vSegs: 5,
          colorInner: PEARL_BRIGHT,
          colorOuter: CHAMPAGNE_TITANIUM,
          matKind: MAT_SHELL,
        });
        const tipX = sp.x + Math.cos(ang) * (coreR + 3.4);
        const tipZ = sp.z + Math.sin(ang) * (coreR + 3.4);
        emissive.setTag(28, sp.baseY, tipX, ly + 0.35, tipZ, ANIM_STATIC, i + k * 0.8, 0.82);
        emissive.smoothTorus(tipX, ly + 0.32, tipZ, 1.85, 0.08, seg(20, 12), 4, AQUA_HARMONIC, MAT_METAL);
      }
    }

    // 5 ultra-slender elliptical pearl-and-champagne laminar sky-gates
    const gateCoords: ReadonlyArray<readonly [number, number, number, number]> = [
      [-74, 15, -296, 0.2],
      [-18, 17, -308, 0.35],
      [42, 13, -292, 0.15],
      [104, 11, -280, 0.5],
      [158, 18, -328, 0.85], // North-east aerial corridor gate!
    ];
    for (let i = 0; i < gateCoords.length; i++) {
      const [ax, ay, az, rot] = gateCoords[i]!;
      opaque.setTag(28, ay - 8, ax, ay, az);
      opaque.smoothTorus(ax, ay, az, 4.8, 0.2, seg(24, 16), 5, PEARL_BRIGHT, MAT_SHELL, Math.PI * 0.5, rot, 0, Math.PI * 2, 0.68);
      emissive.setTag(28, ay - 8, ax, ay, az, ANIM_STATIC, i * 0.7, 0.72);
      emissive.smoothTorus(ax, ay, az, 4.55, 0.07, seg(22, 14), 4, i % 2 === 0 ? AQUA_HARMONIC : CHAMPAGNE_GLOW, MAT_METAL, Math.PI * 0.5, rot, 0, Math.PI * 2, 0.68);
    }
  }

  // =========================================================================
  // SLOT 29: floating_sanctuaries — 4 Wafer-Thin Pearl-Ivory Cloud-Skimmer Wings
  // Sunlit Mediterranean emerald stepped gardens & delicate sea-glass pavilions!
  // =========================================================================
  {
    const aeroAtolls: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-116, -295, 22, 9.6, 0.22],
      [-58, -338, 30, 10.4, -0.3],
      [88, -295, 26, 9.4, 0.35],
      [208, -320, 29, 9.8, -0.2],
    ];
    for (let i = 0; i < aeroAtolls.length; i++) {
      const [fx, fz, y, span, yaw] = aeroAtolls[i]!;
      const phase = i * 1.7;
      opaque.setTag(29, y - 16, fx, y, fz, ANIM_FLOAT, phase);

      // 2 wafer-thin aerodynamic pearl-ivory cloud-skimmer wings + sunlit emerald stepped garden!
      for (let layer = 0; layer < 2; layer++) {
        const lSpan = span * (1 - layer * 0.28);
        const ly = y + layer * 0.72;
        const cY = Math.cos(yaw + layer * 0.22);
        const sY = Math.sin(yaw + layer * 0.22);
        opaque.sweptSkyRibbon({
          spineFn: (t) => {
            const s = (t * 2 - 1) * lSpan;
            const sweep = (t - 0.5) * (t - 0.5) * lSpan * 0.42;
            const dihedral = Math.cos((t * 2 - 1) * Math.PI * 0.5) * 0.38;
            return [fx + s * cY + sweep * sY, ly + dihedral, fz - s * sY + sweep * cY];
          },
          widthFn: (t) => lSpan * 0.86 * Math.sin(Math.max(0.05, t) * Math.PI * 0.95) + 0.6,
          thickness: 0.32 - layer * 0.06,
          uSegs: 6,
          vSegs: seg(11, 8),
          topColor: layer === 1 ? OLIVE_CANOPY : PEARL_BRIGHT,
          soffitColor: SILVER_PEARL,
          topMatKind: layer === 1 ? MAT_FOLIAGE : MAT_SHELL,
        });
      }

      // Soft aquamarine-gold laminar lift rings underneath
      opaque.smoothTorus(fx, y - 0.72, fz, span * 0.54, 0.11, seg(28, 18), 5, CHAMPAGNE_GOLD, MAT_METAL, 0.04, 0);
      emissive.setTag(29, y - 16, fx, y, fz, ANIM_FLOAT, phase, 0.72);
      emissive.smoothTorus(fx, y - 0.72, fz, span * 0.52, 0.055, seg(26, 16), 5, AQUA_HARMONIC, MAT_METAL, 0.04, 0);

      // Sunlit Mediterranean emerald garden mounds & delicate sea-glass conservatory pavilion
      opaque.smoothDome(fx - span * 0.24, y + 1.55, fz + 0.4, 1.85, 0.95, 1.45, seg(16, 12), 7, OLIVE_CANOPY, MAT_FOLIAGE);
      opaque.smoothDome(fx + span * 0.24, y + 1.55, fz - 0.4, 1.75, 0.88, 1.35, seg(16, 12), 7, EMERALD_TERRACE, MAT_FOLIAGE);

      glass.setTag(29, y - 16, fx, y, fz, ANIM_FLOAT, phase, 0.54);
      glass.smoothDome(fx, y + 1.65, fz, 2.15, 2.45, 2.15, seg(22, 16), 8, SEA_GLASS, MAT_CURTAIN);
      addCrownNeedleAndHalos(29, y - 16, fx, y + 4.05, fz, 2.6, 0.12, 0.85, phase, ANIM_FLOAT);

      // Gossamer laminar mist ribbon trailing delicately beneath the wing-terrace
      glass.flowingRibbon(
        [
          [fx, y - 0.5, fz + span * 0.36],
          [fx + 0.5, y - 5.8, fz + span * 0.46],
          [fx + 1.0, y - 11.8, fz + span * 0.56],
        ],
        [1, 0, 0],
        0.78,
        1.65,
        WATER_MIST,
        MAT_WATER_FLOW,
        0.65,
        0.04,
      );
    }
  }

  // =========================================================================
  // SLOT 30: world_tree_spire — Gardens-by-the-Bay / Calatrava Hyperboloid Chalice
  // Placed on dedicated botanical headland terrace (`u = -17, v = 28`), clearing Central Spire!
  // `rBottom = 4.8`, `waist = 1.35`, flaring smoothly into `r = 12.5u` filigree lotus canopy dome!
  // =========================================================================
  {
    const p = atUV(-17, 28);
    const baseY = p.y + 0.6;
    const chaliceH = 24.5;
    opaque.setTag(30, baseY - 6.0, p.x, baseY + chaliceH * 0.45, p.z);
    addGroundedPodium(p.x, p.z, baseY, 6.2, seg(34, 22));

    // Continuous C2 hyperboloid-to-chalice profile: rBottom = 4.8 -> waist = 1.35 -> canopy dome r = 12.5u!
    const evalChalice = (t: number): { r: number; y: number } => {
      if (t <= 0.52) {
        const s = t / 0.52; // 0..1 from base to narrow waist
        const r = 1.35 + (4.8 - 1.35) * Math.pow(1 - s, 1.9);
        return { r, y: baseY + s * (chaliceH * 0.54) };
      }
      const u = (t - 0.52) / 0.48; // 0..1 from waist flaring into wide arched lotus canopy dome!
      // Flares smoothly out to r = 12.5u at u = 0.82, then arches gently inward at the dome crown rim
      const flare = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.64) / Math.sin(Math.PI * 0.64);
      const r = 1.35 + (12.5 - 1.35) * flare;
      const y = baseY + chaliceH * 0.54 + Math.pow(u, 0.78) * (chaliceH * 0.46);
      return { r, y };
    };

    // Inner sapphire-jade glass conservatory stem rising through the chalice waist (`t = 0..0.78`)
    opaque.smoothRevolution(p.x, p.z, seg(26, 18), 14, MAT_CURTAIN, (v) => {
      const c = evalChalice(v * 0.76);
      return {
        r: c.r * 0.78,
        y: c.y,
        color: mixRgb(CURTAIN_SAPPHIRE, CURTAIN_JADE, v),
        h: c.y - baseY,
      };
    });

    // Continuous intersecting Pearl & Champagne-Gold filigree hyperboloid chalice ribs (`r = 4.8 -> 1.35 -> 12.5u`)!
    const ribPairs = high ? 9 : 6;
    const ribSteps = seg(16, 11);
    for (const dir of [-1, 1]) {
      for (let r = 0; r < ribPairs; r++) {
        const a0 = (r / ribPairs) * Math.PI * 2;
        const pts: Vec3[] = [];
        for (let s = 0; s <= ribSteps; s++) {
          const t = s / ribSteps;
          const ch = evalChalice(t);
          const a = a0 + dir * (t * 1.45 + Math.pow(Math.max(0, t - 0.5), 1.4) * 1.15);
          pts.push([p.x + Math.cos(a) * ch.r, ch.y, p.z + Math.sin(a) * ch.r]);
        }
        opaque.smoothTube(
          pts,
          5,
          dir > 0 ? CHAMPAGNE_GOLD : PEARL_BRIGHT,
          dir > 0 ? MAT_METAL : MAT_SHELL,
          (t) => {
            const w = 0.24 * Math.pow(1 - t, 1.3) + 0.075 + 0.04 * Math.sin(t * Math.PI);
            return [w, w * 0.78];
          },
        );
      }
    }

    // Lush sunlit emerald sky-garden ring & golden rim torus crowning the `r = 12.5u` lotus chalice!
    const rimSample = evalChalice(0.92);
    opaque.smoothTorus(p.x, rimSample.y, p.z, rimSample.r * 0.99, 0.2, seg(40, 26), 6, CHAMPAGNE_GOLD, MAT_METAL);
    opaque.smoothTorus(p.x, rimSample.y - 0.45, p.z, rimSample.r * 0.72, 0.58, seg(36, 24), 8, EMERALD_TERRACE, MAT_FOLIAGE);
    opaque.smoothTorus(p.x, rimSample.y + 0.35, p.z, rimSample.r * 0.44, 0.48, seg(30, 20), 8, OLIVE_CANOPY, MAT_FOLIAGE);

    // Scalloped double-curved translucent golden-emerald lotus canopy dome (`10` organic cambered petals!)
    const canopyPetals = high ? 10 : 7;
    const waistSample = evalChalice(0.56);
    glass.setTag(30, baseY - 6.0, p.x, waistSample.y, p.z, ANIM_STATIC, 0.4, 0.64);
    for (let k = 0; k < canopyPetals; k++) {
      const yaw = (k / canopyPetals) * Math.PI * 2;
      glass.sculptedPetal({
        cx: p.x,
        cy: waistSample.y,
        cz: p.z,
        yaw,
        rInner: 1.5,
        length: 11.0,
        maxHalfWidth: 4.1,
        rise: chaliceH * 0.42,
        cupDepth: -1.45,
        uSegs: seg(8, 6),
        vSegs: seg(8, 6),
        colorInner: JADE_GLASS,
        colorOuter: GOLD_LOTUS_GLASS,
        matKind: MAT_CURTAIN,
        alpha: 0.74,
      });
    }

    // 3 gossamer mist waterfalls cascading from the lotus chalice rim toward the botanical terrace!
    for (let w = 0; w < 3; w++) {
      const a = (w / 3) * Math.PI * 2 + 0.55;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rStart = rimSample.r * 0.88;
      const wfPts: Vec3[] = [
        [p.x + ca * rStart, rimSample.y - 0.25, p.z + sa * rStart],
        [p.x + ca * (rStart * 0.78), baseY + chaliceH * 0.48, p.z + sa * (rStart * 0.78)],
        [p.x + ca * 5.2, baseY + 0.45, p.z + sa * 5.2],
      ];
      glass.flowingRibbon(wfPts, [-sa, 0, ca], 1.15, 2.1, WATER_CASCADE, MAT_WATER_FLOW, 0.84, 0.22);
    }

    // Delicate open champagne-gold filigree oculus ring & slender botanical needle (ZERO white diamond!)
    const topSample = evalChalice(1.0);
    opaque.smoothTorus(p.x, topSample.y + 0.35, p.z, 3.2, 0.14, seg(28, 18), 5, CHAMPAGNE_GOLD, MAT_METAL);
    addCrownNeedleAndHalos(30, baseY - 6.0, p.x, topSample.y + 0.2, p.z, 4.8, 0.22, 1.35, 0.5);
  }

  // =========================================================================
  // SLOT 31: matcha_observatory — Spiraling Jade-Glass & Alabaster Armillary Spire
  // =========================================================================
  {
    const p = atUV(-62, 56);
    const baseY = p.y + 0.6;
    const targetCrownY = 26.0;
    const spireH = Math.max(18.0, targetCrownY - 4.2 - baseY);
    opaque.setTag(31, baseY - 5.5, p.x, baseY, p.z);
    addGroundedPodium(p.x, p.z, baseY, 5.2, seg(28, 18));

    // Slender spiraling celadon-jade & pearl calligraphic tower with oblique Calla-Lily rim
    opaque.loftHelicalBody({
      cx: p.x,
      y0: baseY,
      cz: p.z,
      height: spireH,
      rBottom: 3.6,
      rTop: 1.45,
      lobes: 3,
      lobeAmp: 0.13,
      twistRad: 2.3,
      phase0: 0.5,
      entasis: 0.09,
      crownTilt: 0.12,
      uSegs: seg(28, 18),
      vSegs: 14,
      colorBot: CURTAIN_JADE,
      colorTop: PEARL_BRIGHT,
      matKind: MAT_CURTAIN,
    });

    const ribbonPts: Vec3[] = [];
    for (let s = 0; s <= 18; s++) {
      const t = s / 18;
      const a = -t * Math.PI * 3.2 + 0.5;
      const rr = (3.6 + (1.45 - 3.6) * Math.pow(t, 0.88)) * 1.15 + 0.25;
      ribbonPts.push([p.x + Math.cos(a) * rr, baseY + t * spireH, p.z + Math.sin(a) * rr]);
    }
    opaque.smoothTube(ribbonPts, 8, PEARL_BRIGHT, MAT_SHELL, (t) => [0.42 * (1 - 0.42 * t), 0.2]);

    // Translucent celadon-jade glass observatory sphere + 3 delicate armillary rings + golden gnomon needle!
    const orbY = targetCrownY;
    glass.setTag(31, baseY, p.x, orbY, p.z, ANIM_FLOAT, 0.8, 0.58);
    glass.smoothDome(p.x, orbY, p.z, 3.1, 3.1, 3.1, seg(26, 18), 10, JADE_GLASS, MAT_CURTAIN, 0, Math.PI);

    opaque.setTag(31, baseY, p.x, orbY, p.z, ANIM_ORBIT, 0.5);
    opaque.smoothTorus(p.x, orbY, p.z, 5.2, 0.14, seg(36, 24), 6, CHAMPAGNE_GOLD, MAT_METAL, 0.52, 0.28);
    opaque.smoothTorus(p.x, orbY, p.z, 4.4, 0.11, seg(32, 20), 6, PEARL_BRIGHT, MAT_SHELL, -0.64, 0.42);
    opaque.smoothTorus(p.x, orbY, p.z, 5.9, 0.09, seg(36, 24), 5, BRONZE_WARM, MAT_METAL, 0.18, -0.78);

    addCrownNeedleAndHalos(31, baseY - 5.5, p.x, orbY + 2.8, p.z, 4.4, 0.18, 1.15, 0.8, ANIM_FLOAT, AQUA_HARMONIC);
  }

  // =========================================================================
  // SLOT 32: incoming_meteor — Volcanic Bolide, Bow-Shock & Crisis Deflection Beam!
  // (-95, +28, -340) — Fires ONLY during Beat 32's crisis & fades cleanly to 0 in Era 10-12!
  // =========================================================================
  const meteorPos: Vec3 = [-95, 28, -340];
  const railgunSite = atUV(36, 38);
  const railgunPivotY = railgunSite.y + 9.4;
  {
    const [mx, my, mz] = meteorPos;
    opaque.setTag(32, my + 24, mx, my, mz, ANIM_STATIC, 0.3);

    opaque.addSmoothGrid(
      seg(28, 18),
      seg(14, 10),
      (u, v) => {
        const phi = v * Math.PI;
        const theta = -u * Math.PI * 2;
        const sp = Math.sin(phi);
        const cp = Math.cos(phi);
        const dx = Math.cos(theta) * sp;
        const dy = cp;
        const dz = Math.sin(theta) * sp;
        const crag =
          1 +
          0.16 * Math.sin(dx * 3.7 + dy * 2.9) +
          0.11 * Math.cos(dz * 4.3 - dx * 3.1) +
          0.07 * Math.sin(theta * 5 + phi * 4);
        const r = 9.4 * crag;
        return {
          pos: [mx + dx * r * 1.06, my + dy * r * 0.88, mz + dz * r * 0.96],
          color: BASALT_CRATER,
          facade: [u, (v + 0.2) * 8, MAT_SHELL],
        };
      },
      true,
    );

    emissive.setTag(32, my + 24, mx, my, mz, ANIM_STATIC, 0.4, 1.0);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.3;
      emissive.smoothTube(
        [
          [mx + Math.cos(a) * 9.4, my - 2.2, mz + Math.sin(a) * 8.8],
          [mx + Math.cos(a + 0.6) * 9.8, my + 1.6, mz + Math.sin(a + 0.6) * 9.1],
          [mx + Math.cos(a + 1.1) * 8.8, my + 4.8, mz + Math.sin(a + 1.1) * 8.3],
        ],
        6,
        MAGMA_RED,
        MAT_METAL,
        (t) => [0.46 * (1 - 0.45 * t), 0.26],
      );
    }

    const tailPts: Vec3[] = [
      [mx + 4.5, my - 3.0, mz + 3.5],
      [mx - 10, my + 6, mz - 8],
      [mx - 32, my + 19, mz - 26],
      [mx - 58, my + 34, mz - 48],
    ];
    emissive.smoothTube(tailPts, seg(12, 8), FLAME_AMBER, MAT_METAL, (t) => [
      9.6 * Math.pow(1 - t, 0.85) + 0.8,
      9.6 * Math.pow(1 - t, 0.85) + 0.8,
    ]);
    emissive.smoothTube(tailPts.slice(0, 3), seg(10, 8), FLAME_GOLD, MAT_METAL, (t) => [
      5.6 * Math.pow(1 - t, 0.9) + 0.4,
      5.6 * Math.pow(1 - t, 0.9) + 0.4,
    ]);
    emissive.smoothDome(mx + 4.0, my - 2.4, mz + 3.0, 7.2, 6.4, 6.8, 18, 8, SOLAR_CORE, MAT_METAL, 0, Math.PI);

    // Photonic deflection lance bound to Slot 32 so it fires ONLY during Beat 32's meteor crisis!
    const beamDir = new THREE.Vector3(
      mx - railgunSite.x,
      my - railgunPivotY,
      mz - railgunSite.z,
    ).normalize();
    const muzzle = new THREE.Vector3(railgunSite.x, railgunPivotY, railgunSite.z).addScaledVector(beamDir, 17.8);
    emissive.setTag(32, railgunSite.y, muzzle.x, muzzle.y, muzzle.z, ANIM_STATIC, 0.2, 0.95);
    emissive.smoothTube(
      [
        [muzzle.x, muzzle.y, muzzle.z],
        [mx + 5.5, my - 2.2, mz + 4.0],
      ],
      8,
      SOLAR_CORE,
      MAT_METAL,
      (t) => [0.34 * (1 - 0.35 * t), 0.34 * (1 - 0.35 * t)],
    );
    emissive.smoothTube(
      [
        [muzzle.x, muzzle.y, muzzle.z],
        [mx + 5.5, my - 2.2, mz + 4.0],
      ],
      8,
      GOLD_GLOW,
      MAT_METAL,
      (t) => [0.78 * (1 - 0.3 * t), 0.78 * (1 - 0.3 * t)],
    );
  }

  // =========================================================================
  // SLOT 33: solar_railgun — Sleek Golden Parabolic Mirror & Accelerator Array
  // East ridge (`u = 36, v = 38`) — NO permanent yellow laser bar in Era 10-12!
  // =========================================================================
  {
    const p = railgunSite;
    const baseY = p.y + 0.6;
    const pivotY = railgunPivotY;
    opaque.setTag(33, baseY - 5.5, p.x, pivotY, p.z);
    addGroundedPodium(p.x, p.z, baseY, 6.4, seg(30, 20));

    opaque.smoothRevolution(p.x, p.z, seg(28, 18), 6, MAT_SHELL, (v) => ({
      r: 5.2 * Math.pow(1 - v * 0.42, 0.85),
      y: baseY + v * 5.2,
      color: PEARL_BRIGHT,
    }));
    opaque.smoothTorus(p.x, baseY + 5.25, p.z, 3.85, 0.24, seg(28, 18), 6, CHAMPAGNE_GOLD, MAT_METAL);

    const dir = new THREE.Vector3(meteorPos[0] - p.x, meteorPos[1] - pivotY, meteorPos[2] - p.z).normalize();
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();

    // Sculpted open-ring champagne-gold collector halo behind breech (subtle & airy, never a big beige disc!)
    const dishC = new THREE.Vector3(p.x, pivotY, p.z).addScaledVector(dir, -2.2);
    opaque.smoothTorus(dishC.x, dishC.y, dishC.z, 2.55, 0.16, seg(26, 16), 6, CHAMPAGNE_GOLD, MAT_METAL, 0.28, 1.25);
    opaque.smoothTorus(dishC.x, dishC.y, dishC.z, 1.55, 0.11, seg(22, 14), 5, PEARL_BRIGHT, MAT_SHELL, 0.28, 1.25);

    // Twin sleek pearl-and-champagne magnetic-levitation accelerator needles
    for (const side of [-1.0, 1.0]) {
      const bStart = new THREE.Vector3(p.x, pivotY, p.z).addScaledVector(right, side);
      const bEnd = bStart.clone().addScaledVector(dir, 17.8);
      opaque.smoothTube(
        [
          [bStart.x, bStart.y, bStart.z],
          [bEnd.x, bEnd.y, bEnd.z],
        ],
        8,
        PEARL_BRIGHT,
        MAT_SHELL,
        (t) => [0.52 * (1 - 0.62 * t) + 0.04, 0.34 * (1 - 0.62 * t) + 0.03],
      );
    }
    for (const d of [4.8, 9.8, 14.8]) {
      const rp = new THREE.Vector3(p.x, pivotY, p.z).addScaledVector(dir, d);
      opaque.smoothTorus(rp.x, rp.y, rp.z, 1.58, 0.11, seg(22, 16), 5, CHAMPAGNE_GOLD, MAT_METAL, 0.22, 1.35);
      emissive.setTag(33, baseY, rp.x, rp.y, rp.z, ANIM_STATIC, d * 0.2, 0.72);
      emissive.smoothTorus(rp.x, rp.y, rp.z, 1.42, 0.055, seg(20, 14), 5, AQUA_HARMONIC, MAT_METAL, 0.22, 1.35);
    }
  }

  // =========================================================================
  // SLOT 34: captured_garden_moon — Warm Sunlit Lunar Selenite Sanctuary Moonlet
  // Placed at `(-68, 34, -365)` in Pale Travertine / Selenite (`0xd8d0c2` / `0xbab0a0`)!
  // =========================================================================
  {
    const cx = -68;
    const cy = 34;
    const cz = -365;
    const rad = 11.4;
    const phase = 1.2;

    opaque.setTag(34, cy - 18, cx, cy, cz, ANIM_FLOAT, phase);
    // Warm sunlit Lunar Selenite & Pale Travertine sculpted lower hemisphere (NEVER black coal!)
    opaque.addSmoothGrid(
      seg(32, 20),
      seg(12, 8),
      (u, v) => {
        const phi = Math.PI * 0.46 + v * Math.PI * 0.54;
        const theta = -u * Math.PI * 2;
        const sp = Math.sin(phi);
        const cp = Math.cos(phi);
        const dx = Math.cos(theta) * sp;
        const dy = cp;
        const dz = Math.sin(theta) * sp;
        const crater1 = -0.11 * Math.exp(-((dx + 0.35) ** 2 + (dz - 0.55) ** 2) * 8);
        const crater2 = -0.09 * Math.exp(-((dx - 0.42) ** 2 + (dz - 0.45) ** 2) * 10);
        const rough = 1 + 0.04 * Math.sin(theta * 6 + phi * 5) + crater1 + crater2;
        return {
          pos: [cx + dx * rad * rough, cy + dy * rad * 0.86 * rough, cz + dz * rad * rough],
          color: mixRgb(LUNAR_SELENITE, LUNAR_TRAVERTINE, v),
          facade: [u, v * 6, MAT_SHELL],
        };
      },
      true,
    );

    // Stepped pearl-selenite sanctuary rim & lush sunlit emerald hanging terraces!
    opaque.smoothTorus(cx, cy + 0.35, cz, rad * 0.99, 0.48, seg(34, 22), 8, PEARL_BRIGHT, MAT_SHELL);
    opaque.smoothTorus(cx, cy - 1.35, cz, rad * 0.86, 0.42, seg(30, 20), 6, EMERALD_TERRACE, MAT_FOLIAGE);
    opaque.smoothDome(cx, cy + 0.3, cz, rad * 0.95, 2.2, rad * 0.95, seg(30, 20), 8, OLIVE_CANOPY, MAT_FOLIAGE, 0, Math.PI * 0.5);

    // 3 graceful parabolic white-alabaster sanctuary arches crowning the Garden-Moon
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.35;
      const archPts: Vec3[] = [];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const span = (t * 2 - 1) * (rad * 0.58);
        archPts.push([
          cx + Math.cos(a) * span,
          cy + 1.6 + (1 - (t * 2 - 1) ** 2) * 5.8,
          cz + Math.sin(a) * span,
        ]);
      }
      opaque.smoothTube(archPts, 8, PEARL_BRIGHT, MAT_SHELL, (t) => {
        const w = 0.34 - 0.12 * Math.sin(t * Math.PI);
        return [w, w];
      });
    }
    opaque.botanicalCluster(cx - 4.5, cy + 1.6, cz + 2.0, 2.3, 4.4, CYPRESS_DEEP, seg(14, 10));
    opaque.botanicalCluster(cx + 4.2, cy + 1.6, cz - 2.2, 2.1, 4.0, EMERALD_TERRACE, seg(14, 10));

    // Delicate tilted champagne-gold orbital rings cradling the moonlet
    opaque.smoothTorus(cx, cy + 0.5, cz, rad * 1.48, 0.18, seg(40, 26), 6, CHAMPAGNE_GOLD, MAT_METAL, 0.34, -0.22);
    opaque.smoothTorus(cx, cy + 0.5, cz, rad * 1.64, 0.08, seg(36, 22), 5, PEARL_BRIGHT, MAT_SHELL, -0.22, 0.3);
    emissive.setTag(34, cy - 18, cx, cy, cz, ANIM_FLOAT, phase, 0.68);
    emissive.smoothTorus(cx, cy + 0.5, cz, rad * 1.44, 0.065, seg(36, 22), 5, CHAMPAGNE_GLOW, MAT_METAL, 0.34, -0.22);

    // Silver-turquoise mist waterfall cascading off the hanging sanctuary rim!
    glass.setTag(34, cy - 18, cx, cy, cz, ANIM_FLOAT, phase, 0.58);
    glass.flowingRibbon(
      [
        [cx + 1.6, cy + 0.5, cz + rad * 0.94],
        [cx + 2.2, cy - 8.5, cz + rad * 1.08],
        [cx + 2.8, cy - 18.5, cz + rad * 1.22],
      ],
      [1, 0, 0],
      1.25,
      2.7,
      WATER_MIST,
      MAT_WATER_FLOW,
      0.88,
      0.06,
    );
  }

  // =========================================================================
  // SLOT 35: space_elevator — Offshore Nautilus Anchor & Gossamer Diamond Filament
  // Placed at `townToWorld(86, 26)` with razor-taut `r = 0.16u` silver-champagne filament!
  // =========================================================================
  {
    const [ex, ez] = townToWorld(86, 26);
    const baseY = SEA_LEVEL_Y;
    opaque.setTag(35, baseY - 6, ex, baseY, ez);

    // Sleek sculpted nautilus pearl sea-anchor offshore
    opaque.smoothRevolution(ex, ez, seg(32, 20), 10, MAT_SHELL, (v) => ({
      r: 9.2 * Math.pow(1 - v, 1.75) + 0.42,
      y: baseY - 6.0 + v * 24.0,
      color: mixRgb(TRAVERTINE_BASE, PEARL_BRIGHT, v),
    }));
    opaque.smoothTorus(ex, baseY + 6.5, ez, 5.2, 0.22, seg(28, 18), 6, CHAMPAGNE_GOLD, MAT_METAL);

    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.35;
      const finPts: Vec3[] = [];
      for (let s = 0; s <= 10; s++) {
        const t = s / 10;
        const rr = 8.8 * Math.pow(1 - t, 1.95) + 0.38;
        finPts.push([ex + Math.cos(a + t * 0.75) * rr, baseY + 0.8 + t * 19.5, ez + Math.sin(a + t * 0.75) * rr]);
      }
      opaque.smoothTube(finPts, 7, CHAMPAGNE_TITANIUM, MAT_METAL, (t) => [0.46 * (1 - 0.72 * t) + 0.04, 0.2]);
    }

    // Razor-taut `r = 0.16u` silver-champagne diamond filament + delicate `r = 0.32u` aquamarine-gold sheath!
    const topTetherY = 192.0;
    const startTetherY = baseY + 17.5;
    const tetherH = topTetherY - startTetherY;
    opaque.smoothRevolution(ex, ez, 12, 10, MAT_METAL, (v) => ({
      r: 0.16 * (1 - 0.18 * v),
      y: startTetherY + v * tetherH,
      color: mixRgb(SILVER_PEARL, CHAMPAGNE_GOLD, 0.45),
    }));

    emissive.setTag(35, baseY, ex, baseY + 90.0, ez, ANIM_STATIC, 0.2, 0.42);
    emissive.smoothRevolution(ex, ez, 10, 8, MAT_METAL, (v) => ({
      r: 0.32 * (1 - 0.22 * v),
      y: startTetherY - 1.0 + v * (tetherH + 1.0),
      color: mixRgb(CHAMPAGNE_GLOW, AQUA_HARMONIC, 0.38),
    }));

    // Tiny jewel ring climbers gliding along the diamond filament!
    for (const ry of [6, 30, 58, 94, 138]) {
      opaque.setTag(35, baseY, ex, ry, ez);
      opaque.smoothTorus(ex, ry, ez, 1.28, 0.065, seg(22, 16), 5, CHAMPAGNE_GOLD, MAT_METAL);
      emissive.setTag(35, baseY, ex, ry, ez, ANIM_STATIC, ry * 0.05, 0.76);
      emissive.smoothTorus(ex, ry, ez, 1.16, 0.045, seg(20, 14), 5, AQUA_HARMONIC, MAT_METAL);
    }
  }

  // =========================================================================
  // SLOT 36: alien_scout_saucers — 3 Razor-Sleek Pearl-Silver & Aquamarine
  // Crescent Manta-Wings! (ZERO black-and-yellow cartoon UFOs!)
  // =========================================================================
  {
    const crescents: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-135, 12, -260, 10.5, 0.35],
      [-78, 18, -280, 9.2, -0.22],
      [-112, 7, -230, 9.8, 0.52],
    ];
    for (let i = 0; i < crescents.length; i++) {
      const [sx, sy, sz, span, yaw] = crescents[i]!;
      const phase = i * 2.1;
      const cY = Math.cos(yaw);
      const sY = Math.sin(yaw);

      opaque.setTag(36, sy + 18, sx, sy, sz, ANIM_FLOAT, phase);
      // Smooth swept parabolic crescent manta-wing airfoil (`sweptSkyRibbon`)
      opaque.sweptSkyRibbon({
        spineFn: (t) => {
          const s = (t * 2 - 1) * span;
          const crescentSweep = -(t * 2 - 1) * (t * 2 - 1) * span * 0.56;
          const arch = Math.cos((t * 2 - 1) * Math.PI * 0.5) * 1.15;
          return [sx + s * cY + crescentSweep * sY, sy + arch, sz - s * sY + crescentSweep * cY];
        },
        widthFn: (t) => {
          const s = Math.abs(t * 2 - 1);
          return Math.max(0.25, span * 0.42 * Math.pow(1 - s, 0.72));
        },
        thickness: 0.68,
        uSegs: seg(22, 14),
        vSegs: seg(24, 16),
        topColor: SILVER_PEARL,
        soffitColor: PEARL_BRIGHT,
        topMatKind: MAT_SHELL,
      });

      // Fine champagne-silver leading-edge spar along the crescent
      const sparPts: Vec3[] = [];
      for (let k = 0; k <= 18; k++) {
        const t = k / 18;
        const s = (t * 2 - 1) * span;
        const uNorm = t * 2 - 1;
        const crescentSweep = -(uNorm * uNorm) * span * 0.56 + span * 0.18 * (1 - uNorm * uNorm);
        const arch = Math.cos((t * 2 - 1) * Math.PI * 0.5) * 1.18;
        sparPts.push([sx + s * cY + crescentSweep * sY, sy + arch, sz - s * sY + crescentSweep * cY]);
      }
      opaque.smoothTube(sparPts, 6, CHAMPAGNE_TITANIUM, MAT_METAL, (t) => {
        const w = 0.14 * Math.sin(Math.max(0.05, t) * Math.PI);
        return [w + 0.03, w + 0.03];
      });

      // Translucent aquamarine-jade harmonic focal dome & gossamer resonance veil
      glass.setTag(36, sy + 18, sx, sy, sz, ANIM_FLOAT, phase, 0.68);
      glass.smoothDome(sx, sy + 1.15, sz, span * 0.22, span * 0.14, span * 0.28, seg(20, 12), 6, JADE_GLASS, MAT_CURTAIN, 0, Math.PI, yaw);

      emissive.setTag(36, sy + 18, sx, sy, sz, ANIM_FLOAT, phase, 0.9);
      emissive.smoothDome(sx, sy + 0.95, sz, span * 0.15, span * 0.09, span * 0.18, 14, 6, AQUA_HARMONIC, MAT_METAL, 0, Math.PI, yaw);

      const veilH = Math.max(8.0, sy - SEA_LEVEL_Y - 1.5);
      glass.setTag(36, sy + 18, sx, sy, sz, ANIM_FLOAT, phase, 0.2);
      glass.smoothRevolution(sx, sz, seg(20, 12), 4, MAT_WATER_FLOW, (v) => ({
        r: span * (0.34 - 0.22 * v),
        y: sy - veilH + v * (veilH + 0.4),
        color: WATER_CASCADE,
      }));
    }
  }

  // =========================================================================
  // SLOT 37: mothership_dock — Monumental Intertwined Twin-Crescent Harmonic Ark
  // Separated cleanly in left-window vista at `(-154, 38, -435)`!
  // =========================================================================
  {
    const mx = -154;
    const my = 38;
    const mz = -435;
    const phase = 0.6;

    opaque.setTag(37, my + 28, mx, my, mz, ANIM_FLOAT, phase);

    // Two colossal intertwined vertical/cantilevered pearl-silver crescent shells (`height ~48u`)!
    for (let wing = 0; wing < 2; wing++) {
      const dir = wing === 0 ? 1 : -1;
      const yaw = dir * 0.42;
      const cY = Math.cos(yaw);
      const sY = Math.sin(yaw);
      const vSegs = seg(16, 12);
      const shellPts: Vec3[] = [];

      for (let j = 0; j <= vSegs; j++) {
        const t = j / vSegs;
        const s = t * 2 - 1; // -1 bottom tip .. +1 upper tip
        const y = my + s * 24.5;
        const curveX = dir * (16.5 - 11.2 * s * s);
        const curveZ = (1 - s * s) * 6.5 * dir;
        shellPts.push([mx + curveX * cY + curveZ * sY, y, mz - curveX * sY + curveZ * cY]);
      }

      opaque.addSmoothGrid(
        6,
        vSegs,
        (u, v) => {
          const j = Math.min(vSegs, Math.round(v * vSegs));
          const p = shellPts[j]!;
          const env = Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.72);
          const a = -u * Math.PI * 2;
          // Razor-sleek cambered crescent cross-section!
          const rx = (3.8 * env + 0.12) * Math.cos(a);
          const rz = (1.15 * env + 0.08) * Math.sin(a);
          return {
            pos: [p[0] + rx * cY - rz * sY, p[1], p[2] - rx * sY - rz * cY],
            color: SILVER_PEARL,
            facade: [u, v * 48, MAT_SHELL],
          };
        },
        true,
      );

      // Fine champagne-gold inner harmonic edge spine on each crescent
      opaque.smoothTube(shellPts, 8, CHAMPAGNE_GOLD, MAT_METAL, (t) => {
        const env = Math.sin(Math.max(0.03, t) * Math.PI);
        return [0.32 * env + 0.04, 0.32 * env + 0.04];
      });
    }

    // 3 ultra-slender tilted Euler harmonic rings embracing the Twin-Crescent Ark
    opaque.smoothTorus(mx, my, mz, 24.5, 0.36, seg(44, 28), 6, CHAMPAGNE_GOLD, MAT_METAL, 0.28, -0.18);
    opaque.smoothTorus(mx, my, mz, 19.2, 0.24, seg(40, 24), 6, SILVER_PEARL, MAT_SHELL, -0.34, 0.26);
    opaque.smoothTorus(mx, my, mz, 12.8, 0.18, seg(34, 20), 5, CHAMPAGNE_TITANIUM, MAT_METAL, 0.72, 0.15);

    // Suspended luminous golden-aquamarine focal sphere at the heart of the Ark!
    opaque.smoothDome(mx, my, mz, 4.2, 4.2, 4.2, seg(26, 16), 12, CHAMPAGNE_GOLD, MAT_METAL, 0, Math.PI);
    emissive.setTag(37, my + 28, mx, my, mz, ANIM_FLOAT, phase, 0.96);
    emissive.smoothDome(mx, my, mz, 4.85, 4.85, 4.85, 20, 10, CHAMPAGNE_GLOW, MAT_METAL, 0, Math.PI);
    emissive.smoothTorus(mx, my, mz, 24.5, 0.14, seg(40, 24), 4, AQUA_HARMONIC, MAT_METAL, 0.28, -0.18);
    emissive.smoothTorus(mx, my, mz, 8.2, 0.14, seg(28, 18), 4, GOLD_GLOW, MAT_METAL, -0.18, 0.4);

    // Gossamer diplomatic light-veil descending serenely to the ocean surface
    const bridgeH = Math.max(24.0, my - 10.0 - SEA_LEVEL_Y);
    glass.setTag(37, my + 28, mx, my, mz, ANIM_FLOAT, phase, 0.26);
    glass.smoothRevolution(mx, mz, seg(24, 14), 6, MAT_WATER_FLOW, (v) => ({
      r: 5.4 * (1 - 0.58 * v),
      y: SEA_LEVEL_Y + v * bridgeH,
      color: WATER_CASCADE,
    }));
    emissive.setTag(37, my + 28, mx, my, mz, ANIM_FLOAT, phase, 0.58);
    for (let r = 0; r < 4; r++) {
      const ry = SEA_LEVEL_Y + 9.0 + r * (bridgeH * 0.24);
      emissive.smoothTorus(mx, ry, mz, 4.2 - r * 0.55, 0.11, seg(22, 14), 4, CHAMPAGNE_GLOW, MAT_METAL);
    }
  }

  // =========================================================================
  // SLOT 38: alien_embassy_atoll — Concentric Pearl & Sea-Glass Water Lotus Pavilion
  // =========================================================================
  {
    const ax = -76;
    const az = -220;
    const baseY = SEA_LEVEL_Y;
    opaque.setTag(38, baseY - 7, ax, baseY + 4, az);

    // Concentric circular pearl-alabaster water rings & emerald reflection garden
    opaque.smoothRevolution(ax, az, seg(36, 22), 5, MAT_SHELL, (v) => ({
      r: 16.5 - v * 2.8,
      y: baseY - 5.5 + v * 7.6,
      color: mixRgb(TRAVERTINE_BASE, PEARL_BRIGHT, v),
    }));
    opaque.smoothTorus(ax, baseY + 2.15, az, 13.8, 0.26, seg(36, 22), 6, CHAMPAGNE_GOLD, MAT_METAL);
    opaque.smoothTorus(ax, baseY + 2.25, az, 11.4, 0.48, seg(32, 20), 6, EMERALD_TERRACE, MAT_FOLIAGE);

    // 6 sculptural upward-cupping white-alabaster lotus shells + 6 inner sea-glass petals!
    const petalCount = 6;
    for (let k = 0; k < petalCount; k++) {
      const yaw = (k / petalCount) * Math.PI * 2 + 0.25;
      opaque.sculptedPetal({
        cx: ax,
        cy: baseY + 2.1,
        cz: az,
        yaw,
        rInner: 3.4,
        length: 9.8,
        maxHalfWidth: 4.2,
        rise: 9.6,
        cupDepth: 1.85,
        uSegs: seg(8, 6),
        vSegs: seg(7, 5),
        colorInner: PEARL_ALABASTER,
        colorOuter: PEARL_BRIGHT,
        matKind: MAT_SHELL,
      });
    }

    glass.setTag(38, baseY - 7, ax, baseY + 6, az, ANIM_STATIC, 0.5, 0.66);
    for (let k = 0; k < petalCount; k++) {
      const yaw = ((k + 0.5) / petalCount) * Math.PI * 2 + 0.25;
      glass.sculptedPetal({
        cx: ax,
        cy: baseY + 2.6,
        cz: az,
        yaw,
        rInner: 2.2,
        length: 7.4,
        maxHalfWidth: 3.1,
        rise: 12.2,
        cupDepth: 1.5,
        uSegs: seg(7, 5),
        vSegs: seg(6, 5),
        colorInner: SEA_GLASS,
        colorOuter: JADE_GLASS,
        matKind: MAT_CURTAIN,
        alpha: 0.78,
      });
    }

    // Slender central champagne-gold architectural needle + gossamer aquamarine-gold halo rings!
    opaque.smoothRevolution(ax, az, seg(22, 14), 8, MAT_METAL, (v) => ({
      r: 1.85 * Math.pow(1 - v, 1.45) + 0.04,
      y: baseY + 2.2 + v * 17.5,
      color: CHAMPAGNE_GOLD,
    }));
    addCrownNeedleAndHalos(38, baseY - 7, ax, baseY + 19.5, az, 4.8, 0.18, 1.28, 0.8, ANIM_STATIC, AQUA_HARMONIC);

    // 3 curved pearl boardwalks radiating out onto the bay
    for (let d = 0; d < 3; d++) {
      const a = (d / 3) * Math.PI * 2 + 0.52;
      const pierPts: Vec3[] = [
        [ax + Math.cos(a) * 13.5, baseY + 1.1, az + Math.sin(a) * 13.5],
        [ax + Math.cos(a + 0.08) * 17.5, baseY + 0.85, az + Math.sin(a + 0.08) * 17.5],
        [ax + Math.cos(a + 0.14) * 21.0, baseY + 0.7, az + Math.sin(a + 0.14) * 21.0],
      ];
      opaque.sweptSkyRibbon({
        spineFn: (t) => pierPts[Math.min(2, Math.round(t * 2))]!,
        widthFn: () => 2.6,
        thickness: 0.42,
        uSegs: 10,
        vSegs: 4,
        topColor: PEARL_BRIGHT,
        soffitColor: TRAVERTINE_WARM,
        topMatKind: MAT_SHELL,
      });
    }
  }

  // =========================================================================
  // SLOT 39: star_galleons — Crescent Star-Clipper Marina & Parabolic Launch Arches
  // =========================================================================
  {
    const lx = 195;
    const lz = -172;
    const ly = SEA_LEVEL_Y + 1.1;
    opaque.setTag(39, SEA_LEVEL_Y - 5, lx, ly + 6, lz);

    // Circular sculpted pearl sea-marina ring
    opaque.smoothRevolution(lx, lz, seg(32, 20), 5, MAT_SHELL, (v) => ({
      r: 11.4 - v * 1.6,
      y: SEA_LEVEL_Y - 5.0 + v * 6.2,
      color: PEARL_BRIGHT,
    }));
    opaque.smoothTorus(lx, ly + 0.15, lz, 9.8, 0.28, seg(32, 20), 6, CHAMPAGNE_GOLD, MAT_METAL);

    // Twin sweeping parabolic Calatrava launch arches curving over the slipway
    for (const side of [-1, 1]) {
      const archPts: Vec3[] = [];
      for (let s = 0; s <= 16; s++) {
        const t = s / 16;
        const zOff = (t * 2 - 1) * 9.5;
        const archY = (1 - (t * 2 - 1) ** 2) * 16.5;
        const leanX = side * (6.8 - (1 - (t * 2 - 1) ** 2) * 4.2);
        archPts.push([lx + leanX, ly + archY, lz + zOff]);
      }
      opaque.smoothTube(archPts, 10, PEARL_BRIGHT, MAT_SHELL, (t) => {
        const w = 0.58 - 0.2 * Math.sin(t * Math.PI);
        return [w, w * 0.72];
      });
    }

    // Sleek needle-hulled silver star-clipper poised in the marina with crescent gold wings!
    opaque.smoothDome(lx, ly + 2.4, lz, 0.85, 0.75, 5.6, seg(20, 12), 6, SILVER_PEARL, MAT_SHELL, 0, Math.PI);
    for (const side of [-1, 1]) {
      opaque.sculptedPetal({
        cx: lx,
        cy: ly + 2.8,
        cz: lz - 0.5,
        yaw: side > 0 ? 0.38 : Math.PI - 0.38,
        rInner: 0.5,
        length: 6.4,
        maxHalfWidth: 1.65,
        rise: 4.8,
        cupDepth: 0.55,
        uSegs: 8,
        vSegs: 6,
        colorInner: CHAMPAGNE_GOLD,
        colorOuter: CHAMPAGNE_TITANIUM,
        matKind: MAT_METAL,
      });
    }

    emissive.setTag(39, SEA_LEVEL_Y, lx, ly + 12.0, lz, ANIM_STATIC, 1.2, 0.84);
    emissive.smoothTorus(lx, ly + 17.0, lz, 5.8, 0.14, seg(26, 16), 4, CHAMPAGNE_GLOW, MAT_METAL);
    emissive.smoothTorus(lx, ly + 24.5, lz, 4.4, 0.11, seg(22, 14), 4, AQUA_HARMONIC, MAT_METAL);
  }

  // =========================================================================
  // SLOT 40: stratosphere_ring — Ultra-Slender Precision Champagne Orbital Arc
  // =========================================================================
  {
    const cx = 20;
    const cy = 48;
    const cz = -200;
    const ringR = 320;
    opaque.setTag(40, cy - 28, cx, cy, cz, ANIM_ORBIT, 0.1);
    opaque.smoothTorus(cx, cy, cz, ringR, 0.72, seg(72, 48), 6, PEARL_BRIGHT, MAT_SHELL, 0.03, -0.025, 0, Math.PI * 2, 0.65);
    opaque.smoothTorus(cx, cy + 1.45, cz, ringR * 0.994, 0.36, seg(64, 42), 5, CHAMPAGNE_GOLD, MAT_METAL, 0.03, -0.025);
    emissive.setTag(40, cy - 28, cx, cy, cz, ANIM_ORBIT, 0.1, 0.88);
    emissive.smoothTorus(cx, cy - 0.85, cz, ringR, 0.42, seg(64, 42), 5, CHAMPAGNE_GLOW, MAT_METAL, 0.03, -0.025);
  }

  // =========================================================================
  // SLOT 41: celestial_astrolabe — Delicate Interlocking Astronomical Armillary
  // Separated cleanly in left-window vista at `(-112, 58, -555)`!
  // =========================================================================
  {
    const cx = -112;
    const cy = 58;
    const cz = -555;
    opaque.setTag(41, cy - 20, cx, cy, cz, ANIM_ORBIT, 0.35);

    const rings: ReadonlyArray<readonly [number, number, number, number, Rgb, number]> = [
      [26.5, 0.48, 0.38, 0.16, CHAMPAGNE_GOLD, MAT_METAL],
      [22.2, 0.38, 1.18, -0.32, PEARL_BRIGHT, MAT_SHELL],
      [18.0, 0.34, -0.78, 0.56, CHAMPAGNE_TITANIUM, MAT_METAL],
      [13.8, 0.28, 0.65, 1.05, PEARL_ALABASTER, MAT_SHELL],
      [9.8, 0.24, -0.35, -0.88, CHAMPAGNE_GOLD, MAT_METAL],
    ];
    for (const [r, tubeR, tx, tz, col, mk] of rings) {
      opaque.smoothTorus(cx, cy, cz, r, tubeR, seg(48, 30), 6, col, mk, tx, tz);
    }

    // Ultra-fine cardinal vernier needles + 2 smooth celadon & champagne planets
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      opaque.smoothTube(
        [
          [cx + Math.cos(a) * 11.0, cy, cz + Math.sin(a) * 11.0],
          [cx + Math.cos(a) * 31.5, cy, cz + Math.sin(a) * 31.5],
        ],
        6,
        CHAMPAGNE_GOLD,
        MAT_METAL,
        (t) => [0.28 * (1 - 0.82 * t) + 0.03, 0.28 * (1 - 0.82 * t) + 0.03],
      );
    }
    opaque.smoothDome(cx + 15.8, cy + 4.2, cz + 5.5, 1.55, 1.55, 1.55, 14, 8, CURTAIN_JADE, MAT_CURTAIN, 0, Math.PI);
    opaque.smoothDome(cx - 18.2, cy - 3.2, cz - 7.8, 1.95, 1.95, 1.95, 14, 8, CHAMPAGNE_GOLD, MAT_METAL, 0, Math.PI);

    // Radiant star-heart at center of armillary
    opaque.smoothDome(cx, cy, cz, 3.8, 3.8, 3.8, 18, 10, CHAMPAGNE_GOLD, MAT_METAL, 0, Math.PI);
    emissive.setTag(41, cy - 20, cx, cy, cz, ANIM_ORBIT, 0.35, 0.94);
    emissive.smoothDome(cx, cy, cz, 4.4, 4.4, 4.4, 18, 10, CHAMPAGNE_GLOW, MAT_METAL, 0, Math.PI);
    emissive.smoothTorus(cx, cy, cz, 26.6, 0.18, seg(44, 28), 4, GOLD_GLOW, MAT_METAL, 0.38, 0.16);
  }

  // =========================================================================
  // SLOT 42: orbital_halo_ring — Razor-Graceful Tilted Culture Orbital Ribbon
  // =========================================================================
  {
    const cx = 10;
    const cy = -180;
    const cz = -650;
    const rad = 258;
    const tiltX = 1.32;
    const tiltZ = -0.04;
    const arcStart = Math.PI * 1.06;
    const arcEnd = Math.PI * 1.94;
    opaque.setTag(42, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6);
    opaque.smoothTorus(cx, cy, cz, rad, 1.35, seg(72, 48), 6, PEARL_BRIGHT, MAT_SHELL, tiltX, tiltZ, arcStart, arcEnd, 0.48);
    glass.setTag(42, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6, 0.38);
    glass.smoothTorus(cx, cy, cz, rad * 0.992, 2.2, seg(64, 42), 5, SEA_GLASS, MAT_CURTAIN, tiltX, tiltZ, arcStart, arcEnd, 0.35);
    emissive.setTag(42, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6, 0.88);
    emissive.smoothTorus(cx, cy, cz, rad * 0.996, 0.68, seg(64, 42), 4, CHAMPAGNE_GLOW, MAT_METAL, tiltX, tiltZ, arcStart, arcEnd);
  }

  // =========================================================================
  // SLOT 43: dyson_bloom_petals — Gossamer Translucent Golden-Lotus Solar Petals
  // Separated cleanly in left-window vista at `(-52, 64, -640)`!
  // =========================================================================
  {
    const cx = -52;
    const cy = 64;
    const cz = -640;
    const tiltX = 0.98;
    const cT = Math.cos(tiltX);
    const sT = Math.sin(tiltX);
    const toTilted = (lx: number, ly: number, lz: number): Vec3 => [
      cx + lx,
      cy + ly * cT - lz * sT,
      cz + ly * sT + lz * cT,
    ];

    const petalCount = high ? 12 : 10;
    opaque.setTag(43, cy, cx, cy, cz, ANIM_STATIC, 1.1);
    glass.setTag(43, cy, cx, cy, cz, ANIM_STATIC, 1.1, 0.62);
    emissive.setTag(43, cy, cx, cy, cz, ANIM_STATIC, 1.1, 0.9);

    emissive.smoothDome(cx, cy, cz, 3.8, 3.8, 3.8, 16, 7, SOLAR_CORE, MAT_METAL, 0, Math.PI);
    opaque.smoothTorus(cx, cy, cz, 7.6, 0.32, seg(32, 20), 5, CHAMPAGNE_GOLD, MAT_METAL, tiltX, 0);

    for (let i = 0; i < petalCount; i++) {
      const a = (i / petalCount) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const tangX = -sa;
      const tangZ = ca;

      // Double-curved gossamer lotus solar petal in tilted orbital plane!
      glass.addSmoothGrid(
        5,
        5,
        (u, v) => {
          const s = u * 2 - 1;
          const r = 7.4 + v * 28.0;
          const hw = 4.6 * Math.sin(Math.pow(v, 0.72) * Math.PI);
          const cup = 3.2 * Math.pow(v, 0.85) + 1.4 * s * s * Math.sin(v * Math.PI);
          const lx = ca * r + tangX * s * hw;
          const lz = sa * r + tangZ * s * hw;
          return {
            pos: toTilted(lx, cup, lz),
            color: i % 2 === 0 ? GOLD_LOTUS_GLASS : CHAMPAGNE_GLOW,
            facade: [u, v * 28, MAT_CURTAIN],
            alpha: 0.74 * (1 - 0.35 * v * v),
          };
        },
        false,
      );

      // Ultra-slender champagne-gold midrib filament
      const spine: Vec3[] = [];
      for (let s = 0; s <= 5; s++) {
        const fv = s / 5;
        const r = 7.4 + fv * 28.0;
        spine.push(toTilted(ca * r, 3.2 * Math.pow(fv, 0.85) - 0.15, sa * r));
      }
      opaque.smoothTube(spine, 5, CHAMPAGNE_GOLD, MAT_METAL, (fv) => [0.22 * (1 - 0.7 * fv) + 0.03, 0.22 * (1 - 0.7 * fv) + 0.03]);
    }

    emissive.smoothTorus(cx, cy, cz, 19.5, 0.24, seg(44, 28), 4, GOLD_GLOW, MAT_METAL, tiltX, 0);
    emissive.smoothTorus(cx, cy, cz, 31.5, 0.18, seg(48, 30), 4, CHAMPAGNE_GLOW, MAT_METAL, tiltX, 0);
  }

  // =========================================================================
  // SLOT 44: mini_recursive_island — Floating Holographic Crystal Mini-Island
  // Hovering serenely above the Tholos Rotunda oculus (`u = -36, v = 34, y = +20.5`)!
  // =========================================================================
  {
    const mx = templePos.x;
    const my = 20.5;
    const mz = templePos.z;
    const phase = 1.5;

    opaque.setTag(44, templePos.y + 8, mx, my, mz, ANIM_FLOAT, phase);
    // Two ultra-fine intersecting champagne-gold levitation rings
    opaque.smoothTorus(mx, my + 0.3, mz, 5.8, 0.11, seg(32, 20), 5, CHAMPAGNE_GOLD, MAT_METAL, 0.18, -0.12);
    opaque.smoothTorus(mx, my + 0.3, mz, 5.1, 0.08, seg(28, 18), 5, PEARL_BRIGHT, MAT_SHELL, -0.22, 0.16);
    emissive.setTag(44, templePos.y + 8, mx, my, mz, ANIM_FLOAT, phase, 0.84);
    emissive.smoothTorus(mx, my + 0.3, mz, 5.55, 0.06, seg(28, 18), 4, AQUA_HARMONIC, MAT_METAL, 0.18, -0.12);

    // Smooth sculpted pearl & crystal underside + botanical crown
    opaque.smoothRevolution(mx, mz, seg(24, 16), 6, MAT_SHELL, (v) => ({
      r: 3.9 * Math.pow(v, 0.72) * (1 + 0.08 * Math.sin(v * Math.PI * 3)) + 0.08,
      y: my - 3.4 + v * 3.5,
      color: PEARL_BRIGHT,
    }));
    opaque.smoothDome(mx, my + 0.05, mz, 3.95, 1.65, 3.95, seg(24, 16), 6, EMERALD_TERRACE, MAT_FOLIAGE);

    // Translucent holographic crystal miniature Crown Spires on the mini-island!
    glass.setTag(44, templePos.y + 8, mx, my, mz, ANIM_FLOAT, phase, 0.76);
    const miniSpires: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.0, 0.0, 5.4, 0.72],
      [-1.35, -0.35, 3.8, 0.52],
      [1.35, 0.3, 4.2, 0.55],
    ];
    for (const [dx, dz, sh, sr] of miniSpires) {
      glass.loftHelicalBody({
        cx: mx + dx,
        y0: my + 1.0,
        cz: mz + dz,
        height: sh,
        rBottom: sr,
        rTop: 0.04,
        lobes: 3,
        lobeAmp: 0.18,
        twistRad: 2.0,
        phase0: dx,
        uSegs: 15,
        vSegs: 6,
        colorBot: SEA_GLASS,
        colorTop: JADE_GLASS,
        matKind: MAT_CURTAIN,
        capTop: false,
      });
    }
    addCrownNeedleAndHalos(44, templePos.y + 8, mx, my + 6.2, mz, 1.8, 0.08, 0.48, phase, ANIM_FLOAT);
  }

  // =========================================================================
  // SLOT 45: interstellar_archway — Sleek Euler-Spiral / Möbius Sea-Portal Ring
  // Rising gracefully from the western sea (`x = -152, z = -255`)!
  // =========================================================================
  {
    const sx = -152;
    const sy = SEA_LEVEL_Y + 14.5;
    const sz = -255;
    const rad = 14.8;
    const gateRotY = 0.24;
    const cosY = Math.cos(gateRotY);
    const sinY = Math.sin(gateRotY);

    opaque.setTag(45, SEA_LEVEL_Y - 6, sx, sy, sz);

    // Sweeping curved white-alabaster sea-causeway & twin hydrodynamic plinth wings
    opaque.sweptSkyRibbon({
      spineFn: (t) => {
        const s = (t * 2 - 1) * 16.5;
        const curveZ = (1 - (t * 2 - 1) ** 2) * 2.2;
        return [
          sx + s * cosY + curveZ * sinY,
          SEA_LEVEL_Y + 1.15 - (t * 2 - 1) ** 2 * 0.65,
          sz - s * sinY + curveZ * cosY,
        ];
      },
      widthFn: (t) => 6.4 * (1 - 0.35 * (t * 2 - 1) ** 2),
      thickness: 3.8,
      uSegs: seg(18, 12),
      vSegs: seg(18, 12),
      topColor: PEARL_BRIGHT,
      soffitColor: TRAVERTINE_BASE,
      topMatKind: MAT_SHELL,
    });

    // Continuous Möbius-Twisted Pearl & Champagne-Bronze Bevelled Sea-Portal Ring!
    const ringSegs = seg(30, 20);
    opaque.addSmoothGrid(
      6,
      ringSegs,
      (u, v) => {
        const a = v * Math.PI * 2;
        const mobiusTwist = a * 1.5; // Elegant 3-half-turn Möbius architectural bevel!
        const profileA = -u * Math.PI * 2;
        // Elongated bevelled lens cross-section rotating smoothly along the ring!
        const localR = 1.65 * Math.cos(profileA);
        const localZ = 0.62 * Math.sin(profileA);
        const ct = Math.cos(mobiusTwist);
        const st = Math.sin(mobiusTwist);
        const dr = localR * ct - localZ * st;
        const dz = localR * st + localZ * ct;

        const r = rad + dr;
        const lx = Math.cos(a) * r;
        const ly = Math.sin(a) * r;
        const isGoldEdge = Math.abs(Math.cos(profileA)) > 0.86;
        return {
          pos: [sx + lx * cosY + dz * sinY, sy + ly, sz - lx * sinY + dz * cosY],
          color: isGoldEdge ? CHAMPAGNE_GOLD : PEARL_BRIGHT,
          facade: [u * 2, v * 42, isGoldEdge ? MAT_METAL : MAT_SHELL],
        };
      },
      true,
    );

    // Fine champagne-gold inner harmonic ring + subtle aquamarine resonance nodes
    const innerPts: Vec3[] = [];
    for (let i = 0; i <= ringSegs; i++) {
      const a = (i / ringSegs) * Math.PI * 2;
      const lx = Math.cos(a) * (rad - 1.48);
      const ly = Math.sin(a) * (rad - 1.48);
      innerPts.push([sx + lx * cosY, sy + ly, sz - lx * sinY]);
    }
    opaque.smoothTube(innerPts, 8, CHAMPAGNE_GOLD, MAT_METAL, () => [0.24, 0.24], true);

    emissive.setTag(45, SEA_LEVEL_Y, sx, sy, sz, ANIM_STATIC, 0.7, 0.9);
    for (let c = 0; c < 5; c++) {
      const a = (c / 5) * Math.PI * 2 + Math.PI * 0.5;
      const lx = Math.cos(a) * (rad + 1.45);
      const ly = Math.sin(a) * (rad + 1.45);
      emissive.smoothDome(
        sx + lx * cosY,
        sy + ly,
        sz - lx * sinY,
        0.48,
        0.48,
        0.55,
        10,
        5,
        c % 2 === 0 ? AQUA_HARMONIC : CHAMPAGNE_GLOW,
        MAT_METAL,
        0,
        Math.PI,
      );
    }

    // Shimmering translucent aquamarine-gold event horizon veil!
    glass.setTag(45, SEA_LEVEL_Y, sx, sy, sz, ANIM_STATIC, 0.4, 0.58);
    glass.verticalDisc(sx, sy, sz, rad - 1.55, seg(36, 24), WATER_CASCADE, MAT_WATER_FLOW, gateRotY, 0.92, 0.48);
    emissive.setTag(45, SEA_LEVEL_Y, sx, sy, sz, ANIM_STATIC, 0.9, 0.62);
    emissive.verticalDisc(sx, sy, sz + 0.12, rad * 0.58, seg(28, 18), AQUA_HARMONIC, MAT_WATER_FLOW, gateRotY, 0.85, 0.12);
    emissive.verticalDisc(sx, sy, sz - 0.12, rad * 0.3, seg(20, 14), CHAMPAGNE_GLOW, MAT_WATER_FLOW, gateRotY, 0.92, 0.08);
  }

  // =========================================================================
  // SLOT 46: eternal_golden_horizon — Warm Champagne Crown Filaments & Halo Rings
  // (Gossamer horizontal halo rings & golden rib filaments — ZERO white balls!)
  // =========================================================================
  {
    for (let i = 0; i < spireAnchors.length; i++) {
      const sp = spireAnchors[i]!;
      const h = sp.topY - sp.baseY;
      emissive.setTag(46, sp.baseY, sp.x, sp.baseY + h * 0.5, sp.z, ANIM_STATIC, i * 0.9, 0.68);
      for (let r = 0; r < 3; r++) {
        const aBase = (r / 3) * Math.PI * 2;
        const pts: Vec3[] = [];
        for (let s = 0; s <= 7; s++) {
          const t = s / 7;
          const twist = sp.phase0 + t * sp.twistRad;
          const rr = (sp.radius + (1.0 - sp.radius) * Math.pow(t, 0.88)) * 1.09;
          const ang = -aBase + twist;
          pts.push([sp.x + Math.cos(ang) * rr, sp.baseY + 3.0 + t * (h - 3.5), sp.z + Math.sin(ang) * rr]);
        }
        emissive.smoothTube(pts, 5, AMBER_2700K, MAT_METAL, (t) => [0.09 * (1 - 0.5 * t), 0.09 * (1 - 0.5 * t)]);
      }
      const crownRingY = sp.topY + 2.8 + (i === 0 ? 1.0 : 0);
      emissive.smoothTorus(sp.x, crownRingY, sp.z, 1.45, 0.055, seg(24, 16), 5, CHAMPAGNE_GLOW, MAT_METAL);
      emissive.smoothTorus(sp.x, crownRingY + 2.4, sp.z, 0.88, 0.042, seg(20, 14), 5, GOLD_GLOW, MAT_METAL, 0.14, -0.1);
    }

    for (const groupAnchors of [ecoAnchors, midriseAnchors]) {
      for (let i = 0; i < groupAnchors.length; i++) {
        const a = groupAnchors[i]!;
        emissive.setTag(46, a.baseY, a.x, a.topY, a.z, ANIM_STATIC, i * 0.55, 0.62);
        emissive.smoothTorus(a.x, a.topY + 0.65, a.z, a.radius * 0.42, 0.048, seg(22, 16), 5, CHAMPAGNE_GLOW, MAT_METAL);
      }
    }

    // Subtle golden horizon halos on Nautilus Atoll, Tholos Rotunda & Parabolic Wave-Arch
    emissive.setTag(46, SEA_LEVEL_Y, zigX, zigTopY + 5.5, zigZ, ANIM_STATIC, 0.4, 0.74);
    emissive.smoothTorus(zigX, zigTopY + 4.8, zigZ, 2.8, 0.065, seg(24, 16), 5, GOLD_GLOW, MAT_METAL);
    emissive.setTag(46, templePos.y, templePos.x, templePos.y + 13.0, templePos.z, ANIM_STATIC, 1.0, 0.72);
    emissive.smoothTorus(templePos.x, templePos.y + 13.2, templePos.z, 3.0, 0.065, seg(24, 16), 5, CHAMPAGNE_GLOW, MAT_METAL);
    emissive.setTag(46, SEA_LEVEL_Y, seaGateCenter[0], SEA_LEVEL_Y + 25.5, seaGateCenter[1], ANIM_STATIC, 1.6, 0.72);
    emissive.smoothTorus(seaGateCenter[0], SEA_LEVEL_Y + 25.8, seaGateCenter[1], 1.85, 0.06, seg(20, 14), 5, GOLD_GLOW, MAT_METAL);
  }

  // =========================================================================
  // SLOT 47: sandwich_monument — Subtle Witty Brushed-Gold Waterfront Plinth
  // Tastefully proportioned (~3.0u) to reward zooming in with 360° City Orbit!
  // =========================================================================
  {
    const [sx, sz] = townToWorld(35, -34);
    const baseY = SEA_LEVEL_Y + 1.1;
    const rot = 0.32;
    opaque.setTag(47, SEA_LEVEL_Y - 4, sx, baseY + 2.8, sz);

    // Refined circular fluted pearl-alabaster & champagne-bronze museum pedestal
    opaque.smoothRevolution(sx, sz, seg(26, 16), 6, MAT_SHELL, (v) => ({
      r: 2.45 * (1 - 0.28 * v) + 0.12 * Math.pow(1 - v, 2),
      y: SEA_LEVEL_Y - 3.5 + v * 6.2,
      color: mixRgb(TRAVERTINE_BASE, PEARL_BRIGHT, v),
    }));
    opaque.smoothTorus(sx, baseY + 1.65, sz, 1.82, 0.12, seg(24, 16), 6, CHAMPAGNE_GOLD, MAT_METAL);

    // Sculpted museum-grade brushed-gold & bronze layered artisan sandwich (`w ~ 2.4u`)
    const swY = baseY + 1.82;
    opaque.prism(sx, swY + 0.2, sz, 2.35, 0.34, 2.05, TOASTED_BRIOCHE, MAT_METAL, 1.02, 1.02, rot);
    opaque.smoothTorus(sx, swY + 0.44, sz, 0.96, 0.18, seg(20, 12), 5, OLIVE_CANOPY, MAT_FOLIAGE, 0, 0, 0, Math.PI * 2, 0.55);
    opaque.smoothDome(sx - 0.35, swY + 0.58, sz + 0.2, 0.65, 0.14, 0.65, 14, 4, RUBY_TOMATO, MAT_SHELL, 0, Math.PI);
    opaque.smoothDome(sx + 0.35, swY + 0.58, sz - 0.2, 0.65, 0.14, 0.65, 14, 4, RUBY_TOMATO, MAT_SHELL, 0, Math.PI);
    opaque.prism(sx, swY + 0.74, sz, 2.42, 0.14, 2.1, CHAMPAGNE_GOLD, MAT_METAL, 1, 1, rot - 0.14);
    opaque.prism(sx, swY + 1.02, sz, 2.32, 0.36, 2.02, CHAMPAGNE_GOLD, MAT_METAL, 0.96, 0.96, rot);

    // Slender golden skewer needle + smooth emerald olive finial
    opaque.smoothRevolution(sx, sz, 10, 4, MAT_METAL, (v) => ({
      r: 0.065 * (1 - 0.4 * v),
      y: swY + 1.15 + v * 1.85,
      color: CHAMPAGNE_GOLD,
    }));
    opaque.smoothDome(sx, swY + 2.35, sz, 0.38, 0.48, 0.38, 14, 7, OLIVE_CANOPY, MAT_FOLIAGE, 0, Math.PI);

    emissive.setTag(47, baseY, sx, swY + 1.2, sz, ANIM_STATIC, 0.3, 0.78);
    emissive.smoothTorus(sx, swY + 1.15, sz, 2.05, 0.07, seg(24, 16), 4, CHAMPAGNE_GLOW, MAT_METAL, 0.12, -0.08);
  }

  // =========================================================================
  // Compile 3 Batched GPU Meshes (3 draw calls total!)
  // =========================================================================
  const uBuildValues = new Float32Array(SINGULARITY_SLOT_COUNT);
  const sharedUniforms: Record<string, THREE.IUniform> = {
    ...lightUniforms,
    uBuild: { value: uBuildValues },
  };

  const opaqueGeo = opaque.build();
  const glassGeo = glass.build();
  const emissiveGeo = emissive.build();

  const opaqueMat = new THREE.ShaderMaterial({
    vertexShader: ARCH_VERT_COMMON,
    fragmentShader: OPAQUE_FRAG,
    uniforms: sharedUniforms,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const glassMat = new THREE.ShaderMaterial({
    vertexShader: ARCH_VERT_COMMON,
    fragmentShader: GLASS_FRAG,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const emissiveMat = new THREE.ShaderMaterial({
    vertexShader: ARCH_VERT_COMMON,
    fragmentShader: EMISSIVE_FRAG,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const opaqueMesh = new THREE.Mesh(opaqueGeo, opaqueMat);
  opaqueMesh.frustumCulled = false;
  opaqueMesh.renderOrder = 1;

  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.frustumCulled = false;
  glassMesh.renderOrder = 2;

  const emissiveMesh = new THREE.Mesh(emissiveGeo, emissiveMat);
  emissiveMesh.frustumCulled = false;
  emissiveMesh.renderOrder = 3;

  const group = new THREE.Group();
  group.name = "SingularityArchitecture";
  group.add(opaqueMesh, glassMesh, emissiveMesh);

  const stats: SingularityArchitectureStats = {
    vertices: opaque.vertexCount + glass.vertexCount + emissive.vertexCount,
    triangles: opaque.triangleCount + glass.triangleCount + emissive.triangleCount,
    drawCalls: 3,
  };

  const update = (
    _elapsedSec: number,
    buildWeights: readonly number[],
    _nightFactor: number,
  ): void => {
    let anyVisible = false;
    const aeroRetire = Math.max(0, 1 - Math.min(1, (buildWeights[28] ?? 0) * 1.25));
    for (let i = 0; i < SINGULARITY_SLOT_COUNT; i++) {
      let w = buildWeights[i] ?? 0;
      if (i === 13) {
        w *= aeroRetire;
      }
      const clamped = w > 0.001 ? (w > 1 ? 1 : w) : 0;
      uBuildValues[i] = clamped;
      if (clamped > 0.001) anyVisible = true;
    }
    group.visible = anyVisible;
  };

  const dispose = (): void => {
    opaqueGeo.dispose();
    glassGeo.dispose();
    emissiveGeo.dispose();
    opaqueMat.dispose();
    glassMat.dispose();
    emissiveMat.dispose();
  };

  return { group, stats, update, dispose };
}
