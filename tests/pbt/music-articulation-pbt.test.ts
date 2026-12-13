// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import fc from 'fast-check';
import * as music from 'vapor-music';
import {arrange} from '../../apps/web/music/open/motion.mjs';
import {direct, positions} from '../../apps/web/music/open/choreography.mjs';
import {articulation, attachment, projectPeg, stringEnd} from '../../apps/web/music/open/articulation.mjs';
import {deckMark, measures, phrases, scoreStage} from '../../apps/web/music/open/score-stage.mjs';
import {drum} from '../../apps/web/music/open/part-art.mjs';

function play(score: string) {
  const {performance, warnings} = music.check('v19.Action/human=0/auto=off/' + score);
  assert.deepEqual(warnings, []);
  return arrange(performance, music);
}

const bpm = fc.integer({min: 72, max: 223});
const fraction = fc.integer({min: 0, max: 999}).map(x => x/1000);
const run = 'C5E5A5G5D5C5D5G5E5G5A5G5E5D5C5E5';

test('a fast contour earns the foreground over a slide, a chord and a rapid kit', () => {
  fc.assert(fc.property(bpm, tempo => {
    const song = play(`tempo=${tempo}/dr:k909/p:filament/a:pluck.vol-9/b:prism/`+
      `A=chords:C;dr.h:xxxxxxxxxxxxxxxx;dr.k:xxxx;p:C4-pG4-;b:C3+E3+G3+B3;a:${run}`);
    const shot = direct(song)[0];
    assert.equal(shot.order[0].v.part.id, 'a');
    assert.equal(shot.order[0].stats.steps, 15);
    assert.ok(shot.order[0].detail > 0);
    for (const p of shot.order.slice(1)) assert.equal(p.detail, 0);
    assert.equal(shot.featured, 1);
  }));
});

test('the shell opens on its own attacks, reassembles and respects reduced motion and seeks', () => {
  fc.assert(fc.property(bpm, fraction, (tempo, u) => {
    const song = play(`tempo=${tempo}/dr:k909/a:pluck.gate65/A=chords:C;dr.k:xxxx;a:${run}`);
    const shot = direct(song)[0];
    const at = (t:number, motion = 1) => {
      const f = song.at(t), p = positions(shot,f,1,null,false)[0];
      return articulation(p,f,motion);
    };
    const gap = .25*60/tempo;
    assert.equal(at(0),null);
    assert.ok(at(.3*gap).open > 0);
    assert.equal(at(.3*gap,0), null);
    const t = song.seconds*u, state = at(t);
    assert.equal(at(song.seconds+1), null);
    assert.deepEqual(at(t), state);
    if (gap >= .1) assert.equal(at(.99*gap),null);
  }));
});

test('turning the stage projects each beam from its string peg, and shared notes have distinct ends', () => {
  const song = play('tempo=120/a:pluck.gate100/b:pulsepluck.gate100/A=chords:C;a:E5;b:E5');
  const score = scoreStage(song), shot = direct(song)[0];
  fc.assert(fc.property(fraction, fraction, (u, spin) => {
    const f = song.at(u*.25), marks = [];
    const rows = phrases(song, f, 1);
    for (const place of positions(shot, f, 1, null, false)) {
      const s = place.player.strikes[0];
      const peg = attachment(place,s);
      assert.deepEqual(peg, stringEnd(76%11-5));
      const a = projectPeg(place,peg,spin*.4,0);
      const b = projectPeg(place,peg,-spin*.4,0);
      assert.ok([...a,...b].every(Number.isFinite) && a[2] > 0 && b[2] > 0);
      if (spin > 0) assert.notEqual(a[0],b[0]);
      const note = place.player.voice.notes[s.index];
      const bar = rows.find(row => row.note === note && row.echo == null);
      const mark = deckMark(score,note,s.pitch,-1);
      assert.deepEqual(mark, deckMark(score,bar.note,bar.pitch,bar.pad));
      marks.push(mark.centre);
    }
    assert.notEqual(marks[0],marks[1]);
    assert.equal((marks[0]+marks[1])/2,score.deck.at(76));
  }));
});

