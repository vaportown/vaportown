// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {createPreview} from './preview.mjs';

const buttons = document.querySelectorAll('li button');
let active;
const {toggle} = createPreview({
  previewStatus(message) { document.getElementById('status').textContent = message; },
  onActive(button) {
    active = button;
    for (const item of buttons) {
      item.setAttribute('aria-pressed', String(item === active));
      item.style.removeProperty('--position');
    }
  },
  onTick(seconds) {
    if (active) active.style.setProperty('--position', Math.min(100, seconds * 100 / active.dataset.seconds) + '%');
  },
});

for (const button of buttons) {
  button.onclick = () => toggle(button, button.dataset.score);
  button.disabled = false;
}
