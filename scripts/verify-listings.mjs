#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Verifies public off-site skill and MCP registry listings for Vapor without credentials:
//   - skills.sh (canonical URL + SoftwareApplication JSON-LD)
//   - clawhub.ai (API record + public HTTP 200 skill page)
//   - Official MCP Registry (active isLatest server entry matching websiteUrl & repository)

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const SKILLS_SH_ORIGIN = 'https://www.skills.sh';
const CLAWHUB_ORIGIN = 'https://clawhub.ai';
const MCP_REGISTRY_ORIGIN = 'https://registry.modelcontextprotocol.io';

export async function verifySkillsShListing(skillPath, { fetchImpl = fetch } = {}) {
  const url = `${SKILLS_SH_ORIGIN}/${skillPath}`;
  const response = await fetchImpl(url, {
    redirect: 'follow',
    headers: { accept: 'text/html' },
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status !== 200) {
    return { channel: 'skills.sh', target: skillPath, url, ok: false, reason: `HTTP ${response.status}` };
  }
  const html = await response.text();
  const hasJsonLd = /application\/ld\+json/i.test(html) && /SoftwareApplication/i.test(html);
  const skillName = skillPath.split('/').at(-1);
  if (!hasJsonLd && !html.includes(skillName)) {
    return {
      channel: 'skills.sh',
      target: skillPath,
      url,
      ok: false,
      reason: 'Missing SoftwareApplication metadata or skill title',
    };
  }
  return { channel: 'skills.sh', target: skillPath, url, ok: true };
}

export async function verifyClawhubListing({ owner, slug }, { fetchImpl = fetch } = {}) {
  const apiUrl = `${CLAWHUB_ORIGIN}/api/v1/skills/${encodeURIComponent(slug)}`;
  const pageUrl = `${CLAWHUB_ORIGIN}/${encodeURIComponent(owner)}/skills/${encodeURIComponent(slug)}`;
  const apiResp = await fetchImpl(apiUrl, {
    redirect: 'error',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (apiResp.status !== 200) {
    return { channel: 'clawhub', target: `${owner}/${slug}`, url: pageUrl, ok: false, reason: `API HTTP ${apiResp.status}` };
  }
  const data = JSON.parse(await apiResp.text());
  if (data?.owner?.handle !== owner || !data?.latestVersion?.version) {
    return {
      channel: 'clawhub',
      target: `${owner}/${slug}`,
      url: pageUrl,
      ok: false,
      reason: 'Unexpected owner handle or missing published version',
    };
  }
  const pageResp = await fetchImpl(pageUrl, {
    redirect: 'follow',
    headers: { accept: 'text/html' },
    signal: AbortSignal.timeout(15_000),
  });
  if (pageResp.status !== 200) {
    return {
      channel: 'clawhub',
      target: `${owner}/${slug}`,
      url: pageUrl,
      ok: false,
      reason: `Page HTTP ${pageResp.status}`,
    };
  }
  return {
    channel: 'clawhub',
    target: `${owner}/${slug}`,
    url: pageUrl,
    version: data.latestVersion.version,
    ok: true,
  };
}

export async function verifyMcpRegistryListing(
  { name, websiteUrl, repositoryUrl },
  { fetchImpl = fetch } = {},
) {
  const searchUrl = `${MCP_REGISTRY_ORIGIN}/v0.1/servers?search=${encodeURIComponent(name)}&limit=50`;
  const response = await fetchImpl(searchUrl, {
    redirect: 'error',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status !== 200) {
    return { channel: 'mcp-registry', target: name, url: searchUrl, ok: false, reason: `HTTP ${response.status}` };
  }
  const payload = JSON.parse(await response.text());
  const matches = (payload?.servers ?? []).filter((entry) => entry?.server?.name === name);
  const active = matches.find((entry) => {
    const meta = entry?._meta?.['io.modelcontextprotocol.registry/official'];
    return meta?.status === 'active' && meta?.isLatest === true;
  });
  if (!active) {
    return {
      channel: 'mcp-registry',
      target: name,
      url: searchUrl,
      ok: false,
      reason: 'No active latest entry found in Official MCP Registry',
    };
  }
  if (
    (websiteUrl && active.server.websiteUrl !== websiteUrl) ||
    (repositoryUrl && active.server.repository?.url !== repositoryUrl)
  ) {
    return {
      channel: 'mcp-registry',
      target: name,
      url: searchUrl,
      ok: false,
      reason: 'Listed websiteUrl or repository.url differs from config',
    };
  }
  const version = active.server.version;
  return {
    channel: 'mcp-registry',
    target: name,
    version,
    url: `${MCP_REGISTRY_ORIGIN}/v0.1/servers/${encodeURIComponent(name)}/versions/${version}`,
    ok: true,
  };
}

export async function verifyAllListings(listings, { fetchImpl = fetch } = {}) {
  const tasks = [
    ...(listings.skillsSh ?? []).map((p) => verifySkillsShListing(p, { fetchImpl })),
    ...(listings.clawhub ?? []).map((c) => verifyClawhubListing(c, { fetchImpl })),
    ...(listings.mcpRegistry ?? []).map((m) => verifyMcpRegistryListing(m, { fetchImpl })),
  ];
  return Promise.all(tasks);
}

async function main(args) {
  const asJson = args.includes('--json');
  const config = JSON.parse(
    await readFile(new URL('../config/seo-targets.json', import.meta.url), 'utf8'),
  );
  const results = await verifyAllListings(config.listings ?? {});
  if (asJson) {
    console.log(JSON.stringify({ results }, null, 2));
  } else {
    for (const r of results) {
      const ver = r.version ? ` (${r.version})` : '';
      console.log(`${r.ok ? 'pass' : 'FAIL'} [${r.channel}] ${r.target}${ver} -> ${r.url}${r.ok ? '' : ` (${r.reason})`}`);
    }
  }
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
}
