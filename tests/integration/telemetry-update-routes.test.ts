// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, it } from "node:test";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import { DIST_RETRY_CRON, DIST_STATS_CRON } from "../../apps/web/src/server/telemetry-routes.ts";
import { resetUpdateCheckStateForTests, UPDATE_POLICY, type UpdateCacheLike } from "../../apps/web/src/server/update-check.ts";
import { buildDeployWranglerConfig } from "../../scripts/deploy-config.mjs";

const TOKEN = "phc_testProjectKey123";

interface Upstream {
  url: string;
  init: RequestInit | undefined;
}

function recorder(respond: (url: string) => Response | Promise<Response> = () => new Response("{}", { status: 200 })) {
  const calls: Upstream[] = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return respond(url);
  };
  return { calls, fetchImpl };
}

function ctx() {
  const pending: Promise<unknown>[] = [];
  return { pending, waitUntil: (p: Promise<unknown>) => void pending.push(p) };
}

let ipCounter = 0;
function batchRequest(body: unknown, init: { headers?: Record<string, string>; path?: string; raw?: BodyInit } = {}) {
  ipCounter++;
  return new Request(`https://vapor.town${init.path ?? "/t/batch"}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": `203.0.113.${ipCounter % 250}`,
      "x-forwarded-for": "198.51.100.7",
      cookie: "vt_session=secret-session",
      "user-agent": "Mozilla/5.0 private agent",
      ...init.headers,
    },
    body: init.raw ?? JSON.stringify(body),
  });
}

const cliEvent = {
  event: "command_run",
  distinct_id: "3f1c0e3c-5b6a-4f0e-9a51-6f5b6a0c9d21",
  uuid: "6f1c0e3c-5b6a-4f0e-9a51-6f5b6a0c9d21",
  timestamp: "2026-12-09T10:00:00Z",
  properties: {
    app: "vapor-cli",
    app_version: "0.8.0",
    channel: "stable",
    os: "macos",
    os_version: "15.2",
    arch: "aarch64",
    install_method: "script",
    schema_v: 1,
    command: "pool",
    exit_class: "ok",
    duration_bucket: "<1s",
    $ip: "203.0.113.9",
    $set: { email: "ana@example.com" },
    cwd: "/Users/ana/src/secret-repo",
    prompt: "fix the bug in payroll",
  },
};

describe("telemetry proxy through the Worker", () => {
  it("keeps a Music score out of error messages, stack traces, and location fields", async () => {
    const up = recorder();
    const c = ctx();
    const origin = "https://vapor.town";
    const tail = "v19.108/A=p(1)private-notes?mix=private-mix";
    const cases = [
      ["/music/" + tail, "/music/score"],
      ["/MuSiC/" + tail, "/music/score"],
      ["/music?x=mix(private-notes)", "/music"],
      ["/MUSIC#p(mix'private-notes)", "/music"],
    ] as const;
    const batch = cases.map(([path]) => {
      const score = origin + path;
      return {
        event: "$exception",
        distinct_id: "anon_0011aabb2233445566778899",
        properties: {
          app: "vaportown-web", $current_url: score, filename: score,
          $exception_message: "Failed to load " + score,
          $exception_stack_trace_raw: score + "\nat play (https://vapor.town/assets/player.js:2:1)",
        },
      };
    });
    const response = await worker.fetch(batchRequest({ batch }),
      { POSTHOG_TOKEN: TOKEN, __telemetryFetch: up.fetchImpl }, c);
    assert.equal(response.status, 200);
    await Promise.all(c.pending);
    assert.equal(up.calls.length, 1);
    const raw = String(up.calls[0]!.init?.body);
    assert.doesNotMatch(raw, /private-|v19\./);
    const forwarded = JSON.parse(raw).batch;
    assert.equal(forwarded.length, cases.length);
    for (const [i, [, expected]] of cases.entries()) {
      const props = forwarded[i].properties;
      const route = origin + expected;
      assert.equal(props.$current_url, route);
      assert.equal(props.filename, route);
      assert.equal(props.$exception_message, "Failed to load " + route);
      assert.equal(props.$exception_stack_trace_raw, route + "\nat play (https://vapor.town/assets/player.js:2:1)");
    }
  });

  // spec[verify telemetry.proxy.filter]
  // spec[verify telemetry.proxy.no-address]
  it("forwards only allowlisted data with the injected key, after answering", async () => {
    const up = recorder();
    const c = ctx();
    const env: WorkerEnv = { POSTHOG_TOKEN: TOKEN, __telemetryFetch: up.fetchImpl };
    const response = await worker.fetch(
      batchRequest({ batch: [cliEvent, { event: "made_up", distinct_id: "x", properties: { app: "vapor-cli" } }] }),
      env,
      c,
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 1 });
    assert.equal(c.pending.length, 1);
    await Promise.all(c.pending);
    assert.equal(up.calls.length, 1);
    const call = up.calls[0]!;
    assert.equal(call.url, "https://us.i.posthog.com/batch/");
    const headers = new Headers(call.init?.headers);
    assert.equal(headers.get("cookie"), null);
    assert.equal(headers.get("x-forwarded-for"), null);
    assert.equal(headers.get("cf-connecting-ip"), null);
    assert.equal(headers.get("user-agent"), "vapor.town telemetry proxy");
    const sent = JSON.parse(String(call.init?.body)) as { api_key: string; batch: { event: string; properties: Record<string, unknown> }[] };
    assert.equal(sent.api_key, TOKEN);
    assert.equal(sent.batch.length, 1);
    const props = sent.batch[0]!.properties;
    assert.equal(props.$geoip_disable, true);
    assert.equal(props.$process_person_profile, false);
    for (const leaked of ["$ip", "$set", "cwd", "prompt"]) assert.equal(props[leaked], undefined, leaked);
    assert.equal(props.command, "pool");
    assert.ok(!JSON.stringify(sent).includes("203.0.113"));
  });

  it("accepts SDK aliases and gzip bodies", async () => {
    for (const path of ["/t/i/v0/e", "/t/batch/", "/t/e"]) {
      const up = recorder();
      const c = ctx();
      const raw = gzipSync(Buffer.from(JSON.stringify(path === "/t/e" ? cliEvent : { batch: [cliEvent] })));
      const response = await worker.fetch(
        batchRequest(null, { path, raw, headers: { "content-encoding": "gzip" } }),
        { POSTHOG_TOKEN: TOKEN, __telemetryFetch: up.fetchImpl },
        c,
      );
      assert.equal(response.status, 200, path);
      await Promise.all(c.pending);
      assert.equal(up.calls.length, 1, path);
    }
  });

  it("discards everything under the kill switch, without a token, or past the size limit", async () => {
    const cases: [WorkerEnv, Request][] = [
      [{ POSTHOG_TOKEN: TOKEN, TELEMETRY_ENABLED: "false" }, batchRequest({ batch: [cliEvent] })],
      [{}, batchRequest({ batch: [cliEvent] })],
      [{ POSTHOG_TOKEN: TOKEN }, batchRequest(null, { raw: JSON.stringify({ batch: [cliEvent], pad: "x".repeat(300 * 1024) }) })],
      [{ POSTHOG_TOKEN: TOKEN }, batchRequest(null, { raw: "{not json" })],
    ];
    for (const [env, request] of cases) {
      const up = recorder();
      const c = ctx();
      const response = await worker.fetch(request, { ...env, __telemetryFetch: up.fetchImpl }, c);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { status: 1 });
      await Promise.all(c.pending);
      assert.equal(up.calls.length, 0);
    }
  });

  it("rate-limits one address without failing its requests", async () => {
    const up = recorder();
    const c = ctx();
    const env: WorkerEnv = { POSTHOG_TOKEN: TOKEN, __telemetryFetch: up.fetchImpl, __clock: { nowMs: () => 1_000 } };
    for (let i = 0; i < 130; i++) {
      const response = await worker.fetch(batchRequest({ batch: [cliEvent] }, { headers: { "cf-connecting-ip": "192.0.2.77" } }), env, c);
      assert.equal(response.status, 200);
    }
    await Promise.all(c.pending);
    assert.equal(up.calls.length, 120);
  });

  it("serves no flags and the remote config", async () => {
    const flags = await worker.fetch(new Request("https://vapor.town/t/flags", { method: "POST", body: "{}" }), {});
    assert.deepEqual(await flags.json(), { featureFlags: {}, featureFlagPayloads: {}, flags: {}, errorsWhileComputingFlags: false });

    const on = await worker.fetch(new Request("https://vapor.town/t/config"), { POSTHOG_TOKEN: TOKEN });
    assert.equal(on.headers.get("cache-control"), "public, max-age=3600");
    assert.deepEqual(await on.json(), { enabled: true, sampleRate: 1.0, minVersion: {} });
    const off = await worker.fetch(new Request("https://vapor.town/t/config"), { POSTHOG_TOKEN: TOKEN, TELEMETRY_ENABLED: "false" });
    assert.equal(((await off.json()) as { enabled: boolean }).enabled, false);
    const noToken = await worker.fetch(new Request("https://vapor.town/t/config"), {});
    assert.equal(((await noToken.json()) as { enabled: boolean }).enabled, false);
  });
});

function release(tag: string, opts: { prerelease?: boolean; draft?: boolean; assets?: { name: string; download_count: number }[] } = {}) {
  return {
    tag_name: tag,
    draft: opts.draft ?? false,
    prerelease: opts.prerelease ?? false,
    published_at: "2026-12-08T12:00:00Z",
    assets: opts.assets ?? [{ name: "vapor-release.json", download_count: 3 }],
  };
}

const GITHUB_RELEASES = [
  release("v0.9.0-beta.1", { prerelease: true }),
  release("v0.8.1"),
  release("v0.8.0"),
  release("v0.9.5", { draft: true }),
  release("mcpb-v9.9.9"),
  release("v0.7.9"),
];

function memoryCache(): UpdateCacheLike & { store: Map<string, Response> } {
  const store = new Map<string, Response>();
  return {
    store,
    async match(key) {
      return store.get(key)?.clone();
    },
    async put(key, response) {
      store.set(key, response);
    },
  };
}

describe("update check through the Worker", () => {
  beforeEach(() => resetUpdateCheckStateForTests());

  function env(respond: (url: string) => Response, extra: Partial<WorkerEnv> = {}) {
    const up = recorder(respond);
    const cache = memoryCache();
    let now = Date.parse("2026-12-09T12:00:00Z");
    const e: WorkerEnv = { __telemetryFetch: up.fetchImpl, __updateCache: cache, __clock: { nowMs: () => now }, ...extra };
    return { up, cache, env: e, advance: (ms: number) => void (now += ms) };
  }
  const ok = () => new Response(JSON.stringify(GITHUB_RELEASES), { status: 200 });
  const check = (query: string, e: WorkerEnv) => worker.fetch(new Request(`https://vapor.town/api/update/check?${query}`), e);

  // spec[verify update.policy.reviewed]
  it("serves installer withdrawals without a release lookup, even during a rate limit", async (t) => {
    t.mock.property(UPDATE_POLICY.products.vapor!, "blocked", ["0.8.0"]);
    const h = env(() => new Response("rate limited", { status: 429 }));
    const query = "product=vapor&version=0.8.0&channel=stable&os=linux&arch=x86_64&install=script";
    const accept = "application/vnd.vapor.withdrawals+json";
    const withdrawals = (method = "GET") => worker.fetch(new Request(`https://vapor.town/api/update/check?${query}`, {
      method, headers: { accept },
    }), h.env);
    const response = await withdrawals();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), accept);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("vary"), "Accept");
    assert.deepEqual(await response.json(), { blocked: ["0.8.0"] });
    assert.equal(h.up.calls.length, 0);
    // The updater on a script install sends the same URL and needs release discovery.
    assert.equal((await check(query, h.env)).status, 503);
    assert.equal((await withdrawals()).status, 200);
    const head = await withdrawals("HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.body, null);
    assert.equal(h.up.calls.length, 1);
  });

  it("answers the newest stable release with the policy and no cookies", async () => {
    const h = env(ok);
    const response = await check("product=vapor&version=0.8.0&channel=stable&os=macos&arch=aarch64&install=script", h.env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "public, max-age=300");
    assert.equal(response.headers.get("vary"), "Accept");
    assert.equal(response.headers.get("set-cookie"), null);
    const body = (await response.json()) as Record<string, unknown> & { latest: Record<string, unknown> };
    assert.equal(body.product, "vapor");
    assert.equal(body.channel, "stable");
    assert.deepEqual(body.latest, {
      version: "0.8.1",
      publishedAt: "2026-12-08T12:00:00Z",
      tag: "v0.8.1",
      manifestUrl: "https://github.com/vaportown/vapor/releases/download/v0.8.1/vapor-release.json",
      notesUrl: "https://github.com/vaportown/vapor/releases/tag/v0.8.1",
      critical: false,
    });
    assert.equal(body.rolloutPercent, 100);
    assert.deepEqual(body.blocked, []);
    assert.equal(body.minSupported, null);
    assert.equal(body.checkedAt, "2026-12-09T12:00:00.000Z");
    assert.equal(body.iosPurchaseLinkEnabled, undefined);
    const gh = h.up.calls[0]!;
    assert.equal(gh.url, "https://api.github.com/repos/vaportown/vapor/releases?per_page=30");
    assert.equal(new Headers(gh.init?.headers).get("user-agent"), "vapor.town github.com/vaportown/vaportown");
  });

  it("offers prereleases only on the beta channel", async () => {
    const h = env(ok);
    const body = (await (await check("product=vapor&version=0.8.0&channel=beta", h.env)).json()) as { latest: { version: string } };
    assert.equal(body.latest.version, "0.9.0-beta.1");
  });

  // spec[verify identity.free.no-sales]
  it("tells every iOS build to hide the link to buy a plan, since there is none to buy", async () => {
    const h = env(ok);
    const read = async (version: string, product = "vapor-ios") =>
      (await (await check(`product=${product}&version=${version}&os=ios&install=appstore`, h.env)).json()) as Record<string, unknown>;
    for (const version of ["", "garbage", "0.14.23", "0.14.24-beta.1", "0.14.24", "0.15.0", "1.0.0<script>", "0.014.024", "9999999999.1.0"]) {
      assert.equal((await read(version)).iosPurchaseLinkEnabled, false, version);
    }
    const ios = await read("0.14.24");
    assert.equal(ios.minSupported, null);
    assert.equal((await read("0.15.0", "vapor-mac")).iosPurchaseLinkEnabled, undefined);
    const latest = ios.latest as { notesUrl: string; manifestUrl: string | null; appcastUrl?: string };
    assert.match(latest.notesUrl, /vaportown\/vapor-mac\/releases/);
    assert.equal(latest.manifestUrl, null);
    assert.equal(latest.appcastUrl, undefined);
  });

  it("directs the retired Mac companion to the switching guide without an install", async () => {
    const feed = [{ name: "appcast.xml", download_count: 1 }];
    const h = env(() => new Response(JSON.stringify([
      release("desktop-switch", { assets: feed }),
      release("ios-v0.14.122", { assets: [] }),
      release("v0.14.121", { assets: feed }),
    ])));
    for (const channel of ["stable", "beta"]) {
      const url = "product=vapor-mac&version=0.14.0&channel=" + channel;
      const response = await check(url, h.env);
      assert.equal(response.status, 200);
      const body = await response.json() as Record<string, unknown>;
      assert.equal(body.latest, null);
      assert.equal(body.migrationUrl, "https://vapor.town/docs/mac-app#switch");
      assert.equal(body.minSupported, null);
      assert.deepEqual(body.blocked, []);
      assert.equal(body.channel, channel);
      assert.equal(h.up.calls.length, 0);
    }
    // Warm the shared repository cache. The notice and the internal beta
    // must not appear as versions for a public iOS installation.
    const ios = await (await check("product=vapor-ios&version=0.14.0", h.env)).json() as Record<string, unknown>;
    const latest = ios.latest as Record<string, unknown>;
    assert.equal(latest.version, "0.14.121");
    assert.equal(latest.appcastUrl, undefined);
    assert.equal(ios.minSupported, null);
    assert.equal(ios.migrationUrl, undefined);
    const cached = await (await check("product=vapor-mac&version=0.14.121", h.env)).json() as Record<string, unknown>;
    assert.equal(cached.latest, null);
    assert.equal(h.up.calls.length, 1);
  });

  it("keeps the Browser Sparkle appcast independent of the Mac companion", async () => {
    const h = env(() =>
      new Response(JSON.stringify([release("v0.14.3", { assets: [{ name: "appcast.xml", download_count: 1 }] })])),
    );
    const browser = (await (await check("product=vapor-browser&version=0.14.0", h.env)).json()) as { latest: Record<string, unknown> };
    assert.equal(browser.latest.manifestUrl, null);
    assert.equal(browser.latest.appcastUrl, "https://github.com/vaportown/vapor-browser/releases/download/v0.14.3/appcast.xml");
  });

  it("caps latest at a pin and never returns a blocked version", async () => {
    const { selectLatest, normalizeReleases } = await import("../../apps/web/src/server/update-check.ts");
    const releases = normalizeReleases(GITHUB_RELEASES, "vapor");
    const base = { repo: "vaportown/vapor", rolloutPercent: 100, blocked: [] as string[], minSupported: null, critical: [] as string[], pinnedLatest: null as string | null };
    assert.equal(selectLatest(releases, "stable", { ...base, pinnedLatest: "0.8.0" })?.version, "0.8.0");
    assert.equal(selectLatest(releases, "stable", { ...base, pinnedLatest: "0.8.5" })?.version, "0.8.1");
    assert.equal(selectLatest(releases, "stable", { ...base, pinnedLatest: "0.8.1", blocked: ["0.8.1"] })?.version, "0.8.0");
    assert.equal(selectLatest(releases, "stable", { ...base, pinnedLatest: "0.1.0" }), null);
    assert.equal(selectLatest(releases, "stable", { ...base, blocked: ["0.8.1"] })?.version, "0.8.0");
  });

  it("shares one GitHub lookup between concurrent checks", async () => {
    const h = env(ok);
    await Promise.all([1, 2, 3, 4].map(() => check("product=vapor&version=0.8.0", h.env)));
    assert.equal(h.up.calls.length, 1);
  });

  it("returns 404 for an unknown product", async () => {
    const h = env(ok);
    assert.equal((await check("product=emacs&version=1.0.0", h.env)).status, 404);
    assert.equal(h.up.calls.length, 0);
  });

  it("caches GitHub for ten minutes and serves the stale copy when GitHub rate-limits", async () => {
    let limited = false;
    const h = env(() =>
      limited
        ? new Response("rate limited", { status: 403, headers: { "x-ratelimit-reset": "0" } })
        : ok(),
    );
    await check("product=vapor&version=0.8.0", h.env);
    await check("product=vapor&version=0.8.0", h.env);
    assert.equal(h.up.calls.length, 1);
    limited = true;
    h.advance(11 * 60 * 1000);
    resetUpdateCheckStateForTests(); // a new isolate: only the Cache API copy remains
    const stale = await check("product=vapor&version=0.8.0", h.env);
    assert.equal(stale.status, 200);
    assert.equal(((await stale.json()) as { latest: { version: string } }).latest.version, "0.8.1");
    assert.equal(h.up.calls.length, 2);
    // The brake holds further GitHub requests back for at least a minute.
    await check("product=vapor&version=0.8.0", h.env);
    assert.equal(h.up.calls.length, 2);
  });

  it("answers 503 when GitHub fails and nothing is cached", async () => {
    const h = env(() => new Response("down", { status: 502 }));
    const response = await check("product=vapor-browser&version=0.7.0", h.env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
  });

  it("counts checks anonymously when an Analytics Engine binding exists", async () => {
    const points: unknown[] = [];
    const h = env(ok, { UPDATE_CHECKS: { writeDataPoint: (p) => void points.push(p) } });
    await check("product=vapor&version=0.8.0&channel=stable&os=linux&arch=x86_64&install=brew&id=leak", h.env);
    await check("product=vapor&version=0.8.0-ana_laptop.local&os=solaris", h.env);
    assert.deepEqual(points, [
      { indexes: ["vapor"], blobs: ["vapor", "0.8.0", "linux", "x86_64", "brew", "stable"], doubles: [1] },
      { indexes: ["vapor"], blobs: ["vapor", "unknown", "unknown", "unknown", "unknown", "stable"], doubles: [1] },
    ]);
  });

  it("keeps the committed policy well-formed", () => {
    const policy = JSON.parse(readFileSync("apps/web/src/data/update-policy.json", "utf8")) as {
      products: Record<string, { repo: string; rolloutPercent: number; blocked: string[]; critical: string[] }>;
    };
    assert.deepEqual(Object.keys(policy.products).sort(), ["vapor", "vapor-browser", "vapor-ios", "vapor-mac"]);
    for (const [name, p] of Object.entries(policy.products)) {
      assert.match(p.repo, /^vaportown\/[a-z-]+$/, name);
      assert.ok(p.rolloutPercent >= 0 && p.rolloutPercent <= 100, name);
      for (const v of [...p.blocked, ...p.critical]) assert.match(v, /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/, name);
    }
  });
});

