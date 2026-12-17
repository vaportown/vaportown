// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Read the score from an address, edit it as lines, and label changes during playback.

const root = '/music/';

/** Keep part and drum names intact in the cue and on the piano roll. */
export function changeLabel({kind, text}) {
  return kind === 'notes' ? text.replace(/^(.+) new pattern$/, 'new pattern on $1') : text;
}

/** A score may already call its second scene “Next”. */
export function nextCue(scene, changes) {
  const label = scene === 'Next' ? 'Next' : 'Next · ' + scene;
  return [label, ...changes.slice(0, 4)].join(' · ');
}

/**
 * The score in a page address, or null when the address holds none.
 * A typed `#` (as in F#m7) ends the path as far as a browser is concerned, so
 * the fragment is read as the rest of the score.
 */
export function scoreFromAddress(pathname, hash = '') {
  const at = pathname.indexOf(root);
  if (at < 0) return null;
  const path = pathname.slice(at + root.length);
  let raw = /^play\/?$/.test(path) && hash.startsWith('#/') ? hash.slice(2) : path + hash;
  // The score reader decodes each segment once. Preserve nested escapes
  // and whitespace that the editor could mistake for indentation.
  // A literal backslash would turn into a path separator on reload.
  try {
    const decoded = decodeURI(raw);
    if (!raw.includes('%25') && !/[\s\\]/.test(decoded)) raw = decoded;
  } catch { /* Let the score reader report malformed escapes. */ }
  let end = raw.length;
  while (end > 0 && raw.charCodeAt(end - 1) === 47) end--;
  const score = raw.slice(0, end);
  return /^v(?:19|[2-9]\d|\d{3,})(?:[./]|$)/.test(score) ? score : null;
}

// Keep line and field boundaries intact. Only titles allow spaces.
function titleWords(score) {
  return score.replace(/^v\d+\.[^/]*/, head => head.replace(/%20| +/g, '-'));
}

export function rewriteIssue(score) {
  if (/[\uD800-\uDFFF]/u.test(score)) return 'Replace the incomplete character in the score.';
  if (score.includes('%') && /%(?!23)/.test(titleWords(score)))
    return 'Remove % from the title or replace URL escapes in the score.';
  return '';
}

// Studio and the embedded player expect compact text. Spell sharps the
// same way as the score reader, without decoding escaped delimiters.
export function portableText(score) {
  const issue = rewriteIssue(score);
  if (issue) throw new RangeError(issue);
  return titleWords(score).replace(/%23|#/g, 's');
}

const scene = /^[A-Z][A-Za-z0-9]*=/;

/** For editing: each `/` of the link becomes a line, and a scene is spread over indented lines, one part to a line. */
export const asLines = score => score.split('/').map(line => scene.test(line) ? line.split(';').join(';\n  ') : line).join('\n');

/** The link text for edited lines. An indented line continues the line above it; blank lines mean nothing. */
export function asScore(lines) {
  const out = [];
  for (const raw of lines.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^\s/.test(raw) && out.length) out[out.length - 1] += (/[;=]$/.test(out.at(-1)) ? '' : ';') + line;
    else out.push(line);
  }
  return out.join('/').replace(/^(?:https?:\/\/[^/]+)?\/music\//i, '').replace(/\?[^#]*/, '').replace(/^play\/?#\//, '');
}
