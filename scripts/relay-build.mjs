// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Identify the Durable Object code and public settings that connected hosts run.
// Cloudflare resets every active object after a deployment's update delay, which
// drops its relay sockets. A deployment with the same relay build can wait.
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const BUILD_RE = /^[0-9a-f]{64}$/;
/** Cloudflare's maximum. Later deployments share the first one's timer. */
export const UNCHANGED_RELAY_DELAY_SECONDS = 86_400;
/** Cloudflare's default. */
export const CHANGED_RELAY_DELAY_SECONDS = 300;

export async function relayBuild(root, config) {
  const result = await build({
    absWorkingDir: root, entryPoints: [resolve(root, 'apps/web/src/server/user-pool-do.ts')],
    bundle: true, write: false, minify: true, format: 'esm', target: 'es2022', platform: 'neutral',
    mainFields: ['module', 'main'], conditions: ['workerd', 'worker', 'import'],
    external: ['cloudflare:*', 'node:*'], logLevel: 'error',
  });
  // COMMIT_SHA changes on every deployment and the object never reads it.
  const { COMMIT_SHA: _sha, RELAY_BUILD: _build, ...vars } = config.vars ?? {};
  const settings = {
    vars: Object.entries(vars).sort(([a], [b]) => (a < b ? -1 : 1)),
    compatibility: [config.compatibility_date, config.compatibility_flags],
    bindings: [config.d1_databases, config.r2_buckets, config.durable_objects?.bindings, config.migrations],
  };
  return createHash('sha256').update(result.outputFiles[0].contents).update(JSON.stringify(settings)).digest('hex');
}

/** Secrets are outside the build, so a manual deployment always applies them promptly. */
export function relayUpdateDelay({ candidate, live, manual }) {
  return !manual && BUILD_RE.test(candidate ?? '') && candidate === live
    ? UNCHANGED_RELAY_DELAY_SECONDS : CHANGED_RELAY_DELAY_SECONDS;
}

export async function liveRelayBuild(appOrigin, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`${appOrigin}/api/health`, {
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10_000),
    });
    const value = (await res.json())?.relayBuild;
    return typeof value === 'string' && BUILD_RE.test(value) ? value : null;
  } catch {
    return null;
  }
}
