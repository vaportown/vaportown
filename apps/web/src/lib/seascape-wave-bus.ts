// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Shared real-time wave-field signal bus coupling the homepage 3D Seascape
 * (`LaptopByTheSeaStage`) with the rippling dark-ocean backdrop canvases behind
 * the hero panel and the footer bar directly above the seascape.
 *
 * Pure browser-safe TypeScript (zero Three.js, zero React) so it stays tiny in
 * the main bundle and is directly unit- and property-testable in Node.
 */

export interface SeascapeWaveSignal {
  /** Monotonic ocean simulation clock (seconds), phase-locked to the 3D stage when active. */
  readonly simTimeSec: number;
  /** True once the 3D Seascape stage has published live frames. */
  readonly drivenByScene: boolean;
  /** `performance.now()` timestamp of the most recent 3D stage frame publish. */
  readonly lastSceneUpdateMs: number;
  /** Wind speed in m/s (drives wave pace, chop, and capillary steepness). */
  readonly windSpeedMps: number;
  /** Normalized horizontal wind direction X component. */
  readonly windDirX: number;
  /** Normalized horizontal wind direction Z component. */
  readonly windDirZ: number;
  /** Swell amplitude multiplier (0.2 .. 2.2). */
  readonly swell: number;
  /** Turbulence / Beaufort chop multiplier (0.1 .. 2.0). */
  readonly turbulence: number;
  /** Horizontal crest choppiness (0.1 .. 2.0). */
  readonly choppiness: number;
  /** Rain intensity (0 = dry, 1 = heavy squall; drives concentric rain ripples). */
  readonly rainAmount: number;
  /** Cloud cover fraction (0 .. 1; softens directional wave-back shadows when overcast). */
  readonly cloudCoverage: number;
  /** Solar elevation in degrees (-90 .. +90). */
  readonly sunElevationDeg: number;
  /** Solar azimuth in radians (rotates wave-back grazing shadow direction). */
  readonly sunAzimuthRad: number;
  /** Diurnal night blend (0 = day, 1 = night). */
  readonly nightFactor: number;
  /** Live 3D Seascape camera yaw in degrees (-28 .. +28). */
  readonly cameraYawDeg: number;
  /** Live 3D Seascape camera pitch in degrees (4 .. 24). */
  readonly cameraPitchDeg: number;
  /** Monotonic counter incremented when weather, time, or sea-state presets change. */
  readonly revision: number;
}

export interface SeascapeWaveFrameInput {
  readonly simTimeSec: number;
  readonly windSpeedMps: number;
  readonly windDirectionDeg: number;
  readonly swell: number;
  readonly turbulence: number;
  readonly choppiness: number;
  readonly rainAmount: number;
  readonly cloudCoverage: number;
  readonly sunElevationDeg: number;
  readonly sunAzimuthRad: number;
  readonly nightFactor: number;
  readonly cameraYawDeg: number;
  readonly cameraPitchDeg: number;
  readonly revision?: number;
  readonly nowMs?: number;
}

export type WaveSurfaceKind = "hero" | "footer" | "dark" | "black" | "paper" | "light";

/**
 * Maximum wave-trough overlay alpha by polarity and surface kind.
 * Mathematically verified across all 5 palettes x 2 polarities x all 6 surface kinds
 * (including primary/muted inks, --accent, --ok, --warn, --err, --code-ink-on-light,
 * and 9% --surface-hover interactive chips) in `tests/pbt/theme-contrast-pbt.test.ts`
 * to guarantee >= 4.5:1 WCAG AA even at peak wave-trough density.
 */
export const SEASCAPE_BACKDROP_MAX_ALPHA: Record<
  WaveSurfaceKind,
  { readonly light: number; readonly dark: number }
> = {
  hero: { light: 0.21, dark: 0.62 },
  footer: { light: 0.25, dark: 0.58 },
  dark: { light: 0.21, dark: 0.62 },
  black: { light: 0.16, dark: 0.7 },
  paper: { light: 0.32, dark: 0.62 },
  light: { light: 0.25, dark: 0.58 },
} as const;

export const SEASCAPE_BACKDROP_TINT_RGB = {
  light: [140, 196, 238] as const,
  dark: [2, 4, 8] as const,
} as const;

/** Classifies a surface element's CSS classes into its calibrated wave-alpha profile. */
export function classifyWaveSurface(
  classes: { contains(token: string): boolean },
  isWorldFooter = false,
): WaveSurfaceKind {
  if (classes.contains("hero-panel")) return "hero";
  if (classes.contains("sl-footer-bar")) return isWorldFooter ? "footer" : "black";
  if (classes.contains("t-paper")) return "paper";
  if (classes.contains("t-light")) return "light";
  if (classes.contains("t-black") || classes.contains("ui-banner")) return "black";
  return "dark";
}

