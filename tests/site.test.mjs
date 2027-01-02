// Checks the built site. Run: node --test tests/site.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readlink, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';
import { parse } from 'parse5';
import sharp from 'sharp';
import { SaxesParser } from 'saxes';
import { parseHostedBoards, previewField } from '../packages/contracts/src/hosted-field.ts';
import { sampleBoard } from '../apps/site/figures/field-board.mjs';
import { macAppcast, macDownload } from '../apps/site/mac-release.mjs';
import { entries } from '../apps/site/changelog/entries.mjs';
import { posts } from '../apps/site/blog/posts.mjs';
import { elements, text as contents } from './support/html.ts';
import { cells, file as capture, height, layer, overlay, pictured, themes, views, widths } from '../apps/site/terminal/capture.mjs';
import { pins } from '../scripts/content-pins.mjs';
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
  for (const path of ['/', '/docs', '/pricing', '/browser', '/privacy', '/field', '/trail', '/docs/git-worktrees-for-coding-agents']) assert.ok(html.has(path), `${path} is missing`);
});

test('each product links its source license in the page and the guide', () => {
  for (const [repo, license, routes] of [
    ['vapor', 'MIT', ['/', '/docs', '/field', '/docs/field']],
    ['vapor-browser', 'FSL-1.1-MIT', ['/browser', '/docs/vapor-browser']],
    ['vapor-grid', 'MIT', ['/grid', '/docs/grid']],
    ['vapor-trail', 'MIT', ['/trail', '/docs/trail']],
  ]) {
    for (const route of routes) {
      const footer = elements(parse(html.get(route)), 'footer').at(-1);
      const link = elements(footer, 'a').find(a => attr(a, 'href') === 'https://github.com/vaportown/' + repo + '/blob/main/LICENSE');
      assert.ok(link, route);
      assert.ok(contents(link).startsWith(license), route);
    }
  }
});

test('pricing identifies the source grants and keeps release terms separate', () => {
  const main = elements(parse(html.get('/pricing')), 'main')[0];
  const links = elements(main, 'a').map(a => attr(a, 'href'));
  for (const repo of ['vapor', 'vapor-mac', 'vaportown']) {
    assert.ok(links.includes('https://github.com/vaportown/' + repo + '/blob/main/LICENSE'), repo);
  }
  const copy = contents(main);
  assert.match(copy, /MIT license/);
  assert.match(copy, /copyright and permission notices/i);
  assert.match(copy, /older release[^.]*license/i);
  assert.match(copy, /bundled component/i);
  assert.doesNotMatch(copy, /FSL|two years|license to embed|separate license/i);
});

test('release notes agree across the changelog, single pages, metadata, Markdown, and RSS', async () => {
  const index = html.get('/changelog');
  const list = await file('changelog.md');
  const rss = await file('changelog/rss.xml');
  const map = await file('sitemap.xml');
  const graph = page => JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(page)[1])['@graph'];
  const records = entries.toSorted((a, b) => b.released.localeCompare(a.released));
  const urls = records.map(n => SITE + '/changelog/' + n.slug);
  assert.ok(urls.length && new Set(urls).size === urls.length);
  assert.equal(new Set(records.map(n => n.product + '/' + n.version)).size, urls.length);
  assert.ok(home.includes('href="/changelog"'));
  new SaxesParser({ xmlns: true }).write(rss).close();
  assert.deepEqual(Array.from(rss.matchAll(/<guid>([^<]+)<\/guid>/g), m => m[1]), urls);
  const collection = graph(index).find(node => node['@type'] === 'CollectionPage');
  assert.deepEqual(collection.mainEntity.itemListElement.map(item => item.url), urls);
  const rows = elements(parse(index), 'details').filter(node => attr(node, 'data-product'));
  assert.equal(rows.length, records.length);
  for (const [i, note] of records.entries()) {
    const { slug, released, published, updated = published, title, summary, product, version, guide, limit, image } = note;
    const path = '/changelog/' + slug;
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(version, /^\d+\.\d+\.\d+(?:\+\d+)?$/);
    for (const day of [released, published, updated]) assert.equal(new Date(day).toISOString().slice(0, 10), day);
    assert.ok(released <= published && published <= updated, slug);
    assert.ok(note.detail.split(/\s+/).length <= 65, slug);
    assert.ok(!(limit && image), slug);
    const row = rows[i];
    const top = elements(row, 'summary')[0];
    assert.equal(attr(row, 'open'), undefined);
    assert.equal(attr(row, 'data-product'), product);
    assert.equal(elements(top, 'img').length, 0);
    assert.ok(contents(top).includes(title) && contents(top).includes(summary));
    const page = html.get(path);
    const md = await file(path.slice(1) + '.md');
    const article = graph(page).find(node => node['@type'] === 'Article');
    assert.equal(article.mainEntityOfPage, urls[i]);
    assert.equal(article.headline, title);
    assert.equal(article.description, summary);
    assert.equal(article.about.softwareVersion, version);
    assert.equal(article.about.datePublished, released);
    assert.equal(article.datePublished, published);
    assert.equal(article.dateModified, updated);
    assert.equal(article.image, SITE + '/og/changelog-' + slug + '.jpg');
    const release = article.about.releaseNotes;
    const tag = 'v' + encodeURIComponent(version);
    if (note.desktopBuild !== undefined) {
      assert.equal(product, 'mac');
      assert.ok(Number.isSafeInteger(note.desktopBuild) && note.desktopBuild > 0);
      assert.equal(release, `https://github.com/vaportown/vapor/releases/tag/desktop-${tag}-${note.desktopBuild}`);
    } else {
      const repo = ['cli', 'field'].includes(product) ? 'vapor' : 'vapor-' + product;
      assert.equal(release, `https://github.com/vaportown/${repo}/releases/tag/${tag}`);
    }
    const footer = elements(parse(page), 'footer').at(-1);
    const license = elements(footer, 'a').find(link => attr(link, 'href')?.endsWith('/LICENSE'));
    assert.ok(license, path);
    assert.equal(attr(license, 'href'), release.replace('/releases/tag/', '/blob/') + '/LICENSE', path);
    assert.equal(contents(license), 'Source license for this release', path);
    const links = elements(row, 'a').map(link => attr(link, 'href'));
    for (const link of [guide, release, path]) assert.ok(links.includes(link), link);
    assert.ok(list.includes('](' + urls[i] + ')') && list.includes(summary));
    assert.ok(md.includes(note.detail) && md.includes(release) && md.includes(SITE + guide));
    assert.ok(page.includes(release) && page.includes('datetime="' + released + '"'));
    assert.ok(map.includes('<loc>' + urls[i] + '</loc><lastmod>' + updated + '</lastmod>'));
    if (image) {
      const photos = elements(row, 'img');
      assert.equal(photos.length, image.pageOnly ? 0 : 1, slug);
      const articlePhotos = elements(elements(parse(page), 'article')[0], 'img');
      assert.equal(articlePhotos.length, 1, slug);
      for (const photo of [...photos, ...articlePhotos]) {
        assert.equal(attr(photo, 'src'), image.src);
        assert.equal(attr(photo, 'alt'), image.alt);
        assert.equal(attr(photo, 'loading'), 'lazy');
      }
      assert.ok(image.alt && image.alt.length <= 125 && md.includes(image.alt));
      const info = await sharp(join(out, image.src)).metadata();
      assert.deepEqual([info.width, info.height], [image.width, image.height]);
    }
    if (limit) for (const part of [limit.value, limit.unit, limit.scope]) {
      assert.ok([contents(row), md, page].every(edition => edition.includes(String(part))));
    }
  }
});

test('the blog publishes one canonical edition of each essay across both feeds, HTML, and Markdown', async () => {
  const index = html.get('/blog');
  const rss = await file('blog/rss.xml');
  const atom = await file('blog/atom.xml');
  const sitemap = await file('sitemap.xml');
  const directory = await file('llms.txt');
  const listing = await file('blog.md');
  for (const content of [home, index, listing, rss, atom, sitemap, directory]) {
    assert.doesNotMatch(content, /\/news\b|Vapor News/);
  }
  assert.match(home, /href="\/blog">Blog<\/a>/);
  assert.equal(await file('blog/feed.xml'), rss);
  for (const feed of [rss, atom]) new SaxesParser({ xmlns: true }).write(feed).close();
  const paths = posts.map(({ slug }) => '/blog/' + slug);
  assert.ok(paths.length);
  assert.equal(new Set(paths).size, paths.length);
  const ordered = posts.toSorted((a, b) => b.published.localeCompare(a.published)).map(({ slug }) => SITE + '/blog/' + slug);
  assert.deepEqual(Array.from(rss.matchAll(/<guid>([^<]+)<\/guid>/g), m => m[1]), ordered);
  assert.deepEqual(Array.from(atom.matchAll(/<id>([^<]+)<\/id>/g), m => m[1]), [SITE + '/blog', ...ordered]);
  for (const { slug, published, updated, reviewer } of posts) {
    const path = '/blog/' + slug;
    const url = SITE + path;
    assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    for (const date of [published, updated]) assert.equal(new Date(date).toISOString().slice(0, 10), date);
    assert.ok(published <= updated);
    assert.ok(index.includes('href="' + path + '"'));
    assert.ok(listing.includes('](' + url + ')'));
    assert.ok(sitemap.includes('<loc>' + url + '</loc><lastmod>' + updated + '</lastmod>'));
    assert.ok(directory.includes(url + '.md'));
    const page = html.get(path);
    const markdown = await file(path.slice(1) + '.md');
    const graph = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(page)[1])['@graph'];
    const article = graph.find(node => node['@type'] === 'BlogPosting');
    assert.equal(article.mainEntityOfPage, url);
    assert.equal(article.image, SITE + '/og/blog-' + slug + '.jpg');
    assert.equal(article.datePublished, published);
    assert.equal(article.dateModified, updated);
    assert.equal(article.headline, contents(elements(parse(page), 'h1')[0]));
    assert.ok(markdown.startsWith('# ' + article.headline + '\n'));
    assert.ok(reviewer && markdown.includes(reviewer) && page.includes(reviewer));
    assert.ok(page.includes('aria-current="page">Blog</a>'));
    assert.ok(page.includes('href="' + path + '.md"'));
  }
});

