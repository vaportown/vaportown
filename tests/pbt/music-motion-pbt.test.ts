// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import fc from 'fast-check';
import * as music from 'vapor-music';
import {avatar} from '../../apps/web/music/open/part-art.mjs';
import {direct, positions} from '../../apps/web/music/open/choreography.mjs';
import {arrange} from '../../apps/web/music/open/motion.mjs';

function play(score: string) {
  const {performance, warnings} = music.check('v19.Motion/human=0/' + score);
  assert.deepEqual(warnings, []);
  return arrange(performance, music);
}

const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const bpm = fc.integer({min: 60, max: 240});
const fraction = fc.integer({min: 0, max: 999}).map(n => n / 1000);

test('seeking in either direction gives the same frame across tempo changes and the release tail', () => {
  fc.assert(fc.property(bpm, bpm, fraction, (a, b, u) => {
    const {at, seconds} = play(`tempo=${a}/p:filament.lag35/A=chords:C;p:C4-pD4-;into:chop/B=tempo:${b};chords:F;p:x`);
    const boundary = 240 / a, t = (seconds + 4) * u;
    const first = structuredClone(at(t));
    near(at(seconds + 4).tail, 4);
    near(at(0).beat, 0);
    assert.equal(at(boundary).sec.index, 1);
    near(at(boundary + u * 240 / b).beat, 4 + 4 * u);
    assert.deepEqual(at(t), first);
  }));
});

test('attacks follow the played time, and a glide starts on the previous pitch', () => {
  fc.assert(fc.property(bpm, fc.integer({min: 1, max: 120}), (tempo, lag) => {
    const {at} = play(`tempo=${tempo}/p:filament.port180.vib0.lag${lag}/A=chords:C;p:C4-pD4-`);
    const first = lag / 1000, next = first + 120 / tempo;
    assert.equal(at(first - .0001).players[0].energy, 0);
    assert.equal(at(first).players[0].strikes[0].age, 0);
    near(at(next).players[0].pitch, 60);
    const pitch = at(next + .08).players[0].pitch;
    assert.ok(pitch > 60 && pitch < 62);
  }));
});

test('an earlier sustained note survives after a shorter overlapping note and its echoes end', () => {
  const {at} = play('tempo=60/echo=16/space=plate.decay5/p:filament.gate100.rel100.rev0.dly0.vib0/' +
    'A=chords:C;p:C4;p.lag:2000/B=chords:E;p:E4.......');
  assert.equal(at(4.1).players[0].strikes.length, 2);
  const held = at(5.75).players[0].strikes;
  assert.equal(held.length, 1);
  assert.equal(held[0].pitch, 60);
});

test('the kit pulses independently and a hidden riser moves the scene without adding a player', () => {
  const {at} = play('tempo=120/dr:k909/p:sub.duck60/A=chords:C;dr.k:x...;dr.s:.x..;dr.h:..x.;p:C2;into:rise');
  const down = at(0);
  assert.equal(down.players.length, 2);
  assert.ok(down.kick > 0 && down.snare === 0 && down.hat === 0);
  assert.ok(at(.5).snare > 0 && at(1).hat > 0);
  assert.ok(at(.05).players[1].fx.duck > 0);
  assert.equal(at(.5).players[1].fx.duck, 0);
  assert.ok(at(1.75).rise > at(.25).rise);
});

test('track and scene ramps have separate clocks, including both modulation arguments', () => {
  const {at} = play('tempo=120/p:filament.fold10~90.ring15.disp30.lp-10.hp-20/A=chords:C;p:C4/' +
    'B=chords:E;p:E4;p.disp:20~80_300~900;p.pan:-60~30;p.ring:10_1300~300');
  const defaults = at(0).players[0].fx;
  assert.ok(Number.isFinite(defaults.lowPass) && Number.isFinite(defaults.highPass));
  assert.equal(defaults.ringHz, 317);
  assert.equal(defaults.frequency, 510);
  fc.assert(fc.property(fraction, u => {
    const fx = at(2 + 2 * u).players[0].fx;
    near(fx.fold, .5 + .4 * u);
    near(fx.pan, -.6 + .9 * u);
    near(fx.dispersion, .2 + .6 * u);
    near(fx.frequency, 300 + 600 * u);
    near(fx.ringHz, 1300 - 1000 * u);
  }));
});

