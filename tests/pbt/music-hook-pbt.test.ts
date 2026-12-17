// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import fc from 'fast-check';
import {check, formatTrack} from 'vapor-music';
import {editableHooks, hookClip, hookTrack, previewTrack, updateHook} from '../../apps/web/music/open/hook-score.mjs';

const hit = fc.record({
  tone: fc.constantFrom('Pluck', 'Sine', 'Saw'), degree: fc.integer({min: 1, max: 8}),
  span: fc.integer({min: 1, max: 16}), glide: fc.boolean(),
});
const percent = fc.integer({min: 0, max: 100});
const registers = {low: 50, mid: 62, high: 74};
const pattern = fc.record({
  steps: fc.array(fc.option(hit, {freq: 2}), {minLength: 16, maxLength: 16}).filter(steps => steps.some(Boolean)),
  register: fc.constantFrom('low', 'mid', 'high'), port: fc.integer({min: 0, max: 240}),
  bend: fc.integer({min: -12, max: 12}), drive: percent, warp: percent, fold: percent, lift: percent, ring: percent, space: percent,
});

test('a 16-step hook holds only to the next attack or the bar line', () => {
  fc.assert(fc.property(pattern, draft => {
    const tokens = hookClip(draft).match(/p?[1-8]|[.-]/g);
    assert.equal(tokens.length, 16);
    for (let i = 0; i < 16; i++) {
      const step = draft.steps[i];
      if (step) assert.equal(tokens[i], (step.glide ? 'p' : '') + step.degree);
      else {
        const last = draft.steps.slice(0, i).findLastIndex(Boolean);
        assert.equal(tokens[i], last >= 0 && draft.steps[last]!.span > i - last ? '-' : '.');
      }
    }
  }));
});

type Note = {part: number; section: number; word?: string; pitch: number; beat: number; t: number; d: number; vel: number; glideFrom?: number};
type Scene = {name: string; bars: number; start: number; startBeat: number; beatsPerBar: number; key: unknown; tempo: number; chords: unknown[]; playing: string[]};
type Score = {track: Record<string, unknown>; warnings: string[]; performance: {sections: Scene[]; events: Note[]; parts: {id: string}[]}};
function read(text: string) {
  const score = check(text) as Score;
  assert.deepEqual(score.warnings, []);
  return score;
}

// The final transition can create a hidden part. Compare by instrument seat.
const notes = ({performance}: Score) => performance.events.filter(e => !performance.parts[e.part]!.id.startsWith('hook3')).map(e => ({...e, part: performance.parts[e.part]!.id}));

test('the preview follows local meter, inherited rubato, and legato across the bar line', () => {
  const source = read('v19.Three/tempo=120/p:piano/A=chords:C,C;bars.meter:3.4;tempo.rubato:-60_40,40_-60;p:C4/B=A/C=B;bars.meter:.;tempo.rubato:./form=A.B.C');
  const steps = Array(16).fill(null);
  // Reduced from seed -1023559312. The held tail only joins when another bar follows.
  steps[0] = {tone: 'Saw', degree: 1, span: 1, glide: true};
  steps[8] = {tone: 'Sine', degree: 3, span: 1, glide: false};
  steps[11] = {tone: 'Saw', degree: 5, span: 5, glide: false};
  const draft = {steps, register: 'low', port: 60, bend: 0, drive: 0, warp: 0, fold: 0, lift: 0, ring: 0, space: 0};
  for (const name of ['A', 'B', 'C']) {
    const preview = read(formatTrack(previewTrack(source, name, draft)));
    const section = preview.performance.sections[0]!;
    const actual = read(formatTrack(hookTrack(source, name, draft)));
    const index = actual.performance.sections.findIndex(s => s.name === name);
    const applied = actual.performance.events.filter(e => e.section === index && actual.performance.parts[e.part]!.id.startsWith('hook'));
    const notes = preview.performance.events;
    assert.equal(section.beatsPerBar, name === 'C' ? 4 : 3);
    assert.equal(notes.length, 6);
    assert.ok(Math.abs(notes[1]!.t - (name === 'C' ? 1 : .74)) < 1e-8);
    assert.ok(Math.abs(notes[4]!.t - (name === 'C' ? 3 : 2.24)) < 1e-8);
    assert.equal(notes[3]!.glideFrom, notes[2]!.pitch);
    assert.ok(Math.abs(notes[2]!.t + notes[2]!.d - notes[3]!.t) < 1e-8);
    assert.ok(notes[5]!.t + notes[5]!.d < 2 * notes[3]!.t);
    for (const [i, note] of notes.entries()) {
      assert.ok(Math.abs(applied[i]!.t - actual.performance.sections[index]!.start - note.t) < 1e-8);
      assert.ok(Math.abs(applied[i]!.d - note.d) < 1e-8);
    }
  }
});

