// Run node apps/site/terminal/capture.mjs /path/to/look [--check] from the site root.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Each glyph in this fixture occupies one cell. The text selector stays with ♨.
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
export const cells = text => Array.from(segmenter.segment(text), part => part.segment);

export const examplePrompt = 'Fix the flaky upload test';
const prompt = ['--state', 'quiet', '--type', examplePrompt];
const answered = ['--state', 'answered'];
export const views = {
  prompt: [...answered, '--type', examplePrompt],
  models: [...prompt, '--keys', 'tab'],
  request: ['--state', 'queue', '--type', ''],
  sessions: [...answered, '--keys', 'ctrl+f'],
  chapters: [...answered, '--keys', 'ctrl+f u p l o a d right down'],
  usage: [...prompt, '--point', 'clb ━'],
  // Right opens the details on a phone. The wide preview already shows them.
  mission: width => [...answered, '--tap', '5 active', '--keys', width === 40 ? 'home down right' : 'home down'],
  defaults: ['--state', 'defaults', '--keys', 'up up'],
};

// Only these views are part of the tour. The others exercise keyboard shortcuts.
export const pictured = ['prompt', 'request', 'chapters', 'usage', 'mission'];
export const widths = [40, 100];
export const height = 26;
export const themes = ['light', 'dark'];
export const file = (name, width, theme) => new URL(`./${name}-${width}-${theme}.ansi`, import.meta.url);

export const overlay = (name, width, theme) => `/terminal/${name}-${width}-${theme}.webp`;
export const layer = (name, width, theme) => new URL(`./${name}-${width}-${theme}.svg`, import.meta.url);

export function draw(look) {
  const folder = mkdtempSync(join(tmpdir(), 'vapor-tour-'));
  try {
    return render(look, join(folder, 'layer.svg'));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function render(look, path) {
  const captures = new Map();
  for (const [name, view] of Object.entries(views)) {
    for (const width of widths) {
      const args = typeof view === 'function' ? view(width) : view;
      for (const theme of themes) {
        const command = ['--color', '--overlay', path, `--${theme}`, '--width', String(width), '--height', String(height), ...args];
        const frame = execFileSync(look, command, { encoding: 'utf8', timeout: 15000 });
        const lines = frame.replace(/\x1b\[[\d;]*m/g, '').replace(/\n$/, '').split('\n');
        if (lines.length !== height || lines.some(line => cells(line).length !== width)) {
          throw new Error(`Unexpected dimensions for ${name} at ${width} columns`);
        }
        captures.set(file(name, width, theme), frame);
        if (!pictured.includes(name)) continue;
        const pictures = readFileSync(path, 'utf8');
        if (!pictures.includes('<image ')) throw new Error(`Missing pictures for ${name} at ${width} columns`);
        captures.set(layer(name, width, theme), pictures);
      }
    }
  }
  return captures;
}

if (process.argv[1] === import.meta.filename) {
  const [, , look, mode, ...extra] = process.argv;
  if (!look || look.startsWith('-') || (mode && mode !== '--check') || extra.length) {
    throw new Error('Usage: node apps/site/terminal/capture.mjs /path/to/look [--check]');
  }
  const captures = draw(look);
  if (mode === '--check') {
    const changed = Array.from(captures, ([path, frame]) =>
      readFileSync(path, 'utf8') === frame ? null : path.pathname.split('/').pop()).filter(Boolean);
    if (changed.length) throw new Error(`Regenerate the tour with this renderer. Changed files: ${changed.join(', ')}`);
  } else {
    // Finish drawing every view before replacing any files.
    for (const [path, frame] of captures) writeFileSync(path, frame);
  }
  console.log(`${mode ? 'Matched' : 'Saved'} ${captures.size} terminal captures.`);
}
