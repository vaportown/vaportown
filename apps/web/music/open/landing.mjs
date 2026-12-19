// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {scoreURL} from '../track/source.mjs';
import {enhanceSelect} from './search-select.mjs';
import {findTracks, loadScore} from './catalog.mjs';
import {createPreview} from './preview.mjs';
import {createScrubber, formatTime} from './scrubber.mjs';

const get = id => document.getElementById(id);
const feature = document.querySelector('.audition');
const rows = new Map(), status = get('status'), pause = get('pause');
const compositionStatus = get('composition-status');
const compositionButtons = new Map(Array.from(document.querySelectorAll('.composition-play'), button => [
  button, button.closest('.composition').querySelector('h3').textContent,
]));
let playbackStatus = status;
let active, messageTimer;
function showTitle(button) {
  if (compositionButtons.has(button)) {
    const title = compositionButtons.get(button);
    const verb = button === active ? 'Pause' : 'Play';
    button.children[1].textContent = verb + ' preview';
    button.setAttribute('aria-label', verb + ' ' + title + ' preview');
    if (button === active) {
      pause.firstElementChild.textContent = 'Pause preview';
      pause.lastElementChild.textContent = title;
      pause.setAttribute('aria-label', 'Pause ' + title + ' preview');
    }
    return;
  }
  if (button.dataset.phrase) {
    const name = button.querySelector('.phrase-name').textContent;
    button.setAttribute('aria-label', (button === active ? 'Pause ' : 'Play ') + name);
    return;
  }
  const {title, number, take} = rows.get(button);
  const label = title + (take === 'B' ? ' · B' : '');
  button.setAttribute('aria-label', (button === active ? 'Pause ' : 'Play ') + label);
  if (button !== active) return;
  pause.setAttribute('aria-label', 'Pause #' + number + ' ' + label);
  pause.firstElementChild.textContent = 'Pause #' + number;
  pause.lastElementChild.textContent = label;
}
const preview = createPreview({
  previewStatus(message) {
    clearTimeout(messageTimer);
    status.textContent = '';
    compositionStatus.textContent = '';
    playbackStatus.textContent = message;
  },
  onActive(button) {
    const previous = active;
    active = button;
    if (button) playbackStatus = compositionButtons.has(button) ? compositionStatus : status;
    if (previous?.dataset.phrase) {
      previous.removeAttribute('aria-busy');
      previous.setAttribute('aria-pressed', 'false');
      showTitle(previous);
      feature.style.removeProperty('--position');
    } else if (previous) {
      rows.get(previous)?.slider.cancel();
      previous.removeAttribute('aria-busy');
      previous.setAttribute('aria-pressed', 'false');
      showTitle(previous);
    }
    pause.hidden = !active;
    if (active?.dataset.phrase) {
      active.setAttribute('aria-pressed', 'true');
      showTitle(active);
      pause.firstElementChild.textContent = 'Pause ' + active.dataset.phrase;
      pause.lastElementChild.textContent = spotlight.title;
      pause.setAttribute('aria-label', 'Pause ' + spotlight.title + ' · ' + active.dataset.phrase);
    } else if (active) {
      active.setAttribute('aria-pressed', 'true');
      showTitle(active);
    }
  },
  onTick(seconds) {
    if (active && compositionButtons.has(active)) {
      if (seconds >= Number(active.dataset.end)) preview.stop();
      return;
    }
    if (!active?.dataset.phrase) return rows.get(active)?.slider.update(seconds);
    const position = (seconds - spotlight.start) / (Number(feature.dataset.end) - spotlight.start);
    if (position >= 1) preview.stop();
    else feature.style.setProperty('--position', Math.max(0, position) * 100 + '%');
  },
});
pause.onclick = preview.stop;
for (const button of compositionButtons.keys()) {
  button.disabled = false;
  button.onclick = () => preview.toggle(button, async signal => {
    button.setAttribute('aria-busy', 'true');
    const score = await loadScore(button.dataset.score, signal);
    if (!signal.aborted) button.removeAttribute('aria-busy');
    return score;
  });
}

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

