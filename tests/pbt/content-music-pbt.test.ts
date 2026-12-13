// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The score engine ships this entry as JavaScript.
import { check, render } from "vapor-music";
// @ts-expect-error The browser scheduler ships this entry as JavaScript.
import { createPlayback } from "vapor-music/play";

const article = readFileSync(new URL("../../apps/web/src/data/blog/post-audio.tsx", import.meta.url), "utf8");
const score = "v19.First-Light/tempo=120/key=Am/drums:k909/bass:sub/keys:epiano/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs";

test("First Light keeps four bars through tempo and drum changes", () => {
  for (const tempo of [118, 120, 128]) {
    for (const pattern of ["~house", "~deep"]) {
      const { performance, warnings } = check(score.replace("120", String(tempo)).replace("~house", pattern));
      assert.deepEqual(warnings, []);
      assert.equal(performance.beats, 16);
      assert.equal(performance.sections[0].bars, 4);
      assert.equal(performance.seconds.toFixed(2), (16 * 60 / tempo).toFixed(2));
      const part = (i: number) => performance.events.filter((e: { part: number }) => e.part === i);
      assert.deepEqual([0, 1, 2].map(i => part(i).length), [pattern === "~house" ? 88 : 108, 16, 42]);
      assert.deepEqual(part(2).slice(0, 4).map((e: { pitch: number }) => e.pitch), [60, 64, 71, 67]);
    }
  }
});

test("the eight-second phrase has four seconds of rendered tail", () => {
  assert.ok(article.includes(score));
  const { left, right, rate } = render(score);
  assert.deepEqual([left.length, right.length, rate], [529200, 529200, 44100]);
  assert.ok(left.subarray(8 * rate).some((value: number) => Math.abs(value) > 0.001));
});

// Supply the clock and the two channels. The released player determines when
// to start each buffer. No hardware output, real worker, or wall-clock delay.
async function starts(clock: number, timed: boolean) {
  const times: number[] = [];
  let id = -1;
  const worker = {
    onmessage: (_event: unknown) => {},
    postMessage: (m: { type: string; id: number }) => { if (m.type === "load") id = m.id; },
    terminate() {},
  };
  const context = {
    state: "running",
    currentTime: 29.94,
    createGain: () => ({ connect() {}, disconnect() {} }),
    createBuffer: () => ({ getChannelData: () => new Float32Array(1) }),
    createBufferSource: () => ({ connect() {}, start: (at: number) => times.push(at), stop() {} }),
  };
  const playback = createPlayback({ worker, context });
  const send = (at: number) => worker.onmessage({
    data: { type: "chunk", id, at, left: new Float32Array(1), right: new Float32Array(1) },
  });
  try {
    playback.load(score, 12);
    await playback.play(timed ? 30 : undefined);
    send(12);
    context.currentTime = clock;
    send(14);
    send(16);
    return times.map(t => Math.round(t * 1000));
  } finally {
    playback.dispose();
  }
}

test("the three published clock readings shift later buffers by the same amount", async () => {
  for (const [ready, shift] of [[31950, 0], [31995, 25], [32020, 50]] as const) {
    const target = 32000 + shift;
    assert.ok(article.includes(`| ${(ready / 1000).toFixed(3)} s | 32.000 s | ${(target / 1000).toFixed(3)} s | ${shift} ms |`));
    assert.deepEqual(await starts(ready / 1000, false), [30000, target, target + 2000]);
  }
});

test("an explicitly timed start has a separate lead-time rule", async () => {
  await fc.assert(fc.asyncProperty(fc.integer({ min: -100, max: 100 }), fc.boolean(), async (lead, timed) => {
    const ready = 32000 - lead;
    const target = lead < (timed ? 0 : 10) ? ready + 30 : 32000;
    assert.deepEqual(await starts(ready / 1000, timed), [30000, target, target + 2000]);
  }));
});
