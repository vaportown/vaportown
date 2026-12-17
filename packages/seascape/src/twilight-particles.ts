// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Unpolarized Lorenz–Mie scattering by a transparent sphere. The size
 * parameter x = 2πr / λ is dimensionless. Only the small range of x and real
 * refractive indices of wet marine particles is needed here. Absorbing haze
 * enters the transfer equation separately through single-scattering albedo.
 *
 * Wiscombe recurrence and normalization
 * https://doi.org/10.1364/AO.19.001505
 * https://miepython.readthedocs.io/en/3.0.0/07_algorithm.html
 */
export function sphereScattering(x: number, index: number, cosines: Float64Array) {
  const limit = Math.ceil(x + 4.05 * Math.cbrt(x) + 2);
  const z = x * index;
  const top = Math.ceil(Math.max(z, limit)) + 20;
  const derivative = new Float64Array(top + 1);
  for (let n = top; n > 0; --n) {
    const k = n / z;
    derivative[n - 1] = k - 1 / (derivative[n]! + k);
  }

  // Real and imaginary parts of the electric and magnetic multipoles.
  const modes = new Float64Array(4 * limit);
  let prevJ = Math.sin(x), prevY = Math.cos(x);
  let j = prevJ / x - prevY, y = prevY / x + prevJ;
  let sum = 0;
  for (let n = 1; n <= limit; ++n) {
    const a = derivative[n]! / index + n / x;
    const b = derivative[n]! * index + n / x;
    const aj = a * j - prevJ, ay = a * y - prevY;
    const bj = b * j - prevJ, by = b * y - prevY;
    const scale = (2 * n + 1) / (n * (n + 1));
    const an = aj / (aj * aj + ay * ay);
    const bn = bj / (bj * bj + by * by);
    const i = 4 * (n - 1);
    modes[i] = scale * aj * an;
    modes[i + 1] = -scale * ay * an;
    modes[i + 2] = scale * bj * bn;
    modes[i + 3] = -scale * by * bn;
    sum += (2 * n + 1) * (aj * an + bj * bn);
    const step = (2 * n + 1) / x;
    const nextJ = step * j - prevJ, nextY = step * y - prevY;
    prevJ = j;
    prevY = y;
    j = nextJ;
    y = nextY;
  }
  const phase = new Float64Array(cosines.length);
  for (let i = 0; i < phase.length; ++i) {
    const mu = cosines[i]!;
    let prev = 0, pi = 1;
    let r1 = 0, i1 = 0, r2 = 0, i2 = 0;
    for (let n = 1; n <= limit; ++n) {
      const tau = n * mu * pi - (n + 1) * prev;
      const m = 4 * (n - 1);
      const ar = modes[m]!, ai = modes[m + 1]!, br = modes[m + 2]!, bi = modes[m + 3]!;
      r1 += ar * pi + br * tau;
      i1 += ai * pi + bi * tau;
      r2 += ar * tau + br * pi;
      i2 += ai * tau + bi * pi;
      const next = mu * pi + (mu * pi + tau) / n;
      prev = pi;
      pi = next;
    }
    // Mean phase over the sphere is one. The sky integral supplies 1/(4π).
    phase[i] = (r1 * r1 + i1 * i1 + r2 * r2 + i2 * i2) / sum;
  }
  return { phase, efficiency: 2 * sum / (x * x) };
}

// The half-angle chord grows quadratically. About a third of these samples
// span the bright inner 13° around the solar image.
export const PHASE_COUNT = 34;
const angles = Float64Array.from({ length: PHASE_COUNT }, (_, i) =>
  1 - 2 * (i / (PHASE_COUNT - 1)) ** 4);

// Integrate a lognormal particle population in area measure. For effective
// radius E[r³]/E[r²], the area-weighted mean of ln(r) is ln(re) − σ²/2.
function population(nm: number, effectiveRadius: number, width: number, index: number, sampleAngles = angles) {
  const phase = new Float64Array(sampleAngles.length);
  let sum = 0, area = 0;
  for (let i = -10; i <= 10; ++i) {
    const z = i * 0.31;
    const radius = effectiveRadius * Math.exp(z * width - 0.5 * width * width);
    const sphere = sphereScattering(2000 * Math.PI * radius / nm, index, sampleAngles);
    const sample = Math.exp(-0.5 * z * z);
    const weight = sample * sphere.efficiency;
    area += sample;
    for (let j = 0; j < phase.length; ++j) phase[j] = phase[j]! + weight * sphere.phase[j]!;
    sum += weight;
  }
  for (let j = 0; j < phase.length; ++j) phase[j] = phase[j]! / sum;
  return { phase, efficiency: sum / area };
}

export const PEARL_SAMPLES = 26;
export const PEARL_CHORD = 0.88;
const pearlAngles = Float64Array.from({ length: PEARL_SAMPLES }, (_, i) =>
  1 - 0.5 * (i * PEARL_CHORD / (PEARL_SAMPLES - 1)) ** 2);

// The two polar seasons have very different size distributions. A narrow
// micrometre-size population keeps its diffraction colours. Nanometre ice
// preferentially scatters shorter wavelengths. Treat each as spheres.
// https://doi.org/10.1364/AO.54.00B140
// https://doi.org/10.5194/angeo-40-407-2022
export function polarParticles(nm: number) {
  const width = Math.log(1.4);
  return {
    pearl: population(nm, 1.05, 0.055, 1.31, pearlAngles),
    silver: population(nm, 0.05 * Math.exp(2.5 * width ** 2), width, 1.31, angles),
  };
}

const cache = new Map<number, { fine: Float64Array; salt: Float64Array; sulfate: Float64Array }>();

export function particlePhases(nm: number) {
  const cached = cache.get(nm);
  if (cached) return cached;
  // Representative wet particles, not a reconstruction of local weather.
  // Effective radii from Smirnov et al., J. Atmos. Sci. 59 (2002), 501–523.
  // Elevated sulfates use a 0.1 µm median and σg = 1.6.
  // https://doi.org/10.1134/S0010952521020076
  const phases = {
    fine: population(nm, 0.11, 0.45, 1.45).phase,
    salt: population(nm, 2.1, 0.58, 1.37).phase,
    sulfate: population(nm, 0.1 * Math.exp(2.5 * Math.log(1.6) ** 2), Math.log(1.6), 1.43).phase,
  };
  cache.set(nm, phases);
  return phases;
}
