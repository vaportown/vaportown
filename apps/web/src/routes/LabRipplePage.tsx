import { useEffect, useMemo, useRef, useState } from "react";
import { NerdGlyph, useToast } from "@vaportown/ui";
import {
  DEFAULT_RIPPLE_STUDIO_PARAMS,
  RIPPLE_STUDIO_PRESETS,
  evaluateStudioTelemetry,
  type DiagnosticAovMode,
  type FftResolution,
  type OceanSpectrumModel,
  type PostProcessMode,
  type RippleIsolationSource,
  type RippleStudioParams,
  type SkyEnvironmentMode,
} from "@vaportown/mockups/ocean-spectrum";
import { LabNav } from "../components/lab/LabNav";
import {
  RippleStage3D,
  type RippleEngineStats,
  type RippleStage3DHandle,
} from "../components/lab/RippleStage3D";
import "../styles/lab.css";

type ControlTab = "waves" | "lighting" | "optics" | "post" | "camera";

const POST_MODES: readonly {
  readonly id: PostProcessMode;
  readonly label: string;
  readonly hint: string;
}[] = [
  { id: "agx-cinema", label: "AgX Cinema", hint: "Hue-preserving filmic HDR + Kawase bloom" },
  { id: "light-ripples-white", label: "Light Ripples · White/Black", hint: "Isolates luminous water ripples in pure white on black" },
  { id: "anamorphic-chrome", label: "Anamorphic Chrome", hint: "Horizontal anamorphic lens streaks off chrome peaks" },
  { id: "inverted-ink", label: "Vapor Ink · Black/Paper", hint: "Carbon-ink water highlights on warm archival paper" },
  { id: "iso-contours", label: "Iso-Contours", hint: "Glowing topographic iso-luminance ripple rings" },
  { id: "sobel-etch", label: "Sobel Etch", hint: "Screen-space Sobel ripple edge filaments" },
  { id: "halftone-litho", label: "Halftone Litho", hint: "Rotated monochrome halftone highlight print" },
  { id: "pbr-neutral", label: "Khronos PBR Neutral", hint: "Color-faithful neutral display transform" },
  { id: "aces-filmic", label: "ACES Filmic", hint: "Classic ACES RRT/ODT curve" },
  { id: "diagnostic-aov", label: "Diagnostic AOV", hint: "Raw Normals, Fresnel, Glitter, Jacobian, Caustics" },
];

const AOV_MODES: readonly { readonly id: DiagnosticAovMode; readonly label: string }[] = [
  { id: "normals", label: "Surface Normals XYZ" },
  { id: "fresnel", label: "Fresnel + Brewster" },
  { id: "glitter", label: "GGX Specular Glitter" },
  { id: "jacobian-foam", label: "Jacobian Folding & Foam" },
  { id: "cascades-height", label: "3-Cascade Elevation" },
  { id: "caustics-depth", label: "Beer-Lambert & Caustics" },
];

const RIPPLE_SOURCES: readonly {
  readonly id: RippleIsolationSource;
  readonly label: string;
  readonly hint: string;
}[] = [
  { id: "beauty-glint", label: "Combined Glint", hint: "Full HDR beauty luminance + local high-pass crest separation" },
  { id: "specular-pure", label: "Pure Specular (MRT)", hint: "Exact physical specular & sky reflection glint channel only" },
  { id: "fresnel-rim", label: "Fresnel Rim (MRT)", hint: "Exact grazing-angle Fresnel reflectance modulated by wave slope" },
  { id: "crest-curvature", label: "Crest Curvature (MRT)", hint: "Hydrodynamic wave crests, steepness, and Jacobian compression" },
  { id: "foam-folding", label: "Foam & Wake (MRT)", hint: "Persistent Jacobian whitecaps & GPU PDE Kelvin wake foam" },
];

function decodeInitialParamsFromHash(): RippleStudioParams {
  if (typeof window === "undefined") return DEFAULT_RIPPLE_STUDIO_PARAMS;
  try {
    const hash = window.location.hash;
    if (!hash.startsWith("#s=")) return DEFAULT_RIPPLE_STUDIO_PARAMS;
    const raw = decodeURIComponent(hash.slice(3));
    const parsed = JSON.parse(atob(raw)) as Partial<RippleStudioParams>;
    return { ...DEFAULT_RIPPLE_STUDIO_PARAMS, ...parsed };
  } catch {
    return DEFAULT_RIPPLE_STUDIO_PARAMS;
  }
}

const SPECTRA: readonly { readonly id: OceanSpectrumModel; readonly label: string }[] = [
  { id: "horvath-tma", label: "Horvath TMA (Depth)" },
  { id: "jonswap", label: "JONSWAP (Fetch)" },
  { id: "elfouhaily-unified", label: "Elfouhaily (Capillary)" },
  { id: "pierson-moskowitz", label: "Pierson-Moskowitz" },
];

