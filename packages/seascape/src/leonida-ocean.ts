// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Leonida Coast Hyperrealistic Ocean, Atmosphere, 3D Cloud & Bathymetry Model.
 *
 * Pure deterministic TypeScript (zero DOM, zero Three.js) — testable in Node & PBT:
 *   - 24-hour astronomical solar & lunar ephemeris (dawn, noon, golden hour, twilight, midnight)
 *   - Spatially-varying 2D Bathymetry & Seabed substrate texture generator
 *     (water depth h(x,z) in meters, seagrass/reef mask, sand ripples, dinoflagellate density)
 *   - Physically-based bio-optical seawater inherent optical properties (Pope & Fry 1997 + Jerlov)
 *   - 7 authentic meteorological 3D volumetric cloud formation profiles (Nubis / Frostbite / UE5)
 *   - 8 curated Leonida Bay coastal presets (day, sunset, dawn, squall, atoll, bioluminescent bay)
 */

import {
  GRAVITY_MPS2,
  SEAWATER_IOR,
  beaufortFromWind,
  capillaryCrossoverCm,
  coxMunkSlopeVariance,
  roughSeaFresnel,
} from "./water-physics.js";
import {
  buildCascadeSpecs,
  type FftResolution,
  type OceanSpectrumModel,
  type RippleStudioParams,
  DEFAULT_RIPPLE_STUDIO_PARAMS,
} from "./ocean-spectrum.js";
import {
  evaluateEarthSkyEphemeris,
  type EarthSkyEphemeris,
} from "./celestial-sky.js";

export type CloudFormationId =
  | "trade-cumulus"
  | "towering-cumulonimbus"
  | "stratocumulus"
  | "altocumulus-mackerel"
  | "cirrus-mares-tails"
  | "tropical-squall"
  | "clear-halo";

export type BathymetryMapId =
  | "leonida-sandbars"
  | "bahamian-lagoon"
  | "coral-atoll-dropoff"
  | "bioluminescent-cove"
  | "open-shelf-slope";

export type SandPresetId =
  | "bahamas-white"
  | "leonida-gold"
  | "pink-coral"
  | "volcanic-black"
  | "custom";

export type CloudQualityTier = "fast" | "balanced" | "ultra";

export type LeonidaDisplayMode =
  | "cinema-agx"
  | "pbr-neutral"
  | "inspect-bathymetry"
  | "inspect-seabed"
  | "inspect-normals"
  | "inspect-biolum";

export interface LeonidaOceanParams {
  // --- Diurnal Time of Day & All-Earth Astronomy ---
  /** Local solar clock time in hours (0.00 .. 24.00; scrubbing orbits BOTH sun and moon!). */
  readonly timeOfDayHours: number;
  /** Coastal horizon azimuth rotation relative to solar arc in degrees (-180 .. 180). */
  readonly sunAzimuthOffsetDeg: number;
  /** Observer latitude on Earth in degrees (-89 .. +89; 25.8 = Leonida Keys, -23.6 = Atacama). */
  readonly latitudeDeg: number;
  /** Observer longitude on Earth in degrees (-180 .. +180; -80.2 = Leonida Keys). */
  readonly longitudeDeg: number;
  /** Day of year (1 .. 365; 195 = mid-July Sagittarius Milky Way season). */
  readonly dayOfYear: number;
  /** Lunar orbital cycle phase (0.0 = New, 0.15 = Waxing Crescent, 0.5 = Full, 0.85 = Waning Crescent). */
  readonly moonPhase: number;

  // --- Hillaire (2020) Physical Atmosphere & Sunset/Sunrise Scattering ---
  /** Mie aerosol turbidity (0.15 clean maritime air .. 3.0 Saharan dust fiery sunset). */
  readonly aerosolTurbidity: number;
  /** Stratospheric Chappuis-band ozone concentration (0.2 .. 2.5; rich twilight indigo & pink Belt of Venus). */
  readonly ozoneConcentration: number;
  /** Henyey-Greenstein Mie forward scattering anisotropy g (0.55 .. 0.92). */
  readonly mieAnisotropy: number;
  /** Rayleigh molecular scattering density multiplier (0.5 .. 1.8). */
  readonly rayleighScale: number;
  /** Planetary ground/ocean multi-scattering albedo bounce (0.05 .. 0.60). */
  readonly groundAlbedo: number;

  // --- True 3D Volumetric Clouds (Nubis / Frostbite / UE5) ---
  readonly cloudFormation: CloudFormationId;
  /** Overall sky cloud coverage (0.0 clear .. 1.0 overcast). */
  readonly cloudCoverage: number;
  /** Volumetric optical extinction density (0.2 .. 2.5). */
  readonly cloudDensity: number;
  /** Vertical tower / anvil height multiplier (0.5 .. 2.0). */
  readonly cloudHeightScale: number;
  /** 3D Worley cauliflower edge erosion strength (0.1 .. 1.0). */
  readonly cloudErosion: number;
  /** 3D cloud advection speed multiplier (0 .. 3.0). */
  readonly cloudWindSpeed: number;
  /** Dual-lobe Henyey-Greenstein silver lining & multi-scatter glow (0.2 .. 2.0). */
  readonly cloudSilverLining: number;
  /** 3D cloud shadow strength cast onto ocean & seabed (0 .. 1.0). */
  readonly cloudShadows: number;
  readonly cloudQuality: CloudQualityTier;
  /** True 3D wind-advected marine vapor fog density (0 = crystal clear, 0.3 = sea mist, 1.0 = heavy bank). */
  readonly fogDensity: number;
  /** Marine vapor fog exponential scale height above water in meters (4 .. 48). */
  readonly fogHeightM: number;

