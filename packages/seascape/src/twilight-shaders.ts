// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { PEARL_CHORD, PEARL_SAMPLES, PHASE_COUNT } from "./twilight-particles.js";
import { ANGLE_COUNT, ANGLE_SCALE, ANGLE_STEP } from "./twilight-refraction.js";
import { CLOUD_ROWS, SPECTRAL_COUNT, SUN_RADIUS } from "./twilight-atmosphere.js";
import { ANGLE_OFFSET, CLOUD_OFFSET, PEARL_OFFSET, POLAR_OFFSET, SUN_OFFSET, SKY_COLUMNS, SKY_HEADER, SKY_ROWS, SKY_STRIDE } from "./twilight.js";

// Both renderers sample the same spectral table. The cloud trace needs
// only the header when the full resolution sky is shaded separately.
export const FOLDED_RAY_WGSL = /* wgsl */ `
// A rotating elliptical front with a small third angular harmonic. The
// metric remains homogeneous along a radius, so the caustic and the
// deflected ray use the same radial derivative even as the axes change.
fn lensRadius(p: vec2<f32>, axes: vec4<f32>) -> f32 {
  let u = dot(p, axes.xy) * axes.z;
  let v = p.y * axes.x - p.x * axes.y;
  let r2 = u*u + v*v;
  return sqrt(r2) + axes.w * v * (3.0*u*u - v*v) / max(r2, 1e-8);
}

// A travelling bend in angular space. Protect the horizon and the centre
// of the solar image. The foreground never goes through this transform.
fn foldedRay(v: vec3<f32>, star: vec3<f32>, wave: vec4<f32>, axes: vec4<f32>) -> vec3<f32> {
  if (wave.x == 0.0 || v.y <= 0.0 || dot(v, star) <= 0.45) { return v; }
  let side = normalize(vec3<f32>(-star.z, 0.0, star.x));
  let p = vec2<f32>(dot(v, side), v.y - max(0.09, star.y));
  let r = lensRadius(p, axes);
  let q = (r - wave.y) * 14.0;
  let front = exp(-q * q);
  let core = exp(-10.0 * r * r);
  let k = wave.x * smoothstep(0.45, 0.8, dot(v, star)) * smoothstep(0.0, 0.12, v.y) * smoothstep(0.01, 0.08, distance(v, star));
  let angle = k * (0.57 * core - 0.225 * front);
  let c = cos(angle);
  let s = sin(angle);
  let delta = vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y) * (1.0 + k * 0.49 * front) - p;
  let lift = delta.y / (1.0 - min(0.0, delta.y) / max(v.y, 0.0001));
  return normalize(v + side * delta.x + vec3<f32>(0.0, lift, 0.0));
}
`;

export const TWILIGHT_SKY_WGSL = /* wgsl */ `
${FOLDED_RAY_WGSL}
// The one fictional optical element. Radial magnification reaches a fold
// where d[r(1+k exp(-q²))]/dr approaches zero. Spread that caustic across
// the three camera bands to give the travelling front a prismatic edge.
fn foldCaustic(v: vec3<f32>, star: vec3<f32>, wave: vec4<f32>) -> vec3<f32> {
  if (wave.x == 0.0 || v.y <= 0.0 || dot(v, star) <= 0.45) { return vec3<f32>(0.0); }
  let side = normalize(vec3<f32>(-star.z, 0.0, star.x));
  let p = vec2<f32>(dot(v, side), v.y - max(0.09, star.y));
  let r = lensRadius(p, u.tw[9]);
  let k = wave.x * smoothstep(0.45, 0.8, dot(v, star)) * smoothstep(0.0, 0.12, v.y) * smoothstep(0.01, 0.08, distance(v, star));
  let q = vec3<f32>((r - wave.y) * 14.0) + vec3<f32>(-0.043, 0.0, 0.056);
  let gradient = vec3<f32>(1.0) + 0.49 * k * exp(-q * q) * (vec3<f32>(1.0) - 28.0 * r * q);
  let caustic = 0.67 / (vec3<f32>(1.0) + 82.0 * gradient * gradient) + 0.16 * exp(-gradient * gradient * 4.5);
  return k * k * caustic;
}

fn rayBending(i: i32) -> vec2<f32> {
  let pair = u.tw[${ANGLE_OFFSET} + i / 2];
  if (i % 2 == 0) { return pair.xy; }
  return pair.zw;
}

// Integrate the projected solar image across the pixel. An inferior
// mirage can put *two* altitudes of the same limb above the horizon. Use
// four vertical sub-rays and analytic horizontal chord coverage. Restrict
// the spectral loop to the handful of pixels close to the visible disc.
fn solarImage(d: vec3<f32>, star: vec3<f32>, pixel: f32) -> vec3<f32> {
  let x = dot(d, normalize(vec3<f32>(-star.z, 0.0, star.x)));
  let y = asin(clamp(d.y, 0.0, 1.0));
  let source = u.tw[${ANGLE_OFFSET + (ANGLE_COUNT - 1) / 2}].zw;
  var energy = vec3<f32>(0.0);
  for (var j = 0; j < 4; j++) {
    let angle = max(0.0, y + (0.25 * f32(j) - 0.375) * pixel);
    let row = min(${ANGLE_COUNT - 1}.0, log(1.0 + angle / ${ANGLE_SCALE}) / ${ANGLE_STEP});
    let i = min(i32(row), ${ANGLE_COUNT - 2});
    let bend = mix(rayBending(i), rayBending(i+1), row - f32(i));
    for (var k = 0; k < ${SPECTRAL_COUNT}; k++) {
      let band = u.tw[${SUN_OFFSET} + k];
      let dy = bend.x + band.w * bend.y - source.x;
      let chord = sqrt(max(0.0, ${SUN_RADIUS} * ${SUN_RADIUS} - dy * dy));
      let visible = max(0.0, min(x + 0.5 * pixel, chord) - max(x - 0.5 * pixel, -chord));
      let limb = 0.48 + 0.52 * sqrt(max(0.0, chord * chord - x * x)) / ${SUN_RADIUS};
      energy += band.rgb * (visible * limb);
    }
  }
  return max(energy, vec3<f32>(0.0)) * (0.25 * source.y / pixel);
}

// Bilinear lookup in sqrt(sin elevation) and half-angle chord length.
// A separate aerosol term keeps the solar aureole sharp at this resolution.
fn twilightSky(ray: vec3<f32>, disc: bool, pixelAngle: f32) -> vec3<f32> {
  let star = u.tw[0].xyz;
  let d = foldedRay(ray, star, u.tw[7], u.tw[9]);
  let y = clamp(d.y, 0.0, 1.0);
  let cosAz = dot(d.xz, star.xz) / max(length(d.xz) * length(star.xz), 0.0001);
  let uv = sqrt(clamp(vec2<f32>(0.5 - 0.5 * cosAz, y), vec2<f32>(0.0), vec2<f32>(1.0))) * vec2<f32>(${SKY_COLUMNS - 1}.0, ${SKY_ROWS - 1}.0);
  let cell = min(vec2<i32>(uv), vec2<i32>(${SKY_COLUMNS - 2}, ${SKY_ROWS - 2}));
  let f = uv - vec2<f32>(cell);
  let j = ${SKY_HEADER} + cell.y * ${SKY_STRIDE};
  let i = j + cell.x;
  let n = i + ${SKY_STRIDE};
  var sky = mix(mix(u.tw[i].rgb, u.tw[i+1].rgb, f.x), mix(u.tw[n].rgb, u.tw[n+1].rgb, f.x), f.y);
  let aerosol = mix(u.tw[j+${SKY_COLUMNS}].rgb, u.tw[j+${SKY_COLUMNS + SKY_STRIDE}].rgb, f.y);
  let a = sqrt(clamp(0.5 * length(d - star), 0.0, 1.0)) * ${PHASE_COUNT - 1}.0;
  let bin = min(i32(a), ${PHASE_COUNT - 2});
  let first = ${SKY_HEADER} + 3 * bin;
  let nearPhase = vec3<f32>(u.tw[first].w, u.tw[first+1].w, u.tw[first+2].w);
  let farPhase = vec3<f32>(u.tw[first+3].w, u.tw[first+4].w, u.tw[first+5].w);
  sky += aerosol * mix(nearPhase, farPhase, a - f32(bin));

  let radius = distance(d, star);
  let bloom = 0.82 * exp(-radius * 37.0) + 1.7 * exp(-radius * 132.0);
  sky += u.tw[1].rgb * u.tw[1].w * bloom;
  if (disc && radius < 0.012 && d.y >= 0.0) {
    sky += solarImage(d, star, max(pixelAngle, 0.0001));
  }
  let prism = foldCaustic(ray, star, u.tw[7]);
  sky += prism * (u.tw[4].rgb + u.tw[5].rgb + sky * 0.48);
  // Residual achromatic glare from the intensely bright centre of the disc.
  let glare = 0.064 * max(0.0, max(sky.r, sky.g) - 2.8);
  return sky + vec3<f32>(glare);
}
`;

