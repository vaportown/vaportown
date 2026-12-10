#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Registers Vapor domains in Google Search Console and Bing Webmaster Tools
// and submits every HTTPS sitemap declared in robots.txt.
//
//   node scripts/search-registration.mjs                         plan: read-only report (default)
//   node scripts/search-registration.mjs --mode=register         add properties and submit sitemaps
//   node scripts/search-registration.mjs --mode=verify           local: prove Google DNS TXT ownership
//   node scripts/search-registration.mjs --engine=bing --mode=register
//   node scripts/search-registration.mjs --domain=vapor.town

import { execFile } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const execute = promisify(execFile);
const WEBMASTERS = 'https://www.googleapis.com/webmasters/v3';
const VERIFICATION = 'https://www.googleapis.com/siteVerification/v1';
const SCOPES = Object.freeze({
  register: ['https://www.googleapis.com/auth/webmasters'],
  verify: [
    'https://www.googleapis.com/auth/webmasters',
    'https://www.googleapis.com/auth/siteverification',
  ],
});
const BING = 'https://ssl.bing.com/webmaster/api.svc/json';
const BING_CNAME_TARGET = 'verify.bing.com';
const ENGINES = Object.freeze(['google', 'bing']);
const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const MAX_SITEMAPS = 20;
const DEFAULT_PUBLISHER = 'gsc-publisher@hraness-accounts.iam.gserviceaccount.com';

function loadDefaultDomains() {
  const raw = JSON.parse(
    readFileSync(new URL('../config/seo-targets.json', import.meta.url), 'utf8'),
  );
  if (!Array.isArray(raw?.domains) || raw.domains.length === 0) {
    throw new Error('config/seo-targets.json must declare at least one domain');
  }
  return Object.freeze(raw.domains.map((d) => String(d).toLowerCase()));
}

export const DOMAINS = loadDefaultDomains();

export function validDomain(value) {
  return typeof value === 'string' && DOMAIN_RE.test(value);
}

export const property = (domain) => `sc-domain:${domain}`;

export function sitemapsFromRobots(text, domain) {
  const found = [];
  for (const line of String(text).split(/\r?\n/)) {
    const match = /^\s*sitemap\s*:\s*(\S+)\s*$/i.exec(line);
    if (!match) continue;
    let url;
    try {
      url = new URL(match[1]);
    } catch {
      continue;
    }
    const host = url.hostname.toLowerCase();
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      (host !== domain && !host.endsWith(`.${domain}`))
    ) {
      continue;
    }
    if (!found.includes(url.href)) found.push(url.href);
  }
  return found.slice(0, MAX_SITEMAPS);
}

