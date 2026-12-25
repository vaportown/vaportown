#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Production deployment script for vaportown/vaportown (vapor.town).
 *
 * Modes:
 *   --preflight
 *     Validates environment variables, base wrangler.jsonc, and Cloudflare auth
 *     without mutating any remote or local state.
 *
 *   --prepare --sha <40-hex> --receipt <path>
 *     Verifies HEAD matches <sha>, captures pre-mutation recovery metadata, and
 *     writes a recovery receipt JSON artifact before any mutation occurs.
 *
 *   --sha <40-hex> --receipt <path>   (default deploy)
 *     Generates ephemeral gitignored apps/web/wrangler.deploy.jsonc from
 *     apps/web/wrangler.jsonc overlaid with production env vars, applies additive
 *     remote D1 migrations, builds & deploys the Worker, verifies
 *     GET ${APP_ORIGIN}/api/health identifies the exact candidate and live email
 *     binding readiness, and writes a deploy receipt.
 */

import { buildDeployWranglerConfig } from './deploy-config.mjs';
import { verifyHealth } from './deploy-health.mjs';
import { builtNews } from './indexnow.mjs';
import { liveRelayBuild, relayBuild, relayUpdateDelay } from './relay-build.mjs';
import { isValidEmail } from '../packages/domain/src/email-address.ts';
import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WEB_DIR = resolve(ROOT, 'apps/web');
const BASE_WRANGLER_PATH = resolve(WEB_DIR, 'wrangler.jsonc');
const DEPLOY_WRANGLER_PATH = resolve(WEB_DIR, 'wrangler.deploy.jsonc');

const SHA_RE = /^[0-9a-f]{40}$/;
const HEX32_RE = /^[0-9a-f]{32}$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

function parseArgs(argv) {
  const args = {
    preflight: false,
    prepare: false,
    sha: null,
    receipt: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--preflight') {
      args.preflight = true;
    } else if (token === '--prepare') {
      args.prepare = true;
    } else if (token === '--sha') {
      args.sha = argv[++i] ?? null;
    } else if (token === '--receipt') {
      args.receipt = argv[++i] ?? null;
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }

  if (args.preflight && args.prepare) {
    throw new Error('--preflight and --prepare are mutually exclusive');
  }
  return args;
}

/**
 * Strip single-line comments, multi-line comments, and trailing commas from JSONC.
 */
function parseJsonc(raw) {
  let out = '';
  let inString = false;
  let quote = '';
  let escaped = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        inString = false;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      out += ch;
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < raw.length && raw[i] !== '\n') i++;
      out += '\n';
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i++;
      continue;
    }

    out += ch;
  }

  const noTrailingCommas = out.replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(noTrailingCommas);
}

