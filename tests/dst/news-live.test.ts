// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "node:test";
import { fingerprint, SITE } from "../../scripts/indexnow.mjs";
import { readDeployment } from "../../scripts/news-live.mjs";
import { parseSeeds } from "../support/dst-seeds.ts";

const sha = "e".repeat(40);
const health = { status: "ok", service: "vaportown", commitSha: sha, auth: { mode: "live", emailBindingReady: true } };
const asset = "assets/news.generated-r_39-w.json";
const archive = JSON.stringify({ topics: [{ slug: "story" }] });
const script = '<script type="module" src="/assets/main.js"></script>';
const beacon = '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/v1" ' +
  'integrity="sha512-' + "A".repeat(86) + '==" data-cf-beacon=\'{"version":"1"}\' crossorigin="anonymous"></script>';
const pageHtml = (name: string) => "<html><body><h1>" + name + '</h1><a href="/news/story">Story</a>' +
  '<a href="https://example.org/source">Source</a>' + script + "</body></html>";
const edits: Record<string, (html: string) => string> = {
  link: html => html.replace('href="/news/story"', 'href="/news/missing"'),
  citation: html => html.replace("example.org/source", "example.org/missing"),
  module: html => html.replace(script, ""),
  indexing: html => html.replace("</body>", '<meta name="robots" content="noindex"></body>'),
  analytics: html => html.replace("</body>", beacon + "\n</body>"),
  second: html => html.replace("</body>", beacon + beacon + "</body>"),
  handler: html => html.replace("</body>", beacon.replace("<script ", '<script onload="alert(1)" ') + "</body>"),
  origin: html => html.replace("</body>", beacon.replace("insights.com/", "insights.com.example.org/") + "</body>"),
  inline: html => html.replace("</body>", beacon.replace("</script>", "alert(1)</script>") + "</body>"),
};
const file = (name: string) => Buffer.from(
  name === "news.json" || name === asset ? archive : name.endsWith(".html") ? pageHtml(name) : name);
const built = {
  archiveSha256: createHash("sha256").update(archive).digest("hex"),
  pages: Object.fromEntries(["news", "news/story"].map(path =>
    [SITE + "/" + path, fingerprint(file(path + "/index.html").toString())])),
};
const receipt = {
  kind: "vaportown-deploy-receipt", appOrigin: SITE, status: "ok", sourceSha: sha,
  health: { url: SITE + "/api/health", status: 200, service: "vaportown", commitSha: sha,
    authMode: "live", emailBindingReady: true },
  news: built,
};

function run(fault = "", seed = 0) {
  const calls: string[] = [];
  let active = 0, peak = 0, healthChecks = 0;
  const fetchImpl = async (url: string, options: RequestInit) => {
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.equal(new URL(url).origin, SITE);
    assert.ok(options.signal);
    const path = new URL(url).pathname.slice(1);
    const type = new Headers(options.headers).get("accept")!;
    const key = path + " " + type;
    calls.push(key);
    peak = Math.max(peak, ++active);
    try {
      const tick = (seed + 13 * calls.length) % 7;
      for (let i = 0; i < tick; ++i) await Promise.resolve();
      if (path === "api/health") {
        healthChecks++;
        return Response.json(fault === "revision-" + healthChecks ? { ...health, commitSha: "f".repeat(40) } : health);
      }
      const page = path === "news" || path === "news/story";
      const headers = new Headers({ "content-type": type + "; charset=utf-8" });
      if (page) headers.set("vary", "Accept-Encoding, Accept");
      if (type === "text/markdown") headers.set("link", "<" + SITE + "/" + path.replace(/\.md$/, "") + '>; rel="canonical"');
      if (path === "sitemap.xml") headers.set("cache-control", "no-cache");
      const name = page ? path + (type === "text/html" ? "/index.html" : ".md") : path;
      if (path === "news/story") {
        if (fault === "redirect") return Response.redirect("https://example.org/", 302);
        if (fault === "mime") headers.set("content-type", "text/plain");
        if (fault === "canonical") headers.delete("link");
        if (fault === "vary") headers.set("vary", "Accept-Encoding");
        if (fault === "robots") headers.set("x-robots-tag", "googlebot: NoIndex");
        if (fault === "network") throw new Error("offline");
      }
      if (fault === "cache" && path === "sitemap.xml") headers.delete("cache-control");
      if (type === "text/html" && edits[fault] && path === (fault === "link" ? "news" : "news/story")) {
        return new Response(edits[fault]!(pageHtml(name)), { headers });
      }
      return new Response(fault === key ? "previous edition" : file(name), { headers });
    } finally {
      active--;
    }
  };
  const verify = () => readDeployment(receipt, { asset, built, read: file, fetchImpl });
  function check() {
    assert.equal(active, 0);
    assert.ok(peak <= 4);
    assert.equal(new Set(calls.filter(c => !c.startsWith("api/health "))).size, calls.length - healthChecks);
  }
  return { verify, calls, fetchImpl, check };
}

it("rejects a different release before making any requests", async () => {
  const { fetchImpl, calls } = run();
  await assert.rejects(readDeployment(receipt, { asset, built: { ...built, pages: {} }, read: file, fetchImpl }));
  assert.deepEqual(calls, []);
});

it("rejects changes that keep the same text and permits only the edge analytics script", async () => {
  const original = pageHtml("news/story/index.html");
  for (const [fault, edit] of Object.entries(edits)) {
    assert.equal(fingerprint(edit(original)), fingerprint(original), fault);
    const { verify, check } = run(fault);
    if (fault === "analytics") await verify();
    else await assert.rejects(verify(), fault);
    check();
  }
});

it("refuses a mixed deployment, drains active requests and allows an independent recheck", async () => {
  const faults = [
    "revision-1", "revision-2", "network", "mime", "redirect", "canonical", "vary", "robots", "cache",
    "news.json application/json", asset + " application/json", "news/rss.xml application/rss+xml",
    "news/feed.xml application/rss+xml", "news text/html", "news/story text/html",
    "news/story.md text/markdown", "news/story text/markdown", "og/news-story.png image/png", "sitemap.xml application/xml",
  ];
  for (const seed of parseSeeds(8)) {
    for (const fault of faults) {
      const { verify, calls, check } = run(fault, seed);
      await assert.rejects(verify(), fault);
      check();
      if (fault === "news.json application/json") assert.equal(calls.length, 2);
    }
    const { verify, calls, check } = run("", seed);
    const { live, records } = await verify();
    check();
    assert.equal(live.size, 11);
    assert.equal(records.length, 13);
    assert.equal(calls.length, 15);
    assert.equal(calls[0], "api/health application/json");
    assert.equal(calls.at(-1), calls[0]);
    assert.deepEqual(live.get("news/story.md"), file("news/story.md"));
  }
});
