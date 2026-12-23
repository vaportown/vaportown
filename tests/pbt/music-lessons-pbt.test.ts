// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The engine's text-score entry is plain JavaScript.
import { check, formatTrack, trackMidi } from "vapor-music";
import { asLines, asScore, scoreFromAddress, changeLabel, nextCue } from "../../apps/web/music/open/text.mjs";
import { measureTaps, withTempo } from "../../apps/web/music/open/tempo.mjs";
import {
  FIFTH_PAIRS, MUSIC_STUDIO_CATALOG, renderMusicStudioMarkdown,
} from "../../apps/web/src/music-studio-catalog.ts";
import { MUSIC_STUDIO_SLUGS, musicDocument, type MusicStudioMode } from "../../apps/web/src/music-route.ts";

const bySlug = new Map(MUSIC_STUDIO_CATALOG.map((s) => [s.slug, s]));
const exercise = (slug: MusicStudioMode) => bySlug.get(slug)!.initialScore;

interface Note { d: number; pitch: number; beat: number; section: number; lane?: string }
function notes(score: string): Note[] {
  const result = check(score);
  assert.deepEqual(result.warnings, [], score);
  return result.performance.events;
}

test("the next cue names a scene once and distinguishes patterns from effects", () => {
  assert.equal(nextCue("Next", ["key G major", "new chords"]), "Next · key G major · new chords");
  const keys = changeLabel({ kind: "notes", text: "keys new pattern" });
  assert.equal(nextCue("Together", [keys]), "Next · Together · new pattern on keys");
  assert.equal(changeLabel({ kind: "notes", text: "kick new pattern" }), "new pattern on kick");
  assert.equal(changeLabel({ kind: "notes", text: "keys ~A" }), "keys ~A");
  assert.equal(changeLabel({ kind: "sound", text: "keys gain 90→60" }), "keys gain 90→60");
  assert.equal(nextCue("Bridge", ["a", "b", "c", "d", "e"]), "Next · Bridge · a · b · c · d");
});

test("the tap counter can leave the default tempo after the formatter omits tempo=100", () => {
  const initial = exercise("tap-tempo");
  const hundred = formatTrack(check(withTempo(initial, 100)).track);
  assert.doesNotMatch(hundred, /\/tempo=/);
  assert.equal(check(withTempo(hundred, 120)).track.tempo, 120);
  assert.deepEqual(measureTaps([0, 600, 4000, 4500]), { bpm: 120, tempo: 120 });
  assert.equal(measureTaps([0, 2501]), null);
  assert.deepEqual(measureTaps([0, 2500]), { bpm: 24, tempo: 52 });
  assert.deepEqual(measureTaps([0, 250]), { bpm: 240, tempo: 200 });
  assert.equal(measureTaps([1, 1]), null);
});

test("a half BPM rounds up when the mean interval repeats", () => {
  assert.deepEqual(measureTaps([0, 500, 1000, 1600]), { bpm: 112.5, tempo: 113 });
});

test("only the last eight intervals count, and rounding and limiting apply to the score alone", () => {
  fc.assert(fc.property(
    fc.array(fc.integer({ min: 25, max: 2500 }), { minLength: 1, maxLength: 25 }),
    gaps => {
      const taps = gaps.reduce((t, gap) => [...t, t[t.length - 1]! + gap], [0]);
      const recent = gaps.slice(-8);
      const total = recent.reduce((sum, n) => sum + n, 0);
      // Add half an interval in the numerator before dividing. A rounded
      // floating-point average can sit just below a half-BPM boundary.
      const nearest = Math.floor((120000 * recent.length + total) / (2 * total));
      const measured = measureTaps(taps);
      assert.ok(measured && Math.abs(measured.bpm * total - 60000 * recent.length) < 1e-8);
      assert.equal(measured.tempo, Math.min(200, Math.max(52, nearest)));
    },
  ));
});

