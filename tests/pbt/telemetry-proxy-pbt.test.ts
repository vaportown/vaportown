// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { commonPropsLine } from "../../apps/web/src/data/privacy.ts";
import { TELEMETRY_CLIENTS, type TelemetryPropRule } from "../../apps/web/src/data/telemetry-events.ts";
import {
  MAX_EVENTS,
  type SanitizedEvent,
  createRateLimiter,
  forwardablePropsFor,
  handleTelemetryRequest,
  rateLimitKey,
  sanitizeBatch,
  sanitizeEvent,
  sanitizeValue,
  scrubText,
} from "../../apps/web/src/server/telemetry-proxy.ts";
import { compareSemver, iosPurchaseLinkEnabled } from "../../apps/web/src/server/update-check.ts";

it("fails closed for unsupported iOS clients and absent or disabled purchase policies", () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 2 }), fc.nat(20), fc.nat(50), (major, minor, patch) => {
    const version = [major, minor, patch].join(".");
    assert.equal(iosPurchaseLinkEnabled(false, version), false);
    assert.equal(iosPurchaseLinkEnabled(undefined, version), false);
    assert.equal(iosPurchaseLinkEnabled(true, version), major > 0 || minor > 14 || (minor === 14 && patch >= 24));
    assert.equal(iosPurchaseLinkEnabled(true, version + "-preview"), false);
    assert.equal(iosPurchaseLinkEnabled(true, "0" + version), false);
  }));
});

const ALL_APPS = TELEMETRY_CLIENTS.flatMap((client) => client.apps);
const ALL_EVENTS = [...new Set(TELEMETRY_CLIENTS.flatMap((client) => Object.keys(client.events)))];
const ALL_PROPS = [
  ...new Set(TELEMETRY_CLIENTS.flatMap((client) => [
    ...Object.keys(client.common),
    ...Object.values(client.events).flatMap((spec) => Object.keys(spec.props)),
  ])),
];
const HOSTILE_PROPS = ["$ip", "$set", "$set_once", "email", "path", "cwd", "prompt", "argv", "$geoip_city_name", "token", "__proto__", "constructor"];

const anyValue = fc.oneof(
  fc.string(),
  fc.constantFrom("ok", "macos", "vapor-cli", "0.8.0", "14.2", "a".repeat(64), "/Users/ana/src/repo", "ana@example.com", "https://vapor.town/docs?q=secret#x"),
  fc.integer(),
  fc.double(),
  fc.boolean(),
  fc.constant(null),
  fc.array(fc.string(), { maxLength: 3 }),
  fc.dictionary(fc.string({ maxLength: 8 }), fc.string(), { maxKeys: 3 }),
);

const rawEvent = fc.record({
  event: fc.oneof(fc.constantFrom(...ALL_EVENTS, "toString", "__proto__", "constructor", "hasOwnProperty"), fc.string({ maxLength: 20 })),
  distinct_id: fc.oneof(
    fc.uuid(),
    fc.string({ maxLength: 40 }),
    fc.constant("ana@example.com"),
    fc.constant("dist:github:vapor"),
    fc.constant(`acct_${"ab".repeat(16)}`),
    fc.constant("anon_00112233445566778899aabb"),
  ),
  uuid: fc.oneof(fc.uuid(), fc.string({ maxLength: 10 })),
  timestamp: fc.oneof(fc.date({ noInvalidDate: true }).map((d) => d.toISOString()), fc.string({ maxLength: 10 })),
  properties: fc.dictionary(
    fc.oneof(fc.constantFrom(...ALL_PROPS, ...HOSTILE_PROPS), fc.string({ maxLength: 12 })),
    anyValue,
    { maxKeys: 20 },
  ).chain((props) => fc.constantFrom(...ALL_APPS, "unknown-app").map((app) => ({ ...props, app }))),
});

// Built at runtime so the public-repo secret scanner does not mistake the fixture for a key.
const FAKE_AWS_KEY = ["AK", "IA", "ABCDEFGHIJKLMNOP"].join("");

