// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect } from "react";
import {
  PACIFIC_WAVE_HEIGHT_GLSL,
  RAIN_RINGS_GLSL,
  WATER_NOISE_AND_TONEMAP_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/seascape";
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

const SURFACE_SELECTOR = ".panel, .sl-footer-bar";
const OVERSCAN_PX = 180;
const PIXEL_DENSITY = 0.78;
const MAX_GL_W = 1120;
const MAX_GL_H = 760;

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
uniform float uIsLight;
uniform vec3 uTintRgb;

${WATER_NOISE_AND_TONEMAP_GLSL}
${PACIFIC_WAVE_HEIGHT_GLSL}
${RAIN_RINGS_GLSL}
${WATER_OPTICS_GLSL}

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
  float eps = 0.28;
  float hx = oceanWaveHeight(xz + vec2(eps, 0.0), calmTime, detailAtten, wDir, swellAmp, turb);
  float hz = oceanWaveHeight(xz + vec2(0.0, eps), calmTime, detailAtten, wDir, swellAmp, turb);

  vec2 slope = vec2((hx - h0) / eps, (hz - h0) / eps);

  // Concentric raindrop capillary impact ripples when the 3D scene has drizzle/rain.
  float rainCrest = 0.0;
  if (uRain > 0.02) {
    vec3 r1 = rainRings(xz * 0.38, calmTime * 1.15);
    vec3 r2 = rainRings(xz * 0.64 + vec2(11.3, 4.7), calmTime * 1.45 + 3.1);
    slope += (r1.xy * 0.28 + r2.xy * 0.18) * uRain * detailAtten;
    rainCrest = (r1.z * 0.65 + r2.z * 0.35) * uRain;
  }

  // Fine wind-driven capillary cat's-paws so every surface shimmers calmly like water.
  vec2 capUv = xz * 0.56 - wDir * (calmTime * (0.34 + uWindSpeed * 0.032));
  float capA = noise2D(capUv * 1.65);
  float capB = noise2D(capUv * 3.1 + vec2(capA * 0.85, -capA * 0.65));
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
  float trough = smoothstep(meanH + 0.34 * swellAmp, meanH - 0.38 * swellAmp, h0);

  float NdotL = dot(N, L);
  float lightContrast = mix(1.0, 0.62, uCloud * 0.70);
  float leeBack = smoothstep(0.36, -0.28, NdotL) * lightContrast;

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

  // Carve crisp ocean ribbons so crests open cleanly to each surface's native tone
  // while troughs and wave-backs form unmistakable rippling water bands.
  float loEdge = mix(0.26, 0.22, uIsLight);
  float hiEdge = mix(0.80, 0.62, uIsLight);
  darkOcean = smoothstep(loEdge, hiEdge, darkOcean);
  darkOcean = mix(darkOcean, pow(darkOcean, 0.72), uIsLight);

  float seaEnergy = clamp(0.88 + 0.12 * (turb - 0.5) + 0.10 * uNight, 0.82, 1.0);
  seaEnergy = mix(seaEnergy, clamp(seaEnergy * 1.10, 0.94, 1.0), uIsLight);

  // Output premultiplied normalized alpha in [0, 1]; each surface applies its calibrated
  // WCAG-verified maxAlpha via Canvas2D globalAlpha during the sub-rect blit.
  float alpha = clamp(darkOcean * seaEnergy, 0.0, 1.0);
  fragColor = vec4(uTintRgb * alpha, alpha);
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
    readonly uIsLight: WebGLUniformLocation | null;
    readonly uTintRgb: WebGLUniformLocation | null;
  };
}

