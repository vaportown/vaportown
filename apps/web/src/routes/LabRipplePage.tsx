import { useEffect, useMemo, useRef, useState } from "react";
import { NerdGlyph, useToast } from "@vaportown/ui";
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
import "../styles/lab.css";

type ControlTab = "atmosphere" | "clouds" | "bathymetry" | "waves" | "camera";

const TIME_STOPS: readonly { readonly label: string; readonly hours: number }[] = [
  { label: "05:56 Dawn", hours: 5.93 },
  { label: "09:30 Morning", hours: 9.5 },
  { label: "12:24 Noon", hours: 12.4 },
  { label: "16:25 Afternoon", hours: 16.42 },
  { label: "17:55 Golden", hours: 17.92 },
  { label: "18:08 Crimson", hours: 18.14 },
  { label: "18:36 Blue Hr", hours: 18.6 },
  { label: "23:15 Biolum", hours: 23.25 },
];

const CLOUD_FORMATIONS: readonly CloudFormationId[] = [
  "trade-cumulus",
  "towering-cumulonimbus",
  "stratocumulus",
  "altocumulus-mackerel",
  "cirrus-mares-tails",
  "tropical-squall",
  "clear-halo",
];

const BATHYMETRY_MAPS: readonly {
  readonly id: BathymetryMapId;
  readonly label: string;
}[] = [
  { id: "leonida-sandbars", label: "Leonida Sandbars" },
  { id: "bahamian-lagoon", label: "Bahamian Flats" },
  { id: "coral-atoll-dropoff", label: "Coral Atoll Drop-Off" },
  { id: "bioluminescent-cove", label: "Bioluminescent Cove" },
  { id: "open-shelf-slope", label: "Atlantic Shelf Slope" },
];

const SPECTRA: readonly { readonly id: OceanSpectrumModel; readonly label: string }[] = [
  { id: "horvath-tma", label: "Horvath TMA (Finite Depth)" },
  { id: "jonswap", label: "JONSWAP (Fetch)" },
  { id: "elfouhaily-unified", label: "Elfouhaily (Capillary)" },
  { id: "pierson-moskowitz", label: "Pierson-Moskowitz" },
];

const DISPLAY_MODES: readonly {
  readonly id: LeonidaDisplayMode;
  readonly label: string;
}[] = [
  { id: "cinema-agx", label: "AgX Cinema" },
  { id: "pbr-neutral", label: "PBR Neutral" },
  { id: "inspect-bathymetry", label: "Inspect Depth Map" },
  { id: "inspect-seabed", label: "Inspect Sand & Seagrass" },
  { id: "inspect-normals", label: "Inspect Normals" },
  { id: "inspect-biolum", label: "Inspect Biolum Shear" },
];

