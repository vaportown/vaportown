// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Maps the visitor's real local clock, astronomical moon phase, coarse/precise
 * Earth coordinates, and live `/api/weather` forecast into calm, chill
 * Leonida Ocean + Sky + 3D Volumetric Cloud parameters for the homepage
 * "Laptop by the Sea" showcase.
 *
 * Pure deterministic TypeScript — testable in Node & PBT.
 */

import {
  DEFAULT_LEONIDA_PARAMS,
  evaluateSolarState,
  type CloudFormationId,
  type LeonidaOceanParams,
} from "@vaportown/mockups/leonida-ocean";
import {
  localTemperatureAt,
  localWeatherAt,
  type LocalWeatherPayload,
} from "@vaportown/mockups/local-weather";

const SYNODIC_MONTH_DAYS = 29.53058867;
// Known astronomical New Moon epoch: 2000-01-06 18:14:00 UTC
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
const MS_PER_DAY = 86_400_000;

/** Computes the exact real lunar orbital phase in [0, 1) for any UTC timestamp (0 = New, 0.5 = Full). */
export function computeRealMoonPhase(nowMs: number): number {
  const days = (nowMs - NEW_MOON_EPOCH_MS) / MS_PER_DAY;
  const cycles = days / SYNODIC_MONTH_DAYS;
  return ((cycles % 1) + 1) % 1;
}

/** Computes day of year [1..366] in the local timezone of the given Date. */
export function computeLocalDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.max(1, Math.min(366, Math.floor(diff / MS_PER_DAY)));
}

/** Infers approximate longitude from timezone offset when /api/weather hasn't resolved yet. */
export function fallbackLongitudeFromTzOffset(tzOffsetMinutes: number): number {
  // getTimezoneOffset() is positive west of UTC (e.g. +240 for UTC-4 -> -60 deg lon)
  return Math.max(-180, Math.min(180, -tzOffsetMinutes / 4));
}

export type SeasideWeatherOverride = "rain" | "fog" | "drizzle" | "clear" | "cumulus";
export type SeasideSeaStateOverride = "glassy" | "breezy" | "rough" | "stormy" | "calm";

export interface LiveSeasideWeatherSummary {
  readonly weatherMatched: boolean;
  readonly seaLabel: string;
  readonly params: LeonidaOceanParams;
  readonly temperatureC: number | null;
  readonly locationLabel: string;
  readonly precise: boolean;
  readonly weatherLabel: string;
  readonly isCustom: boolean;
}

function chooseCloudFormation(cloud: number, rainAmt: number, tempC: number): CloudFormationId {
  if (rainAmt >= 0.48) return "tropical-squall";
  if (rainAmt > 0.04) return "stratocumulus";
  if (cloud >= 0.78) return "stratocumulus";
  if (cloud >= 0.42) return tempC >= 16 ? "towering-cumulonimbus" : "trade-cumulus";
  if (cloud >= 0.20) return "trade-cumulus";
  if (cloud >= 0.08) return "cirrus-mares-tails";
  return "clear-halo";
}

function describeWeather(cloud: number, fog: number, rainAmt: number): string {
  if (rainAmt >= 0.55) return "Rain";
  if (rainAmt >= 0.14) return "Light Rain";
  if (rainAmt > 0.03) return "Drizzle";
  if (fog >= 0.35) return "Coastal Mist";
  if (cloud >= 0.80) return "Overcast";
  if (cloud >= 0.45) return "Partly Cloudy";
  if (cloud >= 0.16) return "Light Clouds";
  return "Clear Sky";
}

const WEATHER_PRESETS: Record<
  SeasideWeatherOverride,
  {
    readonly cloudFormation: CloudFormationId;
    readonly cloudCoverage: number;
    readonly cloudDensity: number;
    readonly fogDensity: number;
    readonly rainAmount: number;
    readonly windSpeedMps: number;
    readonly label: string;
  }
