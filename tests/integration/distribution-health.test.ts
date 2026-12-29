// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";
import { distributionHealthy, needsDistributionRetry, recordDistributionHealth } from "@vaportown/adapters";
import { DIST_STATS_CRON } from "../../apps/web/src/server/telemetry-routes.ts";
import worker from "../../apps/web/src/worker.ts";
import { TELEMETRY_CLIENTS } from "../../apps/web/src/server/telemetry-events.ts";
import { EVENT_PROPERTIES, serverTelemetryEnabled } from "../../apps/web/src/server/posthog-capture.ts";
import { runDistStats } from "../../apps/web/src/server/dist-stats.ts";
import { handleTelemetryRequest, sanitizeEvent } from "../../apps/web/src/server/telemetry-proxy.ts";

const env = { POSTHOG_TOKEN: "phc_fixture" };
const now = Date.parse("2026-12-16T04:17:00Z");
const base = { distinct_id: "ee995681-d78d-4af1-8031-68f59d2d9191", uuid: "4945ac43-67ad-4275-965b-1722b645048f" };

it("never counts an outage as zero downloads and a successful collection", async () => {
  const report = await runDistStats(env, { fetch: async () => new Response(null, { status: 503 }) }, now);
  assert.equal(report.ok, false);
  assert.equal(report.sent, 0);
});

// spec[verify telemetry.event.enumerated]
// spec[verify telemetry.event.never-content]
it("drops repository names that look like commands or features", () => {
  for (const event of ["command_run", "feature_used", "update_applied", "$feature_flag_called"]) {
    const properties = { app: "vapor-cli", command: "sample_repo", feature: "sample_repo", method: "sample_repo", $feature_flag: "sample_repo", $lib: "sample_repo" };
    assert.doesNotMatch(JSON.stringify(sanitizeEvent({ ...base, event, properties })), /sample_repo/);
  }
});

it("keeps retryable batches on the client after upstream failure", async () => {
  const body = JSON.stringify({ batch: [{ ...base, event: "app_daily_active", properties: { app: "vapor-cli" } }] });
  const request = new Request("https://vapor.town/t/batch", { method: "POST", body, headers: { "X-Vapor-Confirm": "1" } });
  const response = await handleTelemetryRequest(request, env, {
    now: () => now, fetch: async () => new Response(null, { status: 503 }),
  });
  assert.equal(response?.status, 503);
});

const migration = readFileSync("packages/db/migrations/0011_distribution_health.sql", "utf8");
const hour = 3_600_000;

it("reports failure independently of PostHog, the cron scheduler and its storage", async t => {
  const { db, d1 } = createSqliteD1Shim();
  t.after(() => db.close());
  let time = now;
  let outage = false;
  const workerEnv = {
    ...env, DB: d1, __clock: { nowMs: () => time },
    __telemetryFetch: async (url: string) => {
      if (url.startsWith("https://api.github.com/")) return Response.json([{ draft: false, tag_name: "v1", assets: [{ name: "vapor", download_count: 0 }] }]);
      if (url.startsWith("https://us.i.posthog.com/")) return new Response(null, { status: outage ? 502 : 200 });
      if (url.endsWith("/vapor-music")) return Response.json({ downloads: 0 });
      return new Response(null, { status: 404 });
    },
  };
  async function check(ok: boolean, method = "GET") {
    const response = await worker.fetch(new Request("https://vapor.town/t/health", { method }), workerEnv);
    assert.equal(response.status, ok ? 200 : 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(await response.text(), method === "GET" ? JSON.stringify({ ok }) : "");
  }
  const cron = () => worker.scheduled({ cron: DIST_STATS_CRON, scheduledTime: time }, workerEnv);
  await check(false);
  db.exec(migration);
  db.exec(migration);
  await check(false);
  await cron();
  await check(true);
  await check(true, "HEAD");
  time += 25 * hour - 1;
  await check(true);
  time++;
  await check(false);
  time += 20 * 60_000; // 05:37 UTC, when the independent probe runs.
  await check(false);
  outage = true;
  await assert.rejects(cron(), /Distribution collection failed/);
  await check(false);
  outage = false;
  await cron();
  await check(true);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM distribution_health").get()?.n, 1);
});

it("requires a single healthy response from the daily probe and a complete transfer", () => {
  const workflow = readFileSync(".github/workflows/distribution-health.yml", "utf8");
  assert.match(workflow, /^        shell: bash$/m); // Enables pipefail for an interrupted transfer.
  const script = workflow.match(/^        run: \|\n((?:          .*\n)+)/m)?.[1];
  assert.ok(script);
  const mock = `curl() {
    local suffix=""
    while [[ $# -gt 1 ]]; do
      if [[ "$1" == --write-out ]]; then
        [[ "$2" == ' %{http_code}' ]] || return 1
        suffix=" $STATUS"
        shift
      fi
      shift
    done
    [[ "$1" == https://vapor.town/t/health ]] || return 1
    printf '%s%s' "$BODY" "$suffix"
    return "$RESULT"
  }\n`;
  const probe = (body: string, status = 200, result = 0) =>
    spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", mock + script], {
      env: { BODY: body, STATUS: String(status), RESULT: String(result) },
    }).status;

  const good = '{"ok":true}';
  assert.equal(probe(good), 0);
  for (const bad of ["", "{}", '{"ok":false}', '{"ok":"true"}', '{"ok":false,"ok":true}', '{"ok":false}' + good, good + good]) {
    assert.notEqual(probe(bad), 0, bad);
  }
  for (const status of [202, 206, 301, 302, 503]) assert.notEqual(probe(good, status), 0, String(status));
  assert.notEqual(probe(good, 200, 28), 0);
});

