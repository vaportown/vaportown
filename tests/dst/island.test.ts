// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { boxes, boxFloats, mostBoxes } from "../../apps/web/src/island/animals.ts";
import { Act, beastInts, blockBytes, tileBytes, Y, type Kernel } from "../../apps/web/src/island/model.ts";

const file = readFileSync(new URL("../../apps/web/src/island/island.wasm", import.meta.url));
const program = new WebAssembly.Module(file);
const shift = 9, side = 2 ** shift, tn = side / 8;
const open = (seed: number) => {
  const w = new WebAssembly.Instance(program).exports as unknown as Kernel;
  w.start(seed, shift);
  return w;
};
const seeds = process.env.DST_SEED ? [Number(process.env.DST_SEED)] : [7];

/** Keep the parts of a view that must match the world exactly: ground, water, snow, foam, lava, flame and voxels. */
class Mirror {
  readonly land = new Int16Array(side * side * 2);
  readonly cover = new Uint8Array(side * side * 4);
  readonly bricks = new Map<number, string>();
  take(w: Kernel, blocks: number, tiles: number): number {
    w.look();
    const n = w.pack(blocks, tiles, side / 2, side / 2), count = new Int32Array(w.memory.buffer, w.hit(), 8)[7]!;
    assert.ok(n <= blocks && count <= tiles);
    const data = new DataView(w.memory.buffer, w.packed(), n * blockBytes + count * tileBytes);
    for (let i = 0; i < n; i++) {
      const at = i * blockBytes, b = data.getUint32(at, true);
      const bits = data.getUint32(at + 4, true), x0 = (b % (side / 32)) * 32, z0 = Math.floor(b / (side / 32)) * 32;
      if (bits & 4) for (let c = 0; c < 1024; c++) for (let i = 0; i < 4; i++) this.cover[((z0 + (c >> 5)) * side + x0 + (c & 31)) * 4 + i] = data.getUint8(at + 8 + 1024 * 12 + c * 4 + i);
      if (!(bits & 1)) continue;
      for (let c = 0; c < 1024; c++)
        for (const half of [0, 1]) this.land[((z0 + (c >> 5)) * side + x0 + (c & 31)) * 2 + half] = data.getInt16(at + 8 + c * 8 + half * 2, true);
    }
    for (let i = 0; i < count; i++) {
      const at = n * blockBytes + i * tileBytes, tile = data.getUint32(at, true);
      assert.ok(tile < tn * tn * (Y / 8));
      const brick = Buffer.from(w.memory.buffer, w.packed() + at + 8, 512).toString("latin1");
      if (/^\0*$/.test(brick)) this.bricks.delete(tile);
      else this.bricks.set(tile, brick);
    }
    return n + count;
  }
}

test("island program asks the page for nothing and stays small", () => {
  assert.deepEqual(WebAssembly.Module.imports(program), []);
  assert.ok(file.length < 280_000, `${file.length} bytes`);
});

test("commands replay exactly, keep all the water and report every change", () => {
  for (const seed of seeds) {
    let state = seed;
    const draw = (n: number) => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) >>> 8) % n;
    const kinds = Object.values(Act);
    const script = Array.from({ length: 240 }, (_, i) => (i % 12 ? null : ([kinds[draw(kinds.length)]!, draw(side + 40) - 20, draw(Y + 20) - 10, draw(side + 40) - 20, draw(14)] as const)));
    const play = (w: Kernel, each?: (i: number) => void) => {
      for (const [i, act] of script.entries()) {
        if (act) w.command(...act);
        w.step();
        each?.(i);
        if (i % 40 === 39) assert.equal(w.drift(), 0, `seed ${seed}, tick ${i}`);
      }
      return w.digest();
    };
    // One page sees small pieces as they come. The other sees the world once, at the end.
    const a = open(seed), b = open(seed), seen = new Mirror(), whole = new Mirror();
    const first = play(a, (i) => i % 5 === 0 && seen.take(a, 40, 300));
    assert.equal(play(b), first, `seed ${seed}`);
    for (let i = 0; seen.take(a, 40, 300); i++) assert.ok(i < 5000, "the changes should run out");
    while (whole.take(b, 4096, 100_000));
    assert.deepEqual(seen.land, whole.land, `seed ${seed}`);
    assert.deepEqual(seen.cover, whole.cover, `seed ${seed}`);
    assert.ok(whole.cover.some(Boolean));
    assert.equal(seen.bricks.size, whole.bricks.size);
    for (const [tile, brick] of whole.bricks) assert.ok(seen.bricks.get(tile) === brick, `seed ${seed}, tile ${tile}`);
  }
});

test("the shipped module plays the same scene as its Rust source", () => {
  const w = open(5);
  for (let i = 0; i < 150; i++) {
    if (i === 10) w.command(Act.earthquake, 250, 0, 250, 0);
    if (i === 20) w.command(Act.storm, 0, 0, 0, 0);
    if (i === 30) w.command(Act.lava, 260, 90, 240, 5);
    if (i === 40) w.command(Act.eruption, 0, 0, 0, 0);
    w.step();
  }
  const want = readFileSync(new URL("../../scripts/island/digest.txt", import.meta.url), "utf8").trim();
  assert.equal(String(w.digest() >>> 0), want);
});

test("every animal on the largest island can be drawn, with room for young", () => {
  const w = new WebAssembly.Instance(program).exports as unknown as Kernel;
  w.start(1, 11);
  w.step();
  w.look();
  const stat = new Int32Array(w.memory.buffer, w.stat(), 32), n = stat[29]!;
  assert.equal(n, stat[26]! + stat[27]! + stat[28]!);
  assert.ok(n > 3000);
  const herd = new Int32Array(w.memory.buffer, w.beasts(), n * beastInts).slice(), out = new Float32Array(mostBoxes * boxFloats);
  for (let x = 0; x <= 2048; x += 256)
    for (let z = 0; z <= 2048; z += 256) {
      const parts = boxes(herd, 0, out, [x, 90, z]);
      assert.ok(parts * 3 < mostBoxes * 2, `${parts} parts seen from ${x}, ${z}`);
    }
});

test("the island survives material stacked to the top with lightning", () => {
  const w = open(2);
  for (let i = 0; i < 400; i++) {
    if (i < 160) w.command(Act.rock, 250, Y - 4 - (i % 20), 238, 10);
    if (i % 40 === 0) w.command(Act.lightning, 250, 0, 238, 0);
    if (i % 100 === 0) w.command(Act.rock, 200, Y - 4, side - 1, 10);
    if (i % 100 === 50) w.command(Act.lightning, 200, 0, side - 1, 0);
    w.step();
  }
  assert.equal(w.drift(), 0);
});