async function googleCall(fetchImpl, token, method, url, body) {
  const response = await fetchImpl(url, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  if (!response.ok) {
    let reason = text.slice(0, 300);
    try {
      reason = JSON.parse(text).error?.message ?? reason;
    } catch {}
    const error = new Error(`${method} ${url.replace(/\?.*$/, '')} -> ${response.status}: ${reason}`);
    error.status = response.status;
    throw error;
  }
  return text ? JSON.parse(text) : {};
}

export async function ownedProperties({ fetchImpl = fetch, token }) {
  const { siteEntry = [] } = await googleCall(fetchImpl, token, 'GET', `${WEBMASTERS}/sites`);
  return new Map(siteEntry.map((entry) => [entry.siteUrl, entry.permissionLevel]));
}

export async function readSitemaps(domain, { fetchImpl = fetch } = {}) {
  const response = await fetchImpl(`https://${domain}/robots.txt`, { redirect: 'follow' });
  if (!response.ok) return [];
  return sitemapsFromRobots(await response.text(), domain);
}

export async function register(domains, { fetchImpl = fetch, token, dryRun = false }) {
  const listed = await ownedProperties({ fetchImpl, token });
  const results = [];
  for (const domain of domains) {
    const site = property(domain);
    const result = {
      domain,
      property: site,
      permission: listed.get(site) ?? null,
      sitemaps: [],
      status: dryRun ? 'planned' : 'ok',
    };
    results.push(result);
    try {
      result.sitemaps = (await readSitemaps(domain, { fetchImpl })).map((url) => ({
        url,
        status: 'planned',
      }));
      if (dryRun) continue;
      try {
        await googleCall(fetchImpl, token, 'PUT', `${WEBMASTERS}/sites/${encodeURIComponent(site)}`);
      } catch (error) {
        if (error.status !== 403) throw error;
        result.status = 'needs_verification';
        continue;
      }
      if (!result.sitemaps.length) result.status = 'no_sitemap';
      for (const sitemap of result.sitemaps) {
        await googleCall(
          fetchImpl,
          token,
          'PUT',
          `${WEBMASTERS}/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(sitemap.url)}`,
        );
        sitemap.status = 'submitted';
      }
    } catch (error) {
      result.status = 'failed';
      result.error = error.message;
    }
  }
  return results;
}

const scrub = (text, secret) => (secret ? String(text).replaceAll(secret, '[key]') : String(text));
const canonicalUrl = (value) => {
  try {
    return new URL(value).href;
  } catch {
    return null;
  }
};

async function bingCall(fetchImpl, apiKey, method, { query = {}, body } = {}) {
  const url = new URL(`${BING}/${method}`);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  url.searchParams.set('apikey', apiKey);
  const response = await fetchImpl(
    url.href,
    body
      ? {
          method: 'POST',
          headers: { 'content-type': 'application/json; charset=utf-8' },
          body: JSON.stringify(body),
        }
      : { method: 'GET' },
  );
  const text = await response.text();
  if (!response.ok) {
    let reason = text;
    try {
      const parsed = JSON.parse(text);
      reason = parsed.Message ?? parsed.message ?? text;
    } catch {}
    const error = new Error(`Bing ${method} -> ${response.status}: ${scrub(reason, apiKey).slice(0, 300)}`);
    error.status = response.status;
    throw error;
  }
  try {
    return text ? (JSON.parse(text).d ?? null) : null;
  } catch {
    throw new Error(`Bing ${method} returned a reply that is not JSON`);
  }
}

export function bingSite(sites, domain) {
  const host = (site) => {
    try {
      return new URL(site?.Url).hostname.toLowerCase();
    } catch {
      return null;
    }
  };
  const rank = (site) => (site.IsVerified === true ? 0 : 2) + (host(site) === domain ? 0 : 1);
  return (
    (Array.isArray(sites) ? sites : [])
      .filter((site) => [domain, `www.${domain}`].includes(host(site)))
      .sort((a, b) => rank(a) - rank(b))[0] ?? null
  );
}

const sameOrigin = (a, b) => {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
};

export function bingCname(code, domain) {
  const value = String(code ?? '').toLowerCase();
  const label = value.endsWith(`.${domain}`) ? value.slice(0, -domain.length - 1) : value;
  return /^[0-9a-f]{32}$/.test(label)
    ? { name: `${label}.${domain}`, label, value: BING_CNAME_TARGET }
    : null;
}

export async function registerBing(
  domains,
  { fetchImpl = fetch, apiKey, dryRun = false, known = DOMAINS },
) {
  let sites = await bingCall(fetchImpl, apiKey, 'GetUserSites');
  const anchored =
    known.some((domain) => bingSite(sites, domain)?.IsVerified === true) ||
    (Array.isArray(sites) && sites.some((s) => s?.IsVerified === true));
  const results = [];
  for (const domain of domains) {
    const result = {
      domain,
      site: null,
      verified: false,
      sitemaps: [],
      status: dryRun ? 'planned' : 'ok',
    };
    results.push(result);
    try {
      result.sitemaps = (await readSitemaps(domain, { fetchImpl })).map((url) => ({
        url,
        status: 'planned',
      }));
      let site = bingSite(sites, domain);
      if (!site && !dryRun) {
        if (!anchored) {
          throw new Error(
            'Bing lists no verified domains on this account; refusing to add unanchored domains',
          );
        }
        await bingCall(fetchImpl, apiKey, 'AddSite', { body: { siteUrl: `https://${domain}/` } });
        sites = await bingCall(fetchImpl, apiKey, 'GetUserSites');
        site = bingSite(sites, domain);
        if (!site) throw new Error('Bing lists no site for the domain after AddSite');
        result.added = true;
      }
      if (!site) continue;
      result.site = site.Url;
      result.verified = site.IsVerified === true;
      if (!result.verified && !dryRun) {
        result.verified =
          (await bingCall(fetchImpl, apiKey, 'VerifySite', { body: { siteUrl: site.Url } })) ===
          true;
      }
      if (!result.verified) {
        result.status = 'needs_verification';
        const cname = bingCname(site.DnsVerificationCode, domain);
        if (cname) result.cname = cname;
        else result.dnsVerificationCode = site.DnsVerificationCode ?? null;
        continue;
      }
      const feeds = await bingCall(fetchImpl, apiKey, 'GetFeeds', {
        query: { siteUrl: site.Url },
      });
      const listed = new Set(
        (Array.isArray(feeds) ? feeds : []).map((feed) => canonicalUrl(feed?.Url)),
      );
      for (const sitemap of result.sitemaps) {
        if (listed.has(sitemap.url)) sitemap.status = 'listed';
        else if (!sameOrigin(sitemap.url, site.Url)) sitemap.status = 'other_origin';
      }
      if (!result.sitemaps.length) result.status = 'no_sitemap';
      if (dryRun) continue;
      for (const sitemap of result.sitemaps) {
        if (sitemap.status !== 'planned') continue;
        await bingCall(fetchImpl, apiKey, 'SubmitFeed', {
          body: { siteUrl: site.Url, feedUrl: sitemap.url },
        });
        sitemap.status = 'submitted';
      }
    } catch (error) {
      result.status = 'failed';
      result.error = scrub(error.message, apiKey);
    }
  }
  return results;
}

export async function verify(
  domains,
  {
    fetchImpl = fetch,
    token,
    owner,
    publisher,
    resolveTxt = publicTxt,
    wait = (ms) => new Promise((done) => setTimeout(done, ms)),
    attempts = 3,
  },
) {
  const same = (a, b) =>
    typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
  const results = [];
  for (const domain of domains) {
    const result = { domain, property: property(domain), status: 'verified' };
    results.push(result);
    try {
      let resource = null;
      try {
        resource = await googleCall(
          fetchImpl,
          token,
          'GET',
          `${VERIFICATION}/webResource/${encodeURIComponent(`dns://${domain}`)}`,
        );
      } catch (error) {
        if (error.status !== 404 && error.status !== 403) throw error;
      }
      if (resource && (!publisher || (resource.owners ?? []).some((o) => same(o, publisher)))) {
        result.status = 'already_owner';
      } else {
        const { token: record } = await googleCall(fetchImpl, token, 'POST', `${VERIFICATION}/token`, {
          site: { type: 'INET_DOMAIN', identifier: domain },
          verificationMethod: 'DNS_TXT',
        });
        if (!/^google-site-verification=[A-Za-z0-9_-]{20,100}$/.test(record ?? '')) {
          throw new Error('Unexpected verification token');
        }
        result.txt = record;
        let visible = false;
        for (let i = 0; i < attempts && !visible; i++) {
          visible = (await resolveTxt(domain)).includes(record);
          if (!visible && i + 1 < attempts) await wait(5_000);
        }
        if (!visible) {
          throw new Error(
            `Add apex TXT record "${record}" to ${domain} DNS (Cloudflare), then re-run --mode=verify`,
          );
        }
        resource = await googleCall(
          fetchImpl,
          token,
          'POST',
          `${VERIFICATION}/webResource?verificationMethod=DNS_TXT`,
          { site: { type: 'INET_DOMAIN', identifier: domain } },
        );
      }
      if (owner && !(resource.owners ?? []).some((o) => same(o, owner))) {
        await googleCall(
          fetchImpl,
          token,
          'PUT',
          `${VERIFICATION}/webResource/${encodeURIComponent(`dns://${domain}`)}`,
          { site: resource.site, owners: [...(resource.owners ?? []), owner] },
        );
        result.addedOwner = true;
      }
    } catch (error) {
      result.status = 'failed';
      result.error = error.message;
    }
  }
  return results;
}

async function publicTxt(domain) {
  const resolver = new Resolver();
  resolver.setServers(['1.1.1.1', '8.8.8.8']);
  try {
    return (await resolver.resolveTxt(domain)).map((parts) => parts.join(''));
  } catch {
    return [];
  }
}

async function localGoogleToken(serviceAccount, scopes) {
  const { stdout } = await execute('gcloud', ['auth', 'print-access-token']);
  const response = await fetch(
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(serviceAccount)}:generateAccessToken`,
    {
      method: 'POST',
      headers: { authorization: `Bearer ${stdout.trim()}`, 'content-type': 'application/json' },
      body: JSON.stringify({ scope: scopes, lifetime: '900s' }),
    },
  );
  if (!response.ok) {
    throw new Error(
      `Impersonating Search Console service account failed (${response.status}); ensure gcloud login holds roles/iam.serviceAccountTokenCreator`,
    );
  }
  return (await response.json()).accessToken;
}

async function localGcloudAccount() {
  const { stdout } = await execute('gcloud', ['config', 'get-value', 'account']);
  const account = stdout.trim();
  return account.includes('@') ? account : null;
}

export function parseArguments(argv) {
  const options = { mode: 'plan', engine: 'google', domains: [] };
  for (const argument of argv) {
    const [key, value] = argument.split(/=(.*)/s);
    if (key === '--mode' && ['plan', 'register', 'verify'].includes(value)) options.mode = value;
    else if (key === '--engine' && ENGINES.includes(value)) options.engine = value;
    else if (key === '--domain' && validDomain(value?.toLowerCase())) {
      options.domains.push(value.toLowerCase());
    } else {
      throw new Error(
        `Unexpected argument: ${argument}. Use --mode=plan|register|verify [--engine=google|bing] [--domain=example.com]`,
      );
    }
  }
  if (options.engine === 'bing' && options.mode === 'verify') {
    throw new Error(
      'Bing has no verify mode; run --engine=bing --mode=register to add the site or report its CNAME',
    );
  }
  if (!options.domains.length) options.domains = [...DOMAINS];
  return options;
}

async function main() {
  const { mode, engine, domains } = parseArguments(process.argv.slice(2));
  if (engine === 'bing') {
    const apiKey = process.env.BING_WEBMASTER_API_KEY;
    if (!apiKey) throw new Error('BING_WEBMASTER_API_KEY is not set');
    const results = await registerBing(domains, { apiKey, dryRun: mode === 'plan' });
    console.log(JSON.stringify({ mode, engine, results }, null, 2));
    if (results.some((r) => !['ok', 'planned', 'no_sitemap'].includes(r.status))) {
      process.exitCode = 1;
    }
    return;
  }

  const serviceAccount = process.env.GSC_PUBLISHER_SERVICE_ACCOUNT || DEFAULT_PUBLISHER;
  const scopes = mode === 'verify' ? SCOPES.verify : SCOPES.register;
  const token = process.env.GSC_ACCESS_TOKEN || (await localGoogleToken(serviceAccount, scopes));
  const results =
    mode === 'verify'
      ? await verify(domains, {
          token,
          publisher: serviceAccount,
          owner: await localGcloudAccount(),
        })
      : await register(domains, { token, dryRun: mode === 'plan' });
  console.log(JSON.stringify({ mode, engine, results }, null, 2));
  if (
    results.some(
      (r) => !['ok', 'planned', 'verified', 'already_owner', 'no_sitemap'].includes(r.status),
    )
  ) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
