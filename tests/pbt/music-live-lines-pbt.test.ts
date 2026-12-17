// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The score package publishes this entry as plain JavaScript.
import { readClip, check, sceneTime, writtenBar } from "vapor-music";
import { clipBars, scoreEdits, transitionCues, sungChord, lyricLines, lyricWindow, placeLyrics, scoreLyrics } from "../../apps/web/music/open/live-lines.mjs";

const tokens = (kit: boolean) => kit
  ? fc.constantFrom("x", "X", ".", "-", "r", "t", "f", "o", "4", "6", "2")
  : fc.constantFrom("x", ".", "-", "C4", "Db3", "u3", "g3+5", "7", "aqd1", "b2", "D", "U", "p1+u3+5");
const group = (kit: boolean) => fc.array(tokens(kit), { minLength: 1, maxLength: 8 }).map(steps => steps.join(""));
const bar = (kit: boolean) => fc.array(group(kit), { minLength: 1, maxLength: 4 }).map(groups => groups.join("_"));

for (const kit of [true, false]) {
  test("the live " + (kit ? "drum" : "pitched") + " cursor follows the score reader and preserves each written step", () => {
    fc.assert(fc.property(
      fc.array(bar(kit), { minLength: 1, maxLength: 4 }), fc.constantFrom("", "K", "V", "R"),
      (bars, frame) => {
        const text = (kit ? "" : frame) + bars.join(",");
        const { bars: marked, frame: prefix } = clipBars(text, kit);
        const { bars: played } = readClip(text, kit ? "drum" : "pitched");
        assert.equal(prefix + marked.map(b => b.raw).join(","), text);
        for (const [i, m] of marked.entries()) {
          assert.deepEqual(m.tokens.map(token => token.at), played[i].map((step: { at: number }) => step.at));
          assert.equal(m.tokens.map(token => m.raw.slice(token.from, token.to)).join(""), m.raw.replaceAll("_", ""));
        }
      },
    ));
  });
}

test("the live grid follows swing and section tempo, including after a seek", () => {
  fc.assert(fc.property(fc.integer({ min: 20, max: 300 }), fc.integer({ min: 50, max: 75 }),
    fc.boolean(), fc.integer({ min: 0, max: 63 }), (tempo, amount, eighth, step) => {
      const grid = eighth ? 8 : 16;
      const section = { tempo, start: 2.5, bars: 8, beatsPerBar: 4 };
      const track = { swing: { amount, grid }, meter: [4, 4] };
      const unit = eighth ? 1 : .5;
      const beat = step * unit / 2 + unit / 16;
      const pair = Math.floor(beat / unit), phase = beat / unit - pair, middle = amount / 100;
      const at = (pair + (phase < .5 ? phase * 2 * middle : middle + (phase - .5) * 2 * (1 - middle))) * unit;
      const pos = writtenBar(section.start + at * 60 / tempo, section, track);
      assert.ok(Math.abs(pos.bar + pos.phase - beat / 4) < 1e-8);
    }));
});

test("the live clock agrees with the attacks and chord changes across two signatures", () => {
  const {performance, warnings} = check("v19.Turn/meter=10.8/human=0/p:piano/A=chords:Dm;p:D4-----G4---/B=bars.meter:6.8;chords:Dm.A7;tempo.rubato:-8_5_12_-10_-6;p:D4E4F4A4G4E4/form=A.B.A");
  assert.deepEqual(warnings, []);
  const section = performance.sections[1];
  assert.deepEqual(section.meter, [6, 8]);
  assert.deepEqual(performance.sections[2].meter, [10, 8]);
  for (const e of performance.events) {
    const s = performance.sections[e.section];
    const local = e.beat - s.startBeat;
    const time = sceneTime(local, s, performance.track);
    assert.ok(Math.abs(e.t - time) < 1e-7);
    assert.ok(Math.abs(writtenBar(time, s, performance.track).phase - local / s.beatsPerBar) < 1e-7);
  }
  assert.ok(Math.abs(section.chords[1].start - sceneTime(1.5, section, performance.track)) < 1e-7);
});

test("the live word follows strummed pitches, rests, and inherited scenes with a new word list", () => {
  const {performance, warnings} = check("v19.Hang/tempo=162/key=Fm/human=0/v:emma.words=you,me,oh.strum42/w:emma.words=low,you.reg72/p:piano/A=chords:Fm;v:1+3--.p5.1-;w:3-11;p:x/B=A;v.words:go,low/C=A");
  assert.deepEqual(warnings, []);
  const lines = lyricLines(performance);
  assert.deepEqual(lines.map(line => line.part), [0, 1]);
  assert.deepEqual(lines[0].cues.map(cue => cue.word), ["you", "me", "oh", "go", "low", "go", "you", "me", "oh"]);
  const chord = (now: number) => sungChord(performance.events.filter((e: {t: number; d: number}) => e.t <= now && now < e.t + e.d), 0);
  assert.deepEqual(chord(.02), {word: "you", pitches: new Set([65])});
  assert.deepEqual(chord(.06), {word: "you", pitches: new Set([65, 68])});
  assert.deepEqual(chord(.66), {word: "", pitches: new Set()});
  assert.deepEqual(lyricWindow(lines, .66, 2), []);
  assert.equal(lyricWindow(lines, performance.sections[1].start, 0)[0].word, "go");
  assert.deepEqual(lyricWindow(lines, .06, null).filter(cue => cue.t <= .06).map(cue => cue.word), ["you", "low"]);
  assert.equal(lyricWindow(lines, .66, 0)[0].t, performance.events.find((e: {word?: string}) => e.word === "me").t);
});

