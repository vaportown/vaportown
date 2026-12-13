// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The tap tool uses up to eight intervals since the last pause. Keep the
// measurement separate from the whole-number tempo offered by this control.
export function measureTaps(times) {
  const end = times.length - 1;
  let start = end;
  while (start > 0 && end - start < 8 && times[start] - times[start - 1] <= 2500) start--;
  if (start === end || times[end] <= times[start]) return null;
  const bpm = 60000 / ((times[end] - times[start]) / (end - start));
  return {bpm, tempo: Math.max(52, Math.min(200, Math.round(bpm)))};
}

// A canonical score at 100 BPM has no tempo field. Put it back after the
// title before the next edit. Leave note data and scene tempo overrides alone.
export function withTempo(score, tempo) {
  const fields = score.split('/');
  const i = fields.findIndex(field => field.startsWith('tempo='));
  fields.splice(i < 0 ? 1 : i, i < 0 ? 0 : 1, 'tempo=' + tempo);
  return fields.join('/');
}
