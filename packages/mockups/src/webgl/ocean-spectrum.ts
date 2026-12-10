// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Horvath (2015) Empirical Directional Wave Spectra, Elfouhaily (1997) Unified
 * Gravity-Capillary Spectrum, 3-Cascade GPU FFT H0(k) Initializer, and full
 * AAA Ripple Studio parameter & preset model.
 *
 * Pure deterministic TypeScript (zero DOM, zero Three.js) — testable in Node & PBT.
 */

import {
  GRAVITY_MPS2,
  SEAWATER_IOR,
  SEAWATER_SURFACE_TENSION_OVER_RHO,
  beaufortFromWind,
  capillaryCrossoverCm,
  coxMunkSlopeVariance,
  dielectricFresnel,
  dispersionOmega,
  groupVelocity,
  kitaigorodskiiDepthFactor,
  roughSeaFresnel,
} from "./water-physics.js";

export type OceanSpectrumModel =
  | "elfouhaily-unified"
  | "pierson-moskowitz"
  | "jonswap"
  | "horvath-tma";

export type SkyEnvironmentMode =
  | "studio-chrome"
  | "neon-architectural"
  | "physical-atmosphere"
  | "custom-gradient";

export type PostProcessMode =
  | "pbr-neutral"
  | "halftone-litho"
  | "iso-contours"
  | "inverted-ink"
  | "anamorphic-chrome"
  | "agx-cinema"
  | "sobel-etch"
  | "diagnostic-aov"
  | "light-ripples-white"
  | "aces-filmic";

export type DiagnosticAovMode =
  | "caustics-depth"
  | "glitter"
  | "cascades-height"
  | "normals"
  | "jacobian-foam"
  | "fresnel";

export type RippleIsolationSource =
  | "specular-pure"
  | "crest-curvature"
  | "beauty-glint"
  | "fresnel-rim"
  | "foam-folding";

export type FftResolution = 64 | 128 | 256;

export interface RippleStudioParams {
  // --- Wave Spectrum & Hydrodynamics (Horvath 2015 + RAGE 9 style 3-Cascade FFT) ---
  readonly spectrum: OceanSpectrumModel;
  readonly fftSize: FftResolution;
  /** 10m wind speed U10 in m/s (0.6 .. 26). */
  readonly windSpeedMps: number;
  /** Primary wind bearing in degrees (-180 .. 180). */
  readonly windAngleDeg: number;
  /** Fetch distance in km (2 .. 500). */
  readonly fetchKm: number;
  /** Water depth in meters (1.2 .. 140). */
  readonly depthMeters: number;
  /** Horvath (2015) normalized swell elongation parameter (0 .. 1). */
  readonly swell: number;
  /** Secondary cross-swell direction offset in degrees (-90 .. 90). */
  readonly swellOffsetDeg: number;
  /** Horizontal Gerstner/Tessendorf choppiness lambda (0 .. 1.6). */
  readonly choppiness: number;
  /** Overall wave amplitude / turbulence gain (0.15 .. 2.0). */
  readonly turbulence: number;
  /** JONSWAP peak sharpness gamma (1.0 .. 6.0). */
  readonly jonswapGamma: number;
  /** High-frequency capillary ripple multiplier (0 .. 2.5). */
  readonly capillaryBoost: number;
  /** Micro-detail procedural 4th octave strength (0 .. 2.0). */
  readonly microDetail: number;
  /** Cascade spatial domain multiplier (0.5 .. 2.0). */
  readonly domainScale: number;
  /** Raindrop capillary ring intensity (0 .. 1). */
  readonly rainAmount: number;
  /** Interactive PDE wake/ripple coupling gain (0 .. 1.5). */
  readonly pdeStrength: number;
  /** Live GPU 2D PDE Kelvin 19.47-deg ship wake generator strength (0 .. 1.5). */
  readonly kelvinWake: number;

  // --- Illumination & Skybox Architecture ---
  readonly skyMode: SkyEnvironmentMode;
  /** Sky zenith hex color. */
  readonly skyZenithHex: string;
  /** Sky mid-altitude hex color. */
  readonly skyMidHex: string;
  /** Sky horizon hex color. */
  readonly skyHorizonHex: string;
  /** Primary key light / sun / softbox hex color. */
  readonly lightColorHex: string;
  /** Secondary accent / rim light hex color (used in studio & neon modes). */
  readonly accentLightHex: string;
  /** Key light / sun elevation in degrees (-12 .. 85). */
  readonly sunElevationDeg: number;
  /** Key light / sun azimuth in degrees (-180 .. 180). */
  readonly sunAzimuthDeg: number;
  /** Key light radiance intensity (0 .. 6). */
  readonly sunIntensity: number;
  /** Angular size of the sun / softbox lobe (0.3 .. 4.0). */
  readonly lightSize: number;
  /** Atmospheric haze / Mie scattering density (0 .. 1.5). */
  readonly hazeDensity: number;
  /** Procedural cloud deck coverage (0 .. 1). */
  readonly cloudCover: number;
  /** Studio Chrome cyclorama softbox rib count (1 .. 10). */
  readonly studioRibCount: number;
  /** Studio Chrome overhead softbox elevation (0.12 .. 0.82). */
  readonly studioStripElev: number;
  /** Studio Chrome horizon wrap brightness (0 .. 2.5). */
  readonly studioHorizonGlow: number;
  /** Ambient fill light intensity (0 .. 2.0). */
  readonly ambientIntensity: number;
  /** Aurora Borealis curtains & night sky starfield luminescence (0 .. 2.0). */
  readonly auroraIntensity: number;
  /** Storm sheet-lightning flash modulation (0 .. 1.0). */
  readonly stormLightning: number;

