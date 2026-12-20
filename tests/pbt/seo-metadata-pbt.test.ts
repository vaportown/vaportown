// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { parseFragment } from "parse5";
import { verifySkillsShListing } from "../../scripts/verify-listings.mjs";
import { elements, text } from "../support/html.ts";
import { BLOG_NAV_ITEMS } from "../../apps/web/src/data/blog/manifest.ts";
import { COMPARE_NAV_ITEMS } from "../../apps/web/src/data/compare-nav.ts";
import { DOC_NAV_ITEMS } from "../../apps/web/src/data/doc-nav.ts";
import { COMPARISON_GROUPS } from "../../apps/web/src/data/compare-groups.ts";
import { FORUM_THREADS } from "../../apps/web/src/data/forum-threads.ts";
import { FORUM_NAV_ITEMS } from "../../apps/web/src/data/forum-nav.ts";
import { MODEL_LINKS, MODEL_DOWNLOADS, MODEL_GUIDES, SUBSCRIPTION_GUIDES, modelsSitemapPaths, modelLastModified } from "../../apps/web/src/data/model-nav.ts";
import { NEWS_NAV_ITEMS, NEWS_SITEMAP, newsArticleMeta } from "../../apps/web/src/data/news-nav.ts";
import { writeNewsCards } from "../../apps/web/blog/news-cards.mjs";
import { VLINT_NAV_ITEMS } from "../../apps/web/src/data/vlint-nav.ts";
import { DOWNLOAD } from "../../apps/web/src/data/product.ts";
import { PRODUCT_COMPARISONS } from "../../apps/web/src/data/product-comparisons.ts";
import { TOUR } from "../../apps/web/src/data/tour.ts";
import { ROUTE_PAGE_META } from "../../apps/web/src/data/route-meta.ts";
import { TEMPLATE_NAV_ITEMS } from "../../apps/web/src/data/template-nav.ts";
import { TOOL_NAV_ITEMS } from "../../apps/web/src/data/tool-nav.ts";
import { MUSIC_STUDIO_CATALOG } from "../../apps/web/src/music-studio-catalog.ts";
import { handleAgentsBadgeRequest } from "../../apps/web/src/server/agents-badge.ts";
import { handleTrailBadgeRequest } from "../../apps/web/src/server/trail-badge.ts";
import {
  AGENT_RATE_MODELS,
  AGENTS_MD_PRESETS,
  AI_CRAWLER_AGENTS,
  MCP_SERVER_PROFILES,
  SANDBOX_CAPABILITIES,
  SUBSCRIPTION_POOL_PORTFOLIOS,
  TRANSCRIPT_SAMPLE_JSONL,
  auditAgentsMarkdown,
  auditRobotsTxtForAiSearch,
  buildAgentSandboxPolicy,
  buildAiCrawlerPolicy,
  buildWorkstationBootstrap,
  computeAgentCostEstimate,
  computeMcpVsCliEstimate,
  computeSubscriptionPoolEstimate,
  estimateMarkdownTokens,
  scrubTranscriptToMarkdown,
  simulateContextCompaction,
  simulateRoutingConfig,
  type BootstrapPlatform,
  type HarnessId,
  type ThinkingEffortId,
} from "../../apps/web/src/data/tools/catalog.ts";
import worker from "../../apps/web/src/worker.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUBLIC_DIR = path.join(ROOT, "apps/web/public");
const DIST_CLIENT_DIR = path.join(ROOT, "apps/web/dist/client");

