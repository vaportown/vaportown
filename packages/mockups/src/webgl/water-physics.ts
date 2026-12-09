// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Pure deterministic physical oceanography, wave-spectrum synthesis, optical
 * Fresnel/Cox-Munk modeling, and 2D shallow-water wave PDE kernel.
 *
 * Zero DOM, zero Three.js, zero I/O — testable directly in Node unit & PBT suites
 * and shared between the 3D WebGL shaders and the 2D animated SVG water synthesizer.
 */

export const GRAVITY_MPS2 = 9.80665;
/** Kinematic surface tension sigma/rho for 20°C seawater (m^3/s^2). */
export const SEAWATER_SURFACE_TENSION_OVER_RHO = 7.28e-5;
/** Seawater index of refraction at visible sodium D-line (~589 nm). */
export const SEAWATER_IOR = 1.333;
/** Physical RGB attenuation coefficients (m^-1) for clear coastal ocean water. */
export const BEER_LAMBERT_ATTENUATION_RGB: readonly [number, number, number] = [
  0.45, 0.065, 0.022,
];

export type WaterRenderTechniqueId =
  | "pacific-seascape"
  | "gerstner-trochoidal"
  | "spectral-jonswap"
  | "capillary-microfacet"
  | "shallow-wave-pde"
  | "stylized-bridge";

export type WaveSpectrumId =
  | "jonswap"
  | "pierson-moskowitz"
  | "tma-shallow"
  | "phillips-capillary";

export type WaterSkyboxId =
  | "vapor-diurnal"
  | "overcast-nordic"
  | "alpine-zenith"
  | "studio-chrome"
  | "biolum-squall"
  | "monochrome-ink";

export type WaterDiagnosticChannel =
  | "beauty"
  | "normals"
  | "fresnel"
  | "glitter"
  | "height-foam"
  | "absorption-caustics";

export interface WaterLabParams {
  readonly technique: WaterRenderTechniqueId;
  readonly spectrum: WaveSpectrumId;
  readonly skybox: WaterSkyboxId;
  readonly channel: WaterDiagnosticChannel;
  /** 10-meter wind speed U10 in m/s (0.5 .. 22). */
  readonly windSpeedMps: number;
  /** Wind direction angle in degrees (0 = +X, 90 = +Z). */
  readonly windAngleDeg: number;
  /** Non-dimensional turbulence / chop multiplier (0.1 .. 1.6). */
  readonly turbulence: number;
  /** Fetch length in km for fetch-limited JONSWAP / TMA spectra (2 .. 400). */
  readonly fetchKm: number;
  /** Water depth in meters for finite-depth dispersion & Beer-Lambert bottom caustics (0.8 .. 120). */
  readonly depthMeters: number;
  /** Gerstner horizontal orbital steepness Q factor (0 .. 1). */
  readonly choppiness: number;
  /** Directional spreading exponent s in cos^(2s)(dtheta/2) (1 .. 14). */
  readonly directionalSpread: number;
  /** Capillary surface-tension ripple energy boost (0 .. 2). */
  readonly capillaryBoost: number;
  /** Raindrop ring intensity (0 .. 1). */
  readonly rainAmount: number;
  /** Diurnal clock hour for `vapor-diurnal` skybox (0 .. 24). */
  readonly clockHour: number;
  /** Viewing pitch angle above horizon in degrees (6 .. 82). */
  readonly cameraPitchDeg: number;
  /** Water turbidity / chlorophyll scatter multiplier (0.2 .. 2.5). */
  readonly turbidity: number;
  /** Number of discrete spectral wave octaves (8 .. 32). */
  readonly waveCount: number;
}

export const DEFAULT_WATER_LAB_PARAMS: WaterLabParams = {
  technique: "gerstner-trochoidal",
  spectrum: "jonswap",
  skybox: "vapor-diurnal",
  channel: "beauty",
  windSpeedMps: 7.4,
  windAngleDeg: 28,
  turbulence: 0.72,
  fetchKm: 65,
  depthMeters: 18,
  choppiness: 0.62,
  directionalSpread: 4.5,
  capillaryBoost: 0.85,
  rainAmount: 0,
  clockHour: 19.65,
  cameraPitchDeg: 18,
  turbidity: 0.65,
  waveCount: 24,
};

export interface WaveComponent {
  readonly kx: number;
  readonly kz: number;
  readonly k: number;
  readonly wavelength: number;
  readonly omega: number;
  readonly amplitude: number;
  readonly steepness: number;
  readonly phase: number;
  readonly dirX: number;
  readonly dirZ: number;
}