> = {
  clear: {
    cloudFormation: "clear-halo",
    cloudCoverage: 0.14,
    cloudDensity: 1.05,
    fogDensity: 0.02,
    rainAmount: 0,
    windSpeedMps: 3.4,
    label: "Clear Sky",
  },
  cumulus: {
    cloudFormation: "towering-cumulonimbus",
    cloudCoverage: 0.56,
    cloudDensity: 1.44,
    fogDensity: 0.04,
    rainAmount: 0,
    windSpeedMps: 4.6,
    label: "Cumulus",
  },
  fog: {
    cloudFormation: "stratocumulus",
    cloudCoverage: 0.72,
    cloudDensity: 1.48,
    fogDensity: 0.52,
    rainAmount: 0,
    windSpeedMps: 3.1,
    label: "Coastal Fog",
  },
  drizzle: {
    cloudFormation: "stratocumulus",
    cloudCoverage: 0.80,
    cloudDensity: 1.62,
    fogDensity: 0.22,
    rainAmount: 0.24,
    windSpeedMps: 5.0,
    label: "Drizzle",
  },
  rain: {
    cloudFormation: "tropical-squall",
    cloudCoverage: 0.90,
    cloudDensity: 1.85,
    fogDensity: 0.34,
    rainAmount: 0.68,
    windSpeedMps: 6.2,
    label: "Rain",
  },
};

const SEA_STATE_PRESETS: Record<
  SeasideSeaStateOverride,
  {
    readonly label: string;
    readonly windSpeedMps: number;
    readonly swell: number;
    readonly choppiness: number;
    readonly crestBreaking: number;
    readonly turbulence: number;
    readonly capillaryBoost: number;
    readonly microDetail: number;
    readonly foamIntensity: number;
    readonly foamThreshold: number;
  }
> = {
  glassy: {
    label: "Glassy",
    windSpeedMps: 1.2,
    swell: 0.14,
    choppiness: 0.16,
    crestBreaking: 0.02,
    turbulence: 0.12,
    capillaryBoost: 0.22,
    microDetail: 0.25,
    foamIntensity: 0.0,
    foamThreshold: 0.55,
  },
  calm: {
    label: "Calm",
    windSpeedMps: 4.2,
    swell: 0.56,
    choppiness: 0.68,
    crestBreaking: 0.22,
    turbulence: 0.54,
    capillaryBoost: 0.92,
    microDetail: 0.78,
    foamIntensity: 0.20,
    foamThreshold: 0.26,
  },
  breezy: {
    label: "Breezy",
    windSpeedMps: 9.8,
    swell: 0.84,
    choppiness: 1.18,
    crestBreaking: 0.54,
    turbulence: 0.92,
    capillaryBoost: 1.25,
    microDetail: 1.08,
    foamIntensity: 0.58,
    foamThreshold: 0.20,
  },
  rough: {
    label: "Rough",
    windSpeedMps: 15.8,
    swell: 1.15,
    choppiness: 1.58,
    crestBreaking: 0.86,
    turbulence: 1.38,
    capillaryBoost: 1.55,
    microDetail: 1.35,
    foamIntensity: 1.02,
    foamThreshold: 0.15,
  },
  stormy: {
    label: "Stormy",
    windSpeedMps: 22.5,
    swell: 1.48,
    choppiness: 1.98,
    crestBreaking: 1.18,
    turbulence: 1.85,
    capillaryBoost: 1.85,
    microDetail: 1.65,
    foamIntensity: 1.48,
    foamThreshold: 0.11,
  },
};

/**
 * Builds calm, chill "Laptop by the Sea" parameters matched to the visitor's
 * real local time, lunar phase, Earth coordinates, and live weather forecast,
 * with optional user overrides for time of day, weather, or sea state.
 */
