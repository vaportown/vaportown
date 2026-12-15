// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AdaptiveFrameGovernor,
  detectInitialRenderTier,
  getBackdropTierBudget,
  getStage3dTierBudget,
  isSoftwareRendererLabel,
} from "../src/render-governor.js";
import { buildCloudScaffold, CLOUD_LAB_PRESETS } from "../src/cloud-lab-forms.js";

describe("Adaptive render tier classifier", () => {
  it("detects software WebGL/WebGPU renderer labels accurately", () => {
    assert.equal(isSoftwareRendererLabel("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))"), true);
    assert.equal(isSoftwareRendererLabel("llvmpipe (LLVM 17.0.6, 256 bits)"), true);
    assert.equal(isSoftwareRendererLabel("Microsoft Basic Render Driver"), true);
    assert.equal(isSoftwareRendererLabel("ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max)"), false);
    assert.equal(isSoftwareRendererLabel("NVIDIA GeForce RTX 4090"), false);
    assert.equal(isSoftwareRendererLabel(""), false);
    assert.equal(isSoftwareRendererLabel(undefined), false);
  });

  it("classifies reduced-motion, software GPUs, data-saver, mobile, and desktop tiers", () => {
    assert.equal(detectInitialRenderTier({ reducedMotion: true, hardwareConcurrency: 16, deviceMemoryGb: 32 }), "static");
    assert.equal(detectInitialRenderTier({ reducedMotion: false, isSoftwareRenderer: true, hardwareConcurrency: 16 }), "low");
    assert.equal(detectInitialRenderTier({ reducedMotion: false, saveData: true, hardwareConcurrency: 16 }), "low");
    assert.equal(detectInitialRenderTier({ reducedMotion: false, hardwareConcurrency: 2, deviceMemoryGb: 8 }), "low");
    assert.equal(detectInitialRenderTier({ reducedMotion: false, hardwareConcurrency: 8, deviceMemoryGb: 2 }), "low");
    assert.equal(detectInitialRenderTier({ reducedMotion: false, isCoarsePointer: true, hardwareConcurrency: 8, deviceMemoryGb: 8 }), "balanced");
    assert.equal(detectInitialRenderTier({ reducedMotion: false, viewportWidth: 390, hardwareConcurrency: 8, deviceMemoryGb: 8 }), "balanced");
    assert.equal(detectInitialRenderTier({ reducedMotion: false, hardwareConcurrency: 4, deviceMemoryGb: 8 }), "balanced");
    assert.equal(detectInitialRenderTier({ reducedMotion: false, hardwareConcurrency: 12, deviceMemoryGb: 16, viewportWidth: 1440 }), "high");
  });

  it("scales backdrop and 3D budgets monotonically downward across tiers", () => {
    const bHigh = getBackdropTierBudget("high", false);
    const bBal = getBackdropTierBudget("balanced", false);
    const bLow = getBackdropTierBudget("low", false);
    const bSw = getBackdropTierBudget("low", true);
    const bStatic = getBackdropTierBudget("static", false);

    assert.ok(bHigh.pixelDensity > bBal.pixelDensity && bBal.pixelDensity > bLow.pixelDensity);
    assert.ok(bHigh.idleFps > bBal.idleFps && bBal.idleFps > bLow.idleFps);
    assert.equal(bStatic.idleFps, 0);
    assert.equal(bSw.fastShader, true);
    assert.ok(bSw.maxWidth <= 512 && bSw.maxHeight <= 360);

    const sHigh = getStage3dTierBudget("high", false);
    const sBal = getStage3dTierBudget("balanced", false);
    const sLow = getStage3dTierBudget("low", false);
    const sSw = getStage3dTierBudget("low", true);
    const sStatic = getStage3dTierBudget("static", false);

    assert.ok(sHigh.maxDpr > sBal.maxDpr && sBal.maxDpr > sLow.maxDpr);
    assert.ok(sHigh.targetFps > sBal.targetFps && sBal.targetFps > sLow.targetFps);
    assert.equal(sStatic.targetFps, 0);
    assert.ok(sSw.maxDpr <= 0.5 && sSw.targetFps <= 10);
  });
});