interface SurfaceEntry {
  readonly el: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  kind: WaveSurfaceKind;
  lastTransform: string;
  lastHeightStyle: string;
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
      uIsLight: gl.getUniformLocation(program, "uIsLight"),
      uTintRgb: gl.getUniformLocation(program, "uTintRgb"),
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
 * Draws discrete non-overlapping document-locked wave ribbons onto the fallback
 * 2D buffer so waves scroll 1:1 with content when WebGL2 is unavailable or lost.
 */
function drawCanvas2dFallbackField(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vpH: number,
  signal: SeascapeWaveSignal,
  scrollY: number,
  polarity: "light" | "dark",
): void {
  ctx.clearRect(0, 0, w, h);
  const [r, g, b] = SEASCAPE_BACKDROP_TINT_RGB[polarity];
  const winH = vpH + 2 * OVERSCAN_PX;
  const pxToBufY = h / Math.max(1, winH);
  const spacingCss = 32;
  const docTop = scrollY - OVERSCAN_PX;
  const docBottom = scrollY + vpH + OVERSCAN_PX;
  const firstBand = Math.floor(docTop / spacingCss) - 1;
  const lastBand = Math.ceil(docBottom / spacingCss) + 1;
  const yawShift = Math.sin((signal.cameraYawDeg * Math.PI) / 180) * w * 0.08;
  const t = signal.simTimeSec * 0.42;

  for (let band = firstBand; band <= lastBand; band += 1) {
    const bandDocY = band * spacingCss;
    const baseY = (bandDocY - docTop) * pxToBufY;
    const thickness = spacingCss * 0.44 * pxToBufY;
    const amp = 4.2 * pxToBufY * Math.min(1.6, signal.swell);
    const freq = 0.017 * (0.8 + 0.25 * signal.turbulence);
    const phase = t * 0.9 * signal.windDirX + band * 1.45;
    const bandAlpha = polarity === "light" ? 0.68 : 0.6;

    const steps = 32;
    const topPts: number[] = new Array(steps + 1);
    for (let s = 0; s <= steps; s += 1) {
      const x = (s / steps) * w;
      topPts[s] =
        baseY +
        Math.sin((x + yawShift) * freq + phase) * amp +
        Math.sin((x - yawShift) * freq * 1.73 - phase * 1.28) * amp * 0.45;
    }

    ctx.beginPath();
    ctx.moveTo(0, topPts[0]!);
    for (let s = 1; s <= steps; s += 1) {
      ctx.lineTo((s / steps) * w, topPts[s]!);
    }
    for (let s = steps; s >= 0; s -= 1) {
      ctx.lineTo((s / steps) * w, topPts[s]! + thickness);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${bandAlpha.toFixed(4)})`;
    ctx.fill();
  }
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
      powerPreference: "low-power",
    });

    let glLost = false;
    let pipeline: GlPipeline | null = gl ? createGlPipeline(gl) : null;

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

    const surfaces = new Map<HTMLElement, SurfaceEntry>();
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

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      el.appendChild(canvas);
      surfaces.set(el, {
        el,
        canvas,
        ctx,
        kind,
        lastTransform: "",
        lastHeightStyle: "100%",
      });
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
      const scale = Math.min(window.devicePixelRatio || 1, 1.0) * PIXEL_DENSITY;
      const winH = vpH + 2 * OVERSCAN_PX;
      const glW = Math.min(MAX_GL_W, Math.max(128, Math.round(vpW * scale)));
      const glH = Math.min(MAX_GL_H, Math.max(128, Math.round(winH * scale)));
      return { glW, glH, scale };
    };

    const drawSourceField = (
      signal: SeascapeWaveSignal,
      scrollY: number,
      vpW: number,
      vpH: number,
      glW: number,
      glH: number,
    ): HTMLCanvasElement | null => {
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
        gl.uniform1f(uniforms.uIsLight, polarity === "light" ? 1 : 0);
        gl.uniform3f(uniforms.uTintRgb, tr / 255, tg / 255, tb / 255);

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
      drawCanvas2dFallbackField(fb.ctx, glW, glH, vpH, signal, scrollY, polarity);
      return fb.canvas;
    };

    const paint = (signal: SeascapeWaveSignal) => {
      if (disposed) return;
      if (dirtySurfaces) scanSurfaces();
      if (surfaces.size === 0) return;

      const vpW = window.innerWidth;
      const vpH = window.innerHeight;
      if (vpW <= 0 || vpH <= 0) return;
      const scrollY = window.scrollY;
      const { glW, glH, scale } = computeBufferSize(vpW, vpH);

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

      if (visible.length === 0) return;

      // Single WebGL2 draw call (or 2D fallback pass) for the entire viewport.
      const activeSource = drawSourceField(signal, scrollY, vpW, vpH, glW, glH);
      if (!activeSource) return;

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

        const cw = Math.min(MAX_GL_W, Math.max(64, Math.round(rectW * scale)));
        const ch = Math.min(MAX_GL_H, Math.max(24, Math.round(slice.sliceHeightPx * scale)));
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
    };

    let scheduledOneShot = 0;
    const schedulePaint = () => {
      if (disposed || !reducedMotion || scheduledOneShot) return;
      scheduledOneShot = requestAnimationFrame(() => {
        scheduledOneShot = 0;
        paint(getSeascapeWaveSignal());
      });
    };

    let rafId = 0;
    let lastNow = performance.now();
    const startLoop = () => {
      if (disposed || reducedMotion || rafId) return;
      lastNow = performance.now();
      const tick = (now: number) => {
        if (disposed || reducedMotion) {
          rafId = 0;
          return;
        }
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(Math.max(now - lastNow, 1), 50);
        lastNow = now;
        if (document.hidden) return;
        const signal = stepSharedSeascapeClock(dtMs, now);
        paint(signal);
      };
      rafId = requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onViewportChange = () => schedulePaint();
    const syncMotionMode = (nextReduced: boolean) => {
      reducedMotion = nextReduced;
      if (reducedMotion) {
        stopLoop();
        window.addEventListener("scroll", onViewportChange, { passive: true });
        window.addEventListener("resize", onViewportChange, { passive: true });
        paint(getSeascapeWaveSignal());
      } else {
        window.removeEventListener("scroll", onViewportChange);
        window.removeEventListener("resize", onViewportChange);
        startLoop();
      }
    };

    scanSurfaces();
    paint(getSeascapeWaveSignal());
    syncMotionMode(reducedMotion);

    const domObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver((records) => {
            for (let i = 0; i < records.length; i += 1) {
              const rec = records[i];
              if (!rec || isSelfWaveMutation(rec)) continue;
              dirtySurfaces = true;
              schedulePaint();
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
        paint(getSeascapeWaveSignal());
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

    const unsubscribe = subscribeSeascapeWaveSignal((sig) => {
      paint(sig);
    });

    const onContextLost = (e: Event) => {
      e.preventDefault();
      glLost = true;
      pipeline = null;
      paint(getSeascapeWaveSignal());
    };
    const onContextRestored = () => {
      glLost = false;
      pipeline = gl ? createGlPipeline(gl) : null;
      paint(getSeascapeWaveSignal());
    };
    glCanvas.addEventListener("webglcontextlost", onContextLost);
    glCanvas.addEventListener("webglcontextrestored", onContextRestored);

    return () => {
      disposed = true;
      stopLoop();
      cancelAnimationFrame(scheduledOneShot);
      domObserver?.disconnect();
      themeObserver?.disconnect();
      colorSchemeMql?.removeEventListener?.("change", onThemeChange);
      reducedMotionMql?.removeEventListener?.("change", onReducedMotionChange);
      window.removeEventListener("scroll", onViewportChange);
      window.removeEventListener("resize", onViewportChange);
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
