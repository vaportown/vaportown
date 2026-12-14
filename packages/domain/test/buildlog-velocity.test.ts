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
    assert.equal(model.totals.prompts, dataset.operator?.events.length ?? 0);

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
});
