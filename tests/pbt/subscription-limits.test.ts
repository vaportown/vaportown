// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMPTY_HARNESS_WINDOWS,
  HARNESS_LABELS_SCHEMA,
  assignHarnessLabels,
  mergeHarnessWindows,
  type TrailQuotaWindow,
} from "../../packages/domain/src/harness-windows.ts";
import { blogLastModified } from "../../apps/web/src/data/blog/manifest.ts";
import { MODEL_LINKS, subscriptionGuideForPricing } from "../../apps/web/src/data/model-nav.ts";
import {
  SUBSCRIPTION_PAGES,
  formatSubscriptionMarkdown,
  subscriptionDatasetJsonLd,
  subscriptionGuides,
  subscriptionLastModified,
} from "../../apps/web/src/data/subscription-limits.ts";

const T0 = 1_796_601_600; // 2026-12-07T00:00:00Z
const DAY = 86_400;
const fable = { provider: "anthropic", model: "claude-fable-5-2", calls: 40, priced_calls: 40, fuel: 40_000 };
function window(overrides: Partial<TrailQuotaWindow>): TrailQuotaWindow {
  return {
    provider: "anthropic", account: "a".repeat(64), bucket: "weekly", plan: "max_20x",
    reset: T0 + 7 * DAY, first_at: T0, first_used: 0, last_at: T0 + 3 * DAY, last_used: 100, readings: 10,
    models: [fable], priced_fuel: 40_000, calls: 40, priced_calls: 40, unbound_calls: 400,
    complete_spans: 2, complete_movement_pp: 5, complete_priced_fuel: 2_000, ...overrides,
  };
}
function dataset(windows: TrailQuotaWindow[]) {
  const input = { basis: "models.dev/2026-12-13/standard-text-v1", reset_drift_secs: 3600, windows };
  return mergeHarnessWindows(EMPTY_HARNESS_WINDOWS, input, assignHarnessLabels({ schema: HARNESS_LABELS_SCHEMA, harnesses: [] }, input));
}
const byProvider = (guides: ReturnType<typeof subscriptionGuides>) =>
  Object.fromEntries(guides.map(g => [g.provider, formatSubscriptionMarkdown(g)]));

describe("measured subscription pages", () => {
  it("states the December readings and no live table for an empty dataset", () => {
    const md = byProvider(subscriptionGuides(EMPTY_HARNESS_WINDOWS));
    assert.match(md.Claude!, /\| Fable 5\.2 alone \| Fable \| \$514 \| \$2,203 \(11\.0× the fee\) \|/);
    assert.match(md.Claude!, /\| Opus 5\.5 and Fable 5\.2 \| All models \| \$2,076 \| \$8,897 \(44\.5× the fee\) \|/);
    assert.match(md.Codex!, /\| Pro Lite, Dec 6 to 11 \| 3 individual \| \$1,418 to \$1,822 \|/);
    assert.match(md.Codex!, /These totals leave out subagents/);
    assert.match(md.Antigravity!, /\| Primary, Dec 9 to 11 \| 84\.64% to 99\.61% \| \$299\.59 \| \$20\.01 \|/);
    assert.match(md.Antigravity!, /\| Second, from Dec 11 \| 25\.46% to 100\.00% \| \$250\.31 \| \$3\.36 \|/);
    for (const text of Object.values(md)) {
      assert.match(text, /No data yet\. No weekly \w+ windows are published yet\./);
      assert.doesNotMatch(text, /\| Harness \| Plan \|/);
    }
  });

  it("shows each provider only its own harnesses and keeps priced totals as lower bounds", () => {
    const md = byProvider(subscriptionGuides(dataset([
      window({}),
      window({ provider: "openai", account: "b".repeat(64), plan: "promax", models: [], priced_fuel: 0, calls: 0, priced_calls: 0 }),
    ])));
    assert.match(md.Claude!, /\| Claude A \| Claude Ultra \| Dec 7 to 10 \(open\) \| 0% to 100% \| \$400 \| 5% \|/);
    assert.doesNotMatch(md.Claude!, /\| Codex A \|/);
    assert.match(md.Codex!, /\| Codex A \| ChatGPT Pro 200 \|/);
    assert.doesNotMatch(md.Codex!, /\| Claude A \|/);
    assert.match(md.Claude!, /it is a lower bound/);
    assert.match(md.Claude!, /No Claude window has 20 measured points yet/);
    assert.match(md.Antigravity!, /No weekly Antigravity windows are published yet/);
  });

  it("adds a full-meter estimate once a window qualifies and moves the page date", () => {
    const later = T0 + 14 * DAY;
    const guides = subscriptionGuides(dataset([
      window({ bucket: "group-fable-weekly", complete_movement_pp: 50, complete_priced_fuel: 25_000, last_at: later, reset: later + DAY }),
    ]));
    const claude = guides.find(g => g.provider === "Claude")!;
    assert.equal(claude.checkedAt, "2026-12-21");
    assert.match(formatSubscriptionMarkdown(claude), /Claude A’s weekly Fable meter \(Dec 7 to 21\) projects to \*\*\$500 for a full meter\*\* from 50 measured points/);
  });

  it("publishes no harness key and none of the retired vocabulary", () => {
    for (const guide of SUBSCRIPTION_PAGES) {
      const md = formatSubscriptionMarkdown(guide);
      assert.doesNotMatch(md, /[a-f0-9]{64}/);
      assert.doesNotMatch(md, /\baccounts?\b/i);
      assert.doesNotMatch(md, /\u2014/);
      assert.ok(guide.faqs.length >= 2);
      assert.ok(md.includes(`](https://vapor.town/blog/subscription-yield-measured-locally`), "links resolve outside the site");
    }
  });

  it("joins the model routes, pricing links, sitemap dates, and dataset metadata", () => {
    for (const guide of SUBSCRIPTION_PAGES) {
      assert.ok(MODEL_LINKS.some(link => link.path === guide.path));
      assert.equal(subscriptionLastModified(guide.path), guide.checkedAt);
    }
    assert.equal(subscriptionGuideForPricing("claude-pro-vs-max-5x-20x")?.provider, "Claude");
    assert.equal(subscriptionGuideForPricing("openai-codex-and-gpt-api-pricing")?.provider, "Codex");
    assert.equal(subscriptionGuideForPricing("deepseek-coding-models-api-pricing"), undefined);
    const sets = subscriptionDatasetJsonLd("https://vapor.town/");
    assert.deepEqual(sets.map(s => s.distribution.contentUrl),
      ["https://vapor.town/examples/harness-windows.json", "https://vapor.town/examples/subscription-usage.json"]);
  });

  it("dates a data-backed article by its last refresh in the sitemap", () => {
    const modified = blogLastModified([
      { slug: "live", publishedAt: "2026-12-13", updatedAt: "2026-12-20" },
      { slug: "fixed", publishedAt: "2026-12-06" },
    ]);
    assert.equal(modified("/blog/live"), "2026-12-20");
    assert.equal(modified("/blog/live.md"), "2026-12-20");
    assert.equal(modified("/blog/fixed"), "2026-12-06");
    assert.equal(modified("/blog"), undefined);
  });
});
