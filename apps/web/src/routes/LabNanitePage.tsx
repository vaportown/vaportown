// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState } from "react";
import { LabNav } from "../components/lab/LabNav";
import {
  DEFAULT_NANITE_PARAMS,
  NaniteVoxelWebGpuEngine,
  type NaniteDebugView,
  type NaniteSceneId,
  type NaniteTelemetry,
  type NaniteVoxelParams,
} from "../components/lab/nanite-voxel-webgpu";
import "../styles/lab.css";

declare global {
  interface Window {
    __VAPOR_NANITE_TELEMETRY__?: NaniteTelemetry;
  }
}

const SCENES: readonly { readonly id: NaniteSceneId; readonly label: string; readonly note: string }[] = [
  { id: "coastal-island", label: "Pine Cliff Island", note: "Basalt cliffs, Nanite pine canopy, beacon lighthouse & surf" },
  { id: "breaking-wave", label: "Breaking Barrel Wave", note: "Animated curling tube wave + airborne micro-voxel spray" },
  { id: "vapor-citadel", label: "Coastal Citadel", note: "Stepped limestone monolith, hanging pines & lantern slits" },
];

const DEBUG_VIEWS: readonly { readonly id: NaniteDebugView; readonly label: string }[] = [
  { id: "lit", label: "Lit PBR" },
  { id: "clusters", label: "Nanite 4×4×4 Clusters" },
  { id: "lod", label: "SSE LOD (Fine / Coarse)" },
  { id: "dda-steps", label: "DDA Steps Heatmap" },
  { id: "visbuffer", label: "Visibility Buffer" },
  { id: "bitmask-wire", label: "Brick Bounds Wire" },
];

const TIME_PRESETS: readonly { readonly label: string; readonly hour: number }[] = [
  { label: "Dawn", hour: 6.3 },
  { label: "Noon", hour: 12.5 },
  { label: "Golden", hour: 18.35 },
  { label: "Midnight Bio", hour: 23.2 },
];

