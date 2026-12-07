import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import * as THREE from "three";
import {
  WATER_NOISE_AND_TONEMAP_GLSL,
  RAIN_RINGS_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/mockups/water-foundation";
import {
  CLOUD_FORMATION_PROFILES,
  evaluateSolarState,
  generateBathymetryTextureData,
  toFftEngineParams,
  type LeonidaOceanParams,
} from "@vaportown/mockups/leonida-ocean";
import { OceanFftGpuEngine } from "./ocean-fft-gpu";
import { OceanPdeGpuEngine } from "./ocean-pde-gpu";
import {
  HILLAIRE_SKY_LOOKUP_GLSL,
  SkyAtmosphereGpuEngine,
} from "./sky-atmosphere-gpu";
import {
  SKY_ENVMAP_LOOKUP_GLSL,
  VolumetricCloudsGpuEngine,
} from "./volumetric-clouds-gpu";
import { LeonidaPostPipeline } from "./leonida-postprocess";

const DISPLAY_INSPECT_INDEX: Record<LeonidaOceanParams["displayMode"], number> = {
  "cinema-agx": 0,
  "pbr-neutral": 0,
  "inspect-bathymetry": 1,
  "inspect-seabed": 2,
  "inspect-normals": 3,
  "inspect-biolum": 4,
};

const LEONIDA_SKY_VERT = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const LEONIDA_SKY_FRAG = /* glsl */ `
precision highp float;
in vec3 vDir;
out vec4 fragColor;

uniform sampler2D uSkyViewTex;
uniform sampler2D uTransmittanceTex;
uniform sampler2D uCloudViewTex;
uniform vec2 uViewportSize;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uMoonPhase;
uniform float uNightFactor;
uniform float uTime;

${WATER_NOISE_AND_TONEMAP_GLSL}
${HILLAIRE_SKY_LOOKUP_GLSL}

// Twinkling multi-scale astronomical starfield + faint subtropical Milky Way band
vec3 sampleStarfield(vec3 d) {
  if (uNightFactor <= 0.02 || d.y < 0.015) return vec3(0.0);
  vec2 proj = d.xz / (d.y + 0.14);
  vec3 stars = vec3(0.0);

  // Layer 1: bright primary stars
  vec2 c1 = floor(proj * 125.0);
  vec2 f1 = fract(proj * 125.0) - 0.5;
  float h1 = hash21(c1);
  if (h1 > 0.976) {
    float core = smoothstep(0.24, 0.02, length(f1));
    float tw = 0.72 + 0.28 * sin(uTime * (2.2 + fract(h1 * 53.1) * 3.8) + h1 * 180.0);
    vec3 tint = mix(vec3(0.74, 0.85, 1.0), vec3(1.0, 0.91, 0.76), fract(h1 * 29.7));
    stars += tint * core * tw * 2.4;
  }

  // Layer 2: dense fainter background stars
  vec2 c2 = floor(proj * 260.0 + 37.2);
  vec2 f2 = fract(proj * 260.0 + 37.2) - 0.5;
  float h2 = hash21(c2);
  if (h2 > 0.968) {
    float core = smoothstep(0.26, 0.04, length(f2));
    stars += vec3(0.78, 0.86, 1.0) * core * 0.85;
  }

  // Subtle overhead Milky Way dust band
  float mwBand = exp(-sq((d.x * 0.65 - d.z * 0.42 - 0.18) * 3.8)) * smoothstep(0.08, 0.55, d.y);
  float mwTex = fbm2(proj * 1.4 + vec2(2.3, 4.7));
  stars += vec3(0.016, 0.024, 0.046) * mwBand * (0.45 + 0.95 * mwTex);

  return stars * uNightFactor * smoothstep(0.015, 0.22, d.y);
}

void main() {
  vec3 d = normalize(vDir);
  vec3 sky = sampleHillaireSky(uSkyViewTex, d);

  // Deep midnight astronomical zenith floor + starfield
  sky += vec3(0.004, 0.009, 0.022) * uNightFactor * (0.45 + 0.55 * (1.0 - max(d.y, 0.0)));
  sky += sampleStarfield(d);

  // Physical reddened solar disc via Hillaire Transmittance LUT
  vec3 sunDir = normalize(uSunDir);
  float sunCos = max(dot(d, sunDir), 0.0);
  if (sunDir.y > -0.05) {
    vec3 sunTrans = sampleHillaireTransmittance(uTransmittanceTex, 0.05, max(sunDir.y, -0.04));
    float disc = smoothstep(cos(0.0135), cos(0.0095), sunCos);
    float corona = pow(sunCos, 240.0) * 1.85;
    float vis = smoothstep(-0.045, 0.015, sunDir.y);
    sky += sunTrans * (disc * 26.0 + corona) * vis;
  }

  // Selenographic silver moon with crescent/gibbous phase shading at night
  if (uNightFactor > 0.02) {
    vec3 moonDir = normalize(uMoonDir);
    float moonCos = max(dot(d, moonDir), 0.0);
    float mHalo = pow(moonCos, 32.0) * 0.24 + pow(moonCos, 6.0) * 0.035;
    sky += vec3(0.68, 0.80, 1.0) * mHalo * (0.18 + 0.82 * uMoonPhase) * uNightFactor;

    float mAng = acos(clamp(moonCos, -1.0, 1.0));
    float mRad = 0.0165;
    if (mAng < mRad * 1.2) {
      float mEdge = 1.0 - smoothstep(mRad * 0.86, mRad * 1.04, mAng);
      // Tangent coordinates across lunar sphere for subtle maria & phase terminator
      vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
      vec3 mUp = cross(moonDir, mRight);
      vec2 mUv = vec2(dot(d - moonDir, mRight), dot(d - moonDir, mUp)) / mRad;
      float r2 = dot(mUv, mUv);
      float nz = sqrt(max(0.0, 1.0 - r2));
      vec3 mNorm = normalize(vec3(mUv.x, mUv.y, nz));
      float phaseAngle = (1.0 - uMoonPhase) * 2.65;
      vec3 phaseLight = normalize(vec3(sin(phaseAngle), 0.15, cos(phaseAngle)));
      float lit = smoothstep(-0.08, 0.22, dot(mNorm, phaseLight));
      float maria = 0.78 + 0.22 * fbm2(mUv * 3.4 + vec2(1.9, 3.1));
      sky += vec3(0.84, 0.90, 1.0) * mEdge * (0.04 + 0.96 * lit) * maria * 4.8 * uNightFactor;
    }
  }

  // Composite full 3D raymarched volumetric clouds cleanly over the full-res sky!
  vec2 screenUv = gl_FragCoord.xy / max(uViewportSize, vec2(1.0));
  vec4 cloud = texture(uCloudViewTex, screenUv);
  vec3 finalCol = sky * cloud.a + cloud.rgb;

  // Alpha = 0.0 marks sky so physical Inspect views still tone-map the sky cleanly!
  fragColor = vec4(finalCol, 0.0);
}
`;

const LEONIDA_OCEAN_VERT = /* glsl */ `
uniform sampler2D uDisp0;
uniform sampler2D uDisp1;
uniform sampler2D uDisp2;
uniform sampler2D uPdeTex;
uniform sampler2D uBathymetryTex;
uniform vec3 uCascadeLengths;
uniform vec2 uCamXZ;
uniform vec2 uPdeOriginXZ;
uniform float uPdeSpanM;
uniform float uPdeStrength;
uniform vec2 uBathymetryOriginXZ;
uniform float uBathymetrySpanM;
uniform float uDeepShelfM;
uniform int uFftActive;
uniform float uTime;
uniform float uTurbulence;

out vec3 vWorldPos;
out float vCamDist;
out float vTotalHeight;
out float vShoalFactor;

float sampleDepthVert(vec2 xz) {
  vec2 uv = (xz - uBathymetryOriginXZ) / uBathymetrySpanM + 0.5;
  float edge = smoothstep(0.02, 0.16, uv.x) * (1.0 - smoothstep(0.84, 0.98, uv.x))
             * smoothstep(0.02, 0.16, uv.y) * (1.0 - smoothstep(0.84, 0.98, uv.y));
  float texD = textureLod(uBathymetryTex, clamp(uv, 0.004, 0.996), 0.0).r;
  return mix(uDeepShelfM, texD, edge);
}

void main() {
  vec3 worldBase = vec3(position.x + uCamXZ.x, 0.0, position.z + uCamXZ.y);
  float dist = length(worldBase.xz - cameraPosition.xz);

  // Bathymetry-coupled wave shoaling: ultra-shallow <1.2m sandbars gently dampen tall swells
  float depthM = sampleDepthVert(worldBase.xz);
  float shoalScale = mix(0.42, 1.0, smoothstep(0.35, 3.8, depthM));
  vShoalFactor = 1.0 - smoothstep(0.4, 4.5, depthM);

  vec3 disp = vec3(0.0);
  if (uFftActive == 1) {
    vec2 uv0 = worldBase.xz / uCascadeLengths.x;
    vec2 uv1 = worldBase.xz / uCascadeLengths.y;
    vec2 uv2 = worldBase.xz / uCascadeLengths.z;

    float fade1 = 1.0 - smoothstep(140.0, 560.0, dist);
    float fade2 = 1.0 - smoothstep(24.0, 120.0, dist);

    vec3 d0 = textureLod(uDisp0, uv0, 0.0).xyz * shoalScale;
    vec3 d1 = textureLod(uDisp1, uv1, 0.0).xyz * fade1 * mix(0.65, 1.0, shoalScale);
    vec3 d2 = textureLod(uDisp2, uv2, 0.0).xyz * fade2;
    disp = d0 + d1 + d2;
  } else {
    float w1 = sin(worldBase.x * 0.14 + worldBase.z * 0.08 - uTime * 1.4) * 0.35 * uTurbulence * shoalScale;
    float w2 = sin(worldBase.x * 0.31 - worldBase.z * 0.24 - uTime * 2.1) * 0.14 * uTurbulence;
    disp.y = (w1 + w2) * (1.0 - smoothstep(180.0, 700.0, dist));
  }

  // Real 3D geometric displacement from the 256x256 GPU Shallow-Water PDE & Kelvin boat wake
  if (uPdeStrength > 0.01) {
    vec2 pdeUv = (worldBase.xz - uPdeOriginXZ) / uPdeSpanM + 0.5;
    if (pdeUv.x > 0.01 && pdeUv.x < 0.99 && pdeUv.y > 0.01 && pdeUv.y < 0.99) {
      float edgeEnv = smoothstep(0.01, 0.10, pdeUv.x) * (1.0 - smoothstep(0.90, 0.99, pdeUv.x))
                    * smoothstep(0.01, 0.10, pdeUv.y) * (1.0 - smoothstep(0.90, 0.99, pdeUv.y));
      float pdeH = textureLod(uPdeTex, pdeUv, 0.0).r;
      disp.y += pdeH * 0.38 * uPdeStrength * edgeEnv;
    }
  }

  vec3 displaced = worldBase + disp;
  vWorldPos = displaced;
  vCamDist = dist;
  vTotalHeight = disp.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(displaced, 1.0);
}
`;

const LEONIDA_OCEAN_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uDisp0;
uniform sampler2D uDisp1;
uniform sampler2D uDisp2;
uniform sampler2D uDeriv0;
uniform sampler2D uDeriv1;
uniform sampler2D uDeriv2;
uniform sampler2D uPdeTex;
uniform sampler2D uBathymetryTex;
uniform sampler2D uSkyEnvTex;
uniform sampler2D uSkyViewTex;
uniform sampler2D uTransmittanceTex;
uniform sampler2D uWeatherTex;

uniform vec3 uCascadeLengths;
uniform vec2 uWindDir;
uniform vec2 uPdeOriginXZ;
uniform float uPdeSpanM;
uniform vec2 uBathymetryOriginXZ;
uniform float uBathymetrySpanM;
uniform float uDeepShelfM;
uniform int uFftActive;
uniform int uInspectMode;

uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uMoonPhase;
uniform float uNightFactor;
uniform float uCloudBaseKm;
uniform float uWeatherScale;
uniform float uCloudCoverage;
uniform float uCloudShadows;
uniform vec2 uCloudWindOffset;

uniform vec3 uSandColor;
uniform float uWaterClarity;
uniform float uChlorophyll;
uniform float uCausticIntensity;
uniform float uChromaticCaustics;
uniform float uSssIntensity;
uniform float uBioluminescence;
uniform float uBioShearThreshold;
uniform vec3 uBioColor;
uniform float uBioAmbientPlankton;

uniform float uFoamIntensity;
uniform float uSelfReflection;
uniform float uSelfShadow;
uniform float uMicroDetail;
uniform float uTurbulence;
uniform float uRain;
uniform float uPdeStrength;
uniform float uTime;

in vec3 vWorldPos;
in float vCamDist;
in float vTotalHeight;
in float vShoalFactor;

out vec4 fragColor;

${WATER_NOISE_AND_TONEMAP_GLSL}
${RAIN_RINGS_GLSL}
${WATER_OPTICS_GLSL}
${HILLAIRE_SKY_LOOKUP_GLSL}
${SKY_ENVMAP_LOOKUP_GLSL}

float seabedCaustics(vec2 p, float t) {
  vec2 uv1 = p * 0.42 + vec2(t * 0.24, -t * 0.17);
  vec2 uv2 = p * 0.72 - vec2(t * 0.19, t * 0.28);
  float w1 = abs(noise2D(uv1 + vec2(noise2D(uv1 * 0.9), -noise2D(uv2 * 0.8))) - 0.5);
  float w2 = abs(noise2D(uv2 + vec2(-noise2D(uv2 * 1.1), noise2D(uv1 * 0.7))) - 0.5);
  return pow(1.0 - smoothstep(0.0, 0.20, min(w1, w2)), 2.5);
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

vec4 sampleBathymetry(vec2 xz) {
  vec2 uv = (xz - uBathymetryOriginXZ) / uBathymetrySpanM + 0.5;
  float edge = smoothstep(0.02, 0.16, uv.x) * (1.0 - smoothstep(0.84, 0.98, uv.x))
             * smoothstep(0.02, 0.16, uv.y) * (1.0 - smoothstep(0.84, 0.98, uv.y));
  vec4 b = texture(uBathymetryTex, clamp(uv, 0.004, 0.996));
  return mix(vec4(uDeepShelfM, 0.0, 0.5, 0.14), b, edge);
}

// Organic jittered Voronoi pinpoint plankton (100% free of square lattice grid artifacts!)
float sampleOrganicPlankton(vec2 xz, float t) {
  vec2 p = xz * 1.45;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float glow = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 nb = cell + vec2(float(dx), float(dy));
      float h1 = hash21(nb);
      float h2 = hash21(nb + vec2(37.1, 91.7));
      if (h1 > 0.62) {
        vec2 pt = vec2(dx, dy) + vec2(0.15 + 0.7 * h1, 0.15 + 0.7 * h2);
        pt += 0.08 * vec2(sin(t * 1.2 + h1 * 40.0), cos(t * 1.0 + h2 * 40.0));
        float d = length(f - pt);
        float pulse = 0.55 + 0.45 * sin(t * (2.0 + h2 * 3.5) + h1 * 80.0);
        glow += smoothstep(0.11, 0.015, d) * pulse * (h1 - 0.60) * 2.4;
      }
    }
  }
  return clamp(glow, 0.0, 1.5);
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec2 windDir = normalize(uWindDir + vec2(1e-5, 0.0));
  vec2 windCross = vec2(-windDir.y, windDir.x);

  // 1. Sample spatially-varying 2D Bathymetry & Seabed substrate texture
  vec4 bath = sampleBathymetry(vWorldPos.xz);
  float depthM = max(bath.r, 0.25);
  float seagrassMask = bath.g;
  float sandRipple = bath.b;
  float bioDensity = bath.a;

  // 2. Sample 3-cascade GPU Stockham FFT derivatives & persistent foam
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
    foamAccum = f0 * 0.55 + f1 * 0.72 + f2 * 0.35 + vShoalFactor * 0.18;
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

  // GPU 256x256 Shallow-Water 2D PDE interactive ripples & Kelvin boat wake
  float pdeShear = 0.0;
  if (uPdeStrength > 0.01) {
    vec2 pdeUv = (vWorldPos.xz - uPdeOriginXZ) / uPdeSpanM + 0.5;
    if (pdeUv.x > 0.01 && pdeUv.x < 0.99 && pdeUv.y > 0.01 && pdeUv.y < 0.99) {
      vec4 pde = texture(uPdeTex, pdeUv);
      float edgeEnv = smoothstep(0.01, 0.10, pdeUv.x) * (1.0 - smoothstep(0.90, 0.99, pdeUv.x))
                    * smoothstep(0.01, 0.10, pdeUv.y) * (1.0 - smoothstep(0.90, 0.99, pdeUv.y));
      sx += pde.z * 1.45 * uPdeStrength * edgeEnv;
      sz += pde.w * 1.45 * uPdeStrength * edgeEnv;
      float wakeEnergy = (abs(pde.r) * 1.85 + length(pde.zw) * 1.15) * uPdeStrength * edgeEnv;
      foamAccum += smoothstep(0.24, 0.95, wakeEnergy) * 0.72;
      pdeShear = wakeEnergy;
    }
  }

  // Multi-scale raindrop capillary impact rings
  float rainShear = 0.0;
  if (uRain > 0.01) {
    float rainFade = 1.0 - smoothstep(8.0, 58.0, vCamDist);
    if (rainFade > 0.005) {
      vec3 r1 = rainRings(vWorldPos.xz * 1.15, uTime);
      vec3 r2 = rainRings(vWorldPos.xz * 0.72 + 13.7, uTime * 0.84 + 0.35);
      vec2 rSlope = (r1.xy + r2.xy) * uRain * rainFade * 0.65;
      sx += rSlope.x;
      sz += rSlope.y;
      rainShear = length(rSlope) * 2.2;
    }
  }

  vec3 N = normalize(vec3(-sx, 1.0, -sz));
  float slopeMag = length(vec2(sx, sz));

  // LEADR / Toksvig screen-space normal-variance anti-aliasing
  vec3 dNdx = dFdx(N);
  vec3 dNdy = dFdy(N);
  float screenVariance = clamp((dot(dNdx, dNdx) + dot(dNdy, dNdy)) * 0.5, 0.0, 0.45);
  float distRough = smoothstep(38.0, 820.0, vCamDist) * (0.042 + 0.092 * clamp(uTurbulence, 0.0, 1.5));
  float effAlpha = clamp(sqrt(0.018 * 0.018 + (screenVariance * 0.72 + distRough * distRough) * 1.18), 0.012, 0.62);

  float NdotV = max(dot(N, V), 0.005);
  vec3 rawR = reflect(-V, N);
  vec3 R = rawR;
  if (R.y < 0.012) {
    R = normalize(vec3(R.x, 0.012 + effAlpha * 0.28, R.z));
  }

  // Exact seawater dielectric Fresnel (IOR = 1.333)
  float fresnel = exactDielectricFresnel(NdotV, 1.333);

  // 3. Real 3D Volumetric Cloud & Hillaire Sky Reflection via mipmapped SkyEnvMap!
  float reflMip = clamp(effAlpha * 6.2, 0.0, 5.2);
  vec3 skyRefl = textureLod(uSkyEnvTex, dirToSkyEnvUv(R), reflMip).rgb;

  // Multi-bounce raymarched wave-on-wave self-reflection & grazing trough occlusion
  if (uFftActive == 1 && uSelfReflection > 0.01 && rawR.y < 0.32 && vCamDist < 340.0) {
    float selfOccl = 0.0;
    float nearFade = 1.0 - smoothstep(130.0, 340.0, vCamDist);
    float steps[5];
    steps[0] = 1.5; steps[1] = 3.8; steps[2] = 8.2; steps[3] = 16.0; steps[4] = 29.0;
    vec3 marchDir = normalize(vec3(rawR.x, max(rawR.y, -0.16), rawR.z));
    for (int i = 0; i < 5; i++) {
      vec3 p = vWorldPos + marchDir * steps[i];
      float hWave = sampleMacroHeight(p.xz, d1Fade);
      selfOccl = max(selfOccl, smoothstep(-0.04, 0.26, hWave - p.y) * (1.0 - float(i) * 0.14));
    }
    if (selfOccl > 0.005) {
      vec3 bounceEnv = textureLod(uSkyEnvTex, dirToSkyEnvUv(normalize(vec3(R.x, abs(R.y) + 0.25, R.z))), 3.2).rgb * 0.24;
      skyRefl = mix(skyRefl, bounceEnv, selfOccl * uSelfReflection * nearFade * 0.85);
    }
  }

  // 4. Raymarched wave-crest sun self-shadowing + 3D Cloud Shadows cast onto the ocean!
  float sunShadow = 1.0;
  if (uFftActive == 1 && uSelfShadow > 0.01 && sunDir.y > 0.015 && sunDir.y < 0.50 && vCamDist < 260.0) {
    float sFade = 1.0 - smoothstep(100.0, 260.0, vCamDist);
    float occ = 0.0;
    float sSteps[4];
    sSteps[0] = 2.4; sSteps[1] = 6.2; sSteps[2] = 13.5; sSteps[3] = 26.0;
    for (int i = 0; i < 4; i++) {
      vec3 p = vWorldPos + sunDir * sSteps[i];
      float hWave = sampleMacroHeight(p.xz, d1Fade);
      occ = max(occ, smoothstep(-0.02, 0.28, hWave - p.y) * (1.0 - float(i) * 0.18));
    }
    sunShadow = 1.0 - occ * uSelfShadow * sFade * 0.78;
  }

  // Project along sun ray onto cloud base to get drifting 3D cloud shadows across ocean & sandbars!
  float cloudShadow = 1.0;
  if (uCloudShadows > 0.01 && uCloudCoverage > 0.03 && sunDir.y > 0.02) {
    vec2 cloudProjKm = vWorldPos.xz * 0.001 + sunDir.xz * (uCloudBaseKm / max(sunDir.y, 0.18));
    vec2 cUv = cloudProjKm * uWeatherScale + uCloudWindOffset * 0.015;
    float wCov = texture(uWeatherTex, cUv).r;
    float shadowMask = smoothstep(1.0 - uCloudCoverage * 1.08, 1.0, wCov);
    cloudShadow = mix(1.0, 0.26, shadowMask * uCloudShadows * smoothstep(0.02, 0.20, sunDir.y));
  }

  // 5. Physical Downwelling Sky + Sun + Moon Irradiance from Hillaire Atmosphere LUTs
  vec3 skyZen = sampleHillaireSky(uSkyViewTex, vec3(0.0, 1.0, 0.0));
  vec3 skyMid = sampleHillaireSky(uSkyViewTex, normalize(vec3(sunDir.x, 0.26, sunDir.z)));
  vec3 sunTrans = sampleHillaireTransmittance(uTransmittanceTex, 0.05, max(sunDir.y, -0.05));
  float sunVis = smoothstep(-0.045, 0.025, sunDir.y);
  vec3 directSunIrr = sunTrans * 3.8 * max(sunDir.y, 0.04) * sunVis * cloudShadow;
  vec3 directMoonIrr = vec3(0.58, 0.74, 1.0) * (0.04 + 0.22 * uMoonPhase) * max(moonDir.y, 0.08) * uNightFactor;
  vec3 downwellingSky = (skyZen * 0.62 + skyMid * 0.44) * mix(1.0, 0.62, uCloudCoverage * 0.55) + vec3(0.006, 0.012, 0.026) * uNightFactor;
  vec3 totalDownwelling = downwellingSky + directSunIrr + directMoonIrr;

  // 6. Physically Coupled Water Body Color = Sky + Bathymetry Depth Texture + Sand Albedo + Bio-Optical IOPs!
  // Pope & Fry (1997) pure seawater absorption + Chlorophyll-a phytoplankton + CDOM clarity
  float invClarity = 1.0 / max(uWaterClarity, 0.15);
  vec3 sigmaA = vec3(
    0.40 + 0.055 * uChlorophyll,
    0.058 + 0.032 * uChlorophyll,
    0.020 + 0.072 * uChlorophyll
  ) * invClarity;
  vec3 sigmaB = vec3(0.005, 0.028 + 0.012 * uChlorophyll, 0.044) * (0.55 + 0.45 * invClarity);
  vec3 sigmaT = sigmaA + sigmaB;
  vec3 singleScatterAlbedo = sigmaB / max(sigmaT, vec3(1e-4));

  // Snell refraction into water column using exact textured depth h(x, z)
  vec3 refrDir = refract(-V, N, 1.0 / 1.333);
  float refrDown = max(-refrDir.y, 0.16);
  // Sample depth slightly shifted along refracted ray for true parallax under waves!
  vec2 seabedXZ = vWorldPos.xz + refrDir.xz * min(depthM / refrDown, 22.0);
  vec4 seabedBath = sampleBathymetry(seabedXZ);
  float effDepth = mix(depthM, seabedBath.r, 0.55);
  float upPath = effDepth / refrDown;
  float downPath = effDepth / max(sunDir.y > 0.05 ? sunDir.y : 0.45, 0.28);

  vec3 transUp = exp(-sigmaT * upPath);
  vec3 transDown = exp(-sigmaT * downPath);

  // Prismatic RGB Chromatic Dispersion Seabed Caustics
  vec3 causticRgb = vec3(0.0);
  float causticVis = smoothstep(26.0, 0.8, effDepth) * uCausticIntensity * (sunVis * 1.0 + uNightFactor * uMoonPhase * 0.16);
  if (causticVis > 0.005) {
    float cG = seabedCaustics(seabedXZ, uTime);
    if (uChromaticCaustics > 0.02) {
      vec3 rR = refract(-V, N, 1.0 / (1.333 - 0.011 * uChromaticCaustics));
      vec3 rB = refract(-V, N, 1.0 / (1.333 + 0.017 * uChromaticCaustics));
      float cR = seabedCaustics(vWorldPos.xz + rR.xz * min(effDepth / max(-rR.y, 0.16), 22.0), uTime);
      float cB = seabedCaustics(vWorldPos.xz + rB.xz * min(effDepth / max(-rB.y, 0.16), 22.0), uTime);
      causticRgb = mix(vec3(cG), vec3(cR, cG, cB), uChromaticCaustics) * causticVis;
    } else {
      causticRgb = vec3(cG) * causticVis;
    }
  }

  // Seabed substrate reflectance: carbonate/gold/pink/volcanic sand + dark seagrass & reef meadows!
  vec3 sandAlbed = uSandColor * (0.86 + 0.26 * seabedBath.b);
  vec3 seagrassAlbed = vec3(0.028, 0.068, 0.044) * (0.8 + 0.4 * fbm2(seabedXZ * 0.55));
  vec3 seabedAlbedo = mix(sandAlbed, seagrassAlbed, clamp(seabedBath.g, 0.0, 0.94));

  // Upwelling seabed radiance attenuated twice by Beer-Lambert (down to floor, then back to eye)
  vec3 seabedIllum = downwellingSky * 0.85 + (directSunIrr + directMoonIrr) * (0.48 + 1.55 * causticRgb);
  vec3 seabedRadiance = seabedAlbedo * seabedIllum * transDown * transUp;

  // Analytical water-column volume in-scattering (deep sapphire/emerald body color from IOPs + Sky!)
  vec3 volumeScatter = singleScatterAlbedo * (vec3(1.0) - transUp) * (downwellingSky * 0.72 + (directSunIrr + directMoonIrr) * 0.52);

  // Backlit subsurface wave-crest scattering (glowing turquoise-emerald translucent crests!)
  float crestFactor = smoothstep(-0.14, 1.10, vTotalHeight);
  vec3 activeLightDir = uNightFactor > 0.65 ? moonDir : sunDir;
  float backLight = pow(max(dot(V, normalize(-activeLightDir + N * 0.56)), 0.0), 3.4);
  vec3 sssCol = mix(singleScatterAlbedo * 2.2, vec3(0.06, 0.52, 0.56), 0.35);
  vec3 sssRadiance = sssCol * (directSunIrr * 0.85 + downwellingSky * 0.35) * backLight * (0.32 + 0.68 * crestFactor) * uSssIntensity * (0.4 + 0.6 * sunShadow);

  vec3 waterBody = seabedRadiance + volumeScatter + sssRadiance;

  // 7. Nighttime Bioluminescent Bay (Pyrodinium bahamense Dinoflagellate Hydrodynamic Shear!)
  float bioVis = smoothstep(0.04, 0.55, uNightFactor) * uBioluminescence;
  float totalBioGlow = 0.0;
  if (bioVis > 0.005 || uInspectMode == 4) {
    // Domain-warped organic fluid swirl modulation inside the dark water column
    vec2 swirlP = vWorldPos.xz * 0.42 - windDir * (uTime * 0.28);
    float w1 = fbm2(swirlP);
    float swirl = fbm2(swirlP * 1.65 + vec2(w1 * 1.8, -w1 * 1.4));
    float fineFilaments = smoothstep(0.28, 0.86, swirl);

    // Physical hydrodynamic shear sources (crest folding + sandbar shoaling + PDE wakes + rain)
    float crestShear = max(0.0, 1.0 - jacobianMin) * 0.95 + smoothstep(0.28, 0.92, slopeMag) * 0.48;
    float shoalShear = vShoalFactor * smoothstep(0.18, 0.68, slopeMag) * 0.55;
    float wakeShear = min(pdeShear * 0.85, 1.35) * (0.45 + 0.85 * fineFilaments);
    float rawShear = (crestShear + shoalShear + wakeShear + rainShear * 0.85) * (0.55 + 0.70 * bioDensity);
    float shearFlash = smoothstep(uBioShearThreshold, uBioShearThreshold + 0.68, rawShear) * (0.35 + 0.95 * fineFilaments);

    // Organic jittered Voronoi pinpoint plankton drifting in shallow midnight water (zero grid!)
    float plankton = sampleOrganicPlankton(vWorldPos.xz - windDir * uTime * 0.18, uTime)
                   * uBioAmbientPlankton * bioDensity * smoothstep(20.0, 1.0, depthM) * (1.0 - smoothstep(18.0, 88.0, vCamDist));

    float distFadeBio = 1.0 - smoothstep(42.0, 220.0, vCamDist);
    float rawGlow = (shearFlash + plankton * 0.85) * distFadeBio;
    // Soft saturating roll-off keeps glowing wakes richly electric-blue instead of blowing out white!
    totalBioGlow = rawGlow / (1.0 + rawGlow * 0.68);

    if (bioVis > 0.005) {
      // Rich deep cobalt-sapphire edge -> electric 480nm cyan core
      vec3 deepBio = vec3(0.008, 0.12, 0.78);
      vec3 coreBio = mix(deepBio, uBioColor * 1.15, smoothstep(0.08, 0.78, totalBioGlow));
      vec3 bioEmission = coreBio * (totalBioGlow * bioVis * 1.48);
      waterBody += bioEmission * (0.42 + 0.58 * exp(-sigmaT * 0.55));
    }
  }

  // 8. Dual-Lobe GGX Specular Sun & Moon Glitter Path
  vec3 specular = vec3(0.0);
  if (sunVis > 0.005) {
    float NdotL = max(dot(N, sunDir), 0.0);
    vec3 H = normalize(sunDir + V);
    float NdotH = max(dot(N, H), 0.0);
    float specAlpha = clamp(effAlpha * 0.95, 0.008, 0.60);
    float D = ggxDistribution(NdotH, specAlpha);
    float G = smithGeometry(NdotV, max(NdotL, 0.05), specAlpha);
    float ggx = min((D * G * fresnel) / max(4.0 * NdotV * max(NdotL, 0.14), 0.05), 26.0);
    vec3 meanN = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.55));
    vec2 cm = coxMunkGlitterLobe(meanN, H, max(specAlpha * specAlpha * 2.2, 0.005));
    specular += sunTrans * 3.4 * sunVis * sunShadow * cloudShadow * (ggx * 0.15 + cm.x * 0.026 + cm.y * 0.014);
  }
  if (uNightFactor > 0.03 && uMoonPhase > 0.04) {
    float NdotL = max(dot(N, moonDir), 0.0);
    vec3 H = normalize(moonDir + V);
    float NdotH = max(dot(N, H), 0.0);
    float specAlpha = clamp(effAlpha * 0.92, 0.010, 0.55);
    float D = ggxDistribution(NdotH, specAlpha);
    float G = smithGeometry(NdotV, max(NdotL, 0.05), specAlpha);
    float ggx = min((D * G * fresnel) / max(4.0 * NdotV * max(NdotL, 0.14), 0.05), 18.0);
    vec3 meanN = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.55));
    vec2 cm = coxMunkGlitterLobe(meanN, H, max(specAlpha * specAlpha * 2.4, 0.006));
    specular += vec3(0.68, 0.80, 1.0) * (0.16 + 0.72 * uMoonPhase) * uNightFactor * (ggx * 0.12 + cm.x * 0.024);
  }

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel, 0.0, 0.985)) + specular;

  // 9. Persistent Cellular Jacobian Whitecap & Shoaling Surf Foam (with bioluminescent tint at night!)
  float cellular = fbm2(vWorldPos.xz * 0.88 - windDir * (uTime * 0.35));
  float fineBubbles = noise2D(vWorldPos.xz * 3.8 + vec2(cellular * 1.4, -uTime * 0.5));
  float foamMask = clamp(smoothstep(0.24, 1.12, foamAccum) * smoothstep(0.26, 0.78, cellular * 0.72 + fineBubbles * 0.42) * uFoamIntensity, 0.0, 0.96);
  vec3 foamLit = downwellingSky * 0.78 + (directSunIrr + directMoonIrr) * 0.55;
  if (bioVis > 0.01) {
    foamLit += uBioColor * bioVis * bioDensity * 1.45;
  }
  color = mix(color, clamp(foamLit, vec3(0.02), vec3(2.8)), foamMask);

  // 10. Aerial perspective seamless horizon blend matched 1:1 to Hillaire sky + clouds
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec3 horizonSky = textureLod(uSkyEnvTex, dirToSkyEnvUv(normalize(vec3(viewDir.x, 0.008, viewDir.z))), 1.0).rgb;
  float distFade = smoothstep(180.0, 1180.0, vCamDist);
  color = mix(color, horizonSky, distFade);

  // Optional Physical Inspection Overlays (Bathymetry Depth Texture, Seabed Sand/Seagrass, Normals, Biolum Shear)
  if (uInspectMode == 1) {
    // Bathymetry Depth Map with 2m topographic contour lines: shallow sandbars (gold/cyan) -> deep shelf (cobalt)
    float dNorm = clamp(log2(1.0 + depthM) / log2(50.0), 0.0, 1.0);
    vec3 cShallow = vec3(0.95, 0.84, 0.48);
    vec3 cMid = vec3(0.08, 0.76, 0.78);
    vec3 cDeep = vec3(0.04, 0.10, 0.28);
    vec3 dCol = dNorm < 0.45 ? mix(cShallow, cMid, dNorm / 0.45) : mix(cMid, cDeep, (dNorm - 0.45) / 0.55);
    float contour = 1.0 - smoothstep(0.0, 0.09, abs(fract(depthM * 0.5) - 0.5));
    fragColor = vec4(mix(dCol, vec3(1.0), contour * 0.42), 1.0);
    return;
  }
  if (uInspectMode == 2) {
    // Raw Seabed Sand Albedo & Seagrass Substrate Texture
    fragColor = vec4(clamp(pow(seabedAlbedo, vec3(1.0 / 2.2)), 0.0, 1.0), 1.0);
    return;
  }
  if (uInspectMode == 3) {
    fragColor = vec4(N * 0.5 + 0.5, 1.0);
    return;
  }
  if (uInspectMode == 4) {
    fragColor = vec4(clamp(uBioColor * totalBioGlow * 1.4, 0.0, 1.0), 1.0);
    return;
  }

  fragColor = vec4(color, 1.0);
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

