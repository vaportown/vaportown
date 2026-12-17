// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { REQUIRED_DISABLED_FEATURES } from "@vaportown/vlint";

// vlint 0.10 also reports a busy page for pending requests, navigation, and
// screenshots. Only the inspection deadline (60 s + 3 s for images) qualifies.
const inspectionTimeout = {
  kind: "busy", where: "", selector: "",
  message: "The page stopped answering: vlint's checks on it did not finish within 63s, so the look stopped there.",
};

function complete(report, expected, origin) {
  const receipt = report?.receipt;
  return report?.origin === origin && typeof report.live === "boolean" &&
    Array.isArray(report.notes) && expected.length > 0 &&
    Array.isArray(report.skipped) && report.skipped.length === 0 &&
    receipt?.muted === true && Array.isArray(receipt.disabledFeatures) &&
    REQUIRED_DISABLED_FEATURES.every(feature => receipt.disabledFeatures.includes(feature)) &&
    [receipt.executable, receipt.version, receipt.playwright].every(s => typeof s === "string" && s.length) &&
    Array.isArray(report.looks) && report.looks.length === expected.length &&
    report.looks.every((look, index) => {
      const { state, view, viewport, status } = expected[index];
      return look?.state === state && look.view === view && look.status === status &&
        isDeepStrictEqual(look.viewport, viewport) &&
        typeof look.url === "string" && look.url.startsWith(origin + "/") && Array.isArray(look.findings) &&
        Array.isArray(look.notes) && look.notes.every(note => typeof note === "string" &&
          !note.startsWith("The page could not be inspected:")) &&
        typeof look.picture === "string" && look.picture.length &&
        (look.findings.length || (typeof look.fullPicture === "string" && look.fullPicture.length));
    });
}

export function checkBatch({ states, jobs, url }, run = spawnSync, log = console.log) {
  const origin = new URL(url).origin;
  const plan = states.flatMap(state => state.views.map(view => ({
    state: state.name, view: view.name, status: state.status ?? 200,
    viewport: { width: view.width, height: view.height },
  })));
  function check(expected, concurrency, args) {
    const result = run("npx", [
      "--no-install", "vlint", "check", "--json", "--jobs", concurrency, "--url", url, ...args,
    ], { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (result.error || result.signal || ![0, 1].includes(result.status)) {
      log(`vlint stopped. ${result.error ?? result.signal ?? "Exit " + result.status}`);
      return null;
    }
    let report;
    try {
      report = JSON.parse(result.stdout);
    } catch {
      log("vlint did not return a JSON report.");
      return null;
    }
    // Retain findings, notes, and browser identity without dumping DOM outlines or request bodies.
    const { looks, receipt, notes, skipped } = report ?? {};
    log(`vlint check · ${looks?.length} views · ${origin} · ` + JSON.stringify({ receipt, notes, skipped }));
    if (Array.isArray(looks)) for (const look of looks) {
      if (look?.findings?.length || look?.notes?.length) {
        const { state, view, url, findings, notes } = look;
        log(JSON.stringify({ state, view, url, findings, notes }));
      }
    }
    if (!complete(report, expected, origin) || report.ok !== (result.status === 0)) {
      log("Incomplete or inconsistent vlint report.");
      return null;
    }
    return report;
  }

  const first = check(plan, jobs, states.map(s => s.name));
  if (!first) return 1;
  const failures = first.looks.filter(look => look.findings.length);
  if (first.ok) return failures.length ? 1 : 0;
  if (first.live || !failures.length || failures.length > 2) return 1;
  if (failures.length === 2) {
    // The two phone themes share one viewport. A stall across pages or
    // viewport sizes needs investigation, even if the message is identical.
    const [a, b] = failures;
    if (a.state !== b.state || a.url !== b.url || !isDeepStrictEqual(a.viewport, b.viewport) ||
        !isDeepStrictEqual([a.view, b.view].sort(), ["phone", "phone.dark"])) return 1;
  }
  if (failures.some(look => !isDeepStrictEqual(look.findings, [inspectionTimeout]) ||
      look.fullPicture !== null || !Number.isFinite(look.ms) || look.ms < 63000)) return 1;
  for (const failed of failures) {
    const { state, view } = failed;
    log(`::warning::vlint could not finish inspecting ${state} at ${view}. Retrying that view once in a fresh browser.`);
    const retry = check([failed], "1", ["--at", view, state]);
    if (!retry?.ok || retry.live || retry.looks[0].findings.length) return 1;
    if (retry.looks[0].url !== failed.url || !isDeepStrictEqual(retry.receipt, first.receipt)) {
      log("The vlint retry used a different page or browser.");
      return 1;
    }
  }
  return 0;
}
