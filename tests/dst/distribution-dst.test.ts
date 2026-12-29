// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { runDistStats } from "../../apps/web/src/server/dist-stats.ts";
import { POSTHOG_BATCH_URL, type SanitizedEvent } from "../../apps/web/src/server/telemetry-proxy.ts";
import { parseSeeds } from "../support/dst-seeds.ts";

const env = { POSTHOG_TOKEN: "phc_fixture" };
const scheduled = Date.parse("2026-12-12T04:17:00Z");
const release = (n: number) => ({ draft: false, tag_name: "v" + n, assets: [{ name: "cli", download_count: n }] });

it("replays the same day after losing a page, a batch acknowledgement, or the summary", async () => {
  const failures = ["page", "batch", "summary", "repeat", "corrupt", "limit", "draft", "rate", "next", "missing", "npm"] as const;
  for (const fault of failures) {
    let interrupted = true;
    const received = new Map<string, SanitizedEvent>();
    const batches: SanitizedEvent[][] = [];
    const deps = {
      githubToken: "synthetic",
      fetch: async (url: string, init?: RequestInit) => {
        assert.equal(init?.redirect, "manual");
        assert.ok(init.signal);
        const gh = url.startsWith("https://api.github.com/");
        assert.equal(new Headers(init.headers).has("authorization"), gh);
        if (url === POSTHOG_BATCH_URL) {
          const events: SanitizedEvent[] = JSON.parse(String(init.body)).batch;
          assert.ok(events.length > 0 && events.length <= 100);
          assert.doesNotMatch(String(init.body), /synthetic|private|draft-tag|secret/);
          batches.push(events);
          if (events[0]!.event === "dist_collection") {
            if (interrupted && fault === "summary") return new Response(null, { status: 500 });
            return Response.json({ status: 1 });
          }
          for (const e of events) {
            assert.ok(e.uuid);
            if (received.has(e.uuid)) assert.deepEqual(e, received.get(e.uuid));
            received.set(e.uuid, e);
          }
          if (fault === "batch" && interrupted && batches.length === 2) throw new Error("lost acknowledgement");
          return Response.json({ status: 1 });
        }
        if (url.startsWith("https://api.github.com/repos/vaportown/vapor/releases")) {
          const page = Number(new URL(url).searchParams.get("page"));
          assert.ok(page > 0 && page <= 12);
          const row = release(page);
          const next = { headers: { link: '<https://private.example>; rel="next"' } };
          if (interrupted) {
            if (fault === "limit") return Response.json([row], next);
            if (fault === "rate") return new Response(null, { status: 403 });
            if (fault === "missing") return new Response(null, { status: 404 });
            if (fault === "draft") return Response.json([{ ...row, draft: true, tag_name: "draft-tag" }]);
            if (fault === "corrupt") return Response.json([{ ...row, assets: [{ name: "secret", download_count: -1 }] }]);
            if (page === 2 && fault === "page") throw new Error("interrupted");
            if (page === 2 && fault === "repeat") return Response.json([release(1)]);
            if (page === 2 && fault === "next") return Response.json([]);
          }
          return page === 1 ? Response.json(Array.from({ length: 100 }, (_, i) => release(i)), next) : Response.json([release(100)]);
        }
        if (gh) return Response.json([release(1)]);
        if (url.endsWith("/vapor-music") && !(interrupted && fault === "npm")) return Response.json({ downloads: 0 });
        return new Response(null, { status: 404 });
      },
    };
    const failed = await runDistStats(env, deps, scheduled);
    assert.equal(failed.ok, false, fault);
    const cli = failed.sources[0]!;
    if (fault === "batch") {
      assert.equal(cli.status, "delivery_failed");
      assert.equal(cli.collected, 101);
      assert.equal(cli.accepted, 100);
    } else if (fault !== "summary" && fault !== "npm") {
      assert.equal(cli.accepted, 0, fault);
      assert.equal([...received.values()].some(e => e.properties.package === "vapor"), false);
    }
    assert.equal(failed.summaryAccepted, fault !== "summary");
    assert.equal(failed.sent, failed.sources.reduce((n, s) => n + s.accepted, 0));
    assert.equal(failed.sources[1]?.status, "ok", "unrelated complete snapshot survives");
    const firstSummary = batches.at(-1)!;
    interrupted = false;
    const retry = await runDistStats(env, deps, scheduled);
    assert.equal(retry.ok, true, fault);
    assert.equal(retry.sent, 108);
    for (const [i, recovered] of batches.at(-1)!.entries()) {
      const original = firstSummary[i]!;
      assert.equal(recovered.uuid === original.uuid, recovered.properties.status === original.properties.status);
    }
    assert.equal(received.size, retry.sent);
  }
});

