#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Verifies public off-site skill and MCP registry listings for Vapor without credentials:
//   - skills.sh (canonical URL + SoftwareApplication JSON-LD)
//   - clawhub.ai (API record + public HTTP 200 skill page)
//   - Official MCP Registry (active isLatest server entry matching websiteUrl & repository)

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parse } from 'parse5';

// Each skill is listed on skills.sh and on ClawHub. The check compares the copy on ClawHub with the skill on main.
const AGENT_SKILLS = [
  { repo: 'vapor-browser', name: 'vapor-browser' },
  { repo: 'vaportown', name: 'vapor' },
  { repo: 'vapor-trail', name: 'vapor-trail' },
  { repo: 'vlint', name: 'vlint' },
  { repo: 'cumulus', name: 'maintain-content' },
  { repo: 'vapor-music', name: 'vapor-music', folder: 'skill' },
  { repo: 'vaportown', name: 'vapor-design-vocab' },
];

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
  // A missing skill can return 200 and include its own name and URL in the page.
  const skillName = skillPath.split('/').at(-1);
  const nodes = [parse(html)];
  for (const node of nodes) {
    if (node.tagName !== 'script') {
      for (const child of node.childNodes ?? []) nodes.push(child);
      continue;
    }
    if (!node.attrs.some(({ name, value }) => name === 'type' && value.toLowerCase() === 'application/ld+json')) continue;
    let app;
    try {
      app = JSON.parse(node.childNodes.map((child) => child.value).join(''));
    } catch {
      continue;
    }
    if (app?.['@type'] === 'SoftwareApplication' && app.name === skillName && app.url === url) {
      return { channel: 'skills.sh', target: skillPath, url, ok: true };
    }
  }
  return {
    channel: 'skills.sh', target: skillPath, url, ok: false,
    reason: 'No SoftwareApplication entry matches this skill and repository',
  };
}

export async function verifyClawhubListing({ owner, slug, sourceUrl }, { fetchImpl = fetch } = {}) {
  const apiUrl = `${CLAWHUB_ORIGIN}/api/v1/skills/${encodeURIComponent(slug)}`;
  const publisher = 'ownerHandle=' + encodeURIComponent(owner);
  const pageUrl = `${CLAWHUB_ORIGIN}/${encodeURIComponent(owner)}/skills/${encodeURIComponent(slug)}`;
  const apiResp = await fetchImpl(`${apiUrl}?${publisher}`, {
    redirect: 'error',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (apiResp.status !== 200) {
    return { channel: 'clawhub', target: `${owner}/${slug}`, url: pageUrl, ok: false, reason: `API HTTP ${apiResp.status}` };
  }
  const data = JSON.parse(await apiResp.text());
  const version = data?.latestVersion?.version;
  if (data?.owner?.handle !== owner || data?.skill?.slug !== slug || typeof version !== 'string' || !version.trim()) {
    return {
      channel: 'clawhub',
      target: `${owner}/${slug}`,
      url: pageUrl,
      ok: false,
      reason: 'Unexpected owner or skill name, or missing published version',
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
  const result = { channel: 'clawhub', target: `${owner}/${slug}`, url: pageUrl, version };
  if (sourceUrl) {
    const file = `${apiUrl}/file?path=SKILL.md&version=${encodeURIComponent(version)}&${publisher}`;
    const [published, source] = await Promise.all(
      [file, sourceUrl].map((url) => fetchImpl(url, { signal: AbortSignal.timeout(15_000) })),
    );
    if (!published.ok || !source.ok) {
      return { ...result, ok: false, reason: `SKILL.md returned ClawHub ${published.status}, GitHub ${source.status}` };
    }
    if (!Buffer.from(await published.arrayBuffer()).equals(Buffer.from(await source.arrayBuffer()))) {
      return { ...result, ok: false, reason: `SKILL.md differs from ${sourceUrl}` };
    }
  }
  return { ...result, ok: true };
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
  // Preserve the rest of the readback if one registry times out or sends invalid JSON.
  function check(channel, target, request) {
    return request.catch((error) => ({
      channel, target, ok: false,
      reason: error instanceof SyntaxError ? 'Invalid JSON response' : error?.name || 'Request failed',
    }));
  }

  return Promise.all([
    ...(listings.skillsSh ?? []).map((path) =>
      check('skills.sh', path, verifySkillsShListing(path, { fetchImpl }))),
    ...(listings.clawhub ?? []).map((item) =>
      check('clawhub', `${item.owner}/${item.slug}`, verifyClawhubListing(item, { fetchImpl }))),
    ...(listings.mcpRegistry ?? []).map((item) =>
      check('mcp-registry', item.name, verifyMcpRegistryListing(item, { fetchImpl }))),
  ]);
}

async function main(args) {
  const asJson = args.includes('--json');
  const config = JSON.parse(
    await readFile(new URL('../config/seo-targets.json', import.meta.url), 'utf8'),
  );
  const results = await verifyAllListings({
    skillsSh: AGENT_SKILLS.map(({ repo, name }) => `vaportown/${repo}/${name}`),
    clawhub: [
      ...AGENT_SKILLS.map(({ repo, name, folder = `skills/${name}` }) => ({
        owner: 'vaportown',
        slug: name,
        sourceUrl: `https://raw.githubusercontent.com/vaportown/${repo}/main/${folder}/SKILL.md`,
      })),
      ...config.listings.clawhub,
    ],
    mcpRegistry: config.listings.mcpRegistry,
  });
  if (asJson) {
    console.log(JSON.stringify({ results }, null, 2));
  } else {
    for (const r of results) {
      const ver = r.version ? ` (${r.version})` : '';
      const link = r.url ? ' -> ' + r.url : '';
      console.log(`${r.ok ? 'pass' : 'FAIL'} [${r.channel}] ${r.target}${ver}${link}${r.ok ? '' : ` (${r.reason})`}`);
    }
  }
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2));
}
