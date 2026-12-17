// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  ANGLE_OFFSET, CLOUD_OFFSET, PEARL_OFFSET, POLAR_OFFSET, SKY_HEADER, SUN_OFFSET, TWILIGHT_FLOATS, TWILIGHT_PERIOD,
  TWILIGHT_PRESETS, TWILIGHT_SECONDS, TWILIGHT_WEATHER, TwilightGlBuffer, TwilightSampler, dropletPhase,
  TWILIGHT_SLIDER_MAX, advanceTwilight, twilightConditions, twilightLabel, twilightSlider, twilightTime, twilightWeather, wrapTwilight,
} from "../../packages/seascape/src/twilight.ts";
import {
  CLOUD_ROWS, DEG, SKY_ROWS, SKY_SIZE, SKY_STRIDE, SPECTRAL_COUNT, SUN_RADIUS,
  SkySolver, apparentElevation, cloudLight, pearlPhases, prepareTwilight, sunlight,
} from "../../packages/seascape/src/twilight-atmosphere.ts";
import {
  PEARL_SAMPLES, PHASE_COUNT, particlePhases, polarParticles, sphereScattering,
} from "../../packages/seascape/src/twilight-particles.ts";
import {
  ANGLE_COUNT, sourceAngle, visibleSun,
} from "../../packages/seascape/src/twilight-refraction.ts";

