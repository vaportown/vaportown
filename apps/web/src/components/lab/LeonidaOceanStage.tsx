// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import * as THREE from "three";
import { Kbd } from "@vaportown/ui";
import {
  WATER_NOISE_AND_TONEMAP_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/mockups/water-foundation";
import {
  GALACTIC_CENTER_EQ,
  GALACTIC_NORTH_EQ,
  getAllSkyStarCatalog,
} from "@vaportown/mockups/celestial-sky";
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

/**
 * Shared 3D Volumetric Marine Vapor Fog integrator used identically by both the
 * sky dome (low horizon rays) and the ocean surface shader.
 * Raymarches 6 steps through our wind-advected 64^3 3D Perlin-Worley volume texture
 * with exponential marine height stratification and HG sun/moon forward scattering!
 */
const VOLUMETRIC_FOG_GLSL = /* glsl */ `
uniform highp sampler3D uFogNoise3DTex;
uniform float uFogDensity;
uniform float uFogHeightM;
uniform vec2 uFogWindVel;

float hgFog(float cosT, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.56637 * pow(max(1.0 + g2 - 2.0 * g * cosT, 0.002), 1.5));
}

// Integrates swirling 3D marine vapor fog along ray (ro -> ro + rd * maxDistM).
// Returns vec4(inScatteredRGB, transmittance).
vec4 traceMarineVaporFog(
  vec3 ro,
  vec3 rd,
  float maxDistM,
  vec3 sunDir,
  vec3 moonDir,
  vec3 sunCol,
  vec3 moonCol,
  vec3 ambSkyCol,
  vec3 bioFloorGlow,
  float tSec
) {
  if (uFogDensity <= 0.005 || maxDistM <= 0.5) {
    return vec4(0.0, 0.0, 0.0, 1.0);
  }
  float dMax = min(maxDistM, 340.0);
  // Skip upper zenith rays that rapidly exit the marine fog layer
  if (rd.y > 0.36 && ro.y > uFogHeightM * 2.5) {
    return vec4(0.0, 0.0, 0.0, 1.0);
  }

  float cosSun = dot(rd, sunDir);
  float cosMoon = dot(rd, moonDir);
  float phaseSun = mix(0.28, hgFog(cosSun, 0.62) * 2.4, 0.72);
  float phaseMoon = mix(0.28, hgFog(cosMoon, 0.56) * 1.8, 0.68);
  vec3 scatterLight = ambSkyCol * 0.78 + sunCol * phaseSun * 0.62 + moonCol * phaseMoon * 0.55;

  const int FSTEPS = 10;
  float jitter = mix(0.32, 0.68, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))));
  float invH = 1.0 / max(uFogHeightM, 3.0);
  // Keep sky rays softly stratified to marine boundary layer so clouds above remain dramatic!
  float skyAtten = 1.0 - smoothstep(0.03, 0.22, rd.y) * 0.72;
  float baseExt = (uFogDensity * uFogDensity * 0.019 + uFogDensity * 0.0038) * skyAtten;

  float trans = 1.0;
  vec3 accum = vec3(0.0);

  for (int i = 0; i < FSTEPS; i++) {
    float u0 = float(i) / float(FSTEPS);
    float u1 = float(i + 1) / float(FSTEPS);
    // Front-loaded spacing resolves swirling foreground vapor wisps right over the waves
    float s0 = u0 * u0;
    float s1 = u1 * u1;
    float dt = (s1 - s0) * dMax;
    float dist = mix(s0, s1, jitter) * dMax;
    vec3 p = ro + rd * dist;

    // Wind-advected 3D swirling vapor billows & tendrils from our tileable 64^3 Perlin-Worley volume!
    vec3 drift = vec3(uFogWindVel.x * tSec, -tSec * 0.16, uFogWindVel.y * tSec);
    vec3 nPos = (p - drift) * 0.021;
    vec4 n3 = texture(uFogNoise3DTex, nPos);
    // Undulating marine inversion ceiling creates visible drifting fog banks & misty plumes!
    float localY = max(p.y + (n3.b - 0.50) * uFogHeightM * 0.95, 0.0);
    float hFactor = exp(-localY * invH);
    // Extra foreground low-lying sea-mist wisps curling just 0..8m above wave crests!
    float lowMist = exp(-max(p.y, 0.0) * 0.22) * smoothstep(0.34, 0.84, n3.r) * 1.15;
    if (hFactor > 0.01 || lowMist > 0.02) {
      vec4 n3Hi = texture(uFogNoise3DTex, nPos * 2.35 + vec3(0.17, 0.31, 0.43));
      float rawVapor = clamp(n3.r * 0.58 + n3Hi.g * 0.42, 0.0, 1.0);
      float wisp = smoothstep(0.18, 0.78, rawVapor);
      float vapor = mix(0.08, 2.65, wisp * wisp) * hFactor + lowMist * (0.45 + 0.55 * wisp);
      float sigma = baseExt * vapor;
      float stepT = exp(-sigma * dt);

      // Warm sunlit top rims vs cooler shadowed vapor bases + midnight bioluminescent mist glow!
      float rimLit = mix(0.68, 1.32, smoothstep(0.0, uFogHeightM * 0.85, p.y));
      vec3 localLight = scatterLight * rimLit + bioFloorGlow * exp(-max(p.y, 0.0) * 0.22);
      accum += trans * localLight * (1.0 - stepT);
      trans *= stepT;
      if (trans < 0.04) break;
    }
  }

  return vec4(accum, trans);
}
`;

// --- All-Earth Real J2000 Star Points Shader (Zero Horizon Striations!) ---
export const STAR_SPHERE_VERT = /* glsl */ `
in float aMag;
in vec3 aColor;

uniform mat3 uEqToLocal;
uniform float uPixelRatio;

out vec3 vColor;
out float vMag;
out vec3 vDir;

void main() {
  vec3 localDir = normalize(uEqToLocal * position);
  vDir = localDir;
  vColor = aColor;
  vMag = aMag;

  vec3 worldPos = cameraPosition + localDir * 2200.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);

  // Physical visual magnitude -> crisp pinpoint pixel radius (1.05px faint .. 4.3px Sirius/Canopus)
  float sizePx = clamp(3.5 - aMag * 0.42, 1.05, 4.3) * uPixelRatio;
  gl_PointSize = localDir.y > -0.02 ? sizePx : 0.0;
}
`;

export const STAR_SPHERE_FRAG = /* glsl */ `
precision highp float;

in vec3 vColor;
in float vMag;
in vec3 vDir;
out vec4 fragColor;

uniform sampler2D uCloudViewTex;
uniform vec2 uViewportSize;
uniform float uNightFactor;
uniform float uMoonIllum;
uniform float uFogDensity;
uniform float uTime;

void main() {
  if (uNightFactor <= 0.015 || vDir.y < 0.008) discard;
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  if (r > 1.0) discard;

  // Crisp Airy-like pinpoint core + delicate optical halo for bright stars
  float brightWeight = smoothstep(2.6, -0.8, vMag);
  float core = exp(-r * r * mix(8.2, 6.2, brightWeight)) + 0.14 * brightWeight * exp(-r * r * 2.1);
  // Atmospheric extinction near horizon + cloud occlusion + heavy fog attenuation
  float horizonVis = smoothstep(0.008, 0.16, vDir.y);
  vec2 screenUv = gl_FragCoord.xy / max(uViewportSize, vec2(1.0));
  float cloudTrans = texture(uCloudViewTex, screenUv).a;
  float fogVis = 1.0 - smoothstep(0.15, 0.92, uFogDensity) * (1.0 - smoothstep(0.05, 0.45, vDir.y));

  // Subtle realistic atmospheric scintillation (stronger at low elevation)
  float seed = dot(vColor, vec3(71.3, 137.9, 211.7)) + vMag * 19.3;
  float scintAmp = mix(0.28, 0.06, smoothstep(0.05, 0.55, vDir.y));
  float twinkle = 1.0 - scintAmp + scintAmp * sin(uTime * (2.6 + fract(seed) * 4.2) + seed * 40.0);

  // Eye-calibrated Pogson flux law: Sirius/Canopus blaze while hundreds of mag 3-5.5 stars shimmer crisply!
  float moonDim = mix(1.0, 0.34, uMoonIllum);
  float flux = pow(10.0, -0.22 * (vMag - 2.6)) * 2.35 * moonDim;
  float alpha = core * horizonVis * cloudTrans * fogVis * uNightFactor * twinkle;
  if (alpha < 0.004) discard;

  fragColor = vec4(vColor * flux * alpha, 1.0);
}
`;

export const LEONIDA_SKY_VERT = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const LEONIDA_SKY_FRAG = /* glsl */ `
precision highp float;
in vec3 vDir;
out vec4 fragColor;

uniform sampler2D uSkyViewTex;
uniform sampler2D uTransmittanceTex;
uniform sampler2D uCloudViewTex;
uniform vec2 uViewportSize;
uniform mat3 uLocalToEq;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uMoonIllum;
uniform float uNightFactor;
uniform float uTime;

${WATER_NOISE_AND_TONEMAP_GLSL}
${HILLAIRE_SKY_LOOKUP_GLSL}
${VOLUMETRIC_FOG_GLSL}

// True J2000 Galactic-Plane Milky Way + Sagittarius Galactic Core + dark Great Rift dust lanes!
// Accurately oriented for ANY (lat, lon, dayOfYear, timeOfDay) on Earth!
vec3 sampleGalacticMilkyWay(vec3 localDir) {
  if (uNightFactor <= 0.02 || localDir.y < 0.008) return vec3(0.0);

  // Transform local sky ray into J2000 Equatorial coordinates
  vec3 eq = normalize(uLocalToEq * localDir);
  const vec3 galNorth = vec3(${GALACTIC_NORTH_EQ[0].toFixed(6)}, ${GALACTIC_NORTH_EQ[1].toFixed(6)}, ${GALACTIC_NORTH_EQ[2].toFixed(6)});
  const vec3 galCenter = vec3(${GALACTIC_CENTER_EQ[0].toFixed(6)}, ${GALACTIC_CENTER_EQ[1].toFixed(6)}, ${GALACTIC_CENTER_EQ[2].toFixed(6)});
  vec3 galEast = normalize(cross(galNorth, galCenter));

  // Galactic latitude b (-pi/2 .. +pi/2) & longitude l (-pi .. +pi, 0 = Sagittarius Core!)
  float sinB = clamp(dot(eq, galNorth), -1.0, 1.0);
  float galB = asin(sinB);
  float galL = atan(dot(eq, galEast), dot(eq, galCenter));

  // Main galactic disc band + sculpted central Sagittarius star-cloud bulge
  float band = exp(-sq(galB / 0.16));
  float coreBulge = exp(-sq(galB / 0.20)) * exp(-sq(galL / 0.46));

  // High-contrast star-cloud mottling & dark interstellar Great Rift dust lane along the galactic equator
  vec2 gUv = vec2(galL * 2.6, galB * 5.6);
  float w = fbm2(gUv * 0.95 + vec2(3.1, 1.7));
  float starClouds = pow(clamp(fbm2(gUv * 2.1 + vec2(w * 1.4, -w * 1.1)), 0.0, 1.0), 1.35);
  float fineDust = fbm2(gUv * 4.8 - vec2(w * 0.9, w * 1.2));
  float rift = smoothstep(0.28, 0.68, fineDust) * exp(-sq((galB - 0.018 * sin(galL * 3.4)) / 0.068));

  float brightness = (band * (0.36 + 1.25 * starClouds) + coreBulge * (1.05 + 1.35 * starClouds)) * (1.0 - rift * 0.84);

  // Warm cream-gold Galactic Core fading to cool sapphire-silver outer spiral arms
  vec3 outerArmCol = vec3(0.095, 0.135, 0.235);
  vec3 coreCol = vec3(0.32, 0.245, 0.175);
  vec3 mwCol = mix(outerArmCol, coreCol, clamp(coreBulge * 1.15, 0.0, 1.0)) * brightness;

  // Crescent/New Moon dark skies reveal rich Milky Way; blazing Full Moon softly washes it out
  float moonDarkness = mix(1.35, 0.24, uMoonIllum * smoothstep(-0.05, 0.25, uMoonDir.y));
  float horizonFade = smoothstep(0.01, 0.18, localDir.y);
  return mwCol * uNightFactor * moonDarkness * horizonFade;
}

void main() {
  vec3 d = normalize(vDir);
  vec3 sky = sampleHillaireSky(uSkyViewTex, d);

  // Deep midnight astronomical zenith floor + true Galactic Milky Way
  sky += vec3(0.0035, 0.008, 0.020) * uNightFactor * (0.45 + 0.55 * (1.0 - max(d.y, 0.0)));
  sky += sampleGalacticMilkyWay(d);

  // Physical reddened solar disc via Hillaire Transmittance LUT
  vec3 sunDir = normalize(uSunDir);
  float sunCos = max(dot(d, sunDir), 0.0);
  vec3 sunTrans = sampleHillaireTransmittance(uTransmittanceTex, 0.05, max(sunDir.y, -0.04));
  float sunVis = smoothstep(-0.045, 0.015, sunDir.y);
  if (sunDir.y > -0.05) {
    float disc = smoothstep(cos(0.0135), cos(0.0095), sunCos);
    float corona = pow(sunCos, 240.0) * 1.85;
    sky += sunTrans * (disc * 26.0 + corona) * sunVis;
  }

  // Orbiting selenographic moon with TRUE physical crescent/quarter/full phase shading!
  vec3 moonDir = normalize(uMoonDir);
  float moonVis = smoothstep(-0.02, 0.04, moonDir.y);
  if (moonVis > 0.005) {
    float moonCos = max(dot(d, moonDir), 0.0);
    // Atmospheric lunar aureole scaled by actual lunar illumination fraction
    float mHalo = pow(moonCos, 38.0) * 0.22 + pow(moonCos, 7.0) * 0.028;
    sky += vec3(0.68, 0.80, 1.0) * mHalo * uMoonIllum * moonVis * (0.25 + 0.75 * uNightFactor);

    float mAng = acos(clamp(moonCos, -1.0, 1.0));
    float mRad = 0.0185;
    if (mAng < mRad * 1.2) {
      float mEdge = 1.0 - smoothstep(mRad * 0.86, mRad * 1.04, mAng);
      vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
      vec3 mUp = cross(moonDir, mRight);
      vec2 mUv = vec2(dot(d - moonDir, mRight), dot(d - moonDir, mUp)) / mRad;
      float r2 = dot(mUv, mUv);
      float nz = sqrt(max(0.0, 1.0 - r2));
      // 3D sphere normal in world space so terminator tracks exact sunDir - moonDir direction!
      vec3 mNormWorld = normalize(mRight * mUv.x + mUp * mUv.y - moonDir * nz);
      vec3 toSun = normalize(sunDir - moonDir * 0.002);
      float lit = smoothstep(-0.04, 0.14, dot(mNormWorld, toSun));
      // Subtle lunar maria craters & delicate earthshine on the dark crescent side
      float maria = 0.76 + 0.24 * fbm2(mUv * 3.8 + vec2(1.9, 3.1));
      float earthshine = 0.018 * uNightFactor;
      float limbVis = mix(0.28, 1.0, uNightFactor);
      sky += vec3(0.88, 0.92, 1.0) * mEdge * (earthshine + 0.98 * lit) * maria * 5.2 * moonVis * limbVis;
    }
  }

  // Composite full 3D raymarched volumetric clouds cleanly over sky, Milky Way & moon!
  vec2 screenUv = gl_FragCoord.xy / max(uViewportSize, vec2(1.0));
  vec4 cloud = texture(uCloudViewTex, screenUv);
  vec3 finalCol = sky * cloud.a + cloud.rgb;

  // True 3D Volumetric Marine Vapor Fog hugging the horizon sky
  if (uFogDensity > 0.005 && d.y > -0.02 && d.y < 0.42) {
    vec3 skyHoriz = sampleHillaireSky(uSkyViewTex, normalize(vec3(d.x, 0.04, d.z))) + vec3(0.006, 0.012, 0.025) * uNightFactor;
    vec3 sunFogCol = sunTrans * 3.4 * sunVis;
    vec3 moonFogCol = vec3(0.62, 0.76, 1.0) * (0.04 + 0.65 * uMoonIllum) * moonVis * uNightFactor;
    vec4 fog = traceMarineVaporFog(cameraPosition, d, 320.0, sunDir, moonDir, sunFogCol, moonFogCol, skyHoriz, vec3(0.0), uTime);
    finalCol = finalCol * fog.a + fog.rgb;
  }

  // Alpha = 0.0 marks sky so physical Inspect views still tone-map the sky cleanly!
  fragColor = vec4(finalCol, 0.0);
}
`;

export const LEONIDA_OCEAN_VERT = /* glsl */ `
uniform sampler2D uDisp0;
uniform sampler2D uDisp1;
uniform sampler2D uDisp2;
uniform sampler2D uDeriv0;
uniform sampler2D uDeriv1;
uniform sampler2D uPdeTex;
uniform sampler2D uBathymetryTex;
uniform vec3 uCascadeLengths;
uniform vec2 uCamXZ;
uniform vec2 uWindDir;
uniform vec2 uPdeOriginXZ;
uniform float uPdeSpanM;
uniform float uPdeStrength;
uniform vec2 uBathymetryOriginXZ;
uniform float uBathymetrySpanM;
uniform float uDeepShelfM;
uniform float uCrestBreaking;
uniform int uFftActive;
uniform float uTime;
uniform float uTurbulence;

out vec3 vWorldPos;
out float vCamDist;
out float vTotalHeight;
out float vShoalFactor;
out float vBreakCrest;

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
  vec2 windDir = normalize(uWindDir + vec2(1e-5, 0.0));

  // Bathymetry-coupled wave shoaling: ultra-shallow <1.2m sandbars gently dampen tall swells
  float depthM = sampleDepthVert(worldBase.xz);
  float shoalScale = mix(0.45, 1.0, smoothstep(0.35, 3.6, depthM));
  vShoalFactor = 1.0 - smoothstep(0.4, 4.5, depthM);

  vec3 disp = vec3(0.0);
  float minJacobian = 1.0;

  if (uFftActive == 1) {
    vec2 uv0 = worldBase.xz / uCascadeLengths.x;
    vec2 uv1 = worldBase.xz / uCascadeLengths.y;
    vec2 uv2 = worldBase.xz / uCascadeLengths.z;

    float fade0 = 1.0 - smoothstep(720.0, 1520.0, dist);
    float fade1 = 1.0 - smoothstep(140.0, 560.0, dist);
    float fade2 = 1.0 - smoothstep(24.0, 120.0, dist);

    vec3 d0 = textureLod(uDisp0, uv0, 0.0).xyz * shoalScale * fade0;
    vec3 d1 = textureLod(uDisp1, uv1, 0.0).xyz * fade1 * mix(0.68, 1.0, shoalScale);
    vec3 d2 = textureLod(uDisp2, uv2, 0.0).xyz * fade2;
    disp = d0 + d1 + d2;

    float j0 = textureLod(uDeriv0, uv0, 0.0).w;
    float j1 = textureLod(uDeriv1, uv1, 0.0).w;
    minJacobian = min(j0, mix(1.0, j1, fade1));
  } else {
    float w1 = sin(worldBase.x * 0.14 + worldBase.z * 0.08 - uTime * 1.4) * 0.35 * uTurbulence * shoalScale;
    float w2 = sin(worldBase.x * 0.31 - worldBase.z * 0.24 - uTime * 2.1) * 0.14 * uTurbulence;
    disp.y = (w1 + w2) * (1.0 - smoothstep(180.0, 700.0, dist));
  }

  // --- CRESTING & BREAKING WAVE GEOMETRY (Asymmetric Downwind Curling Lip & Shoaling Breakers!) ---
  float breakCrest = 0.0;
  if (uCrestBreaking > 0.01 && dist < 420.0) {
    float breakFade = 1.0 - smoothstep(180.0, 420.0, dist);
    // Deep-water Stokes steepness limit (Jacobian compression + elevated crest)
    float steepBreak = smoothstep(0.92, 0.10, minJacobian) * smoothstep(0.10, 0.78, disp.y);
    // Shallow-water sandbar shoaling breaker (H / h critical ratio!)
    float shoalBreak = smoothstep(0.11, 0.36, max(disp.y, 0.0) / max(depthM, 0.50)) * smoothstep(0.06, 0.52, disp.y);
    breakCrest = clamp((steepBreak + shoalBreak * 0.95) * uCrestBreaking * breakFade, 0.0, 1.55);

    if (breakCrest > 0.005) {
      float hPos = min(max(disp.y, 0.0), 1.55);
      // Smooth bounded downwind curling crest pitch (prevents triangle self-intersection in heavy gales!)
      float forwardPitch = min(breakCrest * pow(hPos, 1.15) * 0.72, 1.15);
      disp.xz += windDir * forwardPitch;
      // Lift & sharpen the curling crest ridge before the plunging lip
      disp.y += min(breakCrest * smoothstep(0.12, 0.78, hPos) * 0.26, 0.42);
    }
  }
  vBreakCrest = breakCrest;

  // Real 3D geometric displacement from the 256x256 GPU Shallow-Water PDE & Kelvin boat wake
  if (uPdeStrength > 0.01) {
    vec2 pdeUv = (worldBase.xz - uPdeOriginXZ) / uPdeSpanM + 0.5;
    if (pdeUv.x > 0.01 && pdeUv.x < 0.99 && pdeUv.y > 0.01 && pdeUv.y < 0.99) {
      float edgeEnv = smoothstep(0.01, 0.10, pdeUv.x) * (1.0 - smoothstep(0.90, 0.99, pdeUv.x))
                    * smoothstep(0.01, 0.10, pdeUv.y) * (1.0 - smoothstep(0.90, 0.99, pdeUv.y));
      float pdeH = textureLod(uPdeTex, pdeUv, 0.0).r;
      disp.y += pdeH * 0.36 * uPdeStrength * edgeEnv;
    }
  }

  vec3 displaced = worldBase + disp;
  vWorldPos = displaced;
  vCamDist = dist;
  vTotalHeight = disp.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(displaced, 1.0);
}
`;

export const LEONIDA_OCEAN_FRAG = /* glsl */ `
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
uniform float uWindSpeedMps;
uniform vec2 uPdeOriginXZ;
uniform float uPdeSpanM;
uniform vec2 uBathymetryOriginXZ;
uniform float uBathymetrySpanM;
uniform float uDeepShelfM;
uniform int uFftActive;
uniform int uInspectMode;

uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uMoonIllum;
uniform float uNightFactor;
uniform float uBiolumMoonContrast;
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
uniform float uCrestBreaking;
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
in float vBreakCrest;

out vec4 fragColor;

${WATER_NOISE_AND_TONEMAP_GLSL}
${WATER_OPTICS_GLSL}
${HILLAIRE_SKY_LOOKUP_GLSL}
${SKY_ENVMAP_LOOKUP_GLSL}
${VOLUMETRIC_FOG_GLSL}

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

// Lagarde-style multi-octave jittered Voronoi concentric rain impact ripples (drizzle -> downpour!)
// Returns vec3(slopeX, slopeZ, splashCrownFoam)
vec3 rainImpactOctave(vec2 xz, float scale, float t, float freq, float seed) {
  vec2 p = xz * scale;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec2 slope = vec2(0.0);
  float splash = 0.0;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 nb = cell + vec2(float(dx), float(dy));
      float h1 = hash21(nb + seed);
      float h2 = hash21(nb * 1.37 + vec2(17.3, 41.9) + seed);
      float life = fract(t * freq + h1);
      // Slight elliptical stretch along wind direction under heavy wind-driven rain
      vec2 center = vec2(float(dx), float(dy)) + vec2(0.15 + 0.7 * h1, 0.15 + 0.7 * h2);
      vec2 diff = f - center;
      float r = length(diff);
      float ringR = life * 0.85;
      float distFromFront = r - ringR;
      // Expanding damped capillary-gravity wave train (2-3 crisp concentric ripples!)
      float env = exp(-distFromFront * distFromFront * 38.0) * (1.0 - life) * (1.0 - life) * smoothstep(0.0, 0.05, life);
      float wave = cos(distFromFront * 34.0) * env;
      vec2 dir = diff / max(r, 1e-3);
      slope += dir * wave * 0.42;
      // Initial central droplet splash crown right on impact (life < 0.16)
      splash += exp(-r * r * 95.0) * (1.0 - smoothstep(0.0, 0.16, life));
    }
  }
  return vec3(slope, splash);
}

// Anti-aliased, band-limited organic liquid dinoflagellate glints (ZERO sub-pixel TV-static aliasing!)
float sampleLiquidBioGlints(vec2 xz, float t) {
  // Measure world-space pixel footprint so high-frequency sparkles dissolve smoothly before aliasing!
  float fw = length(fwidth(xz));
  float glow = 0.0;

  // Octave 1: delicate near-field glowing plankton sparkles (~24 cm spacing), smoothly band-limited
  float aa1 = 1.0 - smoothstep(0.025, 0.095, fw);
  if (aa1 > 0.01) {
    vec2 p = xz * 4.2;
    vec2 cell = floor(p);
    vec2 f = fract(p);
    float h1 = hash21(cell);
    float h2 = hash21(cell + vec2(37.1, 91.7));
    if (h1 > 0.52) {
      vec2 pt = vec2(0.18 + 0.64 * h1, 0.18 + 0.64 * h2) + 0.04 * vec2(sin(t * 0.9 + h1 * 40.0), cos(t * 0.8 + h2 * 40.0));
      float d = length(f - pt);
      float softR = max(0.055, fw * 1.65);
      float pulse = 0.42 + 0.58 * sin(t * (1.3 + h2 * 2.0) + h1 * 90.0);
      glow += exp(-(d * d) / (softR * softR * 0.42)) * pulse * (h1 - 0.48) * 1.55 * aa1;
    }
  }

  // Octave 2: very near-lens pinpoint sparks (~11 cm spacing, ONLY within ~7m where pixels resolve them!)
  float aa2 = 1.0 - smoothstep(0.012, 0.048, fw);
  if (aa2 > 0.01) {
    vec2 p = xz * 8.8 + vec2(11.3, 7.9);
    vec2 cell = floor(p);
    vec2 f = fract(p);
    float h1 = hash21(cell + 19.3);
    float h2 = hash21(cell + vec2(53.7, 29.1));
    if (h1 > 0.50) {
      vec2 pt = vec2(0.18 + 0.64 * h1, 0.18 + 0.64 * h2);
      float d = length(f - pt);
      float softR = max(0.062, fw * 3.0);
      float pulse = 0.38 + 0.62 * sin(t * (1.8 + h2 * 2.3) + h1 * 140.0);
      glow += exp(-(d * d) / (softR * softR * 0.38)) * pulse * (h1 - 0.46) * 1.35 * aa2;
    }
  }

  return clamp(glow, 0.0, 2.0);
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
    foamAccum = f0 * 0.55 + f1 * 0.72 + f2 * 0.35 + vShoalFactor * 0.20;
    jacobianMin = min(der0.w, min(der1.w, der2.w));
  } else {
    float eps = 0.18;
    float h0 = fbm2(vWorldPos.xz * 0.16 - windDir * uTime * 0.45);
    float hx = fbm2((vWorldPos.xz + vec2(eps, 0.0)) * 0.16 - windDir * uTime * 0.45);
    float hz = fbm2((vWorldPos.xz + vec2(0.0, eps)) * 0.16 - windDir * uTime * 0.45);
    sx = (hx - h0) / eps * 1.4 * uTurbulence;
    sz = (hz - h0) / eps * 1.4 * uTurbulence;
  }

  // Asymmetric breaking crest steepens the downwind front face normal for dramatic curling light!
  if (vBreakCrest > 0.01) {
    sx += windDir.x * vBreakCrest * 0.52;
    sz += windDir.y * vBreakCrest * 0.52;
  }

  // 4th-scale realistic centimeter-scale capillary cat's-paws (physically calibrated speed & wavelength!)
  float microFade = 1.0 - smoothstep(2.5, 36.0, vCamDist);
  if (uMicroDetail > 0.01 && microFade > 0.005) {
    vec2 p = vWorldPos.xz;
    vec2 d1 = normalize(windDir * 0.92 + windCross * 0.39);
    vec2 d2 = normalize(windDir * 0.84 - windCross * 0.54);
    vec2 d3 = normalize(windDir * 0.60 + windCross * 0.80);
    float warp = fbm2(p * 0.55 - windDir * (uTime * 0.18)) * 1.85;
    float p1 = dot(p, d1) * 7.2 - uTime * 1.05 + warp;
    float p2 = dot(p, d2) * 11.4 - uTime * 1.48 - warp * 0.82;
    float p3 = dot(p, d3) * 16.8 - uTime * 1.92 + warp * 0.50;
    float gain = uMicroDetail * microFade * (0.30 + 0.55 * clamp(uTurbulence, 0.0, 1.4));
    vec2 gradCap = (d1 * cos(p1) * 0.044 + d2 * cos(p2) * 0.028 + d3 * cos(p3) * 0.015) * gain;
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

  // Physically-scaled 4-Octave Rain Impact Ripples (clearly legible from 12-95 m on the seaside stage)
  float rainShear = 0.0;
  float rainSplashMist = 0.0;
  if (uRain > 0.01) {
    float rainFade = 1.0 - smoothstep(10.0, 95.0, vCamDist);
    if (rainFade > 0.005) {
      float rt = uTime * 1.85;
      float rainVis = sqrt(clamp(uRain, 0.0, 1.0));
      vec2 windDrift = windDir * (uTime * uWindSpeedMps * 0.03);
      vec3 r1 = rainImpactOctave(vWorldPos.xz - windDrift, 2.2, rt, 1.25, 1.3);
      vec3 r2 = rainImpactOctave(vWorldPos.xz - windDrift * 0.8 + 7.4, 3.6, rt, 1.42, 5.7);
      vec2 rSlope = (r1.xy * 0.72 + r2.xy * 0.78) * rainVis;
      float splash = (r1.z * 0.75 + r2.z * 0.85) * rainVis;

      if (uRain > 0.32) {
        vec3 r3 = rainImpactOctave(vWorldPos.xz - windDrift * 0.6 + 19.1, 12.4, uTime, 1.18, 11.9);
        vec3 r4 = rainImpactOctave(vWorldPos.xz - windDrift * 0.4 + 31.7, 17.5, uTime, 1.32, 23.1);
        float heavyGain = smoothstep(0.32, 0.95, uRain);
        rSlope += (r3.xy * 0.68 + r4.xy * 0.52) * heavyGain;
        splash += (r3.z * 0.85 + r4.z * 0.95) * heavyGain;
      }

      rSlope *= (0.34 + 0.56 * uRain) * rainFade;
      sx += rSlope.x;
      sz += rSlope.y;
      rainShear = length(rSlope) * 2.2 + splash * 0.75;
      rainSplashMist = clamp(splash * uRain * rainFade * 0.36, 0.0, 0.58);
    }
  }

  vec3 N = normalize(vec3(-sx, 1.0, -sz));
  float slopeMag = length(vec2(sx, sz));

  // LEADR / Toksvig screen-space normal-variance anti-aliasing (plus subtle rain roughness lift)
  vec3 dNdx = dFdx(N);
  vec3 dNdy = dFdy(N);
  float screenVariance = clamp((dot(dNdx, dNdx) + dot(dNdy, dNdy)) * 0.5, 0.0, 0.45);
  float distRough = smoothstep(38.0, 820.0, vCamDist) * (0.042 + 0.092 * clamp(uTurbulence, 0.0, 1.5));
  float rainRough = uRain * 0.045;
  float effAlpha = clamp(sqrt((0.018 + rainRough) * (0.018 + rainRough) + (screenVariance * 0.72 + distRough * distRough) * 1.18), 0.012, 0.62);

  float NdotV = max(dot(N, V), 0.005);
  vec3 rawR = reflect(-V, N);
  vec3 R = rawR;
  if (R.y < 0.012) {
    R = normalize(vec3(R.x, 0.012 + effAlpha * 0.28, R.z));
  }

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

  float cloudShadow = 1.0;
  float effCloudCov = clamp(uCloudCoverage + uRain * 0.24, 0.0, 1.0);
  if (uCloudShadows > 0.01 && effCloudCov > 0.03 && sunDir.y > 0.02) {
    vec2 cloudProjKm = vWorldPos.xz * 0.001 + sunDir.xz * (uCloudBaseKm / max(sunDir.y, 0.18));
    vec2 cUv = cloudProjKm * uWeatherScale - uCloudWindOffset * 0.022;
    float wCov = texture(uWeatherTex, cUv).r;
    float shadowMask = smoothstep(1.0 - effCloudCov * 1.12, 1.0, wCov);
    cloudShadow = mix(1.0, 0.24, shadowMask * uCloudShadows * smoothstep(0.02, 0.20, sunDir.y));
  }

  // 5. Physical Downwelling Sky + Sun + Orbiting Moon Irradiance
  vec3 skyZen = sampleHillaireSky(uSkyViewTex, vec3(0.0, 1.0, 0.0));
  vec3 skyMid = sampleHillaireSky(uSkyViewTex, normalize(vec3(sunDir.x, 0.26, sunDir.z)));
  vec3 sunTrans = sampleHillaireTransmittance(uTransmittanceTex, 0.05, max(sunDir.y, -0.05));
  float sunVis = smoothstep(-0.045, 0.025, sunDir.y);
  float moonVis = smoothstep(-0.02, 0.06, moonDir.y);
  vec3 directSunIrr = sunTrans * 3.8 * max(sunDir.y, 0.04) * sunVis * cloudShadow;
  vec3 directMoonIrr = vec3(0.58, 0.74, 1.0) * (0.02 + 0.26 * uMoonIllum) * max(moonDir.y, 0.05) * moonVis * uNightFactor;
  vec3 downwellingSky = (skyZen * 0.62 + skyMid * 0.44) * mix(1.0, 0.58, effCloudCov * 0.55) + vec3(0.005, 0.010, 0.022) * uNightFactor;

  // 6. Physically Coupled Water Body Color = Sky + Bathymetry Depth Texture + Sand Albedo + Bio-Optical IOPs!
  float invClarity = 1.0 / max(uWaterClarity, 0.15);
  vec3 sigmaA = vec3(
    0.40 + 0.055 * uChlorophyll,
    0.058 + 0.032 * uChlorophyll,
    0.020 + 0.072 * uChlorophyll
  ) * invClarity;
  vec3 sigmaB = vec3(0.005, 0.028 + 0.012 * uChlorophyll, 0.044) * (0.55 + 0.45 * invClarity);
  vec3 sigmaT = sigmaA + sigmaB;
  vec3 singleScatterAlbedo = sigmaB / max(sigmaT, vec3(1e-4));

  vec3 refrDir = refract(-V, N, 1.0 / 1.333);
  float refrDown = max(-refrDir.y, 0.16);
  vec2 seabedXZ = vWorldPos.xz + refrDir.xz * min(depthM / refrDown, 22.0);
  vec4 seabedBath = sampleBathymetry(seabedXZ);
  float effDepth = mix(depthM, seabedBath.r, 0.55);
  float upPath = effDepth / refrDown;
  float downPath = effDepth / max(sunDir.y > 0.05 ? sunDir.y : 0.45, 0.28);

  vec3 transUp = exp(-sigmaT * upPath);
  vec3 transDown = exp(-sigmaT * downPath);

  vec3 causticRgb = vec3(0.0);
  float causticVis = smoothstep(26.0, 0.8, effDepth) * uCausticIntensity * (sunVis * 1.0 + uNightFactor * uMoonIllum * moonVis * 0.18);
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

  vec3 sandAlbed = uSandColor * (0.86 + 0.26 * seabedBath.b);
  vec3 seagrassAlbed = vec3(0.028, 0.068, 0.044) * (0.8 + 0.4 * fbm2(seabedXZ * 0.55));
  vec3 seabedAlbedo = mix(sandAlbed, seagrassAlbed, clamp(seabedBath.g, 0.0, 0.94));

  vec3 seabedIllum = downwellingSky * 0.85 + (directSunIrr + directMoonIrr) * (0.48 + 1.55 * causticRgb);
  vec3 seabedRadiance = seabedAlbedo * seabedIllum * transDown * transUp;
  vec3 volumeScatter = singleScatterAlbedo * (vec3(1.0) - transUp) * (downwellingSky * 0.72 + (directSunIrr + directMoonIrr) * 0.52);

  // Backlit Subsurface Wave-Crest Scattering + Translucent Curling Breaking-Lip Emerald Glow!
  float crestFactor = smoothstep(-0.14, 1.10, vTotalHeight);
  vec3 activeLightDir = uNightFactor > 0.65 ? moonDir : sunDir;
  float backLight = pow(max(dot(V, normalize(-activeLightDir + N * 0.56)), 0.0), 3.2);
  vec3 sssCol = mix(singleScatterAlbedo * 2.2, vec3(0.05, 0.64, 0.62), 0.45);
  // Thin curling breaking wave lips glow vivid translucent aquamarine right under the white roller!
  float lipTranslucency = smoothstep(0.08, 0.78, vBreakCrest) * (0.55 + 0.75 * backLight);
  vec3 sssRadiance = sssCol * (directSunIrr * 0.92 + downwellingSky * 0.42)
                   * (backLight * (0.32 + 0.68 * crestFactor) + lipTranslucency * 1.15)
                   * uSssIntensity * (0.4 + 0.6 * sunShadow);

  vec3 waterBody = seabedRadiance + volumeScatter + sssRadiance;

  // 7. Radiant Liquid-Neon Nighttime Bioluminescent Bay (true HDR underwater glow + bloom, ZERO static!)
  float bioVis = smoothstep(0.03, 0.48, uNightFactor) * uBioluminescence * uBiolumMoonContrast;
  float totalBioGlow = 0.0;
  vec3 bioFogContribution = vec3(0.0);
  if (bioVis > 0.005 || uInspectMode == 4) {
    // Smooth domain-warped organic dinoflagellate current ribbons & glowing subsurface plumes
    vec2 swirlP = vWorldPos.xz * 0.48 - windDir * (uTime * 0.14);
    float w1 = fbm2(swirlP);
    float w2 = fbm2(swirlP * 1.65 + vec2(w1 * 1.9, -w1 * 1.6));
    float currentRibbons = smoothstep(0.32, 0.84, w2);
    float ambientPlume = smoothstep(0.40, 0.88, w1 * 0.55 + w2 * 0.45) * uBioAmbientPlankton * (0.45 + 0.75 * bioDensity);

    // Band-limited near-field soft floating bio glints (anti-aliased via fwidth -> ZERO static!)
    float softGlints = sampleLiquidBioGlints(vWorldPos.xz - windDir * uTime * 0.10, uTime) * (0.35 + 0.65 * currentRibbons);

    // Hydrodynamic shear excitation: breaking crests, steep slopes, shallow reefs, rain & PDE boat wakes!
    float crestShear = max(0.0, 1.0 - jacobianMin) * 1.35 + smoothstep(0.18, 0.78, slopeMag) * 0.72 + vBreakCrest * 1.65;
    float shoalShear = vShoalFactor * smoothstep(0.14, 0.58, slopeMag) * 0.65;
    float wakeRaw = min(pdeShear * 0.95, 2.4);
    float wakeShear = (wakeRaw / (1.0 + wakeRaw * 0.55)) * (0.52 + 0.85 * currentRibbons);
    float rawShear = (crestShear + shoalShear + rainShear * 1.15) * (0.55 + 0.70 * bioDensity);

    // Smooth subsurface halo around disturbed crests + intense glowing electric crest cores!
    float haloField = smoothstep(uBioShearThreshold * 0.7, uBioShearThreshold + 0.85, rawShear) * (0.35 + 0.65 * currentRibbons) + ambientPlume * 0.24;
    float coreField = smoothstep(uBioShearThreshold + 0.18, uBioShearThreshold + 0.80, rawShear) * (0.45 + 0.85 * currentRibbons) + wakeShear * 0.82 + softGlints * 0.42 * uBioAmbientPlankton;

    float distFadeBio = 1.0 - smoothstep(42.0, 220.0, vCamDist);
    float haloGlow = haloField * distFadeBio;
    float coreGlow = coreField * distFadeBio;
    totalBioGlow = clamp(haloGlow * 0.42 + coreGlow * 0.82, 0.0, 2.5);

    if (bioVis > 0.005) {
      // Physical 475nm bioluminescent spectrum: deep volumetric sapphire halo -> blazing electric cyan core (triggers HDR bloom!)
      vec3 deepCobalt = vec3(0.005, 0.16, 1.00);
      vec3 electricCyan = mix(uBioColor, vec3(0.20, 0.94, 1.0), 0.38);
      vec3 subsurfaceHalo = deepCobalt * (haloGlow * bioVis * 1.35);
      vec3 radiantCore = electricCyan * (pow(clamp(coreGlow, 0.0, 2.0), 1.24) * bioVis * 3.15);
      vec3 bioEmission = subsurfaceHalo + radiantCore;
      waterBody += bioEmission * (0.55 + 0.45 * exp(-sigmaT * 0.42));
      // Subtle ethereal cyan glow scattering up into the night mist right above glowing waves
      bioFogContribution = bioEmission * 0.25;
    }
  }

  // 8. Dual-Lobe GGX Specular Sun & Orbiting Moon Glitter Path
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
  if (uNightFactor > 0.03 && uMoonIllum > 0.02 && moonVis > 0.01) {
    float NdotL = max(dot(N, moonDir), 0.0);
    vec3 H = normalize(moonDir + V);
    float NdotH = max(dot(N, H), 0.0);
    float specAlpha = clamp(effAlpha * 0.92, 0.010, 0.55);
    float D = ggxDistribution(NdotH, specAlpha);
    float G = smithGeometry(NdotV, max(NdotL, 0.05), specAlpha);
    float ggx = min((D * G * fresnel) / max(4.0 * NdotV * max(NdotL, 0.14), 0.05), 18.0);
    vec3 meanN = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.55));
    vec2 cm = coxMunkGlitterLobe(meanN, H, max(specAlpha * specAlpha * 2.4, 0.006));
    specular += vec3(0.68, 0.80, 1.0) * (0.04 + 0.86 * uMoonIllum) * moonVis * uNightFactor * (ggx * 0.13 + cm.x * 0.025);
  }

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel, 0.0, 0.985)) + specular;

  // 9. 3-Layer Breaking Crest Roller Whitewater, Langmuir Lace Foam Veins & Wind Spindrift Spray!
  float cellular = fbm2(vWorldPos.xz * 0.92 - windDir * (uTime * 0.35));
  float fineBubbles = noise2D(vWorldPos.xz * 4.2 + vec2(cellular * 1.5, -uTime * 0.55));
  // Elongated Langmuir foam veins stretched along wind direction behind breaking crests
  vec2 veinUv = vec2(dot(vWorldPos.xz, windDir) * 0.32 - uTime * 0.18, dot(vWorldPos.xz, windCross) * 1.45);
  float laceVeins = smoothstep(0.42, 0.82, fbm2(veinUv + vec2(cellular * 0.9, -cellular * 0.5)));

  float rollerMask = smoothstep(0.18, 0.85, vBreakCrest) * smoothstep(0.18, 0.72, cellular * 0.65 + fineBubbles * 0.55);
  float baseFoam = smoothstep(0.24, 1.12, foamAccum) * smoothstep(0.26, 0.78, cellular * 0.65 + fineBubbles * 0.42);
  float trailFoam = smoothstep(0.10, 0.65, foamAccum + vBreakCrest * 0.5) * laceVeins * 0.45;
  float foamMask = clamp((max(baseFoam, rollerMask * 1.25) + trailFoam) * uFoamIntensity + rainSplashMist * 0.45, 0.0, 0.98);

  // 3D normal-shaded foam (catches direct warm sunlight on wave fronts & cool sky shadow on backs!)
  float foamSunLit = 0.42 + 0.58 * max(dot(N, sunDir), 0.0);
  vec3 foamLit = downwellingSky * 0.82 + (directSunIrr * foamSunLit + directMoonIrr) * 0.68;
  if (bioVis > 0.01) {
    vec3 bioFoamCol = mix(vec3(0.04, 0.42, 1.0), mix(uBioColor, vec3(0.28, 0.96, 1.0), 0.45), 0.72);
    foamLit += bioFoamCol * bioVis * (0.55 + 0.85 * bioDensity) * 2.85;
  }
  color = mix(color, clamp(foamLit, vec3(0.02), vec3(5.8)), foamMask);

  // Wind-blown spindrift spray mist shearing downwind off high-wind breaking crests!
  float windSpindrift = smoothstep(6.0, 18.0, uWindSpeedMps) * smoothstep(0.28, 0.95, vBreakCrest) * (0.35 + 0.65 * laceVeins);
  if (windSpindrift > 0.01) {
    vec3 sprayCol = downwellingSky * 0.75 + directSunIrr * (0.35 + 0.65 * backLight) + uBioColor * bioVis * 0.5;
    color = mix(color, sprayCol, clamp(windSpindrift * 0.36, 0.0, 0.45));
  }

  // 10. True 3D Volumetric Marine Vapor Fog between camera and ocean point!
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  if (uFogDensity > 0.005) {
    vec3 skyHoriz = sampleHillaireSky(uSkyViewTex, normalize(vec3(viewDir.x, 0.04, viewDir.z))) + vec3(0.006, 0.012, 0.025) * uNightFactor;
    vec3 sunFogCol = sunTrans * 3.4 * sunVis;
    vec3 moonFogCol = vec3(0.62, 0.76, 1.0) * (0.04 + 0.65 * uMoonIllum) * moonVis * uNightFactor;
    vec4 fog = traceMarineVaporFog(cameraPosition, viewDir, vCamDist, sunDir, moonDir, sunFogCol, moonFogCol, skyHoriz, bioFogContribution, uTime);
    color = color * fog.a + fog.rgb;
  }

  // Aerial perspective seamless horizon blend matched 1:1 to Hillaire sky + clouds (zero horizon seam!)
  vec3 horizDir = normalize(vec3(viewDir.x, 0.003, viewDir.z));
  vec3 horizonSky = sampleHillaireSky(uSkyViewTex, horizDir) + vec3(0.0035, 0.008, 0.020) * uNightFactor;
  float distFade = smoothstep(260.0, 1780.0, vCamDist);
  color = mix(color, horizonSky, distFade);

  // Optional Physical Inspection Overlays
  if (uInspectMode == 1) {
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

export function buildRadialOceanGeometry(rings = 140, sectors = 176): THREE.BufferGeometry {
  const rMin = 0.35;
  const rMax = 2350;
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

export function buildAllSkyStarGeometry(): THREE.BufferGeometry {
  const catalog = getAllSkyStarCatalog();
  const count = catalog.length;
  const positions = new Float32Array(count * 3);
  const mags = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const s = catalog[i]!;
    positions[i * 3] = s.x;
    positions[i * 3 + 1] = s.y;
    positions[i * 3 + 2] = s.z;
    mags[i] = s.magnitude;
    colors[i * 3] = s.r;
    colors[i * 3 + 1] = s.g;
    colors[i * 3 + 2] = s.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aMag", new THREE.BufferAttribute(mags, 1));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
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

      const eqToLocalMat = new THREE.Matrix3();
      const localToEqMat = new THREE.Matrix3();

      const sharedFogUniforms = {
        uFogNoise3DTex: { value: cloudEngine.shape3DTex },
        uFogDensity: { value: 0.04 },
        uFogHeightM: { value: 16.0 },
        uFogWindVel: { value: new THREE.Vector2(1.0, 0.3) },
      };

      const skyUniforms = {
        ...sharedFogUniforms,
        uSkyViewTex: { value: atmosEngine.skyViewRT.texture },
        uTransmittanceTex: { value: atmosEngine.transmittanceRT.texture },
        uCloudViewTex: { value: cloudEngine.cloudViewRT.texture },
        uViewportSize: { value: new THREE.Vector2(pixelW, pixelH) },
        uLocalToEq: { value: localToEqMat },
        uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
        uMoonIllum: { value: 0.2 },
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
      skyMesh.renderOrder = 0;
      scene.add(skyMesh);

      // Real All-Earth J2000 3D Star Sphere (additive over sky dome, occluded by clouds & fog!)
      const starGeo = buildAllSkyStarGeometry();
      const starUniforms = {
        uEqToLocal: { value: eqToLocalMat },
        uPixelRatio: { value: initialDpr },
        uCloudViewTex: { value: cloudEngine.cloudViewRT.texture },
        uViewportSize: { value: skyUniforms.uViewportSize.value },
        uNightFactor: { value: 0 },
        uMoonIllum: { value: 0.2 },
        uFogDensity: { value: 0.04 },
        uTime: { value: 0 },
      };
      const starMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: STAR_SPHERE_VERT,
        fragmentShader: STAR_SPHERE_FRAG,
        uniforms: starUniforms,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendEquationAlpha: THREE.AddEquation,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        depthWrite: false,
        depthTest: false,
      });
      const starPoints = new THREE.Points(starGeo, starMat);
      starPoints.frustumCulled = false;
      starPoints.renderOrder = 1;
      scene.add(starPoints);

      const oceanGeo = buildRadialOceanGeometry(136, 176);
      const oceanUniforms = {
        ...sharedFogUniforms,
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
        uWindSpeedMps: { value: 7.4 },
        uPdeOriginXZ: { value: new THREE.Vector2(0, 0) },
        uPdeSpanM: { value: 84 },
        uBathymetryOriginXZ: { value: new THREE.Vector2(0, -32) },
        uBathymetrySpanM: { value: bathResult.spanMeters },
        uDeepShelfM: { value: 26 },
        uCrestBreaking: { value: 0.88 },
        uFftActive: { value: fftEngine.supported ? 1 : 0 },
        uInspectMode: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
        uMoonDir: { value: new THREE.Vector3(0, 0.4, -0.9) },
        uMoonIllum: { value: 0.2 },
        uNightFactor: { value: 0 },
        uBiolumMoonContrast: { value: 1.2 },
        uCloudBaseKm: { value: 0.8 },
        uWeatherScale: { value: 0.036 },
        uCloudCoverage: { value: 0.58 },
        uCloudShadows: { value: 0.8 },
        uCloudWindOffset: { value: new THREE.Vector2(0, 0) },
        uSandColor: { value: new THREE.Vector3() },
        uWaterClarity: { value: 1.08 },
        uChlorophyll: { value: 0.24 },
        uCausticIntensity: { value: 1.15 },
        uChromaticCaustics: { value: 0.75 },
        uSssIntensity: { value: 1.25 },
        uBioluminescence: { value: 1.48 },
        uBioShearThreshold: { value: 0.14 },
        uBioColor: { value: new THREE.Vector3() },
        uBioAmbientPlankton: { value: 0.82 },
        uFoamIntensity: { value: 0.68 },
        uSelfReflection: { value: 0.76 },
        uSelfShadow: { value: 0.62 },
        uMicroDetail: { value: 0.95 },
        uTurbulence: { value: 0.94 },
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
      oceanMesh.renderOrder = 2;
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
        starUniforms.uPixelRatio.value = dpr;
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

        const pRad = (pitchDeg * Math.PI) / 180;
        const yRad = (yawDeg * Math.PI) / 180;
        // Buoyant sea-state height clearance so camera rides safely above tall gale swells (never clips underwater!)
        const waveSafeFloor = 1.45 + Math.max(0, (p.windSpeedMps - 8.5) * 0.24) * Math.max(0.5, p.turbulence);
        const eyeY = Math.max(waveSafeFloor, Math.sin(pRad) * distM);
        const hR = Math.cos(pRad) * distM;
        camera.position.set(Math.sin(yRad) * hR, eyeY, Math.cos(yRad) * hR);
        // Natural human-scale horizon framing: low boat-deck vantage looks across rolling swells!
        const lookAhead = Math.max(18, distM * 1.55);
        camera.lookAt(
          -Math.sin(yRad) * Math.cos(pRad) * lookAhead,
          Math.max(-0.2, eyeY * 0.18 - 0.35),
          -Math.cos(yRad) * Math.cos(pRad) * lookAhead,
        );
        camera.updateMatrixWorld();

        syncBathymetryIfNeeded(p);

        const atmosDirty = atmosEngine.update(p);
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

        const fftParams = toFftEngineParams(p);
        if (fftEngine.supported) {
          fftEngine.update(t, dtSec, fftParams);
        }
        if (dtSec !== 0 && p.pdeStrength > 0.01) {
          pdeEngine.step(t, dtSec, p.kelvinWake, p.rainAmount);
        }

        const solar = evaluateSolarState(p);
        const cloudProf = CLOUD_FORMATION_PROFILES[p.cloudFormation];
        const [cwx, cwz] = cloudEngine.getWindOffset(t, p);
        const wRad = (p.windAngleDeg * Math.PI) / 180;
        const wxDir = Math.cos(wRad);
        const wzDir = Math.sin(wRad);

        // Update exact J2000 Equatorial <-> Local Horizontal 3x3 rotation matrices
        eqToLocalMat.fromArray(solar.eqToLocalMat3);
        localToEqMat.copy(eqToLocalMat).transpose();

        // Update shared 3D volumetric marine vapor fog uniforms
        sharedFogUniforms.uFogDensity.value = p.fogDensity;
        sharedFogUniforms.uFogHeightM.value = p.fogHeightM;
        sharedFogUniforms.uFogWindVel.value.set(
          wxDir * (0.6 + p.windSpeedMps * 0.25),
          wzDir * (0.6 + p.windSpeedMps * 0.25),
        );

        skyUniforms.uCloudViewTex.value = cloudEngine.cloudViewRT.texture;
        skyUniforms.uSunDir.value.set(solar.sunDir[0], solar.sunDir[1], solar.sunDir[2]);
        skyUniforms.uMoonDir.value.set(solar.moonDir[0], solar.moonDir[1], solar.moonDir[2]);
        skyUniforms.uMoonIllum.value = solar.moonIllumination;
        skyUniforms.uNightFactor.value = solar.nightFactor;
        skyUniforms.uTime.value = t;

        starUniforms.uCloudViewTex.value = cloudEngine.cloudViewRT.texture;
        starUniforms.uNightFactor.value = solar.nightFactor;
        starUniforms.uMoonIllum.value = solar.moonIllumination;
        starUniforms.uFogDensity.value = p.fogDensity;
        starUniforms.uTime.value = t;

        oceanMat.wireframe = wireframeRef.current;
        oceanUniforms.uSunDir.value.copy(skyUniforms.uSunDir.value);
        oceanUniforms.uMoonDir.value.copy(skyUniforms.uMoonDir.value);
        oceanUniforms.uMoonIllum.value = solar.moonIllumination;
        oceanUniforms.uNightFactor.value = solar.nightFactor;
        oceanUniforms.uBiolumMoonContrast.value = solar.biolumMoonContrast;
        oceanUniforms.uCloudBaseKm.value = Math.max(0.55, cloudProf.baseKm - p.rainAmount * 0.25);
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
        oceanUniforms.uCrestBreaking.value = p.crestBreaking;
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
        oceanUniforms.uWindDir.value.set(wxDir, wzDir);
        oceanUniforms.uWindSpeedMps.value = p.windSpeedMps;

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

        renderer.setRenderTarget(postPipeline.sceneRT);
        renderer.clear();
        renderer.render(scene, camera);
        postPipeline.render(p, t, yawDeg);
      };

      renderFrame(0.016);

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(now - lastNow, 50);
        lastNow = now;
        const p = paramsRef.current;

        let simDt = 0;
        if (playingRef.current) {
          // Calibrated heavy ocean inertia (0.58x) so swells and ripples roll at true physical scale!
          simDt = (dtMs * 0.001) * p.timeScale * 0.58;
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
        starGeo.dispose();
        starMat.dispose();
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
          {clickToRipple ? (
            <>
              Click/drag water for GPU 2D PDE wakes &amp; bioluminescent trails ·{" "}
              <Kbd keys="shift" />+drag to orbit
            </>
          ) : (
            <>
              Drag to orbit · Scroll to zoom · <Kbd>Space</Kbd> pause ·{" "}
              <Kbd>←</Kbd>/<Kbd>→</Kbd> step · <Kbd>R</Kbd> drop splash
            </>
          )}
        </span>
      </div>
    );
  },
);
