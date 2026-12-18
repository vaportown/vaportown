// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {Marked, Renderer} from 'marked';
import {render, scoreURL} from 'vapor-music';
import {embedCode} from './open/embed-code.mjs';

const pages = ['language', 'composing', 'stems', 'media', 'reference'];
const escape = text => text.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const scoreIn = text => /^(?:https:\/\/vapor\.town\/music\/)?(v19\.[A-Za-z0-9\-._~,;:=+/*]+)$/.exec(text)?.[1];
const origin = 'https://vapor.town';
const play = score => escape(scoreURL(score, origin).slice(origin.length));

// All three hosts start with the same four bars, including the standalone iframe.
export function comparisonExamples(html) {
  const courtyard = 'v19.Courtyard/tempo=120/human=0/auto=off/bass:sub/lead:sine/A=chords:C,G,Am,F;bass:C3,G2,A2,F2;lead:E4G4A4G4,D4G4A4B4,C5B4A4G4,A4G4F4E4';
  const pattern = `setcps(0.5)
stack(
  note("<c3 g2 a2 f2>").s("sine").gain(0.32).clip(0.98),
  note("<[e4 g4 a4 g4] [d4 g4 a4 b4] [c5 b4 a4 g4] [a4 g4 f4 e4]>")
    .s("sine").gain(0.28).clip(0.95)
).attack(0.006).sustain(1).release(0.015)`;
  return html
    .replaceAll('__COURTYARD__', () => escape(courtyard))
    .replace('__STRUDEL_REPL__', () => 'https://strudel.cc/#' + encodeURIComponent(Buffer.from(pattern).toString('base64')))
    .replace('__STRUDEL_CODE__', () => escape(pattern))
    .replaceAll('__EMBED_CODE__', () => escape(embedCode(courtyard)));
}

function link(href, page, version) {
  const score = scoreIn(href);
  if (score) return play(score);
  if (/^https?:\/\//.test(href)) return escape(new URL(href).href);
  const [file, hash] = href.split('#');
  const name = file ? /^([a-z]+)\.md$/.exec(file)?.[1] : page;
  if (pages.includes(name)) return '#' + name + (hash ? '-' + escape(hash) : '');
  if (!/^(?:\.\.\/)?[\w./-]+(?:#[\w-]+)?$/.test(href)) throw Error('Invalid guide link in ' + page);
  const path = href.startsWith('../') ? href.slice(3) : 'docs/' + href;
  return 'https://github.com/vaportown/vapor-music/blob/v' + version + '/' + path;
}

// Keep a short label in the phone drawer. Links use the full manual
// heading so a saved fragment survives navigation changes.
const shortTitle = {
  'composing-hear-a-change-in-context': 'Listen in context',
  'composing-feeling-to-tempo-and-key': 'Tempo and key',
  'composing-pass-a-line-between-two-synths': 'Trade a synth line',
  'composing-concert-forms-and-devices': 'Concert forms',
  stems: 'Export stems',
  'stems-render-stems-in-javascript': 'Stems in JavaScript',
  media: 'Audio to MIDI',
  'media-put-the-parts-on-one-timeline': 'Align the parts',
  'media-choose-the-passage-and-instrument': 'Choose a passage',
  'media-read-a-take-as-an-agent': 'Read a take',
  'media-analyze-wav-data-in-javascript': 'WAVs in JavaScript',
  'media-install-the-optional-models': 'Optional models',
  'media-measure-the-result-from-a-source-checkout': 'Measure accuracy',
  'reference-styles-the-composer-knows': 'Style reference',
};

// Compile the manual from the same release as the player. Keep the headings,
// links, and table data in HTML so a failed script cannot strand a reader.
function reference(page, source, contents, pieces, version, classifyProseColumns) {
  const renderer = new Renderer();
  const seen = new Set();
  const inline = cell => renderer.parser.parseInline(cell.tokens);
  renderer.html = renderer.image = ({raw}) => escape(raw);
  renderer.link = token => {
    const study = /^https:\/\/vapor\.town\/music#style-([a-z0-9]+)$/.exec(token.href);
    if (study && pieces.has(study[1]))
      return `<a data-type="ui" href="/music#style-${study[1]}">${inline(token)} →</a>`;
    return `<a href="${link(token.href, page, version)}">${inline(token)}</a>`;
  };
  let example = 0;
  renderer.code = ({text, lang}) => {
    const score = scoreIn(text);
    const label = lang === 'sh' ? 'Shell' : lang === 'js' ? 'JavaScript' : null;
    if (label) {
      const id = `example-${page}-${++example}`;
      return `<div class="snippet-heading" data-type="ui"><span>${label}</span><button type="button" data-copy="${id}" hidden>Copy</button></div>
        <pre><code id="${id}">${escape(text)}</code></pre>`;
    }
    if (!score) return `<pre><code>${escape(text)}</code></pre>`;
    return `<pre class="score"><code>${escape(text)}</code></pre><p class="open" data-type="ui"><a href="${play(score)}">Play this</a></p>`;
  };
  renderer.heading = token => {
    const {depth, text} = token;
    const key = depth === 1 ? page : page + '-' + slug(text);
    let id = key;
    for (let i = 2; seen.has(id); i++) id = key + '-' + i;
    seen.add(id);
    if (depth <= 2) contents.push([id, shortTitle[id] ?? text, depth]);
    const tag = 'h' + Math.min(6, depth + 1);
    return `<${tag} id="${id}">${inline(token)}</${tag}>`;
  };
  renderer.table = ({header, rows}) => {
    const names = header.map(h => h.text);
    if (names.join() === 'Style ID,BPM,Arrangement') {
      const entries = rows.map(([word, tempo, description]) => {
        const id = /^`([a-z0-9]+)`$/.exec(word.text)?.[1];
        if (!pieces.has(id) || !description.text.includes('/music#style-' + id + ')'))
          throw Error('Missing music study for ' + word.text);
        return `<div>
          <dt>${inline(word)} <span>${inline(tempo)} BPM</span></dt>
          <dd data-type="reading">${inline(description)}</dd>
        </div>`;
      });
      return `<dl class="style-index">${entries.join('')}</dl>`;
    }
    // Decide once per column, before including the compact layout's labels.
    const text = cell => renderer.parser.parseInline(cell.tokens, renderer.parser.textRenderer);
    const prose = classifyProseColumns(rows.map(row => row.map(text)), {headers: header.map(text)});
    const columns = header.map(h => `<th scope="col">${inline(h)}</th>`);
    const body = rows.map(row => {
      const cells = row.map((cell, index) => {
        const label = `<span class="cell-label" data-type="ui" aria-hidden="true">${escape(names[index])}</span>`;
        const value = inline(cell);
        const short = /^`[^`]{1,24}`$/.test(cell.text) || /^\d+(?:[–-]\d+)?$/.test(cell.text);
        const tag = index ? 'td' : 'th scope="row"';
        const kind = short ? 'term' : prose[index] ? 'is-prose' : 'value';
        return `<${tag} class="${kind}" data-type="${kind === 'is-prose' ? 'reading' : 'ui'}">${label}<span>${value}</span></${index ? 'td' : 'th'}>`;
      });
      return `<tr>${cells.join('')}</tr>`;
    });
    return `<div class="table"><table data-columns="${names.length}"${names[0] === 'idiom' ? ' class="patterns"' : ''}><thead><tr>${columns.join('')}</tr></thead><tbody>${body.join('')}</tbody></table></div>`;
  };
  return new Marked().parse(source, {renderer, async: false});
}

// One pair per instrument. Both traces use the same stereo RMS scale.
export function roomPair(instrument) {
  function take(room) {
    const score = `v19.Air/tempo=96/key=Am/human=0/auto=off/space=${room}/line:${instrument}.rev66/A=chords:Am;line:E5--.B4C5-.A4-......`;
    const {left, right, rate} = render(score);
    const frames = Math.round(rate / 50);
    const levels = Array.from({length:160}, (_, bin) => {
      let energy = 0;
      for (let i = bin * frames; i < (bin + 1) * frames; i++) {
        energy += left[i] ** 2 + right[i] ** 2;
      }
      const db = 10 * Math.log10(energy / (2 * frames));
      return Math.max(0, Math.min(32, Math.round((db + 80) * .4)));
    });
    return {score, levels};
  }
  return {booth: take('booth'), chamber: take('chamber')};
}

function roomOptions() {
  return ['Flute', 'Violin', 'Kora'].map(name => {
    const id = name.toLowerCase();
    const pair = escape(JSON.stringify(roomPair(id)));
    return `<option value="${id}" data-pair="${pair}">${name}</option>`;
  }).join('');
}

export function compileGuide(files, demos, version, classifyProseColumns) {
  const contents = [
    ['start', 'Play a score', 1], ['desktop', 'Open on desktop', 1], ['lessons', 'Listening exercises', 1], ['hooks', 'Synth hooks and breaks', 1],
    ['rooms', 'Hear the room', 2], ['export', 'Audio, MIDI, and stems', 1], ['recording', 'Start with a recording', 2],
    ['agents', 'Write with an agent', 1], ['dj', 'Live DJ sets', 1],
    ['embed', 'Embed the engine', 1], ['change-bar-example', 'Edit during playback', 2],
    ['strudel', 'Compare with Strudel', 1],
  ];
  const pieces = new Map(demos.filter(d => !d.archived).map(d => [d.genre, d]));
  const sections = pages.map(name => {
    const doc = files.get('docs/' + name + '.md').toString();
    if (!doc.startsWith('# ')) throw Error('Missing score guide ' + name);
    return `<section class="page">${reference(name, doc, contents, pieces, version, classifyProseColumns)}</section>`;
  });
  const links = contents.map(([id, text, level]) => `<li class="l${level}"><a href="#${id}">${escape(text)}</a></li>`);
  return {rooms: roomOptions(), html: sections.join('\n'), links: `<ul>${links.join('')}</ul>`};
}
