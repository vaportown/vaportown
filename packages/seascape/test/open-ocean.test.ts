// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  CLOUD_FORMATION_PROFILES,
  buildLiveChillSeaParams,
  computeLocalSeasideTimePresets,
  evaluateSolarState,
  writeWeatherMap,
  type CloudFormationId,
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

  it("tiles every cloud weather map seamlessly across horizontal and vertical wrap borders", () => {
    const size = 128;
    const buf = new Uint8Array(size * size * 4);
    for (const formation of Object.keys(CLOUD_FORMATION_PROFILES) as CloudFormationId[]) {
      writeWeatherMap(formation, buf, size);
      for (let c = 0; c < 4; c += 1) {
        let maxInteriorDiff = 0;
        let maxWrapXDiff = 0;
        let maxWrapYDiff = 0;
        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            const idx = (y * size + x) * 4 + c;
            const cur = buf[idx]!;
            if (x + 1 < size) {
              maxInteriorDiff = Math.max(maxInteriorDiff, Math.abs(cur - buf[idx + 4]!));
            } else {
              const wrapX = buf[(y * size + 0) * 4 + c]!;
              maxWrapXDiff = Math.max(maxWrapXDiff, Math.abs(cur - wrapX));
            }
            if (y + 1 < size) {
              maxInteriorDiff = Math.max(maxInteriorDiff, Math.abs(cur - buf[idx + size * 4]!));
            } else {
              const wrapY = buf[(0 * size + x) * 4 + c]!;
              maxWrapYDiff = Math.max(maxWrapYDiff, Math.abs(cur - wrapY));
            }
          }
        }
        const limit = Math.max(maxInteriorDiff * 1.5, 12);
        assert.ok(
          maxWrapXDiff <= limit,
          `${formation} ch${c}: X wrap seam ${maxWrapXDiff} exceeds interior bound ${limit}`,
        );
        assert.ok(
          maxWrapYDiff <= limit,
          `${formation} ch${c}: Y wrap seam ${maxWrapYDiff} exceeds interior bound ${limit}`,
        );
      }
    }
  });

  it("evaluates the Milky Way on continuous 3D galactic coordinates without an atan ±pi seam", () => {
    const webgpuSrc = readFileSync(
      fileURLToPath(new URL("../src/webgpu-metal-ocean.ts", import.meta.url)),
      "utf8",
    );
    const webglSrc = readFileSync(
      fileURLToPath(new URL("../src/open-ocean-shaders.ts", import.meta.url)),
      "utf8",
    );
    assert.ok(!webgpuSrc.includes("let galL = atan2("), "WebGPU Milky Way must not use atan2 branch cut");
    assert.ok(!webglSrc.includes("float galL = atan("), "WebGL2 Milky Way must not use atan branch cut");
    assert.ok(webgpuSrc.includes("let gx = dot(eq, galCenter);"));
    assert.ok(webglSrc.includes("float gx = dot(eq, galCenter);"));
  });
});
