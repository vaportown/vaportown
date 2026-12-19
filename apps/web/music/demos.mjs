// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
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

const openRooms = {
  title: 'Open Rooms', style: 'Chamber ambient', family: 'Atmospheric',
  source: {style: 'chamber-ambient'}, published: '5dc018bb6db77e4147dfa2e4e1d186ca5216445b58b594aef55fc92788f3448c',
  highlightBar: 17,
  cue: 'Follow the harp through the gaps between the bells. Its opening figure returns in the fade.',
  production: 'Wind and a wide pad hold the opening chord. In Light the harp rests every other bar. In Dusk its phrase shrinks to one note, leaving the pad and wind to close.',
  part: 'bowl', section: 4,
  request: 'Repeat the high bell in the third bar of Bloom and let the last note hang on the fifth.',
  clip: 'K3---------------,.,u2------u2------,5-----------....',
  study: {
    writing: 'Count four bars from the first harp note. When the bells enter, listen for the shift from a held chord to a chord change on each downbeat.',
    sound: 'Listen through the rests in the harp part. The shimmer carries the previous notes into the next bar.',
    tryIt: 'Compare the two endings of Bloom. Keep the rhythm and change the last bell note. Which pitch leaves more room for the harp to return?',
  },
};

async function readScore(file) {
  return (await readFile(new URL(file, import.meta.url), 'utf8')).trimEnd();
}

// Keep issued addresses independent of the current library selection.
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
      study: checkStudy(song.study ? {...song.study, sources: studies.ambient.sources} : studies[source.style]),
      get alternate() {
        edit ??= checkLink(replaceClip(score, song));
        if (edit === score) throw Error('Identical takes for ' + sha256);
        return edit;
      },
    };
  }
  const archived = await Promise.all([
    readScore('./featured/open-rooms.v19'),
    readScore('./featured/open-window.v19'),
    readScore('./featured/velvet-weather.v19'),
  ]);
  const rows = [
    ...listeningSet.map(song => entry(song, song.a, false)),
    entry(openRooms, await readScore('./open-rooms.v19'), false),
    ...archived.map(score => entry({published: createHash('sha256').update(score).digest('hex')}, score, true)),
    ...previousMixes.map(song => entry(song, song.a, true)),
    ...playerDemos.map(song => entry(song, song.a, true)),
    // The first three published links used the second take.
    ...legacyDemos.map(song => entry(song, song.b, true)),
  ];
  for (const address of published) if (!addresses.has(address)) throw Error('Missing published score ' + address);
  return rows;
}
