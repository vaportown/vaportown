import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { evaluateSeascapeState } from "@vaportown/mockups/seascape-sim";
import {
  DIURNAL_SKY_REFLECTION_GLSL,
  PACIFIC_WAVE_HEIGHT_GLSL,
  RAIN_RINGS_GLSL,
  WATER_NOISE_AND_TONEMAP_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/mockups/water-foundation";
import {
  ShallowWaveGrid,
  coxMunkSlopeVariance,
  synthesizeWaveBank,
  type WaterDiagnosticChannel,
  type WaterLabParams,
  type WaterRenderTechniqueId,
  type WaterSkyboxId,
} from "@vaportown/mockups/water-physics";

const MAX_WAVES = 24;

const TECHNIQUE_INDEX: Record<WaterRenderTechniqueId, number> = {
  "pacific-seascape": 0,
  "gerstner-trochoidal": 1,
  "spectral-jonswap": 2,
  "capillary-microfacet": 3,
  "shallow-wave-pde": 4,
  "stylized-bridge": 5,
};

const SKYBOX_INDEX: Record<WaterSkyboxId, number> = {
  "vapor-diurnal": 0,
  "overcast-nordic": 1,
  "alpine-zenith": 2,
  "studio-chrome": 3,
  "biolum-squall": 4,
  "monochrome-ink": 5,
};

const CHANNEL_INDEX: Record<WaterDiagnosticChannel, number> = {
  beauty: 0,
  normals: 1,
  fresnel: 2,
  glitter: 3,
  "height-foam": 4,
  "absorption-caustics": 5,
};

const LAB_SKY_SAMPLE_GLSL = /* glsl */ `
vec3 sampleLabSky(vec3 dir, int skyId, vec3 sunDir, vec3 moonDir, float daylight, float night, float t) {
  vec3 d = normalize(dir);
  float upT = clamp(d.y, 0.0, 1.0);
  float sunCos = max(dot(d, sunDir), 0.0);

  if (skyId == 0) {
    // Shared Vapor Town diurnal sky foundation
    return sampleDiurnalSky(d, sunDir, moonDir, daylight, night);
  }

  if (skyId == 1) {
    // Overcast Nordic Slate: layered diffuse stratus deck
    vec2 uv = d.xz / (upT + 0.24) * 0.9 + vec2(t * 0.015, -t * 0.008);
    float cloud = fbm2(uv * 1.4);
    vec3 base = mix(vec3(0.76, 0.80, 0.84), vec3(0.34, 0.39, 0.44), smoothstep(0.02, 0.72, upT));
    base *= 0.86 + 0.24 * cloud;
    base += vec3(0.18, 0.20, 0.22) * pow(sunCos, 4.0);
    return base;
  }

  if (skyId == 2) {
    // Crisp Alpine Zenith: deep Rayleigh cobalt + bright horizon snow bounce
    vec3 col = mix(vec3(0.72, 0.86, 0.96), vec3(0.03, 0.14, 0.44), smoothstep(0.0, 0.68, upT));
    col += vec3(1.5, 1.45, 1.38) * pow(sunCos, 16.0) * 0.45;
    col += vec3(4.5, 4.3, 4.0) * smoothstep(0.996, 0.9995, sunCos);
    return col;
  }

  if (skyId == 3) {
    // Studio Chrome Cyclorama: architectural softbox strips over obsidian
    vec3 col = mix(vec3(0.24, 0.26, 0.30), vec3(0.02, 0.024, 0.032), smoothstep(0.0, 0.45, upT));
    float horizonBand = exp(-sq((upT - 0.055) / 0.038));
    float strip1 = smoothstep(0.32, 0.36, upT) * (1.0 - smoothstep(0.46, 0.50, upT)) * smoothstep(-0.35, 0.1, -d.z);
    float strip2 = smoothstep(0.62, 0.66, upT) * (1.0 - smoothstep(0.74, 0.78, upT));
    float rib = 0.5 + 0.5 * cos(atan(d.x, -d.z) * 6.0);
    col += vec3(1.35, 1.40, 1.48) * horizonBand * 0.95;
    col += vec3(2.4, 2.45, 2.55) * strip1 * (0.45 + 0.55 * rib);
    col += vec3(1.8, 1.85, 1.95) * strip2 * 0.72;
    return col;
  }

  if (skyId == 4) {
    // Bioluminescent Squall: brooding night deck + cyan electric rim
    vec2 uv = d.xz / (upT + 0.18) * 1.1 + vec2(t * 0.04, t * 0.02);
    float storm = fbm2(uv * 1.6);
    vec3 col = mix(vec3(0.06, 0.13, 0.20), vec3(0.012, 0.022, 0.048), smoothstep(0.0, 0.6, upT));
    col *= 0.65 + 0.55 * storm;
    col += vec3(0.16, 0.68, 0.85) * pow(sunCos, 10.0) * 0.65;
    return col;
  }

  // skyId == 5: Monochrome Ink Study (Vapor stark white-to-charcoal bridge)
  vec3 mono = mix(vec3(0.92, 0.92, 0.90), vec3(0.04, 0.042, 0.048), smoothstep(0.0, 0.58, upT));
  mono += vec3(1.6) * smoothstep(0.988, 0.998, sunCos);
  return mono;
}
`;

const LAB_SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const LAB_SKY_FRAG = /* glsl */ `
uniform int uSkyId;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uDaylight;
uniform float uNight;
uniform float uMoonLight;
uniform float uTime;

varying vec3 vDir;

${WATER_NOISE_AND_TONEMAP_GLSL}
${DIURNAL_SKY_REFLECTION_GLSL}
${LAB_SKY_SAMPLE_GLSL}

void main() {
  vec3 dir = normalize(vDir);
  vec3 col = sampleLabSky(dir, uSkyId, normalize(uSunDir), normalize(uMoonDir), uDaylight, uNight, uTime);
  if (uSkyId == 0) {
    float sunDisc = smoothstep(0.9982, 0.9994, dot(dir, normalize(uSunDir)));
    vec3 sunCol = mix(vec3(3.4, 1.4, 0.55), vec3(3.6, 3.5, 3.2), uDaylight);
    col += sunCol * sunDisc * smoothstep(-0.03, 0.03, uSunDir.y);
    float moonDisc = smoothstep(0.9986, 0.9995, dot(dir, normalize(uMoonDir)));
    col += vec3(1.2, 1.25, 1.35) * moonDisc * uNight * smoothstep(-0.02, 0.04, uMoonDir.y);
  }
  gl_FragColor = vec4(acesFilm(col), 1.0);
}
`;

const LAB_WATER_VERT = /* glsl */ `
uniform int uTechnique;
uniform float uTime;
uniform int uWaveCount;
uniform vec2 uWaveK[${MAX_WAVES}];
uniform vec4 uWaveParam[${MAX_WAVES}]; // x=omega, y=amp, z=steepness, w=phase
uniform float uChoppiness;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vHeight;
varying float vJacobian;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 baseWorld = modelMatrix * vec4(position, 1.0);
  vec2 xz = baseWorld.xz;

  vec3 displaced = baseWorld.xyz;
  vec3 N = vec3(0.0, 1.0, 0.0);
  float jacobian = 1.0;

  // Vertex Gerstner displacement active for Gerstner, Spectral, Capillary, and Stylized Bridge
  if (uTechnique == 1 || uTechnique == 2 || uTechnique == 3 || uTechnique == 5) {
    vec3 disp = vec3(0.0);
    vec3 T = vec3(1.0, 0.0, 0.0);
    vec3 B = vec3(0.0, 0.0, 1.0);
    float jxx = 1.0;
    float jzz = 1.0;
    float jxz = 0.0;
    float chopScale = uTechnique == 3 ? 0.45 : 1.0;

    for (int i = 0; i < ${MAX_WAVES}; i++) {
      if (i >= uWaveCount) break;
      vec2 kv = uWaveK[i];
      float kLen = max(length(kv), 1e-4);
      vec2 dir = kv / kLen;
      vec4 wp = uWaveParam[i];
      float theta = dot(kv, xz) - wp.x * uTime + wp.w;
      float s = sin(theta);
      float c = cos(theta);
      float amp = wp.y;
      float steep = wp.z * chopScale;
      float q = steep / max(kLen * amp, 1e-4);

      disp.x += dir.x * (q * amp) * c;
      disp.z += dir.y * (q * amp) * c;
      disp.y += amp * s;

      float wa = kLen * amp;
      T.x -= dir.x * dir.x * steep * s;
      T.y += dir.x * wa * c;
      T.z -= dir.x * dir.y * steep * s;

      B.x -= dir.x * dir.y * steep * s;
      B.y += dir.y * wa * c;
      B.z -= dir.y * dir.y * steep * s;

      jxx -= dir.x * dir.x * steep * s;
      jzz -= dir.y * dir.y * steep * s;
      jxz -= dir.x * dir.y * steep * s;
    }

    displaced += disp;
    N = normalize(cross(B, T));
    jacobian = jxx * jzz - jxz * jxz;
  }

  vWorldPos = displaced;
  vNormal = N;
  vHeight = displaced.y;
  vJacobian = jacobian;
  gl_Position = projectionMatrix * viewMatrix * vec4(displaced, 1.0);
}
`;

const LAB_WATER_FRAG = /* glsl */ `
uniform int uTechnique;
uniform int uSkyId;
uniform int uChannel;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec2 uWindDir;
uniform float uTurbulence;
uniform float uSwellScale;
uniform float uDepth;
uniform float uTurbidity;
uniform float uCapillary;
uniform float uRain;
uniform float uSigmaU2;
uniform float uSigmaC2;
uniform float uDaylight;
uniform float uNight;
uniform float uMoonLight;
uniform sampler2D uPdeTex;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vHeight;
varying float vJacobian;
varying vec2 vUv;

${WATER_NOISE_AND_TONEMAP_GLSL}
${PACIFIC_WAVE_HEIGHT_GLSL}
${DIURNAL_SKY_REFLECTION_GLSL}
${RAIN_RINGS_GLSL}
${WATER_OPTICS_GLSL}
${LAB_SKY_SAMPLE_GLSL}

// Dual-octave Voronoi-like optical caustics projected onto the refracted seabed
float seabedCaustics(vec2 p, float t) {
  vec2 uv1 = p * 0.42 + vec2(t * 0.24, -t * 0.17);
  vec2 uv2 = p * 0.68 - vec2(t * 0.19, t * 0.29);
  float w1 = abs(noise2D(uv1 + vec2(noise2D(uv1 * 0.9), -noise2D(uv2 * 0.8))) - 0.5);
  float w2 = abs(noise2D(uv2 + vec2(-noise2D(uv2 * 1.1), noise2D(uv1 * 0.7))) - 0.5);
  float ridge = 1.0 - smoothstep(0.0, 0.22, min(w1, w2));
  return pow(ridge, 2.4);
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec2 windDir = normalize(uWindDir + vec2(1e-5, 0.0));
  vec2 windCross = vec2(-windDir.y, windDir.x);
  float dist = length(cameraPosition - vWorldPos);
  float detailAtten = 1.0 - smoothstep(14.0, 120.0, dist);

  vec3 N = normalize(vNormal);
  float heightVal = vHeight;
  float foamMask = 0.0;
  float sigma2 = max(uSigmaU2 + uSigmaC2, 0.0025);

  if (uTechnique == 0) {
    // 0: Exact Vapor Town Homepage Pacific Seascape shader reference
    float eps = mix(0.14, 1.1, smoothstep(10.0, 95.0, dist));
    float hC = oceanWaveHeight(vWorldPos.xz * 1.6, uTime, detailAtten, windDir, uSwellScale, uTurbulence);
    float hX = oceanWaveHeight((vWorldPos.xz + vec2(eps, 0.0)) * 1.6, uTime, detailAtten, windDir, uSwellScale, uTurbulence);
    float hZ = oceanWaveHeight((vWorldPos.xz + vec2(0.0, eps)) * 1.6, uTime, detailAtten, windDir, uSwellScale, uTurbulence);
    N = normalize(vec3(hC - hX, eps * 0.92, hC - hZ));
    heightVal = hC;
    float wcNoise = noise2D(vWorldPos.xz * 0.45 - windDir * (uTime * 0.35));
    foamMask = smoothstep(1.05 * uSwellScale, 1.55 * uSwellScale, hC) * smoothstep(0.45, 0.82, wcNoise) * clamp(uTurbulence, 0.0, 1.0);
  } else if (uTechnique == 1) {
    // 1: Trochoidal Gerstner Mesh + Jacobian crest-folding foam + micro-ripple detail
    float eps = 0.16;
    vec2 pUV = vWorldPos.xz * 0.95 - windDir * (uTime * 0.65);
    float mC = fbm2(pUV) * 0.16 * uTurbulence * detailAtten;
    float mX = fbm2(pUV + vec2(eps, 0.0)) * 0.16 * uTurbulence * detailAtten;
    float mZ = fbm2(pUV + vec2(0.0, eps)) * 0.16 * uTurbulence * detailAtten;
    N = normalize(N + vec3(mC - mX, 0.0, mC - mZ) * 2.2);
    float fold = 1.0 - smoothstep(0.12, 0.74, vJacobian);
    float foamTex = fbm2(vWorldPos.xz * 0.85 - windDir * (uTime * 0.32));
    foamMask = clamp(fold * smoothstep(0.32, 0.78, foamTex) * (0.5 + 0.7 * uTurbulence), 0.0, 1.0);
  } else if (uTechnique == 2) {
    // 2: Spectral JONSWAP / TMA + LEAN/Toksvig distance-aware normal-variance anti-aliasing
    float footPrint = length(fwidth(vWorldPos.xz));
    float toksvigVar = clamp(footPrint * 0.065 * uTurbulence, 0.0, 0.08);
    sigma2 += toksvigVar;
    float damp = 1.0 / (1.0 + footPrint * 0.55);
    vec2 capUV = vWorldPos.xz * 2.4 - windDir * (uTime * 1.45);
    float c0 = noise2D(capUV);
    float cX = noise2D(capUV + vec2(0.18, 0.0));
    float cZ = noise2D(capUV + vec2(0.0, 0.18));
    N = normalize(mix(vec3(0.0, 1.0, 0.0), N + vec3(c0 - cX, 0.0, c0 - cZ) * 0.34 * uCapillary * damp, clamp(0.45 + 0.55 * damp, 0.0, 1.0)));
    float fold = 1.0 - smoothstep(0.2, 0.78, vJacobian);
    foamMask = clamp(fold * smoothstep(0.42, 0.82, fbm2(vWorldPos.xz * 0.6)) * uTurbulence, 0.0, 1.0);
  } else if (uTechnique == 3) {
    // 3: Capillary Micro-Facet + Exact Dielectric Fresnel + Refracted Seabed Caustics
    vec2 cap1 = vWorldPos.xz * 3.1 - windDir * (uTime * 1.9);
    vec2 cap2 = vWorldPos.xz * 6.4 + windCross * (uTime * 2.3);
    float eps = 0.09;
    float h0 = (noise2D(cap1) - 0.5) * 0.24 + (noise2D(cap2) - 0.5) * 0.12;
    float hx = (noise2D(cap1 + vec2(eps, 0.0)) - 0.5) * 0.24 + (noise2D(cap2 + vec2(eps, 0.0)) - 0.5) * 0.12;
    float hz = (noise2D(cap1 + vec2(0.0, eps)) - 0.5) * 0.24 + (noise2D(cap2 + vec2(0.0, eps)) - 0.5) * 0.12;
    N = normalize(N + vec3(h0 - hx, 0.0, h0 - hz) * (1.2 + 1.8 * uCapillary) * detailAtten);
    foamMask = clamp((1.0 - smoothstep(0.18, 0.65, vJacobian)) * 0.45, 0.0, 1.0);
  } else if (uTechnique == 4) {
    // 4: Interactive 2D Shallow-Water Wave PDE coupled to gentle ambient swell
    vec4 pde = texture2D(uPdeTex, vUv);
    float pdeH = (pde.r - 0.5) * 2.4;
    float pdeDx = (pde.g - 0.5) * 2.2;
    float pdeDz = (pde.b - 0.5) * 2.2;
    float swellH = oceanWaveHeight(vWorldPos.xz * 0.9, uTime, detailAtten, windDir, uSwellScale * 0.35, uTurbulence * 0.35);
    float swellDx = oceanWaveHeight((vWorldPos.xz + vec2(0.2, 0.0)) * 0.9, uTime, detailAtten, windDir, uSwellScale * 0.35, uTurbulence * 0.35) - swellH;
    float swellDz = oceanWaveHeight((vWorldPos.xz + vec2(0.0, 0.2)) * 0.9, uTime, detailAtten, windDir, uSwellScale * 0.35, uTurbulence * 0.35) - swellH;
    N = normalize(vec3(-pdeDx * 1.45 - swellDx * 1.8, 1.0, -pdeDz * 1.45 - swellDz * 1.8));
    heightVal = pdeH + swellH * 0.25;
    foamMask = smoothstep(0.45, 1.15, abs(pdeH)) * 0.65;
  } else {
    // 5: 3D -> 2D Vector Bridge (quantized slope normal & Fresnel tiers)
    vec3 qN = normalize(vec3(floor(N.x * 5.0 + 0.5) / 5.0, N.y, floor(N.z * 5.0 + 0.5) / 5.0));
    N = normalize(mix(N, qN, 0.72));
    foamMask = step(0.55, 1.0 - vJacobian) * 0.65;
  }

  // Optional raindrop capillary rings across every technique
  if (uRain > 0.01) {
    float ringFade = 1.0 - smoothstep(10.0, 55.0, dist);
    vec3 rings = rainRings(vWorldPos.xz * 0.95, uTime) + rainRings(vWorldPos.xz * 0.62 + 11.4, uTime * 0.85 + 0.3);
    N = normalize(N + vec3(rings.x, 0.0, rings.y) * uRain * ringFade * 0.55);
  }

  float NdotV = max(dot(N, V), 0.001);
  float sigma = sqrt(sigma2);
  float fresnel = uTechnique == 3
    ? exactDielectricFresnel(NdotV, 1.333)
    : roughSeaFresnel(NdotV, sigma);

  // Beer-Lambert RGB depth absorption & Snell-refracted seabed caustics
  vec3 refrDir = refract(-V, N, 1.0 / 1.333);
  float pathLen = uDepth / max(-refrDir.y, 0.12);
  vec3 transmittance = exp(-vec3(0.45, 0.065, 0.022) * pathLen * uTurbidity);
  vec2 seabedXZ = vWorldPos.xz + refrDir.xz * (uDepth / max(-refrDir.y, 0.15));
  float caustic = seabedCaustics(seabedXZ, uTime) * smoothstep(32.0, 1.5, uDepth);

  // Base water-body color matched to skybox illumination
  vec3 deepTrough = vec3(0.012, 0.075, 0.155);
  vec3 crestTeal = vec3(0.045, 0.285, 0.355);
  if (uSkyId == 0) {
    deepTrough = mix(mix(vec3(0.004, 0.013, 0.028), vec3(0.022, 0.088, 0.168), smoothstep(-0.14, 0.06, sunDir.y)), vec3(0.016, 0.115, 0.245), uDaylight);
    crestTeal = mix(mix(vec3(0.012, 0.036, 0.065), vec3(0.078, 0.275, 0.345), smoothstep(-0.14, 0.06, sunDir.y)), vec3(0.048, 0.345, 0.425), uDaylight);
  } else if (uSkyId == 1) {
    deepTrough = vec3(0.04, 0.08, 0.11);
    crestTeal = vec3(0.11, 0.20, 0.25);
  } else if (uSkyId == 3) {
    deepTrough = vec3(0.012, 0.015, 0.022);
    crestTeal = vec3(0.06, 0.07, 0.09);
  } else if (uSkyId == 4) {
    deepTrough = vec3(0.006, 0.022, 0.045);
    crestTeal = vec3(0.02, 0.18, 0.26);
  } else if (uSkyId == 5) {
    deepTrough = vec3(0.018, 0.019, 0.022);
    crestTeal = vec3(0.12, 0.125, 0.13);
  }

  vec3 seabedSand = uSkyId == 5 ? vec3(0.45) : vec3(0.54, 0.49, 0.38);
  vec3 refractedBed = seabedSand * (0.35 + 1.35 * caustic) * transmittance;

  // Subsurface forward scattering through thin wave crests
  vec3 activeLight = (uSkyId == 0 && sunDir.y < -0.02) ? moonDir : sunDir;
  float crestFactor = smoothstep(-0.15, 0.65, heightVal);
  float sss = pow(max(dot(V, normalize(-activeLight + N * 0.55)), 0.0), 3.0) * (0.45 + 0.55 * crestFactor);
  vec3 waterBody = mix(deepTrough, crestTeal, clamp(crestFactor * 0.68 + sss * 0.72, 0.0, 1.0));
  waterBody += refractedBed * (0.45 + 0.55 * float(uTechnique == 3));
  waterBody += crestTeal * sss * 0.42;

  // Skybox reflection
  vec3 R = reflect(-V, N);
  R.y = max(R.y, 0.0) + sigma * 0.35;
  vec3 skyRefl = sampleLabSky(normalize(R), uSkyId, sunDir, moonDir, uDaylight, uNight, uTime);

  // Specular Cox-Munk glitter (anisotropic in Capillary mode, Beckmann isotropic in others)
  vec3 H = normalize(activeLight + V);
  float glitterEnergy = 0.0;
  vec3 glitterCol = vec3(0.0);
  if (activeLight.y > -0.02) {
    float vis = smoothstep(-0.02, 0.04, activeLight.y);
    if (uTechnique == 3) {
      // Anisotropic Cox-Munk upwind/crosswind slope distribution
      float slopeU = -dot(H.xz, windDir) / max(H.y, 0.08);
      float slopeC = -dot(H.xz, windCross) / max(H.y, 0.08);
      float anisoLobe = exp(-0.5 * (slopeU * slopeU / max(uSigmaU2, 0.001) + slopeC * slopeC / max(uSigmaC2, 0.001)))
        / (6.28318 * sqrt(max(uSigmaU2 * uSigmaC2, 1e-6)) * pow(max(H.y, 0.1), 4.0));
      glitterEnergy = min(anisoLobe, 32.0) * 0.055 * vis;
    } else {
      vec3 meanN = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.48));
      vec2 lobe = coxMunkGlitterLobe(meanN, H, sigma2);
      float glintNoise = noise2D(vWorldPos.xz * 1.4 - windDir * (uTime * 0.6));
      float sparkle = mix(1.0, 0.38 + 1.55 * glintNoise * glintNoise, detailAtten);
      glitterEnergy = (lobe.x * 0.044 * sparkle + lobe.y * 0.024) * vis;
    }

    vec3 lightRad = vec3(5.2, 4.9, 4.4);
    if (uSkyId == 0) {
      lightRad = sunDir.y > -0.02
        ? mix(mix(vec3(5.2, 1.55, 0.40), vec3(6.4, 3.3, 1.25), smoothstep(0.0, 0.14, sunDir.y)), vec3(6.0, 5.8, 5.4), uDaylight)
        : vec3(1.15, 1.28, 1.55) * uMoonLight;
    } else if (uSkyId == 1) {
      lightRad = vec3(1.3, 1.35, 1.4);
    } else if (uSkyId == 3) {
      lightRad = vec3(4.5, 4.6, 4.8);
    } else if (uSkyId == 4) {
      lightRad = vec3(0.9, 2.8, 3.4);
    } else if (uSkyId == 5) {
      lightRad = vec3(4.8, 4.8, 4.7);
    }
    glitterCol = lightRad * glitterEnergy;
  }

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel, 0.0, 0.96)) + glitterCol;

  // Foam & bioluminescence
  vec3 foamCol = uSkyId == 4 ? vec3(0.18, 0.92, 1.15) : (uSkyId == 5 ? vec3(0.95) : vec3(0.92, 0.94, 0.96));
  if (uSkyId == 0 && uDaylight < 0.5) {
    foamCol = mix(vec3(0.12, 0.16, 0.24), vec3(1.08, 0.80, 0.62), smoothstep(-0.08, 0.06, sunDir.y));
  }
  color = mix(color, foamCol, clamp(foamMask * 0.82, 0.0, 0.88));

  // Stylized bridge quantizes beauty color into crisp 2D-like luminance tiers
  if (uTechnique == 5) {
    vec3 tm = acesFilm(color);
    color = floor(tm * 7.0 + 0.35) / 7.0;
    // Restore crisp unquantized glitter flecks on top
    color += clamp(glitterCol * 0.28, 0.0, 0.95);
  }

  // Horizon atmospheric blend
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec3 horizCol = sampleLabSky(normalize(vec3(viewDir.x, 0.02, viewDir.z)), uSkyId, sunDir, moonDir, uDaylight, uNight, uTime);
  float distFade = smoothstep(42.0, 88.0, dist);
  color = mix(color, horizCol, distFade);

  // Diagnostic AOV inspection channels
  if (uChannel == 1) {
    gl_FragColor = vec4(N * 0.5 + 0.5, 1.0);
    return;
  }
  if (uChannel == 2) {
    // Highlight Brewster's angle (~53.1 deg -> cosTheta ~= 0.600) as a crisp cyan line
    float brewsterBand = exp(-sq((NdotV - 0.600) / 0.018));
    vec3 fVis = mix(vec3(fresnel), vec3(0.15, 0.92, 0.96), brewsterBand * 0.85);
    gl_FragColor = vec4(fVis, 1.0);
    return;
  }
  if (uChannel == 3) {
    gl_FragColor = vec4(acesFilm(glitterCol * 1.4), 1.0);
    return;
  }
  if (uChannel == 4) {
    float hNorm = clamp(heightVal * 0.45 + 0.5, 0.0, 1.0);
    vec3 hCol = mix(vec3(0.04, 0.14, 0.28), vec3(0.78, 0.94, 0.96), hNorm);
    hCol = mix(hCol, vec3(1.0, 0.64, 0.18), clamp(foamMask, 0.0, 1.0));
    gl_FragColor = vec4(hCol, 1.0);
    return;
  }
  if (uChannel == 5) {
    vec3 caustVis = transmittance * 0.45 + vec3(0.22, 0.85, 0.92) * caustic * 0.95;
    gl_FragColor = vec4(acesFilm(caustVis), 1.0);
    return;
  }

  gl_FragColor = vec4(uTechnique == 5 ? clamp(color, 0.0, 1.0) : acesFilm(color), 1.0);
}
`;

export interface RippleStage3DProps {
  readonly params: WaterLabParams;
  readonly playing: boolean;
  readonly wireframe: boolean;
  readonly impulseSignal: number;
  readonly onPitchChange?: (pitchDeg: number) => void;
  readonly onStats?: (stats: { readonly fps: number; readonly frameMs: number }) => void;
}

export function RippleStage3D({
  params,
  playing,
  wireframe,
  impulseSignal,
  onPitchChange,
  onStats,
}: RippleStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const paramsRef = useRef(params);
  const playingRef = useRef(playing);
  const wireframeRef = useRef(wireframe);
  const onPitchRef = useRef(onPitchChange);
  const onStatsRef = useRef(onStats);
  const pdeRef = useRef<ShallowWaveGrid | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  paramsRef.current = params;
  playingRef.current = playing;
  wireframeRef.current = wireframe;
  onPitchRef.current = onPitchChange;
  onStatsRef.current = onStats;

  useEffect(() => {
    if (impulseSignal > 0 && pdeRef.current) {
      pdeRef.current.addImpulse(
        0.35 + ((impulseSignal * 0.23) % 0.3),
        0.35 + ((impulseSignal * 0.31) % 0.3),
        3.6,
        1.15,
      );
    }
  }, [impulseSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError("WebGL 2 context unavailable in this browser.");
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 400);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 640) / Math.max(container.clientHeight || 400, 1),
      0.2,
      600,
    );

    const pde = new ShallowWaveGrid(96);
    pde.addImpulse(0.46, 0.52, 4.0, 1.1);
    pde.addImpulse(0.62, 0.42, 3.0, 0.8);
    pdeRef.current = pde;

    const pdeRgba = new Uint8Array(pde.size * pde.size * 4);
    pde.writeNormalHeightRgba(pdeRgba);
    const pdeTex = new THREE.DataTexture(pdeRgba, pde.size, pde.size, THREE.RGBAFormat);
    pdeTex.wrapS = THREE.ClampToEdgeWrapping;
    pdeTex.wrapT = THREE.ClampToEdgeWrapping;
    pdeTex.magFilter = THREE.LinearFilter;
    pdeTex.minFilter = THREE.LinearFilter;
    pdeTex.needsUpdate = true;

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(240, 32, 20);
    const skyUniforms = {
      uSkyId: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.3, 0.15, -0.94) },
      uMoonDir: { value: new THREE.Vector3(0.3, 0.25, -0.9) },
      uDaylight: { value: 0.4 },
      uNight: { value: 0.1 },
      uMoonLight: { value: 0.6 },
      uTime: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: LAB_SKY_VERT,
      fragmentShader: LAB_SKY_FRAG,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyMesh);

    // Water surface mesh (192x192 subdivided plane for smooth Gerstner trochoids)
    const waterGeo = new THREE.PlaneGeometry(180, 180, 160, 160);
    waterGeo.rotateX(-Math.PI / 2);

    const waveKArr = Array.from({ length: MAX_WAVES }, () => new THREE.Vector2(0.2, 0));
    const waveParamArr = Array.from({ length: MAX_WAVES }, () => new THREE.Vector4(1, 0, 0, 0));

    const waterUniforms = {
      uTechnique: { value: 1 },
      uSkyId: { value: 0 },
      uChannel: { value: 0 },
      uTime: { value: 0 },
      uWaveCount: { value: 24 },
      uWaveK: { value: waveKArr },
      uWaveParam: { value: waveParamArr },
      uChoppiness: { value: 0.62 },
      uSunDir: { value: new THREE.Vector3(-0.3, 0.15, -0.94) },
      uMoonDir: { value: new THREE.Vector3(0.3, 0.25, -0.9) },
      uWindDir: { value: new THREE.Vector2(0.88, 0.46) },
      uTurbulence: { value: 0.72 },
      uSwellScale: { value: 0.9 },
      uDepth: { value: 18 },
      uTurbidity: { value: 0.65 },
      uCapillary: { value: 0.85 },
      uRain: { value: 0 },
      uSigmaU2: { value: 0.02 },
      uSigmaC2: { value: 0.015 },
      uDaylight: { value: 0.4 },
      uNight: { value: 0.1 },
      uMoonLight: { value: 0.6 },
      uPdeTex: { value: pdeTex },
    };

    const waterMat = new THREE.ShaderMaterial({
      vertexShader: LAB_WATER_VERT,
      fragmentShader: LAB_WATER_FRAG,
      uniforms: waterUniforms,
      wireframe: false,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    scene.add(waterMesh);

    // Interactive orbit & PDE ripple raycaster
    let yawRad = 0;
    let pitchRad = (paramsRef.current.cameraPitchDeg * Math.PI) / 180;
    let camDist = 26;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    const injectRippleAtClient = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(waterPlane, hitPoint)) {
        const u = (hitPoint.x + 90) / 180;
        const v = (hitPoint.z + 90) / 180;
        if (u > 0.04 && u < 0.96 && v > 0.04 && v < 0.96) {
          pde.addImpulse(u, v, 2.8, 1.0);
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
      if (paramsRef.current.technique === "shallow-wave-pde") {
        injectRippleAtClient(e.clientX, e.clientY);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      if (paramsRef.current.technique === "shallow-wave-pde" && !e.shiftKey) {
        injectRippleAtClient(e.clientX, e.clientY);
        return;
      }
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      yawRad -= dx * 0.0055;
      pitchRad = Math.max(0.105, Math.min(1.43, pitchRad + dy * 0.005));
      onPitchRef.current?.(Math.round((pitchRad * 180) / Math.PI));
    };

    const onPointerUp = (e: PointerEvent) => {
      dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released.
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camDist = Math.max(10, Math.min(54, camDist + e.deltaY * 0.02));
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 640;
      const h = Math.max(container.clientHeight || 400, 1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    resizeObserver.observe(container);

    let lastBankKey = "";
    let simTime = 0;
    let lastNow = performance.now();
    let frames = 0;
    let statAccumMs = 0;
    let rafId = 0;

    const syncUniforms = () => {
      const p = paramsRef.current;
      waterMat.wireframe = wireframeRef.current;
      waterUniforms.uTechnique.value = TECHNIQUE_INDEX[p.technique];
      waterUniforms.uSkyId.value = SKYBOX_INDEX[p.skybox];
      waterUniforms.uChannel.value = CHANNEL_INDEX[p.channel];
      skyUniforms.uSkyId.value = SKYBOX_INDEX[p.skybox];

      const bankKey = `${p.spectrum}:${p.windSpeedMps}:${p.windAngleDeg}:${p.turbulence}:${p.fetchKm}:${p.depthMeters}:${p.choppiness}:${p.directionalSpread}:${p.capillaryBoost}:${p.waveCount}`;
      if (bankKey !== lastBankKey) {
        lastBankKey = bankKey;
        const bank = synthesizeWaveBank(p);
        const count = Math.min(bank.length, MAX_WAVES);
        waterUniforms.uWaveCount.value = count;
        for (let i = 0; i < count; i++) {
          const w = bank[i]!;
          waveKArr[i]!.set(w.kx, w.kz);
          waveParamArr[i]!.set(w.omega, w.amplitude, w.steepness, w.phase);
        }
      }

      const cm = coxMunkSlopeVariance(p.windSpeedMps, 0.55 + p.turbulence * 0.7);
      waterUniforms.uSigmaU2.value = cm.sigmaU2;
      waterUniforms.uSigmaC2.value = cm.sigmaC2;
      waterUniforms.uChoppiness.value = p.choppiness;
      waterUniforms.uTurbulence.value = p.turbulence;
      waterUniforms.uSwellScale.value = 0.5 + (p.windSpeedMps / 12) * 0.85;
      waterUniforms.uDepth.value = p.depthMeters;
      waterUniforms.uTurbidity.value = p.turbidity;
      waterUniforms.uCapillary.value = p.capillaryBoost;
      waterUniforms.uRain.value = p.rainAmount;

      const rad = (p.windAngleDeg * Math.PI) / 180;
      waterUniforms.uWindDir.value.set(Math.cos(rad), Math.sin(rad));

      if (p.skybox === "vapor-diurnal") {
        const sea = evaluateSeascapeState(p.clockHour, simTime, "auto");
        waterUniforms.uSunDir.value.set(sea.sunDir[0], sea.sunDir[1], sea.sunDir[2]);
        waterUniforms.uMoonDir.value.set(sea.moonDir[0], sea.moonDir[1], sea.moonDir[2]);
        waterUniforms.uDaylight.value = sea.daylightFactor;
        waterUniforms.uNight.value = sea.nightFactor;
        waterUniforms.uMoonLight.value = sea.moonIllumination;

        skyUniforms.uSunDir.value.copy(waterUniforms.uSunDir.value);
        skyUniforms.uMoonDir.value.copy(waterUniforms.uMoonDir.value);
        skyUniforms.uDaylight.value = sea.daylightFactor;
        skyUniforms.uNight.value = sea.nightFactor;
        skyUniforms.uMoonLight.value = sea.moonIllumination;
      } else {
        const elRad =
          p.skybox === "alpine-zenith"
            ? 0.82
            : p.skybox === "overcast-nordic"
              ? 0.54
              : p.skybox === "studio-chrome"
                ? 0.42
                : p.skybox === "biolum-squall"
                  ? 0.24
                  : 0.34;
        const sunVec = new THREE.Vector3(
          Math.sin(-0.18) * Math.cos(elRad),
          Math.sin(elRad),
          -Math.cos(-0.18) * Math.cos(elRad),
        ).normalize();
        waterUniforms.uSunDir.value.copy(sunVec);
        skyUniforms.uSunDir.value.copy(sunVec);
        waterUniforms.uDaylight.value = p.skybox === "biolum-squall" ? 0.05 : 0.85;
        waterUniforms.uNight.value = p.skybox === "biolum-squall" ? 0.9 : 0.0;
        skyUniforms.uDaylight.value = waterUniforms.uDaylight.value;
        skyUniforms.uNight.value = waterUniforms.uNight.value;
      }

      if (!dragging) {
        pitchRad = (p.cameraPitchDeg * Math.PI) / 180;
      }
      const eyeY = Math.max(1.4, Math.sin(pitchRad) * camDist);
      const horizR = Math.cos(pitchRad) * camDist;
      camera.position.set(
        Math.sin(yawRad) * horizR,
        eyeY,
        Math.cos(yawRad) * horizR,
      );
      camera.lookAt(0, 0, -Math.cos(pitchRad) * 14);
      skyMesh.position.copy(camera.position);
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dtMs = Math.min(now - lastNow, 50);
      lastNow = now;

      if (playingRef.current) {
        simTime += dtMs * 0.001;
        if (paramsRef.current.technique === "shallow-wave-pde") {
          pde.step(0.42, 0.988);
          if (paramsRef.current.rainAmount > 0.05 && Math.sin(simTime * 19.3) > 0.72) {
            const rx = Math.abs(Math.sin(simTime * 12.7)) * 0.8 + 0.1;
            const ry = Math.abs(Math.cos(simTime * 17.1)) * 0.8 + 0.1;
            pde.addImpulse(rx, ry, 2.0, 0.55 * paramsRef.current.rainAmount);
          }
          pde.writeNormalHeightRgba(pdeRgba);
          pdeTex.needsUpdate = true;
        }
      }

      syncUniforms();
      waterUniforms.uTime.value = simTime;
      skyUniforms.uTime.value = simTime;
      renderer.render(scene, camera);

      frames += 1;
      statAccumMs += dtMs;
      if (statAccumMs >= 650) {
        onStatsRef.current?.({
          fps: Math.round((frames * 1000) / statAccumMs),
          frameMs: Number((statAccumMs / frames).toFixed(1)),
        });
        frames = 0;
        statAccumMs = 0;
      }
    };

    syncUniforms();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      skyGeo.dispose();
      skyMat.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      pdeTex.dispose();
      renderer.dispose();
      pdeRef.current = null;
    };
  }, []);

  if (webglError) {
    return (
      <div className="ripple-canvas-wrap" style={{ display: "grid", placeItems: "center", padding: 24 }}>
        <p className="ps-note" style={{ margin: 0 }}>{webglError}</p>
      </div>
    );
  }

  return (
    <div
      className="ripple-canvas-wrap"
      data-pde={params.technique === "shallow-wave-pde" ? "true" : undefined}
    >
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
      <span className="ripple-canvas-hint">
        {params.technique === "shallow-wave-pde"
          ? "Click/drag water to inject PDE ripples · Shift+drag to orbit · Scroll to zoom"
          : "Drag to orbit & tilt pitch · Scroll to zoom"}
      </span>
    </div>
  );
}
