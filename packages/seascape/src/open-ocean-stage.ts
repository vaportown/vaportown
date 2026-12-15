// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Decoupled, framework-free Open Ocean Stage (zero laptop, zero table, zero glass,
 * zero inline styles). Runs on WebGPU-Metal with automatic WebGL2 open-ocean fallback.
 */

import * as THREE from "three";
import {
  CLOUD_FORMATION_PROFILES,
  evaluateSolarState,
  generateBathymetryTextureData,
  toFftEngineParams,
  type LeonidaOceanParams,
} from "./leonida-ocean.js";
import {
  parseLocalWeather,
  snapToWeatherGrid,
  type LocalWeatherPayload,
} from "./local-weather.js";
import {
  buildLiveChillSeaParams,
  computeLocalSeasideTimePresets,
  type LiveSeasideWeatherSummary,
  type SeasideSeaStateOverride,
  type SeasideTimePreset,
  type SeasideWeatherOverride,
} from "./live-location-ocean.js";
import { WebGpuMetalOceanEngine } from "./webgpu-metal-ocean.js";
import { OceanFftGpuEngine } from "./ocean-fft-gpu.js";
import { OceanPdeGpuEngine } from "./ocean-pde-gpu.js";
import { SkyAtmosphereGpuEngine } from "./sky-atmosphere-gpu.js";
import { VolumetricCloudsGpuEngine } from "./volumetric-clouds-gpu.js";
import { LeonidaPostPipeline } from "./leonida-postprocess.js";
import {
  LEONIDA_OCEAN_FRAG,
  LEONIDA_OCEAN_VERT,
  LEONIDA_SKY_FRAG,
  LEONIDA_SKY_VERT,
  STAR_SPHERE_FRAG,
  STAR_SPHERE_VERT,
  buildAllSkyStarGeometry,
  buildRadialOceanGeometry,
} from "./open-ocean-shaders.js";
import {
  AdaptiveFrameGovernor,
  detectInitialRenderTier,
  getStage3dTierBudget,
  isSoftwareRendererLabel,
  readBrowserRenderEnvironment,
  yieldToMain,
} from "./render-governor.js";

export interface OpenOceanStageOptions {
  /** Same-origin weather endpoint (e.g. "/api/weather"), or null to use local clock only. */
  readonly weatherUrl?: string | null;
  /** Whether to render the floating sky/weather/sea HUD pill & popover (default: true). */
  readonly showControls?: boolean;
  /** Accessible label for the rendered ocean canvas. */
  readonly canvasLabel?: string;
  /** Initial optional time-of-day override in hours [0..24). */
  readonly initialTimeHours?: number | null;
  /** Initial optional weather preset override. */
  readonly initialWeather?: SeasideWeatherOverride | null;
  /** Initial optional sea-state calmness/turbulence override. */
  readonly initialSeaState?: SeasideSeaStateOverride | null;
  /** Allow drag-to-orbit camera panning over the open ocean (default: true). */
  readonly interactiveOrbit?: boolean;
  /** Vertical field of view in degrees (default: 46). */
  readonly fovDeg?: number;
  /** Camera altitude above mean sea level in meters (default: 3.2). */
  readonly cameraHeightM?: number;
  /** Initial horizon look pitch in degrees (default: 4.5). */
  readonly initialPitchDeg?: number;
}

export interface OpenOceanStageState {
  readonly backend: "webgpu-metal" | "webgl2" | "fallback";
  readonly fps: number;
  readonly gpuUs: number | null;
  readonly locationLabel: string;
  readonly clockLabel: string;
  readonly weatherLabel: string;
  readonly seaLabel: string;
  readonly isCustom: boolean;
}

export interface OpenOceanStageHandle {
  setTimeOverride(hours: number | null): void;
  setWeatherOverride(weather: SeasideWeatherOverride | null): void;
  setSeaStateOverride(sea: SeasideSeaStateOverride | null): void;
  resetToLive(): void;
  getState(): OpenOceanStageState;
  dispose(): void;
}

const WEATHER_OPTIONS: readonly { readonly id: SeasideWeatherOverride; readonly label: string }[] = [
  { id: "clear", label: "Clear" },
  { id: "cumulus", label: "Cumulus" },
  { id: "fog", label: "Fog" },
  { id: "drizzle", label: "Drizzle" },
  { id: "rain", label: "Rain" },
];

const SEA_OPTIONS: readonly { readonly id: SeasideSeaStateOverride; readonly label: string }[] = [
  { id: "glassy", label: "Glassy" },
  { id: "calm", label: "Calm" },
  { id: "breezy", label: "Breezy" },
  { id: "rough", label: "Rough" },
  { id: "stormy", label: "Stormy" },
];

