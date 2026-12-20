// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { parse } from "parse5";
import { elements, text } from "../support/html";
import { formatModelsIndexMarkdown, getModelPageBySlug } from "../../apps/web/src/data/models";
import {
  CODING_MODELS,
  HARNESS_SETUP_GUIDES,
  MODEL_DECISION_PATTERNS,
  computeCostFrontier,
  computeWarmTurnUsd,
  filterAndSortModels,
  formatPct,
  formatWarmTurnUsd,
  metricCostUsd,
  type ComparisonCostMetric,
  type HarnessFilterId,
} from "../../apps/web/src/data/model-comparison";
import {
  COST_PRESETS,
  MCP_SERVER_PROFILES,
  computeMcpVsCliEstimate,
  SUBSCRIPTION_POOL_DEFAULTS,
  SUBSCRIPTION_POOL_PORTFOLIOS,
  computeAgentCostEstimate,
  computeSubscriptionPoolEstimate,
  getToolBySlug,
  renderToolMarkdown,
} from "../../apps/web/src/data/tools/catalog";

function cost(modelId: string, context: number, hit = 0, seed = 0) {
  return computeAgentCostEstimate({
    modelId,
    turnsPerDay: 1,
    activeDaysPerMonth: 1,
    contextTokensPerTurn: context,
    outputTokensPerTurn: 1_000,
    cacheHitPct: hit,
    cacheSeedSharePct: seed,
  });
}

it("charges upfront schemas on each turn and one skill body only on active turns", () => {
  fc.assert(fc.property(
    fc.subarray([...MCP_SERVER_PROFILES]), fc.integer({ min: 0, max: 100 }),
    fc.integer({ min: 1, max: 31 }), (profiles, active, days) => {
      const result = computeMcpVsCliEstimate({
        enabledServerIds: profiles.map(({ id }) => id), turnsPerDay: 100,
        activeDaysPerMonth: days, modelId: "claude-opus-5-5", toolUseTurnRatioPct: active, cacheHitPct: 95,
      });
      let mcp = 0;
      let cli = profiles.length ? 850 * active : 0;
      for (const p of profiles) {
        mcp += 100 * p.mcpSchemaTokens + active * p.avgMcpResultTokensPerTurn / profiles.length;
        cli += 100 * p.skillFrontmatterTokens + active * p.avgCliOutputTokensPerTurn / profiles.length;
      }
      assert.ok(Math.abs(result.mcpMonthlyTokensM * 1e6 - mcp * days) < 1e-6);
      assert.ok(Math.abs(result.cliMonthlyTokensM * 1e6 - cli * days) < 1e-6);
    },
  ));
  const example = renderToolMarkdown(getToolBySlug("mcp-vs-cli-token-estimator")!, "https://vapor.town");
  assert.match(example, /35% of turns/);
  assert.match(example, /one 850-token skill body/);
  assert.match(example, /500-token definition sent on 10 of 100 turns contributes 5,000 tokens/);
  assert.match(example, /Upfront schemas per turn:\*\* 30,200 tokens/);
  assert.match(example, /Skill descriptions:\*\* 300 tokens/);
});

it("reverses the example at one percent of the five servers’ schema tokens", () => {
  const input = {
    enabledServerIds: MCP_SERVER_PROFILES.map(({ id }) => id), turnsPerDay: 120, activeDaysPerMonth: 22,
    modelId: "claude-opus-5-5", toolUseTurnRatioPct: 35, cacheHitPct: 95,
  };
  const perTurn = (millions: number) => Number((millions * 1e6 / 120 / 22).toFixed(1));
  const deferred = computeMcpVsCliEstimate({ ...input, schemaPct: 0 });
  const partial = computeMcpVsCliEstimate({ ...input, schemaPct: 1 });
  assert.equal(perTurn(deferred.mcpMonthlyTokensM), 728);
  assert.equal(perTurn(deferred.cliMonthlyTokensM), 752.9);
  assert.equal(perTurn(partial.mcpMonthlyTokensM), 1030);
  assert.equal(partial.cliMonthlyTokensM, deferred.cliMonthlyTokensM);
  assert.ok(deferred.differenceUsd < 0 && partial.differenceUsd > 0);
});

it("reproduces the Opus pricing article with mutually exclusive token counts", () => {
  const sample = cost("claude-opus-5-5", 100_000, 90, 5);
  assert.equal(sample.blendedTurnUsd.toFixed(3), "0.083");
  assert.equal(sample.coldTurnUsd.toFixed(3), "0.420");
  assert.equal(sample.blendedTurnFuel.toFixed(1), "8.3");
});