function close(actual: number, expected: number, tolerance: number) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} outside ${expected} ± ${tolerance}`);
}

describe("Twilight optics", () => {
  it("allows the scene to cancel the particle precomputation between batches", async () => {
    let batches = 0;
    assert.equal(await prepareTwilight(async () => ++batches < 2), false);
    assert.equal(batches, 2);
    assert.equal(await prepareTwilight(async () => true), true);
  });

  it("recovers Rayleigh scattering for small spheres and conserves scattered energy", () => {
    const x = 0.01, index = 1.5;
    const small = sphereScattering(x, index, Float64Array.of(-1, 0, 1));
    const rayleigh = 8 / 3 * x ** 4 * ((index ** 2 - 1) / (index ** 2 + 2)) ** 2;
    close(small.efficiency / rayleigh, 1, 1e-5);
    close(small.phase[0]!, 1.5, .0001);
    close(small.phase[1]!, .75, .0001);
    close(small.phase[2]!, 1.5, .0001);

    const mu = Float64Array.from({ length: 4096 }, (_, i) => (2 * i + 1) / 4096 - 1);
    const sphere = sphereScattering(2, index, mu);
    close(sphere.efficiency, 1.7984181632263, 1e-10);
    close(sphere.phase.reduce((sum, v) => sum + v, 0) / mu.length, 1, 1e-6);
    const { salt, fine } = particlePhases(550);
    assert.ok(salt[0]! > 10 * fine[0]!, "sea salt should have a much narrower forward peak");
    assert.ok(salt.every(p => p >= 0 && Number.isFinite(p)));
    const [g, gD, alpha, weight] = dropletPhase(15);
    // In equations 5 and 7 the subtraction belongs inside the exponent.
    close(gD, 0.5794755317, 1e-10);
    close(weight, 0.4928198386, 1e-10);
    assert.ok(0 < gD && gD < g && g < 1 && alpha > 0 && weight > 0 && weight < 1);
  });

  it("reddens slant paths and lights high ice after the low clouds enter Earth's shadow", () => {
    const air = twilightConditions(TWILIGHT_PRESETS.sunset);
    const overhead = sunlight({ ...air, elevation: 90 }, 0);
    const low = sunlight({ ...air, elevation: 4 }, 0);
    assert.ok(overhead.every(c => c > .65 && c < 1));
    assert.ok(low[0] / low[2] > 6 * overhead[0] / overhead[2]);
    const shadow = { ...air, elevation: -2.4 };
    for (const h of [0, 1.1]) assert.deepEqual(sunlight(shadow, h), [0, 0, 0]);
    // The upper limb still grazes the 4.1 km cap. Only red survives.
    const cap = sunlight(shadow, 4.1);
    assert.ok(cap[0] > 0 && cap[0] < 1e-5 && cap[1] === 0 && cap[2] === 0);
    const ice = sunlight(shadow, 10.5);
    assert.ok(ice[0] > ice[1] && ice[1] > ice[2] && ice[0] > .05);
    const light = new Float32Array(4 * CLOUD_ROWS);
    cloudLight(shadow, 10.5, 1, light, 0);
    assert.ok(light[3]! < light.at(-1)!, "longer marine paths hide contrast");
    assert.ok(light[4 * 2]! > light[0]!, "the grazing beam must survive both legs of the path");
  });

  it("resolves the sea horizon, dispersion, and a double image over warm water", () => {
    const toSource = (a: number, nm: number, warm = 0) => sourceAngle(a * DEG, nm, warm) / DEG;
    const horizon = toSource(0, 550);
    assert.ok(horizon > -.68 && horizon < -.55);
    assert.ok(toSource(0, 450) < toSource(0, 650));
    assert.ok(toSource(0, 550, 2.6) > toSource(.12, 550, 2.6));
    assert.ok(toSource(.12, 550, 2.6) < toSource(.2, 550, 2.6));
    close(visibleSun(horizon * DEG, SUN_RADIUS, 0), .5, .002);
    assert.equal(visibleSun(-DEG, SUN_RADIUS, 0), 0);
    assert.equal(visibleSun(0, SUN_RADIUS, 0), 1);
    for (const e of [-.5, 0, 1, 3, 4.5]) close(toSource(apparentElevation(e), 550), e, .002);
  });

  it("separates winter diffraction from summer night-shining ice", () => {
    const phases = pearlPhases();
    assert.ok(phases.every(v => v >= 0 && Number.isFinite(v)));
    // Scattering at about 14°, 16°, 24° favours blue, green, red in turn.
    const dominant = (i: number) => {
      const rgb = phases.slice(i * 4, i * 4 + 3);
      return rgb.indexOf(Math.max(...rgb));
    };
    assert.deepEqual([dominant(7), dominant(8), dominant(12)], [2, 1, 0]);
    assert.ok(polarParticles(450).silver.efficiency > 2 * polarParticles(650).silver.efficiency);

    const t = TWILIGHT_SECONDS * TWILIGHT_WEATHER.findIndex(a => a.name === "Polar") + TWILIGHT_SECONDS / 2;
    const air = twilightConditions(t);
    assert.ok(air.elevation < -10);
    for (const h of [1.1, 10.5, 22]) assert.deepEqual(sunlight(air, h), [0, 0, 0]);
    const out = new Float32Array(CLOUD_ROWS * 4);
    cloudLight(air, 82, 1, out, 0, "silver");
    const j = 4 * 4;
    assert.ok(out[j + 2]! > out[j + 1]! && out[j + 1]! > out[j]!);
    assert.ok(out[j]! > 0 && out[j + 2]! > 10 * out.at(-2)!);
    const sampler = new TwilightSampler();
    const mode = (t: number) => sampler.sample(t).uniforms[4 * POLAR_OFFSET + 3]!;
    assert.equal(mode(t), -1);
    assert.equal(mode(t - TWILIGHT_SECONDS / 2), 0);
    const pearl = TWILIGHT_SECONDS * TWILIGHT_WEATHER.findIndex(a => a.name === "Pearl");
    assert.equal(mode(pearl + 94), 1);
    assert.equal(mode(pearl + TWILIGHT_SECONDS - .01), 0);
  });

  it("gets a blue zenith from ozone and a stronger red afterglow from elevated haze before grading", () => {
    const solver = new SkySolver();
    const sky = (seconds: number, overrides = {}) => {
      const table = new Float32Array(SKY_SIZE);
      solver.solve({ ...twilightConditions(seconds), ...overrides }, table);
      assert.ok(table.every(c => Number.isFinite(c) && c >= 0));
      return table;
    };
    const noOzone = sky(150, { ozoneDU: 0 }), blue = sky(150);
    const zenith = (SKY_ROWS - 1) * 4 * SKY_STRIDE;
    const ratio = (s: Float32Array) => s[zenith + 2]! / s[zenith]!;
    assert.ok(ratio(blue) > 2 * ratio(noOzone));
    assert.ok(blue[0]! > blue[2]! && blue[zenith + 2]! > blue[zenith]!);
    const horizon = 3 * 4 * SKY_STRIDE;
    assert.ok(sky(112.5)[horizon]! > 1.5 * sky(112.5, { sulfateDepth: 0 })[horizon]!);
  });
});

describe("Continuous seaside sky", () => {
  it("bounds any seek and joins all weather states in position and velocity", () => {
    fc.assert(fc.property(fc.double(), seconds => {
      const t = wrapTwilight(seconds);
      assert.ok(t >= 0 && t < TWILIGHT_PERIOD);
      assert.ok(twilightTime(t) >= 0 && twilightTime(t) < TWILIGHT_SECONDS);
      assert.ok(twilightWeather(t) < TWILIGHT_WEATHER.length);
      const air = twilightConditions(t);
      assert.ok(Object.values(air).every(Number.isFinite));
      assert.ok(air.elevation >= -10.721 && air.elevation <= 4.501);
      if (air.polar >= 0) assert.ok(air.elevation >= -5.901);
      assert.ok(air.aerosolDepth > 0 && air.sulfateDepth > 0 && air.ozoneDU > 0);
      assert.ok([air.cumulus, air.altocumulus, air.cirrus, air.plates].every(v => v >= 0 && v <= 1));
    }), { numRuns: 1000 });
    assert.equal(wrapTwilight(-1), TWILIGHT_PERIOD - 1);
    for (const t of [Infinity, -Infinity, NaN, -Number.MIN_VALUE]) assert.equal(wrapTwilight(t), 0);
    const eps = .0001;
    for (let i = 0; i <= TWILIGHT_WEATHER.length; ++i) {
      const t = i * TWILIGHT_SECONDS;
      const left = Object.values(twilightConditions(t - eps));
      const right = Object.values(twilightConditions(t + eps));
      Object.values(twilightConditions(t)).forEach((v, j) => {
        close(v, left[j]!, .001);
        close(v, right[j]!, .001);
        close((v - left[j]!) / eps, (right[j]! - v) / eps, .001);
      });
    }
  });

  it("moves the slider and weather together on every frame of a 25 fps loop", () => {
    const framesPerSky = TWILIGHT_SECONDS * 25;
    let t = 0;
    for (let f = 0; f < TWILIGHT_PERIOD * 25; ++f) {
      assert.equal(twilightWeather(t), Math.floor(f / framesPerSky));
      assert.equal(twilightTime(t) === 0, f % framesPerSky === 0);
      assert.equal(twilightSlider(t), Math.min(TWILIGHT_SLIDER_MAX, Math.round((f % framesPerSky) * .4) / 10));
      t = advanceTwilight(t, 40);
    }
    assert.equal(t, 0);
    close(advanceTwilight(TWILIGHT_PERIOD - .01, 16.662), .006662, 1e-10);
  });

  it("keeps shared shader storage aligned and finite through sunset, sunrise and the period seam", () => {
    assert.equal(POLAR_OFFSET, CLOUD_OFFSET + 2 * CLOUD_ROWS);
    assert.equal(PEARL_OFFSET, POLAR_OFFSET + CLOUD_ROWS);
    assert.equal(SKY_HEADER, PEARL_OFFSET + PEARL_SAMPLES);
    assert.equal(SKY_SIZE, PHASE_COUNT * 3 * 4);
    assert.equal(SUN_OFFSET * 4, SKY_HEADER * 4 + SKY_SIZE);
    assert.equal(ANGLE_OFFSET, SUN_OFFSET + SPECTRAL_COUNT);
    assert.equal(TWILIGHT_FLOATS, ANGLE_OFFSET * 4 + 2 * ANGLE_COUNT + 2);
    assert.equal(TWILIGHT_FLOATS % 4, 0);
    const sampler = new TwilightSampler();
    for (let t = 0; t < TWILIGHT_PERIOD; t += 5) {
      const frame = sampler.sample(t);
      close(Math.hypot(...frame.sunDir), 1, 1e-12);
      assert.ok(frame.uniforms.every(Number.isFinite));
      assert.ok(frame.uniforms.subarray(SKY_HEADER * 4, SUN_OFFSET * 4).every(c => c >= 0));
      if (frame.elevation < -1) assert.deepEqual(frame.sunshine, [0, 0, 0]);
    }
    const zero = sampler.sample(0).uniforms.slice();
    assert.deepEqual(sampler.sample(TWILIGHT_PERIOD).uniforms, zero);
    const approaching = sampler.sample(-.00001).uniforms;
    approaching.forEach((value, i) => close(value, zero[i]!, .0001 * Math.max(1, Math.abs(zero[i]!))));
  });

  it("preserves every spectral sample and the signed limb weights on the WebGL texture path", () => {
    const packet = new TwilightGlBuffer();
    assert.equal(packet.header.length, SKY_HEADER * 4);
    assert.equal(packet.table.length, TwilightGlBuffer.width * 4);
    const sampler = new TwilightSampler();
    for (const t of [74.9, 116, 222.3, 1290, 1650]) {
      const frame = sampler.sample(t);
      packet.update(frame);
      assert.deepEqual(packet.header, frame.uniforms.subarray(0, SKY_HEADER * 4));
      assert.deepEqual(packet.table, frame.uniforms.subarray(SKY_HEADER * 4));
      packet.update(undefined);
      assert.ok(packet.header.every(value => value === 0), "day and night must bypass the spectral table");
    }
  });

  it("takes five minutes per sky and eases into fresh air during the last minute", () => {
    assert.equal(TWILIGHT_SECONDS, 300);
    assert.equal(TWILIGHT_PERIOD, 1800);
    assert.equal(twilightLabel(TWILIGHT_PRESETS.sunset), "Sunset Ember");
    assert.equal(twilightLabel(150), "Blue Hour");
    assert.equal(twilightLabel(TWILIGHT_PRESETS.dawn), "Sunrise");
    // Only Clear has the warm surface layer. Follow its arrival along
    // the coast, then its retreat as the volcanic haze takes over.
    const warm = (t: number) => twilightConditions(t).warmWater;
    assert.equal(warm(240), 0);
    assert.equal(warm(270), .5);
    assert.equal(warm(300), 1);
    assert.equal(warm(540), 1);
    assert.equal(warm(570), .5);
    assert.equal(warm(600), 0);
    for (let t = 0; t < TWILIGHT_PERIOD; t++) {
      const a = twilightConditions(t);
      const b = twilightConditions(t + 1);
      assert.ok(Math.abs(a.warmWater - b.warmWater) <= .025);
      assert.ok(Math.abs(a.elevation - b.elevation) < (a.polar < 0 ? .25 : .14));
    }
  });

  it("changes the air over eight seconds without moving the wind or jumping on a second click", () => {
    const sky = new TwilightSampler();
    const steady = new TwilightSampler();
    const start = 150;
    const ice = 3 * TWILIGHT_SECONDS + start;
    const clear = TWILIGHT_SECONDS + start;
    const initial = sky.sample(start).uniforms.slice();
    sky.changeWeather(start, ice);
    assert.deepEqual(sky.sample(ice).uniforms, initial);
    const halfway = sky.sample(ice + 4).uniforms.slice();
    close(halfway[27]!, (.08 + .96) / 2, 1e-6); // aligned ice plates
    sky.changeWeather(ice + 4, clear + 4);
    assert.deepEqual(sky.sample(clear + 4).uniforms, halfway);
    const end = sky.sample(clear + 12).uniforms.slice();
    assert.deepEqual(end.subarray(28, 30), steady.sample(start + 12).uniforms.subarray(28, 30));
    const target = steady.sample(clear + 12).uniforms;
    assert.deepEqual(end.subarray(0, 28), target.subarray(0, 28));
    assert.deepEqual(end.subarray(30), target.subarray(30));

    // A selection can outlast the last sunrise. The first sample of the
    // next crossing should still be partway through the change.
    const nearEnd = TWILIGHT_PERIOD - 4;
    sky.changeWeather(296, nearEnd);
    const joining = sky.sample(0).uniforms;
    close(joining[27]!, (twilightConditions(296).plates + twilightConditions(0).plates) / 2, 1e-6);
    sky.resetWeather();
    assert.deepEqual(sky.sample(0).uniforms, steady.sample(0).uniforms);
  });

  it("keeps wind and a partial change continuous when the paused slider moves", () => {
    const sky = new TwilightSampler();
    const coastal = new TwilightSampler();
    const ice = 3 * TWILIGHT_SECONDS + 150;
    sky.changeWeather(150, ice);
    const before = sky.sample(ice + 11.1).uniforms.slice(28, 30);
    sky.seek(ice + 11.1, ice + 11.2);
    const after = sky.sample(ice + 11.2).uniforms.slice(28, 30);
    assert.deepEqual(after, coastal.sample(161.2).uniforms.slice(28, 30));
    after.forEach((v, i) => close(v, before[i]!, .003));

    sky.resetWeather();
    const polar = 5 * TWILIGHT_SECONDS + 150;
    sky.changeWeather(150, polar);
    const held = sky.sample(polar + 1.1).elevation;
    sky.seek(polar + 1.1, polar + 1.2);
    close(sky.sample(polar + 1.2).elevation, held, .01);
    sky.seek(polar + 1.2, polar - 5);
    sky.seek(polar - 5, polar + 1.1);
    close(sky.sample(polar + 1.1).elevation, held, 1e-10);
    assert.ok(sky.sample(polar + 7).elevation < -10, "Play should continue the interrupted change.");
  });

  it("replays reverse scrubs exactly and resolves both horizon crossings between solves", () => {
    const sampler = new TwilightSampler();
    for (const time of [74.1, 101.25, 222.2, 284.6, 1799.91]) {
      const frame = sampler.sample(time);
      const copy = frame.uniforms.slice();
      sampler.sample(time + 50);
      sampler.sample(time - 5);
      const still = sampler.sample(time);
      assert.deepEqual(still.sunDir, frame.sunDir);
      assert.deepEqual(still.uniforms, copy);
    }
    // The projected limb and glitter stay in phase even between sky solves.
    for (const t of [74.905, 75.05, 75.17, 75.325, 221.012, 223.345]) {
      const air = twilightConditions(t);
      const frame = sampler.sample(t);
      close(frame.uniforms[7]!, visibleSun(air.elevation * DEG, SUN_RADIUS, air.warmWater), 1e-7);
    }
    const evening = sampler.sample(TWILIGHT_PRESETS.sunset);
    const morning = sampler.sample(TWILIGHT_PRESETS.dawn);
    close(morning.elevation, evening.elevation, 1e-8);
    assert.notDeepEqual(morning.sunshine, evening.sunshine);
  });
});
