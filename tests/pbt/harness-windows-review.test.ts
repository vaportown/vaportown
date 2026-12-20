// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Regressions from the review of vaportown/vaportown#546.

import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import {
  EMPTY_HARNESS_WINDOWS,
  HARNESS_LABELS_SCHEMA,
  assignHarnessLabels,
  mergeHarnessWindows,
  parseHarnessLabels,
  parseTrailQuotaWindows,
  type HarnessLabels,
  type TrailQuotaWindow,
  type TrailQuotaWindows,
} from "../../packages/domain/src/harness-windows.ts";
import { HARNESS_WINDOWS_PATH, defaultLabelsPath, syncHarnessWindows } from "../../scripts/buildlog-windows.mjs";
import { estimatesSection, benchmarkComparison } from "../../apps/web/src/data/blog/harness-report.ts";

const DAY = 86_400;
const T0 = 1_796_601_600; // 2026-12-07T00:00:00Z
const key = (seed: number) => seed.toString(16).padStart(2, "0").repeat(32);
const noLabels: HarnessLabels = { schema: HARNESS_LABELS_SCHEMA, harnesses: [] };
const opus = { provider: "anthropic", model: "claude-opus-5-5", calls: 10, priced_calls: 10, fuel: 100_000 };
const fable = { provider: "anthropic", model: "claude-fable-5-2", calls: 10, priced_calls: 10, fuel: 40_000 };
function window(overrides: Partial<TrailQuotaWindow> = {}): TrailQuotaWindow {
  return {
    provider: "anthropic", account: key(1), bucket: "weekly", plan: "max_20x",
    reset: T0 + 7 * DAY, first_at: T0, first_used: 0, last_at: T0 + 3 * DAY, last_used: 100, readings: 10,
    models: [opus], priced_fuel: 100_000, calls: 10, priced_calls: 10, unbound_calls: 90,
    complete_spans: 3, complete_movement_pp: 25, complete_priced_fuel: 20_000, ...overrides,
  };
}
const run = (windows: unknown[]): TrailQuotaWindows =>
  ({ basis: "models.dev/2026-12-13/standard-text-v1", reset_drift_secs: 3600, windows }) as TrailQuotaWindows;
function project(input: TrailQuotaWindows, previous = EMPTY_HARNESS_WINDOWS, labels = noLabels) {
  const next = assignHarnessLabels(labels, input);
  return { labels: next, dataset: mergeHarnessWindows(previous, input, next) };
}
const temps: string[] = [];
after(() => { for (const dir of temps) rmSync(dir, { recursive: true, force: true }); });
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "vaportown-harness-review-")); temps.push(dir); return dir; };