  // --- Water Material Optics & Chrome Surface ---
  /** Refractive index IOR (1.2 .. 2.4; 1.333 seawater, 1.52 glass, 2.2+ liquid chrome). */
  readonly ior: number;
  /** Metallic / liquid-chrome specular blend (0 .. 1). */
  readonly chromeBlend: number;
  /** Deep ocean absorption trough hex color. */
  readonly deepColorHex: string;
  /** Shallow / subsurface wave-crest scatter hex color. */
  readonly shallowColorHex: string;
  /** Subsurface forward-scattering intensity (0 .. 2.0). */
  readonly sssIntensity: number;
  /** Beer-Lambert water turbidity (0.15 .. 2.5). */
  readonly turbidity: number;
  /** Snell-refracted underwater seabed caustic intensity (0 .. 2.0). */
  readonly causticIntensity: number;
  /** Specular micro-roughness floor (0.004 .. 0.25). */
  readonly roughnessFloor: number;
  /** LEADR/Toksvig distance normal-variance anti-aliasing strength (0 .. 2.0). */
  readonly leadrStrength: number;
  /** Specular glitter brilliance multiplier (0 .. 3.0). */
  readonly glitterBoost: number;
  /** Dupuy-Bruneton Jacobian foam coverage gain (0 .. 2.0). */
  readonly foamIntensity: number;
  /** Jacobian folding foam bias threshold (-0.4 .. 0.8). */
  readonly foamThreshold: number;
  /** Raymarched wave-on-wave multi-bounce self-reflection & occlusion (0 .. 1.0). */
  readonly selfReflection: number;
  /** Raymarched wave-crest sun self-shadowing across troughs (0 .. 1.0). */
  readonly selfShadow: number;
  /** Prismatic RGB Snell-refracted seabed caustic dispersion (0 .. 1.0). */
  readonly chromaticCaustics: number;

  // --- Full-Scene Post-Processing Pipeline ---
  readonly postMode: PostProcessMode;
  readonly diagnosticAov: DiagnosticAovMode;
  /** Physical MRT optical source channel for ripple isolation post shaders. */
  readonly rippleSource: RippleIsolationSource;
  /** NVIDIA FXAA 3.11 edge & specular anti-aliasing pass. */
  readonly fxaaEnabled: boolean;
  /** Camera exposure in EV (-3.0 .. +3.0). */
  readonly exposureEv: number;
  /** S-curve contrast multiplier (0.5 .. 2.2). */
  readonly contrast: number;
  /** Color saturation (0 .. 2.0). */
  readonly saturation: number;
  /** Dual-Kawase HDR bloom intensity (0 .. 2.0). */
  readonly bloomIntensity: number;
  /** Dual-Kawase HDR bloom extraction threshold (0.1 .. 3.5). */
  readonly bloomThreshold: number;
  /** Dual-Kawase bloom scatter radius (0.4 .. 2.6). */
  readonly bloomRadius: number;
  /** Light-ripple isolation threshold (for white-on-black / ink / contour / halftone modes, 0.05 .. 2.5). */
  readonly rippleThreshold: number;
  /** Light-ripple isolation edge softness (0.01 .. 0.85). */
  readonly rippleSoftness: number;
  /** Blend between pure specular luminance (0) and slope-gradient edge detection (1) in isolation modes. */
  readonly rippleSlopeMix: number;
  /** Suppress sky in isolation post-processing so ONLY water ripples stay visible (0 .. 1). */
  readonly maskSkyInPost: number;
  /** Lens chromatic aberration / spectral dispersion (0 .. 1.5). */
  readonly chromaticAberration: number;
  /** Subtle filmic grain (0 .. 0.35). */
  readonly filmGrain: number;
  /** Cinematic optical vignette (0 .. 1.0). */
  readonly vignette: number;

  // --- Time & Camera ---
  /** Simulation time speed multiplier (-2.0 .. 4.0). */
  readonly timeScale: number;
  /** Camera pitch above horizon in degrees (4 .. 84). */
  readonly cameraPitchDeg: number;
  /** Camera yaw orbit angle in degrees (-180 .. 180). */
  readonly cameraYawDeg: number;
  /** Camera height / zoom distance in meters (6 .. 65). */
  readonly cameraDistM: number;
  /** Vertical field of view in degrees (26 .. 72). */
  readonly fovDeg: number;
  /** Render pixel ratio cap (0.75 .. 2.0). */
  readonly dprCap: number;
}

export const DEFAULT_RIPPLE_STUDIO_PARAMS: RippleStudioParams = {
  // Studio Chrome Normals flagship default
  spectrum: "horvath-tma",
  fftSize: 128,
  windSpeedMps: 7.2,
  windAngleDeg: 24,
  fetchKm: 95,
  depthMeters: 28,
  swell: 0.42,
  swellOffsetDeg: -22,
  choppiness: 1.05,
  turbulence: 0.92,
  jonswapGamma: 3.3,
  capillaryBoost: 1.35,
  microDetail: 1.05,
  domainScale: 1.0,
  rainAmount: 0,
  pdeStrength: 0.85,
  kelvinWake: 0,

  // Studio Chrome Cyclorama illumination
  skyMode: "studio-chrome",
  skyZenithHex: "#06080d",
  skyMidHex: "#151a26",
  skyHorizonHex: "#aeb9ca",
  lightColorHex: "#f4f8ff",
  accentLightHex: "#7faeff",
  sunElevationDeg: 20,
  sunAzimuthDeg: -10,
  sunIntensity: 1.95,
  lightSize: 1.05,
  hazeDensity: 0.22,
  cloudCover: 0.25,
  studioRibCount: 5,
  studioStripElev: 0.36,
  studioHorizonGlow: 0.95,
  ambientIntensity: 0.58,
  auroraIntensity: 0,
  stormLightning: 0,

  // Liquid Chrome-meets-Water optics
  ior: 1.48,
  chromeBlend: 0.52,
  deepColorHex: "#04060a",
  shallowColorHex: "#162230",
  sssIntensity: 0.5,
  turbidity: 0.65,
  causticIntensity: 0.22,
  roughnessFloor: 0.024,
  leadrStrength: 1.25,
  glitterBoost: 1.35,
  foamIntensity: 0.24,
  foamThreshold: 0.14,
  selfReflection: 0.72,
  selfShadow: 0.55,
  chromaticCaustics: 0.65,

  // Full-Scene Post-Processing
  postMode: "agx-cinema",
  diagnosticAov: "normals",
  rippleSource: "beauty-glint",
  fxaaEnabled: true,
  exposureEv: 0.0,
  contrast: 1.08,
  saturation: 1.02,
  bloomIntensity: 0.32,
  bloomThreshold: 1.15,
  bloomRadius: 1.2,
  rippleThreshold: 0.62,
  rippleSoftness: 0.16,
  rippleSlopeMix: 0.24,
  maskSkyInPost: 1.0,
  chromaticAberration: 0.03,
  filmGrain: 0.02,
  vignette: 0.22,

  // Time & Camera
  timeScale: 1.0,
  cameraPitchDeg: 21,
  cameraYawDeg: 0,
  cameraDistM: 22,
  fovDeg: 44,
  dprCap: 1.5,
};

