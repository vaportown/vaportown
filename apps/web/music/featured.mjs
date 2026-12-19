// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {check, formatTrack} from 'vapor-music';

const pieces = [
  {
    id: 'velvet-weather', style: 'Club', key: 'F minor',
    preview: ['Drop', 4],
    cue: 'The glass arpeggio and drums set the pulse. The choir pad joins on bar three, then the bass comes in after the intro.',
  },
  {
    id: 'open-window', style: 'Piano', key: 'C major',
    preview: ['Return', 4],
    cue: 'The piano climbs over a glass arpeggio. The backing thins for a falling answer, then the opening melody returns.',
  },
  {
    id: 'open-rooms', style: 'Ambient', key: 'F Lydian',
    preview: ['Swell', 4],
    cue: 'A sustained chord opens over wind. The harp enters on its own, then bells join as the chords begin to move.',
  },
];

export async function featuredCompositions() {
  return Promise.all(pieces.map(async ({id, style, key, preview: [scene, bars], cue}) => {
    const score = (await readFile(new URL('./featured/' + id + '.v19', import.meta.url), 'utf8')).trimEnd();
    const {track, performance, warnings} = check(score);
    const section = performance.sections.find(candidate => candidate.name === scene);
    if (warnings.length || formatTrack(track) !== score || !performance.events.length ||
        !section || bars > section.bars) throw Error('Invalid featured composition ' + id);
    const end = section.start + (section.end - section.start) * bars / section.bars;
    if (!Number.isFinite(end) || end <= 0 || end > performance.seconds) throw Error('Invalid preview for ' + id);
    return {id, style, key, cue, score, sha256: createHash('sha256').update(score).digest('hex'),
      title: track.title, tempo: track.tempo, end};
  }));
}
