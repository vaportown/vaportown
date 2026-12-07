import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import * as THREE from "three";
import {
  WATER_NOISE_AND_TONEMAP_GLSL,
  RAIN_RINGS_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/mockups/water-foundation";
import { ShallowWaveGrid } from "@vaportown/mockups/water-physics";
import type {
  DiagnosticAovMode,
  RippleStudioParams,
  SkyEnvironmentMode,
} from "@vaportown/mockups/ocean-spectrum";
import { OceanFftGpuEngine } from "./ocean-fft-gpu";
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
 * Shared linear-HDR Sky & Studio Illumination function sampled identically by
 * both the 360-degree sky dome and the multi-cascade ocean surface reflection shader.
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
uniform float uTime;

float hgPhase(float cosT, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.56637 * pow(max(1.0 + g2 - 2.0 * g * cosT, 0.001), 1.5));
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

    // Crisp narrow horizon wrap slit
    float horizBand = exp(-sq((upT - 0.026) / max(0.018 * uLightSize, 0.008)));
    base += mix(uSkyHorizon, uLightColor, 0.65) * horizBand * uStudioHorizonGlow * 0.65;

    // Architectural studio softbox strips separated by deep black negative space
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

    // Tight directional studio key reflector aligned with uSunDir
    float spotPow = mix(180.0, 28.0, clamp((uLightSize - 0.3) / 3.7, 0.0, 1.0));
    base += uLightColor * pow(sunCos, spotPow) * uSunIntensity * (includeDisk ? 1.15 : 1.55);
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
    return base;
  }

  // --- Mode 3: Custom Art-Directed Gradient ---
  if (uSkyMode == 3) {
    vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.32, upT));
    col = mix(col, uSkyZenith, smoothstep(0.26, 0.88, upT));
    col *= (0.55 + 0.75 * uAmbientIntensity);
    float mie = hgPhase(sunCos, 0.68) * (0.25 + 0.95 * uHazeDensity);
    col += uLightColor * mie * uSunIntensity * 0.35;
    if (includeDisk) {
      float discEdge = cos(0.018 * uLightSize);
      float disc = smoothstep(discEdge - 0.0018, discEdge + 0.0004, sunCos);
      col += uLightColor * disc * uSunIntensity * 4.5;
    }
    return col;
  }

  // --- Mode 1: Physical Rayleigh-Mie Atmosphere + Volumetric Cloud Deck ---
  float airmass = 1.0 / (upT + 0.085);
  float horizonDensity = clamp(1.0 - exp(-airmass * (0.22 + 0.25 * uHazeDensity)), 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.01, 0.30, upT));
  col = mix(col, uSkyZenith, smoothstep(0.22, 0.86, upT));
  col = mix(col, mix(uSkyHorizon, uLightColor, 0.45), horizonDensity * (0.25 + 0.55 * pow(sunAz, 1.4)) * (0.35 + 0.65 * uHazeDensity));

  // Rayleigh & Mie forward scattering
  float rayleigh = 0.75 * (1.0 + sunCos * sunCos);
  float mie = hgPhase(sunCos, 0.76) * (0.35 + 1.15 * uHazeDensity);
  float sunVis = smoothstep(-0.14, 0.04, sunDir.y);
  col += mix(uSkyMid, uLightColor, 0.55) * rayleigh * 0.14 * sunVis * uAmbientIntensity;
  col += uLightColor * mie * uSunIntensity * 0.28 * sunVis;

  // Dual-layer wind-drifted procedural clouds lit by sun direction
  if (uCloudCover > 0.02 && upT > 0.015) {
    vec2 cUv = d.xz / (upT + 0.19) * 0.55 + vec2(uTime * 0.012, -uTime * 0.007);
    float w1 = fbm2(cUv * 1.15 + vec2(1.7, 4.3));
    float dens = fbm2(cUv * 1.95 + vec2(w1 * 0.9, -w1 * 0.65));
    float lo = mix(0.68, 0.30, uCloudCover);
    float mask = smoothstep(lo, lo + 0.28, dens) * smoothstep(0.015, 0.14, upT) * (1.0 - smoothstep(0.75, 0.99, upT) * 0.35);
    float silverLining = pow(sunCos, 6.0) * 1.6 * sunVis;
    vec3 cloudLit = mix(uSkyMid * 0.65, uLightColor * (0.95 + 0.45 * uSunIntensity * 0.35), clamp(0.35 + dens * 0.45 + silverLining * 0.35, 0.0, 1.4));
    vec3 cloudShadow = mix(uSkyZenith * 0.55, uSkyMid * 0.5, 0.5);
    vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.32, 0.84, dens)) + uLightColor * silverLining * (1.0 - dens * 0.5) * 0.45;
    col = mix(col, cloudCol, mask * mix(0.45, 0.92, uCloudCover));
  }

  // Crisp HDR sun disc
  if (includeDisk && sunDir.y > -0.05) {
    float discEdge = cos(0.015 * uLightSize);
    float disc = smoothstep(discEdge - 0.0014, discEdge + 0.0003, sunCos);
    col += uLightColor * disc * uSunIntensity * 5.2 * smoothstep(-0.04, 0.02, sunDir.y);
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
out vec4 fragColor;

${WATER_NOISE_AND_TONEMAP_GLSL}
${STUDIO_SKY_HDR_GLSL}

void main() {
  vec3 hdr = sampleStudioSkyHDR(normalize(vDir), true);
  // Alpha = 0.0 marks sky pixels for exact water-only ripple isolation in post-processing!
  fragColor = vec4(hdr, 0.0);
}
`;

const OCEAN_STUDIO_VERT = /* glsl */ `
uniform sampler2D uDisp0;
uniform sampler2D uDisp1;
uniform sampler2D uDisp2;
uniform vec3 uCascadeLengths;
uniform vec2 uCamXZ;
uniform int uFftActive;
uniform float uTime;
uniform float uTurbulence;

out vec3 vWorldPos;
out float vCamDist;
out float vTotalHeight;

void main() {
  // Radial mesh follows camera XZ snapped softly so vertices stay dense right in front of the lens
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
    // Graceful analytical fallback if float render targets are unavailable
    float w1 = sin(worldBase.x * 0.14 + worldBase.z * 0.08 - uTime * 1.4) * 0.35 * uTurbulence;
    float w2 = sin(worldBase.x * 0.31 - worldBase.z * 0.24 - uTime * 2.1) * 0.14 * uTurbulence;
    disp.y = (w1 + w2) * (1.0 - smoothstep(180.0, 700.0, dist));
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
uniform float uRoughnessFloor;
uniform float uLeadrStrength;
uniform float uGlitterBoost;
uniform float uFoamIntensity;
uniform float uMicroDetail;
uniform float uTurbulence;
uniform float uRain;
uniform float uPdeStrength;

in vec3 vWorldPos;
in float vCamDist;
in float vTotalHeight;

out vec4 fragColor;

${WATER_NOISE_AND_TONEMAP_GLSL}
${RAIN_RINGS_GLSL}
${WATER_OPTICS_GLSL}
${STUDIO_SKY_HDR_GLSL}

// Dual-octave cellular optical caustics projected onto the Snell-refracted seabed
float seabedCaustics(vec2 p, float t) {
  vec2 uv1 = p * 0.38 + vec2(t * 0.22, -t * 0.16);
  vec2 uv2 = p * 0.64 - vec2(t * 0.18, t * 0.27);
  float w1 = abs(noise2D(uv1 + vec2(noise2D(uv1 * 0.9), -noise2D(uv2 * 0.8))) - 0.5);
  float w2 = abs(noise2D(uv2 + vec2(-noise2D(uv2 * 1.1), noise2D(uv1 * 0.7))) - 0.5);
  return pow(1.0 - smoothstep(0.0, 0.20, min(w1, w2)), 2.6);
}

// Smith-GGX isotropic microfacet BRDF specular term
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

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  vec2 windDir = normalize(uWindDir + vec2(1e-5, 0.0));
  vec2 windCross = vec2(-windDir.y, windDir.x);

  float sx = 0.0;
  float sz = 0.0;
  float foamAccum = 0.0;
  float jacobianMin = 1.0;

  if (uFftActive == 1) {
    vec2 uv0 = vWorldPos.xz / uCascadeLengths.x;
    vec2 uv1 = vWorldPos.xz / uCascadeLengths.y;
    vec2 uv2 = vWorldPos.xz / uCascadeLengths.z;

    // Hardware-mipmapped, anisotropically-filtered derivative & displacement fetches (Dupuy-Bruneton LEADR)
    vec4 der0 = texture(uDeriv0, uv0);
    vec4 der1 = texture(uDeriv1, uv1);
    vec4 der2 = texture(uDeriv2, uv2);

    float d2Fade = 1.0 - smoothstep(26.0, 210.0, vCamDist);
    float d1Fade = 1.0 - smoothstep(140.0, 780.0, vCamDist);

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

  // 4th-scale smooth analytic capillary ripple octave (silky liquid-mercury micro-facets, zero pixel grit!)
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

  // Interactive Sparse-Fluid PDE ripples (click/drag water impulses)
  if (uPdeStrength > 0.01) {
    vec2 pdeUv = (vWorldPos.xz - uPdeOriginXZ) / uPdeSpanM + 0.5;
    if (pdeUv.x > 0.01 && pdeUv.x < 0.99 && pdeUv.y > 0.01 && pdeUv.y < 0.99) {
      vec4 pde = texture(uPdeTex, pdeUv);
      float edgeEnv = smoothstep(0.01, 0.12, pdeUv.x) * (1.0 - smoothstep(0.88, 0.99, pdeUv.x))
                    * smoothstep(0.01, 0.12, pdeUv.y) * (1.0 - smoothstep(0.88, 0.99, pdeUv.y));
      sx += (pde.g - 0.5) * 2.6 * uPdeStrength * edgeEnv;
      sz += (pde.b - 0.5) * 2.6 * uPdeStrength * edgeEnv;
      foamAccum += smoothstep(0.55, 1.2, abs((pde.r - 0.5) * 2.4)) * 0.5 * uPdeStrength * edgeEnv;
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

  // LEADR / Toksvig screen-space normal-variance anti-aliasing (eliminates distant horizon moire & foreground fizz!)
  vec3 dNdx = dFdx(N);
  vec3 dNdy = dFdy(N);
  float screenVariance = clamp((dot(dNdx, dNdx) + dot(dNdy, dNdy)) * 0.5, 0.0, 0.45);
  float distRough = smoothstep(38.0, 820.0, vCamDist) * (0.045 + 0.095 * clamp(uTurbulence, 0.0, 1.5));
  float effAlpha = clamp(sqrt(uRoughnessFloor * uRoughnessFloor + (screenVariance * 0.68 + distRough * distRough) * uLeadrStrength), 0.012, 0.65);

  // Guard back-facing slopes at grazing angles so reflections never dip below horizon
  float NdotV = max(dot(N, V), 0.005);
  vec3 R = reflect(-V, N);
  if (R.y < 0.015) {
    R = normalize(vec3(R.x, 0.015 + effAlpha * 0.32, R.z));
  }

  // Exact dielectric Fresnel smoothly blended toward sculpted liquid-chrome conductor reflectance
  float fDiel = exactDielectricFresnel(NdotV, uIor);
  float fMetal = mix(0.68, 0.98, pow(1.0 - NdotV, 4.0));
  float fresnel = mix(fDiel, fMetal, uChromeBlend);

  // Sample sky / studio cyclorama HDR environment along reflected vector R
  // At high roughness (far distance), blend slightly toward zenith/horizon mean for LEADR energy conservation
  vec3 reflDirSoft = normalize(mix(R, vec3(R.x, max(R.y, 0.08) + effAlpha * 0.45, R.z), clamp(effAlpha * 1.2, 0.0, 0.7)));
  vec3 skyRefl = sampleStudioSkyHDR(reflDirSoft, true);

  // Beer-Lambert depth absorption & Snell-refracted seabed caustics
  vec3 refrDir = refract(-V, N, 1.0 / max(uIor, 1.05));
  float refrDown = max(-refrDir.y, 0.14);
  float pathLen = uDepth / refrDown;
  vec3 transmittance = exp(-vec3(0.45, 0.065, 0.022) * pathLen * uTurbidity);
  vec2 seabedXZ = vWorldPos.xz + refrDir.xz * (uDepth / refrDown);
  float caustic = seabedCaustics(seabedXZ, uTime) * smoothstep(38.0, 1.2, uDepth) * uCausticIntensity;

  // Subsurface forward-scattering through backlit elevated wave crests
  float crestFactor = smoothstep(-0.15, 1.15, vTotalHeight);
  float backLight = pow(max(dot(V, normalize(-sunDir + N * 0.58)), 0.0), 3.4);
  float sss = backLight * (0.35 + 0.65 * crestFactor) * uSssIntensity * max(uSunIntensity * 0.45, 0.25);

  vec3 waterBody = mix(uDeepColor, uShallowColor, clamp(crestFactor * 0.48 + sss * 0.65, 0.0, 1.0));
  waterBody += uShallowColor * uLightColor * sss * 0.35;
  vec3 seabedCol = mix(uShallowColor * 0.55, vec3(0.72, 0.68, 0.58), 0.55);
  waterBody += seabedCol * (0.28 + 1.45 * caustic) * transmittance * max(uAmbientIntensity, 0.25);

  // Dual-lobe GGX specular glint + wide Cox-Munk glitter column
  vec3 specular = vec3(0.0);
  float NdotL = max(dot(N, sunDir), 0.0);
  if (sunDir.y > -0.06 && uSunIntensity > 0.01) {
    float sunVis = smoothstep(-0.06, 0.03, sunDir.y);
    vec3 H = normalize(sunDir + V);
    float NdotH = max(dot(N, H), 0.0);
    float specAlpha = clamp(effAlpha * mix(0.65, 1.65, clamp((uLightSize - 0.3) / 3.7, 0.0, 1.0)), 0.008, 0.65);
    float D = ggxDistribution(NdotH, specAlpha);
    float G = smithGeometry(NdotV, max(NdotL, 0.05), specAlpha);
    float ggx = min((D * G * fresnel) / max(4.0 * NdotV * max(NdotL, 0.14), 0.05), 24.0);

    // Broad Beckmann sheen for continuous glitter column at grazing sun
    vec3 meanN = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.55));
    vec2 cmLobe = coxMunkGlitterLobe(meanN, H, max(specAlpha * specAlpha * 2.2, 0.005));
    specular = uLightColor * uSunIntensity * uGlitterBoost * sunVis * (ggx * 0.14 + cmLobe.x * 0.026 + cmLobe.y * 0.014);
  }

  // Secondary chrome rim glint on wave ridges in studio/neon modes
  if (uSkyMode == 0 || uSkyMode == 2) {
    vec3 rimDir = normalize(vec3(-sunDir.x, max(0.24, sunDir.y + 0.12), -sunDir.z));
    vec3 Hr = normalize(rimDir + V);
    float Dr = ggxDistribution(max(dot(N, Hr), 0.0), max(effAlpha * 1.15, 0.022));
    specular += uAccentLight * min(Dr, 16.0) * fresnel * uSunIntensity * 0.036 * (0.35 + 0.65 * uChromeBlend);
  }

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel, 0.0, 0.99)) + specular;

  // Dupuy-Bruneton persistent cellular Jacobian whitecap foam
  float cellular = fbm2(vWorldPos.xz * 0.85 - windDir * (uTime * 0.35));
  float fineBubbles = noise2D(vWorldPos.xz * 3.8 + vec2(cellular * 1.4, -uTime * 0.5));
  float foamMask = clamp(smoothstep(0.26, 1.15, foamAccum) * smoothstep(0.28, 0.78, cellular * 0.72 + fineBubbles * 0.42) * uFoamIntensity, 0.0, 0.96);
  vec3 foamLight = mix(uSkyHorizon * 0.55 + uAmbientIntensity * 0.35, uLightColor * (0.45 + 0.32 * uSunIntensity), 0.55);
  color = mix(color, clamp(foamLight, vec3(0.08), vec3(2.4)), foamMask);

  // Aerial perspective horizon blend matched 1:1 to sky dome (100% seamless infinite horizon)
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec3 horizonSky = sampleStudioSkyHDR(normalize(vec3(viewDir.x, 0.008, viewDir.z)), false);
  float fogStart = mix(220.0, 85.0, clamp(uHazeDensity * 0.65, 0.0, 1.0));
  float fogEnd = mix(1280.0, 560.0, clamp(uHazeDensity * 0.65, 0.0, 1.0));
  float distFade = smoothstep(fogStart, fogEnd, vCamDist);
  color = mix(color, horizonSky, distFade);

  // Diagnostic AOV buffer outputs (when postMode == "diagnostic-aov")
  if (uAovMode == 1) {
    fragColor = vec4(N * 0.5 + 0.5, 1.0);
    return;
  }
  if (uAovMode == 2) {
    float cosB = 1.0 / sqrt(1.0 + uIor * uIor);
    float brewster = exp(-sq((NdotV - cosB) / 0.016));
    fragColor = vec4(mix(vec3(fresnel), vec3(0.12, 0.94, 0.98), brewster * 0.88), 1.0);
    return;
  }
  if (uAovMode == 3) {
    fragColor = vec4(acesFilm(specular * 1.5), 1.0);
    return;
  }
  if (uAovMode == 4) {
    float fold = clamp(1.0 - jacobianMin, 0.0, 1.0);
    vec3 colF = mix(vec3(0.03, 0.08, 0.16), vec3(0.18, 0.72, 0.95), fold);
    colF = mix(colF, vec3(1.0, 0.58, 0.15), foamMask);
    fragColor = vec4(colF, 1.0);
    return;
  }
  if (uAovMode == 5) {
    float hNorm = clamp(vTotalHeight * 0.35 + 0.5, 0.0, 1.0);
    fragColor = vec4(mix(vec3(0.03, 0.07, 0.14), vec3(0.92, 0.96, 1.0), hNorm), 1.0);
    return;
  }
  if (uAovMode == 6) {
    fragColor = vec4(acesFilm(transmittance * 0.4 + vec3(0.15, 0.88, 0.95) * caustic * 1.1), 1.0);
    return;
  }

  // Alpha = 1.0 marks water pixels for exact water-only ripple isolation in post-processing!
  fragColor = vec4(color, 1.0);
}
`;

/**
 * Builds a camera-centered logarithmic radial concentric LOD ocean disc:
 * ultra-fine ~18cm vertex density near the camera smoothly stepping out to 1,800m horizon.
 */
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
  // Center fan
  for (let s = 0; s < sectors; s++) {
    const next = (s + 1) % sectors;
    indices.push(0, 1 + next, 1 + s);
  }
  // Concentric quad rings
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
  readonly capturePngDataUrl: () => string | null;
}

export interface RippleStage3DProps {
  readonly params: RippleStudioParams;
  readonly playing: boolean;
  readonly wireframe: boolean;
  readonly autoOrbit: boolean;
  readonly clickToRipple: boolean;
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
    const onCamRef = useRef(onCameraChange);
    const onStatsRef = useRef(onStats);

    const simTimeRef = useRef<number>(4.2);
    const forceRenderRef = useRef<boolean>(true);
    const pdeRef = useRef<ShallowWaveGrid | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const [webglError, setWebglError] = useState<string | null>(null);

    paramsRef.current = params;
    playingRef.current = playing;
    wireframeRef.current = wireframe;
    autoOrbitRef.current = autoOrbit;
    clickToRippleRef.current = clickToRipple;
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
            const rx = 0.36 + Math.random() * 0.28;
            const ry = 0.36 + Math.random() * 0.28;
            pdeRef.current.addImpulse(rx, ry, 3.2, 1.35);
            forceRenderRef.current = true;
          }
        },
        capturePngDataUrl() {
          const r = rendererRef.current;
          if (!r) return null;
          forceRenderRef.current = true;
          return r.domElement.toDataURL("image/png");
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
          antialias: false, // Post-process HDR pipeline handles clean sampling
          alpha: false,
          powerPreference: "high-performance",
          preserveDrawingBuffer: true, // Enables crisp PNG snapshots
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
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // AgX/PBR Neutral handles display encoding in post
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const fftEngine = new OceanFftGpuEngine(renderer, paramsRef.current);
      const postPipeline = new RipplePostPipeline(
        renderer,
        Math.round(initW * initialDpr),
        Math.round(initH * initialDpr),
      );

      // Interactive sparse-fluid 2D PDE grid
      const pde = new ShallowWaveGrid(96);
      pdeRef.current = pde;
      const pdeRgba = new Uint8Array(pde.size * pde.size * 4);
      pde.writeNormalHeightRgba(pdeRgba);
      const pdeTex = new THREE.DataTexture(pdeRgba, pde.size, pde.size, THREE.RGBAFormat);
      pdeTex.minFilter = THREE.LinearFilter;
      pdeTex.magFilter = THREE.LinearFilter;
      pdeTex.wrapS = THREE.ClampToEdgeWrapping;
      pdeTex.wrapT = THREE.ClampToEdgeWrapping;
      pdeTex.needsUpdate = true;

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
        uSunIntensity: { value: 2.35 },
        uLightSize: { value: 1.15 },
        uHazeDensity: { value: 0.28 },
        uCloudCover: { value: 0.25 },
        uStudioRibCount: { value: 5 },
        uStudioStripElev: { value: 0.36 },
        uStudioHorizonGlow: { value: 1.15 },
        uAmbientIntensity: { value: 0.68 },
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
        uPdeTex: { value: pdeTex },
        uCascadeLengths: { value: new THREE.Vector3(236, 41.3, 6.7) },
        uCamXZ: { value: new THREE.Vector2(0, 0) },
        uWindDir: { value: new THREE.Vector2(0.9, 0.4) },
        uPdeOriginXZ: { value: new THREE.Vector2(0, 0) },
        uPdeSpanM: { value: 84 },
        uFftActive: { value: fftEngine.supported ? 1 : 0 },
        uAovMode: { value: 0 },
        uIor: { value: 1.48 },
        uChromeBlend: { value: 0.56 },
        uDeepColor: { value: new THREE.Vector3() },
        uShallowColor: { value: new THREE.Vector3() },
        uSssIntensity: { value: 0.55 },
        uTurbidity: { value: 0.65 },
        uDepth: { value: 28 },
        uCausticIntensity: { value: 0.25 },
        uRoughnessFloor: { value: 0.018 },
        uLeadrStrength: { value: 1.05 },
        uGlitterBoost: { value: 1.45 },
        uFoamIntensity: { value: 0.32 },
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

      // Orbit & interactive ripple injection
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
          if (u > 0.03 && u < 0.97 && v > 0.03 && v < 0.97) {
            pde.addImpulse(u, v, 2.6, 1.15);
            forceRenderRef.current = true;
          }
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
        oceanUniforms.uRoughnessFloor.value = p.roughnessFloor;
        oceanUniforms.uLeadrStrength.value = p.leadrStrength;
        oceanUniforms.uGlitterBoost.value = p.glitterBoost;
        oceanUniforms.uFoamIntensity.value = p.foamIntensity;
        oceanUniforms.uMicroDetail.value = p.microDetail;
        oceanUniforms.uTurbulence.value = p.turbulence;
        oceanUniforms.uRain.value = p.rainAmount;
        oceanUniforms.uPdeStrength.value = p.pdeStrength;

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
          pde.step(0.42, 0.986);
          pde.writeNormalHeightRgba(pdeRgba);
          pdeTex.needsUpdate = true;
        }

        syncUniforms(t);
        renderer.setRenderTarget(postPipeline.sceneRT);
        renderer.clear();
        renderer.render(scene, camera);
        postPipeline.render(p, t);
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
        postPipeline.dispose();
        skyGeo.dispose();
        skyMat.dispose();
        oceanGeo.dispose();
        oceanMat.dispose();
        pdeTex.dispose();
        renderer.dispose();
        rendererRef.current = null;
        pdeRef.current = null;
      };
    }, []);

    // Trigger re-render when paused and any studio param changes
    useEffect(() => {
      forceRenderRef.current = true;
    }, [params, wireframe, playing]);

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
        <span className="ripple-canvas-hint">
          {clickToRipple
            ? "Click/drag water to inject sparse-fluid PDE ripples · Shift+drag to orbit · Scroll to zoom"
            : "Drag to orbit & tilt · Scroll to zoom · Toggle Click-to-Ripple for live PDE drops"}
        </span>
      </div>
    );
  },
);