test("a second tempo edit replaces the first without changing the notes", () => {
  fc.assert(fc.property(
    fc.constantFrom(...MUSIC_STUDIO_SLUGS),
    fc.integer({ min: 52, max: 200 }), fc.integer({ min: 52, max: 200 }),
    (slug, a, b) => {
      const original = exercise(slug);
      const score = withTempo(formatTrack(check(withTempo(original, a)).track), b);
      assert.equal(check(score).track.tempo, b);
      assert.equal(score.split("/tempo=").length, 2);
      const performance = (s: string) => notes(s).map(({pitch, beat}) => [pitch, beat]);
      assert.deepEqual(performance(score), performance(original));
    },
  ), { numRuns: 45 });
});

test("First Light in the guide keeps its four bars and their notes at 90 BPM", () => {
  const guide = readFileSync(new URL("../../apps/web/music/open/docs.mjs", import.meta.url), "utf8");
  const score = /'(v19\.First-Light\/tempo=118\/[^']+)'/.exec(guide)![1]!;
  const places = (s: string) => notes(s).map(({ pitch, beat, lane }) => [pitch, beat, lane]);
  assert.equal(check(score).performance.sections[0].bars, 4);
  assert.deepEqual(places(score.replace("tempo=118", "tempo=90")), places(score));
});

test("each lesson opens one distinct, editable, finite score and includes it in Markdown", () => {
  assert.deepEqual([...bySlug.keys()], MUSIC_STUDIO_SLUGS);
  const scores = new Set<string>();
  for (const lesson of MUSIC_STUDIO_CATALOG) {
    const score = lesson.initialScore;
    assert.ok(!scores.has(score), lesson.slug);
    scores.add(score);
    assert.ok(bySlug.has(lesson.next) && lesson.next !== lesson.slug);
    assert.ok(renderMusicStudioMarkdown(lesson).includes(score));
    const address = new URL("/music/" + score, "https://vapor.town");
    assert.equal(musicDocument(address.pathname), "/music/play/");
    assert.equal(scoreFromAddress(address.pathname, address.hash), score);
    assert.equal(asScore(asLines(score)), score);
    assert.ok(notes(score).length >= 2);
    assert.equal(formatTrack(check(score).track), score);
    assert.ok(score.includes("/auto=off/"));
    const midi = trackMidi(check(score).performance);
    assert.equal(Buffer.from(midi).subarray(0, 4).toString("ascii"), "MThd");
  }
});

test("the circle closes, and every pair shares six pitch classes", () => {
  assert.equal(FIFTH_PAIRS.length, 12);
  const roots = new Set<number>();
  for (const [i, { to, score }] of FIFTH_PAIRS.entries()) {
    assert.equal(to, FIFTH_PAIRS[(i + 1) % 12]!.from);
    const events = notes(score);
    const scales = [0, 1].map(n => events.filter(e => e.section === n).map(e => e.pitch));
    for (const line of scales) assert.deepEqual(line.map(p => p - line[0]!), [0, 2, 4, 5, 7, 9, 11, 12]);
    const [a, b] = scales.map(line => new Set(line.map(p => p % 12)));
    assert.equal([...a!].filter(p => b!.has(p)).length, 6);
    roots.add(events[0]!.pitch % 12);
    assert.equal((events[8]!.pitch - events[0]!.pitch + 12) % 12, 7);
  }
  assert.equal(roots.size, 12);
});

test("the ear-training examples move the notes the text names", () => {
  const pitches = (slug: MusicStudioMode) => notes(exercise(slug)).map(e => e.pitch);
  const changes = (slug: MusicStudioMode) => {
    const p = pitches(slug);
    return p.slice(0, p.length / 2).flatMap((n, i) =>
      p[i + p.length / 2] === n ? [] : [[n, p[i + p.length / 2]]]);
  };
  assert.deepEqual(pitches("piano-roll"), [60, 64, 67, 72, 60, 64, 67, 72]);
  assert.deepEqual(pitches("midi-editor"), [60, 64, 67, 72]);
  assert.deepEqual(pitches("synth"), [69, 69]);
  assert.deepEqual(pitches("a-minor-pentatonic-scale"), [57, 60, 62, 64, 67, 64, 60]);
  assert.deepEqual(pitches("e-minor-pentatonic-scale").slice(0, 8), [64, 67, 69, 71, 74, 71, 69, 64]);
  assert.deepEqual(changes("e-minor-pentatonic-scale"), [[71, 72], [71, 72]]);
  assert.deepEqual(changes("dorian-scale"), [[70, 71]]);
  assert.deepEqual(changes("piano-chords"), [[64, 63]]);
  assert.deepEqual(changes("sad-chord-progressions"), [[55, 56]]);
  assert.deepEqual(changes("royal-road-chord-progression"), [[59, 60]]);
  assert.deepEqual(pitches("jazz-chord-progressions").slice(-6), [53, 60, 53, 59, 52, 59]);
  assert.deepEqual(notes(exercise("808-drum-machine")).filter(n => n.lane === "k").map(n => n.beat), [0, 2, 4, 5.5, 6]);
});

