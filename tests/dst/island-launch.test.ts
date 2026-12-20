// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Ground } from "../../apps/web/src/island/ground.ts";
import { blockBytes, Stat, tileBytes, type Kernel, type View } from "../../apps/web/src/island/model.ts";
import { Fleet } from "../../apps/web/src/island/rides.ts";

test("Shanghai's waterfront leaves room for a glider in the starting crosswind, a truck, and a skiff", () => {
  const file = new URL("../../apps/web/src/island/cities.wasm", import.meta.url);
  const w = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file))).exports as unknown as Kernel;
  w.start(1, 10, 1);
  w.look();
  const travel = new Int32Array(w.memory.buffer, w.survey(0, 0), 16).slice();
  const stat = new Int32Array(w.memory.buffer, w.stat(), 32).slice();
  const ground = new Ground(1024);
  for (let batch = 0; ; batch++) {
    assert.ok(batch < 100, "incomplete city terrain");
    const blocks = w.pack(256, 4096, travel[0]!, travel[1]!);
    const tiles = new Int32Array(w.memory.buffer, w.hit(), 8)[7]!;
    const start = w.packed();
    const buffer = w.memory.buffer.slice(start, start + blocks * blockBytes + tiles * tileBytes);
    ground.take({ buffer, blocks, tiles, parts: 0, beasts: 0, roof: 0 } as View);
    if (blocks < 256 && !w.pending()) break;
  }
  for (const kind of ["truck", "skiff", "glider"] as const) {
    const fleet = new Fleet(ground, travel);
    assert.ok(fleet.mount(kind));
    const [x, y, z] = fleet.position(kind);
    // The crosswind carries the right wing into the frontage by the end of the fourth second.
    for (let frame = 0; frame < 240; frame++) {
      fleet.update(1 / 60, { steer: 0, throttle: 1, brake: false }, stat[Stat.windX]!, stat[Stat.windZ]!);
      assert.ok(!fleet.blocked, `${kind} hit an obstacle at frame ${frame}`);
    }
    const [u, v, r] = fleet.position(kind);
    assert.ok(Math.hypot(u - x, r - z) > (kind === "skiff" ? 40 : 75));
    if (kind === "glider") assert.ok(v > y + 30);
  }
});
