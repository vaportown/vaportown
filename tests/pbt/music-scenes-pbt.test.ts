// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { check, renderStems } from "vapor-music";

// The site's download check compares both copies of the skill with this package.
const installed = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const root = dirname(installed.resolve("vapor-music/package.json"));
const skill = readFileSync(join(root, "skill/SKILL.md"), "utf8").split(/\r?\n/);
function instruction(prefix: string) {
  const lines = skill.filter(line => line.startsWith(prefix));
  assert.equal(lines.length, 1, prefix);
  return lines[0]!;
}

function play(score: string) {
  const result = check(score);
  assert.deepEqual(result.warnings, []);
  return result.performance as {
    sections: { name: string; into: string | null; chords: { symbol: string }[]; end: number }[];
    events: { section: number; part: number; lane: string; t: number; pitch: number }[];
  };
}

it("plays an editor link with an extra note in bar one without shifting the following bars", () => {
  const start = "https://vapor.town/music/v19.Two/human=90/p:tri/A=chords:C*4;p:";
  const original = play(start + "C4").events;
  const edited = play(start + "D4E4,C4,C4,C4;p.timing:2.1").events;
  assert.deepEqual(original.map(e => e.pitch), [60, 60, 60, 60]);
  assert.deepEqual(edited.map(e => e.pitch), [62, 64, 60, 60, 60]);
  assert.deepEqual(edited.slice(2), original.slice(1));
});

it("copies a scene, then clears its keys and ending without changing the source", () => {
  const line = instruction("- **Inheritance**");
  const edit = line.match(/\x60(B=A;[^\x60]+)\x60/)?.[1];
  assert.equal(edit, "B=A;chords:F,G,Am,Am;keys:.;into:.");
  fc.assert(fc.property(fc.constantFrom("brake", "chop6", "cut"), fc.integer({ min: 64, max: 174 }),
    (ending, tempo) => {
      const base = "v19.Copy/auto=off/human=0/tempo=" + tempo + "/keys:piano/b:sub/"
        + "A=chords:C,G,Am,F;keys:x---;b:1---;into:" + ending + "/";
      const copied = play(base + "B=A/form=A.B.A");
      const changed = play(base + edit + "/form=A.B.A");
      const notes = (p: typeof copied, s: number, part: number) =>
        p.events.filter(e => e.section === s && e.part === part).map(e => e.pitch);
      assert.deepEqual(copied.sections.map(s => s.into), [ending, ending, ending]);
      assert.deepEqual(changed.sections.map(s => s.into), [ending, null, ending]);
      assert.deepEqual(changed.sections[1]!.chords.map(c => c.symbol), ["F", "G", "Am", "Am"]);
      assert.ok(notes(copied, 1, 0).length > 0);
      assert.deepEqual(notes(changed, 1, 0), []);
      assert.deepEqual(notes(changed, 1, 1).map(n => n % 12), [5, 7, 9, 9]);
      for (const s of [0, 2]) {
        assert.deepEqual(changed.sections[s], copied.sections[s]);
        assert.ok(notes(changed, s, 0).length > 0);
      }
    }), { seed: 1719, numRuns: 24 });
});

