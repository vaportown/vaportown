// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const aliases = {
  hiphop: ['lo-fi hip-hop', 'boom bap'],
  dnb: ['drum and bass', 'drum n bass', 'drum bass', 'db'],
  gamelan: ['bronze'],
  mande: ['manding', 'mandé'],
  sizhu: ['silk and bamboo'],
};
const normalize = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

// Keep the published track numbers and order within each rank. A search for Lo-fi
// puts the dedicated style ahead of Lo-fi hip-hop, even though hip-hop comes first.
export function findTracks(tracks, query, filter = '') {
  const numbered = /^\s*#(\d+)\s*$/.exec(query);
  const key = normalize(query);
  const terms = query.split(/\s+/).map(normalize).filter(Boolean);
  const exact = [], related = [], notes = [];
  for (const track of tracks) {
    const {genre, style, title, number} = track;
    if (filter && filter !== track.family && filter !== genre) continue;
    if (numbered) {
      if (Number(numbered[1]) === Number(number)) exact.push(track);
      continue;
    }
    const names = [genre, style, title, ...(aliases[genre] ?? [])].map(normalize);
    if (names.includes(key) || key === number || key === String(Number(number))) exact.push(track);
    else if (names.some(name => name.includes(key))) related.push(track);
    else {
      const info = normalize([track.family, track.keywords].join(' '));
      if (info.includes(key) || terms.every(term => info.includes(term) || names.some(name => name.includes(term)))) notes.push(track);
    }
  }
  return exact.concat(related, notes);
}

export async function loadScore(hash, signal, alternate = false) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid score address');
  signal?.throwIfAborted();
  const path = alternate ? new URL('../takes/' + hash + '.txt', import.meta.url) : '/music-assets/scores/' + hash + '.txt';
  const response = await fetch(path, {signal});
  if (!response.ok) throw Error('Missing score');
  const bytes = await response.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  // Aborting fetch cannot cancel a digest that has already started.
  signal?.throwIfAborted();
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  const score = new TextDecoder().decode(bytes);
  if (hex !== hash || !score.startsWith('v19.')) throw Error('Invalid score');
  return score;
}