export const TWILIGHT_CLOUD_WGSL = /* wgsl */ `
${FOLDED_RAY_WGSL}
// Jendersie & d'Eon's HG + Draine droplet fit, in units of 1/(4π).
// Soften the subpixel forward spike for a finite sun.
fn dropletPhase(mu: f32, fit: vec4<f32>) -> f32 {
  let a = fit.z;
  let draine = forwardPhase(mu, fit.y) * (1.0 + a * mu * mu) / (1.0 + a * (1.0 + 2.0 * fit.y * fit.y) / 3.0);
  let fwd = forwardPhase(min(mu, 0.9997), fit.x);
  return min(46.0, mix(fwd, draine, fit.w));
}

// A slowly travelling humidity field opens new clearings without swapping
// the volume or relighting millions of voxels on every frame. Decrease the
// path optical depth along with the liquid fraction in the trace.
fn dryAir(p: vec3<f32>) -> f32 {
  let w = tu.tw[7].zw;
  let street = sin(0.43 * p.x + 0.67 * p.z + 1.8 * w.x + 3.0 * w.y);
  let eddy = sin(0.85 * p.x + 0.41 * p.z + 2.4 * w.x) * 0.12
             + cos(0.28 * p.x - 0.93 * p.z + 0.5 * p.y + 3.2 * w.y) * 0.087;
  let nearRow = (1.0 - smoothstep(-3.0, -0.95, p.z)) * (1.0 - smoothstep(2.8, 4.9, abs(p.x)));
  let gap = nearRow * (0.07 + 0.56 * smoothstep(-0.6, 0.98, w.y));
  return clamp(0.59 - tu.tw[2].w + eddy + 0.16 * street + gap, 0.0, 0.76);
}

// Trace a falling parcel back to its source at cloud base. A linear
// vertical shear gives a quadratic downwind displacement. Use the same
// updraft and wet core as the volume, with narrow streaks inside each core.
fn showerStrength(wind: f32) -> f32 {
  let water = 0.42 * tu.tw[2].w + 0.58 * tu.tw[4].w;
  return smoothstep(0.36, 0.49, water) * (0.54 + 0.46 * smoothstep(-0.25, 0.75, -tu.tw[7].w) - 0.28 * wind);
}

fn fallSource(p: vec3<f32>) -> vec3<f32> {
  let fall = max(0.0, 0.91 - p.y);
  let shear = 0.23 + 0.52 * tu.tw[7].z;
  return vec3<f32>(p.x - (0.54 + shear * fall) * fall, 1.16, p.z + 0.2 * fall);
}

// In air with a linearly increasing saturation deficit, D² falls
// approximately linearly with distance *squared*. The scattering cross
// section follows D² until the drops disappear, here above the ocean.
fn virga(q: vec3<f32>, height: f32, core: f32, seconds: f32) -> f32 {
  let wet = smoothstep(0.44, 0.74, core - 0.84 * dryAir(q));
  if (wet == 0.0) { return 0.0; }
  let uvw = q * vec3<f32>(0.083, 0.05, 0.013) - vec3<f32>(0.0037, 0.0, 0.0014) * seconds;
  let shaft = noise3(uvw);
  let fine = noise3(uvw * vec3<f32>(6.9, 0.69, 1.14) + 0.19 * shaft.rrg);
  let streak = 0.54 * shaft.r + 0.46 * fine.r;
  let fall = max(0.0, 0.91 - height);
  let fraction = fall / max(0.06, min(0.88, 1.77 * streak - 0.44 + 0.26 * shaft.g));
  return wet * smoothstep(0.44, 0.666, streak) * max(0.0, 1.0 - fraction*fraction)
    * (1.0 - smoothstep(0.85, 1.08, height));
}

fn coastalMist(sum: vec3<f32>, through: f32, travel: f32, mu: f32) -> vec3<f32> {
  let depth = max(0.0, travel - 4.0) * (0.003 + 0.14 * tu.tw[3].w);
  let towardSun = pow(max(0.0, mu), 13.0);
  let light = tu.tw[4].rgb * (0.47 + 0.44 * towardSun) + tu.tw[1].rgb * tu.tw[1].w * towardSun * 0.88;
  return mix(sum, light * (1.0 - through), 1.0 - exp(-depth));
}

// Optically thin ice above the cirrus. The two seasons use different
// spherical shells, particle spectra, and internal gravity waves.
fn polarLayer(d: vec3<f32>, seconds: f32, pixelAngle: f32, row: i32, f: f32) -> vec3<f32> {
  let mode = tu.tw[${POLAR_OFFSET}].w;
  if (mode == 0.0) { return vec3<f32>(0.0); }
  let i = ${POLAR_OFFSET} + row;
  let beam = mix(tu.tw[i].rgb, tu.tw[i+1].rgb, f);
  let y = max(d.y, 0.0);
  if (mode > 0.0) {
    // Water vapour passing through an almost stationary mountain wave
    // condenses near each crest. Crystals grow downwind of the leading edge.
    let t = 44.0 / (y + sqrt(y*y + 44.0 / 6371.0));
    let loc = t * d.xz;
    let p = vec3<f32>(0.0036 * loc.x, 0.0045 * loc.y, 0.16 + seconds * 0.00037);
    let air = noise3(p);
    let moisture = noise3(2.87 * p + 0.18 * air.rrg - seconds * vec3<f32>(0.0013, 0.0, 0.0));
    let contour = p * vec3<f32>(6.7, 19.3, 3.23) + 0.28 * moisture.rgr;
    let wisp = noise3(contour);
    let tail = noise3(contour * vec3<f32>(2.56, 2.46, 1.17) + 0.19 * wisp.rgr);
    let crest = 0.045 * loc.x - 0.17 * loc.y + 3.62 * air.r + 0.8 * moisture.r + 0.73 * wisp.g;
    let lift = sin(crest) + 0.24 * sin(2.64 * crest + 3.5 * moisture.g);
    let edge = 0.067 * (wisp.g - 0.5) + 0.047 * (tail.r - 0.5);
    let cloud = smoothstep(0.514, 0.64, 0.63 * air.g + 0.37 * moisture.r + 0.135 * lift + edge);
    // Scale the forward diffraction pattern by particle radius, using
    // 1.05 µm as the reference. Broader crystal populations wash out colour.
    let growth = 1.01 - 0.18 * cos(crest) + 0.37 * (air.r - 0.5) + 0.23 * (moisture.r - 0.5) + 1.4 * edge;
    let angle = distance(d, tu.tw[0].xyz) * growth;
    let a = min(1.0, angle / ${PEARL_CHORD}) * ${PEARL_SAMPLES - 1}.0;
    let j = min(i32(a), ${PEARL_SAMPLES - 2});
    let n = ${PEARL_OFFSET} + j;
    let phase = mix(tu.tw[n].rgb, tu.tw[n+1].rgb, a - f32(j));
    let fade = (1.0 - smoothstep(0.69, 0.88, angle)) * smoothstep(0.012, 0.125, y);
    return beam * phase * (cloud * growth * growth * fade * mode);
  }

  // Summer noctilucent ice. Superpose longer gravity waves and much
  // finer transverse ripples, attenuating each unresolved spatial band.
  let grazing = sqrt(y*y + 164.0 / 6371.0);
  let distanceKm = 164.0 / (y + grazing);
  let footprint = pixelAngle * distanceKm / grazing;
  let pos = d.xz * distanceKm + seconds * vec2<f32>(-0.29, 0.071);
  let p = vec3<f32>(0.0015 * pos.x + 0.00045 * pos.y, 0.00241 * pos.y - 0.00057 * pos.x, 0.27 + 0.00042 * seconds);
  let sheet = noise3(p);
  let curl = p + 0.114 * (sheet.rrg - 0.5);
  let air = noise3(curl * vec3<f32>(2.3, 3.46, 1.21));
  let wake = vec3<f32>(4.6 * curl.x, 13.8 * curl.y + 0.35 * air.r + 0.13 * air.g, 2.2 * curl.z);
  let edge = noise3(wake);
  let filaments = noise3(wake * vec3<f32>(1.89, 2.46, 1.78) + 0.11 * edge.rrg);
  let band = 0.16 * sin(16.2 * curl.x + 32.0 * curl.y + 5.8 * air.g);
  let wave = 0.67 * cos(24.4 * wake.y + 3.85 * edge.g) + 0.33 * sin(31.7 * wake.y + 3.14 * edge.r);
  let waves = band * (1.0 - smoothstep(2.2, 9.2, footprint));
  let ripples = wave * (1.0 - smoothstep(0.56, 3.4, footprint));
  let brush = mix(0.5, filaments.r, 1.0 - smoothstep(0.92, 4.4, footprint));
  let structure = 0.22 * sheet.r + 0.24 * air.r + 0.09 * air.g + 0.24 * edge.r + 0.21 * brush;
  let brightness = smoothstep(0.411, 0.704, structure + 0.18 * waves + 0.022 * ripples);
  return beam * ((0.035 + 0.78 * brightness) * -mode * smoothstep(0.012, 0.085, y));
}

// Ice optics. For the 60° prism, cos(2 asin(n/2) − π/3) at three
// visible wavelengths. The minimum deflection is a sharp inner edge.
// The two transmitted branches merge there. Allow a wider exterior
// tail, broadened by the solar disc and the spread of crystal tilts.
fn iceOptics(d: vec3<f32>, mu: f32, ice: f32) -> vec3<f32> {
  let star = tu.tw[0].xyz;
  let edge = vec3<f32>(0.9295, 0.92774, 0.92474) - vec3<f32>(mu);
  let onset = smoothstep(vec3<f32>(-0.0035), vec3<f32>(0.0035), edge);
  let outside = max(vec3<f32>(0.0), edge);
  let halo = onset * exp(-outside * 53.0);
  let plates = tu.tw[6].w;
  // A thin sheet can span the gaps between visible fallstreaks. Both
  // legs of the optical path still include the extinction to this height.
  let veil = (0.26 + 0.74 * ice) * plates * plates;
  let density = 0.13 * ice * ice + 0.74 * veil;
  let visible = smoothstep(-0.034, 0.018, star.y);
  let randomPrisms = halo * (density * visible);
  if (plates < 0.01) { return randomPrisms; }

  // A horizontal plate refracts at the solar elevation. The effective
  // index sqrt(n² − sin² h)/cos h shifts the caustic slightly outward.
  // Expand its cosine through second order for |h| < 5°.
  let altitude = d.y - star.y;
  let plate = edge - vec3<f32>(0.064 * star.y * star.y);
  let parhelion = smoothstep(vec3<f32>(-0.0018), vec3<f32>(0.0018), plate)
    * exp(-max(vec3<f32>(0.0), plate) * 67.0) * exp(-2600.0 * altitude * altitude);

  // Reflection off a basal face requires the normal along star − d.
  // Integrate a Gaussian spread of plate slopes (~2° per axis) with
  // the finite solar image. A pillar can outlive direct sunlight.
  let width = abs(d.x * star.z - d.z * star.x);
  let tilt = 0.5 * (d.y + star.y);
  let variance = 0.00137;
  let blur = 0.000009 + altitude * altitude * variance;
  let pillar = exp(-0.5 * (width*width / blur + tilt*tilt / variance));
  return randomPrisms + veil * (10.0 * visible * parhelion + vec3<f32>(5.6 * pillar));
}

// Thin upper layers use curved shell intersections. Every frequency is
// anchored in km, so cloudlets foreshorten and move independently of orbit.
fn upperLayers(d: vec3<f32>, seconds: f32, pixelAngle: f32) -> vec4<f32> {
  let y = clamp(d.y, 0.0, 1.0);
  if (y <= 0.003) { return vec4<f32>(0.0, 0.0, 0.0, 1.0); }
  let iceKm = 21.0 / (y + sqrt(y*y + 21.0 / 6371.0));
  let midKm = 11.6 / (y + sqrt(y*y + 11.6 / 6371.0));
  let mu = clamp(dot(d, tu.tw[0].xyz), 0.0, 1.0);
  let row = sqrt(y) * ${CLOUD_ROWS - 1}.0;
  let cell = min(i32(row), ${CLOUD_ROWS - 2});
  let m = ${CLOUD_OFFSET} + cell;
  let i = ${CLOUD_OFFSET + CLOUD_ROWS} + cell;
  let f = row - f32(cell);
  let solarI = mix(tu.tw[i], tu.tw[i+1], f);
  let solarM = mix(tu.tw[m], tu.tw[m+1], f);

  // Cirrus fallstreaks. Curl the high-altitude wind before adding fine,
  // wind-aligned strands. Let each altitude shear on its own clock.
  // The slant footprint grows like 1/sin²(elevation) until Earth's
  // curvature takes over. Average unresolved octaves before thresholding
  // to keep a moving front from pulling dotted lines out of the horizon.
  let pixel = midKm * pixelAngle * (1.0 + abs(tu.tw[7].x)) / sqrt(y*y + 11.6 / 6371.0);
  let edge = 1.0 - smoothstep(0.054, 0.31, pixel);
  let medium = 1.0 - smoothstep(0.14, 0.79, pixel);
  let coarse = 1.0 - smoothstep(0.44, 2.31, pixel);
  // Think of the common wind as the drift of the generating cells. Slower
  // crystals cross more shear while settling and leave longer, curved tails.
  let air = d.xz * iceKm + seconds * vec2<f32>(-0.18, 0.055) + tu.tw[7].zw * vec2<f32>(1.7, 0.92);
  let wind = vec3<f32>(air.x * 0.017 + air.y * 0.006, air.y * 0.016 - air.x * 0.012, 0.23 + 0.007 * air.x - 0.009 * air.y);
  let front = noise3(wind * vec3<f32>(0.39, 0.36, 0.58) + 0.07 * d);
  let jet = wind + 0.34 * (front.rgr - 0.5);
  let shear = noise3(jet);
  let drift = 0.16 * sin(3.9 * jet.x + 2.2 * jet.y + 0.7 * tu.tw[7].z) + 0.36 * (shear.r - 0.5);
  let streak = vec3<f32>(1.72 * jet.x, 3.14 * (jet.y + drift), 1.48 * jet.z + 0.18 * shear.g);
  let plume = noise3(streak);
  let lane = vec3<f32>(1.8, 3.72, 1.57) * streak + 0.14 * plume.rgr;
  let fibres = noise3(lane);
  let tips = noise3(vec3<f32>(1.84, 2.37, 2.64) * lane + 0.13 * fibres.rgr);
  let filament = 0.21 * front.r + 0.26 * shear.r + 0.24 * mix(0.5, plume.r, coarse)
    + 0.17 * mix(0.5, fibres.r, medium) + 0.12 * mix(0.5, tips.r, edge);
  let ice = smoothstep(0.57, 0.72, filament + 0.128 * tu.tw[5].w);
  let phase = 0.45 + 2.3 * pow(mu, 14.0);
  let iceLight = solarI.rgb * (phase * 0.86) + tu.tw[5].rgb * 0.85;
  let optics = iceOptics(d, mu, ice) * solarI.rgb * (solarI.a * smoothstep(0.0, 0.036, y));

  // Altocumulus undulatus. Modulate the large ridges by broken, sunlit
  // cells, erode the underside, and probe up-sun for neighbouring shadows.
  let field = d.xz * midKm + seconds * vec2<f32>(-0.069, -0.023) + tu.tw[7].wz * vec2<f32>(0.73, 0.39);
  let p = vec3<f32>(field.x * 0.078, field.y * 0.124, 0.7 + 0.042 * field.x - 0.033 * field.y + seconds * 0.0013);
  let mass = noise3(p * vec3<f32>(0.148, 0.21, 0.32));
  let warped = p + 0.47 * mass.bgr;
  let turn = vec3<f32>(0.81 * warped.x - 0.58 * warped.y, 0.58 * warped.x + 0.81 * warped.y, warped.z);
  let billow = noise3(warped);
  let body = noise3(2.38 * turn + 0.13 * billow.bgr);
  let detail = noise3(6.3 * warped + 0.08 * body.rga);
  let cells = dot(body.rgb, vec3<f32>(0.54, 0.29, 0.17));
  // An internal wave lifts only part of the moist sheet above saturation.
  let crest = 0.025 * sin(5.82 * p.x + 20.6 * p.y + 4.0 * mass.r + 1.5 * billow.r);
  let cover = 0.36 * mass.r + 0.23 * mix(0.5, billow.r, coarse)
    + 0.28 * mix(0.5, cells, medium) + 0.13 * mix(0.5, detail.g, edge) + 0.202 * tu.tw[4].w + crest * coarse;
  let tuft = smoothstep(0.59, 0.694, cover);
  let sunward = noise3(warped + 0.093 * tu.tw[0].xzy);
  let rim = clamp(0.28 + 3.15 * medium * (billow.r - sunward.r), 0.0, 1.0);
  let diffuse = (0.82 - 0.45 * tuft) * (0.71 + 0.54 * mix(0.5, body.r, medium));
  let midLight = solarM.rgb * (phase * (0.82 - 0.69 * tuft + rim * 0.86)) + tu.tw[4].rgb * diffuse;
  let haze = smoothstep(0.015, 0.12, y) * (0.20 + 0.80 * coarse);
  let alphaI = (1.0 - exp(-ice * 1.57)) * haze * solarI.a;
  let alphaM = (1.0 - exp(-tuft * 3.4)) * haze * solarM.a;
  let polar = polarLayer(d, seconds, pixelAngle, cell, f);
  let high = midLight * alphaM + (iceLight * alphaI + optics + polar * (1.0 - alphaI)) * (1.0 - alphaM);

  // Two distant banks beyond the near volume, with cloud base heights
  // measured above a curved ocean. A vertical section through the banks
  // replaces an infinitely thin layer viewed almost exactly edge-on.
  let q = (50.0 * d + vec3<f32>(-0.037, 0.0, 0.021) * seconds) * vec3<f32>(0.041, 0.15, 0.045);
  let line = noise3(q + vec3<f32>(0.0, 0.032, 0.0));
  let fine = noise3(3.13 * q + line.grb * 0.11);
  let distant = noise3(1.66 * q + vec3<f32>(0.0, 0.086, 0.0));
  let low = 0.46 * line.r + 0.25 * line.g + 0.29 * fine.r + 0.17 * tu.tw[2].w;
  let nearBank = smoothstep(0.493, 0.628, low) * smoothstep(0.012, 0.021, y)
    * (1.0 - smoothstep(0.027, 0.070, y));
  let farBank = smoothstep(0.461, 0.63, distant.r + 0.08 * tu.tw[2].w)
    * smoothstep(0.003, 0.010, y) * (1.0 - smoothstep(0.015, 0.039, y));
  let alphaL = 0.67 * nearBank + 0.26 * farBank;
  let lowLight = tu.tw[4].rgb * 0.43 + tu.tw[2].rgb * (0.17 + 0.24 * fine.g);
  return vec4<f32>(mix(high, lowLight, alphaL), (1.0 - alphaM) * (1.0 - alphaI) * (1.0 - alphaL));
}
`;

