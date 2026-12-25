// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { SETUP, cumulus, spec, vlint } from "../../apps/web/src/data/guide-setup.ts";
import { CARGO_NOTE, CLI_QUICK_SETUP, CLI_VERSION, HOME, MAC_HOST_SETUP, MAC_BROWSER_VERSION, MAC_VERSION } from "../../apps/web/src/data/product.ts";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { marked } from "marked";
import { resolve, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { before, describe, it } from "node:test";
import type {
  D1DatabaseLike,
  D1PreparedStatementLike,
  D1ResultLike,
} from "@vaportown/db";
import { DEVELOPER_TOOLS } from "../../apps/web/src/data/developer-tools.ts";
import { BLOG_NAV_ITEMS } from "../../apps/web/src/data/blog/manifest.ts";
import { prepareBlog } from "../../apps/web/blog/build.mjs";
import { workflowEmbedHtml } from "../../apps/web/src/data/systems.ts";
import { WORK } from "../../apps/web/src/data/work.ts";
import { TOUR } from "../../apps/web/src/data/tour.ts";
import { createSoftwareAuthenticator } from "../support/webauthn-authenticator.ts";
import worker, { type AssetsBinding, type WorkerEnv } from "../../apps/web/src/worker.ts";

function createPublicAssetsShim(): AssetsBinding {
  const publicRoot = resolve(process.cwd(), "apps/web/public");
  return {
    async fetch(input: RequestInfo | URL): Promise<Response> {
      const reqUrl = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      const rel = reqUrl.pathname.replace(/^\/+/, "");
      const filePath = resolve(publicRoot, rel);
      if (!filePath.startsWith(publicRoot) || !existsSync(filePath)) {
        return new Response("Not Found", { status: 404 });
      }
      return new Response(readFileSync(filePath), { status: 200 });
    },
  };
}

it("serves only the named Markdown attribution under /fonts on GET and HEAD", async () => {
  const notice = "/fonts/NERD-FONTS.md";
  const bytes = readFileSync(resolve("apps/web/public" + notice));
  // A case-insensitive asset store can also find the file under a lowercase name.
  const env: WorkerEnv = {
    ASSETS: {
      async fetch(input) {
        const path = new URL(input instanceof Request ? input.url : input).pathname;
        return new Response(path.toLowerCase() === notice.toLowerCase() ? bytes : "Unlisted file");
      },
    },
  };
  for (const method of ["GET", "HEAD"]) {
    const fetchPage = (path: string) => worker.fetch(new Request("https://vapor.town" + path, { method }), env);
    const response = await fetchPage(notice);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /^text\/markdown\b/);
    if (method === "HEAD") assert.equal(response.body, null);
    else assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    assert.equal((await fetchPage(notice.toLowerCase())).status, 404);
    assert.equal((await fetchPage("/fonts/other.md")).status, 404);
  }
});

// spec[verify ui.design.site-and-app]
it("keeps the foundation URL on a workflow diagram and both HTML fallbacks in sync with the site", async () => {
  const target = "/workflows/check-a-guide";
  const links = (html: string) => html.match(/href="\/styles\/vapor-foundation\.css[^"]*"/g);
  const expected = links(readFileSync(resolve("apps/web/index.html"), "utf8"));
  assert.equal(expected?.length, 1);
  assert.deepEqual(links(workflowEmbedHtml(target)), expected);
  for (const path of ["/workflows/no-such-guide", target + "?rev=unavailable"]) {
    const response = await worker.fetch(new Request("https://vapor.town" + path), {});
    assert.equal(response.status, 404);
    assert.deepEqual(links(await response.text()), expected, path);
  }
});

it("canonicalizes page names and serves the ocean page only for missing documents", async () => {
  const origin = "https://vapor.town";
  const assets = new Map([
    ["/404/", "404 · Page not found"],
    ["/vocab/cursor/", "Cursor"],
    ["/news/gpt-6-3-astra-launch/", "Astra"],
    ["/styles/QR.svg", "Exact asset"],
  ]);
  const env: WorkerEnv = {
    ASSETS: {
      async fetch(input, init) {
        const req = new Request(input, init);
        const path = new URL(req.url).pathname;
        const asset = assets.get(path);
        return new Response(req.method === "HEAD" ? null : asset, { status: asset ? 200 : 404 });
      },
    },
  };
  for (const [from, to] of [
    ["/MUSIC?mix=AbC", "/music?mix=AbC"],
    ["/Music/Piano-Roll.MD", "/music/piano-roll.md"],
    ["/Music/Legacy", "/music/legacy"],
    ["/MuSic/v19.Glass-Hours/key=D.dor/A=chords:C;pad:x?mix=AbC", "/music/v19.Glass-Hours/key=D.dor/A=chords:C;pad:x?mix=AbC"],
    ["/MUSIC/v18.AbCd.EfGh", "/music/v18.AbCd.EfGh"],
    ["/Docs/Getting-Started", "/docs/getting-started"],
    ["/studio?from=bookmark", "/docs/getting-started?from=bookmark"],
    ["/Studio/", "/docs/getting-started"],
    ["/studio/index.html", "/docs/getting-started"],
    ["/studio.md", "/docs/getting-started.md"],
    ["/VoCaB/CuRsOr", "/vocab/cursor"],
    ["/NeWs", "/news"],
    ["/NeWs/GpT-6-3-AsTrA-LaUnCh", "/news/gpt-6-3-astra-launch"],
    ["/RoUtEr", "/router"],
  ]) {
    const redirect = await worker.fetch(new Request(origin + from), env);
    assert.equal(redirect.status, 308, from);
    assert.equal(redirect.headers.get("location"), origin + to);
  }
  const headRedirect = await worker.fetch(new Request(origin + "/MUSIC", { method: "HEAD" }), env);
  assert.equal(headRedirect.status, 308);
  assert.equal(await headRedirect.text(), "");
  const savedGuide = await worker.fetch(new Request(origin + "/studio", { method: "HEAD", headers: { Accept: "text/markdown" } }), env);
  assert.equal(savedGuide.headers.get("location"), origin + "/docs/getting-started.md");
  assert.equal(await savedGuide.text(), "");
  for (const path of [
    "/buildlog", "/buildlog/", "/Buildlog/index.html", "/buildlog.md", "/buildlog.json",
    "/prompts", "/prompts/", "/PrOmPtS", "/prompts/index.html", "/prompts.md", "/prompts.json",
    "/vision", "/vision/", "/Vision/index.html", "/vision.md", "/vision.json", "/vision?borrowed=1&closed=2",
  ]) {
    const response = await worker.fetch(new Request(origin + path), env);
    assert.equal(response.status, 410, path);
    assert.equal(response.headers.get("location"), null, path);
    assert.match(await response.text(), /Browse \/blog/);
    const head = await worker.fetch(new Request(origin + path, { method: "HEAD", headers: { Accept: "text/markdown" } }), env);
    assert.equal(head.status, 410, "HEAD " + path);
    assert.equal(head.headers.get("location"), null, "HEAD " + path);
    assert.equal(await head.text(), "");
  }

  for (const [from, to] of [
    ["/blog/subscription-yield-measured-locally", "https://aicharts.io/subscriptions"],
    ["/blog/subscription-yield-measured-locally/", "https://aicharts.io/subscriptions"],
    ["/blog/subscription-yield-measured-locally.md", "https://aicharts.io/subscriptions"],
    ["/models/claude-code-usage-limits-max-and-ultra", "https://aicharts.io/subscriptions/claude"],
    ["/models/claude-code-usage-limits-max-and-ultra.md", "https://aicharts.io/subscriptions/claude"],
    ["/models/codex-usage-limits-chatgpt-pro", "https://aicharts.io/subscriptions/codex"],
    ["/models/antigravity-quota-google-ai-ultra", "https://aicharts.io/subscriptions/antigravity"],
    ["/examples/harness-windows.json", "https://aicharts.io/api/subscriptions"],
    ["/examples/subscription-usage.json", "https://aicharts.io/api/subscriptions"],
  ]) {
    const redirect = await worker.fetch(new Request(origin + from), env);
    assert.equal(redirect.status, 308, from);
    assert.equal(redirect.headers.get("location"), to, from);
    const head = await worker.fetch(new Request(origin + from, { method: "HEAD" }), env);
    assert.equal(head.status, 308, "HEAD " + from);
    assert.equal(head.headers.get("location"), to, "HEAD " + from);
    assert.equal(await head.text(), "");
  }

  for (const path of ["/Missing-Page", "/docs/absent", "/News/Absent-Slug", "/404"]) {
    const page = await worker.fetch(new Request(origin + path), env);
    assert.equal(page.status, 404);
    assert.equal(page.headers.get("x-robots-tag"), "noindex");
    assert.match(await page.text(), /404 · Page not found/);
    const head = await worker.fetch(new Request(origin + path, { method: "HEAD" }), env);
    assert.equal(head.status, 404);
    assert.equal(await head.text(), "");
  }
  for (const [method, path] of [["GET", "/API/HEALTH"], ["GET", "/assets/Gone.js"], ["POST", "/MUSIC"]]) {
    const response = await worker.fetch(new Request(origin + path, { method }), env);
    assert.equal(response.status, 404);
    assert.doesNotMatch(await response.text(), /Page not found/);
  }
  assert.equal(await (await worker.fetch(new Request(origin + "/styles/QR.svg"), env)).text(), "Exact asset");
});

