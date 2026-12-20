// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { it } from "node:test";
import fc from "fast-check";
import { BENCHMARK_PROBLEMS, CODING_MODELS, formatPct, formatShortUsd } from "../../apps/web/src/data/model-comparison";
import { modelDatasetFile } from "../../apps/web/src/data/model-dataset";
import { CHOICE_GUIDES, formatChoiceMarkdown } from "../../apps/web/src/data/model-guides";
import { MODEL_DOWNLOADS, MODEL_LINKS, modelLastModified, modelsSitemapPaths } from "../../apps/web/src/data/model-nav";
import { subscriptionLastModified } from "../../apps/web/src/data/subscription-limits";
import { readComparison } from "../../apps/web/src/lib/model-selection";

it("publishes the same counts and prices in CSV, JSON and model guides", () => {
  const { rows } = JSON.parse(modelDatasetFile("JSON"));
  const csv = modelDatasetFile("CSV").trimEnd().split("\r\n");
  assert.equal(rows.length, CODING_MODELS.length);
  assert.equal(csv.length, rows.length + 1);
  for (const [index, m] of CODING_MODELS.entries()) {
    const row = rows[index];
    assert.equal(row.slug, m.slug);
    assert.equal(row.submission_url, m.terminalBenchSourceUrl);
    assert.equal(row.terminal_bench_version, "4.1");
    assert.equal(row.snapshot, "2026-12-20");
    assert.equal(row.priced_trials, m.pricedTrials);
    assert.equal(row.price_coverage, m.pricedTrials === m.terminalBenchTrials ? "complete" : "partial");
    assert.equal(row.original_grade, m.originalVersion);
    assert.equal(row.original_passes, m.originalSuccesses);
    assert.equal(row.grade_url, m.gradeUrl);
    assert.match(row.grade_url, /4-1-0\/entries\/[a-f0-9-]{36}$/);
    assert.match(row.submission_url, /\/blob\/[a-f0-9]{40}\//);
    assert.equal(row.trials, BENCHMARK_PROBLEMS * 5);
    assert.ok(row.passes >= row.problems_solved_in_five && row.passes <= 5 * row.problems_solved_in_five);
    assert.ok(row.problems_solved_in_five <= row.problems);
    assert.equal(formatPct(100 * row.passes / row.trials), formatPct(m.terminalBenchPct));
    assert.equal(formatShortUsd(row.total_usd / row.trials), formatShortUsd(m.costPerAttemptUsd));
    assert.equal(row.usd_per_pass, Number((row.total_usd / row.passes).toFixed(6)));
    assert.equal(csv[0], Object.keys(row).join(","));
    const cells = csv[index + 1]!.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(field =>
      field.startsWith('"') ? field.slice(1, -1).replaceAll('""', '"') : field);
    assert.deepEqual(cells, Object.values(row).map(String));
  }
  const prices = (slug: string) => CODING_MODELS.find(m => m.slug === slug)!;
  assert.equal(formatPct(prices("claude-opus-5-5").terminalBenchPct), "65.8%");
  assert.equal(prices("claude-opus-5-5").originalSuccesses, 214);
  assert.equal(prices("claude-fable-5-2").successes, prices("claude-opus-5-5").successes);
  assert.equal(prices("claude-sonnet-5-5").successes, 211);
  assert.equal(prices("gpt-6-luna").successes, 50);
  assert.equal(prices("gpt-6-2-sol").pricedTrials, 3);
  assert.equal(prices("gemini-4-neon").pricedTrials, 323);
  assert.equal(formatPct(prices("gemini-4-carbon").terminalBenchPct), "64.5%");
  assert.equal(formatShortUsd(prices("gemini-4-neon").costPerAttemptUsd), "$5.82");
  for (const file of MODEL_DOWNLOADS) {
    const path = "apps/web/dist/client" + file.path;
    if (existsSync("apps/web/dist/client/models/index.html")) {
      assert.equal(readFileSync(path, "utf8"), modelDatasetFile(file.label));
    }
  }
});

it("opens the named pair and reproduces each decision from comparable trials", () => {
  assert.equal(new Set(CHOICE_GUIDES.flatMap(g => g.rows)).size, CODING_MODELS.length);
  for (const guide of CHOICE_GUIDES) {
    const { first, second, agent } = guide;
    assert.equal(first.terminalBenchVersion, second.terminalBenchVersion);
    assert.equal(first.terminalBenchEffort, second.terminalBenchEffort);
    assert.equal(first.terminalBenchTrials, second.terminalBenchTrials);
    if (agent === "codex") {
      assert.equal(second.solvedInFive - first.solvedInFive, 1);
      assert.notEqual(second.agentVersion, first.agentVersion);
    } else {
      assert.equal(first.agentVersion, second.agentVersion);
    }
    assert.deepEqual(readComparison(Object.fromEntries(new URL(guide.pairPath, "https://vapor.town").searchParams)),
      { harness: agent, metric: "benchmark", pair: [first, second] });
    const path = "apps/web/dist/client" + guide.path;
    const copies = [formatChoiceMarkdown(guide, "https://vapor.town")];
    if (existsSync("apps/web/dist/client/models/index.html")) {
      copies.push(readFileSync(path + ".md", "utf8"), readFileSync(path + "/index.html", "utf8"));
    }
    for (const copy of copies) {
      assert.ok(!copy.includes("${"), guide.slug + " contains an unevaluated price");
      if (agent === "codex") {
        assert.ok(copy.includes("$1.72 per pass for Sol and $7.35 for Astra."));
        assert.ok(copy.includes("3/330 Sol prices and 290/330 Astra prices"));
      }
      for (const model of guide.rows) assert.ok(copy.includes(model.gradeUrl));
    }
    fc.assert(fc.property(fc.webUrl(), origin => {
      const markdown = formatChoiceMarkdown(guide, origin);
      assert.ok(markdown.includes(guide.answer));
      assert.ok(markdown.includes(origin.replace(/\/+$/, "") + guide.pairPath));
      for (const row of guide.rows) assert.ok(markdown.includes(row.terminalBenchSourceUrl));
      for (const model of [first, second]) assert.ok(markdown.includes("\n" + model.cliCommand + "\n"));
    }), { numRuns: 15 });
  }
});

it("keeps one dated, canonical sitemap entry per guide", () => {
  const paths = modelsSitemapPaths();
  assert.equal(new Set(paths).size, MODEL_LINKS.length + 1);
  const xml = "apps/web/dist/client/sitemap.xml";
  if (!existsSync(xml)) return;
  const sitemap = readFileSync(xml, "utf8");
  for (const path of paths) {
    const date = subscriptionLastModified(path) ?? modelLastModified(path);
    assert.equal(sitemap.split(`<loc>https://vapor.town${path}</loc>\n    <lastmod>${date}</lastmod>`).length, 2);
    assert.ok(!sitemap.includes(path + ".md</loc>"));
  }
});
