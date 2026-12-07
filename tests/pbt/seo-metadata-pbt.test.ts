import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { BLOG_NAV_ITEMS } from "../../apps/web/src/data/blog/manifest.ts";
import { DOC_NAV_ITEMS } from "../../apps/web/src/data/doc-nav.ts";
import { ROUTE_PAGE_META } from "../../apps/web/src/data/route-meta.ts";
import worker from "../../apps/web/src/worker.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUBLIC_DIR = path.join(ROOT, "apps/web/public");
const DIST_CLIENT_DIR = path.join(ROOT, "apps/web/dist/client");

describe("SEO, AEO, and GEO metadata & content-negotiation invariants", () => {
  it("enforces unique titles, 110-160 char descriptions, <=125 char OG alt text, and valid OG PNG assets", () => {
    const seenTitles = new Set<string>();
    const seenDescriptions = new Set<string>();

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
      const ogFile = path.join(PUBLIC_DIR, entry.ogImage.replace(/^\/+/, ""));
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
  });

  it("verifies built static HTML routes carry single canonicals, OG/Twitter images, and valid JSON-LD", () => {
    if (!existsSync(path.join(DIST_CLIENT_DIR, "index.html"))) return;

    const indexableRoutes = [
      "/",
      "/harness",
      "/app",
      "/browser",
      "/compare",
      "/studio",
      "/forum",
      "/pricing",
      "/download",
      "/buildlog",
      "/blog",
      "/docs/getting-started",
      "/docs/faq",
      ...BLOG_NAV_ITEMS.map((p) => `/blog/${p.slug}`),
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
      const ldMatch = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
      assert.ok(ldMatch, `Missing JSON-LD script on ${route}`);
      const parsed = JSON.parse(ldMatch[1]!);
      assert.equal(parsed["@context"], "https://schema.org");
      if (route === "/docs/faq") {
        assert.ok(
          JSON.stringify(parsed).includes('"FAQPage"'),
          "Expected FAQPage schema on /docs/faq",
        );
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
    ]) {
      const htmlPath = path.join(DIST_CLIENT_DIR, privateRoute.slice(1), "index.html");
      assert.ok(existsSync(htmlPath), `Missing static HTML for ${privateRoute}`);
      const html = readFileSync(htmlPath, "utf8");
      assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);
    }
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
        fc.constantFrom("/", "/compare", "/harness", "/docs/getting-started", "/blog/formal-verification-and-testing"),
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
  });
});
