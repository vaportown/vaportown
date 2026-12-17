// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import fc from "fast-check";
import { BLOG_NAV_ITEMS } from "../../apps/web/src/data/blog/manifest.ts";
import { readNext } from "../../apps/web/src/data/blog/read-next.ts";
import { buildPqcReadinessPlan } from "../../apps/web/src/data/tools/catalog.ts";
import { waterReflectance } from "../../apps/web/src/lib/ocean-optics.ts";
import { bellPreview, LAB_RATE } from "../../apps/web/src/lib/synthesis.ts";
import { COMPARE_PAGES, renderComparisonMarkdown } from "../../apps/web/src/data/comparisons.ts";
import { TEMPLATE_PAGES, formatTemplatePageMarkdown } from "../../apps/web/src/data/templates.ts";
import { COMPARISON_GROUPS, comparisonTablesMarkdown } from "../../apps/web/src/data/compare-groups.ts";

it("connects every essay to a public action and a different published article", () => {
  for (const post of BLOG_NAV_ITEMS) {
    const next = readNext(post.slug);
    assert.notEqual(next.article.slug, post.slug);
    assert.ok(next.article.indexable && BLOG_NAV_ITEMS.includes(next.article));
    assert.match(next.href, /^\/(?!\/)/);
    assert.ok(next.title && next.description);
  }
});

it("plots the two sidebands around a 607.2 Hz modulator, even between multiples of 220 Hz", () => {
  const { bins } = bellPreview(2.76, 2.4, 0.55);
  for (const target of [387.2, 827.2]) {
    const near = bins.filter(({ hz }) => Math.abs(hz - target) < 35);
    assert.ok(near.length);
    const peak = near.reduce((a, b) => a.amplitude > b.amplitude ? a : b);
    assert.ok(Math.abs(peak.hz - target) < LAB_RATE / 4096);
    assert.ok(peak.amplitude > 0.08);
  }
});

it("the index control at zero leaves the same 220 Hz tone at every ratio", () => {
  fc.assert(fc.property(fc.constantFrom(1, 2, 2.76, 3), fc.integer({ min: 2, max: 27 }), (ratio, decay) => {
    const { sound, bins } = bellPreview(ratio, 0, decay / 25);
    assert.equal(sound.length, Math.round(1.4 * LAB_RATE));
    const peak = bins.reduce((a, b) => a.amplitude > b.amplitude ? a : b);
    assert.ok(Math.abs(peak.hz - 220) < LAB_RATE / 4096);
    assert.ok(sound.every(x => Number.isFinite(x) && Math.abs(x) <= 0.651));
  }), { numRuns: 12 });
});

it("keeps the same evidence links and comparison cells in the Markdown edition", () => {
  const origin = "https://vapor.town";
  const index = comparisonTablesMarkdown(origin);
  assert.equal(new Set(COMPARISON_GROUPS.map(group => group.id)).size, COMPARISON_GROUPS.length);
  const tables = [
    ...COMPARISON_GROUPS.map(group => ({ group, markdown: index, scope: group.scope })),
    ...COMPARE_PAGES.map(page => ({ group: page.table, markdown: renderComparisonMarkdown(page, origin), scope: page.summary })),
  ];
  for (const { group, markdown, scope } of tables) {
    assert.ok(markdown.includes(scope), group.title);
    const names = new Set<string>();
    for (const [name, href, ...cells] of group.rows) {
      assert.ok(!names.has(name));
      names.add(name);
      assert.equal(cells.length, group.columns.length);
      const url = new URL(href, origin);
      assert.equal(url.protocol, "https:");
      const row = markdown.split("\n").find(line => line.startsWith(`| [${name}](${url.href}) |`));
      assert.ok(row, name);
      assert.equal(row.split("|").length, group.columns.length + 3, name);
      for (const cell of cells) assert.ok(row.includes(cell), name);
    }
  }
});

it("preserves each template file verbatim, including valid hook JSON and the skill name", () => {
  for (const template of TEMPLATE_PAGES) {
    const markdown = formatTemplatePageMarkdown(template);
    const files = new Set<string>();
    for (const file of template.files) {
      assert.ok(!files.has(file.filename), template.slug);
      files.add(file.filename);
      const fence = "```" + file.lang + "\n" + file.content + "\n```";
      assert.ok(markdown.includes(fence), file.filename);
      if (file.lang === "json") JSON.parse(file.content);
      if (file.filename.endsWith("/SKILL.md")) {
        const name = file.filename.split("/").at(-2);
        assert.ok(file.content.startsWith("---\nname: " + name + "\ndescription: "), template.slug);
      }
    }
    assert.ok(markdown.includes("](" + template.reference.url + ")"));
    if (template.testCommand) assert.ok(markdown.includes(template.testCommand), template.slug);
  }
});

