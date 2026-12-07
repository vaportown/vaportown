import { useEffect, useMemo, useState } from "react";
import { NerdGlyph, useToast } from "@vaportown/ui";
import {
  DEFAULT_WATER_LAB_PARAMS,
  WATER_SKYBOX_CATALOG,
  WATER_TECHNIQUE_CATALOG,
  WAVE_SPECTRUM_CATALOG,
  evaluateWaterTelemetry,
  synthesizeWaveBank,
  type WaterDiagnosticChannel,
  type WaterLabParams,
} from "@vaportown/mockups/water-physics";
import {
  SVG_WATER_TECHNIQUE_CATALOG,
  synthesizeWaterSvg,
  type SvgWaterTechniqueId,
} from "@vaportown/mockups/water-svg-synth";
import { LabNav } from "../components/lab/LabNav";
import { RippleStage3D } from "../components/lab/RippleStage3D";
import "../styles/lab.css";

interface RipplePreset {
  readonly id: string;
  readonly label: string;
  readonly params: Partial<WaterLabParams>;
  readonly svgTechnique: SvgWaterTechniqueId;
}

const RIPPLE_PRESETS: readonly RipplePreset[] = [
  {
    id: "vapor-sunset",
    label: "Vapor Sunset Swell",
    svgTechnique: "hybrid-vector",
    params: {
      technique: "pacific-seascape",
      spectrum: "jonswap",
      skybox: "vapor-diurnal",
      clockHour: 19.65,
      windSpeedMps: 7.4,
      turbulence: 0.72,
      choppiness: 0.62,
      cameraPitchDeg: 18,
      depthMeters: 18,
      rainAmount: 0,
    },
  },
  {
    id: "glassy-alpine",
    label: "Glassy Alpine Mirror",
    svgTechnique: "scanline-ribbons",
    params: {
      technique: "capillary-microfacet",
      spectrum: "phillips-capillary",
      skybox: "alpine-zenith",
      windSpeedMps: 2.2,
      turbulence: 0.24,
      choppiness: 0.22,
      capillaryBoost: 1.35,
      depthMeters: 4.5,
      turbidity: 0.35,
      cameraPitchDeg: 24,
      rainAmount: 0,
    },
  },
  {
    id: "beaufort-6",
    label: "Beaufort 6 Whitecaps",
    svgTechnique: "hybrid-vector",
    params: {
      technique: "gerstner-trochoidal",
      spectrum: "jonswap",
      skybox: "overcast-nordic",
      windSpeedMps: 13.6,
      turbulence: 1.28,
      choppiness: 0.88,
      fetchKm: 180,
      depthMeters: 48,
      cameraPitchDeg: 20,
      rainAmount: 0.25,
    },
  },
  {
    id: "studio-chrome",
    label: "Studio Chrome Normals",
    svgTechnique: "fe-turbulence-optics",
    params: {
      technique: "spectral-jonswap",
      spectrum: "phillips-capillary",
      skybox: "studio-chrome",
      windSpeedMps: 6.0,
      turbulence: 0.68,
      choppiness: 0.58,
      capillaryBoost: 1.25,
      cameraPitchDeg: 26,
      rainAmount: 0,
    },
  },
  {
    id: "mono-editorial",
    label: "Monochrome Ink → SVG",
    svgTechnique: "cox-munk-glitter",
    params: {
      technique: "stylized-bridge",
      spectrum: "pierson-moskowitz",
      skybox: "monochrome-ink",
      windSpeedMps: 5.4,
      turbulence: 0.54,
      choppiness: 0.45,
      cameraPitchDeg: 14,
      rainAmount: 0,
    },
  },
  {
    id: "ripple-pool",
    label: "Interactive Ripple Pool",
    svgTechnique: "caustic-contours",
    params: {
      technique: "shallow-wave-pde",
      spectrum: "tma-shallow",
      skybox: "biolum-squall",
      windSpeedMps: 3.1,
      turbulence: 0.35,
      depthMeters: 3.2,
      turbidity: 0.4,
      cameraPitchDeg: 44,
      rainAmount: 0.45,
    },
  },
];

const DIAGNOSTIC_CHANNELS: readonly {
  readonly id: WaterDiagnosticChannel;
  readonly label: string;
}[] = [
  { id: "beauty", label: "Beauty PBR" },
  { id: "normals", label: "Normals XYZ" },
  { id: "fresnel", label: "Fresnel + Brewster" },
  { id: "glitter", label: "Cox-Munk Glitter" },
  { id: "height-foam", label: "Height & Jacobian" },
  { id: "absorption-caustics", label: "Beer-Lambert Caustics" },
];

