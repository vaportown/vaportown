// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { it } from "node:test";
import { unstable_readConfig } from "wrangler";
import { buildDeployWranglerConfig } from "../../scripts/deploy-config.mjs";
import { verifyHealth } from "../../scripts/deploy-health.mjs";
import { WORKER_FIRST } from "../../apps/web/src/server/retired-routes.ts";
import worker from "../../apps/web/src/worker.ts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

const sha = "a".repeat(40);
const env = { accountId: "0".repeat(32), databaseId: "00000000-0000-0000-0000-000000000000", databaseName: "fixture-db", appOrigin: "https://example.test", emailFrom: "signin@example.test" };
const base = JSON.parse(readFileSync("apps/web/wrangler.jsonc", "utf8"));

it("enables reviewed questions, one-time decisions and session input only for the exact production issuer", () => {
  assert.notEqual(base.vars?.PAIRED_NOTIFICATION_ANSWERS_ENABLED, "true");
  assert.notEqual(base.vars?.PAIRED_SESSION_INPUT_ENABLED, "true");
  assert.notEqual(base.vars?.PAIRED_SESSION_DECISIONS_ENABLED, "true");
  const live = buildDeployWranglerConfig(base, { ...env, appOrigin: "https://vapor.town" }, sha);
  assert.equal(live.vars.PAIRED_NOTIFICATION_ANSWERS_ENABLED, "true");
  assert.equal(live.vars.PAIRED_SESSION_INPUT_ENABLED, "true");
  assert.equal(live.vars.PAIRED_SESSION_DECISIONS_ENABLED, "true");
  for (const appOrigin of [env.appOrigin, "https://vapor.town.example", "http://vapor.town", "https://preview.vapor.town"]) {
    const other = buildDeployWranglerConfig(live, { ...env, appOrigin }, sha);
    assert.equal(other.vars.PAIRED_NOTIFICATION_ANSWERS_ENABLED, "false");
    assert.equal(other.vars.PAIRED_SESSION_INPUT_ENABLED, "false");
    assert.equal(other.vars.PAIRED_SESSION_DECISIONS_ENABLED, "false");
  }
});

it("asks the Worker before the files for every address that needs its headers or its answer", () => {
  const rules: string[] = buildDeployWranglerConfig(base, env, sha).assets.run_worker_first;
  assert.ok(rules.length <= 100, "Cloudflare refuses a longer list");
  for (const rule of WORKER_FIRST) assert.ok(rules.includes(rule), rule);
  const matches = (path: string) => rules.some((rule) => new URLPattern({ pathname: rule }).test({ pathname: path }));
  for (const path of ["/", "/docs", "/docs/mac-app", "/pricing", "/privacy", "/browser", "/blog", "/blog/above-the-harness", "/news", "/news/a-story", "/account", "/device", "/auth", "/auth/verify",
    "/music", "/music/play/", "/spaces/", "/api/contact", "/t/batch", "/og/vapor-music.mp4", "/robots.txt", "/sitemap.xml", "/llms.txt", "/llms-full.txt", "/docs.md", "/news/a-story.md"]) {
    assert.ok(matches(path), path);
  }
  // These files go out directly, with the headers in public/_headers.
  for (const path of ["/site.css", "/ripple/ripple.js", "/fonts/a.woff2", "/assets/index-a.js", "/og/vapor.jpg", "/studio-icons/vapor.svg", "/examples/receipt/", "/favicon.svg"]) {
    assert.equal(matches(path), false, path);
  }
});

it("production config binds live email to its configured sender", () => {
  const before = structuredClone(base);
  const deployed = buildDeployWranglerConfig(base, env, sha);
  assert.equal(deployed.vars.AUTH_MODE, "live");
  assert.equal(deployed.vars.COMMIT_SHA, sha);
  assert.deepEqual(deployed.send_email, [{ name: "SEND_EMAIL", allowed_sender_addresses: [env.emailFrom] }]);
  assert.deepEqual(deployed.ratelimits, [
    { name: "PASSKEY_RATE_LIMITER", namespace_id: "2001", simple: { limit: 30, period: 60 } },
    { name: "SPACES_RATE_LIMITER", namespace_id: "2002", simple: { limit: 180, period: 60 } },
  ]);
  assert.deepEqual(base.ratelimits, [
    { name: "PASSKEY_RATE_LIMITER", namespace_id: "1001", simple: { limit: 30, period: 60 } },
    { name: "SPACES_RATE_LIMITER", namespace_id: "1002", simple: { limit: 180, period: 60 } },
  ]);
  assert.deepEqual(base, before);
  assert.equal(base.send_email, undefined, "local development must not gain a remote email capability");

  const withMirror = buildDeployWranglerConfig(
    base,
    { ...env, customDomain: "vapor.town", mirrorDomains: ["vaportown.co"] },
    sha,
  );
  assert.deepEqual(withMirror.routes, [
    { pattern: "vapor.town", custom_domain: true },
    { pattern: "www.vapor.town", custom_domain: true },
    { pattern: "vaportown.co", custom_domain: true },
    { pattern: "www.vaportown.co", custom_domain: true },
  ]);
});

