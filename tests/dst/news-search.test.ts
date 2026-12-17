// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { buildPrivateSeoBrief, lookupAhrefsKeywords, querySearchConsoleSnapshot } from "../../scripts/news-seo.mjs";
import { newsAnalytics, refreshNewsSearch } from "../../scripts/news-search.mjs";
import { readState, writeState } from "../../scripts/news-state.mjs";
import { parseSeeds } from "../support/dst-seeds.ts";

function workspace(t: TestContext) {
  const state = mkdtempSync(join(tmpdir(), "news-search-"));
  t.after(() => rmSync(state, { recursive: true, force: true }));
  return state;
}

const now = new Date("2026-05-05T06:59:59Z");
const page = "https://vapor.town/news/demo";
const limits = (units: number) => JSON.stringify({ limits_and_usage: {
  units_limit_workspace: units, units_usage_workspace: 0, units_limit_api_key: null, units_usage_api_key: 0,
} });

type Request = {
  type: string;
  dimensions: string[];
  aggregationType: string;
  startDate: string;
  endDate: string;
  dataState: string;
  dimensionFilterGroups: { filters: { expression: string; dimension: string; operator: string }[] }[];
};

const byPage = { responseAggregationType: "byPage" };
const row = (keys: string[], impressions: number, position = 10, clicks = 0) =>
  ({ keys, clicks, impressions, position, ctr: clicks / impressions });

function analytics({ dimensions, dataState }: Request) {
  const metrics = [
    row(["2026-05-01", page, "demo"], 4),
    row(["2026-05-02", page, "demo"], 6, 5, 1),
    row(["2026-05-03", page + "-new", "demo"], 100, 8, 5),
  ];
  // Google discloses only some search phrases. The first row here covers
  // one impression, even though that page saw four impressions that day.
  if (dimensions.includes("query")) metrics[0] = row(metrics[0]!.keys, 1);
  const selected = dataState === "all" ? metrics : metrics.slice(0, 2);
  const rows = selected.map(r => ({ ...r, keys: r.keys.slice(0, dimensions.length) }));
  const metadata = dataState === "all" ? { first_incomplete_date: "2026-05-03" } : undefined;
  return { ...byPage, metadata, rows: rows.reverse() };
}

it("separates partial Web results and attributes each disclosed query to its landing page", async t => {
  const state = workspace(t);
  const requests: Request[] = [];
  const reader = async () => ({ domain: "vapor.town", analytics: async (request: Request) => {
    requests.push(request);
    return analytics(request);
  } });
  const receipt = await refreshNewsSearch({ reader, state, now, topics: [] });
  assert.equal(receipt.status, "ok");
  assert.doesNotMatch(JSON.stringify(receipt), /demo|impressions/);
  assert.equal(requests.length, 4);
  for (const request of requests) {
    assert.equal(request.type, "web");
    assert.equal(request.aggregationType, "byPage");
    assert.equal(request.startDate, "2026-04-07");
    assert.equal(request.endDate, "2026-05-04");
    const filter = request.dimensionFilterGroups[0]!.filters[0]!;
    assert.equal(filter.dimension, "page");
    assert.equal(filter.operator, "includingRegex");
    const pattern = new RegExp(filter.expression);
    assert.match(page, pattern);
    assert.match("https://vapor.town/news", pattern);
    assert.match("https://www.vapor.town/news?section=tools", pattern);
    for (const invalid of ["https://vapor.town/newsroom", "https://example.org/news", "https://vapor.town/blog"]) {
      assert.doesNotMatch(invalid, pattern);
    }
  }
  const file = join(state, "briefs", receipt.file);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const report = querySearchConsoleSnapshot(() => JSON.stringify(receipt), state);
  assert.deepEqual(report.final.metrics, { clicks: 1, impressions: 10, position: 7, ctr: 0.1 });
  assert.equal(report.provisional.metrics.impressions, 100);
  assert.equal(report.firstIncompleteDate, "2026-05-03");
  assert.equal(report.final.pages[0].page, page);
  assert.equal(report.final.pages[0].daily[0].date, "2026-05-01");
  assert.equal(report.final.pages[0].impressions, 10);
  assert.equal(report.final.pageQueries[0].query, "demo");
  assert.equal(report.final.pageQueries[0].page, page);
  assert.equal(report.final.pageQueries[0].impressions, 7);
  assert.equal(report.final.disclosedQueryImpressions, 7);
  assert.equal(report.provisional.pageQueries[0].page, page + "-new");
  const candidate = { title: "Demo token costs", primaryEntity: "Demo", clusterId: "demo", pillar: "tools" };
  const { brief } = buildPrivateSeoBrief(candidate, report, {
    state, run: () => limits(0), browser: (seedKeyword: string) => ({ seedKeyword, source: "ahrefs-unavailable" }),
  });
  assert.equal(brief.gscSummary.final.relatedPages[0].page, page);
  assert.equal(brief.gscSummary.final.relatedPageQueries[0].impressions, 7);
  assert.equal(brief.gscSummary.provisional.relatedPageQueries[0].page, page + "-new");
  assert.equal(brief.gscSummary.file, receipt.file);
  assert.ok(brief.recommendedInternalLinks.some((link: { href: string }) => link.href === "/tools/agent-cost-calculator"));
  writeState(file, { recordedAt: "stale" });
  assert.equal(querySearchConsoleSnapshot(() => JSON.stringify(receipt), state).status, "unavailable");
});

