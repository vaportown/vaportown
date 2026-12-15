// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { clock, review, trial } from "../support/storage-qualification.ts";
import { compareStorage } from "../../scripts/qualify-sync-storage.mjs";

it("computes nearest-rank tails for matched replays independent of arrival order", () => {
  fc.assert(fc.property(fc.array(fc.integer({ min:1, max:500_000 }), { minLength:100, maxLength:300 }), times => {
    const evidence = trial();
    for (const [i,run] of [evidence.regions[0]!.d1, evidence.regions[0]!.native].entries()) {
      run.requests += times.length - run.elapsedUs.edit.length;
      run.elapsedUs.edit = i ? times.toReversed() : times;
    }
    const {expected, bytes} = review(evidence);
    const result = compareStorage(expected, bytes, clock);
    assert.equal(result.comparable, true);
    for (const run of Object.values(result.measurements[0]) as {timings:{edit:Record<string,number>}}[]) {
      const edit = run.timings.edit;
      for (const p of [50,95,99]) {
        const threshold = edit["p"+p]!;
        assert.ok(times.filter(t => t <= threshold).length * 100 >= p * times.length);
        assert.ok(times.filter(t => t < threshold).length * 100 < p * times.length);
      }
    }
  }));
});

it("never passes after an input section loses a required field, even with a matching digest", () => {
  fc.assert(fc.property(fc.nat(), fc.nat(), (part, field) => {
    const evidence = trial();
    const r = evidence.regions[0]!;
    const sections = [evidence, evidence.drill, r, r.peak, r.d1, r.native, r.native.elapsedUs];
    const section = sections[part % sections.length]!;
    const keys = Object.keys(section);
    Reflect.deleteProperty(section, keys[field % keys.length]!);
    const {expected, bytes} = review(evidence);
    const result = compareStorage(expected, bytes, clock);
    assert.equal(result.comparable, false);
    assert.equal(result.migrationAuthorized, false);
  }));
});
