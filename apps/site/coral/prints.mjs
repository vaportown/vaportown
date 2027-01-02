// The cover uses the same recipes, type designer, and Blood module as the editor.
// Render small repeats at build time so browsing them never downloads the model.
import { cp, mkdir, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine, decode, paint, presets, surface } from '@vaportown/coral';
import { lettering } from '@vaportown/coral/font';
import sharp from 'sharp';

const root = dirname(fileURLToPath(import.meta.resolve('@vaportown/coral/package.json')));
const read = name => readFileSync(join(root, name));
export const { version } = JSON.parse(read('package.json'));
export const base = '/assets/coral-' + version;

const net = createEngine(read('lib/coral.wasm'), read('lib/coral.bin'));
export const prints = [0, 1, 2, 3, 5, 6].map((index, i) => {
  const { name, token } = presets[index];
  const r = decode(token);
  const word = lettering('Coral', surface(net, r, 128), 1);
  return { name, token, word, path: '/prints/coral-' + i + '.webp' };
});

export async function printCoral(out) {
  await mkdir(join(out, 'prints'), { recursive: true });
  await Promise.all(prints.map(async ({ token, path }, i) => {
    const r = decode(token);
    const size = i === 0 ? 320 : 240;
    const { color } = paint(surface(net, r, size), r, size);
    await sharp(color, { raw: { width: size, height: size, channels: 4 } })
      .webp({ quality: 79 }).toFile(join(out, path));
  }));

  // Preserve module-relative URLs for the WebAssembly, model, and optional word index.
  const files = ['LICENSE', 'NOTICE.txt', 'semantic/NOTICE.txt', 'semantic/search.mjs', 'semantic/patterns.bin'];
  for (const dir of ['studio', 'lib']) {
    for (const file of await readdir(join(root, dir))) {
      if (/\.(mjs|css|svg|bin|wasm)$/.test(file)) files.push(dir + '/' + file);
    }
  }
  await Promise.all(files.map(file => cp(join(root, file), join(out, base, file))));
  await cp(join(root, 'docs/card.jpg'), join(out, 'og/coral.jpg'));
}
