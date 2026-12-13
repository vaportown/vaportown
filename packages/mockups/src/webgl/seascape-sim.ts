/**
 * Curated deterministic physical simulation for the Vapor Town 3D coastal seascape.
 *
 * Five MECE lighting moods (Dawn, Day, Gold, Sunset, Night) keep the Sun or
 * selenographic Moon always framed inside the volumetric cloud formation over
 * the open-water window, paired with two coastal cloud formations (Cumulus and
 * Stratocumulus marine deck) and coupled Pacific swells, tides, coastal wind,
 * bioluminescent surf, lighthouse sweep, and MacBook Air ALS illumination.
 *
 * Zero DOM, zero Three.js, zero I/O — pure deterministic math testable in Node & PBT.
 */

export type MoodId = "dawn" | "day" | "gold" | "sunset" | "night";

export type CloudPresetId = "cumulus" | "stratocumulus";

export type SeaStatePreset = "auto" | "calm" | "moderate" | "fresh";

export type DiurnalPhaseId = "dawn" | "midday" | "golden" | "sunset" | "moonlit";

export interface Vec3Tuple {
  readonly 0: number;
  readonly 1: number;
  readonly 2: number;
}

export interface CloudLightingRig {
  readonly zenith: Vec3Tuple;
  readonly horizon: Vec3Tuple;
  readonly below: Vec3Tuple;
  readonly direct: Vec3Tuple;
  readonly sky: Vec3Tuple;
  readonly bounce: Vec3Tuple;
  readonly mist: number;
  readonly halo: number;
  readonly exposure: number;
  readonly scattering: number;
  readonly rays: number;
  readonly haze: number;
  readonly isNight: boolean;
}

export interface MoodPresetSpec {
  readonly id: MoodId;
  readonly label: string;
  readonly phaseId: DiurnalPhaseId;
  readonly phaseLabel: string;
  /** Representative island clock hour for village life, birds, and tide rhythm. */
  readonly clockHour: number;
  readonly defaultCloud: CloudPresetId;
  readonly defaultSeed: number;
  /** Azimuth in degrees relative to camera forward (-Z); negative is left window. */
  readonly sunAzimuthDeg: number;
  readonly sunElevationDeg: number;
  readonly moonAzimuthDeg: number;
  readonly moonElevationDeg: number;
  readonly cloudRig: CloudLightingRig;
  readonly daylightFactor: number;
  readonly goldenHourFactor: number;
  readonly twilightFactor: number;
  readonly nightFactor: number;
  readonly darkSkyClarity: number;
  readonly keyLightColor: Vec3Tuple;
  readonly keyLightIntensity: number;
  readonly hemiSkyColor: Vec3Tuple;
  readonly hemiGroundColor: Vec3Tuple;
  readonly hemiIntensity: number;
  readonly fillLightColor: Vec3Tuple;
  readonly fillLightIntensity: number;
  readonly fogColor: Vec3Tuple;
  readonly fogDensity: number;
  readonly toneMappingExposure: number;
  readonly keyboardBacklight: number;
  readonly screenGlowIntensity: number;
  readonly beaconIntensity: number;
  readonly bioluminescence: number;
  readonly birdActivity: number;
  readonly baseWindMps: number;
}

export const DEFAULT_MOOD_ID: MoodId = "gold";
export const DEFAULT_CLOUD_PRESET: CloudPresetId = "cumulus";
export const DEFAULT_CLOUD_SEED = 18;

