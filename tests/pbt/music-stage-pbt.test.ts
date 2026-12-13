// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import fc from 'fast-check';
import * as music from 'vapor-music';
import {direct, perspective, positions} from '../../apps/web/music/open/choreography.mjs';
import {direction} from '../../apps/web/music/open/edits.mjs';
import {arrange} from '../../apps/web/music/open/motion.mjs';
import {drum, partLabel} from '../../apps/web/music/open/part-art.mjs';
import {playbackRatio, softwarePlayback} from '../../apps/web/music/open/quality.mjs';
import {keyEdge, mouth, phrases, scoreStage, sidebands, timbre, wallParts, wallTraces} from '../../apps/web/music/open/score-stage.mjs';

function play(score: string) {
  const {performance, warnings} = music.check('v19.Stage/human=0/' + score);
  assert.deepEqual(warnings, []);
  return arrange(performance, music);
}

test('software playback spends fewer pixels while an export keeps the whole stage', () => {
  const context = (name: string, debug: boolean) => ({
    RENDERER: 1,
    getExtension: () => debug ? {UNMASKED_RENDERER_WEBGL: 2} : null,
    getParameter: (key: number) => key === (debug ? 2 : 1) ? name : 'unknown',
  });
  for (const name of ['ANGLE (SwiftShader Device)', 'llvmpipe', 'Mesa Offscreen', 'Microsoft Basic Render Driver']) {
    for (const debug of [false, true]) {
      assert.equal(softwarePlayback(context(name, debug)), true);
      assert.equal(softwarePlayback(context(name, debug), true), false);
    }
  }
  assert.equal(softwarePlayback(context('ANGLE (Metal)', true)), false);
  assert.equal(softwarePlayback({getExtension() { throw Error('unavailable'); }}), false);
  const dimension = fc.integer({min: 1, max: 8192});
  fc.assert(fc.property(dimension, dimension, fc.constantFrom(.75, 1, 1.5, 2, 3), (w, h, dpi) => {
    const full = playbackRatio(w, h, dpi, false);
    const preview = playbackRatio(w, h, dpi, true);
    assert.equal(full, Math.min(2, dpi, Math.sqrt(2200000 / (w*h))));
    assert.ok(preview > 0 && preview <= full && preview <= 1);
    assert.ok(w*h*preview*preview <= 640*360+.000001);
  }));
});

const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const bpm = fc.integer({min: 60, max: 240});
const fraction = fc.integer({min: 0, max: 999}).map(n => n / 1000);

test('a wet sine has two moving pitches on the wall and one written note on the deck', () => {
  const song = play('tempo=120/p:sine.vib0.gate100.dly0/A=chords:A;p:A4;p.ring:100_110~220');
  const wall = scoreStage(song).forPart(0);
  const hz = (pitch: number) => 440 * 2 ** ((pitch-69)/12);
  const bar = phrases(song, song.at(0), 1)[0];
  const [low, high] = wallTraces(bar, bar.fx);
  near(hz(low.pitch), 330);
  near(hz(high.pitch), 550);
  near(hz(bar.pitch), 440);
  assert.ok(wall.at(low.pitch) > -1 && wall.at(high.pitch) < 1);
  for (const point of high.curve) near(hz(point.pitch), 550 + point.offset / 4 * 110);
  for (const point of low.curve) near(hz(point.pitch), 330 - point.offset / 4 * 110);
  assert.equal(wallTraces(bar, {...bar.fx, ring: 0})[0], bar);
  assert.equal(sidebands(69, 440)[0], null);
  near(hz(sidebands(69, 660)[0]), 220);
});

