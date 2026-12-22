// Checks the built site. Run: node --test tests/site.test.mjs
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { build, words } from '../apps/site/build.mjs';
import { layout, SITE } from '../apps/site/layout.mjs';

const out = await mkdtemp(join(tmpdir(), 'vapor-site-'));
after(() => rm(out, { recursive: true, force: true }));
const { pages, html, problems } = await build(out);
const file = (name) => readFile(join(out, name), 'utf8');

test('every page builds, every link leads somewhere, and every description fits', () => {
  assert.deepEqual(problems, []);
  for (const path of ['/', '/docs', '/pricing', '/browser', '/privacy']) assert.ok(html.has(path), `${path} is missing`);
});

test('a code sample keeps its blank lines', () => {
  const page = layout({ path: '/x', title: 'X', description: '', body: '<pre>one\n\n\ntwo</pre>' });
  assert.ok(page.includes('one\n\n\ntwo'));
});

test('llms-full.txt has the text of every listed page and nothing from the others', async () => {
  const text = await file('llms-full.txt');
  for (const page of pages) assert.equal(text.includes(`Source: ${SITE}${page.path}\n`), page.listed !== false, page.path);
  assert.equal(text.replace(/```[\s\S]*?```|`[^`]*`/g, '').match(/<\/?[a-z][^>]*>/), null, 'has HTML in it');
});

test('a page written in HTML turns into text', () => {
  assert.equal(words({ title: 'T', body: '<h1>A &amp; B</h1><p>One <a href="/x">two</a>.</p><pre>a\n\nb</pre><p hidden>no</p><ul><li>c</li></ul>' }), '# A & B\n\nOne two.\n\n```\na\n\nb\n```\n\n- c');
});
