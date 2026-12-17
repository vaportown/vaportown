// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Spherical astronomical refraction, following Young (2023).
// https://aty.sdsu.edu/papers/CR/CRPHYS_2022__23_S1_A18_0.pdf
// All angles in this file are in radians. Distances are in kilometres.
const EARTH = 6371;
const EYE = 0.0026;
const SCALE = 9.35;

// Edlén dry air at standard pressure. Wavenumber in inverse micrometres.
// https://emtoolbox.nist.gov/Publications/NISTIR2000-6387.pdf
function refractivity(nm: number) {
  const v = (1000 / nm) ** 2;
  return 1e-8 * (8342.22 + 2406057 / (130 - v) + 15997 / (38.9 - v));
}

export function dispersion(nm: number) {
  return (refractivity(nm) - refractivity(650)) / (refractivity(450) - refractivity(650));
}

// A thin warm layer under the observer can produce an inferior mirage.
// Temperature excess falls smoothly to zero at eye height. Above the eye
// approximate dry-air density by a single exponential.
function index(h: number, refr: number, excessK: number) {
  const temperature = excessK * Math.max(0, 1 - h / EYE) ** 3;
  return 1 + refr * Math.exp(-h / SCALE) * (1 - temperature / 288);
}

function horizonDip(excessK: number) {
  const refr = refractivity(550);
  return Math.acos(index(0, refr, excessK) * EARTH / (index(EYE, refr, excessK) * (EARTH + EYE)));
}

// Trace from a pixel at altitude y above the visible sea horizon to space.
// The Bouguer invariant b = nr sin(z) is constant along a ray. Integrate
// -tan(z) d ln(n) with an analytic square-root endpoint at tangency.
export function sourceAngle(y: number, nm: number, excessK: number): number {
  const refr = refractivity(nm);
  const a = y - horizonDip(excessK);
  const eyeIndex = index(EYE, refr, excessK);
  const eye = eyeIndex * (EARTH + EYE);
  const b = eye * Math.cos(a);
  const integral = (downward: boolean) => {
    let prev = eye * Math.abs(Math.sin(a));
    let nr = eye, n = eyeIndex, sum = 0;
    const count = downward ? 48 : 112;
    for (let i = 1; i <= count; ++i) {
      const h = downward ? EYE * (1 - i / count) : EYE + 100 * (i / count) ** 3;
      const n1 = index(h, refr, excessK);
      const nr1 = n1 * (EARTH + h);
      const next = Math.sqrt(Math.max(0, (nr1 - b) * (nr1 + b)));
      const fraction = nr1 < b ? (nr - b) / (nr - nr1) : 1;
      if (prev + next < 1e-8) break;
      sum += fraction * 2 * b * Math.log(n / n1) / (next + prev);
      if (nr1 <= b) break;
      prev = next;
      nr = nr1;
      n = n1;
    }
    return sum;
  };
  // Rays initially below eye level cross the lower layer twice.
  return a - integral(false) + (a < 0 ? 2 * integral(true) : 0);
}

// A logarithmic grid puts the finest samples at the limb. Two wavelengths
// bracket the bend. Interpolate in refractivity, not in wavelength.
export const ANGLE_COUNT = 25;
export const ANGLE_STEP = 0.21;
export const ANGLE_SCALE = 0.00072;
const angles = Array.from({ length: ANGLE_COUNT }, (_, i) => ANGLE_SCALE * Math.expm1(ANGLE_STEP * i));
function table(excessK: number) {
  return Float64Array.from(angles.flatMap(y => {
    const red = sourceAngle(y, 650, excessK);
    return [red, sourceAngle(y, 450, excessK) - red];
  }));
}

const standard = table(0);
const warm = table(2.6);

export function packRefraction(output: Float32Array, offset: number, warmth: number) {
  for (let i = 0; i < standard.length; ++i) {
    output[offset + i] = standard[i]! + warmth * (warm[i]! - standard[i]!);
  }
}

const minimum = (profile: Float64Array) => Math.min(...angles.map((_, i) => profile[2*i]! + dispersion(550) * profile[2*i + 1]!));
const sea = minimum(standard);
const warmSea = minimum(warm);
const dipChange = horizonDip(2.6) - horizonDip(0);

// Projected area of the solar disc above the lowest transmitted ray.
export function visibleSun(geometric: number, radius: number, warmth: number) {
  const horizon = sea + (warmSea - sea) * warmth;
  const x = (geometric - horizon) / radius;
  if (x <= -1) return 0;
  if (x >= 1) return 1;
  return (Math.acos(-x) + x * Math.sqrt(1 - x * x)) / Math.PI;
}

// Locate the upright image to aim the light, lens and reflection. Continue
// the central ray smoothly below the horizon while the upper limb sets.
const central = angles.map((_, i) => standard[2 * i]! + dispersion(550) * standard[2 * i + 1]!);
export function apparentAngle(geometric: number, warmth: number) {
  if (geometric < sea) {
    // A hidden centre no longer has a refracted image. Ease back to its
    // geometric direction for twilight sky lookup and shadow orientation.
    const x = Math.min(1, (sea - geometric) / 0.035);
    return geometric + (warmth * dipChange - sea) * (1 - x * x * (3 - 2 * x));
  }
  let i = 1;
  while (i < ANGLE_COUNT - 1 && central[i]! < geometric) ++i;
  const f = (geometric - central[i - 1]!) / (central[i]! - central[i - 1]!);
  return angles[i - 1]! + f * (angles[i]! - angles[i - 1]!) + warmth * dipChange;
}
