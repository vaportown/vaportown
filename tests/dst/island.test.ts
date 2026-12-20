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

test("the shipped module plays the same scene as its Rust source", () => {
  const w = open(5);
  for (let i = 0; i < 150; i++) {
    if (i === 10) w.command(Act.earthquake, 0, 0, 0, 0);
    if (i === 20) w.command(Act.storm, 0, 0, 0, 0);
    if (i === 30) w.command(Act.lava, 190, 90, 190, 5);
    w.step();
  }
  const want = readFileSync(new URL("../../scripts/island/digest.txt", import.meta.url), "utf8").trim();
  assert.equal(String(w.digest() >>> 0), want);
});

test("the island survives material stacked to the top with lightning and birds", () => {
  const w = open(2);
  for (let i = 0; i < 600; i++) {
    if (i < 200) w.command(Act.rock, 150, Y - 4 - (i % 20), 138, 10);
    if (i % 40 === 0) w.command(Act.lightning, 150, 0, 138, 0);
    if (i % 100 === 0) w.command(Act.rock, 200, Y - 4, Z - 1, 10);
    if (i % 100 === 50) w.command(Act.lightning, 200, 0, Z - 1, 0);
    w.step();
  }
  w.look();
  assert.equal(new Int32Array(w.memory.buffer, w.stat(), 32)[Stat.drift], 0);
});
