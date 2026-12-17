// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {defineVaporScore} from '../audio/element.mjs';
import {scoreURL} from '../track/source.mjs';
import {embeddedScore} from './embed-code.mjs';

defineVaporScore();
const frame = document.querySelector('vapor-score');
const link = document.getElementById('open-score');
const fallback = document.getElementById('fallback');
function load() {
  frame.removeAttribute('score');
  frame.hidden = link.hidden = true;
  fallback.hidden = false;
  fallback.textContent = 'This player needs a Vapor Music score. Open a score and choose Embed.';
  const score = embeddedScore(location.hash);
  if (!score) return;
  try { link.href = scoreURL(score, location.origin); }
  catch { return; }
  frame.score = score;
  frame.hidden = link.hidden = false;
  fallback.hidden = true;
}
load();
addEventListener('hashchange', load);
