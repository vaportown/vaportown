// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {build} from 'esbuild';
import {check} from 'vapor-music';
import {instruments} from 'vapor-music/track';
import {comparisonExamples, compileGuide} from './guide.mjs';
import {footer, navigation} from './shell.mjs';
import {demoCatalog} from './demos.mjs';
import {barStarts, formatTime} from './open/scrubber.mjs';
import {lessonHtml} from './lesson.mjs';
import {cssColour, partColours} from './open/part-art.mjs';

const source = path.dirname(fileURLToPath(import.meta.url));
const publicRoot = path.resolve(source, '../public');
const require = createRequire(import.meta.url);
const sha = data => createHash('sha256').update(data).digest('hex');
const CANONICAL_ORIGIN = 'https://vapor.town';

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

async function loadMusicRoutesModule() {
  const bundled = await build({
    stdin: {
      contents: [
        "export * from '../src/music-studio-catalog.ts';",
        "export { default as SETUP } from '../src/data/tool-guides.json';",
        "export { markedHarnessText } from '../src/lib/harness-names.ts';",
        "export { classifyProseColumns } from '../src/lib/table-columns.ts';",
      ].join("\n"),
      resolveDir: source,
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  });
  const mod = {exports: {}};
  const fn = new Function('module', 'exports', 'require', bundled.outputFiles[0].text);
  fn(mod, mod.exports, require);
  return mod.exports;
}

const OG_SCENE_IDS = [
  'blue-hour',
  'golden-sunset',
  'cerulean-midday',
  'rose-dawn',
  'amber-dusk',
  'moonlit-bio',
  'silver-clearing',
  'tropical-lagoon',
  'indigo-moonrise',
  'apricot-morning',
  'pacific-gale',
  'violet-afterglow',
];

function pickMusicOgSceneVideoUrl(title) {
  let hash = 0x811c9dc5;
  const normalized = String(title).trim().toLowerCase();
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const sceneId = OG_SCENE_IDS[(hash >>> 0) % OG_SCENE_IDS.length] ?? 'blue-hour';
  return `${CANONICAL_ORIGIN}/og/scene-${sceneId}.mp4`;
}

function buildStudioPageHtml(playerTemplate, studio, catalog) {
  const canonicalUrl = `${CANONICAL_ORIGIN}${studio.path}`;
  const imageUrl = `${CANONICAL_ORIGIN}${studio.ogImage}`;
  const videoUrl = pickMusicOgSceneVideoUrl(studio.title.replace(/ · Vapor Music$/, ''));
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {'@type': 'ListItem', position: 1, name: 'Vapor', item: `${CANONICAL_ORIGIN}/`},
          {'@type': 'ListItem', position: 2, name: 'Vapor Music', item: `${CANONICAL_ORIGIN}/music`},
          {'@type': 'ListItem', position: 3, name: studio.navLabel, item: canonicalUrl},
        ],
      },
      {
        '@type': 'WebApplication',
        name: studio.title.replace(/ · Vapor Music$/, ''),
        applicationCategory: 'MultimediaApplication',
        browserRequirements: 'Web Audio for playback and WebGL 2 for the 3D roll',
        url: canonicalUrl,
        image: imageUrl,
        description: studio.description,
        offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'},
      },
      {
        '@type': 'LearningResource',
        name: studio.h1,
        description: studio.summary,
        learningResourceType: 'Listening exercise',
        educationalUse: 'Composition and ear training',
        url: canonicalUrl,
      },
      {
        '@type': 'FAQPage',
        mainEntity: studio.faqs.map(faq => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {'@type': 'Answer', text: faq.answer},
        })),
      },
    ],
  };

  let html = playerTemplate;
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${escapeXml(studio.description)}" />`,
  );
  html = html.replace(
    /<title>[^<]*<\/title>/,
    `<title>${escapeXml(studio.title)}</title>`,
  );
  html = html.replace(
    '<link rel="canonical" href="https://vapor.town/music" />',
    `<link rel="canonical" href="${escapeXml(canonicalUrl)}" />`,
  );
  html = html.replace(
    '<link rel="alternate" type="text/markdown" title="Vapor Music agent skill (Markdown)" href="/music/skill.md" />',
    `<link rel="alternate" type="text/markdown" title="${escapeXml(studio.title)} (Markdown)" href="${escapeXml(studio.mdPath)}" />\n    <link rel="alternate" type="application/atom+xml" title="Vapor Engineering Blog (Atom)" href="/blog/atom.xml" />`,
  );
  html = html.replaceAll(
    'content="Vapor Music · Write, play, and share a score"',
    `content="${escapeXml(studio.title)}"`,
  );
  html = html.replaceAll(
    'content="Change a beat, edit a chord, and play the result in your browser. Share a link that contains the score, or export MIDI, WAV, and separate tracks."',
    `content="${escapeXml(studio.description)}"`,
  );
  html = html.replace(
    '<meta property="og:url" content="https://vapor.town/music" />',
    `<meta property="og:url" content="${escapeXml(canonicalUrl)}" />`,
  );
  html = html.replaceAll(
    'content="https://vapor.town/og/vapor-music.png"',
    `content="${escapeXml(imageUrl)}"`,
  );
  html = html.replaceAll(
    'content="https://vapor.town/og/vapor-music.mp4"',
    `content="${escapeXml(videoUrl)}"`,
  );
  html = html.replaceAll(
    'content="Vapor Music, a sequencer you can share in a link"',
    `content="${escapeXml(studio.ogAlt)}"`,
  );
  html = html.replace(
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll('<', '\\u003c')}</script>`,
  );
  const lesson = lessonHtml(studio, catalog, escapeXml);
  const isTapper = studio.slug === 'tap-tempo';
  html = html.replace(
    '<a href="/music">Music</a>\n      <a class="lessons" href="/music/docs#lessons">Lessons</a>',
    `<a href="/music">Music</a><span aria-current="page">${escapeXml(studio.navLabel)}</span>
      <button type="button" id="lesson-open" aria-haspopup="dialog" aria-controls="lesson">Lesson</button>`,
  );
  html = html.replace(
    '<main aria-label="Vapor Music">',
    `<main aria-label="${escapeXml(studio.navLabel)}" data-studio-mode="${studio.slug}" data-studio-score="${escapeXml(studio.initialScore)}">`,
  );
  html = html.replace(
    '<h1 id="title">Vapor Music</h1>',
    `<h1 id="title">${escapeXml(studio.h1)}</h1>`,
  );
  html = html.replace(
    '<span id="meta"></span>',
    '<span id="meta"></span>' + (isTapper
      ? '<span id="tap-reading" role="status">Tap once per beat</span>'
      : `<span id="lesson-pattern">${escapeXml(studio.pattern)}</span>`),
  );
  if (isTapper) {
    html = html.replace('<div class="actions">',
      '<div class="actions"><button id="tap-bpm-btn" type="button" class="primary" aria-keyshortcuts="t">Tap BPM (T)</button>');
  }
  html = html.replace(
    '<noscript><p>This instrument needs JavaScript. Enable it and reload to play.</p></noscript>',
    `<dialog id="lesson" class="library-dialog" aria-labelledby="lesson-title">
      <header><h2 id="lesson-title">${escapeXml(studio.h1)}</h2>
        <form method="dialog"><button type="submit" autofocus>Close</button></form></header>
      <div class="lesson-content">${lesson}</div>
    </dialog>
    <noscript><article class="lesson-content">
      <h1>${escapeXml(studio.h1)}</h1>
      <p>Enable JavaScript to play and edit the score. You can follow the exercise below without audio.</p>
      ${lesson}
    </article></noscript>`,
  );
  return html;
}

async function addTree(files, directory, prefix) {
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const file = path.join(directory, entry.name);
    const name = prefix + '/' + entry.name;
    if (entry.isDirectory()) await addTree(files, file, name);
    else if (entry.isFile()) {
      if (files.has(name)) throw Error('Duplicate music asset ' + name);
      files.set(name, await readFile(file));
    }
  }
}

// Keep recordings, decoders, and embedded banks out of the open score renderer.
export function assertSynthAssets(files) {
  for (const [name, contents] of files) {
    if (/^voice\/|(?:^|\/)emma-bank\.|\.(?:wav|aiff?|flac|mp[34]|m4a|ogg|opus|aac|pcm|sf[23])$/i.test(name))
      throw Error('Unexpected sample asset ' + name);
    if (!/^(?:audio\/|track\/|compose\/|open\/|index\.|check\.)/.test(name) || !/\.m?js$/.test(name)) continue;
    const source = Buffer.from(contents).toString('utf8');
    if (/\batob\s*\(|\bdecodeAudioData\b|data:audio\/[^,'"\s]+,[A-Za-z0-9+/]|[A-Za-z0-9+/]{1024}/.test(source))
      throw Error('Unexpected sample decoder or embedded sound bank in ' + name);
  }
}

// Assemble the versioned music asset tree in memory before writing it to public/.
export async function musicAssets() {
  const root = path.dirname(require.resolve('vapor-music/package.json'));
  const files = new Map();
  await addTree(files, path.join(root, 'runtime'), 'runtime');
  for (const name of ['score.mjs', 'sound.mjs', 'LICENSE', 'THIRD_PARTY.md'])
    files.set(name, await readFile(path.join(root, name)));
  await addTree(files, path.join(root, 'licenses'), 'licenses');
  // The open score (edition 19 on): the language, the synthesizer and the composer, with the player that draws them.
  for (const tree of ['track', 'audio', 'compose']) await addTree(files, path.join(root, tree), tree);
  // These CLI and desktop planners depend on the entire listening library.
  // The web player fetches only the selected score.
  files.delete('compose/production.mjs');
  files.delete('compose/set.mjs');
  // Recording import runs in Studio and the CLI. Its WAV reader is outside the browser tree.
  files.delete('audio/recording.mjs');
  files.delete('audio/media-dsp.mjs');
  files.delete('audio/media-notes.mjs');
  files.delete('audio/media-snare.mjs');
  for (const name of ['index.mjs', 'check.mjs', 'skill/SKILL.md', 'docs/language.md', 'docs/composing.md', 'docs/reference.md', 'docs/dj.md', 'docs/stems.md', 'docs/media.md'])
    files.set(name, await readFile(path.join(root, name)));
  // Keep every hand-written melody in the guide, including scores originally
  // written with vowel patches. Use the browser instruments for those parts.
  const {tracks} = await import(pathToFileURL(path.join(root, 'examples/tracks.mjs')));
  const {check, formatTrack, instrument} = await import(pathToFileURL(path.join(root, 'index.mjs')));
  const synths = new Map([['oohs', 'shimmer'], ['voice', 'filament'], ['chop', 'pluck']]);
  const examples = tracks.map(({name, text}) => {
    const {track, performance: original} = check(text);
    for (const part of track.parts) {
      const synth = synths.get(part.inst);
      if (!synth) continue;
      // Patches have different default registers. Pin the original centre
      // so scale degrees resolve to the same octave after substitution.
      if (!part.params.some(p => p.name === 'reg'))
        part.params.push({name: 'reg', args: [String(instrument(part.inst).center)]});
      part.inst = synth;
      part.params = part.params.filter(p => p.name !== 'vowel');
    }
    const score = formatTrack(track);
    const {warnings, performance} = check(score);
    if (warnings.length || performance.parts.some(p => p.family === 'voice' || p.inst === 'choirpad'))
      throw Error('Expected an instrumental example without warnings in ' + name);
    if (original.events.length !== performance.events.length || original.events.some((e, i) =>
      e.pitch !== performance.events[i].pitch || e.beat !== performance.events[i].beat))
      throw Error('Instrument change moved notes in ' + name);
    return {name, text: score};
  });
  files.set('examples/tracks.mjs', Buffer.from('export const tracks = ' + JSON.stringify(examples) + ';\n'));
  await addTree(files, path.join(source, 'open'), 'open');
  // Music pages are static HTML. Reuse the site shell without shipping a second router.
  const shell = await build({
    entryPoints: [path.join(source, 'navigation.mjs'), path.join(source, 'open/site.css')],
    bundle: true, minify: true, write: false, outdir: 'open', outExtension: {'.js': '.mjs'},
    jsx: 'automatic', platform: 'browser', format: 'esm', external: ['/brand/*'],
  });
  for (const file of shell.outputFiles) files.set('open/' + path.basename(file.path), file.contents);
  const selector = await build({
    entryPoints: [require.resolve('@vaportown/ui/search-select')], platform: 'browser', format: 'esm',
    bundle: true, write: false, minify: true,
  });
  files.set('open/search-select.mjs', selector.outputFiles[0].contents);
  files.set('open/search-select.css', await readFile(require.resolve('@vaportown/ui/search-select.css')));
  await addTree(files, path.join(source, 'musicbox'), 'runtime/musicbox');
  await addTree(files, path.join(source, 'vendor'), 'runtime');
  await addTree(files, path.join(source, 'transfer'), 'runtime/transfer');
  files.delete('runtime/transfer/index.html');

  assertSynthAssets(files);
  const {manifest} = await import(pathToFileURL(path.join(root, 'runtime/painter/tiny-assets.mjs')));
  for (const [name, checksum] of manifest) {
    if (sha(files.get('runtime/models/' + name)) !== checksum) throw Error('Invalid music model ' + name);
  }
  const three = await build({
    entryPoints: [path.join(source, 'three.mjs')], platform: 'browser', format: 'esm',
    bundle: true, write: false, minify: true, legalComments: 'eof',
  });
  files.set('runtime/three.mjs', three.outputFiles[0].contents);
  const threeRoot = path.resolve(path.dirname(require.resolve('three')), '..');
  files.set('runtime/licenses/three.txt', await readFile(path.join(threeRoot, 'LICENSE')));
  // The smart composer's runtime: WebLLM, with the TVM, tokenizer and grammar runtimes it ships inside. Imported only after opt-in.
  const webllm = await build({
    entryPoints: [path.join(source, 'webllm.mjs')], platform: 'browser', format: 'esm',
    bundle: true, write: false, minify: true, legalComments: 'eof',
  });
  files.set('runtime/webllm.mjs', webllm.outputFiles[0].contents);
  const webllmRoot = path.dirname(require.resolve('@mlc-ai/web-llm/package.json'));
  files.set('runtime/licenses/web-llm.txt', await readFile(path.join(webllmRoot, 'LICENSE')));

  const scoreEditor = await build({
    entryPoints: [path.join(source, 'editor/view.mjs')], platform: 'browser', format: 'esm',
    external: ['../track/language.mjs'], bundle: true, write: false, minify: true, metafile: true,
    banner: {js: '/*! CodeMirror and dependencies · licenses in editor-licenses.txt */'}, legalComments: 'eof',
  });
  files.set('open/editor-view.mjs', scoreEditor.outputFiles[0].contents);
  const dependencies = new Set(Object.keys(scoreEditor.metafile.inputs).flatMap(input => {
    const match = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(input);
    return match ? [path.resolve(input.slice(0, match.index), 'node_modules', match[1])] : [];
  }));
  const licenses = await Promise.all([...dependencies].sort().map(async directory => {
    const {name} = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'));
    return name + '\n' + await readFile(path.join(directory, 'LICENSE'), 'utf8');
  }));
  files.set('open/editor-licenses.txt', licenses.join('\n'));
  return files;
}

// Plot the two guitar lines on the same clock as the featured passage.
function featuredPhrase({score, track, performance, genre, passage, cue, start, bar}) {
  const {end, bars, startBar} = passage;
  if (start !== passage.start || bars !== 8 || bar !== startBar + 1) throw Error('Expected an eight-bar highlight');
  // The next guitar stroke anticipates the bar line. End the score here so it
  // cannot sound, even when the tab's timer is late. Keep the preceding bars
  // for the seeded timing, inherited parts, and room sound at the first beat.
  const next = performance.sections[passage.index + 1];
  const cut = next ? score.indexOf('/' + next.name + '=') : score.length;
  const preview = check(score.slice(0, cut));
  if (cut < 1 || preview.warnings.length || preview.performance.seconds !== end ||
      !isDeepStrictEqual(preview.performance.events, performance.events.filter(e => e.section <= passage.index)))
    throw Error('The featured phrase must preserve every note through its last bar');
  const x = time => Math.round(800 * time / (end - start));
  const lines = ['lead', 'reply'].map(id => {
    const notes = performance.events.filter(e => performance.parts[e.part].id === id && e.section === passage.index);
    if (!notes.length) throw Error('Missing guitar part ' + id);
    const pitches = notes.map(e => e.pitch);
    const low = Math.min(...pitches), range = Math.max(...pitches) - low || 1;
    const path = notes.map(({t, d, pitch}) =>
      `M${x(t - start)} ${Math.round(49 - 40 * (pitch - low) / range)}h${Math.max(5, x(d) - 1)}`).join('');
    return `<svg viewBox="0 0 800 58" preserveAspectRatio="none" aria-hidden="true">
          <path stroke="currentColor" stroke-width="6" stroke-linecap="round" d="${path}"/>
        </svg>`;
  });
  return `<figure class="audition" data-piece="${escapeXml(genre)}" data-cut="${cut}" data-end="${end}">
      <figcaption data-type="ui">${escapeXml(track.title)} <span>Highlife · ${track.tempo} BPM</span></figcaption>
      <p>${escapeXml(cue)}</p>
      <button type="button" class="phrase" disabled aria-pressed="false">
        <span class="symbol" aria-hidden="true"></span>
        <span class="phrase-name">Play 8 bars</span>
        <span class="phrase-time">${formatTime(end - start)}</span>
        <span class="line">${lines.join('\n')}</span>
      </button>
      <span id="phrase-status" role="status"></span>
      <div class="follow">
        <a href="#style-${escapeXml(genre)}">Full track and notes →</a>
        <span>Bars ${bar}–${startBar + bars}</span>
      </div>
    </figure>`;
}

// Both the thumbnail and the player use the events compiled from the linked score.
async function demoRows(demos) {
  const root = path.dirname(require.resolve('vapor-music/package.json'));
  const {styleNames} = await import(pathToFileURL(path.join(root, 'index.mjs')));
  const rows = [];
  const missing = new Set([...styleNames, 'chamber-ambient']), published = new Set();
  const scores = path.join(publicRoot, 'music-assets/scores');
  await mkdir(scores, {recursive: true});
  async function thumbnailFor({parts, events, seconds}) {
    const lanes = partColours(parts).map((colour, i) => {
      const notes = events.filter(e => e.part === i);
      const pitches = notes.map(e => e.pitch);
      const low = Math.min(...pitches), range = Math.max(1, Math.max(...pitches) - low);
      const path = notes.map(({t, d, pitch}) => {
        const x = Math.round(800 * t / seconds);
        const y = Math.round(i * 14 + 11 - 8 * (pitch - low) / range);
        return `M${x} ${y}h${Math.max(3, Math.round(800 * d / seconds) - 1)}`;
      }).join('');
      return `<path stroke="${cssColour(colour)}" stroke-width="3" d="${path}"/>`;
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 ${parts.length * 14}" preserveAspectRatio="none">${lanes.join('')}</svg>`;
    const thumbnail = sha(svg) + '.svg';
    published.add(thumbnail);
    await writeFile(path.join(scores, thumbnail), svg);
    return '/music-assets/scores/' + thumbnail;
  }
  for (const demo of demos) {
    const {score, sha256, archived, style, cue, genre, family, start, bar, passage, production, track, performance} = demo;
    published.add(sha256 + '.txt');
    await writeFile(path.join(scores, sha256 + '.txt'), score);
    if (archived) continue;
    const {seconds, sections, parts} = performance;
    if (!missing.delete(genre)) throw Error('Unknown or duplicate style ID ' + genre);
    if (!style?.trim() || !cue?.trim() || !family?.trim()) throw Error('Missing style, family, or cue for ' + sha256);
    if (!Number.isFinite(start) || start < 0 || start >= seconds) throw Error('Invalid highlight for ' + sha256);
    if (track.by) throw Error('A named composer conflicts with the generator credit for ' + sha256);
    const players = parts.filter(p => !p.hidden);
    const label = escapeXml(passage.name + ' · Bar ' + bar);
    const settings = [passage.keyLabel, passage.meter.join('/'), track.space[0]?.name].filter(Boolean);
    const {writing, sound, tryIt, sources} = demo.study;
    const references = sources.map(({title, url}) =>
      `<a href="${escapeXml(url)}" rel="noopener noreferrer" target="_blank">${escapeXml(title)} ↗</a>`);
    const title = escapeXml(track.title);
    const file = track.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const number = String(rows.length + 1).padStart(2, '0');
    const bars = barStarts(sections).map(t => Math.round(t * 1000) / 1000);
    rows.push(`<li id="style-${escapeXml(genre)}" data-genre="${escapeXml(genre)}" data-family="${escapeXml(family)}" data-style="${escapeXml(style)}">
      <button class="listen" type="button" disabled aria-pressed="false" aria-label="Play ${title}" data-seconds="${seconds}">
        <span class="number">${number}</span><span class="symbol" aria-hidden="true"></span>
        <span class="track"><strong>${title}</strong><small>${escapeXml(style)} <span>${track.tempo}&nbsp;BPM</span></small></span>
      </button>
      <div class="roll" role="slider" aria-label="Seek in ${title}" data-bars="[${bars.join(',')}]">
        <img alt="" data-src="${await thumbnailFor(performance)}" decoding="async" />
        <span class="marker" style="left: ${100 * start / seconds}%" aria-hidden="true"></span>
      </div>
      <div class="tools">
        <button type="button" class="highlight" disabled data-start="${start}" aria-label="Play highlight of ${title} at ${formatTime(start)}">Highlight<span>${formatTime(start)}</span></button>
        <button type="button" class="notes" disabled aria-controls="study-${number}" aria-expanded="false" aria-label="Notes for ${title}">Notes</button>
      </div>
      <span class="cue" data-type="reading">${escapeXml(cue)}</span>
      <button type="button" class="stamp" disabled aria-label="Copy track and time for ${title}" title="Copy track and time">
        <span class="elapsed">0:00</span> / <time datetime="PT${Math.round(seconds)}S">${formatTime(seconds)}</time>
        <svg width="14" height="14" aria-hidden="true"><use href="#copy"/></svg>
      </button>
      <a class="open-score" href="/music/s/${sha256}" aria-label="Open score for ${title}">Open<span> score</span> →</a>
      <div class="study" hidden id="study-${number}">
        <div class="score-files" data-type="ui">
          <h3 class="passage">Highlight · ${label}</h3>
          <a download="${file}.v19" href="/music-assets/scores/${sha256}.txt" aria-label="Save score for ${title}">Save score</a>
          <a href="/music/docs#desktop">Desktop guide</a>
        </div>
        <div class="guide">
          <section><h3>Writing</h3><p>${escapeXml(writing)}</p></section>
          <section><h3>Sound</h3><p>${escapeXml(sound)}</p></section>
          <section><h3>Production notes</h3><p class="production">${escapeXml(production)}</p></section>
          <section><h3>Try it</h3><p>${escapeXml(tryIt)}</p>
            <button type="button" class="exercise">Copy exercise<svg width="14" height="14" aria-hidden="true"><use href="#copy"/></svg></button>
          </section>
        </div>
        <p class="patches" data-type="ui" data-ids="${escapeXml(players.map(p => p.inst).join(' '))}">${escapeXml([...settings, ...new Set(players.map(p => p.name))].join(' · '))}</p>
        <div class="sources" data-type="ui"><h3>Sources</h3>${references.join('')}</div>
      </div>
    </li>`);
  }
  // An incremental build must serve exactly the same addresses as a fresh checkout.
  if (missing.size) throw Error('Missing styles ' + [...missing].join(', '));
  for (const file of await readdir(scores)) {
    if (/^[0-9a-f]{64}\.(txt|svg)$/.test(file) && !published.has(file)) await rm(path.join(scores, file));
  }
  return rows.join('\n');
}

