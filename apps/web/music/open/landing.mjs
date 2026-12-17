// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {enhanceSelect} from './search-select.mjs';
import {findTracks, loadScore} from './catalog.mjs';
import {createPreview} from './preview.mjs';
import {createScrubber, formatTime} from './scrubber.mjs';

const get = id => document.getElementById(id);
const rows = new Map(), status = get('status'), pause = get('pause');
let active, messageTimer;
const preview = createPreview({
  previewStatus(message) { clearTimeout(messageTimer); status.textContent = message; },
  onActive(button) {
    if (active) {
      const {title, slider} = rows.get(active);
      slider.cancel();
      active.removeAttribute('aria-busy');
      active.setAttribute('aria-pressed', 'false');
      active.setAttribute('aria-label', 'Play ' + title);
    }
    active = button;
    pause.hidden = !active;
    if (active) {
      const {title, number} = rows.get(active);
      active.setAttribute('aria-pressed', 'true');
      active.setAttribute('aria-label', 'Pause ' + title);
      pause.setAttribute('aria-label', 'Pause #' + number + ' ' + title);
      pause.firstElementChild.textContent = 'Pause #' + number;
      pause.lastElementChild.textContent = title;
    }
  },
  onTick(seconds) { rows.get(active)?.slider.update(seconds); },
});
pause.onclick = preview.stop;

async function copy(text, message) {
  clearTimeout(messageTimer);
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = message;
    messageTimer = setTimeout(() => { status.textContent = ''; }, 2400);
  } catch { status.textContent = text; }
}
get('copy-prompt').disabled = false;
get('copy-prompt').onclick = () => copy(get('prompt').textContent, 'Copied prompt');

const thumbnails = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (!isIntersecting) continue;
    target.src = target.dataset.src;
    thumbnails.unobserve(target);
  }
}, {rootMargin: '180px 0px'});

const list = document.querySelector('ol');
for (const row of list.children) {
  const button = row.querySelector('.listen'), roll = row.querySelector('.roll'), stamp = row.querySelector('.stamp');
  const link = row.querySelector('a'), highlight = row.querySelector('.highlight');
  const title = row.querySelector('strong').textContent, number = row.querySelector('.number').textContent;
  thumbnails.observe(roll.querySelector('img'));
  const score = async signal => {
    button.setAttribute('aria-busy', 'true');
    const text = await loadScore(link.pathname.split('/').pop(), signal);
    if (!signal.aborted) button.removeAttribute('aria-busy');
    return text;
  };
  const toggle = () => preview.toggle(button, score, slider.time);
  const slider = createScrubber(roll, {
    seek: at => preview.seek(button, at), toggle,
    elapsed: row.querySelector('.elapsed'),
  });
  slider.reset(Number(button.dataset.seconds), JSON.parse(roll.dataset.bars));
  rows.set(button, {row, title, number, slider, highlight, ...row.dataset});
  button.onclick = toggle;
  highlight.onclick = () => {
    slider.update(Number(highlight.dataset.start));
    if (active === button) preview.seek(button, slider.time);
    else toggle();
  };
  stamp.onclick = () => {
    const cue = '#' + number + ' ' + title + ' · ' + formatTime(slider.time) + ' · Bar ' + slider.bar;
    return copy(cue + ' ' + link.href, 'Copied ' + cue);
  };
  button.disabled = stamp.disabled = highlight.disabled = false;
}

const tracks = [...rows.values()], filters = document.querySelector('.filters');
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
  for (const track of tracks) track.row.hidden = !matches.includes(track);
  for (const track of matches) list.append(track.row);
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