  // --- Spatially-Varying Bathymetry Depth Texture & Seabed Modeling ---
  readonly bathymetryMap: BathymetryMapId;
  /** Deterministic bathymetry layout seed (1 .. 99). */
  readonly bathymetrySeed: number;
  /** Overall continental shelf & lagoon depth multiplier (0.4 .. 2.2). */
  readonly shelfDepthScale: number;
  /** Sandbar vs tidal-channel bathymetric relief amplitude (0.0 .. 1.5). */
  readonly sandbarRelief: number;
  readonly sandPreset: SandPresetId;
  /** Seabed carbonate/volcanic sand albedo hex color. */
  readonly sandColorHex: string;
  /** Dark Posidonia/Thalassia seagrass meadow & limestone reef patch coverage (0 .. 1.0). */
  readonly seagrassCoverage: number;
  /** Water optical clarity (0.15 turbid lagoon .. 1.5 crystal Bahamas Jerlov I). */
  readonly waterClarity: number;
  /** Phytoplankton chlorophyll-a concentration in mg/m^3 (0.02 sapphire .. 3.0 emerald green). */
  readonly chlorophyllMgM3: number;
  /** Snell-refracted seabed caustic intensity (0 .. 2.0). */
  readonly causticIntensity: number;
  /** Prismatic R/G/B wavelength dispersion on seabed caustics (0 .. 1.0). */
  readonly chromaticCaustics: number;
  /** Subsurface forward scattering through backlit wave crests (0 .. 2.0). */
  readonly sssIntensity: number;

  // --- Nighttime Bioluminescent Bay (Dinoflagellate Shear Luminescence) ---
  /** Dinoflagellate bioluminescence intensity (0 .. 2.0; naturally emerges at twilight & night). */
  readonly bioluminescence: number;
  /** Hydrodynamic fluid shear threshold required to flash (0.05 .. 0.95). */
  readonly bioShearThreshold: number;
  /** Emission spectrum tint (default #12b8ff, ~480 nm Pyrodinium bahamense). */
  readonly bioColorHex: string;
  /** Subtle ambient suspended bioluminescent plankton shimmer in shallow water (0 .. 1.0). */
  readonly bioAmbientPlankton: number;

  // --- Ocean Surface Dynamics & Turbulence (3-Cascade Radix-4 FFT + 256^2 GPU PDE) ---
  readonly fftSize: FftResolution;
  readonly spectrum: OceanSpectrumModel;
  /** 10m wind speed U10 in m/s (0.5 .. 26). */
  readonly windSpeedMps: number;
  /** Primary wind bearing in degrees (-180 .. 180). */
  readonly windAngleDeg: number;
  /** Fetch distance in km (5 .. 500). */
  readonly fetchKm: number;
  /** Horvath (2015) swell directional elongation (0 .. 1.0). */
  readonly swell: number;
  /** Secondary oblique cross-swell offset in degrees (-90 .. 90). */
  readonly swellOffsetDeg: number;
  /** Horizontal Tessendorf choppiness lambda (0 .. 1.6). */
  readonly choppiness: number;
  /** Asymmetric forward-pitching cresting/breaking wave lip & spindrift spray (0 .. 1.5). */
  readonly crestBreaking: number;
  /** Wave amplitude / turbulence gain (0.15 .. 2.0). */
  readonly turbulence: number;
  /** High-frequency capillary wave spectrum boost (0 .. 2.5). */
  readonly capillaryBoost: number;
  /** 4th-octave analytic micro-capillary ripple detail (0 .. 2.0). */
  readonly microDetail: number;
  /** Dupuy-Bruneton Jacobian whitecap foam coverage (0 .. 2.0). */
  readonly foamIntensity: number;
  /** Jacobian folding foam bias threshold (-0.3 .. 0.7). */
  readonly foamThreshold: number;
  /** Multi-bounce raymarched wave-on-wave self-reflection (0 .. 1.0). */
  readonly selfReflection: number;
  /** Raymarched wave-crest sun self-shadowing (0 .. 1.0). */
  readonly selfShadow: number;
  /** Raindrop capillary impact rings & PDE splashes (0 .. 1.0). */
  readonly rainAmount: number;
  /** Interactive 256^2 GPU shallow-water PDE wake coupling (0 .. 1.5). */
  readonly pdeStrength: number;
  /** Automated moving Kelvin 19.47-deg boat/kayak wake strength (0 .. 1.5). */
  readonly kelvinWake: number;

  // --- Camera, Time & Cinema Grading ---
  readonly displayMode: LeonidaDisplayMode;
  /** Manual exposure offset in EV (-2.5 .. +2.5) on top of diurnal auto-exposure. */
  readonly exposureEv: number;
  /** Dual-Kawase HDR bloom intensity (0 .. 1.2). */
  readonly bloomIntensity: number;
  /** NVIDIA FXAA 3.11 edge anti-aliasing. */
  readonly fxaaEnabled: boolean;
  /** Simulation time speed multiplier (-2.0 .. 4.0). */
  readonly timeScale: number;
  /** Camera pitch above horizon in degrees (4 .. 84). */
  readonly cameraPitchDeg: number;
  /** Camera yaw orbit angle in degrees (-180 .. 180). */
  readonly cameraYawDeg: number;
  /** Camera distance / altitude in meters (6 .. 65). */
  readonly cameraDistM: number;
  /** Vertical FOV in degrees (28 .. 72). */
  readonly fovDeg: number;
  /** Render DPR cap (0.75 .. 2.0). */
  readonly dprCap: number;
}

