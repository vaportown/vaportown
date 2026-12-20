// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import fc from "fast-check";
import {
  EMPTY_HARNESS_WINDOWS,
  HARNESS_LABELS_SCHEMA,
  QUALIFYING_MOVEMENT_PP,
  assignHarnessLabels,
  mergeHarnessWindows,
  parseTrailQuotaWindows,
  type HarnessLabels,
  type TrailQuotaWindow,
  type TrailQuotaWindows,
} from "../../packages/domain/src/harness-windows.ts";
import { HARNESS_WINDOWS_PATH, syncHarnessWindows } from "../../scripts/buildlog-windows.mjs";

const HEX64 = /[a-f0-9]{64}/i;
const DAY = 86_400;
const T0 = 1_796_601_600; // 2026-12-07T00:00:00Z, a Monday
const key = (seed: number) => seed.toString(16).padStart(2, "0").repeat(32);
const noLabels: HarnessLabels = { schema: HARNESS_LABELS_SCHEMA, harnesses: [] };

function window(overrides: Partial<TrailQuotaWindow> = {}): TrailQuotaWindow {
  return {
    provider: "anthropic", account: key(1), bucket: "weekly", plan: "max_20x",
    reset: T0 + 7 * DAY, first_at: T0, first_used: 0, last_at: T0 + 3 * DAY, last_used: 100, readings: 10,
    models: [{ provider: "anthropic", model: "claude-opus-5-5", calls: 10, priced_calls: 10, input: 1, cache_read: 1, cache_write: 0, output: 1, fuel: 50_000 } as never],
    priced_fuel: 50_000, calls: 10, priced_calls: 10, unbound_calls: 90,
    complete_spans: 3, complete_movement_pp: 25, complete_priced_fuel: 12_500,
    ...overrides,
  };
}
const run = (windows: TrailQuotaWindow[]): TrailQuotaWindows => ({ basis: "models.dev/2026-12-13/standard-text-v1", reset_drift_secs: 3600, windows });
function project(input: TrailQuotaWindows, previous = EMPTY_HARNESS_WINDOWS, labels = noLabels) {
  const next = assignHarnessLabels(labels, input);
  return { labels: next, dataset: mergeHarnessWindows(previous, input, next) };
}

const temps: string[] = [];
after(() => { for (const dir of temps) rmSync(dir, { recursive: true, force: true }); });
function temp() {
  const dir = mkdtempSync(join(tmpdir(), "vaportown-harness-windows-"));
  temps.push(dir);
  return dir;
}

describe("harness labels", () => {
  it("never publishes a harness key or any 64-hex string, for any key", () => {
    fc.assert(fc.property(
      fc.array(fc.record({ hex: fc.stringMatching(/^[a-f0-9]{64}$/), provider: fc.constantFrom("anthropic", "openai", "google"), offset: fc.nat(30) }),
        { minLength: 1, maxLength: 12 }),
      rows => {
        const input = run(rows.map(({ hex, provider, offset }) => window({ account: hex, provider, first_at: T0 + offset * 3600 })));
        const { dataset, labels } = project(input);
        const bytes = JSON.stringify(dataset);
        assert.doesNotMatch(bytes, HEX64);
        for (const { hex } of rows) assert.ok(!bytes.includes(hex.slice(0, 16)));
        assert.ok(labels.harnesses.every(row => /^(Claude|Codex|Antigravity) [A-Z]+$/.test(row.label)));
      }), { numRuns: 60 });
  });

  it("assigns letters per provider in first-seen order and keeps them across reruns and plan changes", () => {
    const first = run([
      window({ account: key(9), first_at: T0 + 3600 }),
      window({ account: key(2), first_at: T0 + 7200 }),
      window({ account: key(5), provider: "openai", bucket: "weekly", plan: "prolite", first_at: T0 }),
    ]);
    const { labels } = project(first);
    assert.deepEqual(labels.harnesses.map(row => row.label), ["Codex A", "Claude A", "Claude B"]);
    // A later run sees a new harness earlier in time and the Codex harness on a new plan.
    const second = run([window({ account: key(7), first_at: T0 - DAY }), window({ account: key(5), provider: "openai", plan: "promax", reset: T0 + 14 * DAY })]);
    const again = assignHarnessLabels(labels, second);
    assert.deepEqual(again.harnesses.map(row => row.label), ["Codex A", "Claude A", "Claude B", "Claude C"]);
    const dataset = mergeHarnessWindows(EMPTY_HARNESS_WINDOWS, second, again);
    assert.deepEqual(dataset.windows.map(w => [w.harness, w.plan]), [["Claude C", "Claude Ultra"], ["Codex A", "ChatGPT Pro 200"]]);
  });

  it("refuses Trail output with an unexpected field value", () => {
    assert.throws(() => parseTrailQuotaWindows({ ...run([window({ account: "someone@example.com" })]) }));
    assert.throws(() => parseTrailQuotaWindows({ ...run([window({ last_used: 120 })]) }));
  });
});

