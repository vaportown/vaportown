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
 *   node scripts/missions-editorial.mjs next <news|buildlog>
 *   node scripts/missions-editorial.mjs signal <buildlog|news> [event-id]
 */

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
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
  const operation = args[0] === "doctor" ? "vapor doctor" : `vapor ${args[0]} ${args[1]}`;
  let raw;
  try {
    raw = execFileSync("vapor", args, {
      encoding: "utf8",
      input: stdinText,
      timeout: 20_000,
      // The CLI indents a compact host page of up to 720 KiB.
      maxBuffer: 4 * 1024 * 1024,
      stdio: [stdinText !== undefined ? "pipe" : "ignore", "pipe", "pipe"],
    });
  } catch {
    // A child_process error includes stdout and stderr, possibly containing
    // other Missions' private briefs. Never print it or attach it as a cause.
    const hint = args[1] === "command" ? " Check status for a revision conflict before retrying." : "";
    throw new Error(`${operation} failed.${hint}`);
  }
  if (args[1] === "wake" || args[1] === "signal") return;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${operation} returned invalid JSON.`);
  }
}

function listExistingMissions() {
  const byId = new Map();
  const seen = new Set();
  let host;
  let cursor;
  do {
    const args = cursor ? ["--after", cursor] : [];
    const page = runVapor(["mission", "list", ...args, "--json"]);
    if (!page.host || (host && host !== page.host)) throw new Error("Mission host changed during listing.");
    host = page.host;
    for (const m of page.missions) {
      if (m.host && m.host !== host) throw new Error("Mission host changed during listing.");
      if (byId.has(m.id)) throw new Error("Duplicate Mission in listing.");
      byId.set(m.id, m);
    }
    cursor = page.next_cursor;
    if (cursor && seen.has(cursor)) throw new Error("Mission listing returned a repeated cursor.");
    seen.add(cursor);
  } while (cursor);
  return { host, byId };
}

function waitingForReply(wake) {
  return wake?.kind === "question" || (wake?.kind === "event" && wake.key?.startsWith("vapor.request.v1/"));
}

function eventWake(spec) {
  if (!spec.wakeEventKey) throw new Error("The Mission needs an event key.");
  return { kind: "event", key: spec.wakeEventKey };
}

function buildlogRules(spec, targetCwd, stages) {
  return [
    "Keep the main checkout at " + targetCwd + " untouched. Fetch origin main, create a fresh worktree based on origin/main, install pinned dependencies, and read AGENTS.md and buildlog/EDITORIAL.md there. " +
      "Verify owner approval for the sources and reporting period before reading local records. Respect the fixed prompt archive. Keep private records out of the worktree. " +
      "If there is nothing to publish, checkpoint without opening a pull request. For approved updates, open a pull request, follow the project's review and landing requirements, and remove the clean task worktree when done.",
    spec.summary,
    "Follow the editorial playbook in `buildlog/EDITORIAL.md`.",
    stages,
    spec.forumEscalation,
    'For each checkpoint, first state the outcome and any blocker in one short sentence. Put supporting evidence below it. Use goals for source coverage, attribution, and publication. ' +
      'Mark only verified steps done. Give the next open goal a specific action. Use work_class "routine" for a counts-only check, "complex" for reconciliation, and "taste" for chapter selection or writing. ' +
      'Keep "taste" for the next full pass. When waiting on a Forum question, keep its ID in next_wake. Otherwise ' +
      (spec.dailyUtc
        ? "save the interval object printed by `npm run --silent missions:editorial -- next buildlog` for next_wake: the next " +
          spec.dailyUtc + " UTC, never a time relative to when the pass finished. Keep the daily interval after a quiet day or an error."
        : "set next_wake to " + JSON.stringify(eventWake(spec)) + "."),
  ].join("\n\n");
}

function buildInstructions(spec, targetCwd) {
  const stageLines = spec.stages
    .map(({ step, verification, command }) => `${step}\n${verification}\n\`${command}\``)
    .join("\n\n");
  if (spec.missionId === "vaportown-buildlog") return buildlogRules(spec, targetCwd, stageLines);
  const workspaceRule = [
    "Leave the main checkout at " + targetCwd + " untouched. Fetch origin main and use a fresh sibling worktree based on origin/main next to vapor-spec.",
    "Install the pinned dependencies there. Read AGENTS.md and news/EDITORIAL.md before the reporting pass.",
    "Use the approved network path. Keep all captures and search notes outside the worktree.",
    "If there is nothing to publish, close out with the coverage report. Save the next wake before removing the clean task worktree.",
    "", "",
  ].join("\n");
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