export const SAND_PRESET_COLORS: Record<Exclude<SandPresetId, "custom">, {
  readonly label: string;
  readonly hex: string;
  readonly note: string;
}> = {
  "bahamas-white": {
    label: "Bahamian Oolitic White",
    hex: "#f0e8d8",
    note: "High-albedo carbonate aragonite sand — produces vivid electric turquoise shallows",
  },
  "leonida-gold": {
    label: "Leonida Warm Shell",
    hex: "#decba6",
    note: "Warm quartz & crushed-shell Florida Keys sand — shifts shallows toward emerald-jade",
  },
  "pink-coral": {
    label: "Harbour Pink Coral",
    hex: "#e7c9bf",
    note: "Foraminifera coral-pink sand — warm aquamarine glow under low sun",
  },
  "volcanic-black": {
    label: "Volcanic Basalt Black",
    hex: "#252930",
    note: "Low-albedo basalt seabed — turns even 1 m shallows deep dramatic indigo-teal",
  },
};

export interface CloudFormationProfile {
  readonly id: CloudFormationId;
  readonly label: string;
  readonly meteorology: string;
  /** Cloud layer bottom altitude in km. */
  readonly baseKm: number;
  /** Cloud layer top altitude in km. */
  readonly topKm: number;
  /** Horizontal weather-map tiling scale (smaller = larger supercells). */
  readonly weatherScale: number;
  /** 3D Perlin-Worley shape sampling frequency. */
  readonly shapeFreq: number;
  /** 3D Worley detail erosion frequency. */
  readonly detailFreq: number;
  /** Anvil spreading factor near layer top (0 = cumulus dome, 1 = cumulonimbus incus). */
  readonly anvilSpread: number;
  /** Stratification / horizontal layering factor (0 = buoyant columns, 1 = flat sheets/ripples). */
  readonly stratusFactor: number;
  /** High-altitude wispy cirrus sheet strength (0 .. 1). */
  readonly cirrusWeight: number;
  /** Default density multiplier. */
  readonly densityBias: number;
}

export const CLOUD_FORMATION_PROFILES: Record<CloudFormationId, CloudFormationProfile> = {
  "trade-cumulus": {
    id: "trade-cumulus",
    label: "Trade-Wind Cumulus",
    meteorology: "Cumulus Mediocris · 0.9–3.2 km",
    baseKm: 0.9,
    topKm: 3.2,
    weatherScale: 0.058,
    shapeFreq: 0.28,
    detailFreq: 1.45,
    anvilSpread: 0.12,
    stratusFactor: 0.10,
    cirrusWeight: 0.26,
    densityBias: 1.35,
  },
  "towering-cumulonimbus": {
    id: "towering-cumulonimbus",
    label: "Towering Cumulonimbus",
    meteorology: "Cumulonimbus Incus · 0.9–6.6 km",
    baseKm: 0.95,
    topKm: 6.6,
    weatherScale: 0.032,
    shapeFreq: 0.21,
    detailFreq: 1.35,
    anvilSpread: 0.88,
    stratusFactor: 0.04,
    cirrusWeight: 0.42,
    densityBias: 2.15,
  },
  "stratocumulus": {
    id: "stratocumulus",
    label: "Coastal Stratocumulus",
    meteorology: "Stratocumulus Undulatus · 1.0–2.6 km",
    baseKm: 1.0,
    topKm: 2.6,
    weatherScale: 0.068,
    shapeFreq: 0.34,
    detailFreq: 1.55,
    anvilSpread: 0.22,
    stratusFactor: 0.72,
    cirrusWeight: 0.18,
    densityBias: 1.28,
  },
  "altocumulus-mackerel": {
    id: "altocumulus-mackerel",
    label: "Altocumulus Mackerel",
    meteorology: "Altocumulus Stratiformis · 2.4–3.8 km",
    baseKm: 2.4,
    topKm: 3.8,
    weatherScale: 0.115,
    shapeFreq: 0.58,
    detailFreq: 1.95,
    anvilSpread: 0.16,
    stratusFactor: 0.86,
    cirrusWeight: 0.38,
    densityBias: 1.15,
  },
  "cirrus-mares-tails": {
    id: "cirrus-mares-tails",
    label: "Cirrus Mares' Tails",
    meteorology: "Cirrus Uncinus · 5.2–7.6 km",
    baseKm: 5.2,
    topKm: 7.6,
    weatherScale: 0.045,
    shapeFreq: 0.26,
    detailFreq: 2.1,
    anvilSpread: 0.35,
    stratusFactor: 0.92,
    cirrusWeight: 1.0,
    densityBias: 0.55,
  },
  "tropical-squall": {
    id: "tropical-squall",
    label: "Tropical Squall Line",
    meteorology: "Nimbostratus + Congestus · 0.7–5.8 km",
    baseKm: 0.7,
    topKm: 5.8,
    weatherScale: 0.044,
    shapeFreq: 0.22,
    detailFreq: 1.35,
    anvilSpread: 0.56,
    stratusFactor: 0.42,
    cirrusWeight: 0.28,
    densityBias: 2.05,
  },
  "clear-halo": {
    id: "clear-halo",
    label: "Clear Subtropical Sky",
    meteorology: "Trace Fair-Weather Wisps · 5.5–7.8 km",
    baseKm: 5.5,
    topKm: 7.8,
    weatherScale: 0.048,
    shapeFreq: 0.30,
    detailFreq: 1.65,
    anvilSpread: 0.1,
    stratusFactor: 0.85,
    cirrusWeight: 0.38,
    densityBias: 0.32,
  },
};