test('a carrier crossing leaves a gap in the lower trace and keeps both sides in range', () => {
  for (const [from, to] of [[110,660], [660,110], [440,660], [110,440], [441,442], [0,11760]]) {
    const song = play(`tempo=120/p:sine.vib0.gate100.dly0/A=chords:C;p:A4;p.ring:100_${from}~${to}`);
    const board = scoreStage(song).forPart(0);
    const bar = phrases(song, song.at(0), 1)[0];
    const traces = wallTraces(bar, bar.fx);
    const low = traces.filter(t => t.band === 0);
    assert.equal(low.length, Number(Math.min(from, to) <= 424) + Number(Math.max(from, to) >= 456));
    if (low.length === 2) assert.ok(low[0].curve.at(-1).offset < low[1].from);
    for (const trace of traces) {
      const points = [{pitch: trace.pitch, offset: trace.from}, ...trace.curve];
      for (const [i, point] of points.entries()) {
        const carrier = from + (to-from)*point.offset/4;
        const hz = Math.abs(440+(trace.band ? carrier : -carrier));
        assert.ok(hz >= 16-1e-8);
        near(440 * 2 ** ((point.pitch-69)/12), hz);
        assert.ok(Math.abs(board.at(point.pitch)) < 1);
        if (i) assert.ok(points[i-1].offset < point.offset);
      }
    }
  }
});

test('a delayed or held sine uses the sweep in the scene where it sounds', () => {
  fc.assert(fc.property(fc.integer({min: 6000, max: 11000}), hz => {
    for (const [lag, times] of [[300, [1.75, 2.15]], [100, [2.025]]] as const) {
      const song = play(`tempo=120/auto=off/p:sine.vib0.gate100.dly0/A=chords:C;p:.......A4;p.lag:${lag}/` +
        `B=chords:C;p:....;p.ring:100_${hz}~${hz+1000}`);
      const wall = scoreStage(song).forPart(0);
      for (const t of times) {
        const frame = song.at(t), [bar] = phrases(song, frame, 1);
        assert.equal(bar.note.section, 0);
        const traces = wallTraces(bar, bar.start > 0 ? bar.fx : frame.players[0].fx);
        assert.equal(traces.length, 2);
        for (const trace of traces) {
          assert.ok(Math.abs(wall.at(trace.pitch)) < 1);
          assert.ok(trace.curve?.length);
          for (const point of trace.curve) {
            const played = song.timeAt(frame.beat + point.offset);
            const carrier = hz + 1000*(played-2)/2;
            near(440 * 2 ** ((point.pitch-69)/12), carrier + (trace.band ? 440 : -440));
            assert.ok(Math.abs(wall.at(point.pitch)) < 1);
          }
        }
      }
    }
  }));
});

test('moving sidebands only cover the audible part of each segment in either direction', () => {
  const carrier = fc.integer({min: 0, max: 12000});
  const sweep = (pitch: number, a: number, b: number, u: number) => {
    const voice = {part: {inst: 'sine'}};
    const bar = {voice, start: -.5, pitch, curve: [{offset: 1, pitch, ringHz: b}]};
    const traces = wallTraces(bar, {ring: 1, ringHz: a});
    for (const [band, sign] of [-1, 1].entries()) {
      const hz = Math.abs(440 * 2 ** ((pitch-69)/12) + sign*(a + u*(b-a)));
      const matches = traces.filter(t => t.band === band && t.from <= u && u <= t.curve.at(-1).offset);
      if (Math.abs(hz-16) > 1e-8 && Math.abs(hz-20000) > 1e-8) {
        assert.equal(matches.length, Number(hz > 16 && hz < 20000));
      }
      for (const t of matches) assert.ok(t.from < t.curve.at(-1).offset);
    }
  };
  for (const [pitch, a, b] of [[69,424,424], [69,424,456], [69,456,424], [127,0,12000], [127,12000,0]]) {
    for (const u of [0, .1, .5, .9, 1]) sweep(pitch, a, b, u);
  }
  fc.assert(fc.property(fc.integer({min: 0, max: 127}), carrier, carrier, fraction, sweep));
});

