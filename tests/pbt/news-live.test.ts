// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { parse } from "parse5";
import { verifyNewsHead } from "../../scripts/content-news.mjs";
import { SITE } from "../../scripts/indexnow.mjs";
import { newsRequests } from "../../scripts/news-live.mjs";

const hub = SITE + "/news";
const sha = "c".repeat(40);
const hash = "d".repeat(64);
const production = {
  kind: "vaportown-deploy-receipt", appOrigin: SITE, status: "ok", sourceSha: sha,
  health: { url: SITE + "/api/health", status: 200, service: "vaportown", commitSha: sha,
    authMode: "live", emailBindingReady: true },
};

it("reads only the deployed News URLs and both Markdown representations exactly once", () => {
  fc.assert(fc.property(fc.uniqueArray(fc.stringMatching(/^[a-z][a-z0-9]{0,24}$/), { maxLength: 12 }), slugs => {
    const urls = [hub, ...slugs.map(slug => hub + "/" + slug)];
    const pages = Object.fromEntries(urls.map(url => [url, hash]));
    const receipt = { ...production, news: { pages, archiveSha256: hash } };
    const asset = "assets/news.generated-X9_a-4.json";
    const requests = newsRequests(receipt, asset);
    const keys = requests.map(({ path, type }: { path: string; type: string }) => type + " " + path);
    assert.equal(requests.length, 5 + 4 * urls.length);
    assert.equal(new Set(keys).size, requests.length);
    assert.equal(requests[0].path, "news.json");
    assert.ok(keys.includes("application/json " + asset));
    for (const url of urls) {
      const path = url.slice(SITE.length + 1);
      assert.ok(keys.includes("text/html " + path));
      assert.ok(keys.includes("text/markdown " + path + ".md"));
      assert.ok(keys.includes("text/markdown " + path));
      assert.ok(keys.includes("image/png og/" + (url === hub ? "vapor-news" : path.replace("/", "-")) + ".png"));
    }
    for (const bad of ["../" + asset, asset + "?x=1", "//example.org/", "assets/main.js"]) {
      assert.throws(() => newsRequests(receipt, bad));
    }
  }));
});

it("checks discovery links and indexing directives in the document head", () => {
  fc.assert(fc.property(fc.stringMatching(/^[a-z][a-z0-9]{0,24}$/), slug => {
    const base = "news/" + slug;
    const canonical = '<link rel="canonical" href="' + SITE + "/" + base + '">';
    const rss = '<link rel="alternate" type="application/rss+xml" href="/news/rss.xml">';
    const md = '<link rel="alternate" type="text/markdown" href="/' + base + '.md">';
    const valid = canonical + rss + md;
    const check = (html: string) => verifyNewsHead(parse("<head>" + html + "</head>"), base);
    check(valid);
    assert.throws(() => check(valid + '</head><body><meta name="robots" content="noindex">'));
    for (const edit of [rss + md, valid + canonical, canonical + md, canonical + rss, valid.replace(".md", ".html"),
      valid + '<meta name="robots" content="NoIndex,follow">', valid + '<meta name="Googlebot" content="none">']) {
      assert.throws(() => check(edit));
    }
  }));
});