export interface RippleStudioPreset {
  readonly category: "chrome" | "post" | "atmosphere" | "extreme";
  readonly name: string;
  readonly id: string;
  readonly subtitle: string;
  readonly patch: Partial<RippleStudioParams>;
}

export const RIPPLE_STUDIO_PRESETS: readonly RippleStudioPreset[] = [
  {
    id: "studio-chrome-obsidian",
    name: "Studio Chrome · Obsidian",
    category: "chrome",
    subtitle: "Liquid chrome softbox cyclorama over deep obsidian swells",
    patch: { ...DEFAULT_RIPPLE_STUDIO_PARAMS },
  },
  {
    id: "light-ripples-white",
    name: "Light Ripples · White on Black",
    category: "post",
    subtitle: "Pure luminous specular ripples in white; sky & troughs crushed to black",
    patch: {
      skyMode: "studio-chrome",
      postMode: "light-ripples-white",
      windSpeedMps: 6.4,
      turbulence: 0.92,
      swell: 0.44,
      choppiness: 1.0,
      capillaryBoost: 1.35,
      microDetail: 0.85,
      sunElevationDeg: 18,
      sunIntensity: 1.85,
      studioRibCount: 4,
      studioStripElev: 0.38,
      studioHorizonGlow: 0.55,
      ambientIntensity: 0.28,
      ior: 1.52,
      chromeBlend: 0.58,
      foamIntensity: 0.0,
      glitterBoost: 1.45,
      rippleThreshold: 0.54,
      rippleSoftness: 0.15,
      rippleSlopeMix: 0.28,
      maskSkyInPost: 1.0,
      bloomIntensity: 0.34,
      bloomThreshold: 0.9,
      exposureEv: 0.05,
      cameraPitchDeg: 22,
    },
  },
  {
    id: "pure-crest-filaments",
    name: "White Silk Filaments · Wide",
    category: "post",
    subtitle: "Wide-angle studio light ribbons distilled into edge-to-edge white wave arcs on black",
    patch: {
      skyMode: "studio-chrome",
      postMode: "light-ripples-white",
      windSpeedMps: 5.4,
      turbulence: 0.85,
      swell: 0.62,
      choppiness: 0.92,
      capillaryBoost: 0.95,
      microDetail: 0.45,
      sunElevationDeg: 26,
      sunIntensity: 1.45,
      lightSize: 2.2,
      studioRibCount: 6,
      studioStripElev: 0.34,
      studioHorizonGlow: 0.75,
      ambientIntensity: 0.3,
      ior: 1.56,
      chromeBlend: 0.64,
      roughnessFloor: 0.028,
      leadrStrength: 1.35,
      foamIntensity: 0.0,
      glitterBoost: 0.75,
      rippleThreshold: 0.38,
      rippleSoftness: 0.12,
      rippleSlopeMix: 0.44,
      maskSkyInPost: 1.0,
      bloomIntensity: 0.28,
      bloomThreshold: 0.8,
      exposureEv: 0.1,
      cameraPitchDeg: 24,
    },
  },
  {
    id: "vice-city-leonida",
    name: "Leonida Golden Coast",
    category: "atmosphere",
    subtitle: "Subtropical sunset sky, emerald shallow scatter, caustic seabed & whitecaps",
    patch: {
      spectrum: "horvath-tma",
      skyMode: "physical-atmosphere",
      postMode: "agx-cinema",
      skyZenithHex: "#102354",
      skyMidHex: "#6a3d6b",
      skyHorizonHex: "#f2813d",
      lightColorHex: "#ffcb85",
      accentLightHex: "#ff6ea8",
      sunElevationDeg: 9.5,
      sunAzimuthDeg: -14,
      sunIntensity: 2.4,
      hazeDensity: 0.45,
      cloudCover: 0.44,
      windSpeedMps: 8.4,
      turbulence: 1.08,
      swell: 0.58,
      choppiness: 1.15,
      depthMeters: 9.5,
      ior: 1.333,
      chromeBlend: 0.06,
      deepColorHex: "#052238",
      shallowColorHex: "#0ea89d",
      sssIntensity: 1.25,
      turbidity: 0.42,
      causticIntensity: 1.15,
      foamIntensity: 0.78,
      foamThreshold: 0.18,
      bloomIntensity: 0.32,
      bloomThreshold: 1.15,
      exposureEv: -0.1,
      cameraPitchDeg: 16,
    },
  },
  {
    id: "anamorphic-mercury",
    name: "Anamorphic Liquid Mercury",
    category: "chrome",
    subtitle: "High-IOR conductor chrome with horizontal anamorphic lens streaks",
    patch: {
      spectrum: "elfouhaily-unified",
      skyMode: "studio-chrome",
      postMode: "anamorphic-chrome",
      windSpeedMps: 5.8,
      turbulence: 0.88,
      swell: 0.52,
      choppiness: 0.96,
      capillaryBoost: 1.5,
      microDetail: 0.95,
      sunElevationDeg: 17,
      sunIntensity: 2.15,
      studioRibCount: 6,
      studioStripElev: 0.32,
      studioHorizonGlow: 0.95,
      ambientIntensity: 0.42,
      ior: 2.25,
      chromeBlend: 0.88,
      deepColorHex: "#030406",
      shallowColorHex: "#181d26",
      foamIntensity: 0.0,
      glitterBoost: 1.55,
      bloomIntensity: 0.42,
      bloomThreshold: 1.05,
      chromaticAberration: 0.28,
      exposureEv: -0.05,
      cameraPitchDeg: 19,
    },
  },
  {
    id: "inverted-archival-ink",
    name: "Vapor Ink · Black on Paper",
    category: "post",
    subtitle: "Black light ripples pressed onto warm Vapor archival paper",
    patch: {
      skyMode: "studio-chrome",
      postMode: "inverted-ink",
      windSpeedMps: 6.2,
      turbulence: 0.88,
      swell: 0.45,
      choppiness: 0.94,
      capillaryBoost: 1.35,
      microDetail: 0.75,
      sunElevationDeg: 19,
      sunIntensity: 1.85,
      studioHorizonGlow: 0.55,
      ambientIntensity: 0.28,
      ior: 1.52,
      chromeBlend: 0.58,
      foamIntensity: 0.0,
      rippleThreshold: 0.82,
      rippleSoftness: 0.18,
      rippleSlopeMix: 0.2,
      maskSkyInPost: 1.0,
      bloomIntensity: 0.1,
      exposureEv: 0.05,
      cameraPitchDeg: 24,
    },
  },
  {
    id: "iso-contour-topography",
    name: "Luminous Iso-Contours",
    category: "post",
    subtitle: "Glowing silver iso-luminance ripple contour rings on pitch black",
    patch: {
      skyMode: "studio-chrome",
      postMode: "iso-contours",
      windSpeedMps: 6.8,
      turbulence: 0.9,
      swell: 0.54,
      choppiness: 0.96,
      capillaryBoost: 1.15,
      microDetail: 0.6,
      sunElevationDeg: 22,
      sunIntensity: 1.8,
      studioHorizonGlow: 0.65,
      ambientIntensity: 0.35,
      ior: 1.55,
      chromeBlend: 0.62,
      foamIntensity: 0.0,
      rippleThreshold: 0.62,
      rippleSoftness: 0.18,
      maskSkyInPost: 1.0,
      bloomIntensity: 0.35,
      bloomThreshold: 0.95,
      cameraPitchDeg: 28,
    },
  },
  {
    id: "sobel-silver-etch",
    name: "Sobel Silver Etching",
    category: "post",
    subtitle: "Fine architectural edge-extracted ripple filaments in monochrome",
    patch: {
      skyMode: "studio-chrome",
      postMode: "sobel-etch",
      windSpeedMps: 6.0,
      turbulence: 0.88,
      swell: 0.42,
      choppiness: 0.92,
      capillaryBoost: 1.35,
      microDetail: 0.65,
      sunElevationDeg: 23,
      sunIntensity: 1.85,
      studioHorizonGlow: 0.6,
      ambientIntensity: 0.32,
      ior: 1.58,
      chromeBlend: 0.65,
      foamIntensity: 0.0,
      rippleThreshold: 0.68,
      rippleSoftness: 0.16,
      maskSkyInPost: 1.0,
      bloomIntensity: 0.25,
      cameraPitchDeg: 25,
    },
  },
  {
    id: "neon-rain-tokyo",
    name: "Neon Cyber Rain",
    category: "chrome",
    subtitle: "Cyan & crimson architectural light bars on rain-pocked dark chrome",
    patch: {
      spectrum: "elfouhaily-unified",
      skyMode: "neon-architectural",
      postMode: "agx-cinema",
      skyZenithHex: "#04050c",
      skyMidHex: "#0e0c22",
      skyHorizonHex: "#142030",
      lightColorHex: "#3ceaff",
      accentLightHex: "#ff2c82",
      sunElevationDeg: 18,
      sunAzimuthDeg: -16,
      sunIntensity: 2.15,
      studioRibCount: 5,
      studioStripElev: 0.32,
      studioHorizonGlow: 0.85,
      ambientIntensity: 0.35,
      windSpeedMps: 4.5,
      turbulence: 0.68,
      choppiness: 0.78,
      capillaryBoost: 1.45,
      microDetail: 0.85,
      rainAmount: 0.85,
      ior: 1.72,
      chromeBlend: 0.76,
      deepColorHex: "#03050a",
      shallowColorHex: "#0a1c30",
      foamIntensity: 0.08,
      bloomIntensity: 0.44,
      bloomThreshold: 0.95,
      chromaticAberration: 0.22,
      exposureEv: -0.05,
      cameraPitchDeg: 20,
    },
  },
  {
    id: "north-sea-gale",
    name: "North Sea Gale · Bft 8",
    category: "extreme",
    subtitle: "Steep storm swells, heavy Jacobian whitecap foam & moody Nordic slate",
    patch: {
      spectrum: "jonswap",
      skyMode: "physical-atmosphere",
      postMode: "agx-cinema",
      skyZenithHex: "#2d3844",
      skyMidHex: "#556472",
      skyHorizonHex: "#9aa8b4",
      lightColorHex: "#dce6f0",
      sunElevationDeg: 26,
      sunAzimuthDeg: 18,
      sunIntensity: 1.6,
      hazeDensity: 0.85,
      cloudCover: 0.88,
      windSpeedMps: 18.2,
      fetchKm: 320,
      depthMeters: 85,
      swell: 0.68,
      swellOffsetDeg: -28,
      turbulence: 1.55,
      choppiness: 1.35,
      jonswapGamma: 4.2,
      capillaryBoost: 1.5,
      rainAmount: 0.4,
      ior: 1.333,
      chromeBlend: 0.06,
      deepColorHex: "#08141c",
      shallowColorHex: "#1b444f",
      sssIntensity: 0.95,
      foamIntensity: 1.55,
      foamThreshold: 0.28,
      stormLightning: 0.32,
      selfReflection: 0.85,
      selfShadow: 0.72,
      bloomIntensity: 0.22,
      cameraPitchDeg: 17,
    },
  },
  {
    id: "mediterranean-caustics",
    name: "Aegean Caustic Shallows",
    category: "atmosphere",
    subtitle: "Crystal 3.2 m seabed caustics, vivid Beer-Lambert turquoise & midday sun",
    patch: {
      spectrum: "horvath-tma",
      skyMode: "physical-atmosphere",
      postMode: "pbr-neutral",
      skyZenithHex: "#0b3486",
      skyMidHex: "#2876d4",
      skyHorizonHex: "#a8daf5",
      lightColorHex: "#fffaf0",
      sunElevationDeg: 54,
      sunAzimuthDeg: -12,
      sunIntensity: 3.1,
      hazeDensity: 0.22,
      cloudCover: 0.14,
      windSpeedMps: 3.6,
      depthMeters: 3.2,
      swell: 0.28,
      turbulence: 0.56,
      choppiness: 0.65,
      capillaryBoost: 1.25,
      ior: 1.333,
      chromeBlend: 0.04,
      deepColorHex: "#053657",
      shallowColorHex: "#12bfa8",
      sssIntensity: 1.2,
      turbidity: 0.24,
      causticIntensity: 1.85,
      chromaticCaustics: 0.95,
      foamIntensity: 0.22,
      bloomIntensity: 0.28,
      cameraPitchDeg: 42,
    },
  },
  {
    id: "eclipse-crimson",
    name: "Eclipse Crimson Horizon",
    category: "extreme",
    subtitle: "Molten volcanic horizon slit skimming pitch-black liquid obsidian",
    patch: {
      spectrum: "pierson-moskowitz",
      skyMode: "custom-gradient",
      postMode: "agx-cinema",
      skyZenithHex: "#050307",
      skyMidHex: "#220a14",
      skyHorizonHex: "#e83424",
      lightColorHex: "#ff6e3a",
      accentLightHex: "#ff1e42",
      sunElevationDeg: 4.5,
      sunAzimuthDeg: 0,
      sunIntensity: 3.6,
      hazeDensity: 0.45,
      windSpeedMps: 6.2,
      swell: 0.62,
      turbulence: 0.85,
      choppiness: 1.0,
      ior: 1.65,
      chromeBlend: 0.68,
      deepColorHex: "#040205",
      shallowColorHex: "#380d14",
      sssIntensity: 0.85,
      foamIntensity: 0.2,
      bloomIntensity: 0.65,
      bloomThreshold: 0.7,
      exposureEv: 0.05,
      cameraPitchDeg: 13,
    },
  },
  {
    id: "halftone-print",
    name: "Halftone Lithograph",
    category: "post",
    subtitle: "Ordered monochrome halftone stipple of pure water highlights",
    patch: {
      skyMode: "studio-chrome",
      postMode: "halftone-litho",
      windSpeedMps: 6.5,
      turbulence: 0.9,
      swell: 0.45,
      choppiness: 0.92,
      capillaryBoost: 1.4,
      sunElevationDeg: 18,
      sunIntensity: 2.6,
      ior: 1.6,
      chromeBlend: 0.72,
      rippleThreshold: 0.42,
      rippleSoftness: 0.24,
      maskSkyInPost: 1.0,
      bloomIntensity: 0.16,
      cameraPitchDeg: 22,
    },
  },
  {
    id: "pure-specular-mrt",
    name: "Pure Specular Ripples · MRT",
    category: "post",
    subtitle: "Exact MRT physical specular channel isolated as crisp white light filaments on pitch black",
    patch: {
      skyMode: "studio-chrome",
      postMode: "light-ripples-white",
      rippleSource: "specular-pure",
      windSpeedMps: 6.2,
      turbulence: 0.94,
      swell: 0.48,
      choppiness: 1.02,
      capillaryBoost: 1.45,
      microDetail: 0.9,
      sunElevationDeg: 16,
      sunAzimuthDeg: -6,
      sunIntensity: 2.35,
      lightSize: 1.25,
      studioRibCount: 5,
      studioStripElev: 0.36,
      studioHorizonGlow: 0.65,
      ambientIntensity: 0.2,
      ior: 1.56,
      chromeBlend: 0.68,
      foamIntensity: 0.0,
      glitterBoost: 1.55,
      selfReflection: 0.85,
      rippleThreshold: 0.58,
      rippleSoftness: 0.16,
      rippleSlopeMix: 0.24,
      maskSkyInPost: 1.0,
      bloomIntensity: 0.34,
      bloomThreshold: 0.78,
      exposureEv: 0.0,
      cameraPitchDeg: 21,
    },
  },
  {
    id: "arctic-aurora-mirror",
    name: "Arctic Aurora · Midnight",
    category: "atmosphere",
    subtitle: "Selenographic night stars & shimmering emerald-violet Aurora curtains on glossy swells",
    patch: {
      skyMode: "physical-atmosphere",
      postMode: "agx-cinema",
      skyZenithHex: "#010308",
      skyMidHex: "#030a16",
      skyHorizonHex: "#061522",
      lightColorHex: "#c9e8ff",
      accentLightHex: "#38f5b2",
      sunElevationDeg: -8,
      sunAzimuthDeg: 18,
      sunIntensity: 1.45,
      lightSize: 0.85,
      hazeDensity: 0.12,
      cloudCover: 0.08,
      ambientIntensity: 0.32,
      auroraIntensity: 1.65,
      windSpeedMps: 4.8,
      swell: 0.68,
      turbulence: 0.78,
      choppiness: 0.85,
      capillaryBoost: 1.15,
      ior: 1.44,
      chromeBlend: 0.52,
      deepColorHex: "#010409",
      shallowColorHex: "#07222d",
      sssIntensity: 0.42,
      foamIntensity: 0.10,
      selfReflection: 0.84,
      bloomIntensity: 0.46,
      bloomThreshold: 0.82,
      exposureEv: 0.08,
      cameraPitchDeg: 15,
    },
  },
  {
    id: "kelvin-wake-mercury",
    name: "Kelvin Wake · Mercury",
    category: "extreme",
    subtitle: "Live 256² GPU 2D wave-equation Kelvin 19.47° V-wake slicing liquid chrome swells",
    patch: {
      skyMode: "studio-chrome",
      postMode: "agx-cinema",
      skyZenithHex: "#05070c",
      skyMidHex: "#141b29",
      skyHorizonHex: "#bac7dc",
      lightColorHex: "#f4f8ff",
      accentLightHex: "#82b4ff",
      windSpeedMps: 4.2,
      turbulence: 0.62,
      swell: 0.55,
      choppiness: 0.82,
      capillaryBoost: 1.15,
      pdeStrength: 1.25,
      kelvinWake: 1.05,
      sunElevationDeg: 22,
      sunIntensity: 2.15,
      studioRibCount: 5,
      studioStripElev: 0.36,
      studioHorizonGlow: 0.95,
      ior: 1.72,
      chromeBlend: 0.78,
      selfReflection: 0.9,
      selfShadow: 0.6,
      foamIntensity: 0.36,
      bloomIntensity: 0.34,
      cameraPitchDeg: 28,
      cameraDistM: 25,
    },
  },
];

