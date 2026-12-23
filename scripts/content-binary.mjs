// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

// scripts/content-pins.mjs has the commit of this release.
export const CUMULUS_VERSION = "0.18.2";

const run = promisify(execFile);

export async function verifyPinnedBinary(binary) {
  const version = (await run(binary, ["--version"])).stdout.trim();
  assert.equal(version, CUMULUS_VERSION, "Install the Cumulus release listed in the site");
  return version;
}

// Projection replaces the version, removes targets, and would silently lose
// duplicate JSON keys. Check the exact bytes we parse with the native reader.
// Inventory needs neither documents nor evidence files.
export function readReferenceConfig(binary, path) {
  const dir = mkdtempSync(join(tmpdir(), "cumulus-registry-"));
  try {
    const raw = readFileSync(path);
    writeFileSync(join(dir, "cumulus.json"), raw);
    const result = spawnSync(binary, ["references", "--json"], {
      cwd: dir, encoding: "utf8", stdio: ["ignore", "ignore", "pipe"],
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr.trim() || "Cumulus refused the source registry.");
    return JSON.parse(raw.toString("utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