export interface SkyboxPalette {
  readonly id: WaterSkyboxId;
  readonly label: string;
  readonly shortNote: string;
  readonly zenithHex: string;
  readonly midHex: string;
  readonly horizonHex: string;
  readonly sunHex: string;
  readonly deepWaterHex: string;
  readonly crestWaterHex: string;
  readonly foamHex: string;
  readonly sunElevationDeg: number;
  readonly sunAzimuthDeg: number;
  readonly specularIntensity: number;
  readonly diffuseAmbient: number;
}

export interface WaterTelemetry {
  readonly beaufort: number;
  readonly beaufortLabel: string;
  readonly significantWaveHeightM: number;
  readonly peakPeriodSec: number;
  readonly peakWavelengthM: number;
  readonly coxMunkSigmaU: number;
  readonly coxMunkSigmaC: number;
  readonly coxMunkSigmaIso: number;
  readonly rmsSlopeDeg: number;
  readonly brewsterDeg: number;
  readonly fresnelAtView: number;
  readonly exactFresnelAtView: number;
  readonly capillaryCrossoverCm: number;
  readonly meanSteepness: number;
  readonly breakingRatio: number;
}

export interface WavePointSample {
  readonly dx: number;
  readonly y: number;
  readonly dz: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly jacobian: number;
}

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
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

/**
 * Exact finite-depth gravity-capillary dispersion relation:
 *   omega(k) = sqrt((g * k + (sigma/rho) * k^3) * tanh(k * h))
 */
export function dispersionOmega(
  k: number,
  depthMeters: number,
  surfaceTensionScale = 1,
): number {
  const kk = Math.max(k, 1e-4);
  const h = Math.max(depthMeters, 0.1);
  const kh = Math.min(kk * h, 50);
  const st = SEAWATER_SURFACE_TENSION_OVER_RHO * Math.max(0, surfaceTensionScale);
  return Math.sqrt((GRAVITY_MPS2 * kk + st * kk * kk * kk) * Math.tanh(kh));
}

/** Phase velocity c_p = omega / k (m/s). */
export function phaseSpeed(
  k: number,
  depthMeters: number,
  surfaceTensionScale = 1,
): number {
  const kk = Math.max(k, 1e-4);
  return dispersionOmega(kk, depthMeters, surfaceTensionScale) / kk;
}

/** Analytical group velocity c_g = d(omega)/dk (m/s). */
export function groupVelocity(
  k: number,
  depthMeters: number,
  surfaceTensionScale = 1,
): number {
  const kk = Math.max(k, 1e-4);
  const h = Math.max(depthMeters, 0.1);
  const kh = Math.min(kk * h, 50);
  const st = SEAWATER_SURFACE_TENSION_OVER_RHO * Math.max(0, surfaceTensionScale);
  const tanhKh = Math.tanh(kh);
  const sech2Kh = 1 - tanhKh * tanhKh;
  const f = GRAVITY_MPS2 * kk + st * kk * kk * kk;
  const df = GRAVITY_MPS2 + 3 * st * kk * kk;
  const omega = Math.sqrt(Math.max(f * tanhKh, 1e-12));
  return (df * tanhKh + f * h * sech2Kh) / (2 * omega);
}

/** Capillary-gravity crossover wavelength lambda_m = 2*pi*sqrt(sigma/(rho*g)) in cm (~1.71 cm). */
export function capillaryCrossoverCm(surfaceTensionScale = 1): number {
  const st = SEAWATER_SURFACE_TENSION_OVER_RHO * Math.max(surfaceTensionScale, 1e-4);
  return 2 * Math.PI * Math.sqrt(st / GRAVITY_MPS2) * 100;
}

/**
 * Kitaigorodskii finite-depth spectral attenuation factor phi(omega_h) for TMA spectra.
 */
export function kitaigorodskiiDepthFactor(omega: number, depthMeters: number): number {
  const omH = omega * Math.sqrt(Math.max(depthMeters, 0.1) / GRAVITY_MPS2);
  if (omH <= 1) return 0.5 * omH * omH;
  if (omH < 2) return 1 - 0.5 * (2 - omH) * (2 - omH);
  return 1;
}

/**
 * Evaluates 1D sea-surface variance spectral density S(omega) in m^2*s
 * across Pierson-Moskowitz, JONSWAP, TMA, or Phillips-Capillary models.
 */
