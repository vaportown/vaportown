import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import * as THREE from "three";
import {
  WATER_NOISE_AND_TONEMAP_GLSL,
  RAIN_RINGS_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/mockups/water-foundation";
import type {
  DiagnosticAovMode,
  RippleStudioParams,
  SkyEnvironmentMode,
} from "@vaportown/mockups/ocean-spectrum";
import { OceanFftGpuEngine } from "./ocean-fft-gpu";
import { OceanPdeGpuEngine } from "./ocean-pde-gpu";
import { RipplePostPipeline } from "./ripple-postprocess";

const SKY_MODE_INDEX: Record<SkyEnvironmentMode, number> = {
  "studio-chrome": 0,
  "physical-atmosphere": 1,
  "neon-architectural": 2,
  "custom-gradient": 3,
};

const AOV_INDEX: Record<DiagnosticAovMode, number> = {
  normals: 1,
  fresnel: 2,
  glitter: 3,
  "jacobian-foam": 4,
  "cascades-height": 5,
  "caustics-depth": 6,
};

/**
 * Shared linear-HDR Sky, Studio Cyclorama, Selenographic Night, Aurora Borealis,
 * and Storm Lightning model sampled identically by both the 360-degree sky dome
 * and the multi-cascade ocean reflection shader.
 */
const STUDIO_SKY_HDR_GLSL = /* glsl */ `
uniform int uSkyMode;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uLightColor;
uniform vec3 uAccentLight;
uniform vec3 uSunDir;
uniform float uSunIntensity;
uniform float uLightSize;
uniform float uHazeDensity;
uniform float uCloudCover;
uniform float uStudioRibCount;
uniform float uStudioStripElev;
uniform float uStudioHorizonGlow;
uniform float uAmbientIntensity;
uniform float uAuroraIntensity;
uniform float uStormLightning;
uniform float uTime;

float hgPhase(float cosT, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.56637 * pow(max(1.0 + g2 - 2.0 * g * cosT, 0.001), 1.5));
}

// Deterministic double-strike storm lightning envelope
float stormFlashEnvelope(float t) {
  float cyc = mod(t, 5.2);
  float s1 = exp(-sq((cyc - 1.40) / 0.065));
  float s2 = exp(-sq((cyc - 1.58) / 0.11)) * 0.72;
  return (s1 + s2) * uStormLightning;
}

// Crisp twinkling procedural starfield for astronomical twilight & night skies
vec3 sampleNightStars(vec3 d, float nightMask) {
  if (nightMask <= 0.005 || d.y < 0.03) return vec3(0.0);
  vec2 cell = floor(d.xz / (d.y + 0.12) * 145.0);
  vec2 frac = fract(d.xz / (d.y + 0.12) * 145.0) - 0.5;
  float h = hash21(cell);
  if (h < 0.972) return vec3(0.0);
  float r = length(frac);
  float core = smoothstep(0.24, 0.02, r);
  float twinkle = 0.72 + 0.28 * sin(uTime * (2.5 + fract(h * 73.1) * 4.0) + h * 120.0);
  vec3 tint = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.92, 0.78), fract(h * 31.7));
  return tint * core * twinkle * nightMask * smoothstep(0.03, 0.24, d.y) * 2.1;
}

// Folded multi-curtain Aurora Borealis ribbons arched across the sky dome & reflected in the ocean
vec3 sampleAuroraCurtains(vec3 d) {
  if (uAuroraIntensity <= 0.01 || d.y < 0.02) return vec3(0.0);
  float az = atan(d.x, -d.z);
  float el = clamp(d.y, 0.0, 1.0);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float drift = uTime * (0.11 + fi * 0.04);
    // Undulating curtain base elevation arched gracefully across the northern horizon
    float arch = 0.14 + fi * 0.095 + 0.055 * sin(az * (2.1 + fi * 0.8) + drift) + 0.03 * cos(az * 4.3 - drift * 0.8);
    float hAbove = el - arch;
    // Sharp luminous lower edge tapering gracefully upward into vertical magnetic field rays
    float band = smoothstep(-0.025, 0.018, hAbove) * exp(-max(hAbove, 0.0) * (7.2 - fi * 1.1));
    float azFade = smoothstep(2.1, 0.25, abs(az));
    float rayNoise = fbm2(vec2(az * (7.5 + fi * 3.2) + drift * 0.6, el * 2.2 - drift * 0.25));
    float rays = 0.35 + 0.65 * smoothstep(0.28, 0.82, 0.5 + 0.5 * sin(az * (18.0 + fi * 9.0) + rayNoise * 6.5));
    vec3 lowerCol = mix(vec3(0.05, 1.0, 0.62), uAccentLight, 0.38);
    vec3 upperCol = vec3(0.52, 0.18, 0.98);
    vec3 tint = mix(lowerCol, upperCol, smoothstep(0.02, 0.22, hAbove));
    acc += tint * band * rays * (0.38 + 0.62 * azFade) * (0.95 - fi * 0.22);
  }
  return acc * uAuroraIntensity * 1.45;
}

vec3 sampleStudioSkyHDR(vec3 dir, bool includeDisk) {
  vec3 d = normalize(dir);
  float upT = clamp(d.y, 0.0, 1.0);
  vec3 sunDir = normalize(uSunDir);
  float sunCos = max(dot(d, sunDir), 0.0);
  vec2 horizD = normalize(d.xz + vec2(1e-5, 0.0));
  vec2 horizS = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAz = 0.5 + 0.5 * dot(horizD, horizS);

  // --- Mode 0: Studio Chrome Cyclorama (high-contrast velvet obsidian voids + razor softbox strips) ---
  if (uSkyMode == 0) {
    vec3 base = mix(uSkyHorizon * 0.10, uSkyMid * 0.26, smoothstep(0.0, 0.24, upT));
    base = mix(base, uSkyZenith * 0.22, smoothstep(0.22, 0.85, upT));
    base *= (0.35 + 0.65 * uAmbientIntensity);

    float horizBand = exp(-sq((upT - 0.026) / max(0.018 * uLightSize, 0.008)));
    base += mix(uSkyHorizon, uLightColor, 0.65) * horizBand * uStudioHorizonGlow * 0.65;

    float azAngle = atan(d.x, -d.z);
    float ribs = 0.5 + 0.5 * cos(azAngle * max(1.0, uStudioRibCount) * 2.0);
    float sharpRibs = smoothstep(0.55, 0.94, ribs);

    float halfW = 0.036 * uLightSize;
    float strip1 = smoothstep(uStudioStripElev - halfW, uStudioStripElev - halfW * 0.25, upT)
                 * (1.0 - smoothstep(uStudioStripElev + halfW * 0.25, uStudioStripElev + halfW, upT));
    float upperEl = clamp(uStudioStripElev + 0.30, 0.45, 0.92);
    float strip2 = smoothstep(upperEl - halfW * 0.7, upperEl - halfW * 0.15, upT)
                 * (1.0 - smoothstep(upperEl + halfW * 0.15, upperEl + halfW * 0.7, upT));

    vec3 keyStripCol = uLightColor * uSunIntensity * 0.82;
    vec3 accStripCol = mix(uLightColor, uAccentLight, 0.65) * uSunIntensity * 0.55;

    base += keyStripCol * strip1 * (0.12 + 0.88 * sharpRibs);
    base += accStripCol * strip2 * (0.16 + 0.84 * (1.0 - sharpRibs));

    float spotPow = mix(180.0, 28.0, clamp((uLightSize - 0.3) / 3.7, 0.0, 1.0));
    base += uLightColor * pow(sunCos, spotPow) * uSunIntensity * (includeDisk ? 1.15 : 1.55);
    base += sampleAuroraCurtains(d) * 0.75;
    return base;
  }

  // --- Mode 2: Neon Architectural Monoliths (deep black obsidian + crisp electric light columns) ---
  if (uSkyMode == 2) {
    vec3 base = mix(uSkyHorizon * 0.14, uSkyZenith * 0.25, smoothstep(0.0, 0.58, upT));
    float az = atan(d.x, -d.z);
    float cols = sin(az * max(2.0, uStudioRibCount * 2.0));
    float pillarA = smoothstep(0.76, 0.97, cols) * smoothstep(0.01, 0.12, upT) * (1.0 - smoothstep(0.28, 0.60, upT));
    float pillarB = smoothstep(0.76, 0.97, -cols) * smoothstep(0.01, 0.10, upT) * (1.0 - smoothstep(0.24, 0.54, upT));
    float horizSlit = exp(-sq((upT - 0.022) / 0.014));
    float overheadBar = exp(-sq((upT - uStudioStripElev) / (0.018 * uLightSize)));

    base += uLightColor * pillarA * uSunIntensity * 0.92;
    base += uAccentLight * pillarB * uSunIntensity * 0.90;
    base += mix(uLightColor, uAccentLight, 0.5 + 0.5 * sin(az * 3.0)) * horizSlit * uStudioHorizonGlow * 0.58;
    base += uLightColor * overheadBar * uSunIntensity * 0.48;
    base += sampleAuroraCurtains(d) * 0.65;
    return base;
  }

  // --- Mode 3: Custom Art-Directed Gradient ---
  if (uSkyMode == 3) {
    vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.32, upT));
    col = mix(col, uSkyZenith, smoothstep(0.26, 0.88, upT));
    col *= (0.55 + 0.75 * uAmbientIntensity);
    float mie = hgPhase(sunCos, 0.68) * (0.25 + 0.95 * uHazeDensity);
    col += uLightColor * mie * uSunIntensity * 0.35;
    col += sampleAuroraCurtains(d);
    if (includeDisk) {
      float discEdge = cos(0.018 * uLightSize);
      float disc = smoothstep(discEdge - 0.0018, discEdge + 0.0004, sunCos);
      col += uLightColor * disc * uSunIntensity * 4.5;
    }
    return col;
  }

  // --- Mode 1: Physical Rayleigh-Mie Atmosphere + Volumetric Cloud Deck + Night Moon/Stars/Aurora ---
  float airmass = 1.0 / (upT + 0.085);
  float horizonDensity = clamp(1.0 - exp(-airmass * (0.22 + 0.25 * uHazeDensity)), 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.01, 0.30, upT));
  col = mix(col, uSkyZenith, smoothstep(0.22, 0.86, upT));
  col = mix(col, mix(uSkyHorizon, uLightColor, 0.45), horizonDensity * (0.25 + 0.55 * pow(sunAz, 1.4)) * (0.35 + 0.65 * uHazeDensity));

  float rayleigh = 0.75 * (1.0 + sunCos * sunCos);
  float mie = hgPhase(sunCos, 0.76) * (0.35 + 1.15 * uHazeDensity);
  float sunVis = smoothstep(-0.14, 0.04, sunDir.y);
  float nightMask = smoothstep(0.06, -0.05, sunDir.y);

  col += mix(uSkyMid, uLightColor, 0.55) * rayleigh * 0.14 * sunVis * uAmbientIntensity;
  col += uLightColor * mie * uSunIntensity * 0.28 * sunVis;

  // Astronomical starfield & Aurora Borealis curtains in twilight / night
  float cloudMaskOut = 0.0;
  col += sampleNightStars(d, nightMask);
  col += sampleAuroraCurtains(d);

  // Selenographic silver moon when sun dips below horizon
  if (nightMask > 0.02) {
    vec3 moonDir = normalize(vec3(sunDir.x * 0.8 + 0.14, max(0.24, abs(sunDir.y) + 0.20), -abs(sunDir.z) - 0.55));
    float moonCos = max(dot(d, moonDir), 0.0);
    float moonHalo = pow(moonCos, 38.0) * 0.35 + pow(moonCos, 6.0) * 0.06;
    col += uLightColor * moonHalo * nightMask * uSunIntensity * 0.55;
    if (includeDisk) {
      float mEdge = cos(0.016 * uLightSize);
      float mDisc = smoothstep(mEdge - 0.0014, mEdge + 0.0004, moonCos);
      col += uLightColor * mDisc * nightMask * uSunIntensity * 3.8;
    }
  }

  // Dual-layer wind-drifted volumetric clouds lit by sun + optional storm lightning sheet flash
  float flash = stormFlashEnvelope(uTime);
  if (uCloudCover > 0.02 && upT > 0.015) {
    vec2 cUv = d.xz / (upT + 0.19) * 0.55 + vec2(uTime * 0.012, -uTime * 0.007);
    float w1 = fbm2(cUv * 1.15 + vec2(1.7, 4.3));
    float dens = fbm2(cUv * 1.95 + vec2(w1 * 0.9, -w1 * 0.65));
    float lo = mix(0.68, 0.30, uCloudCover);
    float mask = smoothstep(lo, lo + 0.28, dens) * smoothstep(0.015, 0.14, upT) * (1.0 - smoothstep(0.75, 0.99, upT) * 0.35);
    cloudMaskOut = mask;
    float silverLining = pow(sunCos, 6.0) * 1.6 * sunVis;
    vec3 cloudLit = mix(uSkyMid * 0.65, uLightColor * (0.95 + 0.45 * uSunIntensity * 0.35), clamp(0.35 + dens * 0.45 + silverLining * 0.35, 0.0, 1.4));
    vec3 cloudShadow = mix(uSkyZenith * 0.55, uSkyMid * 0.5, 0.5);
    vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.32, 0.84, dens)) + uLightColor * silverLining * (1.0 - dens * 0.5) * 0.45;
    // Storm lightning illuminates cloud undersides from within
    if (flash > 0.005) {
      float boltZone = smoothstep(0.45, 0.95, fbm2(cUv * 0.9 + vec2(floor(uTime * 0.2) * 3.1, 1.4)));
      cloudCol += vec3(0.78, 0.88, 1.0) * flash * (0.45 + 1.85 * boltZone);
    }
    col = mix(col, cloudCol, mask * mix(0.45, 0.92, uCloudCover));
  }

  // Crisp HDR sun disc
  if (includeDisk && sunDir.y > -0.05) {
    float discEdge = cos(0.015 * uLightSize);
    float disc = smoothstep(discEdge - 0.0014, discEdge + 0.0003, sunCos);
    col += uLightColor * disc * uSunIntensity * 5.2 * smoothstep(-0.04, 0.02, sunDir.y) * (1.0 - cloudMaskOut * 0.72);
  }

  return col;
}
`;

const SKY_DOME_VERT = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_DOME_FRAG = /* glsl */ `
precision highp float;
in vec3 vDir;

layout(location = 0) out vec4 outBeauty;
layout(location = 1) out vec4 outOptics;

${WATER_NOISE_AND_TONEMAP_GLSL}
${STUDIO_SKY_HDR_GLSL}

void main() {
  vec3 hdr = sampleStudioSkyHDR(normalize(vDir), true);
  // Alpha = 0.0 marks sky pixels; outOptics = 0 keeps MRT ripple channels strictly water-only
  outBeauty = vec4(hdr, 0.0);
  outOptics = vec4(0.0);
}
`;

const OCEAN_STUDIO_VERT = /* glsl */ `
uniform sampler2D uDisp0;
uniform sampler2D uDisp1;
uniform sampler2D uDisp2;
uniform sampler2D uPdeTex;
uniform vec3 uCascadeLengths;
uniform vec2 uCamXZ;
uniform vec2 uPdeOriginXZ;
uniform float uPdeSpanM;
uniform float uPdeStrength;
uniform int uFftActive;
uniform float uTime;
uniform float uTurbulence;

out vec3 vWorldPos;
out float vCamDist;
out float vTotalHeight;

void main() {
  vec3 worldBase = vec3(position.x + uCamXZ.x, 0.0, position.z + uCamXZ.y);
  float dist = length(worldBase.xz - cameraPosition.xz);

  vec3 disp = vec3(0.0);
  if (uFftActive == 1) {
    vec2 uv0 = worldBase.xz / uCascadeLengths.x;
    vec2 uv1 = worldBase.xz / uCascadeLengths.y;
    vec2 uv2 = worldBase.xz / uCascadeLengths.z;

    float fade1 = 1.0 - smoothstep(140.0, 560.0, dist);
    float fade2 = 1.0 - smoothstep(24.0, 120.0, dist);

    vec3 d0 = textureLod(uDisp0, uv0, 0.0).xyz;
    vec3 d1 = textureLod(uDisp1, uv1, 0.0).xyz * fade1;
    vec3 d2 = textureLod(uDisp2, uv2, 0.0).xyz * fade2;
    disp = d0 + d1 + d2;
  } else {
    float w1 = sin(worldBase.x * 0.14 + worldBase.z * 0.08 - uTime * 1.4) * 0.35 * uTurbulence;
    float w2 = sin(worldBase.x * 0.31 - worldBase.z * 0.24 - uTime * 2.1) * 0.14 * uTurbulence;
    disp.y = (w1 + w2) * (1.0 - smoothstep(180.0, 700.0, dist));
  }

  // Real 3D geometric displacement from the 256x256 GPU Shallow-Water PDE & Kelvin wake
  if (uPdeStrength > 0.01) {
    vec2 pdeUv = (worldBase.xz - uPdeOriginXZ) / uPdeSpanM + 0.5;
    if (pdeUv.x > 0.01 && pdeUv.x < 0.99 && pdeUv.y > 0.01 && pdeUv.y < 0.99) {
      float edgeEnv = smoothstep(0.01, 0.10, pdeUv.x) * (1.0 - smoothstep(0.90, 0.99, pdeUv.x))
                    * smoothstep(0.01, 0.10, pdeUv.y) * (1.0 - smoothstep(0.90, 0.99, pdeUv.y));
      float pdeH = textureLod(uPdeTex, pdeUv, 0.0).r;
      disp.y += pdeH * 0.42 * uPdeStrength * edgeEnv;
    }
  }

  vec3 displaced = worldBase + disp;
  vWorldPos = displaced;
  vCamDist = dist;
  vTotalHeight = disp.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(displaced, 1.0);
}
`;

const OCEAN_STUDIO_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uDisp0;
uniform sampler2D uDisp1;
uniform sampler2D uDisp2;
uniform sampler2D uDeriv0;
uniform sampler2D uDeriv1;
uniform sampler2D uDeriv2;
uniform sampler2D uPdeTex;
uniform vec3 uCascadeLengths;
uniform vec2 uWindDir;
uniform vec2 uPdeOriginXZ;
uniform float uPdeSpanM;
uniform int uFftActive;
uniform int uAovMode;

uniform float uIor;
uniform float uChromeBlend;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform float uSssIntensity;
uniform float uTurbidity;
uniform float uDepth;
uniform float uCausticIntensity;
uniform float uChromaticCaustics;
uniform float uRoughnessFloor;
uniform float uLeadrStrength;
uniform float uGlitterBoost;
uniform float uFoamIntensity;
uniform float uSelfReflection;
uniform float uSelfShadow;
uniform float uMicroDetail;
uniform float uTurbulence;
uniform float uRain;
uniform float uPdeStrength;

in vec3 vWorldPos;
in float vCamDist;
in float vTotalHeight;

layout(location = 0) out vec4 outBeauty;
layout(location = 1) out vec4 outOptics;

${WATER_NOISE_AND_TONEMAP_GLSL}
${RAIN_RINGS_GLSL}
${WATER_OPTICS_GLSL}
${STUDIO_SKY_HDR_GLSL}

float seabedCaustics(vec2 p, float t) {
  vec2 uv1 = p * 0.38 + vec2(t * 0.22, -t * 0.16);
  vec2 uv2 = p * 0.64 - vec2(t * 0.18, t * 0.27);
  float w1 = abs(noise2D(uv1 + vec2(noise2D(uv1 * 0.9), -noise2D(uv2 * 0.8))) - 0.5);
  float w2 = abs(noise2D(uv2 + vec2(-noise2D(uv2 * 1.1), noise2D(uv1 * 0.7))) - 0.5);
  return pow(1.0 - smoothstep(0.0, 0.20, min(w1, w2)), 2.6);
}

float ggxDistribution(float NdotH, float alpha) {
  float a2 = alpha * alpha;
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * denom * denom, 1e-5);
}

