// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useRef, useState } from "react";
import { NerdGlyph, useToast } from "@vaportown/ui";
import { EARTH_LOCATIONS } from "@vaportown/mockups/celestial-sky";
import {
  CLOUD_FORMATION_PROFILES,
  DEFAULT_LEONIDA_PARAMS,
  LEONIDA_PRESETS,
  SAND_PRESET_COLORS,
  evaluateLeonidaTelemetry,
  type BathymetryMapId,
  type CloudFormationId,
  type CloudQualityTier,
  type LeonidaDisplayMode,
  type LeonidaOceanParams,
  type SandPresetId,
} from "@vaportown/mockups/leonida-ocean";
import type { FftResolution, OceanSpectrumModel } from "@vaportown/mockups/ocean-spectrum";
import { LabNav } from "../components/lab/LabNav";
import {
  LeonidaOceanStage,
  type LeonidaEngineStats,
  type LeonidaOceanStageHandle,
} from "../components/lab/LeonidaOceanStage";
import { WebGpuMetalOceanStage } from "../components/lab/WebGpuMetalOceanStage";
import { isWebGpuSupportedInBrowser } from "../components/lab/webgpu-metal-device";
import type { MetalOceanTelemetry } from "../components/lab/webgpu-metal-ocean";
import "../styles/lab.css";

const TIME_STOPS: readonly { readonly label: string; readonly hours: number }[] = [
  { label: "Dawn", hours: 5.93 },
  { label: "Noon", hours: 12.4 },
  { label: "Golden", hours: 18.04 },
  { label: "Dusk", hours: 18.64 },
  { label: "Night", hours: 23.25 },
];

const MOON_STOPS: readonly { readonly label: string; readonly phase: number }[] = [
  { label: "New", phase: 0.0 },
  { label: "Crescent", phase: 0.15 },
  { label: "Half", phase: 0.25 },
  { label: "Full", phase: 0.5 },
];

const CLOUD_CHIPS: readonly { readonly id: CloudFormationId; readonly short: string }[] = [
  { id: "towering-cumulonimbus", short: "Cumulonimbus" },
  { id: "trade-cumulus", short: "Cumulus" },
  { id: "stratocumulus", short: "Stratocumulus" },
  { id: "altocumulus-mackerel", short: "Mackerel" },
  { id: "cirrus-mares-tails", short: "Cirrus" },
  { id: "tropical-squall", short: "Squall" },
  { id: "clear-halo", short: "Clear" },
];

const BATHYMETRY_CHIPS: readonly { readonly id: BathymetryMapId; readonly short: string }[] = [
  { id: "leonida-sandbars", short: "Sandbars" },
  { id: "bahamian-lagoon", short: "Flats" },
  { id: "coral-atoll-dropoff", short: "Atoll Wall" },
  { id: "bioluminescent-cove", short: "Bio Cove" },
  { id: "open-shelf-slope", short: "Shelf" },
];

const DISPLAY_MODES: readonly { readonly id: LeonidaDisplayMode; readonly short: string }[] = [
  { id: "cinema-agx", short: "AgX" },
  { id: "pbr-neutral", short: "PBR" },
  { id: "inspect-bathymetry", short: "Depth" },
  { id: "inspect-seabed", short: "Sand" },
  { id: "inspect-normals", short: "Normals" },
  { id: "inspect-biolum", short: "Biolum" },
];

const SPECTRA: readonly { readonly id: OceanSpectrumModel; readonly short: string }[] = [
  { id: "horvath-tma", short: "Horvath TMA" },
  { id: "jonswap", short: "JONSWAP" },
  { id: "elfouhaily-unified", short: "Elfouhaily" },
  { id: "pierson-moskowitz", short: "Pierson-M" },
];

function decodeInitialParamsFromHash(): LeonidaOceanParams {
  if (typeof window === "undefined") return DEFAULT_LEONIDA_PARAMS;
  try {
    const hash = window.location.hash;
    if (!hash.startsWith("#l=")) return DEFAULT_LEONIDA_PARAMS;
    const parsed = JSON.parse(atob(decodeURIComponent(hash.slice(3)))) as Partial<LeonidaOceanParams>;
    return { ...DEFAULT_LEONIDA_PARAMS, ...parsed };
  } catch {
    return DEFAULT_LEONIDA_PARAMS;
  }
}

