// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import published from '../src/data/music-demos.json' with {type: 'json'};

function checkLink(score) {
  const path = '/music/' + score;
  if (!score.startsWith('v19.') || /[%?#\s]/.test(score) || new URL(path, 'https://vapor.town').pathname !== path)
    throw Error('Invalid score link');
  return score;
}

export function checkStudy(card) {
  if (![card?.writing, card?.sound, card?.tryIt].every(text => typeof text === 'string' && text.trim()) ||
      !Array.isArray(card.sources) || !card.sources.length) throw Error('Incomplete listening guide');
  for (const {title, url} of card.sources) {
    const source = new URL(url);
    if (source.protocol !== 'https:' || source.username || source.password || typeof title !== 'string' || !title.trim())
      throw Error('Expected a titled public HTTPS source');
  }
  return card;
}

// Studio, the CLI, and this site use the same scores. Keep an independent
// record of issued addresses so a package change cannot retire a bookmark.
export async function demoCatalog() {
  const root = dirname(createRequire(import.meta.url).resolve('vapor-music/package.json'));
  const load = file => import(pathToFileURL(join(root, file)).href);
  const [{listeningSet, highlightFor}, {previousMixes}, {playerDemos}, {legacyDemos}, {check}, {replaceClip}, {studies}] =
    await Promise.all(['examples/listening.mjs', 'studio/previous-mixes.mjs', 'studio/player-demos.mjs',
      'studio/legacy-demos.mjs', 'index.mjs', 'studio/core.mjs', 'examples/studies.mjs'].map(load));
  const addresses = new Set();
  function entry(song, score, archived) {
    const sha256 = createHash('sha256').update(score).digest('hex');
    if (sha256 !== song.published || addresses.has(sha256)) throw Error('Changed or duplicate demo ' + song.published);
    addresses.add(sha256);
    const {performance, track, warnings} = check(checkLink(score));
    if (warnings.length || !performance.events.length) throw Error('Invalid demo ' + sha256 + ' ' + warnings.join(', '));
    if (archived) return {archived, sha256, score};
    const {style, family, cue, production, part, request, source, section} = song;
    const {bar, seconds: start} = highlightFor(song, performance);
    if (track.title !== song.title || !production?.trim() || !request?.trim())
      throw Error('Missing edit or notes for ' + sha256);
    let edit;
    return {
      archived, sha256, score, track, performance, genre: source.style, style, family,
      cue, production, part, request, start, bar, passage: performance.sections[section],
      study: checkStudy(studies[source.style]),
      get alternate() {
        edit ??= checkLink(replaceClip(score, song));
        if (edit === score) throw Error('Identical takes for ' + sha256);
        return edit;
      },
    };
  }
  const rows = [
    ...listeningSet.map(song => entry(song, song.a, false)),
    ...previousMixes.map(song => entry(song, song.a, true)),
    ...playerDemos.map(song => entry(song, song.a, true)),
    // The first three published links used the second take.
    ...legacyDemos.map(song => entry(song, song.b, true)),
  ];
  for (const address of published) if (!addresses.has(address)) throw Error('Missing published score ' + address);
  return rows;
}
