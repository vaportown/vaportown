// Checks the built site. Run: node --test tests/site.test.mjs
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { parse } from 'parse5';
import { elements, text as contents } from './support/html.ts';
import { cells, file as capture, height, themes, views, widths } from '../apps/site/terminal/capture.mjs';
import { build, plain, words } from '../apps/site/build.mjs';
import { layout, SITE } from '../apps/site/layout.mjs';

const source = join(import.meta.dirname, '../apps/site');
const out = await mkdtemp(join(tmpdir(), 'vapor-site-'));
after(() => rm(out, { recursive: true, force: true }));
const { pages, html, problems } = await build(out);
const file = (name) => readFile(join(out, name), 'utf8');
const css = await file('site.css');
const home = html.get('/');

const text = (part) => plain(part, /<(?:script|style)\b[\s\S]*?<\/(?:script|style)>|<[^>]+>/);
const body = (page) => page.slice(page.indexOf('<body>'));

test('every page builds, every link leads somewhere, and every description fits', () => {
  assert.deepEqual(problems, []);
  for (const path of ['/', '/docs', '/pricing', '/browser', '/privacy']) assert.ok(html.has(path), `${path} is missing`);
});

test('every page has its own title and description, and one main heading', () => {
  const seen = new Set();
  for (const page of pages) {
    const made = html.get(page.path);
    const title = text(/<title>(.*)<\/title>/.exec(made)[1]);
    assert.ok(title.length <= 65, `${page.path}: the title has ${title.length} characters`);
    assert.equal(made.match(/<h1\b/g)?.length, 1, `${page.path}: one h1`);
    assert.equal(made.includes('<meta name="robots" content="noindex">'), page.listed === false, page.path);
    for (const words of page.listed === false ? [title] : [title, page.description]) {
      assert.ok(!seen.has(words), `${page.path} repeats “${words}”`);
      seen.add(words);
    }
  }
});

test('a first visit loads less than 200 kB, all of it from this site', async () => {
  const size = async (path) => (await stat(join(out, path))).size;
  const fonts = [...css.matchAll(/url\(([^)]+)\)/g)].map(([, url]) => url);
  assert.equal(fonts.length, 4);
  for (const [path, made] of html) {
    const loads = [...made.matchAll(/<(?:script|img|iframe|video|audio|source)\b[^>]*\bsrc="([^"]+)"|<link\b(?![^>]*"canonical")[^>]*\bhref="([^"]+)"|url\(([^)]+)\)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
    const all = [...new Set([...loads, ...fonts])];
    assert.deepEqual(all.filter((to) => !/^\/(?!\/)/.test(to)), [], `${path} loads something from another host`);
    const total = Buffer.byteLength(made) + (await Promise.all(all.map(size))).reduce((a, b) => a + b);
    assert.ok(total < 200_000, `${path} weighs ${total} bytes`);
  }
});

