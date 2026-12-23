// The rules of the water that need no browser: its rate, the pointer's waves, how much it covers, and its size.
// Run: node --test apps/site/tests/ripple.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';
import fc from 'fast-check';
import { firstStep, LOOKS, Pace, STEPS, STILL, Wake } from '../ripple/ripple.js';

const read = (name) => readFileSync(join(import.meta.dirname, '..', name), 'utf8');
const REST = 0, MOVING = 1, WAVES = 8;

describe('where the rate starts', () => {
  it('stands still when asked, starts lower on a small device, and starts at the top elsewhere', () => {
    assert.equal(firstStep({ still: true, cores: 16, memory: 32 }), STILL);
    assert.equal(firstStep({ cores: 2, memory: 8 }), 1);
    assert.equal(firstStep({ cores: 8, memory: 2 }), 1);
    assert.equal(firstStep({ cores: 8, memory: 8 }), 0);
    assert.equal(firstStep({ cores: undefined, memory: undefined }), 0, 'Safari and Firefox tell less');
  });

  it('is never higher with less to work with', () => {
    const device = { still: fc.boolean(), cores: fc.integer({ min: 1, max: 32 }), memory: fc.integer({ min: 1, max: 64 }) };
    fc.assert(fc.property(fc.record(device), fc.record(device), (a, b) => {
      const less = { still: a.still || b.still, cores: Math.min(a.cores, b.cores), memory: Math.min(a.memory, b.memory) };
      assert.ok(firstStep(less) >= firstStep(a));
    }));
  });

  it('keeps every wait at 30 frames a second or fewer, and longer on each step', () => {
    for (const [i, [rest, moving]] of STEPS.entries()) {
      // A frame starts at the display's next refresh, so 32 milliseconds become 33 on a 60 or 120 hertz display.
      assert.ok(moving >= 32 && rest >= moving);
      if (i) assert.ok(rest > STEPS[i - 1][REST] && moving > STEPS[i - 1][MOVING]);
    }
  });
});

describe('the rate while it runs', () => {
  const feed = (pace, times, ...frame) => { for (let i = 0; i < times; i++) pace.frame(...frame); };
  const awake = (first = 0) => { const pace = new Pace(first); feed(pace, 3, 1, 80, 80); return pace; };

  it('forgives the first frames and a computer that slept', () => {
    const pace = new Pace(0);
    feed(pace, 3 + 5, 60, 200, 80); // six late frames would lower the rate, and three of these don't count
    assert.equal(pace.step, 0);
    feed(pace, 10, 4, 15_000, 80);
    assert.equal(pace.step, 0);
  });

  it('steps down after six late frames in a row, and then stands still', () => {
    const pace = awake();
    feed(pace, 5, 12, 80, 80);
    pace.frame(1, 80, 80); // one good frame starts the count again
    feed(pace, 5, 12, 80, 80);
    assert.equal(pace.step, 0);
    pace.frame(12, 80, 80);
    assert.equal(pace.step, 1);
    feed(pace, 6, 1, 260, 125); // the page is quick, but the frames come late
    assert.equal(pace.step, 2);
    feed(pace, 6, 12, 250, 250);
    assert.equal(pace.step, STILL);
    feed(pace, 500, 1, 16, 250);
    assert.equal(pace.step, STILL, 'a still picture stays');
  });

  it('steps down after two stalls, also among the first frames', () => {
    const pace = awake();
    feed(pace, 2, 220, 240, 80);
    assert.equal(pace.step, 1);
    const cold = new Pace(0);
    feed(cold, 2, 18, 3_500, 80); // the graphics driver held the page up, and the script didn't notice
    assert.equal(cold.step, 1);
    const endless = awake();
    feed(endless, 2, Infinity, 80, 80);
    assert.equal(endless.step, 1);
  });

  it('holds at its own rate on slow and fast displays', () => {
    for (const refresh of [1000 / 30, 1000 / 60, 1000 / 144]) {
      for (const [first, waits] of STEPS.entries()) {
        for (const wait of waits) {
          const pace = awake(first);
          feed(pace, 1_000, 3, wait + refresh, wait);
          assert.equal(pace.step, first);
        }
      }
    }
  });

  it('comes back up one step, once', () => {
    const pace = awake();
    feed(pace, 12, 12, 80, 80);
    assert.equal(pace.step, 2);
    feed(pace, 119, 1, 250, 250);
    assert.equal(pace.step, 2);
    pace.frame(1, 250, 250);
    assert.equal(pace.step, 1);
    feed(pace, 1_000, 1, 125, 125);
    assert.equal(pace.step, 1);
  });

  it('never passes the first step and always ends still under stalls', () => {
    const time = fc.oneof(fc.double({ min: -50, max: 12_000 }), fc.constantFrom(NaN, Infinity));
    fc.assert(fc.property(fc.integer({ min: 0, max: STILL }), fc.array(fc.tuple(time, time), { maxLength: 400 }), (first, frames) => {
      const pace = new Pace(first);
      for (const [work, gap] of frames) {
        pace.frame(work, gap, STEPS[Math.min(pace.step, STILL - 1)][REST]);
        assert.ok(pace.step >= first && pace.step <= STILL);
      }
      feed(pace, 10, 400, 900, 80);
      assert.equal(pace.step, STILL);
    }));
  });
});