describe("SEO, AEO, and GEO metadata & content-negotiation invariants", () => {
  it("matches a Skills.sh application by name and repository even when the page repeats the requested URL", async () => {
    const component = fc.stringMatching(/^[a-z][a-z0-9-]{0,28}$/);
    await fc.assert(fc.asyncProperty(component, component, fc.boolean(), fc.boolean(), async (repo, skill, sameRepo, sameSkill) => {
      const path = `vaportown/${repo}/${skill}`;
      const url = "https://www.skills.sh/" + path;
      const app = {
        "@type": "SoftwareApplication",
        name: sameSkill ? skill : skill + "-other",
        url: sameRepo ? url : url.replace("/" + repo + "/", "/" + repo + "-fork/"),
      };
      const html = `<title>${skill}</title><link rel="canonical" href="${url}">
        <script type='application/ld+json'>${JSON.stringify(app)}</script>`;
      const result = await verifySkillsShListing(path, { fetchImpl: async () => new Response(html) });
      assert.equal(result.ok, sameRepo && sameSkill);
    }));
  });

  it("describes the same Mac download and free plan before the page opens", () => {
    assert.equal(ROUTE_PAGE_META["/download"]?.description, DOWNLOAD.summary);
    assert.match(ROUTE_PAGE_META["/pricing"]!.description, /free on one computer/);
    assert.doesNotMatch(ROUTE_PAGE_META["/pricing"]!.description, /Missions/);
  });

  it("enforces unique titles, 110-160 char descriptions, <=125 char OG alt text, and valid OG PNG assets", async t => {
    const seenTitles = new Set<string>();
    const seenDescriptions = new Set<string>();
    // The hub card is drawn at build time. This property also runs before Vite.
    const cards = await mkdtemp(path.join(tmpdir(), "news-meta-"));
    t.after(() => rm(cards, { recursive: true, force: true }));
    await writeNewsCards(cards, []);

    for (const entry of Object.values(ROUTE_PAGE_META)) {
      assert.ok(!entry.title.includes("\u2014"), `Em dash in title: ${entry.path}`);
      assert.ok(!entry.description.includes("\u2014"), `Em dash in description: ${entry.path}`);
      assert.ok(!entry.title.includes("!"), `Exclamation in title: ${entry.path}`);
      assert.ok(!entry.description.includes("!"), `Exclamation in description: ${entry.path}`);
      assert.ok(
        entry.description.length >= 110 && entry.description.length <= 160,
        `Route ${entry.path} description length ${entry.description.length} outside [110, 160]`,
      );
      assert.ok(
        entry.ogAlt.length <= 125,
        `Route ${entry.path} ogAlt length ${entry.ogAlt.length} > 125`,
      );
      const ogFile = path.join(entry.path === "/news" ? cards : PUBLIC_DIR, entry.ogImage.replace(/^\/+/, ""));
      assert.ok(existsSync(ogFile), `Missing OG PNG asset: ${entry.ogImage}`);
      const pngMagic = readFileSync(ogFile).subarray(0, 8);
      assert.deepEqual(
        [...pngMagic],
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
        `Invalid PNG header on ${entry.ogImage}`,
      );

      if (!entry.noindex) {
        assert.ok(!seenTitles.has(entry.title), `Duplicate route title: ${entry.title}`);
        seenTitles.add(entry.title);
        assert.ok(
          !seenDescriptions.has(entry.description),
          `Duplicate route description: ${entry.description}`,
        );
        seenDescriptions.add(entry.description);
      }
    }

    for (const doc of DOC_NAV_ITEMS) {
      assert.ok(
        doc.description.length >= 110 && doc.description.length <= 160,
        `Doc ${doc.slug} description length ${doc.description.length} outside [110, 160]`,
      );
      assert.ok(!doc.description.includes("\u2014"), `Em dash in doc description: ${doc.slug}`);
      assert.ok(!seenDescriptions.has(doc.description), `Duplicate doc description: ${doc.slug}`);
      seenDescriptions.add(doc.description);
    }

    for (const vlintDoc of VLINT_NAV_ITEMS) {
      assert.ok(
        vlintDoc.description.length >= 110 && vlintDoc.description.length <= 160,
        `vlint doc ${vlintDoc.slug} description length ${vlintDoc.description.length} outside [110, 160]`,
      );
      assert.ok(!vlintDoc.description.includes("\u2014"), `Em dash in vlint doc description: ${vlintDoc.slug}`);
      assert.ok(!seenDescriptions.has(vlintDoc.description), `Duplicate vlint doc description: ${vlintDoc.slug}`);
      seenDescriptions.add(vlintDoc.description);
    }

    for (const post of BLOG_NAV_ITEMS) {
      assert.ok(post.title.length <= 68, `Post ${post.slug} title length ${post.title.length} > 68`);
      assert.ok(
        post.dek.length >= 110 && post.dek.length <= 160,
        `Post ${post.slug} dek length ${post.dek.length} outside [110, 160]`,
      );
      assert.ok(!post.title.includes("\u2014"), `Em dash in blog title: ${post.slug}`);
      assert.ok(!post.dek.includes("\u2014"), `Em dash in blog dek: ${post.slug}`);
      const postOgFile = path.join(PUBLIC_DIR, "og", `blog-${post.slug}.png`);
      assert.ok(existsSync(postOgFile), `Missing blog OG PNG: blog-${post.slug}.png`);
    }

    for (const tool of TOOL_NAV_ITEMS) {
      assert.ok(tool.title.length <= 68, `Tool ${tool.slug} title length ${tool.title.length} > 68`);
      assert.ok(
        tool.description.length >= 110 && tool.description.length <= 160,
        `Tool ${tool.slug} description length ${tool.description.length} outside [110, 160]`,
      );
      assert.ok(!tool.title.includes("\u2014"), `Em dash in tool title: ${tool.slug}`);
      assert.ok(!tool.description.includes("\u2014"), `Em dash in tool description: ${tool.slug}`);
      assert.ok(!seenTitles.has(`${tool.title} · Vapor`), `Duplicate tool title: ${tool.slug}`);
      seenTitles.add(`${tool.title} · Vapor`);
      assert.ok(!seenDescriptions.has(tool.description), `Duplicate tool description: ${tool.slug}`);
      seenDescriptions.add(tool.description);
      const toolOg = path.join(PUBLIC_DIR, "og", `tool-${tool.slug}.png`);
      assert.ok(existsSync(toolOg), `Missing tool OG PNG: tool-${tool.slug}.png`);
    }

    for (const cmp of COMPARE_NAV_ITEMS) {
      assert.ok(cmp.title.length <= 68, `Compare ${cmp.slug} title length ${cmp.title.length} > 68`);
      assert.ok(
        cmp.description.length >= 110 && cmp.description.length <= 160,
        `Compare ${cmp.slug} description length ${cmp.description.length} outside [110, 160]`,
      );
      assert.ok(!cmp.title.includes("\u2014"), `Em dash in compare title: ${cmp.slug}`);
      assert.ok(!cmp.description.includes("\u2014"), `Em dash in compare description: ${cmp.slug}`);
      assert.ok(!seenTitles.has(`${cmp.title} · Vapor`), `Duplicate compare title: ${cmp.slug}`);
      seenTitles.add(`${cmp.title} · Vapor`);
      assert.ok(!seenDescriptions.has(cmp.description), `Duplicate compare description: ${cmp.slug}`);
      seenDescriptions.add(cmp.description);
      const cmpOg = path.join(PUBLIC_DIR, "og", `compare-${cmp.slug}.png`);
      assert.ok(existsSync(cmpOg), `Missing compare OG PNG: compare-${cmp.slug}.png`);
    }

    for (const thread of FORUM_NAV_ITEMS) {
      assert.ok(thread.title.length <= 68, `Forum ${thread.slug} title length ${thread.title.length} > 68`);
      assert.ok(
        thread.description.length >= 110 && thread.description.length <= 160,
        `Forum ${thread.slug} description length ${thread.description.length} outside [110, 160]`,
      );
      assert.ok(!thread.title.includes("\u2014"), `Em dash in forum title: ${thread.slug}`);
      assert.ok(!thread.description.includes("\u2014"), `Em dash in forum description: ${thread.slug}`);
      assert.ok(!seenTitles.has(`${thread.title} · Vapor Forum`), `Duplicate forum title: ${thread.slug}`);
      seenTitles.add(`${thread.title} · Vapor Forum`);
      assert.ok(!seenDescriptions.has(thread.description), `Duplicate forum description: ${thread.slug}`);
      seenDescriptions.add(thread.description);
      const forumOg = path.join(PUBLIC_DIR, "og", `forum-${thread.slug}.png`);
      assert.ok(existsSync(forumOg), `Missing forum OG PNG: forum-${thread.slug}.png`);
    }

    for (const model of MODEL_LINKS) {
      assert.ok(model.title.length <= 68, `Model ${model.slug} title length ${model.title.length} > 68`);
      assert.ok(
        model.description.length >= 110 && model.description.length <= 160,
        `Model ${model.slug} description length ${model.description.length} outside [110, 160]`,
      );
      assert.ok(!model.title.includes("\u2014"), `Em dash in model title: ${model.slug}`);
      assert.ok(!model.description.includes("\u2014"), `Em dash in model description: ${model.slug}`);
      assert.ok(!seenTitles.has(`${model.title} · Vapor`), `Duplicate model title: ${model.slug}`);
      seenTitles.add(`${model.title} · Vapor`);
      assert.ok(!seenDescriptions.has(model.description), `Duplicate model description: ${model.slug}`);
      seenDescriptions.add(model.description);
      const modelOg = path.join(PUBLIC_DIR, "og", `model-${model.slug}.png`);
      assert.ok(existsSync(modelOg), `Missing model OG PNG: model-${model.slug}.png`);
    }

    for (const tmpl of TEMPLATE_NAV_ITEMS) {
      assert.ok(tmpl.title.length <= 68, `Template ${tmpl.slug} title length ${tmpl.title.length} > 68`);
      assert.ok(
        tmpl.description.length >= 110 && tmpl.description.length <= 160,
        `Template ${tmpl.slug} description length ${tmpl.description.length} outside [110, 160]`,
      );
      assert.ok(!tmpl.title.includes("\u2014"), `Em dash in template title: ${tmpl.slug}`);
      assert.ok(!tmpl.description.includes("\u2014"), `Em dash in template description: ${tmpl.slug}`);
      assert.ok(!seenTitles.has(`${tmpl.title} · Vapor`), `Duplicate template title: ${tmpl.slug}`);
      seenTitles.add(`${tmpl.title} · Vapor`);
      assert.ok(!seenDescriptions.has(tmpl.description), `Duplicate template description: ${tmpl.slug}`);
      seenDescriptions.add(tmpl.description);
      const tmplOg = path.join(PUBLIC_DIR, "og", `template-${tmpl.slug}.png`);
      assert.ok(existsSync(tmplOg), `Missing template OG PNG: template-${tmpl.slug}.png`);
    }

    for (const studio of MUSIC_STUDIO_CATALOG) {
      assert.ok(studio.title.length <= 68, `Music studio ${studio.slug} title length ${studio.title.length} > 68`);
      assert.ok(
        studio.description.length >= 110 && studio.description.length <= 160,
        `Music studio ${studio.slug} description length ${studio.description.length} outside [110, 160]`,
      );
      assert.ok(studio.ogAlt.length <= 125, `Music studio ${studio.slug} ogAlt length ${studio.ogAlt.length} > 125`);
      assert.ok(!studio.title.includes("\u2014"), `Em dash in music studio title: ${studio.slug}`);
      assert.ok(!studio.description.includes("\u2014"), `Em dash in music studio description: ${studio.slug}`);
      assert.ok(!seenTitles.has(studio.title), `Duplicate music studio title: ${studio.slug}`);
      seenTitles.add(studio.title);
      assert.ok(!seenDescriptions.has(studio.description), `Duplicate music studio description: ${studio.slug}`);
      seenDescriptions.add(studio.description);
      const musicOg = path.join(PUBLIC_DIR, studio.ogImage.replace(/^\/+/, ""));
      assert.ok(existsSync(musicOg), `Missing music OG PNG: ${studio.ogImage}`);
    }
  });

  it("leaves retired Studio requests to the Worker after a rebuild", () => {
    if (!existsSync(path.join(DIST_CLIENT_DIR, "index.html"))) return;
    for (const file of ["studio.md", "studio/index.html", "og/vapor-studio.png", "og/vapor-studio.mp4"]) {
      assert.equal(existsSync(path.join(DIST_CLIENT_DIR, file)), false, file);
    }
  });

  it("verifies built static HTML routes carry single canonicals, OG/Twitter images, and valid JSON-LD", () => {
    if (!existsSync(path.join(DIST_CLIENT_DIR, "index.html"))) return;

    const indexableRoutes = [
      "/",
      "/harness",
      "/app",
      "/browser",
      "/cumulus",
      "/vapor-spec",
      "/developers",
      "/vlint",
      "/compare",
      "/forum",
      "/pricing",
      "/download",
      "/buildlog",
      "/prompts",
      "/blog",
      "/news",
      "/tools",
      "/models",
      "/templates",
      "/directory",
      "/docs/getting-started",
      "/docs/mac-app",
      "/docs/faq",
      "/docs/coding-agent-pricing-and-quotas",
      "/docs/git-worktrees-for-coding-agents",
      "/docs/remote-and-mobile-coding-agents",
      "/docs/cli-skills-and-mcp-setup",
      "/docs/portable-agents-md-and-claude-md",
      "/docs/hooks-and-cross-agent-lifecycle",
      "/docs/quota-errors-and-limit-troubleshooting",
      "/docs/llms-txt-guide",
      ...BLOG_NAV_ITEMS.map((p) => `/blog/${p.slug}`),
      ...NEWS_NAV_ITEMS.map((n) => `/news/${n.slug}`),
      ...VLINT_NAV_ITEMS.map((d) => d.path),
      ...TOOL_NAV_ITEMS.map((t) => t.path),
      ...COMPARE_NAV_ITEMS.map((c) => c.path),
      ...FORUM_NAV_ITEMS.map((f) => f.path),
      ...MODEL_LINKS.map((m) => m.path),
      ...TEMPLATE_NAV_ITEMS.map((t) => t.path),
    ];

    for (const route of indexableRoutes) {
      const htmlPath =
        route === "/"
          ? path.join(DIST_CLIENT_DIR, "index.html")
          : path.join(DIST_CLIENT_DIR, route.slice(1), "index.html");
      assert.ok(existsSync(htmlPath), `Missing built static HTML for ${route}`);
      const html = readFileSync(htmlPath, "utf8");
      const descMatch = /<meta name="description" content="([^"]*)" \/>/.exec(html);
      assert.ok(descMatch, `Missing meta description on ${route}`);
      assert.ok(
        descMatch[1]!.length >= 110 && descMatch[1]!.length <= 160,
        `Built HTML description on ${route} length ${descMatch[1]!.length} outside [110, 160]`,
      );
      const canonicals = html.match(/<link rel="canonical" href="[^"]+" \/>/g) ?? [];
      assert.equal(canonicals.length, 1, `Expected 1 canonical link on ${route}`);
      const ogTitles = html.match(/<meta property="og:title"/g) ?? [];
      assert.equal(ogTitles.length, 1, `Expected 1 og:title tag on ${route}`);
      assert.match(html, /<meta property="og:image" content="https:\/\/vapor\.town\/og\/[^"]+\.png" \/>/);
      if (route === "/app" || route === "/docs/mac-app") {
        const card = ROUTE_PAGE_META["/app"]!;
        assert.ok(html.includes(`property="og:image" content="https://vapor.town${card.ogImage}"`));
        assert.ok(html.includes(`property="og:image:alt" content="${card.ogAlt}"`));
        assert.ok(html.includes(`name="twitter:image:alt" content="${card.ogAlt}"`));
      }
      const ldMatch = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
      assert.ok(ldMatch, `Missing JSON-LD script on ${route}`);
      const parsed = JSON.parse(ldMatch[1]!);
      assert.equal(parsed["@context"], "https://schema.org");
      if (route === "/app" || route === "/harness" || route === "/browser") {
        const { questions, href } = PRODUCT_COMPARISONS[route];
        const citations = questions.map(item => item.url);
        const graph = parsed["@graph"] as Record<string, unknown>[];
        const page = graph.find(node => node["@type"] === "WebPage");
        const software = graph.find(node => node["@type"] === "SoftwareApplication");
        assert.ok(page && software, route);
        assert.equal(page.url, "https://vapor.town" + route);
        assert.equal(software.url, page.url);
        assert.deepEqual(page.mainEntity, { "@id": software["@id"] }, route);
        assert.equal(page.relatedLink, "https://vapor.town" + href);
        assert.deepEqual(page.citation, citations, route);
        const links = elements(parseFragment(html), "a").filter(anchor => text(anchor).trim())
          .map(anchor => anchor.attrs.find(attr => attr.name === "href")?.value);
        for (const target of [href, ...citations]) assert.ok(links.includes(target), route + " " + target);
      }
      if (route === "/docs/faq" || route.startsWith("/tools/") || route.startsWith("/compare/")) {
        assert.ok(
          JSON.stringify(parsed).includes('"FAQPage"'),
          `Expected FAQPage schema on ${route}`,
        );
      }
      if (route.startsWith("/forum/")) {
        const rawLd = JSON.stringify(parsed);
        assert.ok(rawLd.includes('"TechArticle"'), `Expected a worked example on ${route}`);
        assert.ok(!rawLd.includes('"QAPage"') && !rawLd.includes('"DiscussionForumPosting"'),
          `Editorial examples must not imply reader submissions on ${route}`);
        const source = FORUM_THREADS.find((thread) => thread.path === route)!.reference.url;
        assert.ok(rawLd.includes(source), `Missing reference on ${route}`);
      }
      if (route === "/models") {
        const page = parsed["@graph"].find((node: { "@type": string }) => node["@type"] === "CollectionPage");
        assert.equal(page.mainEntity["@type"], "Dataset");
        assert.deepEqual(page.mainEntity.distribution, MODEL_DOWNLOADS.map(file => ({
          "@type": "DataDownload", contentUrl: "https://vapor.town" + file.path, encodingFormat: file.type,
        })));
        for (const file of MODEL_DOWNLOADS) assert.ok(html.includes(`href="${file.path}"`));
      } else if (MODEL_GUIDES.some(guide => guide.path === route)) {
        const article = parsed["@graph"].find((node: { "@type": string }) => node["@type"] === "TechArticle");
        assert.equal(article.dateModified, modelLastModified(route));
        assert.ok(article.citation.length > 2);
        for (const source of article.citation) assert.ok(html.includes(`href="${source}"`), source);
        assert.ok(!JSON.stringify(parsed).includes('"FAQPage"'));
      } else if (route.startsWith("/models/")) {
        const rawLd = JSON.stringify(parsed);
        assert.ok(rawLd.includes('"Dataset"'), `Expected Dataset schema on ${route}`);
        assert.ok(rawLd.includes('"FAQPage"'), `Expected FAQPage schema on ${route}`);
      }
      if (route.startsWith("/templates/")) {
        const rawLd = JSON.stringify(parsed);
        assert.ok(rawLd.includes('"SoftwareSourceCode"'), `Expected SoftwareSourceCode schema on ${route}`);
        assert.ok(rawLd.includes('"FAQPage"'), `Expected FAQPage schema on ${route}`);
      }
      if (route.startsWith("/news/")) {
        const rawLd = JSON.stringify(parsed);
        assert.ok(rawLd.includes('"NewsArticle"'), `Expected NewsArticle schema on ${route}`);
        const story = NEWS_NAV_ITEMS.find(item => route === "/news/" + item.slug);
        assert.ok(story);
        const { publishedAt, modifiedAt, ogImage } = newsArticleMeta(story);
        assert.equal(NEWS_SITEMAP.get(route), modifiedAt);
        assert.ok(html.includes('<time dateTime="' + publishedAt + '"') ||
          html.includes('<time datetime="' + publishedAt + '"'), "Keep the story date without JavaScript");
        assert.ok(html.includes('href="/news#reporting"'), "Show the byline without JavaScript");
        assert.ok(existsSync(path.join(DIST_CLIENT_DIR, ogImage)), "Build the sharing image");
        assert.ok(html.includes('href="/news">Vapor News</a>'), "Keep a way back to News without JavaScript");
        assert.equal(rawLd.includes('"FAQPage"'), story.faqs.length > 0, "Only show structured questions that appear in the story");
        assert.match(html, /type="application\/rss\+xml"[^>]+href="\/news\/rss\.xml"/);
      }
    }

    for (const privateRoute of [
      "/auth",
      "/auth/verify",
      "/account",
      "/device",
      "/lab",
      "/lab/icons",
      "/lab/ripple",
      "/lab/sessions",
    ]) {
      const htmlPath = path.join(DIST_CLIENT_DIR, privateRoute.slice(1), "index.html");
      assert.ok(existsSync(htmlPath), `Missing static HTML for ${privateRoute}`);
      const html = readFileSync(htmlPath, "utf8");
      assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);
    }

    const wranglerRaw = readFileSync(path.join(ROOT, "apps/web/wrangler.jsonc"), "utf8");
    assert.ok(wranglerRaw.includes('"/vlint"'), "wrangler.jsonc run_worker_first must include /vlint");
    assert.ok(wranglerRaw.includes('"/vlint/*"'), "wrangler.jsonc run_worker_first must include /vlint/*");
    assert.ok(wranglerRaw.includes('"/vocab"'), "wrangler.jsonc run_worker_first must include /vocab");
    assert.ok(wranglerRaw.includes('"/vocab/*"'), "wrangler.jsonc run_worker_first must include /vocab/*");
    assert.ok(wranglerRaw.includes('"/news"'), "wrangler.jsonc run_worker_first must include /news");
    assert.ok(wranglerRaw.includes('"/news/*"'), "wrangler.jsonc run_worker_first must include /news/*");
  });

  it("honors the most specific HTML weight on GET and HEAD, including zero", async () => {
    const page = "/docs/getting-started";
    const env = {
      ASSETS: {
        async fetch(input: RequestInfo | URL) {
          const { pathname } = new URL(input instanceof Request ? input.url : input);
          const type = pathname.endsWith(".md") ? "text/markdown" : "text/html";
          return new Response(pathname, { headers: { "content-type": type } });
        },
      },
    };
    const check = async (accept: string, markdown: boolean) => {
      for (const method of ["GET", "HEAD"]) {
        const req = new Request("https://vapor.town" + page, { method, headers: { accept } });
        const res = await worker.fetch(req, env);
        assert.equal(res.status, 200, accept);
        assert.equal(res.headers.get("content-type")?.split(";")[0], markdown ? "text/markdown" : "text/html", accept);
        assert.match(res.headers.get("vary") ?? "", /\bAccept\b/i, accept);
        if (!markdown) {
          const link = `<${page}.md>; rel="alternate"; type="text/markdown"`;
          assert.ok(res.headers.get("link")?.includes(link), accept);
        }
        if (method === "HEAD") assert.equal(res.body, null, accept);
        else assert.equal(await res.text(), markdown ? page + ".md" : page + "/", accept);
      }
    };

    await check("text/html;q=0, text/markdown;q=0.2, */*;q=1", true);
    await check("text/*;q=0, */*, text/markdown;q=0.2", true);
    await check("text/markdown;q=0.2, text/*;q=0.2, */*", true);
    await check("text/markdown;q=0, text/html;q=0, */*", false);
    await check("text/*, */*", false);
    await check("application/xhtml+xml, text/markdown;q=0.2", false);
    await check("application/xhtml+xml, text/html;q=0, text/markdown;q=0.2", true);
    await check("text/*;q=0.1, application/xhtml+xml, text/markdown;q=0.2", true);
    await check("text/html;q=0, text/html;q=0.7, text/markdown;q=0.2", false);
    await check("application/xhtml+xml;q=0, text/markdown;q=0.2, */*", false);
    await check("text/markdown;q=0.5, application/xhtml+xml, */*;q=0", true);
    await check("text/markdown;q=0.5, application/xhtml+xml;q=0.1, */*", false);

    const weight = fc.integer({ min: 0, max: 1000 });
    await fc.assert(
      fc.asyncProperty(weight, fc.option(weight), fc.option(weight), fc.option(weight), fc.option(weight), async (md, html, text, wildcard, xhtml) => {
        const ranges = [`TEXT/MARKDOWN;Q=${md / 1000}`];
        if (wildcard !== null) ranges.push(`*/*;q=${wildcard / 1000}`);
        if (xhtml !== null) ranges.push(`application/xhtml+xml;q=${xhtml / 1000}`);
        if (html !== null) ranges.push(`text/html;q=${html / 1000}`);
        if (text !== null) ranges.push(`text/*;q=${text / 1000}`);
        const markdown = md > 0 && md >= (html ?? text ?? wildcard ?? xhtml ?? 0);
        await check(ranges.join(", "), markdown);
        await check(ranges.reverse().join(","), markdown);
      }),
    );
  });

  it("negotiates Accept: text/markdown vs text/html deterministically across arbitrary q-weights", async () => {
    const mdBytes = new TextEncoder().encode("# Synthetic Markdown Twin\n");
    const htmlBytes = new TextEncoder().encode("<!doctype html><html><body>HTML</body></html>");
    const env = {
      ASSETS: {
        async fetch(input: RequestInfo | URL) {
          const u = new URL(
            typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
          );
          if (u.pathname.endsWith(".md")) {
            return new Response(mdBytes, { status: 200, headers: { "content-type": "text/markdown" } });
          }
          return new Response(htmlBytes, { status: 200, headers: { "content-type": "text/html" } });
        },
      },
    };

    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          "/",
          "/compare",
          "/compare/codex-vs-claude-code",
          "/tools",
          "/tools/agent-cost-calculator",
          "/tools/theme-contrast-checker",
          "/harness",
          "/docs/getting-started",
          "/docs/git-worktrees-for-coding-agents",
          "/vlint",
          "/vlint/docs/findings",
          "/blog/visual-linting-without-screenshots",
          "/blog/dark-mode-contrast-linting",
          "/blog/multi-forge-pr-shepherd-and-btw-messaging",
          "/blog/formal-verification-and-testing",
          "/forum/claude-code-429-rate-limit-and-5-hour-window-recovery",
          "/models",
          "/models/claude-code-pricing-and-token-rates",
          ...MODEL_GUIDES.map(guide => guide.path),
          "/templates",
          "/templates/typescript-nextjs-and-react",
          "/directory",
          "/prompts",
          "/news",
        ),
        fc.integer({ min: 0, max: 10 }),
        fc.integer({ min: 0, max: 10 }),
        async (routePath, mdTenths, htmlTenths) => {
          const mdQ = (mdTenths / 10).toFixed(1);
          const htmlQ = (htmlTenths / 10).toFixed(1);
          const accept = `text/markdown;q=${mdQ}, text/html;q=${htmlQ}`;
          const res = await worker.fetch(
            new Request(`https://vapor.town${routePath}`, { headers: { accept } }),
            env,
          );
          assert.equal(res.status, 200);
          const ct = res.headers.get("content-type") ?? "";
          if (mdTenths > 0 && mdTenths >= htmlTenths) {
            assert.match(ct, /text\/markdown/);
          } else {
            assert.match(ct, /text\/html/);
          }
        },
      ),
      { numRuns: 60 },
    );

    for (const path of [...modelsSitemapPaths(), ...NEWS_SITEMAP.keys()]) {
      for (const host of ["vapor.town", "vaportown.co"]) for (const suffix of [".md", ""]) {
        const response = await worker.fetch(
          new Request(`https://${host}${path}${suffix}`, { headers: { accept: "text/markdown" } }), env,
        );
        assert.equal(response.status, 200);
        assert.match(response.headers.get("content-type") ?? "", /^text\/markdown/);
        assert.ok(response.headers.get("link")?.includes(`<https://vapor.town${path}>; rel="canonical"`));
      }
    }
    for (const file of MODEL_DOWNLOADS) {
      for (const method of ["GET", "HEAD"]) {
        const response = await worker.fetch(new Request("https://vapor.town" + file.path, { method }), env);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("content-type"), file.type + "; charset=utf-8");
        assert.equal(response.headers.get("access-control-allow-origin"), "*");
        if (method === "HEAD") assert.equal(response.body, null);
      }
    }

    const browserDefault = await worker.fetch(
      new Request("https://vapor.town/compare", {
        headers: { accept: "*/*, text/markdown;q=0.1" },
      }),
      env,
    );
    assert.match(browserDefault.headers.get("content-type") ?? "", /text\/html/);
    assert.match(
      browserDefault.headers.get("link") ?? "",
      /<\/compare\.md>; rel="alternate"; type="text\/markdown"/,
    );

    const agentExplicit = await worker.fetch(
      new Request("https://vapor.town/compare", {
        headers: { accept: "text/markdown, */*;q=0.8" },
      }),
      env,
    );
    assert.match(agentExplicit.headers.get("content-type") ?? "", /text\/markdown/);

    const authHtml = await worker.fetch(
      new Request("https://vapor.town/auth", {
        headers: { accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
      }),
      env,
    );
    assert.equal(authHtml.status, 200);
    assert.equal(authHtml.headers.get("x-robots-tag"), "noindex, nofollow");

    const wwwRedirect = await worker.fetch(
      new Request("https://www.vapor.town/tools/agent-cost-calculator?utm=test"),
      env,
    );
    assert.equal(wwwRedirect.status, 301);
    assert.equal(
      wwwRedirect.headers.get("location"),
      "https://vapor.town/tools/agent-cost-calculator?utm=test",
    );

    const wwwMirrorRedirect = await worker.fetch(
      new Request("https://www.vaportown.co/models?utm=corp"),
      env,
    );
    assert.equal(wwwMirrorRedirect.status, 301);
    assert.equal(
      wwwMirrorRedirect.headers.get("location"),
      "https://vaportown.co/models?utm=corp",
    );

    const mirrorHtml = await worker.fetch(
      new Request("https://vaportown.co/compare", {
        headers: { accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
      }),
      env,
    );
    assert.equal(mirrorHtml.status, 200);
    assert.match(mirrorHtml.headers.get("content-type") ?? "", /text\/html/);
    assert.match(
      mirrorHtml.headers.get("link") ?? "",
      /<https:\/\/vapor\.town\/compare>; rel="canonical"/,
    );

    const mirrorMd = await worker.fetch(
      new Request("https://vaportown.co/compare.md"),
      env,
    );
    assert.equal(mirrorMd.status, 200);
    assert.match(
      mirrorMd.headers.get("link") ?? "",
      /<https:\/\/vapor\.town\/compare\.md>; rel="canonical"/,
    );

    for (const body of ["<urlset></urlset>", "Unavailable"]) {
      const head = await worker.fetch(new Request("https://vapor.town/sitemap.xml", { method: "HEAD" }), {
        ASSETS: { async fetch() { return new Response(body); } },
      });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get("content-type"), "application/xml; charset=utf-8");
      assert.equal(head.headers.get("cache-control"), body.includes("<urlset") ? "no-cache" : "no-store");
      assert.equal(head.body, null);
    }

    const mirrorSitemap = await worker.fetch(
      new Request("https://vaportown.co/sitemap.xml"),
      env,
    );
    assert.equal(mirrorSitemap.status, 200);
    const sitemapText = await mirrorSitemap.text();
    const locMatches = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)];
    assert.ok(locMatches.length > 100);
    for (const loc of locMatches) {
      assert.equal(new URL(loc[1]!).hostname, "vapor.town");
    }
    assert.ok(locMatches.some((m) => new URL(m[1]!).pathname === "/models"));
    const newsEntries = sitemapText.split("<url>").slice(1).map(s => s.split("</url>")[0]!)
      .filter(s => s.includes("<loc>https://vapor.town/news"));
    assert.equal(newsEntries.length, 1, "Without the built sitemap only the hub is known");
    assert.match(newsEntries[0]!, /<loc>https:\/\/vapor\.town\/news<\/loc>/);
    assert.ok(!newsEntries[0]!.includes("<lastmod>"), "Do not invent a News date during an asset outage");
    for (const [alias, canonical] of [["/docs", "/docs/getting-started"], ["/vlint/docs", "/vlint/docs/quickstart"]]) {
      assert.ok(!sitemapText.includes(`<loc>https://vapor.town${alias}</loc>`));
      assert.ok(sitemapText.includes(`<loc>https://vapor.town${canonical}</loc>`));
      const response = await worker.fetch(new Request("https://vaportown.co" + alias), env);
      assert.ok(response.headers.get("link")?.includes(`<https://vapor.town${canonical}>; rel="canonical"`));
    }
    assert.ok(sitemapText.includes("<lastmod>2026-12-11</lastmod>"));
    for (const route of modelsSitemapPaths()) {
      // A measured-limit page takes its date from the dataset in the built sitemap.
      assert.ok(sitemapText.includes(`<loc>https://vapor.town${route}</loc>\n` +
        (SUBSCRIPTION_GUIDES.some(guide => guide.path === route) ? "  </url>" : `    <lastmod>${modelLastModified(route)}</lastmod>`)));
      assert.ok(!sitemapText.includes(route + ".md</loc>"));
    }

    const mirrorMagicLink = await worker.fetch(
      new Request("https://vaportown.co/api/auth/magic-link", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://vaportown.co" },
        body: JSON.stringify({ email: "enterprise@cerebras.test" }),
      }),
      { ...env, APP_ORIGIN: "https://vapor.town", AUTH_MODE: "dev" },
    );
    assert.equal(mirrorMagicLink.status, 200);
    const magicPayload = (await mirrorMagicLink.json()) as {
      ok: boolean;
      devPreview?: { verifyUrl?: string };
    };
    assert.equal(magicPayload.ok, true);
    assert.match(
      magicPayload.devPreview?.verifyUrl ?? "",
      /^https:\/\/vaportown\.co\/auth\/verify\?token=/,
    );
  });

  it("keeps guide sections, legacy routes, and runnable examples in both editions of vlint", async () => {
    const { portableMarkdown } = await import("../../apps/web/src/lib/portable-markdown.ts");
    const { VLINT_DOC_PAGES, getVlintDocBySlug, renderVlintDocMarkdown } = await import("../../apps/web/src/data/vlint-docs.ts");
    const built = existsSync(path.join(DIST_CLIENT_DIR, "index.html"));
    const read = (route: string) => readFileSync(path.join(DIST_CLIENT_DIR, route), "utf8");
    assert.equal(getVlintDocBySlug("what-it-finds")?.slug, "findings");
    assert.equal(getVlintDocBySlug("skill")?.slug, "for-coding-agents");
    assert.equal(getVlintDocBySlug("")?.slug, "quickstart");
    if (built) assert.ok(read("/vlint/docs/index.html").includes('href="/vlint/docs/quickstart.md"'));
    for (const guide of VLINT_DOC_PAGES) {
      const md = renderVlintDocMarkdown(guide, "https://vapor.town");
      const html = built ? read(guide.path + "/index.html") : "";
      if (built) {
        assert.equal(read(guide.mdPath).trim(), portableMarkdown(md, "https://vapor.town" + guide.path).trim());
        assert.ok(html.includes(guide.lead.replaceAll("&", "&amp;")), guide.slug);
        const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
        assert.equal(new Set(ids).size, ids.length, "Duplicate id in " + guide.path);
      }
      for (const { heading, id } of guide.sections) {
        assert.ok(md.includes("## " + heading), guide.path);
        if (built) assert.ok(html.includes(`<h2 id="${id}">`), guide.path + "#" + id);
      }
      for (const [, slug, anchor] of md.matchAll(/\]\(\/vlint\/docs\/([\w-]+)(?:#([\w-]+))?\)/g)) {
        const target = getVlintDocBySlug(slug!);
        assert.ok(target && (!anchor || target.sections.some((section) => section.id === anchor)), guide.path + " to " + slug);
      }
      if (built) for (const [, filename] of md.matchAll(/\/examples\/(receipt\.[.\w]+)/g)) {
        assert.ok(read("/examples/" + filename).trim(), filename);
      }
    }
  });

  it("serves the public reading pages with a title and body before the app loads", () => {
    if (!existsSync(path.join(DIST_CLIENT_DIR, "index.html"))) return;
    const get = (route: string) => readFileSync(path.join(DIST_CLIENT_DIR, route, "index.html"), "utf8");
    for (const entry of Object.values(ROUTE_PAGE_META)) {
      if (entry.noindex || !entry.markdownHref) continue;
      const body = get(entry.path);
      assert.equal(body.match(/<h1\b/g)?.length, 1, entry.path);
      assert.ok(body.includes("<main") && body.includes("<h2"), entry.path);
    }
    const index = get("blog");
    for (const post of BLOG_NAV_ITEMS) {
      if (post.indexable) assert.ok(index.includes(`href="/blog/${post.slug}"`));
    }
    for (const [route, entries] of [
      ["compare", COMPARE_NAV_ITEMS],
      ["tools", TOOL_NAV_ITEMS],
      ["models", MODEL_LINKS],
      ["templates", TEMPLATE_NAV_ITEMS],
      ["forum", FORUM_NAV_ITEMS],
    ] as const) {
      const directory = get(route);
      for (const entry of entries) assert.ok(directory.includes(`href="${entry.path}"`), entry.path);
    }
    for (const route of [
      ...BLOG_NAV_ITEMS.map((item) => "/blog/" + item.slug),
      ...[...DOC_NAV_ITEMS, ...TOOL_NAV_ITEMS, ...COMPARE_NAV_ITEMS, ...MODEL_LINKS, ...TEMPLATE_NAV_ITEMS, ...FORUM_NAV_ITEMS, ...VLINT_NAV_ITEMS].map((item) => item.path),
    ]) {
      const page = get(route);
      if (route.startsWith("/blog/")) {
        const markdown = readFileSync(path.join(DIST_CLIENT_DIR, route + ".md"), "utf8");
        const note = markdown.match(/^- \*\*Provenance:\*\* (.+)$/m)?.[1];
        assert.ok(note, route);
        const footer = elements(parseFragment(page), "footer").find(node =>
          node.attrs.some(attr => attr.name === "class" && attr.value === "vb-provenance"));
        assert.ok(footer, route);
        assert.equal(text(footer).trim(), "Provenance: " + note, route);
      }
      assert.ok(page.includes(`data-prerendered-route="${route}"`), route);
      assert.equal(page.match(/<h1\b/g)?.length, 1, route);
      assert.ok(page.includes("<h2") && page.includes('href="' + route + '.md"'), route);
    }
    for (const group of COMPARISON_GROUPS) {
      const table = get("compare");
      assert.ok(table.includes(`id="${group.id}"`), group.title);
      for (const [name, href] of group.rows) assert.ok(table.includes(`href="${href.replaceAll("&", "&amp;")}"`), name);
    }
    for (const entry of [...BLOG_NAV_ITEMS.filter(({ indexable }) => indexable).map(({ slug }) => ({ path: "/blog/" + slug })),
      ...TEMPLATE_NAV_ITEMS, ...FORUM_NAV_ITEMS, ...DOC_NAV_ITEMS, ...COMPARE_NAV_ITEMS, ...MODEL_LINKS, ...TOOL_NAV_ITEMS]) {
      assert.ok(get("directory").includes(`href="${entry.path}"`), entry.path);
    }
    const buildlog = get("buildlog");
    assert.ok(buildlog.includes('href="/prompts"'), "The buildlog links to the prompts before the app loads");
    const prompts = get("prompts");
    assert.ok(prompts.includes('id="prompt-vp-03"') && prompts.includes('id="prompt-vp-19"'));
    const dates = [...prompts.matchAll(/href="\/buildlog#(day-[\d-]+)"/g)].map(match => match[1]);
    const recent = JSON.parse(readFileSync(path.join(ROOT, "apps/web/src/data/prompt-activity.generated.json"), "utf8"));
    assert.equal(new Set(dates).size, 10 + recent.days.length);
    for (const { date } of recent.days) assert.ok(dates.includes("day-" + date), date);
    for (const id of dates) assert.ok(buildlog.includes('id="' + id + '"'), "Missing buildlog target " + id);
    assert.ok(!prompts.includes('id="prompt-search"'), "Search needs JavaScript");
    assert.ok(get("blog/documentation-drift").includes("platforms.json"));
    assert.ok(get("docs/coding-agent-pricing-and-quotas").includes('id="plans-compared"'));
    assert.ok(get("blog/claude-code-pricing-and-real-session-costs").includes('id="workload-cost-anatomy"'));
  });

  it("maintains cache-tier pricing and MCP context-reduction invariants across arbitrary workloads", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...AGENT_RATE_MODELS.map((m) => m.id)),
        fc.integer({ min: 1, max: 30 }),
        fc.integer({ min: 1, max: 800 }),
        fc.integer({ min: 5_000, max: 400_000 }),
        fc.integer({ min: 200, max: 32_000 }),
        fc.integer({ min: 0, max: 99 }),
        (modelId, days, turns, ctxTokens, outTokens, cacheHitPct) => {
          const est = computeAgentCostEstimate({
            modelId,
            activeDaysPerMonth: days,
            turnsPerDay: turns,
            contextTokensPerTurn: ctxTokens,
            outputTokensPerTurn: outTokens,
            cacheHitPct,
            cacheSeedSharePct: 2,
          });
          assert.ok(est.warmTurnUsd > 0 && Number.isFinite(est.warmTurnUsd));
          assert.ok(est.warmTurnUsd <= est.coldTurnUsd + 1e-9);
          assert.ok(est.coldTurnUsd <= est.seedTurnUsd + 1e-9);
          // Writing a prefix before the first hit can cost more than fresh input.
          // The monthly estimate is the weighted sum of these three cases.
          const reads = cacheHitPct / 100;
          const writes = est.model.cacheWritePerM === null ? 0 : Math.min(0.02, 1 - reads);
          const expected = days * turns * (
            reads * est.warmTurnUsd + writes * est.seedTurnUsd + (1 - reads - writes) * est.coldTurnUsd
          );
          assert.ok(Math.abs(est.monthlyApiCachedUsd - expected) < 1e-6);
          if (reads === 0 && writes > 0) assert.ok(est.monthlyApiCachedUsd > est.monthlyApiUncachedUsd);
          else assert.ok(est.monthlyApiCachedUsd <= est.monthlyApiUncachedUsd + 1e-6);
          assert.ok(Math.abs(est.monthlyFuel - est.monthlyApiCachedUsd * 100) < 1e-4);

          const moreTurns = computeAgentCostEstimate({
            modelId,
            activeDaysPerMonth: days,
            turnsPerDay: turns + 10,
            contextTokensPerTurn: ctxTokens,
            outputTokensPerTurn: outTokens,
            cacheHitPct,
            cacheSeedSharePct: 2,
          });
          assert.ok(moreTurns.monthlyApiCachedUsd > est.monthlyApiCachedUsd);
        },
      ),
      { numRuns: 80 },
    );

    fc.assert(
      fc.property(
        fc.subarray(MCP_SERVER_PROFILES.map((s) => s.id), { minLength: 1 }),
        fc.integer({ min: 10, max: 500 }),
        fc.integer({ min: 1, max: 30 }),
        fc.integer({ min: 5, max: 95 }),
        fc.integer({ min: 0, max: 100 }),
        (enabledServerIds, turnsPerDay, activeDaysPerMonth, toolUseTurnRatioPct, schemaPct) => {
          const input = {
            enabledServerIds, turnsPerDay, activeDaysPerMonth, toolUseTurnRatioPct,
            modelId: "claude-opus-5-5", cacheHitPct: 95,
          };
          const full = computeMcpVsCliEstimate(input);
          const partial = computeMcpVsCliEstimate({ ...input, schemaPct });
          const empty = computeMcpVsCliEstimate({ ...input, schemaPct: 0 });
          assert.equal(empty.mcpFixedSchemaTokensPerTurn, 0);
          assert.ok(empty.mcpMonthlyUsd <= partial.mcpMonthlyUsd);
          assert.ok(partial.mcpMonthlyUsd <= full.mcpMonthlyUsd);
          assert.equal(partial.cliMonthlyTokensM, full.cliMonthlyTokensM);
          assert.equal(partial.differenceUsd, partial.mcpMonthlyUsd - partial.cliMonthlyUsd);
        },
      ),
      { numRuns: 60 },
    );

    assert.equal(estimateMarkdownTokens(""), 0);
    assert.ok(estimateMarkdownTokens(AGENTS_MD_PRESETS[0]!.content) <= 400);
    assert.ok(estimateMarkdownTokens(AGENTS_MD_PRESETS[1]!.content) > 800);
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 600 }),
        fc.string({ minLength: 20, maxLength: 600 }),
        fc.integer({ min: 10, max: 400 }),
        (partA, partB, turnsPerDay) => {
          const base = auditAgentsMarkdown({
            content: partA,
            turnsPerDay,
            activeDaysPerMonth: 22,
            modelId: "claude-opus-5-5",
            cacheHitPct: 95,
          });
          const extended = auditAgentsMarkdown({
            content: `${partA}\n\n${partB}`,
            turnsPerDay,
            activeDaysPerMonth: 22,
            modelId: "claude-opus-5-5",
            cacheHitPct: 95,
          });
          assert.ok(base.estimatedTokens > 0);
          assert.ok(extended.estimatedTokens >= base.estimatedTokens);
          assert.ok(extended.monthlyCachedUsd <= extended.monthlyUncachedUsd + 1e-9);
          assert.equal(base.findings.length, 4);
        },
      ),
      { numRuns: 60 },
    );

    fc.assert(
      fc.property(
        fc.constantFrom(...SUBSCRIPTION_POOL_PORTFOLIOS),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 24 }),
        fc.integer({ min: 1, max: 60 }),
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 0, max: 180 }),
        fc.integer({ min: 0, max: 50 }),
        (plan, parallelPanes, activeHoursPerDay, turnsPerPaneHour, daysPerMonth, turns, extraTurns) => {
          const input = {
            parallelPanes, activeHoursPerDay, turnsPerPaneHour, daysPerMonth,
            availableTurns: plan.clients.map(() => turns), extraTurns: 0,
            monthlyFeeUsd: plan.exampleFeeUsd, centsPerTurn: 1.96,
          };
          const base = computeSubscriptionPoolEstimate(input);
          const extra = computeSubscriptionPoolEstimate({ ...input, extraTurns });
          const more = computeSubscriptionPoolEstimate({ ...input, parallelPanes: parallelPanes + 1 });
          const free = computeSubscriptionPoolEstimate({ ...input, monthlyFeeUsd: 0 });
          assert.equal(extra.suppliedTurns, plan.clients.length * turns + extraTurns);
          assert.equal(extra.shortfall, Math.max(0, base.shortfall - extraTurns));
          assert.ok(extra.coveragePct >= base.coveragePct && extra.coveragePct <= 100);
          assert.equal(extra.coveragePct === 100, extra.shortfall === 0);
          assert.equal(extra.monthlyTurns, daysPerMonth * activeHoursPerDay * parallelPanes * turnsPerPaneHour);
          assert.equal(extra.apiValueUsd, base.apiValueUsd);
          assert.equal(free.valuePerFee, null);
          assert.equal(base.peakTurns, parallelPanes * turnsPerPaneHour * Math.min(5, activeHoursPerDay));
          assert.ok(more.shortfall >= base.shortfall);
          assert.ok(more.apiValueUsd > base.apiValueUsd);
        },
      ),
      { numRuns: 100 },
    );

    fc.assert(
      fc.property(
        fc.subarray(SANDBOX_CAPABILITIES.map((c) => c.id)),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (enabledCapabilityIds, useGitWorktree, unattendedMission, codexWorkspaceWrite) => {
          const policy = buildAgentSandboxPolicy({
            enabledCapabilityIds,
            useGitWorktree,
            unattendedMission,
            codexWorkspaceWrite,
          });
          const parsed = JSON.parse(policy.claudeSettingsJson) as {
            permissions: { allow: string[]; ask: string[]; deny: string[] };
          };
          assert.equal(parsed.permissions.allow.length, policy.allowRuleCount);
          assert.equal(parsed.permissions.deny.length, policy.denyRuleCount);
          assert.ok(parsed.permissions.deny.includes("Read(~/.ssh/**)"));
          assert.ok(parsed.permissions.deny.includes("Read(./.env)"));
          assert.deepEqual(parsed.permissions.allow, []);
          assert.equal(parsed.permissions.ask.length, policy.askRuleCount);
          assert.equal(parsed.permissions.ask.includes("Bash(npm test)"), enabledCapabilityIds.includes("run-tests"));
          assert.ok(policy.codexCommand.includes(unattendedMission ? "--ask-for-approval never" : "--ask-for-approval on-request"));
          assert.ok(!policy.codexCommand.includes("\\ "));
          assert.ok(policy.codexCommand.includes(codexWorkspaceWrite ? "--sandbox workspace-write" : "--sandbox read-only"));
          assert.equal(policy.worktreeSnippet.includes("worktree add"), useGitWorktree);
          if (unattendedMission) assert.equal(policy.riskTier, "elevated");
        },
      ),
      { numRuns: 60 },
    );

    const harnessArb = fc.constantFrom<HarnessId>("claude", "codex", "agy");
    fc.assert(
      fc.property(
        harnessArb,
        harnessArb,
        harnessArb,
        harnessArb,
        harnessArb,
        fc.integer({ min: 1, max: 4 }),
        (planning, implementation, review, browser_ui, defaultProvider, maxPanes) => {
          const input = { assignments: { planning, implementation, review, browser_ui }, defaultProvider, maxPanes };
          const sim = simulateRoutingConfig({ ...input, prompt: "[review] after [Plan]" });
          assert.equal(sim.provider, planning);
          assert.equal(sim.window, "plan");
          const parts = sim.routingToml.split("[[rules]]");
          const key = (p: HarnessId) => p === "agy" ? "antigravity" : p;
          assert.equal(parts.length, 5);
          assert.equal(parts[0], `max_panes_per_window = ${maxPanes}\ndefault_provider = "${key(defaultProvider)}"\n\n`);
          const cases = [
            ["[plan]", "plan", planning], ["[implement]", "code", implementation],
            ["[review]", "review", review], ["[browser]", "browser", browser_ui],
          ] as const;
          cases.forEach(([tag, window, provider], i) => {
            assert.equal(parts[i + 1]!.trim(), [
              `prompt_contains = ["${tag}"]`, `set_window = "${window}"`, `set_provider = "${key(provider)}"`,
            ].join("\n"));
            const match = simulateRoutingConfig({ ...input, prompt: `a${tag.toUpperCase()}b` });
            assert.equal(match.provider, provider);
            assert.equal(match.window, window);
          });
          const miss = simulateRoutingConfig({ ...input, prompt: "review an implementation" });
          assert.equal(miss.provider, defaultProvider);
          assert.equal(miss.tag, null);
          assert.equal(miss.routingToml, sim.routingToml);
        },
      ),
      { numRuns: 60 },
    );

    const platformArb = fc.constantFrom<BootstrapPlatform>(
      "macos-arm64",
      "linux-x64",
      "linux-arm64",
    );
    fc.assert(
      fc.property(
        platformArb,
        fc.subarray<HarnessId>(["claude", "codex", "agy"], { minLength: 1 }),
        fc.integer({ min: 1, max: 4 }),
        fc.boolean(),
        fc.boolean(),
        (platform, harnesses, seatsPerHarness, includeVaporBrowser, includeVaporTrail) => {
          const boot = buildWorkstationBootstrap({
            platform,
            harnesses,
            seatsPerHarness,
            includeVaporBrowser,
            includeVaporTrail,
          });
          const separateLogins = harnesses.filter((provider) => provider !== "agy").length * seatsPerHarness;
          assert.equal(boot.totalConfiguredSeats, separateLogins + Number(harnesses.includes("agy")));
          assert.equal(boot.installScript.includes("one Antigravity login per host"), harnesses.includes("agy"));
          assert.equal(boot.installScript.includes("agy login"), harnesses.includes("agy"));
          assert.equal(boot.updateScript.includes("agy update"), harnesses.includes("agy"));
          for (const [client, variable, login] of [
            ["claude", "CLAUDE_CONFIG_DIR", "claude auth login"],
            ["codex", "CODEX_HOME", "codex login"],
          ] as const) {
            const count = harnesses.includes(client) ? seatsPerHarness : 0;
            assert.equal(boot.installScript.split(login).length - 1, count);
            for (let n = 2; n <= count; n++) {
              const directory = `~/.${client}-seats/seat-${n}`;
              const signIn = boot.installScript.indexOf(`${variable}=${directory} ${login}`);
              const enroll = boot.installScript.indexOf(`--config-dir ${directory}`);
              const create = boot.installScript.indexOf(`mkdir -m 700 ${directory}`);
              assert.ok(create >= 0 && signIn > create && enroll > signIn);
            }
          }
          const mac = platform === "macos-arm64";
          assert.equal(boot.browserIncluded, mac && includeVaporBrowser);
          const lines = boot.installScript.split("\n");
          const install = lines.indexOf("vapor daemon install");
          assert.ok(install > 0);
          assert.equal(lines.lastIndexOf("vapor daemon install"), install);
          assert.match(lines[install - 1]!, mac ? /LaunchAgent/ : /systemd user session/);
          assert.equal(lines.includes("# Fresh host: " + platform), true);
          assert.equal(lines[install + 1], "vapor daemon status");
          assert.ok(lines.indexOf("vapor harness import") > install + 1);
          assert.match(boot.installScript, /vapor harness import\nvapor harness status/);
          assert.equal(boot.installScript.includes("vapor-browser service install"), boot.browserIncluded);
          assert.equal(boot.installScript.includes("vapor trail --version\nvapor trail sync\nvapor trail status"), includeVaporTrail);
          assert.doesNotMatch(boot.installScript, /vapor-trail|VAPOR_VERSION|--background/);
          assert.match(boot.updateScript, /^vapor update$/m);
        },
      ),
      { numRuns: 60 },
    );

    const effortArb = fc.constantFrom<ThinkingEffortId>(
      "standard",
      "medium",
      "high",
      "max",
    );
    fc.assert(
      fc.property(
        fc.constantFrom(...AGENT_RATE_MODELS.map((m) => m.id)),
        fc.integer({ min: 200, max: 4000 }),
        fc.integer({ min: 0, max: 30000 }),
        fc.integer({ min: 4000, max: 20000 }),
        effortArb,
        fc.integer({ min: 15, max: 50 }),
        (modelId, rootAgentsMdTokens, mcpSchemaTokens, turnGrowthTokens, thinkingEffort, sessionTurns) => {
          const forks = simulateContextCompaction({
            modelId,
            rootAgentsMdTokens,
            mcpSchemaTokens,
            turnGrowthTokens,
            baseOutputTokens: 2000,
            thinkingEffort,
            strategy: "subagent-forks",
            sessionTurns,
          });
          const unbounded = simulateContextCompaction({
            modelId,
            rootAgentsMdTokens,
            mcpSchemaTokens,
            turnGrowthTokens,
            baseOutputTokens: 2000,
            thinkingEffort,
            strategy: "unbounded",
            sessionTurns,
          });
          assert.ok(forks.peakContextTokens <= unbounded.peakContextTokens);
          assert.ok(forks.turnsOverCliff <= unbounded.turnsOverCliff);
          assert.equal(unbounded.savingsPct, 0);
        },
      ),
      { numRuns: 60 },
    );

    const sampleScrub = scrubTranscriptToMarkdown(TRANSCRIPT_SAMPLE_JSONL);
    assert.ok(sampleScrub.redactedCredentials >= 1);
    assert.ok(sampleScrub.redactedPaths >= 1);
    assert.ok(!sampleScrub.markdown.includes("/Users/alex"));
    assert.ok(!sampleScrub.markdown.includes("demo_staging_token_9876543210abcdef"));
    assert.equal(sampleScrub.cacheReadTokens, 96400);
    const labeled = scrubTranscriptToMarkdown(JSON.stringify({
      message: {
        role: "assistant",
        model: "Bearer example_token_12345678 /Users/sample",
        content: "![Remote content](https://example.org/image)\n\`\`\`\n## Header",
      },
    }));
    assert.doesNotMatch(labeled.markdown, /example_token|\/Users\/sample/);
    assert.equal(labeled.redactedPaths, 1);
    assert.equal(labeled.redactedCredentials, 1);
    const unsupported = scrubTranscriptToMarkdown(JSON.stringify({ role: "/Users/sample", content: "setup text" }));
    assert.doesNotMatch(unsupported.markdown, /Users|sample|setup text/);
    assert.equal(unsupported.omittedRecords, 1);
    assert.ok(labeled.markdown.includes("    ![Remote content]"));
    assert.ok(labeled.markdown.includes("    ## Header"));

    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), (train, search, user, extended, input) => {
        const policy = buildAiCrawlerPolicy({
          siteOrigin: "https://vapor.town",
          siteName: "VAPOR",
          siteSummary: "Docs index",
          allowTrainingBots: train,
          allowSearchBots: search,
          allowUserFetchBots: user,
          allowGoogleExtended: extended,
          allowModelInput: input,
          privateDisallowPaths: ["/api/"],
          docsPaths: ["/docs/getting-started.md"],
        });
        assert.equal(policy.allowedBotCount + policy.blockedBotCount, AI_CRAWLER_AGENTS.length);
        const audited = auditRobotsTxtForAiSearch(policy.robotsTxt);
        assert.equal(audited.hasSitemap, true);
        assert.deepEqual(audited.patternedSearchBots, []);
        assert.deepEqual(audited.blockedSearchBots, search ? [] : ["Claude-SearchBot", "OAI-SearchBot", "PerplexityBot"]);
        assert.deepEqual(audited.blockedUserFetches, user ? [] : ["Claude-User", "ChatGPT-User"]);
        assert.deepEqual(audited.blockedTrainingBots, train ? [] : ["ClaudeBot", "GPTBot"]);
        assert.equal(audited.googleExtendedDisallowed, !extended);
        assert.equal(policy.contentSignalHeader, `Content-Signal: search=${search ? "yes" : "no"}, ai-input=${input ? "yes" : "no"}, ai-train=${train ? "yes" : "no"}`);
        assert.ok(!policy.llmsTxt.includes("/llms-full.txt"));
      }),
      { numRuns: 30 },
    );
  });

  it("distinguishes requests made for one reader from search indexing", () => {
    for (const [agent, rule, expected] of [
      ["*", "Disallow: /*", ["Claude-SearchBot", "OAI-SearchBot", "PerplexityBot"]],
      ["OAI-SearchBot", "Disallow: /$", ["OAI-SearchBot"]],
      ["PerplexityBot", "Disallow: /\nAllow: /*", ["PerplexityBot"]],
      ["ChatGPT-User", "Disallow: /*", []],
    ] as const) {
      const result = auditRobotsTxtForAiSearch(`User-agent: ${agent}\n${rule}`);
      assert.deepEqual(result.patternedSearchBots, expected);
    }
    const userOnly = auditRobotsTxtForAiSearch("User-agent: ChatGPT-User\nDisallow: /");
    assert.deepEqual(userOnly.blockedSearchBots, []);
    assert.deepEqual(userOnly.blockedUserFetches, ["ChatGPT-User"]);
    const groups = auditRobotsTxtForAiSearch([
      "User-agent: *",
      "Disallow: /",
      "User-agent: OAI-SearchBot",
      "# An inline comment does not end this group",
      "User-agent: Claude-SearchBot",
      "",
      "Allow: /",
      "Disallow: /internal/",
    ].join("\n"));
    assert.deepEqual(groups.blockedSearchBots, ["PerplexityBot"]);
  });

  it("renders valid, injection-safe SVG scorecards across arbitrary query strings", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ maxLength: 40 }),
        fc.string({ maxLength: 40 }),
        fc.string({ maxLength: 40 }),
        fc.string({ maxLength: 40 }),
        fc.string({ maxLength: 40 }),
        async (spend, fee, cache, win, h) => {
          const qs = new URLSearchParams({ spend, fee, cache, window: win, h });
          const res = handleTrailBadgeRequest(
            new Request(`https://vapor.town/api/trail/badge.svg?${qs.toString()}`),
          );
          assert.equal(res.status, 200);
          assert.match(res.headers.get("content-type") ?? "", /image\/svg\+xml/);
          const svg = await res.text();
          assert.ok(svg.startsWith("<svg ") && svg.trimEnd().endsWith("</svg>"));
          assert.ok(!svg.toLowerCase().includes("<script"));
          assert.ok(!svg.includes("NaN") && !svg.includes("Infinity"));

          const agentsQs = new URLSearchParams({ tokens: spend, stack: win, theme: h });
          const agentsRes = handleAgentsBadgeRequest(
            new Request(`https://vapor.town/api/agents-md/badge.svg?${agentsQs.toString()}`),
          );
          assert.equal(agentsRes.status, 200);
          assert.match(agentsRes.headers.get("content-type") ?? "", /image\/svg\+xml/);
          const agentsSvg = await agentsRes.text();
          assert.ok(agentsSvg.startsWith("<svg ") && agentsSvg.trimEnd().endsWith("</svg>"));
          assert.ok(!agentsSvg.toLowerCase().includes("<script"));
          assert.ok(!agentsSvg.includes("NaN") && !agentsSvg.includes("Infinity"));
        },
      ),
      { numRuns: 60 },
    );
  });

  it("includes Ahrefs ownership verification meta tag in index.html and built landing HTML", () => {
    const expectedToken = "0b2f1724647b28877981e5fc6c95941684105959e8d6a489d5a1b71fb3656b2c";
    const sourceIndex = readFileSync(path.join(ROOT, "apps/web/index.html"), "utf8");
    assert.match(
      sourceIndex,
      new RegExp(`<meta\\s+name="ahrefs-site-verification"\\s+content="${expectedToken}"\\s*/>`),
      "apps/web/index.html must include the Ahrefs site verification meta tag",
    );

    if (existsSync(path.join(DIST_CLIENT_DIR, "index.html"))) {
      for (const route of ["/", "/harness", "/download", "/browser", "/pricing"]) {
        const htmlPath =
          route === "/"
            ? path.join(DIST_CLIENT_DIR, "index.html")
            : path.join(DIST_CLIENT_DIR, route.slice(1), "index.html");
        const html = readFileSync(htmlPath, "utf8");
        assert.ok(
          html.includes(`name="ahrefs-site-verification"`) && html.includes(expectedToken),
          `Built HTML for ${route} must preserve ahrefs-site-verification meta tag`,
        );
      }
    }
  });

  it("links commercial licensing to the source license and Enterprise call in both pricing formats", async () => {
    const { INSTALL, REPOS } = await import("../../apps/web/src/data/product.ts");
    const { renderLandingRouteHtml } = await import("../../apps/web/blog/landing-prerender.mjs");
    const { buildMarketingMarkdownDocs } = await import("../../apps/web/src/data/marketing-markdown.ts");
    const origin = "https://vapor.town";
    const html = renderLandingRouteHtml("/pricing", { INSTALL, REPOS });
    const markdown = buildMarketingMarkdownDocs(origin).find((doc) => doc.routePath === "/pricing")?.content;
    const section = html?.match(/<article[^>]*id="licensing"[^>]*>([\s\S]*?)<\/article>/)?.[1];
    const text = markdown?.split("### Commercial licensing\n")[1]?.split("\n### ")[0];
    assert.ok(section && text, "Missing commercial licensing on the pricing page");
    for (const target of [`${REPOS.vapor}/blob/main/LICENSE`, "/account?enterprise=1"]) {
      assert.ok(section.includes(`href="${target}"`));
      assert.ok(text.includes(`](${new URL(target, origin).href})`));
    }
    for (const offer of [section, text]) {
      assert.match(offer, /Vapor Pro/);
      assert.doesNotMatch(offer, /\$|calendar\.app\.google|checkout/i);
    }
  });

  it("pre-renders rich semantic HTML for landing routes without duplicate H1s", async () => {
    const { INSTALL, REPOS } = await import("../../apps/web/src/data/product.ts");
    const { PRERENDERED_LANDING_ROUTES, renderLandingRouteHtml } = await import(
      "../../apps/web/blog/landing-prerender.mjs"
    );

    const { BROWSER_COMMANDS, MAC_DMG_URL, HOME, CLI_QUICK_SETUP } = await import("../../apps/web/src/data/product.ts");
    const { cumulus, SETUP, spec, vlint } = await import("../../apps/web/src/data/guide-setup.ts");
    const { SPEC_TITLE } = await import("../../apps/web/src/data/vapor-spec.ts");
    const { CUMULUS_TITLE, TOOLS_TITLE } = await import("../../apps/web/src/data/developer-tools.ts");
    const expectations: ReadonlyArray<{
      readonly route: string;
      readonly heading: string;
      readonly mustInclude: readonly string[];
    }> = [
      {
        route: "/",
        heading: "Run your swarm.",
        mustInclude: ['href="/download"', 'href="/harness"', 'href="/workflows"', 'href="/pricing"',
          'id="mission-introduction"', 'id="field"', HOME.planned, 'href="/forum"', 'id="menu"', 'id="browser"',
          TOUR.prompt, TOUR.browserDemo, MAC_DMG_URL, "https://vapor.town/install.sh"],
      },
      {
        route: "/app",
        heading: "See all your sessions on Mac",
        mustInclude: ['id="ask-your-agent"', SETUP.mac.prompt, 'id="tour"', 'id="ios"', 'id="routing"', 'id="install"', 'href="/docs/mac-app#check-launch"',
          'href="/docs/remote-and-mobile-coding-agents.md"', TOUR.prompt, TOUR.answer, "iOS test build", "macOS 15", "menu bar", MAC_DMG_URL],
      },
      {
        route: "/vlint",
        heading: vlint.title,
        mustInclude: ['id="start"', 'id="example"', 'id="first-look"', 'id="ask-your-agent"', 'id="setting-up"', 'id="check-a-page-in-your-app"',
          vlint.prompt, vlint.command, vlint.bun, vlint.app,
          'id="receipt"', 'id="findings"', 'id="compare"', 'id="docs"', 'id="faq"', "36px", "page-scroll", "playwright-core", 'href="/vlint/docs/quickstart"'],
      },
      {
        route: "/developers",
        heading: TOOLS_TITLE,
        mustInclude: ['href="/vlint"', 'href="/cumulus"', 'href="/vapor-spec"', REPOS.spec, "cumulus spec show session.title.generated"],
      },
      {
        route: "/vapor-spec",
        heading: SPEC_TITLE,
        mustInclude: ['id="ask-your-agent"', spec.prompt, 'href="/vapor-spec.md"', 'href="/blog/spec-driven-development-tools"', REPOS.spec,
          "cumulus spec show session.title.generated", "session.title.generated+2", "cumulus spec check --summary",
          "citation.md:1", "digest.rs:247", "cargo test --locked -p vapor-providers"],
      },
      {
        route: "/cumulus",
        heading: CUMULUS_TITLE,
        mustInclude: ['id="ask-your-agent"', cumulus.prompt, cumulus.command, "./cumulus demo", "claim[cli.platforms]", REPOS.cumulus, "README.md:2", "install.md:4", "passages=unscanned", "--registry-only",
          'href="#lost-coverage"', 'id="lost-coverage"', "4 words without a claim", "First line of output",
          'href="#unmarked-heading"', 'id="unmarked-heading"', "Change a heading", "unexpected cli.platforms",
          'href="#reviewed-passages"', 'id="reviewed-passages"', "mv review.next.json cumulus.reviews.json"],
      },
      {
        route: "/harness",
        heading: "Keep working in your terminal",
        mustInclude: ['id="ask-your-agent"', SETUP.vapor.prompt, CLI_QUICK_SETUP, "vapor claude", "vapor codex", "vapor agy", "vapor land --no-merge",
          'id="install"', 'id="forges"', TOUR.rotation, TOUR.retry, "GITLAB_TOKEN or GL_TOKEN", "SRHT_TOKEN or SOURCEHUT_TOKEN",
          "AZURE_DEVOPS_EXT_PAT or AZDO_PAT", 'href="/docs/in-place-rotation"'],
      },
      {
        route: "/download",
        heading: "Download Vapor",
        mustInclude: [MAC_DMG_URL, CLI_QUICK_SETUP, "Vapor Trail", "Vapor Browser", HOME.planned],
      },
      {
        route: "/browser",
        heading: "Give your agents their own browser",
        mustInclude: ['id="ask-your-agent"', SETUP.browser.prompt, INSTALL.browser, "--no-agent-rules", "vapor-browser health", BROWSER_COMMANDS, TOUR.browserDemo,
          MAC_DMG_URL, "Return to agent", "Cancel", 'href="/docs/vapor-browser"'],
      },
      {
        route: "/pricing",
        heading: "Plans and pricing",
        mustInclude: ["Free on one computer", "$0", "Vapor Pro", "Cloud Relay", 'href="/download"', "Vapor Enterprise", "$5,000/month", 'href="/account?enterprise=1"', "Ben Guo"],
      },
    ];

    const { loadBlogBundle } = await import("../../apps/web/blog/build.mjs");
    const bundle = await loadBlogBundle();
    assert.equal(PRERENDERED_LANDING_ROUTES.size, expectations.length);

    assert.equal(renderLandingRouteHtml("/auth", { INSTALL, REPOS }), null);

    for (const spec of expectations) {
      assert.ok(PRERENDERED_LANDING_ROUTES.has(spec.route), `Missing ${spec.route} in PRERENDERED_LANDING_ROUTES`);
      const fragment = renderLandingRouteHtml(spec.route, bundle);
      assert.ok(fragment && fragment.length > 400, `Expected non-empty prerendered HTML for ${spec.route}`);
      const h1s = fragment.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g) ?? [];
      assert.equal(h1s.length, 1, `Expected exactly 1 <h1> in prerendered ${spec.route}, got ${h1s.length}`);
      assert.ok(h1s[0]!.includes(spec.heading), `Expected heading "${spec.heading}" on ${spec.route}`);
      assert.ok(!fragment.includes("\u2014"), `Em dash in prerendered HTML for ${spec.route}`);
      // Read the command across syntax and wrapping spans, including without JavaScript.
      const root = parseFragment(fragment);
      const content = text(root);
      if (spec.route === "/" || spec.route === "/harness") {
        const preview = elements(root, "img").find(img =>
          img.attrs.some(attr => attr.name === "src" && attr.value.startsWith("/product/tour/")));
        assert.ok(preview, spec.route);
        assert.ok(preview.attrs.some(attr => attr.name === "alt" && attr.value.trim()), spec.route);
        const src = preview.attrs.find(attr => attr.name === "src")!.value;
        const bytes = readFileSync(path.join(PUBLIC_DIR, src));
        assert.equal(bytes.toString("ascii", 0, 4), "RIFF", src);
        assert.equal(bytes.toString("ascii", 8, 12), "WEBP", src);
        assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, src);
      }
      for (const needle of spec.mustInclude) {
        const source = /^(href="|id="|https:\/\/)/.test(needle) ? fragment : content;
        assert.ok(source.includes(needle), `Prerendered ${spec.route} missing "${needle}"`);
      }

      if (existsSync(path.join(DIST_CLIENT_DIR, "index.html"))) {
        const htmlPath =
          spec.route === "/"
            ? path.join(DIST_CLIENT_DIR, "index.html")
            : path.join(DIST_CLIENT_DIR, spec.route.slice(1), "index.html");
        const builtHtml = readFileSync(htmlPath, "utf8");
        if (["/developers", "/cumulus", "/vapor-spec", "/vlint", "/pricing"].includes(spec.route)) {
          const name = spec.route === "/pricing" ? "pricing.css" : "developer-tools.css";
          const css = readFileSync(path.join(DIST_CLIENT_DIR, "styles", name));
          const version = createHash("sha256").update(css).digest("hex").slice(0, 12);
          const style = 'href="/styles/' + name + '?v=' + version + '"';
          assert.equal(builtHtml.split(style).length, 2, "Load the page stylesheet once");
          assert.ok(builtHtml.split("</head>")[0]!.includes(style), "Keep the grid when React replaces the reading view");
        }
        assert.ok(!builtHtml.includes('<div id="root"></div>'), `Built ${spec.route} must not ship an empty root`);
        assert.ok(builtHtml.match(/<div id="root"><main\b[^>]*>/)?.[0].includes(`data-prerendered-route="${spec.route}"`), `Built ${spec.route} missing prerendered main`);
        const builtH1s = builtHtml.match(/<h1\b[^>]*>/g) ?? [];
        assert.equal(builtH1s.length, 1, `Built ${spec.route} must have exactly 1 <h1>`);
        assert.ok(builtHtml.includes(spec.heading), `Built ${spec.route} missing heading`);
      }
    }
  });
});