it("the approval example measures the interval from escalation to answer for one request", () => {
  const rows = JSON.parse(readFileSync("apps/web/public/examples/approval-wait.json", "utf8"));
  assert.deepEqual(rows.map(({ state }) => state), ["escalated", "answered"]);
  const [first, last] = rows;
  assert.equal(first.session_id, "checkout-review");
  assert.equal(first.approval_id, first.session_id + "/1");
  assert.equal(first.summary, "pytest tests/test_retry.py");
  assert.equal(first.cwd, "/example/orders");
  assert.deepEqual(last, { ...first, state: "answered", decided_at_secs: 215 });
  assert.equal(first.decided_at_secs - first.requested_at_secs, 3);
  assert.equal(last.decided_at_secs - first.decided_at_secs, 12);
  assert.equal(210 - first.decided_at_secs, 7);
});

it("the downloadable retry separates the failed attempt and successful retry", () => {
  const lines = readFileSync("apps/web/public/examples/search-retry.jsonl", "utf8").trim().split("\n");
  const rows = lines.map(line => JSON.parse(line).message);
  const results = rows.flatMap(m => m.content).filter(c => c.type === "tool_result");
  assert.deepEqual(results.map(r => r.is_error), [true, false]);
  const invocations = rows.flatMap(m => m.content).filter(c => c.type === "tool_use");
  assert.deepEqual(invocations.map(c => c.id), results.map(r => r.tool_use_id));
  assert.equal(new Set(invocations.map(c => c.input.command)).size, 1);
  const calls = rows.filter(m => m.usage);
  assert.equal(calls.length, 4);
  const cost = calls.map(({ usage: u }) => u.input_tokens * 4 + u.cache_read_input_tokens * 0.2 + u.cache_creation_input_tokens * 5 + u.output_tokens * 20);
  assert.equal((cost[2] + cost[3]) / 10_000, 1.96);
  assert.equal(cost.reduce((n, x) => n + x, 0) / 10_000, 3.92);
});

it("counts each encoded field with its own padding and leaves binary TLS shares alone", () => {
  fc.assert(fc.property(
    fc.constantFrom("binary" as const, "base64" as const, "hex" as const),
    fc.integer({ min: 1, max: 66 }), fc.boolean(), fc.boolean(), fc.boolean(),
    (encoding, boxes, hasRemoteTls, hasSignedUpdates, hasE2eeBoxes) => {
      const plan = buildPqcReadinessPlan({
        stack: "multi-surface", horizon: "multi-year", hasPasskeys: false, boxes,
        hasRemoteTls, hasSignedUpdates, hasE2eeBoxes, encoding,
      });
      const field = (length: number) => encoding === "binary" ? length : Buffer.alloc(length).toString(encoding).length;
      assert.equal(plan.clientBytes, hasRemoteTls ? 1216 : 0);
      assert.equal(plan.serverBytes, hasRemoteTls ? 1120 : 0);
      assert.equal(plan.boxBytes, hasE2eeBoxes ? boxes * field(1180) : 0);
      assert.equal(plan.signatureBytes, hasSignedUpdates ? field(64) + field(3309) : 0);
      assert.equal(plan.addedBytes, hasSignedUpdates ? field(3309) : 0);
    },
  ));
});

it("uses the same grazing angle for the plotted point and the water readout", () => {
  assert.equal((waterReflectance(2, 0) * 100).toFixed(2), "84.05");
  assert.equal((waterReflectance(2, 0.11) * 100).toFixed(2), "48.97");
  assert.ok(waterReflectance(30, 0.11) > waterReflectance(30, 0));
  fc.assert(fc.property(fc.integer({ min: 0, max: 89 }), fc.integer({ min: 0, max: 48 }), (deg, step) => {
    const sigma = step / 200;
    assert.equal(waterReflectance(90, sigma), 0.02);
    assert.ok(waterReflectance(deg, sigma) <= 1);
    assert.ok(waterReflectance(deg, sigma) >= waterReflectance(deg + 1, sigma));
  }));
});