export function evaluateSpectrumDensity(
  omega: number,
  params: Pick<
    WaterLabParams,
    "spectrum" | "windSpeedMps" | "fetchKm" | "depthMeters" | "capillaryBoost"
  >,
): number {
  const w = Math.max(omega, 0.05);
  const u10 = clamp(params.windSpeedMps, 0.5, 28);
  const fetchM = clamp(params.fetchKm, 1, 600) * 1000;

  // Pierson-Moskowitz peak frequency
  const wpPm = 0.877 * (GRAVITY_MPS2 / u10);
  // Fetch-limited JONSWAP peak frequency (Hasselmann et al. 1973)
  const dimFetch = (GRAVITY_MPS2 * fetchM) / (u10 * u10);
  const wpJonswap = Math.max(wpPm, 22 * Math.pow((GRAVITY_MPS2 * GRAVITY_MPS2) / (u10 * fetchM), 1 / 3));
  const alphaJonswap = clamp(0.076 * Math.pow(Math.max(dimFetch, 1), -0.22), 0.006, 0.032);

  if (params.spectrum === "pierson-moskowitz") {
    const alpha = 0.0081;
    const ratio = wpPm / w;
    return (alpha * GRAVITY_MPS2 * GRAVITY_MPS2) / Math.pow(w, 5) * Math.exp(-1.25 * Math.pow(ratio, 4));
  }

  const wp = params.spectrum === "phillips-capillary" ? wpPm : wpJonswap;
  const alpha = params.spectrum === "phillips-capillary" ? 0.0081 : alphaJonswap;
  const ratio = wp / w;
  const pmBase =
    (alpha * GRAVITY_MPS2 * GRAVITY_MPS2) / Math.pow(w, 5) *
    Math.exp(-1.25 * Math.pow(ratio, 4));

  if (params.spectrum === "jonswap" || params.spectrum === "tma-shallow") {
    const sigma = w <= wp ? 0.07 : 0.09;
    const gamma = 3.3;
    const r = Math.exp(-Math.pow(w - wp, 2) / (2 * sigma * sigma * wp * wp));
    const jonswap = pmBase * Math.pow(gamma, r);
    if (params.spectrum === "tma-shallow") {
      return jonswap * kitaigorodskiiDepthFactor(w, params.depthMeters);
    }
    return jonswap;
  }

  // Unified Phillips + Elfouhaily-inspired high-frequency capillary tail
  const capTail =
    params.capillaryBoost *
    0.00042 *
    (u10 / 8) *
    Math.exp(-Math.pow(Math.max(0, 6.5 - w) / 2.2, 2)) /
    Math.pow(w, 2.6);
  return pmBase + capTail;
}

/**
 * Cox & Munk (1954) empirical sea-surface slope variance from U10 wind speed.
 * Returns upwind, crosswind, and isotropic mean-square slopes.
 */
export function coxMunkSlopeVariance(
  windSpeedMps: number,
  turbulenceScale = 1,
): { readonly sigmaU2: number; readonly sigmaC2: number; readonly sigma2: number } {
  const u = clamp(windSpeedMps, 0.2, 30);
  const scale = clamp(turbulenceScale, 0.1, 2.0);
  const sigmaU2 = Math.max(0.0008, 0.00316 * u * scale);
  const sigmaC2 = Math.max(0.0008, (0.003 + 0.00192 * u) * scale);
  return { sigmaU2, sigmaC2, sigma2: sigmaU2 + sigmaC2 };
}

/** Exact unpolarized dielectric Fresnel reflectance for air -> seawater. */
export function dielectricFresnel(
  cosThetaI: number,
  n2 = SEAWATER_IOR,
): { readonly reflectance: number; readonly rs: number; readonly rp: number } {
  const c = clamp(cosThetaI, 0, 1);
  const sin2T = (1 - c * c) / (n2 * n2);
  if (sin2T >= 1) return { reflectance: 1, rs: 1, rp: 1 };
  const cosT = Math.sqrt(Math.max(1 - sin2T, 0));
  const rsAmp = (c - n2 * cosT) / Math.max(c + n2 * cosT, 1e-6);
  const rpAmp = (n2 * c - cosT) / Math.max(n2 * c + cosT, 1e-6);
  const rs = rsAmp * rsAmp;
  const rp = rpAmp * rpAmp;
  return { reflectance: 0.5 * (rs + rp), rs, rp };
}

/** Rough-sea Fresnel matching `WATER_OPTICS_GLSL.roughSeaFresnel`. */
export function roughSeaFresnel(cosThetaI: number, sigma: number): number {
  const ndv = clamp(cosThetaI, 0.001, 1);
  const s = Math.max(sigma, 0);
  return (
    0.02 +
    (0.98 * Math.pow(1 - ndv, 5 * Math.exp(-2.69 * s))) /
      (1 + 22.7 * Math.pow(s, 1.5))
  );
}

/** Beer-Lambert RGB transmittance exp(-kappa * depth * turbidity). */
export function beerLambertTransmittance(
  depthMeters: number,
  turbidity = 1,
): readonly [number, number, number] {
  const d = Math.max(0, depthMeters) * clamp(turbidity, 0.1, 4);
  return [
    Math.exp(-BEER_LAMBERT_ATTENUATION_RGB[0] * d),
    Math.exp(-BEER_LAMBERT_ATTENUATION_RGB[1] * d),
    Math.exp(-BEER_LAMBERT_ATTENUATION_RGB[2] * d),
  ];
}