export interface LeonidaEngineStats {
  readonly fps: number;
  readonly frameMs: number;
  readonly simTimeSec: number;
  readonly varianceM0: number;
  readonly fftSupported: boolean;
  readonly minDepthM: number;
  readonly maxDepthM: number;
  readonly meanDepthM: number;
}

export interface LeonidaOceanStageHandle {
  readonly setTimeSec: (t: number) => void;
  readonly stepFrame: (deltaSec: number) => void;
  readonly dropImpulse: () => void;
  readonly clearPde: () => void;
  readonly capturePngDataUrl: () => string | null;
  readonly getCanvas: () => HTMLCanvasElement | null;
}

export interface LeonidaOceanStageProps {
  readonly params: LeonidaOceanParams;
  readonly playing: boolean;
  readonly wireframe: boolean;
  readonly autoOrbit: boolean;
  readonly clickToRipple: boolean;
  readonly onCameraChange?: (patch: {
    readonly cameraPitchDeg: number;
    readonly cameraYawDeg: number;
    readonly cameraDistM: number;
  }) => void;
  readonly onStats?: (stats: LeonidaEngineStats) => void;
}

function hexToLinearVec3(hex: string, out: THREE.Vector3): THREE.Vector3 {
  const c = new THREE.Color(hex);
  return out.set(c.r, c.g, c.b);
}