float smithGeometry(float NdotV, float NdotL, float alpha) {
  float k = (alpha + 1.0) * (alpha + 1.0) * 0.125;
  float gv = NdotV / max(NdotV * (1.0 - k) + k, 1e-4);
  float gl = NdotL / max(NdotL * (1.0 - k) + k, 1e-4);
  return gv * gl;
}

float sampleMacroHeight(vec2 xz, float d1Fade) {
  float h0 = textureLod(uDisp0, xz / uCascadeLengths.x, 1.0).y;
  float h1 = textureLod(uDisp1, xz / uCascadeLengths.y, 1.0).y * d1Fade;
  return h0 + h1;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  vec2 windDir = normalize(uWindDir + vec2(1e-5, 0.0));
  vec2 windCross = vec2(-windDir.y, windDir.x);

  float sx = 0.0;
  float sz = 0.0;
  float foamAccum = 0.0;
  float jacobianMin = 1.0;
  float d1Fade = 1.0 - smoothstep(140.0, 780.0, vCamDist);

  if (uFftActive == 1) {
    vec2 uv0 = vWorldPos.xz / uCascadeLengths.x;
    vec2 uv1 = vWorldPos.xz / uCascadeLengths.y;
    vec2 uv2 = vWorldPos.xz / uCascadeLengths.z;

    vec4 der0 = texture(uDeriv0, uv0);
    vec4 der1 = texture(uDeriv1, uv1);
    vec4 der2 = texture(uDeriv2, uv2);

    float d2Fade = 1.0 - smoothstep(26.0, 210.0, vCamDist);

    sx = der0.x + der1.x * d1Fade + der2.x * d2Fade;
    sz = der0.y + der1.y * d1Fade + der2.y * d2Fade;

    float f0 = texture(uDisp0, uv0).a;
    float f1 = texture(uDisp1, uv1).a;
    float f2 = texture(uDisp2, uv2).a;
    foamAccum = f0 * 0.55 + f1 * 0.72 + f2 * 0.35;
    jacobianMin = min(der0.w, min(der1.w, der2.w));
  } else {
    float eps = 0.18;
    float h0 = fbm2(vWorldPos.xz * 0.16 - windDir * uTime * 0.45);
    float hx = fbm2((vWorldPos.xz + vec2(eps, 0.0)) * 0.16 - windDir * uTime * 0.45);
    float hz = fbm2((vWorldPos.xz + vec2(0.0, eps)) * 0.16 - windDir * uTime * 0.45);
    sx = (hx - h0) / eps * 1.4 * uTurbulence;
    sz = (hz - h0) / eps * 1.4 * uTurbulence;
  }

  // 4th-scale smooth analytic capillary ripple octave
  float microFade = 1.0 - smoothstep(3.5, 54.0, vCamDist);
  if (uMicroDetail > 0.01 && microFade > 0.005) {
    vec2 p = vWorldPos.xz;
    vec2 d1 = normalize(windDir * 0.92 + windCross * 0.39);
    vec2 d2 = normalize(windDir * 0.84 - windCross * 0.54);
    vec2 d3 = normalize(windDir * 0.60 + windCross * 0.80);
    float warp = fbm2(p * 0.45 - windDir * (uTime * 0.42)) * 2.2;
    float p1 = dot(p, d1) * 4.2 - uTime * 3.4 + warp;
    float p2 = dot(p, d2) * 6.8 - uTime * 4.7 - warp * 0.85;
    float p3 = dot(p, d3) * 10.5 - uTime * 6.1 + warp * 0.5;
    float gain = uMicroDetail * microFade * (0.35 + 0.65 * clamp(uTurbulence, 0.0, 1.4));
    vec2 gradCap = (d1 * cos(p1) * 0.075 + d2 * cos(p2) * 0.048 + d3 * cos(p3) * 0.026) * gain;
    sx += gradCap.x;
    sz += gradCap.y;
  }

  // GPU 256x256 Shallow-Water 2D PDE & Kelvin Ship Wake coupling (true signed RGBA16F!)
  if (uPdeStrength > 0.01) {
    vec2 pdeUv = (vWorldPos.xz - uPdeOriginXZ) / uPdeSpanM + 0.5;
    if (pdeUv.x > 0.01 && pdeUv.x < 0.99 && pdeUv.y > 0.01 && pdeUv.y < 0.99) {
      vec4 pde = texture(uPdeTex, pdeUv);
      float edgeEnv = smoothstep(0.01, 0.10, pdeUv.x) * (1.0 - smoothstep(0.90, 0.99, pdeUv.x))
                    * smoothstep(0.01, 0.10, pdeUv.y) * (1.0 - smoothstep(0.90, 0.99, pdeUv.y));
      sx += pde.z * 1.45 * uPdeStrength * edgeEnv;
      sz += pde.w * 1.45 * uPdeStrength * edgeEnv;
      foamAccum += smoothstep(0.20, 0.88, abs(pde.r) * 1.55) * 0.78 * uPdeStrength * edgeEnv;
    }
  }

  // Multi-scale raindrop capillary impact rings
  if (uRain > 0.01) {
    float rainFade = 1.0 - smoothstep(8.0, 58.0, vCamDist);
    if (rainFade > 0.005) {
      vec3 r1 = rainRings(vWorldPos.xz * 1.15, uTime);
      vec3 r2 = rainRings(vWorldPos.xz * 0.72 + 13.7, uTime * 0.84 + 0.35);
      vec2 rSlope = (r1.xy + r2.xy) * uRain * rainFade * 0.65;
      sx += rSlope.x;
      sz += rSlope.y;
    }
  }

  vec3 N = normalize(vec3(-sx, 1.0, -sz));

  // LEADR / Toksvig screen-space normal-variance anti-aliasing
  vec3 dNdx = dFdx(N);
  vec3 dNdy = dFdy(N);
  float screenVariance = clamp((dot(dNdx, dNdx) + dot(dNdy, dNdy)) * 0.5, 0.0, 0.45);
  float distRough = smoothstep(38.0, 820.0, vCamDist) * (0.045 + 0.095 * clamp(uTurbulence, 0.0, 1.5));
  float effAlpha = clamp(sqrt(uRoughnessFloor * uRoughnessFloor + (screenVariance * 0.68 + distRough * distRough) * uLeadrStrength), 0.012, 0.65);

  float NdotV = max(dot(N, V), 0.005);
  vec3 rawR = reflect(-V, N);
  vec3 R = rawR;
  if (R.y < 0.015) {
    R = normalize(vec3(R.x, 0.015 + effAlpha * 0.32, R.z));
  }

  float fDiel = exactDielectricFresnel(NdotV, uIor);
  float fMetal = mix(0.68, 0.98, pow(1.0 - NdotV, 4.0));
  float fresnel = mix(fDiel, fMetal, uChromeBlend);

  vec3 reflDirSoft = normalize(mix(R, vec3(R.x, max(R.y, 0.08) + effAlpha * 0.45, R.z), clamp(effAlpha * 1.2, 0.0, 0.7)));
  vec3 skyRefl = sampleStudioSkyHDR(reflDirSoft, true);

  // --- Multi-Bounce Raymarched Wave-on-Wave Self-Reflection & Horizon Occlusion ---
  if (uFftActive == 1 && uSelfReflection > 0.01 && rawR.y < 0.34 && vCamDist < 360.0) {
    float selfOccl = 0.0;
    float nearFade = 1.0 - smoothstep(140.0, 360.0, vCamDist);
    float steps[5];
    steps[0] = 1.5; steps[1] = 3.8; steps[2] = 8.2; steps[3] = 16.0; steps[4] = 30.0;
    vec3 marchDir = normalize(vec3(rawR.x, max(rawR.y, -0.18), rawR.z));
    for (int i = 0; i < 5; i++) {
      vec3 p = vWorldPos + marchDir * steps[i];
      float hWave = sampleMacroHeight(p.xz, d1Fade);
      float pen = smoothstep(-0.04, 0.28, hWave - p.y);
      selfOccl = max(selfOccl, pen * (1.0 - float(i) * 0.14));
    }
    if (selfOccl > 0.005) {
      vec3 bounceDir = normalize(vec3(R.x, abs(R.y) + 0.22, R.z));
      vec3 bounceEnv = sampleStudioSkyHDR(bounceDir, false) * (0.18 + 0.14 * uChromeBlend);
      vec3 waveBackface = mix(uDeepColor * 0.65, bounceEnv, clamp(fresnel * 0.65, 0.0, 0.85));
      skyRefl = mix(skyRefl, waveBackface, selfOccl * uSelfReflection * nearFade * 0.90);
    }
  }

  // --- Raymarched Wave-Crest Sun Self-Shadowing ---
  float sunShadow = 1.0;
  if (uFftActive == 1 && uSelfShadow > 0.01 && sunDir.y > 0.015 && sunDir.y < 0.50 && vCamDist < 280.0) {
    float sFade = 1.0 - smoothstep(110.0, 280.0, vCamDist);
    float occ = 0.0;
    float sSteps[4];
    sSteps[0] = 2.4; sSteps[1] = 6.2; sSteps[2] = 14.0; sSteps[3] = 27.0;
    for (int i = 0; i < 4; i++) {
      vec3 p = vWorldPos + sunDir * sSteps[i];
      float hWave = sampleMacroHeight(p.xz, d1Fade);
      occ = max(occ, smoothstep(-0.02, 0.30, hWave - p.y) * (1.0 - float(i) * 0.18));
    }
    sunShadow = 1.0 - occ * uSelfShadow * sFade * 0.78;
  }

  // Beer-Lambert depth absorption + Prismatic Chromatic R/G/B Dispersion Caustics
  vec3 refrDir = refract(-V, N, 1.0 / max(uIor, 1.05));
  float refrDown = max(-refrDir.y, 0.14);
  float pathLen = uDepth / refrDown;
  vec3 transmittance = exp(-vec3(0.45, 0.065, 0.022) * pathLen * uTurbidity);

  vec3 causticRgb = vec3(0.0);
  float depthFade = smoothstep(38.0, 1.2, uDepth) * uCausticIntensity;
  if (depthFade > 0.005) {
    vec2 seabedG = vWorldPos.xz + refrDir.xz * (uDepth / refrDown);
    float cG = seabedCaustics(seabedG, uTime);
    if (uChromaticCaustics > 0.02) {
      vec3 rDirR = refract(-V, N, 1.0 / max(uIor - 0.010 * uChromaticCaustics, 1.05));
      vec3 rDirB = refract(-V, N, 1.0 / max(uIor + 0.016 * uChromaticCaustics, 1.05));
      float cR = seabedCaustics(vWorldPos.xz + rDirR.xz * (uDepth / max(-rDirR.y, 0.14)), uTime);
      float cB = seabedCaustics(vWorldPos.xz + rDirB.xz * (uDepth / max(-rDirB.y, 0.14)), uTime);
      causticRgb = mix(vec3(cG), vec3(cR, cG, cB), uChromaticCaustics) * depthFade;
    } else {
      causticRgb = vec3(cG) * depthFade;
    }
  }

  // Subsurface forward-scattering through backlit elevated wave crests
  float crestFactor = smoothstep(-0.15, 1.15, vTotalHeight);
  float backLight = pow(max(dot(V, normalize(-sunDir + N * 0.58)), 0.0), 3.4);
  float sss = backLight * (0.35 + 0.65 * crestFactor) * uSssIntensity * max(uSunIntensity * 0.45, 0.25) * (0.45 + 0.55 * sunShadow);

  vec3 waterBody = mix(uDeepColor, uShallowColor, clamp(crestFactor * 0.48 + sss * 0.65, 0.0, 1.0));
  waterBody += uShallowColor * uLightColor * sss * 0.35;
  vec3 seabedCol = mix(uShallowColor * 0.55, vec3(0.72, 0.68, 0.58), 0.55);
  waterBody += seabedCol * (vec3(0.28) + 1.48 * causticRgb) * transmittance * max(uAmbientIntensity, 0.25);

  // Dual-lobe GGX specular glint + wide Cox-Munk glitter column (supports night moon glitter too!)
  vec3 specular = vec3(0.0);
  vec3 activeLightDir = sunDir;
  float lightVis = smoothstep(-0.06, 0.03, sunDir.y);
  if (uSkyMode == 1 && sunDir.y < -0.02) {
    // Moonlight glitter path on night seas
    activeLightDir = normalize(vec3(sunDir.x * 0.8 + 0.14, max(0.24, abs(sunDir.y) + 0.20), -abs(sunDir.z) - 0.55));
    lightVis = smoothstep(0.02, -0.06, sunDir.y) * 0.72;
  }

  float NdotL = max(dot(N, activeLightDir), 0.0);
  if (lightVis > 0.005 && uSunIntensity > 0.01) {
    vec3 H = normalize(activeLightDir + V);
    float NdotH = max(dot(N, H), 0.0);
    float specAlpha = clamp(effAlpha * mix(0.65, 1.65, clamp((uLightSize - 0.3) / 3.7, 0.0, 1.0)), 0.008, 0.65);
    float D = ggxDistribution(NdotH, specAlpha);
    float G = smithGeometry(NdotV, max(NdotL, 0.05), specAlpha);
    float ggx = min((D * G * fresnel) / max(4.0 * NdotV * max(NdotL, 0.14), 0.05), 24.0);

    vec3 meanN = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.55));
    vec2 cmLobe = coxMunkGlitterLobe(meanN, H, max(specAlpha * specAlpha * 2.2, 0.005));
    specular = uLightColor * uSunIntensity * uGlitterBoost * lightVis * sunShadow * (ggx * 0.14 + cmLobe.x * 0.026 + cmLobe.y * 0.014);
  }

  // Secondary chrome rim glint on wave ridges in studio/neon modes
  if (uSkyMode == 0 || uSkyMode == 2) {
    vec3 rimDir = normalize(vec3(-sunDir.x, max(0.24, sunDir.y + 0.12), -sunDir.z));
    vec3 Hr = normalize(rimDir + V);
    float Dr = ggxDistribution(max(dot(N, Hr), 0.0), max(effAlpha * 1.15, 0.022));
    specular += uAccentLight * min(Dr, 16.0) * fresnel * uSunIntensity * 0.036 * (0.35 + 0.65 * uChromeBlend);
  }

  // Storm lightning transient specular gleam across wave crests
  float flash = stormFlashEnvelope(uTime);
  if (flash > 0.005) {
    specular += vec3(0.82, 0.90, 1.0) * flash * fresnel * (0.25 + 0.95 * crestFactor);
  }

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel, 0.0, 0.99)) + specular;

  // Dupuy-Bruneton persistent cellular Jacobian whitecap & Kelvin wake foam
  float cellular = fbm2(vWorldPos.xz * 0.85 - windDir * (uTime * 0.35));
  float fineBubbles = noise2D(vWorldPos.xz * 3.8 + vec2(cellular * 1.4, -uTime * 0.5));
  float foamMask = clamp(smoothstep(0.24, 1.12, foamAccum) * smoothstep(0.26, 0.78, cellular * 0.72 + fineBubbles * 0.42) * uFoamIntensity, 0.0, 0.96);
  vec3 foamLight = mix(uSkyHorizon * 0.55 + uAmbientIntensity * 0.35, uLightColor * (0.45 + 0.32 * uSunIntensity), 0.55);
  color = mix(color, clamp(foamLight, vec3(0.08), vec3(2.4)), foamMask);

  // Aerial perspective horizon blend matched 1:1 to sky dome
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec3 horizonSky = sampleStudioSkyHDR(normalize(vec3(viewDir.x, 0.008, viewDir.z)), false);
  float fogStart = mix(220.0, 85.0, clamp(uHazeDensity * 0.65, 0.0, 1.0));
  float fogEnd = mix(1280.0, 560.0, clamp(uHazeDensity * 0.65, 0.0, 1.0));
  float distFade = smoothstep(fogStart, fogEnd, vCamDist);
  color = mix(color, horizonSky, distFade);

  // Exact physically separated MRT optical AOVs for post-processing ripple isolation!
  float slopeMag = length(vec2(sx, sz));
  vec2 toCamXZ = normalize(cameraPosition.xz - vWorldPos.xz + vec2(1e-5, 0.0));
  float frontSlope = max(dot(vec2(-sx, -sz), toCamXZ), 0.0);
  float specLuma = dot(specular, vec3(0.2126, 0.7152, 0.0722));
  float reflHighlight = max(dot(skyRefl, vec3(0.2126, 0.7152, 0.0722)) - 0.24, 0.0) * fresnel;
  float pureSpecChannel = (specLuma * 1.05 + reflHighlight * (0.42 + 0.36 * uChromeBlend)) * (1.0 - distFade * 0.92);
  float fresnelRimChannel = fresnel * smoothstep(0.16, 0.82, frontSlope * 1.35 + slopeMag * 0.45) * (1.0 - distFade * 0.85);
  float crestCurvChannel = clamp((max(0.0, 1.0 - jacobianMin) * 0.85 + crestFactor * 0.35 + smoothstep(0.22, 0.85, slopeMag) * 0.72) * (1.0 - distFade * 0.80), 0.0, 4.0);
  outOptics = vec4(pureSpecChannel, fresnelRimChannel, crestCurvChannel, foamMask * (1.0 - distFade));

  // Diagnostic AOV buffer overrides (when postMode == "diagnostic-aov")
  if (uAovMode == 1) {
    outBeauty = vec4(N * 0.5 + 0.5, 1.0);
    return;
  }
  if (uAovMode == 2) {
    float cosB = 1.0 / sqrt(1.0 + uIor * uIor);
    float brewster = exp(-sq((NdotV - cosB) / 0.016));
    outBeauty = vec4(mix(vec3(fresnel), vec3(0.12, 0.94, 0.98), brewster * 0.88), 1.0);
    return;
  }
  if (uAovMode == 3) {
    outBeauty = vec4(acesFilm(specular * 1.5), 1.0);
    return;
  }
  if (uAovMode == 4) {
    float fold = clamp(1.0 - jacobianMin, 0.0, 1.0);
    vec3 colF = mix(vec3(0.03, 0.08, 0.16), vec3(0.18, 0.72, 0.95), fold);
    colF = mix(colF, vec3(1.0, 0.58, 0.15), foamMask);
    outBeauty = vec4(colF, 1.0);
    return;
  }
  if (uAovMode == 5) {
    float hNorm = clamp(vTotalHeight * 0.35 + 0.5, 0.0, 1.0);
    outBeauty = vec4(mix(vec3(0.03, 0.07, 0.14), vec3(0.92, 0.96, 1.0), hNorm), 1.0);
    return;
  }
  if (uAovMode == 6) {
    outBeauty = vec4(acesFilm(transmittance * 0.4 + causticRgb * 1.15), 1.0);
    return;
  }

  outBeauty = vec4(color, 1.0);
}
`;

function buildRadialOceanGeometry(rings = 136, sectors = 176): THREE.BufferGeometry {
  const rMin = 0.35;
  const rMax = 1800;
  const vertCount = 1 + rings * sectors;
  const positions = new Float32Array(vertCount * 3);
  positions[0] = 0;
  positions[1] = 0;
  positions[2] = 0;

  let vIdx = 1;
  for (let r = 1; r <= rings; r++) {
    const t = r / rings;
    const radius = rMin * Math.pow(rMax / rMin, Math.pow(t, 1.48));
    for (let s = 0; s < sectors; s++) {
      const ang = (s / sectors) * Math.PI * 2;
      positions[vIdx * 3] = Math.cos(ang) * radius;
      positions[vIdx * 3 + 1] = 0;
      positions[vIdx * 3 + 2] = Math.sin(ang) * radius;
      vIdx++;
    }
  }

  const indices: number[] = [];
  for (let s = 0; s < sectors; s++) {
    const next = (s + 1) % sectors;
    indices.push(0, 1 + next, 1 + s);
  }
  for (let r = 1; r < rings; r++) {
    const innerStart = 1 + (r - 1) * sectors;
    const outerStart = 1 + r * sectors;
    for (let s = 0; s < sectors; s++) {
      const next = (s + 1) % sectors;
      const a = innerStart + s;
      const b = innerStart + next;
      const c = outerStart + s;
      const d = outerStart + next;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

export interface RippleEngineStats {
  readonly fps: number;
  readonly frameMs: number;
  readonly simTimeSec: number;
  readonly varianceM0: number;
  readonly fftSupported: boolean;
}

export interface RippleStage3DHandle {
  readonly setTimeSec: (t: number) => void;
  readonly stepFrame: (deltaSec: number) => void;
  readonly dropImpulse: () => void;
  readonly clearPde: () => void;
  readonly capturePngDataUrl: () => string | null;
  readonly getCanvas: () => HTMLCanvasElement | null;
}

export interface RippleStage3DProps {
  readonly params: RippleStudioParams;
  readonly playing: boolean;
  readonly wireframe: boolean;
  readonly autoOrbit: boolean;
  readonly clickToRipple: boolean;
  readonly splitCompare: boolean;
  readonly splitPos: number;
  readonly onSplitPosChange?: (pos: number) => void;
  readonly onCameraChange?: (patch: {
    readonly cameraPitchDeg: number;
    readonly cameraYawDeg: number;
    readonly cameraDistM: number;
  }) => void;
  readonly onStats?: (stats: RippleEngineStats) => void;
}

function hexToLinearVec3(hex: string, out: THREE.Vector3): THREE.Vector3 {
  const c = new THREE.Color(hex);
  return out.set(c.r, c.g, c.b);
}

export const RippleStage3D = forwardRef<RippleStage3DHandle, RippleStage3DProps>(
  function RippleStage3D(
    {
      params,
      playing,
      wireframe,
      autoOrbit,
      clickToRipple,
      splitCompare,
      splitPos,
      onSplitPosChange,
      onCameraChange,
      onStats,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const paramsRef = useRef(params);
    const playingRef = useRef(playing);
    const wireframeRef = useRef(wireframe);
    const autoOrbitRef = useRef(autoOrbit);
    const clickToRippleRef = useRef(clickToRipple);
    const splitCompareRef = useRef(splitCompare);
    const splitPosRef = useRef(splitPos);
    const onCamRef = useRef(onCameraChange);
    const onStatsRef = useRef(onStats);

    const simTimeRef = useRef<number>(4.2);
    const forceRenderRef = useRef<boolean>(true);
    const pdeRef = useRef<OceanPdeGpuEngine | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const [webglError, setWebglError] = useState<string | null>(null);

    paramsRef.current = params;
    playingRef.current = playing;
    wireframeRef.current = wireframe;
    autoOrbitRef.current = autoOrbit;
    clickToRippleRef.current = clickToRipple;
    splitCompareRef.current = splitCompare;
    splitPosRef.current = splitPos;
    onCamRef.current = onCameraChange;
    onStatsRef.current = onStats;

    useImperativeHandle(
      ref,
      () => ({
        setTimeSec(t: number) {
          simTimeRef.current = Math.max(0, t);
          forceRenderRef.current = true;
        },
        stepFrame(deltaSec: number) {
          simTimeRef.current = Math.max(0, simTimeRef.current + deltaSec);
          forceRenderRef.current = true;
        },
        dropImpulse() {
          if (pdeRef.current) {
            const rx = 0.34 + Math.random() * 0.32;
            const ry = 0.34 + Math.random() * 0.32;
            pdeRef.current.addImpulse(rx, ry, 0.022, 0.95);
            forceRenderRef.current = true;
          }
        },
        clearPde() {
          pdeRef.current?.clear();
          forceRenderRef.current = true;
        },
        capturePngDataUrl() {
          const r = rendererRef.current;
          if (!r) return null;
          forceRenderRef.current = true;
          return r.domElement.toDataURL("image/png");
        },
        getCanvas() {
          return rendererRef.current?.domElement ?? null;
        },
      }),
      [],
    );

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: false,
          powerPreference: "high-performance",
          preserveDrawingBuffer: true,
        });
      } catch {
        setWebglError("WebGL 2 context unavailable in this browser.");
        return;
      }
      rendererRef.current = renderer;

      const initW = Math.max(container.clientWidth || 960, 64);
      const initH = Math.max(container.clientHeight || 540, 64);
      const initialDpr = Math.min(window.devicePixelRatio || 1, paramsRef.current.dprCap);
      renderer.setPixelRatio(initialDpr);
      renderer.setSize(initW, initH, false);
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const fftEngine = new OceanFftGpuEngine(renderer, paramsRef.current);
      const pdeEngine = new OceanPdeGpuEngine(renderer, 256);
      pdeRef.current = pdeEngine;
      const postPipeline = new RipplePostPipeline(
        renderer,
        Math.round(initW * initialDpr),
        Math.round(initH * initialDpr),
      );

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(paramsRef.current.fovDeg, initW / initH, 0.25, 4000);

      const sharedSkyUniforms = {
        uSkyMode: { value: 0 },
        uSkyZenith: { value: new THREE.Vector3() },
        uSkyMid: { value: new THREE.Vector3() },
        uSkyHorizon: { value: new THREE.Vector3() },
        uLightColor: { value: new THREE.Vector3() },
        uAccentLight: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(-0.2, 0.3, -0.9) },
        uSunIntensity: { value: 1.95 },
        uLightSize: { value: 1.05 },
        uHazeDensity: { value: 0.22 },
        uCloudCover: { value: 0.25 },
        uStudioRibCount: { value: 5 },
        uStudioStripElev: { value: 0.36 },
        uStudioHorizonGlow: { value: 0.95 },
        uAmbientIntensity: { value: 0.58 },
        uAuroraIntensity: { value: 0 },
        uStormLightning: { value: 0 },
        uTime: { value: 0 },
      };

      const skyGeo = new THREE.SphereGeometry(2400, 40, 24);
      const skyMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SKY_DOME_VERT,
        fragmentShader: SKY_DOME_FRAG,
        uniforms: sharedSkyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
      });
      const skyMesh = new THREE.Mesh(skyGeo, skyMat);
      scene.add(skyMesh);

      const oceanGeo = buildRadialOceanGeometry(136, 176);
      const oceanUniforms = {
        ...sharedSkyUniforms,
        uDisp0: { value: null as THREE.Texture | null },
        uDisp1: { value: null as THREE.Texture | null },
        uDisp2: { value: null as THREE.Texture | null },
        uDeriv0: { value: null as THREE.Texture | null },
        uDeriv1: { value: null as THREE.Texture | null },
        uDeriv2: { value: null as THREE.Texture | null },
        uPdeTex: { value: pdeEngine.getTexture() },
        uCascadeLengths: { value: new THREE.Vector3(236, 41.3, 6.7) },
        uCamXZ: { value: new THREE.Vector2(0, 0) },
        uWindDir: { value: new THREE.Vector2(0.9, 0.4) },
        uPdeOriginXZ: { value: new THREE.Vector2(0, 0) },
        uPdeSpanM: { value: 84 },
        uFftActive: { value: fftEngine.supported ? 1 : 0 },
        uAovMode: { value: 0 },
        uIor: { value: 1.48 },
        uChromeBlend: { value: 0.52 },
        uDeepColor: { value: new THREE.Vector3() },
        uShallowColor: { value: new THREE.Vector3() },
        uSssIntensity: { value: 0.5 },
        uTurbidity: { value: 0.65 },
        uDepth: { value: 28 },
        uCausticIntensity: { value: 0.22 },
        uChromaticCaustics: { value: 0.65 },
        uRoughnessFloor: { value: 0.024 },
        uLeadrStrength: { value: 1.25 },
        uGlitterBoost: { value: 1.35 },
        uFoamIntensity: { value: 0.24 },
        uSelfReflection: { value: 0.72 },
        uSelfShadow: { value: 0.55 },
        uMicroDetail: { value: 1.05 },
        uTurbulence: { value: 0.92 },
        uRain: { value: 0 },
        uPdeStrength: { value: 0.85 },
      };

      const oceanMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: OCEAN_STUDIO_VERT,
        fragmentShader: OCEAN_STUDIO_FRAG,
        uniforms: oceanUniforms,
        wireframe: false,
      });
      const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
      oceanMesh.frustumCulled = false;
      scene.add(oceanMesh);

      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let yawDeg = paramsRef.current.cameraYawDeg;
      let pitchDeg = paramsRef.current.cameraPitchDeg;
      let distM = paramsRef.current.cameraDistM;
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const hitPt = new THREE.Vector3();

      const injectAtClient = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
        ndc.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);
        if (raycaster.ray.intersectPlane(waterPlane, hitPt)) {
          const origin = oceanUniforms.uPdeOriginXZ.value;
          const span = oceanUniforms.uPdeSpanM.value;
          const u = (hitPt.x - origin.x) / span + 0.5;
          const v = (hitPt.z - origin.y) / span + 0.5;
          pdeEngine.addImpulse(u, v, 0.017, 0.75);
          forceRenderRef.current = true;
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        renderer.domElement.setPointerCapture(e.pointerId);
        if (clickToRippleRef.current && !e.shiftKey) {
          injectAtClient(e.clientX, e.clientY);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!dragging) return;
        if (clickToRippleRef.current && !e.shiftKey) {
          injectAtClient(e.clientX, e.clientY);
          return;
        }
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        yawDeg = ((yawDeg - dx * 0.28 + 540) % 360) - 180;
        pitchDeg = Math.max(4, Math.min(84, pitchDeg + dy * 0.22));
        forceRenderRef.current = true;
        onCamRef.current?.({
          cameraPitchDeg: Math.round(pitchDeg),
          cameraYawDeg: Math.round(yawDeg),
          cameraDistM: Math.round(distM),
        });
      };

      const onPointerUp = (e: PointerEvent) => {
        dragging = false;
        try {
          renderer.domElement.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore if already released.
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        distM = Math.max(6, Math.min(65, distM + e.deltaY * 0.025));
        forceRenderRef.current = true;
        onCamRef.current?.({
          cameraPitchDeg: Math.round(pitchDeg),
          cameraYawDeg: Math.round(yawDeg),
          cameraDistM: Math.round(distM),
        });
      };

      renderer.domElement.addEventListener("pointerdown", onPointerDown);
      renderer.domElement.addEventListener("pointermove", onPointerMove);
      renderer.domElement.addEventListener("pointerup", onPointerUp);
      renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

      let lastDprCap = paramsRef.current.dprCap;
      const syncSize = () => {
        const w = Math.max(container.clientWidth || 960, 64);
        const h = Math.max(container.clientHeight || 540, 64);
        const dpr = Math.min(window.devicePixelRatio || 1, paramsRef.current.dprCap);
        lastDprCap = paramsRef.current.dprCap;
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        postPipeline.resize(Math.round(w * dpr), Math.round(h * dpr));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        forceRenderRef.current = true;
      };

      const resizeObserver = new ResizeObserver(syncSize);
      resizeObserver.observe(container);

      let lastNow = performance.now();
      let frames = 0;
      let statAccumMs = 0;
      let rafId = 0;

      const syncUniforms = (t: number) => {
        const p = paramsRef.current;
        if (p.dprCap !== lastDprCap) syncSize();
        if (Math.abs(camera.fov - p.fovDeg) > 0.1) {
          camera.fov = p.fovDeg;
          camera.updateProjectionMatrix();
        }
        if (!dragging && !autoOrbitRef.current) {
          yawDeg = p.cameraYawDeg;
          pitchDeg = p.cameraPitchDeg;
          distM = p.cameraDistM;
        }

        oceanMat.wireframe = wireframeRef.current;
        sharedSkyUniforms.uSkyMode.value = SKY_MODE_INDEX[p.skyMode];
        hexToLinearVec3(p.skyZenithHex, sharedSkyUniforms.uSkyZenith.value);
        hexToLinearVec3(p.skyMidHex, sharedSkyUniforms.uSkyMid.value);
        hexToLinearVec3(p.skyHorizonHex, sharedSkyUniforms.uSkyHorizon.value);
        hexToLinearVec3(p.lightColorHex, sharedSkyUniforms.uLightColor.value);
        hexToLinearVec3(p.accentLightHex, sharedSkyUniforms.uAccentLight.value);

        const el = (p.sunElevationDeg * Math.PI) / 180;
        const az = (p.sunAzimuthDeg * Math.PI) / 180;
        sharedSkyUniforms.uSunDir.value
          .set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
          .normalize();
        sharedSkyUniforms.uSunIntensity.value = p.sunIntensity;
        sharedSkyUniforms.uLightSize.value = p.lightSize;
        sharedSkyUniforms.uHazeDensity.value = p.hazeDensity;
        sharedSkyUniforms.uCloudCover.value = p.cloudCover;
        sharedSkyUniforms.uStudioRibCount.value = p.studioRibCount;
        sharedSkyUniforms.uStudioStripElev.value = p.studioStripElev;
        sharedSkyUniforms.uStudioHorizonGlow.value = p.studioHorizonGlow;
        sharedSkyUniforms.uAmbientIntensity.value = p.ambientIntensity;
        sharedSkyUniforms.uAuroraIntensity.value = p.auroraIntensity;
        sharedSkyUniforms.uStormLightning.value = p.stormLightning;
        sharedSkyUniforms.uTime.value = t;

        oceanUniforms.uAovMode.value = p.postMode === "diagnostic-aov" ? AOV_INDEX[p.diagnosticAov] : 0;
        oceanUniforms.uIor.value = p.ior;
        oceanUniforms.uChromeBlend.value = p.chromeBlend;
        hexToLinearVec3(p.deepColorHex, oceanUniforms.uDeepColor.value);
        hexToLinearVec3(p.shallowColorHex, oceanUniforms.uShallowColor.value);
        oceanUniforms.uSssIntensity.value = p.sssIntensity;
        oceanUniforms.uTurbidity.value = p.turbidity;
        oceanUniforms.uDepth.value = p.depthMeters;
        oceanUniforms.uCausticIntensity.value = p.causticIntensity;
        oceanUniforms.uChromaticCaustics.value = p.chromaticCaustics;
        oceanUniforms.uRoughnessFloor.value = p.roughnessFloor;
        oceanUniforms.uLeadrStrength.value = p.leadrStrength;
        oceanUniforms.uGlitterBoost.value = p.glitterBoost;
        oceanUniforms.uFoamIntensity.value = p.foamIntensity;
        oceanUniforms.uSelfReflection.value = p.selfReflection;
        oceanUniforms.uSelfShadow.value = p.selfShadow;
        oceanUniforms.uMicroDetail.value = p.microDetail;
        oceanUniforms.uTurbulence.value = p.turbulence;
        oceanUniforms.uRain.value = p.rainAmount;
        oceanUniforms.uPdeStrength.value = p.pdeStrength;
        oceanUniforms.uPdeTex.value = pdeEngine.getTexture();

        const wRad = (p.windAngleDeg * Math.PI) / 180;
        oceanUniforms.uWindDir.value.set(Math.cos(wRad), Math.sin(wRad));

        if (fftEngine.supported) {
          const cascades = fftEngine.getCascades();
          oceanUniforms.uDisp0.value = cascades[0]!.displacement;
          oceanUniforms.uDisp1.value = cascades[1]!.displacement;
          oceanUniforms.uDisp2.value = cascades[2]!.displacement;
          oceanUniforms.uDeriv0.value = cascades[0]!.derivatives;
          oceanUniforms.uDeriv1.value = cascades[1]!.derivatives;
          oceanUniforms.uDeriv2.value = cascades[2]!.derivatives;
          oceanUniforms.uCascadeLengths.value.set(
            cascades[0]!.spec.lengthM,
            cascades[1]!.spec.lengthM,
            cascades[2]!.spec.lengthM,
          );
        }

        const pRad = (pitchDeg * Math.PI) / 180;
        const yRad = (yawDeg * Math.PI) / 180;
        const eyeY = Math.max(1.2, Math.sin(pRad) * distM);
        const hR = Math.cos(pRad) * distM;
        camera.position.set(Math.sin(yRad) * hR, eyeY, Math.cos(yRad) * hR);
        const lookZ = -Math.cos(pRad) * 18;
        camera.lookAt(
          -Math.sin(yRad) * Math.cos(pRad) * 18,
          0,
          Math.cos(yRad) * lookZ,
        );
        oceanUniforms.uCamXZ.value.set(camera.position.x, camera.position.z);
        skyMesh.position.copy(camera.position);
      };

      const renderFrame = (dtSec: number) => {
        const p = paramsRef.current;
        const t = simTimeRef.current;

        if (fftEngine.supported) {
          fftEngine.update(t, dtSec, p);
        }
        if (dtSec !== 0 && p.pdeStrength > 0.01) {
          pdeEngine.step(t, dtSec, p.kelvinWake, p.rainAmount);
        }

        syncUniforms(t);
        renderer.setRenderTarget(postPipeline.sceneRT);
        renderer.clear();
        renderer.render(scene, camera);
        postPipeline.render(p, t, splitCompareRef.current, splitPosRef.current);
      };

      renderFrame(0.016);

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(now - lastNow, 50);
        lastNow = now;
        const p = paramsRef.current;

        let simDt = 0;
        if (playingRef.current) {
          simDt = (dtMs * 0.001) * p.timeScale;
          simTimeRef.current = Math.max(0, simTimeRef.current + simDt);
          if (autoOrbitRef.current && !dragging) {
            yawDeg = ((yawDeg + dtMs * 0.008 + 540) % 360) - 180;
          }
          renderFrame(simDt);
        } else if (forceRenderRef.current) {
          forceRenderRef.current = false;
          renderFrame(0);
        }

        frames += 1;
        statAccumMs += dtMs;
        if (statAccumMs >= 500) {
          onStatsRef.current?.({
            fps: Math.round((frames * 1000) / statAccumMs),
            frameMs: Number((statAccumMs / frames).toFixed(1)),
            simTimeSec: simTimeRef.current,
            varianceM0: fftEngine.getVarianceM0(),
            fftSupported: fftEngine.supported,
          });
          frames = 0;
          statAccumMs = 0;
        }
      };

      rafId = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener("pointerdown", onPointerDown);
        renderer.domElement.removeEventListener("pointermove", onPointerMove);
        renderer.domElement.removeEventListener("pointerup", onPointerUp);
        renderer.domElement.removeEventListener("wheel", onWheel);
        fftEngine.dispose();
        pdeEngine.dispose();
        postPipeline.dispose();
        skyGeo.dispose();
        skyMat.dispose();
        oceanGeo.dispose();
        oceanMat.dispose();
        renderer.dispose();
        rendererRef.current = null;
        pdeRef.current = null;
      };
    }, []);

    useEffect(() => {
      forceRenderRef.current = true;
    }, [params, wireframe, playing, splitCompare, splitPos]);

    const handleSplitDrag = (e: React.PointerEvent<HTMLDivElement>) => {
      const host = containerRef.current;
      if (!host || !onSplitPosChange) return;
      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);
      const updateFromClientX = (clientX: number) => {
        const rect = host.getBoundingClientRect();
        const next = Math.max(0.06, Math.min(0.94, (clientX - rect.left) / Math.max(rect.width, 1)));
        onSplitPosChange(next);
      };
      updateFromClientX(e.clientX);
      const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    };

    if (webglError) {
      return (
        <div className="ripple-cinema-canvas" style={{ display: "grid", placeItems: "center", padding: 28 }}>
          <p className="ps-note" style={{ margin: 0 }}>{webglError}</p>
        </div>
      );
    }

    return (
      <div
        className="ripple-cinema-canvas"
        data-ripple-mode={clickToRipple ? "true" : undefined}
      >
        <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
        {splitCompare && (
          <>
            <span className="ripple-split-label is-left">AgX Beauty</span>
            <span className="ripple-split-label is-right">{params.postMode}</span>
            <div
              className="ripple-split-handle"
              style={{ left: `${(splitPos * 100).toFixed(2)}%` }}
              onPointerDown={handleSplitDrag}
              role="slider"
              aria-label="A/B post-processing comparison divider"
              aria-valuemin={6}
              aria-valuemax={94}
              aria-valuenow={Math.round(splitPos * 100)}
              tabIndex={0}
            >
              <span className="ripple-split-knob" aria-hidden="true">⇄</span>
            </div>
          </>
        )}
        <span className="ripple-canvas-hint">
          {clickToRipple
            ? "Click/drag water for GPU 2D PDE ripples · Shift+drag to orbit · Space pause · B split compare"
            : "Drag to orbit & tilt · Scroll to zoom · Space pause · ←/→ step · 1–9 shaders · B A/B wipe"}
        </span>
      </div>
    );
  },
);
