// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { NewsCandidateItem, NewsConfigFile, NewsPillarId } from "@vaportown/contracts";
import {
  ALL_NEWS_PILLARS,
  auditNewsProse,
  canonicalizeNewsUrl,
  clusterNewsCandidates,
  jaccardSimilarity,
  selectDiverseNewsShortlist,
  tokenizeNewsText,
} from "@vaportown/domain";

const PBT_CONFIG: NewsConfigFile = {
  schemaVersion: 1,
  diversity: {
    mmrLambda: 0.68,
    serendipityQuota: 0.25,
    rollingWindowDays: 14,
    authorCooldownDays: 4,
    maxSameEntityPerBatch: 1,
    maxPillarShareInWindow: 0.35,
    minXEngagementLikes: 25,
    minXEngagementBookmarks: 8,
    minHnScore: 35,
  },
  pillars: ALL_NEWS_PILLARS.map((id) => ({
    id,
    label: `Pillar ${id}`,
    shortLabel: id,
    summary: `Summary for ${id}.`,
    keywords: [id.replace(/-/g, " ")],
  })),
};

describe("Vapor News fast-check property invariants", () => {
  it("canonicalizeNewsUrl is idempotent and strips tracking parameters", () => {
    fc.assert(
      fc.property(
        fc.webUrl({ validSchemes: ["http", "https"] }),
        fc.stringMatching(/^[a-z0-9]{1,12}$/),
        (baseUrl, utmVal) => {
          const withUtm = `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}utm_source=${utmVal}&fbclid=${utmVal}#frag`;
          const first = canonicalizeNewsUrl(withUtm);
          if (first !== null) {
            const second = canonicalizeNewsUrl(first);
            assert.equal(second, first, "canonicalizeNewsUrl must be idempotent");
            assert.ok(!first.includes("utm_source="), "utm_source must be stripped");
            assert.ok(!first.includes("fbclid="), "fbclid must be stripped");
            assert.ok(!first.includes("#frag"), "hash fragment must be stripped");
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("jaccardSimilarity is symmetric, bounded in [0, 1], and 1 for non-empty identical token sets", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 160 }), fc.string({ maxLength: 160 }), (a, b) => {
        const setA = tokenizeNewsText(a);
        const setB = tokenizeNewsText(b);
        const ab = jaccardSimilarity(setA, setB);
        const ba = jaccardSimilarity(setB, setA);
        assert.equal(ab, ba);
        assert.ok(ab >= 0 && ab <= 1);
        if (setA.size > 0) {
          assert.equal(jaccardSimilarity(setA, setA), 1);
        }
      }),
      { numRuns: 120 },
    );
  });

  it("selectDiverseNewsShortlist never exceeds limit, never emits duplicate clusterIds, and enforces maxSameEntityPerBatch", () => {
    const nowMs = Date.parse("2026-12-14T12:00:00Z");
    const candidateArb: fc.Arbitrary<NewsCandidateItem> = fc.record({
      id: fc.uuid(),
      channel: fc.constantFrom("tbpn", "hacker-news", "x-feed"),
      title: fc.stringMatching(/^[A-Za-z0-9 ]{12,60}$/),
      summaryText: fc.stringMatching(/^[A-Za-z0-9 ]{20,90}$/),
      url: fc
        .stringMatching(/^[a-z0-9]{3,14}$/)
        .map((slug) => `https://github.com/example/${slug}`),
      publishedAt: fc.constant("2026-12-14T10:00:00Z"),
      pillarHint: fc.constantFrom<NewsPillarId>(...ALL_NEWS_PILLARS),
      entities: fc.array(fc.constantFrom("Codex", "Claude", "Gemini", "MLX", "WebGL", "Lean4"), {
        minLength: 1,
        maxLength: 2,
      }),
      metrics: fc.record({
        hnScore: fc.integer({ min: 40, max: 900 }),
        hnComments: fc.integer({ min: 5, max: 400 }),
        xLikes: fc.integer({ min: 30, max: 2000 }),
        xReposts: fc.integer({ min: 5, max: 400 }),
        xBookmarks: fc.integer({ min: 10, max: 600 }),
        xViews: fc.integer({ min: 1000, max: 200000 }),
        tbpnDurationSec: fc.integer({ min: 120, max: 1200 }),
      }),
    });

    fc.assert(
      fc.property(
        fc.array(candidateArb, { minLength: 1, maxLength: 25 }),
        fc.integer({ min: 1, max: 6 }),
        (items, limit) => {
          const clusters = clusterNewsCandidates(items, PBT_CONFIG.pillars, nowMs, PBT_CONFIG.diversity);
          const shortlist = selectDiverseNewsShortlist(clusters, [], PBT_CONFIG.diversity, nowMs, limit);
          assert.ok(shortlist.length <= limit);
          const ids = new Set(shortlist.map((s) => s.clusterId));
          assert.equal(ids.size, shortlist.length, "Duplicate clusterId in shortlist");

          const entityCounts = new Map<string, number>();
          for (const s of shortlist) {
            const key = s.primaryEntity.toLowerCase();
            if (key === "general") continue;
            const next = (entityCounts.get(key) ?? 0) + 1;
            entityCounts.set(key, next);
            assert.ok(
              next <= PBT_CONFIG.diversity.maxSameEntityPerBatch,
              `Entity "${key}" exceeded maxSameEntityPerBatch`,
            );
          }

          if (shortlist.length > 0) {
            const archivedUrl = shortlist[0]!.primaryUrl;
            const secondPass = selectDiverseNewsShortlist(
              clusters,
              [
                {
                  slug: "already-published-topic",
                  title: "Completely rewritten public brief headline",
                  pillar: "serendipity",
                  primaryEntity: "ArchivedEntity",
                  entities: ["ArchivedEntity"],
                  sourceUrls: [`${archivedUrl}?utm_source=archive#top`],
                  publishedAt: "2026-12-01",
                },
              ],
              PBT_CONFIG.diversity,
              nowMs,
              limit,
            );
            assert.ok(
              !secondPass.some((s) => canonicalizeNewsUrl(s.primaryUrl) === canonicalizeNewsUrl(archivedUrl)),
              "Already-published sourceUrls must never re-enter selectDiverseNewsShortlist",
            );
          }
        },
      ),
      { numRuns: 80 },
    );
  });

  it("auditNewsProse catches every injected em dash, exclamation mark, or private /Users/ path", () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[A-Za-z0-9,.:;() ]{10,80}$/),
        fc.constantFrom("\u2014", " - ", "!", "/Users/testuser/repo"),
        (cleanBase, badToken) => {
          const mutated = `${cleanBase} ${badToken} end.`;
          const issues = auditNewsProse("field", mutated);
          assert.ok(issues.length >= 1, `Expected auditNewsProse to flag ${JSON.stringify(badToken)}`);
        },
      ),
      { numRuns: 80 },
    );
  });
});
