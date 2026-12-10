// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  DEFAULT_WATER_LAB_PARAMS,
  SEAWATER_IOR,
  ShallowWaveGrid,
  beerLambertTransmittance,
  capillaryCrossoverCm,
  coxMunkSlopeVariance,
  dielectricFresnel,
  dispersionOmega,
  evaluateSpectrumDensity,
  evaluateWaterTelemetry,
  evaluateWaveFieldPoint,
  groupVelocity,
  phaseSpeed,
  roughSeaFresnel,
  synthesizeWaveBank,
  type WaterSkyboxId,
  type WaveSpectrumId,
} from "../../packages/mockups/src/webgl/water-physics.ts";
import {
  SVG_WATER_TECHNIQUE_CATALOG,
  synthesizeWaterSvg,
} from "../../packages/mockups/src/webgl/water-svg-synth.ts";
import {
  DEFAULT_RIPPLE_STUDIO_PARAMS,
  RIPPLE_STUDIO_PRESETS,
  buildCascadeSpecs,
  evaluateOceanSpectrum1D,
  evaluateStudioTelemetry,
  generateCascadeInitData,
  horvathDirectionalSpread,
  stockhamRadix4MixedIfft1D,
  type OceanSpectrumModel,
} from "../../packages/mockups/src/webgl/ocean-spectrum.ts";
import {
  CLOUD_FORMATION_PROFILES,
  DEFAULT_LEONIDA_PARAMS,
  LEONIDA_PRESETS,
  evaluateLeonidaTelemetry,
  evaluateSolarState,
  generateBathymetryTextureData,
  type BathymetryMapId,
} from "../../packages/mockups/src/webgl/leonida-ocean.ts";
import {
  EARTH_LOCATIONS,
  GALACTIC_CENTER_EQ,
  GALACTIC_NORTH_EQ,
  evaluateEarthSkyEphemeris,
  getAllSkyStarCatalog,
} from "../../packages/mockups/src/webgl/celestial-sky.ts";

