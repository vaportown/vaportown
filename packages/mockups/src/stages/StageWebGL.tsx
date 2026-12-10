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
import {
  LOCAL_WEATHER_DEFAULT,
  localTemperatureAt,
  localWeatherAt,
  parseLocalWeather,
  placeOfWeather,
  snapToWeatherGrid,
  type LocalWeatherPayload,
} from "../webgl/local-weather.js";
import { buildOceanDeck } from "../webgl/ocean-deck.js";
import type { PrecipitationAssembly } from "../webgl/precipitation.js";
import {
  MS_PER_HOUR,
  REFERENCE_WORLD_DAY_MS,
  SEA_STATE_PRESETS,
  SKY_PRESETS,
  TIME_OF_DAY_PRESETS,
  TIME_SPEEDS,
  evaluateSeascapeAt,
  placeUtcMs,
  findNextOccurrence,
  worldWeekday,
  wrapClockHour,
  type SeaStatePreset,
  type SeascapeState,
  type LocalWeatherInput,
  type SeascapePlace,
  type SkyPreset,
  type TimePresetId,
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
  readonly clockHour: number;
  readonly moonPhaseLabel: string;
  readonly rainAmount: number;
  readonly screenGlowIntensity: number;
  readonly worldMs: number;
  readonly qualityTier: QualityTier;
  readonly birdActivity: number;
  readonly phaseLabel: string;
  readonly sunElevationDeg: number;
  readonly programs: number;
  readonly tideOffsetUnits: number;
  readonly weatherSource: "island" | "local";
  readonly speed: number;
  readonly keyboardBacklight: number;
  readonly emaFrameMs: number;
  readonly weatherLabel: string;
  readonly bioluminescence: number;
  readonly waterTurbulence: number;
  readonly dpr: number;
  readonly moonIllumination: number;
  readonly tideLabel: string;
  readonly lightningFlash: number;
  readonly windSpeedMps: number;
  readonly isSoftwareRenderer: boolean;
  readonly geometries: number;
  readonly snowAmount: number;
  readonly placeMode: PlaceMode;
  readonly live: boolean;
  readonly realSky: boolean;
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
      hour: number,
      seaPreset?: SeaStatePreset,
      skyPreset?: SkyPreset,
    ) => void;
    __VAPOR_SEASCAPE_DEBUG__?: {
      readonly setWorldMs: (worldMs: number, frozen?: boolean) => void;
      readonly setSpeed: (multiplier: number) => void;
      readonly goLive: () => void;
      /** Holds a lightning stroke (flash 0..1, bearing -1..1) for capture; null releases it. */
      readonly holdLightning: (flash: number | null, bearing?: number) => void;
      /** Turns the closer view of Vapor Town on or off, without the transition. */
      readonly setSpyglass: (on: boolean) => void;
      /** Places the camera at an exact spherical pose around Vapor Town in City Orbit. */
      readonly setCityOrbitPose?: (azimuthRad: number, polarRad: number, distance: number, targetOffsetY?: number) => void;
      /** What is going on in town, once it has loaded. */
      readonly town: () => VillageReport | null;
      /**
       * Gives the island a place and a forecast (an /api/weather answer) for a
       * capture, even while an hour is held; null for either removes it.
       */
      readonly setSurroundings: (place: SeascapePlace | null, weather?: unknown) => void;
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
  fontFamily: "inherit",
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
  readonly moonPhaseLabel: string;
  readonly weatherLabel: string;
  readonly weatherSource: "island" | "local";
  readonly tideLabel: string;
  readonly backdropCssHex: string;
  readonly formattedClock: string;
  readonly weekday: string;
  readonly phaseLabel: string;
}

/**
 * Whose sky and weather the island shows: the approximate place the network
 * implies, the visitor's own position (only after they press the button), or
 * the island's own.
 */
type PlaceMode = "approx" | "precise" | "island";

interface PlaceReadout {
  readonly mode: PlaceMode;
  /** True while a forecast for the visitor's place is in use. */
  readonly active: boolean;
  readonly attribution: string;
  readonly licenseUrl: string;
  /** Air temperature there now, if known. */
  readonly temperatureC: number | null;
  /** Why the chosen mode is not what is showing, if it is not. */
  readonly note: string;
}

const PLACE_TRAIT = "weather.mode";
const PLACE_MODE_ORDER: readonly PlaceMode[] = ["approx", "precise", "island"];
const PLACE_LABELS: Record<PlaceMode, { readonly short: string; readonly long: string; readonly next: string }> = {
  approx: {
    short: "Near you",
    long: "the approximate place near you",
    next: "Press to use your precise location.",
  },
  precise: {
    short: "My location",
    long: "your precise location",
    next: "Press to use the island's own sky and weather.",
  },
  island: {
    short: "Island sky",
    long: "the island's own",
    next: "Press to use the approximate place near you.",
  },
};
/** Forecasts are asked for again this often while the page is showing. */
const WEATHER_REFRESH_MS = 30 * 60_000;

