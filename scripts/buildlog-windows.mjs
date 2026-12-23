// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Publish per-harness quota windows from `trail quota-windows`.
//
// Trail keys each harness by a SHA-256 of its provider login. The keys and the
// letters they map to stay in private state outside the repository. Only the
// letters reach the committed dataset.

import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  EMPTY_HARNESS_WINDOWS,
  HARNESS_LABELS_SCHEMA,
  assignHarnessLabels,
  mergeHarnessWindows,
  parseHarnessLabels,
  parseHarnessWindowsDataset,
  parseTrailQuotaWindows,
} from "../packages/domain/src/harness-windows.ts";

function resolveTrailCommand(explicitBin, { env = process.env } = {}) {
  if (explicitBin && typeof explicitBin === "object" && typeof explicitBin.command === "string") {
    return { command: explicitBin.command, argsPrefix: explicitBin.argsPrefix ?? [] };
  }
  if (typeof explicitBin === "string" && explicitBin.length > 0) {
    return { command: explicitBin, argsPrefix: [] };
  }
  for (const [command, argsPrefix] of [["vapor", ["trail"]], ["vapor-trail", []]]) {
    try {
      execFileSync(command, [...argsPrefix, "--version"], { env, stdio: "ignore" });
      return { command, argsPrefix };
    } catch {
      // Try next candidate.
    }
  }
  return { command: "trail", argsPrefix: [] };
}

export const HARNESS_WINDOWS_PATH = "apps/web/src/data/blog/harness-windows.json";
// Re-read two weeks before the newest published window so open windows close.
const OVERLAP_SECS = 14 * 86_400;

/**
 * The shared label file, or null for a trial run: one that reads a database
 * copy (TRAIL_DB) or saved output (--input) without naming a label file. A
 * trial uses fresh scratch files so it can't change the shared letters or the
 * published dataset. VAPORTOWN_HARNESS_LABELS names the shared file.
 */
export function defaultLabelsPath(env = process.env, { input } = {}) {
  if (env.VAPORTOWN_HARNESS_LABELS) return resolve(env.VAPORTOWN_HARNESS_LABELS);
  if (input || env.TRAIL_DB) return null;
  const home = env.HOME ? resolve(env.HOME) : homedir();
  const state = env.XDG_STATE_HOME ? resolve(env.XDG_STATE_HOME) : join(home, ".local", "state");
  return join(state, "vaportown", "buildlog", "harness-labels.json");
}

function writeAtomic(path, bytes, mode) {
  const temp = path + ".tmp-" + process.pid;
  writeFileSync(temp, bytes, { mode });
  chmodSync(temp, mode);
  renameSync(temp, path);
}

function readLabels(path) {
  if (!existsSync(path)) return { schema: HARNESS_LABELS_SCHEMA, harnesses: [] };
  return parseHarnessLabels(JSON.parse(readFileSync(path, "utf8")));
}

function writeLabels(path, labels) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeAtomic(path, JSON.stringify(labels, null, 2) + "\n", 0o600);
}

/**
 * Run Trail and return its parsed output, or null when the installed Trail has
 * no quota-windows command. A usage error (exit 2) means an older Trail.
 */
export function runTrailQuotaWindows(trail, since, env = process.env) {
  const args = [...trail.argsPrefix, "quota-windows", ...(since === undefined ? [] : ["--since", String(since)])];
  const result = spawnSync(trail.command, args, { env, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  if (result.error) throw new Error(`Could not run ${trail.command}: ${result.error.message}`);
  // Exit 2 is any usage error. Skip only when the subcommand itself is unknown.
  if (result.status === 2 && /unrecognized subcommand|unknown (?:sub)?command|invalid choice/i.test(result.stderr || "")) return null;
  if (result.status !== 0) {
    throw new Error(`trail quota-windows exited with status ${result.status}: ${(result.stderr || "").trim().split("\n")[0] ?? ""}`);
  }
  return parseTrailQuotaWindows(JSON.parse(result.stdout));
}

/**
 * Refresh the public dataset. Options:
 *   trailBin   Trail command or { command, argsPrefix } (default: vapor trail, vapor-trail, trail)
 *   input      Path to a saved `trail quota-windows` JSON instead of running Trail
 *   since      Unix seconds for --since (default: two weeks before the newest published window)
 *   labelsPath Private label table (default: $XDG_STATE_HOME/vaportown/buildlog/harness-labels.json;
 *              a trial with TRAIL_DB or input and no labels uses scratch files instead)
 *   log        Logger
 */
export function syncHarnessWindows(root, { trailBin, input, since, labelsPath, log = console.log, env = process.env } = {}) {
  if (since !== undefined && (!Number.isSafeInteger(since) || since < 0)) throw new Error("--since takes a Unix time in whole seconds.");
  labelsPath ??= defaultLabelsPath(env, { input });
  const trial = labelsPath === null;
  const scratch = trial ? mkdtempSync(join(tmpdir(), "vaportown-harness-trial-")) : null;
  if (trial) labelsPath = join(scratch, "harness-labels.json");
  const destination = trial ? join(scratch, "harness-windows.json") : join(root, HARNESS_WINDOWS_PATH);
  const published = join(root, HARNESS_WINDOWS_PATH);
  const previous = !trial && existsSync(published)
    ? parseHarnessWindowsDataset(JSON.parse(readFileSync(published, "utf8")))
    : EMPTY_HARNESS_WINDOWS;
  const labels = readLabels(labelsPath);
  // Check the file as read, before any letter is assigned or saved: a stale
  // file would otherwise hand a published letter to a different harness.
  const known = new Set(labels.harnesses.map(row => row.label));
  const missing = [...new Set(previous.windows.map(w => w.harness))].filter(label => !known.has(label));
  if (missing.length) {
    throw new Error(`The private harness labels at ${labelsPath} lack ${missing.length} published harness(es). ` +
      "Restore the full label file before refreshing so each harness keeps its letter.");
  }
  let raw;
  if (input) {
    raw = parseTrailQuotaWindows(JSON.parse(readFileSync(input, "utf8")));
  } else {
    const start = since ?? (previous.asOf ? Math.floor(Date.parse(previous.asOf + "T00:00:00Z") / 1000) - OVERLAP_SECS : undefined);
    raw = runTrailQuotaWindows(resolveTrailCommand(trailBin, { env }), start, env);
    if (raw === null) {
      log("Skipped harness windows: the installed Trail has no quota-windows command. The published dataset is unchanged.");
      return { skipped: true, dataset: previous };
    }
  }
  const nextLabels = assignHarnessLabels(labels, raw);
  const dataset = mergeHarnessWindows(previous, raw, nextLabels);
  if (nextLabels.harnesses.length !== labels.harnesses.length) writeLabels(labelsPath, nextLabels);
  const bytes = JSON.stringify(dataset, null, 2) + "\n";
  if (!existsSync(destination) || readFileSync(destination, "utf8") !== bytes) {
    mkdirSync(dirname(destination), { recursive: true });
    writeAtomic(destination, bytes, 0o644);
  }
  const qualifying = dataset.windows.filter(w => w.estimateUsd !== null).length;
  log(`Harness windows: ${dataset.windows.length} ${trial ? "in a trial" : "published"} (${qualifying} with a full-window estimate), as of ${dataset.asOf ?? "no data"}.` +
    (trial ? ` Trial files: ${scratch}. Pass --labels to refresh the published dataset.` : ""));
  return { skipped: false, dataset, trial, output: destination, labelsPath };
}
