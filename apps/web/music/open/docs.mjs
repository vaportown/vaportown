// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The documentation page. Its text is the package's own Markdown, and its tables
// come from the same files the player runs, so the page cannot describe a
// language the player does not speak.
import {scoreEditor} from './editor.mjs';
import {check, styleNames} from '../index.mjs';
import {createDjSession} from './dj-session.mjs';
import {createPlayback} from '../audio/play.mjs';
import {enhanceSelect} from './search-select.mjs';
import {tracks} from '../examples/tracks.mjs';
import {asLines, asScore} from './text.mjs';

const base = document.querySelector('script[data-base]')?.dataset.base ?? new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const $ = id => document.getElementById(id);
const escape = text => text.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const pages = ['language', 'composing', 'stems', 'reference'];
const scoreIn = text => /^(?:https:\/\/vapor\.town\/music\/)?(v19\.[A-Za-z0-9\-._~,;:=+/*]+)$/.exec(text)?.[1];

function link(href, page) {
  const score = scoreIn(href);
  if (score) return '/music/' + score;
  if (href === '../THIRD_PARTY.md') return base + '/' + href.slice(3);
  if (/^https?:/.test(href)) return href;
  const [file, hash] = href.split('#'), name = /([a-z]+)\.md$/.exec(file)?.[1];
  if (name === 'vocals') return 'https://github.com/vaportown/vapor-music/blob/main/docs/' + href;
  if (pages.includes(name)) return '#' + (hash ? name + '-' + hash : name);
  if (!file && hash) return '#' + page + '-' + hash;
  return 'https://github.com/vaportown/vapor-music/blob/main/' + file.replace(/^(\.\.\/)+/, '');
}
function inline(text, page) {
  return escape(text)
    .replace(/`([^`]+)`/g, (_, code) => '<code>' + code + '</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => `<a href="${link(href, page)}">${label}</a>`);
}
/** The small part of Markdown these documents use: headings, paragraphs, lists, tables, fenced code. */
function markdown(source, page) {
  const out = [], lines = source.split('\n');
  let i = 0;
  const cells = row => row.replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    // Commands under a numbered step inherit its indentation in Markdown.
    const fence = /^( {0,3})```/.exec(line);
    if (fence) {
      const body = [], indent = fence[1].length;
      for (i++; i < lines.length && !/^ {0,3}```/.test(lines[i]); i++) body.push(lines[i].slice(indent));
      i++;
      const text = body.join('\n'), score = body.length === 1 ? scoreIn(text) : null;
      out.push(`<pre${score ? ' class="score"' : ''}><code>${escape(text)}</code></pre>` + (score ? `<p class="open"><a href="/music/${escape(score)}">Play this</a></p>` : ''));
    } else if (/^#{1,4} /.test(line)) {
      const level = line.indexOf(' '), text = line.slice(level + 1), id = level === 1 ? page : page + '-' + slug(text);
      out.push(`<h${level + 1} id="${id}">${inline(text, page)}</h${level + 1}>`); i++;
    } else if (line.startsWith('|') && /^\|[\s:|-]+\|$/.test(lines[i + 1] ?? '')) {
      const head = cells(line), rows = [];
      for (i += 2; i < lines.length && lines[i].startsWith('|'); i++) rows.push(cells(lines[i]));
      out.push('<div class="table"><table>' + (head.some(Boolean) ? '<thead><tr>' + head.map(cell => `<th>${inline(cell, page)}</th>`).join('') + '</tr></thead>' : '')
        + '<tbody>' + rows.map(row => '<tr>' + row.map(cell => `<td>${inline(cell, page)}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>');
    } else if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d/.test(line), items = [];
      for (; i < lines.length && (/^(- |\d+\. )/.test(lines[i]) || /^ {2,}\S/.test(lines[i])); i++) {
        if (/^ {2,}/.test(lines[i])) items[items.length - 1] += ' ' + lines[i].trim(); else items.push(lines[i].replace(/^(- |\d+\. )/, ''));
      }
      const start = ordered && !line.startsWith('1.') ? ` start="${parseInt(line, 10)}"` : '';
      out.push(`<${ordered ? 'ol' : 'ul'}${start}>` + items.map(item => `<li>${inline(item, page)}</li>`).join('') + `</${ordered ? 'ol' : 'ul'}>`);
    } else {
      const body = [];
      for (; i < lines.length && lines[i].trim() && !/^(#{1,4} |```|\||- |\d+\. )/.test(lines[i]); i++) body.push(lines[i]);
      out.push(`<p>${inline(body.join(' '), page)}</p>`);
    }
  }
  return out.join('\n');
}