export const TWILIGHT_SKY_GLSL = /* glsl */ `
// Keep the short, frequently read cloud header in uniforms. A single
// unfiltered RGBA32F row holds the larger direction and limb tables,
// leaving room for the sea on devices with small fragment uniform limits.
uniform vec4 tw[${SKY_HEADER}];
uniform highp sampler2D uTwilightTable;
vec4 skyEntry(int i) {
  return texelFetch(uTwilightTable, ivec2(i - ${SKY_HEADER}, 0), 0);
}

// A rotating elliptical front with a small third angular harmonic. The
// metric remains homogeneous along a radius, so the caustic and the
// deflected ray use the same radial derivative even as the axes change.
float lensRadius(vec2 p, vec4 axes) {
  float u = dot(p, axes.xy) * axes.z;
  float v = p.y * axes.x - p.x * axes.y;
  float r2 = u*u + v*v;
  return sqrt(r2) + axes.w * v * (3.0*u*u - v*v) / max(r2, 1e-8);
}

// A travelling bend in angular space. Protect the horizon and the centre
// of the solar image. The foreground never goes through this transform.
vec3 foldedRay(vec3 v, vec3 star, vec4 wave, vec4 axes) {
  if (wave.x == 0.0 || v.y <= 0.0 || dot(v, star) <= 0.45) return v;
  vec3 side = normalize(vec3(-star.z, 0.0, star.x));
  vec2 p = vec2(dot(v, side), v.y - max(0.09, star.y));
  float r = lensRadius(p, axes);
  float q = (r - wave.y) * 14.0;
  float front = exp(-q * q);
  float core = exp(-10.0 * r * r);
  float k = wave.x * smoothstep(0.45, 0.8, dot(v, star)) * smoothstep(0.0, 0.12, v.y) * smoothstep(0.01, 0.08, distance(v, star));
  float angle = k * (0.57 * core - 0.225 * front);
  float c = cos(angle), s = sin(angle);
  vec2 delta = vec2(c * p.x - s * p.y, s * p.x + c * p.y) * (1.0 + k * 0.49 * front) - p;
  float lift = delta.y / (1.0 - min(0.0, delta.y) / max(v.y, 0.0001));
  return normalize(v + side * delta.x + vec3(0.0, lift, 0.0));
}

// The one fictional optical element. Radial magnification reaches a fold
// where d[r(1+k exp(-q²))]/dr approaches zero. Spread that caustic across
// the three camera bands to give the travelling front a prismatic edge.
vec3 foldCaustic(vec3 v, vec3 star, vec4 wave) {
  if (wave.x == 0.0 || v.y <= 0.0 || dot(v, star) <= 0.45) return vec3(0.0);
  vec3 side = normalize(vec3(-star.z, 0.0, star.x));
  vec2 p = vec2(dot(v, side), v.y - max(0.09, star.y));
  float r = lensRadius(p, tw[9]);
  float k = wave.x * smoothstep(0.45, 0.8, dot(v, star)) * smoothstep(0.0, 0.12, v.y) * smoothstep(0.01, 0.08, distance(v, star));
  vec3 q = vec3((r - wave.y) * 14.0) + vec3(-0.043, 0.0, 0.056);
  vec3 gradient = vec3(1.0) + 0.49 * k * exp(-q * q) * (vec3(1.0) - 28.0 * r * q);
  vec3 caustic = 0.67 / (vec3(1.0) + 82.0 * gradient * gradient) + 0.16 * exp(-gradient * gradient * 4.5);
  return k * k * caustic;
}

vec2 rayBending(int i) {
  vec4 pair = skyEntry(${ANGLE_OFFSET} + i / 2);
  if (i % 2 == 0) return pair.xy;
  return pair.zw;
}

// Integrate the projected solar image across the pixel. An inferior
// mirage can put *two* altitudes of the same limb above the horizon. Use
// four vertical sub-rays and analytic horizontal chord coverage. Restrict
// the spectral loop to the handful of pixels close to the visible disc.
vec3 solarImage(vec3 d, vec3 star, float pixel) {
  float x = dot(d, normalize(vec3(-star.z, 0.0, star.x)));
  float y = asin(clamp(d.y, 0.0, 1.0));
  vec2 source = skyEntry(${ANGLE_OFFSET + (ANGLE_COUNT - 1) / 2}).zw;
  vec3 energy = vec3(0.0);
  for (int j = 0; j < 4; j++) {
    float angle = max(0.0, y + (0.25 * float(j) - 0.375) * pixel);
    float row = min(${ANGLE_COUNT - 1}.0, log(1.0 + angle / ${ANGLE_SCALE}) / ${ANGLE_STEP});
    int i = min(int(row), ${ANGLE_COUNT - 2});
    vec2 bend = mix(rayBending(i), rayBending(i+1), row - float(i));
    for (int k = 0; k < ${SPECTRAL_COUNT}; k++) {
      vec4 band = skyEntry(${SUN_OFFSET} + k);
      float dy = bend.x + band.w * bend.y - source.x;
      float chord = sqrt(max(0.0, ${SUN_RADIUS} * ${SUN_RADIUS} - dy * dy));
      float visible = max(0.0, min(x + 0.5 * pixel, chord) - max(x - 0.5 * pixel, -chord));
      float limb = 0.48 + 0.52 * sqrt(max(0.0, chord * chord - x * x)) / ${SUN_RADIUS};
      energy += band.rgb * (visible * limb);
    }
  }
  return max(energy, vec3(0.0)) * (0.25 * source.y / pixel);
}

// Bilinear lookup in sqrt(sin elevation) and half-angle chord length.
// A separate aerosol term keeps the solar aureole sharp at this resolution.
vec3 twilightSky(vec3 ray, bool disc, float pixelAngle) {
  vec3 star = tw[0].xyz;
  vec3 d = foldedRay(ray, star, tw[7], tw[9]);
  float y = clamp(d.y, 0.0, 1.0);
  float cosAz = dot(d.xz, star.xz) / max(length(d.xz) * length(star.xz), 0.0001);
  vec2 uv = sqrt(clamp(vec2(0.5 - 0.5 * cosAz, y), vec2(0.0), vec2(1.0))) * vec2(${SKY_COLUMNS - 1}.0, ${SKY_ROWS - 1}.0);
  ivec2 cell = min(ivec2(uv), ivec2(${SKY_COLUMNS - 2}, ${SKY_ROWS - 2}));
  vec2 f = uv - vec2(cell);
  int j = ${SKY_HEADER} + cell.y * ${SKY_STRIDE};
  int i = j + cell.x;
  int n = i + ${SKY_STRIDE};
  vec3 sky = mix(mix(skyEntry(i).rgb, skyEntry(i+1).rgb, f.x), mix(skyEntry(n).rgb, skyEntry(n+1).rgb, f.x), f.y);
  vec3 aerosol = mix(skyEntry(j+${SKY_COLUMNS}).rgb, skyEntry(j+${SKY_COLUMNS + SKY_STRIDE}).rgb, f.y);
  float a = sqrt(clamp(0.5 * length(d - star), 0.0, 1.0)) * ${PHASE_COUNT - 1}.0;
  int bin = min(int(a), ${PHASE_COUNT - 2});
  int first = ${SKY_HEADER} + 3 * bin;
  vec3 nearPhase = vec3(skyEntry(first).w, skyEntry(first+1).w, skyEntry(first+2).w);
  vec3 farPhase = vec3(skyEntry(first+3).w, skyEntry(first+4).w, skyEntry(first+5).w);
  sky += aerosol * mix(nearPhase, farPhase, a - float(bin));

  float radius = distance(d, star);
  float bloom = 0.82 * exp(-radius * 37.0) + 1.7 * exp(-radius * 132.0);
  sky += tw[1].rgb * tw[1].w * bloom;
  if (disc && radius < 0.012 && d.y >= 0.0) {
    sky += solarImage(d, star, max(pixelAngle, 0.0001));
  }
  vec3 prism = foldCaustic(ray, star, tw[7]);
  sky += prism * (tw[4].rgb + tw[5].rgb + sky * 0.48);
  // Residual achromatic glare from the intensely bright centre of the disc.
  float glare = 0.064 * max(0.0, max(sky.r, sky.g) - 2.8);
  return sky + vec3(glare);
}
`;

