// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Publish per-harness quota windows from `trail quota-windows`.
//
// Trail keys each harness by a SHA-256 of its provider login. The keys and the
// letters they map to stay in private state outside the repository. Only the
// letters reach the committed dataset.

import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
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
import { resolveTrailCommand } from "./buildlog-trail.mjs";

export const HARNESS_WINDOWS_PATH = "apps/web/src/data/blog/harness-windows.json";
// Re-read two weeks before the newest published window so open windows close.
const OVERLAP_SECS = 14 * 86_400;

export function defaultLabelsPath(env = process.env) {
  if (env.VAPORTOWN_HARNESS_LABELS) return resolve(env.VAPORTOWN_HARNESS_LABELS);
  const state = env.XDG_STATE_HOME ? resolve(env.XDG_STATE_HOME) : join(homedir(), ".local", "state");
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
  if (result.status === 2) return null;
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
 *   labelsPath Private label table (default: $XDG_STATE_HOME/vaportown/buildlog/harness-labels.json)
 *   log        Logger
 */
export function syncHarnessWindows(root, { trailBin, input, since, labelsPath = defaultLabelsPath(), log = console.log, env = process.env } = {}) {
  const destination = join(root, HARNESS_WINDOWS_PATH);
  const previous = existsSync(destination)
    ? parseHarnessWindowsDataset(JSON.parse(readFileSync(destination, "utf8")))
    : EMPTY_HARNESS_WINDOWS;
  const labels = readLabels(labelsPath);
  if (previous.windows.length && !labels.harnesses.length) {
    throw new Error(`The private harness labels at ${labelsPath} are missing, but the dataset already has published windows. ` +
      "Restore the label file before refreshing so each harness keeps its letter.");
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
  if (nextLabels.harnesses.length !== labels.harnesses.length) writeLabels(labelsPath, nextLabels);
  const dataset = mergeHarnessWindows(previous, raw, nextLabels);
  const bytes = JSON.stringify(dataset, null, 2) + "\n";
  if (!existsSync(destination) || readFileSync(destination, "utf8") !== bytes) {
    mkdirSync(dirname(destination), { recursive: true });
    writeAtomic(destination, bytes, 0o644);
  }
  const qualifying = dataset.windows.filter(w => w.estimateUsd !== null).length;
  log(`Harness windows: ${dataset.windows.length} published (${qualifying} with a full-window estimate), as of ${dataset.asOf ?? "no data"}.`);
  return { skipped: false, dataset };
}