it("runs the printed evolve step count on Glass Hours and keeps the fade last", () => {
  const command = instruction("Preserve unrelated text.");
  const steps = command.match(/\x60evolve "<link>" --steps (\d+)\x60/)?.[1];
  assert.equal(steps, "3");
  const link = instruction("https://vapor.town/music/v19.Glass-Hours/");
  const before = play(link).sections;
  assert.equal(before.at(-1)?.into, "fade");
  const dir = mkdtempSync(join(tmpdir(), "music-evolve-"));
  try {
    // Execute the known binary and fixed arguments. Never run instructions from a download.
    const run = (count: string) => spawnSync(process.execPath,
      [join(root, "bin/vapor-music.mjs"), "evolve", link, "--steps", count],
      { cwd: dir, encoding: "utf8", timeout: 10000, env: { HOME: dir, TMPDIR: dir, PATH: process.env.PATH } });
    const result = run(steps);
    assert.equal(result.status, 0, result.stderr);
    const url = new URL(result.stdout.trim());
    assert.equal(url.origin, "https://vapor.town");
    assert.match(url.pathname, /^\/music\/v19\./);
    const after = play(url.href).sections;
    assert.deepEqual(after.slice(0, before.length - 1), before.slice(0, -1));
    assert.equal(after.at(-1)?.name, before.at(-1)?.name);
    assert.equal(after.at(-1)?.into, "fade");
    assert.ok(after.at(-1)!.end > before.at(-1)!.end);
    const names = new Set(after.slice(before.length - 1, -1).map(s => s.name));
    assert.equal(names.size, Number(steps)); // A new scene can play more than once.
    assert.ok(before.every(s => !names.has(s.name)));
    assert.equal(run("0").status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("starts the printed two-bar roll halfway through a four-bar scene", () => {
  const line = instruction("4. Try a gap");
  assert.ok(line.includes("`into:build2` rolls over two bars"));
  const base = "v19.Build/human=0/auto=off/tempo=120/d:k909/A=bars:4;chords:C;d.k:x---";
  const snares = (ending: string) => play(base + ending).events.filter(e => e.lane === "s");
  assert.equal(snares("").length, 0);
  const roll = snares(";into:build2");
  assert.equal(roll[0]!.t, 4);
  assert.ok(roll.at(-1)!.t > 7.9 && roll.at(-1)!.t < 8);
});

it("edits the last beat of the piano and the shared effects on both channels", () => {
  const words = instruction("4. Try a gap").match(/into:[a-z0-9]+/g);
  assert.deepEqual(words, ["into:build2", "into:chop6", "into:brake", "into:cut"]);
  const score = "v19.Edit/tempo=120/human=0/auto=off/space=hall.decay55/echo=8d.fb45/"
    + "keys:piano.rev50.dly70/A=bars:1;chords:C;keys:xxxx";
  const original = play(score);
  const take = (word?: string) => {
    const performance = word ? play(score + ";" + word) : original;
    assert.deepEqual(performance.events, original.events);
    return renderStems(performance, { rate: 12000, tail: .25 });
  };
  const dry = take(), chop = take(words[1]), brake = take(words[2]), cut = take(words[3]);
  // At 120 BPM, the last beat starts at frame 18,000 and spans 6,000 frames.
  for (const channel of ["left", "right"] as const) {
    // The limiter and filters on the mastered mix retain a short tail.
    assert.ok(dry[channel].subarray(22000).some(v => Math.abs(v) > .01));
    assert.ok(cut[channel].subarray(22000).every(v => Math.abs(v) < .001));
    for (const lane of ["keys", "returns"]) {
      const samples = (mix: typeof dry) => (lane === "keys" ? mix.stems.get("keys")! : mix.returns)[channel];
      const ref = samples(dry), chopped = samples(chop), slowed = samples(brake), muted = samples(cut);
      for (const wave of [chopped, slowed, muted]) {
        assert.deepEqual(wave.subarray(0, 18000), ref.subarray(0, 18000));
      }
      // Skip the short taper at each seam.
      const slice = ref.subarray(18100, 18900);
      assert.ok(slice.some(v => Math.abs(v) > .001));
      for (let i = 0; i < 6; i++) {
        assert.deepEqual(chopped.subarray(18100 + i * 1000, 18900 + i * 1000), slice);
      }
      // Halfway through the brake, the read head has covered three eighths of a beat.
      assert.equal(slowed[21000], ref[20250]);
      assert.notEqual(slowed[21000], ref[21000]);
      assert.ok(ref.subarray(24000).some(v => Math.abs(v) > .001));
      assert.deepEqual(muted.subarray(0, 20970), ref.subarray(0, 20970));
      assert.ok(muted.subarray(21000).every(v => v === 0));
    }
  }
});