describe("AdaptiveFrameGovernor anti-freeze circuit breaker", () => {
  it("ignores brief warmup jitter and tab-resume gaps without falsely demoting", () => {
    const gov = new AdaptiveFrameGovernor({
      initialTier: "high",
      surface: "stage3d",
      warmupFrames: 3,
    });
    // 3 warmup frames with moderate compile latency must not demote
    for (let i = 0; i < 3; i += 1) {
      const res = gov.recordFrame(60, 80);
      assert.equal(res.tier, "high");
      assert.equal(res.tierChanged, false);
    }
    // Switching back from a background tab produces a huge frameDeltaMs (> 10000ms)
    // with small synchronous workMs: must not demote.
    for (let i = 0; i < 10; i += 1) {
      const res = gov.recordFrame(4, 15_000);
      assert.equal(res.tier, "high");
      assert.equal(res.shouldPause, false);
    }
  });

  it("steps down through balanced -> low -> static under sustained slow frames", () => {
    const gov = new AdaptiveFrameGovernor({
      initialTier: "high",
      surface: "stage3d",
      warmupFrames: 0,
      slowFramesToDemote: 4,
    });

    for (let i = 0; i < 3; i += 1) {
      assert.equal(gov.recordFrame(25, 80).tier, "high");
    }
    const step1 = gov.recordFrame(25, 80);
    assert.equal(step1.tier, "balanced");
    assert.equal(step1.tierChanged, true);
    assert.equal(step1.shouldPause, false);

    for (let i = 0; i < 4; i += 1) gov.recordFrame(35, 130);
    assert.equal(gov.tier, "low");

    for (let i = 0; i < 4; i += 1) gov.recordFrame(60, 220);
    assert.equal(gov.tier, "static");
    assert.equal(gov.pausedByWatchdog, true);
    assert.equal(gov.recordFrame(1, 16).shouldPause, true);
  });

  it("demotes quickly on severe main-thread stalls and pauses immediately on fatal GPU events", () => {
    const gov = new AdaptiveFrameGovernor({
      initialTier: "balanced",
      surface: "backdrop",
      warmupFrames: 0,
      severeStallsToDemote: 2,
    });
    gov.recordFrame(220, 240);
    const res = gov.recordFrame(220, 240);
    assert.equal(res.tier, "low");
    assert.equal(res.tierChanged, true);

    const fatal = gov.reportFatalGpuEvent();
    assert.equal(fatal.tier, "static");
    assert.equal(fatal.shouldPause, true);
    assert.equal(fatal.pausedByWatchdog, true);
  });

  it("catches multi-second software GPU stalls even during warmup without mistaking them for tab sleep", () => {
    const swGov = new AdaptiveFrameGovernor({
      initialTier: "low",
      isSoftwareRenderer: true,
      surface: "stage3d",
    });
    // A 3.5-second SwiftShader GPU stall has low JS workMs but huge frameDeltaMs (< 10s tab gap).
    const res = swGov.recordFrame(18, 3500);
    assert.equal(res.tier, "static");
    assert.equal(res.shouldPause, true);
    assert.equal(res.pausedByWatchdog, true);
  });

  it("keeps Canvas 2D fallback steady at its target cadence without self-demoting", () => {
    const gov = new AdaptiveFrameGovernor({
      initialTier: "high",
      isSoftwareRenderer: false,
      surface: "backdrop",
      warmupFrames: 0,
    });
    const budget = getBackdropTierBudget("high", false);
    const intervalMs = 1000 / budget.fallbackFps;
    for (let i = 0; i < 60; i += 1) {
      const res = gov.recordFrame(3, intervalMs, intervalMs);
      assert.equal(res.tier, "high");
      assert.equal(res.shouldPause, false);
    }
  });

  it("allows hardware low-tier idle backdrop frames to promote once steady", () => {
    const gov = new AdaptiveFrameGovernor({
      initialTier: "high",
      isSoftwareRenderer: false,
      surface: "backdrop",
      warmupFrames: 0,
      slowFramesToDemote: 2,
      goodFramesToPromote: 30,
      maxPromotions: 1,
    });
    gov.recordFrame(30, 120, 1000 / 24);
    gov.recordFrame(30, 120, 1000 / 24);
    assert.equal(gov.tier, "balanced");
    gov.recordFrame(40, 180, 1000 / 16);
    gov.recordFrame(40, 180, 1000 / 16);
    assert.equal(gov.tier, "low");

    const lowBudget = getBackdropTierBudget("low", false);
    const idleIntervalMs = 1000 / lowBudget.idleFps;
    for (let i = 0; i < 35; i += 1) {
      gov.recordFrame(2, idleIntervalMs, idleIntervalMs);
    }
    assert.equal(gov.tier, "balanced");
  });

  it("clamps +Infinity workMs as a severe stall rather than zeroing it", () => {
    const gov = new AdaptiveFrameGovernor({
      initialTier: "high",
      surface: "stage3d",
      warmupFrames: 0,
      severeStallsToDemote: 1,
    });
    const step = gov.recordFrame(Infinity, 16, 16.7);
    assert.equal(step.tier, "balanced");
    assert.equal(step.tierChanged, true);
  });
});

