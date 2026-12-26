// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The guide is built with the score engine. This script adds the interactive examples.
import {defineVaporScore} from '../audio/element.mjs';
import {scoreEditor} from './editor.mjs';
import {saveScore} from './score-file.mjs';
import {check} from '../check.mjs';
import {scoreURL} from '../track/source.mjs';
import {styleNames} from '../compose/styles.mjs';
import {createPreview} from './preview.mjs';
import {enhanceSelect} from './search-select.mjs';
import {tracks} from '../examples/tracks.mjs';
import {asLines, asScore} from './text.mjs';

const $ = id => document.getElementById(id);
const scoreLink = score => scoreURL(score, location.origin).slice(location.origin.length);

// ---- try it
const box = $('try-text');
let status = $('try-status');
function previewStatus(message, target = status) {
  target.hidden = !message;
  target.textContent = message;
}
const sourceEditor = scoreEditor(box, {
  warnings: $('try-warnings'), onInput: () => read(), onPlay: () => $('try-play').click(),
});
function read() {
  const score = asScore(box.value);
  updateButtons(score);
  if (!sourceEditor.enhanced) {
    let warnings;
    try { warnings = check(score).warnings; } catch (error) { warnings = [error.message]; }
    $('try-warnings').replaceChildren(...warnings.map(warning => Object.assign(document.createElement('li'), {textContent: warning})));
  }
  try { $('try-open').href = scoreLink(score); }
  catch { $('try-open').removeAttribute('href'); }
  return score.startsWith('v') ? score : null;
}
$('try-save').onclick = () => {
  try { previewStatus('Download started for ' + saveScore(asScore(box.value)), $('try-status')); }
  catch (error) { previewStatus(error.message, $('try-status')); }
};
const examples = [
  {name: 'First Light', text: 'v19.First-Light/tempo=118/key=Am/drums:k909/bass:sub/keys:epiano.rev20/A=chords:Am9,Fmaj7,C,G;drums:~house;bass:~pump;keys:~stabs'},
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
const picker = $('try-example');
const playDraft = $('try-play'), playExample = $('try-original');
for (const track of examples) picker.append(new Option(track.name));
let selected = examples[0], playing = null;
picker.value = selected.name;
enhanceSelect(picker);
// Drafts stay in this page's memory. Keep even a blank or incomplete edit.
const drafts = new Map();
picker.onchange = () => {
  const next = examples.find(track => track.name === picker.value);
  if (!next || next === selected) return;
  stop();
  drafts.set(selected, box.value);
  selected = next;
  previewStatus('');
  previewStatus('', $('try-status'));
  sourceEditor.setSource(drafts.get(next) ?? asLines(next.text), true);
  read();
};
box.value = asLines(selected.text);
sourceEditor.show(false);
function updateButtons(score) {
  const changed = score !== selected.text;
  playDraft.textContent = playing === playDraft ? 'Stop' : changed ? 'Play edit' : 'Play';
  playDraft.disabled = !score.startsWith('v') && playing !== playDraft;
  playExample.hidden = !changed && playing !== playExample;
  playExample.textContent = playing === playExample ? 'Stop original' : 'Play original';
}
const rooms = [...document.querySelectorAll('#room-pair button')];
const roomVoice = $('room-voice');
const currentPair = () => JSON.parse(roomVoice.selectedOptions[0].dataset.pair);
let pair = currentPair(), space = 'booth';
function showRoom() {
  const room = pair[space];
  $('room-open').href = scoreLink(room.score);
  $('room-open').textContent = space === 'booth' ? 'Open booth in player' : 'Open chamber in player';
}
function drawRooms() {
  for (const button of rooms) {
    const levels = pair[button.dataset.room].levels;
    const bars = levels.map((y, i) => 'M' + (2 * i + 1) + ',' + (32 - Math.max(.35, y)) + 'v' + Math.max(.7, 2 * y));
    button.querySelector('path').setAttribute('d', bars.join(' '));
  }
  showRoom();
}
const {stop, toggle, bindScore} = createPreview({
  previewStatus, styleNames,
  onActive(button) {
    playing = button;
    updateButtons(asScore(box.value));
    for (const row of rooms) {
      row.setAttribute('aria-pressed', String(row === button));
      row.setAttribute('aria-label', (row === button ? 'Stop ' : 'Play ') + row.dataset.room);
      row.querySelector('line').setAttribute('visibility', 'hidden');
    }
  },
  onTick(seconds) {
    if (!playing?.dataset.room) return;
    const cursor = playing.querySelector('line');
    cursor.setAttribute('visibility', seconds >= 3.2 ? 'hidden' : 'visible');
    cursor.setAttribute('transform', `translate(${100 * seconds} 0)`);
  },
});
function audition(button) {
  previewStatus('');
  if (button.dataset.room) {
    status = $('room-status');
    space = button.dataset.room;
    showRoom();
    toggle(button, pair[space].score);
  } else {
    status = $('try-status');
    toggle(button, button === playExample ? selected.text : read());
  }
}
for (const button of [playDraft, playExample, ...rooms]) button.onclick = () => audition(button);
roomVoice.onchange = () => {
  const active = playing;
  pair = currentPair();
  drawRooms();
  if (active?.dataset.room) {
    stop();
    audition(active);
  }
};
drawRooms();
$('room-test').hidden = false;
addEventListener('pagehide', event => { if (!event.persisted) sourceEditor.destroy(); });
read();

// Install both label widths while the button is hidden, before its first paint.
function copyCaption(button, result) {
  const box = document.createElement('span');
  const label = document.createElement('span');
  box.dataset.copyOriginal = label.textContent = button.textContent;
  box.dataset.copyResult = result;
  box.append(label);
  button.replaceChildren(box);
  return label;
}

// The setup request travels with this page. Copying it needs no network request.
const copyPrompt = $('copy-prompt');
const promptLabel = copyCaption(copyPrompt, 'Retry copy');
copyPrompt.hidden = false;
let restorePrompt;
copyPrompt.onclick = async () => {
  clearTimeout(restorePrompt);
  copyPrompt.disabled = true;
  try {
    await navigator.clipboard.writeText($('setup-prompt').textContent);
    promptLabel.textContent = 'Copied';
    restorePrompt = setTimeout(() => { promptLabel.textContent = 'Copy prompt'; }, 1800);
  } catch {
    $('setup-prompt').closest('details').open = true;
    promptLabel.textContent = 'Retry copy';
  } finally {
    copyPrompt.disabled = false;
  }
};

// ---- the skill
const skillUrl = '/music/skill.md';
const copySkill = $('copy-skill');
const skillLabel = copyCaption(copySkill, 'Use the download link');
copySkill.hidden = false;
let restoreSkill;
copySkill.onclick = async () => {
  clearTimeout(restoreSkill);
  copySkill.disabled = true;
  try {
    const response = await fetch(skillUrl);
    const skill = response.ok ? await response.text() : '';
    if (!skill.startsWith('---\nname: vapor-music\n') || !skill.includes('vapor-music demo'))
      throw new Error('Missing Music skill');
    await navigator.clipboard.writeText(skill);
    skillLabel.textContent = 'Copied';
  } catch {
    skillLabel.textContent = 'Use the download link';
  } finally {
    copySkill.disabled = false;
    restoreSkill = setTimeout(() => { skillLabel.textContent = 'Copy the skill'; }, 2400);
  }
};

// This is the host's copy of the score. Apply an edit only after the
// player confirms it took the requested downbeat.
defineVaporScore();
const live = document.querySelector('vapor-score');
const original = live.score;
const raised = original.replace('C5B4A4G4', 'E5D5C5B4');
const change = $('change-bar');
const saveBar = $('save-bar');
const receipt = $('edit-result');
function sync() {
  saveBar.disabled = live.pending;
  change.disabled = live.state !== 'playing' || live.pending;
  change.textContent = live.score === original ? 'Raise bar 3' : 'Restore bar 3';
  if (!live.pending) {
    const phrase = live.score === original ? 'C5 B4 A4 G4' : 'E5 D5 C5 B4';
    const state = live.state === 'playing' ? 'Bar 3' : 'Press Play';
    receipt.textContent = state + ' · ' + phrase;
  }
}
bindScore(live, message => { receipt.textContent = message; });
for (const event of ['play', 'pause', 'stop', 'ended', 'change', 'error']) live.addEventListener(event, sync);
addEventListener('pageshow', sync);
saveBar.onclick = () => {
  if (live.pending) return;
  try { receipt.textContent = 'Download started for ' + saveScore(live.score); }
  catch (error) { receipt.textContent = error.message; }
};
change.onclick = async () => {
  change.disabled = saveBar.disabled = true;
  receipt.textContent = 'Waiting for bar 3';
  try {
    const {score, revision} = live.snapshot();
    await live.edit(score === original ? raised : original, {bar:3, expectedRevision:revision});
  } catch (error) {
    if (error.name === 'AbortError') receipt.textContent = 'Edit canceled';
    // Other failures appear in the player.
  } finally { sync(); }
};
for (const button of document.querySelectorAll('[data-copy]')) {
  const target = $(button.dataset.copy), name = button.textContent;
  const label = button.closest('.snippet-heading')?.querySelector('span');
  if (label) {
    label.id = button.dataset.copy + '-label';
    button.setAttribute('aria-describedby', label.id);
  }
  const caption = copyCaption(button, 'Selected');
  button.setAttribute('aria-live', 'polite');
  button.hidden = false;
  let reset;
  button.onclick = async () => {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(target.textContent);
      caption.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(target);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      caption.textContent = 'Selected';
    }
    reset = setTimeout(() => { caption.textContent = name; }, 1800);
  };
}

