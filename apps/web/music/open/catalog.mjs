// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const aliases = {
  dnb: ['drum and bass', 'drum n bass', 'drum bass', 'db'],
  gamelan: ['bronze'],
};
const normalize = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

// Keep the published track numbers and order within each rank. A search for Lo-fi
// puts the dedicated style ahead of Lo-fi hip-hop, even though hip-hop comes first.
export function findTracks(tracks, query, filter = '') {
  const key = normalize(query);
  const exact = [], related = [];
  for (const track of tracks) {
    const {genre, style, title, number} = track;
    if (filter && filter !== track.family && filter !== genre) continue;
    const names = [genre, style, title, ...(aliases[genre] ?? [])].map(normalize);
    if (names.includes(key) || key === number || key === String(Number(number))) exact.push(track);
    else if (names.some(name => name.includes(key))) related.push(track);
  }
  return exact.concat(related);
}

export async function loadScore(hash, signal) {
  const response = await fetch('/music-assets/scores/' + hash + '.txt', {signal});
  if (!response.ok) throw Error('Missing score');
  const bytes = await response.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const score = new TextDecoder().decode(bytes);
  if (hex !== hash || !score.startsWith('v19.')) throw Error('Invalid score');
  return score;
}
