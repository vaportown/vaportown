// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CLOUD_PRESET,
  DEFAULT_CLOUD_SEED,
  DEFAULT_MOOD_ID,
  MOOD_PRESETS,
  SEA_STATE_PRESETS,
  evaluateMoodSeascape,
  formatCoastalClock,
  moodFromClockHour,
} from "../src/webgl/seascape-sim.ts";
import { CLOUD_PRESET_ORDER, buildCloudScaffold } from "../src/webgl/volumetric-clouds.ts";

describe("seascape-sim 5 MECE moods & volumetric cloud formations", () => {
  it("frames the sun or moon inside the left open-water window in every mood", () => {
    assert.equal(MOOD_PRESETS.length, 5);
    assert.deepEqual(
      MOOD_PRESETS.map((m) => m.id),
      ["dawn", "day", "gold", "sunset", "night"],
    );

    for (const preset of MOOD_PRESETS) {
      const s = evaluateMoodSeascape(preset.id, 12, "auto");
      assert.equal(s.moodId, preset.id);
      const body = preset.cloudRig.isNight ? s.moonDir : s.sunDir;
      const elev = preset.cloudRig.isNight ? s.moonElevationDeg : s.sunElevationDeg;
      // Visible above the horizon and framed in the open-water window left of the laptop
      assert.ok(elev >= 2.5 && elev <= 16, `${preset.id} elev=${elev}`);
      assert.ok(body[0] < -0.2 && body[2] < -0.8, `${preset.id} body=${body.join(",")}`);
      // Key light always points to the active celestial body
      assert.deepEqual(s.keyLightDir, body);
    }
  });

  it("defaults to Sunset with sculptural Cumulus clouds", () => {
    const s = evaluateMoodSeascape(DEFAULT_MOOD_ID, 0, "moderate", DEFAULT_CLOUD_PRESET, DEFAULT_CLOUD_SEED);
    assert.equal(s.moodId, "sunset");
    assert.equal(s.phaseId, "sunset");
    assert.equal(s.cloudPreset, "cumulus");
    assert.equal(s.cloudSeed, 18);
    assert.ok(s.goldenHourFactor > 0.5);
    assert.ok(s.cloudRig.direct[0] > s.cloudRig.direct[2], "warm sunset direct beam");
    assert.ok(s.cloudRig.sky[2] > s.cloudRig.sky[0], "cool twilight shadow fill");
  });

  it("activates night bioluminescence, lighthouse beacon, stars, and keyboard backlight at Night", () => {
    const night = evaluateMoodSeascape("night", 20, "moderate");
    assert.equal(night.cloudRig.isNight, true);
    assert.equal(night.nightFactor, 1);
    assert.equal(night.keyboardBacklight, 1);
    assert.equal(night.beaconIntensity, 1);
    assert.ok(night.bioluminescence > 0.8);
    assert.ok(night.darkSkyClarity > 0.7);
    assert.ok(night.moonElevationDeg > 8);
  });

  it("builds deterministic, non-empty 3D cloud scaffolds for both coastal formations", () => {
    assert.deepEqual(CLOUD_PRESET_ORDER, ["cumulus", "stratocumulus"]);
    for (const preset of CLOUD_PRESET_ORDER) {
      const a = buildCloudScaffold(preset, 18, [32, 24, 32]);
      const b = buildCloudScaffold(preset, 18, [32, 24, 32]);
      const c = buildCloudScaffold(preset, 99, [32, 24, 32]);
      assert.deepEqual(a.offset, b.offset);
      assert.deepEqual(a.data, b.data);
      assert.notDeepEqual(a.data, c.data);
      let occupied = 0;
      for (let i = 0; i < a.data.length; i++) {
        if (a.data[i]! > 128) occupied++;
      }
      assert.ok(occupied > 200, `${preset} scaffold should contain cloud volume`);
    }
  });

  it("maps legacy clock hours cleanly to the 5 MECE moods", () => {
    assert.equal(moodFromClockHour(6.0), "dawn");
    assert.equal(moodFromClockHour(13.0), "day");
    assert.equal(moodFromClockHour(18.5), "gold");
    assert.equal(moodFromClockHour(19.95), "sunset");
    assert.equal(moodFromClockHour(2.3), "night");
    assert.equal(formatCoastalClock(6.5), "06:30");
    assert.equal(SEA_STATE_PRESETS.length, 4);
  });
});
