// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef } from "react";
import {
  PACIFIC_WAVE_HEIGHT_GLSL,
  RAIN_RINGS_GLSL,
  WATER_NOISE_AND_TONEMAP_GLSL,
  WATER_OPTICS_GLSL,
} from "@vaportown/seascape";
import {
  SEASCAPE_BACKDROP_MAX_ALPHA,
  SEASCAPE_BACKDROP_TINT_RGB,
  getSeascapeWaveSignal,
  stepSharedSeascapeClock,
  subscribeSeascapeWaveSignal,
  type SeascapeWaveSignal,
} from "../lib/seascape-wave-bus";

export type WaveBackdropVariant = "hero" | "footer";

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
uniform float uVariant; // 0.0 = hero, 1.0 = footer
uniform float uMaxAlpha;
uniform vec3 uTintRgb;

${WATER_NOISE_AND_TONEMAP_GLSL}
${PACIFIC_WAVE_HEIGHT_GLSL}
${RAIN_RINGS_GLSL}
${WATER_OPTICS_GLSL}

void main() {
  // vUv.y = 0 at bottom edge, 1 at top edge.
  float aspect = uRes.x / max(uRes.y, 1.0);
  float isFooter = uVariant;

  // Cast a grazing oblique view over the canonical @vaportown/seascape ocean plane
  // so multiple wave trains foreshorten naturally upward and pan smoothly with 3D camera yaw.
  float yFromBottom = clamp(vUv.y, 0.0, 1.0);
  float pitchScale = mix(0.86, 1.24, clamp((uPitchRad - 0.07) / 0.35, 0.0, 1.0));
  float nearZ = mix(14.0, 8.5, isFooter);
  float farZ = mix(118.0, 38.0, isFooter) * pitchScale;
  float depth = mix(nearZ, farZ, pow(yFromBottom, mix(1.42, 1.18, isFooter)));

  float spreadX = mix(1.55, 0.72, isFooter);
  float xCenter = (vUv.x - 0.5) * aspect * spreadX;
  // Subtle camera-yaw lateral drift & perspective rotation coupled to the 3D scene.
  float yawShift = sin(uYawRad) * depth * 0.42;
  vec2 xz = vec2(xCenter * depth * 0.54 + yawShift, -depth);

  // Rotate slightly with camera yaw so dragging the 3D scene gently turns the wave field.
  float cy = cos(uYawRad * 0.55);
  float sy = sin(uYawRad * 0.55);
  xz = mat2(cy, -sy, sy, cy) * xz;

  vec2 wDir = normalize(uWindDir + vec2(1e-5, 0.0));
  float detailAtten = clamp(1.18 - yFromBottom * 0.65, 0.22, 1.0);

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

  // Fine wind-driven capillary cat's-paws so the dark layer shimmers like real water.
  float capScale = mix(0.34, 0.62, isFooter);
  vec2 capUv = xz * capScale - wDir * (uTime * (0.52 + uWindSpeed * 0.055));
  float capA = noise2D(capUv * 1.65);
  float capB = noise2D(capUv * 3.1 + vec2(capA * 0.85, -capA * 0.65));
  slope += vec2(capA - 0.5, capB - 0.5) * (0.18 + 0.14 * turb) * detailAtten;

  vec3 N = normalize(vec3(-slope.x * 1.85, 1.0, -slope.y * 1.85));
  vec3 V = normalize(vec3(-xCenter * 0.28, mix(0.24, 0.40, 1.0 - yFromBottom), 1.0));

  // Diurnal directional light vector synced to the 3D scene's real sun/moon azimuth & elevation.
  float effElev = mix(max(uSunElev, 0.14), 0.34, uNight);
  vec3 L = normalize(vec3(
    sin(uSunAzimuth) * cos(effElev),
    sin(effElev),
    -cos(uSunAzimuth) * cos(effElev)
  ));

  // Extract strictly "the dark part of the ocean":
  // 1. Wave troughs (lower water elevation)
  // 2. Leeward wave-back self-shadowing (slopes turned away from the sun/moon)
  // 3. Deep-water body absorption (inverse rough-sea Fresnel where glare drops away)
  float meanH = 0.72 * swellAmp + 0.18 * turb;
  float trough = smoothstep(meanH + 0.34 * swellAmp, meanH - 0.38 * swellAmp, h0);

  float NdotL = dot(N, L);
  float lightContrast = mix(1.0, 0.62, uCloud * 0.70);
  float leeBack = smoothstep(0.36, -0.28, NdotL) * lightContrast;

  float sigma = 0.04 + 0.015 * sqrt(max(uWindSpeed, 0.5));
  float fresnel = roughSeaFresnel(max(dot(N, V), 0.02), sigma);
  float deepBody = clamp(1.0 - fresnel * 1.25, 0.0, 1.0);

  // Crisp dark wave-back ridges & capillary facets give unmistakable liquid-wave articulation.
  float ridgeLine = smoothstep(0.18, 0.66, length(slope) * 1.05);
  float rippleDetail = smoothstep(0.28, 0.80, capB) * 0.26 + rainCrest * 0.32;

  // Combine into an organic dark-water silhouette density in [0, 1].
  float darkOcean = clamp(
    trough * 0.44 +
    leeBack * 0.38 +
    deepBody * ridgeLine * 0.30 +
    rippleDetail * (0.42 + 0.58 * trough),
    0.0,
    1.0
  );

  // Carve crisp dark ocean ribbons so crests open cleanly to the panel's native background
  // while troughs and wave-backs form unmistakable rippling dark water bands.
  darkOcean = smoothstep(0.26, 0.80, darkOcean);

  // Diurnal & storm mood modulation (slightly richer in rough seas and low-sun/night light).
  float seaEnergy = clamp(0.88 + 0.12 * (turb - 0.5) + 0.10 * uNight, 0.82, 1.0);

  // Soft vertical composition mask:
  // - Hero: ripples remain clearly legible across the entire rounded-rect card,
  //   deepening gently from upper-left copy into the full-width lower water plane.
  // - Footer: ripples roll visibly across the entire strip and deepen slightly toward the
  //   bottom edge where the live 3D Seascape begins directly below.
  float edgeX = 1.0 - 0.10 * pow(abs(vUv.x - 0.5) * 2.0, 2.4);
  float vertMask = mix(
    mix(1.00, 0.62, smoothstep(0.06, 0.96, yFromBottom)),
    mix(1.00, 0.72, smoothstep(0.0, 1.0, yFromBottom)),
    isFooter
  );

  float alpha = clamp(darkOcean * seaEnergy * edgeX * vertMask, 0.0, 1.0) * uMaxAlpha;
  fragColor = vec4(uTintRgb, alpha);
}
`;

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

function drawCanvas2dFallback(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  signal: SeascapeWaveSignal,
  variant: WaveBackdropVariant,
  polarity: "light" | "dark",
): void {
  ctx.clearRect(0, 0, w, h);
  const [r, g, b] = SEASCAPE_BACKDROP_TINT_RGB[polarity];
  const maxAlpha = SEASCAPE_BACKDROP_MAX_ALPHA[variant][polarity];
  const rows = variant === "footer" ? 9 : 16;
  const yawShift = Math.sin((signal.cameraYawDeg * Math.PI) / 180) * w * 0.08;
  const t = signal.simTimeSec;

  for (let i = 0; i < rows; i += 1) {
    const frac = i / Math.max(1, rows - 1);
    const baseY = h * (0.14 + frac * 0.88);
    const amp = (variant === "footer" ? 5.5 : 11) * (0.45 + 0.55 * frac) * Math.min(1.6, signal.swell);
    const freq = (0.0085 + 0.004 * (1 - frac)) * (0.8 + 0.25 * signal.turbulence);
    const phase = t * (0.95 + 0.35 * i * 0.18) * signal.windDirX + i * 1.45;
    const bandAlpha = maxAlpha * (0.28 + 0.42 * frac) * 0.55;

    ctx.beginPath();
    ctx.moveTo(0, baseY);
    const steps = 28;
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

export function SeascapeWaveBackdrop({
  variant,
}: {
  readonly variant: WaveBackdropVariant;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let inViewport = true;
    let polarity: "light" | "dark" = resolveDocumentPolarity();
    const reducedMotion =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

    // Try WebGL2 first; gracefully degrade to Canvas 2D if unavailable.
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
    });

    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let vbo: WebGLBuffer | null = null;
    let uniforms: {
      uRes: WebGLUniformLocation | null;
      uTime: WebGLUniformLocation | null;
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
      uVariant: WebGLUniformLocation | null;
      uMaxAlpha: WebGLUniformLocation | null;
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
              uVariant: gl.getUniformLocation(prog, "uVariant"),
              uMaxAlpha: gl.getUniformLocation(prog, "uMaxAlpha"),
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

    const ctx2d = !program ? canvas.getContext("2d") : null;
    if (!program && !ctx2d) return;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(64, Math.round(rect.width || 640));
      const cssH = Math.max(32, Math.round(rect.height || (variant === "footer" ? 64 : 360)));
      // Smooth wave shadow ripples look crisp at ~0.75x pixel density with minimal GPU cost.
      const scale = Math.min(window.devicePixelRatio || 1, 1.0) * 0.75;
      const pw = Math.min(960, Math.max(64, Math.round(cssW * scale)));
      const ph = Math.min(640, Math.max(32, Math.round(cssH * scale)));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
    };

    const draw = (signal: SeascapeWaveSignal) => {
      if (disposed) return;
      if (gl && program && vao && uniforms) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(program);
        gl.bindVertexArray(vao);

        const [tr, tg, tb] = SEASCAPE_BACKDROP_TINT_RGB[polarity];
        gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
        gl.uniform1f(uniforms.uTime, signal.simTimeSec);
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
        gl.uniform1f(uniforms.uVariant, variant === "footer" ? 1 : 0);
        gl.uniform1f(uniforms.uMaxAlpha, SEASCAPE_BACKDROP_MAX_ALPHA[variant][polarity]);
        gl.uniform3f(uniforms.uTintRgb, tr / 255, tg / 255, tb / 255);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindVertexArray(null);
      } else if (ctx2d) {
        drawCanvas2dFallback(ctx2d, canvas.width, canvas.height, signal, variant, polarity);
      }
    };

    syncSize();
    draw(getSeascapeWaveSignal());

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            syncSize();
            draw(getSeascapeWaveSignal());
          })
        : null;
    ro?.observe(canvas);

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              inViewport = entries[0]?.isIntersecting ?? true;
              if (inViewport) draw(getSeascapeWaveSignal());
            },
            { rootMargin: "120px 0px" },
          )
        : null;
    io?.observe(canvas);

    const onThemeChange = () => {
      const next = resolveDocumentPolarity();
      if (next !== polarity) {
        polarity = next;
        draw(getSeascapeWaveSignal());
      }
    };

    const mo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(onThemeChange)
        : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-palette"],
    });

    const mql =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    mql?.addEventListener?.("change", onThemeChange);

    // Repaint immediately whenever the 3D Seascape controls change (even in reduced motion).
    const unsubscribe = subscribeSeascapeWaveSignal((sig) => {
      if (inViewport) draw(sig);
    });

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    let rafId = 0;
    let lastNow = performance.now();
    if (!reducedMotion) {
      const tick = (now: number) => {
        if (disposed) return;
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(Math.max(now - lastNow, 1), 50);
        lastNow = now;
        if (!inViewport || document.hidden) return;
        const signal = stepSharedSeascapeClock(dtMs, now);
        draw(signal);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      io?.disconnect();
      mo?.disconnect();
      mql?.removeEventListener?.("change", onThemeChange);
      unsubscribe();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      if (gl) {
        if (vao) gl.deleteVertexArray(vao);
        if (vbo) gl.deleteBuffer(vbo);
        if (program) gl.deleteProgram(program);
      }
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      className="seascape-wave-backdrop"
      data-wave-variant={variant}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        display: "block",
        borderRadius: "inherit",
      }}
    />
  );
}

export default SeascapeWaveBackdrop;
