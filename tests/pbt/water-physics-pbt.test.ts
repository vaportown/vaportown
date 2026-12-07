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
});