describe("Water physical oceanography & 2D SVG distillation invariants (PBT)", () => {
  it("satisfies finite-depth gravity-capillary dispersion and positive group/phase velocities", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.02, max: 600, noNaN: true }),
        fc.double({ min: 0.2, max: 200, noNaN: true }),
        fc.double({ min: 0.2, max: 2.5, noNaN: true }),
        (k, depth, tension) => {
          const omega = dispersionOmega(k, depth, tension);
          const cp = phaseSpeed(k, depth, tension);
          const cg = groupVelocity(k, depth, tension);
          assert.ok(Number.isFinite(omega) && omega > 0);
          assert.ok(Number.isFinite(cp) && cp > 0);
          assert.ok(Number.isFinite(cg) && cg > 0);
          // Deep-water gravity limit: cg <= cp for pure gravity waves; capillary regime allows cg > cp
          if (k < 20 && depth > 50) {
            assert.ok(cg <= cp * 1.05, `gravity cg=${cg} should not exceed cp=${cp}`);
          }
        },
      ),
      { numRuns: 150 },
    );

    const lambdaM = capillaryCrossoverCm(1);
    assert.ok(lambdaM > 1.6 && lambdaM < 1.85, `Expected ~1.71 cm crossover, got ${lambdaM}`);
  });

  it("enforces physical Fresnel bounds, monotonicity, Brewster polarization zero, and Beer-Lambert decay", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.01, max: 1, noNaN: true }),
        fc.double({ min: 0.0, max: 0.5, noNaN: true }),
        (cosTheta, sigma) => {
          const exact = dielectricFresnel(cosTheta, SEAWATER_IOR);
          assert.ok(exact.reflectance >= 0.019 && exact.reflectance <= 1.0001);
          assert.ok(exact.rs >= exact.rp - 1e-9);
          const rough = roughSeaFresnel(cosTheta, sigma);
          assert.ok(rough >= 0.019 && rough <= 1.0001);
        },
      ),
      { numRuns: 150 },
    );

    // At Brewster's angle (cos(arctan(n)) = 1/sqrt(1 + n^2)), p-polarized reflectance vanishes.
    const cosBrewster = 1 / Math.sqrt(1 + SEAWATER_IOR * SEAWATER_IOR);
    const atBrewster = dielectricFresnel(cosBrewster, SEAWATER_IOR);
    assert.ok(atBrewster.rp < 1e-6, `Expected rp ~= 0 at Brewster angle, got ${atBrewster.rp}`);

    // Beer-Lambert absorbs red faster than green faster than blue.
    fc.assert(
      fc.property(
        fc.double({ min: 0.5, max: 40, noNaN: true }),
        fc.double({ min: 0.2, max: 2.5, noNaN: true }),
        (depth, turbidity) => {
          const [tr, tg, tb] = beerLambertTransmittance(depth, turbidity);
          assert.ok(tr > 0 && tr < tg && tg < tb && tb <= 1);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("synthesizes bounded, deterministic wave banks and unit-length Gerstner normals across all spectra", () => {
    const spectra: WaveSpectrumId[] = [
      "jonswap",
      "pierson-moskowitz",
      "tma-shallow",
      "phillips-capillary",
    ];
    fc.assert(
      fc.property(
        fc.constantFrom(...spectra),
        fc.double({ min: 0.5, max: 22, noNaN: true }),
        fc.double({ min: 0.1, max: 1.6, noNaN: true }),
        fc.double({ min: 1, max: 80, noNaN: true }),
        fc.double({ min: -50, max: 50, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (spectrum, windSpeedMps, turbulence, depthMeters, x, timeSec) => {
          const params = {
            ...DEFAULT_WATER_LAB_PARAMS,
            spectrum,
            windSpeedMps,
            turbulence,
            depthMeters,
          };
          const bank = synthesizeWaveBank(params);
          assert.equal(bank.length, params.waveCount);
          for (const w of bank) {
            assert.ok(Number.isFinite(w.amplitude) && w.amplitude >= 0);
            assert.ok(Number.isFinite(w.omega) && w.omega > 0);
            assert.ok(w.steepness >= 0 && w.steepness <= 0.3);
          }

          const pt = evaluateWaveFieldPoint(x, -x * 0.5, timeSec, bank);
          const nLen = Math.hypot(pt.nx, pt.ny, pt.nz);
          assert.ok(Math.abs(nLen - 1) < 1e-5, `Normal length ${nLen} not unit`);
          assert.ok(pt.ny > 0, `Wave normal must point upward, got ny=${pt.ny}`);

          const cm = coxMunkSlopeVariance(windSpeedMps, turbulence);
          assert.ok(cm.sigmaU2 > 0 && cm.sigmaC2 > 0 && cm.sigma2 > cm.sigmaU2);

          const specDensity = evaluateSpectrumDensity(1.4, params);
          assert.ok(Number.isFinite(specDensity) && specDensity >= 0);

          const tel = evaluateWaterTelemetry(params, bank);
          assert.ok(tel.significantWaveHeightM >= 0 && Number.isFinite(tel.significantWaveHeightM));
          assert.ok(tel.beaufort >= 0 && tel.beaufort <= 10);
        },
      ),
      { numRuns: 80 },
    );
  });

  it("keeps the 2D shallow-water wave PDE finite and energy-bounded under impulses", () => {
    const grid = new ShallowWaveGrid(48);
    grid.addImpulse(0.5, 0.5, 3, 1.0);
    for (let step = 0; step < 60; step++) {
      grid.step(0.42, 0.986);
    }
    const h = grid.heights();
    let maxAbs = 0;
    for (let i = 0; i < h.length; i++) {
      assert.ok(Number.isFinite(h[i]!), `Non-finite PDE height at index ${i}`);
      maxAbs = Math.max(maxAbs, Math.abs(h[i]!));
    }
    assert.ok(maxAbs > 0.001 && maxAbs <= 2.5, `Unexpected PDE wave amplitude ${maxAbs}`);

    const rgba = new Uint8Array(48 * 48 * 4);
    grid.writeNormalHeightRgba(rgba);
    assert.equal(rgba[3], 255);
  });

  it("synthesizes valid, compact standalone SVG markup across all 5 2D techniques and 6 skyboxes", () => {
    const skyboxes: WaterSkyboxId[] = [
      "vapor-diurnal",
      "overcast-nordic",
      "alpine-zenith",
      "studio-chrome",
      "biolum-squall",
      "monochrome-ink",
    ];
    for (const skybox of skyboxes) {
      const params = { ...DEFAULT_WATER_LAB_PARAMS, skybox };
      const bank = synthesizeWaveBank(params);
      for (const spec of SVG_WATER_TECHNIQUE_CATALOG) {
        const res = synthesizeWaterSvg(params, spec.id, 2.4, {
          uid: `t-${skybox}-${spec.id}`,
          bank,
          smil: true,
        });
        assert.ok(res.svgMarkup.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
        assert.ok(res.svgMarkup.endsWith("</svg>"));
        assert.ok(!res.svgMarkup.includes("NaN"), `NaN in SVG output for ${skybox}/${spec.id}`);
        assert.ok(
          res.metrics.byteSize < 24_000,
          `SVG output ${spec.id} too large: ${res.metrics.byteSize} bytes`,
        );
        assert.ok(res.metrics.elementCount >= 4);
      }
    }
  });

  it("verifies Horvath directional spread normalization, 3-cascade non-overlapping partitions, Hermitian H0 pairing, and Stockham IFFT exactness", () => {
    // 1. Horvath directional spreading integrates to 1 over [-pi, pi]
    fc.assert(
      fc.property(
        fc.double({ min: 0.2, max: 6.0, noNaN: true }),
        fc.double({ min: 0.3, max: 3.0, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (omega, omegaPeak, swell) => {
          const samples = 180;
          const dTheta = (Math.PI * 2) / samples;
          let integral = 0;
          for (let i = 0; i < samples; i++) {
            const theta = -Math.PI + (i + 0.5) * dTheta;
            const val = horvathDirectionalSpread(theta, 0.3, omega, omegaPeak, swell);
            assert.ok(Number.isFinite(val) && val >= 0);
            integral += val * dTheta;
          }
          assert.ok(
            Math.abs(integral - 1) < 0.04,
            `Directional spread integral ${integral} drifted from 1`,
          );
        },
      ),
      { numRuns: 40 },
    );

    // 2. All 4 ocean spectra and 12 studio presets are finite and well-conditioned
    const models: OceanSpectrumModel[] = [
      "horvath-tma",
      "jonswap",
      "elfouhaily-unified",
      "pierson-moskowitz",
    ];
    for (const spectrum of models) {
      const p = { ...DEFAULT_RIPPLE_STUDIO_PARAMS, spectrum, fftSize: 64 as const };
      const cascades = buildCascadeSpecs(p.fftSize, p.domainScale);
      assert.equal(cascades.length, 3);
      assert.ok(cascades[0].kMax <= cascades[1].kMin + 1e-9);
      assert.ok(cascades[1].kMax <= cascades[2].kMin + 1e-9);

      const { S, omegaPeak } = evaluateOceanSpectrum1D(1.5, 0.25, p);
      assert.ok(Number.isFinite(S) && S >= 0 && omegaPeak > 0);

      const init = generateCascadeInitData(p, cascades[1]);
      assert.equal(init.h0Data.length, 64 * 64 * 4);
      assert.ok(Number.isFinite(init.varianceM0) && init.varianceM0 >= 0);
      // Verify Hermitian pair matches h0(k) and conj(h0(-k))
      const x = 13;
      const y = 21;
      const nx = (64 - x) % 64;
      const ny = (64 - y) % 64;
      const idx = (y * 64 + x) * 4;
      const nIdx = (ny * 64 + nx) * 4;
      assert.ok(Math.abs(init.h0Data[idx + 2]! - init.h0Data[nIdx]!) < 1e-6);
      assert.ok(Math.abs(init.h0Data[idx + 3]! + init.h0Data[nIdx + 1]!) < 1e-6);
    }

    for (const preset of RIPPLE_STUDIO_PRESETS) {
      const merged = { ...DEFAULT_RIPPLE_STUDIO_PARAMS, ...preset.patch };
      const tel = evaluateStudioTelemetry(merged);
      assert.ok(Number.isFinite(tel.significantWaveHeightM) && tel.significantWaveHeightM >= 0);
      assert.ok(tel.spectralModes === 3 * merged.fftSize * merged.fftSize);
    }

    // 3. Verify Stockham radix-2 IFFT indexing matches exact naive IDFT to 1e-5
    const N = 16;
    const stages = Math.round(Math.log2(N));
    let curRe = Array.from({ length: N }, (_, i) => Math.sin(i * 1.7 + 0.3));
    let curIm = Array.from({ length: N }, (_, i) => Math.cos(i * 0.9 - 0.5));
    const initRe = [...curRe];
    const initIm = [...curIm];

    for (let s = 0; s < stages; s++) {
      const halfSpan = 1 << s;
      const span = halfSpan * 2;
      const nextRe = new Array<number>(N);
      const nextIm = new Array<number>(N);
      for (let x = 0; x < N; x++) {
        const group = Math.floor(x / span);
        const pos = x - group * span;
        const j = pos < halfSpan ? pos : pos - halfSpan;
        const i0 = group * halfSpan + j;
        const i1 = i0 + N / 2;
        const ang = (2 * Math.PI * j) / span;
        const wr = Math.cos(ang);
        const wi = Math.sin(ang);
        const tr = wr * curRe[i1]! - wi * curIm[i1]!;
        const ti = wr * curIm[i1]! + wi * curRe[i1]!;
        const sign = pos < halfSpan ? 1 : -1;
        nextRe[x] = curRe[i0]! + sign * tr;
        nextIm[x] = curIm[i0]! + sign * ti;
      }
      curRe = nextRe;
      curIm = nextIm;
    }

    for (let x = 0; x < N; x++) {
      let refRe = 0;
      let refIm = 0;
      for (let k = 0; k < N; k++) {
        const ang = (2 * Math.PI * k * x) / N;
        refRe += initRe[k]! * Math.cos(ang) - initIm[k]! * Math.sin(ang);
        refIm += initRe[k]! * Math.sin(ang) + initIm[k]! * Math.cos(ang);
      }
      assert.ok(Math.abs(curRe[x]! - refRe) < 1e-5, `Stockham Re mismatch at ${x}`);
      assert.ok(Math.abs(curIm[x]! - refIm) < 1e-5, `Stockham Im mismatch at ${x}`);
    }

    // 4. Verify Mixed Radix-4 / Radix-2 Stockham IFFT exactness for N = 16, 64, 128, 256
    for (const M of [16, 64, 128, 256]) {
      const inRe = Float64Array.from({ length: M }, (_, i) => Math.sin(i * 1.13 + 0.4) * 0.7);
      const inIm = Float64Array.from({ length: M }, (_, i) => Math.cos(i * 0.77 - 0.2) * 0.5);
      const res = stockhamRadix4MixedIfft1D(inRe, inIm);
      // Sample 16 indices evenly across [0, M) and compare against exact naive IDFT
      for (let s = 0; s < 16; s++) {
        const x = Math.floor((s * M) / 16);
        let refRe = 0;
        let refIm = 0;
        for (let k = 0; k < M; k++) {
          const ang = (2 * Math.PI * k * x) / M;
          refRe += inRe[k]! * Math.cos(ang) - inIm[k]! * Math.sin(ang);
          refIm += inRe[k]! * Math.sin(ang) + inIm[k]! * Math.cos(ang);
        }
        assert.ok(
          Math.abs(res.re[x]! - refRe) < 1e-5,
          `Radix-4 Stockham Re mismatch for N=${M} at x=${x}: got ${res.re[x]} vs ${refRe}`,
        );
        assert.ok(
          Math.abs(res.im[x]! - refIm) < 1e-5,
          `Radix-4 Stockham Im mismatch for N=${M} at x=${x}: got ${res.im[x]} vs ${refIm}`,
        );
      }
    }
  });

  it("enforces Leonida 24h solar ephemeris, spatially-varying bathymetry texture, cloud profiles, and preset invariants", () => {
    // 1. Solar & lunar vectors are unit length and nightFactor is 0 at noon and 1 at midnight
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 24, noNaN: true }),
        fc.double({ min: 10, max: 45, noNaN: true }),
        fc.integer({ min: -180, max: 180 }),
        (hour, lat, azOff) => {
          const s = evaluateSolarState({
            ...DEFAULT_LEONIDA_PARAMS,
            timeOfDayHours: hour,
            latitudeDeg: lat,
            sunAzimuthOffsetDeg: azOff,
          });
          const sunLen = Math.hypot(s.sunDir[0], s.sunDir[1], s.sunDir[2]);
          const moonLen = Math.hypot(s.moonDir[0], s.moonDir[1], s.moonDir[2]);
          assert.ok(Math.abs(sunLen - 1) < 1e-6);
          assert.ok(Math.abs(moonLen - 1) < 1e-6);
          assert.ok(s.nightFactor >= 0 && s.nightFactor <= 1);
          assert.ok(s.autoExposureGain > 0 && Number.isFinite(s.autoExposureGain));
        },
      ),
      { numRuns: 50 },
    );

    const noon = evaluateSolarState({ ...DEFAULT_LEONIDA_PARAMS, timeOfDayHours: 12.2 });
    const midnight = evaluateSolarState({ ...DEFAULT_LEONIDA_PARAMS, timeOfDayHours: 23.5 });
    assert.equal(noon.nightFactor, 0);
    assert.ok(noon.sunElevationDeg > 45);
    assert.equal(midnight.nightFactor, 1);
    assert.ok(midnight.sunElevationDeg < -12);

    // 2. Spatially-varying 2D bathymetry texture has real depth relief (never constant!) across all 5 maps
    const maps: BathymetryMapId[] = [
      "leonida-sandbars",
      "bahamian-lagoon",
      "coral-atoll-dropoff",
      "bioluminescent-cove",
      "open-shelf-slope",
    ];
    for (const bathymetryMap of maps) {
      const bath = generateBathymetryTextureData(
        { ...DEFAULT_LEONIDA_PARAMS, bathymetryMap },
        64,
      );
      assert.equal(bath.data.length, 64 * 64 * 4);
      assert.ok(bath.minDepthM >= 0.25 && bath.maxDepthM <= 55.1);
      assert.ok(
        bath.maxDepthM - bath.minDepthM > 3.0,
        `Bathymetry map ${bathymetryMap} must vary spatially in depth`,
      );
      for (let i = 0; i < bath.data.length; i += 4) {
        assert.ok(Number.isFinite(bath.data[i]!) && bath.data[i]! > 0);
        assert.ok(bath.data[i + 1]! >= 0 && bath.data[i + 1]! <= 1);
        assert.ok(bath.data[i + 2]! >= 0 && bath.data[i + 2]! <= 1);
        assert.ok(bath.data[i + 3]! >= 0 && bath.data[i + 3]! <= 1);
      }
    }

    // 3. All 7 real 3D cloud formation profiles and 8 Leonida presets are well-conditioned
    for (const prof of Object.values(CLOUD_FORMATION_PROFILES)) {
      assert.ok(prof.baseKm > 0.4 && prof.topKm > prof.baseKm);
    }
    for (const preset of LEONIDA_PRESETS) {
      const merged = { ...DEFAULT_LEONIDA_PARAMS, ...preset.patch };
      const tel = evaluateLeonidaTelemetry(merged);
      assert.ok(Number.isFinite(tel.significantWaveHeightM) && tel.significantWaveHeightM >= 0);
      assert.ok(tel.attenuationDepthRgbM[0] < tel.attenuationDepthRgbM[1]);
      assert.ok(tel.attenuationDepthRgbM[2] > tel.attenuationDepthRgbM[0]);
    }

    // 4. Default cloud formation is Towering Cumulonimbus and default Moon is Waxing Crescent
    assert.equal(DEFAULT_LEONIDA_PARAMS.cloudFormation, "towering-cumulonimbus");
    assert.ok(DEFAULT_LEONIDA_PARAMS.moonPhase > 0.05 && DEFAULT_LEONIDA_PARAMS.moonPhase < 0.25);
  });

  it("verifies all-Earth J2000 star catalog isotropy, orthonormal sky rotation, orbiting moon, and scotopic bioluminescence contrast", () => {
    const stars = getAllSkyStarCatalog();
    assert.ok(stars.length >= 2500, `Expected >= 2500 stars, got ${stars.length}`);

    let northHigh = 0;
    let southHigh = 0;
    for (const s of stars) {
      const len = Math.hypot(s.x, s.y, s.z);
      assert.ok(Math.abs(len - 1) < 1e-5, `Star vector not unit length: ${len}`);
      assert.ok(s.r >= 0 && s.r <= 1.01 && s.g >= 0 && s.g <= 1.01 && s.b >= 0 && s.b <= 1.01);
      if (s.z > 0.5) northHigh++;
      if (s.z < -0.5) southHigh++;
    }
    assert.ok(northHigh > 200 && southHigh > 200, `Both hemispheres must be populated: N=${northHigh}, S=${southHigh}`);

    // Galactic pole & galactic center are unit-length and nearly orthogonal (dot ~ 0)
    const gpLen = Math.hypot(...GALACTIC_NORTH_EQ);
    const gcLen = Math.hypot(...GALACTIC_CENTER_EQ);
    const gDot =
      GALACTIC_NORTH_EQ[0] * GALACTIC_CENTER_EQ[0] +
      GALACTIC_NORTH_EQ[1] * GALACTIC_CENTER_EQ[1] +
      GALACTIC_NORTH_EQ[2] * GALACTIC_CENTER_EQ[2];
    assert.ok(Math.abs(gpLen - 1) < 1e-5 && Math.abs(gcLen - 1) < 1e-5);
    assert.ok(Math.abs(gDot) < 0.02, `Galactic north and center should be orthogonal, dot=${gDot}`);

    // Orthonormality of eqToLocalMat3 (det == +1) across any point on Earth & time of year
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 24, noNaN: true }),
        fc.double({ min: -85, max: 85, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        fc.integer({ min: 1, max: 365 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (timeOfDayHours, latitudeDeg, longitudeDeg, dayOfYear, moonPhase) => {
          const ep = evaluateEarthSkyEphemeris({
            timeOfDayHours,
            latitudeDeg,
            longitudeDeg,
            dayOfYear,
            sunAzimuthOffsetDeg: 18,
            moonPhase,
          });
          const m = ep.eqToLocalMat3;
          // Columns (c0, c1, c2) must be unit vectors and mutually orthogonal with det = +1
          const det =
            m[0] * (m[4] * m[8] - m[5] * m[7]) -
            m[3] * (m[1] * m[8] - m[2] * m[7]) +
            m[6] * (m[1] * m[5] - m[2] * m[4]);
          assert.ok(Math.abs(det - 1) < 1e-5, `Expected right-handed det=+1, got ${det}`);
          assert.ok(ep.moonIllumination >= 0 && ep.moonIllumination <= 1);
          assert.ok(ep.biolumMoonContrast > 0.4 && ep.biolumMoonContrast <= 1.35);
        },
      ),
      { numRuns: 80 },
    );

    // Scrubbing time physically orbits the moon across elevations
    const moonElevs = [0, 4, 8, 12, 16, 20].map(
      (h) =>
        evaluateEarthSkyEphemeris({
          timeOfDayHours: h,
          latitudeDeg: 25.8,
          longitudeDeg: -80.2,
          dayOfYear: 182,
          sunAzimuthOffsetDeg: 18,
          moonPhase: 0.32,
        }).moonElevationDeg,
    );
    const moonRange = Math.max(...moonElevs) - Math.min(...moonElevs);
    assert.ok(moonRange > 50, `Expected Moon to orbit across sky, got elevation range ${moonRange}`);

    // Lower moon illumination (Crescent vs Full Moon when both are above horizon) boosts biolumMoonContrast
    const crescent = evaluateEarthSkyEphemeris({
      timeOfDayHours: 23.0,
      latitudeDeg: 18.1,
      longitudeDeg: -65.4,
      dayOfYear: 205,
      sunAzimuthOffsetDeg: 18,
      moonPhase: 0.14,
    });
    const fullMoon = evaluateEarthSkyEphemeris({
      timeOfDayHours: 23.0,
      latitudeDeg: 18.1,
      longitudeDeg: -65.4,
      dayOfYear: 205,
      sunAzimuthOffsetDeg: 18,
      moonPhase: 0.5,
    });
    assert.ok(
      crescent.biolumMoonContrast > fullMoon.biolumMoonContrast + 0.3,
      `Expected Crescent (${crescent.biolumMoonContrast}) > Full (${fullMoon.biolumMoonContrast}) biolum contrast`,
    );
    assert.ok(EARTH_LOCATIONS.some((l) => l.hemisphere === "N") && EARTH_LOCATIONS.some((l) => l.hemisphere === "S"));
  });
});