function readDeployEnv() {
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim() ?? '';
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '';
  const databaseId = process.env.CF_D1_DATABASE_ID?.trim() ?? '';
  const databaseName = process.env.CF_D1_DATABASE_NAME?.trim() ?? '';
  const r2BucketName = process.env.CF_R2_BUCKET_NAME?.trim() ?? '';
  const appOrigin = process.env.APP_ORIGIN?.trim().replace(/\/+$/, '') ?? '';
  const emailFrom = process.env.EMAIL_FROM?.trim() ?? '';
  const customDomain = process.env.CF_CUSTOM_DOMAIN?.trim() ?? '';
  const mirrorDomains = (process.env.CF_MIRROR_DOMAINS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const posthogToken = process.env.POSTHOG_TOKEN?.trim() ?? '';
  const stripePriceId = process.env.STRIPE_PRICE_ID?.trim() ?? '';
  const stripePriceIdAnnual = process.env.STRIPE_PRICE_ID_ANNUAL?.trim() ?? '';
  const posthogProjectId = process.env.POSTHOG_PROJECT_ID?.trim() ?? '';
  const stripePortalConfigId = process.env.STRIPE_PORTAL_CONFIG_ID?.trim() ?? '';
  const apnsKeyId = process.env.APNS_KEY_ID?.trim() ?? '';
  const apnsTeamId = process.env.APNS_TEAM_ID?.trim() ?? '';
  const apnsBundleId = process.env.APNS_BUNDLE_ID?.trim() ?? '';

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
  const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
  const enterpriseBookingUrl = process.env.ENTERPRISE_BOOKING_URL?.trim() ?? '';
  const contactInbox = process.env.CONTACT_INBOX?.trim() ?? '';
  // Only Wrangler's private secrets file needs this. Keep it out of the build.
  delete process.env.ENTERPRISE_BOOKING_URL;
  delete process.env.CONTACT_INBOX;
  const apnsKeyP8 = process.env.APNS_KEY_P8?.trim() ?? '';
  const cfD1ApiToken = process.env.CF_D1_API_TOKEN?.trim() ?? '';
  const githubReleasesToken = process.env.GITHUB_RELEASES_TOKEN?.trim() ?? '';
  const posthogPersonalApiKey = process.env.POSTHOG_PERSONAL_API_KEY?.trim() ?? '';
  const telemetryEnabled = process.env.TELEMETRY_ENABLED?.trim() ?? '';
  const appReviewEmail = process.env.APP_REVIEW_EMAIL?.trim().toLowerCase() ?? '';
  const appReviewCodeSha256 = process.env.APP_REVIEW_CODE_SHA256?.trim().toLowerCase() ?? '';
  const updateAnalyticsDataset = process.env.CF_UPDATE_ANALYTICS_DATASET?.trim() ?? '';

  const errors = [];
  if (enterpriseBookingUrl && !/^https:\/\/calendar\.app\.google\/[a-zA-Z0-9_-]{8,128}$/.test(enterpriseBookingUrl)) {
    errors.push('ENTERPRISE_BOOKING_URL must be a Google Calendar booking short link');
  }
  // Without it the form on /pricing can't send, so a deploy stops here, before it changes anything.
  if (!isValidEmail(contactInbox)) errors.push('CONTACT_INBOX must be one email address');
  if (!token) errors.push('CLOUDFLARE_API_TOKEN is required');
  if (!accountId || !HEX32_RE.test(accountId)) {
    errors.push('CLOUDFLARE_ACCOUNT_ID must be a 32-hex Cloudflare account ID');
  }
  if (!databaseId || !UUID_RE.test(databaseId)) {
    errors.push('CF_D1_DATABASE_ID must be a valid Cloudflare D1 UUID');
  }
  if (!databaseName) errors.push('CF_D1_DATABASE_NAME is required');
  if (!appOrigin || !appOrigin.startsWith('https://')) {
    errors.push('APP_ORIGIN must be an https:// origin URL');
  } else {
    try {
      new URL(appOrigin);
    } catch {
      errors.push('APP_ORIGIN is not a valid URL');
    }
  }
  if (!emailFrom || !EMAIL_RE.test(emailFrom)) {
    errors.push('EMAIL_FROM must be a valid email address');
  }
  if (customDomain && !HOSTNAME_RE.test(customDomain)) {
    errors.push('CF_CUSTOM_DOMAIN must be a valid hostname when set');
  }
  for (const mirror of mirrorDomains) {
    if (!HOSTNAME_RE.test(mirror)) {
      errors.push(`CF_MIRROR_DOMAINS entry "${mirror}" must be a valid hostname`);
    }
  }

  if (appReviewEmail && !EMAIL_RE.test(appReviewEmail)) {
    errors.push('APP_REVIEW_EMAIL must be a valid email address when set');
  }
  if (appReviewCodeSha256 && !/^[0-9a-f]{64}$/.test(appReviewCodeSha256)) {
    errors.push('APP_REVIEW_CODE_SHA256 must be 64 lowercase hex characters when set');
  }

  if (updateAnalyticsDataset && !/^[A-Za-z0-9_]{1,64}$/.test(updateAnalyticsDataset)) {
    errors.push('CF_UPDATE_ANALYTICS_DATASET must be letters, digits, or underscores when set');
  }

  if (posthogProjectId && !/^\d{1,12}$/.test(posthogProjectId)) {
    errors.push('POSTHOG_PROJECT_ID must be a numeric PostHog project id when set');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid deploy environment:\n  - ${errors.join('\n  - ')}`);
  }

  return {
    accountId,
    databaseId,
    databaseName,
    r2BucketName: r2BucketName || null,
    appOrigin,
    emailFrom,
    customDomain: customDomain || null,
    mirrorDomains,
    posthogToken: posthogToken || null,
    stripePriceId: stripePriceId || null,
    stripePriceIdAnnual: stripePriceIdAnnual || null,
    posthogProjectId: posthogProjectId || null,
    stripePortalConfigId: stripePortalConfigId || null,
    apnsKeyId: apnsKeyId || null,
    apnsTeamId: apnsTeamId || null,
    apnsBundleId: apnsBundleId || null,
    telemetryEnabled: telemetryEnabled || null,
    appReviewEmail: appReviewEmail || null,
    updateAnalyticsDataset: updateAnalyticsDataset || null,
    secrets: {
      ...(stripeSecretKey ? { STRIPE_SECRET_KEY: stripeSecretKey } : {}),
      ...(stripeWebhookSecret ? { STRIPE_WEBHOOK_SECRET: stripeWebhookSecret } : {}),
      ...(enterpriseBookingUrl ? { ENTERPRISE_BOOKING_URL: enterpriseBookingUrl } : {}),
      CONTACT_INBOX: contactInbox,
      ...(apnsKeyP8 ? { APNS_KEY_P8: apnsKeyP8 } : {}),
      ...(cfD1ApiToken ? { CF_D1_API_TOKEN: cfD1ApiToken } : {}),
      ...(githubReleasesToken ? { GITHUB_RELEASES_TOKEN: githubReleasesToken } : {}),
      ...(posthogPersonalApiKey ? { POSTHOG_PERSONAL_API_KEY: posthogPersonalApiKey } : {}),
      ...(appReviewCodeSha256 ? { APP_REVIEW_CODE_SHA256: appReviewCodeSha256 } : {}),
    },
  };
}

async function runCmd(cmd, args, opts = {}) {
  const { stdout, stderr } = await execFileAsync(cmd, args, {
    cwd: opts.cwd ?? ROOT,
    env: { ...process.env, CI: 'true', ...(opts.env ?? {}) },
    maxBuffer: 16 * 1024 * 1024,
  });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}

async function getHeadSha() {
  const { stdout } = await runCmd('git', ['rev-parse', 'HEAD']);
  return stdout;
}

async function loadBaseWrangler() {
  if (!existsSync(BASE_WRANGLER_PATH)) {
    throw new Error(`Missing base wrangler config at ${BASE_WRANGLER_PATH}`);
  }
  const raw = await readFile(BASE_WRANGLER_PATH, 'utf8');
  return parseJsonc(raw);
}

async function collectMigrationManifest(baseConfig) {
  const migrationsRel =
    baseConfig.d1_databases?.[0]?.migrations_dir ?? '../../packages/db/migrations';
  const migrationsDir = resolve(WEB_DIR, migrationsRel);
  if (!existsSync(migrationsDir)) return [];

  const entries = (await readdir(migrationsDir))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const manifest = [];
  for (const file of entries) {
    const bytes = await readFile(resolve(migrationsDir, file));
    manifest.push({
      file,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
  }
  return manifest;
}

async function writeReceipt(receiptPath, payload) {
  if (!receiptPath) return;
  const fullPath = resolve(receiptPath);
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

async function runPreflight() {
  const env = readDeployEnv();
  const baseConfig = await loadBaseWrangler();
  const deployConfig = buildDeployWranglerConfig(baseConfig, env, await getHeadSha());
  const emailBinding = deployConfig.send_email.find((binding) => binding.name === 'SEND_EMAIL');
  const { stdout: wranglerVersion } = await runCmd('npx', ['--no-install', 'wrangler', '--version']);
  await runCmd('npx', ['--no-install', 'wrangler', 'whoami']);

  console.log(
    JSON.stringify(
      {
        mode: 'preflight',
        status: 'ok',
        workerName: baseConfig.name ?? 'vaportown',
        databaseName: env.databaseName,
        appOrigin: env.appOrigin,
        customDomain: env.customDomain,
        wranglerVersion,
        emailBinding: { name: emailBinding.name, allowedSenderAddresses: emailBinding.allowed_sender_addresses },
      },
      null,
      2,
    ),
  );
}

async function runPrepare(args) {
  if (!args.sha || !SHA_RE.test(args.sha)) {
    throw new Error('--prepare requires --sha <40-hex commit SHA>');
  }
  if (!args.receipt) {
    throw new Error('--prepare requires --receipt <path>');
  }

  const headSha = await getHeadSha();
  if (headSha !== args.sha) {
    throw new Error(`HEAD (${headSha}) does not match requested --sha (${args.sha})`);
  }

  const env = readDeployEnv();
  const baseConfig = await loadBaseWrangler();
  const migrations = await collectMigrationManifest(baseConfig);

  let previousHealth = null;
  try {
    const res = await fetch(`${env.appOrigin}/api/health`, { method: 'GET' });
    previousHealth = { status: res.status, ok: res.ok };
  } catch (err) {
    previousHealth = {
      status: null,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  const receipt = {
    kind: 'vaportown-recovery-receipt',
    preparedAt: new Date().toISOString(),
    sourceSha: args.sha,
    workerName: baseConfig.name ?? 'vaportown',
    accountId: env.accountId,
    d1: {
      databaseName: env.databaseName,
      databaseId: env.databaseId,
      migrations,
    },
    appOrigin: env.appOrigin,
    emailFrom: env.emailFrom,
    customDomain: env.customDomain,
    previousHealth,
  };

  await writeReceipt(args.receipt, receipt);
  console.log(`Recovery receipt written to ${args.receipt}`);
}

async function runDeploy(args) {
  const headSha = await getHeadSha();
  const targetSha = args.sha ?? headSha;
  if (!SHA_RE.test(targetSha)) {
    throw new Error(`Invalid --sha: ${targetSha}`);
  }
  if (headSha !== targetSha) {
    throw new Error(`HEAD (${headSha}) does not match requested --sha (${targetSha})`);
  }

  const env = readDeployEnv();
  const baseConfig = await loadBaseWrangler();
  const deployConfig = buildDeployWranglerConfig(baseConfig, env, targetSha);

  const receipt = {
    kind: 'vaportown-deploy-receipt',
    startedAt: new Date().toISOString(),
    completedAt: null,
    status: 'failed',
    sourceSha: targetSha,
    workerName: deployConfig.name ?? 'vaportown',
    databaseName: env.databaseName,
    appOrigin: env.appOrigin,
    customDomain: env.customDomain,
    relayBuild: null,
    relayUpdateDelaySeconds: null,
    health: null,
    error: null,
  };
  let secretsDir = null;

  try {
    receipt.relayBuild = await relayBuild(ROOT, deployConfig);
    receipt.relayUpdateDelaySeconds = relayUpdateDelay({
      candidate: receipt.relayBuild,
      live: await liveRelayBuild(env.appOrigin),
      manual: process.env.GITHUB_EVENT_NAME !== 'workflow_run',
    });
    deployConfig.vars.RELAY_BUILD = receipt.relayBuild;
    deployConfig.durable_objects.code_update_strategy = {
      mode: 'deferred', max_delay: receipt.relayUpdateDelaySeconds,
    };
    await writeFile(
      DEPLOY_WRANGLER_PATH,
      JSON.stringify(deployConfig, null, 2) + '\n',
      'utf8',
    );

    console.log(`Applying additive D1 migrations to ${env.databaseName}...`);
    await runCmd(
      'npx',
      [
        '--no-install',
        'wrangler',
        'd1',
        'migrations',
        'apply',
        env.databaseName,
        '--remote',
        '--config',
        DEPLOY_WRANGLER_PATH,
      ],
      { cwd: WEB_DIR },
    );

    console.log('Building web application...');
    await runCmd('npm', ['run', 'build']);
    receipt.news = await builtNews(resolve(WEB_DIR, 'dist/client'));

    // Secrets ship in the same deployment: a second one would start a short reset timer.
    const secretNames = Object.keys(env.secrets ?? {});
    const deployArgs = ['--no-install', 'wrangler', 'deploy', '--config', DEPLOY_WRANGLER_PATH];
    if (secretNames.length > 0) {
      secretsDir = await mkdtemp(resolve(tmpdir(), 'vaportown-secrets-'));
      const secretsPath = resolve(secretsDir, 'secrets.json');
      await writeFile(secretsPath, JSON.stringify(env.secrets), { mode: 0o600 });
      deployArgs.push('--secrets-file', secretsPath);
    }
    console.log(`Deploying Worker with ${secretNames.length} secret(s); active relays reset within ${receipt.relayUpdateDelaySeconds}s...`);
    await runCmd('npx', deployArgs, { cwd: WEB_DIR });

    console.log(`Verifying health at ${env.appOrigin}/api/health...`);
    receipt.health = await verifyHealth(env.appOrigin, targetSha, {
      requireBooking: Boolean(env.secrets.ENTERPRISE_BOOKING_URL),
      requireContact: true,
    });
    receipt.status = 'ok';
    receipt.completedAt = new Date().toISOString();
    console.log(`Deploy succeeded (${receipt.health.url} -> HTTP ${receipt.health.status}).`);
  } catch (err) {
    receipt.completedAt = new Date().toISOString();
    receipt.error = err instanceof Error ? err.message : String(err);
    throw err;
  } finally {
    await rm(DEPLOY_WRANGLER_PATH, { force: true });
    if (secretsDir) await rm(secretsDir, { recursive: true, force: true });
    await writeReceipt(args.receipt, receipt);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.preflight) {
    await runPreflight();
  } else if (args.prepare) {
    await runPrepare(args);
  } else {
    await runDeploy(args);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
