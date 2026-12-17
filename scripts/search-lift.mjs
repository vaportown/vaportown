#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Queries Google Search Console Search Analytics for sc-domain:vapor.town
// across all, brand, and non-brand search segments.
//
//   node scripts/search-lift.mjs                       28-day summary (all, brand, nonbrand)
//   node scripts/search-lift.mjs --days=84 --pages     include top pages and nonbrand queries
//   node scripts/search-lift.mjs --json                machine-readable JSON output

import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const execute = promisify(execFile);
const DAY_MS = 86_400_000;
const API = 'https://www.googleapis.com/webmasters/v3';
const SEGMENTS = Object.freeze(['all', 'brand', 'nonbrand']);
const DEFAULT_SERVICE_ACCOUNT = 'gsc-publisher@hraness-accounts.iam.gserviceaccount.com';

function loadSeoConfig() {
  return JSON.parse(
    readFileSync(new URL('../config/seo-targets.json', import.meta.url), 'utf8'),
  );
}

export function validDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
  );
}

export function shiftDate(date, days) {
  if (!validDate(date) || !Number.isInteger(days)) throw new Error('Invalid calendar date');
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function pacificDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k).value).join('-');
}

function analyticsEndpoint(siteUrl) {
  return `${API}/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
}

export function buildSegmentRequests({
  domain = 'vapor.town',
  brandRegex,
  days = 28,
  lagDays = 3,
  now = new Date(),
}) {
  const siteUrl = `sc-domain:${domain}`;
  const endDate = shiftDate(pacificDate(now), -lagDays);
  const startDate = shiftDate(endDate, -days + 1);
  return SEGMENTS.map((segment) => ({
    domain,
    siteUrl,
    segment,
    startDate,
    endDate,
    url: analyticsEndpoint(siteUrl),
    body: {
      startDate,
      endDate,
      dimensions: ['date'],
      type: 'web',
      dataState: 'final',
      aggregationType: 'byProperty',
      rowLimit: 25_000,
      ...(segment === 'all'
        ? {}
        : {
            dimensionFilterGroups: [
              {
                groupType: 'and',
                filters: [
                  {
                    dimension: 'query',
                    operator: segment === 'brand' ? 'includingRegex' : 'excludingRegex',
                    expression: brandRegex,
                  },
                ],
              },
            ],
          }),
    },
  }));
}

export function summarizeRows(rows, startDate, endDate) {
  const selected = (rows ?? []).filter((r) => r.date >= startDate && r.date <= endDate);
  const expectedDays = (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS + 1;
  if (!selected.length) {
    return {
      status: 'no_data',
      startDate,
      endDate,
      observedDays: 0,
      expectedDays,
      metrics: { clicks: 0, impressions: 0, ctr: null, position: null },
    };
  }
  const clicks = selected.reduce((sum, r) => sum + r.clicks, 0);
  const impressions = selected.reduce((sum, r) => sum + r.impressions, 0);
  return {
    status: selected.length === expectedDays ? 'complete' : 'partial_data',
    startDate,
    endDate,
    observedDays: selected.length,
    expectedDays,
    metrics: {
      clicks,
      impressions,
      ctr: impressions ? clicks / impressions : null,
      position: impressions
        ? selected.reduce((sum, r) => sum + r.position * r.impressions, 0) / impressions
        : null,
    },
  };
}

async function queryGsc(fetchImpl, token, url, body, timeoutMs) {
  const response = await fetchImpl(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Search Console query failed with HTTP ${response.status}`);
  }
  return JSON.parse(await response.text());
}

async function localGoogleToken(serviceAccount, timeoutMs) {
  const { stdout } = await execute('gcloud', ['auth', 'print-access-token'], { timeout: timeoutMs });
  const response = await fetch(
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(serviceAccount)}:generateAccessToken`,
    {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { authorization: `Bearer ${stdout.trim()}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        scope: ['https://www.googleapis.com/auth/webmasters.readonly'],
        lifetime: '900s',
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Impersonating Search Console service account failed (${response.status})`);
  }
  return (await response.json()).accessToken;
}

export function parseLiftArgs(argv) {
  const opts = { days: 28, lagDays: 3, includePages: false, includeQueries: false, json: false };
  for (const arg of argv) {
    if (arg === '--pages') opts.includePages = true;
    else if (arg === '--queries') opts.includeQueries = true;
    else if (arg === '--json') opts.json = true;
    else if (arg.startsWith('--days=')) {
      const n = Number(arg.slice('--days='.length));
      if (!Number.isInteger(n) || n < 1 || n > 180) throw new Error('--days must be 1..180');
      opts.days = n;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }
  return opts;
}

// Keep credentials inside the client and bind both calls to Google's read-only endpoints.
export async function searchConsoleReader(timeoutMs = 20_000) {
  const { domains: [domain], brandRegex } = loadSeoConfig();
  const serviceAccount =
    process.env.GSC_READER_SERVICE_ACCOUNT ||
    process.env.GSC_PUBLISHER_SERVICE_ACCOUNT ||
    DEFAULT_SERVICE_ACCOUNT;
  const token = process.env.GSC_ACCESS_TOKEN || (await localGoogleToken(serviceAccount, timeoutMs));
  const siteUrl = `sc-domain:${domain}`;
  return {
    domain, brandRegex,
    analytics: body => queryGsc(fetch, token, analyticsEndpoint(siteUrl), body, timeoutMs),
    inspect: inspectionUrl => queryGsc(fetch, token, 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
      { siteUrl, inspectionUrl }, timeoutMs),
  };
}

async function main() {
  const opts = parseLiftArgs(process.argv.slice(2));
  const { domain, brandRegex, analytics } = await searchConsoleReader();
  const requests = buildSegmentRequests({
    domain,
    brandRegex,
    days: opts.days,
    lagDays: opts.lagDays,
  });

  const segments = {};
  for (const req of requests) {
    const data = await analytics(req.body);
    const rows = (data.rows ?? []).map((r) => ({
      date: r.keys[0],
      clicks: r.clicks,
      impressions: r.impressions,
      position: r.position,
    }));
    segments[req.segment] = summarizeRows(rows, req.startDate, req.endDate);
  }

  const report = {
    domain,
    property: `sc-domain:${domain}`,
    windowDays: opts.days,
    segments,
  };

  const { startDate, endDate } = requests[0];
  if (opts.includePages) {
    const data = await analytics({
      startDate,
      endDate,
      dimensions: ['page'],
      type: 'web',
      dataState: 'final',
      rowLimit: 25,
    });
    report.topPages = (data.rows ?? []).map((r) => ({
      page: r.keys[0],
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: r.ctr,
      position: r.position,
    }));
  }
  if (opts.includeQueries) {
    const data = await analytics({
      startDate,
      endDate,
      dimensions: ['query'],
      type: 'web',
      dataState: 'final',
      rowLimit: 25,
      dimensionFilterGroups: [
        {
          groupType: 'and',
          filters: [
            { dimension: 'query', operator: 'excludingRegex', expression: brandRegex },
          ],
        },
      ],
    });
    report.topNonBrandQueries = (data.rows ?? []).map((r) => ({
      query: r.keys[0],
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: r.ctr,
      position: r.position,
    }));
  }

  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
