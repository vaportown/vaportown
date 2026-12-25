// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { waterReflectance } from "../../lib/ocean-optics";
import { useEffect, useMemo, useRef, useState } from "react";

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

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function sampleWaveHeight(x: number, z: number, t: number, swell: number, wind: number, detail: number): number {
  const p1 = x * 0.076 + z * 0.032 - t * 0.9;
  const p2 = -x * 0.048 + z * 0.118 - t * 1.15;
  const p3 = x * 0.145 + z * 0.132 - t * 1.45;
  let h =
    Math.pow(0.5 + 0.5 * Math.sin(p1 + 0.45 * Math.sin(z * 0.05)), 1.65) * 0.92 * swell +
    Math.pow(0.5 + 0.5 * Math.sin(p2), 1.5) * 0.44 * swell +
    (0.5 + 0.5 * Math.sin(p3)) * 0.24 * wind;
  if (detail > 0.02) {
    const chop =
      Math.sin(x * 0.46 + z * 0.34 - t * 2.1) * 0.11 +
      Math.sin(-x * 0.72 + z * 0.61 - t * 2.7) * 0.065;
    h += chop * wind * detail;
  }
  return h;
}

function aces(x: number): number {
  const v = Math.max(0, x);
  return clamp01((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14));
}

function skyRgb(
  upT: number,
  sunAz: number,
  sunEl: number,
  cloud: number,
  storm: number,
): [number, number, number] {
  const day = smoothstep(0.08, 0.34, sunEl);
  const night = smoothstep(0.01, -0.14, sunEl);
  const blueHour = smoothstep(-0.14, -0.025, sunEl) * (1 - smoothstep(-0.02, 0.045, sunEl));

  const dayR = mix(mix(0.44, 0.68, sunAz), 0.06, smoothstep(0.02, 0.7, upT));
  const dayG = mix(mix(0.68, 0.84, sunAz), 0.22, smoothstep(0.02, 0.7, upT));
  const dayB = mix(mix(0.88, 0.96, sunAz), 0.56, smoothstep(0.02, 0.7, upT));

  const goldR = mix(mix(0.38, 1.32, sunAz), 0.09, smoothstep(0.02, 0.8, upT));
  const goldG = mix(mix(0.30, 0.60, sunAz), 0.14, smoothstep(0.02, 0.8, upT));
  const goldB = mix(mix(0.42, 0.26, sunAz), 0.28, smoothstep(0.02, 0.8, upT));

  const bhR = mix(mix(0.16, 0.82, sunAz), 0.022, smoothstep(0.01, 0.7, upT));
  const bhG = mix(mix(0.26, 0.45, sunAz), 0.085, smoothstep(0.01, 0.7, upT));
  const bhB = mix(mix(0.50, 0.36, sunAz), 0.30, smoothstep(0.01, 0.7, upT));

  const nightR = mix(0.018, 0.006, smoothstep(0, 0.6, upT));
  const nightG = mix(0.030, 0.012, smoothstep(0, 0.6, upT));
  const nightB = mix(0.062, 0.028, smoothstep(0, 0.6, upT));

  const t1 = smoothstep(-0.18, -0.025, sunEl);
  const t2 = smoothstep(-0.02, 0.065, sunEl);
  const t3 = smoothstep(0.12, 0.38, sunEl);

  let r = mix(mix(mix(nightR, bhR, t1), goldR, t2), dayR, t3);
  let g = mix(mix(mix(nightG, bhG, t1), goldG, t2), dayG, t3);
  let b = mix(mix(mix(nightB, bhB, t1), goldB, t2), dayB, t3);

  r = mix(r, bhR, blueHour * 0.55);
  g = mix(g, bhG, blueHour * 0.55);
  b = mix(b, bhB, blueHour * 0.55);

  const overcast = clamp01(storm * 0.85 + cloud * 0.25);
  const stormL = mix(0.14, 0.05, upT);
  r = mix(r, stormL * 0.9, overcast * 0.75);
  g = mix(g, stormL * 1.0, overcast * 0.75);
  b = mix(b, stormL * 1.18, overcast * 0.75);

  return [r, g, b];
}