const SKY_MODES: readonly { readonly id: SkyEnvironmentMode; readonly label: string }[] = [
  { id: "studio-chrome", label: "Studio Chrome Cyclorama" },
  { id: "physical-atmosphere", label: "Physical Rayleigh-Mie Sky" },
  { id: "neon-architectural", label: "Neon Architectural" },
  { id: "custom-gradient", label: "Custom Sky Gradient" },
];

const SPEED_PRESETS: readonly { readonly label: string; readonly val: number }[] = [
  { label: "-0.5×", val: -0.5 },
  { label: "0.1×", val: 0.1 },
  { label: "0.25×", val: 0.25 },
  { label: "0.5×", val: 0.5 },
  { label: "1×", val: 1.0 },
  { label: "2×", val: 2.0 },
  { label: "4×", val: 4.0 },
];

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
  const stageRef = useRef<RippleStage3DHandle | null>(null);

  const [params, setParams] = useState<RippleStudioParams>(decodeInitialParamsFromHash);
  const [activePresetId, setActivePresetId] = useState<string>("studio-chrome-obsidian");
  const [presetFilter, setPresetFilter] = useState<"all" | "chrome" | "post" | "atmosphere" | "extreme">("all");
  const [tab, setTab] = useState<ControlTab>("post");
  const [playing, setPlaying] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [autoOrbit, setAutoOrbit] = useState<boolean>(false);
  const [clickToRipple, setClickToRipple] = useState<boolean>(false);
  const [splitCompare, setSplitCompare] = useState<boolean>(false);
  const [splitPos, setSplitPos] = useState<number>(0.5);
  const [recording, setRecording] = useState<boolean>(false);
  const [theater, setTheater] = useState<boolean>(false);
  const [scrubSec, setScrubSec] = useState<number>(4.2);
  const [stats, setStats] = useState<RippleEngineStats>({
    fps: 60,
    frameMs: 16.6,
    simTimeSec: 4.2,
    varianceM0: 0,
    fftSupported: true,
  });

  // Observatory keyboard shortcuts (Space play/pause, arrows frame-step, 1-0 post shaders, B A/B split, F theater, R ripple)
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
      } else if (e.key === "b" || e.key === "B") {
        setSplitCompare((v) => !v);
      } else if (e.key === "f" || e.key === "F") {
        setTheater((v) => !v);
      } else if (e.key === "r" || e.key === "R") {
        stageRef.current?.dropImpulse();
      } else if (e.key >= "0" && e.key <= "9") {
        const idx = e.key === "0" ? 9 : Number(e.key) - 1;
        const mode = POST_MODES[idx];
        if (mode) {
          setActivePresetId("");
          setParams((prev) => ({ ...prev, postMode: mode.id }));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const telemetry = useMemo(
    () => evaluateStudioTelemetry(params, stats.varianceM0),
    [params, stats.varianceM0],
  );

  function update<K extends keyof RippleStudioParams>(key: K, value: RippleStudioParams[K]) {
    setActivePresetId("");
    setParams((prev) => ({ ...prev, [key]: value }));
  }

  function applyPreset(id: string) {
    const preset = RIPPLE_STUDIO_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setActivePresetId(preset.id);
    if (!preset.patch.kelvinWake) {
      stageRef.current?.clearPde();
    }
    setParams((prev) => ({
      ...DEFAULT_RIPPLE_STUDIO_PARAMS,
      fftSize: prev.fftSize,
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
    a.download = `vapor-ripple-${params.postMode}-${params.skyMode}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.push({
      title: "Saved PNG snapshot",
      description: `${params.postMode} · ${params.fftSize}²×3 FFT cascades`,
      tone: "ok",
    });
  }

  async function copyShareLink() {
    try {
      const diff: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(params)) {
        if (DEFAULT_RIPPLE_STUDIO_PARAMS[k as keyof RippleStudioParams] !== v) {
          diff[k] = v;
        }
      }
      const encoded = encodeURIComponent(btoa(JSON.stringify(diff)));
      const url = `${window.location.origin}${window.location.pathname}#s=${encoded}`;
      window.history.replaceState(null, "", `#s=${encoded}`);
      await navigator.clipboard.writeText(url);
      toast.push({
        title: "Copied shareable studio URL",
        description: `${Object.keys(diff).length} custom parameters encoded in link hash`,
        tone: "ok",
      });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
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
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 10_000_000 });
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
      a.download = `vapor-ripple-${params.postMode}-loop.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.push({
        title: "Saved 4s WebM loop",
        description: `${params.postMode} · ${(blob.size / 1024).toFixed(0)} KB`,
        tone: "ok",
      });
    };
    recorder.start();
    window.setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, 4000);
  }

  async function copyPresetJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(params, null, 2));
      toast.push({
        title: "Copied studio preset JSON",
        description: `${params.skyMode} · ${params.postMode} · Bft ${telemetry.beaufort}`,
        tone: "ok",
      });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
  }

  const visiblePresets =
    presetFilter === "all"
      ? RIPPLE_STUDIO_PRESETS
      : RIPPLE_STUDIO_PRESETS.filter((p) => p.category === presetFilter);

  const activePostSpec =
    POST_MODES.find((m) => m.id === params.postMode) ?? POST_MODES[0]!;
  const displayTime = playing ? stats.simTimeSec : scrubSec;

  return (
    <>
      <LabNav active="ripple" />

      {/* 1. Cinema Observatory Stage */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div style={{ marginTop: 4, paddingBottom: 14, maxWidth: "92ch" }}>
            <div className="eyebrow-quiet">
              /lab/ripple · Real-Time 3-Cascade GPU Stockham FFT &amp; HDR Post-Processing
            </div>
            <h1 className="hero-claim" style={{ fontSize: "clamp(26px, 3vw, 40px)" }}>
              Studio Chrome &amp; Hyperreal Ocean Optics Engine
            </h1>
            <p className="hero-sub" style={{ marginTop: 6, fontSize: 13.5 }}>
              GPU-accelerated 3-cascade Horvath (2015) / Elfouhaily spectral FFT
              waves on a camera-tracked radial LOD ocean disc, Dupuy-Bruneton
              LEADR anti-aliased normals &amp; Jacobian whitecaps, Beer-Lambert
              caustics, and a 10-mode HDR Dual-Kawase post-processing compositor.
            </p>
          </div>

          {/* Main Full-Width Cinema Frame */}
          <div className="ripple-cinema-frame" data-theater={theater ? "true" : undefined}>
            <div className="ripple-cinema-bar">
              <div className="ripple-cinema-title">
                <strong>
                  {stats.fftSupported
                    ? `Radix-4 FFT 3×${params.fftSize}²`
                    : "Analytical Fallback"}
                </strong>
                <span className="ripple-stat-pill">{activePostSpec.label}</span>
                <span className="ripple-stat-pill">
                  {stats.fps} fps ({stats.frameMs} ms)
                </span>
                <span className="ripple-stat-pill">
                  t = {displayTime.toFixed(2)}s · {params.timeScale.toFixed(2)}×
                </span>
              </div>

              <div className="ripple-chip-group">
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={clickToRipple ? "true" : undefined}
                  onClick={() => setClickToRipple((v) => !v)}
                >
                  {clickToRipple ? "Click-to-Ripple: ON" : "Click-to-Ripple"}
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  onClick={() => stageRef.current?.dropImpulse()}
                >
                  Drop Ripple
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={splitCompare ? "true" : undefined}
                  onClick={() => setSplitCompare((v) => !v)}
                  title="Drag vertical wipe comparing AgX Studio Chrome against active Post Shader (shortcut: B)"
                >
                  {splitCompare ? "Split A/B: ON" : "Split A/B"}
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

            <RippleStage3D
              ref={stageRef}
              params={params}
              playing={playing}
              wireframe={wireframe}
              autoOrbit={autoOrbit}
              clickToRipple={clickToRipple}
              splitCompare={splitCompare}
              splitPos={splitPos}
              onSplitPosChange={setSplitPos}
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

            {/* Precision Time Transport Bar */}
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
                  title="Step back 1 frame"
                >
                  −1f
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  onClick={() => handleStepFrame(1 / 60)}
                  title="Step forward 1 frame"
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
                  <span>Time scrub (freeze &amp; inspect exact wave phase)</span>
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
                  <span>Time speed</span>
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

          {/* Instant Full-Scene Post-Processing Shader Strip */}
          <div className="ripple-post-strip" role="group" aria-label="Full-scene post-processing shaders">
            <div className="ripple-chip-group">
              <span className="ripple-metric-label" style={{ marginRight: 6 }}>
                Post Shader
              </span>
              {POST_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="sl-chip-btn"
                  data-active={params.postMode === m.id ? "true" : undefined}
                  title={m.hint}
                  onClick={() => update("postMode", m.id)}
                >
                  {m.label}
                </button>
              ))}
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

          {/* MRT Ripple Isolation Channel sub-bar when any monochrome/edge ripple shader is active */}
          {(params.postMode === "light-ripples-white" ||
            params.postMode === "inverted-ink" ||
            params.postMode === "iso-contours" ||
            params.postMode === "sobel-etch" ||
            params.postMode === "halftone-litho") && (
            <div className="ripple-post-strip" style={{ marginTop: 10 }}>
              <div className="ripple-chip-group">
                <span className="ripple-metric-label" style={{ marginRight: 6 }}>
                  MRT Optical Source
                </span>
                {RIPPLE_SOURCES.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    className="sl-chip-btn"
                    data-active={params.rippleSource === src.id ? "true" : undefined}
                    title={src.hint}
                    onClick={() => update("rippleSource", src.id)}
                  >
                    {src.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Diagnostic AOV sub-bar when Diagnostic AOV is active */}
          {params.postMode === "diagnostic-aov" && (
            <div className="ripple-post-strip" style={{ marginTop: 10 }}>
              <div className="ripple-chip-group">
                <span className="ripple-metric-label" style={{ marginRight: 6 }}>
                  AOV Buffer
                </span>
                {AOV_MODES.map((aov) => (
                  <button
                    key={aov.id}
                    type="button"
                    className="sl-chip-btn"
                    data-active={params.diagnosticAov === aov.id ? "true" : undefined}
                    onClick={() => update("diagnosticAov", aov.id)}
                  >
                    {aov.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Physical Oceanography & GPU Telemetry Strip */}
          <div className="ripple-telemetry-bar" aria-label="Ocean physics telemetry">
            <div className="ripple-metric">
              <span className="ripple-metric-label">Sea State / Wind</span>
              <span className="ripple-metric-val">
                Bft {telemetry.beaufort} · {params.windSpeedMps.toFixed(1)} m/s
              </span>
              <span className="ripple-metric-sub">{telemetry.beaufortLabel}</span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Sig. Wave Hs / Tp</span>
              <span className="ripple-metric-val">
                {telemetry.significantWaveHeightM.toFixed(2)} m · {telemetry.peakPeriodSec.toFixed(1)} s
              </span>
              <span className="ripple-metric-sub">
                Swell {Math.round(params.swell * 100)}% · Chop {params.choppiness.toFixed(2)}
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">GPU FFT Cascades</span>
              <span className="ripple-metric-val">
                {telemetry.spectralModes.toLocaleString()} modes
              </span>
              <span className="ripple-metric-sub">{telemetry.cascadeDomainsLabel}</span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Cox-Munk Slope</span>
              <span className="ripple-metric-val">
                σ {telemetry.coxMunkSigmaIso.toFixed(3)} ({telemetry.rmsSlopeDeg.toFixed(1)}°)
              </span>
              <span className="ripple-metric-sub">LEADR AA {params.leadrStrength.toFixed(2)}×</span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Surface Fresnel</span>
              <span className="ripple-metric-val">
                {(telemetry.fresnelAtView * 100).toFixed(1)}% @ {params.cameraPitchDeg}°
              </span>
              <span className="ripple-metric-sub">
                IOR {params.ior.toFixed(3)} · Chrome {Math.round(params.chromeBlend * 100)}%
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Capillary &amp; Depth</span>
              <span className="ripple-metric-val">
                λm {telemetry.capillaryCrossoverCm.toFixed(2)} cm
              </span>
              <span className="ripple-metric-sub">
                Depth {params.depthMeters.toFixed(1)} m · Fetch {params.fetchKm} km
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Studio Look Presets + Deep Tabbed Controls */}
      <section className="panel t-paper" id="studio-controls">
        <div className="panel-inner">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 14 }}>
            <div>
              <div className="eyebrow-quiet">Studio Looks &amp; Parameter Matrix</div>
              <h2 className="section-title" style={{ marginTop: 4 }}>
                Explore hyperreal ocean lighting, chrome optics &amp; post shaders
              </h2>
            </div>
            <div className="ripple-chip-group" role="group" aria-label="Preset category filter">
              {(["all", "chrome", "post", "atmosphere", "extreme"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className="sl-chip-btn"
                  data-active={presetFilter === cat ? "true" : undefined}
                  onClick={() => setPresetFilter(cat)}
                >
                  {cat === "all"
                    ? `All (${RIPPLE_STUDIO_PRESETS.length})`
                    : cat === "chrome"
                      ? "Studio Chrome"
                      : cat === "post"
                        ? "Post-FX & Ripples"
                        : cat === "atmosphere"
                          ? "Atmosphere"
                          : "Extreme"}
                </button>
              ))}
            </div>
          </div>

          <div className="ripple-preset-grid">
            {visiblePresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="ripple-preset-card"
                data-active={activePresetId === preset.id ? "true" : undefined}
                onClick={() => applyPreset(preset.id)}
              >
                <span className="ripple-preset-cat">{preset.category}</span>
                <strong>{preset.name}</strong>
                <p>{preset.subtitle}</p>
              </button>
            ))}
          </div>

          {/* 5-Tab Studio Parameter Workbench */}
          <div className="ripple-deck-tabs" role="tablist" aria-label="Studio parameter categories">
            {(
              [
                ["post", "1. Post-Processing & Ripple Isolation"],
                ["lighting", "2. Illumination & Skybox"],
                ["waves", "3. Wave Spectra & Turbulence"],
                ["optics", "4. Water Optics, Chrome & Foam"],
                ["camera", "5. Camera, FFT Resolution & Quality"],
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

          {/* TAB: Post-Processing */}
          {tab === "post" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>Light-Ripple Isolation (MRT White/Black, Ink, Contours)</h3>
                <div className="ripple-chip-group" style={{ marginBottom: 4 }}>
                  {RIPPLE_SOURCES.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      className="sl-chip-btn"
                      data-active={params.rippleSource === src.id ? "true" : undefined}
                      title={src.hint}
                      onClick={() => update("rippleSource", src.id)}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>
                <Slider
                  label="Ripple threshold"
                  valueText={params.rippleThreshold.toFixed(2)}
                  min={0.05}
                  max={2.4}
                  step={0.02}
                  value={params.rippleThreshold}
                  onChange={(v) => update("rippleThreshold", v)}
                />
                <Slider
                  label="Edge softness / feather"
                  valueText={params.rippleSoftness.toFixed(2)}
                  min={0.01}
                  max={0.85}
                  step={0.01}
                  value={params.rippleSoftness}
                  onChange={(v) => update("rippleSoftness", v)}
                />
                <Slider
                  label="Luminance ↔ Sobel slope mix"
                  valueText={`${Math.round(params.rippleSlopeMix * 100)}%`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={params.rippleSlopeMix}
                  onChange={(v) => update("rippleSlopeMix", v)}
                />
                <Slider
                  label="Crush sky to black (water-only mask)"
                  valueText={`${Math.round(params.maskSkyInPost * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={params.maskSkyInPost}
                  onChange={(v) => update("maskSkyInPost", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Dual-Kawase HDR Bloom</h3>
                <Slider
                  label="Bloom intensity"
                  valueText={params.bloomIntensity.toFixed(2)}
                  min={0}
                  max={2.0}
                  step={0.02}
                  value={params.bloomIntensity}
                  onChange={(v) => update("bloomIntensity", v)}
                />
                <Slider
                  label="Bloom HDR threshold"
                  valueText={params.bloomThreshold.toFixed(2)}
                  min={0.1}
                  max={3.5}
                  step={0.05}
                  value={params.bloomThreshold}
                  onChange={(v) => update("bloomThreshold", v)}
                />
                <Slider
                  label="Kawase scatter radius"
                  valueText={`${params.bloomRadius.toFixed(2)}×`}
                  min={0.4}
                  max={2.6}
                  step={0.05}
                  value={params.bloomRadius}
                  onChange={(v) => update("bloomRadius", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Exposure, Grading &amp; Optical Lens</h3>
                <Slider
                  label="Exposure (EV)"
                  valueText={`${params.exposureEv >= 0 ? "+" : ""}${params.exposureEv.toFixed(2)} EV`}
                  min={-3.0}
                  max={3.0}
                  step={0.05}
                  value={params.exposureEv}
                  onChange={(v) => update("exposureEv", v)}
                />
                <Slider
                  label="Contrast"
                  valueText={`${params.contrast.toFixed(2)}×`}
                  min={0.5}
                  max={2.2}
                  step={0.02}
                  value={params.contrast}
                  onChange={(v) => update("contrast", v)}
                />
                <Slider
                  label="Saturation"
                  valueText={`${Math.round(params.saturation * 100)}%`}
                  min={0}
                  max={2.0}
                  step={0.02}
                  value={params.saturation}
                  onChange={(v) => update("saturation", v)}
                />
                <Slider
                  label="Chromatic aberration"
                  valueText={params.chromaticAberration.toFixed(2)}
                  min={0}
                  max={1.5}
                  step={0.02}
                  value={params.chromaticAberration}
                  onChange={(v) => update("chromaticAberration", v)}
                />
                <Slider
                  label="Optical vignette"
                  valueText={`${Math.round(params.vignette * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.02}
                  value={params.vignette}
                  onChange={(v) => update("vignette", v)}
                />
                <Slider
                  label="Filmic grain"
                  valueText={`${Math.round(params.filmGrain * 100)}%`}
                  min={0}
                  max={0.35}
                  step={0.01}
                  value={params.filmGrain}
                  onChange={(v) => update("filmGrain", v)}
                />
                <div className="ripple-chip-group" style={{ marginTop: 4 }}>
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
            </div>
          )}

          {/* TAB: Illumination & Sky */}
          {tab === "lighting" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>Sky Environment Architecture</h3>
                <div className="ripple-chip-group">
                  {SKY_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="sl-chip-btn"
                      data-active={params.skyMode === m.id ? "true" : undefined}
                      onClick={() => update("skyMode", m.id)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="ripple-color-grid">
                  <label className="ripple-color-field">
                    <span>Zenith</span>
                    <input
                      type="color"
                      value={params.skyZenithHex}
                      onChange={(e) => update("skyZenithHex", e.target.value)}
                    />
                  </label>
                  <label className="ripple-color-field">
                    <span>Mid Sky</span>
                    <input
                      type="color"
                      value={params.skyMidHex}
                      onChange={(e) => update("skyMidHex", e.target.value)}
                    />
                  </label>
                  <label className="ripple-color-field">
                    <span>Horizon</span>
                    <input
                      type="color"
                      value={params.skyHorizonHex}
                      onChange={(e) => update("skyHorizonHex", e.target.value)}
                    />
                  </label>
                  <label className="ripple-color-field">
                    <span>Key Light</span>
                    <input
                      type="color"
                      value={params.lightColorHex}
                      onChange={(e) => update("lightColorHex", e.target.value)}
                    />
                  </label>
                  <label className="ripple-color-field">
                    <span>Rim / Accent</span>
                    <input
                      type="color"
                      value={params.accentLightHex}
                      onChange={(e) => update("accentLightHex", e.target.value)}
                    />
                  </label>
                </div>
              </div>

              <div className="ripple-control-panel">
                <h3>Key Light, Sun &amp; Atmosphere</h3>
                <Slider
                  label="Key / Sun elevation"
                  valueText={`${params.sunElevationDeg.toFixed(1)}°`}
                  min={-10}
                  max={85}
                  step={0.5}
                  value={params.sunElevationDeg}
                  onChange={(v) => update("sunElevationDeg", v)}
                />
                <Slider
                  label="Key / Sun azimuth"
                  valueText={`${params.sunAzimuthDeg}°`}
                  min={-180}
                  max={180}
                  step={2}
                  value={params.sunAzimuthDeg}
                  onChange={(v) => update("sunAzimuthDeg", v)}
                />
                <Slider
                  label="Key radiance intensity"
                  valueText={`${params.sunIntensity.toFixed(2)}`}
                  min={0}
                  max={6.0}
                  step={0.05}
                  value={params.sunIntensity}
                  onChange={(v) => update("sunIntensity", v)}
                />
                <Slider
                  label="Light angular size / softbox width"
                  valueText={`${params.lightSize.toFixed(2)}×`}
                  min={0.3}
                  max={4.0}
                  step={0.05}
                  value={params.lightSize}
                  onChange={(v) => update("lightSize", v)}
                />
                <Slider
                  label="Ambient fill intensity"
                  valueText={`${params.ambientIntensity.toFixed(2)}`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.ambientIntensity}
                  onChange={(v) => update("ambientIntensity", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Studio Cyclorama &amp; Volumetric Clouds</h3>
                <Slider
                  label="Studio softbox rib count"
                  valueText={`${params.studioRibCount}`}
                  min={1}
                  max={10}
                  step={1}
                  value={params.studioRibCount}
                  onChange={(v) => update("studioRibCount", v)}
                />
                <Slider
                  label="Overhead softbox elevation"
                  valueText={`${Math.round(params.studioStripElev * 100)}%`}
                  min={0.12}
                  max={0.82}
                  step={0.02}
                  value={params.studioStripElev}
                  onChange={(v) => update("studioStripElev", v)}
                />
                <Slider
                  label="Studio horizon wrap glow"
                  valueText={`${params.studioHorizonGlow.toFixed(2)}`}
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={params.studioHorizonGlow}
                  onChange={(v) => update("studioHorizonGlow", v)}
                />
                <Slider
                  label="Atmospheric haze / Mie scatter"
                  valueText={`${Math.round(params.hazeDensity * 100)}%`}
                  min={0}
                  max={1.5}
                  step={0.03}
                  value={params.hazeDensity}
                  onChange={(v) => update("hazeDensity", v)}
                />
                <Slider
                  label="Volumetric cloud cover"
                  valueText={`${Math.round(params.cloudCover * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.02}
                  value={params.cloudCover}
                  onChange={(v) => update("cloudCover", v)}
                />
                <Slider
                  label="Aurora Borealis curtains (night / arctic)"
                  valueText={`${params.auroraIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={params.auroraIntensity}
                  onChange={(v) => update("auroraIntensity", v)}
                />
                <Slider
                  label="Storm sheet-lightning flashes"
                  valueText={`${Math.round(params.stormLightning * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.04}
                  value={params.stormLightning}
                  onChange={(v) => update("stormLightning", v)}
                />
              </div>
            </div>
          )}

          {/* TAB: Wave Spectra & Turbulence */}
          {tab === "waves" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>Horvath / Elfouhaily Wave Spectrum</h3>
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
                  label="Wind speed U10"
                  valueText={`${params.windSpeedMps.toFixed(1)} m/s`}
                  min={0.6}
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
                  min={2}
                  max={500}
                  step={2}
                  value={params.fetchKm}
                  onChange={(v) => update("fetchKm", v)}
                />
                <Slider
                  label="JONSWAP peak gamma γ"
                  valueText={params.jonswapGamma.toFixed(2)}
                  min={1.0}
                  max={6.0}
                  step={0.1}
                  value={params.jonswapGamma}
                  onChange={(v) => update("jonswapGamma", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Turbulence, Swell &amp; Choppiness</h3>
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
                  label="Horvath swell elongation"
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
                  label="Tessendorf horizontal choppiness λ"
                  valueText={params.choppiness.toFixed(2)}
                  min={0}
                  max={1.6}
                  step={0.03}
                  value={params.choppiness}
                  onChange={(v) => update("choppiness", v)}
                />
                <Slider
                  label="Cascade domain scale"
                  valueText={`${params.domainScale.toFixed(2)}×`}
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={params.domainScale}
                  onChange={(v) => update("domainScale", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Capillary Ripples, Rain &amp; PDE Wakes</h3>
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
                  label="Raindrop capillary impact rings"
                  valueText={`${Math.round(params.rainAmount * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.03}
                  value={params.rainAmount}
                  onChange={(v) => update("rainAmount", v)}
                />
                <Slider
                  label="GPU 256² PDE splash & wake coupling"
                  valueText={`${params.pdeStrength.toFixed(2)}×`}
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={params.pdeStrength}
                  onChange={(v) => update("pdeStrength", v)}
                />
                <Slider
                  label="Live Kelvin 19.47° ship wake generator"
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

          {/* TAB: Water Optics & Chrome */}
          {tab === "optics" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>Fresnel, IOR &amp; Liquid Chrome</h3>
                <Slider
                  label="Refractive index (IOR: 1.33 water → 2.3 chrome)"
                  valueText={params.ior.toFixed(3)}
                  min={1.2}
                  max={2.4}
                  step={0.01}
                  value={params.ior}
                  onChange={(v) => update("ior", v)}
                />
                <Slider
                  label="Liquid chrome / conductor blend"
                  valueText={`${Math.round(params.chromeBlend * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.02}
                  value={params.chromeBlend}
                  onChange={(v) => update("chromeBlend", v)}
                />
                <Slider
                  label="Micro-roughness floor"
                  valueText={params.roughnessFloor.toFixed(3)}
                  min={0.004}
                  max={0.25}
                  step={0.002}
                  value={params.roughnessFloor}
                  onChange={(v) => update("roughnessFloor", v)}
                />
                <Slider
                  label="LEADR distance normal-variance AA"
                  valueText={`${params.leadrStrength.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={params.leadrStrength}
                  onChange={(v) => update("leadrStrength", v)}
                />
                <Slider
                  label="GGX specular glitter brilliance"
                  valueText={`${params.glitterBoost.toFixed(2)}×`}
                  min={0}
                  max={3.0}
                  step={0.05}
                  value={params.glitterBoost}
                  onChange={(v) => update("glitterBoost", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Beer-Lambert Absorption, SSS &amp; Caustics</h3>
                <div className="ripple-color-grid">
                  <label className="ripple-color-field">
                    <span>Deep Trough</span>
                    <input
                      type="color"
                      value={params.deepColorHex}
                      onChange={(e) => update("deepColorHex", e.target.value)}
                    />
                  </label>
                  <label className="ripple-color-field">
                    <span>Crest / Shallow</span>
                    <input
                      type="color"
                      value={params.shallowColorHex}
                      onChange={(e) => update("shallowColorHex", e.target.value)}
                    />
                  </label>
                </div>
                <Slider
                  label="Water depth h (TMA + seabed caustics)"
                  valueText={`${params.depthMeters.toFixed(1)} m`}
                  min={1.2}
                  max={140}
                  step={0.5}
                  value={params.depthMeters}
                  onChange={(v) => update("depthMeters", v)}
                />
                <Slider
                  label="Subsurface wave-crest scattering (SSS)"
                  valueText={`${params.sssIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={params.sssIntensity}
                  onChange={(v) => update("sssIntensity", v)}
                />
                <Slider
                  label="Beer-Lambert turbidity"
                  valueText={`${params.turbidity.toFixed(2)}×`}
                  min={0.15}
                  max={2.5}
                  step={0.05}
                  value={params.turbidity}
                  onChange={(v) => update("turbidity", v)}
                />
                <Slider
                  label="Snell seabed caustic intensity"
                  valueText={`${params.causticIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={params.causticIntensity}
                  onChange={(v) => update("causticIntensity", v)}
                />
                <Slider
                  label="Prismatic RGB caustic dispersion"
                  valueText={`${Math.round(params.chromaticCaustics * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.04}
                  value={params.chromaticCaustics}
                  onChange={(v) => update("chromaticCaustics", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Multi-Bounce Raymarch &amp; Jacobian Foam</h3>
                <Slider
                  label="Wave-on-wave raymarched self-reflection"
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
                <Slider
                  label="Persistent foam coverage"
                  valueText={`${params.foamIntensity.toFixed(2)}×`}
                  min={0}
                  max={2.0}
                  step={0.04}
                  value={params.foamIntensity}
                  onChange={(v) => update("foamIntensity", v)}
                />
                <Slider
                  label="Jacobian breaking threshold bias"
                  valueText={params.foamThreshold.toFixed(2)}
                  min={-0.4}
                  max={0.8}
                  step={0.02}
                  value={params.foamThreshold}
                  onChange={(v) => update("foamThreshold", v)}
                />
              </div>
            </div>
          )}

          {/* TAB: Camera & GPU Performance */}
          {tab === "camera" && (
            <div className="ripple-controls-grid">
              <div className="ripple-control-panel">
                <h3>GPU FFT Cascade Resolution</h3>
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
                <p className="ps-note" style={{ marginTop: 6 }}>
                  Autosorting Mixed Radix-4 / Radix-2 Stockham butterflies cut
                  GPU passes by 2× at 64² and 256² (196,608 live spectral modes),
                  paired with a zero-copy 256² GPU HalfFloat 2D PDE wake solver.
                </p>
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
                  min={26}
                  max={72}
                  step={1}
                  value={params.fovDeg}
                  onChange={(v) => update("fovDeg", v)}
                />
              </div>

              <div className="ripple-control-panel">
                <h3>Session Actions</h3>
                <div className="cta-row" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => applyPreset("studio-chrome-obsidian")}
                  >
                    Reset to Studio Chrome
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

      {/* 3. AAA Graphics Research & Pipeline Architecture Notes */}
      <section className="panel t-light" id="architecture">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Research &amp; GPU pipeline architecture</div>
          <div className="section-head">
            <h2 className="section-title">
              Inside the 3-cascade WebGL2 Stockham FFT &amp; HDR compositor
            </h2>
            <p className="section-lead">
              Built directly on the same modern ocean rendering stack powering
              open-world AAA engines (RAGE 9, Unreal 5, Sea of Thieves) and
              SIGGRAPH oceanography papers, sharing optical primitives with the
              vapor.town homepage seascape.
            </p>
          </div>

          <div className="ripple-notes-grid">
            <article className="ripple-formula-card">
              <h3>1. 3-Cascade Radix-4 GPU Stockham IFFT (MRT × 2)</h3>
              <p>
                Packs all 8 real spatial fields (Dx, Dy, Dz, Jxz, ∂h/∂x, ∂h/∂z,
                Jxx, Jzz) into two RGBA16F render targets via Hermitian complex
                superposition (f̃ + i·g̃), running autosorting Mixed Radix-4 /
                Radix-2 butterflies (2× fewer GPU passes at 256²) across 3
                incommensurate domains (236 m / 41.3 m / 6.7 m) plus a 256² GPU
                ping-pong shallow-water PDE for interactive splashes &amp;
                Kelvin 19.47° wakes.
              </p>
              <code className="ripple-formula-code">
                h̃(k,t) = h̃₀(k)·e^(iωt) + h̃₀*(−k)·e^(−iωt){"\n"}
                ω(k) = √((g·k + (σ/ρ)·k³) · tanh(k·h))
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>2. Horvath (2015) &amp; Elfouhaily (1997) Spectra</h3>
              <p>
                Supports fetch-limited JONSWAP, finite-depth TMA with
                Kitaigorodskii attenuation, and Elfouhaily’s bimodal
                gravity-capillary curvature spectrum alongside Horvath’s
                normalized swell elongation and oblique cross-swell trains.
              </p>
              <code className="ripple-formula-code">
                s_eff(ω) = s_Hasselmann(ω/ωp) + 16·tanh(ωp/ω)·swell²{"\n"}
                E(kx,kz) = 2·S(ω)·(cg/k)·D(θ,ω)·Δk²
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>3. Dupuy-Bruneton LEADR AA &amp; Persistent Foam</h3>
              <p>
                Output displacement and derivative targets generate full
                hardware mipmaps with anisotropic filtering. Screen-space normal
                derivatives convert sub-pixel horizon ripples into GGX roughness
                variance (zero moiré), while the Jacobian determinant drives
                temporally decaying cellular whitecaps.
              </p>
              <code className="ripple-formula-code">
                J = (1 + λ·∂Dx/∂x)(1 + λ·∂Dz/∂z) − (λ·∂Dx/∂z)²{"\n"}
                α_eff = √(α_floor² + (‖∂N/∂x‖² + ‖∂N/∂y‖²) · LEADR)
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>4. MRT Optical AOVs, Dual-Kawase Bloom &amp; FXAA 3.11</h3>
              <p>
                WebGL2 MRT outputs both linear HDR beauty (with exact water
                alpha mask) and physically separated optical channels (pure
                specular, Fresnel rim, crest curvature, Jacobian foam). A
                4-level Dual-Kawase pyramid + Blender 4.0 AgX / pure-white
                ripple isolation + real-time A/B split wipe feeds a final FXAA
                3.11 pass for razor-sharp specular filaments.
              </p>
              <code className="ripple-formula-code">
                outOptics = (pureSpecular, fresnelRim, crestCurv, foamMask){"\n"}
                out = smoothstep(thr − soft, thr + soft, signal) · waterMask
              </code>
            </article>
          </div>
        </div>
      </section>
    </>
  );
}
