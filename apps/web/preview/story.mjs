// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { readFileSync } from 'node:fs';
import { terminals } from './terminal.mjs';
import { file, examplePrompt, widths, themes } from './terminal/capture.mjs';

// The clock belongs to the example day. Everything inside the terminal comes from Vapor.
// Focus ranges count visible rows from one, at both terminal widths.
const story = [
  { view: 'prompt', focus: [[1, 2]],
    time: '9:02', title: 'Say what you want', // [prompt.models]
    caption: 'Describe the work. Press Tab to see the models and what each login has left.',
    alt: '“Fix the flaky upload test” is ready to send to Opus 5.6 at max effort.' },
  { view: 'models', focus: [[3, 12]],
    time: '9:03', title: 'Pick a model', // [prompt.choice] [prompt.start]
    caption: 'Choose high effort and press Enter to start Claude Code in its own pane.',
    alt: 'The model list is open with Claude selected and effort set to max.' },
  { view: 'request', focus: [[3, 7]],
    time: '9:05', title: 'Answer an agent', // [queue.first] [queue.answer-once]
    caption: 'Approve a dry run for Codex without switching panes.',
    alt: 'Codex requests a dry run of the key rotation script. The choices are Allow once, Reject, Later, and Open.' },
  { view: 'sessions', focus: [[3, 7]],
    time: '9:14', title: 'See who’s working', // [sessions.count] [sessions.live] [sessions.search]
    caption: 'Claude Code is editing the upload test. Press Ctrl+F to find a session.',
    alt: 'Nine sessions are working and three are done. Search covers titles and chapters.' },
  { view: 'chapters', focus: [[4, 8], [18, 18]],
    time: '10:31', title: 'Read the chapters', // [sessions.chapters]
    caption: 'Press Right for a summary. The upload retries before the lock clears.',
    alt: 'Four chapters trace the upload bug from setting up the branch to fixing the race.' },
  { view: 'usage', focus: [[10, 16]],
    time: '11:20', title: 'Check the forecast', // [usage.line] [usage.login]
    caption: 'At this pace, Claude B will run out on Friday. Its weekly limit resets on Monday.',
    alt: 'Claude B has 43% left for the week. The forecast shows when it will run out.' },
  { view: 'mission', focus: [[3, 12]],
    time: '13:40', title: 'Start a mission', // [prompt.names] [missions.list] [missions.recover]
    caption: 'Add <code>@mission</code> to your prompt. A manager starts agents and checks their work until you stop it.',
    alt: 'The mission to keep the test suite green lists two screen tests. The next check is in 20 minutes.' },
  { view: 'defaults', focus: [[6, 16]],
    time: '15:20', title: 'Set the defaults', // [settings.first-run] [settings.now]
    caption: 'Choose what Vapor does on its own. Change these settings while agents work.',
    alt: 'Vapor defaults include switches for claiming free usage resets, approving routine permissions, and continuing incomplete turns.' },
];

const frames = terminals(story.flatMap(({ view, focus }) => widths.map(width => ({
  captures: themes.map(theme => readFileSync(file(view, width, theme), 'utf8')),
  focus,
  prompt: view === 'prompt' && examplePrompt,
}))));

// Both builds receive the same escaped captures. The browser never reads ANSI.
const styles = readFileSync(new URL('./rex-preview.css', import.meta.url), 'utf8');
const chrome = readFileSync(new URL('../../../packages/mockups/src/styles/rex-titlebar.css', import.meta.url), 'utf8');
export const preview = {
  css: `${chrome}\n${styles}\n${frames.css}`,
  steps: story.map(({ view, time, title, caption, alt }, index) => {
    const [small, large] = frames.html.slice(index * widths.length, (index + 1) * widths.length);
    return { view, time, title, caption, alt, small, large };
  }),
};