export interface CascadeSpec {
  readonly index: 0 | 1 | 2;
  readonly kMin: number;
  readonly kMax: number;
  readonly label: string;
  readonly lengthM: number;
}

/**
 * Partitions wavenumber space into 3 mutually incommensurate non-overlapping
 * cascades (macro swell, mid gravity chop, micro capillary-gravity ripples).
 */
export function buildCascadeSpecs(
  fftSize: FftResolution,
  domainScale = 1.0,
): readonly [CascadeSpec, CascadeSpec, CascadeSpec] {
  const s = Math.max(0.4, Math.min(2.4, domainScale));
  const l0 = 236 * s;
  const l1 = 41.3 * s;
  const l2 = 6.7 * s;

  const nyquist = (L: number) => (Math.PI * fftSize) / L;
  const fundamental = (L: number) => (2 * Math.PI) / L;

  const cut01 = Math.min(nyquist(l0) * 0.68, fundamental(l1) * 4.0);
  const cut12 = Math.min(nyquist(l1) * 0.68, fundamental(l2) * 3.5);

  return [
    {
      index: 0,
      label: "Macro Swell",
      lengthM: l0,
      kMin: fundamental(l0) * 0.9,
      kMax: cut01,
    },
    {
      index: 1,
      label: "Gravity Chop",
      lengthM: l1,
      kMin: cut01,
      kMax: cut12,
    },
    {
      index: 2,
      label: "Capillary Ripples",
      lengthM: l2,
      kMin: cut12,
      kMax: nyquist(l2) * 0.98,
    },
  ];
}

