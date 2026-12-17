// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { adsr, tau } from "vapor-music/dsp";
import { fft } from "vapor-music/analyze";

export const LAB_RATE = 44100;
const carrier = 220;

// Use one signal for the speaker and both plots. The modulator advances
// independently, including when its ratio to the carrier is fractional.
export function bellPreview(ratio: number, index: number, decay: number) {
  const level = adsr({ a: 0.006, d: decay, s: 0.22, r: 0.35 }, 0.68);
  const depth = adsr({ a: 0.004, d: decay * 0.7, s: 0.1, r: 0.25 }, 0.65);
  const sound = new Float32Array(Math.round(1.4 * LAB_RATE));
  for (let i = 0; i < sound.length; i++) {
    const t = i / LAB_RATE;
    const phase = tau * carrier * t;
    sound[i] = Math.sin(phase + index * depth(t) * Math.sin(phase * ratio)) * level(t) * 0.65;
  }

  // Analyze the attack with a Hann window. A unit sine on a bin has
  // magnitude N/4 after windowing. Keep the same scale for every preset.
  const n = 4096;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  for (let i = 0; i < n; i++) re[i] = sound[i]! * (0.5 - 0.5 * Math.cos(tau * i / n));
  fft(re, im);
  const bins = Array.from({ length: 1 + Math.floor(3000 * n / LAB_RATE) }, (_, i) => ({
    hz: i * LAB_RATE / n,
    amplitude: Math.hypot(re[i]!, im[i]!) * 4 / n,
  }));
  return { sound, bins, level };
}