it("distinguishes monthly seat fees, annual commitments, and metered usage", () => {
  const page = getModelPageBySlug("claude-team-and-enterprise-coding")!;
  const seats = page.rateTable.filter((r) => r.label.startsWith("Team "));
  assert.deepEqual(seats.map((r) => [
    r.label, r.contextWindow.match(/\$\d+/)?.[0], r.planBenchmark.match(/\$\d+/)?.[0],
  ]), [["Team Standard", "$25", "$20"], ["Team Premium", "$125", "$100"]]);
  for (const seat of seats) {
    assert.match(seat.contextWindow, /seat.*month/i);
    assert.match(seat.planBenchmark, /seat.*month.*annual/i);
  }
  const enterprise = page.rateTable.find((r) => r.label.includes("Enterprise"))!;
  assert.match(enterprise.contextWindow, /\$20.*seat.*month/i);
  assert.match(enterprise.planBenchmark, /annual/i);
  assert.match(enterprise.planBenchmark, /20 seats/i);
  assert.match(enterprise.planBenchmark, /API rates/i);
  const legacy = getModelPageBySlug("cursor-pro-ultra-and-business-pricing")!;
  for (const seat of legacy.rateTable.filter((r) => r.label.startsWith("Teams "))) {
    assert.match(seat.contextWindow, /seat.*month/i);
  }
});

it("lists the inputs needed to reproduce both monthly Opus examples", () => {
  const preset = COST_PRESETS.find((p) => p.id === "full-time-agentic")!;
  const example = computeAgentCostEstimate({ ...preset, modelId: "claude-opus-5-5" });
  const markdown = renderToolMarkdown(getToolBySlug("agent-cost-calculator")!, "https://vapor.town");
  const sample = markdown.split("\n## ").find((part) => part.includes("3,960 turns"))!;
  for (const input of ["22 workdays", "180 turns", "110,000 input", "4,500 output", "96%", "2%"]) {
    assert.ok(sample.includes(input), input);
  }
  assert.equal(example.monthlyApiCachedUsd.toFixed(2), "518.44");
  assert.equal(example.monthlyApiUncachedUsd.toFixed(2), "2098.80");
  assert.match(sample, /\$518\b.*\$2,099\b/);
});

it("explains the Antigravity retry and handoff in both the model guide and pool planner", () => {
  const guide = formatModelsIndexMarkdown("https://vapor.town");
  const planner = renderToolMarkdown(getToolBySlug("subscription-pool-planner")!, "https://vapor.town");
  for (const page of [guide, planner]) {
    assert.match(page, /Gemini[^.\n]*limit[^.\n]*one turn on Claude Opus/i);
    assert.match(page, /Claude and GPT group/);
    assert.match(page, /switch (?:to another eligible harness|harnesses) in the same pane/);
    assert.doesNotMatch(page, /does not trigger automatic mid-session switching|For Antigravity, selection happens at launch/);
  }
});

it("keeps the rounded fees and example workload separate in the subscription planner", () => {
  const markdown = renderToolMarkdown(getToolBySlug("subscription-pool-planner")!, "https://vapor.town");
  for (const p of SUBSCRIPTION_POOL_PORTFOLIOS) {
    assert.ok(markdown.includes("| " + p.label + " | $" + p.exampleFeeUsd + " |"), p.label);
  }
  const triple = SUBSCRIPTION_POOL_PORTFOLIOS.find((p) => p.id === "tri-vendor-flagship")!;
  assert.equal(triple.exampleFeeUsd, Math.round(200 + 200 + 199.99));
  assert.match(triple.label, /ChatGPT Pro 200.*Google AI Ultra 20x/);
  const { plan, turnsPerSubscription, ...workload } = SUBSCRIPTION_POOL_DEFAULTS;
  const input = {
    ...workload,
    monthlyFeeUsd: plan.exampleFeeUsd,
    availableTurns: plan.clients.map(() => turnsPerSubscription),
  };
  const sample = computeSubscriptionPoolEstimate(input);
  assert.equal(sample.monthlyTurns, 5_280);
  assert.equal(sample.apiValueUsd.toFixed(2), "103.49");
  assert.equal(sample.coveragePct, 80);
  fc.assert(fc.property(
    fc.integer({ min: 1, max: 12 }),
    fc.integer({ min: 1, max: 16 }),
    fc.integer({ min: 5, max: 60 }),
    fc.integer({ min: 1, max: 31 }),
    fc.integer({ min: 0, max: 2400 }),
    (parallelPanes, activeHoursPerDay, turnsPerPaneHour, daysPerMonth, hundredthsOfCent) => {
      const estimate = computeSubscriptionPoolEstimate({
        ...input, parallelPanes, activeHoursPerDay, turnsPerPaneHour, daysPerMonth,
        centsPerTurn: hundredthsOfCent / 100,
      });
      const turns = parallelPanes * activeHoursPerDay * turnsPerPaneHour * daysPerMonth;
      assert.equal(Math.round(estimate.apiValueUsd * 10_000), turns * hundredthsOfCent);
    },
  ));
});

