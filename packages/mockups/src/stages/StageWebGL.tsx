// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState } from "react";
import * as THREE from "three";
import { getPhoneArtwork, getPhoneWallpaper } from "@vaportown/phonemock";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { computeCameraFraming } from "../webgl/camera-framing.js";
import type {
  CameraPreset,
  EvaluatedScene,
  TerminalTheme,
} from "../types.js";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  renderSceneToCanvas,
} from "../webgl/canvas-renderer.js";
import { preloadMacArtwork } from "../webgl/mac-desktop-artwork.js";
import { buildCoastalBirds } from "../webgl/coastal-birds.js";
import {
  DOLPHIN_SLOT_MS,
  HABITAT_STORAGE_KEY,
  HABITAT_VERSION,
  SHIP_SLOT_MS,
  WHALE_SLOT_MS,
  describeHabitat,
  habitatGrowth,
  newHabitat,
  parseHabitat,
  recordSighting,
  recordVisit,
  seaLifeAt,
  serializeHabitat,
  setTrait,
  storedHabitatVersion,
  type HabitatJournal,
  type HabitatState,
} from "../webgl/habitat.js";
import type { IslandLifeAssembly } from "../webgl/island-life.js";
import type {
  SingularityHudSnapshot,
  SingularityWorldAssembly,
} from "../webgl/singularity-world.js";
import { describeTown, type VillageReport } from "../webgl/village-report.js";
import { buildDappledStudioEnvironment } from "../webgl/dappled-light.js";
import { buildDeskIPhone } from "../webgl/desk-iphone.js";
import { buildCozyDeskProps } from "../webgl/desk-props.js";
import { buildGlassWithCaustics } from "../webgl/glass-caustics.js";
import { buildMacBookPro } from "../webgl/macbook-geometry.js";
import { buildOceanDeck } from "../webgl/ocean-deck.js";
import { CLOUD_PRESETS, CLOUD_PRESET_ORDER } from "../webgl/volumetric-clouds.js";
import {
  DEFAULT_CLOUD_PRESET,
  DEFAULT_CLOUD_SEED,
  DEFAULT_MOOD_ID,
  MOOD_BY_ID,
  MOOD_PRESETS,
  MS_PER_HOUR,
  SEA_STATE_PRESETS,
  evaluateMoodSeascape,
  isCloudPresetId,
  isMoodId,
  moodFromClockHour,
  type CloudPresetId,
  type MoodId,
  type SeaStatePreset,
  type SeascapeState,
} from "../webgl/seascape-sim.js";
import { buildVolumetricVapor } from "../webgl/volumetric-vapor.js";
import { buildWindTree } from "../webgl/wind-tree.js";
import { isTabActive, subscribeTabActivity } from "../use-stage-visibility.js";

export interface StageWebGLProps {
  readonly townOnly?: boolean | undefined;
  readonly scene: EvaluatedScene;
  readonly cameraPreset: CameraPreset;
  readonly hideCallout?: boolean | undefined;
  readonly onCameraPresetChange?: ((preset: CameraPreset) => void) | undefined;
  readonly theme: TerminalTheme;
  readonly className?: string | undefined;
}

interface PresetSpherical {
  readonly azimuth: number;
  readonly elevation: number;
  readonly distance: number;
}

type QualityTier = "low" | "high";

interface SeascapeTelemetry {
  readonly moodId: MoodId;
  readonly cloudPreset: CloudPresetId;
  readonly cloudSeed: number;
  readonly clockHour: number;
  readonly moonPhaseLabel: string;
  readonly screenGlowIntensity: number;
  readonly worldMs: number;
  readonly qualityTier: QualityTier;
  readonly birdActivity: number;
  readonly phaseLabel: string;
  readonly sunElevationDeg: number;
  readonly programs: number;
  readonly tideOffsetUnits: number;
  readonly keyboardBacklight: number;
  readonly emaFrameMs: number;
  readonly bioluminescence: number;
  readonly waterTurbulence: number;
  readonly dpr: number;
  readonly moonIllumination: number;
  readonly tideLabel: string;
  readonly windSpeedMps: number;
  readonly isSoftwareRenderer: boolean;
  readonly geometries: number;
  readonly formattedClock: string;
  readonly fogAmount: number;
  readonly triangles: number;
  readonly moonElevationDeg: number;
  readonly textures: number;
  readonly drawCalls: number;
}

declare global {
  interface Window {
    __VAPOR_SEASCAPE_TELEMETRY__?: SeascapeTelemetry;
    __VAPOR_SEASCAPE_SET__?: (
      moodOrHour: MoodId | number,
      seaPreset?: SeaStatePreset,
      cloudPreset?: CloudPresetId,
      cloudSeed?: number,
    ) => void;
    __VAPOR_SEASCAPE_DEBUG__?: {
      readonly setMood: (mood: MoodId, cloud?: CloudPresetId, seed?: number) => void;
      readonly setCloudPreset: (cloud: CloudPresetId, seed?: number) => void;
      /** Turns the closer view of Vapor Town on or off, without the transition. */
      readonly setSpyglass: (on: boolean) => void;
      /** Places the camera at an exact spherical pose around Vapor Town in City Orbit. */
      readonly setCityOrbitPose?: (azimuthRad: number, polarRad: number, distance: number, targetOffsetY?: number) => void;
      /** What is going on in town, once it has loaded. */
      readonly town: () => VillageReport | null;
      /** Simulates a GPU WebGL context loss via WEBGL_lose_context for resilience testing. */
      readonly simulateContextLoss?: () => void;
    };
    __VAPOR_SINGULARITY_DEBUG__?: {
      readonly setBeat: (beatIndex: number, progress?: number) => SingularityHudSnapshot | null;
      readonly next: () => SingularityHudSnapshot | null;
      readonly reset: () => SingularityHudSnapshot | null;
      readonly state: () => SingularityHudSnapshot | null;
    };
  }
}

const STUDIO_BG_HEX = "#c98b63";
const COMPACT_HUD_QUERY = "(max-width: 760px)";
// A visit is a page load, not a mount: coming back to the home page inside the
// app (or a development double-mount) is the same visit.
let visitRecordedThisLoad = false;
// The record as this page last knew it, so a remount still has it when storage is blocked.
let sessionHabitat: HabitatState | null = null;

const CAMERA_TARGET = new THREE.Vector3(0, 1.02, -0.58);
const COASTAL_DESK_TARGET = new THREE.Vector3(-0.36, 0.77, -0.58);
const COASTAL_DESK_DISTANCE = 5.4;
/** Roughly the middle of Vapor Town, until the town itself has loaded and says exactly. */
const TOWN_VIEW_CENTRE: readonly [number, number, number] = [139, -15, -252];
/** World-space bounding sphere around Pine Island & Vapor Town for direct click-to-orbit hit testing. */
const CITY_CLICK_SPHERE = new THREE.Sphere(new THREE.Vector3(142, -4, -268), 96);

type HudPanel = "sky" | "era" | "journal";

const CAMERA_PRESETS: Record<CameraPreset, PresetSpherical> = {
  hero: { azimuth: 0.0, elevation: 0.14, distance: 3.88 },
  isometric: { azimuth: 0.24, elevation: 0.22, distance: 4.35 },
  front: { azimuth: 0.0, elevation: 0.08, distance: 3.72 },
  side: { azimuth: -0.26, elevation: 0.16, distance: 4.25 },
};

let cachedSoftwareWebGL: boolean | null = null;

function getWebGLRendererString(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): string {
  try {
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    return String(
      (dbg
        ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER)) ?? "",
    );
  } catch {
    return "";
  }
}

function isSoftwareWebGL(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): boolean {
  return /swiftshader|llvmpipe|software|basic render|mesa offscreen/i.test(
    getWebGLRendererString(gl),
  );
}

function isLowPowerIntegratedGpu(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): boolean {
  return /intel\(r\) (uhd|hd|iris)|mali-g5|adreno \(tm\) [456]/i.test(
    getWebGLRendererString(gl),
  );
}

function detectQualityTier(softwareRenderer: boolean): QualityTier {
  if (softwareRenderer) return "low";
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "high";
  }
  const deviceMemory = (navigator as { deviceMemory?: number }).deviceMemory;
  const isNarrow = window.innerWidth < 768;
  const isLowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
  const isLowMemory = deviceMemory !== undefined && deviceMemory <= 4;
  const isCoarsePointer =
    window.matchMedia?.("(pointer: coarse)").matches ?? false;

  if (isNarrow || isLowCores || isLowMemory || isCoarsePointer) {
    return "low";
  }
  return "high";
}

