// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  APPEARANCE_MODES, APPEARANCE_PALETTES, readStoredAppearance, setAppearancePreference,
} from '@vaportown/ui';

const header = document.querySelector('.ui-sticky-header');
const menu = document.querySelector('#menu-button');
const destinations = document.querySelector('#destinations');
const theme = document.querySelector('#appearance-button');
const picker = document.querySelector('#appearance');
const compact = matchMedia('(max-width: 800px)');
const open = value => {
  menu.setAttribute('aria-expanded', String(value));
  destinations.hidden = compact.matches && !value;
};
const update = () => {
  // Keep the Tab order in step with the two-row phone header.
  const controls = menu.parentElement;
  if (compact.matches) controls.after(destinations);
  else controls.before(destinations);
  menu.hidden = !compact.matches;
  open(false);
};
update();
compact.addEventListener('change', update);
menu.onclick = () => open(destinations.hidden);
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) open(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    open(false);
    menu.focus();
  }
});
header.addEventListener('focusout', e => {
  if (e.relatedTarget && !header.contains(e.relatedTarget)) open(false);
});
const sync = () => header.dataset.scrolled = String(scrollY > 0);
sync();
addEventListener('scroll', sync, {passive: true});

if (typeof picker.showPopover === 'function') {
  for (const [key, name, choices] of [['mode', 'Appearance', APPEARANCE_MODES], ['palette', 'Palette', APPEARANCE_PALETTES]]) {
    const caption = document.createElement('label');
    const select = document.createElement('select');
    select.name = key;
    for (const {label, id} of choices) select.append(new Option(label, id));
    select.onchange = () => setAppearancePreference({...readStoredAppearance(), [key]: select.value});
    caption.append(name, select);
    picker.append(caption);
  }
  const refresh = () => {
    const preference = readStoredAppearance();
    for (const select of picker.querySelectorAll('select')) select.value = preference[select.name];
    const bounds = theme.getBoundingClientRect();
    picker.style.top = bounds.bottom + 8 + 'px';
    picker.style.right = Math.max(10, innerWidth - bounds.right) + 'px';
  };
  picker.addEventListener('beforetoggle', refresh);
  addEventListener('resize', refresh);
  addEventListener('storage', refresh);
  theme.hidden = false;
}
