// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import fc from "fast-check";
import { COMPARISON_GROUPS } from "../../apps/web/src/data/compare-groups";
import { guideMarks, markSource, productMark } from "../../apps/web/src/data/compare-marks";
import { checkVendored } from "../../scripts/vapor-marks.mjs";
import { BROWSER_SITES } from "../../apps/web/src/data/browser-sites";
import { HARNESS_META } from "../../apps/web/src/data/harnesses";
import { COMPARE_NAV_ITEMS } from "../../apps/web/src/data/compare-nav";
import { COMPARE_PAGES } from "../../apps/web/src/data/comparisons";
import { findComparisons } from "../../apps/web/src/lib/compare-guides";

const slugs = COMPARE_NAV_ITEMS.map(guide => guide.slug);

function findGuides(query: string, order: string) {
  return findComparisons(query, order).guides.map(({ item }) => item);
}

it("finds every table by row name and identifies a match inside a guide", () => {
  for (const guide of COMPARE_PAGES) {
    for (const [name] of guide.table.rows) assert.ok(findGuides(name, "default").includes(guide), name);
  }
  for (const group of COMPARISON_GROUPS) {
    for (const [name] of group.rows) {
      assert.ok(findComparisons(name, "default").tables.some(result => result.group === group), name);
    }
  }
  assert.deepEqual(findComparisons("CodeRabbit", "default").guides[0]?.tools, ["CodeRabbit"]);
  assert.deepEqual(findComparisons("", "default").tables, []);
});

it("distinguishes VS Code from the separator between two product names", () => {
  for (const query of ["VS Code", "VSCode", "vs-code", "Visual Studio Code"]) {
    const { guides, tables } = findComparisons(query, "default");
    assert.deepEqual(guides.map(({ item }) => item.slug), ["claude-code-vs-cursor"]);
    assert.deepEqual(guides[0]?.tools, ["Claude Code in VS Code"]);
    assert.deepEqual(tables, []);
  }
  assert.equal(findGuides("Codex vs Claude Code", "default")[0]?.slug, "codex-vs-claude-code");
  assert.deepEqual(findGuides("code rabbit", "default"), findGuides("CodeRabbit", "default"));
  assert.deepEqual(findGuides("Codex vs code rabbit", "default"), findGuides("Codex CodeRabbit", "default"));
});

it("finds both products in either order and keeps the same guides under each sort", () => {
  assert.deepEqual(findGuides("", "default"), COMPARE_PAGES);
  for (const guide of COMPARE_PAGES) {
    assert.ok(findGuides(guide.navLabel, "default").includes(guide));
    assert.ok(findGuides(guide.category, "topic").includes(guide));
  }
  assert.equal(findGuides("Claude vs. Codex", "default")[0]?.slug, "codex-vs-claude-code");
  assert.equal(findGuides("codex versus claude", "default")[0]?.slug, "codex-vs-claude-code");
  assert.deepEqual(findGuides("missing-product-xyz", "name"), []);
  const product = fc.constantFrom(...COMPARE_PAGES.flatMap(guide => guide.table.rows.map(([name]) => name)));
  fc.assert(fc.property(product, product, (first, second) => {
    const forward = findGuides(first + " vs " + second, "default");
    const reverse = findGuides(second + " versus " + first, "topic");
    assert.deepEqual(new Set(forward), new Set(reverse));
  }));
  fc.assert(fc.property(
    fc.oneof(fc.string(), fc.constantFrom(...slugs.flatMap(slug => slug.split("-")))),
    fc.oneof(fc.string(), fc.constantFrom("claude", "code", "cli", "")),
    (first, second) => {
      const byName = findGuides(first + " " + second, "name");
      const byTopic = findGuides(first + " " + second, "topic");
      const ordered = findGuides(first + " " + second, "default");
      assert.deepEqual(new Set(byName), new Set(ordered));
      assert.deepEqual(new Set(byTopic), new Set(ordered));
      assert.deepEqual(byName, [...byName].sort((a, b) => a.navLabel.localeCompare(b.navLabel, "en")));
      assert.deepEqual(byTopic, [...byName].sort((a, b) => a.category.localeCompare(b.category, "en")));
      assert.equal(new Set(ordered).size, ordered.length);
    },
  ));
  assert.deepEqual(findGuides("", "default").map(item => item.slug), slugs);
});

it("gives every guide local marks and keeps the asset inventory and credits complete", () => {
  assert.deepEqual(new Set(Object.keys(guideMarks)), new Set(slugs));
  const assets = new Set<string>();
  for (const { label, mark } of Object.values(HARNESS_META)) {
    assert.equal(productMark(label), mark, label);
    assets.add(markSource(mark));
  }
  for (const slug of slugs) {
    const marks = guideMarks[slug]!;
    assert.ok(marks.length && marks.length === new Set(marks).size, slug);
    marks.forEach(name => assets.add(markSource(name)));
  }
  for (const table of [...COMPARISON_GROUPS, ...COMPARE_PAGES.map(guide => guide.table)]) {
    for (const [tool] of table.rows) {
      const mark = productMark(tool);
      if (mark) assets.add(markSource(mark));
    }
  }
  assert.equal(productMark("Claude Code Usage Monitor"), undefined);
  assert.equal(productMark("Human reviewer"), undefined);
  const root = new URL("../../apps/web/public/", import.meta.url);
  for (const src of assets) {
    assert.match(src, /^\/(?:marks|studio-icons)\/[a-z0-9-]+\.(svg|png)$/);
    const bytes = readFileSync(new URL(src.slice(1), root));
    if (src.endsWith(".svg")) {
      const svg = bytes.toString();
      assert.match(svg, /<svg\s/);
      assert.doesNotMatch(svg, /<(?:script|foreignObject|image)\b|\son\w+\s*=|href=["'][^#]|url\(https?:/i);
    } else {
      assert.equal(bytes.readUInt32BE(), 0x89504e47);
    }
  }
  // Every mark has its file, hash, and license entry from the pinned Vapor UI release.
  assert.deepEqual(checkVendored(), []);
  const index = JSON.parse(readFileSync(new URL("marks/index.json", root), "utf8"));
  for (const site of BROWSER_SITES) {
    assert.ok(index.marks[site.mark], site.id);
    assert.equal(markSource(site.mark), "/" + index.marks[site.mark].file.replace(/^files\//, "marks/"), site.id);
  }
});
