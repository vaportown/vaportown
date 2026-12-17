// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { extractAssetUrl, isChunkLoadErrorMessage } from "../../apps/web/src/lib/analytics.ts";
import {
  buildLiveChillSeaParams,
  computeLocalSeasideTimePresets,
  computeRealMoonPhase,
} from "../../apps/web/src/components/lab/live-location-ocean.ts";
import { evaluateSolarState } from "@vaportown/mockups/leonida-ocean";
import {
  classifyNaniteBrickLod,
  computeVoxelScreenSpaceErrorPx,
  hasBrickBit,
  popcountBrick,
  setBrickBit,
  voxelIndexInBrick,
} from "../../apps/web/src/components/lab/webgpu-metal-device.ts";
import type { LocalWeatherPayload } from "@vaportown/mockups/local-weather";

describe("Bulletproof chunk-load diagnostics", () => {
  it("detects cross-browser dynamic import and chunk-load failures", () => {
    assert.equal(
      isChunkLoadErrorMessage(
        "Failed to fetch dynamically imported module: https://vapor.town/assets/src-F0-vJBK4.js",
      ),
      true,
    );
    assert.equal(isChunkLoadErrorMessage("Importing a module script failed."), true);
    assert.equal(
      isChunkLoadErrorMessage("error loading dynamically imported module: https://vapor.town/assets/chunk.js"),
      true,
    );
    assert.equal(isChunkLoadErrorMessage("ChunkLoadError: Loading chunk 42 failed"), true);
    assert.equal(isChunkLoadErrorMessage("Unable to preload CSS for /assets/app-123.css"), true);
    assert.equal(isChunkLoadErrorMessage("TypeError: Cannot read properties of undefined"), false);
  });

  it("extracts asset URLs from dynamic import errors", () => {
    assert.equal(
      extractAssetUrl(
        "Failed to fetch dynamically imported module: https://vapor.town/assets/src-F0-vJBK4.js",
      ),
      "https://vapor.town/assets/src-F0-vJBK4.js",
    );
    assert.equal(extractAssetUrl("Unexpected token '<' in /assets/StageWebGL-abc123.js"), "/assets/StageWebGL-abc123.js");
    assert.equal(extractAssetUrl("Regular runtime exception"), undefined);
  });
});

