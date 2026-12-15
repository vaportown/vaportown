// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef } from "react";
import type { LeonidaOceanParams } from "@vaportown/mockups/leonida-ocean";
import {
  AdaptiveFrameGovernor,
  detectInitialRenderTier,
  getStage3dTierBudget,
  readBrowserRenderEnvironment,
} from "@vaportown/seascape/render-governor";
import {
  WebGpuMetalOceanEngine,
  type MetalOceanTelemetry,
} from "./webgpu-metal-ocean";

export interface WebGpuMetalOceanStageProps {
  readonly params: LeonidaOceanParams;
  readonly onTelemetry?: (t: MetalOceanTelemetry & { readonly fps: number }) => void;
  readonly naniteCloudBrickDebug: boolean;
  readonly onUnavailable?: () => void;
  readonly paused: boolean;
}

export function WebGpuMetalOceanStage({
  params,
  paused,
  naniteCloudBrickDebug,
  onTelemetry,
  onUnavailable,
}: WebGpuMetalOceanStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const requestRepaintRef = useRef<(() => void) | null>(null);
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
    requestRepaintRef.current?.();
  }, [params, naniteCloudBrickDebug, paused]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // Own a fresh canvas per effect lifecycle so React StrictMode double-mounts
    // never race over the same WebGPU canvas context.
    const canvas = document.createElement("canvas");
    canvas.setAttribute(
      "aria-label",
      "Leonida WebGPU Apple Metal compute ocean and Nanite 3D cloud brickmap",
    );
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.cursor = "grab";
    canvas.style.touchAction = "none";
    host.replaceChildren(canvas);

    let disposed = false;
    let deviceLost = false;
    let engine: WebGpuMetalOceanEngine | null = null;
    let rafId = 0;
    let oneShotRafId = 0;
    const env = readBrowserRenderEnvironment();
    const initialTier = detectInitialRenderTier(env);
    const governor = new AdaptiveFrameGovernor({
      initialTier,
      isSoftwareRenderer: false,
      surface: "stage3d",
    });

    let yawDeg = 0;
    let pitchDeg = -3;
    let camY = 4.6;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let simTimeSec = 4.2;
    let pausedGap = false;
    let inViewport = true;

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

    const scheduleOneShot = () => {
      if (disposed || deviceLost || !engine || oneShotRafId || rafId) return;
      oneShotRafId = requestAnimationFrame(() => {
        oneShotRafId = 0;
        if (disposed || deviceLost || !engine) return;
        try {
          engine.render(paramsRef.current, buildCamera(), simTimeSec, {
            naniteCloudBrickDebug: debugRef.current,
            bypassBackpressure: true,
          });
        } catch {
          deviceLost = true;
          governor.reportFatalGpuEvent();
          onUnavailableRef.current?.();
        }
      });
    };

    const syncSize = () => {
      if (disposed || deviceLost) return;
      const budget = getStage3dTierBudget(governor.tier, false);
      const dpr = Math.min(window.devicePixelRatio || 1, budget.maxDpr);
      const w = Math.max(320, Math.round((host.clientWidth || canvas.clientWidth) * dpr));
      const h = Math.max(240, Math.round((host.clientHeight || canvas.clientHeight) * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      engine?.setQualityOptions({
        cloudScale: budget.cloudScale,
        causticIntervalSec: budget.causticIntervalSec,
        enableReadbacks: budget.enableReadbacks,
        deferResize: true,
      });
      engine?.resize(w, h);
      if (governor.tier === "static") scheduleOneShot();
    };

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(host);

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const visibleNow = entries[0]?.isIntersecting ?? true;
              if (!visibleNow || !inViewport) pausedGap = true;
              inViewport = visibleNow;
            },
            { rootMargin: "160px" },
          )
        : null;
    io?.observe(host);

    const onVisibilityChange = () => {
      pausedGap = true;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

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
      if (governor.tier === "static") scheduleOneShot();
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
      if (governor.tier === "static") scheduleOneShot();
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    requestRepaintRef.current = () => {
      if (governor.tier === "static") scheduleOneShot();
    };

    void (async () => {
      syncSize();
      const initBudget = getStage3dTierBudget(governor.tier, false);
      const created = await WebGpuMetalOceanEngine.create(
        canvas,
        canvas.width || 960,
        canvas.height || 600,
        [16, 16],
        {
          cloudScale: initBudget.cloudScale,
          causticIntervalSec: initBudget.causticIntervalSec,
          enableReadbacks: initBudget.enableReadbacks,
          maxInFlightFrames: 2,
          onDeviceLost: () => {
            if (disposed || deviceLost) return;
            deviceLost = true;
            cancelAnimationFrame(rafId);
            rafId = 0;
            onUnavailableRef.current?.();
          },
        },
      );
      if (disposed || deviceLost) {
        created?.dispose();
        return;
      }
      if (!created) {
        onUnavailableRef.current?.();
        return;
      }
      engine = created;
      syncSize();

      let lastRenderNow = Number.NaN;
      let frames = 0;
      let statWindowStart = performance.now();

      try {
        engine.render(paramsRef.current, buildCamera(), simTimeSec, {
          naniteCloudBrickDebug: debugRef.current,
          bypassBackpressure: true,
        });
        onTelemetryRef.current?.({ ...engine.getTelemetry(), fps: initBudget.targetFps });
      } catch {
        deviceLost = true;
        governor.reportFatalGpuEvent();
        onUnavailableRef.current?.();
        return;
      }

      const tick = (now: number) => {
        if (disposed || deviceLost || !engine || governor.tier === "static") {
          rafId = 0;
          return;
        }
        rafId = requestAnimationFrame(tick);
        if (!inViewport || document.hidden) {
          pausedGap = true;
          return;
        }
        const budget = getStage3dTierBudget(governor.tier, false);
        if (budget.targetFps <= 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          return;
        }
        const targetIntervalMs = 1000 / budget.targetFps;
        const elapsed = Number.isFinite(lastRenderNow) ? now - lastRenderNow : Infinity;
        if (elapsed < targetIntervalMs - 1) return;
        if (!engine.canAcceptFrame()) return;
        if (!pausedRef.current) {
          simTimeSec += Math.min(Math.max(elapsed, 1), 50) * 0.001 * paramsRef.current.timeScale;
        }
        const prevRender = lastRenderNow;
        const wasGap = pausedGap;
        pausedGap = false;
        const t0 = performance.now();
        let submitted = false;
        try {
          submitted = engine.render(paramsRef.current, buildCamera(), simTimeSec, {
            naniteCloudBrickDebug: debugRef.current,
          });
        } catch {
          deviceLost = true;
          governor.reportFatalGpuEvent();
          cancelAnimationFrame(rafId);
          rafId = 0;
          onUnavailableRef.current?.();
          return;
        }
        if (!submitted) return;
        lastRenderNow = now;
        const frameDeltaMs = !wasGap && Number.isFinite(prevRender) ? now - prevRender : 0;
        const step = governor.recordFrame(performance.now() - t0, frameDeltaMs, targetIntervalMs);
        if (step.tierChanged) syncSize();
        if (step.shouldPause) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          onTelemetryRef.current?.({ ...engine.getTelemetry(), fps: 0 });
          return;
        }
        if (wasGap) {
          statWindowStart = now;
          frames = 1;
          return;
        }
        frames += 1;
        const statElapsed = now - statWindowStart;
        if (statElapsed >= 500) {
          const fps = Math.round((frames * 1000) / Math.max(statElapsed, 1));
          onTelemetryRef.current?.({ ...engine.getTelemetry(), fps });
          frames = 0;
          statWindowStart = now;
        }
      };
      if (governor.tier !== "static") {
        statWindowStart = performance.now();
        pausedGap = true;
        rafId = requestAnimationFrame(tick);
      }
    })();

    return () => {
      disposed = true;
      requestRepaintRef.current = null;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(oneShotRafId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      io?.disconnect();
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      engine?.dispose();
      canvas.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
      }}
    />
  );
}
