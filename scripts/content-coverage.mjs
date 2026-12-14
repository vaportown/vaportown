// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

// Cumulus reports renames, deletions, and withdrawn paths together. A site
// source file that keeps its Git name must stay eligible for review.
export function retainedPaths(report, base, index) {
  assert.equal(report.version, 1);
  assert.equal(report.base, base);
  assert.ok(Array.isArray(report.gaps) && Array.isArray(report.unregistered));
  assert.ok(report.unregistered.every((file) => typeof file === "string" && file.length > 0 && !file.includes("\0")));
  if (report.unregistered.length === 0) return [];
  const names = index();
  assert.ok(names === "" || names.endsWith("\0"), "Incomplete Git index");
  const tracked = new Set(names.split("\0"));
  return report.unregistered.filter((file) => tracked.has(file));
}

export function compareSources(root, binary, base) {
  assert.match(base, /^[a-f0-9]{40}$/, "Use the full pull request base commit.");
  // Use the checkout's own index, including staged renames. Ignore a
  // caller's temporary index and repository overrides, as Cumulus does.
  const opts = {
    cwd: root, maxBuffer: 32 * 1024 * 1024,
    env: {
      PATH: process.env.PATH, LC_ALL: "C", GIT_NO_LAZY_FETCH: "1",
      GIT_NO_REPLACE_OBJECTS: "1", GIT_TERMINAL_PROMPT: "0", GIT_ALLOW_PROTOCOL: "",
    },
  };
  const decode = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const report = JSON.parse(decode.decode(execFileSync(binary, ["coverage", "--since", base, "--json"], opts)));
  const retained = retainedPaths(report, base, () =>
    decode.decode(execFileSync("git", ["ls-files", "--cached", "-z"], opts)));
  return { ...report, retained };
}

if (import.meta.main) {
  try {
    const result = compareSources(resolve(import.meta.dirname, ".."), "cumulus", process.argv[2]);
    const { currentDocuments, unregistered, gaps, retained } = result;
    console.log("Compared source documents", currentDocuments, "Possible gaps", gaps.length);
    for (const file of unregistered.slice(0, 20)) console.log("Outside registry", JSON.stringify(file));
    for (const gap of gaps.slice(0, 20)) console.error("Check both passages", JSON.stringify(gap));
    for (const file of retained.slice(0, 20)) console.error("Restore tracked document", JSON.stringify(file));
    if (gaps.length || retained.length) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
