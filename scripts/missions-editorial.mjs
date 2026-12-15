#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Provision, inspect, and signal the standing Vapor Missions that construct
 * and maintain vapor.town/buildlog, vapor.town/vision, and vapor.town/news on vapord.
 *
 * Usage:
 *   node scripts/missions-editorial.mjs status
 *   node scripts/missions-editorial.mjs setup [--cwd <repo-path>] [--only <mission-id>]
 *   node scripts/missions-editorial.mjs signal <buildlog|vision|news> [event-id]
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const MANIFESTO_PATH = resolve(ROOT, "vision/manifesto.json");
const NEWS_MISSION_PATH = resolve(ROOT, "news/mission.json");

function loadMissionSpecs() {
  const manifesto = JSON.parse(readFileSync(MANIFESTO_PATH, "utf8"));
  const specs = [...(manifesto.missionSubstrate ?? [])];
  if (existsSync(NEWS_MISSION_PATH)) {
    specs.push(JSON.parse(readFileSync(NEWS_MISSION_PATH, "utf8")));
  }
  return specs;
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

function buildInstructions(spec, targetCwd) {
  const stageLines = spec.stages
    .map(({ step, verification, command }) => `${step}\n${verification}\n\`${command}\``)
    .join("\n\n");
  const workspaceRule =
    spec.missionId === "vaportown-news"
      ? `Workspace rule: Never modify ${targetCwd} directly (it may hold another branch or uncommitted work). Start every pass by creating a clean temporary git worktree off origin/main (for example \`git fetch origin && git worktree add -b chore/news-$(date -u +%Y%m%d%H%M) /tmp/vaportown-news-$$ origin/main\`), verify \`scripts/news.mjs\` exists on origin/main (checkpoint immediately if the initial /news pull request has not merged yet), run \`bun install --frozen-lockfile --ignore-scripts\`, run the pipeline there, open a PR, land via \`vapor land\`, and remove the worktree when done. If nothing new qualifies for publication, checkpoint immediately without opening a PR.\n\n`
      : "";
  return [
    `${workspaceRule}${spec.summary}`,
    "",
    "Follow the editorial playbook in the repository (`buildlog/EDITORIAL.md` for `/buildlog`, `vision/EDITORIAL.md` for `/vision`, `news/EDITORIAL.md` for `/news`).",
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
          : live.brief?.wake?.kind === "interval"
            ? `interval:${live.brief.wake.every_secs}s`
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
  const onlyIdx = args.indexOf("--only");
  const onlyTarget = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
  const specs = loadMissionSpecs().filter(
    (s) =>
      !onlyTarget ||
      s.missionId === onlyTarget ||
      s.targetRoute === `/${onlyTarget}` ||
      s.missionId === `vaportown-${onlyTarget}`,
  );
  const { byId } = listExistingMissions();

  for (const spec of specs) {
    const instructions = buildInstructions(spec, targetCwd);
    const existing = byId.get(spec.missionId);
    const wakeArgs = spec.everySeconds
      ? ["--every", String(spec.everySeconds)]
      : ["--event", spec.wakeEventKey];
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
        ...wakeArgs,
      ]);
      console.log(`  [created] ${spec.missionId} (${spec.targetRoute}) -> cwd=${targetCwd}`);
    } else {
      const current = JSON.parse(runVapor(["mission", "show", spec.missionId, "--json"]));
      const wakeObj = spec.everySeconds
        ? {
            kind: "interval",
            every_secs: spec.everySeconds,
            ...(current.brief?.wake?.kind === "interval" && current.brief.wake.next_at_secs
              ? { next_at_secs: current.brief.wake.next_at_secs }
              : {}),
          }
        : { kind: "event", key: spec.wakeEventKey };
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
        wake: wakeObj,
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
    console.error(`Unknown editorial mission target "${target ?? ""}". Expected: buildlog | vision | news`);
    process.exit(1);
  }
  if (spec.everySeconds) {
    runVapor(["mission", "wake", spec.missionId]);
    console.log(`Woke periodic mission ${spec.missionId} (every ${spec.everySeconds}s).`);
  } else {
    runVapor(["mission", "signal", spec.missionId, spec.wakeEventKey, eventId]);
    console.log(`Signaled ${spec.missionId} (${spec.wakeEventKey} = ${eventId}).`);
  }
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
