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
const PIXEL_DENSITY = 0.68;
const MAX_GL_W = 960;
const MAX_GL_H = 680;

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

uniform vec2 uRes;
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
  // vUv.y = 0 at bottom edge of overscanned viewport, 1 at top edge.
  float aspect = uRes.x / max(uRes.y, 1.0);
  float yFromBottom = clamp(vUv.y, 0.0, 1.0);

  // Oblique grazing view over the canonical @vaportown/seascape ocean plane:
  // foreground swells roll cleanly across lower panels & footer while distant
  // wave trains foreshorten naturally upward toward the hero and top bar.
  float pitchScale = mix(0.86, 1.24, clamp((uPitchRad - 0.07) / 0.35, 0.0, 1.0));
  float nearZ = 10.5;
  float farZ = 108.0 * pitchScale;
  float depth = mix(nearZ, farZ, pow(yFromBottom, 1.38));

  float xCenter = (vUv.x - 0.5) * aspect * 1.48;
  float yawShift = sin(uYawRad) * depth * 0.42;
  // Glide smoothly across the continuous ocean field as the visitor scrolls.
  float scrollDrift = uScrollPx * 0.028;
  vec2 xz = vec2(xCenter * depth * 0.52 + yawShift, -depth - scrollDrift);

  // Couple gentle azimuthal rotation to live 3D Seascape camera yaw.
  float cy = cos(uYawRad * 0.55);
  float sy = sin(uYawRad * 0.55);
  xz = mat2(cy, -sy, sy, cy) * xz;

  vec2 wDir = normalize(uWindDir + vec2(1e-5, 0.0));
  float detailAtten = clamp(1.18 - yFromBottom * 0.58, 0.28, 1.0);

  // Evaluate canonical Pacific swells + Beaufort chop + micro-capillary ripples.
  float swellAmp = clamp(uSwell, 0.22, 2.2);
  float turb = clamp(uTurb, 0.14, 2.0);
  float h0 = oceanWaveHeight(xz, uTime, detailAtten, wDir, swellAmp, turb);
  float eps = mix(0.32, 0.85, yFromBottom);
  float hx = oceanWaveHeight(xz + vec2(eps, 0.0), uTime, detailAtten, wDir, swellAmp, turb);
  float hz = oceanWaveHeight(xz + vec2(0.0, eps), uTime, detailAtten, wDir, swellAmp, turb);

  vec2 slope = vec2((hx - h0) / eps, (hz - h0) / eps);

  // Concentric raindrop capillary impact ripples when the 3D scene has drizzle/rain.
  float rainCrest = 0.0;
  if (uRain > 0.02) {
    vec3 r1 = rainRings(xz * 0.32, uTime * 1.15);
    vec3 r2 = rainRings(xz * 0.56 + vec2(11.3, 4.7), uTime * 1.45 + 3.1);
    slope += (r1.xy * 0.28 + r2.xy * 0.18) * uRain * detailAtten;
    rainCrest = (r1.z * 0.65 + r2.z * 0.35) * uRain;
  }

  // Fine wind-driven capillary cat's-paws so every surface shimmers like liquid water.
  vec2 capUv = xz * 0.42 - wDir * (uTime * (0.52 + uWindSpeed * 0.055));
  float capA = noise2D(capUv * 1.65);
  float capB = noise2D(capUv * 3.1 + vec2(capA * 0.85, -capA * 0.65));
  slope += vec2(capA - 0.5, capB - 0.5) * (0.18 + 0.14 * turb) * detailAtten;

  vec3 N = normalize(vec3(-slope.x * 1.85, 1.0, -slope.y * 1.85));
  vec3 V = normalize(vec3(-xCenter * 0.26, mix(0.24, 0.40, 1.0 - yFromBottom), 1.0));

  // Diurnal directional light vector synced to the 3D scene's real sun/moon azimuth & elevation.
  float effElev = mix(max(uSunElev, 0.14), 0.34, uNight);
  vec3 L = normalize(vec3(
    sin(uSunAzimuth) * cos(effElev),
    sin(effElev),
    -cos(uSunAzimuth) * cos(effElev)
  ));

  // Extract strictly the dark part of the ocean:
  // 1. Wave troughs (lower water elevation)
  // 2. Leeward wave-back self-shadowing (slopes turned away from sun/moon)
  // 3. Deep-water body absorption (inverse rough-sea Fresnel where glare drops away)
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

  // Carve crisp dark ocean ribbons so crests open cleanly to each surface's native tone
  // while troughs and wave-backs form unmistakable rippling dark water bands.
  // In light mode, sharpen the wave-ribbon transfer curve so troughs reach full calibrated
  // alpha (rather than sitting at faint mid-gray) while keeping crests pure surface background.
  float loEdge = mix(0.26, 0.22, uIsLight);
  float hiEdge = mix(0.80, 0.62, uIsLight);
  darkOcean = smoothstep(loEdge, hiEdge, darkOcean);
  darkOcean = mix(darkOcean, pow(darkOcean, 0.72), uIsLight);

  float seaEnergy = clamp(0.88 + 0.12 * (turb - 0.5) + 0.10 * uNight, 0.82, 1.0);
  seaEnergy = mix(seaEnergy, clamp(seaEnergy * 1.10, 0.94, 1.0), uIsLight);
  float edgeX = 1.0 - mix(0.06, 0.03, uIsLight) * pow(abs(vUv.x - 0.5) * 2.0, 2.4);
  float vertMask = mix(1.00, mix(0.78, 0.92, uIsLight), smoothstep(0.04, 0.98, yFromBottom));

  // Output premultiplied normalized alpha in [0, 1]; each surface applies its calibrated
  // WCAG-verified maxAlpha via Canvas2D globalAlpha during the sub-rect blit.
  float alpha = clamp(darkOcean * seaEnergy * edgeX * vertMask, 0.0, 1.0);
  fragColor = vec4(uTintRgb * alpha, alpha);
}
`;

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

function drawCanvas2dFallbackField(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  signal: SeascapeWaveSignal,
  scrollY: number,
  polarity: "light" | "dark",
): void {
  ctx.clearRect(0, 0, w, h);
  const [r, g, b] = SEASCAPE_BACKDROP_TINT_RGB[polarity];
  const rows = 18;
  const yawShift = Math.sin((signal.cameraYawDeg * Math.PI) / 180) * w * 0.08;
  const scrollPhase = scrollY * 0.004;
  const t = signal.simTimeSec;

  for (let i = 0; i < rows; i += 1) {
    const frac = i / Math.max(1, rows - 1);
    const baseY = h * (0.04 + frac * 0.96);
    const amp = 10 * (0.45 + 0.55 * frac) * Math.min(1.6, signal.swell);
    const freq = (0.008 + 0.004 * (1 - frac)) * (0.8 + 0.25 * signal.turbulence);
    const phase = t * (0.95 + 0.06 * i) * signal.windDirX + i * 1.45 + scrollPhase;
    const bandAlpha =
      polarity === "light" ? (0.36 + 0.44 * frac) * 0.72 : (0.22 + 0.34 * frac) * 0.55;

    ctx.beginPath();
    ctx.moveTo(0, baseY);
    const steps = 32;
    for (let s = 0; s <= steps; s += 1) {
      const x = (s / steps) * w;
      const y =
        baseY +
        Math.sin((x + yawShift) * freq + phase) * amp +
        Math.sin((x - yawShift) * freq * 1.73 - phase * 1.28) * amp * 0.45;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${bandAlpha.toFixed(4)})`;
    ctx.fill();
  }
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
    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    const sourceCanvas = document.createElement("canvas");
    const gl = sourceCanvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    });

    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let vbo: WebGLBuffer | null = null;
    let uniforms: {
      uRes: WebGLUniformLocation | null;
      uTime: WebGLUniformLocation | null;
      uScrollPx: WebGLUniformLocation | null;
      uWindDir: WebGLUniformLocation | null;
      uWindSpeed: WebGLUniformLocation | null;
      uSwell: WebGLUniformLocation | null;
      uTurb: WebGLUniformLocation | null;
      uRain: WebGLUniformLocation | null;
      uCloud: WebGLUniformLocation | null;
      uSunElev: WebGLUniformLocation | null;
      uSunAzimuth: WebGLUniformLocation | null;
      uNight: WebGLUniformLocation | null;
      uYawRad: WebGLUniformLocation | null;
      uPitchRad: WebGLUniformLocation | null;
      uIsLight: WebGLUniformLocation | null;
      uTintRgb: WebGLUniformLocation | null;
    } | null = null;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (vs && fs) {
        const prog = gl.createProgram();
        if (prog) {
          gl.attachShader(prog, vs);
          gl.attachShader(prog, fs);
          gl.linkProgram(prog);
          if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            program = prog;
            vao = gl.createVertexArray();
            vbo = gl.createBuffer();
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
              gl.STATIC_DRAW,
            );
            const loc = gl.getAttribLocation(prog, "aPos");
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
            gl.bindVertexArray(null);
            uniforms = {
              uRes: gl.getUniformLocation(prog, "uRes"),
              uTime: gl.getUniformLocation(prog, "uTime"),
              uScrollPx: gl.getUniformLocation(prog, "uScrollPx"),
              uWindDir: gl.getUniformLocation(prog, "uWindDir"),
              uWindSpeed: gl.getUniformLocation(prog, "uWindSpeed"),
              uSwell: gl.getUniformLocation(prog, "uSwell"),
              uTurb: gl.getUniformLocation(prog, "uTurb"),
              uRain: gl.getUniformLocation(prog, "uRain"),
              uCloud: gl.getUniformLocation(prog, "uCloud"),
              uSunElev: gl.getUniformLocation(prog, "uSunElev"),
              uSunAzimuth: gl.getUniformLocation(prog, "uSunAzimuth"),
              uNight: gl.getUniformLocation(prog, "uNight"),
              uYawRad: gl.getUniformLocation(prog, "uYawRad"),
              uPitchRad: gl.getUniformLocation(prog, "uPitchRad"),
              uIsLight: gl.getUniformLocation(prog, "uIsLight"),
              uTintRgb: gl.getUniformLocation(prog, "uTintRgb"),
            };
          } else {
            gl.deleteProgram(prog);
          }
        }
      }
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    }

    const sourceCtx2d = !program ? sourceCanvas.getContext("2d") : null;
    if (!program && !sourceCtx2d) return;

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
        if (!el.isConnected || el.hasAttribute("data-no-waves")) {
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

    const syncSourceSize = (vpW: number, vpH: number) => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.0) * PIXEL_DENSITY;
      const winH = vpH + 2 * OVERSCAN_PX;
      const glW = Math.min(MAX_GL_W, Math.max(128, Math.round(vpW * scale)));
      const glH = Math.min(MAX_GL_H, Math.max(128, Math.round(winH * scale)));
      if (sourceCanvas.width !== glW || sourceCanvas.height !== glH) {
        sourceCanvas.width = glW;
        sourceCanvas.height = glH;
      }
      return { glW, glH, scale };
    };

    const drawSourceField = (signal: SeascapeWaveSignal, scrollY: number) => {
      if (gl && program && vao && uniforms) {
        gl.viewport(0, 0, sourceCanvas.width, sourceCanvas.height);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindVertexArray(vao);

        const [tr, tg, tb] = SEASCAPE_BACKDROP_TINT_RGB[polarity];
        gl.uniform2f(uniforms.uRes, sourceCanvas.width, sourceCanvas.height);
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
      } else if (sourceCtx2d) {
        drawCanvas2dFallbackField(
          sourceCtx2d,
          sourceCanvas.width,
          sourceCanvas.height,
          signal,
          scrollY,
          polarity,
        );
      }
    };

    const paint = (signal: SeascapeWaveSignal) => {
      if (disposed) return;
      if (dirtySurfaces) scanSurfaces();
      if (surfaces.size === 0) return;

      const vpW = window.innerWidth;
      const vpH = window.innerHeight;
      if (vpW <= 0 || vpH <= 0) return;
      const scrollY = window.scrollY;
      const { glW, glH, scale } = syncSourceSize(vpW, vpH);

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

      // Single WebGL2 draw call for the entire viewport.
      drawSourceField(signal, scrollY);

      // Blit each visible surface's exact sub-rectangle.
      for (let i = 0; i < visible.length; i += 1) {
        const { entry, rectW, slice } = visible[i]!;
        const { canvas, ctx } = entry;

        const nextTransform = slice.coversFullHeight
          ? ""
          : `translate3d(0,${Math.round(slice.sliceTopPx)}px,0)`;
        if (entry.lastTransform !== nextTransform) {
          canvas.style.transform = nextTransform;
          entry.lastTransform = nextTransform;
        }

        const nextHeight = slice.coversFullHeight
          ? "100%"
          : `${Math.ceil(slice.sliceHeightPx)}px`;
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
          sourceCanvas,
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

    scanSurfaces();
    paint(getSeascapeWaveSignal());

    const domObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver((records) => {
            for (let i = 0; i < records.length; i += 1) {
              const rec = records[i];
              if (!rec) continue;
              // Ignore our own injected wave canvases to prevent observer feedback loops.
              if (
                rec.addedNodes.length === 1 &&
                rec.removedNodes.length === 0 &&
                (rec.addedNodes[0] as HTMLElement | undefined)?.dataset?.seascapeWave === "1"
              ) {
                continue;
              }
              dirtySurfaces = true;
              schedulePaint();
              break;
            }
          })
        : null;
    domObserver?.observe(document.body, { childList: true, subtree: true });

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

    const mql =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    mql?.addEventListener?.("change", onThemeChange);

    const onViewportChange = () => schedulePaint();
    if (reducedMotion) {
      window.addEventListener("scroll", onViewportChange, { passive: true });
      window.addEventListener("resize", onViewportChange, { passive: true });
    }

    const unsubscribe = subscribeSeascapeWaveSignal((sig) => {
      paint(sig);
    });

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    sourceCanvas.addEventListener("webglcontextlost", onContextLost);

    let rafId = 0;
    let lastNow = performance.now();
    if (!reducedMotion) {
      const tick = (now: number) => {
        if (disposed) return;
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(Math.max(now - lastNow, 1), 50);
        lastNow = now;
        if (document.hidden) return;
        const signal = stepSharedSeascapeClock(dtMs, now);
        paint(signal);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(scheduledOneShot);
      domObserver?.disconnect();
      themeObserver?.disconnect();
      mql?.removeEventListener?.("change", onThemeChange);
      if (reducedMotion) {
        window.removeEventListener("scroll", onViewportChange);
        window.removeEventListener("resize", onViewportChange);
      }
      unsubscribe();
      sourceCanvas.removeEventListener("webglcontextlost", onContextLost);
      for (const entry of surfaces.values()) {
        entry.canvas.remove();
      }
      surfaces.clear();
      if (gl) {
        if (vao) gl.deleteVertexArray(vao);
        if (vbo) gl.deleteBuffer(vbo);
        if (program) gl.deleteProgram(program);
      }
    };
  }, []);

  return null;
}

export default SeascapeWaveField;