describe("review of #546", () => {
  it("keeps a published window when --since truncates its start", () => {
    const full = window({ priced_fuel: 100_000, complete_movement_pp: 25, complete_priced_fuel: 20_000 });
    const first = project(run([full]));
    assert.equal(first.dataset.windows[0]!.estimateUsd, 800);
    // A later run with since inside the window sees only its tail.
    const tail = window({ first_at: T0 + 2 * DAY, first_used: 70, priced_fuel: 30_000, complete_movement_pp: 5, complete_priced_fuel: 3_000 });
    const second = mergeHarnessWindows(first.dataset, run([tail]), first.labels);
    assert.deepEqual(second.windows.map(w => [w.usedStart, w.floorUsd, w.estimateUsd]), [[0, 1000, 800]]);
  });

  it("skips unpublished buckets and tolerates a null plan and model", () => {
    const parsed = parseTrailQuotaWindows(run([
      window({ bucket: "Primary_5h" }),
      window({ plan: null as never, models: [{ ...opus, model: null as never }] }),
      window({ plan: "enterprise_custom" }),
    ]));
    assert.equal(parsed.windows.length, 2);
    const { dataset } = project(parsed);
    assert.deepEqual(dataset.windows.map(w => w.plan), ["unknown", "unknown"].slice(0, dataset.windows.length));
    assert.ok(dataset.windows.every(w => w.models.every(m => m.model === "other" || /^claude-/.test(m.model))));
  });

  it("publishes only allowlisted model names", () => {
    const arn = "arn:aws:bedrock:us-east-1:123456789012:inference-profile/claude";
    const { dataset } = project(run([window({ models: [{ ...opus, model: arn }, { ...fable, model: "claude-opus-123456789012" }] })]));
    const bytes = JSON.stringify(dataset);
    assert.ok(!bytes.includes("123456789012"));
    assert.deepEqual(dataset.windows[0]!.models.map(m => m.model), ["other"]);
  });

  it("gives a group-capped all-models estimate its own status and leaves it out of the projections", () => {
    const fableOnly = { models: [{ ...fable, fuel: 100_000 }], complete_movement_pp: 29, complete_priced_fuel: 28_000 };
    const { dataset } = project(run([
      window({ ...fableOnly, last_used: 51 }),
      window({ ...fableOnly, bucket: "group-fable-weekly", complete_movement_pp: 59 }),
    ]));
    const weekly = dataset.windows.find(w => w.meter === "weekly")!;
    const group = dataset.windows.find(w => w.meter === "fable weekly")!;
    assert.equal(weekly.estimate, "group-capped");
    assert.equal(weekly.estimateUsd, null);
    assert.equal(group.estimate, "qualifies");
    assert.equal(group.floorUsd, null, "a group meter's priced total includes other models");
    const md = estimatesSection(dataset);
    assert.doesNotMatch(md, /Weekly, all models/);
    assert.match(md, /Fable meter/);
  });

  it("compares with a benchmark only at the same plan fee", () => {
    const fableOnly = { models: [{ ...fable, fuel: 100_000 }], complete_movement_pp: 59, complete_priced_fuel: 28_000, bucket: "group-fable-weekly" };
    const rows = [{ plan: "Claude Ultra", model: "claude-fable-5-2", fee: 200, api: 2460 }];
    const ultra = project(run([window(fableOnly)])).dataset;
    const max5 = project(run([window({ ...fableOnly, plan: "max_5x" })])).dataset;
    assert.match(benchmarkComparison(ultra, rows, m => m), /SemiAnalysis estimate/);
    assert.match(benchmarkComparison(max5, rows, m => m), /no row to compare/);
  });

  it("refuses a label file that lacks a published harness", () => {
    const first = project(run([window(), window({ account: key(2), first_at: T0 + 60 })]));
    const partial = { ...first.labels, harnesses: first.labels.harnesses.slice(0, 1) };
    assert.throws(() => mergeHarnessWindows(first.dataset, run([window()]), assignHarnessLabels(partial, run([window()]))), /label/);
  });

  it("closes a window once a later one starts and leaves overlapping fragments out of the totals", () => {
    const early = window({ reset: T0 + 7 * DAY, last_at: T0 + 4 * DAY, last_used: 100 });
    const late = window({ reset: T0 + 10 * DAY, first_at: T0 + 3 * DAY, last_at: T0 + 5 * DAY, plan: "max_5x" });
    const { dataset } = project(run([early, late, window({ account: key(3), first_at: T0 + 10, reset: T0 + 30 * DAY })]));
    const rows = dataset.windows.filter(w => w.harness === "Claude A");
    assert.deepEqual(rows.map(w => [w.open, w.superseded]), [[false, true], [true, false]]);
    assert.equal(dataset.weeks[0]!.windows, 2);
  });

  it("skips only when Trail lacks the subcommand and validates --since", () => {
    const root = temp();
    mkdirSync(join(root, "apps/web/src/data/blog"), { recursive: true });
    const bin = join(temp(), "trail");
    writeFileSync(bin, "#!/bin/sh\necho 'error: invalid value for --since' >&2\nexit 2\n");
    chmodSync(bin, 0o755);
    const labelsPath = join(temp(), "labels.json");
    assert.throws(() => syncHarnessWindows(root, { trailBin: bin, labelsPath, log: () => {} }), /status 2/);
    assert.throws(() => syncHarnessWindows(root, { trailBin: bin, labelsPath, since: -5, log: () => {} }), /--since/);
  });

  it("uses a scratch label file for a database copy or saved input", () => {
    const real = defaultLabelsPath({ HOME: "/home/x" });
    assert.notEqual(defaultLabelsPath({ HOME: "/home/x", TRAIL_DB: "/tmp/copy.sqlite3" }), real);
    assert.notEqual(defaultLabelsPath({ HOME: "/home/x" }, { input: "/tmp/w.json" }), real);
    assert.equal(defaultLabelsPath({ HOME: "/home/x", VAPORTOWN_HARNESS_LABELS: "/l.json" }), "/l.json");
  });
});

