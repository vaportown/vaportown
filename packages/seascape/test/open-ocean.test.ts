// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildLiveChillSeaParams,
  computeLocalSeasideTimePresets,
  evaluateSolarState,
} from "../src/index.js";

describe("@vaportown/seascape decoupled open-ocean model", () => {
  it("computes astronomical Dawn, Noon, Golden, Blue Hour, and Night presets", () => {
    const base = buildLiveChillSeaParams({
      nowMs: Date.UTC(2026, 11, 9, 12, 0),
      weatherPayload: null,
    }).params;
    const presets = computeLocalSeasideTimePresets(base);
    assert.deepEqual(
      presets.map((p) => p.id),
      ["dawn", "noon", "golden", "blue-hour", "night"],
    );
    const golden = evaluateSolarState({ ...base, timeOfDayHours: presets[2]!.hours });
    const blueHour = evaluateSolarState({ ...base, timeOfDayHours: presets[3]!.hours });
    assert.ok(golden.sunElevationDeg > 1.0 && golden.sunElevationDeg < 5.0);
    assert.ok(blueHour.sunElevationDeg < -2.5 && blueHour.sunElevationDeg > -6.5);
  });

  it("scales wave energy monotonically across sea-state presets", () => {
    const order = ["glassy", "calm", "breezy", "rough", "stormy"] as const;
    const summaries = order.map((sea) =>
      buildLiveChillSeaParams({
        nowMs: Date.UTC(2026, 11, 9, 16, 0),
        weatherPayload: null,
        overrideSeaState: sea,
      }),
    );
    for (let i = 1; i < summaries.length; i += 1) {
      assert.ok(summaries[i]!.params.windSpeedMps > summaries[i - 1]!.params.windSpeedMps);
      assert.ok(summaries[i]!.params.choppiness > summaries[i - 1]!.params.choppiness);
      assert.ok(summaries[i]!.params.foamIntensity > summaries[i - 1]!.params.foamIntensity);
    }
  });
});