test('both keyboards place sharps between natural keys and interpolate bends across the octave', () => {
  fc.assert(fc.property(fc.integer({min: 0, max: 115}), fraction, (pitch, u) => {
    const notes = [{pitch}, {pitch: pitch + 12}];
    const {deck, forPart} = scoreStage({voices: [{part: {}, index: 0, notes}]});
    for (const board of [deck, forPart(0)]) {
      const {width, at, keys} = board;
      near(at(pitch + 12) - at(pitch), 7 * width);
      near(at(pitch + u), (1 - u) * at(pitch) + u * at(pitch + 1));
      for (const key of keys) {
        near(key.x, at(key.pitch));
        assert.equal(key.sharp, [1, 3, 6, 8, 10].includes((key.pitch % 12 + 12) % 12));
        if (key.sharp) near(key.x, (at(key.pitch - 1) + at(key.pitch + 1)) / 2);
      }
    }
    assert.ok(deck.pads.every(x => Math.abs(x) > keyEdge && Math.abs(x) < 1));
  }));
});

test('percussion labels name the instrument even when several lanes share a pad', () => {
  const kit = {kind: 'kit'};
  const label = (notes: {lane: string}[]) => partLabel(kit, notes, music.lanes);
  for (const [lane, {name}] of Object.entries(music.lanes)) {
    const song = play(`tempo=120/kit:k909/A=chords:C;kit.${lane}:x...`);
    assert.equal(label(song.voices[0].notes), name, lane);
  }
  for (const [pad, lanes] of ['k', 'lt mt ht', 's sn r c cl', 'h o p sh cr rd rb tb'].entries()) {
    const notes = lanes.split(' ').map(lane => ({lane}));
    assert.equal(label(notes), pad === 0 ? 'Kick' : 'Kit');
    for (const note of notes) assert.equal(drum(note.lane), pad, note.lane);
  }
  assert.equal(label([{lane: 'h'}, {lane: 'o'}]), 'Hats');
  assert.equal(label([]), 'Kit');
  const mix = (kicks: number) => Array.from({length: 20}, (_, i) => ({lane: i < kicks ? 'k' : 's'}));
  assert.equal(label(mix(13)), 'Kit');
  assert.equal(label(mix(14)), 'Kick');
  assert.equal(partLabel({family: 'plucked'}, [], music.lanes), 'String');
});

test('oscillator shapes select distinct textures and effects drive separate glitch channels', () => {
  const waves = ['sine', 'tri', 'saw', 'pulse'].map(wave => timbre({osc: [{wave}]}));
  assert.equal(new Set([...waves, timbre({engine: 'fm'}), timbre({})]).size, 6);
  function glitch(fold: number, dispersion: number) {
    const song = play(`tempo=120/p:filament.fold${fold}.disp${dispersion}/A=chords:C;p:C4`);
    const frame = song.at(.05), shot = direct(song)[0];
    return direction(shot, frame, positions(shot, frame, 16 / 9, null, false), 1, null).glitch;
  }
  const dry = glitch(0, 0), spread = glitch(0, 80);
  assert.ok(glitch(80, 0)[0] > dry[0]);
  assert.equal(spread[0], dry[0]);
  assert.ok(spread[1] > dry[1]);
});

test('a held unison keeps its half of the key after release and the kick has a separate pad', () => {
  const song = play('tempo=120/q:pluck.gate100.dly0/p:filament.gate100.dly0/dr:k909/A=chords:C;q:C2...;p:C2;dr.k:x...');
  const {slots, forPart} = scoreStage(song);
  const [short, long, kick] = phrases(song, song.at(0), 1);
  assert.deepEqual(slots.get(short.note), {offset: -.25, width: .5});
  assert.deepEqual(slots.get(long.note), {offset: .25, width: .5});
  assert.equal(slots.has(kick.note), false);
  assert.equal(kick.pad, 0);
  assert.equal(forPart(kick.voice.index).pads.length, 4);
  const held = phrases(song, song.at(.75), 1);
  assert.equal(held.length, 1);
  assert.equal(held[0].note, long.note);
  assert.deepEqual(slots.get(held[0].note), {offset: .25, width: .5});
});

