// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState, type ReactElement } from "react";
import "../styles/seaside.css";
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
import { MOOD_BY_ID, type CloudLightingRig } from "@vaportown/mockups/seascape-sim";
import {
  TWILIGHT_PRESETS, TWILIGHT_SECONDS, TWILIGHT_WEATHER, TwilightSampler,
  TWILIGHT_SLIDER_MAX, advanceTwilight, prepareTwilight, twilightLabel, twilightSlider, twilightTime, twilightWeather,
  type TwilightFrame,
} from "@vaportown/seascape/twilight";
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
import { publishSeascapeSceneFrame } from "../lib/seascape-wave-bus";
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
  AdaptiveFrameGovernor,
  detectInitialRenderTier,
  getStage3dTierBudget,
  isSoftwareRendererLabel,
  readBrowserRenderEnvironment,
  yieldToMain,
  type RenderTier,
} from "@vaportown/seascape/render-governor";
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
      readonly tier?: RenderTier;
      readonly pausedByWatchdog?: boolean;
      readonly gpuUs?: number | null;
      readonly occupiedCloudBricks?: number;
      readonly moodId: SeasideMoodId;
      readonly skySeconds: number | null;
      readonly atmosphere: string | null;
      readonly solarElevation: number;
      readonly oceanOnly: boolean;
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

const woodCanvasCache = new Map<
  string,
  { readonly colorCanvas: HTMLCanvasElement; readonly bumpCanvas: HTMLCanvasElement }
>();

/**
 * Synthesizes an oiled walnut & coastal teak multi-plank albedo + bump height
 * texture pair (cathedral growth rings, open wood pores, distinct plank tones,
 * and micro-chamfered plank seams). Uses fast integer hashing and caches the
 * generated canvases by resolution so mount stays under ~10 ms.
 */
function buildSeasideWoodTextures(compact = false): SeasideWoodTextures {
  const W = compact ? 256 : 512;
  const H = compact ? 128 : 256;
  const cacheKey = `${W}x${H}`;
  let cached = woodCanvasCache.get(cacheKey);
  if (!cached) {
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

      // Fast integer 2D hash (avoids millions of Math.sin calls on main thread)
      const hash = (ix: number, iy: number): number => {
        let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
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

      const plankCount = 4;
      const plankH = H / plankCount;
      const plankTones: readonly (readonly [number, number, number])[] = [
        [1.04, 1.01, 0.96],
        [0.92, 0.90, 0.88],
        [1.00, 0.96, 0.91],
        [0.88, 0.85, 0.82],
      ];
      const plankSeeds = [0.0, 31.7, 74.2, 118.9];
      const archCentersY = [0, 1, 2, 3].map((p) => 0.5 + (hash(p, 7) - 0.5) * 0.45);
      const archCentersX = [0, 1, 2, 3].map((p) => 0.35 + hash(p, 19) * 0.3);
      const seamPx = compact ? 1.8 : 2.4;

      for (let y = 0; y < H; y += 1) {
        const plankIdx = Math.min(plankCount - 1, Math.floor(y / plankH));
        const localY = (y - plankIdx * plankH) / plankH;
        const seed = plankSeeds[plankIdx] ?? 0;
        const tone = plankTones[plankIdx] ?? [1, 1, 1];
        const archCenterY = archCentersY[plankIdx] ?? 0.5;
        const archCenterX = archCentersX[plankIdx] ?? 0.5;
        const dy = (localY - archCenterY) * 6.5;
        const dy2 = dy * dy;

        const edgeDist = Math.min(localY, 1 - localY) * plankH;
        const seamDepth = edgeDist < seamPx ? Math.max(0, 1 - edgeDist / seamPx) : 0;
        const seamDarken = 1 - seamDepth * 0.72;
        const rowOff = y * W;

        for (let x = 0; x < W; x += 1) {
          const u = x / W;
          const v = localY;

          const warp = fbm(u * 3.4 + seed, v * 2.6 + seed * 0.3) * 2.4;
          const microWarp = vnoise(u * 14.0 + seed, v * 8.0) * 0.35;

          const dx = (u - archCenterX) * 2.1 * 0.65;
          const ringCoord = Math.sqrt(dx * dx + dy2) * 3.6 + warp + microWarp;
          const ringFrac = ringCoord - Math.floor(ringCoord);
          const sRing = Math.sin(ringFrac * Math.PI);
          const latewood = Math.sqrt(sRing > 0 ? sRing : 0);
          const fineRing = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI * 6.0 + microWarp * 4.0);

          const fiber = vnoise(u * 36.0 + seed * 2.1, v * 165.0 + warp * 2.2);
          const poreRaw = vnoise(u * 68.0 + seed, v * 260.0 + warp * 3.0);
          const pore = poreRaw > 0.80 ? (poreRaw - 0.80) * 5.0 : 0;

          const grainMix = latewood * 0.76 + fineRing * 0.14 + fiber * 0.10;
          const poreShade = (1 - pore * 0.45) * seamDarken;
          const r = (56 + 58 * grainMix) * tone[0] * poreShade;
          const g = (35 + 43 * grainMix) * tone[1] * poreShade;
          const b = (22 + 29 * grainMix) * tone[2] * poreShade;

          const idx = (rowOff + x) * 4;
          cd[idx + 0] = r < 0 ? 0 : r > 255 ? 255 : (r + 0.5) | 0;
          cd[idx + 1] = g < 0 ? 0 : g > 255 ? 255 : (g + 0.5) | 0;
          cd[idx + 2] = b < 0 ? 0 : b > 255 ? 255 : (b + 0.5) | 0;
          cd[idx + 3] = 255;

          const height01 = Math.max(
            0,
            Math.min(1, 0.58 + (grainMix - 0.5) * 0.24 - pore * 0.34 - seamDepth * 0.55),
          );
          const bh = (height01 * 255 + 0.5) | 0;
          bd[idx + 0] = bh;
          bd[idx + 1] = bh;
          bd[idx + 2] = bh;
          bd[idx + 3] = 255;
        }
      }

      cCtx.putImageData(cImg, 0, 0);
      bCtx.putImageData(bImg, 0, 0);
    }

    cached = { colorCanvas, bumpCanvas };
    woodCanvasCache.set(cacheKey, cached);
  }

  const { colorCanvas, bumpCanvas } = cached;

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
    uv[i * 2 + 1] = (z + hd) / 4.1; // scene units per walnut tile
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
  twilight: TwilightFrame | undefined,
  cycling: boolean,
): {
  readonly twilight: TwilightFrame | undefined;
  readonly mood: CuratedMoodSpec;
  readonly cloudRig: CloudLightingRig;
  readonly seed: number;
  readonly darkClarity: number;
  readonly seaLabel: string;
  readonly params: LeonidaOceanParams;
  readonly sunDir: readonly [number, number, number];
  readonly moonDir: readonly [number, number, number];
} {
  const preset = SEASIDE_MOODS.find((m) => m.id === moodId) ?? SEASIDE_MOODS[2]!;
  const mood = twilight ? {
    ...preset,
    phaseLabel: cycling ? twilightLabel(twilight.seconds) : preset.phaseLabel,
    sunElDeg: twilight.elevation,
    twilightFactor: Math.min(1, Math.max(0, 1 - twilight.elevation / 12)),
    nightFactor: Math.max(0, -twilight.elevation / 24),
    exposureGain: 1,
  } : preset;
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

  const spec = MOOD_BY_ID[twilight ? "gold" : moodId];
  const cloudRig = twilight ? {
    ...spec.cloudRig,
    direct: twilight.direct, sky: twilight.ambient, bounce: twilight.bounce,
    rays: twilight.rays, haze: .84, mist: 1, halo: 1,
  } : spec.cloudRig;
  return {
    mood,
    twilight,
    cloudRig,
    seed: spec.defaultSeed,
    darkClarity: spec.darkSkyClarity,
    seaLabel,
    params,
    sunDir: twilight?.sunDir ?? unitDirFromAzEl(mood.sunAzDeg, mood.sunElDeg),
    moonDir: unitDirFromAzEl(mood.moonAzDeg, mood.moonElDeg),
  };
}

function skyTelemetry({ mood, twilight }: ReturnType<typeof buildCuratedSeasideScene>) {
  return {
    moodId: mood.id,
    moodLabel: mood.phaseLabel,
    skySeconds: twilight ? twilightTime(twilight.seconds) : null,
    atmosphere: twilight ? TWILIGHT_WEATHER[twilightWeather(twilight.seconds)]!.name : null,
    solarElevation: mood.sunElDeg,
  };
}