export interface WaveSliceRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface WaveSurfaceSlice {
  /** Offset in CSS pixels from the surface's top edge where the visible slice starts. */
  readonly sliceTopPx: number;
  /** Height in CSS pixels of the visible slice inside the surface. */
  readonly sliceHeightPx: number;
  /** True when the slice covers the full surface height (no vertical transform needed). */
  readonly coversFullHeight: boolean;
  /** Horizontal destination offset ratio [0..1] inside the surface canvas. */
  readonly dxRatio: number;
  /** Horizontal destination width ratio (0..1] inside the surface canvas. */
  readonly dwRatio: number;
  /** Source rectangle in the offscreen viewport wave buffer (in buffer pixels). */
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
}

/**
 * Computes the visible overscanned slice of a surface element and its exact
 * source sub-rectangle inside the shared viewport wave buffer. Returns `null`
 * when the surface lies completely outside the overscanned viewport.
 */
export function computeWaveSlice(
  rect: WaveSliceRect,
  vpW: number,
  vpH: number,
  glW: number,
  glH: number,
  overscanPx = 180,
): WaveSurfaceSlice | null {
  if (
    rect.width <= 0 ||
    rect.height <= 0 ||
    vpW <= 0 ||
    vpH <= 0 ||
    glW <= 0 ||
    glH <= 0
  ) {
    return null;
  }
  const safeOverscan = Math.max(0, overscanPx);
  const winTop = -safeOverscan;
  const winBottom = vpH + safeOverscan;
  const winH = vpH + 2 * safeOverscan;

  const rectBottom = rect.top + rect.height;
  const rectRight = rect.left + rect.width;

  if (rectBottom <= winTop || rect.top >= winBottom || rectRight <= 0 || rect.left >= vpW) {
    return null;
  }

  const visTop = Math.max(rect.top, winTop);
  const visBottom = Math.min(rectBottom, winBottom);
  const visLeft = Math.max(rect.left, 0);
  const visRight = Math.min(rectRight, vpW);
  const rawSliceHeight = visBottom - visTop;
  const visW = visRight - visLeft;
  if (rawSliceHeight <= 0 || visW <= 0) return null;

  const rawSliceTop = Math.max(0, visTop - rect.top);
  const coversFullHeight = rawSliceTop < 0.5 && Math.abs(rawSliceHeight - rect.height) < 0.5;

  // When slicing a tall or clipped surface, snap to integer CSS pixels inside the
  // overscanned buffer and derive (sy, sh) from the exact snapped region so scrolled
  // document-space wave coordinates stay locked with 0px sub-pixel drift.
  let sliceTopPx: number;
  let sliceHeightPx: number;
  if (coversFullHeight) {
    sliceTopPx = 0;
    sliceHeightPx = rect.height;
  } else {
    sliceTopPx = Math.max(0, Math.ceil(rawSliceTop));
    const actualVisTop = rect.top + sliceTopPx;
    const maxBottom = Math.min(rectBottom, winBottom);
    const maxWithinRect = rect.height - sliceTopPx;
    const snappedH = Math.floor(Math.min(maxBottom - actualVisTop, maxWithinRect));
    if (snappedH <= 0) return null;
    sliceHeightPx = snappedH;
  }

  const actualVisTop = rect.top + sliceTopPx;
  const sx = clamp((visLeft / vpW) * glW, 0, Math.max(0, glW - 1e-3));
  const sy = clamp(((actualVisTop - winTop) / winH) * glH, 0, Math.max(0, glH - 1e-3));
  const sw = clamp((visW / vpW) * glW, 0, glW - sx);
  const sh = clamp((sliceHeightPx / winH) * glH, 0, glH - sy);
  if (sw <= 0 || sh <= 0) return null;

  const dxRatio = clamp((visLeft - rect.left) / rect.width, 0, 1);
  const dwRatio = clamp(visW / rect.width, 0, 1 - dxRatio);

  return {
    sliceTopPx,
    sliceHeightPx,
    coversFullHeight,
    dxRatio,
    dwRatio,
    sx,
    sy,
    sw,
    sh,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

/** Matches `LaptopByTheSeaStage`'s ocean simulation pace formula exactly. */
export function computeSeascapeWavePace(windSpeedMps: number): number {
  const wind = clamp(windSpeedMps, 0.5, 28);
  return 0.56 + Math.min(0.42, Math.max(0, wind - 4.5) * 0.024);
}

/**
 * Builds an initial calm coastal signal from the visitor's local clock so the
 * hero wave backdrop animates immediately on first paint before the lazy 3D
 * Seascape chunk boots further down the page.
 */
export function createDefaultSeascapeWaveSignal(nowDate = new Date()): SeascapeWaveSignal {
  const hours = nowDate.getHours() + nowDate.getMinutes() / 60;
  // Smooth diurnal sun elevation proxy (-28 deg at midnight .. +58 deg at solar noon)
  const dayPhase = ((hours - 6) / 24) * Math.PI * 2;
  const sunElevationDeg = clamp(Math.sin(dayPhase) * 44 + 12, -32, 68);
  const nightFactor = clamp((2 - sunElevationDeg) / 14, 0, 1);
  const sunAzimuthRad = ((hours - 12) / 12) * Math.PI * 0.65;
  const windRad = (148 * Math.PI) / 180;
  return {
    simTimeSec: 4.2,
    drivenByScene: false,
    lastSceneUpdateMs: 0,
    windSpeedMps: 4.4,
    windDirX: Math.cos(windRad),
    windDirZ: Math.sin(windRad),
    swell: 0.78,
    turbulence: 0.52,
    choppiness: 0.76,
    rainAmount: 0,
    cloudCoverage: 0.36,
    sunElevationDeg,
    sunAzimuthRad,
    nightFactor,
    cameraYawDeg: 0,
    cameraPitchDeg: 10.5,
    revision: 0,
  };
}

/**
 * Normalizes and clamps a raw frame published by `LaptopByTheSeaStage`
 * (either WebGL2 or WebGPU Metal backend).
 */
export function normalizeSeascapeFrame(
  input: SeascapeWaveFrameInput,
  prevRevision = 0,
): SeascapeWaveSignal {
  const windRad = (clamp(input.windDirectionDeg, -720, 720) * Math.PI) / 180;
  return {
    simTimeSec: Number.isFinite(input.simTimeSec) ? input.simTimeSec : 4.2,
    drivenByScene: true,
    lastSceneUpdateMs:
      input.nowMs ?? (typeof performance !== "undefined" ? performance.now() : 0),
    windSpeedMps: clamp(input.windSpeedMps, 0.8, 26),
    windDirX: Math.cos(windRad),
    windDirZ: Math.sin(windRad),
    swell: clamp(input.swell, 0.18, 2.2),
    turbulence: clamp(input.turbulence, 0.1, 2.0),
    choppiness: clamp(input.choppiness, 0.1, 2.0),
    rainAmount: clamp(input.rainAmount, 0, 1),
    cloudCoverage: clamp(input.cloudCoverage, 0, 1),
    sunElevationDeg: clamp(input.sunElevationDeg, -90, 90),
    sunAzimuthRad: Number.isFinite(input.sunAzimuthRad) ? input.sunAzimuthRad : 0,
    nightFactor: clamp(input.nightFactor, 0, 1),
    cameraYawDeg: clamp(input.cameraYawDeg, -35, 35),
    cameraPitchDeg: clamp(input.cameraPitchDeg, 2, 32),
    revision: input.revision ?? prevRevision,
  };
}

/**
 * Advances `simTimeSec` smoothly at the exact Seascape `wavePace` when the 3D
 * scene is paused off-screen (e.g., visitor scrolled back to the hero).
 * When the 3D scene has published within `sceneFreshWindowMs`, returns the
 * phase-locked scene clock untouched.
 */
export function advanceSeascapeWaveSignal(
  signal: SeascapeWaveSignal,
  dtMs: number,
  nowMs: number,
  sceneFreshWindowMs = 140,
): SeascapeWaveSignal {
  if (signal.drivenByScene && nowMs - signal.lastSceneUpdateMs <= sceneFreshWindowMs) {
    return signal;
  }
  const safeDt = clamp(dtMs, 0, 50);
  const pace = computeSeascapeWavePace(signal.windSpeedMps);
  return {
    ...signal,
    simTimeSec: signal.simTimeSec + safeDt * 0.001 * pace,
  };
}

type WaveListener = (signal: SeascapeWaveSignal) => void;

let currentSignal: SeascapeWaveSignal = createDefaultSeascapeWaveSignal();
const listeners = new Set<WaveListener>();

/** Reads the current live Seascape wave signal (zero allocation). */
export function getSeascapeWaveSignal(): SeascapeWaveSignal {
  return currentSignal;
}

/**
 * Publishes a live frame from `LaptopByTheSeaStage` (WebGL2 or WebGPU Metal).
 * Notifies listeners immediately when scene controls/weather/camera change,
 * while per-frame clock updates are read directly via `getSeascapeWaveSignal()`
 * to avoid React re-renders on the 60 Hz hot path.
 */
export function publishSeascapeSceneFrame(
  input: SeascapeWaveFrameInput,
  notify = false,
): SeascapeWaveSignal {
  const revChanged = input.revision !== undefined && input.revision !== currentSignal.revision;
  currentSignal = normalizeSeascapeFrame(input, currentSignal.revision);
  if (notify || revChanged) {
    for (const listener of listeners) {
      listener(currentSignal);
    }
  }
  return currentSignal;
}

/**
 * Steps the shared clock forward when the 3D scene is off-screen so hero and
 * footer backdrops remain continuously phase-synchronized.
 */
export function stepSharedSeascapeClock(dtMs: number, nowMs: number): SeascapeWaveSignal {
  currentSignal = advanceSeascapeWaveSignal(currentSignal, dtMs, nowMs);
  return currentSignal;
}

/** Subscribes to discrete Seascape scene state changes (weather, sea state, time, camera). */
export function subscribeSeascapeWaveSignal(listener: WaveListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
