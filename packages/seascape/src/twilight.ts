// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  CLOUD_ROWS, DEG, SKY_COLUMNS, SKY_ROWS, SKY_SIZE, SKY_STRIDE, SPECTRAL_COUNT, SUN_RADIUS, SkySolver,
  apparentElevation, cloudLight, packSunlight, pearlPhases,
  smooth, sunlight, type Atmosphere, type Rgb,
} from "./twilight-atmosphere.js";
import { PEARL_SAMPLES } from "./twilight-particles.js";
import { ANGLE_COUNT, packRefraction, visibleSun } from "./twilight-refraction.js";

export type { Rgb };
export { SKY_COLUMNS, SKY_ROWS, SKY_STRIDE };
export { prepareTwilight } from "./twilight-atmosphere.js";

// Each stop is a weather observation in the imaginary bay. The two crossings
// have different aerosol populations, cloud water, and wind shear. No RGB keys.
const STATES = [
  // solar °, az °, AOD550, Ångström, DU, sulfate, low, middle, ice, droplet µm
  [ 4.5, -19.0, .033, 1.02, 306, .003, .55, .48, .52, 17],
  [ 2.6, -18.2, .072, 1.37, 322, .006, .43, .55, .27, 14],
  [ 0.5, -17.0, .057, 1.62, 342, .009, .34, .65, .46, 10],
  [-1.7, -16.5, .043, 1.34, 372, .012, .29, .41, .79, 13],
  [-3.4, -16.0, .023, 0.91, 387, .016, .57, .36, .57, 20],
  [-5.9, -16.8, .026, 0.65, 408, .003, .35, .42, .28, 24],
  [-3.0, -18.2, .019, 0.60, 382, .004, .18, .68, .78, 21],
  [-1.3, -19.2, .022, 0.70, 367, .003, .38, .43, .86, 18],
  [ 0.5, -20.1, .026, 0.65, 351, .002, .51, .32, .68, 16],
  [ 3.1, -20.0, .018, 0.50, 326, .002, .63, .39, .38, 22],
] as const;

const STEP = 8;
export const TWILIGHT_SECONDS = STATES.length * STEP;
export const TWILIGHT_PRESETS = { gold: 0, sunset: 2 * STEP, dawn: 8 * STEP } as const;
// At the end of each crossing the new air mass arrives gradually. Ozone is
// in Dobson units, haze multipliers act on optical depth, and plate abundance
// controls the fraction of crystals aligned closely enough to make sun dogs.
// Positive polar values select winter stratospheric ice, negative values
// select summer mesospheric ice. Both fade into sunlight before a handoff.
export const TWILIGHT_WEATHER = [
  { name: "Coastal",   marine: 1,    haze: 1,    ozone: 0,   low: 1,    mid: 1,   ice: 1,    plates: .08, warmWater: 0, polar: 0 },
  { name: "Clear",     marine: .39,  haze: .3,   ozone: 25,  low: .58,  mid: .44, ice: .49,  plates: .02, warmWater: 1, polar: 0 },
  { name: "Volcanic",  marine: .72,  haze: 5.6,  ozone: -17, low: .79,  mid: .68, ice: .76,  plates: .03, warmWater: 0, polar: 0 },
  { name: "Ice",       marine: .55,  haze: .61,  ozone: 11,  low: .72,  mid: .58, ice: 1.69, plates: .96, warmWater: 0, polar: 0 },
  { name: "Pearl",     marine: .28,  haze: .26,  ozone: -25, low: .51,  mid: .35, ice: .35,  plates: .08, warmWater: 0, polar: 1 },
  { name: "Polar",     marine: .32,  haze: .21,  ozone: 22,  low: .46,  mid: .37, ice: .39,  plates: .12, warmWater: 0, polar: -1 },
] as const;
export const TWILIGHT_PERIOD = TWILIGHT_SECONDS * TWILIGHT_WEATHER.length;

export function wrapTwilight(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0;
  const t = seconds % TWILIGHT_PERIOD;
  return t < 0 ? (t + TWILIGHT_PERIOD) % TWILIGHT_PERIOD : t || 0;
}

// The browser supplies fractional milliseconds. Accumulating them as
// floating-point seconds can land on 239.999999999986 instead of 240 and
// leave the slider and weather buttons one frame behind a crossing.
export function advanceTwilight(seconds: number, dtMs: number) {
  const micros = Math.round(wrapTwilight(seconds) * 1e6) + Math.round(dtMs * 1000);
  return wrapTwilight(micros / 1e6);
}

export function twilightWeather(seconds: number) {
  return Math.floor(wrapTwilight(seconds) / TWILIGHT_SECONDS);
}

