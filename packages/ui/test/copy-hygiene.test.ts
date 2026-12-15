// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function collectFiles(dir: string, exts: readonly string[]): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe("Vapor editorial & copy hygiene", () => {
  it("keeps synced WRITING.md and STYLE.md guides at repository root", () => {
    for (const file of ["WRITING.md", "STYLE.md"]) {
      const full = path.join(ROOT, file);
      assert.ok(existsSync(full), `${file} must exist at repository root`);
      const text = readFileSync(full, "utf8");
      assert.match(
        text,
        new RegExp(`<!-- synced from vaportown/\\.github ${file} sha256:[0-9a-f]{64} -->`),
        `${file} must carry its canonical vaportown/.github SHA-256 sync header`,
      );
    }
  });

  it("bans legacy hraness URLs, AI-slop vocabulary, cyber-slashes, and internal leaks in public surfaces", () => {
    const targets = [
      path.join(ROOT, "README.md"),
      path.join(ROOT, "apps/web/src/data/product.ts"),
      path.join(ROOT, "apps/web/src/data/docs.ts"),
      path.join(ROOT, "apps/web/src/data/host-docs.ts"),
      path.join(ROOT, "apps/web/src/data/doc-nav.ts"),
      path.join(ROOT, "apps/web/src/data/vlint-docs.ts"),
      path.join(ROOT, "apps/web/src/data/vlint-nav.ts"),
      path.join(ROOT, "apps/web/src/data/comparisons.ts"),
      path.join(ROOT, "apps/web/src/data/compare-nav.ts"),
      path.join(ROOT, "apps/web/src/data/forum-nav.ts"),
      path.join(ROOT, "apps/web/src/data/forum-threads.ts"),
      path.join(ROOT, "apps/web/src/data/model-nav.ts"),
      path.join(ROOT, "apps/web/src/data/model-comparison.ts"),
      path.join(ROOT, "apps/web/src/data/models.ts"),
      path.join(ROOT, "apps/web/src/components/ModelsComparisonExplorer.tsx"),
      path.join(ROOT, "apps/web/src/components/ModelCostChart.tsx"),
      path.join(ROOT, "apps/web/src/lib/model-selection.ts"),
      path.join(ROOT, "apps/web/src/data/template-nav.ts"),
      path.join(ROOT, "apps/web/src/data/templates.ts"),
      path.join(ROOT, "apps/web/src/data/directory-markdown.ts"),
      path.join(ROOT, "apps/web/src/data/tool-nav.ts"),
      path.join(ROOT, "apps/web/src/music-route.ts"),
      path.join(ROOT, "apps/web/src/music-studio-catalog.ts"),
      ...collectFiles(path.join(ROOT, "apps/web/src/data/tools"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "apps/web/src/routes"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "apps/web/src/data/blog"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "apps/web/src/components/blog"), [".ts", ".tsx"]),
    ];

    const slopRe =
      /\b(delve|delves|delving|tapestry|testament|seamlessly|supercharge|supercharging|game-changer|cutting-edge|battle-tested)\b/i;
    const legacyOrgRe = /https?:\/\/(?:raw\.)?github(?:usercontent)?\.com\/hraness\//i;
    const retiredForumNameRe = /\boh[ -]?board\b/i;
    const internalLeakRe = /\b(OH daily meter|AUTH SANDBOX \(PLACEHOLDER\)|VaporTown(?![./]Auth))\b/;
    const cyberSlashRe = /["'`]\d{2}\s*\/\/\s*[A-Z]/;

    const violations: string[] = [];
    for (const file of targets) {
      const rel = path.relative(ROOT, file);
      const text = readFileSync(file, "utf8");
      const mSlop = slopRe.exec(text);
      if (mSlop) violations.push(`${rel}: banned AI-slop word "${mSlop[0]}"`);
      if (legacyOrgRe.test(text)) violations.push(`${rel}: stale hraness GitHub URL`);
      const mLeak = retiredForumNameRe.exec(text) ?? internalLeakRe.exec(text);
      if (mLeak) violations.push(`${rel}: internal leak or non-canonical brand "${mLeak[0]}"`);
      if (cyberSlashRe.test(text)) violations.push(`${rel}: legacy "01 //" cyber-slash eyebrow`);
    }
    assert.deepEqual(violations, []);
  });

  it("bans authored prose em dashes (U+2014) in README, docs, and blog essays", () => {
    const strictTargets = [
      path.join(ROOT, "README.md"),
      path.join(ROOT, "apps/web/src/data/product.ts"),
      path.join(ROOT, "apps/web/src/data/docs.ts"),
      path.join(ROOT, "apps/web/src/data/host-docs.ts"),
      path.join(ROOT, "apps/web/src/data/doc-nav.ts"),
      path.join(ROOT, "apps/web/src/data/vlint-docs.ts"),
      path.join(ROOT, "apps/web/src/data/vlint-nav.ts"),
      path.join(ROOT, "apps/web/src/data/comparisons.ts"),
      path.join(ROOT, "apps/web/src/data/compare-nav.ts"),
      path.join(ROOT, "apps/web/src/data/forum-nav.ts"),
      path.join(ROOT, "apps/web/src/data/forum-threads.ts"),
      path.join(ROOT, "apps/web/src/data/model-nav.ts"),
      path.join(ROOT, "apps/web/src/data/model-comparison.ts"),
      path.join(ROOT, "apps/web/src/data/models.ts"),
      path.join(ROOT, "apps/web/src/components/ModelsComparisonExplorer.tsx"),
      path.join(ROOT, "apps/web/src/components/ModelCostChart.tsx"),
      path.join(ROOT, "apps/web/src/lib/model-selection.ts"),
      path.join(ROOT, "apps/web/src/data/template-nav.ts"),
      path.join(ROOT, "apps/web/src/data/templates.ts"),
      path.join(ROOT, "apps/web/src/data/directory-markdown.ts"),
      path.join(ROOT, "apps/web/src/data/tool-nav.ts"),
      path.join(ROOT, "apps/web/src/music-route.ts"),
      path.join(ROOT, "apps/web/src/music-studio-catalog.ts"),
      ...collectFiles(path.join(ROOT, "apps/web/src/data/tools"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "apps/web/src/data/blog"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "apps/web/src/components/blog"), [".ts", ".tsx"]),
    ];

    const emDashViolations: string[] = [];
    for (const file of strictTargets) {
      const rel = path.relative(ROOT, file);
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, idx) => {
        if (!line.includes("\u2014")) return;
        // Allow standalone empty-cell marker "—" in table arrays.
        const stripped = line.replace(/"\u2014"|'\u2014'|\|\s*\u2014\s*\|/g, "");
        if (stripped.includes("\u2014")) {
          emDashViolations.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 100)}`);
        }
      });
    }
    assert.deepEqual(emDashViolations, []);
  });
});