test('applying a hook changes only its scene and matches the preview in every bar of every occurrence', () => {
  fc.assert(fc.property(pattern, fc.constantFrom('A', 'B', 'C', 'D'), fc.constantFrom('4.4', '3.4', '6.8'),
    fc.integer({min: 50, max: 80}), (draft, name, meter, swing) => {
      const source = read('v19.Turn/tempo=130/key=F.dor/seed=371/human=72/space=hall/echo=8d.fb33/shuffle=' + swing +
        '/meter=' + meter + '/drums:k909/hook:piano/hook2:b808' +
        '/A=chords:Fm9,Abmaj7,Dbmaj7,Eb;drums:~techno;hook:x-xx;hook2:R11-1;tempo:156;key:Fm;energy:65' +
        '/B=A;key:E.phr;tempo:174;bars:2/C=B;key:.;tempo:.;energy:./D=C;drums:~trap;into:crash.rise/form=A.B.C.B.D.A');
      const original = formatTrack(source.track);
      const text = formatTrack(hookTrack(source, name, draft));
      const result = read(text);
      const previewSource = previewTrack(source, name, draft);
      const preview = read(formatTrack(previewSource));
      assert.equal(formatTrack(source.track), original);
      assert.equal(formatTrack(result.track), text);
      assert.equal(new URL('https://vapor.town/music/' + text).pathname, '/music/' + text);
      assert.deepEqual(notes(result), notes(source));
      const names = {Pluck: 'hook3p', Sine: 'hook3i', Saw: 'hook3s'};
      const parts = draft.steps.flatMap(s => s ? [names[s.tone]] : []);
      assert.deepEqual(preview.performance.parts.map(p => p.id).sort(), [...new Set(parts)].sort());
      assert.doesNotMatch(text, /emma|words=/);
      assert.equal(preview.performance.sections.length, 1);
      assert.equal(preview.performance.sections[0]!.bars, source.performance.sections.find(s => s.name === name)!.bars);
      for (const setting of ['meter', 'swing', 'space', 'echo', 'master']) assert.deepEqual(previewSource[setting], source.track[setting]);
      const grid = draft.steps.flatMap((step, i) => step ? [i] : []);
      for (const id of new Set(parts)) {
        const part = text.split('/').find(clause => clause.startsWith(id + ':'))!;
        assert.ok(part.includes('.reg' + registers[draft.register] + '.human0.'));
        assert.ok(part.includes('.warp' + draft.warp + '.'));
        assert.ok(formatTrack(preview.track).split('/').includes(part));
      }

      assert.equal(result.performance.sections.length, source.performance.sections.length);
      for (const [index, section] of result.performance.sections.entries()) {
        const before = source.performance.sections[index]!;
        for (const key of ['name', 'bars', 'start', 'startBeat', 'tempo', 'key', 'chords'] as const) assert.deepEqual(section[key], before[key]);
        const added = result.performance.events.filter(e => result.performance.parts[e.part]!.id.startsWith('hook3') && e.section === index);
        assert.equal(section.playing.some(id => id.startsWith('hook3')), section.name === name);
        if (section.name !== name) { assert.equal(added.length, 0); continue; }
        assert.deepEqual(preview.track.key, section.key);
        assert.equal(preview.track.tempo, section.tempo);
        assert.deepEqual(added.map(e => result.performance.parts[e.part]!.id), Array(section.bars).fill(parts).flat());
        assert.deepEqual(preview.performance.events.map(e => preview.performance.parts[e.part]!.id), Array(section.bars).fill(parts).flat());
        for (const [i, note] of preview.performance.events.entries()) {
          const actual = added[i]!;
          const bar = Math.floor(i / grid.length);
          assert.equal(note.beat, (bar + grid[i % grid.length]! / 16) * section.beatsPerBar);
          assert.equal(actual.pitch, note.pitch);
          assert.equal(actual.glideFrom, note.glideFrom);
          assert.equal(actual.vel, note.vel);
          assert.ok(Math.abs(actual.t - section.start - note.t) < 1e-8);
          assert.ok(Math.abs(actual.d - note.d) < 1e-8);
        }
      }
    }), {numRuns: 48});
});

