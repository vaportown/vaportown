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
  function promptAt(id: string, timestamp: string): BuildlogPromptEvent {
    return {
      id, timestamp, timestampMs: Date.parse(timestamp), provider: "codex",
      sessionKey: "s", words: 1, chars: 4, toolCalls: 0, reportedPullRequests: [],
    };
  }

  it("counts a PR by the commit’s author date even if GitHub merges it after midnight", () => {
    const stamp = "2026-12-05T03:59:00Z";
    const request = promptAt("before", "2026-12-05T03:55:00Z");
    const sha = "a".repeat(40);
    const data = makeDataset([{
      sha, shortSha: sha.slice(0, 7), repo: "vapor", timestamp: stamp, timestampMs: Date.parse(stamp),
      prNumber: 1, subject: "Set a due date", insertions: 1, deletions: 0, filesChanged: 1,
      commitUrl: `https://github.com/vaportown/vapor/commit/${sha}`,
    }], [request, promptAt("after", "2026-12-05T04:05:00Z")], []);
    const operator = data.operator!;
    const model = buildBuildlogVelocityModel({
      ...data,
      operator: { ...operator, attribution: {
        ...operator.attribution, verifiedPullRequests: 1,
        deliveries: [{
          promptId: request.id, promptWords: 1, promptTimestamp: request.timestamp,
          sessionKey: request.sessionKey, minutesToMerge: 6,
          pullRequest: {
            repo: "vapor", number: 1, mergeCommitSha: sha, createdAt: stamp,
            mergedAt: "2026-12-05T04:01:00Z", url: "https://github.com/vaportown/vapor/pull/1",
            insertions: 1, deletions: 0, filesChanged: 1,
          },
        }],
      } },
    });
    assert.deepEqual(model.dates, ["2026-12-04", "2026-12-05"]);
    assert.deepEqual(model.daily.map(d => d.prs), [1, 0]);
    assert.equal(model.days[0]!.hours[23]!.prs, 1);
    assert.equal(model.days[1]!.hours[0]!.prs, 0);
  });

  it("breaks ties on a day without commits by prompt count, then by the earlier hour", () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 23 }), { minLength: 1, maxLength: 40 }), offsets => {
      const events = offsets.map((hour, i) => promptAt(String(i),
        new Date(Date.UTC(2026, 11, 5, hour)).toISOString()));
      const model = buildBuildlogVelocityModel(makeDataset([], events, []), { tzOffsetMinutes: 0 });
      const counts = Array.from({ length: 24 }, (_, h) => offsets.filter(v => v === h).length);
      assert.equal(model.daily[0]!.busiestHour?.hour, counts.indexOf(Math.max(...counts)));
    }));
  });

  it("distinguishes unpriced usage, known zero, and mixed totals at each interval", () => {
    const events = ["04T08", "05T08", "06T08", "06T09"].map((stamp, i) =>
      promptAt(String(i), `2026-12-${stamp}:00:00Z`));
    const receipts: BuildlogTrailReceipt[] = [null, 0, null, 1_000_000].map((microfuel, i) => ({
      promptId: String(i), calls: 1, workerCalls: 0, pricedCalls: microfuel === null ? 0 : 1,
      microfuel, toolCalls: 0, timedTools: 0, toolMs: 0, tokenRecords: 1, inputTokens: 12,
      cachedInputTokens: 0, outputTokens: 1,
    }));
    const model = buildBuildlogVelocityModel(makeDataset([], events, receipts), { tzOffsetMinutes: 0 });
    assert.deepEqual(model.daily.map(day => day.trailFuelDollars), [null, 0, 0.01]);
    assert.equal(model.days[2]!.hours[8]!.trailFuelDollars, null);
    assert.equal(model.days[2]!.hours[9]!.trailFuelDollars, 0.01);
    assert.equal(model.totals.trailTokens, 52);
    assert.equal(model.totals.trailFuelDollars, 0.01);
  });

  it("credits scoped.v2 hourly buckets across midnight to the actual call day and hour while conserving totals", () => {
    const ev = promptAt("late", "2026-12-13T02:30:00Z"); // 2026-12-12 22:30 -04:00
    const hPrev = Date.parse("2026-12-13T02:00:00Z"); // 2026-12-12 22:00 -04:00
    const hNext = Date.parse("2026-12-13T05:00:00Z"); // 2026-12-13 01:00 -04:00
    const receipt: BuildlogTrailReceipt = {
      promptId: "late",
      calls: 5,
      workerCalls: 2,
      pricedCalls: 5,
      microfuel: 300_000_000,
      toolCalls: 4,
      timedTools: 4,
      toolMs: 1200,
      tokenRecords: 5,
      inputTokens: 1_000_000,
      cachedInputTokens: 800_000,
      outputTokens: 50_000,
      hours: [
        { hourMs: hPrev, calls: 2, workerCalls: 0, pricedCalls: 2, microfuel: 100_000_000, tokenRecords: 2, inputTokens: 300_000, cachedInputTokens: 200_000, outputTokens: 10_000 },
        { hourMs: hNext, calls: 3, workerCalls: 2, pricedCalls: 3, microfuel: 200_000_000, tokenRecords: 3, inputTokens: 700_000, cachedInputTokens: 600_000, outputTokens: 40_000 },
      ],
    };
    const dataset = makeDataset([], [ev], [receipt]);
    const model = buildBuildlogVelocityModel(dataset, { tzOffsetMinutes: -240 });
    assert.deepEqual(model.dates, ["2026-12-12", "2026-12-13"]);
    assert.equal(model.daily[0]!.prompts, 1);
    assert.equal(model.daily[1]!.prompts, 0);
    assert.equal(model.daily[0]!.trailTokens, 310_000);
    assert.equal(model.daily[1]!.trailTokens, 740_000);
    assert.equal(model.daily[0]!.trailFuelDollars, 1);
    assert.equal(model.daily[1]!.trailFuelDollars, 2);
    assert.equal(model.daily[1]!.activeHours, 1);
    assert.equal(model.days[1]!.hours[1]!.trailTokens, 740_000);
    assert.equal(model.totals.trailTokens, 1_050_000);
    assert.equal(model.totals.trailFuelDollars, 3);

    const filtered = buildBuildlogVelocityModel(dataset, { tzOffsetMinutes: -240, repo: "vapor" });
    assert.equal(filtered.daily[1]!.activeHours, 0);
    assert.equal(filtered.daily[1]!.busiestHour, null);
  });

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

          const priced = receipts.flatMap(r => r.microfuel === null ? [] : [r.microfuel]);
          assert.equal(model.totals.trailFuelDollars,
            priced.length ? priced.reduce((sum, value) => sum + value, 0) / 100_000_000 : null);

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
