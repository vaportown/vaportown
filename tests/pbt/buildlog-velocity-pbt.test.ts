// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type {
  BuildlogCommit,
  BuildlogDataset,
  BuildlogPromptEvent,
  BuildlogTrailReceipt,
} from "@vaportown/contracts";
import { buildBuildlogVelocityModel } from "../../packages/domain/src/buildlog-velocity.js";

const REPOS = ["vapor", "vaportown", "vapor-mac"] as const;
const PROVIDERS = ["antigravity", "codex", "claude"] as const;

function makeDataset(
  commits: BuildlogCommit[],
  events: BuildlogPromptEvent[],
  receipts: BuildlogTrailReceipt[],
): BuildlogDataset {
  const sorted = [...commits].sort((a, b) => a.timestampMs - b.timestampMs);
  const startMs = sorted[0]?.timestampMs ?? events[0]?.timestampMs ?? Date.parse("2026-12-04T12:00:00-04:00");
  const endMs = sorted.at(-1)?.timestampMs ?? events.at(-1)?.timestampMs ?? startMs;
  const totalInsertions = commits.reduce((s, c) => s + c.insertions, 0);
  const totalDeletions = commits.reduce((s, c) => s + c.deletions, 0);
  const totalFilesChanged = commits.reduce((s, c) => s + c.filesChanged, 0);
  const hasSpan = commits.length > 0 || events.length > 0;

  return {
    schemaVersion: 1,
    meta: {
      title: "Synthetic Buildlog",
      subtitle: "Synthetic velocity fixture",
      thesis: "Synthetic conservation check.",
      editorialVoice: "Synthetic.",
      updatedAt: "2026-12-07T22:00:00-04:00",
    },
    stats: {
      totalCommits: commits.length,
      totalRepos: REPOS.length,
      totalChapters: commits.length > 0 ? 1 : 0,
      coveredCommits: commits.length,
      unsummarizedCommits: 0,
      totalInsertions,
      totalDeletions,
      totalFilesChanged,
      spanStart: hasSpan ? new Date(startMs).toISOString().replace("Z", "-04:00") : "2026-12-04T12:00:00-04:00",
      spanEnd: hasSpan ? new Date(endMs).toISOString().replace("Z", "-04:00") : "2026-12-04T12:00:00-04:00",
      spanStartMs: hasSpan ? startMs : 0,
      spanEndMs: hasSpan ? endMs : 0,
      spanMinutes: hasSpan ? Math.max(1, Math.round((endMs - startMs) / 60_000)) : 0,
      commitsPerHour: 1,
    },
    repos: REPOS.map((id) => ({
      repo: { id, github: `vaportown/${id}`, layer: "core", branch: "main", color: "#2e6672", role: id },
      commitCount: commits.filter((c) => c.repo === id).length,
      firstCommitMs: startMs,
      lastCommitMs: endMs,
      insertions: commits.filter((c) => c.repo === id).reduce((s, c) => s + c.insertions, 0),
      deletions: commits.filter((c) => c.repo === id).reduce((s, c) => s + c.deletions, 0),
      filesChanged: commits.filter((c) => c.repo === id).reduce((s, c) => s + c.filesChanged, 0),
    })),
    velocityBuckets: [],
    chapters: commits.length
      ? [
          {
            id: "ch-1",
            index: "01",
            title: "Wave 1",
            strategy: "Synthetic wave",
            narrative: ["Synthetic summary."],
            highlights: [],
            tags: [],
            editor: "test",
            editedAt: "2026-12-07T22:00:00-04:00",
            windowStart: sorted[0]!.timestamp,
            windowEnd: sorted.at(-1)!.timestamp,
            windowStartMs: startMs,
            windowEndMs: endMs,
            durationMinutes: 60,
            commitCount: commits.length,
            reposTouched: [...REPOS],
            insertions: totalInsertions,
            deletions: totalDeletions,
            filesChanged: totalFilesChanged,
            commits: sorted,
          },
        ]
      : [],
    operator: {
      events,
      habits: [],
      featuredQuotes: [],
      sources: PROVIDERS.map((provider) => ({
        provider,
        status: "recorded" as const,
        promptCount: events.filter((e) => e.provider === provider).length,
        sessionCount: 1,
      })),
      attribution: {
        deliveries: [],
        verifiedPullRequests: 0,
        ambiguousPullRequests: 0,
        unlinkedPullRequests: 0,
      },
      stats: {
        totalPrompts: events.length,
        uniqueSessions: 1,
        totalWords: events.reduce((s, e) => s + e.words, 0),
        avgPromptWords: 10,
        medianWords: 10,
        totalToolCalls: events.reduce((s, e) => s + (e.toolCalls ?? 0), 0),
        avgToolCallsPerPrompt: 1,
        avgSessionMinutes: 10,
        observedTurns: events.length,
        medianTurnCookSec: 60,
        verifiedPullRequests: 0,
        linkedPullRequests: 0,
        ambiguousPullRequests: 0,
        unlinkedPullRequests: 0,
        shippingPromptsCount: 0,
        medianPromptToMergeMin: null,
        p25PromptToMergeMin: null,
        p75PromptToMergeMin: null,
        p90PromptToMergeMin: null,
        medianLinesPerShippingPrompt: null,
      },
      trail: {
        basis: "test-basis",
        receipts,
      },
    },
  };
}

