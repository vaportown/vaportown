#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

/**
 * Public-repository hygiene and secret/ID leak verifier for vaportown/vaportown.
 *
 * Checks:
 *  1. No tracked files contain hardcoded Cloudflare API tokens, Stripe secret keys,
 *     private keys, or accidentally committed secret/deploy files (.env, .dev.vars,
 *     wrangler.deploy.jsonc).
 *  2. apps/web/wrangler.jsonc contains no non-placeholder 32-hex Cloudflare Account IDs
 *     or live Cloudflare D1 database IDs.
 *  3. Every `uses:` in `.github/workflows/*.yml` (excluding local `./`) is pinned to a
 *     full 40-hex commit SHA.
 *  4. The license and npm workspace metadata agree on MIT.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

const failures = [];

function fail(file, message, line = null) {
  const loc = line !== null ? `${file}:${line}` : file;
  failures.push(`${loc}: ${message}`);
}

function getTrackedFiles() {
  const out = execFileSync('git', ['ls-files', '-z'], {
    cwd: ROOT,
    encoding: 'buffer',
  });
  return out
    .toString('utf8')
    .split('\0')
    .filter(Boolean);
}

function isLikelyBinary(buf) {
  const limit = Math.min(buf.length, 8192);
  for (let i = 0; i < limit; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function lineNumberAt(content, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

// Build patterns without embedding literal secret prefixes that would trigger self-matches.
const SECRET_RULES = [
  {
    name: 'Stripe live secret key',
    regex: new RegExp('\\b' + 'sk' + '_live_[A-Za-z0-9]{16,}\\b', 'g'),
  },
  {
    name: 'Stripe restricted live key',
    regex: new RegExp('\\b' + 'rk' + '_live_[A-Za-z0-9]{16,}\\b', 'g'),
  },
  {
    name: 'Stripe webhook secret',
    regex: new RegExp('\\b' + 'whsec' + '_[A-Za-z0-9]{16,}\\b', 'g'),
  },
  {
    name: 'PEM private key block',
    regex: new RegExp('-----BEGIN ' + '(?:[A-Z0-9 ]+ )?PRIVATE KEY-----', 'g'),
  },
  {
    name: 'Cloudflare API token assignment',
    regex: new RegExp(
      '(?:CLOUDFLARE_API_TOKEN|CF_API_TOKEN)\\s*[:=]\\s*[\'"]?([A-Za-z0-9_\\-]{32,})[\'"]?',
      'g',
    ),
    validateMatch(match) {
      const val = match[1] ?? '';
      return !/^(?:your[_-]|replace[_-]|placeholder|dummy|example|test|dev[_-]|\$)/i.test(val);
    },
  },
  {
    name: 'Cloudflare v1 API token',
    regex: new RegExp('\\b' + 'cfut' + '_[A-Za-z0-9_\\-]{24,}\\b', 'g'),
  },
  {
    name: 'GitHub personal access token',
    regex: new RegExp('\\b(?:' + 'ghp' + '_[A-Za-z0-9]{30,}|' + 'github_pat' + '_[A-Za-z0-9_]{30,})\\b', 'g'),
  },
  {
    name: 'AWS access key ID',
    regex: new RegExp('\\b' + 'AKIA' + '[0-9A-Z]{16}\\b', 'g'),
  },
];

const FORBIDDEN_TRACKED_BASENAMES = new Set([
  '.env',
  '.env.local',
  '.dev.vars',
  'wrangler.deploy.jsonc',
]);

// Only inspect the file's own notice. Product pages and vendor files can cite other licenses.
export function hasOldLicenseHeader(text) {
  return /Copyright [^\r\n]*XTE Industries LLC[\s.*\/#]*SPDX-License-Identifier:[ \t]*FSL-1\.1-MIT\b/.test(text.slice(0, 512));
}

function checkTrackedFiles(trackedFiles) {
  for (const rel of trackedFiles) {
    const base = rel.split('/').pop();
    if (FORBIDDEN_TRACKED_BASENAMES.has(base)) {
      fail(rel, `forbidden secret or ephemeral deploy file is tracked in git (${base})`);
    }

    const fullPath = resolve(ROOT, rel);
    if (!existsSync(fullPath)) continue;
    if (statSync(fullPath).isDirectory()) continue;

    const buf = readFileSync(fullPath);
    if (isLikelyBinary(buf)) continue;

    const text = buf.toString('utf8');
    if (hasOldLicenseHeader(text)) fail(rel, 'Expected MIT in the first-party SPDX header');
    for (const rule of SECRET_RULES) {
      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(text)) !== null) {
        if (rule.validateMatch && !rule.validateMatch(match)) continue;
        fail(rel, `potential hardcoded ${rule.name}`, lineNumberAt(text, match.index));
      }
    }
  }
}

function isPlaceholderHex(hex) {
  const normalized = hex.replace(/-/g, '').toLowerCase();
  // All identical digits (e.g. 0000...0000) or sequential dummy hex
  if (/^(.)\1+$/.test(normalized)) return true;
  if (normalized === '0123456789abcdef0123456789abcdef') return true;
  return false;
}

function checkWranglerConfig() {
  const rel = 'apps/web/wrangler.jsonc';
  const fullPath = resolve(ROOT, rel);
  if (!existsSync(fullPath)) return;

  const text = readFileSync(fullPath, 'utf8');

  // Check for non-placeholder 32-hex Cloudflare Account / Resource IDs
  const hex32 = /\b[0-9a-fA-F]{32}\b/g;
  let match;
  while ((match = hex32.exec(text)) !== null) {
    if (!isPlaceholderHex(match[0])) {
      fail(
        rel,
        `non-placeholder 32-hex Cloudflare ID found (${match[0].slice(0, 8)}...); inject production IDs via scripts/deploy.mjs`,
        lineNumberAt(text, match.index),
      );
    }
  }

  // Check for non-placeholder UUIDs (Cloudflare D1 database_id format)
  const uuidRegex = /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;
  while ((match = uuidRegex.exec(text)) !== null) {
    if (!isPlaceholderHex(match[0])) {
      fail(
        rel,
        `non-placeholder Cloudflare D1 UUID found (${match[0].slice(0, 8)}...); use a dev placeholder and inject via scripts/deploy.mjs`,
        lineNumberAt(text, match.index),
      );
    }
  }
}

function checkWorkflowActionPins(trackedFiles) {
  const workflowFiles = trackedFiles.filter((f) =>
    /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f),
  );

  // Also check on-disk workflow files in case new workflows haven't been `git add`ed yet.
  const workflowDir = resolve(ROOT, '.github/workflows');
  const seen = new Set(workflowFiles);
  if (existsSync(workflowDir)) {
    const entries = readdirSync(workflowDir)
      .filter((f) => /\.ya?ml$/.test(f))
      .map((f) => `.github/workflows/${f}`);
    for (const entry of entries) seen.add(entry);
  }

  const pinnedRe = /^[^@\s]+@[0-9a-f]{40}$/;

  for (const rel of seen) {
    const fullPath = resolve(ROOT, rel);
    if (!existsSync(fullPath)) continue;

    const lines = readFileSync(fullPath, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Match `uses: ...` or `- uses: ...`, ignoring commented lines
      if (/^\s*#/.test(line)) continue;
      const m = line.match(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/);
      if (!m) continue;

      const ref = m[1].replace(/^['"]|['"]$/g, '');
      if (ref.startsWith('./')) continue;

      if (!pinnedRe.test(ref)) {
        fail(
          rel,
          `action "${ref}" is not pinned to a full 40-hex commit SHA`,
          i + 1,
        );
      }
    }

    const fullText = lines.join('\n');
    if (!/^permissions:/m.test(fullText)) {
      fail(rel, 'workflow is missing top-level `permissions:` declaration');
    }
  }
}

function checkDependencyBoundaries(trackedFiles) {
  const pureFiles = trackedFiles.filter((f) =>
    /^packages\/(contracts|domain)\/src\/.*\.ts$/.test(f),
  );
  const forbiddenImport =
    /\b(?:from|import)\s+['"](@cloudflare\/|drizzle-orm|react|three|node:(?:fs|http|https|net|child_process))[^'"]*['"]/g;

  for (const rel of pureFiles) {
    const fullPath = resolve(ROOT, rel);
    if (!existsSync(fullPath)) continue;
    const text = readFileSync(fullPath, 'utf8');
    forbiddenImport.lastIndex = 0;
    let m;
    while ((m = forbiddenImport.exec(text)) !== null) {
      fail(
        rel,
        `pure package violates zero-I/O boundary by importing "${m[1]}"`,
        lineNumberAt(text, m.index),
      );
    }
  }
}

function checkLicense(trackedFiles) {
  const rel = 'LICENSE';
  const fullPath = resolve(ROOT, rel);
  if (!existsSync(fullPath)) {
    fail(rel, 'LICENSE file is missing');
    return;
  }
  // The former license also quoted the MIT grant, but delayed it for two years.
  const text = readFileSync(fullPath, 'utf8').replaceAll('\r\n', '\n');
  if (createHash('sha256').update(text).digest('hex') !== '233186cc7cdaaac5bd0033cf838d179a262d30075f21ee4d56742d8a507c9986') {
    fail(rel, 'Expected the MIT license with the XTE Industries LLC notice');
  }
  const lock = JSON.parse(readFileSync(resolve(ROOT, 'package-lock.json'), 'utf8'));
  for (const file of trackedFiles) {
    if (!/^(?:(?:apps|packages)\/[^/]+\/)?package\.json$/.test(file)) continue;
    const manifest = JSON.parse(readFileSync(resolve(ROOT, file), 'utf8'));
    const workspace = file === 'package.json' ? '' : dirname(file);
    if (manifest.license !== 'MIT') fail(file, 'Expected license MIT');
    if (lock.packages[workspace]?.license !== 'MIT') fail('package-lock.json', 'Expected MIT for ' + file);
  }
}

function main() {
  const trackedFiles = getTrackedFiles();
  checkTrackedFiles(trackedFiles);
  checkWranglerConfig();
  checkWorkflowActionPins(trackedFiles);
  checkDependencyBoundaries(trackedFiles);
  checkLicense(trackedFiles);

  if (failures.length > 0) {
    console.error(`verify:public FAILED (${failures.length} issue${failures.length === 1 ? '' : 's'}):`);
    for (const item of failures) {
      console.error(`  - ${item}`);
    }
    process.exit(1);
  }

  console.log(
    `verify:public OK (${trackedFiles.length} tracked files scanned; workflows SHA-pinned; wrangler config clean; MIT license and package metadata match).`,
  );
}

if (import.meta.main) main();