/** Lanczos approximation of ln(Gamma(z)) for exact Hasselmann normalization. */
function lnGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0]!;
  for (let i = 1; i < g + 2; i++) {
    x += p[i]! / (zm + i);
  }
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * Horvath (2015) normalized Hasselmann + Swell directional spreading D(theta, omega).
 * Integrates to 1 over [-pi, pi].
 */
export function horvathDirectionalSpread(
  thetaRad: number,
  windAngleRad: number,
  omega: number,
  omegaPeak: number,
  swell: number,
): number {
  const ratio = Math.max(omega / Math.max(omegaPeak, 0.05), 0.15);
  // Hasselmann (1980) empirical directional spread exponent
  const sBase =
    ratio <= 1
      ? 6.97 * Math.pow(ratio, 4.06)
      : 9.77 * Math.pow(ratio, -2.33 - 1.45 * Math.min(2.5, Math.max(0, 1.17)));
  // Horvath (2015) swell elongation term
  const sw = Math.max(0, Math.min(1, swell));
  const s = Math.max(
    0.5,
    Math.min(40, sBase + 16 * Math.tanh(omegaPeak / Math.max(omega, 0.05)) * sw * sw),
  );

  // Wrap angle difference to [-pi, pi]
  let dTheta = thetaRad - windAngleRad;
  while (dTheta > Math.PI) dTheta -= Math.PI * 2;
  while (dTheta < -Math.PI) dTheta += Math.PI * 2;

  const logNorm =
    (2 * s - 1) * Math.LN2 -
    Math.log(Math.PI) +
    2 * lnGamma(s + 1) -
    lnGamma(2 * s + 1);
  const norm = Math.exp(Math.min(logNorm, 30));
  const c = Math.abs(Math.cos(dTheta * 0.5));
  const forward = norm * Math.pow(Math.max(c, 1e-4), 2 * s);
  // Small back-wave component (~4%) keeps reflection realism on steep chop
  return 0.96 * forward + 0.04 / (2 * Math.PI);
}