describe("buildlog velocity conservation properties", () => {
  it("conserves commits, lines, files, prompts, and Trail tokens across daily, project, filtered, and 24-hour slices", () => {
    const baseMs = Date.parse("2026-12-04T04:00:00Z"); // 2026-12-04 00:00 -04:00
    const commitArb = fc.record({
      repo: fc.constantFrom(...REPOS),
      dayOffset: fc.integer({ min: 0, max: 4 }),
      hour: fc.integer({ min: 0, max: 23 }),
      minute: fc.integer({ min: 0, max: 59 }),
      insertions: fc.integer({ min: 0, max: 5_000 }),
      deletions: fc.integer({ min: 0, max: 2_000 }),
      filesChanged: fc.integer({ min: 1, max: 50 }),
      prNumber: fc.option(fc.integer({ min: 1, max: 200 }), { nil: undefined }),
    });
    const promptArb = fc.record({
      provider: fc.constantFrom(...PROVIDERS),
      dayOffset: fc.integer({ min: 0, max: 4 }),
      hour: fc.integer({ min: 0, max: 23 }),
      words: fc.integer({ min: 1, max: 300 }),
      toolCalls: fc.integer({ min: 0, max: 40 }),
      inputTokens: fc.integer({ min: 0, max: 5_000_000 }),
      outputTokens: fc.integer({ min: 0, max: 500_000 }),
      microfuel: fc.option(fc.integer({ min: 0, max: 50_000_000 }), { nil: null }),
    });

    fc.assert(
      fc.property(
        fc.array(commitArb, { minLength: 0, maxLength: 40 }),
        fc.array(promptArb, { minLength: 0, maxLength: 30 }),
        fc.constantFrom(...REPOS),
        (rawCommits, rawPrompts, filterRepo) => {
          const commits: BuildlogCommit[] = rawCommits.map((c, idx) => {
            const ts = baseMs + c.dayOffset * 86_400_000 + c.hour * 3_600_000 + c.minute * 60_000;
            const sha = idx.toString(16).padStart(40, "0");
            return {
              sha,
              shortSha: sha.slice(0, 7),
              repo: c.repo,
              timestamp: new Date(ts).toISOString(),
              timestampMs: ts,
              subject: `Commit ${idx}`,
              prNumber: c.prNumber,
              insertions: c.insertions,
              deletions: c.deletions,
              filesChanged: c.filesChanged,
              commitUrl: `https://github.com/vaportown/${c.repo}/commit/${sha}`,
            };
          });
          const events: BuildlogPromptEvent[] = rawPrompts.map((p, idx) => {
            const ts = baseMs + p.dayOffset * 86_400_000 + p.hour * 3_600_000;
            return {
              id: `p-${idx}`,
              sessionKey: "s-1",
              provider: p.provider,
              timestamp: new Date(ts).toISOString(),
              timestampMs: ts,
              words: p.words,
              chars: p.words * 5,
              toolCalls: p.toolCalls,
              reportedPullRequests: [],
            };
          });
          const receipts: BuildlogTrailReceipt[] = rawPrompts.map((p, idx) => ({
            promptId: `p-${idx}`,
            calls: 1,
            workerCalls: 0,
            pricedCalls: p.microfuel === null ? 0 : 1,
            microfuel: p.microfuel,
            toolCalls: p.toolCalls,
            timedTools: 0,
            toolMs: 0,
            tokenRecords: 1,
            inputTokens: p.inputTokens,
            cachedInputTokens: Math.floor(p.inputTokens / 2),
            outputTokens: p.outputTokens,
          }));

          const dataset = makeDataset(commits, events, receipts);
          const model = buildBuildlogVelocityModel(dataset, { tzOffsetMinutes: -240 });

          // Contiguous calendar dates without gaps.
          for (let i = 1; i < model.dates.length; i += 1) {
            const prev = Date.parse(`${model.dates[i - 1]}T00:00:00Z`);
            const curr = Date.parse(`${model.dates[i]}T00:00:00Z`);
            assert.equal(curr - prev, 86_400_000);
          }

          // Grand totals conserve commits, lines, prompts, and tokens.
          assert.equal(model.totals.commits, commits.length);
          assert.equal(
            model.totals.changedLines,
            commits.reduce((s, c) => s + c.insertions + c.deletions, 0),
          );
          assert.equal(model.totals.prompts, events.length);
          assert.equal(
            model.totals.trailTokens,
            receipts.reduce((s, r) => s + (r.inputTokens ?? 0) + (r.outputTokens ?? 0), 0),
          );

          // Project matrix conserves every daily column and grand total.
          assert.equal(model.projects.grandTotal.commits, model.totals.commits);
          assert.equal(model.projects.grandTotal.changedLines, model.totals.changedLines);
          for (let d = 0; d < model.dates.length; d += 1) {
            const matrixCommits = model.projects.rows.reduce((s, r) => s + r.days[d]!.commits, 0);
            const matrixLines = model.projects.rows.reduce((s, r) => s + r.days[d]!.changedLines, 0);
            assert.equal(matrixCommits, model.daily[d]!.commits);
            assert.equal(matrixLines, model.daily[d]!.changedLines);
          }

          // Every day has exactly 24 hourly cells summing to the day's summary.
          for (const day of model.days) {
            assert.equal(day.hours.length, 24);
            assert.equal(
              day.hours.reduce((s, h) => s + h.commits, 0),
              day.summary.commits,
            );
            assert.equal(
              day.hours.reduce((s, h) => s + h.changedLines, 0),
              day.summary.changedLines,
            );
            assert.equal(
              day.hours.reduce((s, h) => s + h.trailTokens, 0),
              day.summary.trailTokens,
            );
          }

          // Filtered project model conserves only that project's commits and zero-commit days report 0 activeHours.
          const filtered = buildBuildlogVelocityModel(dataset, {
            tzOffsetMinutes: -240,
            repo: filterRepo,
          });
          const repoCommits = commits.filter((c) => c.repo === filterRepo);
          assert.equal(filtered.totals.commits, repoCommits.length);
          for (const day of filtered.days) {
            if (day.summary.commits === 0) {
              assert.equal(day.summary.activeHours, 0);
              assert.equal(day.summary.busiestHour, null);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