function CompactSlider({
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
}: {
  readonly label: string;
  readonly valueText: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly onChange: (val: number) => void;
}) {
  return (
    <label className="leonida-compact-slider">
      <span className="leonida-compact-slider-head">
        <span>{label}</span>
        <span>{valueText}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function LabRipplePage() {
  const toast = useToast();
  const stageRef = useRef<LeonidaOceanStageHandle | null>(null);

  const [params, setParams] = useState<LeonidaOceanParams>(decodeInitialParamsFromHash);
  const [activePresetId, setActivePresetId] = useState<string>("leonida-golden-hour");
  const [playing, setPlaying] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [clickToRipple, setClickToRipple] = useState<boolean>(false);
  const [recording, setRecording] = useState<boolean>(false);
  const [theater, setTheater] = useState<boolean>(false);
  const [backend, setBackend] = useState<"webgpu" | "webgl2">(() =>
    isWebGpuSupportedInBrowser() ? "webgpu" : "webgl2",
  );
  const [webgpuAvailable, setWebgpuAvailable] = useState<boolean>(() => isWebGpuSupportedInBrowser());
  const [naniteCloudBricks, setNaniteCloudBricks] = useState<boolean>(false);
  const [metalStats, setMetalStats] = useState<(MetalOceanTelemetry & { readonly fps: number }) | null>(null);
  const [scrubSec, setScrubSec] = useState<number>(4.2);
  const [stats, setStats] = useState<LeonidaEngineStats>({
    fps: 60,
    frameMs: 16.6,
    simTimeSec: 4.2,
    varianceM0: 0,
    fftSupported: true,
    minDepthM: 0.7,
    maxDepthM: 28.0,
    meanDepthM: 9.2,
  });

  const telemetry = useMemo(
    () => evaluateLeonidaTelemetry(params, stats.varianceM0),
    [params, stats.varianceM0],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setPlaying(false);
        stageRef.current?.stepFrame(-1 / 60);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setPlaying(false);
        stageRef.current?.stepFrame(1 / 60);
      } else if (e.key === "f" || e.key === "F") {
        setTheater((v) => !v);
      } else if (e.key === "r" || e.key === "R") {
        stageRef.current?.dropImpulse();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function update<K extends keyof LeonidaOceanParams>(key: K, value: LeonidaOceanParams[K]) {
    setActivePresetId("");
    setParams((prev) => ({ ...prev, [key]: value }));
  }

  function applyRainWeather(level: "dry" | "drizzle" | "steady" | "downpour") {
    setActivePresetId("");
    if (level === "dry") {
      setParams((p) => ({ ...p, rainAmount: 0, fogDensity: Math.min(p.fogDensity, 0.08) }));
    } else if (level === "drizzle") {
      setParams((p) => ({
        ...p,
        rainAmount: 0.24,
        cloudFormation: p.cloudFormation === "clear-halo" ? "stratocumulus" : p.cloudFormation,
        cloudCoverage: Math.max(p.cloudCoverage, 0.56),
        fogDensity: Math.max(p.fogDensity, 0.14),
      }));
    } else if (level === "steady") {
      setParams((p) => ({
        ...p,
        rainAmount: 0.58,
        cloudFormation: "towering-cumulonimbus",
        cloudCoverage: Math.max(p.cloudCoverage, 0.74),
        cloudDensity: Math.max(p.cloudDensity, 1.55),
        fogDensity: Math.max(p.fogDensity, 0.22),
      }));
    } else {
      setParams((p) => ({
        ...p,
        rainAmount: 0.96,
        cloudFormation: "tropical-squall",
        cloudCoverage: 0.9,
        cloudDensity: 2.05,
        windSpeedMps: Math.max(p.windSpeedMps, 14.5),
        crestBreaking: Math.max(p.crestBreaking, 1.2),
        fogDensity: Math.max(p.fogDensity, 0.34),
      }));
    }
  }

  function selectSandPreset(preset: Exclude<SandPresetId, "custom">) {
    setActivePresetId("");
    setParams((prev) => ({
      ...prev,
      sandPreset: preset,
      sandColorHex: SAND_PRESET_COLORS[preset].hex,
    }));
  }

  function applyPreset(id: string) {
    const preset = LEONIDA_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setActivePresetId(preset.id);
    if (!preset.patch.kelvinWake) {
      stageRef.current?.clearPde();
    }
    setParams((prev) => ({
      ...DEFAULT_LEONIDA_PARAMS,
      fftSize: prev.fftSize,
      cloudQuality: prev.cloudQuality,
      dprCap: prev.dprCap,
      ...preset.patch,
    }));
  }

  function handleTimeScrub(nextSec: number) {
    setPlaying(false);
    setScrubSec(nextSec);
    stageRef.current?.setTimeSec(nextSec);
  }

  function handleStepFrame(deltaSec: number) {
    setPlaying(false);
    const next = Math.max(0, Number((stats.simTimeSec + deltaSec).toFixed(3)));
    setScrubSec(next);
    stageRef.current?.stepFrame(deltaSec);
  }

  function saveSnapshot() {
    const dataUrl = stageRef.current?.capturePngDataUrl();
    if (!dataUrl) {
      toast.push({ title: "Snapshot unavailable", tone: "warn" });
      return;
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `leonida-ocean-${telemetry.solar.clockLabel.replace(":", "")}-${params.cloudFormation}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.push({
      title: "Saved Leonida PNG snapshot",
      description: `${telemetry.solar.clockLabel} · ${telemetry.cloudProfile.label}`,
      tone: "ok",
    });
  }

  function recordWebmLoop() {
    const canvas = stageRef.current?.getCanvas();
    if (!canvas || typeof MediaRecorder === "undefined" || !("captureStream" in canvas)) {
      toast.push({ title: "WebM capture unsupported in this browser", tone: "warn" });
      return;
    }
    if (recording) return;
    setPlaying(true);
    setRecording(true);
    const stream = canvas.captureStream(60);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 12_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      setRecording(false);
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `leonida-ocean-${telemetry.solar.clockLabel.replace(":", "")}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.push({
        title: "Saved 4s WebM loop",
        description: `${(blob.size / 1024).toFixed(0)} KB · ${telemetry.cloudProfile.label}`,
        tone: "ok",
      });
    };
    recorder.start();
    window.setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, 4000);
  }

  async function copyShareLink() {
    try {
      const diff: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(params)) {
        if (DEFAULT_LEONIDA_PARAMS[k as keyof LeonidaOceanParams] !== v) {
          diff[k] = v;
        }
      }
      const encoded = encodeURIComponent(btoa(JSON.stringify(diff)));
      const url = `${window.location.origin}${window.location.pathname}#l=${encoded}`;
      window.history.replaceState(null, "", `#l=${encoded}`);
      await navigator.clipboard.writeText(url);
      toast.push({
        title: "Copied shareable Leonida URL",
        description: `${Object.keys(diff).length} custom parameters encoded`,
        tone: "ok",
      });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
  }

  async function copyPresetJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(params, null, 2));
      toast.push({
        title: "Copied Leonida preset JSON",
        description: `${telemetry.solar.clockLabel} · ${params.cloudFormation}`,
        tone: "ok",
      });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
  }

  const displayTime = playing ? stats.simTimeSec : scrubSec;
  const latLabel = `${Math.abs(params.latitudeDeg).toFixed(1)}°${params.latitudeDeg >= 0 ? "N" : "S"}`;
  const lonLabel = `${Math.abs(params.longitudeDeg).toFixed(1)}°${params.longitudeDeg >= 0 ? "E" : "W"}`;

  return (
    <>
      <LabNav active="ripple" />

      {/* Full-Bleed 3-Column Observatory Cockpit (Controls right beside the live waves!) */}
      <section className="panel t-dark" style={{ paddingTop: 6, paddingBottom: 12 }}>
        <div className="leonida-cockpit-shell">
          <div className="leonida-cockpit-head">
            <div>
              <div className="eyebrow-quiet">
                /lab/ripple · Hillaire 2020 Sky · 3D Volumetric Clouds · Real Earth Astronomy · Cresting Ocean
              </div>
              <h1 className="hero-claim" style={{ fontSize: "clamp(20px, 2.2vw, 28px)", margin: "2px 0 0" }}>
                Leonida Hyperreal Ocean, Sky &amp; Volumetric Cloud Engine
              </h1>
            </div>
            <div className="ripple-chip-group">
              {webgpuAvailable && (
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={backend === "webgpu" ? "true" : undefined}
                  onClick={() => setBackend("webgpu")}
                >
                  Apple Metal · WebGPU
                </button>
              )}
              <button
                type="button"
                className="sl-chip-btn"
                data-active={backend === "webgl2" ? "true" : undefined}
                onClick={() => setBackend("webgl2")}
              >
                WebGL 2
              </button>
              {backend === "webgpu" && (
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={naniteCloudBricks ? "true" : undefined}
                  onClick={() => setNaniteCloudBricks((v) => !v)}
                >
                  {naniteCloudBricks ? "Cloud Bricks: ON" : "Nanite Cloud Bricks"}
                </button>
              )}
              <button type="button" className="sl-chip-btn" onClick={copyShareLink}>
                Copy link
              </button>
              <button type="button" className="sl-chip-btn" onClick={copyPresetJson}>
                <NerdGlyph name="code" size="sm" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          <div className="leonida-cockpit-grid" data-theater={theater ? "true" : undefined}>
            {/* ================= LEFT DOCK: Time, Orbiting Moon, Earth Sky, 3D Clouds, Rain & Fog ================= */}
            <aside className="leonida-dock" aria-label="Atmosphere, Astronomy, Clouds and Weather Controls">
              {/* 1. 24h Solar & Orbiting Moon Clock */}
              <div className="leonida-dock-card">
                <h3>
                  Solar &amp; Moon Clock
                  <span>{telemetry.solar.clockLabel} · {telemetry.solar.phaseLabel}</span>
                </h3>
                <CompactSlider
                  label="Time of day (orbits Sun & Moon)"
                  valueText={`☀ ${telemetry.solar.sunElevationDeg >= 0 ? "+" : ""}${telemetry.solar.sunElevationDeg.toFixed(0)}° · ☾ ${telemetry.solar.moonElevationDeg >= 0 ? "+" : ""}${telemetry.solar.moonElevationDeg.toFixed(0)}°`}
                  min={0}
                  max={24}
                  step={0.02}
                  value={params.timeOfDayHours}
                  onChange={(v) => update("timeOfDayHours", v)}
                />
                <div className="leonida-mini-chips">
                  {TIME_STOPS.map((stop) => (
                    <button
                      key={stop.label}
                      type="button"
                      className="leonida-mini-btn"
                      data-active={Math.abs(params.timeOfDayHours - stop.hours) < 0.16 ? "true" : undefined}
                      onClick={() => update("timeOfDayHours", stop.hours)}
                    >
                      {stop.label}
                    </button>
                  ))}
                </div>
                <CompactSlider
                  label={`Moon: ${telemetry.solar.moonPhaseLabel}`}
                  valueText={`${Math.round(telemetry.solar.moonIllumination * 100)}% lit`}
                  min={0}
                  max={1}
                  step={0.01}
                  value={params.moonPhase}
                  onChange={(v) => update("moonPhase", v)}
                />
                <div className="leonida-mini-chips">
                  {MOON_STOPS.map((m) => (
                    <button
                      key={m.label}
                      type="button"
                      className="leonida-mini-btn"
                      data-active={Math.abs(params.moonPhase - m.phase) < 0.04 ? "true" : undefined}
                      onClick={() => update("moonPhase", m.phase)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Real Earth Coordinates (Stars & Galactic Milky Way) */}
              <div className="leonida-dock-card">
                <h3>
                  Earth Sky &amp; Milky Way
                  <span>{latLabel}, {lonLabel}</span>
                </h3>
                <div className="leonida-mini-chips">
                  {EARTH_LOCATIONS.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      className="leonida-mini-btn"
                      data-active={
                        Math.abs(params.latitudeDeg - loc.latDeg) < 0.5 &&
                        Math.abs(params.longitudeDeg - loc.lonDeg) < 0.5
                          ? "true"
                          : undefined
                      }
                      onClick={() => {
                        setActivePresetId("");
                        setParams((prev) => ({
                          ...prev,
                          latitudeDeg: loc.latDeg,
                          longitudeDeg: loc.lonDeg,
                        }));
                      }}
                    >
                      {loc.name}
                    </button>
                  ))}
                </div>
                <CompactSlider
                  label="Latitude (N/S hemisphere stars)"
                  valueText={latLabel}
                  min={-85}
                  max={85}
                  step={0.5}
                  value={params.latitudeDeg}
                  onChange={(v) => update("latitudeDeg", v)}
                />
                <CompactSlider
                  label="Longitude / Season Day"
                  valueText={`Day ${params.dayOfYear}`}
                  min={1}
                  max={365}
                  step={1}
                  value={params.dayOfYear}
                  onChange={(v) => update("dayOfYear", v)}
                />
              </div>

              {/* 3. True 3D Volumetric Clouds */}
              <div className="leonida-dock-card">
                <h3>
                  3D Clouds (Wind-Advected)
                  <span>{Math.round(params.cloudCoverage * 100)}%</span>
                </h3>
                <div className="leonida-mini-chips">
                  {CLOUD_CHIPS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="leonida-mini-btn"
                      data-active={params.cloudFormation === c.id ? "true" : undefined}
                      onClick={() => update("cloudFormation", c.id)}
                    >
                      {c.short}
                    </button>
                  ))}
                </div>
                <CompactSlider
                  label="Coverage (clear ↔ overcast)"
                  valueText={`${Math.round(params.cloudCoverage * 100)}%`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={params.cloudCoverage}
                  onChange={(v) => update("cloudCoverage", v)}
                />
                <CompactSlider
                  label="Optical Density & Anvil Height"
                  valueText={`${params.cloudDensity.toFixed(2)}×`}
                  min={0.2}
                  max={2.4}
                  step={0.04}
                  value={params.cloudDensity}
                  onChange={(v) => update("cloudDensity", v)}
                />
                <CompactSlider
                  label="Wind-Driven Cloud Drift"
                  valueText={`${params.cloudWindSpeed.toFixed(2)}×`}
                  min={0}
                  max={3.0}
                  step={0.05}
                  value={params.cloudWindSpeed}
                  onChange={(v) => update("cloudWindSpeed", v)}
                />
              </div>

              {/* 4. Rain (Drizzle -> Downpour) & True 3D Volumetric Vapor Fog */}
              <div className="leonida-dock-card">
                <h3>
                  Rain &amp; Vapor Fog
                  <span>
                    {params.rainAmount < 0.05
                      ? "Dry"
                      : params.rainAmount < 0.35
                        ? "Drizzle"
                        : params.rainAmount < 0.72
                          ? "Rain"
                          : "Downpour"}
                  </span>
                </h3>
                <div className="leonida-mini-chips">
                  <button
                    type="button"
                    className="leonida-mini-btn"
                    data-active={params.rainAmount < 0.05 ? "true" : undefined}
                    onClick={() => applyRainWeather("dry")}
                  >
                    Dry
                  </button>
                  <button
                    type="button"
                    className="leonida-mini-btn"
                    data-active={params.rainAmount >= 0.05 && params.rainAmount < 0.4 ? "true" : undefined}
                    onClick={() => applyRainWeather("drizzle")}
                  >
                    Drizzle
                  </button>
                  <button
                    type="button"
                    className="leonida-mini-btn"
                    data-active={params.rainAmount >= 0.4 && params.rainAmount < 0.78 ? "true" : undefined}
                    onClick={() => applyRainWeather("steady")}
                  >
                    Rain
                  </button>
                  <button
                    type="button"
                    className="leonida-mini-btn"
                    data-active={params.rainAmount >= 0.78 ? "true" : undefined}
                    onClick={() => applyRainWeather("downpour")}
                  >
                    Downpour
                  </button>
                </div>
                <CompactSlider
                  label="Wind-Slanted Rain & Ripples"
                  valueText={`${Math.round(params.rainAmount * 100)}%`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={params.rainAmount}
                  onChange={(v) => update("rainAmount", v)}
                />
                <CompactSlider
                  label="3D Vapor Fog (mist → heavy bank)"
                  valueText={`${Math.round(params.fogDensity * 100)}%`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={params.fogDensity}
                  onChange={(v) => update("fogDensity", v)}
                />
                <CompactSlider
                  label="Vapor Fog Layer Height"
                  valueText={`${params.fogHeightM} m`}
                  min={4}
                  max={48}
                  step={1}
                  value={params.fogHeightM}
                  onChange={(v) => update("fogHeightM", v)}
                />
              </div>

              {/* Collapsible Advanced Atmosphere & Cloud Optics */}
              <details className="leonida-details">
                <summary>Advanced Sky &amp; Cloud Optics</summary>
                <div className="leonida-details-body">
                  <CompactSlider
                    label="Hillaire Aerosol Turbidity"
                    valueText={`${params.aerosolTurbidity.toFixed(2)}×`}
                    min={0.15}
                    max={3.0}
                    step={0.04}
                    value={params.aerosolTurbidity}
                    onChange={(v) => update("aerosolTurbidity", v)}
                  />
                  <CompactSlider
                    label="Ozone Chappuis (Twilight/Pink)"
                    valueText={`${params.ozoneConcentration.toFixed(2)}×`}
                    min={0.2}
                    max={2.5}
                    step={0.05}
                    value={params.ozoneConcentration}
                    onChange={(v) => update("ozoneConcentration", v)}
                  />
                  <CompactSlider
                    label="Coastal Sun Azimuth"
                    valueText={`${params.sunAzimuthOffsetDeg}°`}
                    min={-180}
                    max={180}
                    step={2}
                    value={params.sunAzimuthOffsetDeg}
                    onChange={(v) => update("sunAzimuthOffsetDeg", v)}
                  />
                  <CompactSlider
                    label="Cloud Height / Anvil Scale"
                    valueText={`${params.cloudHeightScale.toFixed(2)}×`}
                    min={0.5}
                    max={2.0}
                    step={0.04}
                    value={params.cloudHeightScale}
                    onChange={(v) => update("cloudHeightScale", v)}
                  />
                  <CompactSlider
                    label="3D Worley Cloud Erosion"
                    valueText={`${Math.round(params.cloudErosion * 100)}%`}
                    min={0.1}
                    max={1.0}
                    step={0.02}
                    value={params.cloudErosion}
                    onChange={(v) => update("cloudErosion", v)}
                  />
                  <CompactSlider
                    label="Cloud Silver Lining & Shadows"
                    valueText={`${params.cloudSilverLining.toFixed(2)}×`}
                    min={0.2}
                    max={2.0}
                    step={0.04}
                    value={params.cloudSilverLining}
                    onChange={(v) => update("cloudSilverLining", v)}
                  />
                </div>
              </details>
            </aside>

            {/* ================= CENTER STAGE: Live Ocean Viewport + Transport + Presets ================= */}
            <div className="leonida-center-col">
              <div className="ripple-cinema-frame" data-theater={theater ? "true" : undefined}>
                <div className="ripple-cinema-bar">
                  <div className="ripple-cinema-title">
                    <strong>
                      {backend === "webgpu"
                        ? metalStats?.backendLabel ?? "Apple Metal · WebGPU"
                        : stats.fftSupported
                          ? `Radix-4 FFT 3×${params.fftSize}²`
                          : "Analytical"}
                    </strong>
                    <span className="ripple-stat-pill">
                      {telemetry.solar.clockLabel} · {telemetry.solar.moonPhaseLabel}
                    </span>
                    <span className="ripple-stat-pill">{telemetry.cloudProfile.label}</span>
                    {backend === "webgpu" && metalStats ? (
                      <>
                        <span className="ripple-stat-pill">{metalStats.fps} fps</span>
                        {metalStats.gpuUs !== null && (
                          <span className="ripple-stat-pill">GPU {metalStats.gpuUs} µs</span>
                        )}
                        <span className="ripple-stat-pill">
                          {metalStats.occupiedCloudBricks.toLocaleString()} cloud bricks
                        </span>
                      </>
                    ) : (
                      <span className="ripple-stat-pill">
                        {stats.fps} fps ({stats.frameMs} ms)
                      </span>
                    )}
                  </div>

                  <div className="ripple-chip-group">
                    <button
                      type="button"
                      className="sl-chip-btn"
                      data-active={clickToRipple ? "true" : undefined}
                      onClick={() => setClickToRipple((v) => !v)}
                    >
                      {clickToRipple ? "Ripple: ON" : "Click-to-Ripple"}
                    </button>
                    <button
                      type="button"
                      className="sl-chip-btn"
                      onClick={() => stageRef.current?.dropImpulse()}
                    >
                      Splash
                    </button>
                    <button
                      type="button"
                      className="sl-chip-btn"
                      data-active={autoOrbit ? "true" : undefined}
                      onClick={() => setAutoOrbit((v) => !v)}
                    >
                      Orbit
                    </button>
                    <button
                      type="button"
                      className="sl-chip-btn"
                      data-active={wireframe ? "true" : undefined}
                      onClick={() => setWireframe((v) => !v)}
                    >
                      Mesh
                    </button>
                    <button
                      type="button"
                      className="sl-chip-btn"
                      data-active={theater ? "true" : undefined}
                      onClick={() => setTheater((v) => !v)}
                    >
                      {theater ? "Show Docks" : "Theater"}
                    </button>
                    <button type="button" className="sl-chip-btn" onClick={saveSnapshot}>
                      PNG
                    </button>
                    <button
                      type="button"
                      className="sl-chip-btn"
                      data-active={recording ? "true" : undefined}
                      onClick={recordWebmLoop}
                      disabled={recording}
                    >
                      {recording ? "Rec…" : "WebM"}
                    </button>
                  </div>
                </div>

                {backend === "webgpu" ? (
                  <div className="ripple-stage-shell" style={{ width: "100%", height: "clamp(460px, 64vh, 720px)" }}>
                    <WebGpuMetalOceanStage
                      params={params}
                      paused={!playing}
                      naniteCloudBrickDebug={naniteCloudBricks}
                      onTelemetry={(t) => setMetalStats(t)}
                      onUnavailable={() => {
                        setWebgpuAvailable(false);
                        setBackend("webgl2");
                      }}
                    />
                  </div>
                ) : (
                  <LeonidaOceanStage
                    ref={stageRef}
                    params={params}
                    playing={playing}
                    wireframe={wireframe}
                    autoOrbit={autoOrbit}
                    clickToRipple={clickToRipple}
                    onCameraChange={(cam) =>
                      setParams((prev) => ({
                        ...prev,
                        cameraPitchDeg: cam.cameraPitchDeg,
                        cameraYawDeg: cam.cameraYawDeg,
                        cameraDistM: cam.cameraDistM,
                      }))
                    }
                    onStats={(s) => {
                      setStats(s);
                      if (playing) setScrubSec(s.simTimeSec);
                    }}
                  />
                )}

                {/* Compact Wave Transport + Render/Inspect Bar */}
                <div className="ripple-transport-bar" aria-label="Simulation time controls">
                  <div className="ripple-chip-group">
                    <button
                      type="button"
                      className="sl-chip-btn"
                      data-active={playing ? "true" : undefined}
                      onClick={() => setPlaying((p) => !p)}
                    >
                      {playing ? "Pause" : "Play"}
                    </button>
                    <button type="button" className="sl-chip-btn" onClick={() => handleStepFrame(-1 / 60)}>
                      −1f
                    </button>
                    <button type="button" className="sl-chip-btn" onClick={() => handleStepFrame(1 / 60)}>
                      +1f
                    </button>
                  </div>

                  <label className="ripple-slider-row" style={{ margin: 0 }}>
                    <span className="ripple-slider-head">
                      <span>Wave phase</span>
                      <span>{displayTime.toFixed(1)}s · {params.timeScale.toFixed(2)}×</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={120}
                      step={0.05}
                      value={displayTime % 120}
                      onChange={(e) => handleTimeScrub(Number(e.target.value))}
                    />
                  </label>

                  <label className="ripple-slider-row" style={{ margin: 0 }}>
                    <span className="ripple-slider-head">
                      <span>Sim speed</span>
                      <span>{params.timeScale.toFixed(2)}×</span>
                    </span>
                    <input
                      type="range"
                      min={-2}
                      max={4}
                      step={0.05}
                      value={params.timeScale}
                      onChange={(e) => update("timeScale", Number(e.target.value))}
                    />
                  </label>

                  <div className="leonida-mini-chips">
                    {DISPLAY_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="leonida-mini-btn"
                        data-active={params.displayMode === m.id ? "true" : undefined}
                        onClick={() => update("displayMode", m.id)}
                      >
                        {m.short}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 8 Curated Leonida Coastal Scenarios Right Under Canvas */}
              <div className="leonida-presets-strip" role="group" aria-label="Leonida coastal presets">
                {LEONIDA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="leonida-preset-pill"
                    data-active={activePresetId === preset.id ? "true" : undefined}
                    title={preset.subtitle}
                    onClick={() => applyPreset(preset.id)}
                  >
                    <strong>{preset.name}</strong>
                    <span>{preset.badge}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* ================= RIGHT DOCK: Cresting Waves, Wind, Bathymetry, Sand & Bioluminescence ================= */}
            <aside className="leonida-dock" aria-label="Ocean Dynamics, Bathymetry, Sand and Bioluminescence Controls">
              {/* 1. Ocean Wind, Turbulence & Cresting Breaking Waves */}
              <div className="leonida-dock-card">
                <h3>
                  Wind &amp; Cresting Waves
                  <span>Bft {telemetry.beaufort} · Hs {telemetry.significantWaveHeightM.toFixed(1)}m</span>
                </h3>
                <CompactSlider
                  label="Wind Speed (drives waves, clouds, rain)"
                  valueText={`${params.windSpeedMps.toFixed(1)} m/s`}
                  min={0.5}
                  max={26}
                  step={0.2}
                  value={params.windSpeedMps}
                  onChange={(v) => update("windSpeedMps", v)}
                />
                <CompactSlider
                  label="Wind Direction"
                  valueText={`${params.windAngleDeg}°`}
                  min={-180}
                  max={180}
                  step={2}
                  value={params.windAngleDeg}
                  onChange={(v) => update("windAngleDeg", v)}
                />
                <CompactSlider
                  label="Cresting / Breaking Wave Rollers"
                  valueText={`${params.crestBreaking.toFixed(2)}×`}
                  min={0}
                  max={1.5}
                  step={0.04}
                  value={params.crestBreaking}
                  onChange={(v) => update("crestBreaking", v)}
                />
                <CompactSlider
                  label="Wave Turbulence & Swell"
                  valueText={`${params.turbulence.toFixed(2)}×`}
                  min={0.15}
                  max={2.0}
                  step={0.03}
                  value={params.turbulence}
                  onChange={(v) => update("turbulence", v)}
                />
                <CompactSlider
                  label="Whitecap Foam & Spindrift"
                  valueText={`${params.foamIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.foamIntensity}
                  onChange={(v) => update("foamIntensity", v)}
                />
                <CompactSlider
                  label="Kelvin 19.47° Boat Wake (GPU PDE)"
                  valueText={`${params.kelvinWake.toFixed(2)}×`}
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={params.kelvinWake}
                  onChange={(v) => update("kelvinWake", v)}
                />
              </div>

              {/* 2. Spatially-Varying 2D Bathymetry & Sand Albedo */}
              <div className="leonida-dock-card">
                <h3>
                  Bathymetry &amp; Sand
                  <span>{stats.minDepthM.toFixed(1)}–{stats.maxDepthM.toFixed(0)}m</span>
                </h3>
                <div className="leonida-mini-chips">
                  {BATHYMETRY_CHIPS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className="leonida-mini-btn"
                      data-active={params.bathymetryMap === b.id ? "true" : undefined}
                      onClick={() => update("bathymetryMap", b.id)}
                    >
                      {b.short}
                    </button>
                  ))}
                </div>
                <div className="leonida-swatch-row" role="group" aria-label="Sand color presets">
                  {(["bahamas-white", "leonida-gold", "pink-coral", "volcanic-black"] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      className="leonida-swatch-btn"
                      style={{ background: SAND_PRESET_COLORS[sp].hex }}
                      data-active={params.sandPreset === sp ? "true" : undefined}
                      title={SAND_PRESET_COLORS[sp].label}
                      onClick={() => selectSandPreset(sp)}
                    />
                  ))}
                  <input
                    type="color"
                    className="leonida-swatch-color"
                    aria-label="Custom sand color"
                    value={params.sandColorHex}
                    onChange={(e) => {
                      setActivePresetId("");
                      setParams((prev) => ({
                        ...prev,
                        sandPreset: "custom",
                        sandColorHex: e.target.value,
                      }));
                    }}
                  />
                  <span style={{ fontSize: 10.5, color: "rgba(210,220,236,0.72)" }}>
                    {params.sandColorHex}
                  </span>
                </div>
                <CompactSlider
                  label="Shelf Depth Scale"
                  valueText={`${params.shelfDepthScale.toFixed(2)}×`}
                  min={0.4}
                  max={2.2}
                  step={0.04}
                  value={params.shelfDepthScale}
                  onChange={(v) => update("shelfDepthScale", v)}
                />
                <CompactSlider
                  label="Water Clarity (Turbid → Bahamas I)"
                  valueText={`${params.waterClarity.toFixed(2)}×`}
                  min={0.15}
                  max={1.5}
                  step={0.03}
                  value={params.waterClarity}
                  onChange={(v) => update("waterClarity", v)}
                />
                <CompactSlider
                  label="Chlorophyll-a (Sapphire → Emerald)"
                  valueText={`${params.chlorophyllMgM3.toFixed(2)}`}
                  min={0.02}
                  max={3.0}
                  step={0.03}
                  value={params.chlorophyllMgM3}
                  onChange={(v) => update("chlorophyllMgM3", v)}
                />
                <CompactSlider
                  label="RGB Seabed Caustics & Seagrass"
                  valueText={`${params.causticIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.causticIntensity}
                  onChange={(v) => update("causticIntensity", v)}
                />
              </div>

              {/* 3. Bioluminescent Bay (Moon-Phase Contrast Coupled!) */}
              <div className="leonida-dock-card">
                <h3>
                  Bioluminescent Bay
                  <span>{telemetry.solar.biolumMoonContrast.toFixed(2)}× moon boost</span>
                </h3>
                <CompactSlider
                  label="Dinoflagellate Glow (Night)"
                  valueText={`${params.bioluminescence.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.bioluminescence}
                  onChange={(v) => update("bioluminescence", v)}
                />
                <CompactSlider
                  label="Fine Micro-Plankton Density"
                  valueText={`${Math.round(params.bioAmbientPlankton * 100)}%`}
                  min={0}
                  max={1}
                  step={0.03}
                  value={params.bioAmbientPlankton}
                  onChange={(v) => update("bioAmbientPlankton", v)}
                />
                <div className="leonida-swatch-row">
                  <span style={{ fontSize: 10.5, color: "rgba(210,220,236,0.8)" }}>480nm Tint</span>
                  <input
                    type="color"
                    className="leonida-swatch-color"
                    aria-label="Bioluminescence tint"
                    value={params.bioColorHex}
                    onChange={(e) => update("bioColorHex", e.target.value)}
                  />
                  <span style={{ fontSize: 10, color: "rgba(180,204,230,0.72)" }}>
                    Darker crescent = brighter glow
                  </span>
                </div>
              </div>

              {/* Collapsible Advanced Ocean, Camera & GPU Engine Settings */}
              <details className="leonida-details">
                <summary>Advanced Ocean, Camera &amp; GPU</summary>
                <div className="leonida-details-body">
                  <div className="leonida-mini-chips">
                    {SPECTRA.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        className="leonida-mini-btn"
                        data-active={params.spectrum === sp.id ? "true" : undefined}
                        onClick={() => update("spectrum", sp.id)}
                      >
                        {sp.short}
                      </button>
                    ))}
                  </div>
                  <div className="leonida-mini-chips">
                    {([64, 128, 256] as const satisfies readonly FftResolution[]).map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="leonida-mini-btn"
                        data-active={params.fftSize === n ? "true" : undefined}
                        onClick={() => update("fftSize", n)}
                      >
                        {n}²×3
                      </button>
                    ))}
                    {(["fast", "balanced", "ultra"] as const satisfies readonly CloudQualityTier[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        className="leonida-mini-btn"
                        data-active={params.cloudQuality === q ? "true" : undefined}
                        onClick={() => update("cloudQuality", q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  <CompactSlider
                    label="Exposure EV"
                    valueText={`${params.exposureEv >= 0 ? "+" : ""}${params.exposureEv.toFixed(2)}`}
                    min={-2.5}
                    max={2.5}
                    step={0.05}
                    value={params.exposureEv}
                    onChange={(v) => update("exposureEv", v)}
                  />
                  <CompactSlider
                    label="HDR Bloom Intensity"
                    valueText={params.bloomIntensity.toFixed(2)}
                    min={0}
                    max={1.2}
                    step={0.02}
                    value={params.bloomIntensity}
                    onChange={(v) => update("bloomIntensity", v)}
                  />
                  <CompactSlider
                    label="Seagrass & Reef Coverage"
                    valueText={`${Math.round(params.seagrassCoverage * 100)}%`}
                    min={0}
                    max={1}
                    step={0.03}
                    value={params.seagrassCoverage}
                    onChange={(v) => update("seagrassCoverage", v)}
                  />
                  <CompactSlider
                    label="Swell Elongation / Choppiness"
                    valueText={`${params.choppiness.toFixed(2)}`}
                    min={0}
                    max={1.6}
                    step={0.03}
                    value={params.choppiness}
                    onChange={(v) => update("choppiness", v)}
                  />
                  <CompactSlider
                    label="Camera Pitch / FOV"
                    valueText={`${params.cameraPitchDeg}° / ${params.fovDeg}°`}
                    min={28}
                    max={72}
                    step={1}
                    value={params.fovDeg}
                    onChange={(v) => update("fovDeg", v)}
                  />
                  <div className="leonida-mini-chips">
                    <button
                      type="button"
                      className="leonida-mini-btn"
                      data-active={params.fxaaEnabled ? "true" : undefined}
                      onClick={() => update("fxaaEnabled", !params.fxaaEnabled)}
                    >
                      FXAA: {params.fxaaEnabled ? "ON" : "OFF"}
                    </button>
                    {([1.0, 1.5, 2.0] as const).map((dpr) => (
                      <button
                        key={dpr}
                        type="button"
                        className="leonida-mini-btn"
                        data-active={Math.abs(params.dprCap - dpr) < 0.02 ? "true" : undefined}
                        onClick={() => update("dprCap", dpr)}
                      >
                        {dpr}× DPR
                      </button>
                    ))}
                  </div>
                </div>
              </details>
            </aside>
          </div>
        </div>
      </section>

      {/* Compact Physical Research Reference Below */}
      <section className="panel t-light" id="architecture">
        <div className="panel-inner">
          <div className="eyebrow-quiet">AAA Real-Time Graphics Stack</div>
          <div className="ripple-notes-grid">
            <article className="ripple-formula-card">
              <h3>1. All-Earth J2000 Astronomy, Orbiting Moon &amp; Hillaire 2020 Sky</h3>
              <p>
                Real J2000 bright stars across Northern &amp; Southern hemispheres
                plus 2,600 isotropic galactic-weighted stars transform via exact
                equatorial-to-horizontal Local Sidereal Time for any (lat, lon) on
                Earth, paired with the Sagittarius Galactic Milky Way, orbiting
                phase-shaded moon, and Hillaire Rayleigh-Mie-Ozone LUTs.
              </p>
            </article>
            <article className="ripple-formula-card">
              <h3>2. Wind-Physics 3D Volumetric Clouds, Rain &amp; Vapor Fog</h3>
              <p>
                Organic curl-warped Worley weather maps drive 64³ Perlin-Worley +
                32³ Worley 3D clouds with vertical wind shear &amp; convective
                updraft boiling, wind-slanted 3D parallax rain + 4-octave Lagarde
                rain ripples, and 6-step 3D wind-advected volumetric marine vapor
                fog.
              </p>
            </article>
            <article className="ripple-formula-card">
              <h3>3. Cresting Breaking Waves &amp; Spindrift Spray</h3>
              <p>
                Combines 3-cascade Radix-4 Stockham FFT swells with asymmetric
                downwind crest pitching driven by Jacobian Stokes steepness and
                bathymetry shoaling, translucent emerald lip subsurface scattering,
                3D-lit roller whitewater, Langmuir lace veins, and spindrift spray.
              </p>
            </article>
            <article className="ripple-formula-card">
              <h3>4. Bathymetry Texture, Sand Optics &amp; Bioluminescent Bay</h3>
              <p>
                A 256×256 floating-point coastal bathymetry texture couples depth,
                sand albedo, seagrass, and Pope &amp; Fry seawater absorption. At
                night, microscopic 3-octave Voronoi dinoflagellates ignite along
                fluid shear and scale inversely with lunar illumination.
              </p>
            </article>
          </div>
        </div>
      </section>
    </>
  );
}