it("repairs a missed or interrupted daily snapshot without replaying a complete day", async t => {
  const { createSqliteD1Shim } = await import("../support/relay-runtime.ts");
  const { readFileSync } = await import("node:fs");
  const { runScheduled } = await import("../../apps/web/src/server/telemetry-routes.ts");
  const { db, d1 } = createSqliteD1Shim();
  t.after(() => db.close());
  db.exec(readFileSync("packages/db/migrations/0011_distribution_health.sql", "utf8"));
  const minute = 60_000;
  const ids: string[][] = [];
  const reports: string[] = [];
  let fail = true;
  const __telemetryFetch = async (url: string, init?: RequestInit) => {
    if (url === POSTHOG_BATCH_URL) {
      const batch: SanitizedEvent[] = JSON.parse(String(init?.body)).batch;
      if (batch[0]!.event === "dist_collection") {
        reports.push(batch[0]!.timestamp!);
        if (fail) throw new Error("lost acknowledgment");
      } else ids.push(batch.map(e => e.uuid!));
      return new Response(null, { status: 200 });
    }
    if (url.startsWith("https://api.github.com/")) return Response.json([release(1)]);
    if (url.endsWith("/vapor-music")) return Response.json({ downloads: 2 });
    return new Response(null, { status: 404 });
  };
  const tick = (offset: number, extra = {}) => runScheduled(
    { cron: "7,37 * * * *", scheduledTime: scheduled + offset * minute },
    { ...env, DB: d1, __telemetryFetch, ...extra },
  );
  await tick(-10);
  await tick(20, { TELEMETRY_ENABLED: "off" });
  await tick(20, { DB: undefined });
  assert.deepEqual(ids, []);
  await assert.rejects(tick(20), /Distribution collection failed/);
  const perAttempt = 8; // Seven GitHub repositories and one published package in this fixture.
  assert.equal(ids.length, perAttempt);
  fail = false;
  await tick(50);
  assert.deepEqual(ids.slice(perAttempt), ids.slice(0, perAttempt));
  assert.deepEqual(reports, [20, 50].map(offset => new Date(scheduled + offset * minute).toISOString()));
  assert.equal(db.prepare("SELECT scheduled_ms FROM distribution_health").get()?.scheduled_ms, scheduled);
  await tick(80);
  await tick(1440 - 10);
  assert.equal(ids.length, 2 * perAttempt);
  await tick(1440 + 20);
  assert.equal(ids.length, 3 * perAttempt);
  assert.notDeepEqual(ids.slice(2 * perAttempt), ids.slice(0, perAttempt));
  await tick(110);
  assert.equal(ids.length, 3 * perAttempt);
});

// Cloudflare's scheduledTime can be past the minute. In production, first attempts
// reported 04:17:01 and a retry reported 14:37:04.
it("retries an interrupted day until one attempt succeeds, whatever second each cron reports", async t => {
  t.mock.method(console, "log", () => {}); // Each attempt logs its collection summary.
  const { createSqliteD1Shim } = await import("../support/relay-runtime.ts");
  const { readFileSync } = await import("node:fs");
  const { runScheduled, DIST_STATS_CRON, DIST_RETRY_CRON } = await import("../../apps/web/src/server/telemetry-routes.ts");
  const { distributionHealthy } = await import("@vaportown/adapters");
  const { db, d1 } = createSqliteD1Shim();
  const schema = ["0011_distribution_health", "0012_distribution_requests"]
    .map(name => readFileSync(`packages/db/migrations/${name}.sql`, "utf8")).join("\n");
  db.exec(schema);
  const retries = 39; // 04:37 through 23:37
  const second = fc.nat(59_999);
  const deliveries = fc.array(second, { minLength: retries + 2, maxLength: retries + 2 });
  const attemptAt = (n: number) => scheduled + (n ? 30 * n - 10 : 0) * 60_000;
  const allLate = (ms: number): number[] => Array(retries + 2).fill(ms);
  try {
    const recovers = fc.asyncProperty(deliveries, fc.nat(retries), async (late, failures) => {
      db.exec("DELETE FROM distribution_health");
      let reads = 0;
      const __telemetryFetch = async (url: string) => {
        if (url.startsWith("https://api.github.com/repos/vaportown/vapor/")) {
          if (++reads <= failures) return new Response(null, { status: 502 });
        }
        if (url.startsWith("https://api.github.com/")) return Response.json([release(1)]);
        if (url.endsWith("/vapor-music")) return Response.json({ downloads: 2 });
        return new Response(null, { status: url === POSTHOG_BATCH_URL ? 200 : 404 });
      };
      const server = { ...env, DB: d1, __telemetryFetch };
      for (let n = 0; n <= retries; n++) {
        const at = attemptAt(n) + late[n]!;
        const run = runScheduled({ cron: n ? DIST_RETRY_CRON : DIST_STATS_CRON, scheduledTime: at }, server);
        if (n < failures) await assert.rejects(run, /Distribution collection failed/);
        else await run;
        assert.equal(reads, Math.min(n, failures) + 1);
        assert.equal(await distributionHealthy(d1, at), n >= failures);
      }
      await runScheduled({ cron: DIST_STATS_CRON, scheduledTime: scheduled + 86_400_000 + late[retries + 1]! }, server);
      assert.equal(reads, failures + 2);
    });
    await fc.assert(recovers, { numRuns: 2, examples: [[allLate(1_000), 1], [allLate(0), 0]] });
    for (const seed of parseSeeds(25)) await fc.assert(recovers, { seed, numRuns: 1 });
  } finally {
    db.close();
  }
});