it("the pinned Wrangler parser accepts the production email and rate limit bindings", () => {
  const deployed = buildDeployWranglerConfig(base, env, sha);
  const directory = mkdtempSync(join(tmpdir(), "vaportown-mail-config-"));
  try {
    const configPath = join(directory, "wrangler.json");
    writeFileSync(configPath, JSON.stringify({
      name: "binding-fixture", compatibility_date: base.compatibility_date,
      send_email: deployed.send_email, ratelimits: deployed.ratelimits,
    }));
    const parsed = unstable_readConfig({ config: configPath }, { hideWarnings: true });
    assert.deepEqual(parsed.send_email, deployed.send_email);
    assert.deepEqual(parsed.ratelimits, deployed.ratelimits);
    assert.equal(parsed.send_email[0]?.allowed_sender_addresses?.[0], env.emailFrom);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

it("live health fails closed without an email binding and never sends a probe message", async () => {
  const missing = await worker.fetch(new Request("https://example.test/api/health"), { AUTH_MODE: "live", COMMIT_SHA: sha });
  assert.equal(missing.status, 503);
  const missingBody = await missing.json() as { auth: { mode: string; emailBindingReady: boolean } };
  assert.deepEqual(missingBody.auth, { mode: "live", emailBindingReady: false });
  let sends = 0;
  const ready = await worker.fetch(new Request("https://example.test/api/health"), { AUTH_MODE: "live", COMMIT_SHA: sha, SEND_EMAIL: { async send() { sends++; } } });
  assert.equal(ready.status, 200);
  const data = await ready.json() as { status: string; service: string; commitSha: string; auth: { mode: string; emailBindingReady: boolean } };
  assert.equal(data.commitSha, sha); assert.deepEqual(data.auth, { mode: "live", emailBindingReady: true }); assert.equal(sends, 0);
  const dev = await worker.fetch(new Request("https://example.test/api/health"), { AUTH_MODE: "dev" });
  assert.equal(dev.status, 200);
});

it("live auth uses the native structured payload and configured sender without exposing the sign-in token", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    const sent: unknown[] = [];
    const response = await worker.fetch(new Request("https://example.test/api/auth/magic-link", {
      method: "POST", headers: { "content-type": "application/json", origin: env.appOrigin }, body: JSON.stringify({ email: "customer@example.test" }),
    }), { DB: d1, AUTH_MODE: "live", APP_ORIGIN: env.appOrigin, EMAIL_FROM: env.emailFrom,
      SEND_EMAIL: { async send(message) { sent.push(message); } },
    });
    assert.equal(response.status, 200);
    const result = await response.json() as Record<string, unknown>;
    assert.equal(result.ok, true); assert.equal(result.devPreview, undefined);
    assert.equal(sent.length, 1);
    const message = sent[0] as Record<string, unknown>;
    assert.deepEqual(Object.keys(message).sort(), ["from", "to", "subject", "html", "text"].sort());
    assert.equal(message.from, env.emailFrom); assert.equal(message.to, "customer@example.test");
    assert.equal(typeof message.html, "string"); assert.equal(typeof message.text, "string");
    assert.equal(JSON.stringify(result).includes("?token="), false);
  } finally { db.close(); }
});

it("deployment verification rejects arbitrary 200s, wrong revisions and missing live email readiness", async () => {
  const good = { status: "ok", service: "vaportown", commitSha: sha, auth: { mode: "live", emailBindingReady: true } };
  for (const payload of ["<html>OK</html>", {}, { ...good, service: "other" }, { ...good, status: "degraded" }, { ...good, commitSha: "b".repeat(40) }, { ...good, auth: { mode: "dev", emailBindingReady: true } }, { ...good, auth: { mode: "live", emailBindingReady: false } }]) {
    await assert.rejects(verifyHealth(env.appOrigin, sha, { maxAttempts: 1, fetchImpl: async () => new Response(typeof payload === "string" ? payload : JSON.stringify(payload), { headers: { "content-type": typeof payload === "string" ? "text/html" : "application/json" } }) }));
  }
  const accepted = await verifyHealth(env.appOrigin, sha, { maxAttempts: 1, fetchImpl: async (_input: unknown, init: RequestInit) => {
    assert.equal(init.redirect, "error"); assert.equal(init.cache, "no-store");
    return Response.json(good);
  } });
  assert.equal(accepted.commitSha, sha); assert.equal(accepted.emailBindingReady, true);
});

it("deployment verification retries a stale revision until the exact candidate is served", async () => {
  let requests = 0, delays = 0;
  const verified = await verifyHealth(env.appOrigin, sha, { maxAttempts: 2, delay: async () => { delays++; }, fetchImpl: async () => Response.json({ status: "ok", service: "vaportown", commitSha: ++requests === 1 ? "b".repeat(40) : sha, auth: { mode: "live", emailBindingReady: true } }) });
  assert.equal(verified.attempt, 2); assert.equal(requests, 2); assert.equal(delays, 1);
});

it("waits for a rolling deployment while preserving the six-request limit and exact identity", async () => {
  const prior = "b".repeat(40);
  const run = async (visibleAfter: number, previous: string, ready = true) => {
    const waits: number[] = [];
    let elapsed = 0, requests = 0;
    const response = verifyHealth(env.appOrigin, sha, {
      delay: async (ms: number) => { waits.push(ms); elapsed += ms; },
      fetchImpl: async () => {
        requests++;
        return Response.json({
          service: "vaportown", status: "ok", commitSha: elapsed >= visibleAfter ? sha : previous,
          auth: { mode: "live", emailBindingReady: ready },
        });
      },
    });
    if (visibleAfter <= 60_000 && ready) {
      const receipt = await response;
      assert.equal(receipt.commitSha, sha);
      assert.equal(receipt.attempt, requests);
    } else {
      await assert.rejects(response, /after 6 attempts/);
    }
    assert.equal(requests, 6);
    return waits;
  };
  assert.deepEqual(await run(60_000, prior), [2500, 5000, 10000, 20000, 30000]);
  assert.deepEqual(await run(Infinity, prior), [2500, 5000, 10000, 20000, 30000]);
  assert.deepEqual(await run(Infinity, "bad"), [2500, 2500, 2500, 2500, 2500]);
  assert.deepEqual(await run(0, prior, false), [2500, 2500, 2500, 2500, 2500]);
});

it("production config forwards the annual price and PostHog project id only when set", () => {
  const bare = buildDeployWranglerConfig(base, env, sha);
  for (const name of ["STRIPE_PRICE_ID_ANNUAL", "POSTHOG_PROJECT_ID", "POSTHOG_PERSONAL_API_KEY"]) {
    assert.equal(name in bare.vars, false, `${name} stays unset when the environment leaves it empty`);
  }
  const deployed = buildDeployWranglerConfig(base, { ...env, stripePriceId: "price_monthly", stripePriceIdAnnual: "price_annual", posthogProjectId: "42", secrets: { POSTHOG_PERSONAL_API_KEY: "phx_fixture" } }, sha);
  assert.equal(deployed.vars.STRIPE_PRICE_ID, "price_monthly");
  assert.equal(deployed.vars.STRIPE_PRICE_ID_ANNUAL, "price_annual");
  assert.equal(deployed.vars.POSTHOG_PROJECT_ID, "42");
  assert.equal(JSON.stringify(deployed).includes("phx_fixture"), false, "the personal API key ships only as a Worker secret");
});

it("the deploy workflow passes billing and PostHog settings from the right GitHub store", () => {
  const workflow = readFileSync(".github/workflows/deploy.yml", "utf8");
  const script = readFileSync("scripts/deploy.mjs", "utf8");
  for (const [name, store] of [["STRIPE_PRICE_ID", "vars"], ["STRIPE_PRICE_ID_ANNUAL", "vars"], ["POSTHOG_PROJECT_ID", "vars"], ["POSTHOG_PERSONAL_API_KEY", "secrets"], ["STRIPE_SECRET_KEY", "secrets"], ["ENTERPRISE_BOOKING_URL", "secrets"], ["CONTACT_INBOX", "secrets"]]) {
    assert.match(workflow, new RegExp(`\\n\\s+${name}: \\$\\{\\{ ${store}\\.${name} \\}\\}\\n`), `${name} comes from ${store}`);
    assert.match(script, new RegExp(`process\\.env\\.${name}\\?`), `deploy.mjs reads ${name}`);
  }
  assert.match(script, /POSTHOG_PERSONAL_API_KEY: posthogPersonalApiKey/, "the personal API key is forwarded in the secrets bundle");
  assert.match(script, /ENTERPRISE_BOOKING_URL: enterpriseBookingUrl/);
  assert.match(script, /CONTACT_INBOX: contactInbox/);
});

it("checks the private calendar binding at deployment without sending mail or exposing its URL", async () => {
  const url = "https://calendar.app.google/fixtureOnly";
  const deployed = buildDeployWranglerConfig(base, { ...env, secrets: { ENTERPRISE_BOOKING_URL: url } }, sha);
  assert.deepEqual(deployed, buildDeployWranglerConfig(base, env, sha), "the secret cannot affect public config");
  const { db, d1 } = createSqliteD1Shim();
  let sends = 0;
  try {
    const check = (value: string) => verifyHealth(env.appOrigin, sha, {
      requireBooking: true, maxAttempts: 1,
      fetchImpl: async (healthUrl: string) => {
        const res = await worker.fetch(new Request(healthUrl), {
          DB: d1, AUTH_MODE: "live", COMMIT_SHA: sha, EMAIL_FROM: env.emailFrom, ENTERPRISE_BOOKING_URL: value,
          USER_POOL_DO: { idFromName: (id) => id, get() { throw new Error("Health must not call a live account"); } },
          SEND_EMAIL: { async send() { sends++; } },
        });
        const { timestamp, ...health } = await res.clone().json() as { timestamp: string };
        assert.equal(new Date(timestamp).toISOString(), timestamp);
        assert.deepEqual(health, {
          status: "ok", service: "vaportown", commitSha: sha,
          auth: { mode: "live", emailBindingReady: true },
          enterpriseBookingReady: value === url, contactReady: false,
        });
        return res;
      },
    });
    await assert.rejects(check(""), /booking readiness/);
    await assert.rejects(check("https://example.test/fixtureOnly"), /booking readiness/);
    assert.equal((await check(url)).commitSha, sha);
    assert.equal(sends, 0);
  } finally { db.close(); }
});

it("a deployment with an inbox for the contact form fails when the live Worker can't use it", async () => {
  const inbox = "inbox@example.test";
  const deployed = buildDeployWranglerConfig(base, { ...env, secrets: { CONTACT_INBOX: inbox } }, sha);
  assert.deepEqual(deployed, buildDeployWranglerConfig(base, env, sha), "the inbox can't get into the public settings");
  const { db, d1 } = createSqliteD1Shim();
  let sends = 0;
  try {
    const check = (value?: string) => verifyHealth(env.appOrigin, sha, {
      requireContact: true, maxAttempts: 1,
      fetchImpl: async (healthUrl: string) => {
        const res = await worker.fetch(new Request(healthUrl), {
          DB: d1, AUTH_MODE: "live", COMMIT_SHA: sha, EMAIL_FROM: env.emailFrom, CONTACT_INBOX: value,
          USER_POOL_DO: { idFromName: (id) => id, get() { throw new Error("Health must not call a live account"); } },
          SEND_EMAIL: { async send() { sends++; } },
        });
        assert.equal((await res.clone().text()).includes("example.test"), false, "health never names the inbox");
        return res;
      },
    });
    for (const wrong of [undefined, "", "no address"]) await assert.rejects(check(wrong), /contact form can send/);
    assert.equal((await check(inbox)).commitSha, sha);
    assert.equal(sends, 0);
  } finally { db.close(); }
});

it("stops before it changes anything when the contact form has no inbox to send to", () => {
  // Without the other settings the script never gets as far as Cloudflare.
  const complaints = (CONTACT_INBOX: string) => {
    const run = spawnSync(process.execPath, ["scripts/deploy.mjs", "--preflight"], { encoding: "utf8", timeout: 20_000, env: { PATH: process.env["PATH"], CONTACT_INBOX } });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /CLOUDFLARE_API_TOKEN is required/);
    return run.stderr;
  };
  for (const wrong of ["", "inbox", "<inbox@example.test>", "inbox@example.test,other@example.test"]) {
    assert.match(complaints(wrong), /CONTACT_INBOX must be one email address/, wrong);
  }
  assert.doesNotMatch(complaints("inbox@example.test"), /CONTACT_INBOX/);
  const steps = readFileSync(".github/workflows/deploy.yml", "utf8").split("\n      - name: ").filter((step) => step.includes("node scripts/deploy.mjs"));
  assert.equal(steps.length, 3);
  for (const step of steps) assert.match(step, /\n          CONTACT_INBOX: \$\{\{ secrets\.CONTACT_INBOX \}\}\n/, "every mode checks the settings");
});

it("one more deploy stops the plugin publisher", () => {
  const publisher = JSON.parse(readFileSync("apps/registry/wrangler.jsonc", "utf8"));
  assert.deepEqual(publisher.triggers, { crons: [] }, "an empty list takes the schedule away, a missing one leaves it");
  assert.equal("r2_buckets" in publisher, false, "it can't write to the published files");
  assert.match(readFileSync(".github/workflows/deploy.yml", "utf8"), /wrangler deploy --config apps\/registry\/wrangler\.jsonc/);
});
