// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import {
  checkAll,
  ISSUE_TITLE,
  parseTargets,
  probe,
  reportAvailability,
} from '../../../scripts/availability.mjs';
import {
  buildSegmentRequests,
  parseLiftArgs,
  shiftDate,
  summarizeRows,
  validDate,
} from '../../../scripts/search-lift.mjs';
import {
  bingCname,
  bingSite,
  DOMAINS,
  parseArguments,
  register,
  registerBing,
  sitemapsFromRobots,
  validDomain,
  verify,
} from '../../../scripts/search-registration.mjs';
import {
  verifyAllListings,
  verifyClawhubListing,
  verifyMcpRegistryListing,
  verifySkillsShListing,
} from '../../../scripts/verify-listings.mjs';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

describe('consolidated SEO automation suite', () => {
  it('validates config/seo-targets.json domains, availability targets, and listings', async () => {
    const raw = JSON.parse(
      await readFile(new URL('../../../config/seo-targets.json', import.meta.url), 'utf8'),
    );
    assert.deepEqual(DOMAINS, ['vapor.town']);
    const targets = parseTargets(raw);
    assert.ok(targets.some((t: { url: string }) => t.url === 'https://vapor.town/'));
    assert.deepEqual(
      targets.find((t: { url: string }) => t.url === 'https://oh.computer/'),
      { url: 'https://oh.computer/', redirect: 'https://vapor.town/' },
    );
    assert.deepEqual(
      targets.find((t: { url: string }) => t.url === 'https://aicharts.io/gpt-subsidy'),
      {
        url: 'https://aicharts.io/gpt-subsidy',
        redirect: 'https://vapor.town/blog/measuring-ai-subscription-subsidies',
      },
    );
  });

  it('registers Google Search Console and Bing Webmaster Tools sitemaps safely', async () => {
    assert.equal(parseArguments([]).mode, 'plan');
    assert.deepEqual(parseArguments([]).domains, ['vapor.town']);
    assert.equal(validDomain('vapor.town'), true);
    assert.equal(validDomain('http://vapor.town'), false);
    assert.throws(() => parseArguments(['--engine=bing', '--mode=verify']), /no verify mode/);

    const robots = [
      'User-agent: *',
      'Sitemap: https://vapor.town/sitemap.xml',
      'Sitemap: http://vapor.town/insecure.xml',
      'Sitemap: https://evil.test/sitemap.xml',
    ].join('\n');
    assert.deepEqual(sitemapsFromRobots(robots, 'vapor.town'), ['https://vapor.town/sitemap.xml']);

    const googleCalls: string[] = [];
    const googleFetch = async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      googleCalls.push(`${method} ${url}`);
      if (url.endsWith('/sites')) {
        return json({ siteEntry: [{ siteUrl: 'sc-domain:vapor.town', permissionLevel: 'siteOwner' }] });
      }
      if (url === 'https://vapor.town/robots.txt') return new Response(robots, { status: 200 });
      if (method === 'PUT') return json({});
      return json({ error: { message: 'unexpected' } }, 500);
    };
    const [reg] = await register(['vapor.town'], {
      fetchImpl: googleFetch as unknown as typeof fetch,
      token: 'tok',
      dryRun: false,
    });
    assert.equal(reg?.status, 'ok');
    assert.equal(reg?.sitemaps[0]?.status, 'submitted');

    const txt = 'google-site-verification=0Y7vmck088mKwziWpd8oIpzN3cUa5Iv6kyUj-zOkgvw';
    const verifyFetch = async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url.includes('/webResource/')) return json({}, 404);
      if (method === 'POST' && url.endsWith('/token')) return json({ token: txt });
      if (method === 'POST' && url.includes('/webResource?')) {
        return json({ site: { type: 'INET_DOMAIN', identifier: 'vapor.town' }, owners: ['pub@test'] });
      }
      if (method === 'PUT' && url.includes('/webResource/')) return json({});
      return json({}, 500);
    };
    const [ver] = await verify(['vapor.town'], {
      fetchImpl: verifyFetch as unknown as typeof fetch,
      token: 'tok',
      publisher: 'pub@test',
      owner: 'owner@test',
      resolveTxt: async () => [txt],
    });
    assert.equal(ver?.status, 'verified');
    assert.equal(ver?.addedOwner, true);

    assert.deepEqual(bingCname('633b8fd9d3124909c2796aeadba76e3d.vapor.town', 'vapor.town'), {
      name: '633b8fd9d3124909c2796aeadba76e3d.vapor.town',
      label: '633b8fd9d3124909c2796aeadba76e3d',
      value: 'verify.bing.com',
    });
    assert.equal(
      bingSite(
        [
          { Url: 'https://www.vapor.town/', IsVerified: true },
          { Url: 'https://vapor.town/', IsVerified: true },
        ],
        'vapor.town',
      )?.Url,
      'https://vapor.town/',
    );

    const secretKey = 'super-secret-bing-key-12345';
    const bingFetch = async (url: string) => {
      if (url.includes('/GetUserSites')) {
        return json({ d: [{ Url: 'https://vapor.town/', IsVerified: true }] });
      }
      if (url === 'https://vapor.town/robots.txt') return new Response(robots, { status: 200 });
      if (url.includes('/GetFeeds')) return json({ d: [] });
      if (url.includes('/SubmitFeed')) return new Response(`failed for ${secretKey}`, { status: 500 });
      return json({ d: null });
    };
    const [bingRes] = await registerBing(['vapor.town'], {
      fetchImpl: bingFetch as unknown as typeof fetch,
      apiKey: secretKey,
      dryRun: false,
    });
    assert.equal(bingRes?.status, 'failed');
    assert.equal(bingRes?.error?.includes(secretKey), false);
    assert.equal(bingRes?.error?.includes('[key]'), true);
  });

  it('probes direct 200 endpoints, verified redirects, and issue reporting', async () => {
    const routes: Record<string, Response> = {
      'https://vapor.town/': new Response('<!doctype html><title>Vapor</title>', { status: 200 }),
      'https://oh.computer/': new Response(null, {
        status: 308,
        headers: { location: 'https://vapor.town/' },
      }),
    };
    const fakeFetch = async (url: string) => routes[url]?.clone() ?? new Response('', { status: 404 });
    const results = await checkAll(
      [
        { url: 'https://vapor.town/' },
        { url: 'https://oh.computer/', redirect: 'https://vapor.town/' },
      ],
      { fetchImpl: fakeFetch as unknown as typeof fetch, attempts: 1 },
    );
    assert.deepEqual(results.map((r) => r.ok), [true, true]);

    const badRedirect = await probe(
      { url: 'https://oh.computer/' },
      { fetchImpl: fakeFetch as unknown as typeof fetch },
    );
    assert.equal(badRedirect.ok, false);
    assert.match(badRedirect.reason ?? '', /unexpected redirect/);

    const writes: unknown[][] = [];
    const outcome = await reportAvailability({
      read: async () => [],
      write: async (...args: unknown[]) => writes.push(args),
      results: [{ url: 'https://vapor.town/', ok: false, reason: 'HTTP 503' }],
      runUrl: 'https://github.com/vaportown/vaportown/actions/runs/99',
    });
    assert.equal(outcome, 'reported');
    assert.equal((writes[0]?.[2] as { title: string }).title, ISSUE_TITLE);
  });

  it('rejects a missing skill served with HTTP 200 and metadata for a different skill', async () => {
    const path = 'vaportown/cumulus/maintain-content';
    const url = 'https://www.skills.sh/' + path;
    const tag = (value: string) => `<script type="application/ld+json">${value}</script>`;
    const app = { '@type': 'SoftwareApplication', name: 'maintain-content', url };
    const unavailable = '<h1>maintain-content<!-- --> isn’t available in this repository.</h1>';
    const verify = (body: string) => verifySkillsShListing(path, {
      fetchImpl: async () => new Response(body, { status: 200 }),
    });
    for (const body of [
      unavailable + tag('{"@type":"WebSite"}'),
      unavailable + '<!-- ' + tag(JSON.stringify(app)) + ' -->',
      tag('{broken') + unavailable,
      tag(JSON.stringify({ ...app, name: 'another-skill' })),
      tag(JSON.stringify({ ...app, url: 'https://www.skills.sh/other/repo/maintain-content' })),
    ]) assert.equal((await verify(body)).ok, false);
    assert.equal((await verify(tag('{broken') + tag(JSON.stringify(app)))).ok, true);
  });

  it('verifies the publisher, slug and published file at the version it inspected', async () => {
    const listing = { owner: 'vaportown', slug: 'vlint', sourceUrl: 'https://example.com/skill' };
    const api = 'https://clawhub.ai/api/v1/skills/vlint';
    const version = '1.2.3';
    const run = (owner: string, slug: string, text = 'source') => verifyClawhubListing(listing, {
      fetchImpl: async (input: string | URL | Request) => {
        const url = String(input);
        if (url === api + '?ownerHandle=vaportown') {
          return json({ owner: { handle: owner }, skill: { slug }, latestVersion: { version } });
        }
        if (url === 'https://clawhub.ai/vaportown/skills/vlint') return new Response('vlint');
        if (url === listing.sourceUrl) return new Response('source');
        if (url === api + '/file?path=SKILL.md&version=1.2.3&ownerHandle=vaportown') return new Response(text);
        throw new Error(url);
      },
    });
    assert.equal((await run('someone', 'vlint')).ok, false);
    assert.equal((await run('vaportown', 'different')).ok, false);
    assert.equal((await run('vaportown', 'vlint', 'source\n')).ok, false);
    assert.equal((await run('vaportown', 'vlint')).ok, true);
  });

  it('keeps the other results when a listing times out or serves invalid JSON', async () => {
    const results = await verifyAllListings({
      skillsSh: ['vaportown/vlint/vlint'],
      clawhub: [{ owner: 'vaportown', slug: 'vlint' }, { owner: 'vaportown', slug: 'vapor-music' }],
    }, {
      fetchImpl: async (input: string | URL | Request) => {
        const url = String(input);
        if (url.includes('skills.sh/')) {
          return new Response(`<script type="application/ld+json">{"@type":"SoftwareApplication","name":"vlint","url":"${url}"}</script>`);
        }
        if (url.includes('vapor-music')) throw new DOMException('Interrupted', 'TimeoutError');
        return new Response('<html>error</html>');
      },
    });
    assert.deepEqual(results.map(({ target, ok }) => [target, ok]), [
      ['vaportown/vlint/vlint', true], ['vaportown/vlint', false], ['vaportown/vapor-music', false],
    ]);
  });

  it('verifies skills.sh, ClawHub, and Official MCP Registry public readbacks', async () => {
    const fakeFetch = async (url: string) => {
      if (url === 'https://www.skills.sh/vaportown/vaportown/vapor') {
        return new Response(
          `<!doctype html><script type="application/ld+json">{"@type":"SoftwareApplication","name":"vapor","url":"${url}"}</script>`,
          { status: 200 },
        );
      }
      if (url === 'https://clawhub.ai/api/v1/skills/vapor?ownerHandle=hraness') {
        return json({ skill: { slug: 'vapor' }, owner: { handle: 'hraness' }, latestVersion: { version: '0.1.0' } });
      }
      if (url === 'https://clawhub.ai/hraness/skills/vapor') {
        return new Response('<!doctype html><h1>Vapor</h1>', { status: 200 });
      }
      if (url.startsWith('https://registry.modelcontextprotocol.io/v0.1/servers?search=')) {
        return json({
          servers: [
            {
              server: {
                name: 'io.github.vaportown/vapor-browser',
                version: '0.7.1',
                websiteUrl: 'https://vapor.town/browser',
                repository: { url: 'https://github.com/vaportown/vapor-browser', source: 'github' },
              },
              _meta: {
                'io.modelcontextprotocol.registry/official': {
                  status: 'active',
                  isLatest: true,
                },
              },
            },
          ],
        });
      }
      return new Response('not found', { status: 404 });
    };

    const skillsRes = await verifySkillsShListing('vaportown/vaportown/vapor', {
      fetchImpl: fakeFetch as unknown as typeof fetch,
    });
    assert.equal(skillsRes.ok, true);

    const clawRes = await verifyClawhubListing(
      { owner: 'hraness', slug: 'vapor' },
      { fetchImpl: fakeFetch as unknown as typeof fetch },
    );
    assert.equal(clawRes.ok, true);
    assert.equal(clawRes.version, '0.1.0');

    const mcpRes = await verifyMcpRegistryListing(
      {
        name: 'io.github.vaportown/vapor-browser',
        websiteUrl: 'https://vapor.town/browser',
        repositoryUrl: 'https://github.com/vaportown/vapor-browser',
      },
      { fetchImpl: fakeFetch as unknown as typeof fetch },
    );
    assert.equal(mcpRes.ok, true);
    assert.equal(mcpRes.version, '0.7.1');

    const all = await verifyAllListings(
      {
        skillsSh: ['vaportown/vaportown/vapor'],
        clawhub: [{ owner: 'hraness', slug: 'vapor' }],
        mcpRegistry: [
          {
            name: 'io.github.vaportown/vapor-browser',
            websiteUrl: 'https://vapor.town/browser',
            repositoryUrl: 'https://github.com/vaportown/vapor-browser',
          },
        ],
      },
      { fetchImpl: fakeFetch as unknown as typeof fetch },
    );
    assert.equal(all.every((r) => r.ok), true);
  });

  it('builds Search Console segment requests and summarizes weighted CTR and position', () => {
    assert.equal(validDate('2026-12-07'), true);
    assert.equal(validDate('2026-02-30'), false);
    assert.equal(shiftDate('2026-12-07', -7), '2026-11-30');
    assert.deepEqual(parseLiftArgs(['--days=14', '--pages', '--queries']), {
      days: 14,
      lagDays: 3,
      includePages: true,
      includeQueries: true,
      json: false,
    });

    const reqs = buildSegmentRequests({
      domain: 'vapor.town',
      brandRegex: '(?i)(vapor)',
      days: 7,
      lagDays: 3,
      now: new Date('2026-12-07T18:00:00Z'),
    });
    assert.deepEqual(
      reqs.map((r) => r.segment),
      ['all', 'brand', 'nonbrand'],
    );
    assert.equal(
      reqs[2]?.body.dimensionFilterGroups?.[0]?.filters?.[0]?.operator,
      'excludingRegex',
    );

    const summary = summarizeRows(
      [
        { date: '2026-12-03', clicks: 10, impressions: 100, position: 4 },
        { date: '2026-12-04', clicks: 20, impressions: 300, position: 8 },
      ],
      '2026-12-03',
      '2026-12-04',
    );
    assert.equal(summary.status, 'complete');
    assert.equal(summary.metrics.clicks, 30);
    assert.equal(summary.metrics.impressions, 400);
    assert.equal(summary.metrics.ctr, 30 / 400);
    assert.equal(summary.metrics.position, (100 * 4 + 300 * 8) / 400);
  });
});