test('a canon makes room for each octave on its entrance and preserves focus on a seek', () => {
  const subject = (octave: number) => 'CDEGFEDC'.split('').map(n => n+octave).join('');
  const song = play('tempo=120/c:tri/b:gamelan/a:harpsi/A=chords:C;' +
    'a:'+subject(6)+'........;b:....'+subject(5)+'....;c:........'+subject(4));
  const shot = direct(song)[0];
  assert.ok(shot.recital);
  assert.equal(shot.featured, 3);
  const at = (t: number, focus: number | null = null) => positions(shot,song.at(t),16/9,focus,false);
  const start = at(0);
  assert.deepEqual(start.map(p => p.player.voice.part.id), ['a','b','c']);
  assert.deepEqual(start.map(p => p.visibility), [1,0,0]);
  assert.deepEqual(at(.6).map(p => p.visibility), [1,1,0]);
  assert.deepEqual(at(1.2).map(p => p.visibility), [1,1,1]);
  assert.equal(at(.1,0)[0].player.voice.part.id, 'c');
  assert.equal(at(.1,0)[0].visibility, 1);
  assert.deepEqual(at(0),start);
  const drum = play('tempo=120/a:harpsi/b:tri/A=chords:C;a:C5C5C5C5C5C5C5C5....;b:....C4C4C4C4C4C4C4C4');
  assert.equal(direct(drum)[0].recital, false);
});

test('alternating upper lines hold a two-shot through a break, parallel attacks do not', () => {
  const song = play('tempo=120/a:harpsi/b:gamelan/c:sub/' +
    'A=chords:C;a:C6E6..G6A6..D6E6..G6F6..;b:..D5F5..A5B5..E5F5..A5G5;c:C2/' +
    'B=chords:C;a:C6E6..G6A6..D6E6..G6F6..;b:D5F5..A5B5..E5F5..A5G5..;c:C2');
  const [alternating,parallel] = direct(song);
  assert.equal(alternating.trade,true);
  assert.equal(alternating.location,'pool');
  assert.equal(alternating.featured,2);
  assert.equal(parallel.trade,false);
  const featured = (t:number, focus:number|null) =>
    positions(alternating,song.at(t),16/9,focus,false).filter(p => p.primary);
  assert.deepEqual(featured(.01,null).map(p => p.player.voice.index),featured(1.6,null).map(p => p.player.voice.index));
  assert.equal(featured(.3,2)[0].player.voice.index,2);
});

test('the mouth follows the vowel glide and closes through a release', () => {
  const patch = {vowels: ['o','e','m'], vowelGlide: .5};
  const shape = (age: number, d = 4) => mouth(patch,d,age,1);
  const o = shape(0), e = shape(.3);
  assert.ok(o.width < e.width && o.height > e.height);
  near(shape(.15).width, (o.width + e.width) / 2);
  near(shape(.05,.2).height, e.height);
  near(shape(.6).height, 0);
  near(mouth(patch,.4,0,0).height, 0);
});

test('a doubled vocal takes both players into the shot, a different melody does not', () => {
  const song = play('tempo=120/d:kimpact/s:chop.vowel=ue/a:filament/b:sub/' +
    'A=chords:C;s:C4D4G4E4;a:C5D5G5E5;d.k:x..x....;b:C2/B=chords:C;s:C4D4G4E4;a:D5E5A5F5;d.k:x..x....;b:C2');
  const [duet,solo] = direct(song);
  assert.equal(duet.featured,2);
  assert.deepEqual(duet.order.slice(0,2).map(p => p.v.part.id),['s','a']);
  assert.equal(duet.location,'pool');
  assert.equal(solo.featured,1);
});

test('the walls follow focus and keep the same two parts through a stereo crossing', () => {
  const song = play('tempo=120/dr:k909/p:filament/a:pluck/b:blip/low:sub/' +
    'A=chords:C;p:C4-pD4-;dr.k:xxxx;low:C2;into:rise/B=chords:G;a:F4.A4.;b:.C4.E4;a.pan:-65~65;b.pan:65~-65;low:G2/C=chords:G;low:G2');
  const shots = direct(song);
  function walls(t: number, focus: number | null = null) {
    const frame = song.at(t);
    const places = positions(shots[frame.sec.index], frame, 16 / 9, focus, false);
    return wallParts(places).map(i => song.voices[i].part.id);
  }
  assert.deepEqual(walls(.1), ['p', 'low']);
  assert.deepEqual(walls(4.01), ['low']);
  fc.assert(fc.property(fraction, fc.nat(4), (u, focus) => {
    assert.deepEqual(walls(2 + u * 2), ['a', 'b']);
    assert.equal(walls(u * song.seconds, focus)[0], song.voices[focus].part.id);
  }));
});