describe("Optimized Cloud Lab scaffold builder", () => {
  it("produces deterministic non-empty volumes and returns defensive cache copies", () => {
    const c1 = buildCloudScaffold("cumulus", 18, [112, 80, 112]);
    const originalByte = c1.data[0]!;
    c1.data[0] = (originalByte + 1) & 0xff;
    const c2 = buildCloudScaffold("cumulus", 18, [112, 80, 112]);
    assert.notEqual(c1.data, c2.data, "cache must return defensive Uint8Array copies");
    assert.equal(c2.data[0], originalByte, "mutating caller copy must not corrupt cached entry");
    let nonZeroCumulus = 0;
    for (let i = 0; i < c2.data.length; i += 1) {
      if (c2.data[i]! > 0) nonZeroCumulus += 1;
    }
    assert.ok(nonZeroCumulus > 50_000, `expected substantial cumulus volume, got ${nonZeroCumulus}`);

    const s1 = buildCloudScaffold("stratocumulus", 18, [112, 80, 112]);
    let nonZeroStrato = 0;
    for (let i = 0; i < s1.data.length; i += 1) {
      if (s1.data[i]! > 0) nonZeroStrato += 1;
    }
    assert.ok(nonZeroStrato > 100_000, `expected substantial stratocumulus deck, got ${nonZeroStrato}`);
  });

  it("matches exact brute-force smooth-union SDF bit-for-bit across periodic stratocumulus and cumulus seeds", () => {
    const referenceBuild = (
      preset: "cumulus" | "stratocumulus",
      seed: number,
      grid: readonly [number, number, number],
    ): Uint8Array => {
      const [nx, ny, nz] = grid;
      const spec = CLOUD_LAB_PRESETS[preset];
      const data = new Uint8Array(nx * ny * nz);
      let n = seed >>> 0;
      const rand = () => {
        n = (n + 0x6d2b79f5) >>> 0;
        let v = Math.imul(n ^ (n >>> 15), 1 | n);
        v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
        return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
      };
      rand();
      rand();
      rand();
      const lobes: Array<readonly [number, number, number, number, number, number]> = [];
      const add = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
        lobes.push([cx, cy, cz, rx, ry, rz]);
      };
      let blend = 0.65;
      let blanket = false;
      if (preset === "cumulus") {
        blend = 0.68;
        add(-0.65, 1.75, 0.15, 2.65, 1.18, 1.95);
        add(-2.15, 1.48, 0.45, 1.85, 0.92, 1.55);
        add(1.15, 1.52, -0.25, 1.95, 0.88, 1.6);
        add(-1.15, 2.88, 0.2, 1.58, 1.28, 1.38);
        add(0.42, 2.65, -0.18, 1.42, 1.18, 1.25);
        add(-0.35, 3.62, 0.08, 1.12, 1.02, 1.02);
        add(-6.8, 1.35, 1.8, 2.35, 0.95, 1.85);
        add(-7.6, 2.18, 1.6, 1.45, 0.92, 1.25);
        add(-5.2, 1.12, 2.1, 1.42, 0.65, 1.2);
        add(6.6, 1.55, 1.2, 2.75, 1.1, 2.05);
        add(5.3, 2.42, 1.0, 1.65, 1.12, 1.42);
        add(7.9, 2.15, 1.4, 1.55, 0.98, 1.35);
        add(4.1, 1.22, 1.55, 1.38, 0.64, 1.18);
        add(2.85, 3.25, -1.6, 1.35, 0.58, 1.15);
        add(-3.95, 3.05, -1.2, 1.42, 0.62, 1.18);
        add(8.8, 3.1, -0.6, 1.32, 0.62, 1.1);
        for (let i = 0; i < 14; i++) {
          const cluster = i % 3;
          const baseX = cluster === 0 ? -0.4 : cluster === 1 ? 6.5 : -6.6;
          const baseZ = cluster === 0 ? 0.0 : 1.4;
          const a = rand() * Math.PI * 2;
          const rad = 0.5 + rand() * 2.4;
          const h = 1.05 + rand() * 2.15 * Math.max(0.3, 1 - rad / 3.6);
          const r = 0.58 + rand() * 0.72;
          add(
            baseX + Math.cos(a) * rad,
            h,
            baseZ + Math.sin(a) * rad * 0.68,
            r * (1.1 + rand() * 0.35),
            r * (0.68 + rand() * 0.32),
            r * (0.95 + rand() * 0.28),
          );
        }
      } else {
        blend = 0.92;
        blanket = true;
        const sx = spec.span[0];
        const sz = spec.span[2];
        for (let iz = 0; iz < 4; iz++) {
          for (let ix = 0; ix < 4; ix++) {
            const cx = ((ix + 0.5) / 4 - 0.5) * sx * 0.88 + (rand() - 0.5) * 1.4;
            const cz = ((iz + 0.5) / 4 - 0.5) * sz * 0.88 + (rand() - 0.5) * 1.4;
            if ((ix + iz) % 3 === 1 && rand() < 0.42) continue;
            const rx = 2.05 + rand() * 1.45;
            const ry = 0.62 + rand() * 0.58;
            const rz = 2.05 + rand() * 1.45;
            const cy = spec.center - 0.3 + (rand() - 0.5) * 0.68;
            add(cx, cy, cz, rx, ry, rz);
          }
        }
      }
      const [spanX, spanY, spanZ] = spec.span;
      const originY = spec.center;
      const smax = (a: number, b: number, k: number) => {
        const h = Math.max(k - Math.abs(a - b), 0) / k;
        return Math.max(a, b) + h * h * k * 0.25;
      };
      let idx = 0;
      for (let iz = 0; iz < nz; iz++) {
        const wz = ((iz + 0.5) / nz - 0.5) * spanZ;
        for (let iy = 0; iy < ny; iy++) {
          const wy = ((iy + 0.5) / ny - 0.5) * spanY + originY;
          for (let ix = 0; ix < nx; ix++, idx++) {
            const wx = ((ix + 0.5) / nx - 0.5) * spanX;
            let d = -2.0;
            for (const [cx, cy, cz, rx, ry, rz] of lobes) {
              let dx = wx - cx;
              let dz = wz - cz;
              if (blanket) {
                if (dx > spanX * 0.5) dx -= spanX;
                else if (dx < -spanX * 0.5) dx += spanX;
                if (dz > spanZ * 0.5) dz -= spanZ;
                else if (dz < -spanZ * 0.5) dz += spanZ;
              }
              const qx = dx / rx;
              const qy = (wy - cy) / ry;
              const qz = dz / rz;
              const dist = Math.sqrt(qx * qx + qy * qy + qz * qz);
              const ell = Math.min(rx, ry, rz) * (1.0 - dist);
              d = smax(d, ell, blend);
            }
            const enc = Math.max(0, Math.min(1, d / 1.68 + 0.5));
            data[idx] = Math.round(enc * 255);
          }
        }
      }
      return data;
    };

    for (const preset of ["cumulus", "stratocumulus"] as const) {
      for (const seed of [18, 42, 99, 300]) {
        const fast = buildCloudScaffold(preset, seed, [28, 20, 28]);
        const ref = referenceBuild(preset, seed, [28, 20, 28]);
        let diffs = 0;
        for (let i = 0; i < ref.length; i += 1) {
          if (fast.data[i] !== ref[i]) diffs += 1;
        }
        assert.equal(diffs, 0, `${preset} seed=${seed} must match brute-force SDF bit-for-bit`);
      }
    }
  });
});
