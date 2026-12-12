// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Keep synthesis off the UI thread. Transfer the same samples to the waveform
// and the audio loop so changing the delivery always changes both.
import {noteCache, render} from '../index.mjs';

const cache = noteCache(12);
self.onmessage = ({data: {revision, text}}) => {
  try {
    const {left, right, rate} = render(text, {rate: 24000, tail: 0, cache});
    const fade = Math.min(Math.round(rate * .004), Math.floor(left.length / 2));
    for (let i = 0; i < fade; i++) {
      const j = left.length - i - 1, gain = i / fade;
      left[i] *= gain; right[i] *= gain; left[j] *= gain; right[j] *= gain;
    }
    self.postMessage({revision, left, right, rate}, [left.buffer, right.buffer]);
  } catch (error) {
    self.postMessage({revision, error: error.message});
  }
};