test('the guides lead to the corresponding experiments in HTML and downloadable Markdown', async () => {
  for (const [guide, slug] of [
    ['docs/field', 'claude-code-memory-project-decisions'],
    ['docs/trail', 'claude-code-usage-before-reset'],
    ['docs/git-worktrees-for-coding-agents', 'git-worktree-prune-agent-cleanup'],
    ['docs/vapor-browser', 'browser-profiles-for-coding-agents'],
    ['docs', 'github-merge-queue-after-a-push'],
    ['docs', 'github-actions-rerun-attempts'],
    ['docs', 'git-worktree-prune-agent-cleanup'],
  ]) {
    const path = '/blog/' + slug;
    assert.ok(html.has(path), path);
    assert.ok(html.get('/' + guide).includes('href="' + path + '"'), guide + ' links to ' + path);
    assert.ok((await file(guide + '.md')).includes(SITE + path), guide + '.md links to ' + path);
  }
});

test('the blog illustration quotes a complete example from the featured essay', () => {
  const index = parse(html.get('/blog'));
  const feature = elements(index, 'a').find(node => attr(node, 'class') === 'feature');
  const [sample] = elements(feature, 'samp');
  assert.ok(sample);
  const essay = parse(html.get(attr(feature, 'href')));
  const examples = elements(essay, 'pre').map(block => contents(elements(block, 'code')[0]));
  assert.ok(examples.includes(contents(sample)));
});

test('the guide index reads the anchor once at the bottom and follows hash changes there', async () => {
  const links = ['one', 'two', 'three'].map(id => ({
    hash: '#' + id,
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
  }));
  const headings = links.map(({ hash }, i) => ({
    id: hash.slice(1), textContent: hash,
    getBoundingClientRect: () => ({ top: [100, 600, 800][i] - env.scrollY }),
  }));
  let reads = 0, hash = '#two';
  const index = { querySelectorAll: () => links, addEventListener() {}, replaceChildren() {}, clientHeight: 100, scrollHeight: 80 };
  const input = { value: '', addEventListener() {}, parentElement: {} };
  const events = {};
  let frame;
  const env = {
    location: { get hash() { reads++; return hash; } },
    innerHeight: 500, scrollY: 0,
    window: { addEventListener(name, fn) { events[name] = fn; } },
    requestAnimationFrame(fn) { frame = fn; },
    document: {
      documentElement: { scrollHeight: 1000 },
      querySelector: selector => ({ '#sections': index, '.find-section input': input, '.contents .matches': {} })[selector],
      querySelectorAll: () => headings,
      getElementById: id => headings.find(h => h.id === id),
      fonts: { ready: { then(fn) { fn(); } } },
    },
  };
  runInNewContext(await file('contents.js'), env);
  const check = (id, expected) => {
    frame();
    assert.deepEqual(links.filter(link => link['aria-current'] === 'location').map(link => link.hash), [id]);
    assert.equal(reads, expected);
  };
  check('#one', 0);
  env.scrollY = 500;
  events.scroll();
  check('#two', 1);
  hash = '#one'; // The chosen heading is above the viewport.
  events.hashchange();
  check('#three', 2);
  hash = '#missing';
  events.hashchange();
  check('#three', 3);
});

test('each related guide follows its example and setup comes first', () => {
  const intro = home.slice(home.indexOf('<main '), home.indexOf('id="install"'));
  for (const [view, to] of [['chapters', '/field'], ['usage', '/trail'], ['mission', '/docs#missions']]) {
    assert.ok(!intro.includes(`href="${to}"`));
    const step = steps.find(step => attr(step, 'id') === view);
    assert.ok(elements(step, 'a').some(a => attr(a, 'href') === to), to);
  }
  const guide = html.get('/docs');
  for (const id of ['field', 'missions', 'usage', 'trail']) {
    assert.ok(guide.includes(`href="#${id}"`), id);
    assert.equal(guide.split(`id="${id}"`).length, 2, id);
  }
});

test('Field links the standalone archives and checksums for one release in HTML and Markdown', async () => {
  const page = html.get('/field');
  const md = await file('field.md');
  const release = '0.8.14';
  const base = `https://github.com/vaportown/vapor/releases/download/v${release}/`;
  const targets = ['aarch64-apple-darwin', 'x86_64-unknown-linux-musl', 'aarch64-unknown-linux-musl', 'x86_64-unknown-linux-gnu'];
  const assets = targets.map(target => `vapor-field-v${release}-${target}.tar.gz`);
  for (const asset of [...assets, 'SHA256SUMS']) {
    assert.ok(page.includes(`href="${base}${asset}"`), asset);
    assert.ok(md.includes(`](${base}${asset})`), asset);
  }
  for (const text of [contents(elements(parse(page), 'main')[0]), md]) {
    assert.ok(text.includes('brew install vaportown/tap/vapor-field'));
    assert.ok(text.includes('vapor-field ask "When should I retry an upload?" --file src/upload.rs'));
    assert.ok(text.includes('vapor-field --version'));
    assert.ok(text.includes('vapor field find --file src/upload.rs'));
  }
});

test('the local Field example matches its download and pricing offers no purchases', async () => {
  const board = sampleBoard();
  assert.deepEqual(parseHostedBoards([board]), [board]);
  const sample = JSON.parse(await file('field-sample.json'));
  assert.deepEqual(previewField(sample), { entries: board.entries, more: false, skipped: 0 });
  assert.doesNotMatch(html.get('/pricing'), /Hosted Field|Vapor Pro|[?]plan=|billing\/plans|checkout/i);
  for (const path of ['/field']) {
    const figures = elements(parse(html.get(path)), 'figure');
    const example = figures.find(figure => attr(figure, 'id') === 'field-sample');
    assert.equal(elements(example, 'li').length, board.entries.length);
    for (const entry of board.entries) {
      assert.ok(contents(example).includes(entry.text));
      assert.ok(elements(example, 'a').some(link => attr(link, 'href') === entry.source));
    }
    assert.equal(elements(example, 'script').map(node => attr(node, 'src')).join(), '/field-browser.js');
  }
});