test('pan, tremolo, stutter, and dotted echo follow the beat at any tempo', () => {
  fc.assert(fc.property(bpm, tempo => {
    const {at} = play(`tempo=${tempo}/echo=16d.fb40/p:filament.apan75_1.stut16_25.trem40_4.dly60/A=chords:C;p:C4...`);
    const player = (beat: number) => at(beat * 60 / tempo).players[0];
    near(player(1).fx.pan, .75);
    near(player(3).fx.pan, -.75);
    near(player(.5).fx.trem, .4);
    near(player(.2).fx.stutter, .25);
    assert.equal(player(.37).echo, 0);
    const tap = player(.376).echo;
    assert.ok(tap > 0);
    near(player(.751).echo, tap * .4);
  }));
});

test('echo and room tails remember the send at the strike across scene changes', () => {
  const response = (send: string, after: number) => play(
    'tempo=120/echo=4.fb0.rev0/p:filament.dly0.rev0.gate20.rel50/' +
    `A=chords:C;p:......C4.;p.dly:${send};p.rev:${send}/B=chords:G;p:....;p.dly:${after};p.rev:${after}`,
  ).at(2.02).players[0];
  const wet = response('100', 0), dry = response('0', 100);
  assert.ok(wet.echo > .4 && wet.room > .1);
  assert.equal(dry.echo, 0);
  assert.equal(dry.room, 0);
  const ramp = response('0~100', 0);
  near(ramp.echo, wet.echo * .75);
  near(ramp.room, wet.room * .75);
});

test('a delayed strike picks up the sends of the scene where it sounds', () => {
  const {at} = play('tempo=120/echo=4.fb0.rev0/p:filament.gate20.rel50/' +
    'A=chords:C;p:.......C4;p.lag:300;p.dly:0;p.grain:0/B=chords:G;p:....;p.dly:100;p.grain:100~0');
  assert.equal(at(2).players[0].strikes.length, 0);
  near(at(2.2).players[0].strikes[0].cloud, .975);
  assert.ok(at(2.56).players[0].echo > .4);
});

test('ping-pong echoes start left, and stereo echoes keep the pan at the attack', () => {
  const taps = (ping: number) => play(`tempo=120/echo=4.ping${ping}.fb50/p:filament.dly80.pan-100~100/` +
    'A=chords:C;p:..C4...../B=chords:G;p:....');
  const cross = taps(1), stereo = taps(0);
  for (const beat of [1, 2, 3, 4]) {
    const t = .51 + .5 * beat;
    assert.equal(cross.at(t).players[0].echoSide, beat % 2 === 1 ? -1 : 1);
    near(stereo.at(t).players[0].echoSide, -.75);
  }
});

test('chop repeats the first slice of the last beat, cut mutes half, and brake slows to a stop', () => {
  const {at} = play('tempo=120/p:filament/A=chords:C;p:C4.D4.E4.F4.;into:chop6.cut/' +
    'B=chords:F;p:E4.F4.;into:brake/C=chords:G;p:G4;into:fade');
  fc.assert(fc.property(fraction, u => {
    const chopped = at(1.5 + u / 2), slowed = at(3.5 + u / 2);
    near(chopped.t, 1.5 + ((u * 6) % 1) / 12);
    assert.equal(chopped.cut, u >= .5);
    assert.equal(chopped.fade, u >= .5 ? 0 : 1);
    near(slowed.t, 3.5 + (u - u * u / 2) / 2);
    near(at(5 + u).fade, 1 - u);
  }));
});

test('empty scores have no frame and a rest stays silent until the first strike', () => {
  const empty = arrange(music.check('v19.Empty').performance, music);
  assert.equal(empty.at(0), null);
  assert.deepEqual(empty.window(empty.at(0), 1, 4), []);
  const {at} = play('tempo=120/p:filament/A=chords:C;p:..../B=chords:F;p:.F4..');
  assert.equal(at(2.49).players[0].energy, 0);
  assert.ok(at(2.5).players[0].energy > 0);
});

