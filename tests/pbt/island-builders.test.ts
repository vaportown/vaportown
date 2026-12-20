// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { boxFloats } from "../../apps/web/src/island/animals.ts";
import { builders, builderBoxes } from "../../apps/web/src/island/builders.ts";
import { robotLimit, urbanInts } from "../../apps/web/src/island/model.ts";

test("every construction phase fits all crews and stays fixed when paused", () => {
  const urban = new Int32Array(urbanInts), eye = [120, 145, 200] as const;
  urban[1] = robotLimit;
  for (const state of [0, 8, -1]) for (let phase = 0; phase < 6; phase++) {
    for (let i = 0; i < robotLimit; i++) {
      urban.set([100 + i * 16, 158, 210, state < 0 ? -phase - 1 : phase + state], 20 + 4 * i);
    }
    const draw = (tick: number) => {
      const data = new Float32Array(builderBoxes * boxFloats).fill(NaN);
      const n = builders(urban, tick, data, eye);
      assert.ok(n >= robotLimit && n <= builderBoxes);
      const parts = data.subarray(0, n * boxFloats);
      assert.ok(parts.every(Number.isFinite));
      return parts;
    };
    const frozen = draw(1500);
    assert.deepEqual(draw(1500), frozen);
    assert.notDeepEqual(draw(1500.5), frozen);
  }
});