export const DEFAULT_LEONIDA_PARAMS: LeonidaOceanParams = {
  // Leonida Golden Hour flagship default (Towering Cumulonimbus + Crescent Moon + Cresting Swells!)
  timeOfDayHours: 18.62,
  sunAzimuthOffsetDeg: 8,
  latitudeDeg: 25.8,
  longitudeDeg: -80.2,
  dayOfYear: 195,
  moonPhase: 0.15, // Waxing Crescent (~20% illuminated)

  // Hillaire 2020 physical sunset optics
  aerosolTurbidity: 1.32,
  ozoneConcentration: 1.82,
  mieAnisotropy: 0.82,
  rayleighScale: 1.08,
  groundAlbedo: 0.22,

  // Default: Towering Cumulonimbus Incus moving with physical wind + shear
  cloudFormation: "towering-cumulonimbus",
  cloudCoverage: 0.62,
  cloudDensity: 1.55,
  cloudHeightScale: 1.25,
  cloudErosion: 0.56,
  cloudWindSpeed: 1.0,
  cloudSilverLining: 1.65,
  cloudShadows: 0.82,
  cloudQuality: "balanced",
  fogDensity: 0.04,
  fogHeightM: 16,

  // Spatially-varying Leonida sandbar bathymetry
  bathymetryMap: "leonida-sandbars",
  bathymetrySeed: 17,
  shelfDepthScale: 1.0,
  sandbarRelief: 1.0,
  sandPreset: "leonida-gold",
  sandColorHex: SAND_PRESET_COLORS["leonida-gold"].hex,
  seagrassCoverage: 0.34,
  waterClarity: 1.08,
  chlorophyllMgM3: 0.24,
  causticIntensity: 1.15,
  chromaticCaustics: 0.75,
  sssIntensity: 1.25,

  // Nighttime bioluminescence (richer + finer realistic plankton, boosted under dark Crescent/New Moon!)
  bioluminescence: 1.48,
  bioShearThreshold: 0.14,
  bioColorHex: "#12bfff",
  bioAmbientPlankton: 0.82,

  // 3-Cascade Radix-4 FFT + GPU PDE + Cresting Breaking Waves
  fftSize: 128,
  spectrum: "horvath-tma",
  windSpeedMps: 7.4,
  windAngleDeg: 22,
  fetchKm: 145,
  swell: 0.56,
  swellOffsetDeg: -20,
  choppiness: 1.08,
  crestBreaking: 0.88,
  turbulence: 0.94,
  capillaryBoost: 1.35,
  microDetail: 0.95,
  foamIntensity: 0.68,
  foamThreshold: 0.14,
  selfReflection: 0.76,
  selfShadow: 0.62,
  rainAmount: 0,
  pdeStrength: 0.92,
  kelvinWake: 0,

  // Camera & Cinema Grading — human / boat-deck eye height (~2.1 m) for monumental ocean scale!
  displayMode: "cinema-agx",
  exposureEv: 0.0,
  bloomIntensity: 0.38,
  fxaaEnabled: true,
  timeScale: 1.0,
  cameraPitchDeg: 9.5,
  cameraYawDeg: 0,
  cameraDistM: 12.5,
  fovDeg: 45,
  dprCap: 1.5,
};

export interface LeonidaPreset {
  readonly id: string;
  readonly name: string;
  readonly badge: string;
  readonly subtitle: string;
  readonly patch: Partial<LeonidaOceanParams>;
}