export const TWILIGHT_CLOUD_GLSL = /* glsl */ `
// Jendersie & d'Eon's HG + Draine droplet fit, in units of 1/(4π).
// Soften the subpixel forward spike for a finite sun.
float dropletPhase(float mu, vec4 fit) {
  float a = fit.z;
  float draine = forwardPhase(mu, fit.y) * (1.0 + a * mu * mu) / (1.0 + a * (1.0 + 2.0 * fit.y * fit.y) / 3.0);
  float fwd = forwardPhase(min(mu, 0.9997), fit.x);
  return min(46.0, mix(fwd, draine, fit.w));
}

// A slowly travelling humidity field opens new clearings without swapping
// the volume or relighting millions of voxels on every frame. Decrease the
// path optical depth along with the liquid fraction in the trace.
float dryAir(vec3 p) {
  vec2 w = tw[7].zw;
  float street = sin(0.43 * p.x + 0.67 * p.z + 1.8 * w.x + 3.0 * w.y);
  float eddy = sin(0.85 * p.x + 0.41 * p.z + 2.4 * w.x) * 0.12
             + cos(0.28 * p.x - 0.93 * p.z + 0.5 * p.y + 3.2 * w.y) * 0.087;
  float nearRow = (1.0 - smoothstep(-3.0, -0.95, p.z)) * (1.0 - smoothstep(2.8, 4.9, abs(p.x)));
  float gap = nearRow * (0.07 + 0.56 * smoothstep(-0.6, 0.98, w.y));
  return clamp(0.59 - tw[2].w + eddy + 0.16 * street + gap, 0.0, 0.76);
}

// Trace a falling parcel back to its source at cloud base. A linear
// vertical shear gives a quadratic downwind displacement. Use the same
// updraft and wet core as the volume, with narrow streaks inside each core.
float showerStrength(float wind) {
  float water = 0.42 * tw[2].w + 0.58 * tw[4].w;
  return smoothstep(0.36, 0.49, water) * (0.54 + 0.46 * smoothstep(-0.25, 0.75, -tw[7].w) - 0.28 * wind);
}

vec3 fallSource(vec3 p) {
  float fall = max(0.0, 0.91 - p.y);
  float shear = 0.23 + 0.52 * tw[7].z;
  return vec3(p.x - (0.54 + shear * fall) * fall, 1.16, p.z + 0.2 * fall);
}

// In air with a linearly increasing saturation deficit, D² falls
// approximately linearly with distance *squared*. The scattering cross
// section follows D² until the drops disappear, here above the ocean.
float virga(vec3 q, float height, float core, float seconds) {
  float wet = smoothstep(0.44, 0.74, core - 0.84 * dryAir(q));
  if (wet == 0.0) return 0.0;
  vec3 uvw = q * vec3(0.083, 0.05, 0.013) - vec3(0.0037, 0.0, 0.0014) * seconds;
  vec4 shaft = noise3(uvw);
  vec4 fine = noise3(uvw * vec3(6.9, 0.69, 1.14) + 0.19 * shaft.rrg);
  float streak = 0.54 * shaft.r + 0.46 * fine.r;
  float fall = max(0.0, 0.91 - height);
  float fraction = fall / max(0.06, min(0.88, 1.77 * streak - 0.44 + 0.26 * shaft.g));
  return wet * smoothstep(0.44, 0.666, streak) * max(0.0, 1.0 - fraction*fraction)
    * (1.0 - smoothstep(0.85, 1.08, height));
}

vec3 coastalMist(vec3 sum, float through, float travel, float mu) {
  float depth = max(0.0, travel - 4.0) * (0.003 + 0.14 * tw[3].w);
  float towardSun = pow(max(0.0, mu), 13.0);
  vec3 light = tw[4].rgb * (0.47 + 0.44 * towardSun) + tw[1].rgb * tw[1].w * towardSun * 0.88;
  return mix(sum, light * (1.0 - through), 1.0 - exp(-depth));
}

// Optically thin ice above the cirrus. The two seasons use different
// spherical shells, particle spectra, and internal gravity waves.
vec3 polarLayer(vec3 d, float seconds, float pixelAngle, int row, float f) {
  float mode = tw[${POLAR_OFFSET}].w;
  if (mode == 0.0) return vec3(0.0);
  int i = ${POLAR_OFFSET} + row;
  vec3 beam = mix(tw[i].rgb, tw[i+1].rgb, f);
  float y = max(d.y, 0.0);
  if (mode > 0.0) {
    // Water vapour passing through an almost stationary mountain wave
    // condenses near each crest. Crystals grow downwind of the leading edge.
    float t = 44.0 / (y + sqrt(y*y + 44.0 / 6371.0));
    vec2 loc = t * d.xz;
    vec3 p = vec3(0.0036 * loc.x, 0.0045 * loc.y, 0.16 + seconds * 0.00037);
    vec4 air = noise3(p);
    vec4 moisture = noise3(2.87 * p + 0.18 * air.rrg - seconds * vec3(0.0013, 0.0, 0.0));
    vec3 contour = p * vec3(6.7, 19.3, 3.23) + 0.28 * moisture.rgr;
    vec4 wisp = noise3(contour);
    vec4 tail = noise3(contour * vec3(2.56, 2.46, 1.17) + 0.19 * wisp.rgr);
    float crest = 0.045 * loc.x - 0.17 * loc.y + 3.62 * air.r + 0.8 * moisture.r + 0.73 * wisp.g;
    float lift = sin(crest) + 0.24 * sin(2.64 * crest + 3.5 * moisture.g);
    float edge = 0.067 * (wisp.g - 0.5) + 0.047 * (tail.r - 0.5);
    float cloud = smoothstep(0.514, 0.64, 0.63 * air.g + 0.37 * moisture.r + 0.135 * lift + edge);
    // Scale the forward diffraction pattern by particle radius, using
    // 1.05 µm as the reference. Broader crystal populations wash out colour.
    float growth = 1.01 - 0.18 * cos(crest) + 0.37 * (air.r - 0.5) + 0.23 * (moisture.r - 0.5) + 1.4 * edge;
    float angle = distance(d, tw[0].xyz) * growth;
    float a = min(1.0, angle / ${PEARL_CHORD}) * ${PEARL_SAMPLES - 1}.0;
    int j = min(int(a), ${PEARL_SAMPLES - 2});
    int n = ${PEARL_OFFSET} + j;
    vec3 phase = mix(tw[n].rgb, tw[n+1].rgb, a - float(j));
    float fade = (1.0 - smoothstep(0.69, 0.88, angle)) * smoothstep(0.012, 0.125, y);
    return beam * phase * (cloud * growth * growth * fade * mode);
  }

  // Summer noctilucent ice. Superpose longer gravity waves and much
  // finer transverse ripples, attenuating each unresolved spatial band.
  float grazing = sqrt(y*y + 164.0 / 6371.0);
  float distanceKm = 164.0 / (y + grazing);
  float footprint = pixelAngle * distanceKm / grazing;
  vec2 pos = d.xz * distanceKm + seconds * vec2(-0.29, 0.071);
  vec3 p = vec3(0.0015 * pos.x + 0.00045 * pos.y, 0.00241 * pos.y - 0.00057 * pos.x, 0.27 + 0.00042 * seconds);
  vec4 sheet = noise3(p);
  vec3 curl = p + 0.114 * (sheet.rrg - 0.5);
  vec4 air = noise3(curl * vec3(2.3, 3.46, 1.21));
  vec3 wake = vec3(4.6 * curl.x, 13.8 * curl.y + 0.35 * air.r + 0.13 * air.g, 2.2 * curl.z);
  vec4 edge = noise3(wake);
  vec4 filaments = noise3(wake * vec3(1.89, 2.46, 1.78) + 0.11 * edge.rrg);
  float band = 0.16 * sin(16.2 * curl.x + 32.0 * curl.y + 5.8 * air.g);
  float wave = 0.67 * cos(24.4 * wake.y + 3.85 * edge.g) + 0.33 * sin(31.7 * wake.y + 3.14 * edge.r);
  float waves = band * (1.0 - smoothstep(2.2, 9.2, footprint));
  float ripples = wave * (1.0 - smoothstep(0.56, 3.4, footprint));
  float brush = mix(0.5, filaments.r, 1.0 - smoothstep(0.92, 4.4, footprint));
  float structure = 0.22 * sheet.r + 0.24 * air.r + 0.09 * air.g + 0.24 * edge.r + 0.21 * brush;
  float brightness = smoothstep(0.411, 0.704, structure + 0.18 * waves + 0.022 * ripples);
  return beam * ((0.035 + 0.78 * brightness) * -mode * smoothstep(0.012, 0.085, y));
}

// Ice optics. For the 60° prism, cos(2 asin(n/2) − π/3) at three
// visible wavelengths. The minimum deflection is a sharp inner edge.
// The two transmitted branches merge there. Allow a wider exterior
// tail, broadened by the solar disc and the spread of crystal tilts.
vec3 iceOptics(vec3 d, float mu, float ice) {
  vec3 star = tw[0].xyz;
  vec3 edge = vec3(0.9295, 0.92774, 0.92474) - vec3(mu);
  vec3 onset = smoothstep(vec3(-0.0035), vec3(0.0035), edge);
  vec3 outside = max(vec3(0.0), edge);
  vec3 halo = onset * exp(-outside * 53.0);
  float plates = tw[6].w;
  // A thin sheet can span the gaps between visible fallstreaks. Both
  // legs of the optical path still include the extinction to this height.
  float veil = (0.26 + 0.74 * ice) * plates * plates;
  float density = 0.13 * ice * ice + 0.74 * veil;
  float visible = smoothstep(-0.034, 0.018, star.y);
  vec3 randomPrisms = halo * (density * visible);
  if (plates < 0.01) return randomPrisms;

  // A horizontal plate refracts at the solar elevation. The effective
  // index sqrt(n² − sin² h)/cos h shifts the caustic slightly outward.
  // Expand its cosine through second order for |h| < 5°.
  float altitude = d.y - star.y;
  vec3 plate = edge - vec3(0.064 * star.y * star.y);
  vec3 parhelion = smoothstep(vec3(-0.0018), vec3(0.0018), plate)
    * exp(-max(vec3(0.0), plate) * 67.0) * exp(-2600.0 * altitude * altitude);

  // Reflection off a basal face requires the normal along star − d.
  // Integrate a Gaussian spread of plate slopes (~2° per axis) with
  // the finite solar image. A pillar can outlive direct sunlight.
  float width = abs(d.x * star.z - d.z * star.x);
  float tilt = 0.5 * (d.y + star.y);
  float variance = 0.00137;
  float blur = 0.000009 + altitude * altitude * variance;
  float pillar = exp(-0.5 * (width*width / blur + tilt*tilt / variance));
  return randomPrisms + veil * (10.0 * visible * parhelion + vec3(5.6 * pillar));
}

// Thin upper layers use curved shell intersections. Every frequency is
// anchored in km, so cloudlets foreshorten and move independently of orbit.
vec4 upperLayers(vec3 d, float seconds, float pixelAngle) {
  float y = clamp(d.y, 0.0, 1.0);
  if (y <= 0.003) return vec4(0.0, 0.0, 0.0, 1.0);
  float iceKm = 21.0 / (y + sqrt(y*y + 21.0 / 6371.0));
  float midKm = 11.6 / (y + sqrt(y*y + 11.6 / 6371.0));
  float mu = clamp(dot(d, tw[0].xyz), 0.0, 1.0);
  float row = sqrt(y) * ${CLOUD_ROWS - 1}.0;
  int cell = min(int(row), ${CLOUD_ROWS - 2});
  int m = ${CLOUD_OFFSET} + cell;
  int i = ${CLOUD_OFFSET + CLOUD_ROWS} + cell;
  float f = row - float(cell);
  vec4 solarI = mix(tw[i], tw[i+1], f);
  vec4 solarM = mix(tw[m], tw[m+1], f);

  // Cirrus fallstreaks. Curl the high-altitude wind before adding fine,
  // wind-aligned strands. Let each altitude shear on its own clock.
  // The slant footprint grows like 1/sin²(elevation) until Earth's
  // curvature takes over. Average unresolved octaves before thresholding
  // to keep a moving front from pulling dotted lines out of the horizon.
  float pixel = midKm * pixelAngle * (1.0 + abs(tw[7].x)) / sqrt(y*y + 11.6 / 6371.0);
  float edge = 1.0 - smoothstep(0.054, 0.31, pixel);
  float medium = 1.0 - smoothstep(0.14, 0.79, pixel);
  float coarse = 1.0 - smoothstep(0.44, 2.31, pixel);
  // Think of the common wind as the drift of the generating cells. Slower
  // crystals cross more shear while settling and leave longer, curved tails.
  vec2 air = d.xz * iceKm + seconds * vec2(-0.18, 0.055) + tw[7].zw * vec2(1.7, 0.92);
  vec3 wind = vec3(air.x * 0.017 + air.y * 0.006, air.y * 0.016 - air.x * 0.012, 0.23 + 0.007 * air.x - 0.009 * air.y);
  vec4 front = noise3(wind * vec3(0.39, 0.36, 0.58) + 0.07 * d);
  vec3 jet = wind + 0.34 * (front.rgr - 0.5);
  vec4 shear = noise3(jet);
  float drift = 0.16 * sin(3.9 * jet.x + 2.2 * jet.y + 0.7 * tw[7].z) + 0.36 * (shear.r - 0.5);
  vec3 streak = vec3(1.72 * jet.x, 3.14 * (jet.y + drift), 1.48 * jet.z + 0.18 * shear.g);
  vec4 plume = noise3(streak);
  vec3 lane = vec3(1.8, 3.72, 1.57) * streak + 0.14 * plume.rgr;
  vec4 fibres = noise3(lane);
  vec4 tips = noise3(vec3(1.84, 2.37, 2.64) * lane + 0.13 * fibres.rgr);
  float filament = 0.21 * front.r + 0.26 * shear.r + 0.24 * mix(0.5, plume.r, coarse)
    + 0.17 * mix(0.5, fibres.r, medium) + 0.12 * mix(0.5, tips.r, edge);
  float ice = smoothstep(0.57, 0.72, filament + 0.128 * tw[5].w);
  float phase = 0.45 + 2.3 * pow(mu, 14.0);
  vec3 iceLight = solarI.rgb * (phase * 0.86) + tw[5].rgb * 0.85;
  vec3 optics = iceOptics(d, mu, ice) * solarI.rgb * (solarI.a * smoothstep(0.0, 0.036, y));

  // Altocumulus undulatus. Modulate the large ridges by broken, sunlit
  // cells, erode the underside, and probe up-sun for neighbouring shadows.
  vec2 field = d.xz * midKm + seconds * vec2(-0.069, -0.023) + tw[7].wz * vec2(0.73, 0.39);
  vec3 p = vec3(field.x * 0.078, field.y * 0.124, 0.7 + 0.042 * field.x - 0.033 * field.y + seconds * 0.0013);
  vec4 mass = noise3(p * vec3(0.148, 0.21, 0.32));
  vec3 warped = p + 0.47 * mass.bgr;
  vec3 turn = vec3(0.81 * warped.x - 0.58 * warped.y, 0.58 * warped.x + 0.81 * warped.y, warped.z);
  vec4 billow = noise3(warped);
  vec4 body = noise3(2.38 * turn + 0.13 * billow.bgr);
  vec4 detail = noise3(6.3 * warped + 0.08 * body.rga);
  float cells = dot(body.rgb, vec3(0.54, 0.29, 0.17));
  // An internal wave lifts only part of the moist sheet above saturation.
  float crest = 0.025 * sin(5.82 * p.x + 20.6 * p.y + 4.0 * mass.r + 1.5 * billow.r);
  float cover = 0.36 * mass.r + 0.23 * mix(0.5, billow.r, coarse)
    + 0.28 * mix(0.5, cells, medium) + 0.13 * mix(0.5, detail.g, edge) + 0.202 * tw[4].w + crest * coarse;
  float tuft = smoothstep(0.59, 0.694, cover);
  vec4 sunward = noise3(warped + 0.093 * tw[0].xzy);
  float rim = clamp(0.28 + 3.15 * medium * (billow.r - sunward.r), 0.0, 1.0);
  float diffuse = (0.82 - 0.45 * tuft) * (0.71 + 0.54 * mix(0.5, body.r, medium));
  vec3 midLight = solarM.rgb * (phase * (0.82 - 0.69 * tuft + rim * 0.86)) + tw[4].rgb * diffuse;
  float haze = smoothstep(0.015, 0.12, y) * (0.20 + 0.80 * coarse);
  float alphaI = (1.0 - exp(-ice * 1.57)) * haze * solarI.a;
  float alphaM = (1.0 - exp(-tuft * 3.4)) * haze * solarM.a;
  vec3 polar = polarLayer(d, seconds, pixelAngle, cell, f);
  vec3 high = midLight * alphaM + (iceLight * alphaI + optics + polar * (1.0 - alphaI)) * (1.0 - alphaM);

  // Two distant banks beyond the near volume, with cloud base heights
  // measured above a curved ocean. A vertical section through the banks
  // replaces an infinitely thin layer viewed almost exactly edge-on.
  vec3 q = (50.0 * d + vec3(-0.037, 0.0, 0.021) * seconds) * vec3(0.041, 0.15, 0.045);
  vec4 line = noise3(q + vec3(0.0, 0.032, 0.0));
  vec4 fine = noise3(3.13 * q + line.grb * 0.11);
  vec4 distant = noise3(1.66 * q + vec3(0.0, 0.086, 0.0));
  float low = 0.46 * line.r + 0.25 * line.g + 0.29 * fine.r + 0.17 * tw[2].w;
  float nearBank = smoothstep(0.493, 0.628, low) * smoothstep(0.012, 0.021, y)
    * (1.0 - smoothstep(0.027, 0.070, y));
  float farBank = smoothstep(0.461, 0.63, distant.r + 0.08 * tw[2].w)
    * smoothstep(0.003, 0.010, y) * (1.0 - smoothstep(0.015, 0.039, y));
  float alphaL = 0.67 * nearBank + 0.26 * farBank;
  vec3 lowLight = tw[4].rgb * 0.43 + tw[2].rgb * (0.17 + 0.24 * fine.g);
  return vec4(mix(high, lowLight, alphaL), (1.0 - alphaM) * (1.0 - alphaI) * (1.0 - alphaL));
}
`;