function inspectPass(live, issues) {
  const runs = runVapor(["mission", "passes", live.id]).passes;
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
      const { notifications } = runVapor(["notification", "ls", "--session", pass.id]);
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

function cmdStatus(specs = loadMissionSpecs()) {
  let doctor;
  try {
    doctor = runVapor(["doctor", "--json"]);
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
      continue;
    }
    const wake = live.brief?.wake;
    const waiting = waitingForReply(wake);
    const due = (wake?.next_at_secs ?? wake?.at_secs) * 1000;
    const next = Number.isFinite(new Date(due).getTime()) ? new Date(due).toISOString() : "unscheduled";
    const balanceFuel = Number(live.balance_microfuel ?? 0) / 1_000_000;
    const wakeDesc = waiting
      ? (live.pending_wake ? "pending" : "awaiting reply")
      : wake?.kind === "event"
        ? `event:${wake.key}`
        : wake?.kind === "interval"
          ? `interval:${wake.every_secs}s`
          : wake?.kind ?? "manual";
    console.log(
      `  [${live.status}] ${spec.missionId} (${spec.targetRoute}) · rev=${live.revision} · class=${live.brief?.work_class} · balance=${balanceFuel} fuel · wake=${wakeDesc} · next=${next}`,
    );
    const issues = [];
    if (live.status !== "active" && (spec.dailyUtc || live.status !== "paused")) issues.push("inactive");
    const expected = editorialBrief(spec, live.brief?.cwd);
    if (!live.brief?.cwd || Object.entries(expected).some(([k, value]) => live.brief[k] !== value)) {
      issues.push("brief differs from this checkout (compare with origin/main)");
    }
    if (!waiting) {
      if (spec.dailyUtc) {
        if (wake?.kind !== "interval" || wake.every_secs !== spec.everySeconds ||
            next.slice(11, 19) !== spec.dailyUtc + ":00") issues.push("schedule differs");
        if (!live.active_run_id && Date.now() > due + 15 * 60_000) issues.push("wake overdue");
      } else if (!isDeepStrictEqual(wake, eventWake(spec))) {
        issues.push("schedule differs");
      }
    }
    if (live.active_run_id) inspectPass(live, issues);
    if (issues.length) {
      console.warn(`    Needs attention: ${issues.join(", ")}`);
      process.exitCode = 2;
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
  const { host, byId } = listExistingMissions();
  // Check every selected Mission before writing the first one.
  for (const spec of specs) {
    const current = byId.get(spec.missionId);
    if (!current && args.includes("--update-only")) throw new Error("Missing Mission. Update-only setup cannot create one.");
    if (current?.active_run_id) {
      const name = spec.missionId === "vaportown-news" ? "News" : "Buildlog";
      throw new Error(`Wait for the active ${name} pass to finish before setup.`);
    }
    if (waitingForReply(current?.brief?.wake)) throw new Error(`Wait for a reply to ${spec.missionId} before setup.`);
    if (current?.status === "ended") throw new Error(`${spec.missionId} has ended.`);
  }
  for (const spec of specs) {
    const current = byId.get(spec.missionId);
    const fields = editorialBrief(spec, targetCwd);
    const wake = spec.dailyUtc ? dailyWake(spec) : eventWake(spec);
    const brief = { ...current?.brief, ...fields, wake };
    if (isDeepStrictEqual(current?.brief, brief)) {
      console.log(`  [unchanged] ${spec.missionId}`);
      continue;
    }
    // Submit the wake with the brief and the revision we inspected. A pass
    // starting or a person editing in the meantime must invalidate this write.
    // spec[impl mission.revision.rises]
    const command = {
      request_id: randomUUID(),
      host,
      mission_id: spec.missionId,
      expected_revision: current?.revision ?? 0,
      action: { kind: current ? "edit" : "create", brief },
    };
    const updated = runVapor(["mission", "command", "--json-stdin"], JSON.stringify(command));
    console.log(`  [${current ? "updated" : "created"}] ${spec.missionId} (${spec.targetRoute}) -> rev=${updated.revision}`);
  }
  cmdStatus(specs);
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
    if (rest[0] !== "news" && rest[0] !== "buildlog") throw new Error("Expected next news or next buildlog.");
    console.log(JSON.stringify(dailyWake(JSON.parse(
      readFileSync(rest[0] === "news" ? NEWS_MISSION_PATH : BUILDLOG_MISSION_PATH, "utf8"),
    ))));
    break;
  case "signal":
    cmdSignal(rest);
    break;
  default:
    console.error(`Unknown subcommand "${subcommand}". Expected: status | setup | signal | next`);
    process.exit(1);
}