describe("daily distribution counts", () => {
  it("sends personless dist_downloads events from GitHub, npm, and PyPI", async () => {
    const sent: { api_key: string; batch: { event: string; distinct_id: string; uuid: string; properties: Record<string, unknown> }[] }[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      if (url === "https://us.i.posthog.com/batch/") {
        sent.push(JSON.parse(String(init?.body)));
        return new Response("{}", { status: 200 });
      }
      if (url.startsWith("https://api.github.com/repos/vaportown/vapor/releases")) {
        return new Response(JSON.stringify([release("v0.7.9", { assets: [{ name: "vapor-v0.7.9-aarch64-apple-darwin.tar.gz", download_count: 42 }] })]));
      }
      if (url.startsWith("https://api.github.com/")) return new Response(JSON.stringify([release("v1.0.0")]));
      if (url === "https://api.npmjs.org/downloads/point/last-day/vapor-music") {
        return new Response(JSON.stringify({ downloads: 35, package: "vapor-music" }));
      }
      if (url.startsWith("https://api.npmjs.org/")) return new Response("{\"error\":\"not found\"}", { status: 404 });
      if (url === "https://pypistats.org/api/packages/vapor-trail/recent") {
        return new Response(JSON.stringify({ data: { last_day: 7, last_week: 20, last_month: 50 } }));
      }
      return new Response("not found", { status: 404 });
    };
    const env: WorkerEnv = { POSTHOG_TOKEN: TOKEN, __telemetryFetch: fetchImpl };
    const at = Date.parse("2026-12-09T04:17:00Z");
    await worker.scheduled({ cron: DIST_STATS_CRON, scheduledTime: at }, env);
    assert.equal(sent.length, 10);
    const events = sent.slice(0, -1).flatMap(s => s.batch);
    assert.equal(sent.at(-1)!.batch.length, 10);
    for (const e of sent.at(-1)!.batch) {
      assert.equal(e.event, "dist_collection");
      assert.equal(e.properties.$process_person_profile, false);
      assert.equal(e.properties.status, e.properties.package === "vapor-diagrams" ? "unpublished" : "ok");
    }
    assert.equal(sent[0]!.api_key, TOKEN);
    assert.deepEqual(
      events.map((e) => [e.distinct_id, e.properties.package, e.properties.version, e.properties.asset, e.properties.count, e.properties.window]),
      [
        ["dist:github:vapor", "vapor", "v0.7.9", "vapor-v0.7.9-aarch64-apple-darwin.tar.gz", 42, "cumulative"],
        ...["vapor-mac", "vapor-browser", "vapor-trail", "vapor-grid", "vapor-music", "vapor-ui"].map(name =>
          ["dist:github:" + name, name, "v1.0.0", "vapor-release.json", 3, "cumulative"]),
        ["dist:npm:vapor-music", "vapor-music", null, null, 35, "last_day"],
        ["dist:pypi:vapor-trail", "vapor-trail", null, null, 7, "last_day"],
      ],
    );
    for (const e of events) {
      assert.equal(e.event, "dist_downloads");
      assert.equal(e.properties.$process_person_profile, false);
    }
    // A rerun on the same day repeats the same uuids.
    await worker.scheduled({ cron: DIST_STATS_CRON, scheduledTime: at + 3_600_000 }, env);
    assert.deepEqual(sent.slice(10, -1).flatMap(s => s.batch.map(e => e.uuid)), events.map(e => e.uuid));
  });

  it("does nothing without a token, under the kill switch, or for another cron", async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls++;
      return new Response("[]");
    };
    await worker.scheduled({ cron: DIST_STATS_CRON, scheduledTime: 0 }, { __telemetryFetch: fetchImpl });
    await worker.scheduled({ cron: DIST_STATS_CRON, scheduledTime: 0 }, { POSTHOG_TOKEN: TOKEN, TELEMETRY_ENABLED: "false", __telemetryFetch: fetchImpl });
    await worker.scheduled({ cron: "0 * * * *", scheduledTime: 0 }, { POSTHOG_TOKEN: TOKEN, __telemetryFetch: fetchImpl });
    assert.equal(calls, 0);
  });

  it("installs the cron trigger and optional dataset only in the production config", () => {
    const base = JSON.parse(readFileSync("apps/web/wrangler.jsonc", "utf8")) as Record<string, unknown>;
    assert.equal(base.triggers, undefined);
    assert.equal(base.analytics_engine_datasets, undefined);
    const prodEnv = { accountId: "0".repeat(32), databaseId: "00000000-0000-0000-0000-000000000000", databaseName: "db", appOrigin: "https://example.test", emailFrom: "a@example.test" };
    const plain = buildDeployWranglerConfig(base, prodEnv, "a".repeat(40));
    assert.deepEqual(plain.triggers, { crons: [DIST_STATS_CRON, DIST_RETRY_CRON] });
    assert.equal(plain.analytics_engine_datasets, undefined);
    const withDataset = buildDeployWranglerConfig(base, { ...prodEnv, updateAnalyticsDataset: "vapor_update_checks", telemetryEnabled: "false" }, "a".repeat(40));
    assert.deepEqual(withDataset.analytics_engine_datasets, [{ binding: "UPDATE_CHECKS", dataset: "vapor_update_checks" }]);
    assert.equal(withDataset.vars.TELEMETRY_ENABLED, "false");
  });
});
