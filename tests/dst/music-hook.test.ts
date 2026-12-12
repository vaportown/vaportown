// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {check, emmaWords, formatTrack} from 'vapor-music';
import {editableHooks, hookTrack, previewTrack, updateHook} from '../../apps/web/music/open/hook-score.mjs';

type Section = {name: string; bars: number; playing: string[]};
type Event = {word?: string; section: number};
type Score = {track: Record<string, unknown>; performance: {sections: Section[]; events: Event[]}; warnings: string[]};

function session(seed: number) {
  function pick<T>(list: readonly T[]) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return list[Math.floor(seed / 2 ** 32 * list.length)]!;
  }
  const start = 'v19.Chain/human=100/drums:k909/A=drums:~four/B=A;drums:xx,x/C=B;drums:~techno;key:Dm' +
    '/D=C;drums.k:x,x,x/E=A;bars:6/F=E;bars:.;drums:~half/Unused=A/form=A.B.C.D.E.F.A';
  let score = check(start) as Score;
  const trace: string[] = [];
  const expected: {name: string; word: string; id: string}[] = [];
  for (let turn = 0; turn < 24; turn++) {
    const name = pick(['A', 'B', 'C', 'D', 'E', 'F']), word = pick(emmaWords);
    const steps = Array(16).fill(null);
    steps[turn % 16] = {word, degree: turn % 8 + 1, span: 3, glide: false};
    const pattern = {steps, register: 'tenor', bend: 3, drive: 50, flip: 20, port: 80, space: 10};
    const saved = formatTrack(score.track);
    const preview = previewTrack(score, name, pattern);
    assert.equal(formatTrack(score.track), saved);
    if (turn % 5 === 0) {
      // A stale selection after the form changes must not insert an inaudible part.
      assert.throws(() => hookTrack(score, 'Unused', pattern), RangeError);
      assert.throws(() => previewTrack(score, 'Missing', pattern), RangeError);
    } else if (turn % 7 === 0) {
      assert.throws(() => hookTrack(score, name, {...pattern, steps: Array(16).fill(null)}), RangeError);
    } else if (turn % 3 === 0) {
      const target = pick(expected);
      const after = formatTrack(updateHook(score, target.id, target.name, pattern));
      // Back restores the saved URL. The next edit must work with that score alone.
      const back = check(saved) as Score;
      const reopened = editableHooks(back, emmaWords)[expected.indexOf(target)];
      assert.equal(reopened.pattern.steps.find(Boolean).word, target.word);
      assert.equal(formatTrack(updateHook(back, reopened.id, reopened.scene, pattern)), after);
      target.word = word;
      score = check(after) as Score;
    } else {
      const after = hookTrack(score, name, pattern);
      expected.push({name, word, id: after.parts.at(-1).id});
      score = check(formatTrack(after)) as Score;
    }
    // Reopen the score after every change, including a rejected edit.
    trace.push(formatTrack(score.track));
    if (turn % 5 === 0 || turn % 7 === 0) assert.equal(trace.at(-1), saved);
    score = check(trace.at(-1)!) as Score;
    assert.deepEqual(score.warnings, []);
    const layers = editableHooks(score, emmaWords);
    assert.equal(layers.length, expected.length);
    for (const [i, layer] of layers.entries()) {
      assert.deepEqual({name: layer.scene, word: layer.pattern.steps.find(Boolean).word, id: layer.id}, expected[i]);
    }
    assert.deepEqual(score.performance.sections.map(s => s.bars), [4, 2, 4, 3, 6, 4, 4]);
    for (const [i, section] of score.performance.sections.entries()) {
      const voices = expected.filter(hook => hook.name === section.name);
      assert.deepEqual(section.playing, ['drums', ...voices.map(hook => hook.id)]);
      const heard = score.performance.events.filter(e => e.word && e.section === i).map(e => e.word).sort();
      assert.deepEqual(heard, Array(section.bars).fill(voices.map(hook => hook.word)).flat().sort());
    }
    // A delayed audition uses its own voice, even after other hooks have been saved.
    const audition = check(formatTrack(preview)) as Score;
    assert.deepEqual(audition.performance.events.map(e => e.word), [word]);
  }
  return trace;
}

test('adding, updating, and reopening hooks preserves the lengths of inherited grooves', () => {
  const seed = Number(process.env.DST_SEED ?? 173);
  assert.deepEqual(session(seed), session(seed));
});