export async function prepareMusic() {
  const {version} = require('vapor-music/package.json');
  const files = await musicAssets();
  const demos = await demoCatalog();
  // The complete module graph, including both worker entry points, shares one immutable URL.
  const fingerprint = createHash('sha256');
  for (const name of [...files.keys()].sort()) fingerprint.update(name + '\0' + sha(files.get(name)) + '\n');
  const id = version + '-' + fingerprint.digest('hex').slice(0, 16);
  const base = '/music-assets/' + id;
  for (const [name, bytes] of files) {
    const target = path.join(publicRoot, base, name);
    await mkdir(path.dirname(target), {recursive: true});
    await writeFile(target, bytes);
  }
  const catalog = await loadMusicRoutesModule();
  const guide = compileGuide(files, demos, version, catalog.classifyProseColumns);
  const {music} = catalog.SETUP;
  const replaceTokens = raw =>
    comparisonExamples(raw)
      .replace('__MUSIC_NAV__', () => navigation('/music'))
      .replace('__DOCS_NAV__', () => navigation('/music/docs'))
      .replace('__GUIDE_LINKS__', () => guide.links)
      .replace('__ROOM_OPTIONS__', () => guide.rooms)
      .replace('__GUIDE_PAGES__', () => guide.html)
      .replaceAll('__MUSIC_VERSION__', version)
      .replace('__SITE_FOOTER__', () => footer)
      .replaceAll(/<span data-harness>([^<]+)<\/span>/g, (_, text) => catalog.markedHarnessText(escapeXml(text)))
      .replaceAll('__MUSIC_ASSETS__', base + '/runtime')
      .replaceAll('__MUSIC_BASE__', base)
      .replaceAll('__MUSIC_INSTRUMENTS__', String(instruments.length))
      .replaceAll('__MUSIC_SETUP_TITLE__', () => escapeXml(music.title))
      .replaceAll('__MUSIC_SETUP__', () => escapeXml(music.prompt))
      // Let the path wrap at slashes before breaking a name. Copy uses textContent.
      .replaceAll('__MUSIC_PACKAGE__', ['https://github.com', 'vaportown', 'vapor-music',
        'releases', 'download', 'v' + version, `vapor-music-${version}.tgz`]
        .map(part => `<span class="path-part">${part}</span>`).join('/<wbr>'));

  // The desktop builds and the browser package ship independently.
  const desktop = JSON.parse(await readFile(path.join(source, 'desktop-release.json'), 'utf8'));
  if (!/^(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})$/.test(desktop.version))
    throw new Error('Expected a stable desktop release version');
  const desktopTag = `desktop-v${desktop.version}`;
  const repo = 'https://github.com/vaportown/vapor-music';
  function desktopAsset({sha256, size}, name) {
    if (!/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(size) || size < 1 || size > 300 * 1024 * 1024)
      throw new Error('Expected the desktop asset checksum and byte length');
    return {url: `${repo}/releases/download/${desktopTag}/${name}`, sha256, size};
  }
  const desktopVersion = desktop.version;
  const updateTo = {version: desktopVersion, ...desktopAsset(desktop.mac, 'Vapor-Music-darwin-arm64.zip')};
  await writeFile(path.join(publicRoot, 'music-updates.json'), JSON.stringify({
    currentRelease: desktopVersion,
    releases: [{version: desktopVersion, updateTo}],
    linux: desktopAsset(desktop.linux, 'Vapor-Music-linux-x64.tar.gz'),
  }) + '\n');
  const guideUrl = `${repo}/blob/${desktopTag}/desktop/README.md`;
  for (const [from, to] of [['player.html', 'music/play'], ['embed.html', 'music/embed'], ['legacy.html', 'music/legacy'], ['docs.html', 'music/docs'], ['transfer/index.html', 'music/transfer']]) {
    const template = await readFile(path.join(source, from), 'utf8');
    const directory = path.join(publicRoot, to);
    await mkdir(directory, {recursive: true});
    await writeFile(path.join(directory, 'index.html'), replaceTokens(template).replaceAll('__DESKTOP_GUIDE__', guideUrl));
  }

  const landing = replaceTokens(await readFile(path.join(source, 'landing.html'), 'utf8'))
    .replace('__FEATURE__', () => featuredPhrase(demos.find(d => d.genre === 'highlife')))
    .replaceAll('__MUSIC_STYLES__', String(demos.filter(d => !d.archived).length))
    .replaceAll('__DESKTOP_DOWNLOAD__', `${repo}/releases/download/${desktopTag}`)
    .replaceAll('__DESKTOP_RELEASE__', `${repo}/releases/tag/${desktopTag}`);
  const rows = await demoRows(demos);
  await writeFile(path.join(publicRoot, 'music', 'index.html'), landing.replace('__DEMOS__', () => rows));

  const {MUSIC_STUDIO_CATALOG, renderMusicStudioMarkdown} = catalog;
  const playerTemplate = replaceTokens(await readFile(path.join(source, 'player.html'), 'utf8'));
  for (const studio of MUSIC_STUDIO_CATALOG) {
    const directory = path.join(publicRoot, 'music', studio.slug);
    await mkdir(directory, {recursive: true});
    await writeFile(path.join(directory, 'index.html'), buildStudioPageHtml(playerTemplate, studio, catalog), 'utf8');
    await writeFile(path.join(publicRoot, 'music', `${studio.slug}.md`), renderMusicStudioMarkdown(studio, CANONICAL_ORIGIN), 'utf8');
  }

  // The skill has one address that never changes, so a person can hand it to any agent.
  await writeFile(path.join(publicRoot, 'music', 'skill.md'), files.get('skill/SKILL.md'));
  // Keep builds from accumulating stale copies when an app, dependency or model changes.
  const assets = path.join(publicRoot, 'music-assets');
  for (const old of await readdir(assets)) {
    if (old !== id && /^\d+\.\d+\.\d+-[a-f0-9]{16}$/.test(old)) await rm(path.join(assets, old), {recursive: true});
  }
  return id;
}