test('a note window matches a full scan of played times across a tempo change and after seeks', () => {
  fc.assert(fc.property(bpm, bpm, fraction, fraction, fraction, fc.nat(1000), (a, b, u, past, ahead, seed) => {
    const score = `v19.Timing/tempo=${a}/human=100/seed=${seed}/p:filament.lag70.apan44_2.stut32_80.trem60_16/` +
      'dr:k909/pad:prism.gate100.lag315/' +
      `A=chords:C;p:C4-pD4-;dr.k:xxxx;pad:x;into:rise/B=tempo:${b};chords:F;p:F4.A4.;dr.h:.xxx`;
    const {performance, warnings} = music.check(score);
    assert.deepEqual(warnings, []);
    const song = arrange(performance, music), boundary = 240 / a;
    const beat = (t: number) => t < boundary ? t * a / 60 : 4 + (t - boundary) * b / 60;
    const time = u * (song.seconds + 1), frame = song.at(time);
    near(song.beatAt(time), beat(time));
    near(song.beatAt(song.seconds + 1), 8 + b / 60);
    const expected = performance.events.filter(e => !performance.parts[e.part].hidden &&
      song.beatAt(e.t + e.d) >= frame.beat - past && song.beatAt(e.t) <= frame.beat + ahead);
    const rows = song.window(frame, past, ahead);
    assert.equal(rows.length, expected.length);
    for (const [i, {voice, index, note, start, end, fx}] of rows.entries()) {
      const e = expected[i];
      assert.equal(note, voice.notes[index]);
      assert.deepEqual([note.t, voice.index, note.pitch], [e.t, e.part, e.pitch]);
      near(start, beat(e.t) - beat(time));
      near(end, beat(e.t + e.d) - beat(time));
      assert.deepEqual(fx, song.at(e.t).players[e.part].fx);
    }
    song.window(song.at(song.seconds), 2, 0);
    song.window(song.at(0), 0, 2);
    assert.deepEqual(song.window(song.at(time), past, ahead), rows);
    const strike = song.voices[0].notes[0];
    assert.ok(song.window(song.at(strike.t), 0, 0).some(row => row.note === strike && row.start === 0));
  }));
});

test('a held chord crosses the tempo boundary and outlasts the shorter notes after it', () => {
  const song = play('tempo=120/p:prism.gate100/A=chords:C;p:x;p.lag:1500/B=tempo:240;chords:G;p:' + 'G4'.repeat(32));
  const chord = song.window(song.at(3.1), .05, .2);
  assert.equal(new Set(chord.map(row => row.pitch)).size, 3);
  for (const {start, end} of chord) {
    near(start, -5.4);
    near(end, 1.6);
  }
});

test('incoming notes carry the effects at the delayed attack and follow the sounding glide', () => {
  const song = play('tempo=120/p:filament.vib0.port180.lag300.gate100/A=chords:C;p:.......C4;p.stut:8;p.trem:60/' +
    'B=tempo:60;chords:F;p:F4-pG4-;p.stut:16_25;p.trem:20~100_8;p.apan:45_1;p.duck:55;p.disp:70_300~700');
  const defaults = song.at(0).players[0].fx;
  assert.deepEqual([defaults.tremRate, defaults.stutDepth], [2, 1]);
  const [first, , glide] = song.window(song.at(1), 0, 5);
  const {tremDepth, tremRate, stutDepth, stutRate, apanDepth, duckDepth, frequency} = first.fx;
  near(tremDepth, .21);
  near(frequency, 305);
  assert.deepEqual([tremRate, stutDepth, stutRate, apanDepth, duckDepth], [2, .25, 4, .45, .55]);
  const attack = song.at(first.note.t);
  assert.equal(song.window(attack, 0, 0)[0].start, 0);
  assert.deepEqual(first.fx, attack.players[0].fx);
  assert.equal(glide.pitch, glide.note.glideFrom);
  near(glide.fx.tremDepth, .66);
  const held = song.at(glide.note.t + .08);
  const [moving] = song.window(held, 0, 0);
  near(moving.pitch, held.players[0].pitch);
  assert.ok(moving.pitch > glide.pitch && moving.pitch < glide.note.pitch);
});

test('dense windows keep the nearest strikes and prefer the played side on a tie', () => {
  const song = play('tempo=120/dr:k909/A=bars:256;dr.h:xxxxxxxxxxxxxxxx');
  const rows = song.window(song.at(256), 512, 512);
  assert.equal(rows.length, 2048);
  assert.equal(rows[0].start, -256);
  assert.equal(rows[1024].start, 0);
  assert.equal(rows.at(-1).start, 255.75);
  const {tremDepth, tremRate, stutDepth, stutRate, apanDepth, duckDepth} = rows[0].fx;
  assert.deepEqual([tremDepth, tremRate, stutDepth, stutRate, apanDepth, duckDepth], [0, 0, 0, 0, 0, 0]);
});

test('a strike lights up before the body moves and every pitch in a held chord survives', () => {
  const {at} = play('tempo=120/p:prism.gate100/A=chords:C;p:x---');
  const hit = at(0).players[0];
  assert.ok(hit.energy > 0);
  near(hit.bounce, 0);
  assert.ok(at(.068).players[0].bounce > at(.03).players[0].bounce);
  assert.ok(at(.1).players[0].bounce > at(.6).players[0].bounce);
  const pitches = (t: number) => at(t).players[0].strikes.map((s: {pitch: number}) => Math.round(s.pitch));
  assert.ok(new Set(pitches(.7)).size >= 3);
  assert.deepEqual(pitches(.7), pitches(.03));
});

