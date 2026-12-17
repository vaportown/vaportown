// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { apparentAngle, dispersion } from "./twilight-refraction.js";
import { PEARL_SAMPLES, PHASE_COUNT, particlePhases, polarParticles } from "./twilight-particles.js";

/**
 * Sea-level sky in a spherical, stratified atmosphere. Distances are km.
 * Integrate wavelengths before the display transform. At grazing incidence,
 * evaluating extinction at just the RGB primaries loses much of the red tail.
 *
 * Spectral samples from ASTM G173 ETR and ozone cross sections tabulated in
 * https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/demo/demo.cc.html
 * CIE 1931 2° observer, Table 6, https://doi.org/10.25039/CIE.DS.xvudnb9b
 */
export type Rgb = readonly [number, number, number];

export interface Atmosphere {
  /** Geometric elevation of the centre of the solar disc, in degrees. */
  readonly elevation: number;
  readonly aerosolDepth: number; // Vertical optical depth at 550 nm
  readonly angstrom: number;
  readonly ozoneDU: number;
  readonly sulfateDepth: number; // Elevated haze, separate from sea spray
}

const BANDS = [
  // nm, W/(m² nm), ozone in 10^-25 m², x̄, ȳ, z̄
  [400, 1.728, 0.0153, 0.01431, 0.000396, 0.06785],
  [420, 1.689, 0.0552, 0.13438, 0.004, 0.6456],
  [440, 1.912, 0.1582, 0.34828, 0.023, 1.74706],
  [460, 2.020, 0.3669, 0.29080, 0.06, 1.6692],
  [480, 1.934, 0.7752, 0.09564, 0.13902, 0.81295],
  [500, 1.917, 1.480, 0.00490, 0.323, 0.272],
  [520, 1.869, 2.139, 0.06327, 0.71, 0.07825],
  [540, 1.851, 3.091, 0.29040, 0.954, 0.0203],
  [560, 1.834, 4.266, 0.59450, 0.995, 0.0039],
  [580, 1.815, 4.398, 0.91630, 0.87, 0.00165],
  [600, 1.753, 5.019, 1.06220, 0.631, 0.0008],
  [620, 1.682, 3.740, 0.85445, 0.381, 0.00019],
  [640, 1.605, 2.662, 0.44790, 0.175, 0.00002],
  [660, 1.556, 1.852, 0.16490, 0.061, 0],
  [680, 1.474, 1.209, 0.04677, 0.017, 0],
] as const;

// Fold the 20 nm quadrature and XYZ to linear sRGB matrix into the weights.
// Normalise by integrated irradiance so a solar white card is neutral.
const SPECTRUM = BANDS.map(([nm, etr, ozone, x, y, z]) => ({
  nm,
  rayleigh: 0.00992496 * (1000 / nm) ** 4,
  ozone: ozone * 2.687e-5, // one Dobson unit is 2.687e20 molecules/m²
  wavelength: nm / 550,
  sulfate: (nm / 550) ** -1.6,
  r: etr * (3.2406 * x - 1.5372 * y - 0.4986 * z),
  g: etr * (-0.9689 * x + 1.8758 * y + 0.0415 * z),
  b: etr * (0.0557 * x - 0.2040 * y + 1.0570 * z),
}));
const white = SPECTRUM.reduce((v, s) => [v[0] + s.r, v[1] + s.g, v[2] + s.b] as const, [0, 0, 0] as Rgb);
for (const s of SPECTRUM) {
  s.r /= white[0];
  s.g /= white[1];
  s.b /= white[2];
}

export const DEG = Math.PI / 180;
const R = 6371;
export const SUN_RADIUS = 0.2666 * DEG;
const ALTITUDES = [
  0, 0.15, 0.36, 0.65, 1, 1.45, 2, 2.7, 3.6, 4.8, 6, 7.5, 9, 10, 12, 14, 16, 18,
  20, 22, 25, 28, 32, 36, 40, 46, 54, 65, 80, 100,
];