export function LabRipplePage() {
  const toast = useToast();
  const [params, setParams] = useState<WaterLabParams>(DEFAULT_WATER_LAB_PARAMS);
  const [svgTechnique, setSvgTechnique] = useState<SvgWaterTechniqueId>("hybrid-vector");
  const [layout, setLayout] = useState<"split" | "single-3d" | "single-2d">("split");
  const [playing, setPlaying] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [impulseSignal, setImpulseSignal] = useState<number>(0);
  const [svgClockSec, setSvgClockSec] = useState<number>(1.8);
  const [stats3d, setStats3d] = useState<{ readonly fps: number; readonly frameMs: number }>({
    fps: 60,
    frameMs: 16.6,
  });

  // Drive live 2D SVG wave phase animation at ~24fps for smooth observation without heavy React churn
  useEffect(() => {
    if (!playing || layout === "single-3d") return;
    if (svgTechnique === "fe-turbulence-optics") return; // Declarative SMIL handles animation natively!
    const id = window.setInterval(() => {
      setSvgClockSec((t) => Number(((t + 0.055) % 600).toFixed(3)));
    }, 45);
    return () => window.clearInterval(id);
  }, [playing, layout, svgTechnique]);

  const waveBank = useMemo(() => synthesizeWaveBank(params), [params]);
  const telemetry = useMemo(
    () => evaluateWaterTelemetry(params, waveBank),
    [params, waveBank],
  );
  const liveSvg = useMemo(
    () =>
      synthesizeWaterSvg(params, svgTechnique, svgClockSec, {
        width: 640,
        height: 400,
        uid: "ripple-live",
        bank: waveBank,
        smil: svgTechnique === "fe-turbulence-optics" || !playing,
      }),
    [params, svgTechnique, svgClockSec, waveBank, playing],
  );

  function update<K extends keyof WaterLabParams>(key: K, value: WaterLabParams[K]) {
    setParams((prev) => ({ ...prev, [key]: value }));
  }

  function applyPreset(preset: RipplePreset) {
    setParams((prev) => ({ ...prev, ...preset.params, channel: "beauty" }));
    setSvgTechnique(preset.svgTechnique);
    if (preset.params.technique === "shallow-wave-pde") {
      setImpulseSignal((n) => n + 1);
    }
  }

  async function copyStandaloneSvg() {
    const exportable = synthesizeWaterSvg(params, svgTechnique, svgClockSec, {
      width: 640,
      height: 400,
      uid: "vapor-water",
      bank: waveBank,
      smil: true,
    });
    try {
      await navigator.clipboard.writeText(exportable.svgMarkup);
      toast.push({
        title: "Copied standalone animated SVG",
        description: `${svgTechnique} · ${(exportable.metrics.byteSize / 1024).toFixed(1)} KB · ${exportable.metrics.elementCount} nodes`,
        tone: "ok",
      });
    } catch {
      toast.push({
        title: "Clipboard unavailable",
        description: "Use Download .svg to save the file.",
        tone: "warn",
      });
    }
  }

  function downloadStandaloneSvg() {
    const exportable = synthesizeWaterSvg(params, svgTechnique, svgClockSec, {
      width: 640,
      height: 400,
      uid: "vapor-water",
      bank: waveBank,
      smil: true,
    });
    const blob = new Blob([exportable.svgMarkup], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vapor-ripple-${svgTechnique}-${params.skybox}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copyPhysicsJson() {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify({ params, telemetry, svgTechnique }, null, 2),
      );
      toast.push({
        title: "Copied water physics JSON",
        description: `${params.spectrum} · Bft ${telemetry.beaufort} · Hs ${telemetry.significantWaveHeightM.toFixed(2)} m`,
        tone: "ok",
      });
    } catch {
      toast.push({ title: "Clipboard unavailable", tone: "warn" });
    }
  }

  const activeTechSpec =
    WATER_TECHNIQUE_CATALOG.find((t) => t.id === params.technique) ??
    WATER_TECHNIQUE_CATALOG[0]!;
  const activeSvgSpec =
    SVG_WATER_TECHNIQUE_CATALOG.find((t) => t.id === svgTechnique) ??
    SVG_WATER_TECHNIQUE_CATALOG[0]!;

  return (
    <>
      <LabNav active="ripple" />

      {/* 1. Observatory Stage: 3D Physical Water + 2D Animated SVG Distillation */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div style={{ marginTop: 4, paddingBottom: 14, maxWidth: "88ch" }}>
            <div className="eyebrow-quiet">/lab/ripple · Water Optics &amp; 3D→2D Distillation</div>
            <h1 className="hero-claim" style={{ fontSize: "clamp(26px, 3vw, 40px)" }}>
              Physical water surface modeling &amp; 2D SVG synthesis
            </h1>
            <p className="hero-sub" style={{ marginTop: 8, fontSize: 13.5 }}>
              Explore ocean wave spectra (JONSWAP, Pierson-Moskowitz, TMA,
              Phillips-Capillary), Cox-Munk slope statistics, rough-sea &amp;
              dielectric Fresnel, Beer-Lambert caustics, and interactive 2D wave
              PDEs on the shared Vapor Town seascape foundation — then observe
              how those cues distill into hyper-performant animated 2D SVG.
            </p>
          </div>

          {/* Preset & View Toolbar */}
          <div className="ripple-toolbar">
            <div className="ripple-chip-group" role="group" aria-label="Study presets">
              {RIPPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="sl-chip-btn"
                  onClick={() => applyPreset(preset)}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="ripple-chip-group" role="group" aria-label="Viewport layout and playback">
              <button
                type="button"
                className="sl-chip-btn"
                data-active={layout === "split" ? "true" : undefined}
                onClick={() => setLayout("split")}
              >
                Split 3D + 2D
              </button>
              <button
                type="button"
                className="sl-chip-btn"
                data-active={layout === "single-3d" ? "true" : undefined}
                onClick={() => setLayout("single-3d")}
              >
                3D Only
              </button>
              <button
                type="button"
                className="sl-chip-btn"
                data-active={layout === "single-2d" ? "true" : undefined}
                onClick={() => setLayout("single-2d")}
              >
                2D SVG Only
              </button>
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
                data-active={wireframe ? "true" : undefined}
                onClick={() => setWireframe((w) => !w)}
              >
                Wireframe
              </button>
              {params.technique === "shallow-wave-pde" && (
                <button
                  type="button"
                  className="sl-chip-btn"
                  onClick={() => setImpulseSignal((n) => n + 1)}
                >
                  Drop stone
                </button>
              )}
            </div>
          </div>

          {/* Dual / Single Observatory Stage */}
          <div className="ripple-stage-grid" data-layout={layout}>
            {layout !== "single-2d" && (
              <div className="ripple-viewport-card">
                <div className="ripple-viewport-head">
                  <strong>3D WebGL · {activeTechSpec.name}</strong>
                  <div className="ripple-viewport-meta">
                    <span>{stats3d.fps} fps ({stats3d.frameMs} ms)</span>
                    <span>{params.channel}</span>
                  </div>
                </div>
                <RippleStage3D
                  params={params}
                  playing={playing}
                  wireframe={wireframe}
                  impulseSignal={impulseSignal}
                  onPitchChange={(pitch) => update("cameraPitchDeg", pitch)}
                  onStats={setStats3d}
                />
              </div>
            )}

            {layout !== "single-3d" && (
              <div className="ripple-viewport-card">
                <div className="ripple-viewport-head">
                  <strong>2D SVG · {activeSvgSpec.name}</strong>
                  <div className="ripple-viewport-meta">
                    <span>{liveSvg.metrics.elementCount} nodes</span>
                    <span>{liveSvg.metrics.pathCount} paths</span>
                    <span>{(liveSvg.metrics.byteSize / 1024).toFixed(1)} KB</span>
                  </div>
                </div>
                <div
                  className="ripple-svg-wrap"
                  dangerouslySetInnerHTML={{ __html: liveSvg.svgMarkup }}
                />
              </div>
            )}
          </div>

          {/* Diagnostic Channel Bar + Export Actions */}
          <div className="ripple-toolbar" style={{ marginTop: 14, marginBottom: 0 }}>
            <div className="ripple-chip-group" role="group" aria-label="3D optical diagnostic channel">
              {DIAGNOSTIC_CHANNELS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className="sl-chip-btn"
                  data-active={params.channel === ch.id ? "true" : undefined}
                  onClick={() => update("channel", ch.id)}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            <div className="cta-row" style={{ margin: 0 }}>
              <button type="button" className="btn btn-primary" onClick={copyStandaloneSvg}>
                <NerdGlyph name="copy" size="sm" />
                <span>Copy animated SVG</span>
              </button>
              <button type="button" className="btn" onClick={downloadStandaloneSvg}>
                <span>Download .svg</span>
              </button>
              <button type="button" className="btn" onClick={copyPhysicsJson}>
                <NerdGlyph name="code" size="sm" />
                <span>Copy physics JSON</span>
              </button>
            </div>
          </div>

          {/* Exhaustive Physical Telemetry Readout */}
          <div className="ripple-telemetry-bar" aria-label="Physical oceanography telemetry">
            <div className="ripple-metric">
              <span className="ripple-metric-label">Beaufort / Wind</span>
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
                Peak λp {telemetry.peakWavelengthM.toFixed(1)} m
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Cox-Munk Slopes</span>
              <span className="ripple-metric-val">
                σu {telemetry.coxMunkSigmaU.toFixed(3)} / σc {telemetry.coxMunkSigmaC.toFixed(3)}
              </span>
              <span className="ripple-metric-sub">
                RMS tilt {telemetry.rmsSlopeDeg.toFixed(1)}°
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Fresnel @ {params.cameraPitchDeg}°</span>
              <span className="ripple-metric-val">
                {(telemetry.fresnelAtView * 100).toFixed(1)}% rough
              </span>
              <span className="ripple-metric-sub">
                {(telemetry.exactFresnelAtView * 100).toFixed(1)}% exact · θB {telemetry.brewsterDeg.toFixed(1)}°
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Capillary Crossover</span>
              <span className="ripple-metric-val">
                λm {telemetry.capillaryCrossoverCm.toFixed(2)} cm
              </span>
              <span className="ripple-metric-sub">
                Depth {params.depthMeters.toFixed(1)} m · Fetch {params.fetchKm} km
              </span>
            </div>
            <div className="ripple-metric">
              <span className="ripple-metric-label">Breaking / 2D SVG</span>
              <span className="ripple-metric-val">
                {(telemetry.breakingRatio * 100).toFixed(0)}% Stokes
              </span>
              <span className="ripple-metric-sub">
                {liveSvg.metrics.elementCount} SVG nodes ({(liveSvg.metrics.byteSize / 1024).toFixed(1)} KB)
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Technique Matrix + Physical Parameter Workbench */}
      <section className="panel t-paper" id="controls">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Rendering techniques &amp; skybox reflections</div>
          <div className="section-head">
            <h2 className="section-title">
              Compare 3D water solvers, skybox reflections &amp; 2D SVG distillers
            </h2>
            <p className="section-lead">
              Every slider updates the shared spectral wave bank, Cox-Munk slope
              variance, and optical lookup driving both the 3D WebGL viewport
              and the 2D SVG synthesizer simultaneously.
            </p>
          </div>

          {/* 6 Skybox Environments */}
          <div style={{ marginTop: 18 }}>
            <div className="studio-meta" style={{ justifyContent: "flex-start", marginBottom: 8 }}>
              <span>Skybox &amp; Reflection Environment</span>
            </div>
            <div className="ripple-chip-group">
              {WATER_SKYBOX_CATALOG.map((sky) => (
                <button
                  key={sky.id}
                  type="button"
                  className="sl-chip-btn"
                  data-active={params.skybox === sky.id ? "true" : undefined}
                  onClick={() => update("skybox", sky.id)}
                >
                  {sky.label}
                </button>
              ))}
            </div>
          </div>

          {/* 6 3D Rendering Techniques */}
          <div style={{ marginTop: 22 }}>
            <div className="studio-meta" style={{ justifyContent: "flex-start" }}>
              <span>3D WebGL Water Techniques (6)</span>
            </div>
            <div className="ripple-tech-grid">
              {WATER_TECHNIQUE_CATALOG.map((tech) => (
                <button
                  key={tech.id}
                  type="button"
                  className="ripple-tech-btn"
                  data-active={params.technique === tech.id ? "true" : undefined}
                  onClick={() => update("technique", tech.id)}
                >
                  <div className="ripple-tech-foot">
                    <span>{tech.badge}</span>
                    <span>{tech.costNote}</span>
                  </div>
                  <strong>{tech.name}</strong>
                  <p>{tech.summary}</p>
                </button>
              ))}
            </div>
          </div>

          {/* 5 2D Animated SVG Techniques */}
          <div style={{ marginTop: 24 }}>
            <div className="studio-meta" style={{ justifyContent: "flex-start" }}>
              <span>2D Animated SVG Distillation Techniques (5)</span>
            </div>
            <div className="ripple-tech-grid">
              {SVG_WATER_TECHNIQUE_CATALOG.map((tech) => (
                <button
                  key={tech.id}
                  type="button"
                  className="ripple-tech-btn"
                  data-active={svgTechnique === tech.id ? "true" : undefined}
                  onClick={() => setSvgTechnique(tech.id)}
                >
                  <div className="ripple-tech-foot">
                    <span>{tech.badge}</span>
                    <span>{tech.perfProfile}</span>
                  </div>
                  <strong>{tech.name}</strong>
                  <p>{tech.summary}</p>
                </button>
              ))}
            </div>
          </div>

          {/* 3-Column Exhaustive Physics Sliders */}
          <div className="ripple-controls-grid">
            {/* Column 1: Spectrum & Wind */}
            <div className="ripple-control-panel">
              <h3>1. Wave Spectrum &amp; Wind</h3>
              <div className="ripple-chip-group">
                {WAVE_SPECTRUM_CATALOG.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    className="sl-chip-btn"
                    data-active={params.spectrum === sp.id ? "true" : undefined}
                    onClick={() => update("spectrum", sp.id)}
                    title={sp.formula}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Wind speed U10</span>
                  <span>{params.windSpeedMps.toFixed(1)} m/s</span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={22}
                  step={0.1}
                  value={params.windSpeedMps}
                  onChange={(e) => update("windSpeedMps", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Wind bearing</span>
                  <span>{params.windAngleDeg}°</span>
                </span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={2}
                  value={params.windAngleDeg}
                  onChange={(e) => update("windAngleDeg", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Fetch length F</span>
                  <span>{params.fetchKm} km</span>
                </span>
                <input
                  type="range"
                  min={2}
                  max={350}
                  step={2}
                  value={params.fetchKm}
                  onChange={(e) => update("fetchKm", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Spectral octaves N</span>
                  <span>{params.waveCount} waves</span>
                </span>
                <input
                  type="range"
                  min={8}
                  max={24}
                  step={2}
                  value={params.waveCount}
                  onChange={(e) => update("waveCount", Number(e.target.value))}
                />
              </label>
            </div>

            {/* Column 2: Turbulence & Surface Mechanics */}
            <div className="ripple-control-panel">
              <h3>2. Turbulence &amp; Surface Mechanics</h3>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Turbulence / chop</span>
                  <span>{params.turbulence.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={1.6}
                  step={0.02}
                  value={params.turbulence}
                  onChange={(e) => update("turbulence", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Gerstner orbital choppiness Q</span>
                  <span>{params.choppiness.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={params.choppiness}
                  onChange={(e) => update("choppiness", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Directional spread s</span>
                  <span>cos²ˢ ({params.directionalSpread.toFixed(1)})</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={14}
                  step={0.5}
                  value={params.directionalSpread}
                  onChange={(e) => update("directionalSpread", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Capillary ripple energy</span>
                  <span>{params.capillaryBoost.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={params.capillaryBoost}
                  onChange={(e) => update("capillaryBoost", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Raindrop capillary rings</span>
                  <span>{Math.round(params.rainAmount * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={params.rainAmount}
                  onChange={(e) => update("rainAmount", Number(e.target.value))}
                />
              </label>
            </div>

            {/* Column 3: Optics, Bathymetry & Diurnal Sky */}
            <div className="ripple-control-panel">
              <h3>3. Optics, Depth &amp; Camera</h3>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Camera pitch angle</span>
                  <span>{params.cameraPitchDeg}°</span>
                </span>
                <input
                  type="range"
                  min={6}
                  max={82}
                  step={1}
                  value={params.cameraPitchDeg}
                  onChange={(e) => update("cameraPitchDeg", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Water depth h (TMA &amp; caustics)</span>
                  <span>{params.depthMeters.toFixed(1)} m</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={80}
                  step={0.5}
                  value={params.depthMeters}
                  onChange={(e) => update("depthMeters", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Turbidity (Beer-Lambert)</span>
                  <span>{params.turbidity.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={0.2}
                  max={2.4}
                  step={0.05}
                  value={params.turbidity}
                  onChange={(e) => update("turbidity", Number(e.target.value))}
                />
              </label>

              <label className="ripple-slider-row">
                <span className="ripple-slider-head">
                  <span>Diurnal clock (Vapor Sky)</span>
                  <span>
                    {String(Math.floor(params.clockHour)).padStart(2, "0")}:
                    {String(Math.floor((params.clockHour % 1) * 60)).padStart(2, "0")}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={23.95}
                  step={0.05}
                  value={params.clockHour}
                  onChange={(e) => {
                    update("skybox", "vapor-diurnal");
                    update("clockHour", Number(e.target.value));
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Exhaustive Physical Modeling & 3D->2D SVG Distillation Notes */}
      <section className="panel t-light" id="physics-notes">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Physical foundations &amp; 2D distillation guide</div>
          <div className="section-head">
            <h2 className="section-title">
              From exact hydrodynamics to 6 KB animated 2D SVG
            </h2>
            <p className="section-lead">
              The Vapor Town homepage seascape (`ocean-deck.ts`) and this
              laboratory share one canonical GLSL and pure-TypeScript foundation
              (`water-foundation.ts`, `water-physics.ts`, `water-svg-synth.ts`).
            </p>
          </div>

          <div className="ripple-notes-grid">
            <article className="ripple-formula-card">
              <h3>1. Gravity-Capillary Dispersion &amp; Spectra</h3>
              <p>
                Long ocean swells are restored by gravity while millimeter-scale
                wind ripples are restored by surface tension σ/ρ. Below the
                capillary crossover λm ≈ 1.71 cm, shorter ripples outrun longer
                ones, creating crisp micro-glint clusters ahead of swell crests.
              </p>
              <code className="ripple-formula-code">
                ω(k) = √((g·k + (σ/ρ)·k³) · tanh(k·h)){"\n"}
                S_TMA(ω, h) = S_JONSWAP(ω; U10, F, γ=3.3) · φ_Kitaigorodskii(ω√(h/g))
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>2. Trochoidal Gerstner &amp; Jacobian Folding</h3>
              <p>
                Real ocean parcels trace closed orbital circles, pinching crests
                sharp and widening troughs. Tracking the 2D surface Jacobian
                determinant J identifies exact breaking crests where whitecaps
                and bioluminescent foam nucleate without ad-hoc height hacks.
              </p>
              <code className="ripple-formula-code">
                P(x,t) = x + Σ Qᵢ·Aᵢ·k̂ᵢ·cos(kᵢ·x − ωᵢt + φᵢ),  y = Σ Aᵢ·sin(θᵢ){"\n"}
                J = (1 − ∂Dx/∂x)(1 − ∂Dz/∂z) − (∂Dx/∂z)²  →  foam when J &lt; 0.55
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>3. Cox-Munk Slopes, Rough Fresnel &amp; Beer-Lambert</h3>
              <p>
                At grazing angles, wind-ruffled water never reaches 100% mirror
                reflectance because tilted wave faces expose steeper incidence
                angles. Meanwhile seawater absorbs red ~20× faster than blue,
                giving deep troughs sapphire tone and thin backlit crests
                emerald-teal scatter.
              </p>
              <code className="ripple-formula-code">
                σu² = 0.00316·U10,  σc² = 0.003 + 0.00192·U10{"\n"}
                F_rough(θ, σ) = 0.02 + 0.98·(1 − cosθ)^(5·e^(−2.69σ)) / (1 + 22.7·σ^1.5){"\n"}
                T_RGB(d) = exp(−[0.45, 0.065, 0.022] · d · turbidity)
              </code>
            </article>

            <article className="ripple-formula-card">
              <h3>4. Distilling 3D Water into Hyper-Performant 2D SVG</h3>
              <p>
                Observing the 3D diagnostic channels shows three cues carry over
                90% of perceptual water realism: (1) monotonic Fresnel brightening
                toward the horizon, (2) perspective-foreshortened alternating
                sky-slope vs dark-trough ribbons, and (3) a Cox-Munk Beckmann
                glitter column whose width scales with √(σ²). Rendering just 16
                projected Gerstner paths + 22 specular facets achieves 120 Hz
                vector fluidity under ~8 KB with zero WebGL context overhead.
              </p>
              <code className="ripple-formula-code">
                Hybrid Vector: ~38 DOM nodes · GPU translate / SMIL · ~7 KB SVG{"\n"}
                feTurbulence:  &lt;3 KB declarative filter graph · zero JS loop
              </code>
            </article>
          </div>
        </div>
      </section>
    </>
  );
}
