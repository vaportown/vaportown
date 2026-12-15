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
import { buildCloudScaffold } from "../src/cloud-lab-forms.js";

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
    // Switching back from a background tab produces a huge frameDeltaMs (> 2000ms)
    // with tiny synchronous workMs: must NOT demote.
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
});

describe("Optimized Cloud Lab scaffold builder", () => {
  it("produces deterministic non-empty volumes and reuses cached entries", () => {
    const c1 = buildCloudScaffold("cumulus", 18, [112, 80, 112]);
    const c2 = buildCloudScaffold("cumulus", 18, [112, 80, 112]);
    assert.equal(c1, c2, "repeat call for same preset/seed/grid must hit cache");
    let nonZeroCumulus = 0;
    for (let i = 0; i < c1.data.length; i += 1) {
      if (c1.data[i]! > 0) nonZeroCumulus += 1;
    }
    assert.ok(nonZeroCumulus > 50_000, `expected substantial cumulus volume, got ${nonZeroCumulus}`);

    const s1 = buildCloudScaffold("stratocumulus", 18, [112, 80, 112]);
    let nonZeroStrato = 0;
    for (let i = 0; i < s1.data.length; i += 1) {
      if (s1.data[i]! > 0) nonZeroStrato += 1;
    }
    assert.ok(nonZeroStrato > 100_000, `expected substantial stratocumulus deck, got ${nonZeroStrato}`);
  });
});