function computePresetPosition(
  preset: CameraPreset,
  distanceScale: number,
  target: THREE.Vector3,
): THREE.Vector3 {
  const { azimuth, elevation, distance } = CAMERA_PRESETS[preset];
  const scaledDistance = distance * distanceScale;
  const cosEl = Math.cos(elevation);
  return new THREE.Vector3(
    target.x + Math.sin(azimuth) * cosEl * scaledDistance,
    target.y + Math.sin(elevation) * scaledDistance,
    target.z + Math.cos(azimuth) * cosEl * scaledDistance,
  );
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const HUD_PILL = {
  appearance: "none",
  fontSize: "11px",
  fontWeight: 500,
  padding: "3px 7px",
  borderRadius: "9999px",
  cursor: "pointer",
  lineHeight: 1.3,
  whiteSpace: "nowrap",
} as const;

function calloutToneColor(
  tone: "accent" | "ok" | "warn",
  theme: TerminalTheme,
): string {
  switch (tone) {
    case "ok":
      return theme.ok;
    case "warn":
      return theme.warn;
    case "accent":
      return theme.accent;
  }
}

interface HudReadout {
  readonly moodId: MoodId;
  readonly cloudPreset: CloudPresetId;
  readonly moonPhaseLabel: string;
  readonly tideLabel: string;
  readonly backdropCssHex: string;
  readonly phaseLabel: string;
}

function localWorldMs(): number {
  const now = new Date();
  return now.getTime() - now.getTimezoneOffset() * 60_000;
}

function hudFromState(s: SeascapeState): HudReadout {
  return {
    moodId: s.moodId,
    cloudPreset: s.cloudPreset,
    phaseLabel: s.phaseLabel,
    tideLabel: s.tideLabel,
    moonPhaseLabel: s.moonPhaseLabel,
    backdropCssHex: s.backdropCssHex,
  };
}

interface WebGLController {
  readonly dispose: () => void;
  readonly singularityNextBeat: () => void;
  readonly setMood: (mood: MoodId) => void;
  readonly setCloudPreset: (cloud: CloudPresetId, seed?: number) => void;
  readonly setSpyglass: (on: boolean, instant?: boolean) => void;
  readonly zoomBy: (factor: number) => void;
  readonly updateTextureIfNeeded: (
    scene: EvaluatedScene,
    theme: TerminalTheme,
    force?: boolean,
  ) => void;
  readonly setSeaPreset: (sea: SeaStatePreset) => void;
  readonly applyTheme: (theme: TerminalTheme) => void;
  readonly singularityReset: () => void;
  readonly singularityJumpEra: (eraId: number) => void;
  readonly singularityCycleSpeed: () => void;
  readonly setPreset: (preset: CameraPreset) => void;
  readonly singularityTogglePause: () => void;
}

export function StageWebGL({
  scene,
  theme,
  cameraPreset,
  onCameraPresetChange,
  hideCallout = false,
  townOnly = false,
  className,
}: StageWebGLProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const safeBandRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<WebGLController | null>(null);

  const latestSceneRef = useRef<EvaluatedScene>(scene);
  const latestThemeRef = useRef<TerminalTheme>(theme);
  const latestPresetRef = useRef<CameraPreset>(cameraPreset);
  const onPresetChangeRef = useRef(onCameraPresetChange);

  latestSceneRef.current = scene;
  latestThemeRef.current = theme;
  latestPresetRef.current = cameraPreset;
  onPresetChangeRef.current = onCameraPresetChange;

  const [shouldInit, setShouldInit] = useState(false);
  const [glEpoch, setGlEpoch] = useState(0);
  const [hibernated, setHibernated] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const recoveryCountRef = useRef(0);
  const sessionStateRef = useRef<{
    moodId: MoodId;
    cloudPreset: CloudPresetId;
    cloudSeed: number;
    spyOn: boolean;
    cameraPos: [number, number, number] | null;
    targetPos: [number, number, number] | null;
    fov: number;
  }>({
    moodId: DEFAULT_MOOD_ID,
    cloudPreset: DEFAULT_CLOUD_PRESET,
    cloudSeed: DEFAULT_CLOUD_SEED,
    spyOn: false,
    cameraPos: null,
    targetPos: null,
    fov: 34,
  });

  const [moodId, setMoodIdState] = useState<MoodId>(DEFAULT_MOOD_ID);
  const [cloudPreset, setCloudPresetState] = useState<CloudPresetId>(DEFAULT_CLOUD_PRESET);
  const [cloudSeed, setCloudSeedState] = useState<number>(DEFAULT_CLOUD_SEED);
  const [seaPreset, setSeaPresetState] = useState<SeaStatePreset>("moderate");
  const [compactHud, setCompactHud] = useState<boolean>(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia?.(COMPACT_HUD_QUERY).matches ?? false),
  );
  const [journal, setJournal] = useState<HabitatJournal | null>(null);
  const [openPanel, setOpenPanel] = useState<HudPanel | null>(null);
  // True 3D City Orbit around Vapor Town & Pine Island (starts active in dedicated /town mode).
  const [spyglass, setSpyglass] = useState(townOnly);
  const [hoveringTown, setHoveringTown] = useState(false);
  const [townLine, setTownLine] = useState("Vapor Town");
  const [singularityHud, setSingularityHud] = useState<SingularityHudSnapshot | null>(null);
  const skyPanelId = useId();
  const eraPanelId = useId();
  const journalId = useId();
  const hudRef = useRef<HTMLDivElement | null>(null);
  const [hud, setHud] = useState<HudReadout>(() =>
    hudFromState(evaluateMoodSeascape(DEFAULT_MOOD_ID, 0, "auto", DEFAULT_CLOUD_PRESET, DEFAULT_CLOUD_SEED)),
  );

  const moodIdRef = useRef<MoodId>(moodId);
  moodIdRef.current = moodId;
  const cloudPresetRef = useRef<CloudPresetId>(cloudPreset);
  cloudPresetRef.current = cloudPreset;
  const cloudSeedRef = useRef<number>(cloudSeed);
  cloudSeedRef.current = cloudSeed;
  const seaPresetRef = useRef<SeaStatePreset>(seaPreset);
  seaPresetRef.current = seaPreset;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia(COMPACT_HUD_QUERY);
    const onChange = () => setCompactHud(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Escape closes any open HUD popover first, and only exits City Orbit when all popovers are closed.
  useEffect(() => {
    if (openPanel === null && !spyglass) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      if (openPanel !== null) {
        setOpenPanel(null);
      } else if (spyglass) {
        setSpyglass(false);
      }
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (openPanel === null) return;
      if (event.target instanceof Node && hudRef.current?.contains(event.target)) return;
      setOpenPanel(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [openPanel, spyglass]);

  useEffect(() => {
    if (shouldInit) return;
    const container = containerRef.current;
    if (!container) return;
    if (typeof IntersectionObserver === "undefined") {
      setShouldInit(true);
      return;
    }

    const proximityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          setShouldInit(true);
          proximityObserver.disconnect();
        }
      },
      { rootMargin: "320px 0px" },
    );
    proximityObserver.observe(container);

    return () => {
      proximityObserver.disconnect();
    };
  }, [hideCallout, shouldInit]);

  useEffect(() => {
    if (!hibernated) return;
    const tryWake = (): void => {
      if (!document.hidden && isTabActive()) {
        setHibernated(false);
        setGlEpoch((n) => n + 1);
      }
    };
    tryWake();
    document.addEventListener("visibilitychange", tryWake);
    const unsubscribe = subscribeTabActivity(() => {
      tryWake();
    });
    return () => {
      document.removeEventListener("visibilitychange", tryWake);
      unsubscribe();
    };
  }, [hibernated]);

  useEffect(() => {
    if (!shouldInit || hibernated) return;
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    setSceneReady(false);
    setCanvasReady(false);

    let qualityTier = detectQualityTier(cachedSoftwareWebGL ?? false);
    const tryCreateRenderer = (
      antialias: boolean,
      powerPreference: WebGLPowerPreference,
    ): {
      readonly renderer: THREE.WebGLRenderer;
      readonly gl: WebGLRenderingContext | WebGL2RenderingContext;
    } | null => {
      try {
        const candidate = new THREE.WebGLRenderer({
          canvas,
          antialias,
          alpha: false,
          powerPreference,
        });
        const ctx = candidate.getContext();
        if (!ctx || ctx.isContextLost()) {
          candidate.dispose();
          return null;
        }
        return { renderer: candidate, gl: ctx };
      } catch {
        return null;
      }
    };

    const created =
      tryCreateRenderer(qualityTier === "high", "high-performance") ??
      tryCreateRenderer(false, "default");

    if (!created) {
      if (document.hidden || !isTabActive()) {
        setHibernated(true);
        return;
      }
      if (recoveryCountRef.current < 5) {
        recoveryCountRef.current += 1;
        const retryDelay = Math.min(2500, 280 * Math.pow(2, recoveryCountRef.current - 1));
        const retryTimer = window.setTimeout(() => {
          setGlEpoch((n) => n + 1);
        }, retryDelay);
        return () => {
          window.clearTimeout(retryTimer);
        };
      }
      setWebglError("WebGL context could not be initialized.");
      return;
    }

    const { renderer, gl } = created;
    setWebglError(null);

    const softwareRenderer = isSoftwareWebGL(gl);
    cachedSoftwareWebGL = softwareRenderer;
    const lowPowerGpu = !softwareRenderer && isLowPowerIntegratedGpu(gl);
    if (softwareRenderer || lowPowerGpu) {
      qualityTier = "low";
    }
    const shadowMapSize = softwareRenderer ? 768 : qualityTier === "low" ? 1024 : 2048;
    const computeMaxDpr = (canvasWidth: number, canvasHeight: number): number => {
      const dprCap = lowPowerGpu
        ? 1.35
        : qualityTier === "low"
          ? 1.5
          : hideCallout && canvasWidth > 1280
            ? 1.5
            : 2;
      const base = Math.min(window.devicePixelRatio || 1, dprCap);
      // Keep SwiftShader's CPU pixel budget bounded when vertical bleed tallies the canvas.
      if (softwareRenderer && canvasHeight > 680) {
        return Math.max(0.25, +(base * Math.sqrt(660 / canvasHeight)).toFixed(3));
      }
      return base;
    };
    const initialRect = container.getBoundingClientRect();
    let maxDpr = computeMaxDpr(initialRect.width, initialRect.height);
    let currentDpr = maxDpr;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = softwareRenderer
      ? THREE.BasicShadowMap
      : THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(currentDpr);

    const threeScene = new THREE.Scene();
    threeScene.background = null;
    const sceneFog = new THREE.FogExp2(0xc98b63, 0.00095);
    threeScene.fog = sceneFog;

    // Studio Environment Map (modulated dynamically across day/night via environmentIntensity!)
    let envRenderTarget: THREE.WebGLRenderTarget | null = null;
    if (!gl.isContextLost()) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      threeScene.environment = envRenderTarget.texture;
      threeScene.environmentIntensity = 0.95;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    // Curated mood state. Optional query params (?seascapeMood=sunset&seascapeCloud=stratocumulus
    // or legacy ?seascapeHour=19.95) lock a deterministic scene for captures.
    let activeMood: MoodId = sessionStateRef.current.moodId;
    let activeCloud: CloudPresetId = sessionStateRef.current.cloudPreset;
    let activeSeed: number = sessionStateRef.current.cloudSeed;
    let isFrozen = false;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qMood = params.get("seascapeMood");
      const qHour = params.get("seascapeHour");
      const qCloud = params.get("seascapeCloud");
      const qSeed = params.get("seascapeSeed");
      if (qMood && isMoodId(qMood)) {
        activeMood = qMood;
        activeCloud = MOOD_BY_ID[qMood].defaultCloud;
        activeSeed = MOOD_BY_ID[qMood].defaultSeed;
        isFrozen = true;
      } else if (qHour !== null && Number.isFinite(Number(qHour))) {
        activeMood = moodFromClockHour(Number(qHour));
        activeCloud = MOOD_BY_ID[activeMood].defaultCloud;
        activeSeed = MOOD_BY_ID[activeMood].defaultSeed;
        isFrozen = true;
      }
      if (qCloud && isCloudPresetId(qCloud)) activeCloud = qCloud;
      if (qSeed !== null && Number.isFinite(Number(qSeed))) activeSeed = Number(qSeed) >>> 0;
      if (activeMood !== moodIdRef.current) setMoodIdState(activeMood);
      if (activeCloud !== cloudPresetRef.current) setCloudPresetState(activeCloud);
      if (activeSeed !== cloudSeedRef.current) setCloudSeedState(activeSeed);
      moodIdRef.current = activeMood;
      cloudPresetRef.current = activeCloud;
      cloudSeedRef.current = activeSeed;
    }
    const savedSession = sessionStateRef.current;

    let islandLife: IslandLifeAssembly | null = null;
    let singularityWorld: SingularityWorldAssembly | null = null;
    const getModernFactor = (): number =>
      singularityWorld ? clamp((singularityWorld.hudSnapshot().beatIndex - 12) / 14, 0, 1) : 0;
    let lastSingularityHudKey = "";
    const syncSingularityHud = (snap: SingularityHudSnapshot): void => {
      const key = `${snap.beatIndex}:${snap.paused ? 1 : 0}:${snap.speed}:${snap.dismissedCount}:${snap.completed ? 1 : 0}:${snap.wonderBanner ?? ""}`;
      if (key === lastSingularityHudKey) return;
      lastSingularityHudKey = key;
      setSingularityHud(snap);
    };
    // The visitor's record. Another tab may be writing it too, so every change
    // starts from what storage holds now; a record from a newer version of this
    // page is read but never written back, because this code would drop what it
    // does not know. Held hours used for inspection never count as a visit.
    let habitatWritable = true;
    let habitat: HabitatState = sessionHabitat ?? newHabitat(localWorldMs());
    const loadHabitat = (): HabitatState => {
      try {
        const raw = window.localStorage.getItem(HABITAT_STORAGE_KEY);
        if (raw === null) {
          habitatWritable = true;
          return habitat;
        }
        habitatWritable = storedHabitatVersion(raw) <= HABITAT_VERSION;
        return parseHabitat(raw, localWorldMs());
      } catch {
        return habitat;
      }
    };
    const publishHabitat = (): void => {
      setJournal(describeHabitat(habitat));
      islandLife?.setGrowth(habitatGrowth(habitat));
    };
    const changeHabitat = (change: (current: HabitatState) => HabitatState): void => {
      habitat = change(loadHabitat());
      sessionHabitat = habitat;
      if (habitatWritable) {
        try {
          window.localStorage.setItem(HABITAT_STORAGE_KEY, serializeHabitat(habitat));
        } catch {
          // Storage can be unavailable (private mode, quota): the island still runs.
        }
      }
      publishHabitat();
    };
    habitat = loadHabitat();
    if (!visitRecordedThisLoad && !isFrozen) {
      // Once per page load, however often the stage mounts.
      visitRecordedThisLoad = true;
      changeHabitat((current) => recordVisit(current, localWorldMs()));
    } else {
      setJournal(describeHabitat(habitat));
    }
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== HABITAT_STORAGE_KEY) return;
      habitat = loadHabitat();
      publishHabitat();
    };
    window.addEventListener("storage", onStorage);

    let sightingClock = 0;
    const noteSightings = (dt: number, state: SeascapeState): void => {
      sightingClock += dt;
      if (sightingClock < 1.5 || isFrozen || document.hidden) return;
      sightingClock = 0;
      const wMs = state.worldMs;
      const light = Math.max(state.daylightFactor, state.goldenHourFactor, state.twilightFactor * 0.6);
      const seenNow: Array<readonly [string, number]> = [];
      const life = seaLifeAt(wMs, light);
      if (islandLife) {
        if (life.whale) seenNow.push(["whale", Math.floor(wMs / WHALE_SLOT_MS)]);
        if (life.dolphins) seenNow.push(["dolphins", Math.floor(wMs / DOLPHIN_SLOT_MS)]);
        if (life.ship) {
          const x = life.ship.fromX + (life.ship.toX - life.ship.fromX) * life.ship.progress;
          if (x > -740 && x < -350) seenNow.push(["ship", Math.floor(wMs / SHIP_SLOT_MS)]);
        }
      }
      const town = islandLife?.townReport();
      if (town) {
        const townDay = Math.floor((wMs - 3.5 * MS_PER_HOUR) / (24 * MS_PER_HOUR));
        if (town.festival) seenNow.push(["festival", townDay]);
        else if (town.marketDay && town.outdoors >= 10) seenNow.push(["market", townDay]);
        if (town.boatsOut >= 2) seenNow.push(["fleet", townDay]);
      }
      const fresh = seenNow.filter(([kind, occurrence]) => habitat.traits[`seen.${kind}`] !== occurrence);
      if (fresh.length === 0) return;
      changeHabitat((current) => {
        let next = current;
        for (const [kind, occurrence] of fresh) {
          if (next.traits[`seen.${kind}`] === occurrence) continue;
          next = setTrait(recordSighting(next, kind, wMs), `seen.${kind}`, occurrence);
        }
        return next;
      });
    };

    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const evaluateNow = (): SeascapeState =>
      evaluateMoodSeascape(
        moodIdRef.current,
        elapsedSec,
        seaPresetRef.current,
        cloudPresetRef.current,
        cloudSeedRef.current,
      );

    let elapsedSec = 0;
    let latestSeascape: SeascapeState = evaluateNow();

    const keyDirVec = new THREE.Vector3(
      latestSeascape.keyLightDir[0],
      latestSeascape.keyLightDir[1],
      latestSeascape.keyLightDir[2],
    );
    const lastShadowKeyDir = keyDirVec.clone();

    const sunLight = new THREE.DirectionalLight(0xffbe76, 3.2);
    sunLight.position.copy(keyDirVec).multiplyScalar(110);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 230;
    sunLight.shadow.camera.left = -52;
    sunLight.shadow.camera.right = 52;
    sunLight.shadow.camera.top = 42;
    sunLight.shadow.camera.bottom = -36;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.06;
    sunLight.shadow.radius = 2.5;
    threeScene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0xa8bfe6, 0x7a573e, 0.95);
    threeScene.add(hemiLight);

    const fillLight = new THREE.DirectionalLight(0xdce9ff, 0.34);
    fillLight.position.set(60, 28, 35);
    threeScene.add(fillLight);

    // Camera + Always-On Locked-Zoom OrbitControls
    const measureFraming = (widthOverride?: number, heightOverride?: number) => {
      const containerRect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(widthOverride ?? containerRect.width));
      const h = Math.max(1, Math.round(heightOverride ?? containerRect.height));
      const safeBand = safeBandRef.current;
      let bleedTop = 0;
      let bleedBottom = 0;
      if (safeBand) {
        const bandRect = safeBand.getBoundingClientRect();
        bleedTop = Math.max(0, bandRect.top - containerRect.top);
        bleedBottom = Math.max(0, containerRect.bottom - bandRect.bottom);
      }
      return computeCameraFraming({
        canvasWidth: w,
        canvasHeight: h,
        bleedTop,
        bleedBottom,
      });
    };

    const cameraTarget = hideCallout ? COASTAL_DESK_TARGET : CAMERA_TARGET;
    const deskDistanceScale = hideCallout ? COASTAL_DESK_DISTANCE / CAMERA_PRESETS.hero.distance : 1;
    const initialFraming = measureFraming();
    let currentDistanceScale = initialFraming.distanceScale;
    const camera = new THREE.PerspectiveCamera(
      34,
      initialFraming.visibleAspect,
      0.15,
      2200,
    );
    const applyCameraProjection = (framing: ReturnType<typeof computeCameraFraming>): void => {
      camera.aspect = framing.visibleAspect;
      if (framing.hasViewOffset) {
        camera.setViewOffset(
          framing.canvasWidth,
          framing.visibleHeight,
          0,
          -framing.bleedTop,
          framing.canvasWidth,
          framing.canvasHeight,
        );
      } else {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
    };
    applyCameraProjection(initialFraming);
    camera.position.copy(
      computePresetPosition(latestPresetRef.current, currentDistanceScale * deskDistanceScale, cameraTarget),
    );
    renderer.setSize(initialFraming.canvasWidth, initialFraming.canvasHeight, false);

    const MIN_ORBIT_DISTANCE = 1.65;
    const MAX_ORBIT_DISTANCE = 15.0;

    const controls = new OrbitControls(camera, canvas);
    if ("cursorStyle" in controls) {
      (controls as unknown as { cursorStyle: string }).cursorStyle = "grab";
    }
    canvas.style.cursor = "grab";
    controls.enabled = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enableZoom = true;
    controls.zoomSpeed = 0.9;
    controls.minDistance = MIN_ORBIT_DISTANCE;
    controls.maxDistance = MAX_ORBIT_DISTANCE;
    controls.enablePan = false;
    controls.minAzimuthAngle = -0.75;
    controls.maxAzimuthAngle = 0.75;
    controls.minPolarAngle = Math.PI * 0.24;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.copy(cameraTarget);
    controls.update();

    const offscreenCanvas = document.createElement("canvas");
    offscreenCanvas.width = CANVAS_WIDTH;
    offscreenCanvas.height = CANVAS_HEIGHT;

    const canvasTexture = new THREE.CanvasTexture(offscreenCanvas);
    canvasTexture.colorSpace = THREE.SRGBColorSpace;
    canvasTexture.generateMipmaps = false;
    canvasTexture.minFilter = THREE.LinearFilter;
    canvasTexture.magFilter = THREE.LinearFilter;

    // Stage 0: Desk + centered MacBook Air 13.6" (with underlit keyboard & screen spill)
    const deskProps = buildCozyDeskProps();
    threeScene.add(deskProps.group);

    const macbook = buildMacBookPro(canvasTexture, latestThemeRef.current.mode);
    macbook.group.position.set(0, 0.04, 0.15);
    threeScene.add(macbook.group);
    const deskPhone = hideCallout ? buildDeskIPhone() : null;
    if (deskPhone) threeScene.add(deskPhone.group);

    let glass: ReturnType<typeof buildGlassWithCaustics> | null = null;
    let oceanDeck: ReturnType<typeof buildOceanDeck> | null = null;
    let coastalBirds: ReturnType<typeof buildCoastalBirds> | null = null;
    let volumetricVapor: ReturnType<typeof buildVolumetricVapor> | null = null;
    let studioEnv: ReturnType<typeof buildDappledStudioEnvironment> | null =
      null;
    let windTree: ReturnType<typeof buildWindTree> | null = null;

    const glassWorldPos = new THREE.Vector3(
      deskPhone ? -2.18 : -1.94,
      0.42,
      deskPhone ? 0.55 : -0.15,
    );

    // ---- 360° City Orbit & Direct Click-on-Town Hit Detection ---------------
    const HERO_FOV = 34;
    const CITY_FOV = 40;
    const CITY_MIN_ORBIT_DISTANCE = 28;
    const CITY_MAX_ORBIT_DISTANCE = 440;

    let spyOn = false;
    let inCityLimits = false;
    let townLineClock = 0;
    let lastTownLine = "";
    const deskSavedPos = camera.position.clone();
    const cityCentre = new THREE.Vector3();
    const cityArrivalPos = new THREE.Vector3();

    let lastModernSent = -1;
    const syncModernization = (force = false): void => {
      const m = getModernFactor();
      if (!force && Math.abs(m - lastModernSent) <= 0.005) return;
      lastModernSent = m;
      (islandLife as unknown as { setModernization?: (v: number) => void } | null)?.setModernization?.(m);
      (oceanDeck as unknown as { setModernization?: (v: number) => void } | null)?.setModernization?.(m);
    };

    const computeCityPose = (): void => {
      const centre = islandLife?.townReport().centre ?? TOWN_VIEW_CENTRE;
      const m = getModernFactor();
      cityCentre.set(centre[0], centre[1] + 8 + m * 16, centre[2]);
      cityArrivalPos.set(
        centre[0] - (44 + m * 16),
        centre[1] + (34 + m * 16),
        centre[2] + (110 + m * 44),
      );
    };

    const applyOrbitLimits = (cityMode: boolean): void => {
      inCityLimits = cityMode;
      if (cityMode) {
        controls.minAzimuthAngle = -Infinity;
        controls.maxAzimuthAngle = Infinity;
        controls.minPolarAngle = Math.PI * 0.08;
        controls.maxPolarAngle = Math.PI * 0.485;
        controls.minDistance = CITY_MIN_ORBIT_DISTANCE;
        controls.maxDistance = CITY_MAX_ORBIT_DISTANCE;
      } else {
        controls.minAzimuthAngle = -0.75;
        controls.maxAzimuthAngle = 0.75;
        controls.minPolarAngle = Math.PI * 0.24;
        controls.maxPolarAngle = Math.PI * 0.49;
        controls.minDistance = MIN_ORBIT_DISTANCE;
        controls.maxDistance = MAX_ORBIT_DISTANCE;
      }
    };

    let lastShowDesk = !townOnly;
    const syncDeskVisibility = (): boolean => {
      const showDesk = !townOnly && camera.position.z > -42;
      macbook.group.visible = showDesk;
      deskProps.group.visible = showDesk;
      if (deskPhone) deskPhone.group.visible = showDesk;
      if (glass) glass.group.visible = showDesk;
      if (studioEnv) studioEnv.group.visible = showDesk;
      if (windTree) windTree.group.visible = showDesk;
      if (showDesk !== lastShowDesk) {
        lastShowDesk = showDesk;
        renderer.shadowMap.needsUpdate = true;
      }
      return showDesk;
    };

    if (savedSession.cameraPos !== null && savedSession.targetPos !== null) {
      spyOn = townOnly ? true : savedSession.spyOn;
      applyOrbitLimits(spyOn);
      controls.target.set(
        savedSession.targetPos[0],
        savedSession.targetPos[1],
        savedSession.targetPos[2],
      );
      camera.position.set(
        savedSession.cameraPos[0],
        savedSession.cameraPos[1],
        savedSession.cameraPos[2],
      );
      camera.fov = savedSession.fov;
      camera.updateProjectionMatrix();
      controls.update();
      syncDeskVisibility();
    } else if (townOnly) {
      spyOn = true;
      applyOrbitLimits(true);
      computeCityPose();
      camera.position.copy(cityArrivalPos);
      controls.target.copy(cityCentre);
      camera.fov = CITY_FOV;
      camera.updateProjectionMatrix();
      controls.update();
      syncDeskVisibility();
    }

    let cameraFlight: {
      mode: "to-city" | "to-desk";
      fromPos: THREE.Vector3;
      fromTarget: THREE.Vector3;
      fromFov: number;
      toPos: THREE.Vector3;
      toTarget: THREE.Vector3;
      toFov: number;
      progress: number;
    } | null = null;

    const saveSessionSnapshot = (): void => {
      const pos = cameraFlight ? cameraFlight.toPos : camera.position;
      const tgt = cameraFlight ? cameraFlight.toTarget : controls.target;
      const fov = cameraFlight ? cameraFlight.toFov : camera.fov;
      sessionStateRef.current = {
        moodId: moodIdRef.current,
        cloudPreset: cloudPresetRef.current,
        cloudSeed: cloudSeedRef.current,
        spyOn,
        cameraPos: [pos.x, pos.y, pos.z],
        targetPos: [tgt.x, tgt.y, tgt.z],
        fov,
      };
    };

    const pointerRaycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const foregroundOccluders: THREE.Object3D[] = [macbook.group, deskProps.group];
    if (deskPhone) foregroundOccluders.push(deskPhone.group);
    const rayHitsTown = (clientX: number, clientY: number): boolean => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return false;
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      camera.updateMatrixWorld();
      pointerRaycaster.setFromCamera(pointerNdc, camera);
      if (!pointerRaycaster.ray.intersectsSphere(CITY_CLICK_SPHERE)) return false;
      // Never trigger town hover/fly-in through the foreground MacBook, desk, phone, or glass.
      pointerRaycaster.near = camera.near;
      pointerRaycaster.far = 16;
      const hitForeground =
        pointerRaycaster.intersectObjects(foregroundOccluders, true).length > 0 ||
        (glass !== null && pointerRaycaster.intersectObject(glass.group, true).length > 0);
      pointerRaycaster.far = Infinity;
      return !hitForeground;
    };

    let townTapDown: { id: number; x: number; y: number; timeMs: number } | null = null;
    let lastHoverTown = false;
    const clearTownHover = (): void => {
      if (!lastHoverTown) return;
      lastHoverTown = false;
      setHoveringTown(false);
    };

    const onTownPointerDown = (e: PointerEvent): void => {
      if (spyOn || (e.pointerType === "mouse" && e.button !== 0)) return;
      townTapDown = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        timeMs: performance.now(),
      };
    };

    const onTownPointerMove = (e: PointerEvent): void => {
      if (townTapDown && townTapDown.id === e.pointerId) {
        if (Math.hypot(e.clientX - townTapDown.x, e.clientY - townTapDown.y) >= 6) {
          townTapDown = null;
        }
        clearTownHover();
        return;
      }
      if (spyOn || e.pointerType !== "mouse") {
        clearTownHover();
        return;
      }
      const hits = rayHitsTown(e.clientX, e.clientY);
      if (hits !== lastHoverTown) {
        lastHoverTown = hits;
        setHoveringTown(hits);
      }
    };

    const onTownPointerUp = (e: PointerEvent): void => {
      if (!townTapDown || townTapDown.id !== e.pointerId) return;
      const down = townTapDown;
      townTapDown = null;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const elapsed = performance.now() - down.timeMs;
      if (!spyOn && moved < 6 && elapsed < 450 && rayHitsTown(e.clientX, e.clientY)) {
        clearTownHover();
        setOpenPanel(null);
        setSpyglass(true);
      }
    };

    const onTownPointerCancel = (e: PointerEvent): void => {
      if (townTapDown?.id === e.pointerId) {
        townTapDown = null;
      }
      clearTownHover();
    };

    canvas.addEventListener("pointerdown", onTownPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onTownPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onTownPointerUp, { passive: true });
    canvas.addEventListener("pointerleave", clearTownHover, { passive: true });
    canvas.addEventListener("pointercancel", onTownPointerCancel, { passive: true });

    let presetTweenTarget: THREE.Vector3 | null = null;
    let isVisible = true;
    let tabActive = isTabActive();
    let rafId: number | null = null;
    let stageRafId: number | null = null;
    let lastTimeMs = 0;
    let lastWorldWallMs = performance.now();
    let contextLost = false;
    let intentionalRelease = false;
    let shadowElapsed = 0;
    let snapshotElapsed = 0;
    let emaFrameMs = 16.6;
    let dprEvalElapsed = 0;
    let lastDprStepDownSec = -100;
    let disposed = false;
    let lastUploadedKey = "";
    let stopPhoneArtworkWatch: (() => void) | undefined;
    let lastTextureUploadMs = -1000;
    let pendingTextureUpload = false;
    let lastTelemetryPublishMs = -1000;
    let lastHudKey = "";
    let sceneAssembled = false;
    let completeFrameRendered = false;
    let completeFrameAtMs = 0;
    let needsImmediateRender = true;
    let lastSoftwareRenderMs = -1000;

    const publishTelemetry = (s: SeascapeState): void => {
      if (typeof window === "undefined") return;
      lastTelemetryPublishMs = performance.now();
      window.__VAPOR_SEASCAPE_TELEMETRY__ = {
        moodId: s.moodId,
        cloudPreset: s.cloudPreset,
        cloudSeed: s.cloudSeed,
        qualityTier,
        isSoftwareRenderer: softwareRenderer,
        dpr: currentDpr,
        emaFrameMs: +emaFrameMs.toFixed(2),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        programs: renderer.info.programs?.length ?? 0,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        worldMs: s.worldMs,
        clockHour: +s.clockHour.toFixed(3),
        formattedClock: s.formattedClock,
        phaseLabel: s.phaseLabel,
        moonPhaseLabel: s.moonPhaseLabel,
        fogAmount: s.fogAmount,
        sunElevationDeg: s.sunElevationDeg,
        moonElevationDeg: s.moonElevationDeg,
        moonIllumination: s.moonIllumination,
        tideLabel: s.tideLabel,
        tideOffsetUnits: s.tideOffsetUnits,
        windSpeedMps: s.windSpeedMps,
        waterTurbulence: s.waterTurbulence,
        keyboardBacklight: s.keyboardBacklight,
        screenGlowIntensity: s.screenGlowIntensity,
        bioluminescence: s.bioluminescence,
        birdActivity: s.birdActivity,
      };
    };

    const applySeascapeToLights = (s: SeascapeState, forceHud = false): void => {
      keyDirVec.set(s.keyLightDir[0], s.keyLightDir[1], s.keyLightDir[2]);
      sunLight.position.copy(keyDirVec).multiplyScalar(110);
      sunLight.color.setRGB(s.keyLightColor[0], s.keyLightColor[1], s.keyLightColor[2]);
      sunLight.intensity = s.keyLightIntensity;

      if (keyDirVec.distanceToSquared(lastShadowKeyDir) > 1.2e-5) {
        lastShadowKeyDir.copy(keyDirVec);
        shadowElapsed = 0;
        renderer.shadowMap.needsUpdate = true;
      }

      hemiLight.color.setRGB(s.hemiSkyColor[0], s.hemiSkyColor[1], s.hemiSkyColor[2]);
      hemiLight.groundColor.setRGB(
        s.hemiGroundColor[0],
        s.hemiGroundColor[1],
        s.hemiGroundColor[2],
      );
      hemiLight.intensity = s.hemiIntensity;

      fillLight.color.setRGB(s.fillLightColor[0], s.fillLightColor[1], s.fillLightColor[2]);
      fillLight.intensity = s.fillLightIntensity;

      sceneFog.color.setRGB(s.fogColor[0], s.fogColor[1], s.fogColor[2]);
      sceneFog.density = s.fogDensity;

      renderer.toneMappingExposure = s.toneMappingExposure;
      // Scale RoomEnvironment IBL naturally so night scenes aren't washed out by studio daylight!
      threeScene.environmentIntensity = 0.24 + 0.82 * (1 - s.nightFactor * 0.82);

      macbook.setLighting(
        s.keyboardBacklight,
        s.screenGlowIntensity,
        latestThemeRef.current.accent,
      );

      const nextHudKey = `${s.moodId}|${s.cloudPreset}|${s.phaseLabel}|${s.tideLabel}`;
      if (forceHud || nextHudKey !== lastHudKey) {
        lastHudKey = nextHudKey;
        setHud(hudFromState(s));
      }
      if (forceHud) {
        publishTelemetry(s);
      }
    };

    const stopLoop = (): void => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTimeMs = 0;
    };

    const tick = (nowMs: number): void => {
      rafId = null;
      if (disposed || contextLost || gl.isContextLost() || !isVisible || !tabActive || document.hidden) return;

      if (
        softwareRenderer &&
        completeFrameRendered &&
        !needsImmediateRender &&
        nowMs - lastSoftwareRenderMs < 260
      ) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      needsImmediateRender = false;
      lastSoftwareRenderMs = nowMs;

      const hasPrev = lastTimeMs !== 0;
      const rawDeltaMs = hasPrev ? nowMs - lastTimeMs : 16.6;
      const dt = hasPrev ? clamp(rawDeltaMs / 1000, 0.001, 0.05) : 1 / 60;
      lastTimeMs = nowMs;
      elapsedSec += dt;

      const wallDeltaMs = Math.max(0, nowMs - lastWorldWallMs);
      lastWorldWallMs = nowMs;

      latestSeascape = evaluateNow();
      applySeascapeToLights(latestSeascape);

      // Dynamic frame-time governor (non-oscillating adaptive DPR scaler with 8s cooldown)
      if (hasPrev) {
        const frameMs = clamp(rawDeltaMs, 4, 100);
        emaFrameMs = emaFrameMs * 0.92 + frameMs * 0.08;
        dprEvalElapsed += dt;
        if (dprEvalElapsed >= 1.5) {
          dprEvalElapsed = 0;
          if (emaFrameMs > 22.0 && currentDpr > 1.0) {
            currentDpr = Math.max(1.0, +(currentDpr - 0.25).toFixed(2));
            lastDprStepDownSec = elapsedSec;
            renderer.setPixelRatio(currentDpr);
          } else if (
            emaFrameMs < 9.5 &&
            currentDpr < maxDpr &&
            elapsedSec - lastDprStepDownSec >= 8.0
          ) {
            currentDpr = Math.min(maxDpr, +(currentDpr + 0.15).toFixed(2));
            renderer.setPixelRatio(currentDpr);
          }
        }
      }

      if (cameraFlight !== null) {
        cameraFlight.progress = Math.min(1, cameraFlight.progress + dt / 0.88);
        const p = cameraFlight.progress;
        const ease = p * p * (3 - 2 * p);
        controls.target.lerpVectors(cameraFlight.fromTarget, cameraFlight.toTarget, ease);
        camera.position.lerpVectors(cameraFlight.fromPos, cameraFlight.toPos, ease);
        camera.position.y += Math.sin(Math.PI * ease) * 16;
        camera.lookAt(controls.target);
        const nextFov = cameraFlight.fromFov + (cameraFlight.toFov - cameraFlight.fromFov) * ease;
        if (Math.abs(camera.fov - nextFov) > 1e-4) {
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        }
        if (p >= 1) {
          const landedCity = cameraFlight.mode === "to-city";
          applyOrbitLimits(landedCity);
          controls.target.copy(cameraFlight.toTarget);
          camera.position.copy(cameraFlight.toPos);
          camera.fov = cameraFlight.toFov;
          camera.updateProjectionMatrix();
          cameraFlight = null;
          controls.enabled = true;
          controls.update();
        }
      } else {
        if (presetTweenTarget !== null) {
          const alpha = 1 - Math.exp(-7.5 * dt);
          camera.position.lerp(presetTweenTarget, alpha);
          if (camera.position.distanceToSquared(presetTweenTarget) < 0.0001) {
            camera.position.copy(presetTweenTarget);
            presetTweenTarget = null;
          }
        }
        controls.update();
      }

      const showDesk = syncDeskVisibility();

      townLineClock += dt;
      if (spyOn && islandLife && townLineClock > 0.8) {
        townLineClock = 0;
        const line = describeTown(islandLife.townReport());
        if (line !== lastTownLine) {
          lastTownLine = line;
          setTownLine(line);
        }
      }

      if (showDesk) {
        studioEnv?.update(elapsedSec, latestSeascape);
      }
      oceanDeck?.update(elapsedSec, latestSeascape);
      coastalBirds?.update(elapsedSec, latestSeascape);
      if (singularityWorld) {
        const sChanged = singularityWorld.update(dt, elapsedSec, latestSeascape);
        if (sChanged) {
          syncSingularityHud(singularityWorld.hudSnapshot());
          syncModernization(false);
          updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, false);
        }
      }
      islandLife?.update(elapsedSec, latestSeascape);
      if (pendingTextureUpload) {
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, false);
      }
      noteSightings(dt, latestSeascape);
      if (showDesk) {
        windTree?.update(elapsedSec, latestSeascape);
      }
      volumetricVapor?.update(elapsedSec, latestSeascape);
      if (showDesk) {
        deskProps.update(elapsedSec, latestSeascape);
        if (glass && !gl.isContextLost()) {
          const sunTrans = windTree
            ? windTree.sampleSunTransmission(glassWorldPos, keyDirVec, elapsedSec)
            : 1;
          glass.update(renderer, elapsedSec, sunTrans, latestSeascape);
        }
      }

      shadowElapsed += dt;
      if (shadowElapsed >= 1.5) {
        shadowElapsed = 0;
        renderer.shadowMap.needsUpdate = true;
      }

      if (gl.isContextLost()) return;
      oceanDeck?.renderSkyPass(renderer, camera, latestSeascape);
      if (gl.isContextLost()) return;
      volumetricVapor?.renderPass(renderer, camera);
      if (gl.isContextLost()) return;
      renderer.render(threeScene, camera);

      const firstComplete = sceneAssembled && !completeFrameRendered;
      if (nowMs - lastTelemetryPublishMs >= 100 || firstComplete) {
        publishTelemetry(latestSeascape);
      }

      if (firstComplete) {
        completeFrameRendered = true;
        completeFrameAtMs = nowMs;
        setSceneReady(true);
      } else if (
        completeFrameRendered &&
        recoveryCountRef.current !== 0 &&
        nowMs - completeFrameAtMs > 2500
      ) {
        recoveryCountRef.current = 0;
      }

      snapshotElapsed += wallDeltaMs / 1000;
      if (snapshotElapsed >= 1.0) {
        snapshotElapsed = 0;
        saveSessionSnapshot();
      }

      rafId = requestAnimationFrame(tick);
    };

    const startLoop = (): void => {
      if (disposed || contextLost || gl.isContextLost() || !isVisible || !tabActive || document.hidden) return;
      if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    // In City Orbit (spyOn), plain wheel/trackpad scrolling zooms Vapor Town without scrolling the page.
    // Over the desk (!spyOn), keep plain wheel scrolling the page while Ctrl/Cmd+wheel & pinch zoom the 3D scene.
    const onCanvasWheelCapture = (e: WheelEvent): void => {
      if (spyOn) {
        e.preventDefault();
        needsImmediateRender = true;
        startLoop();
        return;
      }
      if (!e.ctrlKey && !e.metaKey) {
        e.stopImmediatePropagation();
      }
    };
    canvas.addEventListener("wheel", onCanvasWheelCapture, { capture: true, passive: false });

    let hibernateTimer: number | null = null;
    const clearHibernateTimer = (): void => {
      if (hibernateTimer !== null) {
        window.clearTimeout(hibernateTimer);
        hibernateTimer = null;
      }
    };
    const syncBackgroundState = (): void => {
      if (disposed || contextLost) return;
      const inBackground = document.hidden || !tabActive;
      if (inBackground) {
        stopLoop();
        if (!isFrozen && hibernateTimer === null) {
          hibernateTimer = window.setTimeout(() => {
            hibernateTimer = null;
            if (disposed || contextLost) return;
            if ((document.hidden || !tabActive) && !isFrozen) {
              saveSessionSnapshot();
              intentionalRelease = true;
              setHibernated(true);
            }
          }, 15_000);
        }
      } else {
        clearHibernateTimer();
        lastTimeMs = 0;
        lastWorldWallMs = performance.now();
        startLoop();
      }
    };

    document.addEventListener("visibilitychange", syncBackgroundState);
    const unsubscribeTab = subscribeTabActivity((active: boolean) => {
      tabActive = active;
      syncBackgroundState();
    });
    if (document.hidden || !tabActive) {
      syncBackgroundState();
    }

    const updateTextureIfNeeded = (
      nextScene: EvaluatedScene,
      nextTheme: TerminalTheme,
      force = false,
    ): void => {
      const sRev = singularityWorld ? singularityWorld.revisionKey() : "";
      const nextKey = singularityWorld
        ? `sw:${nextTheme.id}:${sRev}`
        : `${nextScene.revisionKey}:${nextTheme.id}`;
      if (!force && nextKey === lastUploadedKey) {
        pendingTextureUpload = false;
        return;
      }
      const nowMs = performance.now();
      const minUploadIntervalMs = softwareRenderer
        ? 500
        : singularityWorld?.isAnimatingTransition()
          ? 32
          : 62;
      if (!force && nowMs - lastTextureUploadMs < minUploadIntervalMs) {
        pendingTextureUpload = true;
        return;
      }
      pendingTextureUpload = false;
      lastUploadedKey = nextKey;
      lastTextureUploadMs = nowMs;
      if (singularityWorld) {
        const sw = singularityWorld;
        renderSceneToCanvas(offscreenCanvas, sw.rexScene(elapsedSec), nextTheme, true, (ctx) =>
          sw.paintMacBook(ctx, elapsedSec),
        );
        deskPhone?.paintOverlay(sw.phoneRevisionKey(), (ctx, w, h) => sw.paintPhone(ctx, w, h), force);
      } else {
        renderSceneToCanvas(offscreenCanvas, nextScene, nextTheme, true);
        deskPhone?.update(nextScene.coastalStep);
      }
      canvasTexture.needsUpdate = true;
    };

    const applyTheme = (nextTheme: TerminalTheme): void => {
      macbook.setThemeMode(nextTheme.mode);
      macbook.setLighting(
        latestSeascape.keyboardBacklight,
        latestSeascape.screenGlowIntensity,
        nextTheme.accent,
      );
      needsImmediateRender = true;
    };

    const setPreset = (preset: CameraPreset): void => {
      const nextDeskPos = computePresetPosition(
        preset,
        currentDistanceScale * deskDistanceScale,
        cameraTarget,
      );
      if (spyOn) {
        deskSavedPos.copy(nextDeskPos);
        return;
      }
      presetTweenTarget = nextDeskPos;
      needsImmediateRender = true;
    };

    const zoomBy = (factor: number): void => {
      if (cameraFlight !== null) return;
      const basePos = presetTweenTarget ?? camera.position;
      const offset = basePos.clone().sub(controls.target);
      const minD = spyOn ? CITY_MIN_ORBIT_DISTANCE : MIN_ORBIT_DISTANCE;
      const maxD = spyOn ? CITY_MAX_ORBIT_DISTANCE : MAX_ORBIT_DISTANCE;
      const nextDist = clamp(offset.length() * factor, minD, maxD);
      offset.setLength(nextDist);
      presetTweenTarget = controls.target.clone().add(offset);
      needsImmediateRender = true;
      startLoop();
    };

    const refreshNow = (): void => {
      latestSeascape = evaluateNow();
      applySeascapeToLights(latestSeascape, true);
      renderer.shadowMap.needsUpdate = true;
      needsImmediateRender = true;
      startLoop();
    };

    const setMoodControl = (nextMood: MoodId, nextCloud?: CloudPresetId, nextSeed?: number): void => {
      moodIdRef.current = nextMood;
      if (nextCloud) cloudPresetRef.current = nextCloud;
      if (nextSeed !== undefined) cloudSeedRef.current = nextSeed >>> 0;
      islandLife?.weatherChanged();
      refreshNow();
      publishTelemetry(latestSeascape);
      saveSessionSnapshot();
    };

    const setCloudPresetControl = (nextCloud: CloudPresetId, nextSeed?: number): void => {
      cloudPresetRef.current = nextCloud;
      if (nextSeed !== undefined) cloudSeedRef.current = nextSeed >>> 0;
      refreshNow();
      publishTelemetry(latestSeascape);
      saveSessionSnapshot();
    };

    const setSeaPresetControl = (nextSea: SeaStatePreset): void => {
      seaPresetRef.current = nextSea;
      islandLife?.weatherChanged();
      refreshNow();
      publishTelemetry(latestSeascape);
    };

    if (typeof window !== "undefined") {
      window.__VAPOR_SEASCAPE_SET__ = (
        moodOrHour: MoodId | number,
        nextSea?: SeaStatePreset,
        nextCloud?: CloudPresetId,
        nextSeed?: number,
      ) => {
        const resolvedMood: MoodId =
          typeof moodOrHour === "string" && isMoodId(moodOrHour)
            ? moodOrHour
            : moodFromClockHour(Number(moodOrHour));
        const resolvedCloud = nextCloud ?? MOOD_BY_ID[resolvedMood].defaultCloud;
        const resolvedSeed = nextSeed ?? MOOD_BY_ID[resolvedMood].defaultSeed;
        isFrozen = true;
        clearHibernateTimer();
        if (nextSea) {
          seaPresetRef.current = nextSea;
          setSeaPresetState(nextSea);
        }
        setMoodIdState(resolvedMood);
        setCloudPresetState(resolvedCloud);
        setCloudSeedState(resolvedSeed);
        setMoodControl(resolvedMood, resolvedCloud, resolvedSeed);
      };
      window.__VAPOR_SEASCAPE_DEBUG__ = {
        setMood: (nextMood: MoodId, nextCloud?: CloudPresetId, nextSeed?: number) => {
          const resolvedCloud = nextCloud ?? MOOD_BY_ID[nextMood].defaultCloud;
          const resolvedSeed = nextSeed ?? MOOD_BY_ID[nextMood].defaultSeed;
          isFrozen = true;
          clearHibernateTimer();
          setMoodIdState(nextMood);
          setCloudPresetState(resolvedCloud);
          setCloudSeedState(resolvedSeed);
          setMoodControl(nextMood, resolvedCloud, resolvedSeed);
        },
        setCloudPreset: (nextCloud: CloudPresetId, nextSeed?: number) => {
          setCloudPresetState(nextCloud);
          if (nextSeed !== undefined) setCloudSeedState(nextSeed >>> 0);
          setCloudPresetControl(nextCloud, nextSeed);
        },
        setSpyglass: (on: boolean) => {
          setSpyglass(on);
          setSpyglassControl(on, true);
        },
        setCityOrbitPose: (
          azimuthRad: number,
          polarRad: number,
          distance: number,
          targetOffsetY = 8 + getModernFactor() * 14,
        ) => {
          setSpyglass(true);
          setSpyglassControl(true, true);
          const centre = islandLife?.townReport().centre ?? TOWN_VIEW_CENTRE;
          const clampedDist = clamp(distance, CITY_MIN_ORBIT_DISTANCE, CITY_MAX_ORBIT_DISTANCE);
          const clampedPolar = clamp(polarRad, Math.PI * 0.08, Math.PI * 0.485);
          controls.target.set(centre[0], centre[1] + targetOffsetY, centre[2]);
          const sinP = Math.sin(clampedPolar);
          camera.position.set(
            controls.target.x + Math.sin(azimuthRad) * sinP * clampedDist,
            controls.target.y + Math.cos(clampedPolar) * clampedDist,
            controls.target.z + Math.cos(azimuthRad) * sinP * clampedDist,
          );
          camera.lookAt(controls.target);
          controls.update();
          syncDeskVisibility();
          saveSessionSnapshot();
          needsImmediateRender = true;
          startLoop();
        },
        town: () => islandLife?.townReport() ?? null,
        simulateContextLoss: () => {
          gl.getExtension("WEBGL_lose_context")?.loseContext();
        },
      };
    }

    // Stage 0 first-frame render & fade-in (skip throwaway intermediate rasterizations on software GL)
    applySeascapeToLights(latestSeascape, true);
    updateTextureIfNeeded(
      latestSceneRef.current,
      latestThemeRef.current,
      true,
    );
    syncDeskVisibility();
    if (!softwareRenderer && !gl.isContextLost()) {
      renderer.shadowMap.needsUpdate = true;
      renderer.render(threeScene, camera);
    }
    setCanvasReady(true);

    // Stage 3: Timber platform & dock + rocky island shoreline + coastal seabirds
    const runStage3 = (): void => {
      stageRafId = null;
      if (disposed || contextLost || gl.isContextLost()) return;

      studioEnv = buildDappledStudioEnvironment(keyDirVec);
      threeScene.add(studioEnv.group);

      windTree = buildWindTree(keyDirVec, qualityTier);
      threeScene.add(windTree.group);

      coastalBirds = buildCoastalBirds(qualityTier);
      threeScene.add(coastalBirds.group);
      const showDeskNow = syncDeskVisibility();
      // The sailboat, the islander and sea life are not needed for the first
      // frame: they load as their own chunk and join the scene when it arrives.
      void import("../webgl/island-life.js")
        .then(({ buildIslandLife }) => {
          if (disposed || contextLost || gl.isContextLost()) return;
          islandLife = buildIslandLife(qualityTier);
          threeScene.add(islandLife.group);
          islandLife.setGrowth(habitatGrowth(habitat));
          syncModernization(true);
          islandLife.setForecast(() =>
            evaluateMoodSeascape(
              moodIdRef.current,
              0,
              seaPresetRef.current,
              cloudPresetRef.current,
              cloudSeedRef.current,
            ),
          );
          islandLife.update(elapsedSec, latestSeascape);
          if (spyOn) {
            const line = describeTown(islandLife.townReport());
            if (line !== lastTownLine) {
              lastTownLine = line;
              setTownLine(line);
            }
          }
          oceanDeck?.setSailboatPresent(true);
          needsImmediateRender = true;
          startLoop();
        })
        .catch((error: unknown) => {
          console.warn("Island life did not load; the seascape continues without it.", error);
        });

      if (hideCallout) {
        void import("../webgl/singularity-world.js")
          .then(({ buildSingularityWorld }) => {
            if (disposed || contextLost || gl.isContextLost()) return;
            singularityWorld = buildSingularityWorld(qualityTier);
            // The lock screen can be paused on its very first frame.
            const images = [getPhoneArtwork(), getPhoneWallpaper()].filter(
              (img): img is HTMLImageElement => Boolean(img && !img.complete),
            );
            for (const img of images) img.addEventListener("load", refreshScreen, { once: true });
            stopPhoneArtworkWatch = () => {
              for (const img of images) img.removeEventListener("load", refreshScreen);
            };
            threeScene.add(singularityWorld.group);
            singularityWorld.update(0, elapsedSec, latestSeascape);
            syncSingularityHud(singularityWorld.hudSnapshot());
            syncModernization(true);
            updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
            if (typeof window !== "undefined") {
              window.__VAPOR_SINGULARITY_DEBUG__ = {
                setBeat: (beatIndex: number, progress = 0.85) => {
                  if (!singularityWorld) return null;
                  const snap = singularityWorld.jumpBeat(beatIndex, progress);
                  singularityWorld.update(0, elapsedSec, latestSeascape);
                  syncSingularityHud(snap);
                  syncModernization(false);
                  updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
                  needsImmediateRender = true;
                  startLoop();
                  return snap;
                },
                next: () => {
                  if (!singularityWorld) return null;
                  const snap = singularityWorld.nextBeat();
                  singularityWorld.update(0, elapsedSec, latestSeascape);
                  syncSingularityHud(snap);
                  syncModernization(false);
                  updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
                  needsImmediateRender = true;
                  startLoop();
                  return snap;
                },
                reset: () => {
                  if (!singularityWorld) return null;
                  const snap = singularityWorld.reset();
                  singularityWorld.update(0, elapsedSec, latestSeascape);
                  syncSingularityHud(snap);
                  syncModernization(false);
                  updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
                  needsImmediateRender = true;
                  startLoop();
                  return snap;
                },
                state: () => singularityWorld?.hudSnapshot() ?? null,
              };
            }
            needsImmediateRender = true;
            startLoop();
          })
          .catch((error: unknown) => {
            console.warn("Singularity world did not load; the seascape continues without it.", error);
          });
      }

      if (showDeskNow) {
        studioEnv.update(elapsedSec, latestSeascape);
        windTree.update(elapsedSec, latestSeascape);
      }
      coastalBirds.update(elapsedSec, latestSeascape);

      renderer.shadowMap.needsUpdate = true;
      sceneAssembled = true;
      startLoop();
    };

    // Stage 2: Diurnal sky, Pacific Ocean, pine-forested vista islands + volumetric vapor
    const runStage2 = (): void => {
      stageRafId = null;
      if (disposed || contextLost || gl.isContextLost()) return;

      oceanDeck = buildOceanDeck(keyDirVec, qualityTier, renderer, softwareRenderer);
      syncModernization(true);
      oceanDeck.update(elapsedSec, latestSeascape);
      threeScene.add(oceanDeck.group);

      volumetricVapor = buildVolumetricVapor(keyDirVec, qualityTier);
      volumetricVapor.update(elapsedSec, latestSeascape);
      threeScene.add(volumetricVapor.group);

      if (!softwareRenderer && !gl.isContextLost()) {
        renderer.shadowMap.needsUpdate = true;
        oceanDeck.renderSkyPass(renderer, camera, latestSeascape);
        volumetricVapor.renderPass(renderer, camera);
        if (!gl.isContextLost()) {
          renderer.render(threeScene, camera);
        }
      }

      if (!disposed && !contextLost && !gl.isContextLost()) {
        stageRafId = requestAnimationFrame(runStage3);
      }
    };

    // Stage 1: Glasslight water tumbler + GPU dispersive caustics on LEFT bare walnut
    const runStage1 = (): void => {
      stageRafId = null;
      if (disposed || contextLost || gl.isContextLost()) return;

      glass = buildGlassWithCaustics(keyDirVec, qualityTier);
      glass.group.position.set(deskPhone ? -2.18 : -1.94, 0, deskPhone ? 0.55 : -0.15);
      threeScene.add(glass.group);
      const showDeskNow = syncDeskVisibility();

      if (!softwareRenderer && !gl.isContextLost()) {
        if (showDeskNow) {
          glass.update(renderer, elapsedSec, 1, latestSeascape);
        }
        renderer.shadowMap.needsUpdate = true;
        if (!gl.isContextLost()) {
          renderer.render(threeScene, camera);
        }
      }

      if (!disposed && !contextLost && !gl.isContextLost()) {
        stageRafId = requestAnimationFrame(runStage2);
      }
    };

    stageRafId = requestAnimationFrame(runStage1);

    // A paused scene still needs a texture upload when its first-party artwork
    // or terminal font arrives. Both promises share the lifetime of this scene.
    const refreshScreen = () => {
      if (disposed || contextLost) return;
      updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
      needsImmediateRender = true;
    };
    void preloadMacArtwork().then(refreshScreen);
    if (document.fonts) void document.fonts.ready.then(refreshScreen);

    // OrbitControls user interaction: drag cancels preset tween & hands over live orbit immediately
    const onControlsStart = (): void => {
      presetTweenTarget = null;
      if (cameraFlight !== null) {
        const toCity = cameraFlight.mode === "to-city";
        applyOrbitLimits(toCity);
        controls.target.copy(cameraFlight.toTarget);
        const maxAllowed = toCity ? CITY_MAX_ORBIT_DISTANCE : MAX_ORBIT_DISTANCE;
        if (camera.position.distanceTo(cameraFlight.toTarget) > maxAllowed) {
          camera.position.copy(cameraFlight.toPos);
        }
        camera.fov = cameraFlight.toFov;
        camera.updateProjectionMatrix();
        cameraFlight = null;
      }
      needsImmediateRender = true;
      setIsDragging(true);
    };

    const onControlsEnd = (): void => {
      setIsDragging(false);
    };

    const onDoubleClick = (): void => {
      if (spyOn) {
        computeCityPose();
        controls.target.copy(cityCentre);
        presetTweenTarget = cityArrivalPos.clone();
        needsImmediateRender = true;
        startLoop();
        return;
      }
      const preset = latestPresetRef.current;
      setPreset(preset);
      onPresetChangeRef.current?.(preset);
    };

    let recoveryTimer: number | null = null;
    let recoveryTriggered = false;
    const triggerEpochRecovery = (): void => {
      if (disposed || recoveryTriggered) return;
      recoveryTriggered = true;
      if (recoveryTimer !== null) {
        window.clearTimeout(recoveryTimer);
        recoveryTimer = null;
      }
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      setGlEpoch((n) => n + 1);
    };
    const onContextRestored = (): void => {
      triggerEpochRecovery();
    };

    const onContextLost = (e: Event): void => {
      e.preventDefault();
      if (disposed || intentionalRelease) return;
      contextLost = true;
      if (stageRafId !== null) {
        cancelAnimationFrame(stageRafId);
        stageRafId = null;
      }
      stopLoop();
      clearHibernateTimer();
      setIsDragging(false);
      saveSessionSnapshot();

      if (document.hidden || !tabActive) {
        setHibernated(true);
        return;
      }

      if (recoveryCountRef.current < 5) {
        recoveryCountRef.current += 1;
        setSceneReady(false);
        const delayMs = Math.min(2500, 280 * Math.pow(2, recoveryCountRef.current - 1));
        canvas.addEventListener("webglcontextrestored", onContextRestored, { once: true });
        recoveryTimer = window.setTimeout(triggerEpochRecovery, delayMs);
      } else {
        setWebglError("WebGL context was interrupted.");
      }
    };

    controls.addEventListener("start", onControlsStart);
    controls.addEventListener("end", onControlsEnd);
    canvas.addEventListener("dblclick", onDoubleClick);
    canvas.addEventListener("webglcontextlost", onContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      const framing = measureFraming(w, h);
      if (Math.abs(framing.distanceScale - currentDistanceScale) > 1e-4) {
        const scaleRatio = framing.distanceScale / currentDistanceScale;
        if (spyOn) {
          const savedOffset = deskSavedPos.clone().sub(cameraTarget);
          savedOffset.multiplyScalar(scaleRatio);
          deskSavedPos.copy(cameraTarget).add(savedOffset);
        } else {
          const offset = camera.position.clone().sub(controls.target);
          offset.multiplyScalar(scaleRatio);
          camera.position.copy(controls.target).add(offset);
          if (presetTweenTarget !== null) {
            const tweenOffset = presetTweenTarget.clone().sub(controls.target);
            tweenOffset.multiplyScalar(scaleRatio);
            presetTweenTarget = controls.target.clone().add(tweenOffset);
          }
          controls.update();
        }
        currentDistanceScale = framing.distanceScale;
      }
      applyCameraProjection(framing);
      maxDpr = computeMaxDpr(framing.canvasWidth, framing.canvasHeight);
      currentDpr = Math.min(currentDpr, maxDpr);
      renderer.setPixelRatio(currentDpr);
      renderer.setSize(framing.canvasWidth, framing.canvasHeight, false);
      needsImmediateRender = true;
      startLoop();
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry || disposed) return;
        const nextVisible = entry.isIntersecting;
        if (nextVisible === isVisible) return;
        isVisible = nextVisible;
        if (!isVisible) {
          stopLoop();
        } else {
          startLoop();
        }
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(container);

    const dispose = (): void => {
      disposed = true;
      stopPhoneArtworkWatch?.();
      clearHibernateTimer();
      if (recoveryTimer !== null) {
        window.clearTimeout(recoveryTimer);
        recoveryTimer = null;
      }
      if (typeof window !== "undefined") {
        delete window.__VAPOR_SEASCAPE_SET__;
        delete window.__VAPOR_SEASCAPE_DEBUG__;
        delete window.__VAPOR_SINGULARITY_DEBUG__;
      }
      if (stageRafId !== null) {
        cancelAnimationFrame(stageRafId);
        stageRafId = null;
      }
      stopLoop();
      document.removeEventListener("visibilitychange", syncBackgroundState);
      unsubscribeTab();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      controls.removeEventListener("start", onControlsStart);
      controls.removeEventListener("end", onControlsEnd);
      controls.dispose();
      canvas.removeEventListener("wheel", onCanvasWheelCapture, { capture: true });
      canvas.removeEventListener("pointerdown", onTownPointerDown);
      canvas.removeEventListener("pointermove", onTownPointerMove);
      canvas.removeEventListener("pointerup", onTownPointerUp);
      canvas.removeEventListener("pointerleave", clearTownHover);
      canvas.removeEventListener("pointercancel", onTownPointerCancel);

      window.removeEventListener("storage", onStorage);
      canvas.removeEventListener("dblclick", onDoubleClick);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);

      studioEnv?.dispose();
      oceanDeck?.dispose();
      coastalBirds?.dispose();
      islandLife?.dispose();
      singularityWorld?.dispose();
      windTree?.dispose();
      volumetricVapor?.dispose();
      deskProps.dispose();
      deskPhone?.dispose();
      macbook.dispose();
      glass?.dispose();
      canvasTexture.dispose();
      envRenderTarget?.dispose();
      renderer.dispose();
      if (intentionalRelease && !gl.isContextLost()) {
        renderer.forceContextLoss();
      }
    };

    const setSpyglassControl = (on: boolean, instant = false): void => {
      if (on === spyOn && !instant) return;
      const wasSpyOn = spyOn;
      spyOn = on;
      presetTweenTarget = null;
      clearTownHover();
      computeCityPose();
      if (on && !wasSpyOn && !inCityLimits && cameraFlight === null) {
        deskSavedPos.copy(camera.position);
      }
      if (on && islandLife) {
        const line = describeTown(islandLife.townReport());
        if (line !== lastTownLine) {
          lastTownLine = line;
          setTownLine(line);
        }
      }
      townLineClock = 1;
      if (instant || reducedMotion) {
        cameraFlight = null;
        applyOrbitLimits(on);
        controls.target.copy(on ? cityCentre : cameraTarget);
        camera.position.copy(on ? cityArrivalPos : deskSavedPos);
        camera.fov = on ? CITY_FOV : HERO_FOV;
        camera.updateProjectionMatrix();
        controls.enabled = true;
        controls.update();
        syncDeskVisibility();
      } else {
        cameraFlight = {
          mode: on ? "to-city" : "to-desk",
          fromPos: camera.position.clone(),
          fromTarget: controls.target.clone(),
          fromFov: camera.fov,
          toPos: (on ? cityArrivalPos : deskSavedPos).clone(),
          toTarget: (on ? cityCentre : cameraTarget).clone(),
          toFov: on ? CITY_FOV : HERO_FOV,
          progress: 0,
        };
        controls.enabled = true;
      }
      saveSessionSnapshot();
      needsImmediateRender = true;
      startLoop();
    };

    controllerRef.current = {
      updateTextureIfNeeded,
      applyTheme,
      setPreset,
      zoomBy,
      setMood: (nextMood: MoodId) => setMoodControl(nextMood),
      setCloudPreset: setCloudPresetControl,
      setSeaPreset: setSeaPresetControl,
      setSpyglass: setSpyglassControl,
      singularityTogglePause: () => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.togglePause());
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
      },
      singularityCycleSpeed: () => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.cycleSpeed());
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
      },
      singularityNextBeat: () => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.nextBeat());
        singularityWorld.update(0, elapsedSec, latestSeascape);
        syncModernization(false);
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
        startLoop();
      },
      singularityReset: () => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.reset());
        singularityWorld.update(0, elapsedSec, latestSeascape);
        syncModernization(false);
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
        startLoop();
      },
      singularityJumpEra: (eraId: number) => {
        if (!singularityWorld) return;
        syncSingularityHud(singularityWorld.jumpEra(eraId));
        singularityWorld.update(0, elapsedSec, latestSeascape);
        syncModernization(false);
        updateTextureIfNeeded(latestSceneRef.current, latestThemeRef.current, true);
        needsImmediateRender = true;
        startLoop();
      },
      dispose,
    };

    return () => {
      controllerRef.current = null;
      dispose();
    };
  }, [shouldInit, glEpoch, hibernated]);

  useEffect(() => {
    controllerRef.current?.updateTextureIfNeeded(scene, theme);
  }, [scene, scene.revisionKey, theme, theme.id]);

  useEffect(() => {
    controllerRef.current?.applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    controllerRef.current?.setPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    controllerRef.current?.setSpyglass(spyglass);
  }, [spyglass]);

  const handleSelectMood = (nextMood: MoodId): void => {
    setMoodIdState(nextMood);
    controllerRef.current?.setMood(nextMood);
  };

  const handleCycleCloudPreset = (): void => {
    const idx = CLOUD_PRESET_ORDER.indexOf(cloudPreset);
    const nextCloud =
      CLOUD_PRESET_ORDER[(idx + 1) % CLOUD_PRESET_ORDER.length] ?? DEFAULT_CLOUD_PRESET;
    setCloudPresetState(nextCloud);
    controllerRef.current?.setCloudPreset(nextCloud, cloudSeed);
  };

  const handleNextCloudSeed = (): void => {
    const nextSeed = ((cloudSeed * 1664525 + 1013904223) >>> 0) % 997 + 1;
    setCloudSeedState(nextSeed);
    controllerRef.current?.setCloudPreset(cloudPreset, nextSeed);
  };

  const handleCycleSeaPreset = (): void => {
    const idx = SEA_STATE_PRESETS.findIndex((s) => s.id === seaPreset);
    const nextSpec =
      SEA_STATE_PRESETS[(idx + 1) % SEA_STATE_PRESETS.length] ??
      SEA_STATE_PRESETS[0]!;
    setSeaPresetState(nextSpec.id);
    controllerRef.current?.setSeaPreset(nextSpec.id);
  };

  const activeSeaLabel =
    SEA_STATE_PRESETS.find((s) => s.id === seaPreset)?.label ?? "Auto Sea";
  const activeMoodLabel = MOOD_BY_ID[moodId]?.label ?? "Gold";
  const activeCloudLabel = CLOUD_PRESETS[cloudPreset]?.label ?? "Cumulus";

  const townCaptionText =
    singularityHud && singularityHud.eraId >= 6 && /^Vapor Town · /.test(townLine)
      ? compactHud
        ? `Vapor Town · Era ${singularityHud.eraId} · Drag 360° · Pinch to zoom`
        : `Vapor Town · Era ${singularityHud.eraId} · ${townLine.replace(/^Vapor Town · /, "")} · Drag 360° · Scroll to zoom`
      : townLine;

  const calloutAccent = scene.callout
    ? calloutToneColor(scene.callout.tone, theme)
    : theme.accent;

  return (
    <div
      ref={containerRef}
      className={className}
      aria-busy={!sceneReady && !webglError && !hibernated}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: "360px",
        overflow: "hidden",
        background: hud.backdropCssHex || STUDIO_BG_HEX,
        transition: "background-color 320ms ease",
        userSelect: "none",
      }}
    >
      {webglError ? (
        <div
          role="status"
          data-type="ui"
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            padding: "24px",
            textAlign: "center",
            color: "#2c2822",
          }}
        >
          <div
            style={{
              fontSize: "13px",
              fontWeight: 600,
              color: "#9a5b13",
            }}
          >
            3D WebGL stage unavailable
          </div>
          <div
            data-type="reading"
            style={{
              fontSize: "12px",
              color: "#6b6459",
              maxWidth: "360px",
            }}
          >
            {webglError} {hideCallout
              ? <a href="#workstation-demo">Replay the demo above.</a>
              : "Switch to 2D mode to inspect the live terminal mockup."}
          </div>
          <button
            type="button"
            onClick={() => {
              recoveryCountRef.current = 0;
              setWebglError(null);
              setHibernated(false);
              setGlEpoch((n) => n + 1);
            }}
            style={{
              ...HUD_PILL,
              marginTop: "4px",
              padding: "6px 14px",
              fontSize: "12px",
              fontWeight: 600,
              border: "1px solid rgba(246, 196, 106, 0.68)",
              backgroundColor: "rgba(22, 27, 38, 0.94)",
              color: "#fde68a",
              boxShadow: "0 4px 12px rgba(0, 0, 0, 0.24)",
            }}
          >
            Reload 3D scene
          </button>
        </div>
      ) : hibernated ? (
        <div aria-hidden="true" style={{ width: "100%", height: "100%" }} />
      ) : (
        <canvas
          key={glEpoch}
          ref={canvasRef}
          data-gl-epoch={glEpoch}
          aria-label={
            townOnly
              ? "Vapor Town procedural 3D coastal town"
              : scene.coastalStep
                ? "3D MacBook Air terminal mockup with an iPhone"
                : "3D MacBook Air terminal mockup"
          }
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            opacity: canvasReady ? 1 : 0,
            transition: "opacity 280ms ease",
            pointerEvents: "auto",
            cursor: isDragging ? "grabbing" : "grab",
            touchAction: "none",
          }}
        />
      )}

      {/* Unobstructed middle band: aligns camera view-offset and keeps HUD clear of overlapping cards/footer. */}
      <div
        ref={safeBandRef}
        style={{
          position: "absolute",
          top: "var(--vt-stage-bleed-top, 0px)",
          bottom: "var(--vt-stage-bleed-bottom, 0px)",
          left: 0,
          right: 0,
          pointerEvents: "none",
          zIndex: 20,
        }}
      >
        {/* Calm, consolidated bottom-left HUD capsule with progressive-disclosure Rex-native popovers. */}
        {!webglError ? (
          <div
            ref={hudRef}
            data-type="ui"
            role="group"
            aria-label="Coastal time of day and sea state"
            style={{
              position: "absolute",
              bottom: "14px",
              left: "14px",
              pointerEvents: "auto",
              display: "inline-flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: compactHud ? "4px" : "5px",
              maxWidth: "calc(100% - 28px)",
              padding: "4px 6px",
              borderRadius: compactHud ? "16px" : "9999px",
              border: "1px solid rgba(255, 255, 255, 0.22)",
              backgroundColor: "rgba(13, 16, 23, 0.94)",
              boxShadow: "0 4px 18px rgba(0, 0, 0, 0.32)",
              fontSize: compactHud ? "10.5px" : "11px",
            }}
          >
            {!townOnly ? (
              <button
                type="button"
                onClick={() => {
                  setOpenPanel(null);
                  setSpyglass((on) => !on);
                }}
                aria-pressed={spyglass}
                aria-label={spyglass ? "Back to the desk" : "Look closer at Vapor Town"}
                title={
                  spyglass
                    ? "Return to the desk (Esc)"
                    : "Fly to Vapor Town and orbit 360° around the island"
                }
                style={{
                  ...HUD_PILL,
                  fontSize: compactHud ? "10.5px" : "11px",
                  border: spyglass
                    ? "1px solid rgba(255, 210, 130, 0.85)"
                    : hoveringTown
                      ? "1px solid rgba(255, 210, 130, 0.78)"
                      : "1px solid rgba(246, 196, 106, 0.48)",
                  backgroundColor: spyglass
                    ? "rgba(58, 41, 18, 0.96)"
                    : hoveringTown
                      ? "rgba(48, 35, 18, 0.96)"
                      : "rgba(32, 27, 22, 0.94)",
                  color: spyglass ? "#ffebc4" : "#fde68a",
                  fontWeight: spyglass ? 700 : 600,
                  padding: compactHud ? "3px 7px" : "4px 10px",
                }}
              >
                {spyglass
                  ? compactHud
                    ? "← Desk"
                    : "← Back to desk"
                  : compactHud
                    ? "Town ↗"
                    : "Visit Town ↗"}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setOpenPanel((cur) => (cur === "sky" ? null : "sky"))}
              aria-expanded={openPanel === "sky"}
              aria-controls={openPanel === "sky" ? skyPanelId : undefined}
              aria-label="Open sky, time and sea controls"
              title={`Mood, clouds & sea: ${hud.phaseLabel} · ${activeCloudLabel}`}
              style={{
                ...HUD_PILL,
                fontSize: compactHud ? "10.5px" : "11px",
                border:
                  openPanel === "sky"
                    ? "1px solid rgba(164, 202, 255, 0.75)"
                    : "1px solid rgba(255, 255, 255, 0.20)",
                backgroundColor:
                  openPanel === "sky"
                    ? "rgba(30, 44, 70, 0.96)"
                    : "rgba(22, 27, 38, 0.94)",
                color: openPanel === "sky" ? "#f8fafc" : "#e2e8f0",
                fontWeight: 500,
                fontVariantNumeric: "tabular-nums",
                padding: compactHud ? "3px 7px" : "4px 9px",
              }}
            >
              {compactHud
                ? `${activeMoodLabel} ▾`
                : `${hud.phaseLabel} · ${activeCloudLabel} ▾`}
            </button>

            {hideCallout && singularityHud ? (
              <button
                type="button"
                data-singularity-trigger
                onClick={() => setOpenPanel((cur) => (cur === "era" ? null : "era"))}
                aria-expanded={openPanel === "era"}
                aria-controls={openPanel === "era" ? eraPanelId : undefined}
                aria-label="Open Vapor Town story and era controls"
                title={singularityHud.statusLine}
                style={{
                  ...HUD_PILL,
                  fontSize: compactHud ? "10.5px" : "11px",
                  border:
                    openPanel === "era"
                      ? "1px solid rgba(246, 196, 106, 0.80)"
                      : "1px solid rgba(246, 196, 106, 0.36)",
                  backgroundColor:
                    openPanel === "era"
                      ? "rgba(52, 38, 18, 0.96)"
                      : "rgba(22, 27, 38, 0.94)",
                  color: openPanel === "era" ? "#ffebc4" : "#f8fafc",
                  fontWeight: 500,
                  fontVariantNumeric: "tabular-nums",
                  padding: compactHud ? "3px 7px" : "4px 9px",
                }}
              >
                {compactHud
                  ? `Era ${singularityHud.eraId}/12 ▾`
                  : `Era ${singularityHud.eraId}/12 · ${singularityHud.eraName} ▾`}
              </button>
            ) : null}

            {journal ? (
              <button
                type="button"
                onClick={() => setOpenPanel((cur) => (cur === "journal" ? null : "journal"))}
                aria-expanded={openPanel === "journal"}
                aria-controls={openPanel === "journal" ? journalId : undefined}
                aria-label={`Island journal (day ${journal.day}, ${journal.sightingCount} sightings)`}
                title="What has changed on the island since you first came, and what you have seen"
                style={{
                  ...HUD_PILL,
                  fontSize: compactHud ? "10.5px" : "11px",
                  border:
                    openPanel === "journal"
                      ? "1px solid rgba(255, 204, 136, 0.72)"
                      : "1px solid rgba(255, 255, 255, 0.18)",
                  backgroundColor:
                    openPanel === "journal"
                      ? "rgba(48, 36, 20, 0.96)"
                      : "rgba(22, 27, 38, 0.94)",
                  color: openPanel === "journal" ? "#ffebc4" : "#e2e8f0",
                  fontVariantNumeric: "tabular-nums",
                  padding: compactHud ? "3px 7px" : "4px 9px",
                }}
              >
                {`Day ${journal.day}`}
              </button>
            ) : null}

            {spyglass && openPanel === null ? (
              <div
                role="status"
                aria-live="polite"
                data-town-caption
                style={{
                  position: "absolute",
                  left: 0,
                  bottom: "calc(100% + 8px)",
                  maxWidth: "min(560px, calc(100vw - 28px))",
                  padding: "5px 10px",
                  borderRadius: "16px",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  backgroundColor: "rgba(13, 16, 23, 0.94)",
                  color: "#e2e8f0",
                  fontSize: "11px",
                  lineHeight: 1.4,
                  whiteSpace: "normal",
                }}
              >
                {townCaptionText}
              </div>
            ) : !spyglass && hoveringTown && openPanel === null ? (
              <div
                data-town-hover-hint
                style={{
                  position: "absolute",
                  left: 0,
                  bottom: "calc(100% + 8px)",
                  maxWidth: "min(420px, calc(100vw - 28px))",
                  padding: "5px 10px",
                  borderRadius: "999px",
                  border: "1px solid rgba(246, 196, 106, 0.58)",
                  backgroundColor: "rgba(13, 16, 23, 0.94)",
                  color: "#fde68a",
                  fontSize: "11px",
                  lineHeight: 1.4,
                  whiteSpace: "nowrap",
                  pointerEvents: "none",
                }}
              >
                Click Vapor Town to explore ↗
              </div>
            ) : null}

            {openPanel === "sky" ? (
              <div
                id={skyPanelId}
                role="region"
                aria-label="Sky, time and sea controls"
                style={{
                  position: "absolute",
                  left: 0,
                  bottom: "calc(100% + 8px)",
                  width: "min(380px, calc(100vw - 28px))",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  borderRadius: "14px",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  backgroundColor: "rgba(13, 16, 23, 0.94)",
                  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.36)",
                  color: "#e2e8f0",
                  fontSize: "11px",
                  lineHeight: 1.4,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  {MOOD_PRESETS.map((preset) => {
                    const active = moodId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        title={`${preset.phaseLabel} lighting mood`}
                        onClick={() => handleSelectMood(preset.id)}
                        style={{
                          ...HUD_PILL,
                          border: active
                            ? "1px solid rgba(255, 204, 136, 0.78)"
                            : "1px solid rgba(255, 255, 255, 0.16)",
                          backgroundColor: active
                            ? "rgba(44, 34, 22, 0.96)"
                            : "rgba(22, 28, 38, 0.94)",
                          color: active ? "#ffebc4" : "#e2e8f0",
                          fontWeight: active ? 600 : 500,
                          padding: "4px 9px",
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  <button
                    type="button"
                    onClick={handleCycleCloudPreset}
                    aria-label={`Switch cloud formation (${activeCloudLabel})`}
                    title="Switch between sculptural cumulus and marine deck clouds"
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(164, 202, 255, 0.45)",
                      backgroundColor: "rgba(22, 28, 38, 0.94)",
                      color: "#e2e8f0",
                      padding: "4px 9px",
                    }}
                  >
                    {activeCloudLabel}
                  </button>

                  <button
                    type="button"
                    onClick={handleNextCloudSeed}
                    aria-label="Generate a new cloud formation seed"
                    title="Reseed the volumetric cloud scaffold"
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(255, 255, 255, 0.20)",
                      backgroundColor: "rgba(22, 28, 38, 0.94)",
                      color: "#e2e8f0",
                      padding: "4px 9px",
                    }}
                  >
                    New cloud
                  </button>

                  <button
                    type="button"
                    onClick={handleCycleSeaPreset}
                    aria-label={`Cycle sea and wind turbulence (${activeSeaLabel}, ${hud.tideLabel})`}
                    title={`Wind & wave state: ${activeSeaLabel} · ${hud.tideLabel} (click to cycle)`}
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(255, 255, 255, 0.20)",
                      backgroundColor: "rgba(22, 28, 38, 0.94)",
                      color: "#e2e8f0",
                      padding: "4px 9px",
                    }}
                  >
                    {`${activeSeaLabel} · ${hud.tideLabel}`}
                  </button>

                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      marginLeft: "auto",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => controllerRef.current?.zoomBy(0.72)}
                      aria-label={spyglass ? "Zoom in toward Vapor Town" : "Zoom in toward the laptop"}
                      title="Zoom in (or pinch / Ctrl+scroll · double-click to reset)"
                      style={{
                        ...HUD_PILL,
                        border: "1px solid rgba(255, 255, 255, 0.20)",
                        backgroundColor: "rgba(22, 28, 38, 0.94)",
                        color: "#e2e8f0",
                        padding: "4px 8px",
                      }}
                    >
                      +
                    </button>

                    <button
                      type="button"
                      onClick={() => controllerRef.current?.zoomBy(1.38)}
                      aria-label={spyglass ? "Zoom out around Vapor Town" : "Zoom out to see the island"}
                      title="Zoom out (or pinch / Ctrl+scroll · double-click to reset)"
                      style={{
                        ...HUD_PILL,
                        border: "1px solid rgba(255, 255, 255, 0.20)",
                        backgroundColor: "rgba(22, 28, 38, 0.94)",
                        color: "#e2e8f0",
                        padding: "4px 8px",
                      }}
                    >
                      −
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {hideCallout && singularityHud && openPanel === "era" ? (
              <div
                id={eraPanelId}
                role="region"
                aria-label="Vapor Town story and era controls"
                data-singularity-hud
                style={{
                  position: "absolute",
                  left: 0,
                  bottom: "calc(100% + 8px)",
                  width: "min(456px, calc(100vw - 28px))",
                  maxHeight: "min(340px, calc(100vh - 130px))",
                  overflowY: "auto",
                  overflowX: "hidden",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  borderRadius: "14px",
                  border: "1px solid rgba(246, 196, 106, 0.42)",
                  backgroundColor: "rgba(13, 16, 23, 0.94)",
                  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.38)",
                  color: "#f1f5f9",
                  fontSize: "11px",
                  lineHeight: 1.45,
                  whiteSpace: "normal",
                }}
              >
                <div style={{ color: "#fde68a", fontWeight: 700, margin: 0 }}>
                  {`Era ${singularityHud.eraId}/12 · ${singularityHud.eraName} · K ${singularityHud.kardashev} · ${singularityHud.agentsLabel} agents`}
                </div>
                <div style={{ color: "#e2e8f0", marginTop: "3px" }}>
                  {singularityHud.completed
                    ? "Singularity complete · getting a sandwich"
                    : `“${singularityHud.humanPrompt}”`}
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "5px",
                    marginTop: "8px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.singularityTogglePause()}
                    aria-label={
                      singularityHud.paused
                        ? "Resume island evolution"
                        : "Pause island evolution"
                    }
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(255, 255, 255, 0.24)",
                      backgroundColor: "rgba(24, 30, 42, 0.96)",
                      color: "#f8fafc",
                      padding: "4px 9px",
                    }}
                  >
                    {singularityHud.paused ? "Play" : "Pause"}
                  </button>
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.singularityCycleSpeed()}
                    aria-label={`Evolution speed ${singularityHud.speed}x`}
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(255, 255, 255, 0.24)",
                      backgroundColor: "rgba(24, 30, 42, 0.96)",
                      color: "#f8fafc",
                      fontVariantNumeric: "tabular-nums",
                      padding: "4px 9px",
                    }}
                  >
                    {`${singularityHud.speed}×`}
                  </button>
                  {!singularityHud.completed ? (
                    <button
                      type="button"
                      onClick={() => controllerRef.current?.singularityNextBeat()}
                      aria-label="Send next prompt to Vapor Town"
                      style={{
                        ...HUD_PILL,
                        border: "1px solid rgba(124, 224, 178, 0.50)",
                        backgroundColor: "rgba(18, 44, 36, 0.96)",
                        color: "#d1fae5",
                        padding: "4px 9px",
                      }}
                    >
                      Next
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => controllerRef.current?.singularityReset()}
                    aria-label="Reset island evolution to the beginning"
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(246, 196, 106, 0.52)",
                      backgroundColor: singularityHud.completed
                        ? "rgba(56, 40, 18, 0.96)"
                        : "rgba(24, 30, 42, 0.96)",
                      color: "#fde68a",
                      padding: "4px 9px",
                    }}
                  >
                    {singularityHud.completed ? "Seed New Island" : "Reset"}
                  </button>
                </div>

                <div
                  role="group"
                  aria-label="Jump to island era"
                  style={{
                    display: "grid",
                    gridTemplateColumns: compactHud
                      ? "minmax(0, 1fr)"
                      : "repeat(2, minmax(0, 1fr))",
                    gap: "4px",
                    marginTop: "8px",
                  }}
                >
                  {singularityHud.eras.map((era) => {
                    const active = era.id === singularityHud.eraId;
                    return (
                      <button
                        key={era.id}
                        type="button"
                        aria-pressed={active}
                        aria-label={`Era ${era.id}: ${era.name}`}
                        onClick={() => controllerRef.current?.singularityJumpEra(era.id)}
                        style={{
                          appearance: "none",
                          display: "flex",
                          alignItems: "center",
                          minHeight: "30px",
                          fontSize: "11px",
                          fontWeight: active ? 700 : 500,
                          lineHeight: 1.3,
                          textAlign: "left",
                          whiteSpace: "normal",
                          padding: "5px 8px",
                          borderRadius: "8px",
                          cursor: "pointer",
                          border: active
                            ? "1px solid rgba(246, 196, 106, 0.80)"
                            : "1px solid rgba(255, 255, 255, 0.16)",
                          backgroundColor: active
                            ? "rgba(54, 40, 18, 0.96)"
                            : "rgba(22, 28, 38, 0.94)",
                          color: active ? "#ffebc4" : "#e2e8f0",
                        }}
                      >
                        {`${era.id}. ${era.name}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {journal && openPanel === "journal" ? (
              <div
                id={journalId}
                role="region"
                aria-label="Island journal"
                style={{
                  position: "absolute",
                  left: 0,
                  bottom: "calc(100% + 8px)",
                  width: "min(340px, calc(100vw - 28px))",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  borderRadius: "12px",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  backgroundColor: "rgba(13, 16, 23, 0.94)",
                  boxShadow: "0 4px 16px rgba(0, 0, 0, 0.32)",
                  color: "#dbeafe",
                  fontSize: "11px",
                  lineHeight: 1.5,
                  whiteSpace: "normal",
                }}
              >
                {journal.lines.map((line, index) => (
                  <p key={line} style={{ margin: index === 0 ? 0 : "4px 0 0", fontWeight: index === 0 ? 700 : 400 }}>
                    {line}
                  </p>
                ))}
                <p style={{ margin: "4px 0 0", color: "#b8c4d6" }}>
                  {`Scene: ${hud.phaseLabel} · ${activeCloudLabel} clouds. Kept in this browser only.`}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        {!hideCallout && scene.callout && !webglError ? (
          <div
            style={{
              position: "absolute",
              right: "16px",
              bottom: "16px",
              maxWidth: "320px",
              pointerEvents: "none",
              padding: "10px 14px",
              borderRadius: "10px",
              background: theme.surface,
              border: `1px solid ${theme.border}`,
              borderLeft: `3px solid ${calloutAccent}`,
              boxShadow:
                theme.mode === "dark"
                  ? "0 10px 28px rgba(0, 0, 0, 0.45)"
                  : "0 10px 28px rgba(15, 23, 42, 0.14)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "7px",
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "0.02em",
                color: calloutAccent,
                marginBottom: "3px",
              }}
            >
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "9999px",
                  background: calloutAccent,
                  flexShrink: 0,
                }}
              />
              <span data-type="ui">{scene.callout.title}</span>
            </div>
            <div
              data-type="reading"
              style={{
                fontSize: "11px",
                lineHeight: 1.4,
                color: theme.fg,
              }}
            >
              {scene.callout.detail}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default StageWebGL;