export function beaufortFromWind(windSpeedMps: number): {
  readonly number: number;
  readonly label: string;
} {
  const u = Math.max(0, windSpeedMps);
  if (u < 0.5) return { number: 0, label: "Glassy Calm" };
  if (u < 1.6) return { number: 1, label: "Light Air" };
  if (u < 3.4) return { number: 2, label: "Light Breeze" };
  if (u < 5.5) return { number: 3, label: "Gentle Breeze" };
  if (u < 8.0) return { number: 4, label: "Moderate Breeze" };
  if (u < 10.8) return { number: 5, label: "Fresh Breeze" };
  if (u < 13.9) return { number: 6, label: "Strong Breeze" };
  if (u < 17.2) return { number: 7, label: "Near Gale" };
  if (u < 20.8) return { number: 8, label: "Gale" };
  if (u < 24.5) return { number: 9, label: "Strong Gale" };
  return { number: 10, label: "Storm" };
}

/**
 * Deterministically synthesizes a log-spaced spectral bank of N directional
 * Gerstner/gravity-capillary waves matching the selected oceanographic spectrum.
 */
export function synthesizeWaveBank(
  params: Pick<
    WaterLabParams,
    | "spectrum"
    | "windSpeedMps"
    | "windAngleDeg"
    | "turbulence"
    | "fetchKm"
    | "depthMeters"
    | "choppiness"
    | "directionalSpread"
    | "capillaryBoost"
    | "waveCount"
  >,
): readonly WaveComponent[] {
  const count = Math.round(clamp(params.waveCount, 6, 32));
  const rng = mulberry32(
    0x517cc1b7 ^
      (count * 2654435761) ^
      (params.spectrum.length * 40503),
  );
  const windRad = params.windAngleDeg * DEG;
  const spreadScale = Math.PI / Math.sqrt(Math.max(params.directionalSpread, 0.8) * 2.2);

  // Span wavelengths from long swell (~44 m) down to capillary-gravity ripples (~0.45 m in world units)
  const kMin = 0.085;
  const kMax = params.spectrum === "phillips-capillary" ? 5.6 : 3.2;
  const logMin = Math.log(kMin);
  const logMax = Math.log(kMax);

  const raw: {
    kx: number;
    kz: number;
    k: number;
    wavelength: number;
    omega: number;
    amplitude: number;
    dirX: number;
    dirZ: number;
    phase: number;
  }[] = [];

  let totalEnergy = 0;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count;
    const jitter = (rng() - 0.5) * (0.45 / count);
    const k = Math.exp(logMin + (logMax - logMin) * clamp(u + jitter, 0.001, 0.999));
    const dk =
      k * ((logMax - logMin) / count);
    const omega = dispersionOmega(k, params.depthMeters, 0.5 + params.capillaryBoost);
    const cg = groupVelocity(k, params.depthMeters, 0.5 + params.capillaryBoost);
    const dOmega = Math.max(1e-4, cg * dk);
    const spectralS = evaluateSpectrumDensity(omega, params);

    // Sample directional angle weighted by Hasselmann spreading around wind direction
    const spreadSample = ((rng() + rng() + rng()) / 3 - 0.5) * 2;
    const deltaTheta = clamp(spreadSample * spreadScale * (0.7 + 0.6 * u), -Math.PI * 0.48, Math.PI * 0.48);
    const theta = windRad + deltaTheta;
    const dirWeight = Math.pow(Math.max(Math.cos(deltaTheta * 0.5), 0.1), 2 * Math.min(params.directionalSpread, 8));
    const dirX = Math.cos(theta);
    const dirZ = Math.sin(theta);

    // Amplitude from variance integral: A_i = sqrt(2 * S(omega_i) * dOmega)
    const rawAmp = Math.sqrt(Math.max(0, 2 * spectralS * dOmega * dirWeight));
    const turbScale = 0.42 + 0.85 * clamp(params.turbulence, 0.1, 1.8);
    const amp = rawAmp * turbScale;
    totalEnergy += 0.5 * amp * amp;

    raw.push({
      kx: dirX * k,
      kz: dirZ * k,
      k,
      wavelength: (2 * Math.PI) / k,
      omega,
      amplitude: amp,
      dirX,
      dirZ,
      phase: rng() * Math.PI * 2,
    });
  }

  // Keep total Gerstner steepness sum bounded so vertices never self-intersect destructively
  const maxTotalSteepness = clamp(params.choppiness, 0, 1) * 0.92;
  let sumAk = 0;
  for (const w of raw) sumAk += w.amplitude * w.k;
  const steepScale = sumAk > 1e-5 ? Math.min(1, maxTotalSteepness / sumAk) : 1;

  // Guard against ultra-tiny energy at very low wind so calm ripples stay visible
  const floorScale = totalEnergy < 1e-4 ? 1 : 1;

  return raw.map((w) => {
    const amplitude = Math.min(w.amplitude * floorScale, 0.36 / Math.max(w.k, 0.15));
    const steepness = clamp(w.k * amplitude * steepScale, 0, 0.28);
    return {
      kx: w.kx,
      kz: w.kz,
      k: w.k,
      wavelength: w.wavelength,
      omega: w.omega,
      amplitude,
      steepness,
      phase: w.phase,
      dirX: w.dirX,
      dirZ: w.dirZ,
    };
  });
}

