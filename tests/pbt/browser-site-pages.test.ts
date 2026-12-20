// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { check } from "../../scripts/browser-site-actions.mjs";
import { BROWSER_SITES, BROWSER_SITE_COUNTS } from "../../apps/web/src/data/browser-sites.ts";
import { BROWSER_SITE_NAV, browserSitesSitemapPaths } from "../../apps/web/src/data/browser-site-nav.ts";
import { BROWSER_SITE_SLUGS } from "../../apps/web/src/data/browser-site-slugs.ts";
import {
  BROWSER_SITE_ACTIONS,
  BROWSER_SITE_PAGES,
  browserSiteQuestions,
  renderBrowserSiteMarkdown,
} from "../../apps/web/src/data/browser-site-pages.ts";

const ORIGIN = "https://vapor.town";

describe("Direct mode site pages", () => {
  it("vendors a well-formed action list", () => {
    const data = JSON.parse(readFileSync(new URL("../../apps/web/src/data/browser-site-actions.json", import.meta.url), "utf8"));
    assert.deepEqual(check(data), []);
  });

  it("matches the per-site counts shown on /browser", () => {
    for (const site of BROWSER_SITES) {
      const actions = BROWSER_SITE_ACTIONS.filter((action) => action.site === site.id);
      const counted = {
        reads: actions.filter((action) => action.kind === "read").length,
        writes: actions.filter((action) => action.kind === "write").length,
      };
      assert.deepEqual(counted, BROWSER_SITE_COUNTS[site.id], `${site.id} counts differ from the vendored actions`);
    }
    const sites = new Set(BROWSER_SITES.map((site) => site.id));
    for (const action of BROWSER_SITE_ACTIONS) assert.ok(sites.has(action.site), `${action.id} has no site on /browser`);
  });

  it("gives every site one page with search-ready metadata", () => {
    assert.equal(BROWSER_SITE_NAV.length, BROWSER_SITES.length);
    const slugs = new Set<string>();
    const descriptions = new Set<string>();
    for (const item of BROWSER_SITE_NAV) {
      assert.match(item.slug, /^[a-z0-9-]+$/);
      assert.ok(!slugs.has(item.slug), `duplicate slug ${item.slug}`);
      slugs.add(item.slug);
      assert.ok(`${item.title} · Vapor Browser`.length <= 68, `${item.slug} title is too long`);
      assert.ok(item.description.length >= 110 && item.description.length <= 160,
        `${item.slug} description is ${item.description.length} characters`);
      assert.ok(!descriptions.has(item.description), `duplicate description on ${item.slug}`);
      descriptions.add(item.description);
      for (const text of [item.title, item.description]) assert.ok(!text.includes("\u2014"), `em dash on ${item.slug}`);
    }
    assert.deepEqual(browserSitesSitemapPaths(), BROWSER_SITE_NAV.flatMap((item) => [item.path, item.mdPath]));
  });

  it("lists every action and a runnable example on each page", () => {
    for (const page of BROWSER_SITE_PAGES) {
      const md = renderBrowserSiteMarkdown(page, ORIGIN);
      assert.ok(md.startsWith(`# ${page.title}\n\n> ${page.description}\n\n`), `${page.slug} header`);
      assert.ok(md.includes("\n---\n"), `${page.slug} metadata separator`);
      assert.ok(!md.includes("\u2014"), `em dash on ${page.slug}`);
      for (const action of [...page.reads, ...page.writes]) assert.ok(md.includes("`" + action.id + "`"), `${page.slug} omits ${action.id}`);
      assert.ok(md.includes(`op run ${page.copy.read.id} --profile ${page.copy.profile}`), `${page.slug} read example`);
      if (page.writes.length) {
        assert.ok(page.copy.write, `${page.slug} has writes but no write example`);
        assert.ok(md.includes(`op prepare ${page.copy.write!.id}`));
      } else {
        assert.equal(page.copy.write, undefined, `${page.slug} has a write example but no writes`);
        assert.ok(!md.includes("## What your agent can change"));
      }
      for (const example of [page.copy.read, page.copy.write]) {
        if (!example) continue;
        const action = BROWSER_SITE_ACTIONS.find((item) => item.id === example.id)!;
        const names = new Set(action.params.map((param) => param.name));
        for (const key of Object.keys(example.params)) assert.ok(names.has(key), `${example.id} has no parameter ${key}`);
        for (const param of action.params) {
          if (param.required) assert.ok(param.name in example.params, `${example.id} example omits ${param.name}`);
          if (param.allowedValues && param.name in example.params) {
            assert.ok(param.allowedValues.includes(String(example.params[param.name])), `${example.id} ${param.name} value`);
          }
        }
      }
      for (const { question, answer } of browserSiteQuestions(page)) {
        assert.ok(md.includes(`### ${question}\n\n${answer}`), `${page.slug} question ${question}`);
      }
    }
  });
  it("keeps the Worker's slug list equal to the page index", () => {
    assert.deepEqual([...BROWSER_SITE_SLUGS], BROWSER_SITE_NAV.map((item) => item.slug));
  });
  it("runs the Worker first for every site page so it skips the asset trailing-slash redirect", () => {
    const wrangler = readFileSync(new URL("../../apps/web/wrangler.jsonc", import.meta.url), "utf8");
    const list = wrangler.match(/"run_worker_first":\s*\[([\s\S]*?)\]/);
    assert.ok(list, "wrangler.jsonc lists run_worker_first");
    const patterns = [...list[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    const matches = (route: string) => patterns.some((pattern) =>
      pattern.endsWith("/*") ? route.startsWith(pattern.slice(0, -1)) : pattern === route);
    for (const item of BROWSER_SITE_NAV) assert.ok(matches(item.path), `${item.path} skips the Worker`);
  });
});