it("preserves yesterday's daily totals on failure and keeps the current day out of retries", async t => {
  const { createSqliteD1Shim } = await import("../support/relay-runtime.ts");
  const { readFileSync } = await import("node:fs");
  const { runScheduled, DIST_STATS_CRON, DIST_RETRY_CRON } = await import("../../apps/web/src/server/telemetry-routes.ts");
  const { countDistributionRequest, distributionHealthy } = await import("@vaportown/adapters");
  const { db, d1 } = createSqliteD1Shim();
  t.after(() => db.close());
  db.exec(readFileSync("packages/db/migrations/0011_distribution_health.sql", "utf8"));
  db.exec(readFileSync("packages/db/migrations/0012_distribution_requests.sql", "utf8"));
  const today = Math.floor(scheduled / 86_400_000);
  for (const age of [8, 7, 1, 1, 0]) await countDistributionRequest(d1, today - age, "cli_script");
  await countDistributionRequest(d1, today - 1, "check_ok");
  const received: SanitizedEvent[][] = [];
  const __telemetryFetch = async (url: string, init?: RequestInit) => {
    if (url === POSTHOG_BATCH_URL) {
      const batch: SanitizedEvent[] = JSON.parse(String(init?.body)).batch;
      if (batch[0]!.event === "dist_requests") {
        received.push(batch);
        if (received.length === 1) throw new Error("lost acknowledgment");
      }
      return new Response(null);
    }
    if (url.startsWith("https://api.github.com/")) return Response.json([release(1)]);
    if (url.endsWith("/vapor-music")) return Response.json({ downloads: 2 });
    return new Response(null, { status: 404 });
  };
  const server = { ...env, DB: d1, __telemetryFetch };
  const tick = (n: number) => runScheduled({ cron: n ? DIST_RETRY_CRON : DIST_STATS_CRON,
    scheduledTime: scheduled + (n ? (30 * n - 10) * 60_000 : 0) }, server);
  await assert.rejects(tick(0), /Distribution collection failed/);
  assert.equal(await distributionHealthy(d1, scheduled), false);
  await countDistributionRequest(d1, today, "cli_script");
  await tick(1);
  await tick(2);
  assert.equal(await distributionHealthy(d1, scheduled), true);
  assert.equal(received.length, 2);
  assert.deepEqual(received[0], received[1]);
  const events = received[0]!;
  assert.equal(new Set(events.map(e => e.uuid)).size, 3);
  assert.deepEqual(events.map(e => e.properties.count).sort(), [1, 1, 2]);
  for (const e of events) {
    assert.equal(e.distinct_id, "dist:requests:vapor");
    assert.deepEqual(Object.keys(e.properties).sort(), ["$geoip_disable", "$process_person_profile", "count", "package", "route", "source"]);
    assert.equal(e.properties.$process_person_profile, false);
    assert.equal(e.properties.$geoip_disable, true);
    assert.ok([1, 7].includes(today - Date.parse(e.timestamp!) / 86_400_000));
  }
  assert.deepEqual(db.prepare("SELECT day,total FROM distribution_requests").all().map(r => [r.day, r.total]), [[today, 2]]);
});