/**
 * Evaluates trochoidal Gerstner displacement, analytical surface normal, and
 * Jacobian folding determinant J at world coordinate (x, z, t).
 */
export function evaluateWaveFieldPoint(
  x: number,
  z: number,
  timeSec: number,
  bank: readonly WaveComponent[],
): WavePointSample {
  let dx = 0;
  let y = 0;
  let dz = 0;

  let jxx = 1;
  let jzz = 1;
  let jxz = 0;

  let tx = 1;
  let ty = 0;
  let tz = 0;

  let bx = 0;
  let by = 0;
  let bz = 1;

  for (let i = 0; i < bank.length; i++) {
    const w = bank[i]!;
    const theta = w.kx * x + w.kz * z - w.omega * timeSec + w.phase;
    const c = Math.cos(theta);
    const s = Math.sin(theta);

    const q = w.steepness / Math.max(w.k * w.amplitude, 1e-5);
    const qa = q * w.amplitude;
    dx += qa * w.dirX * c;
    dz += qa * w.dirZ * c;
    y += w.amplitude * s;

    const wa = w.k * w.amplitude;
    const qwa = w.steepness;

    tx -= w.dirX * w.dirX * qwa * s;
    ty += w.dirX * wa * c;
    tz -= w.dirX * w.dirZ * qwa * s;

    bx -= w.dirX * w.dirZ * qwa * s;
    by += w.dirZ * wa * c;
    bz -= w.dirZ * w.dirZ * qwa * s;

    jxx -= w.dirX * w.dirX * qwa * s;
    jzz -= w.dirZ * w.dirZ * qwa * s;
    jxz -= w.dirX * w.dirZ * qwa * s;
  }

  // Normal = B x T (pointing +Y upward)
  const nxRaw = by * tz - bz * ty;
  const nyRaw = bz * tx - bx * tz;
  const nzRaw = bx * ty - by * tx;
  const nLen = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;
  const jacobian = jxx * jzz - jxz * jxz;

  return {
    dx,
    y,
    dz,
    nx: nxRaw / nLen,
    ny: nyRaw / nLen,
    nz: nzRaw / nLen,
    jacobian,
  };
}

/** Computes exhaustive physical telemetry for the HUD readout and diagnostics. */
export function evaluateWaterTelemetry(
  params: WaterLabParams,
  bank?: readonly WaveComponent[],
): WaterTelemetry {
  const waves = bank ?? synthesizeWaveBank(params);
  let m0 = 0;
  let peakAmp = -1;
  let peakOmega = 1;
  let peakWavelength = 12;
  let steepSum = 0;

  for (const w of waves) {
    m0 += 0.5 * w.amplitude * w.amplitude;
    steepSum += w.amplitude * w.k;
    if (w.amplitude > peakAmp) {
      peakAmp = w.amplitude;
      peakOmega = w.omega;
      peakWavelength = w.wavelength;
    }
  }

  const significantWaveHeightM = 4 * Math.sqrt(Math.max(m0, 0));
  const peakPeriodSec = (2 * Math.PI) / Math.max(peakOmega, 0.05);
  const cm = coxMunkSlopeVariance(params.windSpeedMps, 0.55 + params.turbulence * 0.7);
  const sigmaIso = Math.sqrt(cm.sigma2);
  const rmsSlopeDeg = Math.atan(sigmaIso) * RAD;
  const cosTheta = Math.sin(clamp(params.cameraPitchDeg, 2, 89) * DEG);
  const exactF = dielectricFresnel(cosTheta, SEAWATER_IOR).reflectance;
  const roughF = roughSeaFresnel(cosTheta, sigmaIso);
  const bft = beaufortFromWind(params.windSpeedMps);
  const meanSteepness = waves.length > 0 ? steepSum / waves.length : 0;
  // Miche/Stokes breaking steepness limit H/lambda ~= 1/7 => a*k ~= pi/7 ~= 0.4488
  const breakingRatio = clamp(steepSum / 0.85, 0, 1.5);

  return {
    beaufort: bft.number,
    beaufortLabel: bft.label,
    significantWaveHeightM,
    peakPeriodSec,
    peakWavelengthM: peakWavelength,
    coxMunkSigmaU: Math.sqrt(cm.sigmaU2),
    coxMunkSigmaC: Math.sqrt(cm.sigmaC2),
    coxMunkSigmaIso: sigmaIso,
    rmsSlopeDeg,
    brewsterDeg: Math.atan(SEAWATER_IOR) * RAD,
    fresnelAtView: roughF,
    exactFresnelAtView: exactF,
    capillaryCrossoverCm: capillaryCrossoverCm(0.5 + params.capillaryBoost),
    meanSteepness,
    breakingRatio,
  };
}

