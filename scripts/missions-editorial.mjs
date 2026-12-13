#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Provision, inspect, and signal the standing Vapor Missions that construct
 * and maintain vapor.town/buildlog and vapor.town/vision on vapord.
 *
 * Usage:
 *   node scripts/missions-editorial.mjs status
 *   node scripts/missions-editorial.mjs setup [--cwd <repo-path>]
 *   node scripts/missions-editorial.mjs signal <buildlog|vision> [event-id]
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const MANIFESTO_PATH = resolve(ROOT, "vision/manifesto.json");

function loadMissionSpecs() {
  const manifesto = JSON.parse(readFileSync(MANIFESTO_PATH, "utf8"));
  return manifesto.missionSubstrate ?? [];
}

function runVapor(args, stdinText) {
  return execFileSync("vapor", args, {
    encoding: "utf8",
    input: stdinText,
    stdio: [stdinText !== undefined ? "pipe" : "ignore", "pipe", "pipe"],
  }).trim();
}

function listExistingMissions() {
  const raw = runVapor(["mission", "list", "--json"]);
  const parsed = JSON.parse(raw);
  const byId = new Map();
  for (const m of parsed.missions ?? []) {
    byId.set(m.id, m);
  }
  return { host: parsed.host, byId };
}

function buildInstructions(spec) {
  const stageLines = spec.stages
    .map(({ step, verification, command }) => `${step}\n${verification}\n\`${command}\``)
    .join("\n\n");
  return [
    spec.summary,
    "",
    "Follow the editorial playbook in the repository (`buildlog/EDITORIAL.md` for `/buildlog`, `vision/EDITORIAL.md` for `/vision`).",
    stageLines,
    "",
    `Forum rule: ${spec.forumEscalation}`,
  ].join("\n");
}

function cmdStatus() {
  const specs = loadMissionSpecs();
  let doctor;
  try {
    doctor = JSON.parse(runVapor(["doctor", "--json"]));
  } catch (err) {
    console.error(`vapor doctor unavailable: ${err.message}`);
    process.exit(1);
  }
  const { host, byId } = listExistingMissions();
  console.log(`vapord: ${doctor.vapord?.status ?? "unknown"} (v${doctor.vapord?.version ?? "?"}) on host ${host}`);
  for (const spec of specs) {
    const live = byId.get(spec.missionId);
    if (!live) {
      console.log(`  [unregistered] ${spec.missionId} (${spec.targetRoute}) -> run: npm run missions:editorial -- setup`);
    } else {
      const balanceFuel = Number(live.balance_microfuel ?? 0) / 1_000_000;
      const wakeDesc =
        live.brief?.wake?.kind === "event"
          ? `event:${live.brief.wake.key}`
          : live.brief?.wake?.kind ?? "manual";
      console.log(
        `  [${live.status}] ${spec.missionId} (${spec.targetRoute}) · rev=${live.revision} · class=${live.brief?.work_class} · balance=${balanceFuel} fuel · wake=${wakeDesc}`,
      );
    }
  }
}

function resolveCanonicalCwd(args) {
  const idx = args.indexOf("--cwd");
  if (idx >= 0 && args[idx + 1]) return resolve(args[idx + 1]);
  try {
    const commonGitDir = execFileSync("git", ["-C", ROOT, "rev-parse", "--git-common-dir"], {
      encoding: "utf8",
    }).trim();
    const absGitDir = resolve(ROOT, commonGitDir);
    if (absGitDir.endsWith("/.git")) {
      return dirname(absGitDir);
    }
  } catch {
    // Fall back to current checkout root.
  }
  return ROOT;
}

function cmdSetup(args) {
  const targetCwd = resolveCanonicalCwd(args);
  const specs = loadMissionSpecs();
  const { byId } = listExistingMissions();

  for (const spec of specs) {
    const instructions = buildInstructions(spec);
    const existing = byId.get(spec.missionId);
    if (!existing) {
      runVapor([
        "mission",
        "create",
        spec.missionId,
        instructions,
        "--title",
        spec.title,
        "--project",
        "vaportown",
        "--cwd",
        targetCwd,
        "--class",
        spec.workClass,
        "--daily-fuel",
        String(spec.dailyFuel),
        "--capacity",
        String(spec.capacityFuel),
        "--estimate",
        String(spec.estimateFuel),
        "--event",
        spec.wakeEventKey,
      ]);
      console.log(`  [created] ${spec.missionId} (${spec.targetRoute}) -> cwd=${targetCwd}`);
    } else {
      const current = JSON.parse(runVapor(["mission", "show", spec.missionId, "--json"]));
      const nextBrief = {
        ...current.brief,
        title: spec.title,
        project: "vaportown",
        cwd: targetCwd,
        instructions,
        work_class: spec.workClass,
        daily_microfuel: spec.dailyFuel * 1_000_000,
        capacity_microfuel: spec.capacityFuel * 1_000_000,
        estimate_microfuel: spec.estimateFuel * 1_000_000,
        wake: {
          kind: "event",
          key: spec.wakeEventKey,
        },
      };
      runVapor(["mission", "edit", spec.missionId, "--brief-stdin"], `${JSON.stringify(nextBrief)}\n`);
      console.log(`  [updated] ${spec.missionId} (${spec.targetRoute}) -> rev=${current.revision + 1}`);
    }
  }
  cmdStatus();
}

function cmdSignal(args) {
  const target = args[0];
  const eventId = args[1] ?? `manual-${new Date().toISOString().slice(0, 16)}`;
  const specs = loadMissionSpecs();
  const spec = specs.find(
    (s) => s.missionId === target || s.targetRoute === `/${target}` || s.missionId === `vaportown-${target}`,
  );
  if (!spec) {
    console.error(`Unknown editorial mission target "${target ?? ""}". Expected: buildlog | vision`);
    process.exit(1);
  }
  runVapor(["mission", "signal", spec.missionId, spec.wakeEventKey, eventId]);
  console.log(`Signaled ${spec.missionId} (${spec.wakeEventKey} = ${eventId}).`);
}

const [, , subcommand = "status", ...rest] = process.argv;
switch (subcommand) {
  case "status":
    cmdStatus();
    break;
  case "setup":
    cmdSetup(rest);
    break;
  case "signal":
    cmdSignal(rest);
    break;
  default:
    console.error(`Unknown subcommand "${subcommand}". Expected: status | setup | signal`);
    process.exit(1);
}