it("keeps partial results without assigning an unconfirmed day to final totals", async () => {
  for (const seed of parseSeeds(8)) {
    const failed = Math.abs(seed % 4);
    let requests = 0;
    const report = await newsAnalytics(async (request: Request) => {
      if (requests++ === failed) throw new Error("private provider error");
      return analytics(request);
    }, now);
    assert.equal(requests, 4);
    assert.equal(report.errors.length, 1);
    assert.doesNotMatch(JSON.stringify(report), /private provider/);
    assert.equal(report.final.metrics?.impressions ?? null, failed === 0 ? null : 10);
    if (!failed) {
      assert.equal(report.final.pages.length, 0);
      assert.equal(report.provisional.metrics.impressions, 110);
    }
    if (failed === 3) assert.equal(report.final.disclosedQueryImpressions, null);
  }
  const none = await newsAnalytics(async () => byPage, now);
  assert.deepEqual(none.errors, []);
  assert.equal(none.final.metrics, null);
  assert.equal(none.provisional.metrics, null);
  const invalid = await newsAnalytics(async (request: Request) =>
    request.dimensions.includes("page") ? { ...byPage, rows: [row(["2026-05-01", "https://vapor.town/about"], 5)] }
      : analytics(request), now);
  assert.equal(invalid.errors.length, 2);
  assert.equal(invalid.final.metrics.impressions, 10);
  assert.equal(invalid.final.pages.length, 0);
  const changing = await newsAnalytics(async (request: Request) => ({
    ...analytics(request), metadata: { firstIncompleteDate: "2026-05-02" },
  }), now);
  assert.ok(changing.errors.includes("finality_changed"));
  assert.equal(changing.final.metrics.impressions, 4);
  assert.equal(changing.provisional.metrics.impressions, 106);
  const incomplete = await newsAnalytics(async (request: Request) =>
    request.dimensions.length === 2 ? byPage : analytics(request), now);
  assert.ok(incomplete.errors.includes("page_totals_differ"));
  assert.equal(incomplete.final.metrics.impressions, 10);
});

it("records missing access without leaking a service error or reusing old rows", async t => {
  const state = workspace(t);
  const reader = async () => { throw new Error("fake private account"); };
  const receipt = await refreshNewsSearch({ reader, state, now, topics: [] });
  assert.equal(receipt.status, "unavailable");
  const report = readFileSync(join(state, "briefs", receipt.file), "utf8");
  assert.doesNotMatch(report, /fake private|impressions/);
});

it("retries failed inspections, skips completed checks, and inspects again at seven days", async t => {
  const state = workspace(t);
  const topics = ["one", "two"].map(slug => ({ slug, publishedAt: "2026-05-01", publishedTime: "2026-05-01T00:00:00Z" }));
  const calls: string[] = [];
  const reader = async () => ({ domain: "vapor.town", analytics: async () => byPage,
    inspect: async (url: string) => {
      calls.push(url);
      if (calls.length === 1) throw new Error("example outage");
      return { inspectionResult: { indexStatusResult: { verdict: "PASS", googleCanonical: url, userCanonical: url } } };
    } });
  const refresh = (instant: string) => refreshNewsSearch({ state, reader, topics, now: new Date(instant) });
  await refresh("2026-05-02T23:59:59Z");
  assert.equal(calls.length, 0);
  assert.equal((await refresh("2026-05-03T00:00:00Z")).status, "partial");
  assert.equal(calls.length, 2);
  await refresh("2026-05-04T00:00:00Z");
  assert.equal(calls.length, 3);
  assert.equal(calls[2], calls[0]);
  await refresh("2026-05-07T23:59:59Z");
  assert.equal(calls.length, 3);
  await refresh("2026-05-08T00:00:00Z");
  assert.equal(calls.length, 5);
  const history = readState(join(state, "search-inspections.json"));
  assert.deepEqual(history.map((r: { milestone: string }) => r.milestone), ["48h", "48h", "7d", "7d"]);
  assert.equal(history[3].googleCanonical, "https://vapor.town/news/two");
});

