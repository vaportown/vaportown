// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { Ground, structureTop } from "../../apps/web/src/island/ground.ts";
import { tileBytes, type View } from "../../apps/web/src/island/model.ts";

test("a roof edit, demolition and interrupted tile refresh agree with the visible terrain", () => {
  const field = new Ground(1024);
  const top = () => structureTop(field, 608, 704, 66, 82, 2);
  const patch = (material: number, ridge: boolean) => {
    const buffer = new ArrayBuffer(tileBytes);
    new Uint32Array(buffer).set([(608 >> 3) + 128 * ((704 >> 3) + 128 * (72 >> 3)), material ? 1 : 0]);
    const cells = new Uint8Array(buffer, 8);
    cells[0] = material;
    if (ridge) cells[2 + 8 * 5] = 20;
    field.take({ blocks: 0, tiles: 1, buffer, parts: 0, beasts: 0, roof: 0, civic: {} } as View);
  };
  assert.equal(top(), 66);
  patch(28, true);
  assert.equal(top(), 78);
  patch(28, false);
  assert.equal(top(), 73);
  patch(0, false);
  assert.equal(top(), 66);
  patch(24, false);
  assert.equal(top(), 73);
  field.clearTiles();
  assert.equal(top(), 66);
});