function Ocean2DCanvas({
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
  const renderRef = useRef<(() => void) | null>(null);
  const simTimeRef = useRef<number>(1.6);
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
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 220;
    const H = 110;
    canvas.width = W;
    canvas.height = H;
    const img = ctx.createImageData(W, H);
    const data = img.data;

    const renderFrame = () => {
      const simTime = simTimeRef.current;
      const p = paramsRef.current;
      const sunLen = Math.hypot(0.14, p.sunElevation, -0.98);
      const sunX = 0.14 / sunLen;
      const sunY = p.sunElevation / sunLen;
      const sunZ = -0.98 / sunLen;
      const day = smoothstep(0.08, 0.34, sunY);
      const night = smoothstep(0.01, -0.14, sunY);
      const sunVis = smoothstep(-0.04, 0.04, sunY) * (1 - p.storm * 0.72);
      const swell = 1.06 + p.storm * 0.3;
      const horizonRow = Math.floor(H * 0.42);
      const diagSkyDim = mix(0.28, 1.0, smoothstep(2.15, 3.15, p.passMode));
      const [hSkyR, hSkyG, hSkyB] = skyRgb(0.02, 0.62, sunY, p.cloudCover, p.storm);

      for (let py = 0; py < H; py++) {
        const v = 1 - py / (H - 1);
        for (let px = 0; px < W; px++) {
          const u = px / (W - 1);
          const idx = (py * W + px) * 4;
          const sunAz = clamp01(1 - Math.abs(u - 0.54) * 1.4);

          if (py < horizonRow) {
            const upT = clamp01((horizonRow - py) / horizonRow);
            let [r, g, b] = skyRgb(upT, sunAz, sunY, p.cloudCover, p.storm);
            const cloudBand =
              Math.sin(u * 9 + simTime * 0.12) * 0.5 +
              Math.cos(u * 17 - upT * 8 + simTime * 0.08) * 0.5;
            const cloudMask =
              smoothstep(1 - p.cloudCover * 0.9, 1.05 - p.cloudCover * 0.4, 0.5 + 0.5 * cloudBand) *
              smoothstep(0.04, 0.25, upT) *
              (1 - smoothstep(0.65, 1.0, upT));
            const cloudLit = mix(0.22, 1.2, day + (1 - night) * 0.45) * (1 - p.storm * 0.6);
            r = mix(r, cloudLit * mix(1.05, 0.95, day), cloudMask * 0.45);
            g = mix(g, cloudLit * mix(0.75, 0.96, day), cloudMask * 0.45);
            b = mix(b, cloudLit * mix(0.62, 1.0, day), cloudMask * 0.45);

            const dx = (u - 0.54) * 2.0;
            const dy = upT - Math.max(0.04, sunY * 1.35);
            const d2 = dx * dx + dy * dy;
            if (sunVis > 0.01) {
              const halo = Math.exp(-d2 * 18) * 0.55 * sunVis;
              const disk = d2 < 0.0022 ? 1.8 * sunVis : 0;
              r += halo * 1.35 + disk * 1.9;
              g += halo * mix(0.68, 1.12, day) + disk * 1.65;
              b += halo * mix(0.32, 1.02, day) + disk * 1.25;
            }
            data[idx] = Math.round(aces(r * diagSkyDim) * 255);
            data[idx + 1] = Math.round(aces(g * diagSkyDim) * 255);
            data[idx + 2] = Math.round(aces(b * diagSkyDim) * 255);
            data[idx + 3] = 255;
            continue;
          }

          const depthT = (py - horizonRow + 0.5) / (H - horizonRow);
          const dist = Math.min(920, 10.8 / (0.012 + depthT * 0.42));
          const worldX = (u - 0.5) * dist * 1.45;
          const worldZ = -dist;
          const detail = 1 - smoothstep(65, 760, dist);
          const eps = mix(0.28, 2.6, smoothstep(48, 640, dist));

          const hC = sampleWaveHeight(worldX, worldZ, simTime, swell, p.windStrength, detail);
          const hX = sampleWaveHeight(worldX + eps, worldZ, simTime, swell, p.windStrength, detail);
          const hZ = sampleWaveHeight(worldX, worldZ + eps, simTime, swell, p.windStrength, detail);

          const nxRaw = hC - hX;
          const nyRaw = eps * 0.82;
          const nzRaw = hC - hZ;
          const nLen = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;
          const nx = nxRaw / nLen;
          const ny = nyRaw / nLen;
          const nz = nzRaw / nLen;

          const horizonFade = smoothstep(140, 920, dist);
          const vx = -worldX;
          const vy = 10.8;
          const vz = -worldZ;
          const vLen = Math.hypot(vx, vy, vz) || 1;
          const vdx = vx / vLen;
          const vdy = vy / vLen;
          const vdz = vz / vLen;
          const ndv = Math.max(0.001, nx * vdx + ny * vdy + nz * vdz);

          // Pass 0: Grid
          const gx = Math.abs(((worldX * 0.14) % 1 + 1.5) % 1 - 0.5);
          const gz = Math.abs(((worldZ * 0.14) % 1 + 1.5) % 1 - 0.5);
          const wire = (gx < 0.06 || gz < 0.06 ? 1 : 0) * (1 - horizonFade * 0.85);
          const p0r = mix(0.055, 0.22, wire);
          const p0g = mix(0.068, 0.74, wire);
          const p0b = mix(0.082, 0.92, wire);

          // Pass 1: Height heatmap
          const hNorm = clamp01((hC - 0.1) / 1.9);
          const contour = Math.abs(((hC * 3.5) % 1 + 1.5) % 1 - 0.5) < 0.04 ? (1 - horizonFade) * 0.2 : 0;
          const p1r = mix(mix(0.03, 0.11, smoothstep(0, 0.58, hNorm)), 0.95, smoothstep(0.56, 0.92, hNorm)) + contour;
          const p1g = mix(mix(0.07, 0.46, smoothstep(0, 0.58, hNorm)), 0.74, smoothstep(0.56, 0.92, hNorm)) + contour;
          const p1b = mix(mix(0.14, 0.62, smoothstep(0, 0.58, hNorm)), 0.36, smoothstep(0.56, 0.92, hNorm)) + contour;

          // Pass 2: Normals AOV
          const p2r = mix(clamp01(nx * 0.8 + 0.5), 0.24, horizonFade * 0.78);
          const p2g = mix(clamp01(nz * 0.8 + 0.5), 0.27, horizonFade * 0.78);
          const p2b = mix(clamp01(ny * 0.5 + 0.5), 0.42, horizonFade * 0.78);

          // Pass 3: Rough-sea Fresnel + Sky reflection
          const sigma = 0.052 + p.windStrength * 0.048 + horizonFade * 0.045;
          const elevDeg = Math.asin(clamp01(ndv)) * (180 / Math.PI);
          const fres = waterReflectance(elevDeg, sigma);
          const [refR, refG, refB] = skyRgb(clamp01(ny * 0.3 + 0.06), sunAz, sunY, p.cloudCover, p.storm);
          const bodyR = mix(mix(0.012, 0.008, day), 0.004, night);
          const bodyG = mix(mix(0.056, 0.075, day), 0.014, night);
          const bodyB = mix(mix(0.094, 0.155, day), 0.036, night);
          const p3r = aces(mix(mix(bodyR, refR * 0.94, fres), hSkyR * 0.9, horizonFade * 0.88));
          const p3g = aces(mix(mix(bodyG, refG * 0.94, fres), hSkyG * 0.9, horizonFade * 0.88));
          const p3b = aces(mix(mix(bodyB, refB * 0.94, fres), hSkyB * 0.9, horizonFade * 0.88));

          // Pass 4: Beauty (SSS + glint + foam + bioluminescence)
          const hx = vdx + sunX;
          const hy = vdy + sunY;
          const hz = vdz + sunZ;
          const hLen = Math.hypot(hx, hy, hz) || 1;
          const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hLen);
          const glint = Math.pow(ndh, Math.max(12, 95 - p.windStrength * 40)) * sunVis * (1 - horizonFade * 0.4);
          const slopeMag = Math.hypot(nx, nz);
          const foam = smoothstep(0.32, 0.62, slopeMag + (hC - 1.05) * 0.3) * detail * mix(0.35, 0.68, p.storm);
          const bio = smoothstep(0.28, 0.58, slopeMag * 1.4 + (hC - 0.85) * 0.5) * p.bioluminescence * detail;
          const rainSpec = p.rain > 0.05 && ((px * 13 + py * 29 + Math.floor(simTime * 20)) % 47 === 0) ? p.rain * 0.25 : 0;

          let bR = mix(bodyR, refR, fres) + glint * mix(1.75, 1.55, day) + bio * 0.06 + rainSpec;
          let bG = mix(bodyG, refG, fres) + glint * mix(0.95, 1.52, day) + bio * 0.78 + rainSpec;
          let bB = mix(bodyB, refB, fres) + glint * mix(0.42, 1.42, day) + bio * 1.25 + rainSpec;
          const foamC = mix(mix(0.88, 0.92, day), 0.3, night);
          bR = mix(mix(bR, foamC, foam), hSkyR * 0.92, horizonFade * 0.9);
          bG = mix(mix(bG, foamC, foam), hSkyG * 0.92, horizonFade * 0.9);
          bB = mix(mix(bB, foamC, foam), hSkyB * 0.92, horizonFade * 0.9);
          const p4r = aces(bR);
          const p4g = aces(bG);
          const p4b = aces(bB);

          let r = p0r;
          let g = p0g;
          let b = p0b;
          const m1 = smoothstep(0, 1, p.passMode);
          const m2 = smoothstep(1, 2, p.passMode);
          const m3 = smoothstep(2, 3, p.passMode);
          const m4 = smoothstep(3, 4, p.passMode);
          r = mix(mix(mix(mix(r, p1r, m1), p2r, m2), p3r, m3), p4r, m4);
          g = mix(mix(mix(mix(g, p1g, m1), p2g, m2), p3g, m3), p4g, m4);
          b = mix(mix(mix(mix(b, p1b, m1), p2b, m2), p3b, m3), p4b, m4);

          data[idx] = Math.round(clamp01(r) * 255);
          data[idx + 1] = Math.round(clamp01(g) * 255);
          data[idx + 2] = Math.round(clamp01(b) * 255);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    renderRef.current = renderFrame;
    renderFrame();
    return () => {
      renderRef.current = null;
    };
  }, []);

  // Always repaint on any control or preset change, including when paused or under reduced motion.
  useEffect(() => {
    renderRef.current?.();
  }, [passMode, sunElevation, windStrength, cloudCover, rain, storm, bioluminescence, paused]);

  // Run the animation loop only when actively playing and motion is permitted.
  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (paused || reducedMotion) return;

    let rafId = 0;
    let lastTs = performance.now();
    let lastDraw = 0;
    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      simTimeRef.current += dt;
      if (ts - lastDraw >= 45) {
        lastDraw = ts;
        renderRef.current?.();
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [paused]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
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
 * Lab 1: Live Diurnal & Weather Ocean Explorer (2D Canvas, zero WebGL)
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
          <span data-type="reading" style={{ fontSize: 12, color: "var(--muted)" }}>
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

      <Ocean2DCanvas
        passMode={4}
        sunElevation={sunElevation}
        windStrength={windStrength}
        cloudCover={cloudCover}
        rain={rain}
        storm={storm}
        bioluminescence={bioluminescence}
        paused={paused}
        label="2D Canvas ocean with adjustable sun, wind, clouds, and rain"
      />

      <div
        data-type="ui"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(180px, 100%), 1fr))",
          gap: 14,
          marginTop: 14,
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
      "Below the horizon, the view draws a grid on the estimated water surface. Watch how the lines converge in the distance.",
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
 * Lab 2: Interactive Five diagnostic views of one wave model (2D Canvas, zero WebGL)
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
          <span data-type="reading" style={{ fontSize: 12, color: "var(--muted)" }}>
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

      <Ocean2DCanvas
        passMode={passMode}
        sunElevation={0.072}
        windStrength={0.96}
        cloudCover={0.36}
        rain={0}
        storm={0}
        bioluminescence={0}
        paused={paused}
        label={`Water surface diagnostic view ${activePass.label}`}
      />

      <div
        data-type="ui"
        style={{
          marginTop: 14,
          display: "flex",
          flexDirection: "column",
          gap: 8,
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
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
          <strong data-type="ui" style={{ color: "inherit" }}>{activePass.label}:</strong> {activePass.summary}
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
          <span data-type="reading" style={{ fontSize: 12, color: "var(--muted)" }}>
            This sketch adds sine waves in one dimension. It uses the wave model’s distance controls and simpler waves.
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
      <figcaption className="vb-fig-cap" data-type="ui" aria-live="polite">
        Sample spacing {adaptiveEps.toFixed(2)} m · Chop weight {enableChop && detailAtten > 0.02 ? detailAtten.toFixed(2) : "0.00"}
      </figcaption>
      <label
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          marginTop: 12,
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
        aria-label="Reflection from the smooth and rough water models by viewing angle"
        style={{ width: "100%", display: "block", borderRadius: 8, background: "var(--vb-tint-neutral)" }}>
        {[10, 100, 190].map(h => <line key={h} x1="12" x2="588" y1={h} y2={h} stroke="var(--rule)" />)}
        <path d={curve(0)} fill="none" stroke="currentColor" strokeDasharray="8 6" strokeWidth="2.5" />
        <path d={curve(sigma)} fill="none" stroke="var(--vb-rust-ink)" strokeWidth="3.5" />
        <line x1={x(angle)} x2={x(angle)} y1="10" y2="190" stroke="currentColor" opacity="0.4" />
        <circle cx={x(angle)} cy={y(angle, 0)} r="6" fill="currentColor" />
        <circle cx={x(angle)} cy={y(angle, sigma)} r="5" fill="var(--vb-rust-ink)" />
      </svg>
      <figcaption className="vb-fig-cap" data-type="ui" aria-live="polite" aria-atomic="true">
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