it("batches exact terms, preserves measured zeros, and retries absent estimates without reusing bad cache entries", t => {
  const state = workspace(t);
  const candidate = { title: "Example tool upgrade", clusterId: "test", primaryEntity: "Example", pillar: "tools",
    entities: ["private label"], items: [{ channel: "x-feed", title: "private label" }] };
  const seeds = ["example tool", "example tool 2", "example tool pricing"];
  writeState(join(state, "keyword-map.json"), { test: seeds });
  const file = join(state, "ahrefs-cache.json");
  writeState(file, { entries: { "us:example tool": { cachedAt: new Date().toISOString(), payload: {
    seedKeyword: seeds[0], country: "us", overview: { keyword: "unrelated", volume: 400 },
  } } } });
  const requests: string[][] = [];
  const run = (_bin: string, args: string[]) => {
    if (args[0] === "account") return limits(500);
    requests.push(args);
    return JSON.stringify({ keywords: args[1] !== "overview" ? [] : [
      { keyword: "unrelated", volume: 900 }, { keyword: "example tool", volume: 0 },
      { keyword: "example tool pricing", volume: 15 },
    ] });
  };
  const browser = () => assert.fail("The API responded");
  const get = () => buildPrivateSeoBrief(candidate, null, { state, run, browser }).brief;
  const first = get();
  assert.equal(requests.length, 3);
  assert.equal(requests[0]!.at(-1), seeds.join(","));
  assert.equal(first.ahrefs.overview.volume, 0);
  assert.equal(first.ahrefs.volumeStatus, "measured");
  assert.equal(first.ahrefs.alternatives[0].overview, null);
  assert.equal(first.ahrefs.alternatives[0].volumeStatus, "no_estimate");
  assert.equal(first.ahrefs.alternatives[1].overview.volume, 15);
  const second = get();
  assert.equal(second.ahrefs.fromCache, true);
  assert.equal(requests.length, 4);
  assert.equal(requests[3]!.at(-1), "example tool 2");
  assert.equal(statSync(file).mode & 0o777, 0o600);
  writeState(join(state, "keyword-map.json"), { test: ["@private"] });
  assert.equal(get().keywordSource, "invalid_keyword_map");
  assert.doesNotMatch(JSON.stringify(requests), /private/);
  writeState(file, { unexpected: "preserve" });
  const repeat = get();
  assert.equal(repeat.ahrefs.cacheUnavailable, true);
  assert.deepEqual(readState(file), { unexpected: "preserve" });
});

it("stops browser lookups after sign-out, never caches them, and limits requests to the available units", t => {
  const state = workspace(t);
  let attempts = 0;
  const browser = (seedKeyword: string, country: string) => {
    attempts++;
    return { seedKeyword, country, source: "ahrefs-vapor-browser-signed-out", overview: null };
  };
  const result = lookupAhrefsKeywords(["one", "two"], "us", { state, run: () => limits(50), browser });
  assert.equal(result[0].volumeStatus, "unavailable");
  assert.equal(result[1].source, "ahrefs-skipped");
  assert.equal(attempts, 1);
  assert.equal(existsSync(join(state, "ahrefs-cache.json")), false);
  const run = (_bin: string, args: string[]) => {
    if (args[0] === "account") return limits(50);
    assert.equal(args[1], "overview");
    return JSON.stringify({ keywords: [{ keyword: "one", volume: 10 }] });
  };
  const [single] = lookupAhrefsKeywords(["one"], "us", { state, run, browser });
  assert.equal(single.suggestions, "partial");
  assert.equal(single.overview.volume, 10);
  assert.equal(attempts, 1);
});