test("a seek selects the performed word and at most three previews per voice", () => {
  fc.assert(fc.property(
    fc.array(fc.constantFrom("you", "me", "go", ".", "-"), {minLength: 1, maxLength: 48}),
    fc.integer({min: 80, max: 220}), fc.integer({min: 0, max: 1000}), fc.integer({min: 0, max: 100}), (steps, tempo, seek, strum) => {
      const words = steps.filter(word => word !== "." && word !== "-");
      const clip = steps.map(word => word === "." || word === "-" ? word : "1+3").join("");
      const {performance} = check("v19.Line/human=20/tempo=" + tempo + "/v:emma.strum" + strum + ".words=" + (words.join(",") || "oh") + "/A=chords:C;v:" + clip);
      const lines = lyricLines(performance), now = performance.seconds * seek / 1000;
      const notes = performance.events.filter((e: {t: number; d: number}) => e.t <= now && now < e.t + e.d);
      const current = sungChord(notes, 0), cues = lyricWindow(lines, now, -1);
      const sounding = cues.filter(cue => cue.t <= now), next = cues.filter(cue => cue.t > now);
      assert.deepEqual(sounding.map(cue => cue.word), current.word ? [current.word] : []);
      assert.ok(next.length <= 3 && next.every(cue => cue.t <= now + 1.25));
      assert.deepEqual(next, (lines[0]?.cues ?? []).filter(cue => cue.t > now && cue.t <= now + 1.25).slice(0, 3));
    },
  ));
});

test("a wide strum with silence between its notes lights only the sounding intervals", () => {
  const {performance} = check("v19.Grid/tempo=182/key=Fm/human=55/v:emma.words=you,me,oh.strum92/A=chords:Fm;v:" + "1+3+5.".repeat(8));
  const lines = lyricLines(performance);
  assert.equal(lines[0].cues.length, 8);
  const notes = performance.events as {beat: number; t: number; d: number; word: string}[];
  for (const now of notes.flatMap(note => [note.t, note.t + note.d])) {
    const active = notes.filter(e => e.t <= now && now < e.t + e.d);
    const last = active.sort((a, b) => b.beat - a.beat)[0];
    assert.equal(sungChord(active, 0).word, last?.word ?? "");
    assert.deepEqual(lyricWindow(lines, now, 0).filter(e => e.t <= now).map(e => e.word), last ? [last.word] : []);
    const row = scoreLyrics(lines, now, 0, {plotL: 32, plotR: 314}, {x0: 100, pps: 55}, 6.2);
    assert.deepEqual(row.filter(label => label.current).map(label => label.cue.word), last ? [last.word] : []);
  }
});

test("the score labels stay inside their row and follow the playhead through zoom and focus", () => {
  const {performance} = check("v19.Line/tempo=172/human=0/v:emma.words=you,go,me/w:emma.reg80.words=low,oh/p:piano/A=chords:Dm;v:1+31+31.1+3--5;w:3-5-;p:x/B=A/C=A/D=A");
  const lines = lyricLines(performance);
  fc.assert(fc.property(fc.integer({min: 160, max: 3200}), fc.constantFrom(6.3, 7.2),
    fc.integer({min: 0, max: 100}), fc.integer({min: 0, max: 1000}), fc.integer({min: 1, max: 800}),
    fc.integer({min: -1, max: 2}), (width, advance, head, tick, pps, focus) => {
      const plotL = 32, plotR = plotL + width, x0 = plotL + head * width / 100, now = performance.seconds * tick / 1000;
      const row = scoreLyrics(lines, now, focus, {plotL, plotR}, {x0, pps}, advance);
      const expected = lyricWindow(lines, now, focus).filter(e => e.t <= now);
      assert.deepEqual(new Set(row.filter(label => label.current).map(label => label.cue)), new Set(expected));
      let end = plotL;
      const seen = new Set();
      for (const {cue, current, x, w} of row.sort((a, b) => a.x - b.x)) {
        assert.ok(focus < 0 || cue.part === focus);
        assert.ok(x >= end - 1e-8 && x + w <= plotR + 1e-8);
        if (!current) assert.ok(Math.abs(x - (x0 + (cue.t - now) * pps)) < 1e-8);
        const key = cue.part + "/" + cue.beat;
        assert.ok(!seen.has(key));
        seen.add(key);
        end = x + w;
      }
    }));
  const crowded = lyricLines({parts: [{}], events: Array.from({length: 4096}, (_, beat) =>
    ({part: 0, beat, word: "you", pitch: 60, t: beat / 10, d: .1}))});
  const labels = scoreLyrics(crowded, 42, 0, {plotL: 0, plotR: 8000}, {x0: 1000, pps: 10}, 6);
  assert.ok(labels.reduce((sum, label) => sum + label.cue.word.length, 0) <= 256);
  assert.equal(labels.filter(label => label.current).length, 1);
});