/**
 * Evaluates 1D sea-surface spectral energy density S(omega) in m^2*s
 * supporting Horvath TMA, JONSWAP, Elfouhaily Unified Gravity-Capillary,
 * and Pierson-Moskowitz.
 */
export function evaluateOceanSpectrum1D(
  omega: number,
  k: number,
  params: Pick<
    RippleStudioParams,
    | "spectrum"
    | "windSpeedMps"
    | "fetchKm"
    | "depthMeters"
    | "jonswapGamma"
    | "capillaryBoost"
  >,
): { readonly S: number; readonly omegaPeak: number } {
  const w = Math.max(omega, 0.05);
  const u10 = Math.max(0.5, Math.min(30, params.windSpeedMps));
  const fetchM = Math.max(1000, params.fetchKm * 1000);
  const g = GRAVITY_MPS2;

  const wpPm = 0.877 * (g / u10);
  const dimFetch = (g * fetchM) / (u10 * u10);
  const wpJonswap = Math.max(wpPm, 22 * Math.pow((g * g) / (u10 * fetchM), 1 / 3));
  const alphaJ = Math.max(0.006, Math.min(0.036, 0.076 * Math.pow(Math.max(dimFetch, 1), -0.22)));

  if (params.spectrum === "pierson-moskowitz") {
    const ratio = wpPm / w;
    const S = ((0.0081 * g * g) / Math.pow(w, 5)) * Math.exp(-1.25 * Math.pow(ratio, 4));
    return { S, omegaPeak: wpPm };
  }

  if (params.spectrum === "elfouhaily-unified") {
    // Elfouhaily et al. (1997): unified long-wave (Bl) + short capillary-gravity (Bh) curvature spectra
    const omegaC = Math.max(0.84, Math.min(5.0, 0.84 * Math.pow(Math.tanh(Math.pow(dimFetch / 22000, 0.4)), -0.75)));
    const kp = (g * omegaC * omegaC) / (u10 * u10);
    const cp = Math.sqrt(g / kp);
    const kk = Math.max(k, 1e-4);
    const c = w / kk;

    // Long-wave regime
    const alphaP = 0.006 * Math.sqrt(omegaC);
    const gamma = omegaC <= 1 ? 1.7 : 1.7 + 6 * Math.log10(omegaC);
    const sigmaE = 0.08 * (1 + 4 / Math.pow(omegaC, 3));
    const sqrtRatio = Math.sqrt(kk / kp);
    const jExp = Math.exp(-Math.pow(sqrtRatio - 1, 2) / (2 * sigmaE * sigmaE));
    const Fp = Math.exp(-0.316 * omegaC * (sqrtRatio - 1));
    const Lpm = Math.exp(-1.25 * Math.pow(kp / kk, 2));
    const Bl = 0.5 * alphaP * (cp / Math.max(c, 0.05)) * Lpm * Math.pow(gamma, jExp) * Fp;

    // Short capillary-gravity regime around km ~= 370 rad/m (cm ~= 0.23 m/s)
    const km = Math.sqrt(g / SEAWATER_SURFACE_TENSION_OVER_RHO);
    const cm = 0.23;
    const uStar = 0.04 * u10; // friction velocity approximation
    const alphaM =
      0.01 * (uStar < cm ? 1 + Math.log(Math.max(uStar / cm, 0.05)) : 1 + 3 * Math.log(uStar / cm));
    const Fm = Math.exp(-0.25 * Math.pow(kk / km - 1, 2));
    const Bh =
      0.5 *
      Math.max(alphaM, 0.001) *
      (cm / Math.max(c, 0.05)) *
      Fm *
      Lpm *
      (0.5 + 0.85 * params.capillaryBoost);

    // Convert omnidirectional curvature B(k) = k^3 S(k) -> S(omega) via S(k) dk = S(omega) domega
    const cg = Math.max(groupVelocity(kk, params.depthMeters, 1), 0.05);
    const Sk = (Bl + Bh) / (kk * kk * kk);
    const S = (Sk / cg) * kitaigorodskiiDepthFactor(w, params.depthMeters);
    return { S: Math.max(0, S), omegaPeak: Math.sqrt(g * kp) };
  }

  // JONSWAP or Horvath TMA
  const ratio = wpJonswap / w;
  const pmBase =
    ((alphaJ * g * g) / Math.pow(w, 5)) * Math.exp(-1.25 * Math.pow(ratio, 4));
  const sigma = w <= wpJonswap ? 0.07 : 0.09;
  const r = Math.exp(-Math.pow(w - wpJonswap, 2) / (2 * sigma * sigma * wpJonswap * wpJonswap));
  const jonswap = pmBase * Math.pow(Math.max(1, params.jonswapGamma), r);

  // Add gentle capillary tail so Cascade 2 has crisp wind ripples even under JONSWAP/TMA
  const capTail =
    params.capillaryBoost *
    0.00028 *
    (u10 / 7.5) *
    Math.exp(-Math.pow(Math.max(0, 5.2 - w) / 2.4, 2)) /
    Math.pow(w, 2.75);

  const depthFactor =
    params.spectrum === "horvath-tma"
      ? kitaigorodskiiDepthFactor(w, params.depthMeters)
      : 1.0;

  return { S: (jonswap + capTail) * depthFactor, omegaPeak: wpJonswap };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CascadeInitTextures {
  readonly size: FftResolution;
  readonly spec: CascadeSpec;
  /** RGBA32F: (Re h0(k), Im h0(k), Re h0*(-k), Im h0*(-k)). */
  readonly h0Data: Float32Array;
  /** RGBA32F: (kx, kz, omega(k), invK). */
  readonly kData: Float32Array;
  /** Integrated spectral variance m0 for telemetry Hs = 4*sqrt(sum m0). */
  readonly varianceM0: number;
}

/**
 * Deterministically builds the Hermitian-paired initial spectrum H0(k) and
 * dispersion table for one FFT cascade, ready to upload directly to WebGL2 RGBA32F/16F textures.
 */
export function generateCascadeInitData(
  params: RippleStudioParams,
  spec: CascadeSpec,
): CascadeInitTextures {
  const N = params.fftSize;
  const half = N / 2;
  const dk = (2 * Math.PI) / spec.lengthM;
  const windRad = (params.windAngleDeg * Math.PI) / 180;
  const swellRad = ((params.windAngleDeg + params.swellOffsetDeg) * Math.PI) / 180;
  const rng = mulberry32((0x9e3779b9 ^ (spec.index * 0x85ebca6b) ^ (N * 2654435761)) >>> 0);

  // First build raw complex h0(k) grid so we can pair h0(k) with conj(h0(-k)) cleanly
  const h0Re = new Float32Array(N * N);
  const h0Im = new Float32Array(N * N);
  const kData = new Float32Array(N * N * 4);
  let varianceM0 = 0;

  // Cascade-specific turbulence/capillary weighting
  const cascadeGain =
    spec.index === 0
      ? 0.72 * params.turbulence
      : spec.index === 1
        ? 0.85 * params.turbulence
        : 0.78 * params.turbulence * (0.45 + 0.55 * params.capillaryBoost);

  for (let y = 0; y < N; y++) {
    const mz = y - half;
    const kz = mz * dk;
    for (let x = 0; x < N; x++) {
      const mx = x - half;
      const kx = mx * dk;
      const idx = y * N + x;
      const o4 = idx * 4;
      const kLen = Math.hypot(kx, kz);

      if (kLen < spec.kMin || kLen > spec.kMax || kLen < 1e-5) {
        kData[o4] = kx;
        kData[o4 + 1] = kz;
        kData[o4 + 2] = 0;
        kData[o4 + 3] = 0;
        continue;
      }

      const stScale = 0.5 + params.capillaryBoost * 0.8;
      const omega = dispersionOmega(kLen, params.depthMeters, stScale);
      const cg = groupVelocity(kLen, params.depthMeters, stScale);
      kData[o4] = kx;
      kData[o4 + 1] = kz;
      kData[o4 + 2] = omega;
      kData[o4 + 3] = 1 / kLen;

      const { S, omegaPeak } = evaluateOceanSpectrum1D(omega, kLen, params);
      const theta = Math.atan2(kz, kx);

      // Blend local wind direction with optional oblique cross-swell on low frequencies
      const dirPrimary = horvathDirectionalSpread(
        theta,
        windRad,
        omega,
        omegaPeak,
        params.swell,
      );
      const dirCross =
        Math.abs(params.swellOffsetDeg) > 1 && spec.index === 0
          ? horvathDirectionalSpread(theta, swellRad, omega, omegaPeak, Math.min(1, params.swell + 0.25))
          : dirPrimary;
      const D = spec.index === 0 ? 0.68 * dirPrimary + 0.32 * dirCross : dirPrimary;

      // Tessendorf / Horvath 2D wavenumber spectrum energy conversion:
      // E(kx, kz) = 2 * S(omega) * (domega / dk) / k * D(theta, omega) * dk^2
      const energy = Math.max(0, 2 * S * (cg / kLen) * D * dk * dk) * cascadeGain * cascadeGain;
      // Box-Muller complex Gaussian with unit variance per component
      const u1 = Math.max(rng(), 1e-6);
      const u2 = rng();
      const mag = Math.sqrt(-2 * Math.log(u1));
      const gRe = mag * Math.cos(2 * Math.PI * u2);
      const gIm = mag * Math.sin(2 * Math.PI * u2);

      const amp = Math.sqrt(energy) * Math.SQRT1_2;
      h0Re[idx] = gRe * amp;
      h0Im[idx] = gIm * amp;
      varianceM0 += energy;
    }
  }

  // Pair h0(k) with conj(h0(-k)) into RGBA32F texture for 1-fetch Hermitian time evolution
  const h0Data = new Float32Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    const ny = (N - y) % N;
    for (let x = 0; x < N; x++) {
      const nx = (N - x) % N;
      const idx = y * N + x;
      const negIdx = ny * N + nx;
      const o4 = idx * 4;
      h0Data[o4] = h0Re[idx]!;
      h0Data[o4 + 1] = h0Im[idx]!;
      h0Data[o4 + 2] = h0Re[negIdx]!;
      h0Data[o4 + 3] = -h0Im[negIdx]!;
    }
  }

  return { size: N, spec, h0Data, kData, varianceM0 };
}