// The same index is a sticky column on desktop and a drawer on phones.
const index = $('contents');
const sections = index.querySelectorAll('a');
const targets = Array.from(sections, a => $(a.hash.slice(1)));
const narrow = matchMedia('(max-width: 900px)');
const contentButton = $('content-button');
function closeIndex() {
  contentButton.hidden = !narrow.matches;
  contentButton.setAttribute('aria-expanded', 'false');
  index.hidden = narrow.matches;
}
narrow.addEventListener('change', () => {
  closeIndex();
  showActive();
});
closeIndex();
contentButton.onclick = () => {
  index.hidden = !index.hidden;
  contentButton.setAttribute('aria-expanded', String(!index.hidden));
  showActive();
};
index.addEventListener('click', e => {
  if (e.target.closest('a') && narrow.matches) closeIndex();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && narrow.matches && !index.hidden) {
    closeIndex();
    contentButton.focus();
  }
});
document.addEventListener('click', e => {
  if (narrow.matches && !index.hidden && !e.target.closest('.guide-index')) closeIndex();
});
let active;
const sticky = document.querySelector('.ui-sticky-header-rail');
function highlight() {
  const cutoff = sticky.offsetHeight + (narrow.matches ? 60 : 16) + 30;
  const selected = targets.findLastIndex(heading => heading && heading.getBoundingClientRect().top <= cutoff);
  const link = sections[Math.max(selected, 0)];
  if (active === link) return;
  active?.removeAttribute('aria-current');
  link.setAttribute('aria-current', 'location');
  active = link;
  $('where').textContent = link.textContent;
  showActive();
}
function showActive() {
  if (!active || index.hidden || index.contains(document.activeElement)) return;
  const delta = active.getBoundingClientRect().top - index.getBoundingClientRect().top;
  if (delta < 0 || delta + active.offsetHeight > index.clientHeight) index.scrollTop += delta - 72;
}
highlight();
addEventListener('scroll', highlight, {passive:true});
addEventListener('resize', highlight);
document.documentElement.dataset.docs = 'ready';