export function buildLiveChillSeaParams(opts: {
  readonly nowMs: number;
  readonly localDate?: Date;
  readonly weatherPayload: LocalWeatherPayload | null;
  readonly overrideTimeHours?: number | null | undefined;
  readonly overrideWeather?: SeasideWeatherOverride | null | undefined;
  readonly overrideSeaState?: SeasideSeaStateOverride | null | undefined;
}): LiveSeasideWeatherSummary {
  const date = opts.localDate ?? new Date(opts.nowMs);
  const liveHours =
    date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const hasTimeOverride =
    typeof opts.overrideTimeHours === "number" && Number.isFinite(opts.overrideTimeHours);
  const timeOfDayHours = hasTimeOverride
    ? ((opts.overrideTimeHours! % 24) + 24) % 24
    : liveHours;
  const dayOfYear = computeLocalDayOfYear(date);
  const moonPhase = computeRealMoonPhase(opts.nowMs);

  // Chill seaside baseline (calmer swells than the full /lab/ripple playground)
  let latitudeDeg = 25.8;
  let longitudeDeg = fallbackLongitudeFromTzOffset(date.getTimezoneOffset());
  let cloudFormation: CloudFormationId = "towering-cumulonimbus";
  let cloudCoverage = 0.48;
  let cloudDensity = 1.32;
  let fogDensity = 0.04;
  let rainAmount = 0;
  let windSpeedMps = 4.2;
  let windAngleDeg = 18;
  let weatherLabel = "Calm Sea";
  let temperatureC: number | null = null;
  let weatherMatched = false;
  let precise = false;

  if (opts.weatherPayload) {
    latitudeDeg = opts.weatherPayload.cell.lat;
    longitudeDeg = opts.weatherPayload.cell.lon;
    precise = opts.weatherPayload.precise;
    const sampled = localWeatherAt(opts.weatherPayload, opts.nowMs);
    if (sampled && sampled.weight > 0.05) {
      weatherMatched = true;
      const tempC = localTemperatureAt(opts.weatherPayload, opts.nowMs);
      temperatureC = tempC !== null ? Math.round(tempC) : null;
      const rainAmt = Math.min(0.82, sampled.rainAmount * 0.85);
      cloudFormation = chooseCloudFormation(sampled.cloudCover, rainAmt, tempC ?? 20);
      cloudCoverage = Math.max(0.08, Math.min(0.92, 0.08 + sampled.cloudCover * 0.82));
      cloudDensity = 1.15 + sampled.cloudCover * 0.45 + rainAmt * 0.25;
      fogDensity = Math.max(0.02, Math.min(0.68, sampled.fogAmount * 0.72 + rainAmt * 0.14));
      rainAmount = rainAmt;
      // Keep the sea chill & relaxed even on breezy days while matching real wind direction
      windSpeedMps = Math.max(2.6, Math.min(6.4, 2.6 + sampled.windSpeedMps * 0.26));
      windAngleDeg = Math.round((((sampled.windFromDeg - 180) % 360) + 540) % 360 - 180);
      weatherLabel = sampled.label || describeWeather(sampled.cloudCover, sampled.fogAmount, rainAmt);
    }
  }

  const weatherOverride = opts.overrideWeather ?? null;
  if (weatherOverride) {
    const preset = WEATHER_PRESETS[weatherOverride];
    cloudFormation = preset.cloudFormation;
    cloudCoverage = preset.cloudCoverage;
    cloudDensity = preset.cloudDensity;
    fogDensity = preset.fogDensity;
    rainAmount = preset.rainAmount;
    windSpeedMps = preset.windSpeedMps;
    weatherLabel = preset.label;
  }

  let swell = 0.56;
  let choppiness = 0.68;
  let crestBreaking = 0.22;
  let turbulence = 0.54;
  let capillaryBoost = 0.92;
  let microDetail = 0.78;
  let foamIntensity = 0.20;
  let foamThreshold = 0.26;
  let seaLabel = "Calm";

  const seaOverride = opts.overrideSeaState ?? null;
  if (seaOverride) {
    const sea = SEA_STATE_PRESETS[seaOverride];
    windSpeedMps = sea.windSpeedMps;
    swell = sea.swell;
    choppiness = sea.choppiness;
    crestBreaking = sea.crestBreaking;
    turbulence = sea.turbulence;
    capillaryBoost = sea.capillaryBoost;
    microDetail = sea.microDetail;
    foamIntensity = sea.foamIntensity;
    foamThreshold = sea.foamThreshold;
    seaLabel = sea.label;
  }

  const isCustom = hasTimeOverride || weatherOverride !== null || seaOverride !== null;
  const latStr = `${Math.abs(latitudeDeg).toFixed(1)}°${latitudeDeg >= 0 ? "N" : "S"}`;
  const lonStr = `${Math.abs(longitudeDeg).toFixed(1)}°${longitudeDeg >= 0 ? "E" : "W"}`;

  const params: LeonidaOceanParams = {
    ...DEFAULT_LEONIDA_PARAMS,
    timeOfDayHours,
    latitudeDeg,
    longitudeDeg,
    dayOfYear,
    moonPhase,
    // Keep sun/moon framed naturally over the ocean horizon
    sunAzimuthOffsetDeg: 6,
    cloudFormation,
    cloudCoverage,
    cloudDensity,
    cloudHeightScale: 1.18,
    cloudWindSpeed: 0.78,
    cloudQuality: "balanced",
    fogDensity,
    fogHeightM: 18,
    rainAmount,
    // Sea surface state (chill live default or user-chosen sea calmness / turbulence preset)
    windSpeedMps,
    windAngleDeg,
    swell,
    choppiness,
    crestBreaking,
    turbulence,
    capillaryBoost,
    microDetail,
    foamIntensity,
    foamThreshold,
    kelvinWake: 0,
    pdeStrength: 0.35,
    bioluminescence: 1.72,
    bioAmbientPlankton: 0.92,
    bioColorHex: "#18f0e8",
    bloomIntensity: 0.48,
    exposureEv: rainAmount > 0.4 ? -0.18 : 0.0,
    dprCap: 1.5,
  };

  return {
    params,
    weatherLabel,
    seaLabel,
    locationLabel: weatherMatched ? `${latStr}, ${lonStr}` : "Local Sky",
    temperatureC: weatherOverride ? null : temperatureC,
    weatherMatched,
    precise,
    isCustom,
  };
}