export const MOOD_PRESETS: readonly MoodPresetSpec[] = [
  {
    id: "dawn",
    label: "Dawn",
    phaseId: "dawn",
    phaseLabel: "Pastel Dawn",
    clockHour: 6.15,
    defaultCloud: "cumulus",
    defaultSeed: 18,
    sunAzimuthDeg: -21,
    sunElevationDeg: 6.8,
    moonAzimuthDeg: 38,
    moonElevationDeg: -18,
    cloudRig: {
      zenith: [0.049, 0.135, 0.38],
      horizon: [1.35, 0.77, 0.62],
      below: [0.167, 0.137, 0.29],
      direct: [3.45, 1.49, 0.93],
      sky: [0.62, 0.52, 0.91],
      bounce: [0.21, 0.147, 0.24],
      mist: 0.86,
      halo: 0.78,
      exposure: 0.04,
      scattering: 1.04,
      rays: 1.15,
      haze: 1.0,
      isNight: false,
    },
    daylightFactor: 0.28,
    goldenHourFactor: 0.72,
    twilightFactor: 0.24,
    nightFactor: 0.0,
    darkSkyClarity: 0.0,
    keyLightColor: [1.0, 0.68, 0.52],
    keyLightIntensity: 2.35,
    hemiSkyColor: [0.68, 0.62, 0.88],
    hemiGroundColor: [0.42, 0.31, 0.36],
    hemiIntensity: 0.88,
    fillLightColor: [0.76, 0.78, 0.96],
    fillLightIntensity: 0.34,
    fogColor: [0.82, 0.58, 0.55],
    fogDensity: 0.0009,
    toneMappingExposure: 1.02,
    keyboardBacklight: 0.22,
    screenGlowIntensity: 0.78,
    beaconIntensity: 0.25,
    bioluminescence: 0.0,
    birdActivity: 0.78,
    baseWindMps: 4.4,
  },
  {
    id: "day",
    label: "Day",
    phaseId: "midday",
    phaseLabel: "Silver Day",
    clockHour: 11.5,
    defaultCloud: "cumulus",
    defaultSeed: 42,
    sunAzimuthDeg: -16,
    sunElevationDeg: 13.5,
    moonAzimuthDeg: 45,
    moonElevationDeg: -32,
    cloudRig: {
      zenith: [0.01, 0.068, 0.225],
      horizon: [0.46, 0.78, 1.18],
      below: [0.068, 0.18, 0.39],
      direct: [2.85, 2.75, 2.55],
      sky: [0.34, 0.54, 0.86],
      bounce: [0.12, 0.16, 0.24],
      mist: 0.68,
      halo: 0.94,
      exposure: 0.0,
      scattering: 1.02,
      rays: 1.08,
      haze: 0.92,
      isNight: false,
    },
    daylightFactor: 1.0,
    goldenHourFactor: 0.0,
    twilightFactor: 0.0,
    nightFactor: 0.0,
    darkSkyClarity: 0.0,
    keyLightColor: [1.0, 0.97, 0.91],
    keyLightIntensity: 3.35,
    hemiSkyColor: [0.62, 0.79, 0.98],
    hemiGroundColor: [0.48, 0.43, 0.36],
    hemiIntensity: 1.08,
    fillLightColor: [0.82, 0.9, 1.0],
    fillLightIntensity: 0.42,
    fogColor: [0.58, 0.74, 0.9],
    fogDensity: 0.00065,
    toneMappingExposure: 1.04,
    keyboardBacklight: 0.0,
    screenGlowIntensity: 1.0,
    beaconIntensity: 0.0,
    bioluminescence: 0.0,
    birdActivity: 0.95,
    baseWindMps: 6.2,
  },
  {
    id: "gold",
    label: "Gold",
    phaseId: "golden",
    phaseLabel: "Golden Hour",
    clockHour: 18.6,
    defaultCloud: "cumulus",
    defaultSeed: 18,
    sunAzimuthDeg: -19,
    sunElevationDeg: 9.8,
    moonAzimuthDeg: 40,
    moonElevationDeg: -22,
    cloudRig: {
      zenith: [0.009, 0.061, 0.185],
      horizon: [0.96, 0.69, 0.49],
      below: [0.047, 0.121, 0.248],
      direct: [4.84, 2.27, 0.89],
      sky: [0.24, 0.37, 0.65],
      bounce: [0.089, 0.105, 0.152],
      mist: 1.04,
      halo: 0.96,
      exposure: 0.0,
      scattering: 1.05,
      rays: 1.24,
      haze: 1.0,
      isNight: false,
    },
    daylightFactor: 0.24,
    goldenHourFactor: 1.0,
    twilightFactor: 0.08,
    nightFactor: 0.0,
    darkSkyClarity: 0.0,
    keyLightColor: [1.0, 0.72, 0.4],
    keyLightIntensity: 3.1,
    hemiSkyColor: [0.58, 0.68, 0.88],
    hemiGroundColor: [0.52, 0.36, 0.26],
    hemiIntensity: 0.92,
    fillLightColor: [0.78, 0.85, 0.98],
    fillLightIntensity: 0.32,
    fogColor: [0.84, 0.56, 0.38],
    fogDensity: 0.00088,
    toneMappingExposure: 1.04,
    keyboardBacklight: 0.16,
    screenGlowIntensity: 0.86,
    beaconIntensity: 0.15,
    bioluminescence: 0.0,
    birdActivity: 0.82,
    baseWindMps: 5.6,
  },
  {
    id: "sunset",
    label: "Sunset",
    phaseId: "sunset",
    phaseLabel: "Sunset Ember",
    clockHour: 19.95,
    defaultCloud: "stratocumulus",
    defaultSeed: 27,
    sunAzimuthDeg: -22,
    sunElevationDeg: 3.2,
    moonAzimuthDeg: 34,
    moonElevationDeg: -10,
    cloudRig: {
      zenith: [0.012, 0.015, 0.056],
      horizon: [1.17, 0.228, 0.071],
      below: [0.061, 0.024, 0.064],
      direct: [5.85, 1.04, 0.25],
      sky: [0.255, 0.153, 0.34],
      bounce: [0.112, 0.039, 0.056],
      mist: 1.15,
      halo: 1.14,
      exposure: 0.06,
      scattering: 1.1,
      rays: 1.35,
      haze: 1.05,
      isNight: false,
    },
    daylightFactor: 0.02,
    goldenHourFactor: 0.76,
    twilightFactor: 0.62,
    nightFactor: 0.14,
    darkSkyClarity: 0.0,
    keyLightColor: [1.0, 0.44, 0.19],
    keyLightIntensity: 2.25,
    hemiSkyColor: [0.42, 0.32, 0.54],
    hemiGroundColor: [0.34, 0.17, 0.15],
    hemiIntensity: 0.68,
    fillLightColor: [0.56, 0.48, 0.74],
    fillLightIntensity: 0.26,
    fogColor: [0.58, 0.24, 0.19],
    fogDensity: 0.00105,
    toneMappingExposure: 0.98,
    keyboardBacklight: 0.62,
    screenGlowIntensity: 0.58,
    beaconIntensity: 0.78,
    bioluminescence: 0.18,
    birdActivity: 0.34,
    baseWindMps: 4.8,
  },
  {
    id: "night",
    label: "Night",
    phaseId: "moonlit",
    phaseLabel: "Moonlit Night",
    clockHour: 22.8,
    defaultCloud: "cumulus",
    defaultSeed: 18,
    sunAzimuthDeg: -145,
    sunElevationDeg: -26,
    moonAzimuthDeg: -18,
    moonElevationDeg: 11.5,
    cloudRig: {
      zenith: [0.002, 0.005, 0.018],
      horizon: [0.037, 0.08, 0.16],
      below: [0.003, 0.009, 0.034],
      direct: [0.34, 0.56, 0.9],
      sky: [0.047, 0.093, 0.2],
      bounce: [0.011, 0.021, 0.041],
      mist: 0.78,
      halo: 0.62,
      exposure: 0.18,
      scattering: 1.06,
      rays: 0.92,
      haze: 0.9,
      isNight: true,
    },
    daylightFactor: 0.0,
    goldenHourFactor: 0.0,
    twilightFactor: 0.0,
    nightFactor: 1.0,
    darkSkyClarity: 0.78,
    keyLightColor: [0.62, 0.76, 1.0],
    keyLightIntensity: 0.72,
    hemiSkyColor: [0.14, 0.21, 0.36],
    hemiGroundColor: [0.06, 0.09, 0.14],
    hemiIntensity: 0.42,
    fillLightColor: [0.24, 0.34, 0.54],
    fillLightIntensity: 0.18,
    fogColor: [0.04, 0.07, 0.13],
    fogDensity: 0.00095,
    toneMappingExposure: 0.92,
    keyboardBacklight: 1.0,
    screenGlowIntensity: 0.28,
    beaconIntensity: 1.0,
    bioluminescence: 0.92,
    birdActivity: 0.05,
    baseWindMps: 3.6,
  },
] as const;