describe("Live location chill seaside ocean model", () => {
  it("computes real astronomical lunar phase in [0, 1)", () => {
    const newMoonRef = Date.UTC(2000, 0, 6, 18, 14, 0);
    const phaseAtNew = computeRealMoonPhase(newMoonRef);
    assert.ok(phaseAtNew >= 0 && phaseAtNew < 0.01, `expected near-0 new moon phase, got ${phaseAtNew}`);

    const fullMoonApprox = newMoonRef + 14.765 * 86_400_000;
    const phaseAtFull = computeRealMoonPhase(fullMoonApprox);
    assert.ok(Math.abs(phaseAtFull - 0.5) < 0.02, `expected near-0.5 full moon phase, got ${phaseAtFull}`);

    for (let day = 0; day < 400; day += 17) {
      const p = computeRealMoonPhase(Date.UTC(2026, 0, 1) + day * 86_400_000);
      assert.ok(p >= 0 && p < 1, `phase out of range: ${p}`);
    }
  });

  it("defaults to calm chill sea with towering cumulonimbus when weather is unavailable", () => {
    const nowMs = new Date(2026, 6, 15, 18, 30, 0).getTime();
    const res = buildLiveChillSeaParams({ nowMs, weatherPayload: null });
    assert.equal(res.weatherMatched, false);
    assert.equal(res.params.cloudFormation, "towering-cumulonimbus");
    assert.ok(res.params.windSpeedMps <= 4.5, "default seaside breeze must stay calm");
    assert.ok(res.params.swell <= 0.65, "default sea swell must stay chill");
    assert.ok(res.params.crestBreaking <= 0.3, "default sea crests must stay gentle");
    assert.equal(res.params.rainAmount, 0);
    assert.ok(Math.abs(res.params.timeOfDayHours - 18.5) < 0.02);
  });

  it("maps live local weather (clear, fog, rain, high wind) while keeping sea gently damped", () => {
    const baseHour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
    const makePayload = (
      sample: Partial<LocalWeatherPayload["hours"][number]>,
      precise = true,
    ): LocalWeatherPayload => ({
      v: 1,
      source: "test",
      attribution: "test",
      licenseUrl: "https://example.com",
      cell: { lat: 37.75, lon: -122.5 },
      precise,
      hours: Array.from({ length: 12 }, (_, idx) => ({
        t: baseHour + (idx - 2) * 3_600_000,
        cloud: sample.cloud ?? 0.2,
        fog: sample.fog ?? 0,
        rain: sample.rain ?? 0,
        snow: sample.snow ?? 0,
        wind: sample.wind ?? 3,
        windFrom: sample.windFrom ?? 250,
        thunder: sample.thunder ?? 0,
        temp: sample.temp ?? 19,
      })),
    });

    const clear = buildLiveChillSeaParams({ nowMs: baseHour + 600_000, weatherPayload: makePayload({ cloud: 0.1, wind: 2 }) });
    assert.equal(clear.weatherMatched, true);
    assert.equal(clear.precise, true);
    assert.equal(clear.params.latitudeDeg, 37.75);
    assert.equal(clear.params.longitudeDeg, -122.5);
    assert.equal(clear.params.cloudFormation, "cirrus-mares-tails");
    assert.equal(clear.temperatureC, 19);

    const rainy = buildLiveChillSeaParams({
      nowMs: baseHour + 600_000,
      weatherPayload: makePayload({ cloud: 0.95, rain: 7, wind: 22 }),
    });
    assert.equal(rainy.params.cloudFormation, "tropical-squall");
    assert.ok(rainy.params.rainAmount > 0.4, "rainy weather should activate rain");
    assert.ok(rainy.params.windSpeedMps <= 6.5, "even windy local weather stays damped to a chill coastal sea");

    const foggy = buildLiveChillSeaParams({
      nowMs: baseHour + 600_000,
      weatherPayload: makePayload({ cloud: 0.65, fog: 0.85, wind: 3 }),
    });
    assert.ok(foggy.params.fogDensity >= 0.45, "local fog should raise volumetric vapor fog density");
    assert.equal(foggy.isCustom, false);
    assert.ok(foggy.params.bioluminescence >= 1.6, "night bioluminescence must stay vivid by default");
  });

  it("supports custom time-of-day and weather overrides and cleanly reports isCustom", () => {
    const nowMs = new Date(2026, 6, 15, 13, 0, 0).getTime();
    const night = buildLiveChillSeaParams({
      nowMs,
      weatherPayload: null,
      overrideTimeHours: 23.15,
    });
    assert.equal(night.isCustom, true);
    assert.ok(Math.abs(night.params.timeOfDayHours - 23.15) < 0.001);

    const wrapped = buildLiveChillSeaParams({
      nowMs,
      weatherPayload: null,
      overrideTimeHours: -1.5,
    });
    assert.ok(Math.abs(wrapped.params.timeOfDayHours - 22.5) < 0.001);

    const presets = ["clear", "cumulus", "fog", "drizzle", "rain"] as const;
    for (const preset of presets) {
      const res = buildLiveChillSeaParams({
        nowMs,
        weatherPayload: null,
        overrideWeather: preset,
      });
      assert.equal(res.isCustom, true);
      assert.equal(res.temperatureC, null);
      if (preset === "rain") assert.ok(res.params.rainAmount >= 0.6);
      if (preset === "drizzle") assert.ok(res.params.rainAmount > 0.1 && res.params.rainAmount < 0.4);
      if (preset === "fog") assert.ok(res.params.fogDensity >= 0.45);
      if (preset === "clear") assert.equal(res.params.cloudFormation, "clear-halo");
      if (preset === "cumulus") assert.equal(res.params.cloudFormation, "towering-cumulonimbus");
    }
  });
});

