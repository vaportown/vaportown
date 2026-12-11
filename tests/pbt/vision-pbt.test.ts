// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import type { VisionLineageEraId, VisionPromptProvider, VisionThemeId } from "@vaportown/contracts";
import {
  auditVisionAuthoredProse,
  compileVisionDataset,
  filterVisionLineage,
  filterVisionPrompts,
} from "../../packages/domain/src/vision.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const manifesto = JSON.parse(readFileSync(path.join(ROOT, "vision/manifesto.json"), "utf8"));
const prompts = JSON.parse(readFileSync(path.join(ROOT, "vision/prompts.json"), "utf8")).prompts;
const sources = JSON.parse(readFileSync(path.join(ROOT, "vision/sources.json"), "utf8")).sources;
const lineage = JSON.parse(readFileSync(path.join(ROOT, "vision/lineage.json"), "utf8")).lineage;
const { dataset } = compileVisionDataset(manifesto, prompts, sources, lineage);

describe("vision pure boundary properties", () => {
  it("conserves lineage nodes across era partitions", () => {
    const eras: readonly VisionLineageEraId[] = [
      "pioneers",
      "homebrew-and-media",
      "local-first-and-agents",
      "cities-of-intelligence",
    ];
    const partitioned = eras.flatMap((era) => filterVisionLineage(dataset.lineage, era));
    assert.equal(partitioned.length, dataset.lineage.length);
    assert.equal(new Set(partitioned.map((n) => n.id)).size, dataset.lineage.length);
  });

  it("preserves order, subset membership, and idempotence under arbitrary prompt filters", () => {
    const themes: readonly (VisionThemeId | null)[] = [
      null,
      ...dataset.themes.map((t) => t.id),
    ];
    const providers: readonly (VisionPromptProvider | null)[] = [
      null,
      "antigravity",
      "codex",
      "claude",
    ];

    fc.assert(
      fc.property(
        fc.constantFrom(...themes),
        fc.constantFrom(...providers),
        fc.string({ maxLength: 24 }),
        (theme, provider, query) => {
          const filtered = filterVisionPrompts(dataset.prompts, { theme, provider, query });
          assert.ok(filtered.length <= dataset.prompts.length);
          for (let i = 1; i < filtered.length; i++) {
            assert.ok(filtered[i]!.timestampMs >= filtered[i - 1]!.timestampMs);
          }
          const second = filterVisionPrompts(filtered, { theme, provider, query });
          assert.deepEqual(second, filtered);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("flags injected em dashes, exclamation marks, or private paths in arbitrary prose", () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[A-Za-z0-9 ,.:;()]{4,40}$/),
        fc.constantFrom("\u2014", " - ", "!", " /Users/tester/file.md "),
        (prefix, forbidden) => {
          const sample = `${prefix}${forbidden}tail.`;
          const issues = auditVisionAuthoredProse("prop", sample);
          assert.ok(issues.length >= 1);
        },
      ),
      { numRuns: 80 },
    );
  });
});