export const LEONIDA_PRESETS: readonly LeonidaPreset[] = [
  {
    id: "leonida-golden-hour",
    name: "Leonida Golden Hour",
    badge: "18:37 · Cumulonimbus",
    subtitle: "Towering 3D cumulonimbus anvils, golden sunset & cresting turquoise swells",
    patch: { ...DEFAULT_LEONIDA_PARAMS },
  },
  {
    id: "bahamian-high-noon",
    name: "High Noon · Bahamian Sandbars",
    badge: "12:24 · Crystal Flats",
    subtitle: "Blinding white oolitic sandbars, electric turquoise shallows & prismatic RGB caustics",
    patch: {
      timeOfDayHours: 12.4,
      sunAzimuthOffsetDeg: -14,
      aerosolTurbidity: 0.38,
      ozoneConcentration: 1.15,
      cloudFormation: "trade-cumulus",
      cloudCoverage: 0.52,
      cloudDensity: 1.32,
      cloudHeightScale: 1.22,
      fogDensity: 0.0,
      bathymetryMap: "bahamian-lagoon",
      shelfDepthScale: 0.76,
      sandbarRelief: 1.25,
      sandPreset: "bahamas-white",
      sandColorHex: SAND_PRESET_COLORS["bahamas-white"].hex,
      seagrassCoverage: 0.34,
      waterClarity: 1.38,
      chlorophyllMgM3: 0.08,
      causticIntensity: 1.65,
      chromaticCaustics: 0.92,
      sssIntensity: 1.15,
      windSpeedMps: 4.2,
      turbulence: 0.64,
      choppiness: 0.76,
      crestBreaking: 0.45,
      foamIntensity: 0.22,
      cameraPitchDeg: 13.5,
      cameraDistM: 15.5,
    },
  },
  {
    id: "bioluminescent-midnight-bay",
    name: "Bioluminescent Midnight Bay",
    badge: "23:15 · Crescent Moon",
    subtitle: "Dark crescent moon, real Milky Way & stars, abundant fine 480nm dinoflagellates & wake",
    patch: {
      timeOfDayHours: 23.25,
      sunAzimuthOffsetDeg: 18,
      latitudeDeg: 18.1,
      longitudeDeg: -65.4,
      dayOfYear: 195,
      moonPhase: 0.13, // Thin Waxing Crescent -> maximum bioluminescence visibility!
      aerosolTurbidity: 0.48,
      ozoneConcentration: 1.35,
      cloudFormation: "cirrus-mares-tails",
      cloudCoverage: 0.24,
      cloudDensity: 0.58,
      fogDensity: 0.08,
      bathymetryMap: "bioluminescent-cove",
      shelfDepthScale: 0.92,
      sandbarRelief: 1.1,
      sandPreset: "leonida-gold",
      sandColorHex: SAND_PRESET_COLORS["leonida-gold"].hex,
      seagrassCoverage: 0.42,
      waterClarity: 1.0,
      chlorophyllMgM3: 0.38,
      bioluminescence: 1.72,
      bioShearThreshold: 0.11,
      bioColorHex: "#12c4ff",
      bioAmbientPlankton: 0.92,
      windSpeedMps: 5.2,
      turbulence: 0.78,
      choppiness: 0.96,
      crestBreaking: 0.72,
      foamIntensity: 0.28,
      pdeStrength: 1.05,
      kelvinWake: 0.42,
      bloomIntensity: 0.68,
      exposureEv: 0.04,
      cameraPitchDeg: 10.5,
      cameraDistM: 12.5,
    },
  },
  {
    id: "tropical-downpour-squall",
    name: "Tropical Downpour · Breaking Surf",
    badge: "16:25 · Heavy Rain",
    subtitle: "Wind-lashed torrential rain, cresting Beaufort 8 rollers, virga squall & marine mist",
    patch: {
      timeOfDayHours: 16.42,
      sunAzimuthOffsetDeg: -26,
      aerosolTurbidity: 1.95,
      ozoneConcentration: 1.25,
      cloudFormation: "tropical-squall",
      cloudCoverage: 0.88,
      cloudDensity: 2.05,
      cloudHeightScale: 1.38,
      cloudShadows: 0.94,
      fogDensity: 0.38,
      fogHeightM: 20,
      bathymetryMap: "open-shelf-slope",
      shelfDepthScale: 1.25,
      sandPreset: "leonida-gold",
      sandColorHex: SAND_PRESET_COLORS["leonida-gold"].hex,
      waterClarity: 0.58,
      chlorophyllMgM3: 0.72,
      spectrum: "jonswap",
      windSpeedMps: 16.4,
      fetchKm: 280,
      swell: 0.64,
      turbulence: 1.18,
      choppiness: 1.04,
      crestBreaking: 1.05,
      capillaryBoost: 1.45,
      foamIntensity: 1.48,
      foamThreshold: 0.22,
      rainAmount: 0.90,
      selfReflection: 0.86,
      selfShadow: 0.74,
      exposureEv: -0.34,
      cameraPitchDeg: 13.5,
      cameraDistM: 17.5,
    },
  },
  {
    id: "marine-fog-dawn",
    name: "Misty Dawn · Marine Vapor Fog",
    badge: "05:24 · Heavy Mist",
    subtitle: "Swirling 3D wind-advected sea fog lit rose-gold by dawn over organic altocumulus",
    patch: {
      timeOfDayHours: 5.40,
      sunAzimuthOffsetDeg: 176,
      aerosolTurbidity: 1.22,
      ozoneConcentration: 2.15,
      mieAnisotropy: 0.80,
      cloudFormation: "altocumulus-mackerel",
      cloudCoverage: 0.64,
      cloudDensity: 1.35,
      cloudSilverLining: 1.65,
      fogDensity: 0.56,
      fogHeightM: 18,
      bathymetryMap: "bahamian-lagoon",
      shelfDepthScale: 0.88,
      sandPreset: "pink-coral",
      sandColorHex: SAND_PRESET_COLORS["pink-coral"].hex,
      seagrassCoverage: 0.24,
      waterClarity: 1.24,
      chlorophyllMgM3: 0.14,
      causticIntensity: 0.85,
      windSpeedMps: 4.5,
      swell: 0.68,
      turbulence: 0.64,
      choppiness: 0.72,
      crestBreaking: 0.45,
      foamIntensity: 0.16,
      cameraPitchDeg: 10.0,
      cameraDistM: 13.0,
    },
  },
  {
    id: "coral-atoll-dropoff",
    name: "Coral Atoll · Abyssal Drop-Off",
    badge: "14:15 · Reef Wall",
    subtitle: "Shallow 1.5 m turquoise carbonate reef plunging sharply into a 45 m sapphire abyss",
    patch: {
      timeOfDayHours: 14.25,
      sunAzimuthOffsetDeg: 24,
      aerosolTurbidity: 0.45,
      ozoneConcentration: 1.15,
      cloudFormation: "stratocumulus",
      cloudCoverage: 0.52,
      cloudDensity: 1.18,
      fogDensity: 0.02,
      bathymetryMap: "coral-atoll-dropoff",
      shelfDepthScale: 1.05,
      sandbarRelief: 1.30,
      sandPreset: "bahamas-white",
      sandColorHex: SAND_PRESET_COLORS["bahamas-white"].hex,
      seagrassCoverage: 0.45,
      waterClarity: 1.35,
      chlorophyllMgM3: 0.09,
      causticIntensity: 1.55,
      chromaticCaustics: 0.88,
      windSpeedMps: 6.4,
      turbulence: 0.84,
      choppiness: 0.94,
      crestBreaking: 0.95,
      foamIntensity: 0.46,
      cameraPitchDeg: 15.5,
      cameraDistM: 16.0,
    },
  },
  {
    id: "southern-milky-way-reef",
    name: "Atacama · Southern Milky Way",
    badge: "02:15 · 23.6°S Sky",
    subtitle: "Southern Cross & blazing Sagittarius Galactic Core over cresting Pacific rollers",
    patch: {
      timeOfDayHours: 2.25,
      sunAzimuthOffsetDeg: 10,
      latitudeDeg: -23.6,
      longitudeDeg: -70.4,
      dayOfYear: 196,
      moonPhase: 0.06, // Ultra-thin New Crescent for crystal dark-sky Milky Way
      aerosolTurbidity: 0.35,
      ozoneConcentration: 1.25,
      cloudFormation: "clear-halo",
      cloudCoverage: 0.14,
      cloudDensity: 0.45,
      fogDensity: 0.04,
      bathymetryMap: "bioluminescent-cove",
      shelfDepthScale: 1.2,
      sandPreset: "volcanic-black",
      sandColorHex: SAND_PRESET_COLORS["volcanic-black"].hex,
      bioluminescence: 1.48,
      bioShearThreshold: 0.14,
      bioAmbientPlankton: 0.85,
      windSpeedMps: 6.2,
      turbulence: 0.88,
      choppiness: 1.02,
      crestBreaking: 0.85,
      foamIntensity: 0.35,
      bloomIntensity: 0.68,
      cameraPitchDeg: 8.5,
      cameraDistM: 12.0,
    },
  },
  {
    id: "volcanic-blue-hour",
    name: "Volcanic Reef · Crescent Blue Hour",
    badge: "19:52 · Crescent",
    subtitle: "Light drizzle ripples & orbiting crescent moon over dark basalt & glowing twilight mist",
    patch: {
      timeOfDayHours: 19.86,
      sunAzimuthOffsetDeg: -10,
      moonPhase: 0.14, // Waxing Crescent hanging right above the western horizon!
      aerosolTurbidity: 0.82,
      ozoneConcentration: 2.25,
      cloudFormation: "towering-cumulonimbus",
      cloudCoverage: 0.36,
      cloudDensity: 1.12,
      fogDensity: 0.14,
      bathymetryMap: "bioluminescent-cove",
      shelfDepthScale: 0.95,
      sandPreset: "volcanic-black",
      sandColorHex: SAND_PRESET_COLORS["volcanic-black"].hex,
      seagrassCoverage: 0.18,
      waterClarity: 1.1,
      chlorophyllMgM3: 0.22,
      bioluminescence: 1.45,
      bioShearThreshold: 0.16,
      bioAmbientPlankton: 0.72,
      windSpeedMps: 3.4,
      swell: 0.74,
      turbulence: 0.48,
      choppiness: 0.58,
      crestBreaking: 0.35,
      rainAmount: 0.28,
      foamIntensity: 0.12,
      bloomIntensity: 0.58,
      cameraPitchDeg: 9.0,
      cameraDistM: 12.5,
    },
  },
];