/** Island wall-clock milliseconds: the visitor's local time read as if it were UTC. */
function localWorldMs(): number {
  const now = new Date();
  return now.getTime() - now.getTimezoneOffset() * 60_000;
}

function hudFromState(s: SeascapeState, worldMs: number): HudReadout {
  return {
    weekday: worldWeekday(worldMs),
    formattedClock: s.formattedClock,
    phaseLabel: s.phaseLabel,
    tideLabel: s.tideLabel,
    weatherLabel: s.weatherLabel,
    weatherSource: s.weatherSource,
    moonPhaseLabel: s.moonPhaseLabel,
    backdropCssHex: s.backdropCssHex,
  };
}

interface WebGLController {
  readonly dispose: () => void;
  readonly singularityNextBeat: () => void;
  readonly setSkyPreset: (sky: SkyPreset) => void;
  readonly setSpyglass: (on: boolean, instant?: boolean) => void;
  readonly zoomBy: (factor: number) => void;
  readonly updateTextureIfNeeded: (
    scene: EvaluatedScene,
    theme: TerminalTheme,
    force?: boolean,
  ) => void;
  readonly setSeaPreset: (sea: SeaStatePreset) => void;
  readonly applyTheme: (theme: TerminalTheme) => void;
  readonly jumpToPreset: (id: TimePresetId) => void;
  readonly singularityReset: () => void;
  readonly cyclePlaceMode: () => void;
  readonly goLive: () => void;
  readonly singularityJumpEra: (eraId: number) => void;
  readonly setSpeed: (multiplier: number) => void;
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
    worldMs: number | null;
    isLive: boolean;
    isFrozen: boolean;
    speedMultiplier: number;
    spyOn: boolean;
    cameraPos: [number, number, number] | null;
    targetPos: [number, number, number] | null;
    fov: number;
  }>({
    worldMs: null,
    isLive: true,
    isFrozen: false,
    speedMultiplier: 1,
    spyOn: false,
    cameraPos: null,
    targetPos: null,
    fov: 34,
  });

  // The island keeps the visitor's own wall-clock time, at real speed, until a
  // preset or a faster rate is chosen. "Live" returns to the present.
  const [live, setLive] = useState<boolean>(true);
  const [speedIndex, setSpeedIndex] = useState<number>(0);
  const [activeTimePresetId, setActiveTimePresetId] =
    useState<TimePresetId | null>(null);
  const [seaPreset, setSeaPresetState] = useState<SeaStatePreset>("auto");
  const [skyPreset, setSkyPresetState] = useState<SkyPreset>("auto");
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
  const [placeReadout, setPlaceReadout] = useState<PlaceReadout>({
    mode: LOCAL_WEATHER_DEFAULT === "off" ? "island" : "approx",
    active: false,
    attribution: "",
    licenseUrl: "",
    temperatureC: null,
    note: "",
  });
  const skyPanelId = useId();
  const eraPanelId = useId();
  const journalId = useId();
  const hudRef = useRef<HTMLDivElement | null>(null);
  const [hud, setHud] = useState<HudReadout>(() => {
    const ms = typeof window === "undefined" ? REFERENCE_WORLD_DAY_MS : localWorldMs();
    return hudFromState(evaluateSeascapeAt(ms, 0, "auto", "auto"), ms);
  });

  const seaPresetRef = useRef<SeaStatePreset>(seaPreset);
  seaPresetRef.current = seaPreset;
  const skyPresetRef = useRef<SkyPreset>(skyPreset);
  skyPresetRef.current = skyPreset;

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
    const fastShadowIntervalSec = softwareRenderer ? 0.35 : qualityTier === "low" ? 0.14 : 0.085;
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

    // World clock. Live mode re-reads the wall clock every frame; otherwise the
    // world advances by rendered time times the chosen rate. ?seascapeHour=4.15
    // holds a fixed hour of the reference day for deterministic inspection.
    let worldMs = localWorldMs();
    let isLive = true;
    let isFrozen = false;
    let speedMultiplier = 1;
    let forcedByQuery = false;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qHour = params.get("seascapeHour");
      if (qHour !== null && Number.isFinite(Number(qHour))) {
        worldMs = REFERENCE_WORLD_DAY_MS + wrapClockHour(Number(qHour)) * MS_PER_HOUR;
        isLive = false;
        isFrozen = true;
        forcedByQuery = true;
        setLive(false);
      }
    }
    const savedSession = sessionStateRef.current;
    if (savedSession.worldMs !== null && !forcedByQuery) {
      worldMs = savedSession.isLive ? localWorldMs() : savedSession.worldMs;
      isLive = savedSession.isLive;
      isFrozen = savedSession.isFrozen;
      speedMultiplier = savedSession.speedMultiplier;
    }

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
      // Only what happened in front of the visitor counts: live time at the
      // real rate, with the page showing. Jumping to a preset or running time
      // fast is looking around, not being there.
      if (sightingClock < 1.5 || !isLive || speedMultiplier !== 1 || document.hidden) return;
      sightingClock = 0;
      const light = Math.max(state.daylightFactor, state.goldenHourFactor, state.twilightFactor * 0.6);
      // A night runs from noon to noon, so one aurora is one sighting across midnight.
      const night = Math.floor((worldMs - 12 * MS_PER_HOUR) / (24 * MS_PER_HOUR));
      const ownWeather = skyPresetRef.current === "auto";
      const seenNow: Array<readonly [string, number]> = [];
      const life = seaLifeAt(worldMs, light);
      if (islandLife) {
        if (life.whale) seenNow.push(["whale", Math.floor(worldMs / WHALE_SLOT_MS)]);
        if (life.dolphins) seenNow.push(["dolphins", Math.floor(worldMs / DOLPHIN_SLOT_MS)]);
        if (life.ship && state.fogAmount < 0.5) {
          // On the horizon in the open water left of the laptop.
          const x = life.ship.fromX + (life.ship.toX - life.ship.fromX) * life.ship.progress;
          if (x > -740 && x < -350) seenNow.push(["ship", Math.floor(worldMs / SHIP_SLOT_MS)]);
        }
      }
      const town = islandLife?.townReport();
      if (town && state.fogAmount < 0.5) {
        // A town day runs from the small hours, when everyone is asleep.
        const townDay = Math.floor((worldMs - 3.5 * MS_PER_HOUR) / (24 * MS_PER_HOUR));
        if (town.festival) seenNow.push(["festival", townDay]);
        else if (town.marketDay && town.outdoors >= 10) seenNow.push(["market", townDay]);
        if (town.boatsOut >= 2) seenNow.push(["fleet", townDay]);
      }
      if (state.auroraActivity > 0.25 && state.cloudCover < 0.6) seenNow.push(["aurora", night]);
      if (ownWeather && state.stormActivity > 0.5) seenNow.push(["storm", night]);
      if (
        life.meteorShower &&
        state.nightFactor > 0.6 &&
        state.cloudCover < 0.55 &&
        state.fogAmount < 0.4
      ) {
        seenNow.push(["meteors", night]);
      }
      const fresh = seenNow.filter(([kind, occurrence]) => habitat.traits[`seen.${kind}`] !== occurrence);
      if (fresh.length === 0) return;
      changeHabitat((current) => {
        let next = current;
        for (const [kind, occurrence] of fresh) {
          if (next.traits[`seen.${kind}`] === occurrence) continue;
          next = setTrait(recordSighting(next, kind, worldMs), `seen.${kind}`, occurrence);
        }
        return next;
      });
    };

    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    // Lightning lasts a few frames; a capture can hold a stroke to look at it.
    let heldLightning: readonly [flash: number, bearing: number] | null = null;
    // The visitor's place and forecast, when there is one. A held hour keeps
    // the island's own sky and weather (it is for inspection), unless a
    // capture injected its own surroundings.
    let placeMode: PlaceMode = LOCAL_WEATHER_DEFAULT === "off" ? "island" : "approx";
    let weatherPayload: LocalWeatherPayload | null = null;
    let place: SeascapePlace | null = null;
    let injectedSurroundings = false;
    let placeNote = "";
    let sampledAtMs = Number.NaN;
    let sampledWeather: LocalWeatherInput | null = null;
    const surroundingsInUse = (): boolean =>
      injectedSurroundings || (!isFrozen && placeMode !== "island");
    const activePlace = (): SeascapePlace | null => (surroundingsInUse() ? place : null);
    const localWeatherNow = (): LocalWeatherInput | null => {
      if (!weatherPayload || !place || !surroundingsInUse()) return null;
      // The forecast changes over hours: one look every twenty island seconds is plenty.
      if (!(Math.abs(worldMs - sampledAtMs) < 20_000)) {
        sampledAtMs = worldMs;
        sampledWeather = localWeatherAt(weatherPayload, placeUtcMs(worldMs, place));
      }
      return sampledWeather;
    };
    const evaluateNow = (): SeascapeState => {
      const state = evaluateSeascapeAt(
        worldMs,
        elapsedSec,
        seaPresetRef.current,
        skyPresetRef.current,
        { place: activePlace(), localWeather: localWeatherNow() },
      );
      if (heldLightning) {
        return { ...state, lightningFlash: heldLightning[0], lightningBearing: heldLightning[1] };
      }
      // No flashing for visitors who ask for reduced motion: the squall stays dark.
      return reducedMotion && state.lightningFlash > 0 ? { ...state, lightningFlash: 0 } : state;
    };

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

    // Rain and snow load the first time either falls. Visitors who ask for
    // reduced motion get the grey light and the veil without the falling.
    let precipitation: PrecipitationAssembly | null = null;
    let precipitationRequested = false;
    const ensurePrecipitation = (): void => {
      if (precipitationRequested || reducedMotion) return;
      precipitationRequested = true;
      void import("../webgl/precipitation.js")
        .then(({ buildPrecipitation }) => {
          if (disposed || contextLost || gl.isContextLost()) return;
          precipitation = buildPrecipitation(softwareRenderer ? "low" : qualityTier);
          threeScene.add(precipitation.group);
          needsImmediateRender = true;
          startLoop();
        })
        .catch((error: unknown) => {
          console.warn("Rain and snow did not load; the seascape continues without them.", error);
        });
    };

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
        worldMs,
        isLive,
        isFrozen,
        speedMultiplier,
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
    let presetAtMs: number | null = null;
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
        qualityTier,
        isSoftwareRenderer: softwareRenderer,
        dpr: currentDpr,
        emaFrameMs: +emaFrameMs.toFixed(2),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        programs: renderer.info.programs?.length ?? 0,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        worldMs,
        live: isLive,
        speed: isFrozen ? 0 : speedMultiplier,
        clockHour: +s.clockHour.toFixed(3),
        formattedClock: s.formattedClock,
        phaseLabel: s.phaseLabel,
        weatherLabel: s.weatherLabel,
        weatherSource: s.weatherSource,
        placeMode,
        realSky: s.realSky,
        rainAmount: s.rainAmount,
        snowAmount: s.snowAmount,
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
        lightningFlash: s.lightningFlash,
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

      // A preset stays marked only while the island is still near that moment.
      if (presetAtMs !== null && Math.abs(worldMs - presetAtMs) > 20 * 60_000) {
        presetAtMs = null;
        setActiveTimePresetId(null);
      }
      const nextHudKey = `${s.formattedClock}|${s.phaseLabel}|${s.tideLabel}|${s.weatherLabel}|${s.weatherSource}`;
      if (forceHud || nextHudKey !== lastHudKey) {
        lastHudKey = nextHudKey;
        setHud(hudFromState(s, worldMs));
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

      // Island time follows the wall clock at the chosen rate, whatever the
      // frame rate: the animation step is clamped, the clock is not.
      const wallDeltaMs = Math.max(0, nowMs - lastWorldWallMs);
      lastWorldWallMs = nowMs;
      if (isLive) {
        worldMs = localWorldMs();
      } else if (!isFrozen) {
        worldMs += wallDeltaMs * speedMultiplier;
      }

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
      if (latestSeascape.rainAmount > 0.01 || latestSeascape.snowAmount > 0.01) ensurePrecipitation();
      precipitation?.update(elapsedSec, latestSeascape);
      if (showDesk) {
        deskProps.update(elapsedSec, latestSeascape);
        if (glass && !gl.isContextLost()) {
          const sunTrans = windTree
            ? windTree.sampleSunTransmission(glassWorldPos, keyDirVec, elapsedSec)
            : 1;
          glass.update(renderer, elapsedSec, sunTrans, latestSeascape);
        }
      }

      const activeShadowIntervalSec =
        speedMultiplier <= 1 ? 1.5 : fastShadowIntervalSec;
      shadowElapsed += dt;
      if (shadowElapsed >= activeShadowIntervalSec) {
        shadowElapsed = 0;
        renderer.shadowMap.needsUpdate = true;
      }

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

    const setWorldMs = (nextMs: number, frozen: boolean): void => {
      worldMs = nextMs;
      isLive = false;
      isFrozen = frozen;
      if (frozen) clearHibernateTimer();
      sampledAtMs = Number.NaN;
      islandLife?.weatherChanged();
      refreshNow();
      publishPlace();
      publishTelemetry(latestSeascape);
      saveSessionSnapshot();
    };

    // A preset travels to the next time its scene really occurs on the island.
    const jumpToPreset = (id: TimePresetId): void => {
      const from = isFrozen ? worldMs : isLive ? localWorldMs() : worldMs;
      const at = findNextOccurrence(id, from, 31, activePlace());
      // Mark the new moment first: refreshing clears a preset the island has left.
      presetAtMs = at;
      setWorldMs(at, isFrozen);
      publishTelemetry(latestSeascape);
    };

    const goLive = (): void => {
      presetAtMs = null;
      isLive = true;
      isFrozen = false;
      speedMultiplier = 1;
      worldMs = localWorldMs();
      sampledAtMs = Number.NaN;
      islandLife?.weatherChanged();
      refreshNow();
      // Leaving a held hour: the visitor's own sky and weather come back.
      if (!weatherAsked && placeMode !== "island") setPlaceMode(placeMode, false);
      else publishPlace();
      publishTelemetry(latestSeascape);
      saveSessionSnapshot();
    };

    const setSpeedControl = (multiplier: number): void => {
      speedMultiplier = Math.max(0, multiplier);
      isFrozen = false;
      if (speedMultiplier !== 1) isLive = false;
      publishTelemetry(latestSeascape);
      saveSessionSnapshot();
      needsImmediateRender = true;
      startLoop();
    };

    const setSeaPresetControl = (nextSea: SeaStatePreset): void => {
      seaPresetRef.current = nextSea;
      islandLife?.weatherChanged();
      refreshNow();
      publishTelemetry(latestSeascape);
    };

    const setSkyPresetControl = (nextSky: SkyPreset): void => {
      skyPresetRef.current = nextSky;
      islandLife?.weatherChanged();
      refreshNow();
      publishTelemetry(latestSeascape);
    };

    // ---- The visitor's own sky and weather ----
    const FORECAST_UNAVAILABLE_NOTE = "The forecast for your place is not available right now.";
    const publishPlace = (): void => {
      const inUse = weatherPayload !== null && place !== null && surroundingsInUse();
      setPlaceReadout({
        mode: placeMode,
        active: inUse,
        attribution: inUse ? (weatherPayload?.attribution ?? "") : "",
        licenseUrl: inUse ? (weatherPayload?.licenseUrl ?? "") : "",
        temperatureC: inUse ? localTemperatureAt(weatherPayload, Date.now()) : null,
        note: placeNote,
      });
    };
    const applyWeather = (payload: LocalWeatherPayload | null): void => {
      weatherPayload = payload;
      place = payload ? placeOfWeather(payload, -new Date().getTimezoneOffset()) : null;
      sampledAtMs = Number.NaN;
      islandLife?.weatherChanged();
      publishPlace();
      // Before the scene is assembled the first complete frame picks this up;
      // drawing a partial scene now would only delay it.
      if (sceneAssembled) refreshNow();
      else {
        latestSeascape = evaluateNow();
        publishTelemetry(latestSeascape);
      }
    };
    let weatherRequest = 0;
    let weatherAsked = false;
    const keepStillValidForecast = (): boolean =>
      weatherPayload !== null && localWeatherAt(weatherPayload, Date.now()) !== null;
    const requestWeather = (
      position: { readonly lat: number; readonly lon: number } | null,
      isRefresh = false,
    ): void => {
      const request = ++weatherRequest;
      weatherAsked = true;
      // Only a grid cell ever leaves the browser.
      const query = position
        ? `?lat=${snapToWeatherGrid(position.lat)}&lon=${snapToWeatherGrid(position.lon)}`
        : "";
      void fetch(`/api/weather${query}`, { headers: { accept: "application/json" } })
        .then((response) => (response.ok ? response.text() : ""))
        .then((body) => {
          if (disposed || request !== weatherRequest || injectedSurroundings) return;
          const payload = parseLocalWeather(body);
          if (payload) {
            if (placeNote === FORECAST_UNAVAILABLE_NOTE) placeNote = "";
            applyWeather(payload);
            return;
          }
          if (isRefresh && keepStillValidForecast()) return;
          if (placeMode !== "island") {
            placeNote = FORECAST_UNAVAILABLE_NOTE;
          }
          applyWeather(null);
        })
        .catch(() => {
          if (disposed || request !== weatherRequest || injectedSurroundings) return;
          if (isRefresh && keepStillValidForecast()) return;
          placeNote = FORECAST_UNAVAILABLE_NOTE;
          applyWeather(null);
        });
    };
    /** Asks the browser for a position; `prompt` false never shows a permission dialog. */
    const requestPrecise = (prompt: boolean, isRefresh = false): void => {
      const fallBack = (note: string): void => {
        if (disposed || placeMode !== "precise") return;
        if (isRefresh && weatherPayload?.precise) {
          requestWeather(weatherPayload.cell, true);
          return;
        }
        placeMode = "approx";
        placeNote = note;
        changeHabitat((current) => setTrait(current, PLACE_TRAIT, "approx"));
        requestWeather(null);
      };
      const locate = (): void => {
        navigator.geolocation.getCurrentPosition(
          (found) => {
            if (disposed || placeMode !== "precise") return;
            requestWeather({ lat: found.coords.latitude, lon: found.coords.longitude }, isRefresh);
          },
          () => fallBack("Your location was not shared, so the island uses the approximate place."),
          { enableHighAccuracy: false, maximumAge: 60 * 60_000, timeout: 20_000 },
        );
      };
      if (!("geolocation" in navigator)) {
        fallBack("This browser cannot share a location, so the island uses the approximate place.");
      } else if (prompt) {
        locate();
      } else {
        // A return visit or background refresh: never re-prompt; keep any session cell already granted.
        void (navigator.permissions?.query({ name: "geolocation" }) ?? Promise.reject(new Error("unsupported")))
          .then((status) => {
            if (status.state !== "granted") throw new Error("not granted");
            locate();
          })
          .catch(() => {
            if (disposed || placeMode !== "precise") return;
            if (isRefresh && weatherPayload?.precise) {
              requestWeather(weatherPayload.cell, true);
              return;
            }
            // Not allowed any more: the approximate place, until they press again.
            placeMode = "approx";
            publishPlace();
            requestWeather(null);
          });
      }
    };
    const setPlaceMode = (next: PlaceMode, fromVisitor: boolean): void => {
      placeMode = next;
      placeNote = "";
      injectedSurroundings = false;
      if (fromVisitor) changeHabitat((current) => setTrait(current, PLACE_TRAIT, next));
      if (next === "island") {
        weatherRequest++;
        applyWeather(null);
      } else if (next === "precise") {
        publishPlace();
        requestPrecise(fromVisitor);
      } else {
        publishPlace();
        requestWeather(null);
      }
    };
    const cyclePlaceMode = (): void => {
      const index = PLACE_MODE_ORDER.indexOf(placeMode);
      setPlaceMode(PLACE_MODE_ORDER[(index + 1) % PLACE_MODE_ORDER.length] ?? "approx", true);
    };
    {
      const remembered = habitat.traits[PLACE_TRAIT];
      if (remembered === "approx" || remembered === "precise" || remembered === "island") {
        placeMode = remembered;
      }
      publishPlace();
      if (!isFrozen && placeMode !== "island") setPlaceMode(placeMode, false);
    }
    const weatherTimer = window.setInterval(() => {
      if (disposed || document.hidden || injectedSurroundings || isFrozen) return;
      if (placeMode === "precise") requestPrecise(false, true);
      else if (placeMode === "approx") requestWeather(null, true);
      publishPlace();
    }, WEATHER_REFRESH_MS);

    if (typeof window !== "undefined") {
      window.__VAPOR_SEASCAPE_SET__ = (
        hour: number,
        nextSea?: SeaStatePreset,
        nextSky: SkyPreset = "clear",
      ) => {
        if (nextSea) {
          seaPresetRef.current = nextSea;
          setSeaPresetState(nextSea);
        }
        skyPresetRef.current = nextSky;
        setSkyPresetState(nextSky);
        islandLife?.weatherChanged();
        setLive(false);
        setActiveTimePresetId(null);
        setWorldMs(REFERENCE_WORLD_DAY_MS + wrapClockHour(hour) * MS_PER_HOUR, true);
      };
      window.__VAPOR_SEASCAPE_DEBUG__ = {
        setWorldMs: (nextMs: number, frozen = true) => {
          setLive(false);
          setActiveTimePresetId(null);
          setWorldMs(nextMs, frozen);
        },
        setSpeed: (multiplier: number) => {
          if (multiplier !== 1) setLive(false);
          setSpeedControl(multiplier);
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
        holdLightning: (flash: number | null, bearing = 0) => {
          heldLightning = flash === null ? null : [Math.min(1, Math.max(0, flash)), bearing];
          needsImmediateRender = true;
        },
        setSurroundings: (nextPlace: SeascapePlace | null, weather?: unknown) => {
          weatherRequest++;
          placeNote = "";
          injectedSurroundings = nextPlace !== null;
          weatherPayload = nextPlace ? parseLocalWeather(weather) : null;
          place = nextPlace;
          sampledAtMs = Number.NaN;
          islandLife?.weatherChanged();
          publishPlace();
          refreshNow();
        },
        goLive: () => {
          setLive(true);
          setSpeedIndex(0);
          setActiveTimePresetId(null);
          goLive();
        },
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
          // The town plans around the sky to come: the visitor's own, when the island has it.
          islandLife.setForecast((atMs) => {
            const here = activePlace();
            return evaluateSeascapeAt(atMs, 0, seaPresetRef.current, skyPresetRef.current, {
              place: here,
              localWeather:
                weatherPayload && here ? localWeatherAt(weatherPayload, placeUtcMs(atMs, here)) : null,
            });
          });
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

      oceanDeck = buildOceanDeck(keyDirVec, qualityTier);
      syncModernization(true);
      oceanDeck.update(elapsedSec, latestSeascape);
      threeScene.add(oceanDeck.group);

      volumetricVapor = buildVolumetricVapor(keyDirVec, qualityTier);
      volumetricVapor.update(elapsedSec, latestSeascape);
      threeScene.add(volumetricVapor.group);

      if (!softwareRenderer && !gl.isContextLost()) {
        renderer.shadowMap.needsUpdate = true;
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
      window.clearInterval(weatherTimer);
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
      precipitation?.dispose();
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
      jumpToPreset,
      goLive,
      setSpeed: setSpeedControl,
      setSeaPreset: setSeaPresetControl,
      setSkyPreset: setSkyPresetControl,
      setSpyglass: setSpyglassControl,
      cyclePlaceMode,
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

  const handleGoLive = (): void => {
    setLive(true);
    setSpeedIndex(0);
    setActiveTimePresetId(null);
    controllerRef.current?.goLive();
  };

  const handleSelectTimePreset = (id: TimePresetId): void => {
    setLive(false);
    setActiveTimePresetId(id);
    controllerRef.current?.jumpToPreset(id);
  };

  const handleCycleSpeed = (): void => {
    const nextIndex = (speedIndex + 1) % TIME_SPEEDS.length;
    const next = TIME_SPEEDS[nextIndex] ?? TIME_SPEEDS[0]!;
    setSpeedIndex(nextIndex);
    if (next.multiplier !== 1) {
      setLive(false);
      setActiveTimePresetId(null);
    }
    controllerRef.current?.setSpeed(next.multiplier);
  };

  const handleCycleSkyPreset = (): void => {
    const idx = SKY_PRESETS.findIndex((s) => s.id === skyPreset);
    const nextSpec =
      SKY_PRESETS[(idx + 1) % SKY_PRESETS.length] ?? SKY_PRESETS[0]!;
    setSkyPresetState(nextSpec.id);
    controllerRef.current?.setSkyPreset(nextSpec.id);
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
  const activeSkyLabel =
    SKY_PRESETS.find((s) => s.id === skyPreset)?.label ?? "Auto Sky";
  const activeSpeed = TIME_SPEEDS[speedIndex] ?? TIME_SPEEDS[0]!;
  // What is showing, which is the island's own whenever no forecast is in use.
  const shownPlaceMode: PlaceMode = placeReadout.active ? placeReadout.mode : "island";
  const clockReadout = `${hud.weekday} ${hud.formattedClock}`;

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
              fontFamily: "var(--font-mono)",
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
              title={`Sky, time & sea: ${clockReadout} · ${hud.phaseLabel} · ${hud.weatherLabel}`}
              style={{
                ...HUD_PILL,
                fontSize: compactHud ? "10.5px" : "11px",
                border:
                  openPanel === "sky"
                    ? "1px solid rgba(164, 202, 255, 0.75)"
                    : live
                      ? "1px solid rgba(255, 255, 255, 0.20)"
                      : "1px solid rgba(255, 204, 136, 0.55)",
                backgroundColor:
                  openPanel === "sky"
                    ? "rgba(30, 44, 70, 0.96)"
                    : "rgba(22, 27, 38, 0.94)",
                color: openPanel === "sky" ? "#f8fafc" : live ? "#e2e8f0" : "#ffe4ba",
                fontWeight: 500,
                fontVariantNumeric: "tabular-nums",
                padding: compactHud ? "3px 7px" : "4px 9px",
              }}
            >
              {compactHud
                ? `${hud.formattedClock} ▾`
                : `${clockReadout} · ${hud.weatherLabel} ▾`}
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
                  <button
                    type="button"
                    aria-label={
                      live
                        ? `Island time is live (${clockReadout} ${hud.phaseLabel})`
                        : `Return to live island time (${clockReadout} ${hud.phaseLabel})`
                    }
                    title={
                      live
                        ? `Live: the island keeps your local time · ${hud.moonPhaseLabel} · ${hud.weatherLabel}`
                        : `${hud.moonPhaseLabel} · ${hud.weatherLabel} — click to return to the present`
                    }
                    onClick={handleGoLive}
                    style={{
                      ...HUD_PILL,
                      border: live
                        ? "1px solid rgba(255, 204, 136, 0.68)"
                        : "1px solid rgba(255, 255, 255, 0.20)",
                      backgroundColor: live
                        ? "rgba(44, 34, 22, 0.96)"
                        : "rgba(22, 28, 38, 0.94)",
                      color: live ? "#ffebc4" : "#f1f5f9",
                      fontWeight: 600,
                      fontVariantNumeric: "tabular-nums",
                      padding: "4px 9px",
                    }}
                  >
                    {`${clockReadout} · ${hud.phaseLabel}`}
                  </button>

                  <button
                    type="button"
                    onClick={handleCycleSpeed}
                    aria-label={`Change time rate (${activeSpeed.label}, ${activeSpeed.description})`}
                    title={`Time rate: ${activeSpeed.description} (click to change)`}
                    style={{
                      ...HUD_PILL,
                      border:
                        activeSpeed.multiplier === 1
                          ? "1px solid rgba(255, 255, 255, 0.20)"
                          : "1px solid rgba(255, 204, 136, 0.68)",
                      backgroundColor: "rgba(22, 28, 38, 0.94)",
                      color: activeSpeed.multiplier === 1 ? "#e2e8f0" : "#ffebc4",
                      fontVariantNumeric: "tabular-nums",
                      padding: "4px 9px",
                    }}
                  >
                    {`Clock ${activeSpeed.label}`}
                  </button>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  {TIME_OF_DAY_PRESETS.map((preset) => {
                    const active = activeTimePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        title={`Go to the next ${preset.label.toLowerCase()} on the island`}
                        onClick={() => handleSelectTimePreset(preset.id)}
                        style={{
                          ...HUD_PILL,
                          border: active
                            ? "1px solid rgba(164, 202, 255, 0.78)"
                            : "1px solid rgba(255, 255, 255, 0.16)",
                          backgroundColor: active
                            ? "rgba(32, 46, 74, 0.96)"
                            : "rgba(22, 28, 38, 0.94)",
                          color: active ? "#f8fafc" : "#e2e8f0",
                          fontWeight: active ? 600 : 500,
                          padding: "4px 8px",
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

                  <button
                    type="button"
                    onClick={handleCycleSkyPreset}
                    aria-label={`Cycle sky and weather (${activeSkyLabel}, ${hud.weatherLabel})`}
                    title={`Weather: ${activeSkyLabel} · ${hud.weatherLabel}${
                      skyPreset === "auto" && hud.weatherSource === "local" && placeReadout.attribution
                        ? ` · ${placeReadout.attribution}`
                        : ""
                    } (click to cycle)`}
                    style={{
                      ...HUD_PILL,
                      border: "1px solid rgba(255, 255, 255, 0.20)",
                      backgroundColor: "rgba(22, 28, 38, 0.94)",
                      color: "#e2e8f0",
                      padding: "4px 9px",
                    }}
                  >
                    {skyPreset === "auto"
                      ? `${hud.weatherSource === "local" ? "Local" : "Auto"} · ${hud.weatherLabel}`
                      : activeSkyLabel}
                  </button>

                  <button
                    type="button"
                    onClick={() => controllerRef.current?.cyclePlaceMode()}
                    aria-label={`Whose sky and weather the island shows: ${PLACE_LABELS[shownPlaceMode].long}. ${PLACE_LABELS[placeReadout.mode].next}`}
                    title={
                      placeReadout.note ||
                      `The island's sky and weather follow ${PLACE_LABELS[shownPlaceMode].long}. ${PLACE_LABELS[placeReadout.mode].next}${
                        placeReadout.active && placeReadout.attribution ? ` · ${placeReadout.attribution}` : ""
                      }`
                    }
                    style={{
                      ...HUD_PILL,
                      border: placeReadout.active
                        ? "1px solid rgba(160, 214, 255, 0.62)"
                        : "1px solid rgba(255, 255, 255, 0.20)",
                      backgroundColor: "rgba(22, 28, 38, 0.94)",
                      color: "#e2e8f0",
                      padding: "4px 9px",
                    }}
                  >
                    {PLACE_LABELS[shownPlaceMode].short}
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
                          fontFamily: "inherit",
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
                  {`Tonight: ${hud.moonPhaseLabel.toLowerCase()} moon. Kept in this browser only.`}
                </p>
                <p style={{ margin: "4px 0 0", color: "#b8c4d6" }}>
                  {placeReadout.active
                    ? `${hud.weatherSource === "local" ? "Sun, Moon and weather" : "Sun and Moon"} follow ${
                        PLACE_LABELS[placeReadout.mode].long
                      }${
                        placeReadout.temperatureC === null ? "" : ` (${Math.round(placeReadout.temperatureC)}° there now)`
                      }${
                        hud.weatherSource === "local" ? "" : ", with the island's own weather"
                      }. Only a grid square about 25 km across is ever sent, and nothing about it is kept.`
                    : placeReadout.note || "Sun, Moon and weather are the island's own."}
                </p>
                {placeReadout.active && placeReadout.attribution ? (
                  <p style={{ margin: "4px 0 0", color: "#b8c4d6" }}>
                    {placeReadout.licenseUrl ? (
                      <a
                        href={placeReadout.licenseUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        style={{ color: "#cfe3ff", textDecoration: "underline" }}
                      >
                        {placeReadout.attribution}
                      </a>
                    ) : (
                      placeReadout.attribution
                    )}
                  </p>
                ) : null}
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
              <span>{scene.callout.title}</span>
            </div>
            <div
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