test('reopening and changing one layer keeps every other part and field in place', () => {
  fc.assert(fc.property(pattern, pattern, pattern, (a, b, revised) => {
    const source = read('v19.Layers/drums:kit/A=drums:~four/B=A;drums:xx,x/C=B;drums:~techno/form=A.C.B.A');
    const add = (score: Score, scene: string, draft: typeof a) => read(formatTrack(hookTrack(score, scene, draft)));
    const write = (first: typeof a) => add(add(add(source, 'A', first), 'C', b), 'A', a);
    const layered = write(a), saved = formatTrack(layered.track);
    const hooks: {id: string; scene: string; pattern: typeof a}[] = editableHooks(layered);
    assert.deepEqual(hooks.map(({id, scene}) => [id, scene]), [['hook', 'A'], ['hook2', 'C'], ['hook3', 'A']]);
    for (const [i, {id, scene, pattern: recovered}] of hooks.entries()) {
      const draft = i === 1 ? b : a;
      assert.equal(hookClip(recovered), hookClip(draft));
      assert.deepEqual(recovered, {...draft, steps: draft.steps.map((hit, j) => {
        if (!hit) return null;
        const next = draft.steps.findIndex((note, k) => k > j && !!note);
        return {...hit, span: Math.min(hit.span, (next < 0 ? 16 : next) - j)};
      })});
      assert.equal(formatTrack(updateHook(layered, id, scene, recovered)), saved);
    }
    assert.equal(formatTrack(updateHook(layered, 'hook', 'A', revised)), formatTrack(write(revised).track));
    assert.equal(formatTrack(layered.track), saved);
    assert.throws(() => updateHook(layered, 'hook', 'B', revised), RangeError);
  }), {numRuns: 30});
});

test('the grid declines custom instrument settings, notation, and references it cannot reproduce', () => {
  const draft = {steps: Array(16).fill(null), register: 'mid', port: 90, bend: -3, drive: 9, warp: 50, fold: 13, lift: 31, ring: 8, space: 25};
  draft.steps[0] = {degree: 3, span: 2, tone: 'Pluck', glide: true};
  const clean = formatTrack(hookTrack(read('v19.Manual/a:piano/A=chords:F;a:x/B=A/C=B'), 'A', draft));
  assert.equal(editableHooks(read(clean)).length, 1);
  assert.deepEqual(editableHooks(read(clean.replace('hookp:pluck', 'hookp:blip'))), []);
  assert.deepEqual(editableHooks(read('v19.Old/hook:emma.words=go/A=chords:Em;hook:1-..')), []);
  const custom = read(clean.replace('.drive9', '.drive9.pan30'));
  const mixed = read(formatTrack(hookTrack(custom, 'C', draft)));
  const layers = editableHooks(mixed);
  assert.equal(layers.length, 1);
  assert.equal(layers[0].id, 'hook2');
  const next = {...draft, warp: 0};
  assert.equal(formatTrack(updateHook(mixed, 'hook2', 'C', next)), formatTrack(hookTrack(custom, 'C', next)));

  for (const [from, to] of [
    ['.drive9', '.drive9.pan30'], ['.drive9', '.drive9.drive9'], ['.dly13', '.dly14'], ['.reg62', '.reg63'],
    ['.bend-3', '.bend-13'], ['.port90', '.port241'], ['.warp50', '.warp50~80'], ['.rev25', '.rev101'], ['.ring8_620', '.ring8_590'], ['.lift31', '.lift201'],
    ['.frame=k', '.frame=r'], ['p3-', 'p3-.'], ['p3-', 'ap3-'], ['p3-', 'p9-'],
    ['p3-', '-p3'], ['p3-', 'p3-,p3-'], [';hookp:/', '/'], [';hookp:/', ';hookp:./'],
    ['/C=B', '/C=B;hookp:1...'], ['/C=B', '/C=B;hookp.rev:10'], ['/C=B', '/C=B;hookp:'],
    ['/B=A', ';hookp:1.../B=A'], ['/B=A', '/B=A;hookp:'], ['/C=B', '/C=B/form=B.C'],
  ] as const) {
    assert.ok(clean.includes(from));
    const manual = read(clean.replace(from, to));
    assert.deepEqual(editableHooks(manual), [], to);
    assert.throws(() => updateHook(manual, 'hook', 'A', draft), RangeError, to);
  }
});

test('changing synth ends a hold and manual collisions cannot be overwritten by the grid', () => {
  const draft = {steps: Array(16).fill(null), register: 'mid', port: 90, bend: -3, drive: 9, warp: 50, fold: 13, lift: 31, ring: 8, space: 25};
  draft.steps[0] = {degree: 3, span: 16, tone: 'Pluck', glide: false};
  draft.steps[3] = {degree: 5, span: 2, tone: 'Saw', glide: false};
  const clean = formatTrack(hookTrack(read('v19.Run/a:piano/A=chords:F;a:x/B=A'), 'A', draft));
  assert.match(clean, /;hookp:3--\.{13};hooks:\.{3}5-\.{11}/);
  for (const manual of [
    clean.replace('hooks:...5-', 'hooks:5-...'), clean.replace('hookp:3--.', 'hookp:3---'),
    clean.replace('hooks:shard', 'hooks:saw'), clean.replace('.warp50', '.warp20'),
    clean.replace('/B=A', ';hooki:....1/B=A'), clean.replace('hookp:pluck', 'hookp:glasspluck')
  ]) {
    assert.notEqual(clean, manual);
    assert.deepEqual(editableHooks(check(manual)), []);
    assert.throws(() => updateHook(check(manual), 'hook', 'A', draft), RangeError);
  }
});
