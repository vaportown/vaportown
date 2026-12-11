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

/**
 * Maximum wave-trough overlay alpha by polarity and surface slot.
 * Mathematically verified across all 5 palettes x 2 polarities in
 * `tests/pbt/theme-contrast-pbt.test.ts` to keep muted text >= 4.5:1 WCAG AA.
 */
export const SEASCAPE_BACKDROP_MAX_ALPHA = {
  hero: { light: 0.12, dark: 0.62 },
  footer: { light: 0.13, dark: 0.58 },
} as const;

export const SEASCAPE_BACKDROP_TINT_RGB = {
  light: [8, 16, 26] as const,
  dark: [2, 4, 8] as const,
} as const;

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
