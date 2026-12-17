// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import demos from '../src/data/music-demos.json' with {type: 'json'};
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
        "export { SETUP } from '../src/data/guide-setup.ts';",
        "export { markedHarnessText } from '../src/lib/harness-names.ts';",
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
  for (const name of ['index.mjs', 'check.mjs', 'skill/SKILL.md', 'docs/language.md', 'docs/composing.md', 'docs/reference.md', 'docs/dj.md', 'docs/stems.md'])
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
  for (const [name, entry] of [
    ['search-select', require.resolve('@vaportown/ui/search-select')],
    ['table-columns', path.join(source, '../src/lib/table-columns.ts')],
  ]) {
    const module = await build({
      entryPoints: [entry], platform: 'browser', format: 'esm',
      bundle: true, write: false, minify: true,
    });
    files.set('open/' + name + '.mjs', module.outputFiles[0].contents);
  }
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

// Both the thumbnail and the player use the events compiled from the linked score.
async function demoRows() {
  const root = path.dirname(require.resolve('vapor-music/package.json'));
  const {check, styleNames} = await import(pathToFileURL(path.join(root, 'index.mjs')));
  const rows = [];
  const missing = new Set(styleNames), published = new Set();
  const scores = path.join(publicRoot, 'music-assets/scores');
  await mkdir(scores, {recursive: true});
  for (const {score, sha256, archived, style, cue, genre, family, start} of demos) {
    if (sha(score) !== sha256) throw Error('Demo score changed at ' + sha256);
    const {track, warnings, performance: {parts, events, seconds, sections}} = check(score);
    const link = '/music/' + score;
    if (!score.startsWith('v19.') || warnings.length || !events.length || new URL(link, CANONICAL_ORIGIN).pathname !== link)
      throw Error(`Invalid demo ${sha256}: ${warnings.join(', ')}`);
    if (published.has(sha256 + '.txt')) throw Error('Duplicate score ' + sha256);
    published.add(sha256 + '.txt');
    await writeFile(path.join(scores, sha256 + '.txt'), score);
    if (archived) continue;
    if (!missing.delete(genre)) throw Error('Unknown or duplicate style ID ' + genre);
    if (!style?.trim() || !cue?.trim() || !family?.trim()) throw Error('Missing style, family, or cue for ' + sha256);
    if (!Number.isFinite(start) || start < 0 || start >= seconds) throw Error('Invalid highlight for ' + sha256);
    if (track.by) throw Error('A named composer conflicts with the generator credit for ' + sha256);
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
    const title = escapeXml(track.title);
    const number = String(rows.length + 1).padStart(2, '0');
    const bars = barStarts(sections).map(t => Math.round(t * 1000) / 1000);
    rows.push(`<li data-genre="${escapeXml(genre)}" data-family="${escapeXml(family)}" data-style="${escapeXml(style)}">
      <button class="listen" type="button" disabled aria-pressed="false" aria-label="Play ${title}" data-seconds="${seconds}">
        <span class="number">${number}</span><span class="symbol" aria-hidden="true"></span>
        <span class="track"><strong>${title}</strong><small>${escapeXml(style)} · ${track.tempo} BPM</small></span>
      </button>
      <div class="roll" role="slider" aria-label="Seek in ${title}" data-bars="[${bars.join(',')}]">
        <img alt="" data-src="/music-assets/scores/${thumbnail}" decoding="async" />
        <span class="marker" style="left: ${100 * start / seconds}%" aria-hidden="true"></span>
      </div>
      <button type="button" class="highlight" disabled data-start="${start}" aria-label="Play highlight of ${title} at ${formatTime(start)}">Highlight ${formatTime(start)}</button>
      <span class="cue" data-type="reading">${escapeXml(cue)}</span>
      <button type="button" class="stamp" disabled aria-label="Copy track and time for ${title}" title="Copy track and time">
        <span class="elapsed">0:00</span> / <time datetime="PT${Math.round(seconds)}S">${formatTime(seconds)}</time>
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="1"/><path d="M10 3V2H2V10H3"/></svg>
      </button>
      <a href="/music/s/${sha256}" aria-label="Open score for ${title}">Open<span> score</span> →</a>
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
  const {music} = catalog.SETUP;
  const replaceTokens = raw =>
    raw
      .replaceAll(/<span data-harness>([^<]+)<\/span>/g, (_, text) => catalog.markedHarnessText(escapeXml(text)))
      .replaceAll('__MUSIC_ASSETS__', base + '/runtime')
      .replaceAll('__MUSIC_BASE__', base)
      .replaceAll('__MUSIC_SETUP_TITLE__', () => escapeXml(music.title))
      .replaceAll('__MUSIC_SETUP__', () => escapeXml(music.prompt))
      .replaceAll('__MUSIC_PACKAGE__', `https://github.com/vaportown/vapor-music/releases/download/v${version}/vapor-music-${version}.tgz`);

  for (const [from, to] of [['player.html', 'music/play'], ['legacy.html', 'music/legacy'], ['docs.html', 'music/docs'], ['transfer/index.html', 'music/transfer']]) {
    const template = await readFile(path.join(source, from), 'utf8');
    const directory = path.join(publicRoot, to);
    await mkdir(directory, {recursive: true});
    await writeFile(path.join(directory, 'index.html'), replaceTokens(template));
  }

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
  const landing = replaceTokens(await readFile(path.join(source, 'landing.html'), 'utf8'))
    .replaceAll('__DESKTOP_DOWNLOAD__', `${repo}/releases/download/${desktopTag}`)
    .replaceAll('__DESKTOP_GUIDE__', `${repo}/blob/${desktopTag}/desktop/README.md`)
    .replaceAll('__DESKTOP_RELEASE__', `${repo}/releases/tag/${desktopTag}`);
  await writeFile(path.join(publicRoot, 'music', 'index.html'), landing.replace('__DEMOS__', await demoRows()));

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
