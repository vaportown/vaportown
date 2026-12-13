// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import fc from 'fast-check';
import {assetResponse, clipRange, renderOptions, sampleOffsets} from '../../scripts/render-music-video.mjs';

test('the last video frame covers the final audio sample, including any release tail', () => {
  const samples = fc.integer({min: 1, max: 10_000_000});
  fc.assert(fc.property(samples, samples, samples, fc.constantFrom(44100, 48000), fc.integer({min: 1, max: 120}),
    (offset, available, requested, rate, fps) => {
      const start = offset / rate, duration = requested / rate;
      const {length, count} = clipRange({start, duration, fps}, (offset + available) / rate);
      const used = Math.min(requested, available);
      assert.ok(Math.abs(length * rate - used) < .00001);
      assert.equal(count, Math.ceil(used * fps / rate));
    }));
  const full = renderOptions(['track.v19', 'track.mp4']);
  assert.equal(clipRange(full, 4 + 2 / 3).count, 280);
  assert.equal(clipRange(full, 4 + 2 / 3 + 1 / 44100).count, 281);
  assert.throws(() => clipRange({...full, start: 2}, 2));
});

test('the shutter stays centred on the player time and pixel at any frame rate', () => {
  fc.assert(fc.property(fc.integer({min: 1, max: 120}), fc.integer({min: 0, max: 360}), (fps, shutter) => {
    const samples = sampleOffsets({fps, shutter});
    assert.equal(samples.length, shutter ? 4 : 1);
    let sx = 0, sy = 0, time = 0;
    for (const {x, y, dt} of samples) {
      assert.ok(Math.abs(dt) <= shutter / (720 * fps));
      assert.ok(Math.abs(x) < .5 && Math.abs(y) < .5);
      sx += x; sy += y; time += dt;
    }
    assert.ok(sx === 0 && sy === 0 && Math.abs(time) < 1e-9);
  }));
});

test('a still list preserves seek order and gives repeated times distinct files', () => {
  fc.assert(fc.property(fc.array(fc.nat(10000), {minLength: 1, maxLength: 40}), points => {
    const times = points.map(t => t / 100);
    const {stills} = renderOptions(['track.v19', 'my shots.png', '--stills', times.join(','), '--scale', '2']);
    assert.deepEqual(stills.map(({time}: {time: number}) => time), times);
    const files = new Set(stills.map(({file}: {file: string}) => file));
    assert.equal(files.size, times.length);
    assert.ok(files.has('my shots-001.png'));
  }));
});

test('invalid frame dimensions, scales, times, and file combinations fail before the browser starts', () => {
  for (const args of [['--width', '161'], ['--height', '0'], ['--scale', '0.1'], ['--fps', 'NaN'],
    ['--start', 'Infinity'], ['--duration', '0'], ['--stills', '1.2'], ['--shutter', '361']]) {
    assert.throws(() => renderOptions(['track.v19', 'video.mp4', ...args]));
  }
  assert.throws(() => renderOptions(['track.v19', 'still.png', '--stills', '1,,2']));
  assert.throws(() => renderOptions(['track.v19', 'still.png', '--start', '1', '--stills', '2']));
  assert.throws(() => renderOptions(['track.v19', 'audio.wav']));
});

test('the offline player serves both bundled and source modules as bytes to its own page', () => {
  const origin = 'https://music.invalid';
  const request = (url: string, method = 'GET') => ({url: () => url, method: () => method});
  fc.assert(fc.property(fc.uint8Array(), bytes => {
    const files = new Map([['runtime/three.mjs', bytes], ['index.mjs', Buffer.from(bytes)], ['other.wav', bytes],
      ['open/desk.webp', bytes], ['open/pool.webp', bytes], ['other.webp', bytes]]);
    for (const path of ['/runtime/three.mjs', '/index.mjs']) {
      const {contentType, body} = assetResponse(files, origin, request(origin + path));
      assert.equal(contentType, 'text/javascript');
      assert.deepEqual(body, Buffer.from(bytes));
    }
    for (const path of ['/open/desk.webp', '/open/pool.webp']) {
      assert.deepEqual(assetResponse(files, origin, request(origin + path)), {contentType: 'image/webp', body: Buffer.from(bytes)});
    }
    for (const req of [request(origin + '/missing.mjs'), request(origin + '/other.wav'), request(origin + '/other.webp'),
      request(origin + '/index.mjs', 'POST'), request('https://other.invalid/index.mjs')]) {
      assert.equal(assetResponse(files, origin, req), null);
    }
  }));
});