const SPEED_PRESETS: readonly { readonly label: string; readonly val: number }[] = [
  { label: "0.25×", val: 0.25 },
  { label: "0.5×", val: 0.5 },
  { label: "1×", val: 1.0 },
  { label: "2×", val: 2.0 },
  { label: "4×", val: 4.0 },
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

function Slider({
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
    <label className="ripple-slider-row">
      <span className="ripple-slider-head">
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
  const [tab, setTab] = useState<ControlTab>("atmosphere");
  const [playing, setPlaying] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [clickToRipple, setClickToRipple] = useState<boolean>(false);
  const [recording, setRecording] = useState<boolean>(false);
  const [theater, setTheater] = useState<boolean>(false);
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

  // Observatory keyboard shortcuts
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
        description: `${Object.keys(diff).length} custom parameters encoded in link hash`,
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
        description: `${telemetry.solar.clockLabel} · ${params.cloudFormation} · ${params.bathymetryMap}`,
        tone: "ok",
      });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
  }

  const displayTime = playing ? stats.simTimeSec : scrubSec;

  return (
    <>
      <LabNav active="ripple" />

      {/* 1. Leonida Hyperreal Ocean & Sky Cinema Stage */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div style={{ marginTop: 4, paddingBottom: 14, maxWidth: "94ch" }}>
            <div className="eyebrow-quiet">
              /lab/ripple · Hillaire (2020) Atmosphere · Nubis 3D Volumetric Clouds · Bathymetric Ocean
            </div>
            <h1 className="hero-claim" style={{ fontSize: "clamp(26px, 3vw, 40px)" }}>
              Leonida Hyperreal Ocean, Sky &amp; Volumetric Cloud Engine
            </h1>
            <p className="hero-sub" style={{ marginTop: 6, fontSize: 13.5 }}>
              Real-time GPU Sébastien Hillaire (2020) Rayleigh-Mie-Ozone sky LUTs,
              true 3D raymarched Perlin-Worley volumetric cloud formations reflected
              via mipmapped hemisphere envmaps, 3-cascade Radix-4 Stockham FFT swells,
              spatially-varying 2D bathymetry &amp; sand-coupled water radiative
              transfer, and hydrodynamic nighttime bioluminescence.
            </p>
          </div>

          <div className="ripple-cinema-frame" data-theater={theater ? "true" : undefined}>
            <div className="ripple-cinema-bar">
              <div className="ripple-cinema-title">
                <strong>
                  {stats.fftSupported
                    ? `Radix-4 FFT 3×${params.fftSize}²`
                    : "Analytical Fallback"}
                </strong>
                <span className="ripple-stat-pill">
                  {telemetry.solar.clockLabel} · {telemetry.solar.phaseLabel}
                </span>
                <span className="ripple-stat-pill">{telemetry.cloudProfile.label}</span>
                <span className="ripple-stat-pill">
                  {stats.fps} fps ({stats.frameMs} ms)
                </span>
              </div>

              <div className="ripple-chip-group">
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={clickToRipple ? "true" : undefined}
                  onClick={() => setClickToRipple((v) => !v)}
                  title="Click or drag on the water to carve live 256² GPU PDE wakes (glows bright cyan at night!)"
                >
                  {clickToRipple ? "Click-to-Ripple: ON" : "Click-to-Ripple"}
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  onClick={() => stageRef.current?.dropImpulse()}
                >
                  Drop Splash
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
                  {theater ? "Standard" : "Theater"}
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
                  {recording ? "Rec 4s…" : "Rec WebM"}
                </button>
              </div>
            </div>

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

            {/* Diurnal 24-Hour Solar Clock Scrubber Bar */}
            <div className="ripple-transport-bar" aria-label="Time of day controls">
              <span className="ripple-metric-label" style={{ whiteSpace: "nowrap" }}>
                24h Solar Clock
              </span>
              <label className="ripple-slider-row" style={{ margin: 0 }}>
                <span className="ripple-slider-head">
                  <span>
                    {telemetry.solar.clockLabel} · {telemetry.solar.phaseLabel} (Sun{" "}
                    {telemetry.solar.sunElevationDeg >= 0 ? "+" : ""}
                    {telemetry.solar.sunElevationDeg.toFixed(1)}°)
                  </span>
                  <span>
                    {telemetry.solar.nightFactor > 0.25
                      ? `Biolum ${Math.round(telemetry.solar.nightFactor * 100)}%`
                      : `Ozone ${params.ozoneConcentration.toFixed(2)}×`}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={0.02}
                  value={params.timeOfDayHours}
                  onChange={(e) => update("timeOfDayHours", Number(e.target.value))}
                />
              </label>

              <div className="ripple-chip-group" style={{ gridColumn: "span 2" }}>
                {TIME_STOPS.map((stop) => (
                  <button
                    key={stop.label}
                    type="button"
                    className="sl-chip-btn"
                    data-active={
                      Math.abs(params.timeOfDayHours - stop.hours) < 0.14 ? "true" : undefined
                    }
                    onClick={() => update("timeOfDayHours", stop.hours)}
                  >
                    {stop.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Precision Wave Simulation Time Transport Bar */}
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
                <button
                  type="button"
                  className="sl-chip-btn"
                  onClick={() => handleStepFrame(-1 / 60)}
                >
                  −1f
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  onClick={() => handleStepFrame(1 / 60)}
                >
                  +1f
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  onClick={() => handleTimeScrub(0)}
                >
                  t=0
                </button>
              </div>

              <label className="ripple-slider-row" style={{ margin: 0 }}>
                <span className="ripple-slider-head">
                  <span>Wave phase scrub</span>
                  <span>{displayTime.toFixed(2)} s</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={120}
                  step={0.02}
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
                  min={-2.0}
                  max={4.0}
                  step={0.05}
                  value={params.timeScale}
                  onChange={(e) => update("timeScale", Number(e.target.value))}
                />
              </label>

              <div className="ripple-chip-group">
                {SPEED_PRESETS.map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    className="sl-chip-btn"
                    data-active={Math.abs(params.timeScale - sp.val) < 0.02 ? "true" : undefined}
                    onClick={() => update("timeScale", sp.val)}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Instant 3D Volumetric Cloud Formation & Display Mode Strip */}
          <div className="ripple-post-strip" role="group" aria-label="3D volumetric cloud formations">
            <div className="ripple-chip-group">
              <span className="ripple-metric-label" style={{ marginRight: 6 }}>
                3D Clouds
              </span>
              {CLOUD_FORMATIONS.map((id) => {
                const prof = CLOUD_FORMATION_PROFILES[id];
                return (
                  <button
                    key={id}
                    type="button"
                    className="sl-chip-btn"
                    data-active={params.cloudFormation === id ? "true" : undefined}
                    title={prof.meteorology}
                    onClick={() => update("cloudFormation", id)}
                  >
                    {prof.label}
                  </button>
                );
              })}
            </div>
            <div className="ripple-chip-group">
              <button type="button" className="btn" onClick={copyShareLink}>
                <span>Copy link</span>
              </button>
              <button type="button" className="btn" onClick={copyPresetJson}>
                <NerdGlyph name="code" size="sm" />
                <span>Copy JSON</span>
              </button>
            </div>
          </div>

          {/* Display / Physical Inspection Strip */}
          <div className="ripple-post-strip" style={{ marginTop: 10 }}>
            <div className="ripple-chip-group">
              <span className="ripple-metric-label" style={{ marginRight: 6 }}>
                Render / Inspect
              </span>
              {DISPLAY_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="sl-chip-btn"
                  data-active={params.displayMode === m.id ? "true" : undefined}
                  onClick={() => update("displayMode", m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Physical Oceanography, Bathymetry & Atmosphere Telemetry Strip */}
          <div className="ripple-telemetry-bar" aria-label="Leonida physical telemetry">
            <div className="ripple-metric">
              <span className="ripple-metric-label">Solar / Atmosphere</span>
              <span className="ripple-metric-val">
                {telemetry.solar.clockLabel} · {telemetry.solar.sunElevationDeg.toFixed(1)}°
              </span>
              <span className="ripple-metric-sub">
                Turb {params.aerosolTurbidity.toFixed(2)} · O₃ {params.ozoneConcentration.toFixed(2)}×
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">3D Cloud Deck</span>
              <span className="ripple-metric-val">
                {Math.round(params.cloudCoverage * 100)}% cover
              </span>
              <span className="ripple-metric-sub">{telemetry.cloudProfile.meteorology}</span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Bathymetry Texture</span>
              <span className="ripple-metric-val">
                {stats.minDepthM.toFixed(1)}–{stats.maxDepthM.toFixed(0)} m
              </span>
              <span className="ripple-metric-sub">
                Mean {stats.meanDepthM.toFixed(1)} m · Sand {params.sandColorHex}
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">RGB Attenuation 1/Kd</span>
              <span className="ripple-metric-val">
                {telemetry.attenuationDepthRgbM[0].toFixed(1)} / {telemetry.attenuationDepthRgbM[1].toFixed(0)} /{" "}
                {telemetry.attenuationDepthRgbM[2].toFixed(0)} m
              </span>
              <span className="ripple-metric-sub">
                Clarity {params.waterClarity.toFixed(2)}× · Chl {params.chlorophyllMgM3.toFixed(2)}
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Sea State &amp; Swells</span>
              <span className="ripple-metric-val">
                Bft {telemetry.beaufort} · Hs {telemetry.significantWaveHeightM.toFixed(2)} m
              </span>
              <span className="ripple-metric-sub">
                {params.windSpeedMps.toFixed(1)} m/s · Tp {telemetry.peakPeriodSec.toFixed(1)} s
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">GPU FFT &amp; Fresnel</span>
              <span className="ripple-metric-val">
                {telemetry.spectralModes.toLocaleString()} modes
              </span>
              <span className="ripple-metric-sub">
                F {(telemetry.fresnelAtView * 100).toFixed(1)}% · σ {telemetry.rmsSlopeDeg.toFixed(1)}°
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Leonida Coastal Scenarios + Exhaustive 5-Tab Workbench */}
      <section className="panel t-paper" id="leonida-controls">
        <div className="panel-inner">
          <div>
            <div className="eyebrow-quiet">Leonida Bay Coastal Scenarios</div>
            <h2 className="section-title" style={{ marginTop: 4 }}>
              Explore dawn, noon, golden sunsets, 3D storm clouds &amp; bioluminescent midnight
            </h2>
          </div>

          <div className="ripple-preset-grid">
            {LEONIDA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="ripple-preset-card"
                data-active={activePresetId === preset.id ? "true" : undefined}
                onClick={() => applyPreset(preset.id)}
              >
                <span className="ripple-preset-cat">{preset.badge}</span>
                <strong>{preset.name}</strong>
                <p>{preset.subtitle}</p>
              </button>
            ))}
          </div>

          {/* 5-Tab Leonida Physical Parameter Matrix */}
          <div className="ripple-deck-tabs" role="tablist" aria-label="Leonida simulation controls">
            {(
              [
                ["atmosphere", "1. Time of Day & Hillaire Sky"],
                ["clouds", "2. 3D Volumetric Clouds (Nubis)"],
                ["bathymetry", "3. Bathymetry, Sand & Bioluminescence"],
                ["waves", "4. Ocean Turbulence, Swells & Wakes"],
                ["camera", "5. Camera, GPU FFT & Quality"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className="sl-chip-btn"
                data-active={tab === id ? "true" : undefined}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TAB 1: Time of Day & Hillaire (2020) Physical Atmosphere */}
          {tab === "atmosphere" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>24-Hour Solar &amp; Lunar Ephemeris</h3>
                <Slider
                  label="Time of day (local solar clock)"
                  valueText={`${telemetry.solar.clockLabel} (${telemetry.solar.phaseLabel})`}
                  min={0}
                  max={24}
                  step={0.02}
                  value={params.timeOfDayHours}
                  onChange={(v) => update("timeOfDayHours", v)}
                />
                <Slider
                  label="Coastal sun azimuth rotation"
                  valueText={`${params.sunAzimuthOffsetDeg}°`}
                  min={-180}
                  max={180}
                  step={2}
                  value={params.sunAzimuthOffsetDeg}
                  onChange={(v) => update("sunAzimuthOffsetDeg", v)}
                />
                <Slider
                  label="Subtropical latitude (25.8° = Florida Keys)"
                  valueText={`${params.latitudeDeg.toFixed(1)}° N`}
                  min={10}
                  max={48}
                  step={0.5}
                  value={params.latitudeDeg}
                  onChange={(v) => update("latitudeDeg", v)}
                />
                <Slider
                  label="Lunar phase illumination (night sky & moonlight)"
                  valueText={`${Math.round(params.moonPhase * 100)}%`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={params.moonPhase}
                  onChange={(v) => update("moonPhase", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Hillaire (2020) Sunset &amp; Rayleigh-Mie-Ozone LUTs</h3>
                <Slider
                  label="Aerosol turbidity (maritime clean → Saharan dust)"
                  valueText={`${params.aerosolTurbidity.toFixed(2)}×`}
                  min={0.15}
                  max={3.0}
                  step={0.04}
                  value={params.aerosolTurbidity}
                  onChange={(v) => update("aerosolTurbidity", v)}
                />
                <Slider
                  label="Stratospheric Ozone (Chappuis blue-hour & pink sunset)"
                  valueText={`${params.ozoneConcentration.toFixed(2)}×`}
                  min={0.2}
                  max={2.5}
                  step={0.05}
                  value={params.ozoneConcentration}
                  onChange={(v) => update("ozoneConcentration", v)}
                />
                <Slider
                  label="Mie scattering anisotropy g (solar aureole)"
                  valueText={params.mieAnisotropy.toFixed(2)}
                  min={0.55}
                  max={0.92}
                  step={0.01}
                  value={params.mieAnisotropy}
                  onChange={(v) => update("mieAnisotropy", v)}
                />
                <Slider
                  label="Rayleigh air density scale"
                  valueText={`${params.rayleighScale.toFixed(2)}×`}
                  min={0.5}
                  max={1.8}
                  step={0.04}
                  value={params.rayleighScale}
                  onChange={(v) => update("rayleighScale", v)}
                />
                <Slider
                  label="Planetary ocean multi-scatter bounce albedo"
                  valueText={params.groundAlbedo.toFixed(2)}
                  min={0.05}
                  max={0.6}
                  step={0.02}
                  value={params.groundAlbedo}
                  onChange={(v) => update("groundAlbedo", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Cinema Exposure &amp; Bloom Grading</h3>
                <Slider
                  label="Manual exposure offset (EV)"
                  valueText={`${params.exposureEv >= 0 ? "+" : ""}${params.exposureEv.toFixed(2)} EV`}
                  min={-2.5}
                  max={2.5}
                  step={0.05}
                  value={params.exposureEv}
                  onChange={(v) => update("exposureEv", v)}
                />
                <Slider
                  label="Dual-Kawase HDR bloom intensity"
                  valueText={params.bloomIntensity.toFixed(2)}
                  min={0}
                  max={1.2}
                  step={0.02}
                  value={params.bloomIntensity}
                  onChange={(v) => update("bloomIntensity", v)}
                />
                <p className="ps-note" style={{ marginTop: 6 }}>
                  Sky transmittance, infinite-order multiple scattering, and
                  horizon-dense Sky-View LUTs are computed on the GPU via
                  Sébastien Hillaire’s SIGGRAPH 2020 model. Water &amp; 3D clouds
                  automatically inherit exact sunset reddening and ozone twilight!
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: True 3D Volumetric Clouds (Nubis / Frostbite / UE5) */}
          {tab === "clouds" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>Real Meteorological 3D Cloud Formations</h3>
                <div className="ripple-chip-group">
                  {CLOUD_FORMATIONS.map((id) => {
                    const prof = CLOUD_FORMATION_PROFILES[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        className="sl-chip-btn"
                        data-active={params.cloudFormation === id ? "true" : undefined}
                        onClick={() => update("cloudFormation", id)}
                      >
                        {prof.label}
                      </button>
                    );
                  })}
                </div>
                <p className="ps-note" style={{ marginTop: 6 }}>
                  Active profile: <strong>{telemetry.cloudProfile.meteorology}</strong>.
                  Raymarched through curved planetary shells using tileable 64³
                  Perlin-Worley + 32³ Worley detail 3D textures and reflected live
                  onto every ocean wave via a mipmapped HDR hemisphere envmap.
                </p>
              </div>

              <div className="ripple-control-panel">
                <h3>3D Volumetric Cloud Sculpture</h3>
                <Slider
                  label="Sky cloud coverage (clear ↔ overcast)"
                  valueText={`${Math.round(params.cloudCoverage * 100)}%`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={params.cloudCoverage}
                  onChange={(v) => update("cloudCoverage", v)}
                />
                <Slider
                  label="Volumetric optical density σt"
                  valueText={`${params.cloudDensity.toFixed(2)}×`}
                  min={0.2}
                  max={2.5}
                  step={0.04}
                  value={params.cloudDensity}
                  onChange={(v) => update("cloudDensity", v)}
                />
                <Slider
                  label="Vertical tower & anvil height scale"
                  valueText={`${params.cloudHeightScale.toFixed(2)}×`}
                  min={0.5}
                  max={2.0}
                  step={0.04}
                  value={params.cloudHeightScale}
                  onChange={(v) => update("cloudHeightScale", v)}
                />
                <Slider
                  label="3D Worley cauliflower edge erosion"
                  valueText={`${Math.round(params.cloudErosion * 100)}%`}
                  min={0.1}
                  max={1.0}
                  step={0.02}
                  value={params.cloudErosion}
                  onChange={(v) => update("cloudErosion", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Multi-Scattering, Wind &amp; Ocean Shadows</h3>
                <Slider
                  label="Silver-lining forward scatter & multi-scatter"
                  valueText={`${params.cloudSilverLining.toFixed(2)}×`}
                  min={0.2}
                  max={2.0}
                  step={0.04}
                  value={params.cloudSilverLining}
                  onChange={(v) => update("cloudSilverLining", v)}
                />
                <Slider
                  label="3D cloud shadows projected onto ocean & sandbars"
                  valueText={`${Math.round(params.cloudShadows * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.03}
                  value={params.cloudShadows}
                  onChange={(v) => update("cloudShadows", v)}
                />
                <Slider
                  label="3D cloud drift velocity"
                  valueText={`${params.cloudWindSpeed.toFixed(2)}×`}
                  min={0}
                  max={3.0}
                  step={0.05}
                  value={params.cloudWindSpeed}
                  onChange={(v) => update("cloudWindSpeed", v)}
                />
                <div className="ripple-chip-group" style={{ marginTop: 6 }}>
                  {(["fast", "balanced", "ultra"] as const satisfies readonly CloudQualityTier[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="sl-chip-btn"
                      data-active={params.cloudQuality === q ? "true" : undefined}
                      onClick={() => update("cloudQuality", q)}
                    >
                      Raymarch: {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Spatially-Varying Bathymetry, Sand & Night Bioluminescent Bay */}
          {tab === "bathymetry" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>2D Bathymetry Depth Texture &amp; Sand Albedo</h3>
                <div className="ripple-chip-group">
                  {BATHYMETRY_MAPS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className="sl-chip-btn"
                      data-active={params.bathymetryMap === b.id ? "true" : undefined}
                      onClick={() => update("bathymetryMap", b.id)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
                <div className="ripple-chip-group" style={{ marginTop: 4 }}>
                  {(["bahamas-white", "leonida-gold", "pink-coral", "volcanic-black"] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      className="sl-chip-btn"
                      data-active={params.sandPreset === sp ? "true" : undefined}
                      title={SAND_PRESET_COLORS[sp].note}
                      onClick={() => selectSandPreset(sp)}
                    >
                      {SAND_PRESET_COLORS[sp].label}
                    </button>
                  ))}
                </div>
                <div className="ripple-color-grid">
                  <label className="ripple-color-field">
                    <span>Custom Sand Albedo</span>
                    <input
                      type="color"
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
                  </label>
                </div>
                <Slider
                  label="Continental shelf depth scale"
                  valueText={`${params.shelfDepthScale.toFixed(2)}× (${stats.minDepthM.toFixed(1)}–${stats.maxDepthM.toFixed(0)} m)`}
                  min={0.4}
                  max={2.2}
                  step={0.04}
                  value={params.shelfDepthScale}
                  onChange={(v) => update("shelfDepthScale", v)}
                />
                <Slider
                  label="Sandbar & tidal channel relief"
                  valueText={`${params.sandbarRelief.toFixed(2)}×`}
                  min={0}
                  max={1.5}
                  step={0.04}
                  value={params.sandbarRelief}
                  onChange={(v) => update("sandbarRelief", v)}
                />
                <Slider
                  label="Seagrass meadows & limestone reef patches"
                  valueText={`${Math.round(params.seagrassCoverage * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.03}
                  value={params.seagrassCoverage}
                  onChange={(v) => update("seagrassCoverage", v)}
                />
                <Slider
                  label="Bathymetry layout seed"
                  valueText={`#${params.bathymetrySeed}`}
                  min={1}
                  max={99}
                  step={1}
                  value={params.bathymetrySeed}
                  onChange={(v) => update("bathymetrySeed", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Seawater Bio-Optics (Pope &amp; Fry + Jerlov)</h3>
                <Slider
                  label="Water optical clarity (turbid lagoon → Bahamas I)"
                  valueText={`${params.waterClarity.toFixed(2)}×`}
                  min={0.15}
                  max={1.5}
                  step={0.03}
                  value={params.waterClarity}
                  onChange={(v) => update("waterClarity", v)}
                />
                <Slider
                  label="Chlorophyll-a phytoplankton (sapphire → emerald)"
                  valueText={`${params.chlorophyllMgM3.toFixed(2)} mg/m³`}
                  min={0.02}
                  max={3.0}
                  step={0.03}
                  value={params.chlorophyllMgM3}
                  onChange={(v) => update("chlorophyllMgM3", v)}
                />
                <Slider
                  label="Snell-refracted seabed caustics"
                  valueText={`${params.causticIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.causticIntensity}
                  onChange={(v) => update("causticIntensity", v)}
                />
                <Slider
                  label="Prismatic RGB chromatic caustic dispersion"
                  valueText={`${Math.round(params.chromaticCaustics * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.04}
                  value={params.chromaticCaustics}
                  onChange={(v) => update("chromaticCaustics", v)}
                />
                <Slider
                  label="Subsurface wave-crest forward scattering"
                  valueText={`${params.sssIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.sssIntensity}
                  onChange={(v) => update("sssIntensity", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Bioluminescent Bay (Night Dinoflagellates)</h3>
                <Slider
                  label="Bioluminescence intensity (active at twilight/night)"
                  valueText={`${params.bioluminescence.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.bioluminescence}
                  onChange={(v) => update("bioluminescence", v)}
                />
                <Slider
                  label="Fluid shear flash threshold"
                  valueText={params.bioShearThreshold.toFixed(2)}
                  min={0.05}
                  max={0.95}
                  step={0.02}
                  value={params.bioShearThreshold}
                  onChange={(v) => update("bioShearThreshold", v)}
                />
                <Slider
                  label="Drifting underwater micro-plankton sparkle"
                  valueText={`${Math.round(params.bioAmbientPlankton * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.03}
                  value={params.bioAmbientPlankton}
                  onChange={(v) => update("bioAmbientPlankton", v)}
                />
                <div className="ripple-color-grid">
                  <label className="ripple-color-field">
                    <span>Emission Tint (480nm)</span>
                    <input
                      type="color"
                      value={params.bioColorHex}
                      onChange={(e) => update("bioColorHex", e.target.value)}
                    />
                  </label>
                </div>
                <p className="ps-note" style={{ marginTop: 4 }}>
                  Scrub the 24h clock past <strong>19:00</strong> (or click{" "}
                  <strong>Bioluminescent Midnight Bay</strong>) and enable{" "}
                  <strong>Click-to-Ripple</strong> or <strong>Kelvin Wake</strong>{" "}
                  to watch glowing dinoflagellates ignite along physical fluid shear!
                </p>
              </div>
            </div>
          )}

          {/* TAB 4: Ocean Waves, Turbulence & GPU PDE Wakes */}
          {tab === "waves" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>3-Cascade Horvath / Elfouhaily Wave Spectrum</h3>
                <div className="ripple-chip-group">
                  {SPECTRA.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      className="sl-chip-btn"
                      data-active={params.spectrum === sp.id ? "true" : undefined}
                      onClick={() => update("spectrum", sp.id)}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
                <Slider
                  label="Wind speed U10 (calm mirror → Bft 9 storm)"
                  valueText={`${params.windSpeedMps.toFixed(1)} m/s (Bft ${telemetry.beaufort})`}
                  min={0.5}
                  max={26}
                  step={0.2}
                  value={params.windSpeedMps}
                  onChange={(v) => update("windSpeedMps", v)}
                />
                <Slider
                  label="Wind bearing"
                  valueText={`${params.windAngleDeg}°`}
                  min={-180}
                  max={180}
                  step={2}
                  value={params.windAngleDeg}
                  onChange={(v) => update("windAngleDeg", v)}
                />
                <Slider
                  label="Fetch distance F"
                  valueText={`${params.fetchKm} km`}
                  min={5}
                  max={500}
                  step={5}
                  value={params.fetchKm}
                  onChange={(v) => update("fetchKm", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Turbulence, Swells, Choppiness &amp; Self-Optics</h3>
                <Slider
                  label="Wave turbulence / amplitude gain"
                  valueText={`${params.turbulence.toFixed(2)}×`}
                  min={0.15}
                  max={2.0}
                  step={0.03}
                  value={params.turbulence}
                  onChange={(v) => update("turbulence", v)}
                />
                <Slider
                  label="Horvath swell directional elongation"
                  valueText={`${Math.round(params.swell * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.02}
                  value={params.swell}
                  onChange={(v) => update("swell", v)}
                />
                <Slider
                  label="Oblique cross-swell angle offset"
                  valueText={`${params.swellOffsetDeg}°`}
                  min={-90}
                  max={90}
                  step={2}
                  value={params.swellOffsetDeg}
                  onChange={(v) => update("swellOffsetDeg", v)}
                />
                <Slider
                  label="Horizontal choppiness λ"
                  valueText={params.choppiness.toFixed(2)}
                  min={0}
                  max={1.6}
                  step={0.03}
                  value={params.choppiness}
                  onChange={(v) => update("choppiness", v)}
                />
                <Slider
                  label="Wave-on-wave multi-bounce self-reflection"
                  valueText={`${Math.round(params.selfReflection * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.04}
                  value={params.selfReflection}
                  onChange={(v) => update("selfReflection", v)}
                />
                <Slider
                  label="Wave-crest sun self-shadowing"
                  valueText={`${Math.round(params.selfShadow * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.04}
                  value={params.selfShadow}
                  onChange={(v) => update("selfShadow", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Capillary Ripples, Foam, Rain &amp; Kelvin Wake</h3>
                <Slider
                  label="Capillary spectrum boost (Cascade 2)"
                  valueText={`${params.capillaryBoost.toFixed(2)}×`}
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={params.capillaryBoost}
                  onChange={(v) => update("capillaryBoost", v)}
                />
                <Slider
                  label="4th-octave micro-capillary detail"
                  valueText={`${params.microDetail.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={params.microDetail}
                  onChange={(v) => update("microDetail", v)}
                />
                <Slider
                  label="Jacobian persistent whitecap foam"
                  valueText={`${params.foamIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.foamIntensity}
                  onChange={(v) => update("foamIntensity", v)}
                />
                <Slider
                  label="Tropical raindrop impacts"
                  valueText={`${Math.round(params.rainAmount * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.03}
                  value={params.rainAmount}
                  onChange={(v) => update("rainAmount", v)}
                />
                <Slider
                  label="Live 256² GPU PDE Kelvin 19.47° boat wake"
                  valueText={`${params.kelvinWake.toFixed(2)}×`}
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={params.kelvinWake}
                  onChange={(v) => update("kelvinWake", v)}
                />
              </div>
            </div>
          )}

          {/* TAB 5: Camera, GPU FFT Resolution & Quality */}
          {tab === "camera" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>GPU Radix-4 FFT &amp; Cloud Quality</h3>
                <div className="ripple-chip-group">
                  {([64, 128, 256] as const satisfies readonly FftResolution[]).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="sl-chip-btn"
                      data-active={params.fftSize === n ? "true" : undefined}
                      onClick={() => update("fftSize", n)}
                    >
                      {n}²×3 ({(3 * n * n).toLocaleString()} modes)
                    </button>
                  ))}
                </div>
                <div className="ripple-chip-group" style={{ marginTop: 6 }}>
                  {([0.75, 1.0, 1.5, 2.0] as const).map((dpr) => (
                    <button
                      key={dpr}
                      type="button"
                      className="sl-chip-btn"
                      data-active={Math.abs(params.dprCap - dpr) < 0.02 ? "true" : undefined}
                      onClick={() => update("dprCap", dpr)}
                    >
                      {dpr}× DPR
                    </button>
                  ))}
                </div>
                <div className="ripple-chip-group" style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className="sl-chip-btn"
                    data-active={params.fxaaEnabled ? "true" : undefined}
                    onClick={() => update("fxaaEnabled", !params.fxaaEnabled)}
                  >
                    FXAA 3.11 Edge AA: {params.fxaaEnabled ? "ON" : "OFF"}
                  </button>
                </div>
              </div>

              <div className="ripple-control-panel">
                <h3>Camera Rig &amp; Lens</h3>
                <Slider
                  label="Pitch angle above horizon"
                  valueText={`${params.cameraPitchDeg}°`}
                  min={4}
                  max={84}
                  step={1}
                  value={params.cameraPitchDeg}
                  onChange={(v) => update("cameraPitchDeg", v)}
                />
                <Slider
                  label="Yaw orbit azimuth"
                  valueText={`${params.cameraYawDeg}°`}
                  min={-180}
                  max={180}
                  step={2}
                  value={params.cameraYawDeg}
                  onChange={(v) => update("cameraYawDeg", v)}
                />
                <Slider
                  label="Altitude / Distance"
                  valueText={`${params.cameraDistM} m`}
                  min={6}
                  max={65}
                  step={1}
                  value={params.cameraDistM}
                  onChange={(v) => update("cameraDistM", v)}
                />
                <Slider
                  label="Vertical FOV"
                  valueText={`${params.fovDeg}°`}
                  min={28}
                  max={72}
                  step={1}
                  value={params.fovDeg}
                  onChange={(v) => update("fovDeg", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Export &amp; Reset</h3>
                <div className="cta-row" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => applyPreset("leonida-golden-hour")}
                  >
                    Reset to Leonida Golden Hour
                  </button>
                  <button type="button" className="btn btn-primary" onClick={saveSnapshot}>
                    Save PNG Snapshot
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. AAA Graphics Research & Physical Architecture Notes */}
      <section className="panel t-light" id="architecture">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Research &amp; Real-Time GPU Pipeline</div>
          <div className="section-head">
            <h2 className="section-title">
              Inside the Leonida Ocean, Hillaire Atmosphere &amp; 3D Volumetric Cloud Stack
            </h2>
            <p className="section-lead">
              Built on the same SIGGRAPH &amp; AAA rendering pillars behind Unreal
              Engine 5, Guerrilla’s Nubis clouds, and modern open-world coastal
              engines — engineered to hit 60 fps on any WebGL 2 device.
            </p>
          </div>

          <div className="ripple-notes-grid">
            <article className="ripple-formula-card">
              <h3>1. Sébastien Hillaire (2020) Rayleigh-Mie-Ozone LUTs</h3>
              <p>
                Precomputes Transmittance (256×64), infinite-order Multi-Scattering
                (32×32), and horizon-dense Sky-View (256×128) RGBA16F LUTs on the
                GPU. Including the stratospheric Ozone Chappuis absorption band
                (25 km tent) produces authentic deep cobalt twilight zeniths and
                rose-amber Belt of Venus sunsets at zero steady-state frame cost.
              </p>
              <code className="ripple-formula-code">
                σ_t(h) = σ_R·e^(-h/8) + σ_M·e^(-h/1.2) + σ_O3·max(0, 1 − |h−25|/15){"\n"}
                Ψ_ms = L_2nd / (1 − f_ms)
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>2. True 3D Volumetric Clouds (Nubis / Frostbite)</h3>
              <p>
                Raymarches curved planetary cloud shells through tileable 64³
                Perlin-Worley + 32³ Worley erosion Data3DTextures driven by
                meteorological weather maps for 7 real formations. Uses Wrenninge
                3-octave multi-scattering, dual-lobe HG silver linings, and a
                real-time mipmapped hemisphere envmap so every wave reflects true
                3D clouds in one lookup.
              </p>
              <code className="ripple-formula-code">
                L_ms = Σ(n=0..2) b^n · exp(−τ·a^n) · HG_dual(cosθ, c^n){"\n"}
                powder = 1 − exp(−2·ρ·Δs)
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>3. Spatially-Varying Bathymetry &amp; Sand Radiative Transfer</h3>
              <p>
                A 256×256 floating-point coastal bathymetry texture encodes exact
                water depth h(x,z), seagrass/reef substrate, sand ripples, and
                dinoflagellate pockets. Water color emerges physically from Pope
                &amp; Fry seawater absorption + Chlorophyll-a + textured sand
                albedo + prismatic RGB Snell caustics + Hillaire downwelling sky
                and drifting 3D cloud shadows.
              </p>
              <code className="ripple-formula-code">
                L_water = ρ_seabed · E_down · e^(−σ_t(L_d + L_u)) + (σ_b/σ_t)(1 − e^(−σ_t·L_u)) · E_sky{"\n"}
                h(x, z) = texture(uBathymetryTex, uv).r
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>4. Radix-4 GPU FFT Swells &amp; Bioluminescent Shear</h3>
              <p>
                Three incommensurate Mixed Radix-4 / Radix-2 Stockham FFT cascades
                couple with bathymetric shoaling and a 256² GPU HalfFloat 2D PDE
                wake solver. At night, Jacobian crest folding, shallow sandbar
                surge, interactive pointer trails, and Kelvin 19.47° boat wakes
                excite 480 nm Pyrodinium dinoflagellate bioluminescence.
              </p>
              <code className="ripple-formula-code">
                J = (1 + λ·∂Dx/∂x)(1 + λ·∂Dz/∂z) − (λ·∂Dx/∂z)²{"\n"}
                I_bio = smoothstep(τ_shear, shear_J + shear_PDE + shear_shoal) · ρ_bio
              </code>
            </article>
          </div>
        </div>
      </section>
    </>
  );
}