function createSqliteD1Shim(): { db: DatabaseSync; d1: D1DatabaseLike } {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_init_auth.sql", "0002_billing_relay_push.sql", "0003_checkout_attempts.sql", "0004_user_d1_and_sync_quotas.sql", "0005_passkey_verification.sql", "0006_billing_trial_grace.sql", "0007_enterprise_calls.sql", "0009_iphone_beta.sql"]) {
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

describe("Worker HTTP integration (D1 + docs + blog + auth)", () => {
  before(async () => {
    await prepareBlog();
  });

  it("keeps links usable in downloaded Markdown and the full reference", () => {
    const root = resolve("apps/web/public");
    const broken: string[] = [];
    // Versioned music assets are a separate package with its own directory layout.
    const files = readdirSync(root, { recursive: true })
      .map(file => file.split(sep).join("/"))
      .filter(file => (file.endsWith(".md") && !file.startsWith("music-assets/")) || file === "llms-full.txt");
    assert.ok(files.includes("docs/getting-started.md") && files.includes("llms-full.txt"));
    for (const file of files) {
      const text = readFileSync(resolve(root, file), "utf8");
      marked.walkTokens(marked.lexer(text), token => {
        if ((token.type === "link" || token.type === "image") && !URL.canParse(token.href)) {
          broken.push(file + " → " + token.href);
        }
      });
    }
    assert.equal(broken.length, 0, broken.slice(0, 10).join("\n"));
  });

  it("serves passive workflow embeds without intermediary transformations on GET and HEAD", async () => {
    const url = new URL("https://vapor.town/workflows/check-a-guide?view=embed");
    const diagram = "<main>Release guide</main>";
    const assets: AssetsBinding = {
      async fetch(input) {
        assert.equal(String(input), url.origin + "/workflows/check-a-guide/diagram.txt");
        return new Response(diagram, { headers: { "content-type": "text/plain" } });
      },
    };
    for (const method of ["GET", "HEAD"]) {
      const response = await worker.fetch(new Request(url, { method }), { ASSETS: assets });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-cache, no-transform");
      assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
      assert.equal(await response.text(), method === "HEAD" ? "" : diagram);
    }
  });

  it("serves /api/health, /llms.txt, /sitemap.xml, /docs/:slug.md, and /blog/*", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const env: WorkerEnv = {
        ASSETS: createPublicAssetsShim(),
        DB: d1,
        APP_ORIGIN: "https://vapor.town",
        EMAIL_FROM: "auth@vapor.town",
        AUTH_MODE: "dev",
        COMMIT_SHA: "test-sha",
      };

      const healthRes = await worker.fetch(new Request("https://vapor.town/api/health"), env);
      assert.equal(healthRes.status, 200);
      const health = (await healthRes.json()) as { status: string; commitSha: string };
      assert.equal(health.status, "ok");
      assert.equal(health.commitSha, "test-sha");

      const robotsRes = await worker.fetch(new Request("https://vapor.town/robots.txt"), env);
      assert.equal(robotsRes.status, 200);
      assert.match(robotsRes.headers.get("content-type") ?? "", /text\/plain/);
      const robotsText = await robotsRes.text();
      assert.ok(robotsText.includes("User-agent: GPTBot"));
      assert.ok(robotsText.includes("User-agent: ClaudeBot"));
      assert.ok(robotsText.includes("User-agent: PerplexityBot"));
      assert.ok(robotsText.includes("Allow: /api/trail/badge.svg"));
      assert.ok(robotsText.includes("Disallow: /api/"));
      assert.ok(robotsText.includes("Sitemap: https://vapor.town/sitemap.xml"));

      const llmsRes = await worker.fetch(new Request("https://vapor.town/llms.txt"), env);
      assert.equal(llmsRes.status, 200);
      assert.equal(llmsRes.headers.get("content-signal"), "search=yes, ai-input=yes, ai-train=yes");
      const llmsText = await llmsRes.text();
      assert.equal(llmsText, readFileSync(resolve("apps/web/public/llms.txt"), "utf8"));
      const llmsUrls = new Set(
        Array.from(llmsText.matchAll(/\]\((https:\/\/[^)\s]+)\)/g), (m) => m[1]),
      );
      assert.ok(llmsText.includes("# VAPOR.TOWN"));
      assert.match(llmsText, /^## Products and comparisons$/im);
      assert.ok(llmsUrls.has("https://github.com/vaportown/vapor-trail"));
      assert.ok(llmsUrls.has("https://vapor.town/compare.md"));
      assert.ok(llmsUrls.has("https://vapor.town/forum.md"));
      assert.ok(llmsUrls.has("https://vapor.town/llms-full.txt"));
      assert.match(llmsText, /^## Engineering blog$/im);
      assert.ok(llmsUrls.has("https://vapor.town/blog/measuring-ai-subscription-subsidies.md"));
      assert.ok(llmsUrls.has("https://vapor.town/blog/formal-verification-and-testing.md"));
      assert.ok(llmsUrls.has("https://vapor.town/blog/rex-and-the-layer-above-the-harness.md"));
      assert.ok(llmsUrls.has("https://vapor.town/blog/agent-browsers-and-vapor-browser.md"));
      assert.ok(llmsUrls.has("https://vapor.town/blog/always-on-agent-harnesses-market-map.md"));
      for (const { slug, indexable } of BLOG_NAV_ITEMS) {
        if (indexable) assert.ok(llmsUrls.has(`https://vapor.town/blog/${slug}.md`), slug);
      }
      assert.ok(llmsUrls.has("https://vapor.town/blog/atom.xml"));
      assert.ok(llmsUrls.has("https://vapor.town/forum/claude-code-429-rate-limit-and-5-hour-window-recovery.md"));

      const llmsFullRes = await worker.fetch(new Request("https://vapor.town/llms-full.txt"), env);
      assert.equal(llmsFullRes.status, 200);
      assert.match(llmsFullRes.headers.get("content-type") ?? "", /text\/plain/);
      const llmsFullText = await llmsFullRes.text();
      const [intro, setup] = llmsFullText.split("\n\n---\n\n", 2);
      assert.ok(intro?.includes("Complete LLM Reference (llms-full.txt)"));
      assert.ok(setup?.startsWith("## Agent setup prompts\n\n"));
      for (const { prompt } of Object.values(SETUP)) assert.ok(setup.includes(prompt));
      assert.ok(llmsFullText.includes("Atuin Threads"));
      assert.ok(llmsFullText.includes("Letta Trajectory"));
      assert.ok(llmsFullText.includes("Only the issuing host can change a timed claim"));
      assert.ok(llmsFullText.includes("the claim receipt can flag the overlap"));
      assert.ok(llmsFullText.includes(`Vapor for Mac ${MAC_VERSION}`));
      assert.ok(llmsFullText.includes("Keep as project decision"));
      assert.ok(llmsFullText.includes("shared pool membership over Cloud Relay, the selected host must run a stable Vapor 0.7.2"));

      const sitemapRes = await worker.fetch(new Request("https://vapor.town/sitemap.xml"), env);
      assert.equal(sitemapRes.status, 200);
      const sitemapXml = await sitemapRes.text();
      for (const path of ["/privacy", "/privacy.md"]) {
        assert.ok(sitemapXml.includes(`<loc>https://vapor.town${path}</loc>`));
      }
      for (const path of ["/workflows", "/workflows/check-a-guide", "/workflows/review-a-change", "/workflows/compare-items", "/workflows/editorial-missions"]) {
        assert.ok(sitemapXml.includes(`<loc>https://vapor.town${path}</loc>`));
        const md = await worker.fetch(new Request(`https://vapor.town${path}`, {
          headers: { accept: "text/markdown" },
        }), env);
        assert.equal(md.status, 200);
        assert.match(md.headers.get("content-type") ?? "", /text\/markdown/);
        const body = await md.text();
        assert.match(body, /guide after each release|review a change|compare items in a batch|check published copy against source records/i);
        if (path === "/workflows") assert.ok(body.includes(WORK.workflow));
        assert.ok(!sitemapXml.includes(`<loc>https://vapor.town${path}.md</loc>`));
        assert.equal(md.headers.get("link"), `<https://vapor.town${path}>; rel="canonical"`);
        const direct = await worker.fetch(new Request(`https://vapor.town${path}.md`), env);
        assert.equal(direct.headers.get("link"), md.headers.get("link"));
        assert.equal(await direct.text(), body, path);
      }
      for (const path of ["/workflows", "/workflows.md"]) {
        for (const [query, present, absent] of [
          ["?purpose=Documentation", "Check a guide after each release", "Compare items in a batch"],
          ["?purpose=not-a-purpose", "No workflows match these filters", "Check a guide after each release"],
        ]) {
          const req = new URL(path + query, "https://vapor.town");
          const headers = { accept: "text/markdown" };
          const result = await worker.fetch(new Request(req, { headers }), env);
          const body = await result.text();
          assert.equal(result.status, 200);
          assert.ok(body.includes(present) && !body.includes(absent));
          const target = query === "?purpose=Documentation" ? "/workflows/check-a-guide" : "/workflows";
          assert.ok(body.includes("](https://vapor.town" + target + ")"));
          const head = await worker.fetch(new Request(req, { headers, method: "HEAD" }), env);
          assert.equal(head.headers.get("x-markdown-tokens"), String(Math.ceil(body.length / 4)));
          assert.equal(await head.text(), "");
        }
      }
      const badRevision = await worker.fetch(new Request("https://vapor.town/workflows/check-a-guide?rev=unavailable"), env);
      assert.equal(badRevision.status, 404);
      assert.match(await badRevision.text(), /Browse Workflows/);
      const unknownSystem = await worker.fetch(new Request("https://vapor.town/systems/unknown"), env);
      assert.equal(unknownSystem.status, 410);
      assert.equal(unknownSystem.headers.get("location"), null);
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/harness</loc>"));
      assert.doesNotMatch(sitemapXml, /<loc>https:\/\/vapor\.town\/app(?:\.md)?<\/loc>/);
      for (const [path, method, accept, to] of [
        ["/app", "GET", "text/html", "/download"],
        ["/app/", "HEAD", "text/html", "/download"],
        ["/app/index.html", "GET", "text/html", "/download"],
        ["/app.md", "GET", "*/*", "/download.md"],
        ["/app", "GET", "text/markdown", "/download.md"],
        ["/app", "GET", "text/html, text/markdown;q=0.2", "/download"],
      ] as const) {
        const result = await worker.fetch(new Request("https://vapor.town" + path + "?ref=docs",
          { method, headers: { accept } }), env);
        assert.equal(result.status, 308, path);
        assert.equal(result.headers.get("location"), "https://vapor.town" + to + "?ref=docs", path);
        assert.match(result.headers.get("vary") ?? "", /accept/i);
      }
      assert.doesNotMatch(sitemapXml, /<loc>https:\/\/vapor\.town\/studio(?:\.md)?<\/loc>/);
      assert.doesNotMatch(sitemapXml, /<loc>https:\/\/vapor\.town\/(?:buildlog|prompts|vision)(?:<|\/|\.)/);
      for (const route of ["/developers", "/cumulus", "/vapor-spec", "/vlint"]) {
        assert.ok(sitemapXml.includes(`<loc>https://vapor.town${route}</loc>`));
        assert.ok(sitemapXml.includes(`<loc>https://vapor.town${route}.md</loc>`));
      }
      assert.doesNotMatch(sitemapXml, /<loc>https:\/\/vapor\.town\/ra(?:<|\/|\.)/);
      for (const method of ["GET", "HEAD"]) {
        for (const [before, after] of [
          ["/ra", "/vlint"], ["/ra/", "/vlint"], ["/ra.md", "/vlint.md"],
          ["/ra/llms.txt", "/vlint/llms.txt"], ["/ra/docs", "/vlint/docs"],
          ["/RA/docs/what-it-finds/", "/vlint/docs/findings"],
          ["/ra/docs/skill.md", "/vlint/docs/for-coding-agents.md"],
          ["/ra/docs/findings.md", "/vlint/docs/findings.md"],
        ]) {
          const old = await worker.fetch(new Request(`https://vapor.town${before}?ref=test`, { method }), env);
          assert.equal(old.status, 308);
          assert.equal(old.headers.get("location"), `https://vapor.town${after}?ref=test`);
        }
      }
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/vlint/docs/findings</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/vlint/llms.txt</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/vocab</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/vocab/segmented-control</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/vocab/compare/popover-vs-tooltip</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/vocab/defects/horizontal-overflow</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/vocab/skill.md</loc>"));

      const vocabLlmsRes = await worker.fetch(new Request("https://vapor.town/vocab/llms.txt"), env);
      assert.equal(vocabLlmsRes.status, 200);
      assert.ok((await vocabLlmsRes.text()).includes("https://vapor.town/vocab/segmented-control.md"));

      const vocabMdRes = await worker.fetch(new Request("https://vapor.town/vocab/segmented-control.md"), env);
      assert.equal(vocabMdRes.status, 200);
      assert.match(vocabMdRes.headers.get("content-type") ?? "", /text\/markdown/);
      assert.ok((await vocabMdRes.text()).startsWith("# Segmented control\n"));

      const vocabNegRes = await worker.fetch(
        new Request("https://vapor.town/vocab/compare/popover-vs-tooltip", {
          headers: { accept: "text/markdown" },
        }),
        env,
      );
      assert.equal(vocabNegRes.status, 200);
      assert.match(vocabNegRes.headers.get("content-type") ?? "", /text\/markdown/);
      assert.ok((await vocabNegRes.text()).includes("# Popover vs. tooltip"));

      const vocabMissingRes = await worker.fetch(new Request("https://vapor.town/vocab/no-such-term.md"), env);
      assert.equal(vocabMissingRes.status, 404);
      assert.ok(!sitemapXml.includes("<loc>https://vapor.town/town</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/forum</loc>"));
      assert.ok(!sitemapXml.includes("<loc>https://vapor.town/router</loc>"));
      assert.ok(!sitemapXml.includes("<loc>https://vapor.town/dispatch</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare.md</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/codex-vs-claude-code</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/vapor-music-vs-strudel-and-sonic-pi</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/user-journey-verification-vs-visual-regression</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/playwright-tohavescreenshot-vs-visual-linting</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/applitools-percy-chromatic-alternatives</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/tools/agent-cost-calculator</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/tools/agents-md-token-auditor</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/tools/subscription-pool-planner</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/tools/agent-sandbox-policy-builder</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/tools/routing-toml-simulator</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/tools/coding-agent-workstation-bootstrap</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/tools/context-window-and-compaction-simulator</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/tools/agent-transcript-markdown-scrubber</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/claude-agent-teams-and-cowork-vs-vapor</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/install-and-update-claude-code-codex-and-antigravity</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/coding-agent-sandboxing-and-permissions</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/git-worktrees-for-coding-agents</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/hooks-and-cross-agent-lifecycle</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/llms-full.txt</loc>"));

      const wwwRes = await worker.fetch(
        new Request("https://www.vapor.town/compare/codex-vs-claude-code?src=test"),
        env,
      );
      assert.equal(wwwRes.status, 301);
      assert.equal(
        wwwRes.headers.get("location"),
        "https://vapor.town/compare/codex-vs-claude-code?src=test",
      );
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/vapor-browser</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/rex-task-dispatch</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/measuring-ai-subscription-subsidies</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/formal-verification-and-testing</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/rex-and-the-layer-above-the-harness</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/agent-browsers-and-vapor-browser</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/always-on-agent-harnesses-market-map</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/visual-linting-without-screenshots</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/atom.xml</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/feed.xml</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/openclaw-vs-hermes-agent-vs-vapor</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/codex-vs-cursor</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare/aws-kiro-spec-driven-ide-vs-vapor</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/mac-mini-always-on-coding-agent-host</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/clean-uninstall-and-reset-claude-code-codex-antigravity</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/forum/claude-code-429-rate-limit-and-5-hour-window-recovery</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/music/piano-roll</loc>"));

      assert.ok(llmsText.includes("https://vapor.town/docs/missions.md"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/missions</loc>"));
      const mission = await worker.fetch(new Request("https://vapor.town/docs/missions.md"), env);
      assert.equal(mission.status, 200);
      assert.equal(mission.headers.get("content-type"), "text/markdown; charset=utf-8");
      const guide = await mission.text();
      assert.ok(guide.includes("# Running a Mission") && guide.includes("36 hours"));
      assert.ok(guide.includes("https://github.com/vaportown/vapor/releases/tag/v0.7.0"));
      assert.ok(guide.includes("https://github.com/vaportown/vapor/releases/tag/v0.7.4"));
      assert.ok(guide.includes(`/v${CLI_VERSION}/scripts/install.sh) &&`));
      assert.ok(guide.includes(`| VAPOR_VERSION=v${CLI_VERSION} sh`));
      assert.ok(guide.includes(`https://github.com/vaportown/vapor/releases/tag/v${CLI_VERSION}`));
      assert.ok(guide.includes("The Mission commands are available from Vapor 0.7.0"));
      assert.ok(guide.includes("vapor trail --version"));
      assert.ok(guide.includes("Keep as project decision"));

      const docMdRes = await worker.fetch(new Request("https://vapor.town/docs/rex-task-dispatch.md"), env);
      assert.equal(docMdRes.status, 200);
      const dispatch = await docMdRes.text();
      assert.ok(dispatch.includes("Send a prompt to Rex"));
      assert.match(dispatch, /vapor sessions\b/);
      assert.doesNotMatch(dispatch, /vapor tasks|vapor sessions rename/);

      const missingMdRes = await worker.fetch(new Request("https://vapor.town/docs/nope.md"), env);
      assert.equal(missingMdRes.status, 404);

      const blogMdRes = await worker.fetch(
        new Request("https://vapor.town/blog/formal-verification-and-testing.md"),
        env,
      );
      assert.equal(blogMdRes.status, 200);
      assert.match(blogMdRes.headers.get("content-type") ?? "", /text\/markdown/);
      assert.ok((await blogMdRes.text()).includes("# How we verify agent-written code across five layers"));

      const trailMdRes = await worker.fetch(
        new Request("https://vapor.town/blog/measuring-ai-subscription-subsidies.md"),
        env,
      );
      assert.equal(trailMdRes.status, 200);
      const trailMdBody = await trailMdRes.text();
      assert.ok(trailMdBody.includes("# What coding agent transcripts hide about token costs and quotas"));
      assert.ok(trailMdBody.includes("Atuin Threads"));
      assert.ok(trailMdBody.includes("[Letta Trajectory](https://github.com/letta-ai/trajectory)"));

      // Short installer and presentation redirects
      const installShRes = await worker.fetch(new Request("https://vapor.town/install.sh"), env);
      assert.equal(installShRes.status, 302);
      assert.equal(
        installShRes.headers.get("location"),
        "https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh",
      );
      const macDmgRes = await worker.fetch(new Request("https://vapor.town/download/mac.dmg"), env);
      assert.equal(macDmgRes.status, 302);
      assert.equal(macDmgRes.headers.get("location"),
        `https://github.com/vaportown/vapor-mac/releases/download/v${MAC_VERSION}/Vapor-${MAC_VERSION}-macos.dmg`);
      const tokenmaxxingTarget =
        "https://docs.google.com/presentation/d/15IfU0Yo7C-wUXgIh9WW4IImTUCrpU2bywcH2fizRC0k/edit?usp=sharing";
      for (const path of ["/tokenmaxxing", "/tokenmaxxing/", "/TokenMaxxing", "/TOKENMAXXING/", "/tokenmaxxing?ref=share"]) {
        const res = await worker.fetch(new Request(`https://vapor.town${path}`), env);
        assert.equal(res.status, 302, path);
        assert.equal(res.headers.get("location"), tokenmaxxingTarget, path);
      }
      const tokenmaxxingHead = await worker.fetch(
        new Request("https://vapor.town/tokenmaxxing", { method: "HEAD" }),
        env,
      );
      assert.equal(tokenmaxxingHead.status, 302);
      assert.equal(tokenmaxxingHead.headers.get("location"), tokenmaxxingTarget);
      assert.equal(await tokenmaxxingHead.text(), "");
      for (const [method, path] of [
        ["GET", "/tokenmaxxing/extra"],
        ["GET", "/tokenmaxxing.md"],
        ["POST", "/tokenmaxxing"],
      ] as const) {
        const res = await worker.fetch(new Request(`https://vapor.town${path}`, { method }), env);
        assert.equal(res.status, 404, `${method} ${path}`);
      }

      const macSetup = MAC_HOST_SETUP;
      const checkedImport = "vapor daemon status &&\n  vapor harness import &&\n  vapor harness status";

      // HTTP Accept: text/markdown content negotiation for AI agents
      for (const [routePath, ...expectedSnippets] of [
        ["/", HOME.title, HOME.preview.label, HOME.preview.url, CLI_QUICK_SETUP, macDmgRes.headers.get("location")!, HOME.terms,
          "All downloads", "Check again after a release", "Keep a project decision"],
        ["/forum", WORK.field, "**Your answer**", "**Answer**",
          "Only the issuing host can change a timed claim", "Both sessions can edit the file", "Keep as project decision",
          "Run `vapor tui` and press `3`", "published examples", "`vapor search Lantern`"],
        ["/harness", CLI_QUICK_SETUP, "`vapor claude`", "`vapor codex`", "`vapor agy`", "vapor land --no-merge", TOUR.rotation, "Typing cancels the retry"],
        ["/download", CLI_QUICK_SETUP, macDmgRes.headers.get("location")!, HOME.planned,
          "](https://vapor.town/pricing#cloud-relay)", "[Request iPhone beta access](https://vapor.town/account?ios=1)",
          "Windows", "Rex", "iOS test build", "Vapor Pro", "Vapor Trail", "browser#install"],
        ["/docs/mac-app", macSetup, "Continue the same session", "default local connection", "a host running 0.7.35 or later", "Cloud Relay", "Mission passes",
          "reply in the session’s terminal", "**Logins** in Settings shows when an installed update is waiting for active sessions or jobs to finish",
          "**Reply…**", "**Queue…**", "**Reply**", "**Queue**", "one hour", "**Check status**",
          "select the question title to answer it", "It may appear under **Request in Vapor** or **Requests in Vapor**",
          "Answer terminal questions in the terminal", "**Request unavailable**", "**Requests**", "**Vapor Approve**", "terminal that asked", "Keep awake", "Keep unlocked", "⌘⇧R", "Start Service", "Find on this Mac to import", "Remove login", "Open App",
          "gear in the session window footer to open Settings. Choose Logins", "Add login", "Previous login", "open Manage in the menu bar panel", "Reset time", "Check the age of the reading", "Tools", "Rex on macOS 15 or later",
          "Use the Up and Down arrows to select a session. Press Return", "when the grid has focus",
          "open the session window to check progress", "| ⌘N | Focus the prompt", "| ⌘K | Filter by title, prompt", "Expand prompt", "Recent prompts", "latest turn summary", "Archived", "Older sessions", "Show older",
          "one Mac listed, Vapor selects it automatically", "The **+** button", "local path", "Use draft", "Use a copy",
          "⌘⌫", "Unarchive", "The process stays closed", "Auto with Ultra off", "remove the laptop attachment", "Once the service and Rex are ready",
          "| Check launch |", "| Retry |", "| Send again |", "| Edit draft |", "empty the composer"],
        ["/docs/getting-started", "# Getting started with Vapor", CLI_QUICK_SETUP, CARGO_NOTE, "the latest stable CLI",
          macDmgRes.headers.get("location")!, "[Vapor Browser](https://vapor.town/browser)", "Open Vapor Music", "Vapor for iPhone",
          "`HTTP /v1/health`", "`vapor daemon start`", "~/.local/bin/vapord --state ~/.config/vapor/pool.json", checkedImport,
          'loginctl show-user "$USER" -p Linger', 'loginctl enable-linger "$USER"', "If you built with Cargo",
          "put its bin directory on your `PATH` in both terminals", "`~/.cargo/bin`", "For a Cargo build, run `vapord --state ~/.config/vapor/pool.json`",
          `The standalone CLI examples below use ${CLI_VERSION}`],
        ["/docs/reset-claiming", "Sign in to claude.ai", "Check for reset", "Choose Claim reset in Vapor for Mac", "In the iOS test build, the same button", "Check reset via", "Claim reset via", "Reset claimed"],
        ["/docs/vapor-browser", `Vapor for Mac ${MAC_VERSION} includes Vapor Browser ${MAC_BROWSER_VERSION}`, ".agents/mcp_config.json", "~/.gemini/config/mcp_config.json",
          "Share a tab with your iPhone", "separate access to the iPhone test build", "Scan pairing code", "Tap the code in the preview",
          "Open shared tab", "leaves the agent waiting for you on the Mac", "Sharing lasts up to 10 minutes",
          "adds the server for you alone", "exceeds 256 KiB", "`spillPath`", "returns `error`", "`logs <tabId> --clear`", "`snapshot <tabId> --json --out <file>`",
          "clears its buffer before the CLI saves the result", "--no-agent-rules", "vapor-browser health", "Needs you", "Open link", "Return to agent", "Cancel", "Enable phone passkeys", "Use phone",
          "Use a passkey in an agent tab", "phone passkeys are on by default", "No QR code?",
          "vapor-browser check-updates", "Running service", "close Browser tabs and windows",
          "Embedded sign-in requires your approval every time", "only matching passkey",
          "Use passkey", "conditional request", "Even one saved passkey needs your approval here",
          "supports embedded sign-in", "for conditional requests",
          "For a persistent tab", "--reason", "browser_open", "Press ⌘Y", "Scroll for older visits", "Check deployment status",
          "Opening the desktop app leaves the agent tab on its original service",
          "The setup commands replace the background service", "Waiting for an update won’t switch installations",
          "The first line shows the CLI version", "before asking your agent to open a new tab",
          "Service update waiting to install", "update status unavailable", "look for 0.12.5 or later",
          "choose another sign-in method if the site offers one"],
        ["/browser", TOUR.browserDemo, TOUR.sharedTab, "Open link", "Return to agent", "Cancel", "--no-agent-rules", "vapor-browser health"],
        ["/docs/cloud-relay", "Choose Logins to check quota", "(Add attachment)", "The phone sends a copy", "one file and one reading", "Photos, Camera, or Files", "Phone context", "Add to preview", "Share and send",
          "reopen **New session**", "Launch unconfirmed", "Check Sessions",
          "Vapor Pro Cloud Relay", "requires access to the iOS test build", "vapor cloud status", "replaces the service definition",
          "Start a paired Linux host in the foreground", "~/.local/bin/vapord --relay --state ~/.config/vapor/pool.json", "Unpair a workstation",
          "Regenerate the default service without Relay", "~/.local/bin/vapord --state ~/.config/vapor/pool.json"],
        ["/docs/remote-and-mobile-coding-agents", "https://learn.chatgpt.com/docs/mobile",
          "https://code.claude.com/docs/en/remote-control", "Vapor Pro and separate access to the iOS test build", "For a permission request in a terminal",
          "**Waiting to sync**", "**Read answer**", "**Answer in Mission**", "**Send answer**", "host confirms"],
        ["/tools/llms-txt-and-ai-crawler-validator", "OpenAI says robots.txt rules may not apply", "Google-Extended", "18,000 bytes", "## Example llms.txt"],
        ["/docs/faq", "](https://vapor.town/account)", "](https://vapor.town/pricing#licensing)",
          "access to the iOS test build, you can check a paired host and answer its Forum questions", "A session is one conversation with a harness.", "vapor sessions"],
        ["/pricing", "switch subscriptions in the same pane", "Cloud Relay", "Discuss licensing](https://vapor.town/account?enterprise=1)", "Booking requires Vapor Pro."],
        ["/compare", "Find out what happened during a run"],
        ["/tools/agents-md-token-auditor", "# CLAUDE.md and AGENTS.md token and portability auditor"],
        ["/tools/subscription-pool-planner", "# Claude Max, ChatGPT Pro, and AI Ultra subscription pool planner"],
        ["/tools/coding-agent-workstation-bootstrap", "# Setup script for Claude Code, Codex CLI, and Antigravity"],
        ["/compare/claude-code-ui-wrappers-vs-vapor", "Claude Code Remote Control", "Codex on mobile",
          `[Read the installer](https://github.com/vaportown/vapor-mac/blob/v${MAC_VERSION}/scripts/install.sh)`,
          "https://learn.chatgpt.com/docs/mobile", "T3 Code", "Paseo", "Vapor Pro Cloud Relay", "access to the iOS test build",
          "four orange kites", "Choosing Cloud runs the work in a separate environment", "the original conversation"],
        ["/blog/above-the-harness", "https://learn.chatgpt.com/docs/mobile", "https://code.claude.com/docs/en/remote-control",
          "ChatGPT on iPhone", "a connected Mac or Windows PC"],
        ["/compare/agentic-coding-vs-vibe-coding-platforms", "# Agentic coding vs. vibe coding in an app builder"],
        ["/compare/local-subscription-routing-vs-api-gateways", "# Claude Code Router, LiteLLM, and Vapor subscription routing"],
        ["/compare/coding-agent-memory-and-coordination", "# CLAUDE.md memory, Letta, Entire, and Vapor Forum", "Each work item on a host has one active holder at a time.", "`db/rollback.sql`", "the second receipt can report an overlap", "Either process can write to the file."],
        ["/compare/claude-agent-teams-and-cowork-vs-vapor", "Read questions in vapor tui. Answer in Vapor for Mac.", "pair the host through Vapor Pro and use the iOS test build"],
        ["/docs/claude-code-auto-mode-and-permission-guardrails", "local approval record", "working directory"],
        ["/docs/coding-agent-pricing-and-quotas", "independently of sync", "working directory", "$0.554", "$1.103004", "leaves that amount unpriced", "vapor trail show ID --include-text", "--source PATH", "with the file you indexed", "vapor trail sync --include-text", "even with `--rebuild`"],
        ["/docs/in-place-rotation", "development.current.switches.failure.percent", "left in the editor", "vapor health --json", "3 continued, 1 failed, 2 exhausted | 25%", "2 unconfirmed | `null`", "clears this history"],
        ["/docs/plugins", "max_concurrency = 1", "quota-alert", "snapshot - -", "Open Apps on this Mac"],
        ["/docs/hooks-and-cross-agent-lifecycle", "Vapor switched harnesses", "Check the replacement", "vapor ask --no-wait", "snapshot - -", "vapor trigger test answer-log --event 7", "vapor trigger test answer-log --event 9", "`no_match`"],
        ["/docs/missions", "`Your answer`", checkedImport, "vapor mission setup", "vapor mission create synth-guide", "vapor trail --version", "`~/src/synth`",
          "**New Mission** at the top of the window", "Create Mission", "ended Missions under **Archived**", "New session", "Draft Mission brief…", "Back",
          "check the directory and project name together", WORK.mission, WORK.session, WORK.workflow, WORK.field,
          "If Vapor is running, keep the service you have", "skip to project setup",
          "Start the service on macOS or Linux with systemd", "vapor daemon install", "Start the service in the foreground on Linux",
          `[Download Vapor for Mac (.dmg)](${macDmgRes.headers.get("location")})`,
          '~/.local/bin/vapord --state ~/.config/vapor/pool.json', 'export PATH="$HOME/.local/bin:$PATH"'],
        ["/docs/install-and-update-claude-code-codex-and-antigravity", checkedImport, "~/.local/bin/vapord --state ~/.config/vapor/pool.json",
          "[latest stable Vapor release](https://github.com/vaportown/vapor/releases/latest)"],
        ["/docs/updates", "newest eligible older version on disk", "can switch to a withdrawn version"],
        ["/docs/quota-errors-and-limit-troubleshooting",
          "> ``error: No eligible harness for `codex` (1 held). Run `vapor harness ls` to check availability.``",
          "| `held` | `held` or `limited` |", "`--until`",
          "| `at limit` | `limited` or `ready` |", "| `signed out` | `signed_out` |"],
        ["/blog/agent-tracing-tools", "The retry cost 1.96 fuel", "standalone Trail 0.6.7",
          "Trail 0.6.6 in [Vapor 0.7.26]", "https://aicharts.io/subscriptions",
          "/examples/approval-wait.json", 'export TRAIL_DB="$work/wait.sqlite3"', 'vapor trail record-approvals < "$work/wait.json"',
          "vapor trail session-waits --session checkout-review", "person_wait_seconds_observed",
          "answered_after_escalation", "withdrawn_after_escalation", "unknown_waits",
          "vapor health --session ID --json", "1,228 ms", "1,282 ms", "withdrawn_ms",
          "return to a terminal outside a Vapor session", "Read chapters", "withdrawn_at.after_handoff",
          "All four CLI releases returned 12",
          "tool-r18", "/tools/agent-transcript-markdown-scrubber"],
        ["/docs/coding-agent-pricing-and-quotas", "vapor trail session-waits --session SESSION_ID",
          "4,096 approval records", "working directory", "/blog/agent-tracing-tools#approval-wait",
          "vapor health --session SESSION_ID --json", "judge_ms", "/blog/agent-tracing-tools#approval-health"],
        ["/tools/agent-transcript-markdown-scrubber", "Claude Code and Codex transcript scrubber",
          "~/.claude/projects/", "codex resume", "Plain text", "No excerpt for 1 record"],
        ["/blog/cross-platform-rust", "vapor.exe", "vapord.exe", "qualify_session_reader.rs#L65-L107",
          "without an interactive console", "signed file exchange", "rex.exe", "/usr/bin/env"],
        ["/blog/multi-forge-pr-shepherd-and-btw-messaging", "vcr_replays_all_ten_forge_families_offline",
          "forge_client.rs#L2707-L2711", "forge_client.rs#L2297-L2326", "gitlab_mr_inspect.json", '`Some("pipeline")`', '`Some("integration")`', "`head_pipeline`", "`None`"],
        ["/blog/measuring-ai-subscription-subsidies", "# What coding agent transcripts hide about token costs and quotas"],
        ["/blog/always-on-agent-harnesses-market-map", "# Always-on agent harnesses, from OpenClaw and Hermes to Vapor"],
        ["/blog/visual-linting-without-screenshots", "# Visual linting without screenshot baselines in Chromium"],
        ["/developers", "cumulus demo", "cumulus spec show session.title.generated", "vlint look", "https://vapor.town/cumulus", "https://vapor.town/vlint", "https://vapor.town/vapor-spec"],
        ["/vapor-spec", "# " + spec.title, "## Ask your agent", "cumulus spec show session.title.generated",
          "cumulus spec check --summary", "citation.md:1", "cargo test --locked -p vapor-providers",
          "https://vapor.town/blog/spec-driven-development-tools"],
        ["/cumulus", "# " + cumulus.title, "## Ask your agent", "cumulus affected --since origin/main --changes-only", "cumulus probe install.md",
          "https://vapor.town/cumulus#lost-coverage", "cumulus coverage --against ../documentation-drift",
          "install.md:6  4 words without a claim  cli.platforms at install.md:4",
          "https://vapor.town/cumulus#unmarked-heading", "cumulus coverage --against ../documentation-drift --candidates",
          "candidate  install.md  cli.platforms  added 1  previous []  current [1]", "unexpected cli.platforms", "retitle-guide in cumulus.tests.json",
          "https://vapor.town/cumulus#reviewed-passages", "cumulus chunks cli.platforms --require-reviews --jsonl",
          "--after 'Download the Linux build on x86-64 only.'", "--after '# Download'", "document  cli.platforms",
          "cumulus references https://example.org/downloads --registry-only", "passages=unscanned"],
        ["/vlint", "# " + vlint.title, "## Ask your agent", "vlint look", "vlint check", "36px", "306px wide"],
        ["/vlint/docs/findings", "uneven-gutter"],
        ["/compare/openclaw-vs-hermes-agent-vs-vapor", "# OpenClaw vs. Nous Hermes Agent vs. Vapor Missions"],
        ["/compare/playwright-tohavescreenshot-vs-visual-linting", "# Playwright toHaveScreenshot vs. visual linting with vlint"],
        ["/compare/applitools-percy-chromatic-alternatives", "# Applitools, Percy, Chromatic, and Argos alternatives"],
        ["/forum/claude-code-429-rate-limit-and-5-hour-window-recovery", "# If Claude Code stops with a 429, what happens to my edits?"],
      ] as const) {
        const negotiated = await worker.fetch(
          new Request(`https://vapor.town${routePath}`, {
            headers: { accept: "text/markdown, text/plain;q=0.8" },
          }),
          env,
        );
        assert.equal(negotiated.status, 200, `Negotiated Markdown failed on ${routePath}`);
        assert.match(negotiated.headers.get("content-type") ?? "", /text\/markdown/);
        assert.equal(negotiated.headers.get("vary"), "Accept");
        assert.equal(negotiated.headers.get("content-signal"), "search=yes, ai-input=yes, ai-train=yes");
        assert.ok(Number(negotiated.headers.get("x-markdown-tokens")) > 20);
        const body = await negotiated.text();
        if (routePath === "/") assert.ok(!body.includes(WORK.workflow));
        if (routePath === "/" || routePath === "/browser") assert.doesNotMatch(body, /PostHog/);
        if (routePath === "/docs/mac-app" || routePath === "/docs/cloud-relay") {
          assert.doesNotMatch(body, /Sync harnesses|Add harness|Import from Mac|Remove harness|Choose (?:\*\*)?Pool(?:\*\*)? to check quota/);
        }
        for (const snippet of expectedSnippets) {
          assert.ok(body.includes(snippet), `Missing ${snippet} on ${routePath}`);
        }
        assert.doesNotMatch(body, /vapor-plugin-claude-reset\/main\/scripts\/install\.sh|Claude reset helper \(optional\)/, routePath);
        if (routePath === "/docs/getting-started") {
          assert.match(body, /Linger=no[^.\n]*can stop after the last session/);
          assert.match(body, /Linger=yes[^.\n]*at boot[^.\n]*after logout/);
        }
        if (routePath === "/docs/mac-app") {
          assert.doesNotMatch(body, /Open Workspace|Session history|Refresh usage|Logins at the bottom left/i);
          assert.match(body, /\bAuto\b[^.\n]*\bUltra off\b/);
          assert.match(body, /\| ⌘N \| Focus the prompt above the grid \|/);
          assert.match(body, /several Macs connected, choose a Mac before requesting a specific model or Ultra/);
          assert.match(body, /Settings, then General, and find Shortcut\. Choose Option-Space, record a shortcut, or use the menu bar alone/);
        }
        if (["/", "/harness", "/download", "/browser", "/pricing", "/docs/mac-app"].includes(routePath)) {
          assert.doesNotMatch(body, /⌘⇧V|\/studio\b|Fernhill/);
        }
        if (["/", "/harness", "/docs/mac-app", "/docs/getting-started", "/docs/reset-claiming", "/docs/faq"].includes(routePath)) {
          assert.doesNotMatch(body, /⌘R|vapor tasks|vapor sessions rename|Start Daemon|Sync Local Logins|Add account|Connect Reset Browser|Tasks tab|click the paperclip|iPhone button reads Claim Reset|Open Harnesses in Settings|choose Harnesses|Reset countdown|At the top of Settings|Reply from a paired iPhone/, routePath);
        }
      }

      const vlintLlmsRes = await worker.fetch(new Request("https://vapor.town/vlint/llms.txt"), env);
      assert.equal(vlintLlmsRes.status, 200);
      assert.match(vlintLlmsRes.headers.get("content-type") ?? "", /text\/plain/);
      const vlintLlmsBody = await vlintLlmsRes.text();
      assert.ok(vlintLlmsBody.includes("# vlint: Visual linter for coding agents"));
      assert.ok(vlintLlmsBody.includes("https://vapor.town/vlint/docs/findings.md"));

      const vlintFindingsMdRes = await worker.fetch(new Request("https://vapor.town/vlint/docs/findings.md"), env);
      assert.equal(vlintFindingsMdRes.status, 200);
      assert.match(vlintFindingsMdRes.headers.get("content-type") ?? "", /text\/markdown/);
      const vlintFindingsBody = await vlintFindingsMdRes.text();
      assert.ok(vlintFindingsBody.includes("uneven-gutter"));
      assert.ok(vlintFindingsBody.includes("edge-sliver"));

      const blogRssRes = await worker.fetch(new Request("https://vapor.town/blog/rss.xml"), env);
      assert.equal(blogRssRes.status, 200);
      assert.match(blogRssRes.headers.get("content-type") ?? "", /application\/rss\+xml/);
      const rssBody = await blogRssRes.text();
      assert.ok(rssBody.includes('<rss version="2.0"'));
      assert.ok(rssBody.includes("<content:encoded>"));

      const blogFeedRes = await worker.fetch(new Request("https://vapor.town/blog/feed.xml"), env);
      assert.equal(blogFeedRes.status, 200);
      assert.match(blogFeedRes.headers.get("content-type") ?? "", /application\/rss\+xml/);

      const blogAtomRes = await worker.fetch(new Request("https://vapor.town/blog/atom.xml"), env);
      assert.equal(blogAtomRes.status, 200);
      assert.match(blogAtomRes.headers.get("content-type") ?? "", /application\/atom\+xml/);
      const atomBody = await blogAtomRes.text();
      assert.ok(atomBody.includes('<feed xmlns="http://www.w3.org/2005/Atom">'));
      assert.ok(atomBody.includes("always-on-agent-harnesses-market-map"));

      const badgeRes = await worker.fetch(
        new Request("https://vapor.town/api/trail/badge.svg?spend=2840&fee=200&cache=96.4&window=30d"),
        env,
      );
      assert.equal(badgeRes.status, 200);
      assert.match(badgeRes.headers.get("content-type") ?? "", /image\/svg\+xml/);
      const badgeSvg = await badgeRes.text();
      assert.ok(badgeSvg.includes("VAPOR TRAIL") && badgeSvg.includes("14.2x") && badgeSvg.includes("96.4%"));

      const missingBlogMdRes = await worker.fetch(new Request("https://vapor.town/blog/nope.md"), env);
      assert.equal(missingBlogMdRes.status, 404);

      // Analytics config must stay disabled when POSTHOG_TOKEN is absent
      const analyticsOff = await worker.fetch(
        new Request("https://vapor.town/api/analytics/config"),
        env,
      );
      assert.equal(analyticsOff.status, 200);
      assert.deepEqual(await analyticsOff.json(), {
        enabled: false,
        commitSha: "test-sha",
      });

      // Enabled only on production vapor.town host with a valid phc_ token
      const analyticsOn = await worker.fetch(
        new Request("https://vapor.town/api/analytics/config"),
        { ...env, POSTHOG_TOKEN: "phc_TestPublicToken123" },
      );
      assert.deepEqual(await analyticsOn.json(), {
        enabled: true,
        commitSha: "test-sha",
      });

      // The kill switch matches the /t/* proxy: false, 0, or off.
      for (const flag of ["false", "0", "off", "OFF"]) {
        const killed = await worker.fetch(
          new Request("https://vapor.town/api/analytics/config"),
          { ...env, POSTHOG_TOKEN: "phc_TestPublicToken123", TELEMETRY_ENABLED: flag },
        );
        assert.equal(((await killed.json()) as { enabled: boolean }).enabled, false, flag);
      }

      // Disabled on non-production hostnames even if token is present
      const analyticsPreview = await worker.fetch(
        new Request("https://preview.workers.dev/api/analytics/config"),
        { ...env, POSTHOG_TOKEN: "phc_TestPublicToken123" },
      );
      assert.deepEqual(await analyticsPreview.json(), {
        enabled: false,
        commitSha: "test-sha",
      });

      // Missing hashed JS chunks must return an uncached 404 (never fall back to HTML)
      const missingChunk = await worker.fetch(
        new Request("https://vapor.town/assets/src-F0-vJBK4.js"),
        env,
      );
      assert.equal(missingChunk.status, 404);
      assert.equal(missingChunk.headers.get("cache-control"), "no-store");

      // Served SPA HTML documents must forbid stale caching across deploys
      const htmlEnv: WorkerEnv = {
        ...env,
        ASSETS: {
          async fetch(input: RequestInfo | URL): Promise<Response> {
            const reqUrl = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
            if (reqUrl.pathname.endsWith(".md")) return env.ASSETS!.fetch(input);
            if (reqUrl.pathname.startsWith("/assets/")) {
              return new Response("Not Found", { status: 404 });
            }
            return new Response("<!doctype html><html><head><title>Vapor</title></head><body></body></html>", {
              status: 200,
              headers: { "content-type": "text/html; charset=utf-8" },
            });
          },
        },
      };
      // Replay the guide on both sides of a Markdown request. A zero
      // weight on HTML also wins over a wider wildcard.
      for (const page of [
        "/docs/getting-started",
        "/tools/llms-txt-and-ai-crawler-validator",
        "/developers",
        ...DEVELOPER_TOOLS.map((tool) => tool.href),
      ]) {
        const url = "https://vapor.town" + page;
        const direct = await worker.fetch(new Request(url + ".md"), env);
        assert.equal(direct.status, 200);
        const bytes = new Uint8Array(await direct.arrayBuffer());
        assert.ok(bytes.length > 100);
        for (const [accept, markdown] of [
          ["text/html, text/markdown;q=0.2", false],
          ["text/markdown", true],
          ["text/html;q=0.5, text/markdown;q=0.5", true],
          ["text/markdown;q=0, */*", false],
          ["text/html;q=0, text/markdown;q=0.2, */*;q=1", true],
          ["text/markdown;q=0.5, application/xhtml+xml, */*;q=0", true],
          ["text/html, text/markdown;q=0.2", false],
        ] as const) {
          for (const method of ["GET", "HEAD"]) {
            const res = await worker.fetch(new Request(url, { method, headers: { accept } }), htmlEnv);
            assert.equal(res.status, 200, page);
            assert.equal(res.headers.get("content-type")?.split(";")[0], markdown ? "text/markdown" : "text/html");
            assert.match(res.headers.get("vary") ?? "", /\bAccept\b/i);
            if (!markdown) assert.ok(res.headers.get("link")?.includes('<' + page + '.md>; rel="alternate"; type="text/markdown"'));
            if (method === "HEAD") assert.equal(res.body, null);
            else if (markdown) assert.deepEqual(new Uint8Array(await res.arrayBuffer()), bytes);
            else assert.match(await res.text(), /<html\b/i);
          }
        }
      }

      for (const htmlPath of ["/", "/lab", "/lab/icons", "/lab/sessions"]) {
        const htmlRes = await worker.fetch(new Request(`https://vapor.town${htmlPath}`), htmlEnv);
        assert.equal(htmlRes.status, 200);
        assert.equal(htmlRes.headers.get("cache-control"), "no-cache, must-revalidate");
      }
    } finally {
      db.close();
    }
  });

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
