// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  renderSceneToCanvas,
} from "@vaportown/mockups/canvas-renderer";
import { preloadMacArtwork } from "@vaportown/mockups/macos-artwork";
import { buildMacBookPro } from "@vaportown/mockups/macbook-geometry";
import { buildGlassWithCaustics } from "@vaportown/mockups/glass-caustics";
import { getScenarioById } from "@vaportown/mockups/scenarios";
import { getThemeById } from "@vaportown/mockups/themes";
import { MOOD_BY_ID } from "@vaportown/mockups/seascape-sim";
import { createVolumetricClouds } from "@vaportown/mockups/volumetric-clouds";
import {
  DEFAULT_LEONIDA_PARAMS,
  CLOUD_FORMATION_PROFILES,
  evaluateSolarState,
  generateBathymetryTextureData,
  toFftEngineParams,
  type LeonidaOceanParams,
} from "@vaportown/mockups/leonida-ocean";
import { trackEvent } from "../lib/analytics";
import {
  getSeascapeWaveSignal,
  publishSeascapeSceneFrame,
} from "../lib/seascape-wave-bus";
import { OceanFftGpuEngine } from "./lab/ocean-fft-gpu";
import { OceanPdeGpuEngine } from "./lab/ocean-pde-gpu";
import { SkyAtmosphereGpuEngine } from "./lab/sky-atmosphere-gpu";
import { VolumetricCloudsGpuEngine } from "./lab/volumetric-clouds-gpu";
import { LeonidaPostPipeline } from "./lab/leonida-postprocess";
import {
  LEONIDA_OCEAN_FRAG,
  LEONIDA_OCEAN_VERT,
  LEONIDA_SKY_FRAG,
  LEONIDA_SKY_VERT,
  STAR_SPHERE_FRAG,
  STAR_SPHERE_VERT,
  buildAllSkyStarGeometry,
  buildRadialOceanGeometry,
} from "./lab/LeonidaOceanStage";
import { type SeasideSeaStateOverride } from "./lab/live-location-ocean";
import {
  WebGpuMetalOceanEngine,
  type MetalMeshUploadSpec,
} from "./lab/webgpu-metal-ocean";

const FLEET_SCENARIO = getScenarioById("multi-agent-fleet");
const MAC_THEME = getThemeById("tokyo-night");
const SEASIDE_GLASS_POS: readonly [number, number, number] = [-2.22, 1.56, 0.52];
const SEASIDE_GLASS_SCALE = 1.18;

declare global {
  interface Window {
    __VAPOR_SEASIDE_TELEMETRY__?: {
      readonly fps: number;
      readonly backend?: "webgpu-metal" | "webgl2";
      readonly gpuUs?: number | null;
      readonly occupiedCloudBricks?: number;
      readonly moodId: SeasideMoodId;
      readonly moodLabel: string;
      readonly cloudPreset: SeasideCloudPreset;
      readonly seaLabel: string;
      readonly cloudFormation: string;
      readonly scenarioPhase: string;
    };
    __VAPOR_SEASIDE_SET__?: (
      mood: SeasideMoodId,
      cloud?: SeasideCloudPreset,
      sea?: SeasideSeaStateOverride,
    ) => void;
  }
}

interface SeasideWoodTextures {
  readonly colorCanvas: HTMLCanvasElement;
  readonly bumpCanvas: HTMLCanvasElement;
  readonly colorTex: THREE.CanvasTexture;
  readonly bumpTex: THREE.CanvasTexture;
  dispose(): void;
}

/**
 * Synthesizes a photorealistic 1024×512 oiled walnut & coastal teak multi-plank
 * albedo + bump height texture pair (organic cathedral growth rings, open wood
 * pores, distinct plank tones, and micro-chamfered plank seams).
 */