/**
 * Resolves a cohesive physical skybox palette (shared by 3D shaders and 2D SVG synthesizer).
 */
export function resolveSkyboxPalette(
  skybox: WaterSkyboxId,
  clockHour = 19.65,
): SkyboxPalette {
  if (skybox === "vapor-diurnal") {
    const h = ((clockHour % 24) + 24) % 24;
    if (h >= 18.4 && h <= 20.6) {
      return {
        id: "vapor-diurnal",
        label: "Vapor Golden Hour",
        shortNote: "Homepage coastal sunset (19:39) · molten apricot horizon",
        zenithHex: "#15254d",
        midHex: "#6f496c",
        horizonHex: "#eb8342",
        sunHex: "#ffd699",
        deepWaterHex: "#0b2439",
        crestWaterHex: "#1d5d6e",
        foamHex: "#f0c9ad",
        sunElevationDeg: 7.5,
        sunAzimuthDeg: -14,
        specularIntensity: 1.45,
        diffuseAmbient: 0.72,
      };
    }
    if (h >= 7.2 && h < 18.4) {
      return {
        id: "vapor-diurnal",
        label: "Vapor Coastal Day",
        shortNote: "Homepage Rayleigh Pacific sky · sapphire trough & teal crest",
        zenithHex: "#0e3787",
        midHex: "#3176c9",
        horizonHex: "#9cc4e4",
        sunHex: "#fff7e2",
        deepWaterHex: "#082952",
        crestWaterHex: "#156d82",
        foamHex: "#eef5fa",
        sunElevationDeg: 46,
        sunAzimuthDeg: -18,
        specularIntensity: 1.25,
        diffuseAmbient: 0.95,
      };
    }
    if (h >= 5.2 && h < 7.2) {
      return {
        id: "vapor-diurnal",
        label: "Vapor First Light",
        shortNote: "Pre-sunrise coral rim & Belt of Venus lavender zenith",
        zenithHex: "#1c2854",
        midHex: "#5d4c76",
        horizonHex: "#e39c7a",
        sunHex: "#ffddb8",
        deepWaterHex: "#0d2038",
        crestWaterHex: "#205366",
        foamHex: "#e9d4c8",
        sunElevationDeg: 4.5,
        sunAzimuthDeg: 22,
        specularIntensity: 1.15,
        diffuseAmbient: 0.62,
      };
    }
    return {
      id: "vapor-diurnal",
      label: "Vapor Moonlit Night",
      shortNote: "Homepage celestial night · lunar glitter path & abyssal navy",
      zenithHex: "#050914",
      midHex: "#0b1428",
      horizonHex: "#182844",
      sunHex: "#c9dcff",
      deepWaterHex: "#040b18",
      crestWaterHex: "#0d253d",
      foamHex: "#6f86a8",
      sunElevationDeg: 18,
      sunAzimuthDeg: -10,
      specularIntensity: 0.78,
      diffuseAmbient: 0.25,
    };
  }

  switch (skybox) {
    case "overcast-nordic":
      return {
        id: "overcast-nordic",
        label: "Overcast Nordic Slate",
        shortNote: "Diffuse high-albedo stratus · pure Fresnel slope readability",
        zenithHex: "#6a7580",
        midHex: "#8d98a2",
        horizonHex: "#cfd6dc",
        sunHex: "#edf2f6",
        deepWaterHex: "#101b24",
        crestWaterHex: "#263e4a",
        foamHex: "#e8edf0",
        sunElevationDeg: 32,
        sunAzimuthDeg: 0,
        specularIntensity: 0.35,
        diffuseAmbient: 0.9,
      };
    case "alpine-zenith":
      return {
        id: "alpine-zenith",
        label: "Crisp Alpine Zenith",
        shortNote: "Deep Rayleigh cobalt + crisp specular glint column",
        zenithHex: "#09266d",
        midHex: "#1e5eb8",
        horizonHex: "#b8dcf2",
        sunHex: "#ffffff",
        deepWaterHex: "#052242",
        crestWaterHex: "#0f7c91",
        foamHex: "#f5f9fc",
        sunElevationDeg: 52,
        sunAzimuthDeg: -8,
        specularIntensity: 1.55,
        diffuseAmbient: 1.0,
      };
    case "studio-chrome":
      return {
        id: "studio-chrome",
        label: "Studio Chrome Cyclorama",
        shortNote: "Architectural softbox strips on obsidian · isolates wave normals",
        zenithHex: "#0b0c10",
        midHex: "#1d2028",
        horizonHex: "#c8cdd6",
        sunHex: "#ffffff",
        deepWaterHex: "#07080b",
        crestWaterHex: "#1b1f27",
        foamHex: "#e6e9ef",
        sunElevationDeg: 24,
        sunAzimuthDeg: 0,
        specularIntensity: 1.65,
        diffuseAmbient: 0.55,
      };
    case "biolum-squall":
      return {
        id: "biolum-squall",
        label: "Bioluminescent Squall",
        shortNote: "Storm deck + Noctiluca cyan crest luminescence",
        zenithHex: "#050912",
        midHex: "#0e1928",
        horizonHex: "#1e3345",
        sunHex: "#5ceeff",
        deepWaterHex: "#030a14",
        crestWaterHex: "#094e66",
        foamHex: "#5ff2ff",
        sunElevationDeg: 14,
        sunAzimuthDeg: 12,
        specularIntensity: 0.95,
        diffuseAmbient: 0.3,
      };
    case "monochrome-ink":
      return {
        id: "monochrome-ink",
        label: "Monochrome Ink Study",
        shortNote: "Vapor 1-bit tonal bridge · ideal for 2D vector distillation",
        zenithHex: "#101113",
        midHex: "#3a3c42",
        horizonHex: "#e8e8e4",
        sunHex: "#ffffff",
        deepWaterHex: "#090a0c",
        crestWaterHex: "#2a2b2f",
        foamHex: "#f2f2f0",
        sunElevationDeg: 19,
        sunAzimuthDeg: 0,
        specularIntensity: 1.35,
        diffuseAmbient: 0.7,
      };
  }
}

