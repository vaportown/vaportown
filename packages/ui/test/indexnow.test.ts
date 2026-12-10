// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  accepted,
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
