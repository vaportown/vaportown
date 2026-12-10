// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import * as ui from "../src/index.ts";
import {
  collapseBreadcrumbItems,
  type BreadcrumbItem,
} from "../src/Breadcrumb.tsx";
import { computeProgressMetrics } from "../src/ProgressBar.tsx";
import {
  nextSegmentedIndex,
  type SegmentedOption,
} from "../src/SegmentedControl.tsx";
import { clampSkeletonLines, formatSkeletonSize } from "../src/Skeleton.tsx";
import {
  clampSplitRatio,
  normalizeSplitBounds,
  stepSplitRatio,
} from "../src/SplitView.tsx";
import { getStepperStepState } from "../src/Stepper.tsx";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, "..");
const primitivesCss = readFileSync(
  resolve(pkgRoot, "src/styles/primitives.css"),
  "utf8",
);
const pkgJson = JSON.parse(
  readFileSync(resolve(pkgRoot, "package.json"), "utf8"),
) as { exports?: Record<string, unknown> };

describe("@vaportown/ui vocab primitives exports", () => {
  it("exports all 12 new design system primitives from index.ts", () => {
    const expectedComponents = [
      "Popover",
      "Drawer",
      "BottomSheet",
      "SegmentedControl",
      "Skeleton",
      "EmptyState",
      "Breadcrumb",
      "Stepper",
      "Chip",
      "Switch",
      "ProgressBar",
      "SplitView",
    ] as const;

    for (const name of expectedComponents) {
      assert.equal(
        typeof ui[name],
        "function",
        `Expected ${name} to be exported as a component function`,
      );
    }
  });

  it("exposes ./primitives.css in package.json exports", () => {
    assert.equal(
      pkgJson.exports?.["./primitives.css"],
      "./src/styles/primitives.css",
    );
  });
});

describe("SegmentedControl roving keyboard navigation", () => {
  const options: readonly SegmentedOption[] = [
    { value: "day", label: "Day" },
    { value: "week", label: "Week", disabled: true },
    { value: "month", label: "Month" },
    { value: "year", label: "Year" },
  ];

  it("skips disabled options with ArrowRight / ArrowLeft and wraps", () => {
    assert.equal(nextSegmentedIndex(options, 0, "ArrowRight"), 2);
    assert.equal(nextSegmentedIndex(options, 2, "ArrowRight"), 3);
    assert.equal(nextSegmentedIndex(options, 3, "ArrowRight"), 0);
    assert.equal(nextSegmentedIndex(options, 2, "ArrowLeft"), 0);
    assert.equal(nextSegmentedIndex(options, 0, "ArrowLeft"), 3);
  });

  it("jumps to first and last enabled options on Home / End", () => {
    const leadingDisabled: readonly SegmentedOption[] = [
      { value: "a", label: "A", disabled: true },
      { value: "b", label: "B" },
      { value: "c", label: "C" },
      { value: "d", label: "D", disabled: true },
    ];
    assert.equal(nextSegmentedIndex(leadingDisabled, 2, "Home"), 1);
    assert.equal(nextSegmentedIndex(leadingDisabled, 1, "End"), 2);
    assert.equal(nextSegmentedIndex(leadingDisabled, 1, "Enter"), null);
  });
});

describe("Breadcrumb middle collapse helper", () => {
  const items: readonly BreadcrumbItem[] = [
    { label: "Home", href: "/" },
    { label: "Library", href: "/library" },
    { label: "Primitives", href: "/library/primitives" },
    { label: "Navigation", href: "/library/primitives/navigation" },
    { label: "Breadcrumb" },
  ];

  it("preserves all items when maxItems is omitted or >= length", () => {
    assert.equal(collapseBreadcrumbItems(items).length, 5);
    assert.equal(collapseBreadcrumbItems(items, 5).length, 5);
    assert.equal(collapseBreadcrumbItems(items, 8).length, 5);
  });

  it("collapses middle items when items.length > maxItems", () => {
    const collapsed3 = collapseBreadcrumbItems(items, 3);
    assert.equal(collapsed3.length, 3);
    assert.equal(collapsed3[0]?.kind, "item");
    assert.equal(collapsed3[1]?.kind, "ellipsis");
    if (collapsed3[1]?.kind === "ellipsis") {
      assert.equal(collapsed3[1].hiddenCount, 3);
    }
    assert.equal(collapsed3[2]?.kind, "item");
    if (collapsed3[2]?.kind === "item") {
      assert.equal(collapsed3[2].item.label, "Breadcrumb");
    }

    const collapsed4 = collapseBreadcrumbItems(items, 4);
    assert.equal(collapsed4.length, 4);
    assert.equal(collapsed4[1]?.kind, "ellipsis");
    if (collapsed4[1]?.kind === "ellipsis") {
      assert.equal(collapsed4[1].hiddenCount, 2);
    }
    if (collapsed4[2]?.kind === "item") {
      assert.equal(collapsed4[2].item.label, "Navigation");
    }
  });
});

describe("Stepper state helper", () => {
  it("classifies completed, current, and upcoming steps", () => {
    assert.equal(getStepperStepState(0, 1), "completed");
    assert.equal(getStepperStepState(1, 1), "current");
    assert.equal(getStepperStepState(2, 1), "upcoming");
  });
});