function hexToLinearVec3(hex: string, out: THREE.Vector3): THREE.Vector3 {
  const c = new THREE.Color(hex);
  c.convertSRGBToLinear();
  return out.set(c.r, c.g, c.b);
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Mounts a decoupled, zero-inline-style Open Ocean seascape (sky, real J2000 stars
 * & Milky Way, volumetric clouds, FFT ocean, drizzle/rain, Blue Hour, Golden Hour,
 * and sea calmness/turbulence presets) into `container`.
 */
export function mountOpenOceanStage(
  container: HTMLElement,
  options: OpenOceanStageOptions = {},
): OpenOceanStageHandle {
  const weatherUrl = options.weatherUrl === undefined ? "/api/weather" : options.weatherUrl;
  const showControls = options.showControls ?? true;
  const interactiveOrbit = options.interactiveOrbit ?? true;
  const fovDeg = options.fovDeg ?? 46;
  const cameraHeightM = options.cameraHeightM ?? 3.2;
  const initialPitchDeg = options.initialPitchDeg ?? 4.5;
  const canvasLabel =
    options.canvasLabel ??
    "Interactive 3D open ocean seascape matched to local time and sky";

  container.classList.add("vt-ocean-stage");
  container.setAttribute("aria-busy", "true");
  container.replaceChildren();

  const mountEl = el("div", "vt-ocean-mount");
  container.appendChild(mountEl);

  let weatherPayload: LocalWeatherPayload | null = null;
  const defaultTimeHours: number | null = options.initialTimeHours ?? 19.65;
  const defaultWeather: SeasideWeatherOverride | null = options.initialWeather ?? "cumulus";
  const defaultSeaState: SeasideSeaStateOverride | null = options.initialSeaState ?? "breezy";
  let overrideTimeHours: number | null = defaultTimeHours;
  let overrideWeather: SeasideWeatherOverride | null = defaultWeather;
  let overrideSeaState: SeasideSeaStateOverride | null = defaultSeaState;
  const isUserCustomized = (): boolean =>
    overrideTimeHours !== defaultTimeHours ||
    overrideWeather !== defaultWeather ||
    overrideSeaState !== defaultSeaState;
  let overrideRev = 0;
  let requestOneShotRepaint: (() => void) | null = null;
  let controlsOpen = false;
  let locBusy = false;
  let disposed = false;
  let backend: "webgpu-metal" | "webgl2" | "fallback" = "fallback";
  let lastFps = 0;
  let lastGpuUs: number | null = null;

  const evalSummary = (): LiveSeasideWeatherSummary =>
    buildLiveChillSeaParams({
      nowMs: Date.now(),
      weatherPayload,
      overrideTimeHours,
      overrideWeather,
      overrideSeaState,
    });

  let latestSummary = evalSummary();
  let latestPresets: readonly SeasideTimePreset[] = computeLocalSeasideTimePresets(
    latestSummary.params,
  );

  // --- Optional Minimal Atmosphere HUD (strictly external CSS, zero inline styles) ---
  let hudGroup: HTMLDivElement | null = null;
  let pillBtn: HTMLButtonElement | null = null;
  let pillDot: HTMLSpanElement | null = null;
  let pillText: HTMLSpanElement | null = null;
  let pillCaret: HTMLSpanElement | null = null;
  let resetBtn: HTMLButtonElement | null = null;
  let panelEl: HTMLDivElement | null = null;
  let rangeInput: HTMLInputElement | null = null;
  let panelClockEl: HTMLSpanElement | null = null;
  const panelId = `vt-ocean-controls-${Math.random().toString(36).slice(2, 8)}`;

  const syncHud = () => {
    latestSummary = evalSummary();
    latestPresets = computeLocalSeasideTimePresets(latestSummary.params);
    const solar = evaluateSolarState(latestSummary.params);

    if (!showControls || !pillBtn || !pillDot || !pillText || !pillCaret || !resetBtn) return;

    const customized = isUserCustomized();
    pillDot.dataset.state = customized
      ? "custom"
      : latestSummary.weatherMatched
        ? "matched"
        : "local";
    const tempPart =
      latestSummary.temperatureC !== null ? ` · ${latestSummary.temperatureC}°C` : "";
    pillText.textContent = `${latestSummary.locationLabel} · ${solar.clockLabel} · ${latestSummary.weatherLabel}${tempPart}`;
    pillCaret.textContent = controlsOpen ? "▴" : "▾";
    pillBtn.setAttribute("aria-expanded", controlsOpen ? "true" : "false");
    resetBtn.classList.toggle("vt-ocean-hidden", !customized);

    if (controlsOpen) {
      renderPanel(solar.clockLabel);
    } else if (panelEl) {
      panelEl.remove();
      panelEl = null;
      rangeInput = null;
      panelClockEl = null;
    }
    requestOneShotRepaint?.();
  };

  const renderPanel = (clockLabel: string) => {
    if (!hudGroup) return;
    if (!panelEl) {
      panelEl = el("div", "vt-ocean-panel");
      panelEl.id = panelId;
      panelEl.setAttribute("role", "region");
      panelEl.setAttribute("aria-label", "Ocean time, weather, and sea controls");
      hudGroup.appendChild(panelEl);
    }
    panelEl.replaceChildren();

    const activeTimeId =
      overrideTimeHours === null
        ? "live"
        : (latestPresets.find((p) => Math.abs(p.hours - overrideTimeHours!) < 0.06)?.id ??
          "custom");

    // 1. Time of day
    const timeSec = el("div", "vt-ocean-section");
    const timeHead = el("div", "vt-ocean-section-head");
    timeHead.appendChild(el("span", "vt-ocean-label", "Time of day"));
    panelClockEl = el(
      "span",
      "vt-ocean-clock",
      `${clockLabel}${overrideTimeHours === null ? " · live" : ""}`,
    );
    timeHead.appendChild(panelClockEl);
    timeSec.appendChild(timeHead);

    const timeChips = el("div", "vt-ocean-chips");
    const liveTimeBtn = el("button", "vt-ocean-chip", "Live");
    liveTimeBtn.type = "button";
    liveTimeBtn.setAttribute("aria-pressed", activeTimeId === "live" ? "true" : "false");
    liveTimeBtn.addEventListener("click", () => handle.setTimeOverride(null));
    timeChips.appendChild(liveTimeBtn);

    for (const preset of latestPresets) {
      const btn = el("button", "vt-ocean-chip", preset.label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", activeTimeId === preset.id ? "true" : "false");
      btn.addEventListener("click", () => handle.setTimeOverride(preset.hours));
      timeChips.appendChild(btn);
    }
    timeSec.appendChild(timeChips);

    rangeInput = el("input", "vt-ocean-range");
    rangeInput.type = "range";
    rangeInput.setAttribute("aria-label", "Time of day hours");
    rangeInput.min = "0";
    rangeInput.max = "23.95";
    rangeInput.step = "0.1";
    rangeInput.value = String(Number(latestSummary.params.timeOfDayHours.toFixed(2)));
    rangeInput.addEventListener("input", () => {
      if (!rangeInput) return;
      overrideTimeHours = Number(rangeInput.value);
      overrideRev += 1;
      latestSummary = evalSummary();
      const s = evaluateSolarState(latestSummary.params);
      if (panelClockEl) panelClockEl.textContent = s.clockLabel;
      if (pillText) {
        const tempPart =
          latestSummary.temperatureC !== null ? ` · ${latestSummary.temperatureC}°C` : "";
        pillText.textContent = `${latestSummary.locationLabel} · ${s.clockLabel} · ${latestSummary.weatherLabel}${tempPart}`;
      }
      if (pillDot) pillDot.dataset.state = "custom";
      if (resetBtn) resetBtn.classList.remove("vt-ocean-hidden");
      requestOneShotRepaint?.();
    });
    rangeInput.addEventListener("change", () => syncHud());
    timeSec.appendChild(rangeInput);
    panelEl.appendChild(timeSec);

    // 2. Weather
    const weatherSec = el("div", "vt-ocean-section");
    weatherSec.appendChild(el("span", "vt-ocean-label", "Weather"));
    const weatherChips = el("div", "vt-ocean-chips");
    const liveWeatherBtn = el("button", "vt-ocean-chip", "Live");
    liveWeatherBtn.type = "button";
    liveWeatherBtn.setAttribute("aria-pressed", overrideWeather === null ? "true" : "false");
    liveWeatherBtn.addEventListener("click", () => handle.setWeatherOverride(null));
    weatherChips.appendChild(liveWeatherBtn);

    for (const opt of WEATHER_OPTIONS) {
      const btn = el("button", "vt-ocean-chip", opt.label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", overrideWeather === opt.id ? "true" : "false");
      btn.addEventListener("click", () => handle.setWeatherOverride(opt.id));
      weatherChips.appendChild(btn);
    }
    weatherSec.appendChild(weatherChips);
    panelEl.appendChild(weatherSec);

    // 3. Sea state
    const seaSec = el("div", "vt-ocean-section");
    seaSec.appendChild(el("span", "vt-ocean-label", "Sea"));
    const seaChips = el("div", "vt-ocean-chips");
    const liveSeaBtn = el("button", "vt-ocean-chip", "Live");
    liveSeaBtn.type = "button";
    liveSeaBtn.setAttribute("aria-pressed", overrideSeaState === null ? "true" : "false");
    liveSeaBtn.addEventListener("click", () => handle.setSeaStateOverride(null));
    seaChips.appendChild(liveSeaBtn);

    for (const opt of SEA_OPTIONS) {
      const btn = el("button", "vt-ocean-chip", opt.label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", overrideSeaState === opt.id ? "true" : "false");
      btn.addEventListener("click", () => handle.setSeaStateOverride(opt.id));
      seaChips.appendChild(btn);
    }
    seaSec.appendChild(seaChips);
    panelEl.appendChild(seaSec);

    // 4. Footer metadata + optional Refine location
    const footer = el("div", "vt-ocean-footer");
    footer.appendChild(
      el(
        "span",
        "vt-ocean-meta",
        latestSummary.precise
          ? "Local sky on a 0.25° grid"
          : latestSummary.weatherMatched
            ? "Auto-matched region"
            : "Local clock sky",
      ),
    );
    if (weatherUrl && !latestSummary.precise && typeof navigator !== "undefined" && navigator.geolocation) {
      const locBtn = el("button", "vt-ocean-action", locBusy ? "Locating…" : "Refine location");
      locBtn.type = "button";
      locBtn.disabled = locBusy;
      locBtn.title = "Snap coordinates to a 0.25° grid to refine local sky, stars, and weather";
      locBtn.addEventListener("click", () => {
        if (locBusy || !navigator.geolocation || !weatherUrl) return;
        locBusy = true;
        syncHud();
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = snapToWeatherGrid(pos.coords.latitude);
            const lon = snapToWeatherGrid(pos.coords.longitude);
            const sep = weatherUrl.includes("?") ? "&" : "?";
            void fetch(
              `${weatherUrl}${sep}lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`,
              { headers: { accept: "application/json" } },
            )
              .then((res) => (res.ok ? res.json() : null))
              .then((raw) => {
                const parsed = parseLocalWeather(raw);
                if (parsed && !disposed) {
                  weatherPayload = parsed;
                  overrideRev += 1;
                }
              })
              .catch(() => {})
              .finally(() => {
                locBusy = false;
                if (!disposed) syncHud();
              });
          },
          () => {
            locBusy = false;
            if (!disposed) syncHud();
          },
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 600_000 },
        );
      });
      footer.appendChild(locBtn);
    }
    panelEl.appendChild(footer);
  };

  const onWindowKeyDown = (e: KeyboardEvent) => {
    if (controlsOpen && e.key === "Escape") {
      controlsOpen = false;
      syncHud();
      pillBtn?.focus();
    }
  };
  const onWindowPointerDown = (e: PointerEvent) => {
    if (controlsOpen && hudGroup && e.target instanceof Node && !hudGroup.contains(e.target)) {
      controlsOpen = false;
      syncHud();
    }
  };

  if (showControls) {
    hudGroup = el("div", "vt-ocean-hud");
    hudGroup.setAttribute("role", "group");
    hudGroup.setAttribute("aria-label", "Live local ocean atmosphere");

    const row = el("div", "vt-ocean-pill-row");
    pillBtn = el("button", "vt-ocean-pill");
    pillBtn.type = "button";
    pillBtn.setAttribute("aria-controls", panelId);
    pillBtn.setAttribute("aria-expanded", "false");
    pillBtn.title = "Adjust time of day, weather, or sea state";

    pillDot = el("span", "vt-ocean-dot");
    pillText = el("span");
    pillCaret = el("span", "vt-ocean-caret", "▾");
    pillCaret.setAttribute("aria-hidden", "true");
    pillBtn.append(pillDot, pillText, pillCaret);
    pillBtn.addEventListener("click", () => {
      controlsOpen = !controlsOpen;
      syncHud();
    });

    resetBtn = el("button", "vt-ocean-pill vt-ocean-pill-reset vt-ocean-hidden", "Back to live");
    resetBtn.type = "button";
    resetBtn.title = "Return to your current local time, weather, and sea state";
    resetBtn.addEventListener("click", () => handle.resetToLive());

    row.append(pillBtn, resetBtn);
    hudGroup.appendChild(row);
    container.appendChild(hudGroup);

    window.addEventListener("keydown", onWindowKeyDown);
    window.addEventListener("pointerdown", onWindowPointerDown);
    syncHud();
  }

  // Optional automatic coarse weather fetch (same-origin only)
  const weatherAbort = new AbortController();
  if (weatherUrl) {
    void fetch(weatherUrl, {
      headers: { accept: "application/json" },
      signal: weatherAbort.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((raw) => {
        const parsed = parseLocalWeather(raw);
        if (parsed && !disposed && !weatherAbort.signal.aborted) {
          weatherPayload = parsed;
          overrideRev += 1;
          syncHud();
        }
      })
      .catch(() => {
        // Offline or preview without /api/weather keeps local-clock ocean cleanly.
      });
  }

  // --- Render engine boot: WebGPU-Metal primary, pure Open Ocean WebGL2 fallback ---
  let activeCleanup: (() => void) | null = null;
  const reducedMotion =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

  const attachOrbitListeners = (
    canvas: HTMLCanvasElement,
    onDelta: (dx: number, dy: number) => void,
  ): (() => void) => {
    if (!interactiveOrbit) return () => {};
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.dataset.dragging = "true";
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      onDelta(dx, dy);
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      canvas.dataset.dragging = "false";
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
  };

  const startWebGl2 = async () => {
    if (disposed) return;
    const cancelGuard = { get cancelled() { return disposed; } };
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: false,
        powerPreference: "default",
      });
    } catch {
      backend = "fallback";
      container.setAttribute("aria-busy", "false");
      return;
    }

    backend = "webgl2";
    const initW = Math.max(mountEl.clientWidth || 1280, 64);
    const initH = Math.max(mountEl.clientHeight || 520, 64);
    const glProbe = renderer.getContext();
    const dbgInfo = glProbe.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = dbgInfo
      ? String(glProbe.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL))
      : String(glProbe.getParameter(glProbe.RENDERER) ?? "");
    const isSoftwareGl = isSoftwareRendererLabel(rendererStr);
    const env = readBrowserRenderEnvironment({
      reducedMotion,
      isSoftwareRenderer: isSoftwareGl,
    });
    const initialTier = detectInitialRenderTier(env);
    const governor = new AdaptiveFrameGovernor({
      initialTier,
      isSoftwareRenderer: isSoftwareGl,
      surface: "stage3d",
    });
    const resolveDpr = () =>
      Math.min(
        window.devicePixelRatio || (isSoftwareGl ? 0.5 : 1),
        getStage3dTierBudget(governor.tier, isSoftwareGl).maxDpr,
      );
    let dpr = resolveDpr();

    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH, false);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = "vt-ocean-canvas";
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", canvasLabel);
    mountEl.replaceChildren(renderer.domElement);

    const pixelW = Math.max(64, Math.round(initW * dpr));
    const pixelH = Math.max(64, Math.round(initH * dpr));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(fovDeg, initW / initH, 0.2, 4200);

    let liveSummary = evalSummary();
    let syncedRev = overrideRev;
    let lastLiveSyncMs = performance.now();

    if (!(await yieldToMain(cancelGuard))) {
      renderer.dispose();
      return;
    }

    const compactVolumes = isSoftwareGl || initialTier === "low";
    const fftEngine = new OceanFftGpuEngine(renderer, toFftEngineParams(liveSummary.params));
    const pdeEngine = new OceanPdeGpuEngine(renderer, compactVolumes ? 64 : 128);
    const atmosEngine = new SkyAtmosphereGpuEngine(renderer);
    const cloudEngine = new VolumetricCloudsGpuEngine(renderer, pixelW, pixelH, {
      initialFormation: liveSummary.params.cloudFormation,
      shapeSize: compactVolumes ? 32 : 48,
      detailSize: compactVolumes ? 16 : 24,
      weatherSize: compactVolumes ? 128 : 192,
      envWidth: compactVolumes ? 192 : 256,
      envHeight: compactVolumes ? 96 : 128,
    });
    const postPipeline = new LeonidaPostPipeline(renderer, pixelW, pixelH);

    if (!(await yieldToMain(cancelGuard))) {
      fftEngine.dispose();
      pdeEngine.dispose();
      atmosEngine.dispose();
      cloudEngine.dispose();
      postPipeline.dispose();
      renderer.dispose();
      return;
    }

    const bathResult = generateBathymetryTextureData(liveSummary.params, compactVolumes ? 64 : 128);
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

    const eqToLocalMat = new THREE.Matrix3();
    const localToEqMat = new THREE.Matrix3();

    const sharedFogUniforms = {
      uFogNoise3DTex: { value: cloudEngine.shape3DTex },
      uFogDensity: { value: liveSummary.params.fogDensity },
      uFogHeightM: { value: liveSummary.params.fogHeightM },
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

    const skyGeo = new THREE.SphereGeometry(2400, 40, 24);
    const skyMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: LEONIDA_SKY_VERT,
      fragmentShader: LEONIDA_SKY_FRAG,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.renderOrder = 0;
    scene.add(skyMesh);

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

    let yawDeg = 0;
    let pitchDeg = initialPitchDeg;
    let targetYawDeg = 0;
    let targetPitchDeg = initialPitchDeg;
    let pausedGap = false;
    let oneShotRafId = 0;
    let rafId = 0;
    let contextLost = false;
    const scheduleOneShot = () => {
      if (disposed || contextLost || oneShotRafId || rafId) return;
      oneShotRafId = requestAnimationFrame(() => {
        oneShotRafId = 0;
        if (disposed || contextLost) return;
        try {
          renderFrame(16);
        } catch {
          governor.reportFatalGpuEvent();
        }
      });
    };
    requestOneShotRepaint = scheduleOneShot;

    const detachOrbit = attachOrbitListeners(renderer.domElement, (dx, dy) => {
      targetYawDeg = Math.max(-180, Math.min(180, targetYawDeg - dx * 0.16));
      targetPitchDeg = Math.max(1.5, Math.min(26, targetPitchDeg + dy * 0.11));
      if (reducedMotion || governor.tier === "static") {
        yawDeg = targetYawDeg;
        pitchDeg = targetPitchDeg;
        scheduleOneShot();
      }
    });

    const syncSize = () => {
      if (disposed || contextLost) return;
      const w = Math.max(mountEl.clientWidth || 1280, 64);
      const h = Math.max(mountEl.clientHeight || 520, 64);
      dpr = resolveDpr();
      const budget = getStage3dTierBudget(governor.tier, isSoftwareGl);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const pw = Math.max(64, Math.round(w * dpr));
      const ph = Math.max(64, Math.round(h * dpr));
      cloudEngine.resize(pw, ph, budget.cloudQuality);
      postPipeline.resize(pw, ph);
      skyUniforms.uViewportSize.value.set(pw, ph);
      starUniforms.uPixelRatio.value = dpr;
      if (reducedMotion || governor.tier === "static") scheduleOneShot();
    };
    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(mountEl);

    let inViewport = true;
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const visibleNow = entries[0]?.isIntersecting ?? true;
              if (!visibleNow || !inViewport) pausedGap = true;
              inViewport = visibleNow;
            },
            { rootMargin: "160px" },
          )
        : null;
    io?.observe(container);
    const onVisibilityChange = () => {
      pausedGap = true;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    let simTimeSec = 4.2;
    let lastRenderNow = Number.NaN;
    let frames = 0;
    let statWindowStart = performance.now();
    let firstDone = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      pausedGap = true;
      cancelAnimationFrame(rafId);
      rafId = 0;
    };
    const onContextRestored = () => {
      contextLost = false;
      pausedGap = true;
      scheduleOneShot();
      if (!reducedMotion && governor.tier !== "static" && !rafId) {
        statWindowStart = performance.now();
        frames = 0;
        rafId = requestAnimationFrame(tick);
      }
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    const renderFrame = (dtMs: number) => {
      if (contextLost || renderer.getContext().isContextLost()) return;
      if (syncedRev !== overrideRev || performance.now() - lastLiveSyncMs > 15_000) {
        liveSummary = evalSummary();
        syncedRev = overrideRev;
        lastLiveSyncMs = performance.now();
      }
      const budget = getStage3dTierBudget(governor.tier, isSoftwareGl);
      const p: LeonidaOceanParams =
        budget.cloudQuality === "fast"
          ? { ...liveSummary.params, cloudQuality: "fast" as const }
          : liveSummary.params;
      const wavePace = 0.56 + Math.min(0.42, Math.max(0, p.windSpeedMps - 4.5) * 0.024);
      const simDt = reducedMotion || governor.tier === "static" ? 0 : dtMs * 0.001 * wavePace;
      simTimeSec += simDt;

      yawDeg += (targetYawDeg - yawDeg) * Math.min(1, dtMs * 0.012);
      pitchDeg += (targetPitchDeg - pitchDeg) * Math.min(1, dtMs * 0.012);
      const yRad = (yawDeg * Math.PI) / 180;
      const pRad = (pitchDeg * Math.PI) / 180;
      camera.position.set(0, cameraHeightM, 0);
      camera.lookAt(
        Math.sin(yRad) * Math.cos(pRad) * 60,
        cameraHeightM - Math.sin(pRad) * 60,
        -Math.cos(yRad) * Math.cos(pRad) * 60,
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
        {
          envRefreshInterval: budget.envRefreshInterval,
          envMaxSteps: budget.cloudQuality === "fast" ? 18 : 28,
        },
      );
      if (fftEngine.supported) {
        fftEngine.update(simTimeSec, simDt, toFftEngineParams(p));
      }
      if (simDt > 0 && p.rainAmount > 0.02) {
        pdeEngine.step(simTimeSec, simDt, 0, p.rainAmount);
      }

      const solar = evaluateSolarState(p);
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

      skyUniforms.uCloudViewTex.value = cloudEngine.cloudViewRT.texture;
      skyUniforms.uSunDir.value.set(solar.sunDir[0], solar.sunDir[1], solar.sunDir[2]);
      skyUniforms.uMoonDir.value.set(solar.moonDir[0], solar.moonDir[1], solar.moonDir[2]);
      skyUniforms.uMoonIllum.value = solar.moonIllumination;
      skyUniforms.uNightFactor.value = solar.nightFactor;
      skyUniforms.uTime.value = simTimeSec;

      starUniforms.uCloudViewTex.value = cloudEngine.cloudViewRT.texture;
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
      oceanUniforms.uCrestBreaking.value = p.crestBreaking;
      oceanUniforms.uFoamIntensity.value = p.foamIntensity;
      oceanUniforms.uTurbulence.value = p.turbulence;
      oceanUniforms.uMicroDetail.value = p.microDetail;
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

      oceanUniforms.uCamXZ.value.set(camera.position.x, camera.position.z);
      skyMesh.position.copy(camera.position);

      renderer.setRenderTarget(postPipeline.sceneRT);
      renderer.clear();
      renderer.render(scene, camera);
      postPipeline.render(p, simTimeSec, yawDeg);
      if (!firstDone) {
        firstDone = true;
        container.setAttribute("aria-busy", "false");
      }
    };

    const tick = (now: number) => {
      if (disposed || contextLost || governor.tier === "static") {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
      if (!inViewport || document.hidden) {
        pausedGap = true;
        return;
      }
      const budget = getStage3dTierBudget(governor.tier, isSoftwareGl);
      if (budget.targetFps <= 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        return;
      }
      const targetIntervalMs = 1000 / budget.targetFps;
      const elapsed = Number.isFinite(lastRenderNow) ? now - lastRenderNow : Infinity;
      if (elapsed < targetIntervalMs - 1) return;
      const prevRender = lastRenderNow;
      const wasGap = pausedGap;
      pausedGap = false;
      lastRenderNow = now;
      const t0 = performance.now();
      try {
        renderFrame(Math.min(50, Math.max(1, elapsed)));
      } catch {
        governor.reportFatalGpuEvent();
        cancelAnimationFrame(rafId);
        rafId = 0;
        return;
      }
      const workMs = performance.now() - t0;
      const frameDeltaMs = !wasGap && Number.isFinite(prevRender) ? now - prevRender : 0;
      const step = governor.recordFrame(workMs, frameDeltaMs, targetIntervalMs);
      if (step.tierChanged) syncSize();
      if (step.shouldPause) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        lastFps = 0;
        return;
      }
      if (wasGap) {
        statWindowStart = now;
        frames = 1;
        return;
      }
      frames += 1;
      const statElapsed = now - statWindowStart;
      if (statElapsed >= 500) {
        lastFps = Math.round((frames * 1000) / Math.max(statElapsed, 1));
        frames = 0;
        statWindowStart = now;
      }
    };

    try {
      renderFrame(16);
    } catch {
      governor.reportFatalGpuEvent();
      container.setAttribute("aria-busy", "false");
    }
    if (!reducedMotion && governor.tier !== "static") {
      statWindowStart = performance.now();
      pausedGap = true;
      rafId = requestAnimationFrame(tick);
    }

    activeCleanup = () => {
      requestOneShotRepaint = null;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(oneShotRafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      io?.disconnect();
      resizeObserver.disconnect();
      detachOrbit();
      skyGeo.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      oceanGeo.dispose();
      oceanMat.dispose();
      bathTex.dispose();
      fftEngine.dispose();
      pdeEngine.dispose();
      atmosEngine.dispose();
      cloudEngine.dispose();
      postPipeline.dispose();
      renderer.dispose();
    };
  };

  // Try native WebGPU-Metal first (zero laptop/table/glass — pure open ocean!), else WebGL2!
  const metalEnv = readBrowserRenderEnvironment({ reducedMotion });
  const metalInitialTier = detectInitialRenderTier(metalEnv);
  const metalGovernor = new AdaptiveFrameGovernor({
    initialTier: metalInitialTier,
    isSoftwareRenderer: false,
    surface: "stage3d",
  });
  const metalInitialBudget = getStage3dTierBudget(metalInitialTier, false);

  const initW = Math.max(mountEl.clientWidth || 1280, 64);
  const initH = Math.max(mountEl.clientHeight || 520, 64);
  let metalDpr = Math.min(window.devicePixelRatio || 1, metalInitialBudget.maxDpr);
  const metalCanvas = document.createElement("canvas");
  metalCanvas.width = Math.max(64, Math.round(initW * metalDpr));
  metalCanvas.height = Math.max(64, Math.round(initH * metalDpr));
  metalCanvas.className = "vt-ocean-canvas";
  metalCanvas.setAttribute("role", "img");
  metalCanvas.setAttribute("aria-label", canvasLabel);

  let metalLost = false;
  void WebGpuMetalOceanEngine.create(
    metalCanvas,
    metalCanvas.width,
    metalCanvas.height,
    [4, 4],
    {
      cloudScale: metalInitialBudget.cloudScale,
      causticIntervalSec: metalInitialBudget.causticIntervalSec,
      enableReadbacks: metalInitialBudget.enableReadbacks,
      maxInFlightFrames: 2,
      onDeviceLost: () => {
        if (disposed || metalLost) return;
        metalLost = true;
        activeCleanup?.();
        activeCleanup = null;
        void startWebGl2();
      },
    },
  )
    .then((metalEngine) => {
      if (disposed || metalLost) {
        metalEngine?.dispose();
        return;
      }
      if (!metalEngine) {
        void startWebGl2();
        return;
      }

      backend = "webgpu-metal";
      mountEl.replaceChildren(metalCanvas);

      let liveSummary = evalSummary();
      let syncedRev = overrideRev;
      let lastLiveSyncMs = performance.now();

      let yawDeg = 0;
      let pitchDeg = initialPitchDeg;
      let targetYawDeg = 0;
      let targetPitchDeg = initialPitchDeg;
      let metalPausedGap = false;
      let rafId = 0;
      let oneShotRafId = 0;

      const scheduleMetalOneShot = () => {
        if (disposed || metalLost || oneShotRafId || rafId) return;
        oneShotRafId = requestAnimationFrame(() => {
          oneShotRafId = 0;
          if (disposed || metalLost) return;
          try {
            renderMetalFrame(16, true);
          } catch {
            metalGovernor.reportFatalGpuEvent();
          }
        });
      };
      requestOneShotRepaint = scheduleMetalOneShot;

      const detachOrbit = attachOrbitListeners(metalCanvas, (dx, dy) => {
        targetYawDeg = Math.max(-180, Math.min(180, targetYawDeg - dx * 0.16));
        targetPitchDeg = Math.max(1.5, Math.min(26, targetPitchDeg + dy * 0.11));
        if (reducedMotion || metalGovernor.tier === "static") {
          yawDeg = targetYawDeg;
          pitchDeg = targetPitchDeg;
          scheduleMetalOneShot();
        }
      });

      const syncMetalSize = () => {
        if (disposed || metalLost) return;
        const w = Math.max(mountEl.clientWidth || 1280, 64);
        const h = Math.max(mountEl.clientHeight || 520, 64);
        const budget = getStage3dTierBudget(metalGovernor.tier, false);
        metalDpr = Math.min(window.devicePixelRatio || 1, budget.maxDpr);
        const pw = Math.max(64, Math.round(w * metalDpr));
        const ph = Math.max(64, Math.round(h * metalDpr));
        if (metalCanvas.width !== pw || metalCanvas.height !== ph) {
          metalCanvas.width = pw;
          metalCanvas.height = ph;
        }
        metalEngine.setQualityOptions({
          cloudScale: budget.cloudScale,
          causticIntervalSec: budget.causticIntervalSec,
          enableReadbacks: budget.enableReadbacks,
          deferResize: true,
        });
        metalEngine.resize(pw, ph);
        if (reducedMotion || metalGovernor.tier === "static") scheduleMetalOneShot();
      };
      const resizeObserver = new ResizeObserver(syncMetalSize);
      resizeObserver.observe(mountEl);

      let inViewport = true;
      const io =
        typeof IntersectionObserver !== "undefined"
          ? new IntersectionObserver(
              (entries) => {
                const visibleNow = entries[0]?.isIntersecting ?? true;
                if (!visibleNow || !inViewport) metalPausedGap = true;
                inViewport = visibleNow;
              },
              { rootMargin: "160px" },
            )
          : null;
      io?.observe(container);
      const onMetalVisibilityChange = () => {
        metalPausedGap = true;
      };
      document.addEventListener("visibilitychange", onMetalVisibilityChange);

      let simTimeSec = 4.2;
      let lastRenderNow = Number.NaN;
      let frames = 0;
      let statWindowStart = performance.now();
      let firstDone = false;

      const renderMetalFrame = (dtMs: number, force = false): boolean => {
        if (metalLost) return false;
        const refreshNeeded = syncedRev !== overrideRev || performance.now() - lastLiveSyncMs > 15_000;
        if (!force && !refreshNeeded && !metalEngine.canAcceptFrame()) return false;
        if (refreshNeeded) {
          liveSummary = evalSummary();
          syncedRev = overrideRev;
          lastLiveSyncMs = performance.now();
        }
        const wavePace =
          0.56 + Math.min(0.42, Math.max(0, liveSummary.params.windSpeedMps - 4.5) * 0.024);
        const simDt = reducedMotion || metalGovernor.tier === "static" ? 0 : dtMs * 0.001 * wavePace;
        simTimeSec += simDt;

        yawDeg += (targetYawDeg - yawDeg) * Math.min(1, dtMs * 0.012);
        pitchDeg += (targetPitchDeg - pitchDeg) * Math.min(1, dtMs * 0.012);
        const yRad = (yawDeg * Math.PI) / 180;
        const pRad = (pitchDeg * Math.PI) / 180;

        const isCuratedSunset = overrideTimeHours !== null && Math.abs(overrideTimeHours - 19.65) < 0.05;
        const sunsetAz = (-16 * Math.PI) / 180;
        const sunsetEl = (8.2 * Math.PI) / 180;
        const sunsetCos = Math.cos(sunsetEl);
        const sunsetSunDir: readonly [number, number, number] = [
          Math.sin(sunsetAz) * sunsetCos,
          Math.sin(sunsetEl),
          -Math.cos(sunsetAz) * sunsetCos,
        ];

        const submitted = metalEngine.render(
          liveSummary.params,
          {
            position: [0, cameraHeightM, 0],
            target: [
              Math.sin(yRad) * Math.cos(pRad) * 60,
              cameraHeightM - Math.sin(pRad) * 60,
              -Math.cos(yRad) * Math.cos(pRad) * 60,
            ],
            fovDeg,
          },
          simTimeSec,
          isCuratedSunset
            ? {
                curatedSunDir: sunsetSunDir,
                curatedTwilightFactor: 0.92,
                curatedNightFactor: 0.04,
                curatedExposureGain: 1.02,
                cloudLabPreset: "cumulus",
                cloudLabSeed: 18,
                cloudLabDirect: [5.85, 1.92, 0.56],
                cloudLabSky: [0.28, 0.22, 0.44],
                cloudLabBounce: [0.14, 0.062, 0.058],
                cloudLabRays: 1.75,
                cloudLabHaze: 1.42,
                cloudLabHalo: 1.38,
                bypassBackpressure: force,
              }
            : {
                cloudLabPreset:
                  liveSummary.params.cloudFormation === "stratocumulus"
                    ? "stratocumulus"
                    : "cumulus",
                cloudLabSeed: 18,
                bypassBackpressure: force,
              },
        );
        if (!submitted) return false;

        if (!firstDone) {
          firstDone = true;
          container.setAttribute("aria-busy", "false");
        }
        return true;
      };

      const tick = (now: number) => {
        if (disposed || metalLost || metalGovernor.tier === "static") {
          rafId = 0;
          return;
        }
        rafId = requestAnimationFrame(tick);
        if (!inViewport || document.hidden) {
          metalPausedGap = true;
          return;
        }
        const budget = getStage3dTierBudget(metalGovernor.tier, false);
        if (budget.targetFps <= 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          return;
        }
        const targetIntervalMs = 1000 / budget.targetFps;
        const elapsed = Number.isFinite(lastRenderNow) ? now - lastRenderNow : Infinity;
        if (elapsed < targetIntervalMs - 1) return;
        const prevRender = lastRenderNow;
        const wasGap = metalPausedGap;
        const t0 = performance.now();
        let submitted = false;
        try {
          submitted = renderMetalFrame(Math.min(50, Math.max(1, elapsed)));
        } catch {
          metalGovernor.reportFatalGpuEvent();
          cancelAnimationFrame(rafId);
          rafId = 0;
          return;
        }
        if (!submitted) return;
        metalPausedGap = false;
        lastRenderNow = now;
        const workMs = performance.now() - t0;
        const frameDeltaMs = !wasGap && Number.isFinite(prevRender) ? now - prevRender : 0;
        const step = metalGovernor.recordFrame(workMs, frameDeltaMs, targetIntervalMs);
        if (step.tierChanged) syncMetalSize();
        if (step.shouldPause) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          lastFps = 0;
          return;
        }
        if (wasGap) {
          statWindowStart = now;
          frames = 1;
          return;
        }
        frames += 1;
        const statElapsed = now - statWindowStart;
        if (statElapsed >= 500) {
          lastFps = Math.round((frames * 1000) / Math.max(statElapsed, 1));
          lastGpuUs = metalEngine.getTelemetry().gpuUs;
          frames = 0;
          statWindowStart = now;
        }
      };

      const cleanupMetal = () => {
        requestOneShotRepaint = null;
        cancelAnimationFrame(rafId);
        rafId = 0;
        cancelAnimationFrame(oneShotRafId);
        oneShotRafId = 0;
        document.removeEventListener("visibilitychange", onMetalVisibilityChange);
        io?.disconnect();
        resizeObserver.disconnect();
        detachOrbit();
        metalEngine.dispose();
      };

      // Render 2 warm frames so temporal cloud history stabilizes even under reduced-motion
      try {
        renderMetalFrame(16, true);
        renderMetalFrame(16, true);
      } catch {
        metalLost = true;
        cleanupMetal();
        if (!disposed) void startWebGl2();
        return;
      }
      if (!reducedMotion && metalGovernor.tier !== "static") {
        statWindowStart = performance.now();
        metalPausedGap = true;
        rafId = requestAnimationFrame(tick);
      }

      activeCleanup = cleanupMetal;
    })
    .catch(() => {
      if (!disposed && !metalLost) void startWebGl2();
    });

  const handle: OpenOceanStageHandle = {
    setTimeOverride(hours) {
      overrideTimeHours = hours;
      overrideRev += 1;
      syncHud();
    },
    setWeatherOverride(weather) {
      overrideWeather = weather;
      overrideRev += 1;
      syncHud();
    },
    setSeaStateOverride(sea) {
      overrideSeaState = sea;
      overrideRev += 1;
      syncHud();
    },
    resetToLive() {
      overrideTimeHours = defaultTimeHours;
      overrideWeather = defaultWeather;
      overrideSeaState = defaultSeaState;
      overrideRev += 1;
      syncHud();
    },
    getState() {
      const solar = evaluateSolarState(latestSummary.params);
      return {
        backend,
        fps: lastFps,
        gpuUs: lastGpuUs,
        locationLabel: latestSummary.locationLabel,
        clockLabel: solar.clockLabel,
        weatherLabel: latestSummary.weatherLabel,
        seaLabel: latestSummary.seaLabel,
        isCustom: latestSummary.isCustom,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      weatherAbort.abort();
      window.removeEventListener("keydown", onWindowKeyDown);
      window.removeEventListener("pointerdown", onWindowPointerDown);
      activeCleanup?.();
      activeCleanup = null;
      container.replaceChildren();
    },
  };

  return handle;
}
