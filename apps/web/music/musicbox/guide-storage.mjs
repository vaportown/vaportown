// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {guideValue, openingGuides} from './guide-preferences.mjs';

const prefix = 'musicbox.guide.';

export function freshGuides(query) {
  const result = {...openingGuides};
  for (const name of Object.keys(result)) {
    let stored;
    try { stored = localStorage.getItem(prefix + name); } catch {}
    result[name] = guideValue(name, query.get(name)) ?? guideValue(name, stored) ?? result[name];
  }
  return result;
}

export function rememberGuide(name, value) {
  try { localStorage.setItem(prefix + name, String(value)); } catch {}
}