// Exhaustively compare the atomic SQL transition with the history oracle.
// Every state (empty, or either outcome at each instant) is reachable.
// A dropped write is a stutter. Replaying and reordering use the same transitions.
// One day has one outcome, whichever second its first attempt or a retry reports.
it("model checks both orderings of two scheduled days and arbitrary retries against SQLite", async t => {
  const { db, d1 } = createSqliteD1Shim();
  t.after(() => db.close());
  const day = (at: number) => new Date(at).toISOString().slice(0, 10);
  const midnight = now - now % (24 * hour) + 24 * hour;
  const writes = [midnight - 24 * hour, now, now + 1_000, midnight - 1, midnight, now + 24 * hour, now + 24 * hour + 59_999]
    .flatMap(at => [true, false].map(ok => ({ at, ok })));
  // Without the checks, SQLite compares the bound REAL before converting it.
  const unchecked = migration.replaceAll(/ CHECK \(.*\)/g, "");
  assert.doesNotMatch(unchecked, /CHECK/);
  for (const table of [migration, unchecked]) for (const before of [null, ...writes]) {
    for (const after of [null, ...writes]) {
      db.exec("DROP TABLE IF EXISTS distribution_health");
      db.exec(table);
      if (before) await recordDistributionHealth(d1, before.at, before.ok);
      if (after) await recordDistributionHealth(d1, after.at, after.ok);
      const history = [before, after].filter(w => w !== null);
      const latest = history.map(w => day(w.at)).sort().at(-1);
      const attempts = history.filter(w => day(w.at) === latest);
      const accepted = attempts.some(w => w.ok);
      const stored = db.prepare("SELECT scheduled_ms, succeeded FROM distribution_health").get();
      const recorded = Number(stored?.scheduled_ms);
      assert.equal(stored?.succeeded, history.length ? Number(accepted) : undefined);
      if (history.length) assert.ok(attempts.some(w => w.at === recorded && w.ok === accepted));
      for (const at of [now - 1, now, now + 1_000, midnight - 1, midnight, now + 24 * hour, now + 25 * hour, now + 49 * hour]) {
        const due = !latest || latest < day(at) || (latest === day(at) && !accepted);
        assert.equal(await needsDistributionRetry(d1, at), due);
        assert.equal(await distributionHealthy(d1, at), accepted && recorded <= at && recorded > at - 25 * hour);
      }
    }
  }
});

// spec[verify telemetry.consent.remote-off]
// spec[verify telemetry.proxy.no-address]
it("keeps the kill switch local, retries network failures and never follows an upstream redirect", async () => {
  const body = JSON.stringify({ batch: [{ ...base, event: "install_first_run", properties: { app: "vapor-desktop" } }] });
  const request = () => new Request("https://vapor.town/t/batch", {
    method: "POST", body, headers: { "X-Vapor-Confirm": "1", cookie: "private", "cf-connecting-ip": "192.0.2.1" },
  });
  let calls = 0;
  const deps = {
    now: () => now,
    fetch: async (_url: string, init?: RequestInit) => {
      calls++;
      assert.equal(init?.redirect, "manual");
      assert.equal(new Headers(init.headers).get("x-vapor-confirm"), null);
      assert.doesNotMatch(JSON.stringify(init), /private|192\.0\.2\.1/);
      if (calls === 1) throw new Error("interrupted");
      return new Response(null, { status: 200 });
    },
  };
  for (const flag of ["0", "Off", " false "]) {
    assert.equal(serverTelemetryEnabled({ ...env, TELEMETRY_ENABLED: flag }), false);
    const response = await handleTelemetryRequest(request(), { ...env, TELEMETRY_ENABLED: flag }, deps);
    assert.equal(response?.status, 200);
  }
  for (const name of ["DNT", "Sec-GPC"]) {
    const optedOut = request();
    optedOut.headers.set(name, "1");
    assert.equal((await handleTelemetryRequest(optedOut, env, deps))?.status, 200);
  }
  const interrupted = request();
  Object.defineProperty(interrupted, "body", {
    value: new ReadableStream({ start: controller => controller.error(new Error("interrupted")) }),
  });
  assert.equal((await handleTelemetryRequest(interrupted, env, deps))?.status, 503);
  const limited = await handleTelemetryRequest(request(), env, { ...deps, limiter: { allow: () => false } });
  assert.equal(limited?.status, 429);
  assert.equal(calls, 0);
  assert.equal((await handleTelemetryRequest(request(), env, deps))?.status, 503);
  assert.equal((await handleTelemetryRequest(request(), env, deps))?.status, 200);
  assert.equal(calls, 2);
});

