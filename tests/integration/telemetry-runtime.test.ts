// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const wrangler = createRequire(require.resolve("wrangler/package.json"));
const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");

// spec[verify telemetry.proxy.no-address]
// spec[verify telemetry.proxy.server-events]
// Exercise the deployed fetch implementation. Node and workerd accept different
// redirect modes. Every outbound request terminates at the local fixture.
test("workerd delivers all three telemetry paths and rejects redirects without following them", async () => {
  const { outputFiles } = await wrangler("esbuild").build({
    stdin: { resolveDir: process.cwd(), contents: `
      import { captureServerEvent } from "./apps/web/src/server/posthog-capture.ts";
      import { routeTelemetryAndUpdates, runScheduled, DIST_RETRY_CRON } from "./apps/web/src/server/telemetry-routes.ts";
      export default { async fetch(req, bindings) {
        const time = Date.parse("2026-12-12T04:37:00Z");
        const env = { DB: bindings.DB, POSTHOG_TOKEN: "phc_fixture", GITHUB_RELEASES_TOKEN: "synthetic", __clock: { nowMs: () => time } };
        const now = () => Date.now();
        const pending = [];
        const ctx = { waitUntil: p => pending.push(p) };
        captureServerEvent(env, ctx, "account_created", "acct_" + "a".repeat(32), {}, { nowMs: now() });
        await Promise.all(pending);
        const request = new Request("https://vapor.town/t/batch", {
          method: "POST", headers: { "X-Vapor-Confirm": "1" },
          body: JSON.stringify({ batch: [{ event: "app_daily_active", distinct_id: crypto.randomUUID(),
            uuid: crypto.randomUUID(), properties: { app: "vapor-cli" } }] }),
        });
        const native = await routeTelemetryAndUpdates(request, env, ctx);
        let collected = true;
        try {
          await runScheduled({ cron: DIST_RETRY_CRON, scheduledTime: time }, env);
        } catch (e) {
          if (!e.message.includes("Distribution collection failed")) throw e;
          collected = false;
        }
        const health = await routeTelemetryAndUpdates(new Request("https://vapor.town/t/health"), env);
        return Response.json({ native: native.status, collected, health: health.status });
      } };
    ` },
    bundle: true, write: false, format: "esm", platform: "browser",
  });
  const events = new Set<string>();
  const hosts = new Set<string>();
  let redirect = false;
  const mf = new Miniflare(convertV4MiniflareOptions({
    host: "127.0.0.1", port: 0, modules: true, script: outputFiles[0].text, compatibilityDate: "2026-04-01",
    d1Databases: ["DB"],
    outboundService: async (request: Request) => {
      const host = new URL(request.url).hostname;
      hosts.add(host);
      if (host === "us.i.posthog.com") events.add((await request.json()).batch[0].event);
      if (redirect) return Response.redirect("https://unexpected.invalid/", 307);
      if (host === "api.github.com") return Response.json([{ draft: false, tag_name: "v1",
        assets: [{ name: "vapor", download_count: 1 }] }]);
      if (host === "api.npmjs.org") return Response.json({ downloads: 1 });
      if (host === "pypistats.org") return Response.json({ data: { last_day: 1 } });
      return Response.json({ status: 1 });
    },
  }));
  try {
    const db = await mf.getD1Database("DB");
    for (const file of ["0011_distribution_health.sql", "0012_distribution_requests.sql"]) {
      await db.prepare(readFileSync("packages/db/migrations/" + file, "utf8")).run();
    }
    const yesterday = Math.floor(Date.parse("2026-12-11T00:00:00Z") / 86_400_000);
    await db.prepare("INSERT INTO distribution_requests VALUES (?, 'cli_script', 3)").bind(yesterday).run();
    // In production, a failed first attempt reported 04:17:01, a second past its slot.
    await db.prepare("INSERT INTO distribution_health VALUES (1, ?, 0)").bind(Date.parse("2026-12-12T04:17:01Z")).run();
    // The failed retry retains the closed day's count. Recovery sends and clears it.
    for (redirect of [true, false]) {
      events.clear();
      hosts.clear();
      const result = await (await mf.dispatchFetch("http://fixture/")).json();
      assert.deepEqual(result, { native: redirect ? 503 : 200, collected: !redirect, health: redirect ? 503 : 200 });
      assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM distribution_requests").first("n"), redirect ? 1 : 0);
      assert.deepEqual(hosts, new Set(["api.github.com", "api.npmjs.org", "pypistats.org", "us.i.posthog.com"]));
      assert.deepEqual(events, new Set(["app_daily_active", "account_created", "dist_collection", "dist_requests",
        ...(redirect ? [] : ["dist_downloads"])]));
    }
  } finally {
    await mf.dispose();
  }
});
