// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  MOOD_PRESETS,
  SEA_STATE_PRESETS,
  evaluateMoodSeascape,
  moodFromClockHour,
  type CloudPresetId,
  type MoodId,
  type SeaStatePreset,
} from "../../packages/mockups/src/webgl/seascape-sim.ts";

const MOOD_IDS: readonly MoodId[] = MOOD_PRESETS.map((m) => m.id);
const SEA_PRESET_IDS: readonly SeaStatePreset[] = SEA_STATE_PRESETS.map((p) => p.id);
const CLOUD_IDS: readonly CloudPresetId[] = ["cumulus", "stratocumulus"];

describe("seascape-sim curated moods & physical invariants (PBT)", () => {
  it("preserves unit vectors, bounded radiometric weights, and finite outputs for all inputs", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...MOOD_IDS),
        fc.double({ min: 0, max: 100_000, noNaN: true, noDefaultInfinity: true }),
        fc.constantFrom(...SEA_PRESET_IDS),
        fc.constantFrom(...CLOUD_IDS),
        fc.integer({ min: 0, max: 1_000_000 }),
        (moodId, elapsed, seaPreset, cloudPreset, seed) => {
          const s = evaluateMoodSeascape(moodId, elapsed, seaPreset, cloudPreset, seed);

          assert.equal(s.moodId, moodId);
          assert.equal(s.cloudPreset, cloudPreset);
          assert.equal(s.cloudSeed, seed >>> 0);
          assert.match(s.formattedClock, /^\d{2}:\d{2}$/);
          assert.match(s.backdropCssHex, /^#[0-9a-f]{6}$/);

          for (const vec of [s.sunDir, s.moonDir, s.moonSunDir, s.keyLightDir]) {
            const len = Math.hypot(vec[0], vec[1], vec[2]);
            assert.ok(Math.abs(len - 1) < 1e-3, `expected unit vector, got ${len}`);
          }

          const windLen = Math.hypot(s.windDirXZ[0], s.windDirXZ[1]);
          assert.ok(Math.abs(windLen - 1) < 1e-3);

          // Primary celestial body is always above horizon in the left sky window
          assert.ok(s.keyLightDir[1] >= 0.04);
          assert.ok(s.keyLightDir[0] < -0.2 && s.keyLightDir[2] < -0.8);

          for (const unitVal of [
            s.daylightFactor,
            s.goldenHourFactor,
            s.twilightFactor,
            s.nightFactor,
            s.darkSkyClarity,
            s.bioluminescence,
            s.keyboardBacklight,
            s.beaconIntensity,
            s.birdActivity,
            s.moonIllumination,
            s.gustStrength,
            s.whitecapCoverage,
          ]) {
            assert.ok(
              Number.isFinite(unitVal) && unitVal >= 0 && unitVal <= 1,
              `out-of-range [0,1] value: ${unitVal}`,
            );
          }

          // Tide offset must never submerge the cove boat dock (DOCK_Y = -24.8 vs OCEAN_Y = -28.0)
          assert.ok(-28.0 + s.tideOffsetUnits < -25.8);
          assert.ok(s.waterTurbulence >= 0.15 && s.waterTurbulence <= 1.45);
        },
      ),
      { numRuns: 250 },
    );
  });

  it("maps any finite clock hour into one of the 5 MECE moods deterministically", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -720, max: 720, noNaN: true, noDefaultInfinity: true }),
        (hour) => {
          const mood = moodFromClockHour(hour);
          assert.ok(MOOD_IDS.includes(mood));
          assert.equal(moodFromClockHour(hour + 24), mood);
        },
      ),
      { numRuns: 200 },
    );
  });
});
