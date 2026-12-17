// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import * as seo from "../../scripts/news-seo.mjs";
import { inspectionDue } from "../../scripts/news-search.mjs";

it("attaches metrics only to the requested term, regardless of row order", () => {
  const row = (keywords: object[]) =>
    seo.normalizeAhrefsOpReceipt({ state: "ok", output: { keywords } }, "demo cli", "us");
  const unrelated = { keyword: "demo client", volume: 1000 };
  assert.equal(row([unrelated]), null);
  assert.equal(row([{ keyword: "demo cli" }, { keyword: "other" }]), null);
  assert.equal(row([{ keyword: "demo cli", volume: null }, unrelated]), null);
  assert.equal(row([{ keyword: "demo cli", volume: -1 }, unrelated]), null);
  assert.equal(row([{ keyword: "demo cli", volume: "100" }]), null);
  assert.equal(row([{ keyword: "demo cli", parentTopic: "demo" }]), null);
  assert.equal(row([{ keyword: "demo cli", country: "gb", volume: 100 }]), null);
  assert.equal(seo.normalizeAhrefsOpReceipt({ state: "ok", output: {
    country: "gb", keywords: [{ keyword: "demo cli", volume: 70 }],
  } }, "demo cli", "us"), null);
  assert.equal(row([{ keyword: "demo cli", volume: null, difficulty: 0 }])?.overview?.volume, null);
  fc.assert(fc.property(fc.array(fc.nat(), { maxLength: 20 }), fc.nat(), (values, index) => {
    const rows = values.map(volume => ({ keyword: "demo cli 2", volume }));
    rows.splice(index % (values.length + 1), 0, { keyword: "  Demo   CLI  ", volume: 0 });
    const result = row(rows);
    assert.equal(result?.overview?.volume, 0);
    assert.ok(result?.matchingTerms.every((term: { keyword: string }) => term.keyword === "demo cli 2"));
  }));
});

it("separates the product, release identifier, and reader's decision", () => {
  const terms = (title: string, primaryEntity: string) => seo.deriveKeywordSeeds(title, primaryEntity, "tools");
  assert.ok(terms("Windows 11 dropping support for legacy BIOS", "Windows").includes("windows 11 legacy bios"));
  const api = terms("Gemini Live: Gemini Live Duplex 1 API pricing", "Gemini");
  assert.deepEqual(new Set(api), new Set(["gemini live", "gemini live duplex 1", "gemini live api pricing"]));
  assert.ok(terms("DeepSeek V4.1 Flash 1214 keeps the same API name", "DeepSeek")
    .includes("deepseek v4.1 flash 1214"));
  const names = seo.deriveKeywordSeeds("Demo reports 8.1% usage", "Demo", "tools", [
    "Demo-V4.1-Flash-1214 model card", "Other App 5",
  ]);
  assert.ok(names.includes("demo v4.1 flash 1214"));
  assert.ok(names.every((term: string) => !term.includes("8.1") && !term.includes("other")));
  assert.ok(terms("Redis confirms breach of developer systems", "Redis").includes("redis breach"));
  fc.assert(fc.property(fc.string(), (suffix) => {
    const seeds = terms("@privatePerson: ExampleTool 2.0 https://example.com/hidden " + suffix, "AnotherSecret");
    assert.ok(seeds.length >= 1 && seeds.length <= 3);
    assert.equal(seeds.length, new Set(seeds).size);
    for (const seed of seeds) {
      assert.doesNotMatch(seed, /privateperson|hidden|anothersecret|,|\s{2}|^-/i);
      assert.match(seed, /^[a-z0-9][a-z0-9 +.\-]{0,99}$/);
    }
  }));
});

it("waits through the last possible hour of a date-only publication", () => {
  const topic = { slug: "sample-page", publishedAt: "2026-01-01" };
  const latest = Date.parse("2026-01-02T04:00:00Z");
  const day = 86_400_000;
  fc.assert(fc.property(fc.integer({ min: -day, max: 29 * day }), age => {
    const due = inspectionDue(topic, new Date(latest + age));
    const expected = age < 2 * day || age > 28 * day ? null : age < 7 * day ? "48h" : "7d";
    assert.equal(due?.milestone ?? null, expected);
  }));
  for (const bad of [{ slug: "../login" }, { publishedAt: "2026-02-30" },
    { publishedTime: "2026-01-01T01:30:00" }, { publishedTime: [] }]) {
    assert.equal(inspectionDue({ ...topic, ...bad }, new Date(latest + 3 * day)), null);
  }
});