export const LeonidaOceanStage = forwardRef<LeonidaOceanStageHandle, LeonidaOceanStageProps>(
  function LeonidaOceanStage(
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
    const forceEnvRef = useRef<boolean>(true);
    const pdeRef = useRef<OceanPdeGpuEngine | null>(null);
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
          forceEnvRef.current = true;
        },
        stepFrame(deltaSec: number) {
          simTimeRef.current = Math.max(0, simTimeRef.current + deltaSec);
          forceRenderRef.current = true;
          forceEnvRef.current = true;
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
      const pixelW = Math.round(initW * initialDpr);
      const pixelH = Math.round(initH * initialDpr);

      renderer.setPixelRatio(initialDpr);
      renderer.setSize(initW, initH, false);
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const fftEngine = new OceanFftGpuEngine(renderer, toFftEngineParams(paramsRef.current));
      const pdeEngine = new OceanPdeGpuEngine(renderer, 256);
      pdeRef.current = pdeEngine;
      const atmosEngine = new SkyAtmosphereGpuEngine(renderer);
      const cloudEngine = new VolumetricCloudsGpuEngine(renderer, pixelW, pixelH);
      const postPipeline = new LeonidaPostPipeline(renderer, pixelW, pixelH);

      // Spatially-varying 2D Bathymetry & Seabed Texture (256x256 RGBA32F)
      let bathResult = generateBathymetryTextureData(paramsRef.current, 256);
      let lastBathKey = `${paramsRef.current.bathymetryMap}|${paramsRef.current.bathymetrySeed}|${paramsRef.current.shelfDepthScale.toFixed(2)}|${paramsRef.current.sandbarRelief.toFixed(2)}|${paramsRef.current.seagrassCoverage.toFixed(2)}`;
      const bathTex = new THREE.DataTexture(
        bathResult.data,
        bathResult.size,
        bathResult.size,
        THREE.RGBAFormat,
        THREE.FloatType,
      );
      bathTex.minFilter = THREE.LinearFilter;
      bathTex.magFilter = THREE.LinearFilter;
      bathTex.wrapS = THREE.ClampToEdgeWrapping;
      bathTex.wrapT = THREE.ClampToEdgeWrapping;
      bathTex.needsUpdate = true;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(paramsRef.current.fovDeg, initW / initH, 0.25, 4200);

      const skyUniforms = {
        uSkyViewTex: { value: atmosEngine.skyViewRT.texture },
        uTransmittanceTex: { value: atmosEngine.transmittanceRT.texture },
        uCloudViewTex: { value: cloudEngine.cloudViewRT.texture },
        uViewportSize: { value: new THREE.Vector2(pixelW, pixelH) },
        uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
        uMoonPhase: { value: 0.78 },
        uNightFactor: { value: 0 },
        uTime: { value: 0 },
      };

      const skyGeo = new THREE.SphereGeometry(2400, 40, 24);
      const skyMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: LEONIDA_SKY_VERT,
        fragmentShader: LEONIDA_SKY_FRAG,
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
      });
      const skyMesh = new THREE.Mesh(skyGeo, skyMat);
      scene.add(skyMesh);

      const oceanGeo = buildRadialOceanGeometry(136, 176);
      const oceanUniforms = {
        uDisp0: { value: null as THREE.Texture | null },
        uDisp1: { value: null as THREE.Texture | null },
        uDisp2: { value: null as THREE.Texture | null },
        uDeriv0: { value: null as THREE.Texture | null },
        uDeriv1: { value: null as THREE.Texture | null },
        uDeriv2: { value: null as THREE.Texture | null },
        uPdeTex: { value: pdeEngine.getTexture() },
        uBathymetryTex: { value: bathTex },
        uSkyEnvTex: { value: cloudEngine.skyEnvRT.texture },
        uSkyViewTex: { value: atmosEngine.skyViewRT.texture },
        uTransmittanceTex: { value: atmosEngine.transmittanceRT.texture },
        uWeatherTex: { value: cloudEngine.weatherTex },
        uCascadeLengths: { value: new THREE.Vector3(236, 41.3, 6.7) },
        uCamXZ: { value: new THREE.Vector2(0, 0) },
        uWindDir: { value: new THREE.Vector2(0.9, 0.4) },
        uPdeOriginXZ: { value: new THREE.Vector2(0, 0) },
        uPdeSpanM: { value: 84 },
        uBathymetryOriginXZ: { value: new THREE.Vector2(0, -32) },
        uBathymetrySpanM: { value: bathResult.spanMeters },
        uDeepShelfM: { value: 26 },
        uFftActive: { value: fftEngine.supported ? 1 : 0 },
        uInspectMode: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
        uMoonPhase: { value: 0.78 },
        uNightFactor: { value: 0 },
        uCloudBaseKm: { value: 1.2 },
        uWeatherScale: { value: 0.042 },
        uCloudCoverage: { value: 0.48 },
        uCloudShadows: { value: 0.72 },
        uCloudWindOffset: { value: new THREE.Vector2(0, 0) },
        uSandColor: { value: new THREE.Vector3() },
        uWaterClarity: { value: 1.08 },
        uChlorophyll: { value: 0.24 },
        uCausticIntensity: { value: 1.15 },
        uChromaticCaustics: { value: 0.75 },
        uSssIntensity: { value: 1.15 },
        uBioluminescence: { value: 1.15 },
        uBioShearThreshold: { value: 0.22 },
        uBioColor: { value: new THREE.Vector3() },
        uBioAmbientPlankton: { value: 0.42 },
        uFoamIntensity: { value: 0.58 },
        uSelfReflection: { value: 0.76 },
        uSelfShadow: { value: 0.62 },
        uMicroDetail: { value: 0.95 },
        uTurbulence: { value: 0.88 },
        uRain: { value: 0 },
        uPdeStrength: { value: 0.92 },
        uTime: { value: 0 },
      };

      const oceanMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: LEONIDA_OCEAN_VERT,
        fragmentShader: LEONIDA_OCEAN_FRAG,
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
          pdeEngine.addImpulse(u, v, 0.017, 0.78);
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
      let lastCloudQuality = paramsRef.current.cloudQuality;
      const syncSize = () => {
        const w = Math.max(container.clientWidth || 960, 64);
        const h = Math.max(container.clientHeight || 540, 64);
        const dpr = Math.min(window.devicePixelRatio || 1, paramsRef.current.dprCap);
        const pw = Math.round(w * dpr);
        const ph = Math.round(h * dpr);
        lastDprCap = paramsRef.current.dprCap;
        lastCloudQuality = paramsRef.current.cloudQuality;
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        postPipeline.resize(pw, ph);
        cloudEngine.resize(pw, ph, paramsRef.current.cloudQuality);
        skyUniforms.uViewportSize.value.set(pw, ph);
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

      const syncBathymetryIfNeeded = (p: LeonidaOceanParams) => {
        const key = `${p.bathymetryMap}|${p.bathymetrySeed}|${p.shelfDepthScale.toFixed(2)}|${p.sandbarRelief.toFixed(2)}|${p.seagrassCoverage.toFixed(2)}`;
        if (key === lastBathKey) return;
        lastBathKey = key;
        bathResult = generateBathymetryTextureData(p, 256);
        (bathTex.image.data as Float32Array).set(bathResult.data);
        bathTex.needsUpdate = true;
      };

      const renderFrame = (dtSec: number) => {
        const p = paramsRef.current;
        const t = simTimeRef.current;

        if (p.dprCap !== lastDprCap || p.cloudQuality !== lastCloudQuality) {
          syncSize();
        }
        if (Math.abs(camera.fov - p.fovDeg) > 0.1) {
          camera.fov = p.fovDeg;
          camera.updateProjectionMatrix();
        }
        if (!dragging && !autoOrbitRef.current) {
          yawDeg = p.cameraYawDeg;
          pitchDeg = p.cameraPitchDeg;
          distM = p.cameraDistM;
        }

        // Update camera rig before volumetric cloud raymarch so view frustum matches 1:1
        const pRad = (pitchDeg * Math.PI) / 180;
        const yRad = (yawDeg * Math.PI) / 180;
        const eyeY = Math.max(1.2, Math.sin(pRad) * distM);
        const hR = Math.cos(pRad) * distM;
        camera.position.set(Math.sin(yRad) * hR, eyeY, Math.cos(yRad) * hR);
        camera.lookAt(
          -Math.sin(yRad) * Math.cos(pRad) * 18,
          0,
          -Math.cos(yRad) * Math.cos(pRad) * 18,
        );
        camera.updateMatrixWorld();

        syncBathymetryIfNeeded(p);

        // 1. Update Hillaire (2020) GPU Atmosphere LUTs (0 ms if unchanged)
        const atmosDirty = atmosEngine.update(p);

        // 2. Update 3D Volumetric Clouds (viewport buffer + mipmapped skyEnvRT)
        const refreshEnv = atmosDirty || forceEnvRef.current;
        forceEnvRef.current = false;
        cloudEngine.update(
          camera,
          p,
          t,
          atmosEngine.skyViewRT.texture,
          atmosEngine.transmittanceRT.texture,
          refreshEnv,
        );

        // 3. Step 3-Cascade Radix-4 GPU Stockham FFT & 256^2 GPU Shallow-Water PDE
        const fftParams = toFftEngineParams(p);
        if (fftEngine.supported) {
          fftEngine.update(t, dtSec, fftParams);
        }
        if (dtSec !== 0 && p.pdeStrength > 0.01) {
          pdeEngine.step(t, dtSec, p.kelvinWake, p.rainAmount);
        }

        // 4. Sync uniforms
        const solar = evaluateSolarState(p);
        const cloudProf = CLOUD_FORMATION_PROFILES[p.cloudFormation];
        const [cwx, cwz] = cloudEngine.getWindOffset(t, p);

        skyUniforms.uSunDir.value.set(solar.sunDir[0], solar.sunDir[1], solar.sunDir[2]);
        skyUniforms.uMoonDir.value.set(solar.moonDir[0], solar.moonDir[1], solar.moonDir[2]);
        skyUniforms.uMoonPhase.value = p.moonPhase;
        skyUniforms.uNightFactor.value = solar.nightFactor;
        skyUniforms.uTime.value = t;

        oceanMat.wireframe = wireframeRef.current;
        oceanUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
        oceanUniforms.uMoonDir.value.copy(skyUniforms.uMoonDir.value);
        oceanUniforms.uMoonPhase.value = p.moonPhase;
        oceanUniforms.uNightFactor.value = solar.nightFactor;
        oceanUniforms.uCloudBaseKm.value = cloudProf.baseKm;
        oceanUniforms.uWeatherScale.value = cloudProf.weatherScale;
        oceanUniforms.uCloudCoverage.value = p.cloudCoverage;
        oceanUniforms.uCloudShadows.value = p.cloudShadows;
        oceanUniforms.uCloudWindOffset.value.set(cwx, cwz);

        hexToLinearVec3(p.sandColorHex, oceanUniforms.uSandColor.value);
        oceanUniforms.uWaterClarity.value = p.waterClarity;
        oceanUniforms.uChlorophyll.value = p.chlorophyllMgM3;
        oceanUniforms.uCausticIntensity.value = p.causticIntensity;
        oceanUniforms.uChromaticCaustics.value = p.chromaticCaustics;
        oceanUniforms.uSssIntensity.value = p.sssIntensity;
        oceanUniforms.uBioluminescence.value = p.bioluminescence;
        oceanUniforms.uBioShearThreshold.value = p.bioShearThreshold;
        hexToLinearVec3(p.bioColorHex, oceanUniforms.uBioColor.value);
        oceanUniforms.uBioAmbientPlankton.value = p.bioAmbientPlankton;

        oceanUniforms.uFoamIntensity.value = p.foamIntensity;
        oceanUniforms.uSelfReflection.value = p.selfReflection;
        oceanUniforms.uSelfShadow.value = p.selfShadow;
        oceanUniforms.uMicroDetail.value = p.microDetail;
        oceanUniforms.uTurbulence.value = p.turbulence;
        oceanUniforms.uRain.value = p.rainAmount;
        oceanUniforms.uPdeStrength.value = p.pdeStrength;
        oceanUniforms.uPdeTex.value = pdeEngine.getTexture();
        oceanUniforms.uDeepShelfM.value = Math.max(18, 28 * p.shelfDepthScale);
        oceanUniforms.uInspectMode.value = DISPLAY_INSPECT_INDEX[p.displayMode];
        oceanUniforms.uTime.value = t;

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

        oceanUniforms.uCamXZ.value.set(camera.position.x, camera.position.z);
        skyMesh.position.copy(camera.position);

        // 5. Render linear HDR scene -> Dual-Kawase Bloom + AgX/PBR Neutral + FXAA 3.11
        renderer.setRenderTarget(postPipeline.sceneRT);
        renderer.clear();
        renderer.render(scene, camera);
        postPipeline.render(p);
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
            minDepthM: bathResult.minDepthM,
            maxDepthM: bathResult.maxDepthM,
            meanDepthM: bathResult.meanDepthM,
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
        atmosEngine.dispose();
        cloudEngine.dispose();
        postPipeline.dispose();
        bathTex.dispose();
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
      forceEnvRef.current = true;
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
            ? "Click/drag water for GPU 2D PDE ripples & glowing midnight bioluminescence · Shift+drag to orbit"
            : "Drag to orbit & tilt · Scroll to zoom · Space pause · ←/→ step · Click-to-Ripple for live bioluminescent wakes"}
        </span>
      </div>
    );
  },
);