export function twilightTime(seconds: number) {
  return wrapTwilight(seconds) % TWILIGHT_SECONDS;
}

export const TWILIGHT_SLIDER_MAX = TWILIGHT_SECONDS - 0.1;
export function twilightSlider(seconds: number) {
  return Math.min(TWILIGHT_SLIDER_MAX, Math.round(twilightTime(seconds) * 10) / 10);
}

export function twilightConditions(seconds: number) {
  const time = twilightTime(seconds);
  const pos = time / STEP;
  const i = Math.floor(pos);
  const u = pos - i;
  const count = STATES.length;
  // A periodic monotone cubic has continuous velocities even across dawn.
  const tangent = (a: number, b: number) => a * b > 0 ? 2 * a * b / (a + b) : 0;
  const sample = (index: number) => {
    const a = STATES[(i + count - 1) % count]![index]!;
    const b = STATES[i % count]![index]!;
    const c = STATES[(i + 1) % count]![index]!;
    const d = STATES[(i + 2) % count]![index]!;
    return b + (c - b) * u * u * (3 - 2 * u)
      + u * (1 - u) * ((1 - u) * tangent(b - a, c - b) - u * tangent(c - b, d - c));
  };
  const current = twilightWeather(seconds);
  const from = TWILIGHT_WEATHER[current]!;
  const to = TWILIGHT_WEATHER[(current + 1) % TWILIGHT_WEATHER.length]!;
  const fade = smooth(70, TWILIGHT_SECONDS, time);
  const factor = (key: Exclude<keyof typeof from, "name">) => from[key] + (to[key] - from[key]) * fade;
  const polar = factor("polar");
  const sun = sample(0);
  // Descend a little farther in summer so the 82 km ice remains in
  // sunlight over a dark lower sky. Both horizon crossings stay aligned.
  const elevation = sun + 4.82 * Math.min(0, polar) * smooth(2.7, 5.9, -sun);
  return {
    polar, elevation, azimuth: sample(1), aerosolDepth: sample(2) * factor("marine"),
    angstrom: sample(3), ozoneDU: sample(4) + factor("ozone"), sulfateDepth: sample(5) * factor("haze"),
    cumulus: sample(6) * factor("low"), altocumulus: sample(7) * factor("mid"),
    cirrus: Math.min(1, sample(8) * factor("ice")), diameter: sample(9), plates: factor("plates"), warmWater: factor("warmWater"),
  };
}

export function twilightLabel(seconds: number): string {
  const t = twilightTime(seconds);
  if (t < 6 || t >= 75) return "Golden Hour";
  if (t < 13) return "Amber Light";
  if (t < 21) return "Sunset Ember";
  if (t < 29) return "Afterglow";
  if (t < 36) return "Violet Dusk";
  if (t < 45) return "Blue Hour";
  if (t < 53) return "First Light";
  if (t < 62) return "Rose Dawn";
  if (t < 70) return "Sunrise";
  return "Morning Light";
}

// Fit for water droplets from Jendersie & d'Eon, SIGGRAPH 2023, eqs. 4–7.
// https://doi.org/10.1145/3587421.3595409
export function dropletPhase(diameter: number) {
  const d = Math.min(49, Math.max(6, diameter));
  return [
    Math.exp(-0.0990567 / (d - 1.67154)),
    Math.exp(-2.20679 / (d + 3.91029) - 0.428934),
    Math.exp(3.62489 - 8.29288 / (d + 5.52825)),
    Math.exp(-0.599085 / (d - 0.641583) - 0.665888),
  ] as const;
}

// A refractive wave near each handoff. Use world angles so an orbit, the
// direct sky, and the sky reflected by a wave all see the same disturbance.
function refraction(t: number) {
  const pulses = [[9, 5, .62], [27, 7, -1], [51, 7, .88], [68, 5, -.5]] as const;
  for (const [center, halfWidth, spin] of pulses) {
    const p = (t - center) / halfWidth;
    if (Math.abs(p) >= 1) continue;
    return [spin * (1 - p * p) ** 3, .24 + .23 * p] as const;
  }
  return [0, 0] as const;
}

export const CLOUD_OFFSET = 10;
export const POLAR_OFFSET = CLOUD_OFFSET + 2 * CLOUD_ROWS;
export const PEARL_OFFSET = POLAR_OFFSET + CLOUD_ROWS;
export const SKY_HEADER = PEARL_OFFSET + PEARL_SAMPLES;
export const SUN_OFFSET = SKY_HEADER + SKY_SIZE / 4;
export const ANGLE_OFFSET = SUN_OFFSET + SPECTRAL_COUNT;
export const TWILIGHT_FLOATS = ANGLE_OFFSET * 4 + ANGLE_COUNT * 2 + 2;
export const TWILIGHT_VECTORS = TWILIGHT_FLOATS / 4;