// ---- try it
const box = $('try-text');
let playback = null, attempt = 0, starting = false;
const preview = createDjSession({styleNames, onEvict: () => stop()});
const previewStatus = message => {
  const status = $('try-status');
  status.hidden = !message;
  status.textContent = message;
};
const sourceEditor = scoreEditor(box, {
  warnings: $('try-warnings'), onInput: () => read(), onPlay: () => $('try-play').click(),
});
function read() {
  const score = asScore(box.value);
  if (!sourceEditor.enhanced) {
    let warnings;
    try { warnings = check(score).warnings; } catch (error) { warnings = [error.message]; }
    $('try-warnings').replaceChildren(...warnings.map(warning => Object.assign(document.createElement('li'), {textContent: warning})));
  }
  $('try-open').href = '/music/' + encodeURI(score);
  return score.startsWith('v') ? score : null;
}
const examples = [
  {
    name: 'High Wire',
    text: [
      'v19.High-Wire', 'tempo=168', 'key=Fm', 'human=0', 'auto=off',
      'drums:kimpact', 'bass:fuse.port65', 'left:glasspluck.pan-40.lift26', 'right:pluck.pan40.warp58.port80',
      'lead:filament.port95.warp39.dly25',
      'A=chords:i,bVI;drums:~digicore;bass:~sprint;left:~relay;right:~reply;lead:K.,..5-pu1-p7-',
      'B=A;drums:~hyperpop;left:~coil;right:~spring;lead:K5-pu1-p7---,.;into:cut',
    ].join('/'),
  },
  {
    name: 'Cold Press',
    text: [
      'v19.Cold-Press', 'tempo=152', 'key=E.phr', 'human=0', 'auto=off', 'master=glue38.pump60.recover120',
      'drums:kimpact.comp60', 'bass:fuse.gate80.port60.fold24', 'a:blip.pan-38.warp77', 'b:pluck.reg56.pan38.port62',
      'lead:shard.port90.vol-4',
      'A=chords:i,bII;drums:~industrial;bass:~piston;a:~relay;b:~reply;into:brake',
      'Break=chords:i,i;drums:~overrun;b:~upcut;b.disp:86_170~900;into:cut',
      'B=A;drums:~hardtechno;a:~coil;b:~spring;lead:K1-1.pu1--.,.p5-.p1---;lead.lp:650~7400;into:chop8.cut',
    ].join('/'),
  },
  ...tracks,
];
for (const track of examples) $('try-example').append(new Option(track.name));
enhanceSelect($('try-example'));
$('try-example').onchange = event => {
  const pick = examples.find(track => track.name === event.target.value);
  if (pick) { sourceEditor.setSource(asLines(pick.text), true); read(); stop(); }
};
box.value = asLines('v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano.rev20/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs');
sourceEditor.show(false);
function stop() {
  attempt++;
  starting = false;
  playback?.pause();
  const context = playback?.context;
  if (context?.state === 'running') void context.suspend().catch(() => {});
  preview.release();
  $('try-play').textContent = 'Play';
}
$('try-play').onclick = async () => {
  previewStatus('');
  if (playback?.playing || starting) { stop(); return; }
  const score = read();
  if (!score) return;
  const current = ++attempt;
  starting = true;
  $('try-play').textContent = 'Stop';
  try {
    playback ??= createPlayback({
      worker: new Worker(new URL('../audio/worker.mjs', import.meta.url), {type: 'module'}),
      onEnd: stop,
      onInterrupt: () => stop(),
      onError(error) { stop(); previewStatus(error.message); },
    });
    // Unlock on the initiating gesture. No notes are scheduled until the lock is ours.
    playback.volume(1);
    const unlocking = playback.unlock();
    let [grant] = await Promise.all([preview.claim(), unlocking]);
    if (current !== attempt) return;
    if (grant.status === 'busy') {
      const holder = await preview.context(undefined, {timeout: 450});
      if (current !== attempt) return;
      if (holder.status === 'unavailable' || holder.status === 'idle' || holder.status === 'stale') {
        grant = await preview.claim({steal: true});
        if (current !== attempt) return;
        if (playback.context && playback.context.state !== 'running') await playback.unlock();
      }
    }
    if (grant.status !== 'owner') {
      stop();
      previewStatus(grant.status === 'busy' ? 'Pause the music in your other tab to play this example.'
        : 'This browser could not reserve audio for the example.');
      return;
    }
    playback.load(score, 0);
    await playback.play();
  } catch {
    if (current === attempt) { stop(); previewStatus('Audio did not start. Press Play to retry.'); }
  } finally {
    if (current === attempt) starting = false;
  }
};
addEventListener('pagehide', event => {
  stop();
  playback?.dispose();
  playback = null;
  if (!event.persisted) { preview.close(); sourceEditor.destroy(); }
});
read();

// ---- the skill
const skillUrl = '/music/skill.md';
$('copy-skill').onclick = async () => {
  const button = $('copy-skill');
  try { await navigator.clipboard.writeText(await (await fetch(skillUrl)).text()); button.textContent = 'Copied'; }
  catch { button.textContent = 'Use the download link'; }
  setTimeout(() => { button.textContent = 'Copy the skill'; }, 2400);
};

// ---- the guide
const texts = await Promise.all(pages.map(name => fetch(`${base}/docs/${name}.md`).then(response => response.ok ? response.text() : Promise.reject(new Error(name)))))
  .catch(() => null);
if (!texts) $('pages').innerHTML = '<p role="alert">The guide could not be loaded. Reload to try again, or read it on <a href="https://github.com/vaportown/vapor-music/tree/main/docs">GitHub</a>.</p>';
else {
  $('pages').innerHTML = pages.map((name, i) => `<section class="page">${markdown(texts[i], name)}</section>`).join('');
  const contents = [['', 'Music as a link', 1], ['lessons', 'Listening exercises', 1], ['avatars', 'Watch the instruments', 1], ['hooks', 'Synth hooks and breaks', 1], ['export', 'Save stems', 1], ['agents', 'Write with an agent', 1], ['dj', 'Live DJ sets', 1]];
  for (const heading of $('pages').querySelectorAll('h2, h3')) contents.push([heading.id, heading.textContent, heading.tagName === 'H2' ? 1 : 2]);
  $('contents').innerHTML = '<ul>' + contents.map(([id, label, level]) => `<li class="l${level}"><a href="#${id}">${escape(label)}</a></li>`).join('') + '</ul>';
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  document.documentElement.dataset.docs = 'ready';
}