export interface RippleStudioTelemetry {
  readonly significantWaveHeightM: number;
  readonly coxMunkSigmaIso: number;
  readonly spectralModes: number;
  readonly cascadeDomainsLabel: string;
  readonly beaufort: number;
  readonly peakPeriodSec: number;
  readonly beaufortLabel: string;
  readonly capillaryCrossoverCm: number;
  readonly fresnelAtView: number;
  readonly rmsSlopeDeg: number;
  readonly brewsterDeg: number;
}

export function evaluateStudioTelemetry(
  params: RippleStudioParams,
  totalVarianceM0?: number,
): RippleStudioTelemetry {
  const bft = beaufortFromWind(params.windSpeedMps);
  const cascades = buildCascadeSpecs(params.fftSize, params.domainScale);
  const cm = coxMunkSlopeVariance(params.windSpeedMps, 0.55 + params.turbulence * 0.65);
  const sigmaIso = Math.sqrt(cm.sigma2);
  const cosTheta = Math.sin((Math.max(4, Math.min(86, params.cameraPitchDeg)) * Math.PI) / 180);
  const fresnelAtView =
    params.chromeBlend > 0.5
      ? dielectricFresnel(cosTheta, params.ior).reflectance
      : roughSeaFresnel(cosTheta, sigmaIso);

  // Estimate Hs from cascade variance or empirical Pierson-Moskowitz scaling
  const hs =
    totalVarianceM0 !== undefined && totalVarianceM0 > 0
      ? 4 * Math.sqrt(totalVarianceM0)
      : 0.0246 * params.windSpeedMps * params.windSpeedMps * (0.5 + 0.5 * params.turbulence);
  const wp = 0.877 * (GRAVITY_MPS2 / Math.max(params.windSpeedMps, 0.8));
  const tp = (2 * Math.PI) / wp;

  return {
    beaufort: bft.number,
    beaufortLabel: bft.label,
    significantWaveHeightM: hs,
    peakPeriodSec: tp,
    spectralModes: 3 * params.fftSize * params.fftSize,
    cascadeDomainsLabel: `${Math.round(cascades[0].lengthM)}m / ${cascades[1].lengthM.toFixed(0)}m / ${cascades[2].lengthM.toFixed(1)}m`,
    coxMunkSigmaIso: sigmaIso,
    rmsSlopeDeg: (Math.atan(sigmaIso) * 180) / Math.PI,
    fresnelAtView,
    brewsterDeg: (Math.atan(params.ior || SEAWATER_IOR) * 180) / Math.PI,
    capillaryCrossoverCm: capillaryCrossoverCm(0.5 + params.capillaryBoost * 0.8),
  };
}

