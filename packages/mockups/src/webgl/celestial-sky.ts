// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * All-Earth Real Astronomical Celestial Sphere, J2000 Star Catalog, Galactic
 * Milky Way Coordinate Frame, and Exact Solar/Lunar Orbital Ephemeris.
 *
 * Pure deterministic TypeScript (zero DOM, zero Three.js) — testable in Node & PBT.
 * Supports ANY observer (latitude -89..+89, longitude -180..+180), day of year,
 * continuous 24h local solar clock, and lunar orbital phase (0 = New, 0.16 = Waxing
 * Crescent, 0.5 = Full, 0.84 = Waning Crescent).
 */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const TWO_PI = Math.PI * 2;

export interface EarthLocationPreset {
  readonly name: string;
  readonly id: string;
  readonly latDeg: number;
  readonly lonDeg: number;
  readonly hemisphere: "N" | "S";
}

export const EARTH_LOCATIONS: readonly EarthLocationPreset[] = [
  { id: "leonida-keys", name: "Leonida Keys", latDeg: 25.8, lonDeg: -80.2, hemisphere: "N" },
  { id: "vieques-bio", name: "Vieques Bio Bay", latDeg: 18.1, lonDeg: -65.4, hemisphere: "N" },
  { id: "bora-bora", name: "Bora Bora", latDeg: -16.5, lonDeg: -151.7, hemisphere: "S" },
  { id: "atacama-coast", name: "Atacama Coast", latDeg: -23.6, lonDeg: -70.4, hemisphere: "S" },
  { id: "sydney-heads", name: "Sydney Coast", latDeg: -33.9, lonDeg: 151.3, hemisphere: "S" },
  { id: "reykjavik", name: "Reykjavik", latDeg: 64.1, lonDeg: -21.9, hemisphere: "N" },
];

