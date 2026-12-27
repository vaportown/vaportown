// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { runDistStats } from "../../apps/web/src/server/dist-stats.ts";
import { POSTHOG_BATCH_URL, type SanitizedEvent } from "../../apps/web/src/server/telemetry-proxy.ts";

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
        assert.equal(init?.redirect, "error");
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
    assert.equal(retry.sent, 106);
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
  assert.equal(ids.length, 6);
  fail = false;
  await tick(50);
  assert.deepEqual(ids.slice(6), ids.slice(0, 6));
  assert.deepEqual(reports, [20, 50].map(offset => new Date(scheduled + offset * minute).toISOString()));
  assert.equal(db.prepare("SELECT scheduled_ms FROM distribution_health").get()?.scheduled_ms, scheduled);
  await tick(80);
  await tick(1440 - 10);
  assert.equal(ids.length, 12);
  await tick(1440 + 20);
  assert.equal(ids.length, 18);
  assert.notDeepEqual(ids.slice(12), ids.slice(0, 6));
  await tick(110);
  assert.equal(ids.length, 18);
});
