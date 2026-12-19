// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {enhanceSelect} from './search-select.mjs';
import {findTracks, loadScore} from './catalog.mjs';
import {createPreview} from './preview.mjs';
import {createScrubber, formatTime} from './scrubber.mjs';

const get = id => document.getElementById(id);
const feature = document.querySelector('.audition');
const rows = new Map(), status = get('status'), pause = get('pause');
const phrase = feature.querySelector('.phrase'), phraseStatus = get('phrase-status');
let active, messageTimer, messageTarget = status;
function showTitle(button) {
  const playing = button === active;
  const {title, number} = button === phrase ? spotlight : rows.get(button);
  button.setAttribute('aria-pressed', String(playing));
  const action = playing ? 'Pause' : 'Play';
  if (button === phrase) button.querySelector('.phrase-name').textContent = action + ' 8 bars';
  button.setAttribute('aria-label', action + (button === phrase ? ' 8 bars of ' : ' ') + title);
  if (!playing) return;
  pause.setAttribute('aria-label', 'Pause #' + number + ' ' + title);
  pause.firstElementChild.textContent = 'Pause #' + number;
  pause.lastElementChild.textContent = title;
}
const preview = createPreview({
  previewStatus(message) {
    clearTimeout(messageTimer);
    status.textContent = phraseStatus.textContent = '';
    messageTarget.textContent = message;
  },
  onActive(button) {
    const previous = active;
    active = button;
    if (previous) {
      rows.get(previous)?.slider.cancel();
      previous.removeAttribute('aria-busy');
      showTitle(previous);
    }
    pause.hidden = !active;
    if (active) {
      messageTarget = active === phrase ? phraseStatus : status;
      showTitle(active);
    }
  },
  onTick(seconds) {
    if (active !== phrase) return rows.get(active)?.slider.update(seconds);
    const end = Number(feature.dataset.end);
    // Let the last guitar chord decay after the pointer reaches the end.
    phraseTime = seconds >= end ? spotlight.start : Math.max(spotlight.start, seconds);
    if (seconds >= end + .8) {
      feature.style.removeProperty('--position');
      preview.stop();
    } else {
      const progress = (seconds - spotlight.start) / (end - spotlight.start);
      feature.style.setProperty('--position', Math.min(1, Math.max(0, progress)) * 100 + '%');
    }
  },
});
pause.onclick = preview.stop;

async function copy(text, message) {
  clearTimeout(messageTimer);
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = message;
    messageTimer = setTimeout(() => { status.textContent = ''; }, 2400);
  } catch {
    status.textContent = '';
    const box = get('copy-text');
    box.value = text;
    get('clipboard').showModal();
    box.select();
  }
}
get('clipboard').onclose = () => { get('copy-text').value = ''; };
get('copy-prompt').disabled = false;
get('copy-prompt').onclick = () => copy(get('prompt').textContent, 'Copied prompt');

const thumbnails = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (!isIntersecting) continue;
    if (!target.hasAttribute('src')) target.src = target.dataset.src;
    thumbnails.unobserve(target);
  }
}, {rootMargin: '180px 0px'});

function scoreFor(button, hash) {
  return async signal => {
    button.setAttribute('aria-busy', 'true');
    const score = await loadScore(hash, signal);
    if (!signal.aborted) button.removeAttribute('aria-busy');
    return button === phrase ? score.slice(0, Number(feature.dataset.cut)) : score;
  };
}

