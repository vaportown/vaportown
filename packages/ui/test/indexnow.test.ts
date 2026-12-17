// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  accepted,
  builtNews,
  changed,
  ENDPOINT,
  fingerprint,
  HOST,
  INDEXNOW_KEY,
  isOurs,
  KEY_LOCATION,
  parseArgs,
  payload,
  readableText,
  run,
  urlsToSubmit,
} from '../../../scripts/indexnow.mjs';

describe('IndexNow submission helper', () => {
  it('records the exact built archive and readable hub and story bytes', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'indexnow-build-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const archive = JSON.stringify({ topics: [{ slug: 'story' }] }) + '\n';
    await mkdir(join(dir, 'news/story'), { recursive: true });
    await writeFile(join(dir, 'news.json'), archive);
    await writeFile(join(dir, 'news/index.html'), '<h1>Hub</h1>');
    await assert.rejects(builtNews(dir), /ENOENT/);
    await writeFile(join(dir, 'news/story/index.html'), '<h1>Story</h1>');
    assert.deepEqual(await builtNews(dir), {
      archiveSha256: createHash('sha256').update(archive).digest('hex'),
      pages: { 'https://vapor.town/news': fingerprint('Hub'), 'https://vapor.town/news/story': fingerprint('Story') },
    });
    await writeFile(join(dir, 'news.json'), JSON.stringify({ topics: [{ slug: '../other' }] }));
    await assert.rejects(builtNews(dir), /News/);
    assert.throws(() => parseArgs(['--deploy-receipt']), /file/);
    assert.throws(() => parseArgs(['--deploy-receipt', 'deploy.json']), /state/);
  });

  it('accepts canonical https://vapor.town URLs and rejects foreign origins', () => {
    assert.equal(isOurs('https://vapor.town/'), true);
    assert.equal(isOurs('https://vapor.town/tools/agent-cost-calculator'), true);
    assert.equal(isOurs('http://vapor.town/'), false);
    assert.equal(isOurs('https://www.vapor.town/'), false);
    assert.equal(isOurs('https://user:pass@vapor.town/'), false);
  });

  it('deduplicates sitemap URLs and rejects foreign hosts', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://vapor.town/</loc></url>
  <url><loc>https://vapor.town/tools</loc></url>
  <url><loc>https://vapor.town/tools</loc></url>
</urlset>`;
    assert.deepEqual(urlsToSubmit(xml), ['https://vapor.town/', 'https://vapor.town/tools']);
    assert.throws(() => urlsToSubmit('<urlset></urlset>'), /lists no pages/);
    assert.throws(
      () => urlsToSubmit('<urlset><url><loc>https://evil.example/</loc></url></urlset>'),
      /outside https:\/\/vapor\.town\//,
    );
  });

  it('uses canonical News pages from the live archive when the sitemap lags a deployment', async () => {
    const paths = ['/news', '/news.md', '/news/rss.xml', '/news/feed.xml', '/news/old', '/news/old.md',
      '/news/old?view=md', '/news/old#sources', '/news.json', '/news/old/', '/news/removed', '/blog.md', '/docs/a.md'];
    const sitemap = '<urlset>' + paths.map(p => '<url><loc>https://vapor.town' + p + '</loc></url>').join('') + '</urlset>';
    assert.deepEqual(urlsToSubmit(sitemap), ['/news', '/news/old', '/news/removed', '/blog.md', '/docs/a.md'].map(p => 'https://vapor.town' + p));
    const archive = { topics: [{ slug: 'old' }, { slug: 'fresh-2' }] };
    const logs: string[] = [];
    const fetcher = async (url: string) => {
      if (url === 'https://vapor.town/sitemap.xml') return new Response(sitemap);
      if (url === 'https://vapor.town/news.json') return Response.json(archive);
      throw new Error('Unexpected outbound request');
    };
    const check = () => run(['--dry-run'], fetcher as unknown as typeof fetch, (line: string) => logs.push(line));
    assert.equal(await check(), 0);
    assert.deepEqual(JSON.parse(logs[0]!).urlList.sort(),
      ['/news', '/news/old', '/news/fresh-2', '/blog.md', '/docs/a.md'].map(p => 'https://vapor.town' + p).sort());
    for (const slug of ['../elsewhere', 'old', 'bad?x=y', 'foo.md', 'a'.repeat(77)]) {
      archive.topics[1]!.slug = slug;
      await assert.rejects(check(), /News/);
    }
  });

  it('keeps the accepted state on an interrupted News scan and prunes aliases without resubmitting', async t => {
    const root = await mkdtemp(join(tmpdir(), 'indexnow-news-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const state = join(root, 'state.json');
    const news = 'https://vapor.town/news';
    const previous = { [news]: fingerprint('Hub'), [news + '.md']: fingerprint('Markdown') };
    await writeFile(state, JSON.stringify(previous));
    let unavailable = true;
    const fetcher = async (url: string) => {
      if (url === 'https://vapor.town/sitemap.xml') return new Response('<urlset><url><loc>' + news + '</loc></url></urlset>');
      if (url === news + '.json') return unavailable ? new Response('', { status: 503 }) : Response.json({ topics: [] });
      if (url === news) return new Response('Hub');
      throw new Error('Unexpected outbound request');
    };
    const check = () => run(['--state', state], fetcher as unknown as typeof fetch, () => {});
    await assert.rejects(check(), /503/);
    assert.deepEqual(JSON.parse(await readFile(state, 'utf8')), previous);
    unavailable = false;
    assert.equal(await check(), 0);
    assert.deepEqual(JSON.parse(await readFile(state, 'utf8')), { [news]: previous[news] });
    assert.equal(await check(), 0);
  });

  it('fingerprints readable text while ignoring script changes', () => {
    const first =
      '<html><head><meta name="description" content="Pool coding agents"><link rel="canonical" href="https://vapor.town/"></head><body><h1>Vapor</h1><script>window.__BUILD="a"</script></body></html>';
    const second =
      '<html><head><meta name="description" content="Pool coding agents"><link rel="canonical" href="https://vapor.town/"></head><body><h1>Vapor</h1><script>window.__BUILD="b"</script></body></html>';
    const third =
      '<html><head><meta name="description" content="Updated copy"><link rel="canonical" href="https://vapor.town/"></head><body><h1>Vapor</h1></body></html>';
    assert.equal(readableText(first), readableText(second));
    assert.equal(fingerprint(first), fingerprint(second));
    assert.notEqual(fingerprint(third), fingerprint(first));
    assert.deepEqual(
      changed(
        ['https://vapor.town/', 'https://vapor.town/tools'],
        { 'https://vapor.town/': 'a', 'https://vapor.town/tools': 'b' },
        { 'https://vapor.town/': 'a', 'https://vapor.town/tools': 'c' },
      ),
      ['https://vapor.town/tools'],
    );
  });

  it('verifies key location and posts accepted IndexNow payload', async () => {
    assert.deepEqual(parseArgs(['--dry-run']), { dryRun: true, all: false, state: undefined });
    assert.equal(accepted(200), true);
    assert.equal(accepted(202), true);
    assert.equal(accepted(422), false);

    const posted: Array<{ url: string; body: unknown }> = [];
    const fakeFetch = async (url: string, init?: RequestInit) => {
      if (url === 'https://vapor.town/sitemap.xml') {
        return new Response(
          '<urlset><url><loc>https://vapor.town/</loc></url><url><loc>https://vapor.town/tools</loc></url></urlset>',
          { status: 200 },
        );
      }
      if (url === KEY_LOCATION) {
        return new Response(`${INDEXNOW_KEY}\n`, { status: 200 });
      }
      if (url === ENDPOINT && init?.method === 'POST') {
        posted.push({ url, body: JSON.parse(String(init.body)) });
        return new Response('', { status: 202 });
      }
      return new Response('not found', { status: 404 });
    };

    const logs: string[] = [];
    const code = await run([], fakeFetch as unknown as typeof fetch, (line: string) =>
      logs.push(line),
    );
    assert.equal(code, 0);
    assert.deepEqual(posted, [
      {
        url: ENDPOINT,
        body: payload(['https://vapor.town/', 'https://vapor.town/tools']),
      },
    ]);
    assert.equal((posted[0]?.body as { host: string }).host, HOST);
    assert.ok(logs.includes('indexnow: 202 for 2 pages'));
  });
});