export function LabNanitePage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [params, setParams] = useState<NaniteVoxelParams>(DEFAULT_NANITE_PARAMS);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const [telemetry, setTelemetry] = useState<NaniteTelemetry | null>(null);
  const [fallbackMsg, setFallbackMsg] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let engine: NaniteVoxelWebGpuEngine | null = null;
    let rafId = 0;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const syncSize = () => {
      const w = Math.max(320, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(240, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      engine?.resize(w, h);
    };

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(canvas);

    // Drag orbit + scroll zoom
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      setParams((prev) => ({
        ...prev,
        yawDeg: (prev.yawDeg - dx * 0.35 + 360) % 360,
        pitchDeg: Math.max(6, Math.min(72, prev.pitchDeg + dy * 0.25)),
      }));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      canvas.style.cursor = "grab";
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setParams((prev) => ({
        ...prev,
        zoomDist: Math.max(28, Math.min(180, prev.zoomDist + e.deltaY * 0.08)),
      }));
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    void (async () => {
      syncSize();
      const created = await NaniteVoxelWebGpuEngine.create(
        canvas,
        canvas.width || 960,
        canvas.height || 600,
      );
      if (disposed) {
        created?.dispose();
        return;
      }
      if (!created) {
        setFallbackMsg(
          "Hardware WebGPU (Apple Metal / Vulkan / D3D12) is not active in this browser session. Open /lab/nanite in Safari 26+, Chrome, Arc, or Brave on macOS to execute WGSL compute shaders directly on Apple Metal.",
        );
        return;
      }
      engine = created;
      syncSize();

      let simTime = 0;
      let lastNow = performance.now();
      let frames = 0;
      let statAccum = 0;

      // Render first frame & publish telemetry immediately
      engine.render(paramsRef.current, simTime);
      const initialStats = engine.getTelemetry(60);
      setTelemetry(initialStats);
      window.__VAPOR_NANITE_TELEMETRY__ = initialStats;

      const tick = (now: number) => {
        if (disposed || !engine) return;
        rafId = requestAnimationFrame(tick);
        const dt = Math.min(Math.max(now - lastNow, 1), 50);
        lastNow = now;
        if (document.hidden) return;
        if (paramsRef.current.animateWaves) {
          simTime += dt * 0.001;
        }
        engine.render(paramsRef.current, simTime);
        frames += 1;
        statAccum += dt;
        if (statAccum >= 500) {
          const fps = Math.round((frames * 1000) / statAccum);
          const next = engine.getTelemetry(fps);
          setTelemetry(next);
          window.__VAPOR_NANITE_TELEMETRY__ = next;
          frames = 0;
          statAccum = 0;
        }
      };
      rafId = requestAnimationFrame(tick);
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      engine?.dispose();
    };
  }, []);

  const chipStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding: "3px 9px",
    borderRadius: 999,
    border: "1px solid rgba(255,255,255,0.16)",
    background: "rgba(10, 15, 24, 0.78)",
    color: "rgba(235, 243, 255, 0.94)",
    fontSize: 11,
    fontVariantNumeric: "tabular-nums",
  };

  return (
    <>
      <LabNav active="nanite" />

      <section className="panel t-dark" style={{ paddingTop: 12, paddingBottom: 22 }}>
        <div className="panel-inner" style={{ maxWidth: 1640, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div className="eyebrow-quiet">/lab/nanite · Close-to-Metal WebGPU Compute &amp; 64-Bit Brickmap</div>
              <h1 className="hero-claim" style={{ fontSize: "clamp(22px, 2.5vw, 32px)", margin: "4px 0 0" }}>
                Nanite 4×4×4 Sparse Voxel Brickmap &amp; Compute Visibility Buffer
              </h1>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {telemetry ? (
                <>
                  <span style={chipStyle}>
                    <span style={{ width: 6, height: 6, borderRadius: 999, background: "#34d399" }} />
                    {telemetry.backendLabel}
                  </span>
                  <span style={chipStyle}>{telemetry.fps} fps</span>
                  {telemetry.gpuTotalUs !== null && (
                    <span style={chipStyle}>GPU {telemetry.gpuTotalUs} µs</span>
                  )}
                  <span style={chipStyle}>f16 {telemetry.hasF16 ? "ON" : "off"}</span>
                  <span style={chipStyle}>subgroups {telemetry.hasSubgroups ? "ON" : "off"}</span>
                </>
              ) : (
                <span style={chipStyle}>{fallbackMsg ? "WebGPU unavailable" : "Probing Apple Metal…"}</span>
              )}
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(240px, 280px) minmax(0, 1fr) minmax(240px, 280px)",
              gap: 14,
              alignItems: "start",
            }}
          >
            {/* Left Cockpit: Scene & Nanite Debug Visualizers */}
            <aside className="lab-cockpit-col" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="lab-card" style={{ padding: 12 }}>
                <div className="eyebrow-quiet" style={{ marginBottom: 8 }}>Voxel Scene (1,048,576 voxels)</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {SCENES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={params.sceneId === s.id ? "btn btn-primary" : "btn"}
                      style={{ justifyContent: "flex-start", textAlign: "left", padding: "7px 10px", fontSize: 12 }}
                      onClick={() => setParams((p) => ({ ...p, sceneId: s.id }))}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lab-card" style={{ padding: 12 }}>
                <div className="eyebrow-quiet" style={{ marginBottom: 8 }}>Nanite Inspection Mode</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 6 }}>
                  {DEBUG_VIEWS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className={params.debugView === v.id ? "btn btn-primary" : "btn"}
                      style={{ justifyContent: "flex-start", padding: "6px 10px", fontSize: 12 }}
                      onClick={() => setParams((p) => ({ ...p, debugView: v.id }))}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            </aside>

            {/* Center Stage: Live WebGPU Apple Metal Canvas */}
            <div
              style={{
                position: "relative",
                width: "100%",
                height: "clamp(460px, 66vh, 720px)",
                borderRadius: "var(--radius)",
                overflow: "hidden",
                border: "1px solid var(--rule)",
                background: "#070b14",
              }}
            >
              <canvas
                ref={canvasRef}
                aria-label="WebGPU Apple Metal Nanite 4x4x4 sparse voxel brickmap canvas"
                style={{
                  display: "block",
                  width: "100%",
                  height: "100%",
                  cursor: "grab",
                  touchAction: "none",
                }}
              />
              {fallbackMsg && (
                <div
                  role="status"
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "grid",
                    placeItems: "center",
                    padding: 28,
                    background: "radial-gradient(circle at 50% 35%, #16243d 0%, #090e18 100%)",
                    color: "#e2e8f0",
                    textAlign: "center",
                  }}
                >
                  <div style={{ maxWidth: 480, fontSize: 13, lineHeight: 1.6 }}>
                    <div style={{ fontWeight: 600, marginBottom: 8 }}>WebGPU Metal Compute Device Required</div>
                    <p style={{ margin: 0, opacity: 0.85 }}>{fallbackMsg}</p>
                  </div>
                </div>
              )}
              <div
                style={{
                  position: "absolute",
                  bottom: 10,
                  left: 12,
                  right: 12,
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  gap: 6,
                  pointerEvents: "none",
                }}
              >
                <span style={chipStyle}>Drag to 360° orbit · Scroll to zoom (watch SSE LOD shift)</span>
                {telemetry && (
                  <span style={chipStyle}>
                    {telemetry.resolution} · {telemetry.totalVoxels.toLocaleString()} live voxels
                  </span>
                )}
              </div>
            </div>

            {/* Right Cockpit: SSE LOD Threshold, Lighting & Live GPU Telemetry */}
            <aside className="lab-cockpit-col" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="lab-card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="eyebrow-quiet">Nanite SSE LOD &amp; Lighting</div>

                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                  <span>SSE Threshold: <strong>{params.sseThresholdPx.toFixed(1)} px</strong></span>
                  <input
                    type="range"
                    min={1.0}
                    max={14.0}
                    step={0.2}
                    value={params.sseThresholdPx}
                    onChange={(e) => setParams((p) => ({ ...p, sseThresholdPx: Number(e.target.value) }))}
                  />
                  <span style={{ fontSize: 11, opacity: 0.72 }}>
                    Bricks whose micro-voxels project smaller than {params.sseThresholdPx.toFixed(1)} px collapse into coarse 4×4×4 proxies.
                  </span>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                  <span>Time of Day: <strong>{params.timeOfDayHours.toFixed(2)}h</strong></span>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={0.05}
                    value={params.timeOfDayHours}
                    onChange={(e) => setParams((p) => ({ ...p, timeOfDayHours: Number(e.target.value) }))}
                  />
                </label>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  {TIME_PRESETS.map((tp) => (
                    <button
                      key={tp.label}
                      type="button"
                      className="btn"
                      style={{ padding: "5px 8px", fontSize: 11 }}
                      onClick={() => setParams((p) => ({ ...p, timeOfDayHours: tp.hour }))}
                    >
                      {tp.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={params.animateWaves}
                      onChange={(e) => setParams((p) => ({ ...p, animateWaves: e.target.checked }))}
                    />
                    Animate wave &amp; spray voxelizer
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={params.shadowsEnabled}
                      onChange={(e) => setParams((p) => ({ ...p, shadowsEnabled: e.target.checked }))}
                    />
                    64-bit brickmap shadows
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={params.aoEnabled}
                      onChange={(e) => setParams((p) => ({ ...p, aoEnabled: e.target.checked }))}
                    />
                    Neighbor bitmask voxel AO
                  </label>
                </div>
              </div>

              <div className="lab-card" style={{ padding: 12, fontSize: 11.5, fontVariantNumeric: "tabular-nums" }}>
                <div className="eyebrow-quiet" style={{ marginBottom: 8 }}>Live GPU Brick Culling</div>
                {telemetry ? (
                  <dl style={{ display: "grid", gridTemplateColumns: "1fr auto", columnGap: 12, rowGap: 5, margin: 0 }}>
                    <dt style={{ opacity: 0.72 }}>Occupied 4×4×4 bricks</dt>
                    <dd style={{ margin: 0, fontWeight: 600 }}>{telemetry.occupiedBricks.toLocaleString()}</dd>
                    <dt style={{ opacity: 0.72 }}>Frustum visible</dt>
                    <dd style={{ margin: 0, fontWeight: 600 }}>{telemetry.visibleBricks.toLocaleString()}</dd>
                    <dt style={{ color: "#34d399" }}>Fine 1×1×1 micro-voxels</dt>
                    <dd style={{ margin: 0, fontWeight: 600, color: "#34d399" }}>{telemetry.fineBricks.toLocaleString()}</dd>
                    <dt style={{ color: "#fbbf24" }}>Coarse 4×4×4 proxies</dt>
                    <dd style={{ margin: 0, fontWeight: 600, color: "#fbbf24" }}>{telemetry.coarseBricks.toLocaleString()}</dd>
                    <dt style={{ opacity: 0.72 }}>Frustum culled</dt>
                    <dd style={{ margin: 0, fontWeight: 600 }}>{telemetry.culledBricks.toLocaleString()}</dd>
                    <dt style={{ opacity: 0.72 }}>Brickmap footprint</dt>
                    <dd style={{ margin: 0, fontWeight: 600 }}>256 KB (16 B/brick)</dd>
                  </dl>
                ) : (
                  <p style={{ margin: 0, opacity: 0.72 }}>Awaiting WebGPU device…</p>
                )}
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}

export default LabNanitePage;
