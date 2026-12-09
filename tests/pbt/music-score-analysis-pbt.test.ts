// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The engine's text-score entry is plain JavaScript.
import { check, generate, styleNames, theory } from "vapor-music";
import {
  chordTimeline, chordAt, classifyNotes, findMotifs, energyCurve, drumFigures, romanText, chordFunction, tone, fn, laneOf,
} from "../../apps/web/music/open/analysis.mjs";

const styles = styleNames as string[];
const written = fc
  .record({ style: fc.constantFrom(...styles), seed: fc.nat(1e6) })
  .map(({ style, seed }) => check(generate({ style, seed })).performance);

test("numerals are written for reading", () => {
  const read = (symbol: string, key = { tonic: 0, steps: [0, 2, 4, 5, 7, 9, 11] }) => romanText(symbol, theory.parseChord(symbol, key), key);
  assert.equal(read("bVII13"), "♭VII13");
  assert.equal(read("V7b9"), "V7♭9");
  assert.equal(read("IVmaj7s11"), "IVmaj7♯11");
  assert.equal(read("ivm6"), "iv6");
  assert.equal(read("viidim"), "vii°");
  assert.equal(read("V_3"), "V/3");
  assert.equal(read("Vsus4"), "Vsus4");
  assert.equal(read("G7"), "V7", "a chord spelled by letter is named by its degree");
});

test("chord functions follow the key", () => {
  const major = { tonic: 0, steps: [0, 2, 4, 5, 7, 9, 11] }, minor = { tonic: 9, steps: [0, 2, 3, 5, 7, 8, 10] };
  const f = (symbol: string, key = major) => chordFunction(theory.parseChord(symbol, key), key);
  assert.deepEqual(["I", "vi", "ii", "IV", "V7", "viidim"].map(s => f(s)), [fn.tonic, fn.tonic, fn.predominant, fn.predominant, fn.dominant, fn.dominant]);
  assert.equal(f("iv"), fn.borrowed);
  assert.equal(f("bVII"), fn.borrowed);
  assert.equal(f("II7"), fn.chromatic, "a secondary dominant is chromatic");
  assert.equal(f("V7", minor), fn.dominant, "a major V in a minor key is still the dominant");
});

test("the chord timeline is in order, covers each scene, and every chord has a function", () => {
  fc.assert(fc.property(written, performance => {
    const chords = chordTimeline(performance, theory.parseChord);
    for (let i = 1; i < chords.length; i++) assert.ok(chords[i].start >= chords[i - 1].end - 1e-6);
    for (const chord of chords) {
      assert.ok(chord.end > chord.start);
      assert.ok(chord.fn >= 0 && chord.fn <= 4);
      assert.equal(chords[chordAt(chords, (chord.start + chord.end) / 2)], chord);
    }
  }), { numRuns: 40 });
});

test("every pitched note gets a class, a note on a triad tone is a chord tone, and drums get none", () => {
  fc.assert(fc.property(written, performance => {
    const chords = chordTimeline(performance, theory.parseChord), classes = classifyNotes(performance, chords);
    assert.equal(classes.length, performance.events.length);
    performance.events.forEach((e: any, i: number) => {
      const kind = performance.parts[e.part].kind;
      if (kind !== "pitched") return assert.equal(classes[i], tone.none);
      assert.ok(classes[i] >= tone.chord && classes[i] <= tone.chromatic);
      const chord = chords[chordAt(chords, e.t)];
      if ((chord.triadMask >> (((e.pitch % 12) + 12) % 12)) & 1) assert.equal(classes[i], tone.chord);
    });
  }), { numRuns: 30 });
});

test("motifs return at least once, stay inside the piece, and do not depend on transposition", () => {
  fc.assert(fc.property(written, fc.integer({ min: -7, max: 7 }), (performance, shift) => {
    const motifs = findMotifs(performance);
    const count = new Map<string, number>();
    for (const m of motifs) {
      assert.ok(m.start >= 0 && m.end > m.start && m.end <= performance.seconds + 8);
      assert.ok(m.high >= m.low);
      count.set(m.letter, (count.get(m.letter) ?? 0) + 1);
    }
    for (const n of count.values()) assert.ok(n >= 2, "an idea is a motif only when it comes back");
    const moved = { ...performance, events: performance.events.map((e: any) => performance.parts[e.part].kind === "pitched" ? { ...e, pitch: e.pitch + shift } : e) };
    assert.deepEqual(findMotifs(moved).map(m => [m.letter, m.start, m.prime]), motifs.map(m => [m.letter, m.start, m.prime]));
  }), { numRuns: 30 });
});

test("energy is between 0 and 1 and reaches 1; drum figures mark only drum hits", () => {
  fc.assert(fc.property(written, performance => {
    const { values } = energyCurve(performance);
    let top = 0;
    for (const v of values) { assert.ok(v >= 0 && v <= 1 + 1e-6); top = Math.max(top, v); }
    if (performance.events.length) assert.ok(top > .999);
    const { flags, rolls } = drumFigures(performance);
    performance.events.forEach((e: any, i: number) => { if (flags[i]) assert.equal(performance.parts[e.part].kind, "kit"); });
    for (const roll of rolls) assert.ok(roll.end > roll.start);
    for (const part of performance.parts) assert.ok(["melody", "harmony", "bass", "drums", "texture"].includes(laneOf(part)));
  }), { numRuns: 30 });
});
