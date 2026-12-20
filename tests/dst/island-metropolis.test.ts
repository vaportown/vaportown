// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { firstPolicy } from "../../apps/web/src/island/civic-types.ts";
import { groundTrack, orbitPeriod } from "../../apps/web/src/island/flight-map.ts";
import { Ground, structureTop } from "../../apps/web/src/island/ground.ts";
import { canJump, dawn, playback, precedesYear, readJourney, undo, type Journey } from "../../apps/web/src/island/journal.ts";
import { Metropolis } from "../../apps/web/src/island/metropolis.ts";
import { Act, blockBytes, tileBytes, urbanInts, type Kernel, type View } from "../../apps/web/src/island/model.ts";
import { addressView, offices } from "../../apps/web/src/island/offices.ts";

const binary = new WebAssembly.Module(readFileSync(new URL("../../apps/web/src/island/cities.wasm", import.meta.url)));
const seed = Number(process.env.DST_SEED ?? 1);
const generate = (shift = 10) => {
  const w = new WebAssembly.Instance(binary).exports as unknown as Kernel;
  w.start(seed, shift, 3, 1);
  return w;
};
const trip: Journey = {
  version: 1, seed, shift: 10, city: 3, tick: dawn + 22, drainage: 0, vehicles: null,
  edits: [[dawn, Act.water, 250, 71, 160, 3, 1], [dawn + 14, Act.wind, 12, 0, 1, 0, 2],
    [dawn + 14, Act.storm, 0, 0, 0, 0, 3]],
  history: [
    { tick: dawn, edits: 0, change: { ...firstPolicy, tempo: 16 } },
    { tick: dawn + 14, edits: 2, change: "year" },
    { tick: dawn + 14, edits: 2, change: { ...firstPolicy, fare: 9, housing: 45 } },
    { tick: dawn + 22, edits: 3, change: { ...firstPolicy, tempo: 1 } },
  ],
};

test("interleaved decisions, a year, and a storm replay independently of the view and of interruption", () => {
  const w = generate(), sim = new Metropolis(w, seed);
  const edit = (i: number) => {
    const [, kind, x, y, z, r] = trip.edits[i]!;
    w.command(kind, x, y, z, r);
  };
  sim.apply(trip.history![0]!);
  edit(0);
  for (let t = 0; t < 14; t++) {
    sim.step();
    w.look();
    w.survey(24 * t, 536);
    w.pack(10, 10, t, 80);
    sim.view({} as View);
  }
  edit(1);
  sim.apply(trip.history![1]!);
  sim.apply(trip.history![2]!);
  edit(2);
  for (let t = 14; t < 22; t++) sim.step();
  sim.apply(trip.history![3]!);
  assert.equal(w.drift(), 0);
  const expected = {} as View;
  sim.view(expected);
  assert.equal(expected.civic?.day, 366);
  assert.ok(expected.civic?.fog);
  assert.ok(expected.civic?.returns);
  assert.equal(expected.elapsed, 14 * 16 + 8 * 4);
  assert.equal(expected.tempo, 1);
  assert.equal(expected.launchAge, undefined);
  const saved = readJourney(JSON.stringify({ ...trip, history: sim.history }), seed, 10, 3)!;
  const other = generate(), replay = new Metropolis(other, seed);
  const step = playback(other, saved, replay);
  for (let t = 0; t < 15; t++) assert.equal(step(), false);
  const partial = {} as View;
  replay.view(partial);
  assert.equal(partial.civic?.day, 366);
  while (!step()) { /* resume */ }
  const actual = {} as View;
  replay.view(actual);
  assert.deepEqual(actual, expected);
  assert.deepEqual(replay.history, sim.history);
  assert.equal(replay.digest(), sim.digest());
  assert.equal(other.digest(), w.digest());
  assert.equal(other.drift(), 0);
});