export interface SeasideTimePreset {
  readonly id: "dawn" | "noon" | "golden" | "blue-hour" | "night";
  readonly label: string;
  readonly hours: number;
}

/**
 * Computes true local astronomical Dawn, Noon, Golden Hour, Blue Hour, and Night hours
 * for the visitor's actual latitude and day of year, so clicking "Golden"
 * always shows warm golden-hour sunlight (~2.8° sun elevation) and "Blue Hour"
 * always hits authentic Chappuis cobalt-indigo twilight (~-4.6° sun elevation).
 */
export function computeLocalSeasideTimePresets(
  baseParams: LeonidaOceanParams,
): readonly SeasideTimePreset[] {
  const evalEl = (h: number): number =>
    evaluateSolarState({ ...baseParams, timeOfDayHours: ((h % 24) + 24) % 24 }).sunElevationDeg;

  // Locate exact solar noon (peak elevation)
  let noonH = 12.0;
  let maxEl = -90;
  for (let i = 0; i <= 96; i += 1) {
    const h = i * 0.25;
    const el = evalEl(h);
    if (el > maxEl) {
      maxEl = el;
      noonH = h;
    }
  }
  // Refine solar noon within ±0.25h
  let loN = noonH - 0.25;
  let hiN = noonH + 0.25;
  for (let step = 0; step < 8; step += 1) {
    const m1 = loN + (hiN - loN) / 3;
    const m2 = hiN - (hiN - loN) / 3;
    if (evalEl(m1) < evalEl(m2)) loN = m1;
    else hiN = m2;
  }
  noonH = Math.round(((loN + hiN) * 0.5) * 60) / 60;

  const findCrossing = (
    startH: number,
    endH: number,
    targetDeg: number,
    rising: boolean,
    fallbackH: number,
  ): number => {
    const steps = 48;
    const dt = (endH - startH) / steps;
    let prevH = startH;
    let prevEl = evalEl(prevH);
    for (let i = 1; i <= steps; i += 1) {
      const curH = startH + i * dt;
      const curEl = evalEl(curH);
      const crossed = rising
        ? prevEl <= targetDeg && curEl >= targetDeg
        : prevEl >= targetDeg && curEl <= targetDeg;
      if (crossed) {
        let a = prevH;
        let b = curH;
        for (let iter = 0; iter < 10; iter += 1) {
          const mid = (a + b) * 0.5;
          const midEl = evalEl(mid);
          if (rising ? midEl < targetDeg : midEl > targetDeg) a = mid;
          else b = mid;
        }
        return Math.round(((a + b) * 0.5) * 60) / 60;
      }
      prevH = curH;
      prevEl = curEl;
    }
    return fallbackH;
  };

  // Dawn: rising +3.2° above horizon; Golden Hour: setting +2.8°; Blue Hour: setting -4.6° (peak Chappuis cobalt twilight!)
  const dawnH = findCrossing(Math.max(0, noonH - 11), noonH, 3.2, true, 6.25);
  const goldenH = findCrossing(noonH, Math.min(23.95, noonH + 11), 2.8, false, 18.0);
  const blueHourH = findCrossing(goldenH, Math.min(23.95, noonH + 11.5), -4.6, false, 18.4);

  return [
    { id: "dawn", label: "Dawn", hours: dawnH },
    { id: "noon", label: "Noon", hours: noonH },
    { id: "golden", label: "Golden", hours: goldenH },
    { id: "blue-hour", label: "Blue Hour", hours: blueHourH },
    { id: "night", label: "Night", hours: 23.0 },
  ];
}
