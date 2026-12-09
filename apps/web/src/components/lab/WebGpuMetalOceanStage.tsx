// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef } from "react";
import type { LeonidaOceanParams } from "@vaportown/mockups/leonida-ocean";
import {
  WebGpuMetalOceanEngine,
  type MetalOceanTelemetry,
} from "./webgpu-metal-ocean";

export interface WebGpuMetalOceanStageProps {
  readonly params: LeonidaOceanParams;
  readonly paused: boolean;
  readonly naniteCloudBrickDebug: boolean;
  readonly onTelemetry?: (t: MetalOceanTelemetry & { readonly fps: number }) => void;
  readonly onUnavailable?: () => void;
}

export function WebGpuMetalOceanStage({
  params,
  paused,
  naniteCloudBrickDebug,
  onTelemetry,
  onUnavailable,
}: WebGpuMetalOceanStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const debugRef = useRef(naniteCloudBrickDebug);
  debugRef.current = naniteCloudBrickDebug;
  const onTelemetryRef = useRef(onTelemetry);
  onTelemetryRef.current = onTelemetry;
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let engine: WebGpuMetalOceanEngine | null = null;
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

    let yawDeg = 0;
    let pitchDeg = -3;
    let camY = 4.6;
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
      yawDeg = (yawDeg - dx * 0.25) % 360;
      pitchDeg = Math.max(-28, Math.min(48, pitchDeg - dy * 0.2));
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
      camY = Math.max(1.8, Math.min(28, camY + e.deltaY * 0.015));
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    void (async () => {
      syncSize();
      const created = await WebGpuMetalOceanEngine.create(
        canvas,
        canvas.width || 960,
        canvas.height || 600,
      );
      if (disposed) {
        created?.dispose();
        return;
      }
      if (!created) {
        onUnavailableRef.current?.();
        return;
      }
      engine = created;
      syncSize();

      let simTimeSec = 4.2;
      let lastNow = performance.now();
      let frames = 0;
      let statAccum = 0;

      const buildCamera = () => {
        const yr = (yawDeg * Math.PI) / 180;
        const pr = (pitchDeg * Math.PI) / 180;
        const dirX = Math.sin(yr) * Math.cos(pr);
        const dirY = Math.sin(pr);
        const dirZ = -Math.cos(yr) * Math.cos(pr);
        return {
          position: [0, camY, 0] as const,
          target: [dirX * 10, camY + dirY * 10, dirZ * 10] as const,
          fovDeg: 48,
        };
      };

      engine.render(paramsRef.current, buildCamera(), simTimeSec, {
        naniteCloudBrickDebug: debugRef.current,
      });
      onTelemetryRef.current?.({ ...engine.getTelemetry(), fps: 60 });

      const tick = (now: number) => {
        if (disposed || !engine) return;
        rafId = requestAnimationFrame(tick);
        const dtMs = Math.min(Math.max(now - lastNow, 1), 50);
        lastNow = now;
        if (document.hidden) return;
        if (!pausedRef.current) {
          simTimeSec += dtMs * 0.001 * paramsRef.current.timeScale;
        }
        engine.render(paramsRef.current, buildCamera(), simTimeSec, {
          naniteCloudBrickDebug: debugRef.current,
        });
        frames += 1;
        statAccum += dtMs;
        if (statAccum >= 500) {
          const fps = Math.round((frames * 1000) / statAccum);
          onTelemetryRef.current?.({ ...engine.getTelemetry(), fps });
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

  return (
    <canvas
      ref={canvasRef}
      aria-label="Leonida WebGPU Apple Metal compute ocean and Nanite 3D cloud brickmap"
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        cursor: "grab",
        touchAction: "none",
      }}
    />
  );
}
