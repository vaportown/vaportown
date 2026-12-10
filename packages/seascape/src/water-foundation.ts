// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Shared GLSL water optics & wave synthesis primitives.
 *
 * Consumed directly by the Vapor Town homepage coastal seascape (`ocean-deck.ts`)
 * and by the `/lab/ripple` water physics & surface-optics laboratory so both
 * surfaces share one canonical physical shading foundation with zero duplication.
 */

/** Shared deterministic 2D value noise, 3-octave fBm, and ACES filmic tone map. */
export const WATER_NOISE_AND_TONEMAP_GLSL = /* glsl */ `
float sq(float x) {
  return x * x;
}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    v += a * noise2D(p);
    p = m * p * 2.04 + vec2(5.2, 1.3);
    a *= 0.5;
  }
  return v;
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
`;

/**
 * Coupled Wind-Aligned Gerstner-Inspired Swells + Beaufort Turbulence Chop.
 * Requires `noise2D` and `fbm2` from `WATER_NOISE_AND_TONEMAP_GLSL`.
 */
export const PACIFIC_WAVE_HEIGHT_GLSL = /* glsl */ `
float oceanWaveHeight(vec2 xz, float t, float detailAtten, vec2 wDir, float swellScale, float turb) {
  vec2 wCross = vec2(-wDir.y, wDir.x);
  float speedBoost = 0.82 + 0.35 * turb;
  float h = 0.0;

  // Primary long-period Pacific groundswell blended with live wind direction
  vec2 k1 = normalize(mix(vec2(0.95, 0.28), wDir, 0.55)) * 0.076;
  float p1 = dot(xz, k1) - t * 1.06 * speedBoost;
  float w1 = pow(0.5 + 0.5 * sin(p1 + 0.52 * sin(dot(xz, wCross) * 0.017)), 1.65);
  h += w1 * 0.96 * swellScale;

  // Secondary oblique cross-swell
  vec2 k2 = normalize(wDir * 0.82 - wCross * 0.57) * 0.128;
  float p2 = dot(xz, k2) - t * 1.42 * speedBoost;
  float w2 = pow(0.5 + 0.5 * sin(p2 + 0.34 * cos(dot(xz, wDir) * 0.022)), 1.5);
  h += w2 * 0.50 * swellScale;

  // Wind-driven mid-scale gravity waves
  vec2 k3 = normalize(wDir * 0.88 + wCross * 0.46) * 0.235;
  h += (0.5 + 0.5 * sin(dot(xz, k3) - t * 1.95 * speedBoost)) * 0.24 * turb;

  if (detailAtten > 0.02) {
    vec2 k4 = normalize(wDir * 0.78 - wCross * 0.62) * 0.38;
    h += (0.5 + 0.5 * sin(dot(xz, k4) - t * 2.48 * speedBoost)) * 0.13 * turb * detailAtten;

    vec2 warpUV = xz * 0.074 - wDir * (t * 0.34 * speedBoost);
    float warp = noise2D(warpUV * 0.65);
    float chop = fbm2(warpUV + vec2(warp * 0.95, -warp * 0.72));
    h += (chop - 0.5) * 0.48 * turb * detailAtten;

    float capillary = noise2D(xz * 0.48 - wDir * (t * 0.95 * speedBoost));
    h += (capillary - 0.5) * 0.11 * turb * detailAtten * detailAtten;
  }

  return h;
}
`;

/**
 * Coherent diurnal sky reflection lookup matched to `SKY_DOME_FRAG` across all 24 hours.
 * Expects `uniform float uMoonLight;` in scope.
 */
