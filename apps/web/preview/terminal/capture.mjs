// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run node apps/web/preview/terminal/capture.mjs /path/to/look from the site root.
// Build look in Vapor 0.8.3 with cargo build -p vapor-home --example look.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

export const examplePrompt = 'Fix the flaky upload test';
const prompt = ['--state', 'quiet', '--type', examplePrompt];
const answered = ['--state', 'answered'];
export const views = {
  prompt: [...prompt, '--point', 'clb ━'],
  models: [...prompt, '--keys', 'tab'],
  request: ['--state', 'queue', '--type', ''],
  sessions: [...answered, '--keys', 'ctrl+f'],
  chapters: [...answered, '--tap', 'Fix the flaky', '--keys', 'right down'],
  usage: [...answered, '--tap', '@claude-b'],
  // Right opens the details on a phone. The wide preview already shows them.
  mission: width => [...answered, '--tap', '5 active', '--keys', width === 40 ? 'home down right' : 'home down'],
  defaults: ['--state', 'defaults', '--keys', 'up up'],
};

export const widths = [40, 100];
export const height = 26;
export const themes = ['light', 'dark'];
export const file = (name, width, theme) => new URL(`./${name}-${width}-${theme}.ansi`, import.meta.url);

if (process.argv[1] === import.meta.filename) {
  const captures = new Map();
  for (const [name, view] of Object.entries(views)) {
    for (const width of widths) {
      const args = typeof view === 'function' ? view(width) : view;
      for (const theme of themes) {
        const command = ['--color', `--${theme}`, '--width', String(width), '--height', String(height), ...args];
        const frame = execFileSync(process.argv[2] ?? 'look', command, { encoding: 'utf8' });
        const lines = frame.replace(/\x1b\[[\d;]*m/g, '').trimEnd().split('\n');
        if (lines.length !== height || lines.some(line => [...line].length > width)) {
          throw new Error(`Unexpected dimensions for ${name} at ${width} columns`);
        }
        captures.set(file(name, width, theme), frame);
      }
    }
  }
  // Finish drawing every view before replacing any files.
  for (const [path, frame] of captures) writeFileSync(path, frame);
}