function buildSeasideWoodTextures(): SeasideWoodTextures {
  const W = 1024;
  const H = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = W;
  colorCanvas.height = H;
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = W;
  bumpCanvas.height = H;

  const cCtx = colorCanvas.getContext("2d");
  const bCtx = bumpCanvas.getContext("2d");

  if (cCtx && bCtx) {
    const cImg = cCtx.createImageData(W, H);
    const bImg = bCtx.createImageData(W, H);
    const cd = cImg.data;
    const bd = bImg.data;

    // Fast deterministic 2D value noise for organic cathedral wood rings & pores
    const hash = (ix: number, iy: number): number => {
      const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
      return n - Math.floor(n);
    };
    const vnoise = (x: number, y: number): number => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash(ix, iy);
      const b = hash(ix + 1, iy);
      const c = hash(ix, iy + 1);
      const d = hash(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    const fbm = (x: number, y: number): number =>
      vnoise(x, y) * 0.58 +
      vnoise(x * 2.03 + 13.7, y * 2.03 + 7.1) * 0.28 +
      vnoise(x * 4.11 + 29.3, y * 4.11 + 19.4) * 0.14;

    // 4 wide book-matched coastal walnut/teak planks running along X
    const plankCount = 4;
    const plankH = H / plankCount;
    const plankTones: readonly (readonly [number, number, number])[] = [
      [1.04, 1.01, 0.96],
      [0.92, 0.90, 0.88],
      [1.00, 0.96, 0.91],
      [0.88, 0.85, 0.82],
    ];
    const plankSeeds = [0.0, 31.7, 74.2, 118.9];

    for (let y = 0; y < H; y += 1) {
      const plankIdx = Math.min(plankCount - 1, Math.floor(y / plankH));
      const localY = (y - plankIdx * plankH) / plankH;
      const seed = plankSeeds[plankIdx] ?? 0;
      const tone = plankTones[plankIdx] ?? [1, 1, 1];

      // Micro-chamfered plank join groove (crisp shadow line + bevel slope)
      const edgeDist = Math.min(localY, 1 - localY) * plankH;
      const seamDepth = edgeDist < 3.2 ? Math.max(0, 1 - edgeDist / 3.2) : 0;
      const seamDarken = 1 - seamDepth * 0.72;

      for (let x = 0; x < W; x += 1) {
        const u = x / W;
        const v = localY;

        // Low-frequency warp along plank length creates authentic cathedral arches
        const warp = fbm(u * 3.4 + seed, v * 2.6 + seed * 0.3) * 2.4;
        const microWarp = vnoise(u * 14.0 + seed, v * 8.0) * 0.35;

        // Cathedral growth rings (stretched strongly along X, arching gently in Y)
        const archCenterY = 0.5 + (hash(plankIdx, 7) - 0.5) * 0.45;
        const archCenterX = 0.35 + hash(plankIdx, 19) * 0.3;
        const dx = (u - archCenterX) * 2.1;
        const dy = (v - archCenterY) * 6.5;
        const ringCoord = Math.hypot(dx * 0.65, dy) * 3.6 + warp + microWarp;
        const ringFrac = ringCoord - Math.floor(ringCoord);
        // Sharp dark latewood band transitioning into warm earlywood
        const latewood = Math.pow(Math.sin(ringFrac * Math.PI), 0.55);
        const fineRing = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI * 6.0 + microWarp * 4.0);

        // Ultra-fine open wood grain vessels/pores stretched horizontally
        const fiber = vnoise(u * 36.0 + seed * 2.1, v * 165.0 + warp * 2.2);
        const poreRaw = vnoise(u * 68.0 + seed, v * 260.0 + warp * 3.0);
        const pore = poreRaw > 0.80 ? (poreRaw - 0.80) * 5.0 : 0;

        // Subtle warm coastal walnut/teak color blend (earlywood honey vs latewood espresso)
        const grainMix = latewood * 0.76 + fineRing * 0.14 + fiber * 0.10;
        const earlyR = 114;
        const earlyG = 78;
        const earlyB = 51;
        const lateR = 56;
        const lateG = 35;
        const lateB = 22;

        const poreShade = 1 - pore * 0.45;
        const r = (lateR + (earlyR - lateR) * grainMix) * tone[0] * poreShade * seamDarken;
        const g = (lateG + (earlyG - lateG) * grainMix) * tone[1] * poreShade * seamDarken;
        const b = (lateB + (earlyB - lateB) * grainMix) * tone[2] * poreShade * seamDarken;

        const idx = (y * W + x) * 4;
        cd[idx + 0] = Math.max(0, Math.min(255, Math.round(r)));
        cd[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        cd[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        cd[idx + 3] = 255;

        // Bump height: smooth earlywood ridges, slightly recessed pores & crisp plank bevel
        const height01 = Math.max(
          0,
          Math.min(1, 0.58 + (grainMix - 0.5) * 0.24 - pore * 0.34 - seamDepth * 0.55),
        );
        const bh = Math.round(height01 * 255);
        bd[idx + 0] = bh;
        bd[idx + 1] = bh;
        bd[idx + 2] = bh;
        bd[idx + 3] = 255;
      }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
  }

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.repeat.set(2, 1);
  colorTex.anisotropy = 8;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.colorSpace = THREE.NoColorSpace;
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(2, 1);
  bumpTex.anisotropy = 8;
  bumpTex.needsUpdate = true;

  return {
    colorCanvas,
    bumpCanvas,
    colorTex,
    bumpTex,
    dispose() {
      colorTex.dispose();
      bumpTex.dispose();
    },
  };
}

/**
 * Creates a clean wide beveled solid-wood coastal tabletop slab (no protruding rails)
 * with planar top UVs so plank grain runs naturally from left to right.
 */
function createBeveledTableGeometry(width: number, height: number, depth: number): THREE.BufferGeometry {
  const r = 0.032;
  const hw = width * 0.5;
  const hh = height * 0.5;
  const hd = depth * 0.5;

  // Profile in the Y-Z plane (extruded cleanly along X from -hw to +hw)
  const profile = new THREE.Shape();
  profile.moveTo(-hd + r, -hh);
  profile.lineTo(hd - r, -hh);
  profile.quadraticCurveTo(hd, -hh, hd, -hh + r);
  profile.lineTo(hd, hh - r);
  profile.quadraticCurveTo(hd, hh, hd - r, hh);
  profile.lineTo(-hd + r, hh);
  profile.quadraticCurveTo(-hd, hh, -hd, hh - r);
  profile.lineTo(-hd, -hh + r);
  profile.quadraticCurveTo(-hd, -hh, -hd + r, -hh);

  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 6,
  });
  // Rotate so extrusion axis (Z) runs along X, centered at origin
  geo.rotateY(Math.PI / 2);
  geo.translate(-hw, 0, 0);
  geo.computeVertexNormals();

  // Assign crisp planar wood UVs: U along width (X), V along depth (Z)
  const pos = geo.getAttribute("position");
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv[i * 2 + 0] = (x + hw) / width;
    uv[i * 2 + 1] = (z + hd) / depth;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

function hexToLinearVec3(hex: string, out: THREE.Vector3): THREE.Vector3 {
  const c = new THREE.Color(hex);
  return out.set(c.r, c.g, c.b);
}

interface ExtractedMetalScene {
  readonly meshes: MetalMeshUploadSpec[];
  readonly keyboardCanvases: {
    readonly albedoCanvas?: HTMLCanvasElement | undefined;
    readonly bumpCanvas?: HTMLCanvasElement | undefined;
    readonly emissiveCanvas?: HTMLCanvasElement | undefined;
  } | null;
}

/**
 * Bakes all opaque CAD MacBook Air & coastal walnut table meshes into world-space
 * interleaved vertex/index specs — preserving authentic 2K keyboard color/bump/emissive
 * canvases and 2K oiled wood grain canvases for zero-WebGL native Apple Metal rendering.
 */
function extractMetalMeshesFromGroup(
  root: THREE.Object3D,
  screenMat: THREE.Material,
  tableMat: THREE.Material,
): ExtractedMetalScene {
  root.updateMatrixWorld(true);
  const out: MetalMeshUploadSpec[] = [];
  let keyboardCanvases: ExtractedMetalScene["keyboardCanvases"] = null;
  const tmpV = new THREE.Vector3();
  const tmpN = new THREE.Vector3();
  const normMat = new THREE.Matrix3();
  const instMat = new THREE.Matrix4();
  const combinedMat = new THREE.Matrix4();

  const getCanvasFromTex = (tex: THREE.Texture | null | undefined): HTMLCanvasElement | undefined => {
    const img = tex?.image;
    return typeof HTMLCanvasElement !== "undefined" && img instanceof HTMLCanvasElement
      ? img
      : undefined;
  };

  const bakeMatrix = (
    geo: THREE.BufferGeometry,
    worldMat: THREE.Matrix4,
    mat: THREE.Material,
  ) => {
    const posAttr = geo.getAttribute("position");
    if (!posAttr || posAttr.count === 0) return;

    const nrmAttr = geo.getAttribute("normal");
    const uvAttr = geo.getAttribute("uv");
    const idxAttr = geo.getIndex();
    const count = posAttr.count;

    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);

    normMat.getNormalMatrix(worldMat);
    for (let i = 0; i < count; i += 1) {
      tmpV.fromBufferAttribute(posAttr, i).applyMatrix4(worldMat);
      positions[i * 3 + 0] = tmpV.x;
      positions[i * 3 + 1] = tmpV.y;
      positions[i * 3 + 2] = tmpV.z;

      if (nrmAttr) {
        tmpN.fromBufferAttribute(nrmAttr, i).applyMatrix3(normMat).normalize();
        normals[i * 3 + 0] = tmpN.x;
        normals[i * 3 + 1] = tmpN.y;
        normals[i * 3 + 2] = tmpN.z;
      } else {
        normals[i * 3 + 1] = 1;
      }

      if (uvAttr) {
        uvs[i * 2 + 0] = uvAttr.getX(i);
        uvs[i * 2 + 1] = uvAttr.getY(i);
      }
    }

    const indices = idxAttr
      ? Uint32Array.from(idxAttr.array as ArrayLike<number>)
      : Uint32Array.from({ length: count }, (_, i) => i);

    const std = mat as THREE.MeshStandardMaterial;
    const color = std.color ?? new THREE.Color(0x282c34);
    const isScreen = mat === screenMat;
    const isWood = mat === tableMat;
    const albedoCanvas = !isScreen ? getCanvasFromTex(std.map) : undefined;
    const bumpCanvas = !isScreen ? getCanvasFromTex(std.bumpMap) : undefined;
    const emissiveCanvas = !isScreen ? getCanvasFromTex(std.emissiveMap) : undefined;
    const isKeyboard = !isScreen && !isWood && Boolean(albedoCanvas) && Boolean(emissiveCanvas);

    if (isKeyboard) {
      keyboardCanvases = { albedoCanvas, bumpCanvas, emissiveCanvas };
    }

    const baseColor: readonly [number, number, number] =
      albedoCanvas ? [1, 1, 1] : [color.r, color.g, color.b];
    const uvRepeat: readonly [number, number] = isWood
      ? [2.2, 1.0]
      : std.map?.repeat
        ? [std.map.repeat.x, std.map.repeat.y]
        : [1, 1];

    out.push({
      positions,
      normals,
      uvs,
      indices,
      material: {
        baseColor,
        metalness: isWood ? 0.03 : typeof std.metalness === "number" ? std.metalness : 0.1,
        roughness: isWood ? 0.72 : typeof std.roughness === "number" ? std.roughness : 0.5,
        emissive: [0, 0, 0],
        isScreen,
        isBacklitKey: isKeyboard,
        isWood,
        albedoCanvas,
        bumpCanvas,
        emissiveCanvas,
        bumpScale: isKeyboard ? 2.4 : isWood ? 1.85 : 1.0,
        uvRepeat,
        tag: isKeyboard ? "keyboard" : isWood ? "wood" : undefined,
      },
    });
  };

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat || mat.transparent || mat instanceof THREE.ShaderMaterial) return;

    if (obj instanceof THREE.InstancedMesh) {
      for (let idx = 0; idx < obj.count; idx += 1) {
        obj.getMatrixAt(idx, instMat);
        combinedMat.multiplyMatrices(obj.matrixWorld, instMat);
        bakeMatrix(obj.geometry, combinedMat, mat);
      }
      return;
    }

    bakeMatrix(obj.geometry, obj.matrixWorld, mat);
  });

  return { meshes: out, keyboardCanvases };
}

type SeasideMoodId = "dawn" | "day" | "gold" | "sunset" | "night";
type SeasideCloudPreset = "cumulus" | "stratocumulus";

interface CuratedMoodSpec {
  readonly id: SeasideMoodId;
  readonly label: string;
  readonly phaseLabel: string;
  readonly timeOfDayHours: number;
  readonly sunAzDeg: number;
  readonly sunElDeg: number;
  readonly moonAzDeg: number;
  readonly moonElDeg: number;
  readonly nightFactor: number;
  readonly twilightFactor: number;
  readonly exposureGain: number;
  readonly silverLining: number;
  readonly fogDensity: number;
}

const DEFAULT_SEASIDE_MOOD_ID: SeasideMoodId = "gold";

const SEASIDE_MOODS: readonly CuratedMoodSpec[] = [
  {
    id: "dawn",
    label: "Dawn",
    phaseLabel: "Pastel Dawn",
    timeOfDayHours: 6.2,
    sunAzDeg: -16,
    sunElDeg: 6.5,
    moonAzDeg: 35,
    moonElDeg: -18,
    nightFactor: 0.0,
    twilightFactor: 0.62,
    exposureGain: 0.92,
    silverLining: 1.35,
    fogDensity: 0.00022,
  },
  {
    id: "day",
    label: "Day",
    phaseLabel: "Silver Day",
    timeOfDayHours: 11.4,
    sunAzDeg: -14,
    sunElDeg: 13.5,
    moonAzDeg: 40,
    moonElDeg: -30,
    nightFactor: 0.0,
    twilightFactor: 0.04,
    exposureGain: 0.44,
    silverLining: 1.45,
    fogDensity: 0.00014,
  },
  {
    id: "gold",
    label: "Gold",
    phaseLabel: "Golden Hour",
    timeOfDayHours: 18.4,
    sunAzDeg: -15,
    sunElDeg: 9.2,
    moonAzDeg: 36,
    moonElDeg: -22,
    nightFactor: 0.0,
    twilightFactor: 0.52,
    exposureGain: 0.86,
    silverLining: 1.55,
    fogDensity: 0.00019,
  },
  {
    id: "sunset",
    label: "Sunset",
    phaseLabel: "Sunset Ember",
    timeOfDayHours: 19.65,
    sunAzDeg: -16,
    sunElDeg: 8.2,
    moonAzDeg: 30,
    moonElDeg: -10,
    nightFactor: 0.04,
    twilightFactor: 0.92,
    exposureGain: 1.02,
    silverLining: 1.85,
    fogDensity: 0.00022,
  },
  {
    id: "night",
    label: "Night",
    phaseLabel: "Moonlit Night",
    timeOfDayHours: 23.0,
    sunAzDeg: -145,
    sunElDeg: -24,
    moonAzDeg: -15,
    moonElDeg: 11.5,
    nightFactor: 1.0,
    twilightFactor: 0.0,
    exposureGain: 1.28,
    silverLining: 1.35,
    fogDensity: 0.00018,
  },
];