export type SolarEphemerisState = EarthSkyEphemeris;

/**
 * Computes exact All-Earth 24-hour solar, orbiting lunar, and J2000 celestial
 * sphere ephemeris for any observer latitude, longitude, day of year, and lunar phase.
 */
export function evaluateSolarState(params: LeonidaOceanParams): SolarEphemerisState {
  return evaluateEarthSkyEphemeris({
    timeOfDayHours: params.timeOfDayHours,
    latitudeDeg: params.latitudeDeg,
    longitudeDeg: params.longitudeDeg,
    dayOfYear: params.dayOfYear,
    sunAzimuthOffsetDeg: params.sunAzimuthOffsetDeg,
    moonPhase: params.moonPhase,
  });
}

/** Adapts LeonidaOceanParams into the RippleStudioParams subset needed by OceanFftGpuEngine. */
export function toFftEngineParams(p: LeonidaOceanParams): RippleStudioParams {
  return {
    ...DEFAULT_RIPPLE_STUDIO_PARAMS,
    fftSize: p.fftSize,
    spectrum: p.spectrum,
    windSpeedMps: p.windSpeedMps,
    windAngleDeg: p.windAngleDeg,
    fetchKm: p.fetchKm,
    depthMeters: Math.max(2.5, 18 * p.shelfDepthScale),
    swell: p.swell,
    swellOffsetDeg: p.swellOffsetDeg,
    choppiness: p.choppiness,
    turbulence: p.turbulence,
    capillaryBoost: p.capillaryBoost,
    microDetail: p.microDetail,
    foamIntensity: p.foamIntensity,
    foamThreshold: p.foamThreshold,
  };
}

// --- Deterministic Value Noise & fBm for Spatially-Varying Bathymetry Texture ---
function hash2(ix: number, iy: number, seed: number): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function vnoise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * vnoise2(x * freq, y * freq, seed + i * 31);
    norm += amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum / norm;
}

export interface BathymetryTextureResult {
  readonly size: number;
  readonly spanMeters: number;
  /** RGBA Float32Array: (depthMeters, seagrassMask, sandRipple, bioDensity). */
  readonly data: Float32Array;
  readonly minDepthM: number;
  readonly maxDepthM: number;
  readonly meanDepthM: number;
}

