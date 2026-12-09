// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { unstable_readConfig } from "wrangler";
import { liveRelayBuild, relayBuild, relayUpdateDelay } from "../../scripts/relay-build.mjs";
import worker from "../../apps/web/src/worker.ts";

const base = JSON.parse(readFileSync("apps/web/wrangler.jsonc", "utf8"));

it("a new commit keeps the relay build and a setting the relay reads changes it", async () => {
  const build = (vars: Record<string, string>) => relayBuild(process.cwd(), { ...base, vars: { ...base.vars, ...vars } });
  const first = await build({ COMMIT_SHA: "a".repeat(40) });
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(await build({ COMMIT_SHA: "b".repeat(40), RELAY_BUILD: first }), first);
  assert.notEqual(await build({ STRIPE_PRICE_ID: "price_next" }), first);
});

it("only an automatic deployment of the live relay build defers the reset", () => {
  const a = "a".repeat(64), b = "b".repeat(64);
  assert.equal(relayUpdateDelay({ candidate: a, live: a, manual: false }), 86_400);
  for (const input of [{ candidate: a, live: b, manual: false }, { candidate: a, live: null, manual: false }, { candidate: a, live: a, manual: true }]) {
    assert.equal(relayUpdateDelay(input), 300);
  }
  assert.equal(relayUpdateDelay({ candidate: "", live: "", manual: false }), 300);
});

it("health publishes the relay build and an unreadable response counts as unknown", async () => {
  const build = "c".repeat(64);
  const serve = (env: Record<string, string>) => liveRelayBuild("https://example.test", (async (url: string) => worker.fetch(new Request(url), env)) as typeof fetch);
  assert.equal(await serve({ AUTH_MODE: "dev", RELAY_BUILD: build }), build);
  assert.equal(await serve({ AUTH_MODE: "dev" }), null);
  assert.equal(await liveRelayBuild("https://example.test", async () => new Response("<html>")), null);
  assert.equal(await liveRelayBuild("https://example.test", async () => { throw new Error("offline"); }), null);
});

it("the pinned Wrangler parser accepts the update delay next to the class migrations", () => {
  const directory = mkdtempSync(join(tmpdir(), "vaportown-relay-config-"));
  try {
    const config = join(directory, "wrangler.json");
    const strategy = { mode: "deferred", max_delay: 86_400 };
    writeFileSync(config, JSON.stringify({ name: "relay-fixture", compatibility_date: base.compatibility_date,
      durable_objects: { ...base.durable_objects, code_update_strategy: strategy }, migrations: base.migrations }));
    const parsed = unstable_readConfig({ config }, { hideWarnings: true });
    assert.deepEqual((parsed.durable_objects as { code_update_strategy?: unknown }).code_update_strategy, strategy);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
