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
      const n = builders(urban, tick, data, eye, { voxel: () => 0 });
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

test("the recycling tool reaches the next floor after removing a roof", () => {
  const urban = new Int32Array(urbanInts), data = new Float32Array(builderBoxes * boxFloats);
  urban[1] = 1;
  urban.set([100, 100, 150, -2], 20);
  for (const top of [115, 105]) {
    const count = builders(urban, 1500, data, [100, 120, 150], { voxel: (_, y) => y <= top ? 28 : 0 });
    const nozzle = Array.from({ length: count }, (_, i) => i * boxFloats)
      .find(k => data[k + 8] === 1 && data[k + 11] === 24);
    assert.notEqual(nozzle, undefined);
    assert.ok(Math.abs(data[nozzle! + 1]! - .36 - (top + 1)) < 1e-4);
  }
});