/**
 * Generates a spatially-varying 2D coastal bathymetry & seabed substrate texture.
 * Covers a 260m x 260m ocean patch centered on the viewer so foreground sandbars,
 * tidal channels, coral drop-offs, and seagrass meadows directly drive water color,
 * Beer-Lambert absorption, wave shoaling, caustics, and bioluminescence!
 */
export function generateBathymetryTextureData(
  params: LeonidaOceanParams,
  size = 256,
): BathymetryTextureResult {
  const spanMeters = 140;
  const data = new Float32Array(size * size * 4);
  const seed = Math.round(params.bathymetrySeed);
  const depthScale = Math.max(0.35, Math.min(2.5, params.shelfDepthScale));
  const relief = Math.max(0.0, Math.min(1.6, params.sandbarRelief));

  let minDepthM = Infinity;
  let maxDepthM = 0;
  let sumDepthM = 0;

  for (let y = 0; y < size; y++) {
    // v = 0 -> far horizon (-Z), v = 1 -> foreground (+Z)
    const v = y / (size - 1);
    const nz = (v - 0.5) * 2; // -1 (far -Z) .. +1 (near +Z)
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const nx = (u - 0.5) * 2; // -1 .. +1

      // Domain-warped organic coastal coordinates
      const wx = fbm2(u * 4.2 + 1.3, v * 4.2 + 2.7, seed, 3) - 0.5;
      const wy = fbm2(u * 4.2 + 7.1, v * 4.2 + 5.4, seed + 19, 3) - 0.5;
      const du = u + wx * 0.26;
      const dv = v + wy * 0.26;

      let depthM = 4.0;
      let seagrass = 0.0;
      let bioDensity = 0.45;

      if (params.bathymetryMap === "leonida-sandbars") {
        // Dramatic braided Leonida sandbars (0.6m turquoise shoals) + deep 14m meandering tidal channels!
        const channelWave = Math.abs(Math.sin((du * 3.8 + dv * 1.9) * Math.PI));
        const channelCut = Math.pow(channelWave, 1.35);
        const bars = fbm2(du * 5.2, dv * 5.2, seed + 5, 4);
        const shelfSlope = Math.pow(Math.max(0, 1 - v), 1.8) * 24.0;
        depthM = 0.55 + shelfSlope + channelCut * 9.5 * relief + bars * 3.2 * relief;
        seagrass = Math.max(0, Math.min(1, (fbm2(du * 7.8, dv * 7.8, seed + 77, 4) - 0.45) * 2.8)) *
          Math.max(0, Math.min(1, (depthM - 1.0) / 3.5)) *
          Math.max(0, Math.min(1, (16.0 - depthM) / 8.0));
        bioDensity = 0.4 + 0.55 * Math.exp(-Math.pow((depthM - 3.5) / 5.5, 2));
      } else if (params.bathymetryMap === "bahamian-lagoon") {
        // High-contrast Bahamian oolitic sand tongues (0.45m blazing turquoise vs 11m cobalt channels!)
        const tongue = 0.5 + 0.5 * Math.sin((du * 5.0 - dv * 2.2) * Math.PI);
        const deepCut = Math.pow(tongue, 2.2);
        const micro = fbm2(du * 6.4, dv * 6.4, seed + 13, 4);
        depthM = 0.45 + Math.pow(1 - v, 1.65) * 9.0 + deepCut * 10.5 * relief + micro * 1.8 * relief;
        seagrass = Math.max(0, Math.min(1, (fbm2(du * 9.0, dv * 9.0, seed + 91, 4) - 0.50) * 3.2)) *
          Math.max(0, Math.min(1, (depthM - 0.9) / 2.8));
        bioDensity = 0.5 + 0.4 * (1 - tongue);
      } else if (params.bathymetryMap === "coral-atoll-dropoff") {
        // Shallow 0.9m foreground reef lagoon plunging sharply over a dramatic diagonal reef wall into 44m abyss!
        const wallPos = v - 0.48 + nx * 0.16 + wx * 0.24;
        const wall = 1 / (1 + Math.exp(wallPos * 20.0));
        const lagoonFloor = 0.65 + fbm2(du * 6.5, dv * 6.5, seed + 29, 4) * 2.4 * relief;
        depthM = lagoonFloor + wall * 42.0;
        const reefRim = Math.exp(-Math.pow(wallPos / 0.12, 2));
        seagrass = Math.max(
          0,
          Math.min(1, reefRim * 0.92 + (fbm2(du * 9.5, dv * 9.5, seed + 53, 4) - 0.5) * 1.8),
        ) * (1 - wall * 0.85);
        bioDensity = 0.35 + 0.6 * reefRim;
      } else if (params.bathymetryMap === "bioluminescent-cove") {
        // Sheltered bowl-shaped cove (1.1m edges -> 9.5m center) with dense dinoflagellate eddies
        const rad = Math.hypot(nx * 0.88, (nz + 0.05) * 0.92) + wx * 0.18;
        const bowl = Math.max(0, 1 - rad * rad);
        const shoals = fbm2(du * 5.2, dv * 5.2, seed + 41, 4);
        depthM = 1.05 + bowl * 7.8 + shoals * 3.2 * relief + Math.pow(Math.max(0, -nz), 2.0) * 10.0;
        seagrass = Math.max(0, Math.min(1, (fbm2(du * 6.8, dv * 6.8, seed + 83, 4) - 0.48) * 2.5));
        // Dinoflagellates thrive in warm sheltered bay eddies!
        bioDensity = 0.55 + 0.45 * bowl + 0.25 * (fbm2(du * 4.2, dv * 4.2, seed + 109, 3) - 0.5);
      } else {
        // Open shelf slope from shallow foreground surf zone smoothly to 46m Atlantic shelf
        const bars = Math.sin(v * Math.PI * 5.0 + wx * 4.0) * 0.65 * relief * Math.max(0, v - 0.35);
        const rug = fbm2(du * 4.0, dv * 4.0, seed + 61, 4) * 3.5 * relief;
        depthM = 0.9 + Math.pow(Math.max(0, 1 - v), 1.85) * 44.0 + rug - bars;
        seagrass = Math.max(0, Math.min(1, (fbm2(du * 7.5, dv * 7.5, seed + 97, 3) - 0.55) * 2.4)) *
          Math.max(0, Math.min(1, (14 - depthM) / 10));
        bioDensity = 0.3 + 0.45 * Math.max(0, Math.min(1, (10 - depthM) / 10));
      }

      depthM = Math.max(0.28, Math.min(55.0, depthM * depthScale));
      seagrass = Math.max(0, Math.min(1, seagrass * params.seagrassCoverage * 1.45));
      bioDensity = Math.max(0.05, Math.min(1, bioDensity));

      // Fine wave-sculpted sand ripples on seabed
      const sandRipple =
        0.5 +
        0.35 * Math.sin((du * 28.0 + dv * 11.0 + fbm2(u * 12, v * 12, seed + 3, 2) * 1.8) * Math.PI) +
        0.15 * (fbm2(u * 18, v * 18, seed + 11, 2) - 0.5);

      const o4 = (y * size + x) * 4;
      data[o4] = depthM;
      data[o4 + 1] = seagrass;
      data[o4 + 2] = Math.max(0, Math.min(1, sandRipple));
      data[o4 + 3] = bioDensity;

      if (depthM < minDepthM) minDepthM = depthM;
      if (depthM > maxDepthM) maxDepthM = depthM;
      sumDepthM += depthM;
    }
  }

  return {
    size,
    spanMeters,
    data,
    minDepthM,
    maxDepthM,
    meanDepthM: sumDepthM / (size * size),
  };
}