it("changes both input and output rates only above the published GPT tier", () => {
  for (const size of [271_999, 272_000, 272_001]) {
    const result = cost("gpt-6.2-sol", size);
    const expected = size > 272_000 ? (size * 4 + 15_000) : (size * 2 + 10_000);
    assert.equal(Math.round(result.blendedTurnUsd * 1_000_000), expected);
  }
});

it("prices whole calls at the selected input tier for exact token counts", () => {
  fc.assert(fc.property(
    fc.oneof(fc.constantFrom(272_000, 272_001), fc.integer({ min: 1_000, max: 1_000_000 })),
    fc.integer({ min: 100, max: 128_000 }),
    (size, output) => {
      for (const [modelId, factor] of [["gpt-6.2-sol", 1], ["gpt-6.2-astra", 4]] as const) {
        const result = computeAgentCostEstimate({
          modelId, turnsPerDay: 1, activeDaysPerMonth: 1,
          contextTokensPerTurn: size, outputTokensPerTurn: output, cacheHitPct: 0, cacheSeedSharePct: 0,
        });
        const cost = size > 272_000 ? 4 * size + 15 * output : 2 * size + 10 * output;
        assert.equal(Math.round(result.blendedTurnUsd * 1_000_000), factor * cost);
        assert.equal(result.isLongContext, size > 272_000);
      }
    },
  ));
});

it("uses the published base rate for untiered models and treats unsupported cache writes as fresh input", () => {
  fc.assert(fc.property(fc.integer({ min: 200_001, max: 1_000_000 }), (context) => {
    const opus = cost("claude-opus-5-5", context);
    assert.equal(Math.round(opus.coldTurnUsd * 1_000_000), context * 4 + 20_000);
    const neon = cost("gemini-4-neon", context, 70, 15);
    assert.equal(neon.blendedTurnUsd, cost("gemini-4-neon", context, 70).blendedTurnUsd);
    assert.equal(neon.isLongContext, false);
  }));
});