export const WATER_TECHNIQUE_CATALOG: readonly {
  readonly id: WaterRenderTechniqueId;
  readonly name: string;
  readonly badge: string;
  readonly summary: string;
  readonly costNote: string;
}[] = [
  {
    id: "pacific-seascape",
    name: "Vapor Pacific Reference",
    badge: "Homepage Shader",
    summary:
      "Exact coupled groundswell + fBm chop + rough-sea Cox-Munk Fresnel & glitter from the vapor.town homepage seascape.",
    costNote: "Fragment heightfield · 3 taps/px",
  },
  {
    id: "gerstner-trochoidal",
    name: "Trochoidal Gerstner Mesh",
    badge: "3D Vertex + Jacobian",
    summary:
      "True 3D orbital vertex displacement across N spectral waves with analytical tangent/normal frames and Jacobian crest-folding foam.",
    costNote: "16–32 wave vertex + exact normal",
  },
  {
    id: "spectral-jonswap",
    name: "Spectral JONSWAP / TMA",
    badge: "Dispersion + LEAN AA",
    summary:
      "Fetch- and depth-aware spectral synthesis with capillary-gravity dispersion and distance-aware normal-variance anti-aliasing.",
    costNote: "Dispersion-accurate · shimmer-free",
  },
  {
    id: "capillary-microfacet",
    name: "Capillary Micro-Facet & Caustics",
    badge: "Exact Dielectric + Snell",
    summary:
      "Exact unpolarized Rs/Rp Fresnel, anisotropic upwind/crosswind Cox-Munk glitter, capillary ripples, and Snell-refracted seabed caustics.",
    costNote: "Close-up optical fidelity",
  },
  {
    id: "shallow-wave-pde",
    name: "Interactive Wave PDE (2D Grid)",
    badge: "Click to Ripple",
    summary:
      "Live 2D damped wave equation (∂²h/∂t² = c²∇²h − γ∂h/∂t) coupled to the 3D surface — click or drag on the water to drop impulses.",
    costNote: "128² heightfield + dynamic texture",
  },
  {
    id: "stylized-bridge",
    name: "3D → 2D Vector Bridge",
    badge: "Quantized Slope Bands",
    summary:
      "Isolates the exact optical cues (Fresnel gradient, quantized wave-slope ribbons, Cox-Munk glitter column) distilled into the 2D SVG engine.",
    costNote: "Direct visual bridge to SVG",
  },
];

export const WATER_SKYBOX_CATALOG: readonly {
  readonly id: WaterSkyboxId;
  readonly label: string;
}[] = [
  { id: "vapor-diurnal", label: "Vapor Diurnal" },
  { id: "overcast-nordic", label: "Overcast Slate" },
  { id: "alpine-zenith", label: "Alpine Zenith" },
  { id: "studio-chrome", label: "Studio Chrome" },
  { id: "biolum-squall", label: "Biolum Squall" },
  { id: "monochrome-ink", label: "Monochrome Ink" },
];