describe("full-window estimates", () => {
  it("qualify at the threshold and not below it", () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 1, max: 10_000_000 }), (pp, fuel) => {
      const { dataset } = project(run([window({ complete_movement_pp: pp, complete_priced_fuel: fuel })]));
      const [w] = dataset.windows;
      assert.equal(w!.estimate, pp >= QUALIFYING_MOVEMENT_PP ? "qualifies" : "short");
      if (pp >= QUALIFYING_MOVEMENT_PP) assert.equal(w!.estimateUsd, Math.round(fuel / pp * 100) / 100);
      else assert.equal(w!.estimateUsd, null);
    }));
    const below = project(run([window({ complete_movement_pp: QUALIFYING_MOVEMENT_PP - 0.01 })])).dataset.windows[0]!;
    assert.equal(below.estimateUsd, null);
  });

  it("refuse a model group meter that priced another model, and skip five-hour meters", () => {
    const fable = { provider: "anthropic", model: "claude-fable-5-2", calls: 5, priced_calls: 5, fuel: 40_000 };
    const opus = { provider: "anthropic", model: "claude-opus-5-5", calls: 5, priced_calls: 5, fuel: 10_000 };
    const { dataset } = project(run([
      window({ bucket: "group-fable-weekly", models: [fable, opus] as never }),
      window({ bucket: "group-fable-weekly", models: [fable] as never, reset: T0 + 14 * DAY }),
      window({ bucket: "primary", reset: T0 + 5 * 3600 }),
    ]));
    assert.deepEqual(dataset.windows.map(w => [w.meter, w.estimate]), [["fable weekly", "mixed-models"], ["fable weekly", "qualifies"]]);
  });
});

describe("merging runs", () => {
  it("keeps aged-out windows, replaces an updated one, and is stable across reruns", () => {
    const old = window({ reset: T0 + 7 * DAY, last_used: 100 });
    const open = window({ reset: T0 + 14 * DAY + 1200, first_at: T0 + 7 * DAY, last_at: T0 + 8 * DAY, last_used: 30, priced_fuel: 1000 });
    const first = project(run([old, open]));
    assert.deepEqual(first.dataset.windows.map(w => w.open), [false, true]);
    // The next run no longer reaches the old window; the open one moved on and its reset drifted.
    const later = { ...open, reset: open.reset - 1500, last_at: T0 + 14 * DAY + 600, last_used: 100, priced_fuel: 9000 };
    const second = mergeHarnessWindows(first.dataset, run([later]), first.labels);
    assert.equal(second.windows.length, 2);
    assert.deepEqual(second.windows.map(w => [w.usedEnd, w.floorUsd, w.open]), [[100, 500, false], [100, 90, false]]);
    assert.equal(second.asOf, "2026-12-21");
    const third = mergeHarnessWindows(second, run([later]), first.labels);
    assert.equal(JSON.stringify(third), JSON.stringify(second));
  });

  it("sums only overall weekly meters per week", () => {
    const { dataset } = project(run([
      window(),
      window({ bucket: "group-fable-weekly" }),
      window({ account: key(3), priced_fuel: 25_000, complete_movement_pp: 0 }),
    ]));
    assert.equal(dataset.weeks.length, 1);
    assert.deepEqual(dataset.weeks[0], {
      week: "2026-12-07", provider: "Claude", windows: 2, harnesses: 2, floorUsd: 750, movementPp: 200,
      cleanMovementPp: 25, cleanShare: 0.125, qualifying: 1, medianEstimateUsd: 500,
    });
  });
});

describe("sync-windows step", () => {
  function fixture() {
    const root = temp();
    mkdirSync(join(root, "apps/web/src/data/blog"), { recursive: true });
    return { root, labelsPath: join(temp(), "state", "harness-labels.json"), logs: [] as string[] };
  }

  it("skips without changing the dataset when Trail has no quota-windows command", () => {
    const { root, labelsPath, logs } = fixture();
    const bin = join(temp(), "trail");
    writeFileSync(bin, "#!/bin/sh\necho \"error: unrecognized subcommand 'quota-windows'\" >&2\nexit 2\n");
    chmodSync(bin, 0o755);
    const before = JSON.stringify(EMPTY_HARNESS_WINDOWS) + "\n";
    writeFileSync(join(root, HARNESS_WINDOWS_PATH), before);
    const result = syncHarnessWindows(root, { trailBin: bin, labelsPath, log: (line: string) => logs.push(line) });
    assert.equal(result.skipped, true);
    assert.equal(readFileSync(join(root, HARNESS_WINDOWS_PATH), "utf8"), before);
    assert.match(logs.join("\n"), /no quota-windows command/);
    assert.equal(existsSync(labelsPath), false);
  });

  it("fails on another Trail error instead of skipping", () => {
    const { root, labelsPath } = fixture();
    const bin = join(temp(), "trail");
    writeFileSync(bin, "#!/bin/sh\necho 'database is locked' >&2\nexit 1\n");
    chmodSync(bin, 0o755);
    assert.throws(() => syncHarnessWindows(root, { trailBin: bin, labelsPath, log: () => {} }), /status 1/);
  });

  it("writes private labels with mode 0600 and a public file with letters only", () => {
    const { root, labelsPath } = fixture();
    const trailBin = join(temp(), "trail");
    const output = join(temp(), "windows.json");
    writeFileSync(output, JSON.stringify(run([window(), window({ account: key(4), provider: "openai", plan: "promax" })])));
    writeFileSync(trailBin, `#!/bin/sh\ncat '${output}'\n`);
    chmodSync(trailBin, 0o755);
    syncHarnessWindows(root, { trailBin, labelsPath, log: () => {} });
    assert.equal(statSync(labelsPath).mode & 0o777, 0o600);
    const published = readFileSync(join(root, HARNESS_WINDOWS_PATH), "utf8");
    assert.doesNotMatch(published, HEX64);
    assert.match(readFileSync(labelsPath, "utf8"), HEX64);
    // Without the private labels, a refresh would reletter published harnesses.
    rmSync(labelsPath);
    assert.throws(() => syncHarnessWindows(root, { input: output, labelsPath, log: () => {} }), /labels/);
  });

  it("keeps the committed dataset free of harness keys", () => {
    const bytes = readFileSync(new URL("../../" + HARNESS_WINDOWS_PATH, import.meta.url), "utf8");
    assert.doesNotMatch(bytes, HEX64);
    assert.doesNotMatch(bytes, /"(account|key)"\s*:/);
  });
});