it("maintains Pareto frontier invariants and warm-turn math across coding models", () => {
  const seen = new Set<string>();
  for (const model of CODING_MODELS) {
    assert.ok(!seen.has(model.slug), `Duplicate slug ${model.slug}`);
    seen.add(model.slug);
    assert.ok(getModelPageBySlug(model.pricingGuideSlug), `Missing pricing guide ${model.pricingGuideSlug}`);
    assert.ok(model.terminalBenchPct > 0 && model.terminalBenchPct <= 100);
    assert.ok(model.costPerAttemptUsd > 0 && Number.isFinite(model.costPerAttemptUsd));
    assert.ok(computeWarmTurnUsd(model) > 0 && Number.isFinite(computeWarmTurnUsd(model)));
    assert.match(model.aichartsUrl, /^https:\/\/aicharts\.io\/models\//);
    assert.match(model.terminalBenchSourceUrl, /^https:\/\/github\.com\/harbor-framework\/terminal-bench\//);
  }

  // Exact hand-checked half-up formatting (no IEEE-754 downward tie drift).
  assert.equal(formatPct(64.55), "64.6%");
  assert.equal(formatPct(64.85), "64.9%");
  assert.equal(formatPct(55.45), "55.5%");
  assert.equal(formatWarmTurnUsd(0.0585), "$0.059");
  assert.equal(formatWarmTurnUsd(0.0195), "$0.020");

  // Exact hand-checked warm-turn examples (100k input @ 90% cache + 1k output).
  const bySlug = new Map(CODING_MODELS.map((m) => [m.slug, m]));
  assert.equal(formatWarmTurnUsd(computeWarmTurnUsd(bySlug.get("claude-opus-5-5")!)), "$0.078");
  assert.equal(formatWarmTurnUsd(computeWarmTurnUsd(bySlug.get("gpt-6-2-sol")!)), "$0.039");
  assert.equal(formatWarmTurnUsd(computeWarmTurnUsd(bySlug.get("gpt-6-3-astra")!)), "$0.156");
  assert.equal(formatWarmTurnUsd(computeWarmTurnUsd(bySlug.get("gemini-4-neon")!)), "$0.059");
  assert.equal(formatWarmTurnUsd(computeWarmTurnUsd(bySlug.get("gpt-6-1-terra")!)), "$0.020");

  // Decision cards must stay within the STYLE.md 180-char card body ceiling and match formatted table figures.
  for (const pattern of MODEL_DECISION_PATTERNS) {
    assert.ok(pattern.summary.length <= 180, `${pattern.heading} summary length ${pattern.summary.length} > 180`);
  }
  assert.ok(MODEL_DECISION_PATTERNS[1]!.summary.includes(formatPct(bySlug.get("gemini-4-carbon")!.terminalBenchPct)));

  // Frontier must be strictly increasing in cost and score and never dominated.
  const harnesses: readonly HarnessFilterId[] = ["all", "claude-code", "codex", "antigravity"];
  const metrics: readonly ComparisonCostMetric[] = ["benchmark", "warmTurn"];
  for (const harness of harnesses) {
    for (const metric of metrics) {
      const cohort = filterAndSortModels(harness, "score");
      const frontier = computeCostFrontier(cohort, metric);
      assert.ok(frontier.length >= 1);
      const eligible = cohort.filter(m => metric !== "benchmark" || m.pricedTrials === m.terminalBenchTrials);
      const maxScore = Math.max(...eligible.map((m) => m.terminalBenchPct));
      assert.ok(frontier.every(m => eligible.includes(m)));
      assert.equal(frontier.at(-1)!.terminalBenchPct, maxScore);
      for (let i = 1; i < frontier.length; i++) {
        assert.ok(metricCostUsd(frontier[i]!, metric) > metricCostUsd(frontier[i - 1]!, metric));
        assert.ok(frontier[i]!.terminalBenchPct > frontier[i - 1]!.terminalBenchPct);
      }
      for (const f of frontier) {
        for (const p of eligible) {
          const dominates =
            (metricCostUsd(p, metric) <= metricCostUsd(f, metric) && p.terminalBenchPct > f.terminalBenchPct + 1e-9) ||
            (metricCostUsd(p, metric) < metricCostUsd(f, metric) - 1e-9 && p.terminalBenchPct >= f.terminalBenchPct);
          assert.equal(dominates, false, `${p.slug} dominates frontier model ${f.slug}`);
        }
      }
    }
  }

  const incomplete = CODING_MODELS.filter(m => m.pricedTrials !== m.terminalBenchTrials);
  assert.deepEqual(computeCostFrontier(incomplete, "benchmark"), []);
  assert.ok(computeCostFrontier(incomplete, "warmTurn").length > 0);

  // Property check over arbitrary non-empty subsets of coding models.
  fc.assert(
    fc.property(
      fc.subarray([...CODING_MODELS], { minLength: 1 }),
      fc.constantFrom<ComparisonCostMetric>("benchmark", "warmTurn"),
      (subset, metric) => {
        const frontier = computeCostFrontier(subset, metric);
        const eligible = subset.filter(m => metric !== "benchmark" || m.pricedTrials === m.terminalBenchTrials);
        const expected = eligible.filter(candidate => !eligible.some(other =>
          metricCostUsd(other, metric) <= metricCostUsd(candidate, metric) &&
          other.terminalBenchPct >= candidate.terminalBenchPct &&
          (other.terminalBenchPct > candidate.terminalBenchPct || metricCostUsd(other, metric) < metricCostUsd(candidate, metric))
        ));
        assert.deepEqual(new Set(frontier), new Set(expected));
        for (let i = 1; i < frontier.length; i++) {
          assert.ok(metricCostUsd(frontier[i]!, metric) > metricCostUsd(frontier[i - 1]!, metric));
          assert.ok(frontier[i]!.terminalBenchPct > frontier[i - 1]!.terminalBenchPct);
        }
      },
    ),
  );
});

it("renders every coding model, decision pattern, and setup guide in /models.md and static HTML", () => {
  const md = formatModelsIndexMarkdown("https://vapor.town");
  for (const model of CODING_MODELS) {
    assert.ok(md.includes(model.name), `Missing ${model.name} in /models.md`);
    if (model.cliCommand) {
      assert.ok(md.includes(model.cliCommand), `Missing ${model.cliCommand} in /models.md`);
    }
  }
  for (const pattern of MODEL_DECISION_PATTERNS) {
    assert.ok(md.includes(pattern.heading), `Missing decision heading ${pattern.heading}`);
  }
  for (const guide of HARNESS_SETUP_GUIDES) {
    assert.ok(md.includes(guide.label), `Missing setup guide ${guide.label}`);
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const staticHtml = path.join(root, "apps/web/dist/client/models/index.html");
  if (existsSync(staticHtml)) {
    const html = readFileSync(staticHtml, "utf8");
    const cells = new Set(elements(parse(html), "td").map(text));
    for (const model of CODING_MODELS) {
      assert.ok(cells.has(model.name), `Missing ${model.name} in prerendered /models/index.html`);
    }
    assert.ok(html.includes("Enable JavaScript to use the interactive controls."));
  }
});