export const MOOD_BY_ID: Record<MoodId, MoodPresetSpec> = {
  dawn: MOOD_PRESETS[0]!,
  day: MOOD_PRESETS[1]!,
  gold: MOOD_PRESETS[2]!,
  sunset: MOOD_PRESETS[3]!,
  night: MOOD_PRESETS[4]!,
};

export const SEA_STATE_PRESETS: readonly {
  readonly id: SeaStatePreset;
  readonly label: string;
}[] = [
  { id: "auto", label: "Auto Sea" },
  { id: "calm", label: "Glassy" },
  { id: "moderate", label: "Swell" },
  { id: "fresh", label: "Whitecap" },
] as const;

export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;
export const SYNODIC_MONTH_DAYS = 29.530588853;
export const REFERENCE_WORLD_DAY_MS = Date.UTC(2026, 6, 23);

const DEG_TO_RAD = Math.PI / 180;
const CAMERA_BEARING_RAD = 320.0 * DEG_TO_RAD;

/** Direction of true north in Three.js XZ (camera looks along 320° NW). */
export const NORTH_HORIZON_XZ: readonly [number, number] = [
  Math.sin(-CAMERA_BEARING_RAD),
  -Math.cos(-CAMERA_BEARING_RAD),
];

export interface SeascapeState {
  readonly moodId: MoodId;
  readonly cloudPreset: CloudPresetId;
  readonly cloudSeed: number;
  readonly cloudRig: CloudLightingRig;

