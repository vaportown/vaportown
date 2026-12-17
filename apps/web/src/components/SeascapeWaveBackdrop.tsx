// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect } from "react";
import {
  PACIFIC_WAVE_HEIGHT_GLSL,
  RAIN_RINGS_GLSL,
  WATER_NOISE_AND_TONEMAP_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/seascape";
import { PointerWake, REFLECTIONS, WAKE_SAMPLES, WAKE_SHAPE } from "../lib/sea-glints";
import {
  SEASCAPE_BACKDROP_MAX_ALPHA,
  SEASCAPE_BACKDROP_TINT_RGB,
  classifyWaveSurface,
  computeWaveSlice,
  getSeascapeWaveSignal,
  stepSharedSeascapeClock,
  subscribeSeascapeWaveSignal,
  type SeascapeWaveSignal,
  type WaveSurfaceKind,
  type WaveSurfaceSlice,
} from "../lib/seascape-wave-bus";

import {
  AdaptiveFrameGovernor,
  detectInitialRenderTier,
  getBackdropTierBudget,
  isSoftwareRendererLabel,
  readBrowserRenderEnvironment,
} from "@vaportown/seascape/render-governor";

const SURFACE_SELECTOR = ".panel, .sl-footer-bar";
const OVERSCAN_PX = 180;

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uVpSize;
uniform float uOverscanPx;
uniform float uTime;
uniform float uScrollPx;
uniform vec2 uWindDir;
uniform float uWindSpeed;
uniform float uSwell;
uniform float uTurb;
uniform float uRain;
uniform float uCloud;
uniform float uSunElev;
uniform float uSunAzimuth;
uniform float uNight;
uniform float uYawRad;
uniform float uPitchRad;
uniform vec3 uTintRgb;
uniform vec3 uSkyRgb;
uniform vec3 uSunRgb;
uniform bool uLightMode;
uniform int uFastMode;
uniform int uCrestCount;
uniform vec4 uCrests[${WAKE_SAMPLES}];

${WATER_NOISE_AND_TONEMAP_GLSL}
${PACIFIC_WAVE_HEIGHT_GLSL}
${RAIN_RINGS_GLSL}
${WATER_OPTICS_GLSL}

// A broken line of sun is a group of little mirrors catching the light
// together. Keep their centres on the water while the wind changes the tilt.
float facet(vec2 p, float phase, float time) {
  p.x += fract(floor(p.y) * 0.61803);
  vec2 cell = floor(p);
  vec3 key = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
  key += dot(key, key.yzx + 33.33);
  vec3 seed = fract((key.xxy + key.yzz) * key.zyx);
  float tilt = phase + 4.8 * seed.x + 1.1 * sin(time + seed.y * 6.28);
  float lit = sq(sq(0.5 + 0.5 * sin(tilt)));
  float size = 0.50 + 0.50 * seed.z;
  vec2 extent = vec2(size * 0.46, 0.16 + size * 0.105);
  vec2 delta = fract(p) - 0.5 - (seed.yx * 2.0 - 1.0) * (0.49 - extent);
  delta.y += (seed.z - 0.5) * delta.x * 0.56;
  vec2 q = delta / (extent * (0.65 + 0.35 * lit));
  return (1.0 - smoothstep(0.26, 1.21, dot(q, q))) * (0.065 + 1.96 * lit);
}

// A passing disturbance tilts more facets into alignment along the moving front.
// Each centre and radius arrives in CSS pixels, independent of GL resolution.
float wakeAt(vec2 doc, float chop) {
  float wake = 0.0;
  for (int i = 0; i < ${WAKE_SAMPLES}; ++i) {
    if (i >= uCrestCount) break;
    vec4 crest = uCrests[i];
    vec2 delta = (doc - crest.xy) * vec2(${WAKE_SHAPE.x}, ${WAKE_SHAPE.y});
    float front = abs(length(delta) - crest.z - chop * 12.0);
    wake = max(wake, crest.w * (1.0 - smoothstep(2.0, ${WAKE_SHAPE.width.toFixed(1)}, front)));
  }
  return wake;
}

void main() {
  // Map fragment UV into exact document-space CSS pixels (docX, docY) so the
  // ocean wave field scrolls 1:1 with every panel and never feels viewport-fixed.
  // vUv.y = 1 at top of overscan window (vpY = -uOverscanPx),
  // vUv.y = 0 at bottom of overscan window (vpY = uVpSize.y + uOverscanPx).
  float winH = uVpSize.y + 2.0 * uOverscanPx;
  float vpX = vUv.x * uVpSize.x;
  float vpY = (1.0 - vUv.y) * winH - uOverscanPx;
  float docX = vpX - uVpSize.x * 0.5;
  float docY = vpY + uScrollPx;

  // Linear grazing-angle projection (~2.25x vertical foreshortening) with fine
  // coastal ripple scale and zero viewport-Y dependence so wave troughs stay
  // rigidly anchored to each surface as you scroll.
  float pitchScale = mix(0.84, 1.24, clamp((uPitchRad - 0.07) / 0.35, 0.0, 1.0));
  float yawShift = sin(uYawRad) * 18.0;
  vec2 xz = vec2(
    docX * 0.082 + yawShift,
    docY * 0.185 * pitchScale
  );

  // Couple gentle azimuthal rotation to live 3D Seascape camera yaw.
  float cy = cos(uYawRad * 0.55);
  float sy = sin(uYawRad * 0.55);
  xz = mat2(cy, -sy, sy, cy) * xz;

  vec2 wDir = normalize(uWindDir + vec2(1e-5, 0.0));
  float detailAtten = 0.88;
  // Calm meditative drift pace so finer ripples stay ambient and never distract while reading.
  float calmTime = uTime * 0.42;

  // Evaluate canonical Pacific swells + Beaufort chop + micro-capillary ripples.
  float swellAmp = clamp(uSwell, 0.22, 2.2);
  float turb = clamp(uTurb, 0.14, 2.0);
  float h0 = oceanWaveHeight(xz, calmTime, detailAtten, wDir, swellAmp, turb);

  // Fine wind-driven capillary cat's-paws so every surface shimmers calmly like water.
  vec2 capUv = xz * 0.56 - wDir * (calmTime * (0.34 + uWindSpeed * 0.032));
  float capA = noise2D(capUv * 1.65);
  float capB = uFastMode == 1
    ? 0.5 + 0.5 * sin(capA * 6.2831853 + xz.x * 0.42 + xz.y * 0.31 + calmTime)
    : noise2D(capUv * 3.1 + vec2(capA * 0.85, -capA * 0.65));

  vec2 slope;
  if (uFastMode == 1) {
    // Low-tier / software-WebGL fast path: avoid 2 extra multi-octave oceanWaveHeight calls.
    float gradWave = sin(xz.x * 0.62 + xz.y * 0.38 - calmTime * 0.9) * swellAmp * 0.42;
    slope = vec2(gradWave + (capA - 0.5) * 0.42, (capB - 0.5) * 0.46 - gradWave * 0.65);
  } else {
    float eps = 0.28;
    float hx = oceanWaveHeight(xz + vec2(eps, 0.0), calmTime, detailAtten, wDir, swellAmp, turb);
    float hz = oceanWaveHeight(xz + vec2(0.0, eps), calmTime, detailAtten, wDir, swellAmp, turb);
    slope = vec2((hx - h0) / eps, (hz - h0) / eps);
  }

  // Concentric raindrop capillary impact ripples when the 3D scene has drizzle/rain.
  float rainCrest = 0.0;
  if (uRain > 0.02 && uFastMode == 0) {
    vec3 r1 = rainRings(xz * 0.38, calmTime * 1.15);
    vec3 r2 = rainRings(xz * 0.64 + vec2(11.3, 4.7), calmTime * 1.45 + 3.1);
    slope += (r1.xy * 0.28 + r2.xy * 0.18) * uRain * detailAtten;
    rainCrest = (r1.z * 0.65 + r2.z * 0.35) * uRain;
  }

  slope += vec2(capA - 0.5, capB - 0.5) * (0.18 + 0.14 * turb) * detailAtten;

  vec3 N = normalize(vec3(-slope.x * 1.85, 1.0, -slope.y * 1.85));
  vec3 V = normalize(vec3(0.0, 0.34, 1.0));

  // Diurnal directional light vector synced to the 3D scene's real sun/moon azimuth & elevation.
  float effElev = mix(max(uSunElev, 0.14), 0.34, uNight);
  vec3 L = normalize(vec3(
    sin(uSunAzimuth) * cos(effElev),
    sin(effElev),
    -cos(uSunAzimuth) * cos(effElev)
  ));

  // Extract the wave troughs, leeward wave-backs, and deep-water body facets.
  float meanH = 0.72 * swellAmp + 0.18 * turb;
  float trough = 1.0 - smoothstep(meanH - 0.38 * swellAmp, meanH + 0.34 * swellAmp, h0);

  float NdotL = dot(N, L);
  float lightContrast = mix(1.0, 0.62, uCloud * 0.70);
  float leeBack = (1.0 - smoothstep(-0.28, 0.36, NdotL)) * lightContrast;

  float sigma = 0.04 + 0.015 * sqrt(max(uWindSpeed, 0.5));
  float fresnel = roughSeaFresnel(max(dot(N, V), 0.02), sigma);
  float deepBody = clamp(1.0 - fresnel * 1.25, 0.0, 1.0);

  float ridgeLine = smoothstep(0.18, 0.66, length(slope) * 1.05);
  float rippleDetail = smoothstep(0.28, 0.80, capB) * 0.26 + rainCrest * 0.32;

  float darkOcean = clamp(
    trough * 0.44 +
    leeBack * 0.38 +
    deepBody * ridgeLine * 0.30 +
    rippleDetail * (0.42 + 0.58 * trough),
    0.0,
    1.0
  );

  // Darker folds connect the small reflections without a hard waterline.
  vec2 doc = vec2(vpX, docY);
  float swell = h0 / (0.4 + swellAmp);
  float streak = noise2D(doc * vec2(0.009, 0.030) - wDir * calmTime * 0.48);
  float chop = streak - 0.5 + 0.22 * (capA - 0.5);
  float wake = wakeAt(doc, chop);
  float sea = 0.05 + darkOcean * 0.63 + 0.22 * streak + 0.26 * wake;
  float strength = clamp(0.87 + 0.13 * turb + 0.08 * uNight, 0.85, 1.08);
  float alpha = clamp(sea * strength, 0.0, 1.0);

  // Bend the reflection along the page, leaving the reading column quiet.
  // Drift comes from changes in bearing, the passing swell, and wind gusts.
  float along = docY * 0.0047 + calmTime * 0.22;
  float centre = 0.86 + 0.086 * sin(along - 1.02 + 0.59 * cos(along * 0.45))
                      + 0.025 * sin(uSunAzimuth + uYawRad);
  float offset = (vpX - centre * uVpSize.x) / clamp(0.13 * uVpSize.x, 86.0, 285.0);
  float path = exp(-sq(offset + 0.50 * chop));
  // Long shadowed reaches break up the reflection between pools of light.
  float sunlight = noise2D(doc * vec2(0.004, 0.006) + vec2(6.7, 2.3) - wDir * calmTime * 0.28);
  float pool = (docY - 245.0 - 70.0 * sin(0.31 * calmTime)) / 172.0;
  path *= 0.42 + 1.28 * smoothstep(0.20, 0.82, sunlight + 0.65 * exp(-sq(pool)));
  float edge = smoothstep(0.20, 0.49, abs(docX / uVpSize.x));
  float gather = smoothstep(0.30, 0.90, streak + 0.38 * (swell - 0.5));
  float scatter = 0.26 + 0.95 * gather;
  float warmth = path * scatter * (1.0 - 0.35 * uCloud);

  float lean = 0.32 + 0.08 * wDir.y + 0.12 * uYawRad;
  vec2 face = mat2(cos(lean), -sin(lean), sin(lean), cos(lean)) * vec2(docX, docY);
  face += vec2(5.4 * swell + 2.5 * wake, 3.4 * swell + 1.5 * chop - 2.0 * wake);
  float tilt = 3.4 * swell + 0.60 * streak + 1.4 * wake
             + dot(face, vec2(0.035, 0.073)) + 1.25 * sin(docY * 0.021 + uTime);
  float flash = facet(face / vec2(28.5, 8.5), tilt + 2.05 * uTime, uTime * 0.63);
  face.y += 0.13 * face.x;
  float flecks = facet(face / vec2(10.6, 4.6) + 43.5, tilt - 2.60 * uTime, uTime);
  float margin = (0.27 + 0.73 * edge) * (0.74 + 0.26 * smoothstep(400.0, 900.0, uVpSize.x));
  float sky = (margin + 0.40 * path) * scatter + 0.84 * wake;
  float fire = (1.27 * warmth * margin + 1.75 * wake) * max(flash, 0.46 * flecks);
  float sparkle = max(fire * 1.4, max(flash * 0.41, flecks * 0.80) * sky);
  vec3 reflected = mix(uSkyRgb, uSunRgb, smoothstep(0.12, 0.56, fire));
  if (uLightMode) {
    // Keep the paper visible through the water. The brightest facets
    // reflect white light at their centers and gold along their edges.
    alpha *= mix(0.5, 1.0, margin);
    float sunlightGlare = smoothstep(0.74, 1.40, fire);
    float skyGlare = 0.61 * smoothstep(0.85, 1.50, sparkle);
    reflected = mix(reflected, vec3(1.0), max(sunlightGlare, skyGlare));
  }
  vec3 body = mix(uTintRgb, uSkyRgb, min(1.0, 0.36 * sky));
  vec4 water = vec4(body * alpha, alpha);
  fragColor = mix(water, vec4(reflected, 1.0), min(1.0, sparkle));
}
`;

interface GlPipeline {
  readonly program: WebGLProgram;
  readonly vao: WebGLVertexArrayObject;
  readonly vbo: WebGLBuffer;
  readonly uniforms: {
    readonly uVpSize: WebGLUniformLocation | null;
    readonly uOverscanPx: WebGLUniformLocation | null;
    readonly uTime: WebGLUniformLocation | null;
    readonly uScrollPx: WebGLUniformLocation | null;
    readonly uWindDir: WebGLUniformLocation | null;
    readonly uWindSpeed: WebGLUniformLocation | null;
    readonly uSwell: WebGLUniformLocation | null;
    readonly uTurb: WebGLUniformLocation | null;
    readonly uRain: WebGLUniformLocation | null;
    readonly uCloud: WebGLUniformLocation | null;
    readonly uSunElev: WebGLUniformLocation | null;
    readonly uSunAzimuth: WebGLUniformLocation | null;
    readonly uNight: WebGLUniformLocation | null;
    readonly uYawRad: WebGLUniformLocation | null;
    readonly uPitchRad: WebGLUniformLocation | null;
    readonly uTintRgb: WebGLUniformLocation | null;
    readonly uSkyRgb: WebGLUniformLocation | null;
    readonly uSunRgb: WebGLUniformLocation | null;
    readonly uLightMode: WebGLUniformLocation | null;
    readonly uFastMode: WebGLUniformLocation | null;
    readonly uCrestCount: WebGLUniformLocation | null;
    readonly uCrests: WebGLUniformLocation | null;
  };
}

interface SurfaceEntry {
  readonly el: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  kind: WaveSurfaceKind;
  lastTransform: string;
  lastHeightStyle: string;
  lastBoxW: number;
  lastBoxH: number;
}

function resolveDocumentPolarity(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  const mode = document.documentElement.dataset.theme;
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createGlPipeline(gl: WebGL2RenderingContext): GlPipeline | null {
  if (gl.isContextLost()) return null;
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  if (!vao || !vbo) {
    if (vao) gl.deleteVertexArray(vao);
    if (vbo) gl.deleteBuffer(vbo);
    gl.deleteProgram(program);
    return null;
  }

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const loc = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  return {
    program,
    vao,
    vbo,
    uniforms: {
      uVpSize: gl.getUniformLocation(program, "uVpSize"),
      uOverscanPx: gl.getUniformLocation(program, "uOverscanPx"),
      uTime: gl.getUniformLocation(program, "uTime"),
      uScrollPx: gl.getUniformLocation(program, "uScrollPx"),
      uWindDir: gl.getUniformLocation(program, "uWindDir"),
      uWindSpeed: gl.getUniformLocation(program, "uWindSpeed"),
      uSwell: gl.getUniformLocation(program, "uSwell"),
      uTurb: gl.getUniformLocation(program, "uTurb"),
      uRain: gl.getUniformLocation(program, "uRain"),
      uCloud: gl.getUniformLocation(program, "uCloud"),
      uSunElev: gl.getUniformLocation(program, "uSunElev"),
      uSunAzimuth: gl.getUniformLocation(program, "uSunAzimuth"),
      uNight: gl.getUniformLocation(program, "uNight"),
      uYawRad: gl.getUniformLocation(program, "uYawRad"),
      uPitchRad: gl.getUniformLocation(program, "uPitchRad"),
      uTintRgb: gl.getUniformLocation(program, "uTintRgb"),
      uSkyRgb: gl.getUniformLocation(program, "uSkyRgb"),
      uSunRgb: gl.getUniformLocation(program, "uSunRgb"),
      uLightMode: gl.getUniformLocation(program, "uLightMode"),
      uFastMode: gl.getUniformLocation(program, "uFastMode"),
      uCrestCount: gl.getUniformLocation(program, "uCrestCount"),
      uCrests: gl.getUniformLocation(program, "uCrests[0]"),
    },
  };
}

function disposeGlPipeline(gl: WebGL2RenderingContext, pipe: GlPipeline | null): void {
  if (!pipe || gl.isContextLost()) return;
  gl.deleteVertexArray(pipe.vao);
  gl.deleteBuffer(pipe.vbo);
  gl.deleteProgram(pipe.program);
}

/**
 * Keep the film's slanted reflections when WebGL is lost or unavailable.
 * Seed each strip by its document index so scrolling never reshuffles it.
 * Enforces a strict wall-clock frame budget so Canvas 2D fallback can never
 * stall the main thread even on high-DPI displays or heavily loaded CPUs.
 */
function drawCanvas2dFallbackField(
  ctx: CanvasRenderingContext2D,
  vpW: number,
  vpH: number,
  signal: SeascapeWaveSignal,
  scrollY: number,
  polarity: "light" | "dark",
  wake: PointerWake,
  densityScale: number,
  timeBudgetMs: number,
): void {
  const startMs = performance.now();
  const { width, height } = ctx.canvas;
  const winH = vpH + 2 * OVERSCAN_PX;
  const top = scrollY - OVERSCAN_PX;
  const t = signal.simTimeSec;
  const yaw = (signal.cameraYawDeg * Math.PI) / 180;
  const tilt = 0.32 + 0.08 * signal.windDirZ + 0.12 * yaw;
  const bearing = 0.86 + 0.025 * Math.sin(signal.sunAzimuthRad + yaw);
  const spread = Math.min(285, Math.max(86, vpW * 0.13));
  const { sky, sun } = REFLECTIONS[polarity];
  const cool = `rgb(${sky.join(",")})`;
  const warm = `rgb(${sun.join(",")})`;

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = `rgb(${SEASCAPE_BACKDROP_TINT_RGB[polarity].join(",")})`;
  ctx.globalAlpha = polarity === "light" ? 0.37 : 0.50;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(width / vpW, 0, 0, height / winH, 0, -top * height / winH);

  // Strictly bound band count, facet density, and wall-clock time on CPU fallback.
  const bandH = Math.max(120, Math.ceil(winH / 10));
  const density = Math.max(36, Math.min(220, Math.ceil(vpW * 0.68 * densityScale)));
  const last = Math.floor((top + winH + 14) / bandH);
  let overBudget = false;
  for (let band = Math.floor((top - 14) / bandH); band <= last && !overBudget; band += 1) {
    let seed = Math.imul(band, 0x9e3779b1) + 1951;
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < density; i += 1) {
      if ((i & 31) === 31 && performance.now() - startMs >= timeBudgetMs) {
        overBudget = true;
        break;
      }
      const x = next() * vpW;
      const y = (band + next()) * bandH;
      const phase = next() * 6.28;
      const size = next();
      const swell = Math.sin(y * 0.068 + x * 0.026 - t * 0.83) * signal.swell;
      const light = 0.5 + 0.5 * Math.sin(phase + 1.5 * swell + 1.81 * t);
      if (light < 0.35) continue;
      const along = y * 0.0047 + t * 0.0924;
      const centre = bearing + 0.086 * Math.sin(along - 1.02 + 0.59 * Math.cos(along * 0.45));
      const offset = (x - centre * vpW) / spread + 0.20 * swell;
      const path = Math.exp(-offset * offset) * (1 - 0.35 * signal.cloudCoverage);
      const edge = 0.2 + 0.8 * Math.abs(2 * x / vpW - 1);
      const ripple = wake.strengthAt(x, y);
      const strength = light ** 3 * (0.7 + 0.28 * swell);
      const fire = strength * (path * edge + 1.8 * ripple);
      const opacity = Math.max(fire * 1.6, strength * edge * 0.75);
      if (opacity < 0.075) continue;

      ctx.globalAlpha = Math.min(1, opacity);
      ctx.fillStyle = fire > 0.13 ? warm : cool;
      ctx.beginPath();
      ctx.ellipse(
        x + 3 * swell, y + 2 * swell, 2.8 + 8.5 * size, 1.1 + 1.2 * size,
        tilt + 0.1 * Math.sin(phase), 0, 2 * Math.PI,
      );
      ctx.fill();
      if (polarity === "light" && fire > 0.26) {
        ctx.fillStyle = "white";
        ctx.globalAlpha = Math.min(1, (fire - 0.26) / 0.34);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function isSelfWaveMutation(rec: MutationRecord): boolean {
  if (rec.type !== "childList") return false;
  if (
    rec.addedNodes.length === 1 &&
    rec.removedNodes.length === 0 &&
    (rec.addedNodes[0] as HTMLElement | undefined)?.dataset?.seascapeWave === "1"
  ) {
    return true;
  }
  if (
    rec.removedNodes.length === 1 &&
    rec.addedNodes.length === 0 &&
    (rec.removedNodes[0] as HTMLElement | undefined)?.dataset?.seascapeWave === "1"
  ) {
    return true;
  }
  return false;
}

/**
 * Single-WebGL2-context site-wide Seascape ocean wave engine.
 *
 * Evaluates the canonical `@vaportown/seascape` GLSL ocean field once per frame
 * into an offscreen viewport buffer and blits exact viewport-aligned slices onto
 * every visible `.panel` and `.sl-footer-bar` surface on the page, keeping all
 * surfaces phase-locked to the live 3D Seascape without WebGL context exhaustion.
 */
export function SeascapeWaveField() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    let disposed = false;
    let polarity: "light" | "dark" = resolveDocumentPolarity();
    const reducedMotionMql =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reducedMotion = reducedMotionMql?.matches ?? false;

    const glCanvas = document.createElement("canvas");
    const gl = glCanvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
    });

    let glLost = false;
    let contextLossCount = 0;
    let pipeline: GlPipeline | null = gl ? createGlPipeline(gl) : null;

    let isSoftwareGl = false;
    if (gl) {
      try {
        const dbgInfo = gl.getExtension("WEBGL_debug_renderer_info");
        const rendererStr = dbgInfo
          ? String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL))
          : String(gl.getParameter(gl.RENDERER) ?? "");
        isSoftwareGl = isSoftwareRendererLabel(rendererStr);
      } catch {
        isSoftwareGl = false;
      }
    }

    const buildGovernor = (forReducedMotion: boolean) => {
      const env = readBrowserRenderEnvironment({
        reducedMotion: forReducedMotion,
        isSoftwareRenderer: isSoftwareGl,
      });
      return new AdaptiveFrameGovernor({
        initialTier: detectInitialRenderTier(env),
        isSoftwareRenderer: isSoftwareGl,
        surface: "backdrop",
      });
    };
    let governor = buildGovernor(reducedMotion);
    let frozenHard = false;
    let hardStallStreak = 0;

    // Dedicated Canvas 2D fallback canvas (never shares the WebGL2-locked canvas).
    let fallbackCanvas: HTMLCanvasElement | null = null;
    let fallbackCtx2d: CanvasRenderingContext2D | null = null;
    const ensureFallback2d = (): {
      canvas: HTMLCanvasElement;
      ctx: CanvasRenderingContext2D;
    } | null => {
      if (fallbackCanvas && fallbackCtx2d) {
        return { canvas: fallbackCanvas, ctx: fallbackCtx2d };
      }
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      fallbackCanvas = c;
      fallbackCtx2d = ctx;
      return { canvas: c, ctx };
    };

    if (!pipeline && !ensureFallback2d()) return;

    const wake = new PointerWake();
    const surfaces = new Map<HTMLElement, SurfaceEntry>();
    const surfaceResizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            if (disposed) return;
            let resized = false;
            for (let i = 0; i < entries.length; i += 1) {
              const obs = entries[i];
              if (!obs || !(obs.target instanceof HTMLElement)) continue;
              const entry = surfaces.get(obs.target);
              if (!entry) continue;
              const w = Math.round(obs.contentRect.width);
              const h = Math.round(obs.contentRect.height);
              if (entry.lastBoxW < 0) {
                // Record initial observe() box size without scheduling a redundant repaint.
                entry.lastBoxW = w;
                entry.lastBoxH = h;
              } else if (w !== entry.lastBoxW || h !== entry.lastBoxH) {
                entry.lastBoxW = w;
                entry.lastBoxH = h;
                resized = true;
              }
            }
            if (resized && isStaticMode()) {
              schedulePaint(false);
            }
          })
        : null;
    let dirtySurfaces = true;

    const attachSurface = (el: HTMLElement) => {
      const isWorldFooter = el.closest(".sl-footer-wrap[data-world]") !== null;
      const kind = classifyWaveSurface(el.classList, isWorldFooter);
      const existing = surfaces.get(el);
      if (existing) {
        if (existing.kind !== kind) {
          existing.kind = kind;
          existing.canvas.dataset.waveSurface = kind;
        }
        return;
      }

      const canvas = document.createElement("canvas");
      canvas.className = "seascape-wave-backdrop";
      canvas.setAttribute("aria-hidden", "true");
      canvas.dataset.seascapeWave = "1";
      canvas.dataset.waveSurface = kind;
      Object.assign(canvas.style, {
        position: "absolute",
        left: "0",
        top: "0",
        width: "100%",
        height: "100%",
        zIndex: "-1",
        pointerEvents: "none",
        display: "block",
        borderRadius: "inherit",
      });

      // On software WebGL (SwiftShader/llvmpipe), the GL backing store is already
      // CPU-rasterized; opt into CPU 2D backing immediately so Chromium never
      // de-accelerates the canvas mid-session with a 1-LSB rounding shift.
      const ctx = isSoftwareGl
        ? canvas.getContext("2d", { willReadFrequently: true })
        : canvas.getContext("2d");
      if (!ctx) return;

      el.appendChild(canvas);
      surfaces.set(el, {
        el,
        canvas,
        ctx,
        kind,
        lastTransform: "",
        lastHeightStyle: "100%",
        lastBoxW: -1,
        lastBoxH: -1,
      });
      surfaceResizeObserver?.observe(el);
    };

    const scanSurfaces = () => {
      dirtySurfaces = false;
      for (const [el, entry] of surfaces) {
        if (
          !el.isConnected ||
          el.hasAttribute("data-no-waves") ||
          !el.matches(SURFACE_SELECTOR) ||
          el.parentElement?.closest(SURFACE_SELECTOR)
        ) {
          surfaceResizeObserver?.unobserve(el);
          entry.canvas.remove();
          surfaces.delete(el);
        }
      }
      const nodes = document.querySelectorAll<HTMLElement>(SURFACE_SELECTOR);
      for (let i = 0; i < nodes.length; i += 1) {
        const el = nodes[i];
        if (!el || el.hasAttribute("data-no-waves")) continue;
        if (el.parentElement?.closest(SURFACE_SELECTOR)) continue;
        attachSurface(el);
      }
    };

    const computeBufferSize = (vpW: number, vpH: number) => {
      const budget = getBackdropTierBudget(governor.tier, isSoftwareGl);
      const scale = Math.min(window.devicePixelRatio || 1, 1.0) * budget.pixelDensity;
      const winH = vpH + 2 * OVERSCAN_PX;
      const glW = Math.min(budget.maxWidth, Math.max(128, Math.round(vpW * scale)));
      const glH = Math.min(budget.maxHeight, Math.max(128, Math.round(winH * scale)));
      return { glW, glH, scale, budget };
    };

    const drawSourceField = (
      signal: SeascapeWaveSignal,
      scrollY: number,
      vpW: number,
      vpH: number,
      glW: number,
      glH: number,
      budget: ReturnType<typeof getBackdropTierBudget>,
    ): HTMLCanvasElement | null => {
      const count = wake.update(performance.now());
      if (gl && !glLost && !gl.isContextLost() && pipeline) {
        if (glCanvas.width !== glW || glCanvas.height !== glH) {
          glCanvas.width = glW;
          glCanvas.height = glH;
        }
        const { program, vao, uniforms } = pipeline;
        gl.viewport(0, 0, glW, glH);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindVertexArray(vao);

        const [tr, tg, tb] = SEASCAPE_BACKDROP_TINT_RGB[polarity];
        gl.uniform2f(uniforms.uVpSize, vpW, vpH);
        gl.uniform1f(uniforms.uOverscanPx, OVERSCAN_PX);
        gl.uniform1f(uniforms.uTime, signal.simTimeSec);
        gl.uniform1f(uniforms.uScrollPx, scrollY);
        gl.uniform2f(uniforms.uWindDir, signal.windDirX, signal.windDirZ);
        gl.uniform1f(uniforms.uWindSpeed, signal.windSpeedMps);
        gl.uniform1f(uniforms.uSwell, signal.swell);
        gl.uniform1f(uniforms.uTurb, signal.turbulence);
        gl.uniform1f(uniforms.uRain, signal.rainAmount);
        gl.uniform1f(uniforms.uCloud, signal.cloudCoverage);
        gl.uniform1f(uniforms.uSunElev, (signal.sunElevationDeg * Math.PI) / 180);
        gl.uniform1f(uniforms.uSunAzimuth, signal.sunAzimuthRad);
        gl.uniform1f(uniforms.uNight, signal.nightFactor);
        gl.uniform1f(uniforms.uYawRad, (signal.cameraYawDeg * Math.PI) / 180);
        gl.uniform1f(uniforms.uPitchRad, (signal.cameraPitchDeg * Math.PI) / 180);
        gl.uniform3f(uniforms.uTintRgb, tr / 255, tg / 255, tb / 255);
        const { sky, sun } = REFLECTIONS[polarity];
        gl.uniform3f(uniforms.uSkyRgb, sky[0] / 255, sky[1] / 255, sky[2] / 255);
        gl.uniform3f(uniforms.uSunRgb, sun[0] / 255, sun[1] / 255, sun[2] / 255);
        gl.uniform1i(uniforms.uLightMode, polarity === "light" ? 1 : 0);
        gl.uniform1i(uniforms.uFastMode, budget.fastShader ? 1 : 0);
        gl.uniform1i(uniforms.uCrestCount, count);
        if (count) gl.uniform4fv(uniforms.uCrests, wake.crests);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindVertexArray(null);
        return glCanvas;
      }

      const fb = ensureFallback2d();
      if (!fb) return null;
      if (fb.canvas.width !== glW || fb.canvas.height !== glH) {
        fb.canvas.width = glW;
        fb.canvas.height = glH;
      }
      drawCanvas2dFallbackField(
        fb.ctx,
        vpW,
        vpH,
        signal,
        scrollY,
        polarity,
        wake,
        budget.fallbackDensityScale,
        budget.fallbackTimeBudgetMs,
      );
      return fb.canvas;
    };

    const paint = (signal: SeascapeWaveSignal): number => {
      if (disposed || frozenHard) return 0;
      const paintStart = performance.now();
      try {
        if (dirtySurfaces) scanSurfaces();
        if (surfaces.size === 0) return 0;

        const vpW = window.innerWidth;
        const vpH = window.innerHeight;
        if (vpW <= 0 || vpH <= 0) return 0;
        const scrollY = window.scrollY;
        const { glW, glH, scale, budget } = computeBufferSize(vpW, vpH);

        // Batch all DOM layout reads before any style or canvas writes.
        const visible: Array<{
          entry: SurfaceEntry;
          rectW: number;
          slice: WaveSurfaceSlice;
        }> = [];

        for (const entry of surfaces.values()) {
          if (!entry.el.isConnected) {
            dirtySurfaces = true;
            continue;
          }
          const rect = entry.el.getBoundingClientRect();
          const slice = computeWaveSlice(rect, vpW, vpH, glW, glH, OVERSCAN_PX);
          if (slice) {
            visible.push({ entry, rectW: rect.width, slice });
          }
        }

        if (visible.length === 0) return 0;

        // Single WebGL2 draw call (or time-bounded 2D fallback pass) for the entire viewport.
        const activeSource = drawSourceField(signal, scrollY, vpW, vpH, glW, glH, budget);
        if (!activeSource) return 0;

        // Blit each visible surface's exact sub-rectangle.
        for (let i = 0; i < visible.length; i += 1) {
          const { entry, rectW, slice } = visible[i]!;
          const { canvas, ctx } = entry;

          const nextTransform = slice.coversFullHeight
            ? ""
            : `translate3d(0,${slice.sliceTopPx}px,0)`;
          if (entry.lastTransform !== nextTransform) {
            canvas.style.transform = nextTransform;
            entry.lastTransform = nextTransform;
          }

          const nextHeight = slice.coversFullHeight ? "100%" : `${slice.sliceHeightPx}px`;
          if (entry.lastHeightStyle !== nextHeight) {
            canvas.style.height = nextHeight;
            entry.lastHeightStyle = nextHeight;
          }

          const cw = Math.min(budget.maxWidth, Math.max(64, Math.round(rectW * scale)));
          const ch = Math.min(budget.maxHeight, Math.max(24, Math.round(slice.sliceHeightPx * scale)));
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }

          ctx.clearRect(0, 0, cw, ch);
          ctx.globalAlpha = SEASCAPE_BACKDROP_MAX_ALPHA[entry.kind][polarity];
          ctx.drawImage(
            activeSource,
            slice.sx,
            slice.sy,
            slice.sw,
            slice.sh,
            slice.dxRatio * cw,
            0,
            slice.dwRatio * cw,
            ch,
          );
        }
      } catch {
        governor.reportFatalGpuEvent();
        stopLoop();
        return 0;
      }

      const workMs = performance.now() - paintStart;
      if (workMs >= 400) {
        hardStallStreak += 1;
        if (hardStallStreak >= 2) {
          frozenHard = true;
          governor.reportFatalGpuEvent();
          stopLoop();
        }
      } else {
        hardStallStreak = 0;
      }
      return workMs;
    };

    const isStaticMode = () => reducedMotion || governor.tier === "static";

    let scheduledOneShot = 0;
    let staticScrollTimer = 0;
    let lastStaticScrollPaint = -Infinity;
    const clearStaticScrollTimer = () => {
      if (staticScrollTimer) {
        window.clearTimeout(staticScrollTimer);
        staticScrollTimer = 0;
      }
    };
    const schedulePaint = (fromScroll = false) => {
      if (disposed || frozenHard || !isStaticMode() || scheduledOneShot) return;
      const minGap = isSoftwareGl ? 140 : 48;
      const elapsed = performance.now() - lastStaticScrollPaint;
      if (fromScroll && elapsed < minGap) {
        if (!staticScrollTimer) {
          staticScrollTimer = window.setTimeout(() => {
            staticScrollTimer = 0;
            schedulePaint(false);
          }, Math.max(8, Math.ceil(minGap - elapsed)));
        }
        return;
      }
      clearStaticScrollTimer();
      scheduledOneShot = requestAnimationFrame(() => {
        scheduledOneShot = 0;
        lastStaticScrollPaint = performance.now();
        paint(getSeascapeWaveSignal());
      });
    };

    let rafId = 0;
    let lastNow = performance.now();
    let lastPaint = Number.NaN;
    let lastScroll = window.scrollY;
    let signalDirty = false;
    let resumedFromHidden = false;
    const enterStaticFallback = () => {
      stopLoop();
      window.removeEventListener("pointermove", onPointerMove);
      window.addEventListener("scroll", onViewportScroll, { passive: true });
      window.addEventListener("resize", onViewportResize, { passive: true });
    };

    const startLoop = () => {
      if (disposed || isStaticMode() || frozenHard || rafId) return;
      lastNow = performance.now();
      const tick = (now: number) => {
        if (disposed || isStaticMode() || frozenHard) {
          rafId = 0;
          return;
        }
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(Math.max(now - lastNow, 1), 50);
        lastNow = now;
        if (document.hidden) {
          resumedFromHidden = true;
          return;
        }
        const signal = stepSharedSeascapeClock(dtMs, now);
        const budget = getBackdropTierBudget(governor.tier, isSoftwareGl);
        const usingGl = Boolean(gl && !glLost && !gl.isContextLost() && pipeline);
        const fps = usingGl
          ? (wake.active ? budget.wakeFps : budget.idleFps)
          : budget.fallbackFps;
        if (fps <= 0) {
          enterStaticFallback();
          return;
        }
        const targetIntervalMs = 1000 / fps;
        const elapsedSincePaint = Number.isFinite(lastPaint) ? now - lastPaint : Infinity;
        const due = elapsedSincePaint >= targetIntervalMs - 1;
        const scrollMoved = lastScroll !== window.scrollY;
        const scrollDue = scrollMoved && elapsedSincePaint >= (isSoftwareGl ? 80 : 16);
        if (!due && !scrollDue && !signalDirty) return;
        signalDirty = false;
        const prevPaint = lastPaint;
        const wasHidden = resumedFromHidden;
        resumedFromHidden = false;
        lastPaint = now;
        lastScroll = window.scrollY;
        const workMs = paint(signal);
        const frameDeltaMs = !wasHidden && Number.isFinite(prevPaint) ? now - prevPaint : 0;
        const step = governor.recordFrame(workMs, frameDeltaMs, targetIntervalMs);
        if (step.shouldPause) {
          enterStaticFallback();
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.buttons || document.hidden || isStaticMode()) return;
      wake.move(e.clientX, e.clientY + window.scrollY);
    };
    const clearWake = () => {
      wake.clear();
      if (document.hidden) resumedFromHidden = true;
    };
    const onViewportScroll = () => schedulePaint(true);
    const onViewportResize = () => {
      frozenHard = false;
      hardStallStreak = 0;
      schedulePaint(false);
    };
    const syncMotionMode = (nextReduced: boolean) => {
      reducedMotion = nextReduced;
      frozenHard = false;
      hardStallStreak = 0;
      governor = buildGovernor(reducedMotion);
      clearWake();
      if (isStaticMode()) {
        stopLoop();
        window.removeEventListener("pointermove", onPointerMove);
        window.addEventListener("scroll", onViewportScroll, { passive: true });
        window.addEventListener("resize", onViewportResize, { passive: true });
        paint(getSeascapeWaveSignal());
      } else {
        clearStaticScrollTimer();
        cancelAnimationFrame(scheduledOneShot);
        scheduledOneShot = 0;
        resumedFromHidden = true;
        window.removeEventListener("scroll", onViewportScroll);
        window.removeEventListener("resize", onViewportResize);
        window.addEventListener("pointermove", onPointerMove, { passive: true });
        startLoop();
      }
    };

    if (!reducedMotion) {
      scanSurfaces();
    }
    syncMotionMode(reducedMotion);
    window.addEventListener("blur", clearWake);
    document.addEventListener("visibilitychange", clearWake);

    const isRelevantSurfaceMutation = (rec: MutationRecord): boolean => {
      if (isSelfWaveMutation(rec)) return false;
      if (rec.type === "attributes") {
        const target = rec.target;
        if (!(target instanceof HTMLElement)) return false;
        if (rec.attributeName === "data-world") return true;
        return surfaces.has(target) || target.matches(SURFACE_SELECTOR);
      }
      if (rec.type === "childList") {
        const checkNodes = (nodes: NodeList): boolean => {
          for (let i = 0; i < nodes.length; i += 1) {
            const node = nodes[i];
            if (!(node instanceof HTMLElement)) continue;
            if (node.dataset.seascapeWave === "1") continue;
            if (
              surfaces.has(node) ||
              node.matches(SURFACE_SELECTOR) ||
              node.querySelector(SURFACE_SELECTOR) !== null
            ) {
              return true;
            }
          }
          return false;
        };
        return checkNodes(rec.addedNodes) || checkNodes(rec.removedNodes);
      }
      return false;
    };

    const domObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver((records) => {
            for (let i = 0; i < records.length; i += 1) {
              const rec = records[i];
              if (!rec || !isRelevantSurfaceMutation(rec)) continue;
              dirtySurfaces = true;
              schedulePaint(false);
              break;
            }
          })
        : null;
    domObserver?.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-no-waves", "data-world", "class"],
    });

    const onThemeChange = () => {
      const next = resolveDocumentPolarity();
      if (next !== polarity) {
        polarity = next;
        frozenHard = false;
        hardStallStreak = 0;
        if (isStaticMode()) {
          schedulePaint(false);
        } else {
          signalDirty = true;
        }
      }
    };

    const themeObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(onThemeChange)
        : null;
    themeObserver?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-palette"],
    });

    const colorSchemeMql =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    colorSchemeMql?.addEventListener?.("change", onThemeChange);

    const onReducedMotionChange = (e: MediaQueryListEvent) => {
      syncMotionMode(e.matches);
    };
    reducedMotionMql?.addEventListener?.("change", onReducedMotionChange);

    let lastPaintedSignalRevision = getSeascapeWaveSignal().revision;
    const unsubscribe = subscribeSeascapeWaveSignal((nextSignal) => {
      if (isStaticMode()) {
        // In static / reduced-motion mode, only repaint when a visitor changes a
        // weather, time, or sea preset (revision increments), not on background mount sync.
        if (nextSignal.revision !== lastPaintedSignalRevision) {
          lastPaintedSignalRevision = nextSignal.revision;
          schedulePaint(false);
        }
      } else {
        signalDirty = true;
      }
    });

    const onContextLost = (e: Event) => {
      e.preventDefault();
      glLost = true;
      pipeline = null;
      contextLossCount += 1;
      if (contextLossCount >= 2) {
        governor.reportFatalGpuEvent();
        enterStaticFallback();
      }
      schedulePaint(false);
    };
    const onContextRestored = () => {
      glLost = false;
      pipeline = gl ? createGlPipeline(gl) : null;
      if (isStaticMode()) {
        schedulePaint(false);
      } else {
        signalDirty = true;
      }
    };
    glCanvas.addEventListener("webglcontextlost", onContextLost);
    glCanvas.addEventListener("webglcontextrestored", onContextRestored);

    return () => {
      disposed = true;
      stopLoop();
      clearStaticScrollTimer();
      cancelAnimationFrame(scheduledOneShot);
      surfaceResizeObserver?.disconnect();
      domObserver?.disconnect();
      themeObserver?.disconnect();
      colorSchemeMql?.removeEventListener?.("change", onThemeChange);
      reducedMotionMql?.removeEventListener?.("change", onReducedMotionChange);
      window.removeEventListener("scroll", onViewportScroll);
      window.removeEventListener("resize", onViewportResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("blur", clearWake);
      document.removeEventListener("visibilitychange", clearWake);
      unsubscribe();
      glCanvas.removeEventListener("webglcontextlost", onContextLost);
      glCanvas.removeEventListener("webglcontextrestored", onContextRestored);
      for (const entry of surfaces.values()) {
        entry.canvas.remove();
      }
      surfaces.clear();
      if (gl) {
        disposeGlPipeline(gl, pipeline);
      }
    };
  }, []);

  return null;
}

export default SeascapeWaveField;