describe('the waves behind the pointer', () => {
  it('lets a short sweep finish at its last place', () => {
    const wake = new Wake(), start = 2 ** 34; // a tab that was open for months keeps its timing
    wake.move(80, 4520);
    assert.equal(wake.update(start), 1);
    assert.equal(wake.crests[3], 0, 'a wave rises from nothing');
    for (let i = 1; i <= 40; i++) {
      wake.move(80 + i, 4520 - i);
      assert.equal(wake.update(start + i), 1);
    }
    assert.equal(wake.update(start + 60), 2);
    assert.deepEqual([...wake.crests.slice(0, 2)], [120, 4480]);
    assert.deepEqual([...wake.crests.slice(4, 6)], [80, 4520]);
    wake.move(121, 4482);
    assert.equal(wake.update(start + 170), 2, 'a small jitter adds no wave');
    const [, , radius, strength] = wake.crests;
    assert.ok(strength > 0.5);
    assert.equal(wake.update(start + 600), 2);
    assert.ok(wake.crests[2] > radius && wake.crests[3] < strength, 'it widens and fades');
    assert.equal(wake.update(start + 1650), 1);
    assert.equal(wake.update(start + 1710), 0);
    assert.equal(wake.active, false);
  });

  it('drops places that make no sense, and all of them when it stops', () => {
    const wake = new Wake();
    for (const value of [Infinity, -Infinity, NaN, Number.MAX_VALUE]) {
      wake.move(value, 0);
      wake.move(0, value);
    }
    assert.equal(wake.active, false);
    assert.equal(wake.update(0), 0);
    wake.move(10, 20);
    wake.update(10);
    wake.move(50, 200);
    wake.clear();
    assert.equal(wake.active, false);
    assert.equal(wake.update(100), 0);
  });

  it('stays within its limits however the pointer moves', () => {
    const move = fc.tuple(fc.nat(4096), fc.nat(80_000), fc.nat(200));
    fc.assert(fc.property(fc.array(move, { minLength: 12, maxLength: 80 }), (moves) => {
      const wake = new Wake();
      let time = 0;
      for (const [x, y, wait] of moves) {
        wake.move(x, y);
        time += wait;
        const count = wake.update(time);
        assert.ok(count >= 1 && count <= WAVES);
        for (let i = 0; i < count; i++) {
          const [, , radius, strength] = wake.crests.slice(i * 4);
          assert.ok(radius >= 12 && radius <= 157);
          assert.ok(strength >= 0 && strength <= 1);
          if (i) assert.ok(radius >= wake.crests[i * 4 - 2], 'the newest comes first');
          if (i === WAVES - 1) assert.ok(strength <= 1 / 3 + 1e-6, 'the last one is nearly gone before a new one takes its place');
        }
      }
      wake.update(time + 60);
      assert.equal(wake.update(time + 1710), 0);
    }));
  });
});

describe('text over the water', () => {
  const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const light = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
  const styles = read('styles.css');
  const colour = (name, look) => {
    const [, ...pair] = styles.match(new RegExp(`--${name}: light-dark\\((#\\w{6}), (#\\w{6})\\)`));
    return pair[look === 'dark' ? 1 : 0].match(/\w\w/g).map((part) => parseInt(part, 16));
  };
  // Every mixture of the given colours in steps of a twentieth. Two colours can mix to something darker than either.
  const mixtures = function* (colours, left = 20, sum = [0, 0, 0]) {
    const [first, ...others] = colours;
    for (let part = others.length ? 0 : left; part <= left; part++) {
      const next = sum.map((v, i) => v + (first[i] * part) / 20);
      if (others.length) yield* mixtures(others, left - part, next);
      else yield next;
    }
  };

  for (const look of ['light', 'dark']) {
    const { strength, body, sky, sun, glow } = LOOKS[look];
    const paper = colour('paper', look), worst = (colours) => {
      const covered = colours.map((c) => c.map((v, i) => paper[i] + (v - paper[i]) * strength));
      return Math.min(...[...mixtures([paper, ...covered])].map((back) => contrast(back, colour('soft', look))));
    };
    it(`keeps 7 to 1 for the softest text in ${look}`, () => {
      const least = worst(look === 'dark' ? [body, sky, sun] : [body, sky, sun, glow]);
      assert.ok(least >= 7, `${least.toFixed(2)} to 1`);
    });
    it(`keeps 4.5 to 1 beside the text in ${look}, where the glow is`, () => {
      const least = worst([body, sky, sun, glow]);
      assert.ok(least >= 4.5, `${least.toFixed(2)} to 1`);
    });
  }
});

describe('the file', () => {
  const source = read('ripple/ripple.js');
  it('is at most 10 kB compressed', () => assert.ok(gzipSync(source).length <= 10_000));
  it('asks for nothing else', () => {
    assert.doesNotMatch(source, /\bimport\b|\bfetch\b|XMLHttpRequest|WebSocket|EventSource|sendBeacon|Worker|Image\b|\.src\b|https?:|url\(/);
  });
});
