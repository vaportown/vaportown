// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Measure the files in the release ZIP without installing or launching the app.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function unpackedBytes(listing) {
  const match = listing.trimEnd().match(/\n\s*(\d+)\s+\d+\s+files?$/);
  const bytes = Number(match?.[1]);
  assert.ok(Number.isSafeInteger(bytes) && bytes > 0, "Missing uncompressed byte total from unzip -l");
  return bytes;
}

export function archiveRelease(registry, snapshot) {
  assert.match(snapshot.version, /^\d+\.\d+\.\d+$/);
  const repo = "vaportown/vapor-browser";
  const tag = "v" + snapshot.version;
  const asset = "VaporBrowser-" + snapshot.version + "-macos.zip";
  const source = registry.claims["browser.archive"].sources[0];
  assert.equal(source.url, "https://github.com/" + repo + "/releases/download/" + tag + "/" + asset);
  return { repo, tag, asset };
}

if (import.meta.main) {
  const read = (path) => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
  const snapshot = read("apps/web/src/data/browser-archive.json");
  const { repo, tag, asset } = archiveRelease(read("cumulus.json"), snapshot);
  const cwd = mkdtempSync(join(tmpdir(), "browser-archive-"));
  const run = (program, ...args) => execFileSync(program, args, { cwd, encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
  try {
    run("gh", "release", "download", tag, "--repo", repo, "--pattern", asset);
    run("gh", "release", "verify-asset", tag, asset, "--repo", repo);
    const bytes = readFileSync(join(cwd, asset));
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const measured = unpackedBytes(run("unzip", "-l", asset));
    console.log(asset, { sha256, unpackedBytes: measured });
    assert.equal(sha256, snapshot.sha256);
    assert.equal(measured, snapshot.unpackedBytes);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
