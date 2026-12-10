#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Probes every live Vapor public URL and predecessor PageRank redirect in config/seo-targets.json.
//
//   node scripts/availability.mjs --dry-run    probe all URLs and print results
//   node scripts/availability.mjs              in GitHub Actions, also manage the status issue

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const REPOSITORY = 'vaportown/vaportown';
const PREFIX = `repos/${REPOSITORY}/`;
export const ISSUE_TITLE = 'Public site availability needs attention';
const MARKER = '<!-- site-availability-status:v1 -->';
const REDIRECT = new Set([301, 302, 303, 307, 308]);
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const need = (condition, message) => {
  if (!condition) throw new Error(message);
};

function httpsUrl(value) {
  const url = new URL(value);
  need(
    url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash,
    `Use a plain HTTPS URL: ${value}`,
  );
  return url.href;
}

async function boundedBody(response, limit = MAX_BODY_BYTES) {
  if (!response.body) return Buffer.alloc(0);
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    const buf = Buffer.from(chunk);
    total += buf.length;
    if (total > limit) {
      await response.body.cancel?.().catch(() => {});
      return Buffer.concat(chunks);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

export function parseTargets(config, extra) {
  const list = config?.availability ?? config?.targets;
  need(
    config?.schemaVersion === 1 && Array.isArray(list) && list.length > 0 && list.length <= 60,
    'Unexpected availability config',
  );
  const targets = list.map(({ url, redirect, ...rest }) => {
    need(Object.keys(rest).length === 0, 'Unexpected availability target field');
    return redirect === undefined
      ? { url: httpsUrl(url) }
      : { url: httpsUrl(url), redirect: httpsUrl(redirect) };
  });
  if (extra) targets.push({ url: httpsUrl(extra) });
  need(new Set(targets.map((t) => t.url)).size === targets.length, 'Duplicate availability target');
  return targets;
}

export async function probe(target, { fetchImpl = fetch, timeout = 15_000 } = {}) {
  let url = target.url;
  let redirected = false;
  try {
    for (let hop = 0; hop <= 5; hop++) {
      const response = await fetchImpl(url, {
        redirect: 'manual',
        cache: 'no-store',
        headers: { 'user-agent': 'vaportown-availability/1', accept: 'text/html,*/*' },
        signal: AbortSignal.timeout(timeout),
      });
      if (REDIRECT.has(response.status)) {
        await response.body?.cancel?.().catch(() => {});
        const next = new URL(response.headers.get('location') ?? '', url);
        if (next.protocol !== 'https:') {
          return { ok: false, reason: `redirects to non-HTTPS ${next.href}` };
        }
        url = next.href;
        redirected = true;
        continue;
      }
      if (response.status !== 200) {
        await response.body?.cancel?.().catch(() => {});
        return { ok: false, reason: `HTTP ${response.status} from ${url}` };
      }
      const body = await boundedBody(response);
      if (body.length === 0) return { ok: false, reason: `empty body from ${url}` };
      if (target.redirect && (!redirected || url !== target.redirect)) {
        return { ok: false, reason: `expected a redirect to ${target.redirect}, ended at ${url}` };
      }
      if (!target.redirect && url !== target.url) {
        return { ok: false, reason: `unexpected redirect to ${url}` };
      }
      return { ok: true };
    }
    return { ok: false, reason: 'too many redirects' };
  } catch (error) {
    return {
      ok: false,
      reason: `${error.name === 'TimeoutError' ? 'timed out' : 'request failed'} (${error.cause?.code ?? error.message})`,
    };
  }
}

export async function checkAll(
  targets,
  { attempts = 3, pause = 10_000, wait = (ms) => new Promise((done) => setTimeout(done, ms)), ...options } = {},
) {
  return Promise.all(
    targets.map(async (target) => {
      let result;
      for (let attempt = 1; attempt <= attempts; attempt++) {
        result = await probe(target, options);
        if (result.ok) break;
        if (attempt < attempts) await wait(pause);
      }
      return { url: target.url, ...result };
    }),
  );
}

export async function reportAvailability({ read, write, results, runUrl }) {
  const issues = await read(`${PREFIX}issues?state=open&per_page=100`);
  need(Array.isArray(issues) && issues.length < 100, 'Cannot inspect open issues');
  const owned = issues.filter(
    (i) =>
      !i.pull_request &&
      i.title === ISSUE_TITLE &&
      i.body?.includes(MARKER) &&
      i.user?.login === 'github-actions[bot]',
  );
  need(owned.length <= 1, 'More than one availability issue is open');
  need(
    /^https:\/\/github\.com\/vaportown\/vaportown\/actions\/runs\/\d+$/.test(runUrl ?? ''),
    'Invalid workflow run link',
  );
  const failed = results.filter((r) => !r.ok);
  if (!failed.length && !owned.length) return 'ok';
  const body = failed.length
    ? `${MARKER}\n\n${failed.length} of ${results.length} public URLs failed after retries:\n\n${failed.map((r) => `- ${r.url}: ${r.reason}`).join('\n')}\n\n${runUrl}\n\nThe list lives in \`config/seo-targets.json\`. This issue closes when every URL passes again.\n`
    : `${MARKER}\n\nAll ${results.length} public URLs pass again.\n\n${runUrl}\n`;
  if (owned.length) {
    await write(`${PREFIX}issues/${owned[0].number}`, 'PATCH', {
      body,
      ...(failed.length ? {} : { state: 'closed', state_reason: 'completed' }),
    });
  } else {
    await write(`${PREFIX}issues`, 'POST', { title: ISSUE_TITLE, body });
  }
  return failed.length ? 'reported' : 'closed';
}

function githubApi(token) {
  need(token, 'GH_TOKEN is required to update availability issues');
  return async (path, method = 'GET', body) => {
    const response = await fetch(`https://api.github.com/${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`GitHub API ${method} ${path} -> ${response.status}`);
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  };
}

async function main(args) {
  const dryRun = args.includes('--dry-run');
  const config = JSON.parse(
    await readFile(new URL('../config/seo-targets.json', import.meta.url), 'utf8'),
  );
  const targets = parseTargets(config, process.env.AVAILABILITY_EXTRA_URL || undefined);
  const results = await checkAll(targets);
  for (const r of results) {
    console.log(`${r.ok ? 'pass' : 'FAIL'} ${r.url}${r.ok ? '' : `: ${r.reason}`}`);
  }
  const failed = results.some((r) => !r.ok);
  if (dryRun || process.env.VAPORTOWN_AVAILABILITY_ISSUES !== 'true') {
    console.log(
      `Availability check complete (${results.length - results.filter((r) => !r.ok).length}/${results.length} passing).`,
    );
  } else {
    need(
      process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === REPOSITORY,
      `Report availability issues only from ${REPOSITORY} Actions`,
    );
    const api = githubApi(process.env.GH_TOKEN);
    const outcome = await reportAvailability({
      read: api,
      write: api,
      results,
      runUrl: `https://github.com/${REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`,
    });
    console.log(`Availability issue: ${outcome}.`);
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
}