const list = document.querySelector('ol');
for (const row of list.children) {
  const button = row.querySelector('.listen'), roll = row.querySelector('.roll'), stamp = row.querySelector('.stamp');
  const link = row.querySelector('.open-score'), highlight = row.querySelector('.highlight');
  const title = row.querySelector('strong').textContent, number = row.querySelector('.number').textContent;
  const notes = row.querySelector('.notes'), study = row.querySelector('.study');
  const hash = link.pathname.split('/').pop();
  const published = new URL(link.pathname, 'https://vapor.town').href;
  const patches = study.querySelector('.patches'), production = study.querySelector('.production').textContent;
  const keywords = [row.querySelector('.track small').textContent, patches.dataset.ids, patches.textContent,
    production, row.querySelector('.cue').textContent].join(' ');
  thumbnails.observe(roll.querySelector('img'));
  const score = scoreFor(button, hash);
  const toggle = () => preview.toggle(button, score, slider.time);
  const slider = createScrubber(roll, {
    seek: at => preview.seek(button, at), toggle,
    elapsed: row.querySelector('.elapsed'),
  });
  slider.reset(Number(button.dataset.seconds), JSON.parse(roll.dataset.bars));
  const start = Number(highlight.dataset.start);
  const track = {row, title, number, slider, keywords, hash, start, ...row.dataset};
  rows.set(button, track);
  button.onclick = toggle;
  highlight.onclick = () => {
    slider.update(start);
    if (active === button) preview.seek(button, slider.time);
    else toggle();
  };
  notes.onclick = () => {
    study.hidden = !study.hidden;
    notes.setAttribute('aria-expanded', String(!study.hidden));
  };
  study.querySelector('.exercise').onclick = () => copy([
    'Read https://vapor.town/music/skill.md and https://vapor.town/music#' + row.id,
    'Study ' + title + ' (' + track.style + ') at ' + published,
    ...Array.from(study.querySelectorAll('.guide p'), p => p.textContent),
    'Write a new passage and return a playable link with one listening cue.',
    ...Array.from(study.querySelectorAll('.sources a'), a => a.href),
  ].join('\n'), 'Copied exercise for ' + track.style);
  stamp.onclick = () => {
    const label = '#' + number + ' ' + title + ' · ' + formatTime(slider.time) + ' · Bar ' + slider.bar;
    return copy(label + ' ' + published, 'Copied #' + number + ' · Bar ' + slider.bar);
  };
  button.disabled = stamp.disabled = highlight.disabled = notes.disabled = false;
}

const tracks = [...rows.values()], filters = document.querySelector('.filters');
const spotlight = tracks.find(t => t.genre === feature.dataset.piece);
let phraseTime = spotlight.start;
showTitle(phrase);
phrase.disabled = false;
phrase.onclick = () => preview.toggle(phrase, scoreFor(phrase, spotlight.hash), phraseTime);

const query = get('query'), family = get('family');
function group(label) {
  const group = document.createElement('optgroup');
  group.label = label;
  family.append(group);
  return group;
}
const families = group('Families');
for (const name of [...new Set(tracks.map(track => track.family))].sort()) {
  families.append(new Option(name, name));
  const styles = group(name);
  for (const track of tracks.filter(t => t.family === name).sort((a, b) => a.style.localeCompare(b.style))) {
    styles.append(new Option(track.style, track.genre));
  }
}
const picker = enhanceSelect(family);

function filter() {
  const matches = findTracks(tracks, query.value, family.value);
  const visible = new Set(matches);
  for (const track of tracks) track.row.hidden = !visible.has(track);
  // Only move rows whose rank changed. Keep the playing row and its
  // controls mounted when another keystroke leaves the order intact.
  let next = list.firstElementChild;
  for (const {row} of matches) {
    if (next !== row) list.insertBefore(row, next);
    next = row.nextElementSibling;
  }
  get('empty').hidden = matches.length !== 0;
  get('count').textContent = matches.length + (matches.length === 1 ? ' track' : ' tracks');
  // Keep the first result in view when searching from deep in the list.
  if (filters.parentElement.getBoundingClientRect().top < 0) filters.parentElement.scrollIntoView();
}
query.oninput = family.onchange = filter;
get('empty').querySelector('button').onclick = () => {
  query.value = family.value = '';
  picker.sync();
  filter();
  query.focus();
};
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  if (get('clipboard').open) return;
  // Claim the shortcut before the closed picker starts a type-ahead search.
  if (event.key === '/' && !(event.target instanceof HTMLInputElement)) {
    event.preventDefault();
    event.stopPropagation();
    query.select();
  } else if (event.target === query && event.key === 'Enter') {
    list.querySelector('li:not([hidden]) .highlight')?.click();
  }
}, {capture: true});
filter();
filters.hidden = false;

// A shared study opens on the cited piece, with no playback or submission.
function revealStudy() {
  const match = tracks.find(({row}) => '#' + row.id === location.hash);
  if (!match) return;
  if (match.row.hidden) {
    query.value = family.value = '';
    picker.sync();
    filter();
  }
  const notes = match.row.querySelector('.notes');
  if (notes.getAttribute('aria-expanded') !== 'true') notes.click();
  notes.focus({preventScroll: true});
  match.row.scrollIntoView({block: 'start'});
}
// A filter or closed notes can hide the study without changing the URL.
const studyLink = feature.querySelector('a[href^="#style-"]');
studyLink.addEventListener('click', event => {
  if (studyLink.hash !== location.hash || event.button || event.altKey || event.metaKey ||
      event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  revealStudy();
});
addEventListener('hashchange', revealStudy);
revealStudy();
