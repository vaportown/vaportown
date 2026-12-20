// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Act, Stat, tileBytes, tiles, TX, TY, X, Y, Z, type Kernel } from "../../apps/web/src/island/model.ts";

const program = new WebAssembly.Module(readFileSync(new URL("../../apps/web/src/island/island.wasm", import.meta.url)));
const open = (seed: number) => {
  const w = new WebAssembly.Instance(program).exports as unknown as Kernel;
  w.start(seed);
  return w;
};
const seeds = process.env.DST_SEED ? [Number(process.env.DST_SEED)] : [7];

test("island program asks the page for nothing and stays small", () => {
  assert.deepEqual(WebAssembly.Module.imports(program), []);
  assert.ok(readFileSync(new URL("../../apps/web/src/island/island.wasm", import.meta.url)).length < 200_000);
});

test("commands replay exactly, keep all the water and report every changed voxel", () => {
  for (const seed of seeds) {
    let state = seed;
    const draw = (n: number) => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) >>> 8) % n;
    const script = Array.from({ length: 240 }, (_, i) => {
      if (i % 12) return null;
      const kinds = [...Object.values(Act)];
      return [kinds[draw(kinds.length)]!, draw(X + 40) - 20, draw(Y + 20) - 10, draw(Z + 40) - 20, draw(14)] as const;
    });
    const play = (w: Kernel, mirror?: Uint8Array) => {
      for (const [i, act] of script.entries()) {
        if (act) w.command(...act);
        w.step();
        if (!mirror || i % 10) continue;
        w.look();
        const stat = new Int32Array(w.memory.buffer, w.stat(), 32);
        assert.equal(stat[Stat.drift], 0, `seed ${seed}, tick ${i}`);
        // Apply the changed tiles as the graphics card would.
        const n = w.pack();
        assert.ok(n <= tiles);
        const data = new Uint8Array(w.memory.buffer, w.packed(), n * tileBytes);
        const index = new DataView(w.memory.buffer, w.packed(), n * tileBytes);
        for (let k = 0; k < n; k++) {
          const at = k * tileBytes, t = index.getUint32(at, true);
          const x = (t % TX) * 8, y = (Math.floor(t / TX) % TY) * 8, z = Math.floor(t / (TX * TY)) * 8;
          for (let c = 0; c < 8; c++)
            for (let b = 0; b < 8; b++)
              mirror.set(data.subarray(at + 4 + (c * 8 + b) * 16, at + 20 + (c * 8 + b) * 16), (x + (y + b) * X + (z + c) * X * Y) * 2);
        }
      }
      return w.digest();
    };
    const a = open(seed), mirror = new Uint8Array(X * Y * Z * 2);
    const first = play(a, mirror);
    assert.equal(play(open(seed)), first, `seed ${seed}`);
    // Material always matches. The state byte may lag, because it only tints.
    const cells = new Uint8Array(a.memory.buffer, a.cells(), X * Y * Z * 2), fresh = new Set<number>();
    const n = a.pack(), index = new DataView(a.memory.buffer, a.packed(), n * tileBytes);
    for (let k = 0; k < n; k++) fresh.add(index.getUint32(k * tileBytes, true));
    let wrong = 0;
    for (let i = 0; i < X * Y * Z; i++)
      if (cells[i * 2] !== mirror[i * 2]) {
        const x = i % X, y = Math.floor(i / X) % Y, z = Math.floor(i / (X * Y));
        if (!fresh.has((x >> 3) + (y >> 3) * TX + (z >> 3) * TX * TY)) wrong++;
      }
    assert.equal(wrong, 0, `seed ${seed}`);
  }
});