describe("Skeleton sizing and line count helpers", () => {
  it("formats numeric dimensions in px and passes strings through", () => {
    assert.equal(formatSkeletonSize(120), "120px");
    assert.equal(formatSkeletonSize("50%"), "50%");
    assert.equal(formatSkeletonSize(undefined), undefined);
  });

  it("clamps lines to at least 1", () => {
    assert.equal(clampSkeletonLines(undefined), 1);
    assert.equal(clampSkeletonLines(0), 1);
    assert.equal(clampSkeletonLines(-4), 1);
    assert.equal(clampSkeletonLines(3.8), 3);
  });
});

describe("ProgressBar metrics helper", () => {
  it("clamps determinate values into [0, max] and computes rounded percent", () => {
    assert.deepEqual(computeProgressMetrics(25, 100, false), {
      max: 100,
      value: 25,
      percent: 25,
      indeterminate: false,
    });
    assert.deepEqual(computeProgressMetrics(-10, 100, false), {
      max: 100,
      value: 0,
      percent: 0,
      indeterminate: false,
    });
    assert.deepEqual(computeProgressMetrics(240, 200, false), {
      max: 200,
      value: 200,
      percent: 100,
      indeterminate: false,
    });
  });

  it("marks missing, non-finite, or explicitly indeterminate progress as indeterminate", () => {
    const implicit = computeProgressMetrics(undefined, 100, false);
    assert.equal(implicit.indeterminate, true);
    assert.equal(implicit.value, undefined);

    const explicit = computeProgressMetrics(40, 100, true);
    assert.equal(explicit.indeterminate, true);
    assert.equal(explicit.value, undefined);

    const badMax = computeProgressMetrics(5, 0, false);
    assert.equal(badMax.max, 100);
    assert.equal(badMax.percent, 5);
  });
});

describe("SplitView clamping and keyboard step helpers", () => {
  it("normalizes and clamps ratios within [minRatio, maxRatio]", () => {
    assert.deepEqual(normalizeSplitBounds(0.2, 0.8), [0.2, 0.8]);
    assert.deepEqual(normalizeSplitBounds(0.7, 0.3), [0.7, 0.7]);
    assert.equal(clampSplitRatio(0.05, 0.2, 0.8), 0.2);
    assert.equal(clampSplitRatio(0.95, 0.2, 0.8), 0.8);
    assert.equal(clampSplitRatio(Number.NaN, 0.2, 0.8), 0.5);
  });

  it("steps ratio with ArrowLeft, ArrowRight, Home, and End", () => {
    assert.equal(stepSplitRatio(0.5, "ArrowLeft", 0.2, 0.8, 0.05), 0.45);
    assert.equal(stepSplitRatio(0.5, "ArrowRight", 0.2, 0.8, 0.05), 0.55);
    assert.equal(stepSplitRatio(0.21, "ArrowLeft", 0.2, 0.8, 0.05), 0.2);
    assert.equal(stepSplitRatio(0.5, "Home", 0.2, 0.8, 0.05), 0.2);
    assert.equal(stepSplitRatio(0.5, "End", 0.2, 0.8, 0.05), 0.8);
    assert.equal(stepSplitRatio(0.5, "Tab", 0.2, 0.8, 0.05), null);
  });
});

describe("primitives.css foundation contract", () => {
  it("contains no hardcoded light-ink RGBA or raw hex colors", () => {
    assert.equal(
      /rgba\(\s*242\s*,\s*242\s*,\s*240/i.test(primitivesCss),
      false,
      "primitives.css must not hardcode light-ink rgba(242, 242, 240, ...)",
    );
    assert.equal(
      /rgba\(\s*255\s*,\s*255\s*,\s*255/i.test(primitivesCss),
      false,
      "primitives.css must not hardcode white rgba(255, 255, 255, ...)",
    );
    assert.equal(
      /#[0-9a-f]{3,8}\b/i.test(primitivesCss),
      false,
      "primitives.css must use semantic CSS custom properties instead of raw hex colors",
    );
  });

  it("defines surface overrides for .t-paper/.t-light and .t-dark/.t-black", () => {
    assert.match(primitivesCss, /\.t-paper,\s*\n?\.t-light\s*\{/);
    assert.match(primitivesCss, /\.t-dark,\s*\n?\.t-black\s*\{/);
    assert.match(primitivesCss, /var\(--paper\)/);
    assert.match(primitivesCss, /var\(--ink-dark\)/);
    assert.match(primitivesCss, /var\(--ink-light\)/);
    assert.match(primitivesCss, /var\(--accent\)/);
    assert.match(primitivesCss, /var\(--accent-ink\)/);
  });

  it("enforces focus-visible, reduced-motion, safe-area, tabular-nums, and min-width: 0", () => {
    assert.match(primitivesCss, /outline:\s*2px solid var\(--accent\)/);
    assert.match(primitivesCss, /outline-offset:\s*2px/);
    assert.match(primitivesCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.match(primitivesCss, /env\(safe-area-inset-bottom/);
    assert.match(primitivesCss, /font-variant-numeric:\s*tabular-nums/);
    assert.match(primitivesCss, /\.ui-prim-split-pane\s*\{[^}]*min-width:\s*0/s);
  });
});
