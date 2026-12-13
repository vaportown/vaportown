// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { waterReflectance } from "../../lib/ocean-optics";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  PACIFIC_WAVE_HEIGHT_GLSL,
  RAIN_RINGS_GLSL,
  WATER_NOISE_AND_TONEMAP_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/seascape";

const LAB_VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const LAB_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uPassMode;
uniform float uSunElev;
uniform float uWind;
uniform float uCloudCover;
uniform float uRain;
uniform float uStorm;
uniform float uBio;

${WATER_NOISE_AND_TONEMAP_GLSL}
${PACIFIC_WAVE_HEIGHT_GLSL}
${RAIN_RINGS_GLSL}
${WATER_OPTICS_GLSL}

vec3 sampleLabSky(vec3 dir, vec3 sunDir, vec3 moonDir, float includeDisks) {
  float upT = clamp(dir.y, 0.0, 1.0);
  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = clamp(0.5 + 0.5 * dot(horizDir, sunHoriz), 0.0, 1.0);
  float sunCos = max(dot(dir, sunDir), 0.0);
  float moonCos = max(dot(dir, moonDir), 0.0);

  float sunEl = sunDir.y;
  float daylight = smoothstep(0.08, 0.34, sunEl);
  float nightAmt = smoothstep(0.01, -0.14, sunEl);
  float blueHourAmt = smoothstep(-0.14, -0.025, sunEl) * (1.0 - smoothstep(-0.02, 0.045, sunEl));

  vec3 dayCol = mix(
    mix(vec3(0.44, 0.68, 0.88), vec3(0.68, 0.84, 0.96), pow(sunAzimuth, 1.25)),
    vec3(0.06, 0.22, 0.56),
    smoothstep(0.015, 0.70, upT)
  );

  vec3 goldZenith  = mix(vec3(0.09, 0.14, 0.28), vec3(0.06, 0.13, 0.30), 0.45 + 0.55 * sunAzimuth);
  vec3 goldMid     = mix(vec3(0.22, 0.24, 0.40), vec3(0.62, 0.34, 0.38), 0.55 * sunAzimuth + 0.25);
  vec3 goldHorizon = mix(vec3(0.38, 0.30, 0.42), vec3(1.38, 0.62, 0.26), pow(sunAzimuth, 1.25));
  vec3 goldCol = mix(goldHorizon, goldMid, smoothstep(0.015, 0.28, upT));
  goldCol = mix(goldCol, goldZenith, smoothstep(0.24, 0.85, upT));

  vec3 bhZenith  = vec3(0.022, 0.085, 0.30);
  vec3 bhMid     = mix(vec3(0.065, 0.165, 0.43), vec3(0.18, 0.23, 0.48), pow(sunAzimuth, 1.45));
  vec3 bhHorizon = mix(vec3(0.16, 0.26, 0.50), vec3(0.88, 0.48, 0.36), pow(sunAzimuth, 1.55));
  vec3 bhCol = mix(bhHorizon, bhMid, smoothstep(0.012, 0.22, upT));
  bhCol = mix(bhCol, bhZenith, smoothstep(0.20, 0.72, upT));

  vec3 nightCol = mix(vec3(0.016, 0.028, 0.058), vec3(0.005, 0.010, 0.024), smoothstep(0.0, 0.58, upT));

  vec3 col = mix(nightCol, bhCol, smoothstep(-0.18, -0.025, sunEl));
  col = mix(col, goldCol, smoothstep(-0.02, 0.065, sunEl));
  col = mix(col, dayCol, smoothstep(0.12, 0.38, sunEl));
  col = mix(col, bhCol, blueHourAmt * 0.65);

  vec3 stormSky = mix(vec3(0.11, 0.14, 0.19), vec3(0.035, 0.05, 0.075), smoothstep(0.0, 0.65, upT));
  col = mix(col, stormSky, uStorm * 0.90);

  float sunVis = smoothstep(-0.04, 0.03, sunEl) * (1.0 - uStorm * 0.95);
  if (sunVis > 0.005) {
    vec3 haloTint = mix(vec3(1.42, 0.66, 0.26), vec3(1.15, 1.12, 1.05), daylight);
    col += haloTint * pow(sunCos, 8.0) * 0.40 * sunVis;
    col += mix(vec3(1.80, 1.15, 0.64), vec3(1.85, 1.80, 1.65), daylight) * pow(sunCos, 85.0) * 0.76 * sunVis;
    if (includeDisks > 0.5) {
      col += vec3(2.4, 2.1, 1.6) * smoothstep(0.9983, 0.9994, sunCos) * sunVis;
    }
  }

  float moonVis = smoothstep(0.22, 0.78, nightAmt) * (1.0 - uStorm * 0.85);
  if (moonVis > 0.01) {
    col += vec3(0.14, 0.21, 0.34) * pow(moonCos, 12.0) * 0.52 * moonVis;
    col += vec3(0.55, 0.70, 0.92) * pow(moonCos, 200.0) * 0.68 * moonVis;
    if (includeDisks > 0.5) {
      col += vec3(1.65, 1.80, 2.02) * smoothstep(0.9993, 0.9997, moonCos) * moonVis;
      vec2 sph = vec2(atan(dir.x, -dir.z), asin(clamp(dir.y, -1.0, 1.0))) * 48.0;
      vec2 sCell = floor(sph);
      vec2 sLoc = fract(sph);
      float sRand = hash21(sCell);
      vec2 sOff = vec2(hash21(sCell + 19.3), hash21(sCell + 47.1)) * 0.7 + 0.15;
      float star = step(0.93, sRand) * smoothstep(0.13, 0.02, length(sLoc - sOff)) * smoothstep(0.05, 0.24, dir.y);
      float twink = 0.68 + 0.32 * sin(uTime * 2.2 + sRand * 62.0);
      col += vec3(0.84, 0.92, 1.0) * star * twink * moonVis * (1.0 - uCloudCover * 0.65) * 1.1;
    }
  }

  if (dir.y > 0.012) {
    vec2 vel = vec2(uTime * 0.022, -uTime * 0.009);
    vec3 dayBase = vec3(0.42, 0.56, 0.76);
    vec3 dayTop = vec3(1.48, 1.46, 1.42);
    vec3 goldBase = vec3(0.20, 0.17, 0.28);
    vec3 goldTop = vec3(1.52, 0.76, 0.38);
    vec3 bhBase = vec3(0.055, 0.11, 0.27);
    vec3 bhTop = mix(vec3(0.46, 0.60, 0.90), vec3(1.04, 0.62, 0.50), pow(sunAzimuth, 1.25) * 0.68);
    vec3 nightBase = vec3(0.018, 0.030, 0.062);
    vec3 nightTop = vec3(0.18, 0.26, 0.42);

    vec3 cBase = mix(goldBase, dayBase, daylight);
    vec3 cTop = mix(goldTop, dayTop, daylight);
    cBase = mix(cBase, nightBase, nightAmt);
    cTop = mix(cTop, nightTop, nightAmt);
    cBase = mix(cBase, bhBase, blueHourAmt * 0.85);
    cTop = mix(cTop, bhTop, blueHourAmt * 0.85);
    cBase = mix(cBase, vec3(0.035, 0.048, 0.068), uStorm * 0.90);
    cTop = mix(cTop, vec3(0.16, 0.20, 0.25), uStorm * 0.86);

    float thresh = mix(0.56, 0.26, uCloudCover);
    vec3 cloudAccum = vec3(0.0);
    float trans = 1.0;
    float elevFade = smoothstep(0.015, 0.15, dir.y);
    int steps = includeDisks > 0.5 ? 4 : 1;
    for (int i = 0; i < 4; i++) {
      if (i >= steps) break;
      float h = (float(i) + 0.5) / float(steps);
      float slabY = mix(1.05, 1.80, h);
      vec2 p = dir.xz * (slabY / (dir.y + 0.15)) * 0.56 + vel * (1.0 + h * 0.45);
      float baseShape = fbm2(p);
      float billow = fbm2(p * 2.1 + vec2(baseShape * 0.72, -h * 0.5));
      float dome = smoothstep(0.0, 0.24, h) * (1.0 - smoothstep(0.54, 1.0, h * 0.96));
      float rawD = (baseShape * 0.66 + billow * 0.34) * (0.78 + 0.38 * dome);
      float localD = smoothstep(thresh + h * 0.08, thresh + h * 0.08 + 0.20, rawD) * dome;
      if (localD > 0.005) {
        float sunOccl = fbm2(p + sunDir.xz * 0.12);
        float lit = clamp((rawD - sunOccl) * 2.5 + h * 0.75 + 0.25, 0.0, 1.0);
        vec3 sCol = mix(cBase, cTop, lit);
        float alpha = localD * 0.46 * elevFade;
        cloudAccum += trans * sCol * alpha;
        trans *= (1.0 - alpha);
      }
    }
    float aerial = smoothstep(0.015, 0.20, dir.y);
    col = col * mix(1.0, trans, aerial) + cloudAccum * aerial;
  }

  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  uv.x *= uRes.x / uRes.y;

  vec3 ro = vec3(0.0, 10.8, 0.0);
  vec3 forward = normalize(vec3(0.0, -0.145, -1.0));
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  vec3 rd = normalize(forward * 1.46 + right * uv.x + up * uv.y);

  vec3 sunDir = normalize(vec3(0.14, uSunElev, -0.98));
  vec3 moonDir = normalize(vec3(-0.16, 0.22, -0.96));
  float daylight = smoothstep(0.08, 0.34, sunDir.y);
  float nightAmt = smoothstep(0.01, -0.14, sunDir.y);

  float rainStreak = 0.0;
  if (uRain > 0.02 && uPassMode > 3.2) {
    vec2 rUv = vec2(vUv.x * 74.0 + vUv.y * 12.0, vUv.y * 9.0 + uTime * 7.2);
    vec2 rCell = floor(rUv);
    vec2 rLoc = fract(rUv);
    float rSeed = hash21(rCell);
    float drop = smoothstep(0.90, 0.99, rSeed) *
                 (1.0 - smoothstep(0.0, 0.13, abs(rLoc.x - 0.5))) *
                 smoothstep(0.0, 0.35, rLoc.y) * smoothstep(1.0, 0.55, rLoc.y);
    rainStreak = drop * uRain * 0.24;
  }

  if (rd.y >= -0.002) {
    vec3 skyCol = sampleLabSky(rd, sunDir, moonDir, 1.0);
    float diagSkyDim = mix(0.28, 1.0, smoothstep(2.15, 3.15, uPassMode));
    fragColor = vec4(acesFilm(skyCol * diagSkyDim + vec3(0.65, 0.74, 0.85) * rainStreak), 1.0);
    return;
  }

  float tPlane = -ro.y / rd.y;
  float dist = clamp(tPlane, 2.0, 1200.0);
  vec3 p0 = ro + rd * dist;

  vec2 wDir = normalize(vec2(0.32, 0.94));
  float swellScale = 1.06 + uStorm * 0.30;
  float turb = uWind;

  float detailAtten = 1.0 - smoothstep(65.0, 760.0, dist);
  float h0 = oceanWaveHeight(p0.xz, uTime, detailAtten, wDir, swellScale, turb);

  float tRef = (h0 - ro.y) / rd.y;
  dist = clamp(mix(tPlane, tRef, 0.65), 2.0, 1200.0);
  vec3 worldPos = ro + rd * dist;
  detailAtten = 1.0 - smoothstep(65.0, 760.0, dist);

  float eps = mix(0.28, 2.6, smoothstep(48.0, 640.0, dist));
  float hC = oceanWaveHeight(worldPos.xz, uTime, detailAtten, wDir, swellScale, turb);
  float hX = oceanWaveHeight(worldPos.xz + vec2(eps, 0.0), uTime, detailAtten, wDir, swellScale, turb);
  float hZ = oceanWaveHeight(worldPos.xz + vec2(0.0, eps), uTime, detailAtten, wDir, swellScale, turb);
  vec3 N = normalize(vec3(hC - hX, eps * 0.82, hC - hZ));

  float rainCrest = 0.0;
  if (uRain > 0.02) {
    float ringFade = (1.0 - smoothstep(0.6, 2.8, length(fwidth(worldPos.xz)))) * uRain;
    if (ringFade > 0.01) {
      vec3 r1 = rainRings(worldPos.xz * 0.48, uTime);
      vec3 r2 = rainRings(worldPos.xz * 0.76 + vec2(4.2, -3.1), uTime * 1.15);
      vec2 rSlope = (r1.xy + r2.xy * 0.7) * 0.34 * ringFade;
      N = normalize(N + vec3(rSlope.x, 0.0, rSlope.y));
      rainCrest = (r1.z + r2.z * 0.6) * ringFade;
    }
  }

  vec3 V = normalize(ro - worldPos);
  float NdotV = max(dot(N, V), 0.001);
  float horizonFade = smoothstep(140.0, 920.0, dist);

  // Pass 0: Wireframe Grid
  vec2 gridUv = worldPos.xz * 0.14;
  vec2 gLines = abs(fract(gridUv - 0.5) - 0.5) / max(fwidth(gridUv), vec2(0.002));
  float wire = 1.0 - min(min(gLines.x, gLines.y), 1.0);
  vec3 pass0 = mix(vec3(0.055, 0.068, 0.082), vec3(0.22, 0.74, 0.92), wire * (1.0 - horizonFade * 0.85));

  // Pass 1: Wave Height Heatmap
  float hNorm = clamp((hC - 0.1) / 1.9, 0.0, 1.0);
  vec3 pass1 = mix(vec3(0.03, 0.07, 0.14), vec3(0.11, 0.46, 0.62), smoothstep(0.0, 0.58, hNorm));
  pass1 = mix(pass1, vec3(0.95, 0.72, 0.34), smoothstep(0.56, 0.92, hNorm));
  pass1 = mix(pass1, vec3(0.98, 0.95, 0.88), smoothstep(0.88, 1.0, hNorm));
  float iso = abs(fract(hC * 3.5) - 0.5) / max(fwidth(hC * 3.5), 0.015);
  pass1 += vec3(0.15, 0.25, 0.30) * (1.0 - smoothstep(0.0, 1.2, iso)) * (1.0 - horizonFade);

  // Pass 2: Finite-Difference Normals AOV
  vec3 nVis = normalize(vec3(N.x * 1.65, N.y, N.z * 1.65));
  vec3 pass2 = vec3(nVis.x, nVis.z, nVis.y) * 0.5 + 0.5;
  pass2 = mix(pass2, vec3(0.24, 0.27, 0.42), horizonFade * 0.78);

  // Pass 3: Rough-Sea Fresnel + Sky Reflection
  float sigma = 0.052 + turb * 0.048 + horizonFade * 0.045;
  float fres = roughSeaFresnel(NdotV, sigma);
  vec3 R = reflect(-V, N);
  R.y = max(R.y, 0.012);
  vec3 reflCol = sampleLabSky(R, sunDir, moonDir, 0.0);

  vec3 deepBody = mix(vec3(0.012, 0.056, 0.094), vec3(0.008, 0.075, 0.155), daylight);
  deepBody = mix(deepBody, vec3(0.004, 0.014, 0.036), nightAmt);
  deepBody = mix(deepBody, vec3(0.014, 0.032, 0.046), uStorm * 0.78);
  vec3 horizCol = sampleLabSky(normalize(vec3(rd.x, 0.018, rd.z)), sunDir, moonDir, 0.0);
  vec3 pass3 = acesFilm(mix(mix(deepBody, reflCol * 0.94, fres), horizCol * 0.9, horizonFade * 0.88));

  // Pass 4: Full Beauty (SSS + Cox-Munk Glitter + Bioluminescence + ACES)
  float sunVis = smoothstep(-0.04, 0.04, sunDir.y) * (1.0 - uStorm * 0.72);
  float sssMask = pow(clamp(dot(V, -sunDir + N * 0.46), 0.0, 1.0), 3.0) *
                  smoothstep(0.50, 1.48, hC) * (1.0 - horizonFade * 0.75) * sunVis;
  vec3 sssGlow = mix(vec3(0.04, 0.46, 0.44), vec3(0.03, 0.48, 0.52), daylight) * sssMask * 1.25;

  float sigma2 = sigma * sigma * (1.0 + horizonFade * 2.2);
  vec3 glitterCol = vec3(0.0);
  if (sunVis > 0.01) {
    vec2 gSun = coxMunkGlitterLobe(N, normalize(V + sunDir), sigma2);
    glitterCol += mix(vec3(1.75, 0.94, 0.42), vec3(1.55, 1.52, 1.42), daylight) * (gSun.x * 0.12 + gSun.y * 0.22) * sunVis * (1.0 - horizonFade * 0.42);
  }
  float moonVis = smoothstep(0.22, 0.78, nightAmt) * (1.0 - uStorm * 0.78);
  if (moonVis > 0.01) {
    vec2 gMoon = coxMunkGlitterLobe(N, normalize(V + moonDir), sigma2 * 1.15);
    glitterCol += vec3(0.75, 0.92, 1.28) * (gMoon.x * 0.14 + gMoon.y * 0.24) * moonVis * (1.0 - horizonFade * 0.4);
  }

  float slopeMag = length(N.xz);
  float foamNoise = fbm2(worldPos.xz * 0.55 + vec2(uTime * 0.22, -uTime * 0.28));
  float foam = smoothstep(mix(0.50, 0.42, uStorm), mix(0.76, 0.68, uStorm), slopeMag * 1.15 + (hC - 1.05) * 0.34 + foamNoise * 0.36) *
               smoothstep(0.32, 0.74, foamNoise) * detailAtten * mix(0.42, 0.72, uStorm);
  vec3 foamCol = mix(mix(vec3(0.92, 0.86, 0.78), vec3(0.88, 0.94, 0.98), daylight), vec3(0.26, 0.32, 0.44), nightAmt);

  float bioWave = smoothstep(0.32, 0.68, slopeMag * 1.65 + (hC - 0.85) * 0.55) *
                  smoothstep(0.38, 0.78, fbm2(worldPos.xz * 0.32 + vec2(-uTime * 0.22, uTime * 0.16)));
  vec3 bioGlow = vec3(0.06, 0.78, 1.25) * bioWave * uBio * detailAtten * 1.45;
  vec3 rainSpec = vec3(0.52, 0.62, 0.72) * rainCrest * 0.55;

  vec3 beauty = mix(deepBody + sssGlow, reflCol, fres) + glitterCol + bioGlow + rainSpec;
  beauty = mix(beauty, foamCol, foam);
  beauty += vec3(0.65, 0.74, 0.85) * rainStreak;
  beauty = mix(beauty, horizCol * 0.92, smoothstep(180.0, 960.0, dist));
  vec3 pass4 = acesFilm(beauty);

  vec3 col = pass0;
  col = mix(col, pass1, smoothstep(0.0, 1.0, uPassMode));
  col = mix(col, pass2, smoothstep(1.0, 2.0, uPassMode));
  col = mix(col, pass3, smoothstep(2.0, 3.0, uPassMode));
  col = mix(col, pass4, smoothstep(3.0, 4.0, uPassMode));

  fragColor = vec4(col, 1.0);
}
`;

interface OceanCanvasProps {
  readonly passMode: number;
  readonly sunElevation: number;
  readonly windStrength: number;
  readonly cloudCover: number;
  readonly rain: number;
  readonly storm: number;
  readonly bioluminescence: number;
  readonly paused: boolean;
  readonly label: string;
}

function OceanWebGlCanvas({
  passMode,
  sunElevation,
  windStrength,
  cloudCover,
  rain,
  storm,
  bioluminescence,
  paused,
  label,
}: OceanCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const paramsRef = useRef({
    passMode,
    sunElevation,
    windStrength,
    cloudCover,
    rain,
    storm,
    bioluminescence,
    paused,
  });
  paramsRef.current = {
    passMode,
    sunElevation,
    windStrength,
    cloudCover,
    rain,
    storm,
    bioluminescence,
    paused,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      gl = null;
    }
    if (!gl) {
      setWebglUnsupported(true);
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl!.createShader(type)!;
      gl!.shaderSource(sh, src);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) {
        throw new Error(gl!.getShaderInfoLog(sh) ?? "Shader compile error");
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, LAB_VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, LAB_FRAG_SRC);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uPassMode = gl.getUniformLocation(prog, "uPassMode");
    const uSunElev = gl.getUniformLocation(prog, "uSunElev");
    const uWind = gl.getUniformLocation(prog, "uWind");
    const uCloudCover = gl.getUniformLocation(prog, "uCloudCover");
    const uRain = gl.getUniformLocation(prog, "uRain");
    const uStorm = gl.getUniformLocation(prog, "uStorm");
    const uBio = gl.getUniformLocation(prog, "uBio");

    let rafId = 0;
    let simTime = 1.6;
    let lastTs = performance.now();

    const draw = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      const p = paramsRef.current;
      if (!p.paused) {
        simTime += dt;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(180, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      gl!.viewport(0, 0, w, h);
      gl!.useProgram(prog);
      gl!.uniform2f(uRes, w, h);
      gl!.uniform1f(uTime, simTime);
      gl!.uniform1f(uPassMode, p.passMode);
      gl!.uniform1f(uSunElev, p.sunElevation);
      gl!.uniform1f(uWind, p.windStrength);
      gl!.uniform1f(uCloudCover, p.cloudCover);
      gl!.uniform1f(uRain, p.rain);
      gl!.uniform1f(uStorm, p.storm);
      gl!.uniform1f(uBio, p.bioluminescence);
      gl!.drawArrays(gl!.TRIANGLES, 0, 6);

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      gl?.deleteBuffer(buf);
      gl?.deleteVertexArray(vao);
      gl?.deleteProgram(prog);
    };
  }, []);

  if (webglUnsupported) {
    return (
      <div
        role="img"
        aria-label={label}
        style={{
          height: 280,
          borderRadius: 10,
          border: "1px solid var(--rule)",
          background: "#121824",
          color: "#f2f2f0",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
          fontFamily: "var(--font-mono)",
          fontSize: 13,
          textAlign: "center",
        }}
      >
        This view needs WebGL 2. The wave and reflection plots below work without it.
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label={label}
      style={{
        width: "100%",
        height: 310,
        display: "block",
        borderRadius: 10,
        border: "1px solid var(--rule)",
        background: "#0d1320",
      }}
    />
  );
}

interface WeatherPreset {
  readonly id: string;
  readonly label: string;
  readonly sunElevation: number;
  readonly windStrength: number;
  readonly cloudCover: number;
  readonly rain: number;
  readonly storm: number;
  readonly bioluminescence: number;
}

const DIURNAL_PRESETS: readonly WeatherPreset[] = [
  {
    id: "blue-hour",
    label: "Blue hour",
    sunElevation: -0.025,
    windStrength: 0.85,
    cloudCover: 0.54,
    rain: 0.0,
    storm: 0.0,
    bioluminescence: 0.08,
  },
  {
    id: "golden-hour",
    label: "Golden hour",
    sunElevation: 0.068,
    windStrength: 0.94,
    cloudCover: 0.42,
    rain: 0.0,
    storm: 0.0,
    bioluminescence: 0.0,
  },
  {
    id: "midday",
    label: "Midday winds",
    sunElevation: 0.36,
    windStrength: 1.05,
    cloudCover: 0.46,
    rain: 0.0,
    storm: 0.0,
    bioluminescence: 0.0,
  },
  {
    id: "storm",
    label: "Rain squall",
    sunElevation: 0.14,
    windStrength: 1.55,
    cloudCover: 0.90,
    rain: 0.95,
    storm: 0.92,
    bioluminescence: 0.0,
  },
  {
    id: "biolum",
    label: "Moonlit glow",
    sunElevation: -0.18,
    windStrength: 0.90,
    cloudCover: 0.24,
    rain: 0.0,
    storm: 0.0,
    bioluminescence: 0.95,
  },
];

const CARD_STYLE: React.CSSProperties = {
  margin: "24px 0",
  padding: "18px 20px",
  borderRadius: 12,
  border: "1px solid var(--rule)",
  background: "var(--surface-sub)",
};

const HEADER_ROW_STYLE: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  marginBottom: 14,
};

const PILL_BTN_BASE: React.CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: 12,
  padding: "6px 11px",
  borderRadius: 6,
  border: "1px solid var(--rule)",
  cursor: "pointer",
  transition: "background 120ms ease, color 120ms ease, border-color 120ms ease",
};

function pillStyle(active: boolean): React.CSSProperties {
  return {
    ...PILL_BTN_BASE,
    background: active ? "var(--accent)" : "var(--surface-sub)",
    color: active ? "var(--accent-ink)" : "inherit",
    borderColor: active ? "var(--accent)" : "var(--rule)",
    fontWeight: active ? 700 : 500,
  };
}

/**
 * Lab 1: Live Diurnal & Weather Seascape Explorer (WebGL 2 powered by @vaportown/seascape GLSL)
 */
export function DiurnalOceanLab() {
  const [presetId, setPresetId] = useState<string>("blue-hour");
  const [sunElevation, setSunElevation] = useState<number>(-0.025);
  const [windStrength, setWindStrength] = useState<number>(0.85);
  const [cloudCover, setCloudCover] = useState<number>(0.54);
  const [rain, setRain] = useState<number>(0.0);
  const [storm, setStorm] = useState<number>(0.0);
  const [bioluminescence, setBioluminescence] = useState<number>(0.08);
  const [paused, setPaused] = useState<boolean>(false);

  const applyPreset = (preset: WeatherPreset) => {
    setPresetId(preset.id);
    setSunElevation(preset.sunElevation);
    setWindStrength(preset.windStrength);
    setCloudCover(preset.cloudCover);
    setRain(preset.rain);
    setStorm(preset.storm);
    setBioluminescence(preset.bioluminescence);
  };

  return (
    <figure style={CARD_STYLE}>
      <div style={HEADER_ROW_STYLE}>
        <div>
          <strong style={{ fontSize: 14, display: "block" }}>
            Change the weather
          </strong>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>
            Pause the waves. Change the light or wind to compare the same moment.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          style={pillStyle(paused)}
        >
          {paused ? "Resume waves" : "Pause"}
        </button>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        {DIURNAL_PRESETS.map((preset) => {
          const active = presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              style={pillStyle(active)}
              aria-pressed={active}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <OceanWebGlCanvas
        passMode={4}
        sunElevation={sunElevation}
        windStrength={windStrength}
        cloudCover={cloudCover}
        rain={rain}
        storm={storm}
        bioluminescence={bioluminescence}
        paused={paused}
        label="WebGL 2 ocean with adjustable sun, wind, clouds, and rain"
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(180px, 100%), 1fr))",
          gap: 14,
          marginTop: 14,
          fontFamily: "var(--font-mono)",
          fontSize: 12,
          accentColor: "var(--accent)",
        }}
      >
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Sun height setting {sunElevation.toFixed(3)}</span>
          <input
            type="range"
            min={-0.22}
            max={0.44}
            step={0.001}
            value={sunElevation}
            onChange={(e) => {
              setPresetId("custom");
              setSunElevation(Number(e.target.value));
            }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Wind and chop {windStrength.toFixed(2)}</span>
          <input
            type="range"
            min={0.5}
            max={1.7}
            step={0.01}
            value={windStrength}
            onChange={(e) => {
              setPresetId("custom");
              setWindStrength(Number(e.target.value));
            }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Cloud cover {Math.round(cloudCover * 100)}%</span>
          <input
            type="range"
            min={0.05}
            max={0.95}
            step={0.01}
            value={cloudCover}
            onChange={(e) => {
              setPresetId("custom");
              setCloudCover(Number(e.target.value));
            }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span>Rain and storm {Math.round(rain * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={rain}
            onChange={(e) => {
              const v = Number(e.target.value);
              setPresetId("custom");
              setRain(v);
              setStorm(v * 0.85);
            }}
          />
        </label>
      </div>
    </figure>
  );
}

const PASS_DESCRIPTIONS: readonly {
  readonly mode: number;
  readonly label: string;
  readonly summary: string;
}[] = [
  {
    mode: 0,
    label: "0 · Grid",
    summary:
      "Below the horizon, the shader draws a grid on the estimated water surface. Watch how the lines converge in the distance.",
  },
  {
    mode: 1,
    label: "1 · Height",
    summary:
      "Gold and white mark higher water. Thin contours join points at the same height.",
  },
  {
    mode: 2,
    label: "2 · Normals",
    summary:
      "Color encodes which way the water faces. Look for a change of color on either side of a crest.",
  },
  {
    mode: 3,
    label: "3 · Reflection",
    summary:
      "The direction of the surface and the angle of view determine how much sky shows in the water.",
  },
  {
    mode: 4,
    label: "4 · Final color",
    summary:
      "Foam, a glow along backlit crests, and concentrated reflections of the sun give the wave its final color.",
  },
];

/**
 * Lab 2: Interactive Five diagnostic views of one shader
 */
export function OceanPipelineLab() {
  const [passMode, setPassMode] = useState<number>(2);
  const [paused, setPaused] = useState<boolean>(false);

  const activeIndex = Math.min(4, Math.max(0, Math.round(passMode)));
  const activePass = PASS_DESCRIPTIONS[activeIndex] ?? PASS_DESCRIPTIONS[0]!;

  return (
    <figure style={CARD_STYLE}>
      <div style={HEADER_ROW_STYLE}>
        <div>
          <strong style={{ fontSize: 14, display: "block" }}>
            Inspect the same wave five ways
          </strong>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>
            Pause, pick a crest, and switch views. The slider blends the two nearest views.
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          style={pillStyle(paused)}
        >
          {paused ? "Resume" : "Pause"}
        </button>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        {PASS_DESCRIPTIONS.map((item) => {
          const active = activeIndex === item.mode;
          return (
            <button
              key={item.mode}
              type="button"
              onClick={() => setPassMode(item.mode)}
              style={pillStyle(active)}
              aria-pressed={active}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <OceanWebGlCanvas
        passMode={passMode}
        sunElevation={0.072}
        windStrength={0.96}
        cloudCover={0.36}
        rain={0}
        storm={0}
        bioluminescence={0}
        paused={paused}
        label={`Water shader view ${activePass.label}`}
      />

      <div
        style={{
          marginTop: 14,
          display: "flex",
          flexDirection: "column",
          gap: 8,
          fontFamily: "var(--font-mono)",
          fontSize: 12,
          accentColor: "var(--accent)",
        }}
      >
        <label style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <span style={{ minWidth: 0 }}>View {passMode.toFixed(2)}</span>
          <input
            type="range"
            min={0}
            max={4}
            step={0.01}
            value={passMode}
            onChange={(e) => setPassMode(Number(e.target.value))}
            style={{ minWidth: 0, flex: "1 1 140px" }}
          />
        </label>
        <p style={{ margin: 0, color: "var(--muted)", fontFamily: "inherit", fontSize: 13 }}>
          <strong style={{ color: "inherit" }}>{activePass.label}:</strong> {activePass.summary}
        </p>
      </div>
    </figure>
  );
}

/**
 * Lab 3: Multi-Octave Trochoidal Swell & Distance-Gated LOD Visualizer
 */
export function WaveOctavesLab() {
  const [enablePrimary, setEnablePrimary] = useState(true);
  const [enableCross, setEnableCross] = useState(true);
  const [enableWind, setEnableWind] = useState(true);
  const [enableChop, setEnableChop] = useState(true);
  const [distanceM, setDistanceM] = useState(80);

  const smoothstep = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const detailAtten = 1 - smoothstep(65, 760, distanceM);
  const adaptiveEps = 0.28 + (2.6 - 0.28) * smoothstep(48, 640, distanceM);

  const pathData = useMemo(() => {
    const w = 680;
    const h = 190;
    const midY = 122;
    const scaleY = 48;
    const samples = 180;
    const pts: string[] = [];

    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const xWorld = u * 110;
      let y = 0;

      if (enablePrimary) {
        const p1 = xWorld * 0.088;
        y += Math.pow(0.5 + 0.5 * Math.sin(p1 + 0.52 * Math.sin(p1 * 0.72)), 1.65) * 0.96;
      }
      if (enableCross) {
        const p2 = xWorld * 0.145 + 1.1;
        y += Math.pow(0.5 + 0.5 * Math.sin(p2), 1.5) * 0.44;
      }
      if (enableWind) {
        y += (0.5 + 0.5 * Math.sin(xWorld * 0.31 + 0.4)) * 0.24;
      }
      if (enableChop && detailAtten > 0.02) {
        const chop =
          Math.sin(xWorld * 0.74) * 0.11 +
          Math.sin(xWorld * 1.65 + 0.9) * 0.065 +
          Math.sin(xWorld * 3.1 + 2.1) * 0.035;
        y += chop * detailAtten;
      }

      const px = (u * w).toFixed(1);
      const py = (midY - y * scaleY + 26).toFixed(1);
      pts.push(`${i === 0 ? "M" : "L"}${px},${py}`);
    }
    return {
      line: pts.join(" "),
      fill: `${pts.join(" ")} L${w},${h} L0,${h} Z`,
    };
  }, [enablePrimary, enableCross, enableWind, enableChop, detailAtten]);

  return (
    <figure style={CARD_STYLE}>
      <div style={HEADER_ROW_STYLE}>
        <div>
          <strong style={{ fontSize: 14, display: "block" }}>
            Separate the waves
          </strong>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>
            This sketch adds sine waves in one dimension. It uses the shader’s distance controls and simpler waves.
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
        {[
          ["Long swell", enablePrimary, setEnablePrimary],
          ["Cross swell", enableCross, setEnableCross],
          ["Wind waves", enableWind, setEnableWind],
          ["Chop", enableChop, setEnableChop],
        ].map(([label, enabled, setter]) => (
          <button
            key={label as string}
            type="button"
            onClick={() => (setter as (fn: (v: boolean) => boolean) => void)((v) => !v)}
            style={pillStyle(Boolean(enabled))}
            aria-pressed={Boolean(enabled)}
          >
            {enabled ? "● " : "○ "}
            {label as string}
          </button>
        ))}
      </div>

      <svg
        viewBox="0 0 680 190"
        role="img"
        aria-label="Wave profile with the selected components added together"
        style={{
          width: "100%",
          height: "auto",
          display: "block",
          borderRadius: 8,
          border: "1px solid var(--rule)",
          background: "#12161f",
        }}
      >
        <line x1="0" y1="148" x2="680" y2="148" stroke="rgba(242,242,240,0.14)" strokeDasharray="4 4" />
        <path d={pathData.fill} fill="rgba(41, 148, 198, 0.22)" />
        <path d={pathData.line} fill="none" stroke="#53c2e8" strokeWidth="2.4" />
      </svg>
      <figcaption className="vb-fig-cap" aria-live="polite">
        Sample spacing {adaptiveEps.toFixed(2)} m · Chop weight {enableChop && detailAtten > 0.02 ? detailAtten.toFixed(2) : "0.00"}
      </figcaption>
      <label
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          marginTop: 12,
          fontFamily: "var(--font-mono)",
          fontSize: 12,
          accentColor: "var(--accent)",
        }}
      >
        <span style={{ minWidth: 0 }}>Distance {distanceM} m</span>
        <input
          type="range"
          min={15}
          max={820}
          step={5}
          value={distanceM}
          onChange={(e) => setDistanceM(Number(e.target.value))}
          style={{ minWidth: 0, flex: "1 1 140px" }}
        />
      </label>
    </figure>
  );
}

export function FresnelLab() {
  const [sigma, setSigma] = useState(0.11);
  const [angle, setAngle] = useState(2);
  const x = (deg: number) => 12 + (deg / 90) * 576;
  const y = (deg: number, roughness: number) => 190 - waterReflectance(deg, roughness) * 180;
  const curve = (roughness: number) => Array.from({ length: 91 }, (_, degree) =>
    (degree ? "L" : "M") + x(degree).toFixed(2) + "," + y(degree, roughness).toFixed(2)
  ).join(" ");
  const percent = (roughness: number) => (100 * waterReflectance(angle, roughness)).toFixed(2) + "%";

  return (
    <figure style={CARD_STYLE}>
      <strong style={{ fontSize: 14, display: "block" }}>How much sky does the water reflect?</strong>
      <p className="vb-fig-sub">
        The angle runs from 0° along the surface to 90° looking down. Both curves use the same 0 to 100% scale.
      </p>
      <svg viewBox="0 0 600 204" role="img"
        aria-label="Reflection from the shader’s smooth and rough water models by viewing angle"
        style={{ width: "100%", display: "block", borderRadius: 8, background: "var(--vb-tint-neutral)" }}>
        {[10, 100, 190].map(h => <line key={h} x1="12" x2="588" y1={h} y2={h} stroke="var(--rule)" />)}
        <path d={curve(0)} fill="none" stroke="currentColor" strokeDasharray="8 6" strokeWidth="2.5" />
        <path d={curve(sigma)} fill="none" stroke="var(--vb-rust-ink)" strokeWidth="3.5" />
        <line x1={x(angle)} x2={x(angle)} y1="10" y2="190" stroke="currentColor" opacity="0.4" />
        <circle cx={x(angle)} cy={y(angle, 0)} r="6" fill="currentColor" />
        <circle cx={x(angle)} cy={y(angle, sigma)} r="5" fill="var(--vb-rust-ink)" />
      </svg>
      <figcaption className="vb-fig-cap" aria-live="polite" aria-atomic="true">
        At {angle}° · Smooth (dashed) {percent(0)} · Rough (solid) {percent(sigma)}
      </figcaption>
      <div style={{ display: "grid", gap: 10, fontSize: 13, marginTop: 12, accentColor: "var(--accent)" }}>
        <label style={{ display: "grid" }}>
          Angle above the water {angle}°
          <input type="range" min={0} max={90} value={angle} onChange={e => setAngle(Number(e.target.value))} />
        </label>
        <label style={{ display: "grid" }}>
          Roughness σ {sigma.toFixed(3)}
          <input type="range" min={0.02} max={0.24} step={0.005} value={sigma} onChange={e => setSigma(Number(e.target.value))} />
        </label>
      </div>
    </figure>
  );
}
