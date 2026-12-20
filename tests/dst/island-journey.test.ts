// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { dawn, playback, readJourney, type Journey } from "../../apps/web/src/island/journal.ts";
import { Ground, overlook } from "../../apps/web/src/island/ground.ts";
import { Stat, blockBytes, tileBytes, type View, type Kernel } from "../../apps/web/src/island/model.ts";

const binary = new WebAssembly.Module(readFileSync(new URL("../../apps/web/src/island/island.wasm", import.meta.url)));
function generate(seed: number, shift = 9) {
  const w = new WebAssembly.Instance(binary).exports as unknown as Kernel;
  w.start(seed, shift);
  return w;
}

function collect(w: Kernel, ground: Ground) {
  for (let i = 0; i < 1000; i++) {
    const blocks = w.pack(21, 311, 64, 64);
    const tiles = new Int32Array(w.memory.buffer, w.hit(), 8)[7]!;
    if (!tiles && !blocks) return;
    const n = blocks * blockBytes + tiles * tileBytes;
    const buffer = w.memory.buffer.slice(w.packed(), w.packed() + n);
    ground.take({ blocks, tiles, buffer, parts: 0, beasts: 0, roof: 0 } as View);
  }
  assert.fail("the initial frame never completed");
}

test("a lost view, a save, and an interrupted return preserve the edited town", () => {
  const seed = Number(process.env.DST_SEED ?? 1), w = generate(seed);
  w.look();
  const before = new Int32Array(w.memory.buffer, w.stat(), 32);
  assert.equal(before[Stat.beasts], before[Stat.deer]! + before[Stat.birds]! + before[Stat.fish]!);
  const s = new Int32Array(w.memory.buffer, w.survey(0, 0), 32);
  const x = s[0]!, z = s[1]!, y = Math.round(w.ground(x,z) / 96);
  const j: Journey = { seed, shift: 9, version: 1, tick: dawn + 35, drainage: 0, vehicles: null, edits: [
    [dawn, 8, x, y, z, 1, 1], [dawn, 10, x, y + 1, z, 1, 2],
    [dawn + 1, 24, 8, 0, -22, 0, 3], [dawn + 9, 1, x + 10, y, z, 4, 4],
    [dawn + 10, 2, x + 15, y, z, 5, 5], [dawn + 18, 22, 0, 0, 0, 0, 6],
  ] };
  const first = new Ground(512);
  for (let t = dawn; t <= j.tick; t++) {
    for (const [tick, kind, a, b, c, r] of j.edits) if (t === tick) w.command(kind, a, b, c, r);
    if (t % 5 === 0) collect(w, first);
    if (t < j.tick) w.step();
    assert.equal(w.drift(), 0);
  }
  collect(w, first);
  assert.equal(first.voxel(x, y + 1, z), 26);
  const fresh = new Ground(512);
  w.refresh();
  collect(w, fresh);
  assert.equal(fresh.voxel(x, y + 1, z), 26);
  for (let i = 0; i < 32; i++) assert.deepEqual(first.surface(x + i, z), fresh.surface(x + i, z));
  assert.ok(Number.isFinite(overlook(fresh, x, z, true).pitch));
  const replay = generate(seed), advance = playback(replay, j);
  for (let t = 0; t < 8; t++) assert.equal(advance(), false);
  collect(replay, new Ground(512));
  while (!advance()) assert.equal(replay.drift(), 0);
  assert.equal(w.digest(), replay.digest());
  assert.equal(replay.drift(), 0);
});

test("a storm saved before street drainage replays its original flood and resumes with drainage", () => {
  const old = readJourney(JSON.stringify({ version: 1, seed: 1, shift: 8, tick: dawn + 20, vehicles: null,
    edits: [[dawn, 2, 80, 67, 72, 7, 1], [dawn, 22, 0, 0, 0, 0, 2]] }), 1, 8);
  assert.ok(old);
  const w = generate(1, 8);
  const advance = playback(w, old);
  while (!advance()) assert.equal(w.drift(), 0);
  // Recorded with the pre-drainage Wasm from 9f0f0d4e.
  assert.equal(w.digest() >>> 0, 1633504077);
  for (let i = 0; i < 20; i++) w.step();
  assert.notEqual(w.digest() >>> 0, 249318690, "drainage starts after the saved tick");
  const saved = readJourney(JSON.stringify({ ...old, tick: old.tick + 20 }), 1, 8);
  assert.ok(saved);
  const restart = generate(1, 8), resume = playback(restart, saved);
  while (!resume()) assert.equal(restart.drift(), 0);
  assert.equal(restart.digest(), w.digest());
  assert.equal(restart.drift(), 0);
});