test('text has a contrast of 4.5 to 1 or more, in light and dark', () => {
  const light = (hex) => [0.2126, 0.7152, 0.0722].reduce((sum, share, i) => {
    const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return sum + share * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
  const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
  const colorsOf = (rule) => Object.fromEntries([...rule.exec(css)[0].matchAll(/--(\w+): light-dark\((#\w{6}), (#\w{6})\);/g)].map(([, name, ...both]) => [name, both]));
  const colors = colorsOf(/^:root \{[^}]*\}/m), screen = colorsOf(/^\.screen[^{]*\{[^}]*\}/m);
  for (const [front, back] of [['ink', 'paper'], ['soft', 'paper'], ['ink', 'field'], ['soft', 'field'], ['paper', 'ink'], ['paper', 'soft'], ['mark', 'field']]) {
    for (const i of [0, 1]) {
      const ratio = contrast(colors[front][i], colors[back][i]);
      assert.ok(ratio >= 4.5, `${front} on ${back} in ${['light', 'dark'][i]}: ${ratio.toFixed(2)}`);
    }
  }
  // Words on a capture of the screen. A color that draws only marks or bars may be fainter.
  const rules = home.match(/\.t\d+\{[^}]+\}/g) ?? [];
  const worded = new Set([...home.matchAll(/<span class="(t\d+)">([^<]*)/g)].filter(([, , said]) => /[\p{L}\p{N}]/u.test(said)).map(([, name]) => name));
  for (const [, name, rule] of ['.t{}', ...rules].map((one) => /\.(t\d*)\{(.*)\}/.exec(one))) {
    if (name !== 't' && !worded.has(name)) continue;
    const own = Object.fromEntries([...rule.matchAll(/(color|background):light-dark\((#\w{6}),(#\w{6})\)/g)].map(([, what, ...both]) => [what, both]));
    for (const i of [0, 1]) {
      const [front, back] = [(own.color ?? screen.ink)[i], (own.background ?? screen.field)[i]];
      assert.ok(contrast(front, back) >= 4.5, `${front} on ${back} on the screen: ${contrast(front, back).toFixed(2)}`);
    }
  }
});

test('every page is complete without JavaScript', () => {
  for (const [path, made] of html) {
    for (const [, , inside] of body(made).matchAll(/<(\w+)\b[^>]*\shidden(?=[\s>])[^>]*>([\s\S]*?)<\/\1>/g)) assert.equal(text(inside).trim(), '', `${path} hides text until a script runs`);
  }
  assert.match(css, /@media \(scripting: none\) \{ \[data-copy\] \{ display: none; \} \}/);
  const [, command] = /<div id="install"><pre><code[^>]*>(.*?)<\/code>/.exec(home);
  const install = '(setup=$(curl -fsSL https://vapor.town/install.sh) && sh -c "${setup:?}" sh)';
  assert.equal(text(command), install);
  assert.equal(text(/<code class="language-sh">([^<]+)<\/code>/.exec(html.get('/docs'))[1]).trim(), install);
});

test('the first install covers upgrades, a shadowed command, and a client without a subscription', () => {
  assert.ok(home.indexOf('href="/docs/mac-app"') >= 0 && home.indexOf('href="/docs/mac-app"') < home.indexOf('id="install"'));
  assert.match(home, /href="\/docs#opencode"/);
  assert.match(text(body(home)), /installer’s last command/);
  const first = text(body(html.get('/docs'))).split('Press Enter to add')[0];
  assert.match(first, /vapor opencode/);
  assert.match(first, /after that path/);
});

test('Browser visitors install Browser and try a public page before sharing a sign-in', () => {
  const page = html.get('/browser');
  const header = page.match(/<nav aria-label="Site">([\s\S]*?)<\/nav>/)[1];
  assert.match(header, /href="#install">Install</);
  assert.match(header, /href="https:\/\/github.com\/vaportown\/vapor-browser">GitHub</);
  const steps = text(body(page));
  assert.ok(steps.includes('vapor-browser setup-agents --dry-run'));
  assert.ok(steps.includes('Example Domain'));
  assert.ok(!steps.includes('Deployments'));
});

test('every character on a page is in its font', async () => {
  const lists = {};
  for (const [, name, list] of (await readFile(join(source, 'fonts.sh'), 'utf8')).matchAll(/^(TEXT|MONO)=['"](.*)['"]$/gm)) {
    lists[name] = list.replace('$TEXT', 'U+0020-007E').split(',').map((range) => range.slice(2).split('-').map((n) => parseInt(n, 16)));
  }
  lists.MONO.push(...lists.TEXT);
  const missing = (words, list) => [...new Set(words)].filter((c) => c !== '\n' && !list.some(([from, to = from]) => c.codePointAt() >= from && c.codePointAt() <= to));
  for (const [path, made] of html) {
    const mono = [];
    const sans = body(made).replace(/<(pre|code|h[1-3])\b[\s\S]*?<\/\1>/g, (part) => { mono.push(part); return ' '; });
    assert.deepEqual([missing(text(mono.join('')).replaceAll('♨︎', '♨'), lists.MONO), missing(text(sans), lists.TEXT)], [[], []], `${path}: add these to fonts.sh, or use others (monospace, then text)`);
  }
});

test('the home page and story script fit their compressed budgets', async () => {
  assert.ok(gzipSync(home).length <= 60_000);
  assert.ok(gzipSync(await file('story.js')).length <= 6_000);
});

const attr = (node, name) => node.attrs.find(a => a.name === name)?.value;
const steps = elements(parse(home), 'section').filter(step => attr(step, 'class') === 'step');

test('the tour links to each capture and from there to the matching manual section', () => {
  const tour = elements(parse(home), 'nav').find(node => attr(node, 'class') === 'tour');
  assert.ok(tour);
  assert.deepEqual(elements(tour, 'a').map(link => attr(link, 'href')), steps.map(step => '#' + attr(step, 'id')));
  for (const step of steps) {
    assert.ok(elements(step, 'a').some(link => attr(link, 'href')?.startsWith('/docs#')), attr(step, 'id'));
  }
});

test('Docs and Browser name both ways to finish a Browser request', () => {
  for (const path of ['/docs', '/browser']) {
    const main = elements(parse(html.get(path)), 'main')[0];
    const actions = elements(main, 'strong').map(node => contents(node).trim());
    for (const name of ['Open browser', 'Return to agent', 'Send selection']) assert.ok(actions.includes(name), path + ' ' + name);
  }
});

test('manuals link to every main section with scripts off and in Markdown', async () => {
  for (const path of ['/docs', '/browser', '/docs/mac-app', '/docs/session-layout']) {
    const main = elements(parse(html.get(path)), 'main')[0];
    const contents = elements(main, 'nav').find(node => attr(node, 'class') === 'contents');
    assert.ok(contents, path);
    const targets = elements(main, 'h2').map(title => '#' + attr(title, 'id'));
    assert.deepEqual(elements(contents, 'a').map(a => attr(a, 'href')), targets, path);
    const markdown = await file(`${path.slice(1)}.md`);
    for (const hash of targets) assert.ok(markdown.includes(`](${SITE}${path}${hash})`), path + hash);
  }
});

test('each story step opens with a caption and a named figure before scripts run', () => {
  assert.deepEqual(steps.map(step => attr(step, 'id')), Object.keys(views));
  for (const step of steps) {
    const name = attr(step, 'id');
    const [caption, figure] = step.childNodes.filter(node => node.tagName);
    assert.ok(contents(elements(caption, 'h2')[0]).trim(), name);
    assert.ok(contents(elements(caption, 'p')[0]).trim(), name);
    assert.equal(figure.tagName, 'figure', name);
    assert.ok(attr(figure, 'aria-label')?.trim(), name);
    assert.equal(attr(elements(figure, 'div')[0], 'aria-hidden'), 'true', name);
  }
});

test('tour shortcuts reach the advertised controls at both widths', async () => {
  for (const width of widths) {
    const text = async name => (await readFile(capture(name, width, 'light'), 'utf8')).replace(/\x1b\[[\d;]*m/g, '');
    for (const [name, key, target] of [
      ['models', 'tab', 'MODELS'], ['sessions', 'ctrl+f', 'Find in titles and chapters'],
      ['chapters', 'right', 'Fix the race'],
    ]) {
      assert.ok(views[name].some(arg => arg.split(' ').includes(key)), name);
      assert.ok((await text(name)).includes(target), `${key} at ${width} columns`);
    }
    assert.match(await text('request'), /Allow once\s+Reject\s+Later\s+Open/);
  }
});

test('both sizes of every story screen match their own light and dark captures, row by row', async () => {
  const rows = (part, width) => {
    const lines = part.replace(/\x1b\[[\d;]*m/g, '').replace(/\n$/, '').split('\n');
    for (const line of lines) assert.ok(cells(line).length <= width, `Wider than ${width} cells: ${line}`);
    return lines.map(line => line.trimEnd());
  };
  for (const step of steps) {
    const name = attr(step, 'id');
    const screens = elements(step, 'pre');
    assert.deepEqual(screens.map(screen => attr(screen, 'class')), ['screen small', 'screen'], name);
    for (const [i, width] of widths.entries()) {
      const shown = rows(contents(screens[i]), width);
      assert.equal(elements(screens[i], 'span').length, height, name);
      assert.equal(shown.length, height, name);
      for (const theme of themes) {
        const path = capture(name, width, theme);
        const original = rows(await readFile(path, 'utf8'), width);
        assert.deepEqual(shown, original, path.pathname);
      }
    }
  }
});

test('the picture for shared links is there, in the size that every page names', async () => {
  const [, path] = new RegExp(`<meta property="og:image" content="${SITE}([^"]+)">`).exec(home);
  const picture = await readFile(join(out, path));
  assert.ok(picture.length < 300_000);
  const frame = picture.indexOf(Buffer.from([0xff, 0xc0])); // where a JPEG says its height and width
  assert.deepEqual([picture.readUInt16BE(frame + 7), picture.readUInt16BE(frame + 5)], [1200, 630]);
  for (const [address, made] of html) for (const [name, says] of [['site_name', 'Vapor'], ['image:width', '1200'], ['image:height', '630']]) {
    assert.ok(made.includes(`<meta property="og:${name}" content="${says}">`), `${address}: ${name}`);
  }
});

test('the home page tells search engines the name of the site', () => {
  const { '@graph': facts } = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(home)[1]);
  assert.deepEqual(facts.map((one) => [one['@type'], one.name, one.url]), [['Organization', 'Vapor', SITE], ['WebSite', 'Vapor', SITE]]);
});

test('a code sample keeps its blank lines', () => {
  const page = layout({ path: '/x', title: 'X', description: '', body: '<pre>one\n\n\ntwo</pre>' });
  assert.ok(page.includes('one\n\n\ntwo'));
});

test('llms-full.txt has the text of every listed page and nothing from the others', async () => {
  const all = await file('llms-full.txt');
  for (const page of pages) assert.equal(all.includes(`Source: ${SITE}${page.path}\n`), page.listed !== false, page.path);
  assert.equal(all.replace(/```[\s\S]*?```|`[^`]*`/g, '').match(/<\/?[a-z][^>]*>/), null, 'has HTML in it');
});

test('a page written in HTML turns into text', () => {
  const page = '<h1>A &amp; B</h1><p>One <a href="/x">two</a>.</p><pre>\n  a\n\nb<button>Copy</button></pre><pre class="small">a</pre><p hidden>no</p><ul><li>c</li></ul>';
  assert.equal(words({ title: 'T', body: page }), '# A & B\n\nOne two.\n\n```\n  a\n\nb\n```\n\n- c');
});

// [screen.widths] [screen.guard] [screen.person-only] [screen.tap] Keep the sample, the manual, and the agent reference together.
test('links the source build preview to its Markdown, sample, and commands', async () => {
  const path = '/docs/session-layout';
  const guide = html.get(path);
  const source = await file('docs/session-layout.md');
  const article = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(guide)[1])['@graph'][0];
  assert.equal(article['@type'], 'TechArticle');
  assert.equal(article.mainEntityOfPage, SITE + path);
  assert.equal(article.headline, contents(elements(parse(guide), 'h1')[0]));
  assert.equal(article.encoding.contentUrl, SITE + path + '.md');
  assert.equal(article.description, pages.find(page => page.path === path).description);
  assert.ok((await file('llms.txt')).includes(article.encoding.contentUrl));
  assert.ok((await file('sitemap.xml')).includes('<loc>' + article.url + '</loc>'));
  assert.ok(home.includes('href="' + path + '"'));
  assert.ok((await file('docs.md')).includes(article.encoding.contentUrl));
  const commands = ['vapor layout --help', 'vapor layout preview checks --json', 'vapor layout preview checks --keep-model --json', 'vapor layout preview pull --json', 'vapor layout show --json'];
  const sample = elements(parse(home), 'section').find(section => attr(section, 'id') === 'session-rows');
  for (const page of [source, text(guide), await file('llms-full.txt')]) {
    for (const command of commands) assert.ok(page.includes(command), command);
    for (const label of ['2/7', '#418', 'Opus']) assert.ok(page.includes(label) && contents(sample).includes(label), label);
    assert.match(page, /behavior_unchanged/);
    assert.match(page, /tap_session/);
    assert.match(page, /80 × 30[\s|]*2\/7 fits in a gap\. Opus high stays visible\./);
    assert.match(page, /144 × 40[\s|]*2\/7 fits in a gap\. The row shows no model name before or after\./);
    assert.ok(page.includes('--size 60x30 --size 80x30 --size 92x30 --size 144x40'));
    assert.doesNotMatch(page, /\bvapor layout apply\b/);
  }
  for (const version of [source, contents(sample)]) assert.match(version, /source build/i);
});
