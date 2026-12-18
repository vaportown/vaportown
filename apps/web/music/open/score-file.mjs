// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {performanceFor} from '../check.mjs';
import {formatTrack} from '../track/parse.mjs';
import {scoreURL} from '../track/source.mjs';
import {portableText, rewriteIssue} from './text.mjs';

// Preflight the same address before staging a mix and before opening a
// score. Formatting a decoded slash could introduce a second instruction.
export function playerSource(score, result) {
  const source = result.warnings.length || rewriteIssue(score) ? score : formatTrack(result.track);
  scoreURL(source);
  return source;
}

export function save(name, bytes, type) {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], {type});
  const link = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: name});
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(link.href), 4000); }
}

// Use the same admission check as Studio, including warnings. Keep the
// original spelling of a valid draft, even during a separate audio render.
export function saveScore(source) {
  const score = portableText(source);
  const {track} = performanceFor(score);
  const bytes = new TextEncoder();
  if (bytes.encode(JSON.stringify({version: 1, score, credits: []})).length > 131072)
    throw new RangeError('Shorten the score to fit a 128 KiB desktop project.');
  const title = track.title.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 96).toLowerCase();
  const name = (title || 'vapor-music') + '.v19';
  save(name, score, 'text/plain;charset=utf-8');
  return name;
}