describe("Nanite 4×4×4 64-bit voxel brick bitmasks & SSE LOD math", () => {
  it("packs all 64 micro-voxels uniquely across lo/hi 32-bit halves", () => {
    const seen = new Set<number>();
    let mask = { lo: 0, hi: 0 };
    for (let z = 0; z < 4; z += 1) {
      for (let y = 0; y < 4; y += 1) {
        for (let x = 0; x < 4; x += 1) {
          const idx = voxelIndexInBrick(x, y, z);
          assert.ok(idx >= 0 && idx < 64);
          assert.equal(seen.has(idx), false);
          seen.add(idx);
          assert.equal(hasBrickBit(mask, x, y, z), false);
          mask = setBrickBit(mask, x, y, z);
          assert.equal(hasBrickBit(mask, x, y, z), true);
        }
      }
    }
    assert.equal(seen.size, 64);
    assert.equal(popcountBrick(mask), 64);
    assert.equal(mask.lo, 0xffffffff);
    assert.equal(mask.hi, 0xffffffff);
  });

  it("monotonically decreases projected SSE with distance and classifies fine vs coarse bricks", () => {
    const nearPx = computeVoxelScreenSpaceErrorPx(1.0, 25, 800, 46);
    const farPx = computeVoxelScreenSpaceErrorPx(1.0, 180, 800, 46);
    assert.ok(nearPx > farPx && farPx > 0);
    assert.equal(classifyNaniteBrickLod(1.0, 25, 800, 46, 6.0), "fine");
    assert.equal(classifyNaniteBrickLod(1.0, 180, 800, 46, 6.0), "coarse");
  });
});