const SEASIDE_CLOUD_OPTIONS: readonly { readonly id: SeasideCloudPreset; readonly label: string }[] = [
  { id: "cumulus", label: "Cumulus" },
  { id: "stratocumulus", label: "Marine Deck" },
];

const SEA_STATE_OPTIONS: readonly { readonly id: SeasideSeaStateOverride; readonly label: string }[] = [
  { id: "glassy", label: "Glassy" },
  { id: "calm", label: "Calm" },
  { id: "breezy", label: "Breezy" },
  { id: "rough", label: "Rough" },
];

function unitDirFromAzEl(azDeg: number, elDeg: number): readonly [number, number, number] {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  const c = Math.cos(el);
  return [Math.sin(az) * c, Math.sin(el), -Math.cos(az) * c];
}

function buildCuratedSeasideScene(
  moodId: SeasideMoodId,
  cloudPreset: SeasideCloudPreset,
  seaState: SeasideSeaStateOverride,
): {
  readonly mood: CuratedMoodSpec;
  readonly cloudLabel: string;
  readonly seaLabel: string;
  readonly params: LeonidaOceanParams;
  readonly sunDir: readonly [number, number, number];
  readonly moonDir: readonly [number, number, number];
} {
  const mood = SEASIDE_MOODS.find((m) => m.id === moodId) ?? SEASIDE_MOODS[2]!;
  const cloudLabel = SEASIDE_CLOUD_OPTIONS.find((c) => c.id === cloudPreset)?.label ?? "Cumulus";
  const seaLabel = SEA_STATE_OPTIONS.find((s) => s.id === seaState)?.label ?? "Breezy";

  const seaProfile =
    seaState === "glassy"
      ? { wind: 3.2, swell: 0.34, turb: 0.2, chop: 0.45, foam: 0.14 }
      : seaState === "breezy"
        ? { wind: 7.8, swell: 0.72, turb: 0.56, chop: 1.05, foam: 0.52 }
        : seaState === "rough"
          ? { wind: 11.2, swell: 1.04, turb: 0.84, chop: 1.4, foam: 0.85 }
          : { wind: 5.4, swell: 0.52, turb: 0.36, chop: 0.78, foam: 0.32 };

  const params: LeonidaOceanParams = {
    ...DEFAULT_LEONIDA_PARAMS,
    timeOfDayHours: mood.timeOfDayHours,
    cloudFormation: cloudPreset === "stratocumulus" ? "stratocumulus" : "trade-cumulus",
    cloudCoverage: cloudPreset === "stratocumulus" ? 0.58 : 0.44,
    cloudDensity: cloudPreset === "stratocumulus" ? 1.15 : 1.28,
    cloudHeightScale: cloudPreset === "stratocumulus" ? 0.92 : 1.16,
    cloudSilverLining: mood.silverLining,
    cloudWindSpeed: 0.85,
    windSpeedMps: seaProfile.wind,
    windAngleDeg: 32,
    swell: seaProfile.swell,
    turbulence: seaProfile.turb,
    choppiness: seaProfile.chop,
    foamIntensity: seaProfile.foam,
    rainAmount: 0,
    fogDensity: mood.fogDensity,
    bioluminescence: mood.nightFactor > 0.5 ? 0.88 : 0.0,
    exposureEv: 0.0,
  };

  return {
    mood,
    cloudLabel,
    seaLabel,
    params,
    sunDir: unitDirFromAzEl(mood.sunAzDeg, mood.sunElDeg),
    moonDir: unitDirFromAzEl(mood.moonAzDeg, mood.moonElDeg),
  };
}

