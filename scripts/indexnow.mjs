#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Notifies IndexNow (Bing, Yandex, Naver, Seznam) when vapor.town pages change.
//
//   node scripts/indexnow.mjs                      submit every page in the live sitemap
//   node scripts/indexnow.mjs --state FILE         submit pages whose readable text changed since FILE
//   node scripts/indexnow.mjs --state FILE --all   submit every page and record fingerprints in FILE
//   node scripts/indexnow.mjs --dry-run ...        print payload without sending or writing FILE

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

export const HOST = 'vapor.town';
export const SITE = `https://${HOST}`;
// Public by design: apps/web/public/<key>.txt serves the same value at https://vapor.town/<key>.txt.
export const INDEXNOW_KEY = 'c4b9e7a1f82d46e0b3519d7c2e6a804f';
export const KEY_LOCATION = `${SITE}/${INDEXNOW_KEY}.txt`;
export const ENDPOINT = 'https://api.indexnow.org/indexnow';
export const MAX_URLS = 10_000;

const unescapeXml = (text) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');

export function isOurs(loc) {
  try {
    const url = new URL(loc);
    return url.protocol === 'https:' && url.host === HOST && !url.username && !url.password;
  } catch {
    return false;
  }
}

const NEWS = SITE + '/news';
const newsSlug = slug => typeof slug === 'string' && slug.length <= 76 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
const inNews = url => /^\/news(?:$|[./])/.test(new URL(url).pathname);
const canonicalNews = url => url === NEWS || (url.startsWith(NEWS + '/') && newsSlug(url.slice(NEWS.length + 1)));

function bounded(urls) {
  if (urls.length > MAX_URLS) {
    throw new Error(`IndexNow takes ${MAX_URLS} addresses at a time; the sitemap has ${urls.length}.`);
  }
  return urls;
}

export function urlsToSubmit(xml) {
  const listed = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(([, entry]) => {
    const loc = entry.match(/<loc>\s*([^<\s]+)\s*<\/loc>/)?.[1];
    return loc ? [unescapeXml(loc)] : [];
  });
  if (!listed.length) throw new Error('The sitemap lists no pages.');
  const foreign = listed.find((loc) => !isOurs(loc));
  if (foreign) throw new Error(`The sitemap names an address outside ${SITE}/: ${foreign}`);
  return bounded([...new Set(listed.filter(url => !inNews(url) || canonicalNews(url)))]);
}

// A cached sitemap can contain an older edition, Markdown twins, and feeds.
// Use the public archive for the list of current stories without reading drafts.
function includeNews(urls, archive) {
  if (!Array.isArray(archive?.topics)) throw new Error('Missing published News archive.');
  const stories = new Set([NEWS]);
  for (const topic of archive.topics) {
    const slug = topic?.slug;
    if (!newsSlug(slug) || stories.has(NEWS + '/' + slug)) {
      throw new Error('Invalid or duplicate News story.');
    }
    stories.add(NEWS + '/' + slug);
  }
  return bounded([...urls.filter(url => !inNews(url)), ...stories]);
}

export function readableText(html) {
  const head = html.match(/<meta\s[^>]*name="description"[^>]*>|<link\s[^>]*rel="canonical"[^>]*>/gi) ?? [];
  const body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return `${head.join(' ')}\n${unescapeXml(body).split(/\s+/).filter(Boolean).join(' ')}`;
}

export const fingerprint = (html) => createHash('sha256').update(readableText(html)).digest('hex');

export const changed = (urls, previous, current) =>
  previous ? urls.filter((url) => previous[url] !== current[url]) : [...urls];

export const payload = (urlList) => ({
  host: HOST,
  key: INDEXNOW_KEY,
  keyLocation: KEY_LOCATION,
  urlList,
});

export const accepted = (status) => status === 200 || status === 202;

export function parseArgs(args) {
  const options = { dryRun: false, all: false, state: undefined };
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--all') options.all = true;
    else if (arg === '--state') {
      const next = args[++index];
      if (!next || next.startsWith('--')) throw new Error('--state needs a file');
      options.state = next;
    } else throw new Error(`Unknown argument ${arg}`);
  }
  if (options.all && !options.state) {
    throw new Error('--all goes with --state; without it every page is submitted anyway.');
  }
  return options;
}

export async function run(args, fetcher = fetch, log = console.log) {
  const options = parseArgs(args);
  const get = async (url) => {
    const response = await fetcher(url, {
      headers: { 'user-agent': 'vaportown-indexnow' },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return response.text();
  };

  let urls = urlsToSubmit(await get(`${SITE}/sitemap.xml`));
  if (urls.includes(NEWS)) urls = includeNews(urls, JSON.parse(await get(NEWS + '.json')));
  const current = {};
  if (options.state) {
    for (const url of urls) current[url] = fingerprint(await get(url));
    let previous;
    if (!options.all) {
      try {
        previous = JSON.parse(await readFile(options.state, 'utf8'));
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    urls = changed(urls, previous, current);
  }

  const pages = `${urls.length} page${urls.length === 1 ? '' : 's'}`;
  if (options.dryRun) {
    log(JSON.stringify(payload(urls), null, 2));
    log(`indexnow: dry run, ${pages}; nothing sent`);
    return 0;
  }

  if (urls.length) {
    if ((await get(KEY_LOCATION)).trim() !== INDEXNOW_KEY) {
      throw new Error(`${KEY_LOCATION} does not serve the key. Deploy the site first.`);
    }
    const response = await fetcher(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload(urls)),
      signal: AbortSignal.timeout(30_000),
    });
    log(`indexnow: ${response.status} for ${pages}`);
    if (!accepted(response.status)) return 1;
  } else {
    log('indexnow: no page changed; nothing sent');
  }

  if (options.state) {
    await mkdir(dirname(options.state), { recursive: true });
    await writeFile(options.state, `${JSON.stringify(current, Object.keys(current).sort(), 1)}\n`);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run(process.argv.slice(2));
}