describe("WebGPU Metal seascape shader artifact guards", () => {
  it("uses continuous planetary-shell clouds with spatial/temporal denoise and zero binary voxel clipping", () => {
    const src = readFileSync(
      new URL("../../packages/seascape/src/webgpu-metal-ocean.ts", import.meta.url),
      "utf8",
    );
    assert.ok(src.includes("fn intersectPlanetShell("), "clouds must intersect curved planetary shell");
    assert.ok(src.includes("fn traceContinuousClouds("), "clouds must trace continuous density");
    assert.ok(src.includes("CLOUD_RESOLVE_WGSL"), "clouds must run spatial/temporal denoise pass");
    assert.equal(src.includes("if (!subHit)"), false, "hard binary sub-voxel cloud clipping causes square sky artifacts");
    assert.ok(src.includes("length(surf.waveSlope)"), "bioluminescence shear must exclude raindrop ripple gradients");
    assert.ok(src.includes("getAllSkyStarCatalog"), "WebGPU night sky must use the real J2000 star catalog");
    assert.ok(src.includes("GALACTIC_CENTER_EQ"), "WebGPU Milky Way must project the real J2000 Galactic plane");
    assert.ok(src.includes("GLASS_CAUSTIC_PHOTON_WGSL"), "WebGPU stage must support optical glass photon caustics");
    assert.ok(src.includes("fn evalGlassSoftShadow("), "Glass desk shadow must use soft feathered penumbra");
    assert.ok(src.includes("fn compositeOceanRain("), "Rain must composite in Pass 3 strictly behind the MacBook and desk");
    assert.ok(src.includes("fn sampleRainImpacts("), "Ocean surface must render multi-scale raindrop ripples and micro-splash crowns");
    assert.ok(src.includes("let blueHour = smoothstep("), "WebGPU sky must render authentic Chappuis-band Blue Hour twilight");
  });

  it("places refractive glass left of the laptop and keeps the seaside HUD bar minimal", () => {
    const stageSrc = readFileSync(
      new URL("../../apps/web/src/components/LaptopByTheSeaStage.tsx", import.meta.url),
      "utf8",
    );
    assert.ok(stageSrc.includes("SEASIDE_GLASS_POS"), "seaside stage must place the refractive water glass on the desk");
    assert.ok(stageSrc.includes("setGlassConfig"), "WebGPU path must configure the refractive water glass");
    assert.ok(stageSrc.includes("buildGlassWithCaustics"), "WebGL2 fallback must mount the refractive water glass");
    assert.equal(stageSrc.includes("Match my sky"), false, "top bar must not show a redundant 'Match my sky' button");
    assert.ok(stageSrc.includes("SEASIDE_MOODS"), "stage must expose the 5 MECE curated lighting moods");
    assert.ok(
      stageSrc.includes('const DEFAULT_SEASIDE_MOOD_ID: SeasideMoodId = "gold";'),
      "stage must default to Golden Hour",
    );
    assert.ok(stageSrc.includes("Marine Deck"), "stage must expose Cumulus and Marine Deck cloud formations");
  });

  it("computes true astronomical Dawn, Golden, and Blue Hour presets across all seasons and non-polar latitudes", () => {
    const base = buildLiveChillSeaParams({ nowMs: Date.UTC(2026, 11, 9, 12, 0), weatherPayload: null }).params;
    for (const lat of [-45, -18.5, 0, 18.5, 40.7, 51.5]) {
      for (const dayOfYear of [15, 80, 172, 265, 343]) {
        const sample = { ...base, latitudeDeg: lat, dayOfYear };
        const presets = computeLocalSeasideTimePresets(sample);
        const golden = presets.find((p) => p.id === "golden")!;
        const blueHour = presets.find((p) => p.id === "blue-hour")!;
        const dawn = presets.find((p) => p.id === "dawn")!;
        assert.equal(blueHour.label, "Blue Hour");
        assert.ok(blueHour.hours > golden.hours, `Blue Hour must follow Golden (lat=${lat}, doy=${dayOfYear})`);
        const goldenSolar = evaluateSolarState({ ...sample, timeOfDayHours: golden.hours });
        const blueSolar = evaluateSolarState({ ...sample, timeOfDayHours: blueHour.hours });
        const dawnSolar = evaluateSolarState({ ...sample, timeOfDayHours: dawn.hours });
        assert.ok(
          goldenSolar.sunElevationDeg > 1.0 && goldenSolar.sunElevationDeg < 5.0 && goldenSolar.nightFactor === 0,
          `Golden at lat=${lat}, doy=${dayOfYear} must be warm golden hour (got elev=${goldenSolar.sunElevationDeg.toFixed(2)}°, night=${goldenSolar.nightFactor})`,
        );
        assert.ok(
          blueSolar.sunElevationDeg < -2.5 && blueSolar.sunElevationDeg > -6.5 && blueSolar.phaseLabel === "Dusk Blue Hour",
          `Blue Hour at lat=${lat}, doy=${dayOfYear} must sit in Dusk Blue Hour (got elev=${blueSolar.sunElevationDeg.toFixed(2)}°, phase=${blueSolar.phaseLabel})`,
        );
        assert.ok(
          dawnSolar.sunElevationDeg > 1.0 && dawnSolar.sunElevationDeg < 5.5 && dawnSolar.nightFactor === 0,
          `Dawn at lat=${lat}, doy=${dayOfYear} must be golden sunrise (got elev=${dawnSolar.sunElevationDeg.toFixed(2)}°, night=${dawnSolar.nightFactor})`,
        );
      }
    }
  });

  it("scales ocean calmness and turbulence monotonically across sea state presets", () => {
    const nowMs = Date.UTC(2026, 11, 9, 16, 0);
    const ordered = ["glassy", "calm", "breezy", "rough", "stormy"] as const;
    const states = ordered.map((sea) =>
      buildLiveChillSeaParams({ nowMs, weatherPayload: null, overrideWeather: "clear", overrideSeaState: sea }),
    );
    for (const s of states) {
      assert.equal(s.isCustom, true);
      assert.equal(s.params.rainAmount, 0, "sea state preset must stay orthogonal to Clear weather");
    }
    for (let i = 1; i < states.length; i += 1) {
      const prev = states[i - 1]!.params;
      const cur = states[i]!.params;
      assert.ok(cur.windSpeedMps > prev.windSpeedMps, `windSpeedMps must increase (${ordered[i - 1]} -> ${ordered[i]})`);
      assert.ok(cur.swell > prev.swell, `swell must increase (${ordered[i - 1]} -> ${ordered[i]})`);
      assert.ok(cur.choppiness > prev.choppiness, `choppiness must increase (${ordered[i - 1]} -> ${ordered[i]})`);
      assert.ok(cur.turbulence > prev.turbulence, `turbulence must increase (${ordered[i - 1]} -> ${ordered[i]})`);
      assert.ok(cur.foamIntensity > prev.foamIntensity, `foamIntensity must increase (${ordered[i - 1]} -> ${ordered[i]})`);
    }
    assert.ok(states[0]!.params.windSpeedMps <= 1.5, "Glassy preset must be mirror-calm");
    assert.ok(
      states[4]!.params.windSpeedMps >= 20 && states[4]!.params.foamIntensity >= 1.2,
      "Stormy preset must produce dramatic turbulence and whitecaps",
    );
  });
});