export interface LeonidaTelemetry {
  readonly solar: SolarEphemerisState;
  readonly beaufort: number;
  readonly beaufortLabel: string;
  readonly significantWaveHeightM: number;
  readonly peakPeriodSec: number;
  readonly spectralModes: number;
  readonly cascadeDomainsLabel: string;
  readonly cloudProfile: CloudFormationProfile;
  readonly rmsSlopeDeg: number;
  readonly fresnelAtView: number;
  readonly capillaryCrossoverCm: number;
  /** Physical optical attenuation depth (1/Kd) for Red, Green, Blue in meters. */
  readonly attenuationDepthRgbM: readonly [number, number, number];
}

export function evaluateLeonidaTelemetry(
  params: LeonidaOceanParams,
  totalVarianceM0?: number,
): LeonidaTelemetry {
  const solar = evaluateSolarState(params);
  const bft = beaufortFromWind(params.windSpeedMps);
  const cascades = buildCascadeSpecs(params.fftSize, 1.0);
  const cm = coxMunkSlopeVariance(params.windSpeedMps, 0.55 + params.turbulence * 0.65);
  const sigmaIso = Math.sqrt(cm.sigma2);
  const cosTheta = Math.sin((Math.max(4, Math.min(86, params.cameraPitchDeg)) * Math.PI) / 180);
  const fresnelAtView = roughSeaFresnel(cosTheta, sigmaIso);

  const hs =
    totalVarianceM0 !== undefined && totalVarianceM0 > 0
      ? 4 * Math.sqrt(totalVarianceM0)
      : 0.0246 * params.windSpeedMps * params.windSpeedMps * (0.5 + 0.5 * params.turbulence);
  const wp = 0.877 * (GRAVITY_MPS2 / Math.max(params.windSpeedMps, 0.8));
  const tp = (2 * Math.PI) / wp;

  // Pope & Fry (1997) pure seawater absorption + Chlorophyll-a + CDOM turbidity
  const invClarity = 1 / Math.max(0.15, params.waterClarity);
  const chl = Math.max(0.01, params.chlorophyllMgM3);
  const kR = (0.41 + 0.06 * chl) * invClarity;
  const kG = (0.062 + 0.032 * chl) * invClarity;
  const kB = (0.022 + 0.075 * chl) * invClarity;

  return {
    solar,
    beaufort: bft.number,
    beaufortLabel: bft.label,
    significantWaveHeightM: hs,
    peakPeriodSec: tp,
    spectralModes: 3 * params.fftSize * params.fftSize,
    cascadeDomainsLabel: `${Math.round(cascades[0].lengthM)}m / ${cascades[1].lengthM.toFixed(0)}m / ${cascades[2].lengthM.toFixed(1)}m`,
    cloudProfile: CLOUD_FORMATION_PROFILES[params.cloudFormation],
    rmsSlopeDeg: (Math.atan(sigmaIso) * 180) / Math.PI,
    fresnelAtView,
    capillaryCrossoverCm: capillaryCrossoverCm(0.5 + params.capillaryBoost * 0.8),
    attenuationDepthRgbM: [1 / kR, 1 / kG, 1 / kB],
  };
}

export { SEAWATER_IOR };