// spec[verify telemetry.privacy.page]
// spec[verify telemetry.privacy.server-events]
it("lists each field the proxy allows on its event row or in shared properties", () => {
  const page = readFileSync("apps/site/pages/privacy.md", "utf8");
  const names = (line: string) => new Set(Array.from(line.matchAll(/`([^`]+)`/g), m => m[1]));
  const check = (section: string, event: string, keys: string[]) => {
    const row = section.split("\n").find(line => line.startsWith("|") && names(line.split("|")[1]!).has(event));
    assert.ok(row, event + " missing from privacy disclosure");
    const fields = names(row.split("|")[2]!);
    for (const key of keys) assert.ok(fields.has(key), event + "." + key);
  };
  const [native, site] = page.split("{#event-fields}")[1]!.split("{#website-fields}");
  const [web, server] = site!.split("The server reports");
  for (const client of TELEMETRY_CLIENTS) {
    const section = client.id === "native" ? native! : web!;
    const common = names(section.split("|")[0]!);
    for (const key of Object.keys(client.common)) assert.ok(common.has(key), client.id + "." + key);
    for (const [name, event] of Object.entries(client.events)) check(section, name, Object.keys(event.props));
  }
  for (const [event, fields] of Object.entries(EVENT_PROPERTIES)) check(server!, event, Object.keys(fields));
  check(server!, "dist_downloads", ["version", "asset", "artifact", "count", "window"]);
  check(server!, "dist_requests", ["route", "count"]);
  check(server!, "dist_collection", ["required", "status", "collected", "accepted"]);
  for (const control of ["vapor telemetry disable", "VAPOR_TELEMETRY_DISABLED", "DO_NOT_TRACK", "VAPOR_TELEMETRY_DEBUG", "DisableTelemetry", "Global Privacy Control"]) {
    assert.ok(page.includes(control), control);
  }
});

it("stores only daily counts for successful redirects and known update checks", async t => {
  const { db, d1 } = createSqliteD1Shim();
  t.after(() => db.close());
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (task: Promise<unknown>) => pending.push(task) };
  const server = { ...env, DB: d1, __clock: { nowMs: () => now }, __telemetryFetch: async () => new Response(null, { status: 503 }) };
  const request = (path: string, init?: RequestInit, setting = "") => worker.fetch(
    new Request("https://vapor.town" + path, init), { ...server, TELEMETRY_ENABLED: setting }, ctx,
  );
  const sample = "/install.sh?private=synthetic";
  for (const init of [{ method: "HEAD" }, { headers: { DNT: "1" } }, { headers: { "Sec-GPC": "1" } }]) {
    assert.equal((await request(sample, init)).status, 302);
  }
  await request(sample, {}, "off");
  await request("/download");
  await request("/api/update/check?product=synthetic");
  assert.equal(pending.length, 0);
  await Promise.all(Array.from({ length: 8 }, () => request(sample, { headers: { cookie: "synthetic" } })));
  await request("/mac/appcast.xml");
  await request("/api/update/check?product=vapor&version=synthetic");
  await Promise.all(pending);
  const rows = db.prepare("SELECT * FROM distribution_requests ORDER BY route").all();
  assert.deepEqual(rows.map(x => [x.day, x.route, x.total]), ["check_unavailable", "cli_script", "desktop_feed"]
    .map((name, i) => [Math.floor(now / 86_400_000), name, i === 1 ? 8 : 1]));
  assert.doesNotMatch(JSON.stringify(rows), /synthetic|private|install\.sh/);
  db.exec("DROP TABLE distribution_requests");
  assert.equal((await request(sample)).status, 302);
  await Promise.all(pending);
});

it("honors the same privacy signals in both counters and isolates an analytics outage", async () => {
  let calls = 0;
  const server = { ...env, UPDATE_CHECKS: { writeDataPoint: () => { calls++; throw new Error("offline"); } },
    __telemetryFetch: async () => new Response(null, { status: 503 }) };
  const url = "https://vapor.town/api/update/check?product=vapor";
  for (const init of [{ method: "HEAD" }, { headers: { DNT: "1" } }, { headers: { "Sec-GPC": "1" } }]) {
    assert.equal((await worker.fetch(new Request(url, init), server)).status, 503);
  }
  assert.equal(calls, 0);
  assert.equal((await worker.fetch(new Request(url), server)).status, 503);
  assert.equal(calls, 1);
});