export const DIURNAL_SKY_REFLECTION_GLSL = /* glsl */ `
vec3 sampleDiurnalSky(vec3 dir, vec3 sunDir, vec3 moonDir, float daylight, float night) {
  float upT = clamp(dir.y, 0.0, 1.0);
  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = clamp(0.5 + 0.5 * dot(horizDir, sunHoriz), 0.0, 1.0);
  float sunCos = max(dot(dir, sunDir), 0.0);
  float moonCos = max(dot(dir, moonDir), 0.0);

  // Day cerulean reflection
  vec3 dayCol = mix(
    mix(vec3(0.48, 0.68, 0.86), vec3(0.66, 0.80, 0.94), pow(sunAzimuth, 1.3)),
    vec3(0.06, 0.22, 0.56),
    smoothstep(0.02, 0.72, upT)
  );

  // Sunset molten gold-lavender reflection
  vec3 goldZenith = mix(vec3(0.112, 0.152, 0.285), vec3(0.064, 0.144, 0.312), 0.45 + 0.55 * sunAzimuth);
  vec3 goldMid = mix(vec3(0.24, 0.25, 0.42), vec3(0.64, 0.35, 0.42), 0.55 * sunAzimuth + 0.25);
  vec3 goldHorizon = mix(vec3(0.42, 0.34, 0.46), vec3(1.48, 0.66, 0.28), pow(sunAzimuth, 1.25));
  vec3 goldCol = mix(goldHorizon, goldMid, smoothstep(0.015, 0.28, upT));
  goldCol = mix(goldCol, goldZenith, smoothstep(0.24, 0.85, upT));

  // Twilight & Night sky reflection (with subtle starlight & lunar glow)
  vec3 twiCol = mix(
    mix(vec3(0.06, 0.08, 0.16), vec3(0.46, 0.20, 0.20), pow(sunAzimuth, 2.2)),
    vec3(0.016, 0.032, 0.092),
    smoothstep(0.02, 0.55, upT)
  );
  vec3 nightCol = mix(vec3(0.011, 0.018, 0.038), vec3(0.004, 0.008, 0.019), smoothstep(0.0, 0.55, upT));
  nightCol += vec3(0.07, 0.095, 0.15) * pow(moonCos, 8.0) * step(0.0, moonDir.y) * uMoonLight;

  float sunEl = sunDir.y;
  vec3 col = mix(nightCol, twiCol, smoothstep(-0.24, -0.06, sunEl));
  col = mix(col, goldCol, smoothstep(-0.06, 0.08, sunEl));
  col = mix(col, dayCol, smoothstep(0.15, 0.44, sunEl));

  if (sunEl > -0.06) {
    float vis = smoothstep(-0.06, 0.04, sunEl);
    vec3 haloTint = mix(vec3(1.68, 0.80, 0.34), vec3(1.35, 1.32, 1.22), daylight);
    col += haloTint * pow(sunCos, 6.0) * 0.16 * vis;
  }
  return col;
}
`;

/**
 * Raindrop capillary impact rings on a unit grid:
 * xy is the surface slope perturbation, z is ring crest strength.
 * Requires `hash21`.
 */
export const RAIN_RINGS_GLSL = /* glsl */ `
vec3 rainRings(vec2 p, float time) {
  vec2 cell = floor(p);
  vec2 local = fract(p) - 0.5;
  float seed = hash21(cell);
  vec2 drop = (vec2(hash21(cell + 7.1), hash21(cell + 13.7)) - 0.5) * 0.5;
  float age = fract(time * (0.9 + 0.5 * seed) + seed * 9.0);
  vec2 away = local - drop;
  float r = length(away);
  float ring = sin((r - age * 0.42) * 46.0) * (1.0 - smoothstep(0.0, 0.07, abs(r - age * 0.42)));
  float life = (1.0 - age) * (1.0 - age);
  return vec3(away / max(r, 1e-3) * ring * life, max(ring, 0.0) * life);
}
`;

/**
 * Shared physical rough-sea Fresnel and Cox-Munk Beckmann glitter helpers.
 */
export const WATER_OPTICS_GLSL = /* glsl */ `
// Rough-sea Fresnel (Schlick attenuated by Cox-Munk RMS slope sigma):
// a wind-ruffled surface never reaches pure mirror reflectance at grazing angles.
float roughSeaFresnel(float NdotV, float sigma) {
  float ndv = max(NdotV, 0.001);
  return 0.02 + 0.98 * pow(1.0 - ndv, 5.0 * exp(-2.69 * sigma)) / (1.0 + 22.7 * pow(sigma, 1.5));
}

// Exact unpolarized dielectric Fresnel for air (1.0) -> seawater (n2 ~= 1.333).
float exactDielectricFresnel(float cosThetaI, float n2) {
  float c = clamp(cosThetaI, 0.0, 1.0);
  float sin2T = (1.0 - c * c) / (n2 * n2);
  if (sin2T >= 1.0) return 1.0;
  float cosT = sqrt(max(1.0 - sin2T, 0.0));
  float rs = (c - n2 * cosT) / max(c + n2 * cosT, 1e-4);
  float rp = (n2 * c - cosT) / max(n2 * c + cosT, 1e-4);
  return 0.5 * (rs * rs + rp * rp);
}

// Cox-Munk Beckmann specular glitter lobe (x = tight glitter lobe, y = broad sheen).
vec2 coxMunkGlitterLobe(vec3 meanN, vec3 H, float sigma2) {
  float c = max(dot(meanN, H), 0.05);
  float c2 = c * c;
  float s2 = max(sigma2, 0.0015);
  float lobe = exp(-(1.0 - c2) / (c2 * s2)) / (3.14159265 * s2 * c2 * c2);
  float sheen = exp(-(1.0 - c2) / (c2 * s2 * 7.0));
  return vec2(min(lobe, 30.0), sheen);
}
`;