test("Rush publishes liftoff on the physical step crossing the departure, before another sample", () => {
  const w = generate(), sim = new Metropolis(w, seed);
  sim.apply({ tick: dawn, edits: 0, change: { ...firstPolicy, tempo: 16, housing: 0, crews: 3, priority: "freight", reserve: false } });
  for (let i = 0; i < 112; i++) sim.step();
  assert.equal(sim.people.report().launches, 0);
  sim.step();
  const view = {} as View;
  sim.view(view);
  assert.equal(view.civic?.launchTick, 1800);
  assert.equal(view.launchAge, 0);
  assert.equal(view.elapsed, 1808);
  sim.apply({ tick: dawn + 113, edits: 0, change: { ...firstPolicy, tempo: 1 } });
  sim.step();
  assert.equal(sim.clock, 1809);
});

test("reject cross-city, malformed, oversized, and misordered decisions and preserve legacy saves", () => {
  const read = (history: unknown, city = 3) => readJourney(JSON.stringify({ ...trip, city, history }), seed, 10, city);
  assert.equal(read(undefined)?.history, undefined);
  assert.deepEqual(read([])?.history, []);
  assert.equal(canJump(Array(200).fill({ tick: dawn, edits: 0, change: "year" })), false);
  const before = { ...trip, tick: dawn + 14, edits: trip.edits.slice(0, 2), history: trip.history!.slice(0, 1) };
  assert.equal(precedesYear(before, trip), true);
  assert.equal(precedesYear(before, read([])), false);
  assert.equal(precedesYear({ ...before, edits: [] }, trip), false);
  assert.equal(read([], 4), null);
  for (const change of [null, 3, [], "years", { ...firstPolicy, tempo: 2 }, { ...firstPolicy, priority: "string" },
    { ...firstPolicy, crews: 1.5 }, { ...firstPolicy, housing: -1 }, { ...firstPolicy, fare: 61 }, { ...firstPolicy, expand: "false" }]) {
    assert.equal(read([{ tick: dawn, edits: 0, change }]), null);
  }
  for (const history of [true, {}, [null], Array(201).fill({ tick: dawn, edits: 0, change: "year" }),
    [{ tick: dawn, edits: 2, change: "year" }], [{ tick: dawn + 2, edits: 0, change: "year" }],
    [...trip.history!].reverse()]) assert.equal(read(history), null);
  const undone = undo(trip);
  assert.equal(undone.history!.at(-1)!.edits, 2);
  assert.deepEqual(readJourney(JSON.stringify(undone), seed, 10, 3), undone);
});

test("each recorded address points to a structure on both grids", () => {
  assert.equal(offices.length, 14);
  for (const shift of [10, 11]) {
    const w = generate(shift), field = new Ground(2 ** shift);
    const u = new Int32Array(w.memory.buffer, w.urban!(), urbanInts).slice();
    for (let batch = 0; batch < 100; batch++) {
      const blocks = w.pack(640, 9000, 512, 512);
      const tiles = new Int32Array(w.memory.buffer, w.hit(), 8)[7]!;
      if (!blocks && !tiles) break;
      const buffer = w.memory.buffer.slice(w.packed(), w.packed() + blocks * blockBytes + tiles * tileBytes);
      field.take({ blocks, tiles, buffer, parts: 0, beasts: 0, roof: 0 } as View);
    }
    const seen = new Set<string>();
    for (const [i, office] of offices.entries()) {
      const { x, z } = addressView(i, field, u);
      const base = Math.floor(field.orbitLevel(x, z));
      const roof = structureTop(field, Math.floor(x), Math.floor(z), base, 255, 5);
      assert.ok(roof > base + 3, `${office.address} at ${x},${z} on ${field.side}`);
      seen.add(x + "/" + z);
    }
    assert.equal(seen.size, offices.length);
  }
});

test("one orbit returns to the same latitude while Earth rotates underneath", () => {
  const [lon, lat] = groundTrack(0), [second, repeat] = groundTrack(orbitPeriod);
  assert.ok(Math.abs(lon + 122.42) < 1e-8 && Math.abs(lat - 37.78) < 1e-8);
  assert.ok(orbitPeriod > 5500 && orbitPeriod < 5600);
  assert.ok(Math.abs(repeat - lat) < 1e-9 && second < lon - 23 && second > lon - 24);
});