  /** Representative world-clock ms for village/wildlife schedules. */
  readonly worldMs: number;
  readonly clockHour: number;
  readonly formattedClock: string;
  readonly phaseId: DiurnalPhaseId;
  readonly phaseLabel: string;
  readonly seaStatePreset: SeaStatePreset;

  // Celestial unit vectors in Three.js world space (+X right, +Y up, -Z forward bay)
  readonly sunDir: Vec3Tuple;
  readonly sunElevationDeg: number;
  readonly sunAzimuthDeg: number;
  readonly moonDir: Vec3Tuple;
  readonly moonSunDir: Vec3Tuple;
  readonly moonElevationDeg: number;
  readonly moonIllumination: number;
  readonly lunarAgeDays: number;
  readonly moonPhaseLabel: string;
  readonly siderealAngleRad: number;
  readonly celestialToWorld: readonly number[];

  // Normalized radiometric regime weights [0..1]
  readonly daylightFactor: number;
  readonly goldenHourFactor: number;
  readonly twilightFactor: number;
  readonly nightFactor: number;
  readonly darkSkyClarity: number;
  readonly greenFlashFactor: number;

  // Primary shadow-casting directional light & hemisphere/fill lighting
  readonly keyLightDir: Vec3Tuple;
  readonly keyLightColor: Vec3Tuple;
  readonly keyLightIntensity: number;
  readonly hemiSkyColor: Vec3Tuple;
  readonly hemiGroundColor: Vec3Tuple;
  readonly hemiIntensity: number;
  readonly fillLightColor: Vec3Tuple;
  readonly fillLightIntensity: number;
  readonly fogColor: Vec3Tuple;
  readonly fogDensity: number;
  readonly backdropCssHex: string;
  readonly toneMappingExposure: number;

  // Coupled oceanography, tides & breeze
  readonly tideLevel: number;
  readonly tideOffsetUnits: number;
  readonly tideLabel: "Low Tide" | "Flood" | "High Tide" | "Ebb";
  readonly windAzimuthRad: number;
  readonly windDirXZ: readonly [number, number];
  readonly windSpeedMps: number;
  readonly gustStrength: number;
  readonly waterTurbulence: number;
  readonly swellAmplitudeScale: number;
  readonly whitecapCoverage: number;
  readonly vaporDensityScale: number;
  readonly bioluminescence: number;

  // Atmospheric fields (kept for downstream shader compatibility)
  readonly fogAmount: number;
  readonly cloudCover: number;
  readonly stormActivity: number;
  readonly auroraActivity: number;
  readonly rainAmount: number;
  readonly snowAmount: number;
  readonly lightningFlash: number;
  readonly lightningBearing: number;

