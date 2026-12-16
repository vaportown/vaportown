// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { check, divisionBeats, parseTrack, perform, render } from "vapor-music";

// content:verify compares the installed skill, the pinned sources, and the
// published download. Interpret the package's examples without running its text.
const installed = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const root = dirname(installed.resolve("vapor-music/package.json"));
const skill = readFileSync(join(root, "skill/SKILL.md"), "utf8");

function instruction(start: string) {
  const lines = skill.split(/\r?\n/).filter((line) => line.startsWith(start));
  assert.equal(lines.length, 1, "Expected one skill instruction starting with " + start);
  return lines[0]!;
}

function readScore(text: string) {
  assert.deepEqual(check(text).warnings, []);
  return parseTrack(text);
}

it("reads the echo divisions and mixer settings printed in the Music skill", () => {
  const line = instruction("- **Buses** include ");
  const settings = Array.from(line.matchAll(/`([^`]+)`/g), (match) => match[1]);
  const [space, echo, times, glue, pump] = settings;
  assert.equal(times, "4 8 8d 8t 16");
  assert.deepEqual(times.split(" ").map(divisionBeats), [1, .5, .75, 1 / 3, .25]);
  const track = (master: string) => readScore([
    "v19.Bus", space, echo, master, "keys:epiano", "A=bars:1;chords:C;keys:x---", "form=A",
  ].join("/"));
  const first = track(glue!);
  assert.deepEqual(first.warnings, []);
  assert.deepEqual(first.space, [{ name: "hall", args: [] }, { name: "decay", args: ["34"] }]);
  assert.deepEqual(first.echo, [{ name: "8d", args: [] }, { name: "fb", args: ["40"] }]);
  assert.deepEqual(first.master, [{ name: "tape", args: ["25"] }, { name: "glue", args: ["40"] }]);
  const dip = track(pump!);
  assert.deepEqual(dip.warnings, []);
  assert.deepEqual(dip.master, [{ name: "pump", args: ["55"] }, { name: "recover", args: ["130"] }]);
  assert.match(line, /first 8 ms of each kick through, then ducks the mix\./);
  assert.match(line, /130 ms after the kick starts\. Use `pump` 0–100 and `recover` 45–1600 ms\./);
});

it("hears the skill's master setting on a kick and leaves a hi-hat alone", () => {
  const setting = instruction("- **Buses** include ").match(/`(master=pump\d+\.recover\d+)`/)?.[1];
  assert.ok(setting);
  const rate = 16000;
  function mix(lane: "k" | "h", master: string) {
    const score = readScore([
      "v19.Bus", "tempo=120", "human=0", master + ".glue0.sat0", "d:k909", "a:sub",
      "A=chords:C;d." + lane + ":.x......;a:1---",
    ].join("/"));
    return render(score, { rate, tail: 0 });
  }
  const wet = mix("k", setting), dry = mix("k", "master=pump0");
  const hat = mix("h", setting), control = mix("h", "master=pump0");
  // The kick is a quarter of a second into a sustained bass note.
  const at = (ms: number) => Math.round((.25 + ms / 1000) * rate);
  for (const channel of ["left", "right"] as const) {
    const level = (signal: Float32Array, ms: number) => Math.hypot(...signal.subarray(at(ms), at(ms + 4)));
    const ratio = (ms: number) => level(wet[channel], ms) / level(dry[channel], ms);
    assert.deepEqual(wet[channel].subarray(at(0), at(8)), dry[channel].subarray(at(0), at(8)));
    assert.ok(ratio(12) < 1);
    assert.ok(ratio(40) < .75 && ratio(40) > .4);
    // Filters after the gain stage retain a small tail.
    assert.ok(Math.abs(ratio(130) - 1) < .02);
    assert.ok(level(hat[channel], 40) > 0);
    assert.ok(hat[channel].every((value, i) => value === control[channel][i]));
  }
});

function play(form: string[], tempo: number, meter?: number) {
  const score = ["v19.Duration", "auto=off", "tempo=" + tempo, "keys:epiano"];
  if (meter !== undefined) score.push("meter=" + meter + ".4");
  for (const name of new Set(form)) {
    score.push(name + "=bars:4;chords:C;keys:x---" + (name === "Out" ? ";into:fade" : ""));
  }
  score.push("form=" + form.join("."));
  const track = readScore(score.join("/"));
  assert.deepEqual(track.warnings, []);
  assert.deepEqual(track.form, form);
  const result = perform(track);
  assert.deepEqual(result.warnings, []);
  assert.ok(Array.isArray(result.sections));
  assert.equal(result.sections.length, form.length);
  assert.equal(result.sections.at(-1)?.into, "fade");
  assert.equal(result.sections.at(-1)?.end, result.seconds);
  assert.equal(typeof result.seconds, "number");
  return result;
}

it("keeps the ten-entry example separate from the sixteen-scene duration", () => {
  const line = instruction("5. Set `form=");
  const example = /^5\. Set `form=([A-Za-z.]+)` and end with `into:fade`\. At (\d+) bpm in 4\/4, these (\d+) four-bar scenes last (\d+) seconds\. A longer form with (\d+) four-bar scenes lasts (\d+) seconds\.$/.exec(line);
  assert.ok(example, line);
  const [, sequence, bpm, shortCount, shortSeconds, count, seconds] = example;
  const form = sequence!.split(".");
  assert.equal(form.length, Number(shortCount));
  assert.deepEqual([bpm, shortCount, shortSeconds, count, seconds].map(Number), [120, 10, 80, 16, 128]);
  // The downloadable link uses the same form at 119 bpm.
  const url = instruction("https://vapor.town/music/v19.Glass-Hours/");
  function fromLink(link: string, tempo: number) {
    const track = readScore(link);
    assert.deepEqual(track.warnings, []);
    assert.deepEqual(track.form, form);
    assert.equal(track.tempo, tempo);
    const score = perform(track);
    assert.deepEqual(score.warnings, []);
    assert.ok(Array.isArray(score.sections));
    assert.ok(score.sections.every((s) => s.bars === 4 && s.tempo === tempo));
    assert.equal(score.sections.at(-1)?.into, "fade");
    assert.equal(score.beats, 160);
    return Number(score.seconds);
  }
  assert.ok(Math.abs(fromLink(url, 119) - 160 * 60 / 119) < 1e-9);
  assert.equal(fromLink(url.replace("/tempo=119/", "/tempo=" + bpm + "/"), Number(bpm)), Number(shortSeconds));
  const longer = play([...Array(Number(count) - 1).fill("A"), "Out"], Number(bpm));
  assert.deepEqual([longer.beats, longer.seconds], [256, Number(seconds)]);
});

it("counts repeated four-bar scenes at other tempos and meters", () => {
  fc.assert(fc.property(fc.integer({ min: 2, max: 20 }), fc.integer({ min: 60, max: 180 }),
    fc.constantFrom(3, 4), (scenes, tempo, meter) => {
      const result = play([...Array(scenes - 1).fill("A"), "Out"], tempo, meter);
      const beats = scenes * 4 * meter;
      assert.equal(result.beats, beats);
      assert.ok(Math.abs(Number(result.seconds) - beats * 60 / tempo) < 1e-9);
    }), { seed: 1701, numRuns: 48 });
});