const layers = ALTITUDES.slice(1).map((top, i) => {
  const base = ALTITUDES[i]!;
  const h = (base + top) * 0.5;
  const dz = top - base;
  const expDensity = (scale: number) => (Math.exp(-base / scale) - Math.exp(-top / scale)) / dz;
  return {
    h, dz, outer2: (R + top) ** 2,
    rayleigh: expDensity(8),
    aerosol: expDensity(1.2),
    ozone: Math.max(0, 1 - Math.abs(h - 25) / 15) / 15,
    sulfate: Math.max(0, 1 - Math.abs(h - 20) / 8) / 8,
  };
});

function columns() {
  return { rayleigh: 0, aerosol: 0, ozone: 0, sulfate: 0, visible: 0 };
}
type Columns = ReturnType<typeof columns>;

export function smooth(a: number, b: number, v: number): number {
  const x = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

// A shallow refractive lift near the horizon, fading with air density. This
// approximation avoids extrapolating a plane-parallel secant through sunset.
function lift(elevation: number, altitude: number): number {
  return 0.57 * Math.exp(-altitude / 8) / (1 + Math.max(0, elevation + 0.57) * 0.52);
}

export function apparentElevation(elevation: number, warmth = 0): number {
  return apparentAngle(elevation * DEG, warmth) / DEG;
}

// Signed chord lengths also cover the inbound leg before the tangent point.
// A finite solar limb softens the moving boundary of Earth's shadow.
function solarPath(h: number, cosine: number, out: Columns): void {
  const radius = R + h;
  const mu = cosine + DEG * lift(cosine / DEG, h);
  const horizon = -Math.sqrt(h * (2 * R + h)) / radius;
  out.visible = smooth(-SUN_RADIUS, SUN_RADIUS, mu - horizon);
  if (out.visible === 0) return;
  const along = radius * Math.max(horizon, mu);
  const impact2 = radius * radius - along * along;
  let prev = 0, rayleigh = 0, aerosol = 0, ozone = 0, sulfate = 0;
  for (const layer of layers) {
    const d = layer.outer2 - impact2;
    if (d <= 0) continue;
    const half = Math.sqrt(d);
    const length = Math.max(0, half - Math.max(along, -half));
    const path = length - prev;
    prev = length;
    rayleigh += path * layer.rayleigh;
    aerosol += path * layer.aerosol;
    ozone += path * layer.ozone;
    sulfate += path * layer.sulfate;
  }
  out.rayleigh = rayleigh;
  out.aerosol = aerosol;
  out.ozone = ozone;
  out.sulfate = sulfate;
}

function coefficients(air: Atmosphere) {
  return SPECTRUM.map(s => ({
    ...s,
    ozone: s.ozone * air.ozoneDU,
    aerosol: air.aerosolDepth * s.wavelength ** -air.angstrom,
    sulfate: s.sulfate * air.sulfateDepth,
  }));
}
type Band = ReturnType<typeof coefficients>[number];

function transmission(c: Columns, b: Band): number {
  if (c.visible === 0) return 0;
  return c.visible * Math.exp(-(c.rayleigh * b.rayleigh + c.aerosol * b.aerosol
    + c.ozone * b.ozone + c.sulfate * b.sulfate));
}

export function sunlight(air: Atmosphere, altitudeKm: number): Rgb {
  const path = columns();
  solarPath(altitudeKm, Math.sin(air.elevation * DEG), path);
  let r = 0, g = 0, b = 0;
  for (const band of coefficients(air)) {
    const t = transmission(path, band);
    r += t * band.r;
    g += t * band.g;
    b += t * band.b;
  }
  return [Math.max(0, r), Math.max(0, g), Math.max(0, b)];
}

export const SPECTRAL_COUNT = BANDS.length;

// Preserve signed XYZ-derived weights until the limb mask has been applied
// at each wavelength. Averaging the visible wavelengths in RGB first would
// erase the colour change when only one part of the spectrum clears the sea.
export function packSunlight(air: Atmosphere, output: Float32Array, offset: number) {
  const path = columns();
  solarPath(0, Math.sin(Math.max(-0.57, air.elevation) * DEG), path);
  // The refracted disc itself supplies geometric visibility. Extinction
  // varies slowly enough to share a single near-centre chord across it.
  path.visible = 1;
  let red = 0, green = 0, blue = 0;
  for (const b of coefficients(air)) {
    const t = transmission(path, b);
    output.set([b.r * t, b.g * t, b.b * t, dispersion(b.nm)], offset);
    offset += 4;
    red += b.r * t;
    green += b.g * t;
    blue += b.b * t;
  }
  return [Math.max(0, red), Math.max(0, green), Math.max(0, blue)] as const;
}

// At grazing angles the sun can still illuminate high ice hundreds of km
// beyond the observer's terminator. Integrate both legs *before* going to
// RGB. This also reddens white cloud tops seen through a long marine column.
export const CLOUD_ROWS = 9;
export function cloudLight(
  air: Atmosphere, altitude: number, gain: number, output: Float32Array, offset: number,
  kind: "opaque" | "pearl" | "silver" = "opaque",
) {
  const bands = coefficients(air);
  const view = columns();
  const source = columns();
  view.visible = 1;
  for (let row = 0; row < CLOUD_ROWS; ++row) {
    const y = (row / (CLOUD_ROWS - 1)) ** 2;
    const along = R * y;
    view.rayleigh = view.aerosol = view.sulfate = view.ozone = 0;
    let distance = 0;
    for (const layer of layers) {
      const height = Math.min(altitude, layer.h + 0.5 * layer.dz);
      const far = Math.sqrt(along * along + height * (2 * R + height)) - along;
      const length = far - distance;
      view.rayleigh += layer.rayleigh * length;
      view.aerosol += layer.aerosol * length;
      view.sulfate += layer.sulfate * length;
      view.ozone += layer.ozone * length;
      distance = far;
      if (height === altitude) break;
    }
    // Solar meridian approximation, attenuated away from the sun in the shader.
    const parallax = Math.asin(distance * Math.sqrt(1 - y * y) / (R + altitude));
    solarPath(altitude, Math.sin(air.elevation * DEG + parallax), source);
    // At grazing incidence the finite shell bounds the slant optical depth.
    const slant = (R + altitude) / (along + distance);
    const mu = Math.cos(Math.asin(y) - air.elevation * DEG);
    const a = Math.sqrt(Math.sqrt(0.5 * (1 - mu))) * (PHASE_COUNT - 1);
    const bin = Math.min(PHASE_COUNT - 2, Math.floor(a));
    let r = 0, g = 0, b = 0, visible = 0;
    for (const band of bands) {
      const through = transmission(view, band);
      let beam = through * transmission(source, band);
      if (kind === "silver") {
        // A 1 km noctilucent layer centred at 82 km with τ550 = 10⁻⁴.
        // Integrate wavelength-dependent scattering *and* both atmospheric
        // paths. Ozone filters much of the orange from the grazing sunlight.
        const { phase, efficiency } = polarBand(band.nm).silver;
        const p = phase[bin]! + (phase[bin + 1]! - phase[bin]!) * (a - bin);
        beam *= 1e-4 * slant * p * efficiency / (4 * Math.PI * polarBand(550).silver.efficiency);
      } else if (kind === "pearl") {
        // Thin stratospheric ice. Factor out the highly structured forward
        // phase to evaluate it from the actual angle and size at the pixel.
        const tau = 0.009 * slant * polarBand(band.nm).pearl.efficiency / polarBand(550).pearl.efficiency;
        beam *= -Math.expm1(-tau) / (4 * Math.PI);
      }
      r += beam * band.r;
      g += beam * band.g;
      b += beam * band.b;
      visible += through * (0.2126 * band.r + 0.7152 * band.g + 0.0722 * band.b);
    }
    // Store radiance with a soft shoulder and the surviving contrast. The
    // unresolved foreground scattering comes from the sky behind the layer.
    const contrast = Math.sqrt(Math.max(0, visible));
    const scale = kind === "opaque" ? gain / (0.04 + contrast + 0.26 * Math.max(0, r) * gain) : gain;
    const i = offset + 4 * row;
    output[i] = Math.max(0, r) * scale;
    output[i + 1] = Math.max(0, g) * scale;
    output[i + 2] = Math.max(0, b) * scale;
    output[i + 3] = contrast;
  }
}

const polarCache = new Map<number, ReturnType<typeof polarParticles>>();
function polarBand(nm: number) {
  const cached = polarCache.get(nm);
  if (cached) return cached;
  const ice = polarParticles(nm);
  polarCache.set(nm, ice);
  return ice;
}

let iris: Float32Array | undefined;
export function pearlPhases() {
  if (iris) return iris;
  iris = new Float32Array(4 * PEARL_SAMPLES);
  for (let i = 0; i < PEARL_SAMPLES; ++i) {
    let r = 0, g = 0, b = 0;
    for (const band of SPECTRUM) {
      const phase = polarBand(band.nm).pearl.phase[i]!;
      r += band.r * phase;
      g += band.g * phase;
      b += band.b * phase;
    }
    iris.set([Math.max(0, r), Math.max(0, g), Math.max(0, b)], 4 * i);
  }
  return iris;
}

// The camera usually looks within 20° of the horizon. Concentrate angular
// samples there and near the sun. Evaluate the narrow aureole per pixel.
export const SKY_ROWS = 17;
export const SKY_COLUMNS = 5;
export const SKY_STRIDE = SKY_COLUMNS + 1;
export const SKY_SIZE = SKY_ROWS * SKY_STRIDE * 4;

/** Build the immutable sphere solutions during GPU startup. Offscreen callers
 * can also use solve() directly and populate the cache synchronously. */
export async function prepareTwilight(keepGoing: () => Promise<boolean>) {
  for (let i = 0; i < BANDS.length; ++i) {
    if (i % 3 === 0 && !(await keepGoing())) return false;
    particlePhases(BANDS[i]![0]);
    polarBand(BANDS[i]![0]);
  }
  return true;
}

// Factor the narrow aureole out of the azimuth table. The 102 unused alpha
// components hold 34 RGB angular samples without another mobile uniform array.
// Ångström slope is a proxy for the share of fine particles, not a size fit.
function packAureole(bands: Band[], angstrom: number, output: Float32Array, start: number) {
  const fineShare = smooth(0, 1.9, angstrom);
  let red = 0, green = 0, blue = 0;
  for (const band of bands) {
    red += band.r * band.aerosol;
    green += band.g * band.aerosol;
    blue += band.b * band.aerosol;
  }
  for (let i = 0; i < PHASE_COUNT; ++i) {
    let r = 0, g = 0, b = 0;
    for (const band of bands) {
      const { fine, salt } = particlePhases(band.nm);
      const p = band.aerosol * (fineShare * fine[i]! + (1 - fineShare) * salt[i]!);
      r += p * band.r;
      g += p * band.g;
      b += p * band.b;
    }
    const index = start + i * 12 + 3;
    output[index] = red > 0 ? Math.max(0, r / red) : 0;
    output[index + 4] = green > 0 ? Math.max(0, g / green) : 0;
    output[index + 8] = blue > 0 ? Math.max(0, b / blue) : 0;
  }
}

const directions = Array.from({ length: SKY_ROWS }, (_, row) => {
  const y = (row / (SKY_ROWS - 1)) ** 2;
  let near = 0;
  const samples = layers.map(layer => {
    const far = Math.sqrt((R * y) ** 2 + layer.outer2 - R * R) - R * y;
    const ds = far - near;
    const t = (near + far) * 0.5;
    const radius = Math.sqrt(R * R + t * (t + 2 * R * y));
    near = far;
    return { ds, t, radius };
  });
  return { y, horizontal: Math.sqrt(1 - y * y), samples };
});

const CELLS = layers.length * BANDS.length;

// The nearly horizontal part of the incident hemisphere is important after
// sunset. A vertical column alone misses sunlit air on the far side of the
// terminator. Quadrature in this strip is uniform in sine of elevation.
const GRAZING = 0.16;
const grazingPaths = layers.map(({ h }) => [-GRAZING / 2, GRAZING / 2].map(y => {
  const radius = R + h;
  const along = radius * y;
  const impact = radius * radius - along * along;
  const ground = along < 0 && impact <= R * R ? -along - Math.sqrt(R * R - impact) : Infinity;
  const intersections: number[] = [];
  for (const height of ALTITUDES) {
    const d = (R + height) ** 2 - impact;
    if (d <= 0) continue;
    const half = Math.sqrt(d);
    for (const t of [-along - half, -along + half]) {
      if (t > 0 && t <= ground) intersections.push(t);
    }
  }
  intersections.sort((a, b) => a - b);
  let start = 0;
  const segments = intersections.map(end => {
    const t = 0.5 * (start + end);
    const ds = end - start;
    start = end;
    const r = Math.sqrt(radius * radius + t * (2 * along + t));
    const layer = layers.findIndex(l => l.outer2 >= r * r);
    return { layer, h: r - R, ds, origin: radius / r, offset: t / r };
  });
  return { y, segments };
}));

/**
 * One solver per scene. Reuse all large scratch buffers. The direct term
 * resolves full slant paths. Two-stream diffuse transport gets a spherical
 * correction for the first bounce. Later orders stay local to the column.
 */
export class SkySolver {
  private readonly scatter = new Float64Array(CELLS);
  private readonly extinct = new Float64Array(CELLS);
  private readonly attenuation = new Float64Array(CELLS);
  private readonly source = new Float64Array(CELLS);
  private readonly diffuse = new Float64Array(CELLS);
  private readonly grazing = new Float64Array(CELLS);
  private readonly through = new Float64Array(BANDS.length);
  private readonly view = new Float64Array(CELLS);
  private readonly sulfate = new Float64Array(BANDS.length);
  private readonly path = columns();

  private horizonLight(bands: Band[], sunY: number) {
    this.grazing.fill(0);
    const horizontal = Math.sqrt((1 - sunY * sunY) * (1 - GRAZING * GRAZING / 4));
    for (let i = 0; i < grazingPaths.length; ++i) {
      for (const { y, segments } of grazingPaths[i]!) {
        // Six azimuths, paired by symmetry about the solar meridian.
        for (let a = 0; a < 4; ++a) {
          const mu = y * sunY + horizontal * Math.cos(a * Math.PI / 3);
          const weight = (a === 0 || a === 3 ? 1 : 2) / 12;
          const phase = 0.75 * (1 + mu * mu);
          this.through.fill(1);
          for (const step of segments) {
            solarPath(step.h, step.origin * sunY + step.offset * mu, this.path);
            const l = layers[step.layer]!;
            for (let k = 0; k < bands.length; ++k) {
              const b = bands[k]!;
              const j = step.layer * bands.length + k;
              const sigma = this.extinct[j]!;
              const t = this.through[k]!;
              const next = t * Math.exp(-sigma * step.ds);
              this.through[k] = next;
              if (this.path.visible === 0) continue;
              // Treat the unresolved aerosol lobe as diffuse on this bounce.
              const scatter = this.scatter[j]! + (phase - 1) * l.rayleigh * b.rayleigh;
              const dest = i * bands.length + k;
              this.grazing[dest] = this.grazing[dest]! +
                weight * (t - next) * scatter / sigma * transmission(this.path, b);
            }
          }
        }
      }
    }
  }

  private illuminate(bands: Band[], sunY: number) {
    this.diffuse.fill(0);
    for (let i = 0; i < layers.length; ++i) {
      const l = layers[i]!;
      solarPath(l.h, sunY, this.path);
      for (let k = 0; k < bands.length; ++k) {
        const b = bands[k]!;
        const j = i * bands.length + k;
        const haze = l.aerosol * b.aerosol;
        const elastic = l.rayleigh * b.rayleigh + l.sulfate * b.sulfate;
        const extinction = elastic + haze + l.ozone * b.ozone;
        this.extinct[j] = extinction;
        this.scatter[j] = elastic + 0.94 * haze;
        this.attenuation[j] = 1 - Math.exp(-Math.sqrt(3) * l.dz * extinction);
        this.source[j] = transmission(this.path, b);
      }
    }
    this.horizonLight(bands, sunY);
    for (let order = 1; order <= 3; ++order) {
      for (let k = 0; k < bands.length; ++k) {
        let down = 0;
        for (let j = CELLS - bands.length + k; j >= 0; j -= bands.length) {
          const local = this.source[j]! * this.scatter[j]! / this.extinct[j]!;
          const delta = (local - down) * this.attenuation[j]!;
          this.view[j] = (down + delta * 0.5) * 0.5;
          down += delta;
        }
        let up = down * 0.06; // diffuse marine albedo
        for (let j = k; j < CELLS; j += bands.length) {
          const local = this.source[j]! * this.scatter[j]! / this.extinct[j]!;
          const delta = (local - up) * this.attenuation[j]!;
          const vertical = this.view[j]! + (up + delta * 0.5) * 0.5;
          const mean = order === 1 ? vertical + GRAZING * (this.grazing[j]! - vertical) : vertical;
          this.diffuse[j] = this.diffuse[j]! + mean;
          this.source[j] = mean;
          up += delta;
        }
      }
    }
  }

  solve(air: Atmosphere, output: Float32Array, offset = 0): void {
    const bands = coefficients(air);
    const sunY = Math.sin(air.elevation * DEG);
    const sunX = Math.cos(air.elevation * DEG);
    this.illuminate(bands, sunY);
    packAureole(bands, air.angstrom, output, offset);
    for (let row = 0; row < SKY_ROWS; ++row) {
      const ray = directions[row]!;
      // Analytic Beer integral per constant-density segment, shared by azimuth.
      for (let k = 0; k < bands.length; ++k) {
        let through = 1;
        for (let i = 0; i < layers.length; ++i) {
          const j = i * bands.length + k;
          const sigma = this.extinct[j]!;
          const next = through * Math.exp(-sigma * ray.samples[i]!.ds);
          this.view[j] = (through - next) / sigma;
          through = next;
        }
      }
      const start = offset + row * SKY_STRIDE * 4;
      for (let col = 0; col < SKY_COLUMNS; ++col) {
        const cosAz = 1 - 2 * (col / (SKY_COLUMNS - 1)) ** 2;
        const mu = ray.y * sunY + ray.horizontal * sunX * cosAz;
        const molecular = 0.75 * (1 + mu * mu);
        const q = Math.sqrt(Math.sqrt(Math.max(0, (1 - mu) * 0.5))) * (PHASE_COUNT - 1);
        const index = Math.min(PHASE_COUNT - 2, Math.floor(q));
        for (let k = 0; k < bands.length; ++k) {
          const phase = particlePhases(bands[k]!.nm).sulfate;
          this.sulfate[k] = phase[index]! + (phase[index + 1]! - phase[index]!) * (q - index);
        }
        let r = 0, g = 0, b = 0, ar = 0, ag = 0, ab = 0;
        for (let i = 0; i < layers.length; ++i) {
          const l = layers[i]!;
          const { t, radius } = ray.samples[i]!;
          solarPath(radius - R, (R * sunY + t * mu) / radius, this.path);
          for (let k = 0; k < bands.length; ++k) {
            const band = bands[k]!;
            const j = i * bands.length + k;
            const direct = transmission(this.path, band);
            const single = molecular * l.rayleigh * band.rayleigh + this.sulfate[k]! * l.sulfate * band.sulfate;
            const light = this.view[j]! * (direct * single + this.diffuse[j]! * this.scatter[j]!);
            r += light * band.r;
            g += light * band.g;
            b += light * band.b;
            // Near-field aerosols have short paths. Use the solar meridian
            // column for their narrow, strongly forward-scattering lobe.
            if (col === 0) {
              const mie = this.view[j]! * direct * 0.94 * l.aerosol * band.aerosol;
              ar += mie * band.r;
              ag += mie * band.g;
              ab += mie * band.b;
            }
          }
        }
        const idx = start + col * 4;
        const scale = 1 / (4 * Math.PI);
        output[idx] = Math.max(0, r) * scale;
        output[idx + 1] = Math.max(0, g) * scale;
        output[idx + 2] = Math.max(0, b) * scale;
        if (col === 0) {
          output[start + SKY_COLUMNS * 4] = Math.max(0, ar) * scale;
          output[start + SKY_COLUMNS * 4 + 1] = Math.max(0, ag) * scale;
          output[start + SKY_COLUMNS * 4 + 2] = Math.max(0, ab) * scale;
        }
      }
    }
  }
}