test('the Field guide connects the example, its counterexample, and alternatives in both formats', async () => {
  for (const path of ['field', 'docs/field']) {
    for (const rendered of [html.get('/' + path), await file(path + '.md')]) {
      for (const link of ['stop_tests.rs#L582-L622', 'https://adr.github.io/', 'https://github.com/tobi/qmd', 'https://supermemory.ai/coding-agents/']) {
        assert.ok(rendered.includes(link), path + ' ' + link);
      }
      assert.ok(rendered.includes('mission.stop'));
    }
  }
  assert.match(await file('docs/field.md'), /stop_tests.rs#L245-L264/);
});

test('the Field example distinguishes a correction from a note, including in Markdown', async () => {
  const page = html.get('/field');
  assert.match(page, /href="#vapor">Use Field</);
  const parsed = parse(page);
  assert.equal(elements(parsed, 'fieldset').length, 0);
  const figure = elements(parsed, 'figure').find(node => attr(node, 'class') === 'example');
  const md = await file('field.md');
  const records = elements(figure, 'ul')[0];
  const ids = elements(records, 'li').map(row => Number(contents(elements(row, 'span')[0]).slice(1)));
  assert.deepEqual(ids, [2, 4, 3]);
  assert.equal(contents(elements(figure, 'code').at(-1)), 'vapor-field find --file src/upload.rs');
  for (const rendered of [text(page), md]) {
    assert.match(rendered, /replaces #1/);
    assert.match(rendered, /--until 2026-12-26T10:32:00Z/);
    assert.match(rendered, /--history/);
    assert.match(rendered, /#4, #3, #2, and #1/);
    assert.match(rendered, /#2 and #1/);
  }
  assert.ok(md.includes(SITE + '/field#install'));
  assert.ok(md.includes(SITE + '/docs#mission-checks'));
  assert.ok(md.includes('vapor-field checks mission.worker.wait'));
  assert.match(page, /id="replay"/);
  assert.match(page, /field-lab#compare-two-upload-attempts/);
  assert.match(page, /href="\/docs#mission-checks"/);
  assert.ok(md.includes(SITE + '/docs/git-worktrees-for-coding-agents'));
});

// spec[ref spec.describe.only-shipped] spec[ref session.model.family]
test('Grok setup distinguishes the download and source build in both formats', async () => {
  assert.match(html.get('/'), /href="\/docs#grok"/);
  assert.ok((await file('index.md')).includes(SITE + '/docs#grok'));
  const docs = html.get('/docs');
  assert.ok(docs.includes('id="grok"'));
  assert.ok(docs.includes('https://github.com/vaportown/vapor/releases/tag/' + pins['vapor-grok'].tag));
  for (const rendered of [text(docs), await file('docs.md')]) {
    assert.match(rendered, /Grok Build/);
    assert.match(rendered, /Grok 5 Beta.*requires beta access/);
    assert.match(rendered, /Grok 4\.7.*source/i);
    assert.match(rendered, /vapor harness login grok/);
    assert.match(rendered, /Sign in with Grok\b.*Sign in with Grok Build/);
    assert.match(rendered, /The linked download requires pay-as-you-go off/);
    assert.match(rendered, /source build also accepts.*\$1 or less/i);
    assert.match(rendered, /vapor harness refresh grok/);
    assert.match(rendered, /total monthly limit/);
    assert.match(rendered, /vapor grok/);
    assert.match(rendered, /Read again/);
  }
});

// spec[ref spec.describe.only-shipped]
test('Grok history names the standalone Trail version and the sessions folder in both formats', async () => {
  assert.match(html.get('/trail'), /href="\/docs\/trail#grok"/);
  assert.ok((await file('trail.md')).includes(SITE + '/docs/trail#grok'));
  const guide = html.get('/docs/trail');
  assert.ok(guide.includes('id="grok"'));
  const { tag } = pins['trail-grok'];
  assert.ok(guide.includes('https://github.com/vaportown/vapor-trail/releases/tag/' + tag));
  for (const rendered of [text(guide), await file('docs/trail.md')]) {
    assert.match(rendered, /Grok Build/);
    assert.ok(rendered.includes('Trail ' + tag.slice(1)));
    assert.match(rendered, /trail sync --grok "\$HOME\/\.grok\/agent-host\/sessions"/);
    assert.match(rendered, /trail sync\s+trail list --limit 5/);
    assert.match(rendered, /vapor harness ls/);
    assert.match(rendered, /GROK_HOME/);
    assert.match(rendered, /vapor trail --version/);
    assert.ok(rendered.includes(tag.slice(1) + ' or later'));
    assert.match(rendered, /vapor trail sync\s+vapor trail list --limit 5/);
    assert.match(rendered, /vapor trail badge --markdown/);
    assert.match(rendered, /vapor trail fuel --exchange EXCHANGE_ID/);
    const standalone = rendered.replaceAll('vapor trail ', '');
    assert.match(standalone, /trail fuel --exchange EXCHANGE_ID/);
    assert.match(standalone, /trail badge --markdown/);
  }
});

// spec[trail.fuel.recorded] spec[fuel.price.catalog]
test('an exchange with an unpriced call shows the same subtotal and different coverage', async () => {
  const page = html.get('/trail');
  const parsed = parse(page);
  assert.equal(elements(parsed, 'fieldset').length, 0);
  const figure = elements(parsed, 'figure').find(node => attr(node, 'class') === 'example');
  const md = await file('trail.md');
  for (const rendered of [contents(figure), md]) {
    assert.match(rendered, /0\.45 fuel\D+1 of 2 calls priced/);
    assert.match(rendered, /Second model\W*Unpriced/);
  }
  for (const rendered of [text(page), md]) {
    assert.match(rendered, /1 of 1 call priced/);
    assert.match(rendered, /1 of 2 calls priced/);
  }
});

test('a Markdown link to another page uses its full address without changing commands', () => {
  const command = '```sh\necho "[work](/file)"\n```\n\n`[use](#rule)`';
  const markdown = '[See more](/field) [Here](#rule)\n\n' + command;
  assert.equal(words({ path: '/trail', markdown }), '[See more](' + SITE + '/field) [Here](' + SITE + '/trail#rule)\n\n' + command);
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

function pageResources(made) {
  const loads = [...made.matchAll(/<(?:script|img|iframe|video|audio|source)\b[^>]*\bsrc="([^"]+)"|url\(([^)]+)\)/g)].map((m) => m[1] ?? m[2]);
  const markdown = [];
  for (const link of elements(parse(made), 'link')) {
    const rel = attr(link, 'rel');
    if (rel === 'canonical') continue;
    const alternate = rel === 'alternate' && attr(link, 'type') === 'text/markdown';
    (alternate ? markdown : loads).push(attr(link, 'href'));
  }
  return { loads, markdown };
}

test('a Markdown alternate counts as a page and a preload of the same URL counts on the first visit', () => {
  const alternate = '<link rel="alternate" type="text/markdown" href="/docs.md">';
  const preload = '<link href="/docs.md" rel="preload" as="fetch">';
  assert.deepEqual(pageResources(alternate), { loads: [], markdown: ['/docs.md'] });
  assert.deepEqual(pageResources(alternate + preload), { loads: ['/docs.md'], markdown: ['/docs.md'] });
});

test('a first visit loads less than 200 kB, all of it from this site', async () => {
  const size = async (path) => (await stat(join(out, path))).size;
  const checkSize = (path, bytes) => assert.ok(bytes < 200_000, `${path} weighs ${bytes} bytes`);
  const fonts = [...css.matchAll(/url\(([^)]+)\)/g)].map(([, url]) => url);
  assert.equal(fonts.length, 4);
  for (const [path, made] of html) {
    const { loads, markdown } = pageResources(made);
    const all = [...new Set([...loads, ...fonts])];
    assert.deepEqual([...all, ...markdown].filter((to) => !/^\/(?!\/)/.test(to)), [], `${path} loads something from another host`);
    // The Worker serves either edition. Check each against the same limit.
    for (const url of markdown) checkSize(url, await size(url));
    // CSS loads one width and theme for the tour and both widths of the
    // request on the paired devices. A deep link can also load the default
    // frame first. Charge the largest such visit, including every other URL.
    const files = new Map(await Promise.all(all.map(async url => [url, await size(url)])));
    const first = new Set();
    if (path === '/') {
      for (const theme of themes) for (const width of widths) for (const view of pictured) {
        const pictures = new Set([
          ...widths.map(n => overlay('request', n, theme)),
          overlay('prompt', width, theme), overlay(view, width, theme),
        ]);
        first.add([...pictures].reduce((sum, url) => sum + files.get(url), 0));
      }
      for (const theme of themes) for (const width of widths) for (const view of pictured) {
        files.delete(overlay(view, width, theme));
      }
    }
    const total = Buffer.byteLength(made) + Math.max(0, ...first) + [...files.values()].reduce((a, b) => a + b, 0);
    checkSize(path, total);
  }
});

test('text has a contrast of 4.5 to 1 or more, in light and dark', () => {
  const light = (hex) => [0.2126, 0.7152, 0.0722].reduce((sum, share, i) => {
    const c = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return sum + share * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
  const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
  const colorsOf = (rule) => Object.fromEntries([...rule.exec(css)[0].matchAll(/--(\w+):\s*light-dark\((#\w{6}),\s*(#\w{6})\)/g)].map(([, name, ...both]) => [name, both]));
  const colors = colorsOf(/:root\s*\{[^}]*\}/), screen = colorsOf(/\.screen[^{]*\{[^}]*\}/);
  for (const [front, back] of [['ink', 'paper'], ['soft', 'paper'], ['ink', 'field'], ['soft', 'field'], ['paper', 'ink'], ['paper', 'soft'], ['mark', 'field']]) {
    for (const i of [0, 1]) {
      const ratio = contrast(colors[front][i], colors[back][i]);
      assert.ok(ratio >= 4.5, `${front} on ${back} in ${['light', 'dark'][i]}: ${ratio.toFixed(2)}`);
    }
  }
  // Words on a capture of the screen. A color that draws only marks or bars may be fainter.
  // Include the most common run, which has no class in the built HTML.
  const marked = home.replace('.screen i:not([class]){', '.t999{').replaceAll('<i>', '<i class=t999>');
  const rules = marked.match(/\.t\d+\{[^}]+\}/g) ?? [];
  const worded = new Set([...marked.matchAll(/<i class=(t\d+)>([^<]*)/g)].filter(([, , said]) => /[\p{L}\p{N}]/u.test(said)).map(([, name]) => name));
  assert.ok(worded.size > 0);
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
  assert.match(css, /@media\s*\(scripting:\s*none\)\s*\{\s*\[data-copy\]\s*\{\s*display:\s*none;?\s*\}\s*\}/);
});

// spec[ref spec.describe.only-shipped]
test('OpenCode links model comparisons to the installed CLI in every edition', async () => {
  const docs = html.get('/docs');
  const section = docs.match(/<h2 id="opencode">[\s\S]+?(?=<h2 )/)?.[0];
  assert.ok(section);
  const urls = elements(parse(section), 'a').map(a => attr(a, 'href'));
  const markdown = [await file('docs.md'), await file('llms-full.txt')].map(edition => {
    const part = edition.match(/^## OpenCode\n[\s\S]+?(?=^## )/m)?.[0];
    assert.ok(part);
    return part;
  });
  for (const path of ['/models/local', '/models']) {
    const url = 'https://aicharts.io' + path;
    assert.ok(urls.includes(url), url);
    for (const part of markdown) assert.ok(part.includes('](' + url + ')'), url);
  }
  for (const part of [text(section), ...markdown]) {
    assert.match(part, /vapor opencode status/);
    assert.match(part, /vapor opencode --local/);
    assert.match(part, /vapor opencode models --all/);
    assert.match(part, /16,384/);
  }
});

// [shepherd.disk] [settings.first-run]
test('Shepherd leads to the one-time sweep and scheduled check controls in both editions', async () => {
  assert.match(home, /href="\/docs#shepherd">Vapor Shepherd</);
  assert.ok((await file('index.md')).includes(SITE + '/docs#shepherd'));
  const docs = html.get('/docs');
  assert.match(docs, /id="shepherd"/);
  for (const guide of [text(docs), await file('docs.md')]) {
    assert.match(guide, /vapor shepherd sweep --dir \./);
    assert.match(guide, /closed_in_rex_with_work/);
    assert.match(guide, /run a sweep from the project folder/);
    assert.match(guide, /disable Git file monitors and clean filters during a sweep/);
    assert.match(guide, /vapor settings shepherd off/);
  }
});

// spec[ref spec.describe.only-shipped]
test('the guide distinguishes quota, working agents, and fuel in every edition', async () => {
  const docs = html.get('/docs');
  const downloads = [await file('docs.md'), await file('llms-full.txt')];
  const sections = (title) => {
    const page = docs.split('<h2 id="' + title.toLowerCase() + '">')[1]?.split('<h2 ')[0];
    const parts = downloads.map(copy => copy.split('\n## ' + title + '\n')[1]?.split('\n## ')[0]);
    assert.ok(page && parts.every(Boolean), title);
    const source = title === 'Missions' ? '/blob/main/docs/missions.md#see-what-a-mission-used' : '#read-the-screen';
    for (const part of [page, ...parts]) {
      assert.ok(part.includes('https://github.com/vaportown/vapor' + source), title);
      if (title !== 'Usage') assert.ok(part.includes('/vaportown/vapor/releases/tag/v0.8.14'), title);
    }
    return [text(page), ...parts].map(part => part.replaceAll('**', '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' '));
  };
  for (const copy of sections('Sessions')) {
    assert.match(copy, /Ctrl\+R.*Rex/);
    assert.match(copy, /Activity.*Log.*narrow pane.*seven days.*helpers/);
    assert.match(copy, /one US cent at reference API prices/);
    assert.match(copy, /solid line.*login switch.*dotted line.*needed you/);
    assert.match(copy, /saved connection.*no fuel chart/);
  }
  for (const copy of sections('Missions')) {
    assert.match(copy, /source build.*Enter.*daily fuel.*Open chat/);
    assert.match(copy, /0\.8\.14 release.*Enter opens the chat/);
    assert.match(copy, /80%.*fuel limit.*working mission/);
  }
  for (const copy of sections('Usage')) {
    assert.match(copy, /Antigravity 87% left.*primary allowance.*separate Claude limits/);
    assert.match(copy, /Agents.*mission workers.*subagents/);
    assert.match(copy, /Sessions may pause.*first usable login/);
    assert.match(copy, /80% left, limit in 30m.*five-hour limit/);
    assert.match(copy, /5h 35% left.*five-hour allowance/);
    assert.match(copy, /at limit.*login can’t take work.*meter still shows room/);
    assert.match(copy, /Below 92 columns.*daily token count.*Esc closes the list/);
    assert.match(copy, /three hours.*can give the last hour more weight/);
    assert.match(copy, /skips this adjustment for Antigravity logins with separate Claude limits/);
  }
});

// spec[ref mission.fuel.optional]
test('the home page and mission guide lead to the same previews and report behavior in both editions', async () => {
  const essay = '/blog/long-running-coding-agents';
  const readme = await readFile(join(source, '../../README.md'), 'utf8');
  assert.ok(readme.includes(SITE + '/docs#monitors'));
  assert.ok(readme.includes(SITE + '/docs#mission-wake'));
  assert.ok(readme.includes(SITE + essay));
  for (const [key, download] of [['/', 'index.md'], ['/docs', 'docs.md']]) {
    const page = html.get(key);
    const md = await file(download);
    assert.ok(page.includes('href="' + essay + '"'));
    assert.ok(md.includes(SITE + essay));
    if (key === '/') {
      assert.match(page, /href="\/docs#mission-wake"/);
      assert.ok(md.includes(SITE + '/docs#mission-wake'));
    } else {
      assert.match(page, /id="mission-wake"/);
      for (const copy of [text(page), md]) {
        assert.match(copy, /--every 6h --for 6d/);
        assert.match(copy, /--until-done --preview/);
        assert.match(copy, /vapor mission list/);
        assert.match(copy, /vapor mission show ID --json/);
        assert.match(copy, /--every 2h --judge --for 5d --preview/);
        assert.match(copy, /--judge-model sol/);
        assert.match(copy, /--judge-effort medium/);
        assert.match(copy, /--target 500 --limit 650 --flex 6h --preview/);
        assert.match(copy, /omit the fuel settings/);
        assert.match(copy, /report requires no reply/);
        assert.match(copy, /progress\.wake\.reason/);
        assert.match(copy, /check_at/);
        assert.match(copy, /progress\.worker_retries/);
      }
    }
  }
  for (const edition of [text(html.get(essay)), await file(essay.slice(1) + '.md')]) {
    assert.match(edition, /--github-run sample\/api#42 --preview/);
    assert.match(edition, /replay the check outside the agent session/);
    assert.match(edition, /--notify-only/);
    assert.match(edition, /"notify_only": false/);
  }
});

// spec[ref spec.describe.only-shipped]
test('each mission example links its prerelease before the first unsupported flag', async () => {
  const docs = html.get('/docs');
  const downloads = [await file('docs.md'), await file('llms-full.txt')];
  for (const [id, title, version, flag] of [
    ['mission-stop', 'Choose when to stop', '0.8.18', '--maintain'],
    ['mission-limit', 'Set a mission limit', '0.8.17', '--target'],
  ]) {
    const url = 'https://github.com/vaportown/vapor/releases/tag/v' + version;
    const section = docs.split('<h3 id="' + id + '">')[1]?.split(/<h[23] /)[0];
    const copies = downloads.map(copy => copy.split('\n### ' + title + '\n')[1]?.split(/\n#{2,3} /)[0]);
    for (const part of [section, ...copies]) {
      assert.ok(part?.includes(flag), id);
      const before = part.slice(0, part.indexOf(flag));
      assert.ok(before.includes(url) && before.includes(version + ' prerelease'), id);
    }
  }
});

test('a named wait identifies an attempt and keeps the result separate from the wake in both editions', async () => {
  const rerun = '/blog/github-actions-rerun-attempts';
  const watches = '/docs#mission-watches';
  assert.ok((await readFile(join(source, '../../README.md'), 'utf8')).includes(SITE + watches));
  for (const [route, fileName] of [
    ['/', 'index.md'],
    ['/blog/long-running-coding-agents', 'blog/long-running-coding-agents.md'],
    [rerun, rerun.slice(1) + '.md'],
  ]) {
    assert.ok(html.get(route).includes('href="' + watches + '"'), route);
    assert.ok((await file(fileName)).includes(SITE + watches), fileName);
  }
  assert.ok(html.get('/docs').includes('id="mission-watches"'));
  const release = 'https://github.com/vaportown/vapor/releases/tag/v0.8.18';
  for (const route of ['/docs', rerun, '/blog/long-running-coding-agents']) {
    assert.ok(html.get(route).includes('href="' + release + '"'), route);
    assert.ok((await file(route.slice(1) + '.md')).includes(release), route);
  }
  for (const copy of [text(html.get('/docs')), await file('docs.md')]) {
    assert.ok(copy.includes("--wait 'build=github_run:sample/api#42@2'"));
    assert.ok(copy.includes("--watch 'publish=signal'"));
    assert.ok(copy.includes("--any build@3 --after 30m"));
    assert.ok(copy.includes('--source room=capacity'));
    assert.ok(copy.includes('--all room'));
    assert.ok(copy.includes('/attempts/2'));
    assert.match(copy, /progress\.watches/);
    assert.match(copy, /--for 5d --preview/);
  }
  for (const copy of [text(html.get(rerun)), await file(rerun.slice(1) + '.md')]) {
    assert.match(copy, /run=52083833013/);
    assert.match(copy, /--attempt "\$n"/);
    assert.match(copy, /5567cb79\s+1\s+failure/);
    assert.match(copy, /5567cb79\s+2\s+success/);
    assert.match(copy, /github_run:sample\/api#42@2/);
  }
});

test('the mission example leads to the Field commands and unread result check', () => {
  const mission = steps.find(step => attr(step, 'id') === 'mission');
  assert.match(contents(mission), /You can also require a Vapor Field check/);
  assert.match(home, /href="\/docs#mission-checks">require a Vapor Field check/);
  const docs = html.get('/docs');
  assert.match(docs, /id="mission-checks"/);
  assert.match(docs, /href="\/field#replay"/);
  assert.match(docs, /href="#install">terminal installer<\/a> to get a matching CLI and service/);
  const field = html.get('/field');
  assert.ok(elements(parse(field), 'code').some(node => contents(node).trim() === 'vapor-field checks mission.worker.wait'));
  assert.match(text(docs), /outside an agent session/);
  assert.match(text(docs), /Run vapor mission create in the repository/);
  assert.match(text(docs), /Give --require-checks the ID mission\.worker\.wait/);
  // Keep the flag and ID on separate runs so the browser can wrap at 320 px.
  assert.doesNotMatch(docs, /<code>--require-checks mission\.worker\.wait<\/code>/);
  assert.match(text(docs), /@mission leaves it in the brief/);
  const commands = elements(parse(docs), 'code').map(node => contents(node).trim());
  assert.ok(commands.includes('vapor field checks mission.worker.wait'));
  assert.ok(commands.includes('vapor field checks mission.worker.wait --history'));
});

test('each Mac download offers the disk image and system requirements', async () => {
  const downloads = elements(parse(home), 'a').filter(link => attr(link, 'class') === 'mac-download');
  assert.equal(downloads.length, 2);
  for (const link of downloads) {
    assert.equal(attr(link, 'href'), macDownload);
    const row = link.parentNode;
    assert.equal(elements(row, 'a').length, 1);
    assert.match(contents(row), /Apple silicon · macOS 15 or later/);
  }
  const preview = elements(parse(home), 'header').find(node => attr(node, 'class') === 'mac-tools');
  assert.ok(preview);
  assert.ok(elements(preview, 'a').some(link => attr(link, 'href') === macDownload));
  assert.ok((await file('index.md')).includes('](' + macDownload + ')'));
  assert.equal(new URL('appcast.xml', macDownload).href, macAppcast);
});

// spec[ref spec.describe.only-shipped]
test('the Mac guides explain how to return to a draft and review it before starting', async () => {
  for (const path of ['docs', 'docs/mac-app']) {
    for (const guide of [text(html.get('/' + path)), await file(path + '.md')]) {
      assert.match(guide, /Return adds a line/);
      assert.match(guide, /Review prompt/);
      assert.match(guide, /Cmd\+Tab/);
    }
  }
  const mac = text(html.get('/docs/mac-app'));
  assert.match(mac, /Review prompt.*Start session/);
  assert.match(mac, /Review in terminal/);
  for (const guide of [mac, await file('docs/mac-app.md')]) {
    assert.match(guide, /town\.vapor\.app/);
    assert.match(guide, /town\.vapor\.mac/);
    assert.match(guide, /Open Vapor at login/);
    assert.match(guide, /backup folder/);
    assert.match(guide, /Keep your current app and service in place/);
    assert.match(guide, /Nearby sessions/);
    assert.match(guide, /desktop service doesn’t support Cloud Relay/);
    assert.match(guide, /open the same pane in Rex/);
    assert.match(guide, /Install update.*opens the update window/);
    assert.match(guide, /switch notice links to this guide and leaves the companion in place/);
    assert.ok(guide.indexOf('Keep your current app') < guide.indexOf('Open Vapor at login'));
  }
  assert.ok(elements(parse(html.get('/docs/mac-app')), 'h2').some(node => attr(node, 'id') === 'switch'));
  assert.ok(html.get('/docs/mac-app').includes('href="/docs#remote"'));
  assert.ok(html.get('/docs').includes('href="/docs/mac-app#switch"'));
  assert.match(text(html.get('/docs')), /Add Remote Host/);
  assert.doesNotMatch(mac, /Press Enter to start the session/);
});

test('Mac setup checks for an existing copy before telling anyone to move the app', async () => {
  for (const guide of [html.get('/docs'), await file('docs.md')]) {
    const link = guide.indexOf('/docs/mac-app#switch');
    const move = guide.indexOf('drag Vapor to Applications');
    assert.ok(link >= 0 && link < move);
    assert.match(guide.slice(0, move), /If Finder asks to replace Vapor, cancel/);
  }
  for (const guide of [html.get('/docs/mac-app'), await file('docs/mac-app.md')]) {
    assert.match(guide, /Finish work in open tabs/);
    assert.match(guide, /Leave any custom command alone/);
    assert.match(guide, /only when the path starts with/);
    const check = guide.indexOf('setup before installing');
    assert.ok(check >= 0 && check < guide.indexOf('drag Vapor to Applications'));
  }
});

test('the Browser instructions preserve the companion link and leave other commands alone', async t => {
  const block = elements(parse(html.get('/docs/mac-app')), 'code')
    .map(contents).find(s => s.includes('apps=/Applications')).trim();
  assert.ok((await file('docs/mac-app.md')).includes(block));
  const home = await mkdtemp(join(tmpdir(), 'vapor browser '));
  t.after(() => rm(home, { recursive: true, force: true }));
  const bin = join(home, '.local/bin');
  const browser = 'VaporBrowser.app/Contents/MacOS';
  const standalone = join(home, 'Applications', browser);
  const bundled = join(home, 'Applications/Vapor.app/Contents/Helpers', browser);
  const link = join(bin, 'vapor-browser');
  const saved = link + '.companion';
  const old = join(bundled, 'vapor-browser');
  const target = join(standalone, 'vapor-browser');
  for (const dir of [bin, standalone, bundled]) await mkdir(dir, { recursive: true });
  const run = (expected = 0) => {
    const result = spawnSync('/bin/sh', ['-c', block.replace('apps=/Applications', 'apps="$HOME/Applications"')], {
      env: { HOME: home, PATH: bin + ':/usr/bin:/bin' }, encoding: 'utf8',
    });
    assert.equal(result.status, expected, result.stderr);
  };

  await writeFile(old, 'companion', { mode: 0o755 });
  await symlink(old, link);
  run(); // Nothing installed yet.
  assert.equal(await readlink(link), old);
  await writeFile(target, 'standalone', { mode: 0o755 });
  await symlink('missing', saved);
  run(); // A broken backup must also be preserved.
  assert.equal(await readlink(link), old);
  assert.equal(await readlink(saved), 'missing');
  await rm(saved);
  const fail = join(bin, 'ln');
  await writeFile(fail, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  run(1);
  assert.equal(await readlink(link), old);
  await rm(fail);
  run();
  assert.equal(await readlink(link), target);
  assert.equal(await readlink(saved), old);
  await rename(join(home, 'Applications/Vapor.app'), join(home, 'Backup.app'));
  assert.equal(await readFile(link, 'utf8'), 'standalone');

  await rm(link);
  await rm(saved);
  await writeFile(link, 'custom command', { mode: 0o755 });
  run();
  assert.equal(await readFile(link, 'utf8'), 'custom command');
  await rm(link);
  await symlink(join(home, 'Backup.app/Contents/Helpers', browser, 'vapor-browser'), link);
  run();
  assert.equal(await readFile(link, 'utf8'), 'companion');
  await assert.rejects(readlink(saved), { code: 'ENOENT' });
});

test('Vapor pages and text downloads keep setup independent of release history', async () => {
  const history = /\b(?:replacing Vapor|coming from Vapor|migration steps|earlier apps|replacing an older copy|(?:Vapor(?: Field)?|vapor-field) v?\d+\.\d+)\b/i;
  for (const { path, markdown } of pages) {
    assert.doesNotMatch(text(body(html.get(path))), history, path);
    if (markdown) assert.doesNotMatch(await file(path === '/' ? 'index.md' : path.slice(1) + '.md'), history, path + '.md');
  }
  for (const name of ['llms.txt', 'llms-full.txt', 'blog/rss.xml', 'blog/atom.xml']) {
    assert.doesNotMatch(await file(name), history, name);
  }
});

test('both homepage buttons copy one guided command and link to setup', async () => {
  const command = 'curl -fsS https://vapor.town/setup | sh';
  const blocks = elements(parse(home), 'code').filter(node => attr(node, 'class') === 'language-sh');
  assert.deepEqual(blocks.map(contents), [command, command]);
  for (const block of blocks) assert.ok(elements(block, 'span').length >= 3);
  assert.match(body(home), /href="\/docs#install"/);
  assert.match(body(home), /href="https:\/\/www\.superlogical\.com\/rex"/);
  assert.ok((await file('llms-full.txt')).includes(command));
  const docs = html.get('/docs');
  const mac = html.get('/docs/mac-app');
  assert.ok(mac.includes('href="https://vapor.town/#install"'));
  assert.ok(mac.includes('href="/docs#prompt"'));
  assert.ok(docs.includes('href="/docs/mac-app"'));
  assert.ok(text(docs).includes('(setup=$(curl -fsSL https://vapor.town/install.sh) && sh -c "${setup:?}" sh)'));
  const first = text(body(docs)).split('Press Enter to add')[0];
  assert.match(first, /vapor opencode/);
  assert.match(first, /after that path/);
});

test('the guided command waits for the whole launcher and the whole installer', async () => {
  const setup = await file('setup');
  const bin = await mkdtemp(join(tmpdir(), 'vapor-setup-'));
  try {
    await writeFile(join(bin, 'setup'), setup);
    await writeFile(join(bin, 'sleep'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    await writeFile(join(bin, 'curl'), `#!/bin/sh
case "$*" in
  *https://vapor.town/setup) cat "$HOME/setup" ;;
  *https://vapor.town/install.sh)
    if [ "$INTERRUPT" = 1 ] && [ ! -e "$HOME/interrupted" ]; then
      touch "$HOME/interrupted"
      echo "exit 42"
      exit 18
    fi
    printf '%s' "$INSTALLER"; exit "$STATUS" ;;
  *) exit 44 ;;
esac`, { mode: 0o755 });
    const env = { PATH: bin + ':/usr/bin:/bin', HOME: bin };
    const run = (input, installer = 'main() { echo ran; }\nmain "$@"', status = 0) => spawnSync('sh', [], {
      input, encoding: 'utf8', env: { ...env, INSTALLER: installer, STATUS: String(status) },
    });
    const cut = run(setup.slice(0, setup.lastIndexOf(')')));
    assert.notEqual(cut.status, 0);
    assert.equal(cut.stdout, '');
    assert.equal(run(setup, 'echo partial', 18).status, 18);
    assert.notEqual(run(setup, '').status, 0);
    assert.match(run(setup, 'echo partial').stderr, /installer/);
    // With no terminal, the installer must never receive --open on a pipe.
    const piped = run(setup);
    assert.match(piped.stderr, /terminal/);
    assert.notEqual(piped.status, 0);
    assert.equal(piped.stdout, '');

    // The installer reads the keyboard even though the launcher arrives over a pipe.
    const command = contents(elements(parse(home), 'code').find(node => attr(node, 'class') === 'language-sh'));
    const args = process.platform === 'darwin' ? ['-q', '/dev/null', 'sh', '-c', command] : ['-qec', command, '/dev/null'];
    const installer = 'main() { [ -t 0 ] && [ -t 1 ] && echo "opened $1"; }\nmain "$@"';
    const terminal = spawnSync('script', args, {
      encoding: 'utf8', cwd: bin, stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000,
      env: { ...env, INSTALLER: installer, STATUS: '0', INTERRUPT: '1' },
    });
    assert.equal(terminal.status, 0, terminal.stderr);
    assert.match(terminal.stdout.trim(), /opened --open$/);
  } finally {
    await rm(bin, { recursive: true, force: true });
  }
});

test('Browser offers the same Mac download and agent request without a shell in HTML and Markdown', async () => {
  const page = html.get('/browser');
  const markdown = await file('browser.md');
  const main = elements(parse(page), 'main')[0];
  const link = elements(main, 'a').find(node => attr(node, 'id') === 'install');
  const zip = attr(link, 'href');
  assert.match(zip, /^https:\/\/github\.com\/vaportown\/vapor-browser\/releases\/download\/v(\d+\.\d+\.\d+)\/VaporBrowser-\1-macos\.zip$/);
  assert.ok(markdown.includes(zip));
  const prompt = elements(main, 'button').find(node => contents(node) === 'Copy prompt').parentNode;
  const request = contents(elements(prompt, 'p')[0]);
  assert.equal(request, 'Use Vapor Browser in Applications to open example.com in a temporary tab. Show me the page, wait for me to return it, then tell me the heading.');
  assert.ok(markdown.includes(request));
  assert.ok(markdown.includes('Example Domain'));
  for (const guide of [contents(main), markdown]) {
    assert.match(guide, /An agent command can start the background service again/);
    assert.match(guide, /Closing a service window leaves the service running/);
  }
  assert.doesNotMatch(markdown, /brew install|vapor-browser (open|setup-agents)|```/);
  for (const name of ['input', 'form', 'pre']) assert.equal(elements(main, name).length, 0);
  for (const id of ['example', 'profile', 'limits', 'more']) assert.ok(page.includes(`id="${id}"`));
});

test('Browser leads from the chart example to the CLI and MCP targets in both editions', async () => {
  const guide = '/docs/vapor-browser';
  const target = guide + '#pointer';
  assert.ok(html.get('/browser').includes(`href="${target}"`));
  assert.ok((await file('browser.md')).includes(SITE + target));
  const page = parse(html.get(guide));
  assert.ok(elements(page, 'h2').some(node => attr(node, 'id') === 'pointer'));
  const example = { tabId: 'tab_1', x: 42, y: 26, pointer: true };
  for (const edition of [contents(elements(page, 'main')[0]), await file('docs/vapor-browser.md'), await file('llms-full.txt')]) {
    assert.ok(edition.includes('vapor-browser click tab_1 @e1 --epoch 3 --pointer'));
    assert.ok(edition.includes('vapor-browser click tab_1 --xy 42 26 --pointer'));
    assert.ok(edition.includes('browser_click'));
    assert.ok(edition.includes(JSON.stringify(example, null, 2)));
  }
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

test('the two Rex previews use the same request as the 40 and 100 column tour captures', () => {
  const pair = elements(parse(home), 'figure').find(node => attr(node, 'class') === 'pair');
  const request = steps.find(node => attr(node, 'id') === 'request');
  assert.deepEqual(elements(pair, 'pre').map(contents), elements(request, 'pre').map(contents));
  assert.deepEqual(elements(pair, 'nav').flatMap(node => elements(node, 'a')).map(node => attr(node, 'href')), ['#iphone', '#mac']);
});

test('the tour links to each capture and from there to the matching manual section', () => {
  const tour = elements(parse(home), 'nav').find(node => attr(node, 'class') === 'tour');
  assert.ok(tour);
  assert.deepEqual(elements(tour, 'a').map(link => attr(link, 'href')), steps.map(step => '#' + attr(step, 'id')));
  for (const step of steps) {
    assert.ok(elements(step, 'a').some(link => attr(link, 'href')?.startsWith('/docs#')), attr(step, 'id'));
  }
});

test('the Mac tour keeps both views of every capture available without scripts', async () => {
  const doc = parse(home);
  const toggles = elements(doc, 'input').filter(item => attr(item, 'name') === 'mac-view');
  assert.deepEqual(toggles.map(item => attr(item, 'value')), ['window', 'menu']);
  const downloads = elements(doc, 'a').filter(item => contents(item).trim() === 'Download for Mac');
  assert.equal(downloads.length, 3);
  assert.ok((await file('index.md')).includes(attr(downloads[0], 'href')));
  for (const link of downloads) {
    assert.match(attr(link, 'href'), /^https:\/\/github\.com\/vaportown\/vapor\/releases\/download\/desktop-v(\d+\.\d+\.\d+)-[1-9]\d*\/Vapor-\1-macos\.dmg$/);
    assert.equal(attr(elements(link, 'svg')[0], 'aria-hidden'), 'true');
  }
  assert.match(contents(doc), /Apple silicon · macOS 15 or later/);
  for (const step of steps) {
    const [figure] = elements(step, 'figure');
    const [scene] = elements(figure, 'div');
    const [system, panel] = scene.childNodes.filter(el => el.tagName === 'div');
    assert.equal(elements(system, 'time').length, 1);
    assert.equal(elements(panel, 'pre').length, 2);
    assert.ok(contents(panel).includes('Vapor'));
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
  for (const path of ['/docs', '/docs/mac-app', '/field', '/trail', '/grid', '/docs/vapor-browser', '/docs/field', '/docs/trail', '/docs/grid', '/docs/git-worktrees-for-coding-agents']) {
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
  assert.deepEqual(steps.map(step => attr(step, 'id')), ['prompt', 'request', 'chapters', 'usage', 'mission']);
  for (const step of steps) {
    const name = attr(step, 'id');
    const [caption, figure] = step.childNodes.filter(node => node.tagName);
    assert.ok(contents(elements(caption, 'h3')[0]).trim(), name);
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
  const images = new Set();
  for (const page of html.values()) {
    const [, path] = new RegExp(`<meta property="og:image" content="${SITE}([^"]+)">`).exec(page);
    if (images.has(path)) continue;
    images.add(path);
    const picture = await readFile(join(out, path));
    assert.ok(picture.length < 300_000, path);
    const frame = picture.indexOf(Buffer.from([0xff, 0xc0])); // where a JPEG says its height and width
    assert.deepEqual([picture.readUInt16BE(frame + 7), picture.readUInt16BE(frame + 5)], [1200, 630], path);
  }
  assert.equal([...images].filter(path => path.startsWith('/og/blog')).length, posts.length + 1);
  for (const [address, made] of html) for (const [name, says] of [['site_name', 'Vapor'], ['image:width', '1200'], ['image:height', '630']]) {
    assert.ok(made.includes(`<meta property="og:${name}" content="${says}">`), `${address}: ${name}`);
  }
});

test('the home page tells search engines the name of the site', () => {
  const { '@graph': facts } = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(home)[1]);
  assert.deepEqual(facts.map((one) => [one['@type'], one.name, one.url]), [['Organization', 'Vapor', SITE], ['WebSite', 'Vapor', SITE], ['SoftwareApplication', 'Vapor', SITE + '/']]);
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

test('keeps the retired layout guide out of the pages and downloadable references', async () => {
  assert.equal(html.has('/docs/session-layout'), false);
  for (const page of [home, html.get('/docs'), await file('docs.md'), await file('index.md'),
    await file('llms.txt'), await file('llms-full.txt'), await file('sitemap.xml')]) {
    assert.doesNotMatch(page, /session-layout|session-rows|Ctrl\+O\b|\bvapor layout\b/);
  }
  assert.doesNotMatch(home, /class="row-example"|Apply to sample|Which login has room/);
  assert.equal(elements(parse(home), 'fieldset').length, 0);
});

test('blog and docs code blocks render the original text and highlight commands in the initial HTML', () => {
  const seen = new Set();
  for (const { path, markdown } of pages) {
    if (!markdown || !(path === '/docs' || path.startsWith('/docs/') || path.startsWith('/blog/'))) continue;
    const fences = [...markdown.matchAll(/^```(\w+)\n([\s\S]*?)\n```$/gm)];
    if (!fences.length) continue;
    const blocks = elements(parse(html.get(path)), 'pre');
    for (const [, language, sample] of fences) {
      const block = blocks.find(node => elements(node, 'code').some(code =>
        attr(code, 'class') === 'language-' + language && contents(code) === sample));
      assert.ok(block, path + ' ' + sample);
      const code = elements(block, 'code')[0];
      assert.equal(elements(block, 'button').length, ['sh', 'bash', 'toml'].includes(language) ? 1 : 0, path);
      if (language === 'text') assert.equal(elements(code, 'span').length, 0);
      else if (elements(code, 'span').some(token => attr(token, 'class')?.includes('token '))) seen.add(language);
    }
  }
  for (const language of ['sh', 'toml', 'rust']) assert.ok(seen.has(language), language);
});

test('each product leads to its manual in HTML, search metadata, and the agent index', async () => {
  const sitemap = await file('sitemap.xml');
  const index = await file('llms.txt');
  const editions = new Set();
  for (const [name, path, manual, repo, action] of [
    ['Vapor', '/', '/docs', 'vapor', '#install'],
    ['Vapor Browser', '/browser', '/docs/vapor-browser', 'vapor-browser', '#install'],
    ['Vapor Trail', '/trail', '/docs/trail', 'vapor-trail', '#start'],
    ['Vapor Field', '/field', '/docs/field', 'vapor', '#vapor'],
    ['Vapor Grid', '/grid', '/docs/grid', 'vapor-grid', '#install'],
  ]) {
    const page = html.get(path);
    const graph = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(page)[1])['@graph'];
    const product = graph.find(item => item['@type'] === 'SoftwareApplication');
    assert.equal(product.name, name);
    assert.equal(product.url, SITE + path);
    assert.equal(product.subjectOf.url, SITE + manual);
    assert.ok(page.includes('href="' + manual + '"'));
    for (const route of [path, manual]) {
      assert.ok(sitemap.includes('<loc>' + SITE + route + '</loc>'));
      const doc = html.get(route);
      assert.ok(doc.includes('rel="canonical" href="' + SITE + route + '"'));
      const header = doc.slice(doc.indexOf('<header'), doc.indexOf('</header>'));
      const target = route === path && path !== '/' ? action : path + action;
      assert.ok(header.includes('href="' + target + '"'), route + ' setup');
      assert.ok(header.includes('href="https://github.com/vaportown/' + repo + '">GitHub'), route + ' source');
      assert.ok(header.includes('href="' + (route === path ? manual : '/docs') + '"'), route + ' docs');
      editions.add(/property="og:image" content="([^"]+)"/.exec(doc)[1]);
      if (route === '/') {
        assert.ok(index.includes(SITE + '/index.md'));
        assert.ok((await file('index.md')).includes(SITE + '/docs/grid'));
        continue;
      }
      assert.ok(index.includes(SITE + route + '.md'));
      assert.ok(doc.includes('type="text/markdown" href="' + route + '.md"'));
      assert.ok((await file(route.slice(1) + '.md')).includes('# '));
    }
    for (const [route, htmlPage] of html) {
      const menu = /<details class="products">([\s\S]*?)<\/details>/.exec(htmlPage);
      assert.ok(menu?.[1].includes('href="' + path + '"'), route + ' to ' + path);
    }
  }
  assert.equal(editions.size, 10);
});

test('each product guide publishes its setup request as copyable text and as Markdown', async () => {
  for (const path of ['/docs', '/docs/vapor-browser', '/docs/field', '/docs/trail', '/docs/grid']) {
    const page = html.get(path);
    const prompts = elements(parse(page), 'pre').filter(node => attr(node, 'class') === 'agent-request');
    assert.equal(prompts.length, 1, path);
    const request = contents(elements(prompts[0], 'code')[0]);
    assert.equal(contents(elements(prompts[0], 'button')[0]), 'Copy prompt');
    assert.ok(request.length > 50 && !request.includes('Copy prompt'));
    if (path === '/docs/field') {
      assert.ok(html.get('/field').includes('outside a Vapor session'));
      assert.ok(page.includes('outside a Vapor session'));
      assert.match(request, /^If you are in a Vapor session,[\s\S]*?stop\./);
      assert.ok(request.indexOf('stop.') < request.indexOf('vapor-field find'));
      assert.ok(request.includes('outside Git'));
      assert.ok(!request.includes('vapor field '));
    }
    for (const name of [path.slice(1) + '.md', 'llms-full.txt']) {
      assert.ok((await file(name)).includes(request), name + ' should carry the request from ' + path);
    }
    const article = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(page)[1])['@graph'][0];
    assert.equal(article['@type'], 'TechArticle');
    assert.equal(article.encoding.contentUrl, SITE + path + '.md');
  }
});

test('Grid separates the portable queue and named checks from Mac source transfer', async () => {
  const product = await file('grid.md');
  const guide = await file('docs/grid.md');
  const install = 'https://github.com/vaportown/vapor-grid/releases/latest/download/';
  for (const page of [product, contents(elements(parse(html.get('/grid')), 'main')[0])]) {
    assert.ok(page.includes('macOS, Linux, and Windows'));
    assert.ok(page.includes(`curl -fsSL ${install}install.sh | sh\nexport PATH="$PATH:$HOME/.local/bin"\nvapor-grid hosts`));
    assert.ok(page.includes(install + 'install.ps1'));
    assert.ok(!page.includes('uv tool install'));
    assert.ok(page.includes('vapor-grid check --remote web'));
    assert.ok(page.includes('vapor-grid run --lane web -- npm test'));
    assert.ok(page.includes('vapor-grid check web'));
  }
  assert.match(html.get('/grid'), /Saved check[\s\S]*web · npm test/);
  assert.ok(product.includes('/docs/grid#checks'));
  assert.match(html.get('/grid'), /href="\/docs\/grid#checks"/);
  const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html.get('/grid'))[1]);
  const app = data['@graph'].find(entry => entry['@type'] === 'SoftwareApplication');
  assert.deepEqual(app.operatingSystem, 'macOS, Linux, Windows');
  const powershell = elements(parse(html.get('/grid')), 'pre').find(block =>
    elements(block, 'code').some(node => attr(node, 'class') === 'language-powershell'));
  assert.ok(powershell);
  assert.equal(contents(elements(powershell, 'button')[0]), 'Copy');
  assert.equal(contents(elements(powershell, 'code')[0]), `Invoke-RestMethod ${install}install.ps1 | Invoke-Expression\nvapor-grid hosts`);
  assert.ok(product.includes('/docs/grid#host'));
  let last = -1;
  for (const step of [
    'vapor-grid save web -- npm test', 'vapor-grid check web', 'ssh -o BatchMode=yes builder hostname',
    'vapor-grid setup builder', 'vapor-grid allow web --mem 1 -- npm test',
    'vapor-grid connect builder web -- npm test', 'vapor-grid check --remote web',
  ]) {
    const next = guide.indexOf(step);
    assert.ok(next > last, step);
    last = next;
  }
  assert.ok(guide.includes('same commit'));
  assert.ok(guide.includes('No command ran.'));
  assert.ok(guide.includes('Stop on an unknown host key'));
  assert.ok(guide.includes('vapor-grid files cargo'));
  assert.ok(guide.includes('between Macs'));
  assert.ok((await file('docs.md')).includes('/docs/grid#checks'));
});

test('product pages put the Vapor path and a copyable setup request before standalone instructions', async () => {
  for (const [path, first, repo] of [
    ['/grid', 'brew install vaportown/tap/vapor-grid &&\n  vapor-grid hosts', 'vapor-grid'],
    ['/field', 'vapor field find --file src/upload.rs', 'vapor'],
    ['/trail', 'vapor trail --version', 'vapor-trail'],
  ]) {
    const main = elements(parse(html.get(path)), 'main')[0];
    const figure = elements(main, 'figure')[0];
    const example = elements(figure, 'pre');
    const blocks = elements(main, 'pre').filter(node => !example.includes(node));
    const request = blocks.filter(node => attr(node, 'class') === 'agent-request');
    assert.equal(request.length, 1, path);
    assert.equal(contents(elements(request[0], 'button')[0]), 'Copy prompt');
    const prompt = contents(elements(request[0], 'code')[0]);
    const shell = blocks.flatMap(node => elements(node, 'code')).filter(node => attr(node, 'class') === 'language-sh');
    assert.equal(contents(shell[0]), first, path);
    const md = await file(path.slice(1) + '.md');
    assert.ok(md.includes(prompt) && md.includes(first), path);
    assert.ok(md.includes(SITE + '/docs#install'), path);
    assert.ok(md.lastIndexOf('https://github.com/vaportown/' + repo) > md.indexOf(prompt), path);
    const standalone = path === '/field' ? 'install' : 'standalone';
    const target = elements(main, 'h2').find(node => attr(node, 'id') === standalone);
    assert.ok(target && md.indexOf('## ' + contents(target)) > md.indexOf(prompt), path);
    if (path !== '/grid') {
      const intro = elements(main, 'section')[0];
      assert.equal(attr(elements(intro, 'a')[0], 'href'), '/docs#install', path);
    }
    if (path === '/grid') {
      assert.ok(prompt.includes('brew install vaportown/tap/vapor-grid'));
      assert.ok(prompt.includes('vapor-grid hosts'));
      assert.doesNotMatch(md, /git clone|ln -s|\.(?:bashrc|zshrc|profile)\b/);
    }
  }
});

// spec[ref session.switch.same-session]
test('session monitors stay linked across home, docs, and the comparison essay with separate copyable commands', async () => {
  const docs = html.get('/docs');
  const docsMd = await file('docs.md');
  const homeMd = await file('index.md');
  const essay = html.get('/blog/watch-ci-and-schedules-across-usage-limits');
  const essayMd = await file('blog/watch-ci-and-schedules-across-usage-limits.md');
  const all = await file('llms-full.txt');

  assert.match(home, /href="\/docs#monitors">session monitors<\/a>/);
  assert.ok(homeMd.includes(SITE + '/docs#monitors'));
  assert.ok(docs.includes('id="monitors"'));
  assert.ok(essay.includes('id="schedule-a-recurring-check-for-external-pages"'));
  assert.match(essay, /href="\/docs#mission-wake"/);
  assert.ok(essayMd.includes(SITE + '/docs#mission-wake'));

  const ghCmd = 'vapor monitor add --github-run vaportown/vapor#52040951746 "Report any failed job."';
  const timerCmd = 'vapor monitor add --in 15m --key beta-reminder "Remind me here to check the beta review."';
  const blocks = elements(parse(docs), 'pre')
    .map(pre => elements(pre, 'code')[0])
    .filter(Boolean)
    .map(code => contents(code).trim());
  assert.ok(blocks.includes(ghCmd), 'GitHub run command has its own code block');
  assert.ok(blocks.includes(timerCmd), 'timer command has its own code block');
  const beta = blocks.filter(block => block.includes('./beta-status 42'));
  assert.equal(beta.length, 1);
  assert.match(beta[0].replace(/\\\n\s*/g, ''), /^vapor mission create --every 6h --for 6d --until-done --preview "/);
  for (const copy of [docsMd, all]) {
    assert.ok(copy.includes(timerCmd));
    assert.ok(copy.includes(beta[0]));
  }

  for (const copy of [text(docs), docsMd, text(essay), essayMd, all]) {
    assert.ok(copy.includes('VAPOR_SESSION_ID'));
    assert.ok(copy.includes('down to 30 seconds'));
    assert.ok(copy.includes('24 hours'));
  }
  assert.match(essayMd, /120 seconds/);
  assert.match(essayMd, /vapor monitor show <id>/);
});

// [prompt.default] [sessions.by-hand] spec[ref session.model.family]
test('model defaults give Home and each client separate choices in both editions', async () => {
  const link = '/docs#model-defaults';
  const docs = html.get('/docs');
  const guide = 'https://github.com/vaportown/vapor/blob/main/docs/settings.md#use-a-file-instead';
  assert.ok(home.includes(`href="${link}"`));
  assert.ok((await file('index.md')).includes(SITE + link));
  const section = docs.match(/<h3 id="model-defaults">[\s\S]*?(?=<h[23] )/);
  assert.ok(section);
  const blocks = elements(parse(section[0]), 'pre');
  assert.equal(blocks.length, 1);
  assert.equal(elements(blocks[0], 'button').length, 1);
  const config = contents(elements(blocks[0], 'code')[0]);
  assert.equal(config, '[defaults]\nhome = "codex"\ncodex = "sol"\nclaude = "sonnet"');
  const markdown = [await file('docs.md'), await file('llms-full.txt')];
  for (const page of [docs, ...markdown]) {
    assert.ok(page.includes(guide));
    for (const name of ['Home starts with', 'New sessions', 'Press N', 'Default effort', 'model-quality',
      '~/.config/vapor/config.toml', '$XDG_CONFIG_HOME/vapor/config.toml', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR']) {
      assert.ok(page.includes(name), name);
    }
  }
  for (const page of markdown) assert.ok(page.includes(config));
  const skill = await readFile(join(import.meta.dirname, '../skills/vapor/SKILL.md'), 'utf8');
  assert.ok(skill.includes(SITE + link));
  for (const page of [text(docs), ...markdown, skill]) {
    const preview = page.slice(page.indexOf('vapor connections here --json'));
    for (const key of ['subscription', 'preferred_model', 'available_model', 'reason', 'ready', 'unverified', 'unavailable']) {
      assert.ok(preview.includes(key), key);
    }
  }
});

// [usage.actions] [prompt.choice] [sessions.by-hand] [sessions.reopen]
test('local connections keep offline setup, a paid start, and folder changes separate in each edition', async () => {
  const docs = html.get('/docs');
  const topic = '/docs#connections';
  assert.ok(home.includes(`href="${topic}"`));
  assert.ok((await file('index.md')).includes(SITE + topic));
  assert.match(await file('llms.txt'), /\/docs\.md\).*connections/i);
  const section = docs.match(/<h2 id="connections">[\s\S]*?(?=<h2 )/);
  assert.ok(section);
  const blocks = elements(parse(section[0]), 'pre');
  const commands = blocks.map(block => {
    assert.equal(elements(block, 'button').length, 1);
    return contents(elements(block, 'code')[0]);
  });
  assert.deepEqual(commands, [
    'vapor connections --help',
    'vapor connections here',
    'vapor connections list',
    'vapor connections add',
    'vapor connections show work',
    'vapor codex --connection work',
    'vapor connections default work',
    'vapor codex --subscription',
    'vapor connections forget codex',
    'vapor connections show dev',
    'vapor codex --connection dev',
    'vapor connections bind work',
    'vapor connections unbind',
  ]);
  const team = text(section[0].split('id="team-connections"')[1].split('<h3')[0]);
  const inspect = team.indexOf('vapor connections here');
  const show = team.indexOf('vapor connections show dev');
  assert.ok(inspect >= 0 && inspect < show && show < team.indexOf('vapor codex --connection dev'));
  assert.ok(!team.includes('vapor connections add'));
  const guide = 'https://github.com/vaportown/vapor/blob/main/docs/connections.md';
  const markdown = [await file('docs.md'), await file('llms-full.txt')];
  for (const page of [docs, ...markdown]) {
    assert.ok(page.includes(guide + '#add-a-connection-with-flags'));
    assert.ok(page.includes(guide + '#configure-a-managed-computer'));
  }
  const editions = [text(docs), ...markdown];
  for (const edition of editions) {
    for (const command of commands) assert.ok(edition.includes(command), command);
    assert.ok(edition.includes('target/debug/vapor'));
    assert.ok(edition.includes('Codex with an OpenAI API key'));
    assert.ok(edition.includes('WORK_API_KEY'));
    assert.ok(edition.includes('/etc/vapor/connections.json'));
    assert.ok(edition.includes('Ctrl+S'));
  }
  const skill = await readFile(join(import.meta.dirname, '../skills/vapor/SKILL.md'), 'utf8');
  assert.ok(skill.includes(SITE + topic));
  assert.ok(skill.includes(guide + '#add-a-connection-with-flags'));
  const agentCommands = elements(parse(docs), 'pre')
    .map(block => contents(elements(block, 'code')[0]))
    .filter(command => command.startsWith('vapor connections ') && command.endsWith(' --json'));
  assert.deepEqual(agentCommands, [
    'vapor connections here --json',
    'vapor connections list --json',
    'vapor connections show work --json',
  ]);
  for (const edition of [...editions, skill]) {
    const guard = edition.indexOf('VAPOR_CONNECTION_CHILD');
    const help = edition.indexOf('vapor connections --help', guard);
    const here = edition.indexOf('vapor connections here --json');
    assert.ok(guard >= 0 && guard < help && help < here);
    assert.ok(here < edition.indexOf('vapor connections list --json'));
    const preview = edition.slice(here);
    for (const field of [
      'clients.codex', 'clients.claude', 'clients.agy', 'route', 'connections_only',
      'folder', 'admin_default', 'personal_default', 'login', 'choose', 'unavailable', 'blocked', 'stale', '--subscription',
    ]) {
      assert.ok(preview.includes(field), field);
    }
    assert.ok(edition.includes('vapor connections show work --json'));
  }
});

test('session and mission handoffs lead to the released work commands in each edition', async () => {
  for (const site of [home, await file('index.md'), html.get('/field'), await file('field.md')]) {
    assert.ok(site.includes('/docs#work'));
  }
  const docs = html.get('/docs');
  const commands = elements(parse(docs), 'code').map(node => contents(node).trim());
  assert.ok(commands.includes('vapor work'));
  assert.ok(commands.includes('vapor work --help'));
  for (const copy of [docs, await file('docs.md'), await file('llms-full.txt')]) {
    assert.ok(copy.includes('/vaportown/vapor/releases/tag/v0.8.14'));
    assert.ok(copy.includes('vapor work show 8'));
  }
  for (const copy of [html.get('/docs/field'), await file('docs/field.md'), await file('llms-full.txt')]) {
    assert.ok(copy.includes('vapor work rely 8 2 upload.retry 4'));
    assert.ok(copy.includes('vapor work share ID'));
    assert.ok(copy.includes('Recover Field boards'));
    assert.ok(copy.includes('Download board'));
  }
});

// [ui.terminal.responsive] [usage.line] The grid and its pictures come from one frame.
test('the tour keeps Kitty graphics over selectable terminal text at both widths', async () => {
  for (const step of steps) {
    const view = attr(step, 'id');
    for (const [i, screen] of elements(step, 'pre').entries()) {
      const text = contents(screen);
      assert.doesNotMatch(text, /^ +[a-z]{3} ━{2}|\b(Cdx|Cld|Agy)\b/m);
      for (const theme of themes) {
        const path = overlay(view, widths[i], theme);
        assert.ok(home.includes(path), path);
        const svg = await readFile(layer(view, widths[i], theme), 'utf8');
        const { data, info } = await sharp(join(out, path)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        assert.deepEqual([info.width, info.height], [widths[i] * 16, height * 34]);
        if (view === 'usage') {
          // The depletion line must survive palette compression, even next to the neutral grid.
          let red = 0;
          for (let j = 0; j < data.length; j += 4) {
            if (data[j] > 2 * data[j + 1] && data[j + 3] > 200) red++;
          }
          assert.ok(red > 10, path);
        }
        assert.ok(svg.includes('data:image/png;base64,'), path);
        assert.doesNotMatch(svg, /<text|<script/);
      }
    }
  }
  const usage = steps.find(step => attr(step, 'id') === 'usage');
  for (const screen of elements(usage, 'pre')) {
    const words = contents(screen);
    assert.match(words, /Depleted/);
    assert.match(words, /tok\/hr/);
    assert.match(words, /tok\/wk/);
    assert.doesNotMatch(words, /[⠁-⣿]{3}/);
  }
});
