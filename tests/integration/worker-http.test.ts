// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, describe, it } from "node:test";
import type {
  D1DatabaseLike,
  D1PreparedStatementLike,
  D1ResultLike,
} from "@vaportown/db";
import { createSoftwareAuthenticator } from "../support/webauthn-authenticator.ts";
import worker, { type AssetsBinding, type WorkerEnv } from "../../apps/web/src/worker.ts";

const ORIGIN = "https://vapor.town";
const out = mkdtempSync(join(tmpdir(), "vapor-worker-"));
execFileSync(process.execPath, ["apps/site/build.mjs"], { env: { ...process.env, OUT: out }, stdio: "pipe" });
after(() => rmSync(out, { recursive: true, force: true }));

/** Pages that only the whole build writes. */
const APP_PAGES = new Map(["/account", "/auth", "/auth/verify", "/device", "/music/", "/music/play/", "/music/embed/", "/spaces/"]
  .map((path) => [path, `<!doctype html><title>${path}</title>`]));
const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", md: "text/markdown; charset=utf-8" };

/** Answers as Cloudflare's asset server does: `/docs` is docs.html, and a folder answers with a slash at its end. */
const ASSETS: AssetsBinding = {
  async fetch(input, init) {
    const request = new Request(input, init);
    const { pathname } = new URL(request.url);
    const page = APP_PAGES.get(pathname);
    if (page) return new Response(request.method === "HEAD" ? null : page, { headers: { "content-type": TYPES.html! } });
    const names = pathname.endsWith("/") ? [`${pathname}index.html`] : [`${pathname}.html`, pathname];
    const file = names.flatMap((name) => [join(out, name), resolve("apps/web/public", "." + name)]).find((name) => existsSync(name) && statSync(name).isFile());
    if (!file) return new Response(null, { status: 404 });
    return new Response(request.method === "HEAD" ? null : readFileSync(file), {
      headers: { "content-type": TYPES[file.split(".").at(-1)!] ?? "application/octet-stream", etag: '"build"', "cache-control": "public, max-age=0, must-revalidate" },
    });
  },
};
const ask = (path: string, init: RequestInit & { cf?: unknown } = {}, env: Partial<WorkerEnv> = {}) => {
  const request = new Request(new URL(path, ORIGIN), init);
  if (init.cf) Object.defineProperty(request, "cf", { value: init.cf });
  return worker.fetch(request, { ASSETS, APP_ORIGIN: ORIGIN, AUTH_MODE: "dev", ...env } as WorkerEnv);
};
const CHROME = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