/**
 * Pure reference Autosorting Stockham Mixed Radix-4 / Radix-2 1D IFFT matching
 * the exact GPU butterfly indexing & twiddle formulas in `ocean-fft-gpu.ts`.
 * Used by unit & PBT tests to guarantee mathematical exactness (<= 1e-5 vs naive IDFT).
 */
export function stockhamRadix4MixedIfft1D(
  reIn: Float64Array,
  imIn: Float64Array,
): { readonly re: Float64Array; readonly im: Float64Array } {
  const N = reIn.length;
  let srcRe = Float64Array.from(reIn);
  let srcIm = Float64Array.from(imIn);
  let dstRe = new Float64Array(N);
  let dstIm = new Float64Array(N);

  let span = 1;
  while (span * 4 <= N) {
    const span4 = span * 4;
    const qN = N >> 2;
    const hN = N >> 1;
    const tqN = qN * 3;

    for (let x = 0; x < N; x++) {
      const group = Math.floor(x / span4);
      const pos = x - group * span4;
      const q = Math.floor(pos / span);
      const j = pos - q * span;

      const i0 = group * span + j;
      const i1 = i0 + qN;
      const i2 = i0 + hN;
      const i3 = i0 + tqN;

      const theta = (2 * Math.PI * j) / span4;
      const c1 = Math.cos(theta);
      const s1 = Math.sin(theta);
      const c2 = Math.cos(2 * theta);
      const s2 = Math.sin(2 * theta);
      const c3 = Math.cos(3 * theta);
      const s3 = Math.sin(3 * theta);

      const t0r = srcRe[i0]!;
      const t0i = srcIm[i0]!;
      const t1r = c1 * srcRe[i1]! - s1 * srcIm[i1]!;
      const t1i = c1 * srcIm[i1]! + s1 * srcRe[i1]!;
      const t2r = c2 * srcRe[i2]! - s2 * srcIm[i2]!;
      const t2i = c2 * srcIm[i2]! + s2 * srcRe[i2]!;
      const t3r = c3 * srcRe[i3]! - s3 * srcIm[i3]!;
      const t3i = c3 * srcIm[i3]! + s3 * srcRe[i3]!;

      const a02r = t0r + t2r;
      const a02i = t0i + t2i;
      const s02r = t0r - t2r;
      const s02i = t0i - t2i;
      const a13r = t1r + t3r;
      const a13i = t1i + t3i;
      const s13r = t1r - t3r;
      const s13i = t1i - t3i;

      // +i * (u, v) = (-v, u)
      if (q === 0) {
        dstRe[x] = a02r + a13r;
        dstIm[x] = a02i + a13i;
      } else if (q === 1) {
        dstRe[x] = s02r - s13i;
        dstIm[x] = s02i + s13r;
      } else if (q === 2) {
        dstRe[x] = a02r - a13r;
        dstIm[x] = a02i - a13i;
      } else {
        dstRe[x] = s02r + s13i;
        dstIm[x] = s02i - s13r;
      }
    }

    const tr = srcRe;
    const ti = srcIm;
    srcRe = dstRe;
    srcIm = dstIm;
    dstRe = tr;
    dstIm = ti;
    span = span4;
  }

  // Final Radix-2 stage when N is an odd power of 2 (e.g., N = 128 = 4^3 * 2)
  if (span < N) {
    const span2 = span * 2;
    const hN = N >> 1;
    for (let x = 0; x < N; x++) {
      const group = Math.floor(x / span2);
      const pos = x - group * span2;
      const j = pos < span ? pos : pos - span;
      const i0 = group * span + j;
      const i1 = i0 + hN;
      const theta = (2 * Math.PI * j) / span2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const signDir = pos < span ? 1 : -1;
      const tr = c * srcRe[i1]! - s * srcIm[i1]!;
      const ti = c * srcIm[i1]! + s * srcRe[i1]!;
      dstRe[x] = srcRe[i0]! + signDir * tr;
      dstIm[x] = srcIm[i0]! + signDir * ti;
    }
    srcRe = dstRe;
    srcIm = dstIm;
  }

  return { re: srcRe, im: srcIm };
}
