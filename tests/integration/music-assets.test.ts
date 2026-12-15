// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {formatTime} from '../../apps/web/music/open/scrubber.mjs';
import {assertSynthAssets} from '../../apps/web/music/build.mjs';

test('demo times round the performance before splitting minutes and seconds', () => {
  assert.equal(formatTime(9.2), '0:09');
  assert.equal(formatTime(59.5), '1:00');
  assert.equal(formatTime(66.8), '1:07');
  assert.equal(formatTime(125.1), '2:05');
});

test('the browser score engine ships synths without a sound bank or audio decoder', () => {
  for (const [name, body] of [
    ['audio/keys.WAV', ''], ['runtime/sound.ogg', ''], ['voice/words.json', '{}'],
    ['audio/engines/emma-bank.mjs', ''], ['open/player.mjs', 'ctx.decodeAudioData(data)'],
    ['audio/osc.mjs', 'atob (data)'], ['index.mjs', 'data:audio/wav;base64,UkZG'],
    ['compose/styles.mjs', 'export const bytes="' + 'AA+/'.repeat(400) + '"'],
  ] as const) {
    assert.throws(() => assertSynthAssets(new Map([[name, Buffer.from(body)]])), /sound bank|sample/i, name);
  }
  // The media session creates one silent frame from scratch to claim the audio route.
  assertSynthAssets(new Map([['audio/play.mjs', Buffer.from("'data:audio/wav;base64,' + btoa(generateSilence())")]]));
});
