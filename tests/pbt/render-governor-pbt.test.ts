// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  AdaptiveFrameGovernor,
  RENDER_TIER_ORDER,
  detectInitialRenderTier,
  type RenderTier,
} from "../../packages/seascape/src/render-governor.ts";
import { COASTAL_STEPS } from "../../packages/mockups/src/coastal-story.ts";
import { coastalPhoneRevisionKey } from "../../packages/mockups/src/webgl/coastal-phone.ts";

const tierIndex = (t: RenderTier): number => RENDER_TIER_ORDER.indexOf(t);

describe("Adaptive render governor property-based invariants", () => {
  it("never assigns a higher tier when resources decrease or constraints turn on", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: 1, max: 32 }),
        fc.integer({ min: 1, max: 64 }),
        fc.boolean(),
        fc.integer({ min: 320, max: 3840 }),
        (reducedMotion, saveData, isSoftwareRenderer, cores, memGb, isCoarsePointer, vpW) => {
          const base = detectInitialRenderTier({
            reducedMotion,
            saveData,
            isSoftwareRenderer,
            hardwareConcurrency: cores,
            deviceMemoryGb: memGb,
            isCoarsePointer,
            viewportWidth: vpW,
          });
          if (reducedMotion) assert.equal(base, "static");
          if (isSoftwareRenderer || saveData) assert.ok(tierIndex(base) >= tierIndex("low"));

          const tighter = detectInitialRenderTier({
            reducedMotion: reducedMotion || false,
            saveData: true,
            isSoftwareRenderer,
            hardwareConcurrency: Math.min(cores, 2),
            deviceMemoryGb: Math.min(memGb, 2),
            isCoarsePointer: true,
            viewportWidth: Math.min(vpW, 390),
          });
          assert.ok(
            tierIndex(tighter) >= tierIndex(base),
            `more constrained device must never receive a higher tier (${tighter} vs ${base})`,
          );
        },
      ),
      { numRuns: 250 },
    );
  });

  it("never panics, never exceeds initialTier, and always converges to static under sustained stalls", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<RenderTier>("high", "balanced", "low", "static"),
        fc.constantFrom<"backdrop" | "stage3d">("backdrop", "stage3d"),
        fc.boolean(),
        fc.array(
          fc.tuple(
            fc.oneof(
              fc.double({ min: -50, max: 2000, noNaN: false }),
              fc.constant(Number.NaN),
              fc.constant(Number.POSITIVE_INFINITY),
            ),
            fc.oneof(
              fc.double({ min: -50, max: 10000, noNaN: false }),
              fc.constant(Number.NaN),
            ),
          ),
          { minLength: 1, maxLength: 80 },
        ),
        (initialTier, surface, isSoftwareRenderer, samples) => {
          const gov = new AdaptiveFrameGovernor({
            initialTier,
            surface,
            isSoftwareRenderer,
          });
          for (const [workMs, deltaMs] of samples) {
            const step = gov.recordFrame(workMs, deltaMs);
            assert.ok(
              tierIndex(step.tier) >= tierIndex(initialTier),
              `tier ${step.tier} must never exceed initialTier ${initialTier}`,
            );
            assert.equal(step.shouldPause, step.tier === "static");
          }

          // After enough severe stalls, any governor pauses at "static".
          for (let i = 0; i < 20; i += 1) {
            gov.recordFrame(400, 600);
          }
          assert.equal(gov.tier, "static");
          assert.equal(gov.recordFrame(1, 16).shouldPause, true);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("keeps coastalPhoneRevisionKey invariant across static dispatch and verify-vapor holds", () => {
    const dispatch = COASTAL_STEPS[0]!;
    const baseline = coastalPhoneRevisionKey(dispatch, 0, 0);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 6999, noNaN: true }), (t) => {
        assert.equal(coastalPhoneRevisionKey(dispatch, 0, t), baseline);
      }),
      { numRuns: 100 },
    );

    const verify = COASTAL_STEPS.find((s) => s.id === "verify")!;
    const verifyBase = coastalPhoneRevisionKey(verify, 0, 14300);
    fc.assert(
      fc.property(fc.double({ min: 14220, max: 16200, noNaN: true }), (t) => {
        assert.equal(coastalPhoneRevisionKey(verify, 0, t), verifyBase);
      }),
      { numRuns: 100 },
    );
  });
});
