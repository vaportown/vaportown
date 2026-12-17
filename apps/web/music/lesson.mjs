// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Build the diagrams from the notes the player will sound. They add no client
// bundle and remain readable alongside the exercise with scripting off.
import {check, formatTrack} from 'vapor-music';
import {asLines} from './open/text.mjs';

const white = [0, 2, 4, 5, 7, 9, 11];
const flatNames = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

function keyboard(pitches) {
  const names = [...pitches].map(n => flatNames[n]).join(' ');
  const key = (note, x, width, height, kind) => {
    const label = flatNames[note];
    return `<rect class="${kind}" x="${x}" y="0" width="${width}" height="${height}" rx="2"/>` +
      (pitches.has(note) ? `<circle cx="${x + width / 2}" cy="${height - 26}" r="4"/>` +
        `<text x="${x + width / 2}" y="${height - 7}" class="${kind}">${label}</text>` : '');
  };
  return `<figure><figcaption data-type="ui">${names}</figcaption>` +
    `<svg viewBox="0 0 280 86" role="img" aria-label="Piano keys marked for ${names}">` +
    white.map((n, i) => key(n, i * 40, 40, 86, 'natural')).join('') +
    white.map((n, i) => white.includes(n + 1) || n === 11 ? '' : key(n + 1, i * 40 + 28, 24, 51, 'accidental')).join('') +
    '</svg></figure>';
}

function drumGrid(events) {
  const row = (label, lane, bar = 0) => {
    const hits = new Set(events.filter(e => e.lane === lane).map(e => 2 * (e.beat - 4 * bar)));
    return `<tr><th scope="row">${label}</th>` +
      Array.from({length: 8}, (_, i) => hits.has(i) ? '<td><b>x</b></td>' : '<td>.</td>').join('') + '</tr>';
  };
  return '<table class="beat-grid"><caption>Two bars of kick against a repeating snare and hat</caption>' +
    '<thead><tr><th>Part</th>' + ['1', '&amp;', '2', '&amp;', '3', '&amp;', '4', '&amp;'].map(n => `<th>${n}</th>`).join('') +
    '</tr></thead><tbody>' + row('Kick 1', 'k') + row('Kick 2', 'k', 1) + row('Snare', 's') + row('Hat', 'h') + '</tbody></table>';
}

function diagram(slug, {events, sections}, pairs, escape) {
  if (slug === 'circle-of-fifths') {
    return '<nav aria-label="Major scales in clockwise order"><ol class="fifths">' +
      pairs.map(({from, to, score}) =>
        `<li><a href="/music/${escape(score)}" target="_blank" rel="noopener" aria-label="${from} to ${to} in a new tab">${from}</a></li>`
      ).join('') + '</ol><p>Select a key to open two scales in a new tab. Press Play to hear them in order.</p></nav>';
  }
  if (slug === '808-drum-machine') return drumGrid(events);
  if (!(slug.endsWith('-scale') || slug === 'piano-scales' || slug === 'piano-chords')) return '';
  return '<div class="keyboards">' + sections.map((_, i) =>
    keyboard(new Set(events.filter(e => e.section === i).map(e => e.pitch % 12)))
  ).join('') + '</div>';
}

export function lessonHtml(studio, {FIFTH_PAIRS, studioLinks}, escape) {
  const stepText = value => value.split('`').map((part, i) =>
    i % 2 ? `<code>${escape(part)}</code>` : escape(part)
  ).join('');
  const result = check(studio.initialScore);
  if (result.warnings.length || !result.performance.events.length || formatTrack(result.track) !== studio.initialScore) {
    throw new Error(`Invalid or noncanonical starting score for ${studio.slug}: ${result.warnings.join(', ')}`);
  }
  return [
    `<p>${escape(studio.summary)}</p>`,
    `<p class="lesson-pattern" data-type="code">${escape(studio.pattern)}</p>`,
    diagram(studio.slug, result.performance, FIFTH_PAIRS, escape),
    '<ol>' + studio.highlights.map(step => `<li>${stepText(step)}</li>`).join('') + '</ol>',
    ...studio.faqs.map(f => `<details><summary>${escape(f.question)}</summary><p>${escape(f.answer)}</p></details>`),
    '<details><summary>Starting score</summary>',
    `<pre>${escape(asLines(studio.initialScore))}</pre>`,
    `<a href="/music/${escape(studio.initialScore)}" target="_blank" rel="noopener">Open the starting score in a new tab</a></details>`,
    '<h3>Related exercises and references</h3>',
    '<ul>' + studioLinks(studio).map(([name, href]) => `<li><a href="${escape(href)}">${escape(name)}</a></li>`).join('') + '</ul>',
  ].join('\n');
}
