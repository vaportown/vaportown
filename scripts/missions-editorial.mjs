#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Provision, inspect, and signal the standing Vapor Missions that construct
 * and maintain vapor.town/buildlog and vapor.town/news on vapord.
 *
 * Usage:
 *   node scripts/missions-editorial.mjs status
 *   node scripts/missions-editorial.mjs setup [--cwd <repo-path>] [--only <mission-id>] [--update-only]
 *   node scripts/missions-editorial.mjs next news
 *   node scripts/missions-editorial.mjs signal <buildlog|news> [event-id]
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const BUILDLOG_MISSION_PATH = resolve(ROOT, "buildlog/mission.json");
const NEWS_MISSION_PATH = resolve(ROOT, "news/mission.json");

function loadMissionSpecs() {
  const specs = [JSON.parse(readFileSync(BUILDLOG_MISSION_PATH, "utf8"))];
  if (existsSync(NEWS_MISSION_PATH)) {
    specs.push(JSON.parse(readFileSync(NEWS_MISSION_PATH, "utf8")));
  }
  return specs;
}

function runVapor(args, stdinText) {
  return execFileSync("vapor", args, {
    encoding: "utf8",
    input: stdinText,
    timeout: 20_000,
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
      ? [
          "Leave the main checkout at " + targetCwd + " untouched. Fetch origin main and use a fresh sibling worktree based on origin/main next to vapor-spec.",
          "Install the pinned dependencies there. Read AGENTS.md and news/EDITORIAL.md before the reporting pass.",
          "Use the approved network path. Keep all captures and search notes outside the worktree.",
          "If there is nothing to publish, close out with the coverage report. Save the next wake before removing the clean task worktree.",
          "", "",
        ].join("\n")
      : "";
  return [
    `${workspaceRule}${spec.summary}`,
    "",
    "Follow the editorial playbook in the repository (`buildlog/EDITORIAL.md` for `/buildlog` and `news/EDITORIAL.md` for `/news`).",
    stageLines,
    "",
    spec.forumEscalation,
  ].join("\n");
}

function dailyWake(spec, now = Date.now()) {
  if (spec.everySeconds !== 86400 || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(spec.dailyUtc)) {
    throw new Error("A daily Mission needs a UTC time in HH:MM format and a 24-hour interval.");
  }
  const date = new Date(now).toISOString().slice(0, 10);
  const next = Date.parse(`${date}T${spec.dailyUtc}:00Z`);
  return { kind: "interval", every_secs: 86400, next_at_secs: (next > now ? next : next + 86400000) / 1000 };
}

function editorialBrief(spec, targetCwd) {
  return {
    title: spec.title,
    project: "vaportown",
    cwd: targetCwd,
    instructions: buildInstructions(spec, targetCwd),
    work_class: spec.workClass,
    daily_microfuel: spec.dailyFuel * 1_000_000,
    capacity_microfuel: spec.capacityFuel * 1_000_000,
    estimate_microfuel: spec.estimateFuel * 1_000_000,
  };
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
      const wake = live.brief?.wake;
      const due = (wake?.next_at_secs ?? wake?.at_secs) * 1000;
      const next = Number.isFinite(due) ? new Date(due).toISOString() : "unscheduled";
      const balanceFuel = Number(live.balance_microfuel ?? 0) / 1_000_000;
      const wakeDesc =
        live.brief?.wake?.kind === "event"
          ? `event:${live.brief.wake.key}`
          : live.brief?.wake?.kind === "interval"
            ? `interval:${live.brief.wake.every_secs}s`
            : live.brief?.wake?.kind ?? "manual";
      console.log(
        `  [${live.status}] ${spec.missionId} (${spec.targetRoute}) · rev=${live.revision} · class=${live.brief?.work_class} · balance=${balanceFuel} fuel · wake=${wakeDesc} · next=${next}`,
      );
      if (spec.dailyUtc) {
        const issues = [];
        if (live.status !== "active") issues.push("inactive");
        const expected = editorialBrief(spec, live.brief?.cwd);
        if (!live.brief?.cwd || Object.entries(expected).some(([k, value]) => live.brief[k] !== value)) {
          issues.push("brief differs from this checkout (compare with origin/main)");
        }
        if (wake?.kind !== "interval" || wake.every_secs !== spec.everySeconds ||
            next.slice(11, 19) !== spec.dailyUtc + ":00") issues.push("schedule differs");
        if (!live.active_run_id && Date.now() > due + 15 * 60_000) issues.push("wake overdue");
        if (live.active_run_id) {
          const runs = JSON.parse(runVapor(["mission", "passes", spec.missionId])).passes;
          const pass = runs.find(p => p.id === live.active_run_id);
          const age = pass ? Math.floor((Date.now() / 1000 - pass.started_at_secs) / 60) : null;
          console.log(`    Current pass ${pass?.state ?? "unknown"} (${age ?? "?"} min)`);
          if (!pass) issues.push("active pass not found");
          else if (pass.state === "checkpointed" && age > 30) issues.push("checkpointed pass still holds reservation");
          else if (age > 120) issues.push("pass still reserved after two hours");
          if (pass?.state === "running") {
            // A live reservation can outlast a failed automatic answer.
            // The top-level needs_you count covers the entire host.
            try {
              const { notifications } = JSON.parse(runVapor(["notification", "ls", "--session", pass.id]));
              for (const need of ["permission", "question", "error"]) {
                if (notifications.some(n => n.refs?.session === pass.id && n.state === "open" && n.need === need)) {
                  issues.push(need + " in " + pass.id + " (check the terminal before retrying)");
                }
              }
            } catch {
              issues.push("could not check pending notifications for this pass");
            }
          }
        }
        if (issues.length) {
          console.warn(`    Needs attention: ${issues.join(", ")}`);
          process.exitCode = 2;
        }
      }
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
  if (onlyIdx >= 0 && !onlyTarget) throw new Error("Missing --only target.");
  if (args.includes("--cwd") && !args[args.indexOf("--cwd") + 1]) throw new Error("Missing --cwd path.");
  const specs = loadMissionSpecs().filter(
    (s) =>
      !onlyTarget ||
      s.missionId === onlyTarget ||
      s.targetRoute === `/${onlyTarget}` ||
      s.missionId === `vaportown-${onlyTarget}`,
  );
  if (!specs.length) throw new Error("No matching editorial Mission.");
  const { byId } = listExistingMissions();
  if (args.includes("--update-only") && specs.some(s => !byId.has(s.missionId))) {
    throw new Error("Missing Mission. Update-only setup cannot create one.");
  }

  for (const spec of specs) {
    const fields = editorialBrief(spec, targetCwd);
    const existing = byId.get(spec.missionId);
    if (spec.dailyUtc) dailyWake(spec);
    const wakeArgs = spec.everySeconds
      ? ["--every", String(spec.everySeconds)]
      : ["--event", spec.wakeEventKey];
    if (!existing) {
      runVapor([
        "mission",
        "create",
        spec.missionId,
        fields.instructions,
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
    }
    if (existing || spec.dailyUtc) {
      const current = JSON.parse(runVapor(["mission", "show", spec.missionId, "--json"]));
      if (spec.dailyUtc && current.active_run_id) throw new Error("Wait for the active News pass to finish before setup.");
      const wakeObj = spec.dailyUtc
        ? dailyWake(spec)
        : spec.everySeconds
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
        ...fields,
        wake: wakeObj,
      };
      if (isDeepStrictEqual(current.brief, nextBrief)) {
        console.log(`  [unchanged] ${spec.missionId}`);
        continue;
      }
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
    console.error(`Unknown editorial mission target "${target ?? ""}". Expected: buildlog | news`);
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
  case "next":
    if (rest[0] !== "news") throw new Error("Expected next news.");
    console.log(JSON.stringify(dailyWake(JSON.parse(readFileSync(NEWS_MISSION_PATH, "utf8")))));
    break;
  case "signal":
    cmdSignal(rest);
    break;
  default:
    console.error(`Unknown subcommand "${subcommand}". Expected: status | setup | signal | next`);
    process.exit(1);
}