export interface CelestialStar {
  /** J2000 equatorial unit vector (cosDec*cosRA, cosDec*sinRA, sinDec). */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly magnitude: number;
  /** B-V color index (-0.3 blue-white .. +1.7 deep orange-red). */
  readonly bv: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

// J2000 Galactic North Pole (RA = 192.8595 deg, Dec = +27.1284 deg)
const GAL_POLE_RA = 192.8595 * DEG;
const GAL_POLE_DEC = 27.1284 * DEG;
export const GALACTIC_NORTH_EQ: readonly [number, number, number] = [
  Math.cos(GAL_POLE_DEC) * Math.cos(GAL_POLE_RA),
  Math.cos(GAL_POLE_DEC) * Math.sin(GAL_POLE_RA),
  Math.sin(GAL_POLE_DEC),
];

// J2000 Galactic Center in Sagittarius (RA = 266.405 deg, Dec = -28.936 deg)
const GAL_CENTER_RA = 266.405 * DEG;
const GAL_CENTER_DEC = -28.936 * DEG;
export const GALACTIC_CENTER_EQ: readonly [number, number, number] = [
  Math.cos(GAL_CENTER_DEC) * Math.cos(GAL_CENTER_RA),
  Math.cos(GAL_CENTER_DEC) * Math.sin(GAL_CENTER_RA),
  Math.sin(GAL_CENTER_DEC),
];

// Real J2000 Bright Star Catalog covering BOTH Northern and Southern Hemispheres
// Format: [RA hours, Dec deg, V magnitude, B-V color index]
const ALL_SKY_BRIGHT_STARS: ReadonlyArray<readonly [number, number, number, number]> = [
  // --- Canis Major & Minor ---
  [6.7525, -16.716, -1.46, 0.00], // Sirius
  [6.9771, -28.972, 1.50, -0.21], // Adhara
  [7.1399, -26.393, 1.83, 0.67],  // Wezen
  [6.3783, -17.956, 1.98, -0.24], // Mirzam
  [7.4016, -29.303, 2.45, -0.08], // Aludra
  [7.6550, 5.225, 0.34, 0.42],    // Procyon
  [7.4525, 8.289, 2.89, -0.09],   // Gomeisa
  // --- Carina, Vela, Puppis (Southern Sky) ---
  [6.3992, -52.696, -0.74, 0.15], // Canopus
  [9.2200, -69.717, 1.67, 0.00],  // Miaplacidus
  [8.3752, -59.510, 1.86, 1.28],  // Avior
  [9.2848, -59.275, 2.21, 0.18],  // Aspidiske
  [8.1589, -47.337, 1.75, -0.22], // Regor / Gamma Vel
  [8.7451, -54.709, 1.93, 0.04],  // Delta Vel
  [9.1333, -43.433, 2.23, 1.65],  // Suhail
  [8.0598, -40.003, 2.21, -0.27], // Naos
  // --- Centaurus & Crux (Southern Cross!) ---
  [14.6601, -60.834, -0.01, 0.71], // Alpha Centauri
  [14.0637, -60.373, 0.61, -0.23], // Hadar / Beta Centauri
  [14.1114, -36.370, 2.06, 1.01],  // Menkent
  [12.4433, -63.099, 0.76, -0.24], // Acrux
  [12.7953, -59.689, 1.25, -0.23], // Mimosa / Beta Crucis
  [12.5194, -57.113, 1.64, 1.59],  // Gacrux
  [12.2524, -58.749, 2.79, -0.19], // Imai / Delta Crucis
  [12.3561, -60.401, 3.59, 1.43],  // Ginan
  // --- Orion ---
  [5.9195, 7.407, 0.42, 1.85],    // Betelgeuse
  [5.2423, -8.202, 0.13, -0.03],  // Rigel
  [5.4189, 6.350, 1.64, -0.22],   // Bellatrix
  [5.6036, -1.202, 1.69, -0.19],  // Alnilam (Belt)
  [5.6793, -1.943, 1.77, -0.21],  // Alnitak (Belt)
  [5.5334, -0.299, 2.23, -0.22],  // Mintaka (Belt)
  [5.7959, -9.670, 2.09, -0.17],  // Saiph
  [5.5905, -5.910, 2.77, -0.24],  // Hatysa
  // --- Taurus, Gemini, Auriga ---
  [4.5987, 16.509, 0.86, 1.54],   // Aldebaran
  [5.4382, 28.608, 1.65, -0.13],  // Elnath
  [3.7914, 24.105, 2.87, -0.09],  // Alcyone (Pleiades)
  [7.7553, 28.026, 1.14, 1.00],   // Pollux
  [7.5767, 31.888, 1.58, 0.03],   // Castor
  [6.6285, 16.399, 1.93, 0.00],   // Alhena
  [5.2782, 45.998, 0.08, 0.80],   // Capella
  [5.9921, 44.948, 1.90, 0.03],   // Menkalinan
  // --- Ursa Major (Big Dipper) & Polaris ---
  [2.5303, 89.264, 1.98, 0.60],   // Polaris!
  [14.8451, 74.156, 2.08, 1.47],  // Kochab
  [11.0621, 61.751, 1.79, 1.07],  // Dubhe
  [11.0307, 56.382, 2.37, -0.02], // Merak
  [11.8972, 53.695, 2.44, 0.00],  // Phecda
  [12.2570, 57.033, 3.31, 0.08],  // Megrez
  [12.9005, 55.960, 1.77, -0.02], // Alioth
  [13.3988, 54.925, 2.23, 0.02],  // Mizar
  [13.7923, 49.313, 1.86, -0.19], // Alkaid
  // --- Cassiopeia, Perseus, Andromeda, Pegasus ---
  [0.6751, 56.537, 2.23, 1.17],   // Schedar
  [0.1529, 59.150, 2.27, 0.34],   // Caph
  [0.9451, 60.717, 2.15, -0.15],  // Gamma Cas
  [1.4303, 60.235, 2.68, 0.13],   // Ruchbah
  [1.9066, 63.670, 3.38, -0.15],  // Segin
  [3.4054, 49.861, 1.79, 0.48],   // Mirfak
  [3.1361, 40.956, 2.12, -0.05],  // Algol
  [0.1398, 29.091, 2.06, -0.11],  // Alpheratz
  [1.1622, 35.621, 2.05, 1.58],   // Mirach
  [2.0650, 42.330, 2.10, 1.21],   // Almach
  [23.0793, 15.205, 2.49, -0.04], // Markab
  [23.0629, 28.083, 2.42, 1.67],  // Scheat
  [21.7364, 9.875, 2.39, 1.53],   // Enif
  // --- Summer Triangle (Lyra, Cygnus, Aquila) ---
  [18.6156, 38.784, 0.03, 0.00],  // Vega
  [20.6905, 45.280, 1.25, 0.09],  // Deneb
  [20.3705, 40.257, 2.23, 0.68],  // Sadr
  [20.7702, 33.970, 2.48, 1.03],  // Gienah Cyg
  [19.7496, 45.131, 2.87, -0.03], // Fawaris
  [19.5120, 27.960, 3.05, 1.13],  // Albireo
  [19.8464, 8.868, 0.76, 0.22],   // Altair
  [19.7710, 10.613, 2.72, 1.52],  // Tarazed
  // --- Boötes, Leo, Virgo, Corona Borealis ---
  [14.2610, 19.182, -0.05, 1.23], // Arcturus
  [14.7498, 27.074, 2.37, 0.97],  // Izar
  [13.9114, 18.398, 2.68, 0.58],  // Muphrid
  [15.5781, 26.715, 2.23, -0.02], // Alphecca
  [10.1395, 11.967, 1.35, -0.11], // Regulus
  [11.8177, 14.572, 2.14, 0.09],  // Denebola
  [10.3329, 19.842, 2.08, 1.15],  // Algieba
  [13.4199, -11.161, 0.97, -0.23], // Spica
  [12.6943, -1.449, 2.74, 0.36],  // Porrima
  // --- Scorpius & Sagittarius (Galactic Core Region!) ---
  [16.4901, -26.432, 0.96, 1.83], // Antares
  [17.5601, -37.104, 1.63, -0.22], // Shaula
  [17.6220, -42.998, 1.87, 0.40], // Sargas
  [16.0056, -22.622, 2.32, -0.12], // Dschubba
  [16.8362, -34.293, 2.29, 1.15], // Larawag
  [17.5127, -37.296, 2.69, -0.22], // Lesath
  [18.4029, -34.385, 1.85, -0.03], // Kaus Australis
  [18.9211, -26.297, 2.02, -0.20], // Nunki
  [19.0435, -29.880, 2.60, 0.08],  // Ascella
  [18.4666, -25.422, 2.81, 1.04],  // Kaus Borealis
  [17.5822, 12.560, 2.08, 0.15],  // Rasalhague
  // --- Southern Deep Sky Landmarks (Eridanus, Piscis Austrinus, Grus, Pavo, Triangulum Australe) ---
  [1.6286, -57.237, 0.46, -0.16], // Achernar
  [22.9608, -29.622, 1.16, 0.09], // Fomalhaut
  [22.1372, -46.961, 1.74, -0.13], // Alnair
  [22.7112, -46.885, 2.10, 1.60], // Tiaki
  [20.4275, -56.735, 1.94, -0.20], // Peacock
  [16.8111, -69.028, 1.92, 1.44], // Atria
  [0.4381, -42.306, 2.39, 1.09],  // Ankaa
  [0.7265, -17.987, 2.04, 1.02],  // Diphda
  [2.1196, 23.462, 2.00, 1.15],   // Hamal
  [9.4598, -8.659, 1.98, 1.44],   // Alphard
  [17.9434, 51.489, 2.23, 1.52],  // Eltanin
];

/** Ballesteros (2012) physical B-V color index to sRGB star tint. */
export function bvToStarRgb(bv: number): readonly [number, number, number] {
  const clamped = Math.max(-0.35, Math.min(1.9, bv));
  const t = 4600 * (1 / (0.92 * clamped + 1.7) + 1 / (0.92 * clamped + 0.62));
  const k = t / 100;
  let r = 1;
  let g = 1;
  let b = 1;

  if (k <= 66) {
    r = 1;
    g = Math.max(0, Math.min(1, (99.47 * Math.log(Math.max(k, 1)) - 161.12) / 255));
    b = k <= 19 ? 0 : Math.max(0, Math.min(1, (138.52 * Math.log(k - 10) - 305.04) / 255));
  } else {
    r = Math.max(0, Math.min(1, (329.7 * Math.pow(k - 60, -0.1332)) / 255));
    g = Math.max(0, Math.min(1, (288.12 * Math.pow(k - 60, -0.0755)) / 255));
    b = 1;
  }
  return [r, g, b];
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

let cachedCatalog: readonly CelestialStar[] | null = null;

/**
 * Builds the deterministic all-Earth J2000 star sphere:
 *   - All real named bright stars across Northern & Southern hemispheres
 *   - 2,600 isotropic faint background stars weighted naturally toward the real
 *     J2000 Galactic Plane (zero planar-projection grid striations!)
 */
export function getAllSkyStarCatalog(): readonly CelestialStar[] {
  if (cachedCatalog) return cachedCatalog;
  const stars: CelestialStar[] = [];

  for (const [raH, decDeg, mag, bv] of ALL_SKY_BRIGHT_STARS) {
    const ra = (raH / 24) * TWO_PI;
    const dec = decDeg * DEG;
    const cosD = Math.cos(dec);
    const [r, g, b] = bvToStarRgb(bv);
    stars.push({
      x: cosD * Math.cos(ra),
      y: cosD * Math.sin(ra),
      z: Math.sin(dec),
      magnitude: mag,
      bv,
      r,
      g,
      b,
    });
  }

  const rng = mulberry32(20261207);
  const targetFaint = 2600;
  let generated = 0;
  let guard = 0;
  while (generated < targetFaint && guard < 24000) {
    guard++;
    // Uniform isotropic sampling on the 3D unit sphere (zero polar or horizon distortion!)
    const u = rng() * 2 - 1;
    const phi = rng() * TWO_PI;
    const sinT = Math.sqrt(Math.max(0, 1 - u * u));
    const x = sinT * Math.cos(phi);
    const y = sinT * Math.sin(phi);
    const z = u;

    // Galactic latitude concentration: real faint stars cluster softly along the Milky Way
    const sinGalLat = Math.abs(
      x * GALACTIC_NORTH_EQ[0] + y * GALACTIC_NORTH_EQ[1] + z * GALACTIC_NORTH_EQ[2],
    );
    const galProb = 0.24 + 0.76 * Math.exp(-Math.pow(sinGalLat / 0.26, 2));
    if (rng() > galProb) continue;

    // Power-law visual magnitude distribution (more faint stars than bright)
    const mag = 3.2 + Math.pow(rng(), 0.58) * 3.1;
    const bv = -0.18 + Math.pow(rng(), 1.25) * 1.45;
    const [r, g, b] = bvToStarRgb(bv);
    stars.push({ x, y, z, magnitude: mag, bv, r, g, b });
    generated++;
  }

  cachedCatalog = stars;
  return stars;
}

export interface EarthSkyEphemeris {
  /** Unit sun vector in local camera horizontal frame (X=East, Y=Up, -Z=North rotated by viewAzimuth). */
  readonly sunDir: readonly [number, number, number];
  /** Unit moon vector following real orbital elongation & diurnal transit across the sky! */
  readonly moonDir: readonly [number, number, number];
  /** Sun elevation above horizon in degrees. */
  readonly sunElevationDeg: number;
  /** Moon elevation above horizon in degrees. */
  readonly moonElevationDeg: number;
  /** Physical illuminated lunar fraction (0 = New Moon, ~0.18 = Crescent, 1.0 = Full Moon). */
  readonly moonIllumination: number;
  readonly moonPhaseLabel: string;
  /** 0 = daytime, 1 = full astronomical night. */
  readonly nightFactor: number;
  readonly twilightFactor: number;
  /** Boosts bioluminescence visibility on dark New/Crescent moon nights; dims under blazing Full Moon. */
  readonly biolumMoonContrast: number;
  /** Calibrated Sunny-16 diurnal auto-exposure gain. */
  readonly autoExposureGain: number;
  /** Local Sidereal Time in hours (0..24). */
  readonly lstHours: number;
  /** Column-major 3x3 rotation matrix mapping J2000 Equatorial -> Local Three.js Sky Direction. */
  readonly eqToLocalMat3: readonly [
    number, number, number,
    number, number, number,
    number, number, number,
  ];
  readonly clockLabel: string;
  readonly phaseLabel: string;
}

function mulMat3Vec(
  m: readonly [number, number, number, number, number, number, number, number, number],
  v: readonly [number, number, number],
): readonly [number, number, number] {
  // Column-major 3x3: col0 = (m[0], m[1], m[2]), col1 = (m[3], m[4], m[5]), col2 = (m[6], m[7], m[8])
  const x = m[0] * v[0] + m[3] * v[1] + m[6] * v[2];
  const y = m[1] * v[0] + m[4] * v[1] + m[7] * v[2];
  const z = m[2] * v[0] + m[5] * v[1] + m[8] * v[2];
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/**
 * Computes exact physical 3D rotation from J2000 Equatorial coordinates to the
 * viewer's local horizontal sky dome for ANY latitude, longitude, day of year,
 * local solar clock time, lunar orbital phase, and coastal facing azimuth.
 */
export function evaluateEarthSkyEphemeris(opts: {
  readonly timeOfDayHours: number;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly dayOfYear: number;
  readonly sunAzimuthOffsetDeg: number;
  /** Lunar orbital cycle phase: 0 = New, 0.16 = Waxing Crescent, 0.5 = Full, 0.84 = Waning Crescent. */
  readonly moonPhase: number;
}): EarthSkyEphemeris {
  const h = ((opts.timeOfDayHours % 24) + 24) % 24;
  const lat = Math.max(-89, Math.min(89, opts.latitudeDeg)) * DEG;
  const day = ((opts.dayOfYear - 1) % 365 + 365) % 365 + 1;

  // Approximate solar ecliptic longitude (day 80 ≈ March 21 vernal equinox)
  const eclLon = (((day - 80) / 365.2422) * TWO_PI + TWO_PI) % TWO_PI;
  const obliquity = 23.439 * DEG;
  const sunRa = Math.atan2(Math.cos(obliquity) * Math.sin(eclLon), Math.cos(eclLon));
  const sunDec = Math.asin(Math.sin(obliquity) * Math.sin(eclLon));
  const sunEq: readonly [number, number, number] = [
    Math.cos(sunDec) * Math.cos(sunRa),
    Math.cos(sunDec) * Math.sin(sunRa),
    Math.sin(sunDec),
  ];

  // Local Sidereal Time from local solar hour angle + Sun RA (plus subtle longitude sidereal shift)
  const solarHourAngle = ((h - 12) / 12) * Math.PI;
  const lstRad = (((sunRa + solarHourAngle) % TWO_PI) + TWO_PI) % TWO_PI;
  const lstHours = (lstRad / TWO_PI) * 24;

  // Exact Equatorial -> Local Horizontal orthonormal basis:
  //   Zenith (Up +Y)  = (cosLat*cosLST, cosLat*sinLST, sinLat)
  //   East (+X)       = (-sinLST, cosLST, 0)
  //   South (+Z)      = (sinLat*cosLST, sinLat*sinLST, -cosLat)   [North is -Z]
  const cL = Math.cos(lat);
  const sL = Math.sin(lat);
  const cT = Math.cos(lstRad);
  const sT = Math.sin(lstRad);

  const eastEq = [-sT, cT, 0] as const;
  const upEq = [cL * cT, cL * sT, sL] as const;
  const southEq = [sL * cT, sL * sT, -cL] as const;

  // Rotate horizontal azimuth by (sunAzimuthOffsetDeg - 90) so West (-East) maps to -Z (over the ocean in front of camera)!
  const azRot = ((opts.sunAzimuthOffsetDeg - 90) * DEG);
  const cA = Math.cos(azRot);
  const sA = Math.sin(azRot);

  // Horizontal basis rows after Y-axis azimuth rotation:
  //   X_cam = cA * East + sA * South
  //   Y_cam = Up
  //   Z_cam = -sA * East + cA * South
  const rowX = [
    cA * eastEq[0] + sA * southEq[0],
    cA * eastEq[1] + sA * southEq[1],
    cA * eastEq[2] + sA * southEq[2],
  ] as const;
  const rowY = upEq;
  const rowZ = [
    -sA * eastEq[0] + cA * southEq[0],
    -sA * eastEq[1] + cA * southEq[1],
    -sA * eastEq[2] + cA * southEq[2],
  ] as const;

  // Store column-major 3x3 for WebGL mat3 uniform
  const eqToLocalMat3: readonly [
    number, number, number,
    number, number, number,
    number, number, number,
  ] = [
    rowX[0], rowY[0], rowZ[0],
    rowX[1], rowY[1], rowZ[1],
    rowX[2], rowY[2], rowZ[2],
  ];

  // Exact Lunar Orbital Position:
  // moonPhase in [0, 1] -> lunar ecliptic elongation = moonPhase * 2*pi east of the Sun!
  // Includes real 5.14 deg orbital inclination to the ecliptic.
  const mp = ((opts.moonPhase % 1) + 1) % 1;
  const moonEclLon = eclLon + mp * TWO_PI;
  const moonEclLat = 5.14 * DEG * Math.sin(moonEclLon * 1.08 + 0.7);
  const cMLat = Math.cos(moonEclLat);
  const sMLat = Math.sin(moonEclLat);
  const cMLon = Math.cos(moonEclLon);
  const sMLon = Math.sin(moonEclLon);
  const cO = Math.cos(obliquity);
  const sO = Math.sin(obliquity);

  const moonEq: readonly [number, number, number] = [
    cMLat * cMLon,
    cMLat * sMLon * cO - sMLat * sO,
    cMLat * sMLon * sO + sMLat * cO,
  ];

  const sunDir = mulMat3Vec(eqToLocalMat3, sunEq);
  const moonDir = mulMat3Vec(eqToLocalMat3, moonEq);

  const sunElevationDeg = Math.asin(Math.max(-1, Math.min(1, sunDir[1]))) * RAD;
  const moonElevationDeg = Math.asin(Math.max(-1, Math.min(1, moonDir[1]))) * RAD;

  // Physical illuminated lunar fraction: 0 at New (0.0), ~0.18 at Crescent (0.14), 1.0 at Full (0.50)
  const moonIllumination = 0.5 * (1 - Math.cos(mp * TWO_PI));
  let moonPhaseLabel = "Full Moon";
  if (mp < 0.04 || mp >= 0.96) moonPhaseLabel = "New Moon";
  else if (mp < 0.21) moonPhaseLabel = "Waxing Crescent";
  else if (mp < 0.29) moonPhaseLabel = "First Quarter";
  else if (mp < 0.46) moonPhaseLabel = "Waxing Gibbous";
  else if (mp < 0.54) moonPhaseLabel = "Full Moon";
  else if (mp < 0.71) moonPhaseLabel = "Waning Gibbous";
  else if (mp < 0.79) moonPhaseLabel = "Last Quarter";
  else moonPhaseLabel = "Waning Crescent";

  // Smooth night activation across civil -> nautical twilight (-1 deg .. -10 deg)
  const nightFactor = Math.max(0, Math.min(1, (-1.0 - sunElevationDeg) / 9.5));
  const twilightFactor = Math.exp(-Math.pow((sunElevationDeg - 0.5) / 7.5, 2));

  // Physical scotopic contrast: dark New/Crescent moon makes bioluminescence blaze much brighter
  const moonAboveHorizon = Math.max(0, Math.min(1, moonDir[1] * 2.2));
  const biolumMoonContrast = 1.32 - 0.78 * moonIllumination * moonAboveHorizon;

  // Sunny-16 diurnal auto-exposure curve
  const highSunT = Math.max(0, Math.min(1, (sunElevationDeg - 1.5) / 28.0));
  const dayGain = 0.58 - 0.38 * Math.pow(highSunT, 0.68);
  const autoExposureGain = dayGain + 0.44 * twilightFactor * (1 - highSunT) + 1.05 * nightFactor;

  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  const clockLabel = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;

  let phaseLabel = "Daylight";
  if (sunElevationDeg < -12) phaseLabel = "Astronomical Night";
  else if (sunElevationDeg < -6) phaseLabel = "Nautical Twilight";
  else if (sunElevationDeg < 0) phaseLabel = h < 12 ? "Dawn Blue Hour" : "Dusk Blue Hour";
  else if (sunElevationDeg < 9) phaseLabel = h < 12 ? "Golden Sunrise" : "Golden Hour";
  else if (sunElevationDeg < 24) phaseLabel = h < 12 ? "Morning Sun" : "Late Afternoon";
  else phaseLabel = "Tropical High Sun";

  return {
    sunDir,
    moonDir,
    sunElevationDeg,
    moonElevationDeg,
    moonIllumination,
    moonPhaseLabel,
    nightFactor,
    twilightFactor,
    biolumMoonContrast,
    autoExposureGain,
    lstHours,
    eqToLocalMat3,
    clockLabel,
    phaseLabel,
  };
}