test("the edits in the lessons produce the changes a listener should hear", () => {
  function change(slug: MusicStudioMode, before: string, after: string) {
    const score = exercise(slug);
    assert.equal(score.split(before).length, 2, before);
    const changed = score.replace(before, after);
    assert.deepEqual(check(changed).warnings, []);
    return changed;
  }
  const roll = notes(exercise("piano-roll"));
  assert.deepEqual(roll.map(e => e.beat), [0, 1, 2, 3, 4, 4, 4, 4]);
  for (const rests of [1, 3]) {
    const chord = "C4+E4+G4+C5";
    const short = notes(change("piano-roll", chord, chord + ".".repeat(rests)));
    assert.deepEqual(short.map(e => [e.pitch, e.beat]), roll.map(e => [e.pitch, e.beat]));
    for (const [i, event] of roll.entries()) {
      assert.ok(event.d > 0);
      const expected = event.d / (i < 4 ? 1 : rests + 1);
      assert.ok(Math.abs(short[i]!.d - expected) < 1e-9);
    }
  }
  const pairs = change("piano-roll", "C4+E4+G4+C5", "C4+E4G4+C5");
  assert.deepEqual(notes(pairs).slice(-4).map(e => e.beat), [4, 4, 6, 6]);
  assert.equal(notes(change("midi-editor", "C5", "B4")).at(-1)?.pitch, 71);
  for (const sound of ["square", "sine"]) {
    const timbre = change("synth", "bright:saw", "bright:" + sound);
    assert.deepEqual(notes(timbre).map(e => e.pitch), [69, 69]);
  }
  const kicks = change("808-drum-machine", "x..xx...", "x.x.x...");
  assert.deepEqual(notes(kicks).filter(e => e.lane === "k").map(e => e.beat), [0, 2, 4, 5, 6]);
  const hats = change("808-drum-machine", "h:xxxxxxxx", "h:x.x.x.x.");
  assert.deepEqual(notes(hats).filter(e => e.lane === "h").map(e => e.beat), [0, 1, 2, 3, 4, 5, 6, 7]);
  const diatonic = notes(change("dorian-scale", "Bb4", "B4")).map(e => e.pitch);
  assert.deepEqual(diatonic.slice(0, 8), diatonic.slice(8));
  for (const [note, pitch] of [["A3-", 57], ["A4-", 69]] as const) {
    assert.equal(notes(change("a-minor-pentatonic-scale", "..", note)).at(-1)?.pitch, pitch);
  }
  const melody = change("major-pentatonic-scale", "G3A3B3D4E4G4--", "G3B3D4A3E4G4--");
  assert.deepEqual(notes(melody).slice(-6).map(e => e.pitch), [55, 59, 62, 57, 64, 67]);
  const seventh = change("piano-chords", "chords:Cm", "chords:Cm7") + "+Bb4";
  assert.deepEqual(notes(seventh).slice(-4).map(e => e.pitch), [60, 63, 67, 70]);
  assert.equal(check(change("piano-scales", "tempo=76", "tempo=60")).track.tempo, 60);
  const inside = notes(change("jazz-chord-progressions", ",E3+B3", ",F3+B3"));
  assert.deepEqual(inside.slice(-4).map(e => e.pitch), [53, 59, 53, 59]);
});