describe("pages", () => {
  it("moves the index and retires each old edition and feed", async () => {
    for (const method of ["GET", "HEAD"]) {
      for (const suffix of ["", ".md"]) {
        const page = await ask("/news" + suffix, { method });
        assert.equal(page.status, 308);
        assert.equal(page.headers.get("location"), ORIGIN + "/blog" + suffix);
      }
      for (const path of ["/news.json", "/news/rss.xml", "/news/feed.xml", "/news/gpt-6-3-astra-launch", "/news/gpt-6-3-astra-launch.md", "/NEWS/Old/"]) {
        const page = await ask(path, { method });
        assert.equal(page.status, 410, path);
        assert.equal(page.headers.get("x-robots-tag"), "noindex");
        if (method === "HEAD") assert.equal(await page.text(), "");
      }
    }
  });

  const pages = ["/", "/docs", "/docs/mac-app", "/pricing", "/privacy", "/browser", "/blog", "/blog/rex-and-the-layer-above-the-harness", "/account", "/device", "/device?code=ABCD-EFGH", "/auth", "/auth/", "/auth/verify?token=x", "/music", "/music/play"];

  it("serves each one with its security headers, and without a chance for Cloudflare to add a script", async () => {
    for (const path of pages) {
      for (const method of ["GET", "HEAD"]) {
        const page = await ask(path, { method, headers: { accept: CHROME, "sec-fetch-mode": "navigate" } });
        assert.equal(page.status, 200, path);
        assert.match(page.headers.get("content-type")!, /^text\/html/, path);
        assert.equal(page.headers.get("cache-control"), "no-cache, no-transform", path);
        assert.equal(page.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains", path);
        assert.equal(page.headers.get("x-content-type-options"), "nosniff", path);
        assert.equal(page.headers.get("referrer-policy"), path === "/music/play" ? "no-referrer" : "strict-origin-when-cross-origin", path);
        assert.equal((await page.text()).length > 0, method === "GET", path);
      }
    }
  });

  it("keeps the pages behind a sign-in out of search engines", async () => {
    for (const path of ["/account", "/device", "/auth", "/auth/verify"]) assert.equal((await ask(path)).headers.get("x-robots-tag"), "noindex, nofollow", path);
    for (const path of ["/", "/docs", "/blog", "/privacy"]) assert.equal((await ask(path)).headers.get("x-robots-tag"), null, path);
  });

  it("compresses a page for a visitor who takes gzip, since Cloudflare leaves such a page alone", async () => {
    for (const path of ["/", "/docs", "/blog", "/music", "/nothing"]) {
      const small = await ask(path, { cf: { clientAcceptEncoding: "br, gzip" } });
      assert.equal(small.headers.get("content-encoding"), path === "/nothing" ? null : "gzip", path);
      if (path !== "/nothing") assert.match(small.headers.get("vary")!, /Accept-Encoding/);
      for (const cf of [undefined, {}, { clientAcceptEncoding: "br" }, { clientAcceptEncoding: "identity" }]) {
        // Cloudflare rewrites this header on its way in, so it says nothing about the visitor.
        const plain = await ask(path, { cf, headers: { "accept-encoding": "gzip" } });
        assert.equal(plain.headers.get("content-encoding"), null, path);
      }
    }
  });

  it("answers 404 with the site's own page, and a missing file with a line of text", async () => {
    for (const path of ["/Missing-Page", "/docsx", "/404", "/account/extra", "/pricing/extra", "/music/absent/x"]) {
      const page = await ask(path);
      assert.equal(page.status, 404, path);
      assert.equal(page.headers.get("x-robots-tag"), "noindex", path);
      assert.equal(page.headers.get("cache-control"), "no-cache, no-transform", path);
      assert.match(await page.text(), /Vapor/, path);
      const head = await ask(path, { method: "HEAD" });
      assert.equal(head.status, 404, path);
      assert.equal(await head.text(), "", path);
    }
    for (const path of ["/API/HEALTH", "/assets/Gone.js", "/assets/index-gone.js", "/fonts/gone.woff2", "/og/gone.jpg"]) {
      const file = await ask(path, { headers: { accept: "*/*" } });
      assert.equal(file.status, 404, path);
      assert.doesNotMatch(await file.text(), /<html/, path);
    }
    // A stale answer for a script's address would break the page that a later release puts there.
    assert.equal((await ask("/assets/index-gone.js", { headers: { accept: "*/*" } })).headers.get("cache-control"), "no-store");
    // Without the site's files there is still a page.
    const bare = await ask("/nothing", {}, { ASSETS: undefined });
    assert.equal(bare.status, 404);
    assert.match(await bare.text(), /Go to the home page/);
  });

  it("answers a retired address with one step to its place, or with a page that says it is gone", async () => {
    for (const [from, status, to] of [
      ["/tools", 410, null], ["/docs/absent", 410, null], ["/workflows/check-a-guide", 410, null],
      ["/router", 308, "/"], ["/app?ref=x", 302, "/docs/mac-app?ref=x"], ["/download?ref=x", 308, "/?ref=x#install"], ["/Docs/", 308, "/docs"],
      ["/world?city=san-francisco&seed=42", 308, "https://npc.ing/earth?city=san-francisco&seed=42"],
      ["/blog/above-the-harness/index.html", 308, "/blog/rex-and-the-layer-above-the-harness"],
      ["/blog/above-the-harness.md", 308, "/blog/rex-and-the-layer-above-the-harness.md"],
      ["/blog/agent-browsers-and-vapor-browser", 308, "/browser#profile"],
      ["/blog/agent-browsers-and-vapor-browser.md", 308, "/browser.md"],
      ["/blog/multi-forge-pr-shepherd-and-btw-messaging", 308, "/docs#sessions"],
      ["/blog/documentation-drift", 308, "https://github.com/vaportown/cumulus"],
      ["/blog/subscription-yield-measured-locally", 308, "https://aicharts.io/subscriptions"],
      ["/blog/subscription-yield-measured-locally/", 308, "https://aicharts.io/subscriptions"],
      ["/blog/subscription-yield-measured-locally.md", 308, "https://aicharts.io/subscriptions"],
      ["/models/claude-code-usage-limits-max-and-ultra", 308, "https://aicharts.io/subscriptions/claude"],
      ["/models/claude-code-usage-limits-max-and-ultra.md", 308, "https://aicharts.io/subscriptions/claude"],
      ["/models/codex-usage-limits-chatgpt-pro", 308, "https://aicharts.io/subscriptions/codex"],
      ["/models/antigravity-quota-google-ai-ultra", 308, "https://aicharts.io/subscriptions/antigravity"],
      ["/examples/harness-windows.json", 308, "https://aicharts.io/api/subscriptions"],
      ["/examples/subscription-usage.json", 308, "https://aicharts.io/api/subscriptions"],
    ] as const) {
      for (const method of ["GET", "HEAD"]) {
        const response = await ask(from, { method });
        assert.equal(response.status, status, from);
        assert.equal(response.headers.get("location"), to && new URL(to, ORIGIN).href, from);
        // Someone who takes the switch back must not find browsers that redirect for ever.
        if (to) assert.equal(response.headers.get("cache-control"), "public, max-age=3600", from);
        else assert.equal((await response.text()).includes("<h1"), method === "GET", from);
      }
    }
  });

  it("answers an address of 16 KB at once", async () => {
    // An expression that starts over at each slash took a second for the first of these.
    for (const [start, repeated] of [["/a", "/"], ["/music/a", "/"], ["/", "a/"], ["/", "a-"], ["/", "-"], ["/", "."], ["/", "%2F"]] as const) {
      const from = performance.now();
      const response = await ask(start + repeated.repeat(16_000 / repeated.length) + "b");
      const took = performance.now() - from;
      assert.equal(response.status, 404, start + repeated);
      assert.ok(took < 400, `${start}${repeated}${repeated}… took ${Math.round(took)} ms`);
    }
  });

  it("leads capital letters to the page, and leaves scores, protocols, and files alone", async () => {
    for (const [from, to] of [
      ["/MUSIC?mix=AbC", "/music?mix=AbC"],
      ["/Music/Piano-Roll.MD", "/music/piano-roll.md"],
      ["/Music/Legacy", "/music/legacy"],
      ["/MuSic/v19.Glass-Hours/key=D.dor/A=chords:C;pad:x?mix=AbC", "/music/v19.Glass-Hours/key=D.dor/A=chords:C;pad:x?mix=AbC"],
      ["/MUSIC/v18.AbCd.EfGh", "/music/v18.AbCd.EfGh"],
      ["/Docs", "/docs"], ["/PriCing?a=B", "/pricing?a=B"], ["/LLMs.txt", "/llms.txt"],
      ["/BlOg", "/blog"], ["/BlOg/Above-the-Harness", "/blog/rex-and-the-layer-above-the-harness"], ["/ACCOUNT", "/account"],
    ]) {
      for (const method of ["GET", "HEAD"]) {
        const redirect = await ask(from!, { method });
        assert.equal(redirect.status, 308, from);
        assert.equal(redirect.headers.get("location"), ORIGIN + to);
        assert.equal(await redirect.text(), "");
      }
    }
    const post = await ask("/MUSIC", { method: "POST" });
    assert.equal(post.status, 404);
    assert.doesNotMatch(await post.text(), /<html/);
    assert.equal((await ask("/fonts/NERD-FONTS.md")).status, 200);
    assert.equal((await ask("/fonts/other.md")).status, 404);
  });
});

describe("text for programs", () => {
  it("offers the Markdown copy of a page to a program that prefers it", async () => {
    for (const page of ["/docs", "/docs/mac-app", "/privacy", "/browser", "/blog"]) {
      for (const method of ["GET", "HEAD"]) {
        for (const [accept, markdown] of [
          ["text/markdown", true], ["text/html, text/markdown;q=0.2", false], ["text/html;q=0.5, text/markdown;q=0.5", true],
          ["text/markdown;q=0, */*", false], ["text/html;q=0, text/markdown;q=0.2, */*;q=1", true],
          ["text/markdown;q=0.5, application/xhtml+xml, */*;q=0", true], [CHROME, false],
        ] as const) {
          const response = await ask(page, { method, headers: { accept } });
          assert.equal(response.status, 200, page);
          assert.match(response.headers.get("vary")!, /\bAccept(,|$)/, page);
          assert.equal(response.headers.get("content-signal"), "search=yes, ai-input=yes, ai-train=yes");
          assert.match(response.headers.get("content-type")!, markdown ? /^text\/markdown/ : /^text\/html/, `${page} for ${accept}`);
          assert.equal(response.headers.get("link"), markdown ? `<${ORIGIN}${page}>; rel="canonical"` : `<${page}.md>; rel="alternate"; type="text/markdown"`);
          if (markdown) assert.ok(Number(response.headers.get("x-markdown-tokens")) > 0);
        }
      }
    }
    // The home page and the prices have no copy, so there is nothing to choose from.
    assert.match((await ask("/pricing", { headers: { accept: "text/markdown" } })).headers.get("content-type")!, /^text\/html/);
  });

  it("serves the published files with the headers that programs rely on", async () => {
    for (const [path, type, cache, link] of [
      ["/docs.md", "text/markdown", "public, max-age=300", "/docs"],
      ["/blog.md", "text/markdown", "public, max-age=300", "/blog"],
      ["/fonts/NERD-FONTS.md", "text/markdown", "public, max-age=300", null],
      ["/llms.txt", "text/plain", "public, max-age=300", "/llms.txt"],
      ["/llms-full.txt", "text/plain", "public, max-age=300", "/llms-full.txt"],
      ["/sitemap.xml", "application/xml", "no-cache", "/sitemap.xml"],
      ["/blog/atom.xml", "application/atom+xml", "public, max-age=300", "/blog/atom.xml"],
      ["/blog/rss.xml", "application/rss+xml", "public, max-age=300", "/blog/rss.xml"],
      ["/blog/feed.xml", "application/rss+xml", "public, max-age=300", "/blog/feed.xml"],
      ["/models/terminal-bench.json", "application/json", "public, max-age=300", "/models/terminal-bench.json"],
    ] as const) {
      const file = await ask(path);
      assert.equal(file.status, 200, path);
      assert.equal(file.headers.get("content-type"), `${type}; charset=utf-8`, path);
      assert.equal(file.headers.get("cache-control"), cache, path);
      assert.equal(file.headers.get("access-control-allow-origin"), "*", path);
      assert.equal(file.headers.get("x-content-type-options"), "nosniff", path);
      assert.equal(file.headers.get("link"), link && `<${ORIGIN}${link}>; rel="canonical"`, path);
      const text = await file.text();
      assert.ok(text.length > 100, path);
      const head = await ask(path, { method: "HEAD" });
      assert.equal(head.status, 200, path);
      assert.equal(await head.text(), "", path);
    }
    assert.equal((await ask("/news/absent-slug.md")).status, 410);
    // The other host names itself in the text, and gives vapor.town as the source.
    const mirror = await ask("https://vaportown.co/llms.txt");
    assert.doesNotMatch(await mirror.text(), /vaportown\.co\/vaportown\.co/);
    assert.equal(mirror.headers.get("link"), `<${ORIGIN}/llms.txt>; rel="canonical"`);
  });

  it("allows every crawler and keeps the API and the sign-in pages out", async () => {
    const response = await ask("/robots.txt");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type")!, /^text\/plain/);
    const robots = await response.text();
    for (const line of ["User-agent: GPTBot", "User-agent: ClaudeBot", "User-agent: PerplexityBot", "Allow: /api/trail/badge.svg", "Disallow: /api/", "Disallow: /account", `Sitemap: ${ORIGIN}/sitemap.xml`]) {
      assert.ok(robots.includes(line), line);
    }
    assert.equal(await (await ask("/robots.txt", { method: "HEAD" })).text(), "");
  });
});

describe("services", () => {
  it("tells which commit runs, and whether the contact form can send", async () => {
    const SEND_EMAIL = { async send() { throw new Error("health sends nothing"); } } as never;
    const health = async (env: Partial<WorkerEnv>) => (await (await ask("/api/health", {}, { COMMIT_SHA: "test-sha", ...env })).json()) as Record<string, unknown>;
    assert.equal((await health({})).commitSha, "test-sha");
    assert.equal((await health({})).status, "ok");
    assert.equal((await health({ SEND_EMAIL })).contactReady, false);
    assert.equal((await health({ CONTACT_INBOX: "inbox@example.test" })).contactReady, false);
    assert.equal((await health({ SEND_EMAIL, CONTACT_INBOX: "inbox@example.test" })).contactReady, true);
  });

  it("sends a message from the form on the pricing page", async () => {
    const sent: { to: string; replyTo?: string }[] = [];
    const SEND_EMAIL = { async send(message: never) { sent.push(message); } } as never;
    const form = { name: "A. Person", email: "person@example.test", company: "", need: "team", message: "We would like to try it." };
    const post = (env: Partial<WorkerEnv>) => ask("/api/contact", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN }, body: new URLSearchParams(form),
    }, env);
    const off = await post({ SEND_EMAIL });
    assert.equal(off.status, 503, "without an inbox the form says so");
    assert.equal(sent.length, 0);
    const response = await post({ SEND_EMAIL, CONTACT_INBOX: "inbox@example.test" });
    assert.equal(response.status, 200);
    assert.deepEqual(sent.map(({ to, replyTo }) => ({ to, replyTo })), [{ to: "inbox@example.test", replyTo: form.email }]);
    for (const answer of [off, response]) {
      assert.equal(answer.headers.get("cache-control"), "no-store, no-transform");
      assert.equal(answer.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
      assert.equal(answer.headers.get("x-content-type-options"), "nosniff");
      assert.equal(answer.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    }
    assert.equal((await ask("/api/contact")).status, 303);
  });

  it("draws the badge of a trail", async () => {
    const badge = await ask("/api/trail/badge.svg?v=3&tokens=4200000&turns=182&fuel=84.20");
    assert.equal(badge.status, 200);
    assert.match(badge.headers.get("content-type")!, /^image\/svg\+xml/);
  });

  it("turns analytics on only for the real site with a key", async () => {
    const POSTHOG_TOKEN = "phc_test";
    const enabled = async (host: string, env: Partial<WorkerEnv>) =>
      ((await (await ask(`https://${host}/api/analytics/config`, {}, env)).json()) as { enabled: boolean }).enabled;
    assert.equal(await enabled("vapor.town", {}), false);
    assert.equal(await enabled("vapor.town", { POSTHOG_TOKEN }), true);
    assert.equal(await enabled("vaportown.co", { POSTHOG_TOKEN }), true);
    assert.equal(await enabled("preview.example.test", { POSTHOG_TOKEN, APP_ORIGIN: "https://preview.example.test" }), false);
    for (const TELEMETRY_ENABLED of ["false", "0", "off", "OFF"]) assert.equal(await enabled("vapor.town", { POSTHOG_TOKEN, TELEMETRY_ENABLED }), false);
  });

  it("sends http and www to the one address of the site", async () => {
    for (const from of ["http://vapor.town/docs?a=1", "https://www.vapor.town/docs?a=1"]) {
      const response = await ask(from);
      assert.equal(response.status, 301);
      assert.equal(response.headers.get("location"), `${ORIGIN}/docs?a=1`);
    }
  });
});

function createSqliteD1Shim(): { db: DatabaseSync; d1: D1DatabaseLike } {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_init_auth.sql", "0002_billing_relay_push.sql", "0003_checkout_attempts.sql", "0004_user_d1_and_sync_quotas.sql", "0005_passkey_verification.sql", "0006_billing_trial_grace.sql", "0007_enterprise_calls.sql", "0009_iphone_beta.sql", "0010_hosted_field.sql"]) {
    db.exec(readFileSync(resolve(process.cwd(), "packages/db/migrations", file), "utf8"));
  }

  const makeStmt = (sql: string, bound: unknown[] = []): D1PreparedStatementLike => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = db.prepare(sql).get(...(bound as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName !== undefined) return (row[colName] ?? null) as T | null;
      return row as T;
    },
    async all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
      const rows = db.prepare(sql).all(...(bound as never[])) as T[];
      return { success: true, results: rows, meta: { changes: 0 } };
    },
    async run<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
      const res = db.prepare(sql).run(...(bound as never[]));
      return {
        success: true,
        results: [],
        meta: { changes: Number(res.changes), last_row_id: Number(res.lastInsertRowid) },
      };
    },
    async raw<T = unknown[]>(): Promise<T[]> {
      const stmt = db.prepare(sql);
      const rows = stmt.all(...(bound as never[])) as Record<string, unknown>[];
      return rows.map((r) => Object.values(r)) as T[];
    },
  });

  const d1: D1DatabaseLike = {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch<T = unknown>(statements: readonly D1PreparedStatementLike[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const out: D1ResultLike<T>[] = [];
        for (const s of statements) {
          out.push(await s.run<T>());
        }
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
    async exec(query: string) {
      db.exec(query);
      return { count: 1, duration: 0 };
    },
  };

  return { db, d1 };
}

describe("signing in (D1)", () => {
  it("runs full magic-link -> session -> passkey -> replay-rejection -> logout lifecycle over HTTP", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const env: WorkerEnv = {
        DB: d1,
        APP_ORIGIN: "https://vapor.town",
        EMAIL_FROM: "auth@vapor.town",
        AUTH_MODE: "dev",
      };

      // 1. Request magic link
      const reqRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/magic-link", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "https://vapor.town" },
          body: JSON.stringify({ email: "alice@vapor.town" }),
        }),
        env,
      );
      assert.equal(reqRes.status, 200);
      const reqBody = (await reqRes.json()) as {
        ok: boolean;
        devPreview?: { token: string; verifyUrl: string };
      };
      assert.equal(reqBody.ok, true);
      assert.ok(reqBody.devPreview?.token, "dev mode should return devPreview.token");
      const token = reqBody.devPreview.token;

      // 2. Verify magic link -> sets HttpOnly session cookie
      const verifyRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/verify", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "https://vapor.town" },
          body: JSON.stringify({ token }),
        }),
        env,
      );
      assert.equal(verifyRes.status, 200);
      const setCookie = verifyRes.headers.get("set-cookie");
      assert.ok(setCookie && setCookie.includes("vt_session="));
      const cookieHeader = setCookie.split(";")[0] ?? "";

      // 3. Replaying the same magic link must fail with 401
      const replayRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/verify", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "https://vapor.town" },
          body: JSON.stringify({ token }),
        }),
        env,
      );
      assert.equal(replayRes.status, 401);

      // 4. Session check succeeds
      const sessRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/session", {
          headers: { cookie: cookieHeader },
        }),
        env,
      );
      assert.equal(sessRes.status, 200);
      const sessBody = (await sessRes.json()) as {
        authenticated: boolean;
        user?: { email: string };
      };
      assert.equal(sessBody.authenticated, true);
      assert.equal(sessBody.user?.email, "alice@vapor.town");

      // 5. Register a WebAuthn passkey, sign in with it, and reject a replayed assertion
      const authenticator = await createSoftwareAuthenticator();
      const post = (path: string, body: unknown, cookie?: string) => worker.fetch(
        new Request(`https://vapor.town${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "https://vapor.town", ...(cookie ? { cookie } : {}) },
          body: JSON.stringify(body),
        }),
        env,
      );
      const regOptions = (await (await post("/api/auth/passkey/register/options", {}, cookieHeader)).json()) as {
        options: { challenge: string; rp: { id: string }; user: { id: string } };
      };
      const regRes = await post("/api/auth/passkey/register", {
        label: "MacBook Touch ID",
        credential: await authenticator.register(regOptions.options, "https://vapor.town"),
      }, cookieHeader);
      assert.equal(regRes.status, 201);

      const signInOptions = (await (await post("/api/auth/passkey/authenticate/options", {})).json()) as {
        options: { challenge: string; rpId: string };
      };
      const assertion = await authenticator.authenticate(signInOptions.options, "https://vapor.town");
      const pkOk = await post("/api/auth/passkey/verify", { credential: assertion });
      assert.equal(pkOk.status, 200);
      assert.ok(pkOk.headers.get("set-cookie")?.includes("vt_session="));

      const pkReplay = await post("/api/auth/passkey/verify", { credential: assertion });
      assert.equal(pkReplay.status, 401);
      assert.equal(((await pkReplay.json()) as { error: { code: string } }).error.code, "PASSKEY_SIGN_IN_FAILED");

      // The pre-WebAuthn request shape no longer signs anyone in.
      const legacyShape = await post("/api/auth/passkey/verify", { credentialId: authenticator.credentialId, nextCounter: 99 });
      assert.equal(legacyShape.status, 401);

      // 6. Logout revokes session
      const logoutRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/logout", {
          method: "POST",
          headers: { cookie: cookieHeader, "content-type": "application/json", origin: "https://vapor.town" },
          body: "{}",
        }),
        env,
      );
      assert.equal(logoutRes.status, 200);

      const afterLogout = await worker.fetch(
        new Request("https://vapor.town/api/auth/session", {
          headers: { cookie: cookieHeader },
        }),
        env,
      );
      const afterBody = (await afterLogout.json()) as { authenticated: boolean };
      assert.equal(afterBody.authenticated, false);
    } finally {
      db.close();
    }
  });
});