test('each incoming delay tap predicts its time, gain, and stereo position after the note ends', () => {
  fc.assert(fc.property(bpm, fc.integer({min: 35, max: 95}), fc.boolean(), (tempo, fb, ping) => {
    const song = play(`tempo=${tempo}/echo=4.fb${fb}.ping${Number(ping)}/p:filament.dly80.pan-100~100/A=chords:C;p:..C4.....`);
    const frame = song.at(1.75 * 60 / tempo), taps = phrases(song, frame, 1);
    assert.equal(taps.length, 3);
    for (const [i, tap] of taps.entries()) {
      near(tap.start, .25 + i);
      near(tap.level, tap.note.vel * .8 * (fb / 100) ** i);
      near(tap.echo, ping ? (i % 2 ? 1 : -1) : -.5);
      const player = song.at((2 + i) * 60 / tempo + 1e-10).players[0];
      near(player.echo, tap.level);
      near(player.echoSide, tap.echo);
    }
  }));
});

test('a glide and its vibrato trace the sounding pitch on both sides of a tempo change', () => {
  fc.assert(fc.property(bpm, fraction, (tempo, u) => {
    const song = play('tempo=120/p:filament.vib36_5.port180.lag600.gate100.dly0/' +
      `A=chords:C;p:C4-pG4-/B=tempo:${tempo};chords:G;p:....`);
    const frame = song.at(u), glide = phrases(song, frame, 1).at(-1);
    near(glide.pitch, 60);
    assert.equal(glide.target, 67);
    let before = false, after = false;
    for (const {pitch, offset} of glide.curve) {
      const beat = frame.beat + offset;
      const t = beat < 4 ? beat / 2 : 2 + (beat - 4) * 60 / tempo;
      near(song.timeAt(beat), t);
      near(pitch, song.at(t).players[0].pitch);
      if (beat < 4 && pitch > 60 && pitch < 67) before = true;
      if (beat > 4 && Math.abs(pitch - 67) > .05) after = true;
    }
    assert.ok(before && after);
  }));
});

test('chop cues replay after a seek and reduced motion stops camera moves, glitches, and scrolling', () => {
  const song = play('tempo=120/p:filament.fold90.disp80/dr:k909/' +
    'A=chords:C;p:C4-pD4-;dr.k:xxxx;into:chop6.cut/B=tempo:90;chords:G;dr.s:.x.x;p:C4');
  const shots = direct(song);
  function cue(t: number, reduced = false) {
    const frame = song.at(t), shot = shots[frame.sec.index];
    const places = positions(shot, frame, 16 / 9, null, reduced);
    return direction(shot, frame, places, Number(!reduced), null);
  }
  fc.assert(fc.property(fraction, u => {
    const t = 1.5 + u / 2, edit = structuredClone(cue(t));
    assert.equal(edit.glitch[3], Math.floor(u * 6));
    assert.ok(edit.print[1] > 0);
    cue(song.seconds);
    cue(0);
    assert.deepEqual(cue(t), edit);
    const frame = song.at(u * song.seconds), shot = shots[frame.sec.index];
    const {camera, glitch, phase, print} = cue(frame.now, true);
    assert.ok([...camera, ...glitch, ...phase, print[1], print[3]].every(x => x === 0));
    assert.deepEqual(phrases(song, frame, 0), []);
    const centre = {x: 0, y: 0, macro: false, bank: 0};
    assert.deepEqual(perspective(shot, frame, 16 / 9, null, true), centre);
    assert.deepEqual(perspective(shot, frame, 16 / 9, 0, false), centre);
  }));
});