const list = document.querySelector('ol');
for (const row of list.children) {
  const button = row.querySelector('.listen'), roll = row.querySelector('.roll'), stamp = row.querySelector('.stamp');
  const link = row.querySelector('.open-score'), highlight = row.querySelector('.highlight');
  const title = row.querySelector('strong').textContent, number = row.querySelector('.number').textContent;
  const compare = row.querySelector('.compare'), study = row.querySelector('.study');
  const takes = study.querySelectorAll('[data-take]'), image = roll.querySelector('img');
  const original = link.pathname, hash = original.split('/').pop();
  const published = new URL(original, 'https://vapor.town').href;
  const patches = study.querySelector('.patches'), production = study.querySelector('.production').textContent;
  const keywords = [row.querySelector('.track small').textContent, patches.dataset.ids, patches.textContent,
    production, row.querySelector('.cue').textContent].join(' ');
  thumbnails.observe(image);
  const score = take => async signal => {
    button.setAttribute('aria-busy', 'true');
    const edited = take === 'B';
    const text = await loadScore(edited ? study.dataset.alternate : hash, signal, edited);
    // A failed request or a late reply must leave the previous score, picture,
    // and copy target together. The A link is permanent. B carries its score.
    if (signal.aborted) return;
    button.removeAttribute('aria-busy');
    if (track.take !== take) {
      track.take = row.dataset.take = take;
      for (const choice of takes) choice.setAttribute('aria-pressed', String(choice.dataset.take === take));
      image.src = edited ? image.dataset.alternate : image.dataset.src;
      link.href = edited ? scoreURL(text, location.origin).slice(location.origin.length) : original;
      const label = title + (edited ? ' · B' : '');
      link.setAttribute('aria-label', 'Open score for ' + label);
      roll.setAttribute('aria-label', 'Seek in ' + label);
      stamp.setAttribute('aria-label', 'Copy track and time for ' + label);
      showTitle(button);
    }
    return text;
  };
  const toggle = () => preview.toggle(button, score(track.take), slider.time);
  const slider = createScrubber(roll, {
    seek: at => preview.seek(button, at), toggle,
    elapsed: row.querySelector('.elapsed'),
  });
  slider.reset(Number(button.dataset.seconds), JSON.parse(roll.dataset.bars));
  const track = {row, title, number, slider, keywords, take: 'A', ...row.dataset};
  rows.set(button, track);
  button.onclick = toggle;
  function cue(take, at) {
    if (active === button && (take !== track.take || button.hasAttribute('aria-busy'))) preview.stop();
    slider.update(Number(at));
    if (active === button) preview.seek(button, slider.time);
    else preview.toggle(button, score(take), slider.time);
  }
  highlight.onclick = () => cue(track.take, highlight.dataset.start);
  compare.onclick = () => {
    study.hidden = !study.hidden;
    compare.setAttribute('aria-expanded', String(!study.hidden));
    if (study.hidden) roll.removeAttribute('aria-describedby');
    else roll.setAttribute('aria-describedby', study.querySelector('.passage').id);
  };
  for (const choice of takes) choice.onclick = () => cue(choice.dataset.take, study.dataset.start);
  study.querySelector('.brief').onclick = () => copy([
    'Read https://vapor.town/music/skill.md and open ' + published,
    title + ' · ' + track.style + ' · ' + study.querySelector('.passage').textContent,
    'Compare both takes with vapor-music demo ' + track.genre + ' a and vapor-music demo ' + track.genre + ' b.',
    production,
    'Write a third take of this part in these bars. ' + study.querySelector('.request').textContent,
    'Keep everything else in A unchanged. Return a playable link.',
  ].join('\n'), 'Copied brief for ' + title);
  study.querySelector('.exercise').onclick = () => copy([
    'Read https://vapor.town/music/skill.md and https://vapor.town/music#' + row.id,
    'Study ' + title + ' (' + track.style + ') at ' + published,
    ...Array.from(study.querySelectorAll('.guide p'), p => p.textContent),
    'Write a new passage and return a playable link with one listening cue.',
    ...Array.from(study.querySelectorAll('.sources a'), a => a.href),
  ].join('\n'), 'Copied exercise for ' + track.style);
  stamp.onclick = () => {
    const label = '#' + number + ' ' + title + ' · ' + track.take + ' · ' + formatTime(slider.time) + ' · Bar ' + slider.bar;
    return copy(label + ' ' + link.href, 'Copied #' + number + ' · ' + track.take + ' · Bar ' + slider.bar);
  };
  button.disabled = stamp.disabled = highlight.disabled = compare.disabled = false;
}

const tracks = [...rows.values()], filters = document.querySelector('.filters');
// The preview and library share the audio lock, verified score loader and
// transport. Auditioning the example leaves the library's own take intact.
const spotlight = tracks.find(t => t.genre === feature.dataset.piece);
const study = spotlight.row.querySelector('.study');
spotlight.start = Number(study.dataset.start);
for (const button of feature.querySelectorAll('[data-phrase]')) {
  showTitle(button);
  const edit = button.dataset.phrase === 'B';
  const hash = edit ? study.dataset.alternate : spotlight.row.querySelector('.open-score').pathname.split('/').pop();
  button.disabled = false;
  button.onclick = () => preview.toggle(button, async signal => {
    button.setAttribute('aria-busy', 'true');
    const score = await loadScore(hash, signal, edit);
    if (!signal.aborted) button.removeAttribute('aria-busy');
    return score;
  }, spotlight.start);
}
get('copy-brief').disabled = false;
get('copy-brief').onclick = () => study.querySelector('.brief').click();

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
  } else if ((event.key === '1' || event.key === '2') && !event.repeat) {
    const row = event.target.closest('li');
    row?.querySelector('.study:not([hidden]) [data-take=' + (event.key === '1' ? 'A' : 'B') + ']')?.click();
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
  const compare = match.row.querySelector('.compare');
  if (compare.getAttribute('aria-expanded') !== 'true') compare.click();
  match.row.querySelector('.guide').open = true;
  compare.focus({preventScroll: true});
  match.row.scrollIntoView({block: 'start'});
}
// A filter or a closed comparison can hide the study without changing the URL.
const studyLink = feature.querySelector('a[href^="#style-"]');
studyLink.addEventListener('click', event => {
  if (studyLink.hash !== location.hash || event.button || event.altKey || event.metaKey ||
      event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  revealStudy();
});
addEventListener('hashchange', revealStudy);
revealStudy();
