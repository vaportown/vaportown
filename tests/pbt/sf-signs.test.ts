// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { Ground } from "../../apps/web/src/island/ground.ts";
import { districtOffset, tileBytes, urbanInts, type View } from "../../apps/web/src/island/model.ts";
import { officeSites, standing } from "../../apps/web/src/island/offices.ts";

test("a rooftop sign tracks the tallest ridge, disappears on demolition, and ignores replacement player blocks", () => {
  const field = new Ground(1024), urban = new Int32Array(urbanInts);
  for (let i = 0; i < 9; i++) urban.set([528,464], districtOffset + i * 2);
  // Tile containing 1455 Third St on the smaller map. No column updates
  // are required for a roof edit, the bed defaults to sea level here.
  const site = () => officeSites(field, urban)[9]!;
  const patch = (material: number, ridge: boolean) => {
    const buffer = new ArrayBuffer(tileBytes);
    new Uint32Array(buffer).set([(608 >> 3) + 128 * ((704 >> 3) + 128 * (72 >> 3)), material ? 1 : 0]);
    const cells = new Uint8Array(buffer, 8);
    cells[0] = material;
    if (ridge) cells[2 + 8 * 5] = 20;
    field.take({ blocks: 0, tiles: 1, buffer, parts: 0, beasts: 0, roof: 0, civic: {} } as View);
  };
  assert.equal(standing(site()), false);
  patch(28, true);
  assert.equal(site().support, 73);
  assert.equal(site().top, 78);
  patch(28, false);
  assert.equal(site().top, 73);
  patch(0, false);
  assert.equal(standing(site()), false);
  for (const m of [24, 25, 26]) {
    patch(m, false);
    assert.equal(standing(site()), false);
  }
});
