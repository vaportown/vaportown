// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { boxes, boxFloats, mostBoxes } from "../../apps/web/src/island/animals.ts";
import { beastInts } from "../../apps/web/src/island/model.ts";

function wader(pad: number, generation: number, food: number) {
  const out = new Float32Array(20 * boxFloats);
  const record = Int32Array.of(12, 256, 36, 0, 0, 0, 1, 4, food | pad << 16 | generation << 24, 1200, 1, 0);
  assert.equal(record.length, beastInts);
  const count = boxes(record, 0, out, [0, 1, 0]);
  assert.ok(count > 0 && count < 20);
  return out.slice(0, count * boxFloats);
}

test("a perched bird's footprint follows the inherited pad, independent of generation and food bits", () => {
  fc.assert(fc.property(fc.nat(254), fc.nat(255), fc.nat(2000), (pad, generation, food) => {
    const same = wader(pad, generation, food);
    assert.deepEqual(same, wader(pad, 0, 0));
    // Both pads touch the ground at the same height, with room for a wider stance.
    const feet = (parts: Float32Array) => {
      const pairs: number[] = [];
      for (let i = 0; i < parts.length; i += boxFloats) {
        if (parts[i + 1]! < 1.1) pairs.push(parts[i + 4]! * parts[i + 6]!);
      }
      assert.equal(pairs.length, 2);
      return pairs[0]! + pairs[1]!;
    };
    assert.ok(feet(wader(pad + 1, generation, food)) > feet(same));
  }));
});

test("the maximum population fits even at the nearest level of detail", () => {
  const out = new Float32Array(mostBoxes * boxFloats);
  let expected = 0;
  for (const [kind, population] of [[0, 371], [1, 954], [2, 3432]] as const) {
    let largest = 0;
    for (let pose = 0; pose <= 4; pose++) {
      const beast = Int32Array.of(0, 0, 0, 10, 0, 0, kind, pose, 2 << 16, 3000, 1, 0);
      largest = Math.max(largest, boxes(beast, 0, out, [0, 0, 0]));
    }
    expected += population * largest;
  }
  assert.ok(mostBoxes >= expected);
});
