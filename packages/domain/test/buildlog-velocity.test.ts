// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import type { BuildlogDataset } from "@vaportown/contracts";
import { buildBuildlogVelocityModel } from "../src/buildlog-velocity.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CANONICAL_PATH = path.join(ROOT, "apps/web/public/buildlog.json");

describe("buildBuildlogVelocityModel", () => {
  it("conserves commits, PRs, changed lines, prompts, and Trail tokens on the canonical capture", () => {
    const dataset = JSON.parse(readFileSync(CANONICAL_PATH, "utf8")) as BuildlogDataset;
    const model = buildBuildlogVelocityModel(dataset);

    assert.equal(model.dates[0], "2026-12-04");
    assert.ok(model.dates.length >= 11);
    for (let i = 1; i < model.dates.length; i += 1) {
      assert.equal(
        Date.parse(`${model.dates[i]}T00:00:00Z`) - Date.parse(`${model.dates[i - 1]}T00:00:00Z`),
        86_400_000,
      );
    }
    assert.equal(model.totals.commits, dataset.stats.totalCommits);
    assert.equal(model.totals.insertions, dataset.stats.totalInsertions);
    assert.equal(model.totals.deletions, dataset.stats.totalDeletions);
    assert.equal(
      model.totals.changedLines,
      dataset.stats.totalInsertions + dataset.stats.totalDeletions,
    );
    assert.equal(model.totals.filesChanged, dataset.stats.totalFilesChanged);
    assert.equal(
      model.totals.prompts,
      dataset.operator?.events.filter((e) => e.words > 0).length ?? 0,
    );

    // Project matrix rows sum identically to daily and grand totals.
    assert.equal(model.projects.rows.length, dataset.repos.length);
    assert.equal(model.projects.grandTotal.commits, model.totals.commits);
    assert.equal(model.projects.grandTotal.changedLines, model.totals.changedLines);
    for (let i = 0; i < model.dates.length; i += 1) {
      const colSumCommits = model.projects.rows.reduce((s, r) => s + r.days[i]!.commits, 0);
      const colSumLines = model.projects.rows.reduce((s, r) => s + r.days[i]!.changedLines, 0);
      assert.equal(colSumCommits, model.daily[i]!.commits);
      assert.equal(colSumLines, model.daily[i]!.changedLines);
      assert.equal(model.projects.totalsByDate[i]!.commits, model.daily[i]!.commits);
    }

    // Every day has a full 24-hour grid whose cells sum exactly to the day summary.
    for (const day of model.days) {
      assert.equal(day.hours.length, 24);
      assert.deepEqual(
        day.hours.map((h) => h.hour),
        Array.from({ length: 24 }, (_, idx) => idx),
      );
      assert.equal(
        day.hours.reduce((s, h) => s + h.commits, 0),
        day.summary.commits,
      );
      assert.equal(
        day.hours.reduce((s, h) => s + h.changedLines, 0),
        day.summary.changedLines,
      );
      assert.equal(
        day.hours.reduce((s, h) => s + h.prompts, 0),
        day.summary.prompts,
      );
      assert.equal(
        day.hours.reduce((s, h) => s + h.trailTokens, 0),
        day.summary.trailTokens,
      );
      assert.equal(
        day.chapters.reduce((s, ch) => s + ch.commitsOnDay, 0),
        day.summary.commits,
      );
    }
  });

  it("filters commits and chapters by project while preserving contiguous dates and full project matrix", () => {
    const dataset = JSON.parse(readFileSync(CANONICAL_PATH, "utf8")) as BuildlogDataset;
    const allModel = buildBuildlogVelocityModel(dataset);
    const filtered = buildBuildlogVelocityModel(dataset, { repo: "vapor" });

    assert.equal(filtered.repoFilter, "vapor");
    assert.deepEqual(filtered.dates, allModel.dates);
    assert.equal(filtered.projects.rows.length, allModel.projects.rows.length);

    const vaporRow = allModel.projects.rows.find((r) => r.repoId === "vapor");
    assert.ok(vaporRow);
    assert.equal(filtered.totals.commits, vaporRow.totalCommits);
    assert.equal(filtered.totals.changedLines, vaporRow.totalChangedLines);
    for (const day of filtered.days) {
      for (const hour of day.hours) {
        for (const c of hour.commitsList) {
          assert.equal(c.repo, "vapor");
        }
      }
      for (const ch of day.chapters) {
        for (const c of ch.commits) {
          assert.equal(c.repo, "vapor");
        }
      }
    }

    // Quiet days for a filtered repo must report 0 active hours (not unfiltered prompt hours).
    const forumFiltered = buildBuildlogVelocityModel(dataset, { repo: "vapor-forum" });
    const quietDay = forumFiltered.days.find((day) => day.summary.commits === 0);
    assert.ok(quietDay, "Expected at least one quiet day for vapor-forum.");
    assert.equal(quietDay.summary.activeHours, 0);
    assert.equal(quietDay.summary.busiestHour, null);
  });

  it("excludes zero-word Vapor-driven turns from prompt totals while preserving their Trail tokens and fuel", () => {
    const startMs = Date.parse("2026-12-04T16:00:00Z");
    const dataset: BuildlogDataset = {
      schemaVersion: 1,
      meta: { title: "t", subtitle: "s", thesis: "th", editorialVoice: "v", updatedAt: "2026-12-04T18:00:00Z" },
      stats: {
        totalCommits: 0, totalRepos: 0, totalChapters: 0, coveredCommits: 0, unsummarizedCommits: 0,
        spanStart: "2026-12-04T12:00:00-04:00", spanEnd: "2026-12-04T14:00:00-04:00",
        spanStartMs: startMs, spanEndMs: startMs + 7_200_000, spanMinutes: 120,
        commitsPerHour: 0, totalInsertions: 0, totalDeletions: 0, totalFilesChanged: 0,
      },
      repos: [],
      velocityBuckets: [],
      chapters: [],
      operator: {
        events: [
          { id: "s1:human", sessionKey: "s1", provider: "codex", timestamp: "2026-12-04T16:00:00Z", timestampMs: startMs, words: 5, chars: 25, toolCalls: 2 },
          { id: "s1:vapor", sessionKey: "s1", provider: "codex", timestamp: "2026-12-04T17:00:00Z", timestampMs: startMs + 3_600_000, words: 0, chars: 0, toolCalls: 4 },
        ],
        habits: [],
        featuredQuotes: [],
        attribution: { deliveries: [], verifiedPullRequests: 0, ambiguousPullRequests: 0, unlinkedPullRequests: 0 },
        stats: {
          totalPrompts: 1, uniqueSessions: 1, totalWords: 5, avgPromptWords: 5, medianWords: 5, shortPromptsPct: 100,
          avgSessionMinutes: 60, medianSessionMinutes: 60, avgPromptsPerSession: 1, observedTurns: 0,
          medianTurnCookSec: null, avgTurnCookSec: null, p90TurnCookSec: null, totalToolCalls: 2, avgToolCallsPerPrompt: 2,
          matchedMergesCount: 0, medianPromptToMergeMin: null, p25PromptToMergeMin: null, p75PromptToMergeMin: null, p90PromptToMergeMin: null,
          shippingPromptsCount: 0, medianLinesPerShippingPrompt: null, avgLinesPerShippingPrompt: null, maxSinglePromptLines: null, maxSinglePromptWords: null,
          rapidBurstsUnder2m: 0, fastestCrossSessionSwitchSec: 0, peakConcurrentSessions: 1, peakConcurrentAt: "16:00",
          linesAddedPerPrompt: 0, linesAddedPerWord: 0, peakLinesPerMin15m: 0, peakLinesPerMinAt: "",
        },
        trail: {
          schema: "vapor-trail.buildlog.scoped.v2",
          basis: "models.dev/2026-12-13/standard-text-v1",
          eventsSha256: "0".repeat(64),
          receipts: [
            {
              promptId: "s1:human", calls: 1, workerCalls: 0, pricedCalls: 1, microfuel: 100_000_000,
              tokenRecords: 1, inputTokens: 1000, cachedInputTokens: 0, outputTokens: 200, toolCalls: 2, timedTools: 0, toolMs: 0,
              hours: [{ hourMs: startMs, calls: 1, workerCalls: 0, pricedCalls: 1, microfuel: 100_000_000, tokenRecords: 1, inputTokens: 1000, cachedInputTokens: 0, outputTokens: 200 }],
            },
            {
              promptId: "s1:vapor", calls: 2, workerCalls: 0, pricedCalls: 2, microfuel: 250_000_000,
              tokenRecords: 2, inputTokens: 5000, cachedInputTokens: 4000, outputTokens: 500, toolCalls: 4, timedTools: 0, toolMs: 0,
              hours: [{ hourMs: startMs + 3_600_000, calls: 2, workerCalls: 0, pricedCalls: 2, microfuel: 250_000_000, tokenRecords: 2, inputTokens: 5000, cachedInputTokens: 4000, outputTokens: 500 }],
            },
          ],
        },
      },
    };
    const model = buildBuildlogVelocityModel(dataset);
    assert.equal(model.totals.prompts, 1);
    assert.equal(model.totals.promptWords, 5);
    assert.equal(model.totals.toolCalls, 6);
    assert.equal(model.totals.trailTokens, 6700);
    assert.equal(model.totals.trailFuelDollars, 3.5);
    assert.equal(model.daily[0]!.activeHours, 2);
    assert.equal(model.daily[0]!.providers.codex, 1);
  });
});
