// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Ground } from "../../apps/web/src/island/ground.ts";
import { layout, roofBytes, type Kernel, type View } from "../../apps/web/src/island/model.ts";
import { Fleet, type Terrain } from "../../apps/web/src/island/rides.ts";

test("the shipped island has a usable road, launch and water course", () => {
  const program = new WebAssembly.Module(readFileSync(new URL("../../apps/web/src/island/island.wasm", import.meta.url)));
  const side = 512, seed = Number(process.env.DST_SEED ?? 7);
  const w = new WebAssembly.Instance(program).exports as unknown as Kernel;
  w.start(seed, 9);
  w.look();
  const field = new Ground(side);
  const travel = new Int32Array(w.memory.buffer, w.survey(0,0), 16).slice();
  // Receive the same stream as the page, fragmented into small batches.
  for (let batch = 0; ; batch++) {
    assert.ok(batch < 300);
    const blocks = w.pack(45, 600, 256, 256), tiles = new Int32Array(w.memory.buffer, w.hit(), 8)[7]!;
    const size = { side, blocks, tiles, parts: 0, beasts: 0, roof: roofBytes(side) };
    const l = layout(size), buffer = new ArrayBuffer(l.size);
    new Uint8Array(buffer).set(new Uint8Array(w.memory.buffer, w.packed(), l.sky));
    field.take({ ...size, buffer } as View);
    if (blocks < 45 && !w.pending()) break;
  }
  for (const kind of ["truck", "skiff", "glider"] as const) {
    const f = new Fleet(field, travel);
    assert.ok(f.mount(kind));
    const [x,y,z] = f.position(kind);
    for (let frame = 0; frame < 120; frame++) {
      f.update(1/60, { steer: 0, throttle: 1, brake: false }, 9, 3);
      assert.ok(!f.blocked, `seed ${seed} ${kind} frame ${frame}`);
    }
    const [u,v,r] = f.position(kind);
    assert.ok(Math.hypot(u-x, r-z) > (kind === "skiff" ? 12 : 24));
    if (kind === "glider") assert.ok(v > y + 10);
    assert.ok(f.recover());
    assert.deepEqual(f.position(kind), [x,y,z]);
  }
});

test("new walls stop a moving pickup, obstruct a camera, and leave a blocked exit seated", () => {
  let sealed = false, flooded = false;
  const ground: Terrain = {
    side: 512,
    surface: (x,z) => ({ ground: 64, water: z > 300 || (flooded && x > 118) ? 9 : 0, road: 1, sand: 0, flowX: 0, flowZ: 0 }),
    voxel: (x,y) => sealed || (x === 150 && y === 65) || (x === 89 && y < 110) ? 16 : 0,
  };
  const f = new Fleet(ground, Int32Array.of(100, 200, 0, 100, 400, 0));
  f.mount("truck");
  assert.ok(f.camera()!.far < 12);
  const advance = () => {
    for (let i = 0; i < 150; i++) f.update(1/30, { throttle: 1, steer: 0, brake: false });
    assert.ok(f.blocked);
  };
  advance();
  assert.ok(f.position("truck")[0] < 146 && f.position("truck")[0] > 145);
  const old = f.position("truck");
  sealed = true;
  assert.equal(f.exit(), null);
  assert.equal(f.mounted, "truck");
  assert.equal(f.recover(), false);
  assert.deepEqual(f.position("truck"), old);
  sealed = false;
  flooded = true;
  assert.ok(f.recover());
  advance();
  assert.ok(f.position("truck")[0] < 115);
});
