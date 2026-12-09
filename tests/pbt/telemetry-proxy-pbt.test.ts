import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { TELEMETRY_CLIENTS } from "../../apps/web/src/data/telemetry-events.ts";
import {
  MAX_EVENTS,
  forwardablePropsFor,
  sanitizeBatch,
  sanitizeEvent,
  sanitizeValue,
  scrubText,
} from "../../apps/web/src/server/telemetry-proxy.ts";
import { compareSemver } from "../../apps/web/src/server/update-check.ts";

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
  distinct_id: fc.oneof(fc.uuid(), fc.string({ maxLength: 40 }), fc.constant("ana@example.com"), fc.constant("dist:github:vapor")),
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
          assert.ok(!event.distinct_id.includes("@"));
          assert.ok(!event.distinct_id.startsWith("dist:"));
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
          const rule = client.events[once.event]?.props[key] ?? client.common[key];
          if (!rule) continue;
          assert.deepEqual(sanitizeValue(rule, value), value, `${key} is not a fixed point`);
        }
        assert.deepEqual(sanitizeEvent(once), once);
      }),
      { numRuns: 300 },
    );
  });

  it("caps a batch at the event limit", () => {
    const event = { event: "app_daily_active", distinct_id: "install-1", properties: { app: "vapor-cli" } };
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
        assert.ok(!/\/Users\/ana|\/home\/bob/.test(out), out);
        assert.ok(!/ana\.lee@example\.com/.test(out), out);
        assert.ok(!/hunter2|abcdefghijkl|user:pass|c2ln/.test(out) && !out.includes(FAKE_AWS_KEY), out);
        assert.ok(out.length <= 1024);
      }),
      { numRuns: 300 },
    );
  });

  it("keeps site URLs to origin and path", () => {
    assert.equal(sanitizeValue({ kind: "site_url" }, "https://vapor.town/docs/faq?q=private#top"), "https://vapor.town/docs/faq");
    assert.equal(sanitizeValue({ kind: "site_url" }, "https://evil.example/x"), undefined);
    assert.equal(sanitizeValue({ kind: "site_url" }, "/docs?x=1"), "/docs");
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
