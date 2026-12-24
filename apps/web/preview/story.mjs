// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { readFileSync } from 'node:fs';
import { escape, terminals } from './terminal.mjs';
import { file, examplePrompt, widths, themes } from './terminal/capture.mjs';

// The clock belongs to the example day. Everything inside the terminal comes from Vapor.
// Focus ranges count rows from one, first for the phone and then for the wide
// terminal. On wide screens the preview can show a different part of the work.
const story = [
  { view: 'prompt', focus: [[[1, 2]], [[1, 2, 'left']]],
    time: '9:02', title: 'Say what you want', // [prompt.models]
    caption: 'Describe the work. Press Tab to see the models and what each login has left.',
    alt: '“Fix the flaky upload test” is ready to send to Opus 5.6 at max effort.' },
  { view: 'models', focus: [[[3, 19]], [[3, 10, 'left']]],
    time: '9:03', title: 'Pick a model', // [prompt.choice] [prompt.start]
    caption: 'Choose high effort and press Enter to start Claude Code in its own pane.',
    alt: 'The model list is open with Claude selected and effort set to max.' },
  { view: 'request', focus: [[[3, 8]], [[3, 7, 'left'], [5, 10, 'right']]],
    time: '9:05', title: 'Answer an agent', // [queue.first] [queue.answer-once]
    caption: 'Approve a dry run for Codex without switching panes.',
    alt: 'Codex requests a dry run of the key rotation script. The choices are Allow once, Reject, Later, and Open.' },
  { view: 'sessions', focus: [[[3, 7], [16, 17]], [[3, 7, 'left'], [16, 17, 'left'], [5, 7, 'right']]],
    time: '9:14', title: 'See who’s working', // [sessions.count] [sessions.live] [sessions.search]
    caption: 'Claude Code is editing the upload test. Press Ctrl+F to find a session.',
    alt: 'Nine sessions are working and three are done. Search covers titles and chapters.' },
  { view: 'chapters', focus: [[[4, 8], [26, 26]], [[4, 8, 'left'], [9, 15, 'right'], [26, 26]]],
    time: '10:31', title: 'Read the chapters', // [sessions.chapters]
    caption: 'Press Right for a summary. The upload retries before the lock clears.',
    alt: 'Four chapters trace the upload bug from setting up the branch to fixing the race.' },
  { view: 'usage', focus: [[[10, 13], [21, 24]], [[1, 11, 'right'], [12, 19, 'left']]],
    time: '11:20', title: 'Check the forecast', // [usage.line] [usage.login]
    caption: 'At this pace, Claude B will run out on Friday. Its weekly limit resets on Monday.',
    alt: 'Claude B has 43% left for the week and 62% left for the five-hour limit.' },
  { view: 'mission', focus: [[[3, 10], [16, 20]], [[10, 12, 'left'], [7, 13, 'right'], [20, 20, 'right']]],
    time: '13:40', title: 'Start a mission', // [prompt.names] [missions.list] [missions.recover]
    caption: 'Add <code>@mission</code> to your prompt. A manager starts agents and checks their work until you stop it.',
    alt: 'The mission to keep the test suite green lists two screen tests. The next check is in 20 minutes.' },
  { view: 'defaults', focus: [[[5, 22]], [[8, 15]]],
    time: '15:20', title: 'Set the defaults', // [settings.first-run] [settings.now]
    caption: 'Choose what Vapor does on its own. Change these settings while agents work.',
    alt: 'Vapor defaults include switches for routine approvals, login changes, and session summaries.' },
];

const frames = terminals(story.flatMap(({ view, focus }) => widths.map((width, i) => ({
  captures: themes.map(theme => readFileSync(file(view, width, theme), 'utf8')),
  focus: focus[i],
  prompt: view === 'prompt' && examplePrompt,
}))));

function step({ view, time, title, caption, alt }, index) {
  const [small, large] = frames.html.slice(index * widths.length, (index + 1) * widths.length);
  return `<section class="step" id="rex-${view}">
<div class="caption"><h2>${title}</h2><p>${caption}</p></div>
<figure class="window" aria-label="${escape(alt)}">
<div aria-hidden="true">
<div class="bar"><span>Rex</span>Vapor<time>${time}</time></div>
<pre class="screen small">${small}</pre>
<pre class="screen">${large}</pre>
</div>
</figure>
</section>`;
}

// Both the server and the browser receive the same escaped captures at build time.
const styles = readFileSync(new URL('./rex-preview.css', import.meta.url), 'utf8');
export const previewHtml = `<style>${styles}\n${frames.css}</style>${story.map(step).join('\n')}`;