describe("re-review of #546", () => {
  function published() {
    const root = temp();
    mkdirSync(join(root, "apps/web/src/data/blog"), { recursive: true });
    const labelsPath = join(temp(), "labels.json");
    const input = join(temp(), "first.json");
    writeFileSync(input, JSON.stringify(run([1, 2, 3, 4].map(n => window({ account: key(n), first_at: T0 + n * 60 })))));
    syncHarnessWindows(root, { input, labelsPath, log: () => {} });
    return { root, labelsPath };
  }

  it("refuses a stale label file before assigning or saving any letter", () => {
    const { root, labelsPath } = published();
    const full = JSON.parse(readFileSync(labelsPath, "utf8"));
    const stale = JSON.stringify({ ...full, harnesses: full.harnesses.slice(0, 2) }, null, 2) + "\n";
    writeFileSync(labelsPath, stale);
    const dataset = readFileSync(join(root, HARNESS_WINDOWS_PATH), "utf8");
    // The run sees harness 4 before harness 3, so a late check would save 4 as "Claude C".
    const input = join(temp(), "second.json");
    writeFileSync(input, JSON.stringify(run([window({ account: key(4), first_at: T0 }), window({ account: key(3), first_at: T0 + 60 })])));
    assert.throws(() => syncHarnessWindows(root, { input, labelsPath, log: () => {} }), /label/);
    assert.equal(readFileSync(labelsPath, "utf8"), stale);
    assert.equal(readFileSync(join(root, HARNESS_WINDOWS_PATH), "utf8"), dataset);
  });

  it("runs a trial without --labels on scratch files and leaves the published dataset alone", () => {
    const { root } = published();
    const before = readFileSync(join(root, HARNESS_WINDOWS_PATH), "utf8");
    const input = join(temp(), "trial.json");
    writeFileSync(input, JSON.stringify(run([window({ account: key(9) })])));
    const env = { HOME: temp() };
    const a = syncHarnessWindows(root, { input, env, log: () => {} });
    const b = syncHarnessWindows(root, { input, env, log: () => {} });
    assert.equal(readFileSync(join(root, HARNESS_WINDOWS_PATH), "utf8"), before);
    assert.ok(a.trial && b.trial && a.output !== b.output && a.labelsPath !== b.labelsPath);
    assert.equal(a.dataset.windows[0]!.harness, "Claude A");
  });

  it("rejects a label outside the public format", () => {
    assert.throws(() => parseHarnessLabels({ schema: HARNESS_LABELS_SCHEMA, harnesses: [{ provider: "anthropic", key: key(1), label: "claude a" }] }));
    assert.throws(() => parseHarnessLabels({ schema: HARNESS_LABELS_SCHEMA, harnesses: [{ provider: "anthropic", key: key(1), label: key(1) }] }));
  });

  it("lets a row that starts higher replace a published one when it covers a larger total", () => {
    const first = project(run([window({ first_used: 0, priced_fuel: 10_000 })]));
    const next = mergeHarnessWindows(first.dataset, run([window({ first_used: 5, priced_fuel: 50_000 })]), first.labels);
    assert.deepEqual(next.windows.map(w => [w.usedStart, w.floorUsd]), [[5, 500]]);
  });
});