describe("telemetry proxy sanitizer", () => {
  // The proxy and /privacy build their lists from the same schema. Keep this
  // upper bound independent so a new usage field cannot approve itself.
  // spec[verify telemetry.proxy.filter]
  it("keeps usage fields within the reviewed client and event scopes", async () => {
    const fields = new Map([
      ["native", "app_version build channel os os_version arch install_method schema_v $lib_version"],
      ["native.command_run", "command exit_class duration_bucket"],
      ["native.feature_used", "feature"],
      ["native.update_checked", "result"],
      ["native.update_applied", "from_version to_version method"],
      ["native.session_started", "harness"],
      ["native.rotation_performed", "harness"],
      ["native.$feature_flag_called", "$feature_flag $feature_flag_response"],
      ["web", "$current_url $pathname $host site_id surface commit_sha viewport_w viewport_h online $session_id " +
        "$referrer $referring_domain utm_source utm_medium utm_campaign $browser $browser_version $os $os_version $device_type"],
      ["web.page_load_vitals", "ttfb_ms dom_content_loaded_ms load_ms fcp_ms lcp_ms cls transfer_kb nav_type"],
      ["web.install_command_copied", "install_target lang"],
      ["web.aicharts_action", "action placement model other_model layout snapshot"],
      ["web.download_cta_clicked", "cta_location cta_target"],
      ["web.checkout_flow", "action plan reason"],
      ["web.auth_flow_failed", "method reason"],
      ["web.device_pairing_failed", "reason"],
    ]);
    // Crash and error reports have a separate disclosure, including scrubbed text.
    const diagnostics = new Set(["native.$exception", "web.$exception", "web.chunk_load_error", "web.chunk_load_recovery_reload"]);
    const names = [...ALL_PROPS, ...HOSTILE_PROPS, "repo_label", "repository", "branch", "hostname", "transcript"];
    const sample = Object.fromEntries(names.map((name) => [name, "sample_repo"]));
    const rules = new Map<string, Set<string>>();
    const userId = `acct_${"ab".repeat(16)}`;
    const batch = [];
    for (const { id, apps, common, events } of TELEMETRY_CLIENTS) {
      assert.ok(id === "native" || id === "web");
      const disclosure = commonPropsLine(id);
      for (const name of Object.keys(common)) {
        assert.ok(disclosure.includes("`" + name + "`"), `Missing disclosure for ${id}.${name}`);
      }
      const shared = fields.get(id);
      assert.ok(shared, `Review usage fields for ${id}`);
      const anon = id === "native" ? "123e4567-e89b-42d3-a456-426614174000" : "anon_00112233445566778899aabb";
      for (const [event, spec] of Object.entries(events)) {
        const scope = `${id}.${event}`;
        if (diagnostics.has(scope)) continue;
        const approved = new Set([
          "app", "$lib", "$process_person_profile", "$geoip_disable",
          ...shared.split(" "), ...(fields.get(scope)?.split(" ") ?? []),
        ]);
        if (event === "$identify") approved.add("$anon_distinct_id");
        for (const [key, rule] of Object.entries({ ...common, ...spec.props })) {
          assert.notEqual(rule.kind, "text", `Unexpected free-text rule on usage event ${scope}.${key}`);
          assert.notEqual(rule.kind, "exception_list", `Unexpected exception_list rule on usage event ${scope}.${key}`);
        }
        for (const app of apps) {
          const allowed = forwardablePropsFor(app, event);
          assert.ok(allowed, `Missing usage event ${app}.${event}`);
          for (const key of allowed) assert.ok(approved.has(key), `Review usage field ${scope}.${key} for ${app}`);
          rules.set(`${app}.${event}`, approved);
          batch.push({
            event,
            distinct_id: event === "aicharts_action" ? anon : userId,
            transcript: "not_an_event_field",
            properties: {
              ...sample, app, $anon_distinct_id: anon, utm_campaign: "Sample Person",
              $lib: id === "native" ? "sdk" : app, $lib_version: "1.2.3",
            },
          });
        }
      }
    }

    // Inspect the outgoing body as well as the rules, including proxy-added fields.
    const uuid = "e69bb90b-9178-45ad-842f-9648702ad13d";
    const timestamp = new Date(0).toISOString();
    for (const metadata of [{}, { uuid }, { timestamp }, { uuid, timestamp }]) {
      const expected = new Map(rules);
      const inputs = batch.map((item) => ({ ...item, ...metadata }));
      const sent: SanitizedEvent[] = [];
      assert.ok(inputs.length > 0);
      for (let offset = 0; offset < inputs.length; offset += MAX_EVENTS) {
        const pending: Promise<unknown>[] = [];
        const request = new Request("https://example.invalid/t/batch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ batch: inputs.slice(offset, offset + MAX_EVENTS) }),
        });
        await handleTelemetryRequest(request, { POSTHOG_TOKEN: ["phc", "fixture"].join("_") }, {
          now: () => 0,
          limiter: createRateLimiter(),
          waitUntil: (task) => pending.push(task),
          fetch: async (_, init) => {
            sent.push(...JSON.parse(String(init?.body)).batch);
            return new Response("ok");
          },
        });
        await Promise.all(pending);
      }
      assert.equal(sent.length, inputs.length);
      for (const item of sent) {
        const scope = `${item.properties.app}.${item.event}`;
        const approved = expected.get(scope);
        assert.ok(approved, `Unexpected usage event ${scope}`);
        const fields = ["distinct_id", "event", "properties", ...Object.keys(metadata)].sort();
        assert.deepEqual(Object.keys(item).sort(), fields);
        assert.equal(item.distinct_id, item.event === "aicharts_action" ? "anon_00112233445566778899aabb" : userId);
        assert.equal(item.uuid, metadata.uuid);
        assert.equal(item.timestamp, metadata.timestamp);
        for (const key of Object.keys(item.properties)) assert.ok(approved.has(key), `Unexpected usage field ${scope}.${key}`);
        assert.equal(item.properties.$geoip_disable, true);
        if (item.properties.app === "vaportown-web") {
          assert.equal(item.properties.$lib, "vaportown-web");
          assert.equal(item.properties.$lib_version, undefined);
        } else {
          assert.equal(item.properties.$lib, "sdk");
          assert.equal(item.properties.$lib_version, "1.2.3");
        }
        if (scope === "vaportown-web.$pageview") assert.equal(item.properties.utm_campaign, "Sample Person");
        if (scope === "vapor-cli.command_run") assert.equal(item.properties.command, "sample_repo");
        expected.delete(scope);
      }
      assert.equal(expected.size, 0);
    }
  });

  // spec[verify telemetry.proxy.filter]
  it("never forwards a property outside the event's allowlist, and never $ip", () => {
    fc.assert(
      fc.property(fc.array(rawEvent, { maxLength: 30 }), (batch) => {
        const { events } = sanitizeBatch({ batch });
        for (const event of events) {
          const app = event.properties.app;
          assert.equal(typeof app, "string");
          const allowed = forwardablePropsFor(app as string, event.event);
          assert.ok(allowed, `event ${event.event} for ${String(app)} must be allowlisted`);
          for (const key of Object.keys(event.properties)) {
            assert.ok(allowed.has(key), `property ${key} leaked on ${event.event}`);
          }
          assert.equal(Object.hasOwn(event.properties, "$ip"), false);
          assert.equal(event.properties.$geoip_disable, true);
          assert.ok(/^(?:[0-9a-f-]{36}|anon_[0-9a-f]+|acct_[0-9a-f]{32})$/i.test(event.distinct_id), event.distinct_id);
          // Only a signed-in user id may create a person profile.
          if (!event.distinct_id.startsWith("acct_")) assert.equal(event.properties.$process_person_profile, false);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("keeps only values that satisfy each property's rule, and is idempotent", () => {
    fc.assert(
      fc.property(rawEvent, (raw) => {
        const once = sanitizeEvent(raw);
        if (!once) return;
        const client = TELEMETRY_CLIENTS.find((c) => c.apps.includes(once.properties.app as string))!;
        for (const [key, value] of Object.entries(once.properties)) {
          const rule: TelemetryPropRule | undefined = client.events[once.event]?.props[key] ?? client.common[key];
          if (!rule) continue;
          assert.deepEqual(sanitizeValue(rule, value), value, `${key} is not a fixed point`);
        }
        assert.deepEqual(sanitizeEvent(once), once);
      }),
      { numRuns: 300 },
    );
  });

  it("caps a batch at the event limit", () => {
    const event = { event: "app_daily_active", distinct_id: "3f1c0e3c-5b6a-4f0e-9a51-6f5b6a0c9d21", properties: { app: "vapor-cli" } };
    const { events, dropped } = sanitizeBatch({ batch: Array.from({ length: MAX_EVENTS + 25 }, () => event) });
    assert.equal(events.length, MAX_EVENTS);
    assert.equal(dropped, 25);
  });

  it("scrubs home paths, emails, and secrets from any text", () => {
    const secret = fc.constantFrom(
      "/Users/ana/work",
      "/home/bob/.ssh/id_ed25519",
      "ana.lee@example.com",
      "Bearer abc.def.ghi",
      "sk-ant-api03-abcdefghijkl",
      "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln",
      "token=hunter2",
      "password=hunter2",
      FAKE_AWS_KEY,
      "https://user:pass@example.com/x",
    );
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), secret, fc.string({ maxLength: 40 }), (pre, s, post) => {
        const out = scrubText(`${pre} ${s} ${post}`);
        assert.ok(!/\/Users\/ana|\/home\/bob|example\.com/.test(out), out);
        assert.ok(!/ana\.lee@example\.com/.test(out), out);
        assert.ok(!/hunter2|abcdefghijkl|user:pass|c2ln/.test(out) && !out.includes(FAKE_AWS_KEY), out);
        assert.ok(out.length <= 1024);
      }),
      { numRuns: 300 },
    );
  });

  it("keeps site URLs to origin and a published route", () => {
    assert.equal(sanitizeValue({ kind: "site_url" }, "https://vapor.town/docs/faq?q=private#top"), "https://vapor.town/docs/faq");
    assert.equal(sanitizeValue({ kind: "site_url" }, "https://evil.example/x"), undefined);
    assert.equal(sanitizeValue({ kind: "site_url" }, "/docs?x=1"), "/docs");
    assert.equal(sanitizeValue({ kind: "site_url" }, "https://vapor.town/music/v19.c4e4g4.private"), "https://vapor.town/music/score");
    assert.equal(sanitizeValue({ kind: "site_url" }, "/auth/verify/abc123"), "/other");
    assert.equal(sanitizeValue({ kind: "site_url" }, "https://vapor.town/assets/index-AbC123.js"), "https://vapor.town/assets/index-AbC123.js");
  });

  it("redacts URLs as [url] and paths as [path], keeping vapor.town routes", () => {
    assert.equal(scrubText("open https://example.com/a?token=1 failed"), "open [url] failed");
    assert.equal(scrubText("read ~/notes.md and /etc/hosts and C:\\Users\\x"), "read [path] and [path] and [path]");
    assert.equal(scrubText("at f (https://vapor.town/assets/a.js:1:5)"), "at f (https://vapor.town/assets/a.js:1:5)");
    assert.equal(scrubText("at f (https://vapor.town/docs?q=secret)"), "at f (https://vapor.town/docs)");
    assert.equal(scrubText("https://vapor.town/unknown/.."), "https://vapor.town/");
    assert.equal(scrubText("https://vapor.town/unknown/%2e%2E?private"), "https://vapor.town/");
    assert.equal(scrubText("https://vapor.town/unknown/."), "https://vapor.town/other");
    assert.equal(scrubText("ratio 1/2 ok"), "ratio 1/2 ok");
  });

  it("keeps script coordinates while reducing page addresses in error text", () => {
    fc.assert(fc.property(
      fc.constantFrom("vapor.town", "www.vapor.town", "vaportown.co", "www.vaportown.co"),
      fc.stringMatching(/^[A-Za-z0-9._-]{1,40}$/),
      fc.constantFrom("v19.", "v20/", "v100.", "v19.A=(a,b);"),
      (host, label, version) => {
        const site = "https://" + host;
        const score = "/music/" + version + "example-" + label + "/A=notes?mix=private#part";
        const stack = "at render (" + site + "/assets/player.js:7:3)";
        const message = "Open " + site + score + "\n" + stack;
        assert.equal(scrubText(message), "Open " + site + "/music/score\n" + stack);
        assert.ok(!scrubText("See " + score).includes("example-"));
        // The URL parser resolves a parent segment before route grouping.
        assert.equal(scrubText(site + "/unknown/" + label), site + (label === ".." ? "/" : "/other"));
      },
    ));
  });

  it("drops CLI source file names while preserving the symbol and line", () => {
    fc.assert(fc.property(fc.string({ maxLength: 80 }), fc.nat(), (part, lineno) => {
      const symbol = { module: "engine", function: "run", lineno, in_app: true };
      const frames = ["lib.rs", "crates/" + part + "/lib.rs", part].map((filename) => ({ ...symbol, filename }));
      const list = sanitizeValue({ kind: "exception_list" }, [
        { type: "panic", value: "panic (message withheld)", stacktrace: { frames } },
      ]) as { stacktrace: { frames: unknown[] } }[];
      assert.deepEqual(list[0]!.stacktrace.frames, frames.map(() => symbol));
    }));
  });

  it("drops directories from stack frame modules", () => {
    const list = sanitizeValue({ kind: "exception_list" }, [
      { type: "E", value: "x", stacktrace: { frames: [{ module: "/Users/ana/src/app/main.rs", function: "run" }, { module: "~\\lib\\x.dll" }] } },
    ]) as { stacktrace: { frames: { module?: string }[] } }[];
    assert.deepEqual(list[0]!.stacktrace.frames.map((f) => f.module), ["main.rs", "x.dll"]);
  });

  it("rejects names with dots, colons, or capitals", () => {
    for (const bad of ["pool.import", "a:b", "Pool", "x".repeat(33), ""]) assert.equal(sanitizeValue({ kind: "name" }, bad), undefined, bad);
    assert.equal(sanitizeValue({ kind: "name" }, "pool_import-2"), "pool_import-2");
    assert.equal(sanitizeValue({ kind: "build" }, "0.8.0+abc.1"), "0.8.0+abc.1");
  });

  it("drops timestamps outside the last week or more than an hour ahead", () => {
    const now = Date.parse("2026-12-09T12:00:00Z");
    const base = { event: "app_daily_active", distinct_id: "3f1c0e3c-5b6a-4f0e-9a51-6f5b6a0c9d21", properties: { app: "vapor-cli" } };
    assert.equal(sanitizeEvent({ ...base, timestamp: "2026-12-09T11:00:00Z" }, now)?.timestamp, "2026-12-09T11:00:00.000Z");
    assert.equal(sanitizeEvent({ ...base, timestamp: "2026-11-01T00:00:00Z" }, now)?.timestamp, undefined);
    assert.equal(sanitizeEvent({ ...base, timestamp: "2027-01-01T00:00:00Z" }, now)?.timestamp, undefined);
  });

  it("keys IPv6 rate limits by /64", () => {
    assert.equal(rateLimitKey("2001:db8:1:2:3:4:5:6"), "2001:db8:1:2::/64");
    assert.equal(rateLimitKey("2001:db8:1:2::9"), "2001:db8:1:2::/64");
    assert.equal(rateLimitKey("2001:db8::1"), "2001:db8:0:0::/64");
    assert.equal(rateLimitKey("203.0.113.9"), "203.0.113.9");
  });
});

describe("update check versions", () => {
  const semver = fc
    .tuple(fc.nat(30), fc.nat(30), fc.nat(30), fc.option(fc.constantFrom("alpha", "beta.1", "beta.2", "rc.1", "1"), { nil: undefined }))
    .map(([a, b, c, pre]) => `${a}.${b}.${c}${pre ? `-${pre}` : ""}`);

  it("orders versions as a total order consistent with semver", () => {
    fc.assert(
      fc.property(semver, semver, semver, (a, b, c) => {
        assert.equal(Math.sign(compareSemver(a, b)), -Math.sign(compareSemver(b, a)));
        if (compareSemver(a, b) <= 0 && compareSemver(b, c) <= 0) assert.ok(compareSemver(a, c) <= 0);
      }),
    );
    assert.ok(compareSemver("0.8.0-beta.1", "0.8.0") < 0);
    assert.ok(compareSemver("0.8.0-beta.2", "0.8.0-beta.10") < 0);
    assert.ok(compareSemver("0.10.0", "0.9.9") > 0);
  });
});

describe("site analytics client", () => {
  it("opts out under Do Not Track, Global Privacy Control, or WebDriver", async () => {
    const { isOptedOut } = await import("../../apps/web/src/lib/analytics.ts");
    fc.assert(
      fc.property(
        fc.option(fc.constantFrom("1", "0", "unspecified"), { nil: undefined }),
        fc.option(fc.boolean(), { nil: undefined }),
        fc.option(fc.boolean(), { nil: undefined }),
        (dnt, gpc, webdriver) => {
          const nav: { doNotTrack?: string; globalPrivacyControl?: boolean; webdriver?: boolean } = {};
          if (dnt !== undefined) nav.doNotTrack = dnt;
          if (gpc !== undefined) nav.globalPrivacyControl = gpc;
          if (webdriver !== undefined) nav.webdriver = webdriver;
          assert.equal(isOptedOut(nav), dnt === "1" || gpc === true || webdriver === true);
        },
      ),
    );
    assert.equal(isOptedOut(undefined), true);
  });

  it("reports a music score page by section, not by its score text", async () => {
    const { reportablePath } = await import("../../apps/web/src/lib/analytics.ts");
    assert.equal(reportablePath("/music/v19.abc.def"), "/music/score");
    assert.equal(reportablePath("/music/docs"), "/music/docs");
    assert.equal(reportablePath("/docs/faq"), "/docs/faq");
    assert.equal(reportablePath("/auth/verify/secret"), "/other");
  });

  it("passes the site's own event shapes through the proxy intact", () => {
    const common = {
      app: "vaportown-web",
      $current_url: "https://vapor.town/docs/faq",
      $pathname: "/docs/faq",
      $host: "vapor.town",
      $lib: "vaportown-web",
      $process_person_profile: true,
      site_id: "vaportown",
      commit_sha: "a".repeat(40),
      viewport_w: 1440,
      viewport_h: 900,
      online: true,
    };
    const identify = sanitizeEvent({ event: "$identify", distinct_id: `acct_${"9f".repeat(16)}`, properties: { ...common, $anon_distinct_id: "anon_0011aabb2233445566778899" } });
    assert.deepEqual(identify?.properties, { ...common, $anon_distinct_id: "anon_0011aabb2233445566778899", $geoip_disable: true });
    const vitals = sanitizeEvent({
      event: "page_load_vitals",
      distinct_id: "anon_0011aabb2233445566778899",
      properties: { ...common, $process_person_profile: false, ttfb_ms: 80, load_ms: 900, nav_type: "navigate" },
    });
    assert.equal(vitals?.properties.ttfb_ms, 80);
    assert.equal(vitals?.properties.nav_type, "navigate");

    const copied = sanitizeEvent({
      event: "install_command_copied",
      distinct_id: "anon_0011aabb2233445566778899",
      properties: {
        ...common,
        $process_person_profile: false,
        install_target: "mac",
        lang: "bash",
        clipboard: "curl -fsSL https://secret.example/token=abc",
        path: "/Users/ana/secret",
      },
    });
    assert.equal(copied?.properties.install_target, "mac");
    assert.equal(copied?.properties.lang, "bash");
    assert.equal(Object.hasOwn(copied?.properties ?? {}, "clipboard"), false);
    assert.equal(Object.hasOwn(copied?.properties ?? {}, "path"), false);

    const badTarget = sanitizeEvent({
      event: "install_command_copied",
      distinct_id: "anon_0011aabb2233445566778899",
      properties: {
        ...common,
        $process_person_profile: false,
        install_target: "/Users/ana/install.sh",
        lang: "Bash Script",
      },
    });
    assert.equal(badTarget?.properties.install_target, undefined);
    assert.equal(badTarget?.properties.lang, undefined);

    const cta = sanitizeEvent({
      event: "download_cta_clicked",
      distinct_id: "anon_0011aabb2233445566778899",
      properties: {
        ...common,
        $process_person_profile: false,
        cta_location: "home_hero",
        cta_target: "download",
        email: "ana@example.com",
      },
    });
    assert.equal(cta?.properties.cta_location, "home_hero");
    assert.equal(cta?.properties.cta_target, "download");
    assert.equal(Object.hasOwn(cta?.properties ?? {}, "email"), false);
  });

  it("keeps the site's visit attribution and drops a referrer's query", async () => {
    const { landingAttribution, userAgentProperties } = await import("../../apps/web/src/lib/attribution.ts");
    const attribution = {
      ...landingAttribution("https://vapor.town/?utm_source=hn&utm_campaign=launch", "https://news.ycombinator.com/item?id=1"),
      ...userAgentProperties("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15"),
      $session_id: "0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b",
    };
    const page = sanitizeEvent({
      event: "$pageview",
      distinct_id: "anon_0011aabb2233445566778899",
      properties: { app: "vaportown-web", $current_url: "https://vapor.town/", $pathname: "/", $host: "vapor.town", $lib: "vaportown-web", ...attribution },
    });
    for (const [key, value] of Object.entries(attribution)) assert.equal(page?.properties[key], value, key);
    assert.equal(page?.properties["$referrer"], "https://news.ycombinator.com");
     const leaky = (referrer: string) => sanitizeEvent({
      event: "$pageview", distinct_id: "anon_0011aabb2233445566778899",
      properties: { app: "vaportown-web", $current_url: "https://vapor.town/", $pathname: "/", $host: "vapor.town", $lib: "vaportown-web", $referrer: referrer },
    })?.properties["$referrer"];
    assert.equal(leaky("https://mail.example/u/me@example.com/inbox"), "https://mail.example", "another site keeps only its origin");
    assert.equal(leaky("https://user:pw@evil.example/a?token=x#f"), "https://evil.example");
    assert.equal(leaky("https://vapor.town/music/v19.abc.def"), "https://vapor.town/music/score");
    assert.equal(leaky("https://docs.google.com/document/d/1AbCdEf/edit"), "https://docs.google.com");
    assert.equal(leaky("javascript:alert(1)"), undefined);
    const withUa = sanitizeEvent({
      event: "$pageview", distinct_id: "anon_0011aabb2233445566778899",
      properties: { app: "vaportown-web", $raw_user_agent: "Mozilla/5.0 (Macintosh)", $browser: "Netscape", $session_id: "not-a-uuid", utm_term: "x", utm_source: "a@b.com" },
    });
    for (const key of ["$raw_user_agent", "$browser", "$session_id", "utm_term", "utm_source"]) assert.equal(withUa?.properties[key], undefined, key);
    assert.equal(leaky("$direct"), "$direct");
  });
});

describe("privacy page", () => {
  it("lists every forwarded event, every server event, and the opt-outs", async () => {
    const { buildMarketingMarkdownDocs } = await import("../../apps/web/src/data/marketing-markdown.ts");
    const { SERVER_TELEMETRY_EVENTS } = await import("../../apps/web/src/data/telemetry-events.ts");
    const doc = buildMarketingMarkdownDocs("https://vapor.town").find((d) => d.fileName === "privacy.md");
    assert.ok(doc);
    const { DOC_PAGES } = await import("../../apps/web/src/data/docs.ts");
    const guide = DOC_PAGES.find((page) => page.path === "/docs/telemetry");
    assert.ok(guide);
    for (const field of ["distinct_id", "uuid", "timestamp"]) {
      const name = "`" + field + "`";
      assert.ok(doc.content.includes(name), `privacy.md omits ${field}`);
      assert.ok(guide.sections.some((section) => section.paragraphs?.some((p) => p.includes(name))),
        `telemetry guide omits ${field}`);
    }
    for (const event of [...ALL_EVENTS, ...SERVER_TELEMETRY_EVENTS.map((e) => e.event)]) {
      assert.ok(doc.content.includes(`\`${event}\``), `privacy.md omits ${event}`);
    }
    for (const needle of ["vapor telemetry disable", "VAPOR_TELEMETRY_DISABLED", "DO_NOT_TRACK", "VAPOR_DISABLE_UPDATES", "Stripe", "GitHub"]) {
      assert.ok(doc.content.includes(needle), needle);
    }
    assert.ok(!doc.content.includes("—"), "no em dashes");
  });
});

describe("telemetry ids and crash fingerprints", () => {
  const INSTALL = "123e4567-e89b-42d3-a456-426614174000";
  const TAB = "anon_0011aabb2233445566778899";
  const ACCOUNT = `acct_${"ab".repeat(16)}`;
  const native = (distinct_id: string, props: Record<string, unknown> = {}, event = "app_daily_active") =>
    sanitizeEvent({ event, distinct_id, properties: { app: "vapor-cli", ...props } });
  const web = (distinct_id: string, props: Record<string, unknown> = {}, event = "$pageview") =>
    sanitizeEvent({ event, distinct_id, properties: { app: "vaportown-web", ...props } });

  it("binds each client to its own kind of anonymous id", () => {
    assert.ok(native(INSTALL));
    assert.ok(native(ACCOUNT));
    assert.equal(native(TAB), null, "a native app never sends a site tab id");
    assert.ok(web(TAB));
    assert.ok(web(ACCOUNT));
    assert.equal(web(INSTALL), null, "the site never sends an install id");
    assert.ok(native(ACCOUNT, { $anon_distinct_id: INSTALL }, "$identify"));
    assert.equal(native(ACCOUNT, { $anon_distinct_id: TAB }, "$identify"), null);
    assert.ok(web(ACCOUNT, { $anon_distinct_id: TAB }, "$identify"));
    assert.equal(web(ACCOUNT, { $anon_distinct_id: INSTALL }, "$identify"), null);
  });

  it("keeps an Apple crash frame's module, offset, and binary UUID, and nothing else", () => {
    const out = sanitizeEvent({
      event: "$exception", distinct_id: INSTALL,
      properties: { app: "vapor-mac", $exception_list: [{ type: "EXC_BAD_ACCESS / SIGSEGV", value: "", stacktrace: { frames: [
        { module: "Vapor", instruction_addr: "0x1A2B", binary_uuid: "123E4567-E89B-42D3-A456-426614174000", platform: "native", in_app: true, filename: "/Users/me/x.swift", abs_path: "/Users/me" },
        { module: "libsystem", instruction_addr: "not-hex", binary_uuid: "nope" },
      ] } }] },
    });
    const frames = ((out?.properties.$exception_list as Array<{ stacktrace: { frames: Array<Record<string, unknown>> } }>)[0]!).stacktrace.frames;
    assert.deepEqual(frames[0], { module: "Vapor", in_app: true, platform: "native", instruction_addr: "0x1a2b", binary_uuid: "123e4567-e89b-42d3-a456-426614174000" });
    assert.deepEqual(frames[1], { module: "libsystem" });
  });

  it("keeps the CLI's 32-hex crash fingerprint and a full sha256", () => {
    assert.equal(native(INSTALL, { $exception_fingerprint: "a".repeat(32) }, "$exception")?.properties.$exception_fingerprint, "a".repeat(32));
    assert.equal(native(INSTALL, { $exception_fingerprint: "b".repeat(64) }, "$exception")?.properties.$exception_fingerprint, "b".repeat(64));
    assert.equal(native(INSTALL, { $exception_fingerprint: "c".repeat(31) }, "$exception")?.properties.$exception_fingerprint, undefined);
  });

  it("drops site events from crawlers by the request's own user agent", async () => {
    const { isBotUserAgent } = await import("../../apps/web/src/server/telemetry-proxy.ts");
    for (const ua of ["Mozilla/5.0 (compatible; Googlebot/2.1)", "Mozilla/5.0 HeadlessChrome/140.0", "facebookexternalhit/1.1"]) assert.equal(isBotUserAgent(ua), true, ua);
    for (const ua of ["Mozilla/5.0 (compatible; bingbot/2.0)", "Mozilla/5.0 (compatible; Yahoo! Slurp)", "Mozilla/5.0 (compatible; YandexBot/3.0)", "Twitterbot/1.0", "Lighthouse"]) assert.equal(isBotUserAgent(ua), true, ua);
    for (const ua of [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      "Mozilla/5.0 (Linux; Android 13; Cubot KingKong 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 12; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
      null,
    ]) assert.equal(isBotUserAgent(ua), false, String(ua));
  });
});


// spec[verify telemetry.proxy.filter]
it("limits aicharts actions to anonymous, catalog-only events", () => {
  const properties = {
    app: "vaportown-web", action: "rates_opened", placement: "pair",
    model: "gpt-6-3-astra", other_model: "gemini-4-carbon", snapshot: "2026-12-20", layout: "narrow",
  };
  const raw = {
    event: "aicharts_action", distinct_id: "anon_00112233445566778899aabb",
    properties: { ...properties, $process_person_profile: true, $current_url: "https://vapor.town/models",
      $session_id: "123e4567-e89b-42d3-a456-426614174000", utm_campaign: "Campaign",
      $referring_domain: "example.org", cost: 340, cache: 52, text: "example", prompt: "example" },
  };
  assert.deepEqual(sanitizeEvent(raw)?.properties, {
    ...properties, $process_person_profile: false, $geoip_disable: true,
  });
  assert.equal(sanitizeEvent({ ...raw, distinct_id: "acct_" + "ab".repeat(16) }), null);
  const foreign = sanitizeEvent({ ...raw, properties: { ...properties, other_model: "secret", placement: "outside" } });
  assert.equal(foreign?.properties.other_model, undefined);
  assert.equal(foreign?.properties.placement, undefined);
});