export function LaptopByTheSeaStage() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsGroupRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<SeasideMoodId>(DEFAULT_SEASIDE_MOOD_ID);
  const cloudRef = useRef<SeasideCloudPreset>("cumulus");
  const seaRef = useRef<SeasideSeaStateOverride>("breezy");
  const overrideRevisionRef = useRef(0);
  const [webglFallback, setWebglFallback] = useState(false);
  const [stageReady, setStageReady] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [moodId, setMoodId] = useState<SeasideMoodId>(DEFAULT_SEASIDE_MOOD_ID);
  const [cloudPreset, setCloudPreset] = useState<SeasideCloudPreset>("cumulus");
  const [seaState, setSeaState] = useState<SeasideSeaStateOverride>("breezy");

  const publishWaveSignal = () => {
    const curated = buildCuratedSeasideScene(moodRef.current, cloudRef.current, seaRef.current);
    const p = curated.params;
    const prev = getSeascapeWaveSignal();
    publishSeascapeSceneFrame(
      {
        simTimeSec: prev.simTimeSec,
        windSpeedMps: p.windSpeedMps,
        windDirectionDeg: p.windAngleDeg,
        swell: p.swell,
        turbulence: p.turbulence,
        choppiness: p.choppiness,
        rainAmount: p.rainAmount,
        cloudCoverage: p.cloudCoverage,
        sunElevationDeg: curated.mood.sunElDeg,
        sunAzimuthRad: Math.atan2(curated.sunDir[0], -curated.sunDir[2]),
        nightFactor: curated.mood.nightFactor,
        cameraYawDeg: prev.cameraYawDeg,
        cameraPitchDeg: prev.cameraPitchDeg,
        revision: overrideRevisionRef.current,
      },
      true,
    );
  };

  const handleSetMood = (next: SeasideMoodId) => {
    moodRef.current = next;
    overrideRevisionRef.current += 1;
    setMoodId(next);
    publishWaveSignal();
  };

  const handleSetCloud = (next: SeasideCloudPreset) => {
    cloudRef.current = next;
    overrideRevisionRef.current += 1;
    setCloudPreset(next);
    publishWaveSignal();
  };

  const handleSetSeaState = (next: SeasideSeaStateOverride) => {
    seaRef.current = next;
    overrideRevisionRef.current += 1;
    setSeaState(next);
    publishWaveSignal();
  };

  // Dismiss sky & cloud popover on Escape or outside pointer click
  useEffect(() => {
    if (!controlsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setControlsOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const node = controlsGroupRef.current;
      if (node && e.target instanceof Node && !node.contains(e.target)) {
        setControlsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [controlsOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.__VAPOR_SEASIDE_SET__ = (
      nextMood: SeasideMoodId,
      nextCloud?: SeasideCloudPreset,
      nextSea?: SeasideSeaStateOverride,
    ) => {
      moodRef.current = nextMood;
      setMoodId(nextMood);
      if (nextCloud) {
        cloudRef.current = nextCloud;
        setCloudPreset(nextCloud);
      }
      if (nextSea) {
        seaRef.current = nextSea;
        setSeaState(nextSea);
      }
      overrideRevisionRef.current += 1;
      publishWaveSignal();
    };
    return () => {
      delete window.__VAPOR_SEASIDE_SET__;
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let activeCleanup: (() => void) | null = null;
    const bootStart = performance.now();

    const startWebGl2 = () => {
      if (cancelled) return;
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: false,
          powerPreference: "high-performance",
        });
      } catch {
        // Expected on browsers/WebViews with WebGL disabled; degrade cleanly without
        // polluting uncaught exception telemetry (still tracked via landing_stage_error).
        void trackEvent("landing_stage_error", { stage_type: "laptop-by-sea", reason: "webgl-unavailable" });
        setWebglFallback(true);
        return;
      }

    const initW = Math.max(container.clientWidth || 1280, 64);
    const initH = Math.max(container.clientHeight || 640, 64);
    const glProbe = renderer.getContext();
    const dbgInfo = glProbe.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = dbgInfo ? String(glProbe.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL)) : "";
    const isSoftwareGl = /swiftshader|llvmpipe|software|angle.*basic/i.test(rendererStr);
    const dpr = isSoftwareGl
      ? Math.min(window.devicePixelRatio || 0.5, 0.6)
      : Math.min(window.devicePixelRatio || 1, 1.5);
    const pixelW = Math.round(initW * dpr);
    const pixelH = Math.round(initH * dpr);

    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH, false);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.domElement.setAttribute("aria-label", "3D MacBook Air terminal mockup facing the sea");
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.cursor = "grab";
    renderer.domElement.style.touchAction = "none";

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      void trackEvent("webgl_context_lost", { stage_type: "laptop-by-sea" });
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    let curatedScene = buildCuratedSeasideScene(moodRef.current, cloudRef.current, seaRef.current);
    let syncedOverrideRev = overrideRevisionRef.current;

    const fftEngine = new OceanFftGpuEngine(renderer, toFftEngineParams(curatedScene.params));
    const pdeEngine = new OceanPdeGpuEngine(renderer, 128);
    const atmosEngine = new SkyAtmosphereGpuEngine(renderer);
    const cloudEngine = new VolumetricCloudsGpuEngine(renderer, pixelW, pixelH);
    const cloudLab = createVolumetricClouds(renderer, isSoftwareGl ? "low" : "high", isSoftwareGl);
    const postPipeline = new LeonidaPostPipeline(renderer, pixelW, pixelH);

    const bathResult = generateBathymetryTextureData(curatedScene.params, 128);
    const bathTex = new THREE.DataTexture(
      bathResult.data,
      bathResult.size,
      bathResult.size,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    bathTex.minFilter = THREE.LinearFilter;
    bathTex.magFilter = THREE.LinearFilter;
    bathTex.wrapS = THREE.ClampToEdgeWrapping;
    bathTex.wrapT = THREE.ClampToEdgeWrapping;
    bathTex.needsUpdate = true;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.2, 4200);

    // --- 1. Hillaire 2020 Sky, Real J2000 Star Sphere & Leonida Calm Ocean ---
    const eqToLocalMat = new THREE.Matrix3();
    const localToEqMat = new THREE.Matrix3();

    const sharedFogUniforms = {
      uFogNoise3DTex: { value: cloudEngine.shape3DTex },
      uFogDensity: { value: curatedScene.params.fogDensity },
      uFogHeightM: { value: curatedScene.params.fogHeightM },
      uFogWindVel: { value: new THREE.Vector2(1.0, 0.3) },
    };

    const skyUniforms = {
      ...sharedFogUniforms,
      uSkyViewTex: { value: atmosEngine.skyViewRT.texture },
      uTransmittanceTex: { value: atmosEngine.transmittanceRT.texture },
      uCloudViewTex: { value: cloudEngine.cloudViewRT.texture },
      uViewportSize: { value: new THREE.Vector2(pixelW, pixelH) },
      uLocalToEq: { value: localToEqMat },
      uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
      uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
      uMoonIllum: { value: 0.2 },
      uNightFactor: { value: 0 },
      uTime: { value: 0 },
    };

    const cloudQuadUniforms = {
      uCloudSkyTex: { value: cloudLab?.outputTexture ?? null },
      uExposureLin: { value: 0.86 },
    };
    const skyGeo = cloudLab
      ? new THREE.PlaneGeometry(2, 2)
      : new THREE.SphereGeometry(2400, 40, 24);
    const skyMat = cloudLab
      ? new THREE.ShaderMaterial({
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = vec4(position.xy, 0.9999, 1.0);
            }
          `,
          fragmentShader: `
            uniform sampler2D uCloudSkyTex;
            uniform float uExposureLin;
            varying vec2 vUv;
            void main() {
              vec3 srgb = texture2D(uCloudSkyTex, vUv).rgb;
              // Invert display gamma + undo post-process exposure so Cloud Lab's exact
              // film-mapped clouds & shafts pass cleanly through LeonidaPostPipeline.
              vec3 lin = pow(max(srgb, vec3(0.0)), vec3(2.12));
              vec3 hdr = lin / max(1.0 - lin * 0.82, 0.08);
              gl_FragColor = vec4(hdr / max(uExposureLin, 0.25), 1.0);
            }
          `,
          uniforms: cloudQuadUniforms,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        })
      : new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: LEONIDA_SKY_VERT,
          fragmentShader: LEONIDA_SKY_FRAG,
          uniforms: skyUniforms,
          side: THREE.BackSide,
          depthWrite: false,
        });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.frustumCulled = !cloudLab;
    skyMesh.renderOrder = 0;
    scene.add(skyMesh);

    const cloudLightVec = new THREE.Vector3();
    const cloudMoonVec = new THREE.Vector3();
    const cloudMoonSunVec = new THREE.Vector3(0.68, 0.42, 0.6).normalize();
    const cloudPoleVec = new THREE.Vector3(0, 1, 0);

    const starGeo = buildAllSkyStarGeometry();
    const starUniforms = {
      uEqToLocal: { value: eqToLocalMat },
      uPixelRatio: { value: dpr },
      uCloudViewTex: { value: cloudEngine.cloudViewRT.texture },
      uViewportSize: { value: skyUniforms.uViewportSize.value },
      uNightFactor: { value: 0 },
      uMoonIllum: { value: 0.2 },
      uFogDensity: { value: 0.04 },
      uTime: { value: 0 },
    };
    const starMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: STAR_SPHERE_VERT,
      fragmentShader: STAR_SPHERE_FRAG,
      uniforms: starUniforms,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      depthWrite: false,
      depthTest: false,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    starPoints.frustumCulled = false;
    starPoints.renderOrder = 1;
    scene.add(starPoints);

    const oceanGeo = buildRadialOceanGeometry(120, 160);
    const oceanUniforms = {
      ...sharedFogUniforms,
      uDisp0: { value: null as THREE.Texture | null },
      uDisp1: { value: null as THREE.Texture | null },
      uDisp2: { value: null as THREE.Texture | null },
      uDeriv0: { value: null as THREE.Texture | null },
      uDeriv1: { value: null as THREE.Texture | null },
      uDeriv2: { value: null as THREE.Texture | null },
      uPdeTex: { value: pdeEngine.getTexture() },
      uBathymetryTex: { value: bathTex },
      uSkyEnvTex: { value: cloudEngine.skyEnvRT.texture },
      uSkyViewTex: { value: atmosEngine.skyViewRT.texture },
      uTransmittanceTex: { value: atmosEngine.transmittanceRT.texture },
      uWeatherTex: { value: cloudEngine.weatherTex },
      uCascadeLengths: { value: new THREE.Vector3(236, 41.3, 6.7) },
      uCamXZ: { value: new THREE.Vector2(0, 0) },
      uWindDir: { value: new THREE.Vector2(0.9, 0.4) },
      uWindSpeedMps: { value: 4.2 },
      uPdeOriginXZ: { value: new THREE.Vector2(0, 0) },
      uPdeSpanM: { value: 84 },
      uBathymetryOriginXZ: { value: new THREE.Vector2(0, -32) },
      uBathymetrySpanM: { value: bathResult.spanMeters },
      uDeepShelfM: { value: 26 },
      uCrestBreaking: { value: 0.22 },
      uFftActive: { value: fftEngine.supported ? 1 : 0 },
      uInspectMode: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
      uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
      uMoonIllum: { value: 0.2 },
      uNightFactor: { value: 0 },
      uBiolumMoonContrast: { value: 1.1 },
      uCloudBaseKm: { value: 0.95 },
      uWeatherScale: { value: 0.032 },
      uCloudCoverage: { value: 0.48 },
      uCloudShadows: { value: 0.72 },
      uCloudWindOffset: { value: new THREE.Vector2(0, 0) },
      uSandColor: { value: new THREE.Vector3() },
      uWaterClarity: { value: 1.08 },
      uChlorophyll: { value: 0.24 },
      uCausticIntensity: { value: 1.1 },
      uChromaticCaustics: { value: 0.7 },
      uSssIntensity: { value: 1.2 },
      uBioluminescence: { value: 1.38 },
      uBioShearThreshold: { value: 0.15 },
      uBioColor: { value: new THREE.Vector3() },
      uBioAmbientPlankton: { value: 0.72 },
      uFoamIntensity: { value: 0.20 },
      uSelfReflection: { value: 0.74 },
      uSelfShadow: { value: 0.52 },
      uMicroDetail: { value: 0.78 },
      uTurbulence: { value: 0.54 },
      uRain: { value: 0 },
      uPdeStrength: { value: 0.35 },
      uTime: { value: 0 },
    };

    const oceanMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: LEONIDA_OCEAN_VERT,
      fragmentShader: LEONIDA_OCEAN_FRAG,
      uniforms: oceanUniforms,
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.frustumCulled = false;
    oceanMesh.renderOrder = 2;
    scene.add(oceanMesh);

    // --- 2. Cozy Seaside Wooden Ledge & 3D MacBook Air Facing the Ocean ---
    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = CANVAS_WIDTH;
    screenCanvas.height = CANVAS_HEIGHT;
    const initialScreenScene = FLEET_SCENARIO.evaluate(1800);
    renderSceneToCanvas(screenCanvas, initialScreenScene, MAC_THEME);

    const screenTexture = new THREE.CanvasTexture(screenCanvas);
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenTexture.generateMipmaps = false;
    screenTexture.minFilter = THREE.LinearFilter;
    screenTexture.magFilter = THREE.LinearFilter;
    screenTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    const deskGroup = new THREE.Group();
    const DESK_Y = 1.56;

    const woodTex = buildSeasideWoodTextures();
    const tableGeo = createBeveledTableGeometry(12.2, 0.22, 3.55);
    const tableMat = new THREE.MeshStandardMaterial({
      map: woodTex.colorTex,
      bumpMap: woodTex.bumpTex,
      bumpScale: 0.018,
      roughness: 0.72,
      metalness: 0.03,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.set(0, DESK_Y - 0.11, 0.62);
    deskGroup.add(tableMesh);

    const macbook = buildMacBookPro(screenTexture, "dark");
    macbook.group.position.set(0, DESK_Y, 0.35);
    deskGroup.add(macbook.group);

    // Refractive water tumbler + GPU dispersive caustics resting on bare walnut to the left of the laptop
    const glassInitDir = new THREE.Vector3(0.35, 0.52, -0.78).normalize();
    const glass = buildGlassWithCaustics(glassInitDir, isSoftwareGl ? "low" : "high", true);
    glass.group.position.set(SEASIDE_GLASS_POS[0], DESK_Y, SEASIDE_GLASS_POS[2]);
    glass.group.scale.setScalar(SEASIDE_GLASS_SCALE);
    deskGroup.add(glass.group);
    scene.add(deskGroup);

    // Physical lighting on the MacBook & coastal teak deck synced to real sun/moon/sky!
    const keyLight = new THREE.DirectionalLight(0xfff2dc, 2.2);
    scene.add(keyLight);
    const hemiLight = new THREE.HemisphereLight(0x9ec5ff, 0x204868, 1.15);
    scene.add(hemiLight);
    const screenFillLight = new THREE.PointLight(0x7aa2f7, 0.7, 4.5, 1.8);
    screenFillLight.position.set(0, DESK_Y + 0.85, 0.15);
    scene.add(screenFillLight);

    // Load bundled OpenMono font + macOS artwork and force clean repaint once ready
    let lastScreenRev = initialScreenScene.revisionKey;
    let screenElapsedMs = 1800;
    let mounted = true;
    const repaintScreenNow = () => {
      if (!mounted) return;
      const evaluated = FLEET_SCENARIO.evaluate(screenElapsedMs % FLEET_SCENARIO.durationMs);
      renderSceneToCanvas(screenCanvas, evaluated, MAC_THEME);
      screenTexture.needsUpdate = true;
      lastScreenRev = evaluated.revisionKey;
    };
    void preloadMacArtwork("dark").then(repaintScreenNow);
    const fontSpec = `500 11px ${VAPOR_FONT_FAMILY}`;
    if (typeof document !== "undefined" && document.fonts && !document.fonts.check(fontSpec)) {
      void document.fonts.load(fontSpec).then(repaintScreenNow, () => {});
    }

    // Gentle always-on drag orbit around the MacBook facing the sea
    let dragging = false;
    let lastPtrX = 0;
    let lastPtrY = 0;
    let yawDeg = 0;
    let pitchDeg = 10.5;
    let targetYawDeg = 0;
    let targetPitchDeg = 10.5;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      dragging = true;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      renderer.domElement.style.cursor = "grabbing";
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      targetYawDeg = Math.max(-36, Math.min(36, targetYawDeg - dx * 0.18));
      targetPitchDeg = Math.max(5.5, Math.min(22, targetPitchDeg + dy * 0.12));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      renderer.domElement.style.cursor = "grab";
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);

    const syncSize = () => {
      const w = Math.max(container.clientWidth || 1280, 64);
      const h = Math.max(container.clientHeight || 640, 64);
      const curDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const pw = Math.round(w * curDpr);
      const ph = Math.round(h * curDpr);
      renderer.setPixelRatio(curDpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      cloudEngine.resize(pw, ph, "balanced");
      postPipeline.resize(pw, ph);
      skyUniforms.uViewportSize.value.set(pw, ph);
      starUniforms.uPixelRatio.value = curDpr;
    };

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(container);

    // Visibility-gated animation loop (saves 100% GPU when scrolled offscreen or tab hidden)
    let inViewport = true;
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          inViewport = entries.some((entry) => entry.isIntersecting);
        },
        { rootMargin: "200px 0px" },
      );
      io.observe(container);
    }

    let rafId = 0;
    let lastNow = performance.now();
    let simTimeSec = 4.2;
    let frames = 0;
    let statAccumMs = 0;
    let firstFrameReported = false;
    const reducedMotion =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

    const renderFrame = (dtMs: number) => {
      if (contextLost || renderer.getContext().isContextLost()) return;
      let weatherChanged = false;
      if (syncedOverrideRev !== overrideRevisionRef.current) {
        curatedScene = buildCuratedSeasideScene(moodRef.current, cloudRef.current, seaRef.current);
        weatherChanged = true;
        syncedOverrideRev = overrideRevisionRef.current;
      }

      const p = isSoftwareGl
        ? { ...curatedScene.params, cloudQuality: "fast" as const }
        : curatedScene.params;
      const wavePace = 0.56 + Math.min(0.42, Math.max(0, p.windSpeedMps - 4.5) * 0.024);
      const simDt = reducedMotion ? 0 : (dtMs * 0.001) * wavePace;
      simTimeSec += simDt;

      // Advance live Vapor Menu Bar typing + Rex 3-pane terminal animation!
      if (!reducedMotion) {
        screenElapsedMs = (screenElapsedMs + dtMs) % FLEET_SCENARIO.durationMs;
      }
      const screenScene = FLEET_SCENARIO.evaluate(screenElapsedMs);
      if (screenScene.revisionKey !== lastScreenRev) {
        renderSceneToCanvas(screenCanvas, screenScene, MAC_THEME);
        screenTexture.needsUpdate = true;
        lastScreenRev = screenScene.revisionKey;
      }

      // Smooth damped camera orbit focused cleanly on the MacBook facing the calm ocean
      yawDeg += (targetYawDeg - yawDeg) * Math.min(1, dtMs * 0.012);
      pitchDeg += (targetPitchDeg - pitchDeg) * Math.min(1, dtMs * 0.012);
      const yRad = (yawDeg * Math.PI) / 180;
      const pRad = (pitchDeg * Math.PI) / 180;
      const orbitDist = 5.15;
      const pivotZ = 0.05;
      const pivotY = DESK_Y + 0.88;
      camera.position.set(
        Math.sin(yRad) * Math.cos(pRad) * orbitDist,
        pivotY + Math.sin(pRad) * orbitDist * 0.56,
        pivotZ + Math.cos(yRad) * Math.cos(pRad) * orbitDist,
      );
      camera.lookAt(
        -Math.sin(yRad) * 2.2,
        DESK_Y + 0.92,
        -2.4,
      );
      camera.updateMatrixWorld();

      const atmosDirty = atmosEngine.update(p);
      cloudEngine.update(
        camera,
        p,
        simTimeSec,
        atmosEngine.skyViewRT.texture,
        atmosEngine.transmittanceRT.texture,
        atmosDirty,
      );

      if (fftEngine.supported) {
        fftEngine.update(simTimeSec, simDt, toFftEngineParams(p));
      }
      if (simDt > 0 && p.rainAmount > 0.02) {
        pdeEngine.step(simTimeSec, simDt, 0, p.rainAmount);
      }

      const baseSolar = evaluateSolarState(p);
      const moodSpec = MOOD_BY_ID[curatedScene.mood.id];
      const solar = {
        ...baseSolar,
        sunDir: curatedScene.sunDir,
        sunElevationDeg: curatedScene.mood.sunElDeg,
        moonDir: curatedScene.moonDir,
        moonIllumination: 0.82,
        nightFactor: curatedScene.mood.nightFactor,
        twilightFactor: curatedScene.mood.twilightFactor,
        autoExposureGain: curatedScene.mood.exposureGain,
      };
      const cloudProf = CLOUD_FORMATION_PROFILES[p.cloudFormation];
      const [cwx, cwz] = cloudEngine.getWindOffset(simTimeSec, p);
      const wRad = (p.windAngleDeg * Math.PI) / 180;
      const wxDir = Math.cos(wRad);
      const wzDir = Math.sin(wRad);

      eqToLocalMat.fromArray(solar.eqToLocalMat3);
      localToEqMat.copy(eqToLocalMat).transpose();

      sharedFogUniforms.uFogDensity.value = p.fogDensity;
      sharedFogUniforms.uFogHeightM.value = p.fogHeightM;
      sharedFogUniforms.uFogWindVel.value.set(
        wxDir * (0.5 + p.windSpeedMps * 0.22),
        wzDir * (0.5 + p.windSpeedMps * 0.22),
      );

      skyUniforms.uCloudViewTex.value = cloudLab?.outputTexture ?? cloudEngine.cloudViewRT.texture;
      skyUniforms.uSunDir.value.set(solar.sunDir[0], solar.sunDir[1], solar.sunDir[2]);
      skyUniforms.uMoonDir.value.set(solar.moonDir[0], solar.moonDir[1], solar.moonDir[2]);
      skyUniforms.uMoonIllum.value = solar.moonIllumination;
      skyUniforms.uNightFactor.value = solar.nightFactor;
      skyUniforms.uTime.value = simTimeSec;

      starUniforms.uCloudViewTex.value = cloudLab?.outputTexture ?? cloudEngine.cloudViewRT.texture;
      starUniforms.uNightFactor.value = solar.nightFactor;
      starUniforms.uMoonIllum.value = solar.moonIllumination;
      starUniforms.uFogDensity.value = p.fogDensity;
      starUniforms.uTime.value = simTimeSec;

      oceanUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
      oceanUniforms.uMoonDir.value.copy(skyUniforms.uMoonDir.value);
      oceanUniforms.uMoonIllum.value = solar.moonIllumination;
      oceanUniforms.uNightFactor.value = solar.nightFactor;
      oceanUniforms.uBiolumMoonContrast.value = Math.max(0.95, solar.biolumMoonContrast);
      oceanUniforms.uCloudBaseKm.value = Math.max(0.55, cloudProf.baseKm - p.rainAmount * 0.25);
      oceanUniforms.uWeatherScale.value = cloudProf.weatherScale;
      oceanUniforms.uCloudCoverage.value = p.cloudCoverage;
      oceanUniforms.uCloudWindOffset.value.set(cwx, cwz);
      hexToLinearVec3(p.sandColorHex, oceanUniforms.uSandColor.value);
      hexToLinearVec3(p.bioColorHex, oceanUniforms.uBioColor.value);
      oceanUniforms.uRain.value = p.rainAmount;
      oceanUniforms.uWindDir.value.set(wxDir, wzDir);
      oceanUniforms.uWindSpeedMps.value = p.windSpeedMps;
      oceanUniforms.uTime.value = simTimeSec;

      if (fftEngine.supported) {
        const cascades = fftEngine.getCascades();
        oceanUniforms.uDisp0.value = cascades[0]!.displacement;
        oceanUniforms.uDisp1.value = cascades[1]!.displacement;
        oceanUniforms.uDisp2.value = cascades[2]!.displacement;
        oceanUniforms.uDeriv0.value = cascades[0]!.derivatives;
        oceanUniforms.uDeriv1.value = cascades[1]!.derivatives;
        oceanUniforms.uDeriv2.value = cascades[2]!.derivatives;
        oceanUniforms.uCascadeLengths.value.set(
          cascades[0]!.spec.lengthM,
          cascades[1]!.spec.lengthM,
          cascades[2]!.spec.lengthM,
        );
      }

      // Sync physical MacBook lighting & ALS keyboard backlight to live local sky!
      const isNight = solar.nightFactor > 0.55;
      const sunUp = Math.max(0, Math.min(1, (solar.sunElevationDeg + 4) / 18));
      const kbBacklight = Math.max(0, Math.min(1, (4.5 - solar.sunElevationDeg) / 9.0));
      // Compensate for diurnal auto-exposure so the MacBook display & desk stay vibrant & sunlit at noon and night!
      const exposureLin = solar.autoExposureGain * Math.pow(2, p.exposureEv);
      const expInv = 1 / Math.max(exposureLin, 0.18);
      const targetDisplayGain = Math.min(4.8, Math.max(0.58, 0.94 * expInv));
      macbook.screenMat.color.setScalar(targetDisplayGain);
      macbook.setLighting(kbBacklight, 0.35 + kbBacklight * 0.65, "#7aa2f7");

      const lightDir = isNight ? solar.moonDir : solar.sunDir;
      keyLight.position.set(lightDir[0] * 18, Math.max(3, lightDir[1] * 18), lightDir[2] * 18 + 4);
      if (isNight) {
        keyLight.color.setHex(0x9ec0ff);
        keyLight.intensity = 0.45 + solar.moonIllumination * 0.85;
        hemiLight.color.setHex(0x28436e);
        hemiLight.groundColor.setHex(0x0b1a2e);
        hemiLight.intensity = 0.62;
        screenFillLight.intensity = 1.05;
      } else {
        const warmMix = solar.twilightFactor;
        const rainDim = 1 - p.rainAmount * 0.42;
        keyLight.color.setRGB(1.0, 0.95 - warmMix * 0.24, 0.89 - warmMix * 0.42);
        keyLight.intensity = (1.15 + sunUp * 0.95) * rainDim * expInv;
        hemiLight.color.setRGB(0.70 + warmMix * 0.22, 0.80 - warmMix * 0.14, 0.96 - warmMix * 0.26);
        hemiLight.groundColor.setRGB(0.18, 0.32, 0.42);
        hemiLight.intensity = (0.72 + sunUp * 0.38) * expInv;
        screenFillLight.intensity = (0.22 + warmMix * 0.42) * Math.min(expInv, 2.2);
      }

      // Update dispersive optical water glass caustics from live sun/moon geometry
      const glassKeyColor: readonly [number, number, number] = isNight
        ? [0.46, 0.64, 0.98]
        : [1.0, 0.95 - solar.twilightFactor * 0.28, 0.88 - solar.twilightFactor * 0.48];
      const glassKeyIntensity = isNight
        ? 0.42 + solar.moonIllumination * 0.72
        : (1.95 + sunUp * 1.15) * (1 - p.rainAmount * 0.52);
      glass.update(
        renderer,
        simTimeSec,
        Math.max(0.28, (1 - p.cloudCoverage * 0.35) * (1 - p.rainAmount * 0.6)),
        {
          keyLightDir: [lightDir[0], Math.max(0.22, lightDir[1]), lightDir[2]],
          keyLightIntensity: glassKeyIntensity,
          keyLightColor: glassKeyColor,
          gustStrength: Math.min(1, p.windSpeedMps / 14),
        } as unknown as Parameters<typeof glass.update>[3],
        exposureLin,
      );

      oceanUniforms.uCamXZ.value.set(camera.position.x, camera.position.z);

      if (cloudLab) {
        cloudLightVec.set(lightDir[0], lightDir[1], lightDir[2]).normalize();
        cloudMoonVec.set(solar.moonDir[0], solar.moonDir[1], solar.moonDir[2]).normalize();
        cloudLab.render(renderer, camera, {
          preset: cloudRef.current,
          seed: moodSpec.defaultSeed,
          lightDir: cloudLightVec,
          moonDir: cloudMoonVec,
          moonSunDir: cloudMoonSunVec,
          poleDir: cloudPoleVec,
          celToWorld: eqToLocalMat,
          rig: moodSpec.cloudRig,
          nightFactor: solar.nightFactor,
          darkClarity: moodSpec.darkSkyClarity,
          windSpeed: p.windSpeedMps,
          seconds: simTimeSec,
        });
        cloudQuadUniforms.uCloudSkyTex.value = cloudLab.outputTexture;
        cloudQuadUniforms.uExposureLin.value = exposureLin;
      } else {
        skyMesh.position.copy(camera.position);
      }

      renderer.setRenderTarget(postPipeline.sceneRT);
      renderer.clear();
      renderer.render(scene, camera);
      // Keep post-process rain off the MacBook & walnut desk (rain impacts render on the ocean surface behind the desk).
      postPipeline.render({ ...p, rainAmount: 0 }, simTimeSec, yawDeg);

      publishSeascapeSceneFrame(
        {
          simTimeSec,
          windSpeedMps: p.windSpeedMps,
          windDirectionDeg: p.windAngleDeg,
          swell: p.swell,
          turbulence: p.turbulence,
          choppiness: p.choppiness,
          rainAmount: p.rainAmount,
          cloudCoverage: p.cloudCoverage,
          sunElevationDeg: solar.sunElevationDeg,
          sunAzimuthRad: Math.atan2(solar.sunDir[0], -solar.sunDir[2]),
          nightFactor: solar.nightFactor,
          cameraYawDeg: yawDeg,
          cameraPitchDeg: pitchDeg,
          revision: syncedOverrideRev,
        },
        weatherChanged || dragging,
      );

      const publishTelemetry = (fps: number) => {
        window.__VAPOR_SEASIDE_TELEMETRY__ = {
          fps,
          backend: "webgl2",
          moodId: curatedScene.mood.id,
          moodLabel: curatedScene.mood.phaseLabel,
          cloudPreset: cloudRef.current,
          seaLabel: curatedScene.seaLabel,
          cloudFormation: curatedScene.params.cloudFormation,
          scenarioPhase: FLEET_SCENARIO.evaluate(screenElapsedMs).phaseLabel,
        };
      };

      if (weatherChanged) {
        publishTelemetry(window.__VAPOR_SEASIDE_TELEMETRY__?.fps ?? 60);
      }

      if (!firstFrameReported) {
        firstFrameReported = true;
        if (mounted) setStageReady(true);
        const gpuRenderer = rendererStr || "webgl2";
        publishTelemetry(60);
        void trackEvent("landing_stage_loaded", {
          stage_type: "laptop-by-sea",
          load_ms: Math.round(performance.now() - bootStart),
          webgl_renderer: gpuRenderer.slice(0, 120),
          weather_matched: false,
          cloud_formation: p.cloudFormation,
          hour_local: Number(p.timeOfDayHours.toFixed(1)),
        });
      }
    };

    renderFrame(16);

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dtMs = Math.min(Math.max(now - lastNow, 1), 50);
      lastNow = now;
      if (!inViewport || document.hidden) return;

      renderFrame(dtMs);

      frames += 1;
      statAccumMs += dtMs;
      if (statAccumMs >= 1000) {
        const fps = Math.round((frames * 1000) / statAccumMs);
        window.__VAPOR_SEASIDE_TELEMETRY__ = {
          fps,
          backend: "webgl2",
          moodId: curatedScene.mood.id,
          moodLabel: curatedScene.mood.phaseLabel,
          cloudPreset: cloudRef.current,
          seaLabel: curatedScene.seaLabel,
          cloudFormation: curatedScene.params.cloudFormation,
          scenarioPhase: FLEET_SCENARIO.evaluate(screenElapsedMs).phaseLabel,
        };
        frames = 0;
        statAccumMs = 0;
      }
    };

    rafId = requestAnimationFrame(tick);

      activeCleanup = () => {
        mounted = false;
        cancelAnimationFrame(rafId);
        io?.disconnect();
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
        renderer.domElement.removeEventListener("pointerdown", onPointerDown);
        renderer.domElement.removeEventListener("pointermove", onPointerMove);
        renderer.domElement.removeEventListener("pointerup", onPointerUp);
        renderer.domElement.removeEventListener("pointercancel", onPointerUp);
        fftEngine.dispose();
        pdeEngine.dispose();
        atmosEngine.dispose();
        cloudLab?.dispose();
      cloudEngine.dispose();
        postPipeline.dispose();
        glass.dispose();
        macbook.dispose();
        screenTexture.dispose();
        woodTex.dispose();
        tableGeo.dispose();
        tableMat.dispose();
        bathTex.dispose();
        skyGeo.dispose();
        skyMat.dispose();
        starGeo.dispose();
        starMat.dispose();
        oceanGeo.dispose();
        oceanMat.dispose();
        renderer.dispose();
      };
    };

    // Prefer native Apple Metal via WebGPU (workgroup FFT + Nanite 64-bit cloud brickmap + PBR MacBook)!
    void (async () => {
      const initW = Math.max(container.clientWidth || 1280, 64);
      const initH = Math.max(container.clientHeight || 640, 64);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const metalCanvas = document.createElement("canvas");
      metalCanvas.width = Math.round(initW * dpr);
      metalCanvas.height = Math.round(initH * dpr);
      metalCanvas.setAttribute("aria-label", "3D MacBook Air terminal mockup facing the sea");
      metalCanvas.style.display = "block";
      metalCanvas.style.width = "100%";
      metalCanvas.style.height = "100%";
      metalCanvas.style.cursor = "grab";
      metalCanvas.style.touchAction = "none";

      const metalEngine = await WebGpuMetalOceanEngine.create(
        metalCanvas,
        metalCanvas.width,
        metalCanvas.height,
        [CANVAS_WIDTH, CANVAS_HEIGHT],
      );

      if (cancelled) {
        metalEngine?.dispose();
        return;
      }

      if (!metalEngine) {
        startWebGl2();
        return;
      }

      container.innerHTML = "";
      container.appendChild(metalCanvas);

      // Build CAD MacBook Air + teak ledge once, extract into native Metal GPUBuffers, then free CPU geometries
      const DESK_Y = 1.56;
      const screenCanvas = document.createElement("canvas");
      screenCanvas.width = CANVAS_WIDTH;
      screenCanvas.height = CANVAS_HEIGHT;
      const initialScreen = FLEET_SCENARIO.evaluate(1800);
      renderSceneToCanvas(screenCanvas, initialScreen, MAC_THEME);
      metalEngine.uploadScreenCanvas(screenCanvas);

      const dummyScreenTex = new THREE.CanvasTexture(screenCanvas);
      const deskGroup = new THREE.Group();
      const woodTex = buildSeasideWoodTextures();
      const tableGeo = createBeveledTableGeometry(12.2, 0.22, 3.55);
      const tableMat = new THREE.MeshStandardMaterial({
        map: woodTex.colorTex,
        bumpMap: woodTex.bumpTex,
        bumpScale: 0.018,
        roughness: 0.72,
        metalness: 0.03,
      });
      const tableMesh = new THREE.Mesh(tableGeo, tableMat);
      tableMesh.position.set(0, DESK_Y - 0.11, 0.62);
      deskGroup.add(tableMesh);

      const macbook = buildMacBookPro(dummyScreenTex, "dark");
      macbook.group.position.set(0, DESK_Y, 0.35);
      deskGroup.add(macbook.group);

      const extracted = extractMetalMeshesFromGroup(deskGroup, macbook.screenMat, tableMat);
      metalEngine.setMeshes(extracted.meshes);
      metalEngine.setGlassConfig({
        position: SEASIDE_GLASS_POS,
        scale: SEASIDE_GLASS_SCALE,
      });

      let mounted = true;
      let screenElapsedMs = 1800;
      let lastScreenRev = initialScreen.revisionKey;
      const repaintScreen = () => {
        if (!mounted) return;
        const nextScene = FLEET_SCENARIO.evaluate(screenElapsedMs % FLEET_SCENARIO.durationMs);
        renderSceneToCanvas(screenCanvas, nextScene, MAC_THEME);
        metalEngine.uploadScreenCanvas(screenCanvas);
        lastScreenRev = nextScene.revisionKey;
      };
      const refreshKeyboardLegends = () => {
        if (!mounted || !extracted.keyboardCanvases) return;
        metalEngine.refreshTexturesByTag("keyboard", extracted.keyboardCanvases);
      };
      void preloadMacArtwork("dark").then(repaintScreen);
      const fontSpec = `500 11px ${VAPOR_FONT_FAMILY}`;
      if (typeof document !== "undefined" && document.fonts) {
        if (!document.fonts.check(fontSpec)) {
          void document.fonts.load(fontSpec).then(() => {
            repaintScreen();
            refreshKeyboardLegends();
          }).catch(() => {});
        }
        // Re-upload the 2K Magic Keyboard textures right after macbook-geometry's async font repaint!
        void document.fonts.ready.then(() => {
          window.setTimeout(refreshKeyboardLegends, 120);
        });
      }

      let curatedScene = buildCuratedSeasideScene(moodRef.current, cloudRef.current, seaRef.current);
      let syncedOverrideRev = overrideRevisionRef.current;
      let yawDeg = 0;
      let targetYawDeg = 0;
      let pitchDeg = 10.5;
      let targetPitchDeg = 10.5;
      let dragging = false;
      let lastPointerX = 0;
      let lastPointerY = 0;

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        dragging = true;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        metalCanvas.setPointerCapture(e.pointerId);
        metalCanvas.style.cursor = "grabbing";
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!dragging) return;
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        targetYawDeg = Math.max(-28, Math.min(28, targetYawDeg - dx * 0.14));
        targetPitchDeg = Math.max(4, Math.min(24, targetPitchDeg + dy * 0.1));
      };
      const onPointerUp = (e: PointerEvent) => {
        if (!dragging) return;
        dragging = false;
        try {
          metalCanvas.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        metalCanvas.style.cursor = "grab";
      };
      metalCanvas.addEventListener("pointerdown", onPointerDown);
      metalCanvas.addEventListener("pointermove", onPointerMove);
      metalCanvas.addEventListener("pointerup", onPointerUp);
      metalCanvas.addEventListener("pointercancel", onPointerUp);

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const w = Math.max(64, Math.round(entry.contentRect.width));
        const h = Math.max(64, Math.round(entry.contentRect.height));
        const pw = Math.round(w * dpr);
        const ph = Math.round(h * dpr);
        if (metalCanvas.width !== pw || metalCanvas.height !== ph) {
          metalCanvas.width = pw;
          metalCanvas.height = ph;
        }
        metalEngine.resize(pw, ph);
      });
      resizeObserver.observe(container);

      let inViewport = true;
      const io =
        typeof IntersectionObserver !== "undefined"
          ? new IntersectionObserver((entries) => {
              inViewport = entries[0]?.isIntersecting ?? true;
            }, { rootMargin: "160px" })
          : null;
      io?.observe(container);

      const reducedMotion =
        typeof window !== "undefined" &&
        (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

      let simTimeSec = 4.2;
      let lastNow = performance.now();
      let frames = 0;
      let statAccumMs = 0;
      let rafId = 0;
      let firstReported = false;

      const publishMetalTelemetry = (fps: number) => {
        const mt = metalEngine.getTelemetry();
        window.__VAPOR_SEASIDE_TELEMETRY__ = {
          fps,
          backend: "webgpu-metal",
          gpuUs: mt.gpuUs,
          occupiedCloudBricks: mt.occupiedCloudBricks,
          moodId: curatedScene.mood.id,
          moodLabel: curatedScene.mood.phaseLabel,
          cloudPreset: cloudRef.current,
          seaLabel: curatedScene.seaLabel,
          cloudFormation: curatedScene.params.cloudFormation,
          scenarioPhase: FLEET_SCENARIO.evaluate(screenElapsedMs).phaseLabel,
        };
      };

      const renderMetalFrame = (dtMs: number) => {
        let weatherChanged = false;
        if (syncedOverrideRev !== overrideRevisionRef.current) {
          curatedScene = buildCuratedSeasideScene(moodRef.current, cloudRef.current, seaRef.current);
          weatherChanged = true;
          syncedOverrideRev = overrideRevisionRef.current;
        }

        const wavePace = 0.56 + Math.min(0.42, Math.max(0, curatedScene.params.windSpeedMps - 4.5) * 0.024);
        const simDt = reducedMotion ? 0 : dtMs * 0.001 * wavePace;
        simTimeSec += simDt;

        if (!reducedMotion) {
          screenElapsedMs = (screenElapsedMs + dtMs) % FLEET_SCENARIO.durationMs;
        }
        const screenScene = FLEET_SCENARIO.evaluate(screenElapsedMs);
        if (screenScene.revisionKey !== lastScreenRev) {
          renderSceneToCanvas(screenCanvas, screenScene, MAC_THEME);
          metalEngine.uploadScreenCanvas(screenCanvas);
          lastScreenRev = screenScene.revisionKey;
        }

        yawDeg += (targetYawDeg - yawDeg) * Math.min(1, dtMs * 0.012);
        pitchDeg += (targetPitchDeg - pitchDeg) * Math.min(1, dtMs * 0.012);
        const yRad = (yawDeg * Math.PI) / 180;
        const pRad = (pitchDeg * Math.PI) / 180;
        const orbitDist = 5.15;
        const pivotZ = 0.05;
        const pivotY = DESK_Y + 0.88;

        const moodSpec = MOOD_BY_ID[moodRef.current];
        const moodRig = moodSpec.cloudRig;
        metalEngine.render(
          curatedScene.params,
          {
            position: [
              Math.sin(yRad) * Math.cos(pRad) * orbitDist,
              pivotY + Math.sin(pRad) * orbitDist * 0.56,
              pivotZ + Math.cos(yRad) * Math.cos(pRad) * orbitDist,
            ],
            target: [-Math.sin(yRad) * 2.2, DESK_Y + 0.92, -2.4],
            fovDeg: 40,
          },
          simTimeSec,
          {
            curatedSunDir: curatedScene.sunDir,
            curatedMoonDir: curatedScene.moonDir,
            curatedMoonIllumination: 0.82,
            curatedNightFactor: curatedScene.mood.nightFactor,
            curatedTwilightFactor: curatedScene.mood.twilightFactor,
            curatedExposureGain: curatedScene.mood.exposureGain,
            cloudLabPreset: cloudRef.current,
            cloudLabSeed: moodSpec.defaultSeed,
            cloudLabDirect: [moodRig.direct[0], moodRig.direct[1], moodRig.direct[2]],
            cloudLabSky: [moodRig.sky[0], moodRig.sky[1], moodRig.sky[2]],
            cloudLabBounce: [moodRig.bounce[0], moodRig.bounce[1], moodRig.bounce[2]],
            cloudLabRays: moodRig.rays,
            cloudLabHaze: moodRig.haze * moodRig.mist,
            cloudLabHalo: moodRig.halo,
          },
        );

        const metalParams = curatedScene.params;
        publishSeascapeSceneFrame(
          {
            simTimeSec,
            windSpeedMps: metalParams.windSpeedMps,
            windDirectionDeg: metalParams.windAngleDeg,
            swell: metalParams.swell,
            turbulence: metalParams.turbulence,
            choppiness: metalParams.choppiness,
            rainAmount: metalParams.rainAmount,
            cloudCoverage: metalParams.cloudCoverage,
            sunElevationDeg: curatedScene.mood.sunElDeg,
            sunAzimuthRad: Math.atan2(curatedScene.sunDir[0], -curatedScene.sunDir[2]),
            nightFactor: curatedScene.mood.nightFactor,
            cameraYawDeg: yawDeg,
            cameraPitchDeg: pitchDeg,
            revision: syncedOverrideRev,
          },
          weatherChanged || dragging,
        );

        if (weatherChanged) {
          publishMetalTelemetry(window.__VAPOR_SEASIDE_TELEMETRY__?.fps ?? 60);
        }

        if (!firstReported) {
          firstReported = true;
          if (mounted) setStageReady(true);
          publishMetalTelemetry(60);
          void trackEvent("landing_stage_loaded", {
            stage_type: "laptop-by-sea-webgpu-metal",
            load_ms: Math.round(performance.now() - bootStart),
            webgl_renderer: metalEngine.caps.backendLabel.slice(0, 120),
            weather_matched: false,
            cloud_formation: curatedScene.params.cloudFormation,
            hour_local: Number(curatedScene.params.timeOfDayHours.toFixed(1)),
          });
        }
      };

      renderMetalFrame(16);

      const tick = (now: number) => {
        if (!mounted) return;
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(Math.max(now - lastNow, 1), 50);
        lastNow = now;
        if (!inViewport || document.hidden) return;
        renderMetalFrame(dtMs);
        frames += 1;
        statAccumMs += dtMs;
        if (statAccumMs >= 1000) {
          publishMetalTelemetry(Math.round((frames * 1000) / statAccumMs));
          frames = 0;
          statAccumMs = 0;
        }
      };
      rafId = requestAnimationFrame(tick);

      activeCleanup = () => {
        mounted = false;
        cancelAnimationFrame(rafId);
        io?.disconnect();
        resizeObserver.disconnect();
        metalCanvas.removeEventListener("pointerdown", onPointerDown);
        metalCanvas.removeEventListener("pointermove", onPointerMove);
        metalCanvas.removeEventListener("pointerup", onPointerUp);
        metalCanvas.removeEventListener("pointercancel", onPointerUp);
        macbook.dispose();
        dummyScreenTex.dispose();
        woodTex.dispose();
        tableGeo.dispose();
        tableMat.dispose();
        metalEngine.dispose();
      };
    })();

    return () => {
      cancelled = true;
      activeCleanup?.();
    };
  }, []);

  if (webglFallback) {
    return (
      <div
        className="home-showcase-preview"
        style={{
          display: "grid",
          placeItems: "center",
          background: "linear-gradient(180deg, #1b2842 0%, #3a547a 52%, #183650 100%)",
          color: "#e2e8f0",
          padding: 24,
        }}
      >
        <div style={{ textAlign: "center", fontSize: 13 }}>
          <p style={{ margin: 0 }}>Calm coastal live stage requires WebGL 2 or WebGPU.</p>
        </div>
      </div>
    );
  }

  const pillStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "4px 10px",
    borderRadius: 9999,
    border: "1px solid rgba(255, 255, 255, 0.20)",
    background: "rgba(11, 15, 24, 0.78)",
    backdropFilter: "blur(10px)",
    color: "#f1f5f9",
    fontSize: 11,
    lineHeight: 1.3,
    textDecoration: "none",
    cursor: "pointer",
  };

  const chipStyle = (active: boolean): React.CSSProperties => ({
    padding: "4px 9px",
    borderRadius: 9999,
    border: active ? "1px solid #38bdf8" : "1px solid rgba(255, 255, 255, 0.16)",
    background: active ? "rgba(14, 116, 144, 0.58)" : "rgba(255, 255, 255, 0.06)",
    color: active ? "#e0f2fe" : "#e2e8f0",
    fontSize: 11,
    lineHeight: 1.25,
    cursor: "pointer",
  });

  const activeMood = SEASIDE_MOODS.find((m) => m.id === moodId) ?? SEASIDE_MOODS[2]!;
  const activeCloudLabel = SEASIDE_CLOUD_OPTIONS.find((c) => c.id === cloudPreset)?.label ?? "Cumulus";
  const activeSeaLabel = SEA_STATE_OPTIONS.find((s) => s.id === seaState)?.label ?? "Calm";

  return (
    <div aria-busy={stageReady ? "false" : "true"} style={{ position: "relative", width: "100%", height: "100%" }}>
      <div ref={mountRef} style={{ width: "100%", height: "100%" }} />

      {/* Curated seaside mood, volumetric cloud & sea controls */}
      <div
        ref={controlsGroupRef}
        role="group"
        aria-label="Live local seaside atmosphere"
        style={{
          position: "absolute",
          top: 14,
          left: 16,
          right: 16,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 8,
          pointerEvents: "none",
          zIndex: 3,
        }}
      >
        <div style={{ display: "inline-flex", flexWrap: "wrap", gap: 6, pointerEvents: "auto" }}>
          <button
            type="button"
            aria-expanded={controlsOpen}
            aria-controls="seaside-sky-controls"
            onClick={() => setControlsOpen((v) => !v)}
            style={{ ...pillStyle, fontVariantNumeric: "tabular-nums" }}
            title="Switch lighting mood, cloud formation, or sea state"
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                background: moodId === "night" ? "#93c5fd" : moodId === "day" ? "#38bdf8" : "#f59e0b",
              }}
            />
            {activeMood.phaseLabel} · {activeCloudLabel} · {activeSeaLabel} Sea
            <span aria-hidden="true" style={{ opacity: 0.72, marginLeft: 2 }}>
              {controlsOpen ? "▴" : "▾"}
            </span>
          </button>
        </div>

        {controlsOpen && (
          <div
            id="seaside-sky-controls"
            role="region"
            aria-label="Seaside mood, clouds and sea controls"
            style={{
              pointerEvents: "auto",
              width: "min(380px, calc(100vw - 32px))",
              padding: "12px 14px",
              borderRadius: 12,
              border: "1px solid rgba(255, 255, 255, 0.18)",
              background: "rgba(11, 15, 24, 0.90)",
              backdropFilter: "blur(14px)",
              color: "#f1f5f9",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              fontSize: 11,
              boxShadow: "0 12px 32px rgba(0, 0, 0, 0.42)",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ color: "#cbd5e1", letterSpacing: "0.04em", textTransform: "uppercase", fontSize: 10 }}>
                Mood
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {SEASIDE_MOODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={moodId === m.id}
                    onClick={() => handleSetMood(m.id)}
                    style={chipStyle(moodId === m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ color: "#cbd5e1", letterSpacing: "0.04em", textTransform: "uppercase", fontSize: 10 }}>
                Clouds
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {SEASIDE_CLOUD_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={cloudPreset === opt.id}
                    onClick={() => handleSetCloud(opt.id)}
                    style={chipStyle(cloudPreset === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ color: "#cbd5e1", letterSpacing: "0.04em", textTransform: "uppercase", fontSize: 10 }}>
                Sea
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {SEA_STATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={seaState === opt.id}
                    onClick={() => handleSetSeaState(opt.id)}
                    style={chipStyle(seaState === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default LaptopByTheSeaStage;