// Publish only the sun and sea that made it to the screen, including when
// a manual change arrives during a long frame or an offscreen pause.
function publishWaveFrame(
  scene: ReturnType<typeof buildCuratedSeasideScene>,
  simTimeSec: number,
  cameraYawDeg: number,
  cameraPitchDeg: number,
  revision: number,
  force: boolean,
) {
  const { params, mood, sunDir } = scene;
  publishSeascapeSceneFrame({
    simTimeSec,
    windSpeedMps: params.windSpeedMps,
    windDirectionDeg: params.windAngleDeg,
    swell: params.swell,
    turbulence: params.turbulence,
    choppiness: params.choppiness,
    rainAmount: params.rainAmount,
    cloudCoverage: params.cloudCoverage,
    sunElevationDeg: mood.sunElDeg,
    sunAzimuthRad: Math.atan2(sunDir[0], -sunDir[2]),
    nightFactor: mood.nightFactor,
    cameraYawDeg, cameraPitchDeg, revision,
  }, force);
}

// HemisphereLight contributes diffuse irradiance in Three. Anodized metal
// needs the view-dependent term as well. Give Three's own roughness/Fresnel
// integral the same two-lobe environment as the native WebGPU mesh pass.
function addSkyReflections(group: THREE.Group) {
  const sky = new THREE.Color(0);
  const ground = new THREE.Color(0);
  group.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const mat = child.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.metalness < 0.15) return;
    mat.onBeforeCompile = shader => {
      shader.uniforms.seasideSky = { value: sky };
      shader.uniforms.seasideGround = { value: ground };
      shader.fragmentShader = /* glsl */ `
        uniform vec3 seasideSky;
        uniform vec3 seasideGround;
      ` + shader.fragmentShader.replace("#include <lights_fragment_end>", /* glsl */ `
        vec3 reflected = reflect(-geometryViewDir, geometryNormal);
        vec3 worldRay = transformDirectionByInverseViewMatrix(reflected, viewMatrix);
        vec3 environment = mix(seasideGround, seasideSky, 0.5 + 0.5 * worldRay.y);
        radiance += environment * (0.24 + 0.46 * metalnessFactor);
        clearcoatRadiance += environment * 0.25;
        #include <lights_fragment_end>
      `);
    };
  });
  return (light: TwilightFrame | undefined) => {
    if (light) {
      sky.setRGB(...light.ambient).multiplyScalar(2.97);
      ground.setRGB(...light.bounce).multiplyScalar(1.35);
    } else {
      sky.setScalar(0);
      ground.setScalar(0);
    }
  };
}

const DESK_Y = 1.56;
// The front edge stays below even the widest vertical field of view.
const DESK_DEPTH = 6.2;
const DESK_BACK = -1.155;

function seasideCamera(aspect: number, yawDeg: number, pitchDeg: number, oceanOnly: boolean) {
  const portrait = Math.min(1, Math.max(0, (1.44 - aspect) / 0.63));
  // Keep the sun over open water even in the portrait crop. Orbit around the
  // laptop so that the shift in azimuth does not push it off screen.
  const yaw = yawDeg * Math.PI / 180 + portrait * (oceanOnly ? 0.218 : 0.052);
  const pitch = pitchDeg * Math.PI / 180;
  const radius = 5.15 + 1.2 * portrait;
  const center = oceanOnly ? 0 : -0.32 * portrait;
  return {
    position: [
      center + Math.sin(yaw) * Math.cos(pitch) * radius,
      DESK_Y + 0.88 + Math.sin(pitch) * radius * 0.56,
      0.05 + Math.cos(yaw) * Math.cos(pitch) * radius,
    ] as const,
    target: [center - Math.sin(yaw) * 2.2, DESK_Y + (oceanOnly ? 1.98 : 0.92), -2.4] as const,
    fovDeg: frameFov(aspect),
  };
}

function frameFov(aspect: number): number {
  // A portrait crop should still frame the glass, laptop and horizon.
  return Math.max(40, Math.min(72, 2 * Math.atan(0.427 / aspect) * 180 / Math.PI));
}

const SKY_GUIDE = {
  Coastal: "Trade winds and sea spray",
  Clear: "Mirages over warm water",
  Volcanic: "Red afterglow from high haze",
  Ice: "Sun pillars and 22° halos",
  Pearl: "Iridescent ice after sunset",
  Polar: "Silver clouds at blue hour",
} as const;

const INITIAL_SKY = { seconds: 0, playing: true, cycling: true, oceanOnly: false };

function describeTwilight(seconds: number) {
  return `${twilightLabel(seconds)}, ${twilightSlider(seconds).toFixed(1)} of ${TWILIGHT_SECONDS} seconds`;
}

function elapsedTwilight(seconds: number) {
  return `${twilightSlider(seconds).toFixed(1)} s`;
}

function describeCanvas(canvas: HTMLCanvasElement, oceanOnly: boolean) {
  canvas.setAttribute("aria-label", oceanOnly
    ? "Sky and its reflection on the ocean"
    : "3D MacBook Air terminal mockup facing the sea");
}