function scaled(s: Rgb, gain: number): Rgb {
  return [s[0] * gain, s[1] * gain, s[2] * gain];
}

function illuminate(air: Atmosphere, height: number, gain: number): Rgb {
  const beam = sunlight(air, height);
  // A soft shoulder retains colour in very bright silver linings.
  return scaled(beam, gain / (1 + beam[0] * gain * .38));
}

function bake(seconds: number, solver: SkySolver, data: Float32Array) {
  const air = twilightConditions(seconds);
  const e = air.elevation;
  // Simulate the camera opening its aperture in civil twilight. Smooth the
  // shoulder so there is no change of exposure velocity at the horizon.
  const shadow = -e - 1.2;
  const gain = 7.2 * Math.exp(.11 * (5 - e) + .32 * (shadow + Math.hypot(shadow, .48)));
  solver.solve(air, data, SKY_HEADER * 4);
  for (let j = SKY_HEADER * 4; j < SUN_OFFSET * 4; j += 4) {
    // Alpha stores the dimensionless aerosol phase.
    data[j] = data[j]! * gain;
    data[j + 1] = data[j + 1]! * gain;
    data[j + 2] = data[j + 2]! * gain;
  }

  const beam = packSunlight(air, data, SUN_OFFSET * 4);
  const cloudGain = gain * .23;
  const base = illuminate(air, 1.1, cloudGain);
  const cap = illuminate(air, 4.1, cloudGain);
  cloudLight(air, 5.8, cloudGain, data, CLOUD_OFFSET * 4);
  cloudLight(air, 10.5, cloudGain, data, (CLOUD_OFFSET + CLOUD_ROWS) * 4);
  // Optically thin polar ice adds radiance behind the lower decks. The
  // last component selects which altitude and phase law to use. Never mix
  // winter and summer transport in one sample.
  const polar = air.polar > 0 ? air.polar * smooth(-1.2, .8, -e) : air.polar * smooth(2.5, 5.5, -e);
  data.fill(0, POLAR_OFFSET * 4, PEARL_OFFSET * 4);
  if (polar !== 0) {
    cloudLight(air, polar > 0 ? 22 : 82, gain, data, POLAR_OFFSET * 4, polar > 0 ? "pearl" : "silver");
    data[POLAR_OFFSET * 4 + 3] = polar;
  }
  data.set(pearlPhases(), PEARL_OFFSET * 4);
  const zen = (SKY_HEADER + (SKY_ROWS - 1) * SKY_STRIDE) * 4;
  const mid = (SKY_HEADER + 9 * SKY_STRIDE + 2) * 4;
  // Upper hemisphere illuminates cloud tops and metal. Keep a little
  // blue skylight in the shadows when the direct term vanishes.
  const ambient = (c: number) => data[zen + c]! * 2.6 + data[mid + c]! * .7;
  const blue = smooth(0, 5, -e);
  const sky: Rgb = [ambient(0) + .012, ambient(1) + .021 + .021 * blue, ambient(2) + .049 + .089 * blue];
  // Warm light returned by the sunward horizon reaches cloud undersides
  // even in Earth's shadow. Ice receives a larger share of the blue dome.
  const horizon = (SKY_HEADER + 4 * SKY_STRIDE) * 4;
  const fill = (c: number, weight: number) => 0.84 * sky[c]! + weight * data[horizon + c]!;
  const middle = [fill(0, .34), fill(1, .34), fill(2, .34)];
  const ice = [fill(0, .16), fill(1, .16), fill(2, .16)];
  const disc = scaled(beam, 1 / (.002 + beam[0]));
  // The first ten vec4s have the same layout in both shader languages.
  data.set(disc, 4);
  data.set([...base, air.cumulus], 8);
  data.set([...cap, air.aerosolDepth], 12);
  data.set([...middle, air.altocumulus], 16);
  data.set([...ice, air.cirrus], 20);
  data.set([...sky, air.plates], 24);
  data.set(dropletPhase(air.diameter), 32);

  // One fixed photographic white balance and a gentle chroma expansion in
  // scene-linear light. Apply to radiance only, before both renderers' ACES
  // curves. The spectrum, phase functions and transmittances stay ungraded.
  for (let i = 4; i < SUN_OFFSET * 4; i += 4) {
    if ((i >= 28 && i < CLOUD_OFFSET * 4) || (i >= PEARL_OFFSET * 4 && i < SKY_HEADER * 4)) continue;
    const r = data[i]!, g = data[i + 1]! * .91, b = data[i + 2]! * 1.18;
    const mean = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const chroma = .18 * (1 - smooth(.26, .84, mean));
    data[i] = Math.max(0, r + chroma * (r - mean));
    data[i + 1] = Math.max(0, g + chroma * (g - mean));
    data[i + 2] = Math.max(0, b + chroma * (b - mean));
  }

  packRefraction(data, ANGLE_OFFSET * 4, air.warmWater);
  data[TWILIGHT_FLOATS - 1] = 33 / (0.0016 + beam[0]);
}

