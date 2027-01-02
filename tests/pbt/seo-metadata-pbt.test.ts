// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { verifySkillsShListing } from "../../scripts/verify-listings.mjs";
import { posts } from "../../apps/site/blog/posts.mjs";
import { MUSIC_STUDIO_CATALOG } from "../../apps/web/src/music-studio-catalog.ts";
import { handleAgentsBadgeRequest } from "../../apps/web/src/server/agents-badge.ts";
import { handleTrailBadgeRequest } from "../../apps/web/src/server/trail-badge.ts";
import worker from "../../apps/web/src/worker.ts";

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../apps/web/public");

describe("what search engines and agents read", () => {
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

  it("gives each Music tool its own title, a description that fits a search result, and a picture", () => {
    for (const field of ["title", "description"] as const) {
      assert.equal(new Set(MUSIC_STUDIO_CATALOG.map((studio) => studio[field])).size, MUSIC_STUDIO_CATALOG.length, field);
    }
    for (const studio of MUSIC_STUDIO_CATALOG) {
      assert.ok(studio.title.length <= 68, studio.slug);
      assert.ok(studio.description.length >= 110 && studio.description.length <= 160, studio.slug);
      assert.ok(studio.ogAlt.length <= 125, studio.slug);
      assert.ok(!`${studio.title}${studio.description}`.includes("\u2014"), studio.slug);
      assert.ok(existsSync(path.join(PUBLIC_DIR, studio.ogImage)), studio.ogImage);
    }
  });

  it("honors the most specific HTML weight on GET and HEAD, including zero", async () => {
    const page = "/docs";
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
        else assert.equal(await res.text(), markdown ? page + ".md" : page, accept);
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

  it("names vapor.town as the one address of a page, on both of its domains", async () => {
    const env = {
      ASSETS: {
        async fetch(input: RequestInfo | URL) {
          const { pathname } = new URL(input instanceof Request ? input.url : input);
          return new Response("Text", { headers: { "content-type": pathname.endsWith(".md") ? "text/markdown" : "text/html" } });
        },
      },
    };
    for (const page of ["/docs", "/docs/mac-app", "/privacy", "/browser", "/blog", "/changelog", "/changelog/grid-cargo-clean-builds", ...posts.map(p => "/blog/" + p.slug)]) {
      for (const host of ["vapor.town", "vaportown.co"]) for (const suffix of [".md", ""]) {
        const response = await worker.fetch(new Request(`https://${host}${page}${suffix}`, { headers: { accept: "text/markdown" } }), env);
        assert.equal(response.status, 200, page);
        assert.match(response.headers.get("content-type") ?? "", /^text\/markdown/, page);
        assert.ok(response.headers.get("link")?.includes(`<https://vapor.town${page}>; rel="canonical"`), page);
      }
      const mirror = await worker.fetch(new Request(`https://vaportown.co${page}`, { headers: { accept: "text/html" } }), env);
      assert.ok(mirror.headers.get("link")?.includes(`<https://vapor.town${page}>; rel="canonical"`), page);
    }
  });

  // spec[verify naming.harness.sense]
  it("shows the single client named by a Trail 0.6.27 Grok badge", async () => {
    const url = "https://vapor.town/api/trail/badge.svg?spend=0.00&fee=200&cache=28.6&window=30d&h=grok";
    const env = { ASSETS: { async fetch(): Promise<Response> { throw new Error("unexpected asset"); } } };
    const badge = (method: string) => worker.fetch(new Request(url, { method }), env);
    const get = await badge("GET");
    assert.equal(get.status, 200);
    const svg = await get.text();
    assert.match(svg, />Grok Build<\/text>/);
    assert.match(svg, /aria-label="[^"]*Grok Build[^"]*API value for priced calls/);
    assert.match(svg, />API VALUE · PRICED CALLS<\/text>/);
    assert.doesNotMatch(svg, /Claude Code|Codex|Antigravity/);
    const head = await badge("HEAD");
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("content-type"), get.headers.get("content-type"));
    assert.equal(await head.text(), "");
    assert.equal((await badge("POST")).status, 405);
  });

  it("lists each named Trail client once, in receipt order, and keeps the default for old badges", async () => {
    const names = { claude: "Claude Code", codex: "Codex", agy: "Antigravity", grok: "Grok Build" };
    const ids = ["claude", "codex", "agy", "grok"] as const;
    await fc.assert(fc.asyncProperty(fc.array(fc.constantFrom(...ids), { maxLength: 14 }), async tokens => {
      const labels = [...new Set(tokens)].map(id => names[id]);
      const expected = labels.length ? labels.join(" · ") : "Claude Code · Codex · Antigravity";
      const h = ["<ScRiPt>", "opencode", ...tokens.map(id => ` ${id.toUpperCase()} `), "constructor"].join(",");
      const qs = new URLSearchParams({ h });
      const res = handleTrailBadgeRequest(new Request(`https://vapor.town/api/trail/badge.svg?${qs}`));
      const svg = await res.text();
      assert.ok(svg.includes(`>${expected}</text>`), expected);
      assert.doesNotMatch(svg, /<script\b|opencode|constructor/i);
    }));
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
});