export function LaptopByTheSeaStage({ poster }: { readonly poster: ReactElement }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsGroupRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<SeasideMoodId>(DEFAULT_SEASIDE_MOOD_ID);
  const cloudRef = useRef<SeasideCloudPreset>("cumulus");
  const seaRef = useRef<SeasideSeaStateOverride>("breezy");
  const [sampler] = useState(() => new TwilightSampler());
  const skyClock = useRef({ ...INITIAL_SKY });
  const [sky, setSky] = useState(INITIAL_SKY);
  const [staticSky, setStaticSky] = useState(true);
  const sliderRef = useRef<HTMLInputElement | null>(null);
  const elapsedRef = useRef<HTMLElement | null>(null);
  const skyButtonRef = useRef<HTMLButtonElement | null>(null);
  const overrideRevisionRef = useRef(0);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [stageReady, setStageReady] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [moodId, setMoodId] = useState<SeasideMoodId>(DEFAULT_SEASIDE_MOOD_ID);
  const [cloudPreset, setCloudPreset] = useState<SeasideCloudPreset>("cumulus");
  const [seaState, setSeaState] = useState<SeasideSeaStateOverride>("breezy");

  // Sync the track and readout on each tenth without rerendering the panel
  // or announcing an aria-live update on every step during playback.
  const syncSlider = (seconds: number) => {
    const slider = sliderRef.current;
    if (!slider) return;
    slider.value = String(twilightSlider(seconds));
    slider.setAttribute("aria-valuetext", describeTwilight(seconds));
    if (elapsedRef.current) elapsedRef.current.textContent = elapsedTwilight(seconds);
  };

  const changeSky = (change: Partial<typeof INITIAL_SKY>, keepHistory = false) => {
    const next = { ...skyClock.current, ...change };
    skyClock.current = next;
    setSky(next);
    syncSlider(next.seconds);
    if (!keepHistory) overrideRevisionRef.current += 1;
    requestRenderRef.current?.();
  };

  const selectMood = (next: SeasideMoodId) => {
    const start = twilightWeather(skyClock.current.seconds) * TWILIGHT_SECONDS;
    const seconds = start + (next === "night" || next === "day" ? 0 : TWILIGHT_PRESETS[next]);
    moodRef.current = next;
    setMoodId(next);
    sampler.resetWeather();
    changeSky({ cycling: false, playing: false, seconds });
  };

  const setCycle = (seconds: number, playing: boolean) => {
    const previous = skyClock.current;
    const changingAir = twilightWeather(previous.seconds) !== twilightWeather(seconds);
    const easing = changingAir && previous.playing && playing && !staticSky;
    if (easing) sampler.changeWeather(previous.seconds, seconds);
    else if (changingAir) sampler.resetWeather();
    else if (seconds !== previous.seconds) sampler.seek(previous.seconds, seconds);
    moodRef.current = "gold";
    setMoodId("gold");
    changeSky({ seconds, playing, cycling: true }, easing);
  };

  const handleSetCloud = (next: SeasideCloudPreset) => {
    cloudRef.current = next;
    overrideRevisionRef.current += 1;
    setCloudPreset(next);
    requestRenderRef.current?.();
  };

  const handleSetSeaState = (next: SeasideSeaStateOverride) => {
    seaRef.current = next;
    overrideRevisionRef.current += 1;
    setSeaState(next);
    requestRenderRef.current?.();
  };

  useEffect(() => {
    if (!sky.oceanOnly || controlsOpen) return;
    const returnToDesk = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector('[aria-modal="true"]')) {
        changeSky({ oceanOnly: false });
        skyButtonRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", returnToDesk);
    return () => window.removeEventListener("keydown", returnToDesk);
  }, [sky.oceanOnly, controlsOpen]);

  // Dismiss sky & cloud popover on Escape or outside pointer click
  useEffect(() => {
    if (!controlsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setControlsOpen(false);
        skyButtonRef.current?.focus({ preventScroll: true });
      }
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
      if (nextCloud) {
        cloudRef.current = nextCloud;
        setCloudPreset(nextCloud);
      }
      if (nextSea) {
        seaRef.current = nextSea;
        setSeaState(nextSea);
      }
      selectMood(nextMood);
    };
    return () => {
      delete window.__VAPOR_SEASIDE_SET__;
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const guard = { cancelled: false };
    let activeCleanup: (() => void) | null = null;
    const bootStart = performance.now();
    // Integrate a wind clock so changing the sea never teleports cloud banks.
    // Holding the timeline freezes the entire sky while the sea keeps moving.
    let cloudSeconds = 5.35;
    let previousStatic = true;
    const currentScene = (dtMs: number, still: boolean) => {
      // This clock advances only on frames the renderer accepts. A background
      // tab, reduced motion, or GPU backpressure must not skip a sunset.
      const clock = skyClock.current;
      if (still !== previousStatic) {
        previousStatic = still;
        overrideRevisionRef.current += 1;
        setStaticSky(still);
      }
      if (clock.playing && !still && dtMs > 0) {
        const seconds = advanceTwilight(clock.seconds, dtMs);
        skyClock.current = { ...clock, seconds };
        if (twilightLabel(seconds) !== twilightLabel(clock.seconds)
          || twilightWeather(seconds) !== twilightWeather(clock.seconds)) setSky(skyClock.current);
        const slider = sliderRef.current;
        if (slider && slider.valueAsNumber !== twilightSlider(seconds)) syncSlider(seconds);
      }
      const mood = moodRef.current;
      const frame = mood === "day" || mood === "night" ? undefined
        : sampler.sample(skyClock.current.seconds);
      const scene = buildCuratedSeasideScene(mood, cloudRef.current, seaRef.current, frame, clock.cycling);
      const wind = scene.params.windSpeedMps;
      const wavePace = 0.56 + Math.min(0.42, Math.max(0, wind - 4.5) * 0.024);
      const simDt = still ? 0 : Math.min(dtMs, 50) * 0.001 * wavePace;
      // Slow the drift of all three cloud decks independently of the waves.
      if (!clock.cycling || clock.playing) cloudSeconds += simDt * (0.65 + wind * 0.08) * 0.3;
      return { ...scene, simDt };
    };

    const startWebGl2 = async () => {
      if (guard.cancelled) return;
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: false,
          powerPreference: "default",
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
      const rendererStr = dbgInfo
        ? String(glProbe.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL))
        : String(glProbe.getParameter(glProbe.RENDERER) ?? "");
      const isSoftwareGl = isSoftwareRendererLabel(rendererStr);

      const reducedMotionMql =
        typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)")
          : null;
      let reducedMotion = reducedMotionMql?.matches ?? false;
      const buildGovernor = (forReducedMotion: boolean) => {
        const env = readBrowserRenderEnvironment({
          reducedMotion: forReducedMotion,
          isSoftwareRenderer: isSoftwareGl,
        });
        return new AdaptiveFrameGovernor({
          initialTier: detectInitialRenderTier(env),
          isSoftwareRenderer: isSoftwareGl,
          surface: "stage3d",
        });
      };
      let governor = buildGovernor(reducedMotion);
      const initialTier = governor.initialTier;

      const resolveDpr = () => {
        const b = getStage3dTierBudget(governor.tier, isSoftwareGl);
        return Math.min(window.devicePixelRatio || (isSoftwareGl ? 0.5 : 1), b.maxDpr);
      };

      let dpr = resolveDpr();
      const pixelW = Math.max(64, Math.round(initW * dpr));
      const pixelH = Math.max(64, Math.round(initH * dpr));

      renderer.setPixelRatio(dpr);
      renderer.setSize(initW, initH, false);
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      describeCanvas(renderer.domElement, skyClock.current.oceanOnly);
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.cursor = "grab";
      renderer.domElement.style.touchAction = "none";

      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      let contextLost = false;
      let rafId = 0;
      let oneShotRafId = 0;
      const stopLoop = () => {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      let curatedScene = currentScene(0, reducedMotion || governor.tier === "static");
      let syncedOverrideRev = overrideRevisionRef.current;

      // Chunk heavy startup work across yields so hero scrolling and clicks stay responsive.
      if (!(await yieldToMain(guard))) {
        renderer.dispose();
        return;
      }

      const fftParams = (p: LeonidaOceanParams) =>
        toFftEngineParams(isSoftwareGl ? { ...p, fftSize: 64 } : p);
      const fftEngine = new OceanFftGpuEngine(renderer, fftParams(curatedScene.params));
      const pdeEngine = new OceanPdeGpuEngine(renderer, isSoftwareGl ? 64 : 128);
      const atmosEngine = new SkyAtmosphereGpuEngine(renderer);

      if (!(await yieldToMain(guard))) {
        fftEngine.dispose();
        pdeEngine.dispose();
        atmosEngine.dispose();
        renderer.dispose();
        return;
      }

      // On software WebGL (SwiftShader/llvmpipe), skip the heavy 3D-volume MRT Cloud Lab bake
      // and use the built-in Hillaire + compact volumetric cloud sky to avoid multi-second stalls.
      // Create `cloudLab` first so `skipViewportTargets` is only true when `cloudLab` succeeded;
      // otherwise `LEONIDA_SKY_FRAG` needs `cloudEngine.cloudViewRT` populated.
      const useCloudLab = !isSoftwareGl;
      const compactVolumes = isSoftwareGl || initialTier === "low";
      const cloudLab = useCloudLab
        ? createVolumetricClouds(renderer, initialTier === "high" ? "high" : "low", false, { twilight: true })
        : null;

      if (!(await yieldToMain(guard))) {
        cloudLab?.dispose();
        fftEngine.dispose();
        pdeEngine.dispose();
        atmosEngine.dispose();
        renderer.dispose();
        return;
      }

      const cloudEngine = new VolumetricCloudsGpuEngine(renderer, pixelW, pixelH, {
        initialFormation: curatedScene.params.cloudFormation,
        shapeSize: compactVolumes ? 32 : 48,
        detailSize: compactVolumes ? 16 : 24,
        weatherSize: compactVolumes ? 128 : 192,
        envWidth: compactVolumes ? 192 : 256,
        envHeight: compactVolumes ? 96 : 128,
        skipViewportTargets: Boolean(cloudLab),
        twilight: true,
      });
      // The constructor's default is 72%. Honor the adapter budget on
      // the first draw too, before the first ResizeObserver notification.
      cloudEngine.resize(pixelW, pixelH, getStage3dTierBudget(initialTier, isSoftwareGl).cloudQuality);
      const postPipeline = new LeonidaPostPipeline(renderer, pixelW, pixelH);

      if (!(await yieldToMain(guard))) {
        cloudLab?.dispose();
        postPipeline.dispose();
        cloudEngine.dispose();
        fftEngine.dispose();
        pdeEngine.dispose();
        atmosEngine.dispose();
        renderer.dispose();
        return;
      }

      const bathResult = generateBathymetryTextureData(curatedScene.params, compactVolumes ? 64 : 128);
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
      const camera = new THREE.PerspectiveCamera(frameFov(initW / initH), initW / initH, 0.2, 4200);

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
        ...cloudEngine.twilightUniforms,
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
        uSpectral: { value: false },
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
              uniform bool uSpectral;
              varying vec2 vUv;
              void main() {
                vec3 srgb = texture2D(uCloudSkyTex, vUv).rgb;
                if (uSpectral) {
                  vec3 encoded = srgb * srgb;
                  gl_FragColor = vec4(encoded / max(vec3(0.002), 1.0 - encoded), 1.0);
                  return;
                }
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
            defines: { SEASIDE_TWILIGHT: 1 },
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

      const oceanGeo = buildRadialOceanGeometry(compactVolumes ? 72 : 120, compactVolumes ? 96 : 160);
      const oceanUniforms = {
        ...cloudEngine.twilightUniforms,
        uCloudProjection: { value: new THREE.Vector3() },
        ...sharedFogUniforms,
        uDisp0: { value: null as THREE.Texture | null },
        uDisp1: { value: null as THREE.Texture | null },
        uDisp2: { value: null as THREE.Texture | null },
        uDeriv0: { value: null as THREE.Texture | null },
        uDeriv1: { value: null as THREE.Texture | null },
        uDeriv2: { value: null as THREE.Texture | null },
        uPdeTex: { value: pdeEngine.getTexture() },
        uBathymetryTex: { value: bathTex },
        uSkyEnvTex: { value: cloudEngine.skyEnvRT.texture as THREE.Texture },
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
        defines: { SEASIDE_TWILIGHT: 1 },
        fragmentShader: LEONIDA_OCEAN_FRAG,
        uniforms: oceanUniforms,
      });
      const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
      oceanMesh.frustumCulled = false;
      oceanMesh.renderOrder = 2;
      scene.add(oceanMesh);

      if (!(await yieldToMain(guard))) {
        skyGeo.dispose();
        skyMat.dispose();
        starGeo.dispose();
        starMat.dispose();
        oceanGeo.dispose();
        oceanMat.dispose();
        bathTex.dispose();
        cloudLab?.dispose();
        postPipeline.dispose();
        cloudEngine.dispose();
        fftEngine.dispose();
        pdeEngine.dispose();
        atmosEngine.dispose();
        renderer.dispose();
        return;
      }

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

      const woodTex = buildSeasideWoodTextures(compactVolumes);
      const tableGeo = createBeveledTableGeometry(12.2, 0.22, DESK_DEPTH);
      const tableMat = new THREE.MeshStandardMaterial({
        map: woodTex.colorTex,
        bumpMap: woodTex.bumpTex,
        bumpScale: 0.018,
        roughness: 0.72,
        metalness: 0.03,
      });
      const tableMesh = new THREE.Mesh(tableGeo, tableMat);
      tableMesh.position.set(0, DESK_Y - 0.11, DESK_BACK + DESK_DEPTH / 2);
      deskGroup.add(tableMesh);

      const macbook = buildMacBookPro(screenTexture, "dark");
      const updateSkyReflections = addSkyReflections(macbook.group);
      macbook.group.position.set(0, DESK_Y, 0.35);
      deskGroup.add(macbook.group);

      if (!(await yieldToMain(guard))) {
        macbook.dispose();
        screenTexture.dispose();
        woodTex.dispose();
        tableGeo.dispose();
        tableMat.dispose();
        skyGeo.dispose();
        skyMat.dispose();
        starGeo.dispose();
        starMat.dispose();
        oceanGeo.dispose();
        oceanMat.dispose();
        bathTex.dispose();
        cloudLab?.dispose();
        postPipeline.dispose();
        cloudEngine.dispose();
        fftEngine.dispose();
        pdeEngine.dispose();
        atmosEngine.dispose();
        renderer.dispose();
        return;
      }

      // Refractive water tumbler + GPU dispersive caustics resting on bare walnut to the left of the laptop
      const glassInitDir = new THREE.Vector3(0.35, 0.52, -0.78).normalize();
      const glass = buildGlassWithCaustics(
        glassInitDir,
        isSoftwareGl || initialTier !== "high" ? "low" : "high",
        true,
      );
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

      if (!(await yieldToMain(guard))) {
        glass.dispose();
        macbook.dispose();
        screenTexture.dispose();
        woodTex.dispose();
        tableGeo.dispose();
        tableMat.dispose();
        skyGeo.dispose();
        skyMat.dispose();
        starGeo.dispose();
        starMat.dispose();
        oceanGeo.dispose();
        oceanMat.dispose();
        bathTex.dispose();
        cloudLab?.dispose();
        postPipeline.dispose();
        cloudEngine.dispose();
        fftEngine.dispose();
        pdeEngine.dispose();
        atmosEngine.dispose();
        renderer.dispose();
        return;
      }

      let lastScreenRev = initialScreenScene.revisionKey;
      let screenElapsedMs = 1800;
      let mounted = true;
      let dragging = false;
      let lastPtrX = 0;
      let lastPtrY = 0;
      let yawDeg = 0;
      let pitchDeg = 10.5;
      let targetYawDeg = 0;
      let targetPitchDeg = 10.5;
      let lastNow = performance.now();
      let lastRenderNow = Number.NaN;
      let simTimeSec = 4.2;
      let frames = 0;
      let statWindowStart = performance.now();
      let firstFrameReported = false;
      let consecutiveErrors = 0;

      const scheduleOneShot = () => {
        if (!mounted || contextLost || oneShotRafId) return;
        oneShotRafId = requestAnimationFrame(() => {
          oneShotRafId = 0;
          if (!mounted || contextLost) return;
          safeRenderFrame(16);
        });
      };

      const repaintScreenNow = () => {
        if (!mounted) return;
        const evaluated = FLEET_SCENARIO.evaluate(screenElapsedMs % FLEET_SCENARIO.durationMs);
        renderSceneToCanvas(screenCanvas, evaluated, MAC_THEME);
        screenTexture.needsUpdate = true;
        lastScreenRev = evaluated.revisionKey;
        if (reducedMotion || governor.tier === "static") scheduleOneShot();
      };
      void preloadMacArtwork("dark").then(repaintScreenNow);
      const fontSpec = `500 11px ${VAPOR_FONT_FAMILY}`;
      if (typeof document !== "undefined" && document.fonts && !document.fonts.check(fontSpec)) {
        void document.fonts.load(fontSpec).then(repaintScreenNow, () => {});
      }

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
        if (reducedMotion || governor.tier === "static") {
          yawDeg = targetYawDeg;
          pitchDeg = targetPitchDeg;
          scheduleOneShot();
        }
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
        if (!mounted || contextLost) return;
        const w = Math.max(container.clientWidth || 1280, 64);
        const h = Math.max(container.clientHeight || 640, 64);
        const budget = getStage3dTierBudget(governor.tier, isSoftwareGl);
        const curDpr = resolveDpr();
        dpr = curDpr;
        const pw = Math.max(64, Math.round(w * curDpr));
        const ph = Math.max(64, Math.round(h * curDpr));
        renderer.setPixelRatio(curDpr);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = frameFov(camera.aspect);
        camera.updateProjectionMatrix();
        cloudEngine.resize(pw, ph, budget.cloudQuality);
        postPipeline.resize(pw, ph);
        skyUniforms.uViewportSize.value.set(pw, ph);
        starUniforms.uPixelRatio.value = curDpr;
        if (reducedMotion || governor.tier === "static") scheduleOneShot();
      };

      const resizeObserver = new ResizeObserver(syncSize);
      resizeObserver.observe(container);

      let pausedGap = false;
      let inViewport = true;
      let io: IntersectionObserver | null = null;
      if (typeof IntersectionObserver !== "undefined") {
        io = new IntersectionObserver(
          (entries) => {
            const visibleNow = entries.some((entry) => entry.isIntersecting);
            if (!visibleNow || !inViewport) pausedGap = true;
            inViewport = visibleNow;
          },
        );
        io.observe(container);
      }
      const onVisibilityChange = () => {
        pausedGap = true;
      };
      document.addEventListener("visibilitychange", onVisibilityChange);

      const publishTelemetry = (fps: number) => {
        window.__VAPOR_SEASIDE_TELEMETRY__ = {
          fps,
          backend: "webgl2",
          tier: governor.tier,
          pausedByWatchdog: governor.pausedByWatchdog,
          ...skyTelemetry(curatedScene),
          oceanOnly: skyClock.current.oceanOnly,
          cloudPreset: cloudRef.current,
          seaLabel: curatedScene.seaLabel,
          cloudFormation: curatedScene.params.cloudFormation,
          scenarioPhase: FLEET_SCENARIO.evaluate(screenElapsedMs).phaseLabel,
        };
      };

      const renderFrame = (dtMs: number) => {
        if (contextLost || renderer.getContext().isContextLost()) return;
        const still = reducedMotion || governor.tier === "static";
        curatedScene = currentScene(dtMs, still);
        const weatherChanged = syncedOverrideRev !== overrideRevisionRef.current;
        syncedOverrideRev = overrideRevisionRef.current;
        dtMs = Math.min(50, dtMs);
        const twilight = curatedScene.twilight;
        const oceanOnly = skyClock.current.oceanOnly;
        if (!firstFrameReported || weatherChanged) describeCanvas(renderer.domElement, oceanOnly);
        deskGroup.visible = !oceanOnly;
        updateSkyReflections(twilight);

        const budget = getStage3dTierBudget(governor.tier, isSoftwareGl);
        const p =
          budget.cloudQuality === "fast"
            ? { ...curatedScene.params, cloudQuality: "fast" as const }
            : curatedScene.params;
        const { simDt } = curatedScene;
        simTimeSec += simDt;

        if (!reducedMotion && governor.tier !== "static") {
          screenElapsedMs = (screenElapsedMs + dtMs) % FLEET_SCENARIO.durationMs;
        }
        const screenScene = FLEET_SCENARIO.evaluate(screenElapsedMs);
        if (!oceanOnly && screenScene.revisionKey !== lastScreenRev) {
          renderSceneToCanvas(screenCanvas, screenScene, MAC_THEME);
          screenTexture.needsUpdate = true;
          lastScreenRev = screenScene.revisionKey;
        }

        yawDeg += (targetYawDeg - yawDeg) * Math.min(1, dtMs * 0.012);
        pitchDeg += (targetPitchDeg - pitchDeg) * Math.min(1, dtMs * 0.012);
        const view = seasideCamera(camera.aspect, yawDeg, pitchDeg, oceanOnly);
        camera.position.set(...view.position);
        camera.lookAt(...view.target);
        camera.updateMatrixWorld();

        const atmosDirty = !twilight && atmosEngine.update(p);
        cloudEngine.update(
          camera,
          p,
          twilight ? cloudSeconds : simTimeSec,
          atmosEngine.skyViewRT.texture,
          atmosEngine.transmittanceRT.texture,
          atmosDirty || weatherChanged,
          {
            twilight,
            skipViewportPass: Boolean(cloudLab),
            envRefreshInterval: budget.envRefreshInterval,
            envMaxSteps: isSoftwareGl ? 12 : 18,
          },
        );

        if (fftEngine.supported) {
          fftEngine.update(simTimeSec, simDt, fftParams(p));
        }
        if (simDt > 0 && p.rainAmount > 0.02) {
          pdeEngine.step(simTimeSec, simDt, 0, p.rainAmount);
        }

        const baseSolar = evaluateSolarState(p);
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
        const [cwx, cwz] = cloudEngine.getWindOffset(twilight ? cloudSeconds : simTimeSec, p);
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

        oceanUniforms.uSkyEnvTex.value = twilight ? skyUniforms.uCloudViewTex.value : cloudEngine.skyEnvRT.texture;
        oceanUniforms.uCloudProjection.value.set(
          camera.projectionMatrix.elements[0]!, camera.projectionMatrix.elements[5]!, cloudLab ? 1 : 0,
        );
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

        const isNight = solar.nightFactor > 0.55;
        const sunUp = Math.max(0, Math.min(1, (solar.sunElevationDeg + 4) / 18));
        const kbBacklight = Math.max(0, Math.min(1, (4.5 - solar.sunElevationDeg) / 9.0));
        const exposureLin = solar.autoExposureGain * Math.pow(2, p.exposureEv);
        const expInv = 1 / Math.max(exposureLin, 0.18);
        const targetDisplayGain = Math.min(4.8, Math.max(0.58, 0.94 * expInv));
        macbook.screenMat.color.setScalar(targetDisplayGain);
        macbook.setLighting(kbBacklight, 0.35 + kbBacklight * 0.65, "#7aa2f7");

        const lightDir = isNight ? solar.moonDir : solar.sunDir;
        keyLight.position.set(lightDir[0] * 18, Math.max(3, lightDir[1] * 18), lightDir[2] * 18 + 4);
        if (twilight) {
          keyLight.color.setRGB(...twilight.sunshine);
          keyLight.intensity = 1.65;
          hemiLight.color.setRGB(...twilight.ambient);
          hemiLight.groundColor.setRGB(...twilight.bounce);
          // Three's diffuse irradiance is divided by π when shaded.
          hemiLight.intensity = 2.1 * Math.PI;
          screenFillLight.intensity = .75;
        } else if (isNight) {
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

        const glassKeyColor: readonly [number, number, number] = isNight
          ? [0.46, 0.64, 0.98]
          : [1.0, 0.95 - solar.twilightFactor * 0.28, 0.88 - solar.twilightFactor * 0.48];
        const glassKeyIntensity = isNight
          ? 0.42 + solar.moonIllumination * 0.72
          : (1.95 + sunUp * 1.15) * (1 - p.rainAmount * 0.52);
        if (!oceanOnly) glass.update(
          renderer,
          simTimeSec,
          Math.max(0.28, (1 - p.cloudCoverage * 0.35) * (1 - p.rainAmount * 0.6)),
          {
            keyLightDir: [lightDir[0], Math.max(0.22, lightDir[1]), lightDir[2]],
            keyLightIntensity: twilight ? glassKeyIntensity * twilight.sunshine[0] : glassKeyIntensity,
            keyLightColor: twilight?.sunshine ?? glassKeyColor,
            seaside: twilight ? { ambient: twilight.ambient, horizon: twilight.horizon, tableBackZ: DESK_BACK } : undefined,
            gustStrength: Math.min(1, p.windSpeedMps / 14),
          },
          exposureLin,
        );

        oceanUniforms.uCamXZ.value.set(camera.position.x, camera.position.z);

        if (cloudLab) {
          cloudLightVec.set(lightDir[0], lightDir[1], lightDir[2]).normalize();
          cloudMoonVec.set(solar.moonDir[0], solar.moonDir[1], solar.moonDir[2]).normalize();
          cloudLab.render(renderer, camera, {
            twilight,
            resetHistory: weatherChanged,
            preset: cloudRef.current,
            seed: curatedScene.seed,
            lightDir: cloudLightVec,
            moonDir: cloudMoonVec,
            moonSunDir: cloudMoonSunVec,
            poleDir: cloudPoleVec,
            celToWorld: eqToLocalMat,
            rig: curatedScene.cloudRig,
            nightFactor: solar.nightFactor,
            darkClarity: curatedScene.darkClarity,
            windSpeed: p.windSpeedMps,
            seconds: twilight ? cloudSeconds : simTimeSec,
          });
          cloudQuadUniforms.uCloudSkyTex.value = cloudLab.outputTexture;
          cloudQuadUniforms.uExposureLin.value = exposureLin;
          cloudQuadUniforms.uSpectral.value = !!twilight;
        } else {
          skyMesh.position.copy(camera.position);
        }

        renderer.setRenderTarget(postPipeline.sceneRT);
        renderer.clear();
        renderer.render(scene, camera);
        postPipeline.render({ ...p, rainAmount: 0 }, simTimeSec, yawDeg, !!twilight);

        publishWaveFrame(curatedScene, simTimeSec, yawDeg, pitchDeg, syncedOverrideRev, weatherChanged || dragging);

        if (weatherChanged) {
          publishTelemetry(still ? 0 : window.__VAPOR_SEASIDE_TELEMETRY__?.fps || 60);
        }

        if (!firstFrameReported) {
          firstFrameReported = true;
          if (mounted) setStageReady(true);
          const gpuRenderer = rendererStr || "webgl2";
          publishTelemetry(reducedMotion || governor.tier === "static" ? 0 : getStage3dTierBudget(governor.tier, isSoftwareGl).targetFps);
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

      const safeRenderFrame = (dtMs: number): number => {
        const t0 = performance.now();
        try {
          renderFrame(dtMs);
          consecutiveErrors = 0;
        } catch {
          consecutiveErrors += 1;
          if (consecutiveErrors >= 3) {
            governor.reportFatalGpuEvent();
            stopLoop();
            void trackEvent("landing_stage_error", { stage_type: "laptop-by-sea", reason: "webgl-render-error" });
            if (mounted) setWebglFallback(true);
          }
          return 0;
        }
        return performance.now() - t0;
      };

      const startLoop = () => {
        if (!mounted || reducedMotion || governor.tier === "static" || contextLost || rafId) return;
        lastNow = performance.now();
        statWindowStart = lastNow;
        frames = 0;
        pausedGap = true;
        const tick = (now: number) => {
          if (!mounted || reducedMotion || governor.tier === "static" || contextLost) {
            rafId = 0;
            return;
          }
          rafId = requestAnimationFrame(tick);
          lastNow = now;
          if (!inViewport || document.hidden) {
            pausedGap = true;
            return;
          }

          const budget = getStage3dTierBudget(governor.tier, isSoftwareGl);
          if (budget.targetFps <= 0) {
            stopLoop();
            return;
          }
          const targetIntervalMs = 1000 / budget.targetFps;
          const elapsedSinceRender = Number.isFinite(lastRenderNow) ? now - lastRenderNow : Infinity;
          if (!dragging && elapsedSinceRender < targetIntervalMs - 1) return;

          const prevRender = lastRenderNow;
          const wasGap = pausedGap;
          pausedGap = false;
          lastRenderNow = now;
          const workMs = safeRenderFrame(wasGap ? 0 : Math.min(Math.max(elapsedSinceRender, 1), 120));
          const frameDeltaMs = !wasGap && Number.isFinite(prevRender) ? now - prevRender : 0;
          const step = governor.recordFrame(workMs, frameDeltaMs, targetIntervalMs);
          if (step.tierChanged) {
            syncSize();
            publishTelemetry(frames);
          }
          if (step.shouldPause) {
            stopLoop();
            scheduleOneShot();
            publishTelemetry(0);
            return;
          }

          if (wasGap) {
            statWindowStart = now;
            frames = 1;
            return;
          }
          frames += 1;
          const statElapsed = now - statWindowStart;
          if (statElapsed >= 1000) {
            publishTelemetry(Math.round((frames * 1000) / Math.max(statElapsed, 1)));
            frames = 0;
            statWindowStart = now;
          }
        };
        rafId = requestAnimationFrame(tick);
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
        pausedGap = true;
        stopLoop();
        void trackEvent("webgl_context_lost", { stage_type: "laptop-by-sea" });
      };
      const onContextRestored = () => {
        contextLost = false;
        pausedGap = true;
        scheduleOneShot();
        if (!reducedMotion && governor.tier !== "static") startLoop();
      };
      renderer.domElement.addEventListener("webglcontextlost", onContextLost);
      renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

      const onReducedMotionChange = (e: MediaQueryListEvent) => {
        reducedMotion = e.matches;
        governor = buildGovernor(reducedMotion);
        pausedGap = true;
        syncSize();
        if (reducedMotion || governor.tier === "static") {
          stopLoop();
          scheduleOneShot();
        } else {
          startLoop();
        }
      };
      reducedMotionMql?.addEventListener?.("change", onReducedMotionChange);

      requestRenderRef.current = () => {
        if (reducedMotion || governor.tier === "static") {
          scheduleOneShot();
        }
      };

      safeRenderFrame(0);
      if (!reducedMotion && governor.tier !== "static") {
        startLoop();
      }

      activeCleanup = () => {
        mounted = false;
        requestRenderRef.current = null;
        stopLoop();
        cancelAnimationFrame(oneShotRafId);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        reducedMotionMql?.removeEventListener?.("change", onReducedMotionChange);
        io?.disconnect();
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
        renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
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

    // Prefer native Apple Metal via WebGPU (async pipeline compile + GPU backpressure + adaptive governor).
    void (async () => {
      if (!(await prepareTwilight(() => yieldToMain(guard)))) return;
      const reducedMotionMql =
        typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)")
          : null;
      let reducedMotion = reducedMotionMql?.matches ?? false;
      const buildMetalGovernor = (forReducedMotion: boolean) => {
        const env = readBrowserRenderEnvironment({ reducedMotion: forReducedMotion });
        return new AdaptiveFrameGovernor({
          initialTier: detectInitialRenderTier(env),
          isSoftwareRenderer: false,
          surface: "stage3d",
        });
      };
      let governor = buildMetalGovernor(reducedMotion);
      const initialTier = governor.initialTier;
      const initialBudget = getStage3dTierBudget(initialTier, false);

      const initW = Math.max(container.clientWidth || 1280, 64);
      const initH = Math.max(container.clientHeight || 640, 64);
      // A still frame gets no detail back from temporal accumulation. Spend
      // a little more per shot on WebGPU when reduced motion is requested.
      const resolveMetalDpr = () =>
        Math.min(window.devicePixelRatio || 1, reducedMotion ? 1 : getStage3dTierBudget(governor.tier, false).maxDpr);
      const cloudScale = (tier: RenderTier, base: number) =>
        reducedMotion || tier === "high" ? 0.65 : tier === "balanced" ? 0.5 : base;
      let dpr = resolveMetalDpr();
      const metalCanvas = document.createElement("canvas");
      metalCanvas.width = Math.max(64, Math.round(initW * dpr));
      metalCanvas.height = Math.max(64, Math.round(initH * dpr));
      describeCanvas(metalCanvas, skyClock.current.oceanOnly);
      metalCanvas.style.display = "block";
      metalCanvas.style.width = "100%";
      metalCanvas.style.height = "100%";
      metalCanvas.style.cursor = "grab";
      metalCanvas.style.touchAction = "none";

      let metalLost = false;
      let fallbackTriggered = false;
      const metalBootGuard = {
        get cancelled() {
          return guard.cancelled || metalLost || fallbackTriggered;
        },
      };
      const triggerWebGlFallback = () => {
        if (guard.cancelled || fallbackTriggered) return;
        fallbackTriggered = true;
        activeCleanup?.();
        activeCleanup = null;
        void startWebGl2();
      };

      const metalEngine = await WebGpuMetalOceanEngine.create(
        metalCanvas,
        metalCanvas.width,
        metalCanvas.height,
        [CANVAS_WIDTH, CANVAS_HEIGHT],
        {
          cloudScale: cloudScale(initialTier, initialBudget.cloudScale),
          causticIntervalSec: initialBudget.causticIntervalSec,
          enableReadbacks: initialBudget.enableReadbacks,
          maxInFlightFrames: 2,
          onDeviceLost: () => {
            metalLost = true;
            void trackEvent("webgl_context_lost", { stage_type: "laptop-by-sea-webgpu-metal" });
            triggerWebGlFallback();
          },
        },
      );

      if (metalBootGuard.cancelled) {
        metalEngine?.dispose();
        return;
      }

      if (!metalEngine) {
        await startWebGl2();
        return;
      }

      container.innerHTML = "";
      container.appendChild(metalCanvas);

      if (!(await yieldToMain(metalBootGuard))) {
        metalEngine.dispose();
        return;
      }

      // Build CAD MacBook Air + teak ledge once, extract into native Metal GPUBuffers
      const screenCanvas = document.createElement("canvas");
      screenCanvas.width = CANVAS_WIDTH;
      screenCanvas.height = CANVAS_HEIGHT;
      const initialScreen = FLEET_SCENARIO.evaluate(1800);
      renderSceneToCanvas(screenCanvas, initialScreen, MAC_THEME);
      metalEngine.uploadScreenCanvas(screenCanvas);

      const dummyScreenTex = new THREE.CanvasTexture(screenCanvas);
      const deskGroup = new THREE.Group();
      const woodTex = buildSeasideWoodTextures(initialTier === "low");
      const tableGeo = createBeveledTableGeometry(12.2, 0.22, DESK_DEPTH);
      const tableMat = new THREE.MeshStandardMaterial({
        map: woodTex.colorTex,
        bumpMap: woodTex.bumpTex,
        bumpScale: 0.018,
        roughness: 0.72,
        metalness: 0.03,
      });
      const tableMesh = new THREE.Mesh(tableGeo, tableMat);
      tableMesh.position.set(0, DESK_Y - 0.11, DESK_BACK + DESK_DEPTH / 2);
      deskGroup.add(tableMesh);

      const macbook = buildMacBookPro(dummyScreenTex, "dark");
      macbook.group.position.set(0, DESK_Y, 0.35);
      deskGroup.add(macbook.group);

      if (!(await yieldToMain(metalBootGuard))) {
        macbook.dispose();
        dummyScreenTex.dispose();
        woodTex.dispose();
        tableGeo.dispose();
        tableMat.dispose();
        metalEngine.dispose();
        return;
      }

      const extracted = extractMetalMeshesFromGroup(deskGroup, macbook.screenMat, tableMat);
      metalEngine.setMeshes(extracted.meshes);
      metalEngine.setGlassConfig({
        position: SEASIDE_GLASS_POS,
        scale: SEASIDE_GLASS_SCALE,
        tableZ: [DESK_BACK, DESK_BACK + DESK_DEPTH],
      });

      if (!(await yieldToMain(metalBootGuard))) {
        macbook.dispose();
        dummyScreenTex.dispose();
        woodTex.dispose();
        tableGeo.dispose();
        tableMat.dispose();
        metalEngine.dispose();
        return;
      }

      let mounted = true;
      let screenElapsedMs = 1800;
      let lastScreenRev = initialScreen.revisionKey;
      let rafId = 0;
      let oneShotRafId = 0;
      let consecutiveErrors = 0;
      let curatedScene = currentScene(0, reducedMotion || governor.tier === "static");
      let syncedOverrideRev = overrideRevisionRef.current;
      let yawDeg = 0;
      let targetYawDeg = 0;
      let pitchDeg = 10.5;
      let targetPitchDeg = 10.5;
      let dragging = false;
      let lastPointerX = 0;
      let lastPointerY = 0;
      let simTimeSec = 4.2;
      let lastNow = performance.now();
      let lastRenderNow = Number.NaN;
      let frames = 0;
      let statWindowStart = performance.now();
      let firstReported = false;

      const stopLoop = () => {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      const scheduleOneShot = () => {
        if (!mounted || metalLost || oneShotRafId) return;
        oneShotRafId = requestAnimationFrame(() => {
          oneShotRafId = 0;
          if (!mounted || metalLost) return;
          safeRenderMetalFrame(16, true);
        });
      };

      const repaintScreen = () => {
        if (!mounted || metalLost) return;
        const nextScene = FLEET_SCENARIO.evaluate(screenElapsedMs % FLEET_SCENARIO.durationMs);
        renderSceneToCanvas(screenCanvas, nextScene, MAC_THEME);
        metalEngine.uploadScreenCanvas(screenCanvas);
        lastScreenRev = nextScene.revisionKey;
        if (reducedMotion || governor.tier === "static") scheduleOneShot();
      };
      const refreshKeyboardLegends = () => {
        if (!mounted || metalLost || !extracted.keyboardCanvases) return;
        metalEngine.refreshTexturesByTag("keyboard", extracted.keyboardCanvases);
        if (reducedMotion || governor.tier === "static") scheduleOneShot();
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
        void document.fonts.ready.then(() => {
          window.setTimeout(refreshKeyboardLegends, 120);
        });
      }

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
        if (reducedMotion || governor.tier === "static") {
          yawDeg = targetYawDeg;
          pitchDeg = targetPitchDeg;
          scheduleOneShot();
        }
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

      const syncMetalSize = () => {
        if (!mounted || metalLost) return;
        const w = Math.max(container.clientWidth || 1280, 64);
        const h = Math.max(container.clientHeight || 640, 64);
        const budget = getStage3dTierBudget(governor.tier, false);
        dpr = resolveMetalDpr();
        const pw = Math.max(64, Math.round(w * dpr));
        const ph = Math.max(64, Math.round(h * dpr));
        if (metalCanvas.width !== pw || metalCanvas.height !== ph) {
          metalCanvas.width = pw;
          metalCanvas.height = ph;
        }
        metalEngine.setQualityOptions({
          cloudScale: cloudScale(governor.tier, budget.cloudScale),
          causticIntervalSec: budget.causticIntervalSec,
          enableReadbacks: budget.enableReadbacks,
          deferResize: true,
        });
        metalEngine.resize(pw, ph);
        if (reducedMotion || governor.tier === "static") scheduleOneShot();
      };

      const resizeObserver = new ResizeObserver(syncMetalSize);
      resizeObserver.observe(container);

      let metalPausedGap = false;
      let inViewport = true;
      const io =
        typeof IntersectionObserver !== "undefined"
          ? new IntersectionObserver((entries) => {
              const visibleNow = entries[0]?.isIntersecting ?? true;
              if (!visibleNow || !inViewport) metalPausedGap = true;
              inViewport = visibleNow;
            })
          : null;
      io?.observe(container);
      const onMetalVisibilityChange = () => {
        metalPausedGap = true;
      };
      document.addEventListener("visibilitychange", onMetalVisibilityChange);

      const publishMetalTelemetry = (fps: number) => {
        const mt = metalEngine.getTelemetry();
        window.__VAPOR_SEASIDE_TELEMETRY__ = {
          fps,
          backend: "webgpu-metal",
          tier: governor.tier,
          pausedByWatchdog: governor.pausedByWatchdog,
          gpuUs: mt.gpuUs,
          occupiedCloudBricks: mt.occupiedCloudBricks,
          ...skyTelemetry(curatedScene),
          oceanOnly: skyClock.current.oceanOnly,
          cloudPreset: cloudRef.current,
          seaLabel: curatedScene.seaLabel,
          cloudFormation: curatedScene.params.cloudFormation,
          scenarioPhase: FLEET_SCENARIO.evaluate(screenElapsedMs).phaseLabel,
        };
      };

      const renderMetalFrame = (dtMs: number, force = false): boolean => {
        if (metalLost) return false;
        if (!force && !metalEngine.canAcceptFrame()) return false;
        const still = reducedMotion || governor.tier === "static";
        curatedScene = currentScene(dtMs, still);
        const weatherChanged = syncedOverrideRev !== overrideRevisionRef.current;
        syncedOverrideRev = overrideRevisionRef.current;
        dtMs = Math.min(50, dtMs);
        const twilight = curatedScene.twilight;
        const oceanOnly = skyClock.current.oceanOnly;
        if (!firstReported || weatherChanged) describeCanvas(metalCanvas, oceanOnly);

        simTimeSec += curatedScene.simDt;

        if (!reducedMotion && governor.tier !== "static") {
          screenElapsedMs = (screenElapsedMs + dtMs) % FLEET_SCENARIO.durationMs;
        }
        const screenScene = FLEET_SCENARIO.evaluate(screenElapsedMs);
        if (!oceanOnly && screenScene.revisionKey !== lastScreenRev) {
          renderSceneToCanvas(screenCanvas, screenScene, MAC_THEME);
          metalEngine.uploadScreenCanvas(screenCanvas);
          lastScreenRev = screenScene.revisionKey;
        }

        yawDeg += (targetYawDeg - yawDeg) * Math.min(1, dtMs * 0.012);
        pitchDeg += (targetPitchDeg - pitchDeg) * Math.min(1, dtMs * 0.012);

        const moodRig = curatedScene.cloudRig;
        const submitted = metalEngine.render(
          curatedScene.params,
          seasideCamera(metalCanvas.width / metalCanvas.height, yawDeg, pitchDeg, oceanOnly),
          simTimeSec,
          {
            twilight, oceanOnly, resetHistory: weatherChanged,
            curatedSunDir: curatedScene.sunDir,
            curatedMoonDir: curatedScene.moonDir,
            curatedMoonIllumination: 0.82,
            curatedNightFactor: curatedScene.mood.nightFactor,
            curatedTwilightFactor: curatedScene.mood.twilightFactor,
            curatedExposureGain: curatedScene.mood.exposureGain,
            cloudLabPreset: cloudRef.current,
            cloudLabSeconds: twilight ? cloudSeconds : undefined,
            cloudLabSeed: curatedScene.seed,
            cloudLabDirect: [moodRig.direct[0], moodRig.direct[1], moodRig.direct[2]],
            cloudLabSky: [moodRig.sky[0], moodRig.sky[1], moodRig.sky[2]],
            cloudLabBounce: [moodRig.bounce[0], moodRig.bounce[1], moodRig.bounce[2]],
            cloudLabRays: moodRig.rays,
            cloudLabHaze: moodRig.haze * moodRig.mist,
            cloudLabHalo: moodRig.halo,
            bypassBackpressure: force,
          },
        );
        if (!submitted) return false;

        publishWaveFrame(curatedScene, simTimeSec, yawDeg, pitchDeg, syncedOverrideRev, weatherChanged || dragging);

        if (weatherChanged) {
          publishMetalTelemetry(still ? 0 : window.__VAPOR_SEASIDE_TELEMETRY__?.fps || 60);
        }

        if (!firstReported) {
          firstReported = true;
          if (mounted) setStageReady(true);
          publishMetalTelemetry(
            reducedMotion || governor.tier === "static"
              ? 0
              : getStage3dTierBudget(governor.tier, false).targetFps,
          );
          void trackEvent("landing_stage_loaded", {
            stage_type: "laptop-by-sea-webgpu-metal",
            load_ms: Math.round(performance.now() - bootStart),
            webgl_renderer: metalEngine.caps.backendLabel.slice(0, 120),
            weather_matched: false,
            cloud_formation: curatedScene.params.cloudFormation,
            hour_local: Number(curatedScene.params.timeOfDayHours.toFixed(1)),
          });
        }
        return true;
      };

      const safeRenderMetalFrame = (dtMs: number, force = false): { workMs: number; submitted: boolean } => {
        const t0 = performance.now();
        try {
          const submitted = renderMetalFrame(dtMs, force);
          consecutiveErrors = 0;
          return { workMs: performance.now() - t0, submitted };
        } catch {
          consecutiveErrors += 1;
          if (consecutiveErrors >= 3) {
            metalLost = true;
            stopLoop();
            triggerWebGlFallback();
          }
          return { workMs: 0, submitted: false };
        }
      };

      const startLoop = () => {
        if (!mounted || reducedMotion || governor.tier === "static" || metalLost || rafId) return;
        lastNow = performance.now();
        statWindowStart = lastNow;
        frames = 0;
        metalPausedGap = true;
        const tick = (now: number) => {
          if (!mounted || reducedMotion || governor.tier === "static" || metalLost) {
            rafId = 0;
            return;
          }
          rafId = requestAnimationFrame(tick);
          lastNow = now;
          if (!inViewport || document.hidden) {
            metalPausedGap = true;
            return;
          }

          const budget = getStage3dTierBudget(governor.tier, false);
          if (budget.targetFps <= 0) {
            stopLoop();
            return;
          }
          const targetIntervalMs = 1000 / budget.targetFps;
          const elapsedSinceRender = Number.isFinite(lastRenderNow) ? now - lastRenderNow : Infinity;
          if (!dragging && elapsedSinceRender < targetIntervalMs - 1) return;

          const prevRender = lastRenderNow;
          const wasGap = metalPausedGap;
          const { workMs, submitted } = safeRenderMetalFrame(wasGap ? 0 : Math.min(Math.max(elapsedSinceRender, 1), 120));
          if (!submitted) return;
          metalPausedGap = false;
          lastRenderNow = now;

          const frameDeltaMs = !wasGap && Number.isFinite(prevRender) ? now - prevRender : 0;
          const step = governor.recordFrame(workMs, frameDeltaMs, targetIntervalMs);
          if (step.tierChanged) {
            syncMetalSize();
            publishMetalTelemetry(frames);
          }
          if (step.shouldPause) {
            stopLoop();
            scheduleOneShot();
            publishMetalTelemetry(0);
            return;
          }

          if (wasGap) {
            statWindowStart = now;
            frames = 1;
            return;
          }
          frames += 1;
          const statElapsed = now - statWindowStart;
          if (statElapsed >= 1000) {
            publishMetalTelemetry(Math.round((frames * 1000) / Math.max(statElapsed, 1)));
            frames = 0;
            statWindowStart = now;
          }
        };
        rafId = requestAnimationFrame(tick);
      };

      const onReducedMotionChange = (e: MediaQueryListEvent) => {
        reducedMotion = e.matches;
        governor = buildMetalGovernor(reducedMotion);
        metalPausedGap = true;
        syncMetalSize();
        if (reducedMotion || governor.tier === "static") {
          stopLoop();
          scheduleOneShot();
        } else {
          startLoop();
        }
      };
      reducedMotionMql?.addEventListener?.("change", onReducedMotionChange);

      requestRenderRef.current = () => {
        if (reducedMotion || governor.tier === "static") {
          scheduleOneShot();
        }
      };

      // Render warm initial frame (plus a second temporal frame under static/reduced motion)
      safeRenderMetalFrame(0, true);
      if (reducedMotion || governor.tier === "static") {
        scheduleOneShot();
      } else {
        startLoop();
      }

      activeCleanup = () => {
        mounted = false;
        requestRenderRef.current = null;
        stopLoop();
        cancelAnimationFrame(oneShotRafId);
        document.removeEventListener("visibilitychange", onMetalVisibilityChange);
        reducedMotionMql?.removeEventListener?.("change", onReducedMotionChange);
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
      guard.cancelled = true;
      activeCleanup?.();
    };
  }, [sampler]);

  if (webglFallback) return poster;

  const air = twilightWeather(sky.seconds);
  const inTwilight = moodId !== "day" && moodId !== "night";
  const weather = TWILIGHT_WEATHER[air]!.name;
  const phase = twilightLabel(sky.seconds);
  const marker = moodId === "night" ? "#93c5fd" : moodId === "day" ? "#38bdf8"
    : phase === "Blue Hour" ? "#93c5fd" : phase === "Violet Dusk" || phase === "First Light" ? "#c4b5fd"
    : phase === "Golden Hour" || phase === "Amber Light" || phase === "Morning Light" ? "#fbbf24" : "#fda4af";
  const activeMood = SEASIDE_MOODS.find((m) => m.id === moodId) ?? SEASIDE_MOODS[2]!;
  const activeCloudLabel = SEASIDE_CLOUD_OPTIONS.find((c) => c.id === cloudPreset)?.label ?? "Cumulus";
  const activeSeaLabel = SEA_STATE_OPTIONS.find((s) => s.id === seaState)?.label ?? "Calm";

  return (
    <div className="seaside-stage" aria-busy={!stageReady}>
      <div ref={mountRef} style={{ width: "100%", height: "100%" }} />
      {!stageReady && poster}
      <div
        className="seaside-hud"
        ref={controlsGroupRef}
        role="group"
        aria-label="Seaside atmosphere"
      >
        <button
          type="button"
          className="btn btn-compact seaside-trigger"
          aria-expanded={controlsOpen}
          ref={skyButtonRef}
          aria-controls="seaside-sky-controls"
          onClick={() => setControlsOpen(v => !v)}
          title={`Explore twilight, clouds and sea · ${activeCloudLabel} · ${activeSeaLabel} Sea`}
        >
          <i aria-hidden="true" style={{ background: marker }} />
          {sky.cycling ? phase : activeMood.phaseLabel}
          {inTwilight ? ` · ${weather}` : ` · ${activeCloudLabel}`}
          {sky.oceanOnly && " · Ocean view"}
          <span aria-hidden="true">{controlsOpen ? "▴" : "▾"}</span>
        </button>
        {controlsOpen && (
          <div
            id="seaside-sky-controls"
            className="seaside-panel"
            role="region"
            aria-label="Seaside mood, clouds and sea controls"
          >
            <div className="seaside-set seaside-time" role="group" aria-label="Twilight">
              <span>Twilight · Sunset to sunrise</span>
              {!staticSky && (
                <button
                  type="button"
                  className="btn btn-compact"
                  aria-label={sky.playing ? "Pause twilight" : "Play twilight"}
                  onClick={() => setCycle(skyClock.current.seconds, !sky.playing)}
                >
                  {sky.playing ? "Pause" : "Play"}
                </button>
              )}
              <input
                ref={sliderRef}
                type="range"
                aria-label="Twilight"
                aria-valuetext={describeTwilight(skyClock.current.seconds)}
                min={0}
                max={TWILIGHT_SLIDER_MAX}
                step={0.1}
                defaultValue={twilightSlider(skyClock.current.seconds)}
                onChange={e => setCycle(air * TWILIGHT_SECONDS + e.currentTarget.valueAsNumber, false)}
              />
              <small ref={elapsedRef} aria-hidden="true">{elapsedTwilight(skyClock.current.seconds)}</small>
            </div>
            <div className="seaside-set seaside-air" role="group" aria-label="Atmosphere">
              <span>Atmosphere{inTwilight && ` · ${SKY_GUIDE[weather]}`}</span>
              {TWILIGHT_WEATHER.map((weather, index) => (
                <button
                  key={weather.name}
                  type="button"
                  className="btn btn-compact"
                  title={SKY_GUIDE[weather.name]}
                  aria-pressed={index === air && inTwilight}
                  onClick={() => setCycle(index * TWILIGHT_SECONDS + twilightTime(skyClock.current.seconds), sky.playing)}
                >
                  {weather.name}
                </button>
              ))}
            </div>
            <div className="seaside-set seaside-moods" role="group" aria-label="Mood">
              <span>Mood</span>
              {SEASIDE_MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="btn btn-compact"
                  aria-pressed={!sky.cycling && moodId === m.id}
                  onClick={() => selectMood(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="seaside-set seaside-clouds" role="group" aria-label="Clouds">
              <span>Clouds</span>
              {SEASIDE_CLOUD_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="btn btn-compact"
                  aria-pressed={cloudPreset === opt.id}
                  onClick={() => handleSetCloud(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="seaside-set seaside-sea" role="group" aria-label="Sea">
              <span>Sea</span>
              {SEA_STATE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="btn btn-compact"
                  aria-pressed={seaState === opt.id}
                  onClick={() => handleSetSeaState(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-compact seaside-view"
              aria-pressed={sky.oceanOnly}
              onClick={() => {
                changeSky({ oceanOnly: !sky.oceanOnly });
                setControlsOpen(false);
                skyButtonRef.current?.focus({ preventScroll: true });
              }}
            >
              {sky.oceanOnly ? "Return to desk" : "Ocean view"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default LaptopByTheSeaStage;