test('a score cannot request more particles than a fully dense cloud', () => {
  const sample = (density: number) => play(`tempo=120/cloud=dens${density}.spread135/p:filament.grain100/A=chords:C;p:C4`).at(0);
  const max = sample(100);
  fc.assert(fc.property(fc.integer({min: 101, max: 10000}), n => {
    assert.equal(sample(n).buses.cloud.dens, max.buses.cloud.dens);
  }));
  assert.equal(max.buses.cloud.dens, 100);
  assert.equal(max.buses.cloud.spread, 100);
  assert.equal(sample(0).buses.cloud.dens, 1);
});

test('reduced motion holds the cast in place through scene and focus changes', () => {
  const song = play('tempo=125/dr:k909/p:filament/a:pluck/b:blip/low:sub/pad:prism/' +
    'A=chords:C;p:C4-pD4-;dr.k:xxxx;low:C2;pad:x;into:rise/B=chords:G;a:F4.A4.;b:.C4.E4;a.pan:-65~65;b.pan:65~-65/C=chords:G;low:G2');
  const shots = direct(song);
  fc.assert(fc.property(fraction, fc.option(fc.nat(song.voices.length - 1)), (x, focus) => {
    function blocking(t: number) {
      const f = song.at(t);
      return positions(shots[f.sec.index], f, 16 / 9, focus, true)
        .map(({player, u, y, depth, size, yaw, tilt, roll}) => [player.voice.index, u, y, depth, size, yaw, tilt, roll]);
    }
    const start = blocking(0), sample = blocking(x * song.seconds);
    assert.equal(sample.length, start.length);
    for (const [i, row] of sample.entries()) for (const [j, value] of row.entries()) near(value, start[i][j]);
  }));
});

test('each instrument has a repeatable five-row avatar mirrored at every depth', () => {
  fc.assert(fc.property(fc.constantFrom(...music.instruments), fc.nat(), (instrument, n) => {
    const part = {...instrument, inst: instrument.id, id: 'p' + n};
    const {cells} = avatar(part);
    assert.deepEqual(cells, avatar(part).cells);
    const occupied = new Set<string>(), rows = new Set<number>(), depths = new Set<number>();
    for (const {x, y, z} of cells) {
      occupied.add(`${x},${y},${z}`);
      rows.add(y);
      depths.add(z);
    }
    assert.equal(occupied.size, cells.length);
    assert.deepEqual(rows, new Set([-2, -1, 0, 1, 2]));
    assert.ok(depths.size > 1);
    for (const {x, y, z} of cells) assert.ok(occupied.has(`${-x},${y},${z}`));
  }));
});

test('solo, stereo crossing, and ensemble place each sounding part once at phone and cinema sizes', () => {
  const song = play('tempo=140/dr:k909/p:filament/a:pluck/b:blip/c:glasspluck/low:sub/pad:prism/' +
    'A=chords:C;p:C4-pD4-;dr.k:xxxx;a:C4.D4.;b:.E4.G4;c:E4.F4.;low:C2;pad:x;into:rise/' +
    'B=chords:F;dr.k:x.x.;a:F4.A4.;b:.C4.E4;a.pan:-65~65;b.pan:65~-65/C=chords:G;p:G4');
  const shots = direct(song), focus = fc.option(fc.nat(song.voices.length - 1));
  assert.ok(shots[1].crossing);
  const attacks: number[] = [];
  for (const voice of song.voices) for (const note of voice.notes) attacks.push(note.t);
  const time = fc.oneof(fc.constantFrom(...attacks), fraction.map(u => (song.seconds + 4) * u));
  fc.assert(fc.property(time, focus, fc.boolean(), (t, part, reduced) => {
    const frame = song.at(t);
    for (const aspect of [9 / 16, 1, 16 / 9, 21 / 9]) {
      const places = positions(shots[frame.sec.index], frame, aspect, part, reduced);
      const seen = new Set<number>();
      for (const place of places) {
        const {player, u, y, depth, size, yaw, tilt, roll, visibility} = place;
        assert.ok([u, y, depth, size, yaw, tilt, roll, visibility].every(Number.isFinite));
        assert.ok(size > 0 && depth > 0 && visibility >= 0 && visibility <= 1);
        seen.add(player.voice.index);
      }
      assert.equal(seen.size, places.length);
      if (part !== null) assert.equal(places[0].player.voice.index, part);
      for (const player of frame.players) if (player.strikes.length) assert.ok(seen.has(player.voice.index));
    }
  }));
});
