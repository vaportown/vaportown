// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Keep synthesis off the UI thread. Transfer the same samples to the waveform
// and the audio loop so changing the delivery always changes both.
import {createRenderer, noteCache, parseTrack, perform} from '../index.mjs';

const cache = noteCache(12);
self.onmessage = ({data: {revision, text}}) => {
  try {
    // Perform the whole phrase for gate lengths and pitch memory. Render
    // only the first pass and its repeat, even in a long scene.
    const track = parseTrack(text);
    const performance = perform(track);
    const {beatsPerBar, meter, tempo, rubato, bars, end} = performance.sections[0];
    const timing = {scene: {beatsPerBar, meter, tempo, rubato, bars, start: 0}, track: {swing: track.swing}};
    const rate = 24000;
    const frames = Math.ceil(rate * end * Math.min(2, bars) / bars);
    const [left, right] = createRenderer(performance, {rate, tail: 0, cache}).render(frames);
    const fade = Math.min(Math.round(rate * .004), Math.floor(left.length / 2));
    for (let i = 0; i < fade; i++) {
      const j = left.length - i - 1, gain = i / fade;
      left[i] *= gain; right[i] *= gain; left[j] *= gain; right[j] *= gain;
    }
    self.postMessage({revision, left, right, rate, timing}, [left.buffer, right.buffer]);
  } catch (error) {
    self.postMessage({revision, error: error.message});
  }
};