  // Coupled scene props, wildlife & hardware illumination
  readonly keyboardBacklight: number;
  readonly screenGlowIntensity: number;
  readonly beaconIntensity: number;
  readonly lighthouseSweepAngleRad: number;
  readonly birdActivity: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalize3(x: number, y: number, z: number): Vec3Tuple {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function dirFromAzElev(azimuthDeg: number, elevationDeg: number): Vec3Tuple {
  const az = azimuthDeg * DEG_TO_RAD;
  const el = elevationDeg * DEG_TO_RAD;
  const cosEl = Math.cos(el);
  return normalize3(Math.sin(az) * cosEl, Math.sin(el), -Math.cos(az) * cosEl);
}

function linearToHex(rgb: Vec3Tuple): string {
  const toByte = (c: number): number => {
    const srgb = Math.pow(clamp(c, 0, 1), 1 / 2.2);
    return Math.round(clamp(srgb * 255, 0, 255));
  };
  return `#${toByte(rgb[0]).toString(16).padStart(2, "0")}${toByte(rgb[1]).toString(16).padStart(2, "0")}${toByte(rgb[2]).toString(16).padStart(2, "0")}`;
}

export function formatCoastalClock(clockHour: number): string {
  const h = ((clockHour % 24) + 24) % 24;
  const totalMinutes = Math.floor(h * 60 + 1e-6) % (24 * 60);
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
}

export function isMoodId(value: string): value is MoodId {
  return value === "dawn" || value === "day" || value === "gold" || value === "sunset" || value === "night";
}

export function isCloudPresetId(value: string): value is CloudPresetId {
  return value === "cumulus" || value === "stratocumulus";
}

/** Maps a legacy numeric clock hour (e.g. ?seascapeHour) to the closest MECE mood. */
export function moodFromClockHour(hour: number): MoodId {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 4.5 && h < 8.5) return "dawn";
  if (h >= 8.5 && h < 16.5) return "day";
  if (h >= 16.5 && h < 19.3) return "gold";
  if (h >= 19.3 && h < 21.2) return "sunset";
  return "night";
}

// Fixed star-sphere orientation that frames the Cygnus–Aquila Milky Way gracefully
// behind the clouds on the left/upper bay window at Night.
const NIGHT_CELESTIAL_TO_WORLD: readonly number[] = [
  0.78, -0.44, 0.44,
  0.34, 0.89, 0.31,
  -0.52, -0.09, 0.85,
];

export function evaluateMoodSeascape(
  moodId: MoodId,
  elapsedSec = 0,
  seaStatePreset: SeaStatePreset = "auto",
  cloudPreset?: CloudPresetId,
  cloudSeed?: number,
): SeascapeState {
  const spec = MOOD_BY_ID[moodId] ?? MOOD_BY_ID[DEFAULT_MOOD_ID];
  const resolvedCloud = cloudPreset ?? spec.defaultCloud;
  const resolvedSeed = (cloudSeed ?? spec.defaultSeed) >>> 0;

  const sunDir = dirFromAzElev(spec.sunAzimuthDeg, spec.sunElevationDeg);
  const moonDir = dirFromAzElev(spec.moonAzimuthDeg, spec.moonElevationDeg);
  // Waxing gibbous illumination angle (~78% lit) so lunar maria & terminator read crisply
  const moonSunDir = normalize3(0.68, 0.42, 0.6);

  const keyLightDir = spec.cloudRig.isNight ? moonDir : sunDir;

  // Gentle organic coastal breeze & swell breathing over elapsedSec
  const gustStrength = clamp(
    0.26 + 0.14 * Math.sin(elapsedSec * 0.23) + 0.08 * Math.sin(elapsedSec * 0.61 + 1.3),
    0.08,
    0.65,
  );
  let windSpeedMps = spec.baseWindMps + gustStrength * 1.4;
  let waterTurbulence = 0.52 + gustStrength * 0.22;
  let swellAmplitudeScale = 0.86;
  let whitecapCoverage = 0.14;

  if (seaStatePreset === "calm") {
    windSpeedMps = 2.1 + gustStrength * 0.5;
    waterTurbulence = 0.22;
    swellAmplitudeScale = 0.52;
    whitecapCoverage = 0.02;
  } else if (seaStatePreset === "moderate") {
    windSpeedMps = 6.2 + gustStrength * 1.2;
    waterTurbulence = 0.66;
    swellAmplitudeScale = 0.96;
    whitecapCoverage = 0.24;
  } else if (seaStatePreset === "fresh") {
    windSpeedMps = 10.4 + gustStrength * 2.2;
    waterTurbulence = 1.12;
    swellAmplitudeScale = 1.28;
    whitecapCoverage = 0.58;
  }

  const windAzimuthRad = 0.34 + 0.08 * Math.sin(elapsedSec * 0.07);
  const windDirXZ: readonly [number, number] = [
    Math.cos(windAzimuthRad),
    Math.sin(windAzimuthRad),
  ];

  // Calm gentle tide cycle coupled to mood clockHour
  const tidePhase = (spec.clockHour / 12.42) * Math.PI * 2;
  const tideLevel = Math.sin(tidePhase);
  const tideDerivative = Math.cos(tidePhase);
  const tideLabel: SeascapeState["tideLabel"] =
    tideLevel > 0.55
      ? "High Tide"
      : tideLevel < -0.55
        ? "Low Tide"
        : tideDerivative >= 0
          ? "Flood"
          : "Ebb";

  const worldMs = REFERENCE_WORLD_DAY_MS + spec.clockHour * MS_PER_HOUR;
  const lighthouseSweepAngleRad = (elapsedSec * 0.42) % (Math.PI * 2);

  return {
    moodId: spec.id,
    cloudPreset: resolvedCloud,
    cloudSeed: resolvedSeed,
    cloudRig: spec.cloudRig,

    worldMs,
    clockHour: spec.clockHour,
    formattedClock: formatCoastalClock(spec.clockHour),
    phaseId: spec.phaseId,
    phaseLabel: spec.phaseLabel,
    seaStatePreset,

    sunDir,
    sunElevationDeg: spec.sunElevationDeg,
    sunAzimuthDeg: spec.sunAzimuthDeg,
    moonDir,
    moonSunDir,
    moonElevationDeg: spec.moonElevationDeg,
    moonIllumination: 0.78,
    lunarAgeDays: 11.2,
    moonPhaseLabel: "Waxing Gibbous",
    siderealAngleRad: 0.62,
    celestialToWorld: NIGHT_CELESTIAL_TO_WORLD,

    daylightFactor: spec.daylightFactor,
    goldenHourFactor: spec.goldenHourFactor,
    twilightFactor: spec.twilightFactor,
    nightFactor: spec.nightFactor,
    darkSkyClarity: spec.darkSkyClarity,
    greenFlashFactor: 0.0,

    keyLightDir,
    keyLightColor: spec.keyLightColor,
    keyLightIntensity: spec.keyLightIntensity,
    hemiSkyColor: spec.hemiSkyColor,
    hemiGroundColor: spec.hemiGroundColor,
    hemiIntensity: spec.hemiIntensity,
    fillLightColor: spec.fillLightColor,
    fillLightIntensity: spec.fillLightIntensity,
    fogColor: spec.fogColor,
    fogDensity: spec.fogDensity,
    backdropCssHex: linearToHex(spec.fogColor),
    toneMappingExposure: spec.toneMappingExposure,

    tideLevel,
    tideOffsetUnits: tideLevel * 1.15,
    tideLabel,
    windAzimuthRad,
    windDirXZ,
    windSpeedMps,
    gustStrength,
    waterTurbulence,
    swellAmplitudeScale,
    whitecapCoverage,
    vaporDensityScale: 0.55 + spec.goldenHourFactor * 0.25,
    bioluminescence: spec.bioluminescence,

    fogAmount: 0.0,
    cloudCover: resolvedCloud === "stratocumulus" ? 0.62 : 0.34,
    stormActivity: 0.0,
    auroraActivity: 0.0,
    rainAmount: 0.0,
    snowAmount: 0.0,
    lightningFlash: 0.0,
    lightningBearing: 0.0,

    keyboardBacklight: spec.keyboardBacklight,
    screenGlowIntensity: spec.screenGlowIntensity,
    beaconIntensity: spec.beaconIntensity,
    lighthouseSweepAngleRad,
    birdActivity: spec.birdActivity,
  };
}
