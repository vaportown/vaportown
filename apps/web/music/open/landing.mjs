// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {createPreview} from './preview.mjs';
import {createScrubber, formatTime} from './scrubber.mjs';

const rows = new Map(), status = document.getElementById('status');
let active, messageTimer;
const preview = createPreview({
  previewStatus(message) { clearTimeout(messageTimer); status.textContent = message; },
  onActive(button) {
    active = button;
    for (const [item, slider] of rows) {
      item.setAttribute('aria-pressed', String(item === active));
      item.setAttribute('aria-label', (item === active ? 'Pause ' : 'Play ') + item.querySelector('strong').textContent);
      if (item !== active) slider.cancel();
    }
  },
  onTick(seconds) { rows.get(active)?.update(seconds); },
});

for (const row of document.querySelectorAll('li')) {
  const button = row.querySelector('.listen'), roll = row.querySelector('.roll'), stamp = row.querySelector('.stamp');
  const toggle = () => preview.toggle(button, button.dataset.score, slider.time);
  const slider = createScrubber(roll, {
    seek: at => preview.seek(button, at), toggle,
    elapsed: row.querySelector('.elapsed'),
  });
  slider.reset(Number(button.dataset.seconds), JSON.parse(roll.dataset.bars));
  rows.set(button, slider);
  button.onclick = toggle;
  stamp.onclick = async () => {
    const cue = '#' + row.querySelector('.number').textContent + ' ' + row.querySelector('strong').textContent + ' · ' + formatTime(slider.time) + ' · Bar ' + slider.bar;
    clearTimeout(messageTimer);
    try {
      await navigator.clipboard.writeText(cue + ' ' + row.querySelector('a').href);
      status.textContent = 'Copied ' + cue;
      messageTimer = setTimeout(() => { status.textContent = ''; }, 2400);
    } catch { status.textContent = cue + ' ' + row.querySelector('a').href; }
  };
  button.disabled = stamp.disabled = false;
}