const RATE = 5; // spectral solves per second, interpolated at the display rate

export interface TwilightFrame {
  readonly uniforms: Float32Array;
  readonly sunDir: Rgb;
  readonly elevation: number;
  readonly sunshine: Rgb;
  readonly ambient: Rgb;
  readonly horizon: Rgb;
  readonly direct: Rgb;
  readonly bounce: Rgb;
  readonly rays: number;
  readonly warp: number;
  readonly seconds: number;
}

/** Split the same float32 packet across the two WebGL bindings. The
 * header is read inside the ray march. The rest is a one-row texture. */
export class TwilightGlBuffer {
  static readonly width = TWILIGHT_VECTORS - SKY_HEADER;
  private readonly packet = new Float32Array(TWILIGHT_FLOATS);
  readonly header = this.packet.subarray(0, 4 * SKY_HEADER);
  readonly table = this.packet.subarray(4 * SKY_HEADER);

  update(frame: TwilightFrame | undefined) {
    if (frame) this.packet.set(frame.uniforms);
    else this.header.fill(0);
  }
}

/** Two adjacent samples suffice for playback, reverse scrubs and wrapping.
 * The returned uniform storage belongs to this sampler until the next call. */
export class TwilightSampler {
  private readonly solver = new SkySolver();
  private readonly tables = [new Float32Array(TWILIGHT_FLOATS), new Float32Array(TWILIGHT_FLOATS)];
  private readonly slots = [-1, -1];
  private readonly data = new Float32Array(TWILIGHT_FLOATS);

  private table(tick: number) {
    const key = tick % (TWILIGHT_PERIOD * RATE);
    const index = key % 2;
    const result = this.tables[index]!;
    if (key !== this.slots[index]) {
      bake(key / RATE, this.solver, result);
      this.slots[index] = key;
    }
    return result;
  }

  sample(seconds: number, warpEnabled = true): TwilightFrame {
    const t = wrapTwilight(seconds);
    const k = Math.floor(t * RATE);
    const f = t * RATE - k;
    const a = this.table(k);
    const b = f === 0 ? a : this.table(k + 1);
    const d = this.data;
    for (let i = 4; i < d.length; ++i) d[i] = a[i]! + f * (b[i]! - a[i]!);

    const air = twilightConditions(t);
    const elevation = apparentElevation(air.elevation, air.warmWater);
    // The narrow refracted limb must move at the display rate.
    d[TWILIGHT_FLOATS - 2] = air.elevation * DEG;
    d[7] = visibleSun(air.elevation * DEG, SUN_RADIUS, air.warmWater);
    const el = elevation * DEG;
    const az = air.azimuth * DEG;
    const sunDir: Rgb = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
    const [pulse, radius] = refraction(twilightTime(t));
    const warp = warpEnabled ? pulse : 0;
    d.set([...sunDir, 1], 0);
    const drift = 2 * Math.PI * t * (1 / TWILIGHT_SECONDS + 1 / TWILIGHT_PERIOD);
    d.set([warp, radius, Math.sin(drift), Math.cos(drift)], 28);
    // The axes rotate at a slightly different rate from the solar arc. A
    // broad dawn sweep can become an oblique arch at the next crossing.
    const tilt = .48 * Math.sin(drift - 2.1) + .23 * Math.cos(2 * drift - .55);
    const squeeze = .84 + .46 * Math.cos(drift - 1.08);
    const asymmetry = .182 * Math.sin(2 * drift + 2.05);
    d.set([Math.cos(tilt), Math.sin(tilt), squeeze, asymmetry], 36);
    const rays = .66 * smooth(-.4, 3, elevation);
    const rgb = (i: number): Rgb => [d[i]!, d[i + 1]!, d[i + 2]!];
    const direct = rgb(8);
    const middle = rgb(16);
    const ambient = rgb(24);
    return {
      uniforms: d, sunDir, elevation, seconds: t, warp, rays, direct, ambient,
      sunshine: scaled(rgb(4), d[7]!),
      horizon: rgb((SKY_HEADER + 3 * SKY_STRIDE) * 4),
      bounce: [middle[0] * .57 + direct[0] * .07, middle[1] * .52 + direct[1] * .05, middle[2] * .54],
    };
  }
}