test("layered lyrics fit the free roll area without collisions or an unbounded set of labels", () => {
  const cue = fc.record({pitch: fc.integer({min: 36, max: 84}), word: fc.stringMatching(/^[a-z]{1,24}$/)});
  fc.assert(fc.property(fc.integer({min: 20, max: 1400}), fc.integer({min: 20, max: 400}),
    fc.array(cue, {minLength: 1, maxLength: 64}), (width, height, layer) => {
      const bounds = {left: 14, right: 14 + width, top: 120, bottom: 120 + height};
      const change = {left: 14 + width / 3, right: 14 + width / 2, top: bounds.bottom - 48, bottom: bounds.bottom};
      const cues = layer.map((note, part) => ({...note, part, t: 0, end: .5}));
      const project = (pitch: number) => [14 + (pitch - 36) * width / 48, bounds.bottom];
      const placed = placeLyrics(cues, 0, project, bounds, [change]);
      assert.ok(placed.length <= 8);
      for (const [i, box] of placed.entries()) {
        assert.ok(box.left >= bounds.left && box.right <= bounds.right && box.top >= bounds.top && box.bottom <= bounds.bottom);
        for (const other of [change, ...placed.slice(0, i)]) {
          assert.ok(box.bottom <= other.top || box.top >= other.bottom || box.right <= other.left || box.left >= other.right);
        }
      }
    }));
  const voices = Array.from({length: 12}, (_, part) => ({part, t: 0, end: 1, word: "go", pitch: 60}));
  const bounds = {left: 0, right: 320, top: 60, bottom: 320};
  const stack = placeLyrics(voices, 0, () => [160, 300], bounds, []);
  assert.deepEqual(stack.map(box => box.cue.part), [0, 1, 2]);
  const phone = placeLyrics([voices[0], {...voices[1], pitch: 63}], 0,
    (pitch: number) => [125 + (pitch - 60) * 6, 300], bounds, [{left: 72, right: 220, top: 225, bottom: 256}]);
  assert.equal(phone.length, 2);
  assert.ok(phone[0].right < phone[1].left);
  const preview = {...voices[0], t: .1, word: "me"};
  assert.equal(placeLyrics([voices[0], preview], 0, () => [160, 300], bounds, []).length, 1);
});

test("the inline receipt retains the old and new clauses and leaves other scenes alone", () => {
  fc.assert(fc.property(fc.constantFrom("1", "5", "7"), fc.integer({ min: 10, max: 90 }), (degree, volume) => {
    const before = "v19.Test/b:bass/A=chords:C;b:" + degree + ";b.vol:" + volume + "/B=A;into:fill";
    const after = before.replace("b:" + degree + ";", "b:K..1.;");
    assert.deepEqual(scoreEdits(before, after), [
      {sign: "−", line: "  b:" + degree + ";", scope: "A"},
      {sign: "+", line: "  b:K..1.;", scope: "A"},
    ]);
    assert.deepEqual(scoreEdits(before, before), []);
  }));
});

test("written transition cues include their performed hidden strokes and keep their originating scene at a downbeat", () => {
  const { performance } = check("v19.T/tempo=120/keys:piano/A=chords:C;keys:x;into:build/B=chords:F;keys:x");
  const activeAt = (now: number) => performance.events.filter((e: {t: number; d: number}) => e.t <= now && now < e.t + e.d);
  const [cue] = transitionCues(performance, 0, activeAt(.05));
  assert.equal(cue.value, "build");
  assert.deepEqual([...cue.effects].sort(), ["rise", "s"]);
  assert.deepEqual([...cue.kit], []);
  const [tail] = transitionCues(performance, 1, activeAt(2.02));
  assert.equal(tail.index, 0);
  assert.deepEqual([...tail.effects], ["cr"]);
});

test("an inherited fill reports the real kit lanes during the fill", () => {
  const { performance } = check("v19.T/tempo=100/drums:k909/A=chords:C;drums:~four;into:fill/B=A;chords:F");
  const i = 1, sec = performance.sections[i];
  const stroke = performance.events.find((e: {section: number; lane: string; t: number}) => e.section === i && e.lane !== "k" && e.t >= sec.end - 1.19 && e.t < sec.end);
  assert.ok(stroke);
  const [cue] = transitionCues(performance, i, [stroke]);
  assert.equal(cue.value, "fill");
  assert.deepEqual([...cue.kit], [stroke.lane]);
});
