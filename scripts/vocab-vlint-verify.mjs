#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Executable vlint visual-lint proof harness for vapor.town/vocab.
 *
 * Against a built loopback server (`VAPOR_URL=http://127.0.0.1:PORT`):
 *   1. Verifies canonical /vocab pages pass `vlint look` with zero findings in Fixed mode.
 *   2. Verifies /vocab/defects/*?state=broken live specimens actually trigger the
 *      documented vlint finding kinds in Chromium (`page-scroll`, `cut-off`,
 *      `spill`, `overlap`, `contrast`, `small-target`, `covered`, `no-name`, `combobox`, `image`).
 */
import { execFileSync } from "node:child_process";

const baseUrl = (process.env.VAPOR_URL ?? "").replace(/\/+$/, "");
if (!baseUrl) {
  console.error("vocab-vlint-verify: set VAPOR_URL=http://127.0.0.1:PORT");
  process.exit(2);
}

const FIXED_CHECKS = [
  { path: "/vocab", views: "desktop,phone,phone.dark,narrow" },
  { path: "/vocab/segmented-control", views: "desktop,phone" },
  { path: "/vocab/compare/popover-vs-tooltip", views: "desktop,phone" },
  { path: "/vocab/defects/horizontal-overflow", views: "desktop,phone" },
  { path: "/vocab/skill", views: "desktop,phone" },
];

const BROKEN_PROOF_CASES = [
  { path: "/vocab/defects/horizontal-overflow?state=broken", view: "phone", expectedKind: "page-scroll" },
  { path: "/vocab/defects/text-clipping?state=broken", view: "desktop", expectedKind: "cut-off" },
  { path: "/vocab/defects/flex-blowout?state=broken", view: "desktop", expectedKind: "spill" },
  { path: "/vocab/defects/element-overlap?state=broken", view: "desktop", expectedKind: "overlap" },
  { path: "/vocab/defects/low-contrast-surface?state=broken", view: "desktop", expectedKind: "contrast" },
  { path: "/vocab/defects/cramped-touch-target?state=broken", view: "phone", expectedKind: "small-target" },
  { path: "/vocab/defects/occluded-control?state=broken", view: "desktop", expectedKind: "covered" },
  { path: "/vocab/defects/missing-accessible-name?state=broken", view: "desktop", expectedKind: "no-name" },
  { path: "/vocab/defects/broken-combobox-popup?state=broken", view: "desktop", expectedKind: "combobox" },
  { path: "/vocab/defects/stretched-image?state=broken", view: "desktop", expectedKind: "image" },
];

function runVlintLook(url, views) {
  try {
    const out = execFileSync(
      "npx",
      ["--no-install", "vlint", "look", url, "--at", views, "--json"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    return { status: 0, json: JSON.parse(out) };
  } catch (err) {
    const stdout = String(err.stdout ?? "");
    try {
      return { status: err.status ?? 1, json: JSON.parse(stdout) };
    } catch {
      return { status: err.status ?? 1, json: null, stderr: String(err.stderr ?? err.message) };
    }
  }
}

function collectFindingKinds(payload) {
  const kinds = new Set();
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (typeof node.kind === "string" && typeof node.message === "string") {
      kinds.add(node.kind);
    }
    for (const val of Object.values(node)) visit(val);
  };
  visit(payload);
  return Array.from(kinds);
}

let failures = 0;

console.log("=== 1. Fixed /vocab pages (must pass with 0 findings) ===");
for (const check of [
  ...FIXED_CHECKS,
  ...BROKEN_PROOF_CASES.map(({ path, view }) => ({ path: path.split("?")[0], views: view }))
    .filter((fixed) => !FIXED_CHECKS.some((check) => check.path === fixed.path && check.views.split(",").includes(fixed.views))),
]) {
  const res = runVlintLook(`${baseUrl}${check.path}`, check.views);
  const kinds = collectFindingKinds(res.json);
  if (res.status !== 0 || !res.json || kinds.length > 0) {
    console.error(`FAIL fixed ${check.path} (${check.views}): exit=${res.status} kinds=${kinds.join(",") || res.stderr}`);
    failures += 1;
  } else {
    console.log(`PASS fixed ${check.path} (${check.views}): 0 findings`);
  }
}

console.log("\n=== 2. Broken /vocab/defects/* specimens (must trigger documented vlint findings) ===");
for (const tc of BROKEN_PROOF_CASES) {
  const res = runVlintLook(`${baseUrl}${tc.path}`, tc.view);
  const kinds = collectFindingKinds(res.json);
  if (!kinds.includes(tc.expectedKind)) {
    console.error(`FAIL broken ${tc.path} (${tc.view}): expected "${tc.expectedKind}", got [${kinds.join(", ")}]`);
    failures += 1;
  } else {
    console.log(`PASS broken ${tc.path} (${tc.view}): caught "${tc.expectedKind}"`);
  }
}

if (failures > 0) {
  console.error(`\nvocab-vlint-verify: ${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nvocab-vlint-verify: all fixed and broken vlint checks passed.");