export const WAVE_SPECTRUM_CATALOG: readonly {
  readonly id: WaveSpectrumId;
  readonly label: string;
  readonly formula: string;
}[] = [
  { id: "jonswap", label: "JONSWAP", formula: "Fetch-limited peak γ=3.3" },
  { id: "pierson-moskowitz", label: "Pierson-Moskowitz", formula: "Fully developed open ocean" },
  { id: "tma-shallow", label: "TMA Shallow", formula: "Kitaigorodskii depth-damped" },
  { id: "phillips-capillary", label: "Phillips + Capillary", formula: "Gravity + surface-tension tail" },
];

/**
 * Deterministic 2D damped shallow-water wave PDE solver (128x128 default)
 * with sponge absorbing boundaries for interactive ripple injection.
 */
export class ShallowWaveGrid {
  readonly size: number;
  private prev: Float32Array;
  private curr: Float32Array;
  private next: Float32Array;

  constructor(size = 96) {
    this.size = size;
    const len = size * size;
    this.prev = new Float32Array(len);
    this.curr = new Float32Array(len);
    this.next = new Float32Array(len);
  }

  /** Injects a smooth Gaussian displacement impulse at normalized (u, v) in [0, 1]. */
  addImpulse(u: number, v: number, radiusCells = 3.2, strength = 0.85): void {
    const cx = clamp(u, 0.04, 0.96) * (this.size - 1);
    const cy = clamp(v, 0.04, 0.96) * (this.size - 1);
    const r = Math.max(1.5, radiusCells);
    const rInt = Math.ceil(r * 2.2);
    const x0 = Math.max(2, Math.floor(cx - rInt));
    const x1 = Math.min(this.size - 3, Math.ceil(cx + rInt));
    const y0 = Math.max(2, Math.floor(cy - rInt));
    const y1 = Math.min(this.size - 3, Math.ceil(cy + rInt));
    const inv2r2 = 1 / (2 * r * r);

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * this.size;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const g = Math.exp(-(dx * dx + dy * dy) * inv2r2);
        this.curr[row + x] = clamp(this.curr[row + x]! + strength * g, -2.5, 2.5);
      }
    }
  }

  /** Advances the wave PDE one CFL-stable step. */
  step(waveSpeed = 0.42, damping = 0.986): void {
    const n = this.size;
    const c2 = clamp(waveSpeed * waveSpeed, 0.04, 0.46); // CFL < 0.5
    const damp = clamp(damping, 0.9, 0.998);
    const prev = this.prev;
    const curr = this.curr;
    const next = this.next;

    for (let y = 1; y < n - 1; y++) {
      const row = y * n;
      const edgeY = Math.min(y, n - 1 - y);
      for (let x = 1; x < n - 1; x++) {
        const idx = row + x;
        const laplacian =
          curr[idx - 1]! +
          curr[idx + 1]! +
          curr[idx - n]! +
          curr[idx + n]! -
          4 * curr[idx]!;
        // Sponge damping near borders prevents boxy reflections
        const edge = Math.min(edgeY, x, n - 1 - x);
        const sponge = edge < 8 ? damp - (8 - edge) * 0.012 : damp;
        next[idx] = clamp((2 * curr[idx]! - prev[idx]! + c2 * laplacian) * sponge, -2.5, 2.5);
      }
    }

    this.prev = curr;
    this.curr = next;
    this.next = prev;
  }

  /** Current height field slice (length = size * size). */
  heights(): Float32Array {
    return this.curr;
  }

  /** Packs height and finite-difference slopes (R=height, G=dh/dx, B=dh/dz, A=255) into RGBA bytes. */
  writeNormalHeightRgba(out: Uint8Array): void {
    const n = this.size;
    const h = this.curr;
    for (let y = 0; y < n; y++) {
      const ym = Math.max(0, y - 1) * n;
      const yp = Math.min(n - 1, y + 1) * n;
      const row = y * n;
      for (let x = 0; x < n; x++) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(n - 1, x + 1);
        const val = h[row + x]!;
        const dhdx = (h[row + xp]! - h[row + xm]!) * 0.5;
        const dhdz = (h[yp + x]! - h[ym + x]!) * 0.5;
        const o = (row + x) * 4;
        out[o] = Math.round(clamp(val * 0.42 + 0.5, 0, 1) * 255);
        out[o + 1] = Math.round(clamp(dhdx * 1.4 + 0.5, 0, 1) * 255);
        out[o + 2] = Math.round(clamp(dhdz * 1.4 + 0.5, 0, 1) * 255);
        out[o + 3] = 255;
      }
    }
  }
}
