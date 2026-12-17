// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Keep the score in the fragment, so the request for the player carries
// neither the notes nor any prompt, mix recipe, or listening-session ID.
export function embedCode(score) {
  // Readable delimiters with no quotes, ampersands, or angle brackets.
  const encoded = encodeURIComponent(score).replace(/%(?:2F|3A|3D|3B|2C|2B)/g, hex => decodeURIComponent(hex));
  return `<iframe title="Vapor Music score" width="100%" height="180"
  loading="lazy" referrerpolicy="no-referrer"
  src="https://vapor.town/music/embed/#/${encoded}"></iframe>`;
}

export function embeddedScore(fragment) {
  // A UTF-16 unit can require up to nine characters in percent notation.
  if (!fragment.startsWith('#/') || fragment.length > 9 * 65536 + 2) return null;
  let score;
  try { score = decodeURIComponent(fragment.slice(2)); } catch { return null; }
  if (score.length > 65536 || !/^v19[./]/.test(score) || /[%?#\s\\]/.test(score)) return null;
  return score;
}