test('each player reads its own notes at the centre on the same beat as the keyboard', () => {
  fc.assert(fc.property(bpm, fc.nat(15), fraction, (tempo, i, u) => {
    const song = play(`tempo=${tempo}/a:pluck/b:tri/dr:k909/A=chords:C;a:${run};b:G3;dr.k:xxxx`);
    const stage = scoreStage(song), shot = direct(song)[0], note = song.voices[0].notes[i];
    const aspect = .56+1.8*u;
    const read = (t: number, motion: number) => {
      const f = song.at(t), places = positions(shot, f, aspect, null, !motion);
      return measures(stage, song, f, places, aspect, motion);
    };
    const arcs = read(note.t, 1);
    assert.deepEqual(read(note.t, 0), []);
    assert.equal(arcs.length, 3);
    const lead = arcs.find(s => s.place.primary);
    const mark = lead.marks.find(m => m.note === note);
    assert.equal(mark.x0, 0);
    assert.ok(mark.active && mark.x1 > 0);
    assert.equal(mark.y, stage.forPart(0).at(note.pitch));
    for (const {place, w, h, marks} of arcs) {
      assert.ok(w > 0 && h > 0 && Math.abs(place.u)+w/2 <= aspect/2);
      for (const m of marks) {
        assert.equal(m.note.part, place.player.voice.index);
        assert.ok(m.x0 >= -.5 && m.x1 <= .5 && m.x1 > m.x0);
        assert.equal(m.active, m.x0 <= 0 && m.x1 > 0);
      }
    }
    read(song.seconds, 1);
    assert.deepEqual(read(note.t, 1).map(s => s.marks), arcs.map(s => s.marks));
  }));
});

test('a glide held across a tempo change keeps its arc while the next band plays', () => {
  fc.assert(fc.property(bpm, fraction, (tempo, u) => {
    const song = play('tempo=120/p:filament.vib36_5.port180.lag600.gate100.dly0/q:sub/' +
      `A=chords:C;p:C4-pG4-;q:C2/B=tempo:${tempo};chords:G;p:....;q:C2`);
    const stage = scoreStage(song), shot = direct(song)[1], f = song.at(2+u*.54);
    const places = positions(shot, f, 1, null, false);
    const arc = measures(stage, song, f, places, 1, 1).find(s => s.place.trailing);
    assert.equal(arc.place.player.voice.part.id, 'p');
    const held = arc.marks.find(m => m.active);
    assert.equal(held.note.section, 0);
    assert.ok(held.x0 < 0 && held.x1 > 0);
    assert.equal(held.y, stage.forPart(0).at(arc.place.player.strikes[0].pitch));
  }));
});

test('every percussion lane lights the same pad in its arc and on the floor', () => {
  for (const lane of Object.keys(music.lanes)) {
    const song = play(`tempo=120/dr:k909/A=chords:C;dr.${lane}:x...`);
    const stage = scoreStage(song), f = song.at(0), places = positions(direct(song)[0], f, 1, null, false);
    const [arc] = measures(stage, song, f, places, 1, 1);
    const [mark] = arc.marks;
    const pad = drum(lane);
    assert.equal(mark.y, stage.forPart(0).pads[pad]);
    assert.ok(mark.active);
    const [bar] = phrases(song, f, 1);
    assert.equal(bar.pad, pad);
    assert.equal(deckMark(stage, bar.note, bar.pitch, pad).centre, stage.deck.pads[pad]);
    assert.ok(attachment(places[0], places[0].player.strikes[0]).every(Number.isFinite));
  }
});

test('two fast side parts stay visible through a pan crossing and step back on focus', () => {
  const song = play('tempo=140/l:pluck/r:sinepluck/a:tri/b:blip/' +
    `A=chords:C;l:C4.D4.;r:.E4.G4;l.pan:-86~86;r.pan:86~-86;a:${run};b:${run}`);
  const shot = direct(song)[0];
  assert.equal(shot.crossing, true);
  fc.assert(fc.property(fraction, fc.constantFrom(9/16, 1, 16/9), (u, aspect) => {
    const f = song.at(u*song.seconds), places = positions(shot, f, aspect, null, false);
    const hands = places.filter(p => p.counter);
    assert.deepEqual(new Set(hands.map(p => p.player.voice.part.id)), new Set(['a','b']));
    assert.ok(hands[0].u*hands[1].u < 0);
    for (const p of hands) assert.ok(Math.abs(p.u)+p.size <= aspect/2);
    for (const reduced of [true, false]) {
      const focus = positions(shot, f, aspect, 2, reduced);
      assert.ok(focus[0].primary && !focus.some(p => p.counter));
      assert.equal(focus[0].player.voice.index, 2);
    }
  }));
});
