// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  EMPTY_HARNESS_WINDOWS,
  HARNESS_LABELS_SCHEMA,
  assignHarnessLabels,
  mergeHarnessWindows,
  type TrailQuotaWindow,
} from "../../packages/domain/src/harness-windows.ts";
import { BLOG_NAV_ITEMS } from "../../apps/web/src/data/blog/manifest.ts";

// The blog sources compile with the classic JSX runtime under tsx.
(globalThis as { React?: unknown }).React = React;
const { subscriptionYieldsPost, POST_SUBSCRIPTION_YIELDS } = await import("../../apps/web/src/data/blog/post-subscription-yields.tsx");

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
function render(data: ReturnType<typeof dataset>) {
  const post = subscriptionYieldsPost(data);
  const html = renderToStaticMarkup(createElement(() => post.renderBody() as never));
  return { post, html, md: post.markdownBody };
}
const live = (md: string) => md.slice(0, md.indexOf("## The December 2026 study"));

describe("per-harness article", () => {
  it("renders an empty dataset without estimates or a download link", () => {
    const { post, md, html } = render(EMPTY_HARNESS_WINDOWS);
    assert.match(md, /\*\*No data yet\.\*\*/);
    assert.match(live(md), /No weekly windows are published yet/);
    assert.match(live(md), /No window qualifies yet/);
    assert.doesNotMatch(live(md), /harness-windows\.json/);
    assert.match(md, /no row to compare yet/);
    assert.equal(post.updatedAt, undefined);
    assert.match(html, /Full-window estimates/);
  });

  it("renders partial coverage as priced totals only", () => {
    const { md, post } = render(dataset([window({}), window({ provider: "openai", account: "b".repeat(64), plan: "promax", models: [], priced_fuel: 0, calls: 0, priced_calls: 0 })]));
    assert.match(md, /\*\*Data as of December 10, 2026 \(UTC\)\.\*\*/);
    assert.equal(post.updatedAt, undefined, "older data leaves the publication date alone");
    assert.match(md, /\| Claude A \| Claude Ultra \| Dec 7 to 10 \(open\) \| 0% to 100% \| \$400 \| 5% \|/);
    assert.match(md, /\| Codex A \| ChatGPT Pro 200 \|/);
    assert.match(md, /No weekly windows are published yet for Antigravity\./);
    assert.match(md, /Trail tied no calls to 1 of those meters/);
    assert.match(md, /No window has 20 percentage points/);
    assert.doesNotMatch(md, /\| Harness \| Meter \|/);
  });

  it("renders qualifying windows with an estimate and a benchmark comparison", () => {
    const later = T0 + 14 * DAY;
    const { md, post } = render(dataset([
      window({ bucket: "group-fable-weekly", complete_movement_pp: 50, complete_priced_fuel: 25_000, last_at: later, reset: later + DAY }),
      window({ complete_movement_pp: 25, complete_priced_fuel: 25_000, last_at: later, reset: later + DAY }),
    ]));
    assert.equal(post.updatedAt, "2026-12-21");
    assert.match(md, /One window had at least 20/);
    assert.match(md, /\| Claude A \| Weekly, Fable \| Dec 7 to 21 \| 50 points \| \$250\.00 \| \$500 \| \$2,143 \(10\.7× the \$200 fee\) \|/);
    assert.match(md, /Claude A’s all-models meter \(Dec 7 to 21\) has no estimate/);
    assert.doesNotMatch(md, /\| Claude A \| Weekly, all models \|/);
    assert.match(md, /Claude A’s weekly Fable meter \(Dec 7 to 21, Claude Ultra\) used Claude Fable 5\.2 for 100% of its priced dollars\. A full meter projects to \$2,143 over 30 days, 0\.87 times the \$2,460 SemiAnalysis estimate for the \$200 Claude Ultra plan\./);
    // The December 3 benchmark table must stay the last table on the page.
    const tables = md.split("\n").filter(line => line.startsWith("| ") && line.includes("---"));
    assert.ok(md.lastIndexOf("| Plan | Model | Monthly API estimate | Times the fee |") > md.lastIndexOf("| Harness |"));
    assert.ok(tables.length >= 5);
  });

  it("reconciles the live tables with the December study and names each December subscription", () => {
    const md = POST_SUBSCRIPTION_YIELDS.markdownBody;
    const section = md.slice(md.indexOf("## How the live tables compare"), md.indexOf("## The December 2026 study"));
    assert.match(section, /Claude B is the Fable-only subscription, Claude C the mixed one, Claude A the second Ultra, and Claude D the Max 5x\./);
    assert.match(section, /Claude C’s sessions ran under its own login only; Claude A’s shared a folder with Claude D\./);
    assert.match(section, /Ultra without cross-harness handoff overlap, which makes it Claude C/);
    assert.match(section, /partial match recovers about a quarter/);
    assert.doesNotMatch(section, /can’t be the mixed subscription/);
    assert.match(section, /That is why Claude C shows far less than the \$2,076/);
    assert.match(section, /Claude C, Claude A, and Claude D show \$659/);
    assert.doesNotMatch(section, /doesn’t show which one/);
    assert.match(section, /about 16% above the top of the \$1,742 to \$2,073 range/);
    assert.match(section, /as of its December 19 at 21:57 UTC reading/);
    assert.match(section, /understate a full meter of our work by roughly the subagent share/);
    assert.match(section, /What we checked/);
    assert.match(section, /Codex C’s, with 266 of 55,748/);
    assert.match(section, /one-off query of a copy of our Trail index on December 20/);
    assert.doesNotMatch(section, /four Claude meters|We ruled out|inside the December Pro 200 range/);
  });

  it("pins the article and publishes no harness key", () => {
    assert.equal(BLOG_NAV_ITEMS.filter(item => item.pinned).map(item => item.slug).join(), "subscription-yield-measured-locally");
    assert.equal(POST_SUBSCRIPTION_YIELDS.pinned, true);
    assert.doesNotMatch(POST_SUBSCRIPTION_YIELDS.markdownBody, /[a-f0-9]{64}/);
  });
});
