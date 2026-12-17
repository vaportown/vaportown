// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";

const script = "scripts/missions-editorial.mjs";

it("anchors each daily wake to the next 23:45 UTC, including late checkpoints and year rollover", () => {
  for (const [input, output] of [
    ["2026-12-15T23:44:59Z", "2026-12-15T23:45:00Z"],
    ["2026-12-15T23:45:00Z", "2026-12-16T23:45:00Z"],
    ["2026-12-16T00:46:00Z", "2026-12-16T23:45:00Z"],
    ["2026-12-31T23:58:00Z", "2027-01-01T23:45:00Z"],
  ] as const) {
    const clock = "data:text/javascript,Date.now=()=>" + Date.parse(input);
    const run = spawnSync(process.execPath, ["--import", clock, script, "next", "news"],
      { encoding: "utf8", timeout: 6000, env: { ...process.env, TZ: "Asia/Tokyo" } });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), { kind: "interval", every_secs: 86400, next_at_secs: Date.parse(output) / 1000 });
  }
});

it("applies only the intended Mission, preserves unrelated fields and diagnoses an abandoned reservation", t => {
  const home = mkdtempSync(join(tmpdir(), "news-mission-"));
  t.after(() => rmSync(home, { force: true, recursive: true }));
  // Restrict PATH to the recording substitute and Node itself. This test
  // must never be able to reach the host daemon or anyone's signed-in profile.
  const bin = join(home, "vapor");
  const file = join(home, "snapshot.json");
  const calls = join(home, "calls.jsonl");
  const before = "2026-12-15T23:44:10Z";
  const clock = "data:text/javascript,Date.now=()=>" + Date.parse(before);
  const read = () => JSON.parse(readFileSync(file, "utf8"));
  const write = (value: unknown) => writeFileSync(file, JSON.stringify(value));
  write({ missions: [] });
  writeFileSync(bin, "#!" + process.execPath + "\n" + String.raw`
const fs = require("node:fs");
const args = process.argv.slice(2);
const [group, cmd, id] = args;
const data = JSON.parse(fs.readFileSync("snapshot.json", "utf8"));
fs.appendFileSync("calls.jsonl", JSON.stringify(args) + "\n");
if (group === "doctor") console.log(JSON.stringify({ vapord: { status: "ready" } }));
else if (group === "notification") {
  if (cmd !== "ls" || id !== "--session" || args[3] !== data.missions[0].active_run_id) throw Error("wrong session");
  console.log(JSON.stringify({ needs_you: 12, notifications: data.notifications ?? [] }));
}
else if (group !== "mission") throw Error("unexpected group");
else if (cmd === "list") console.log(JSON.stringify(data));
else if (id !== "vaportown-news") throw Error("wrong target");
else if (cmd === "create") {
  data.missions.push({ id, revision: 1, status: "active", brief: { note: "preserve" } });
} else if (cmd === "show") console.log(JSON.stringify(data.missions[0]));
else if (cmd === "edit") {
  if (args[3] !== "--brief-stdin") throw Error("expected brief");
  data.missions[0].brief = JSON.parse(fs.readFileSync(0, "utf8"));
  data.missions[0].revision++;
} else if (cmd === "passes") console.log(JSON.stringify({ passes: data.passes }));
else if (cmd !== "wake") throw Error("unexpected subcommand");
fs.writeFileSync("snapshot.json", JSON.stringify(data));
`, { mode: 0o700 });
  const run = (...args: string[]) => spawnSync(process.execPath, ["--import", clock, join(process.cwd(), script), ...args], {
    cwd: home, encoding: "utf8", timeout: 8000, env: { HOME: home, PATH: home },
  });
  const originalMissions = read();
  for (const target of ["vision", "vaportown-vision", "prompts"]) {
    const rejected = run("setup", "--only", target, "--cwd", home);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stderr, /No matching editorial Mission/);
    const signal = run("signal", target);
    assert.notEqual(signal.status, 0);
    assert.match(signal.stderr, /Unknown editorial mission target/);
    assert.deepEqual(read(), originalMissions);
  }
  const setup = ["setup", "--only", "news", "--cwd", home];
  const missing = run(...setup, "--update-only");
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /cannot create/);
  assert.equal(read().missions.length, 0);
  const created = run(...setup);
  assert.equal(created.status, 0, created.stderr);
  const expected = { kind: "interval", every_secs: 86400, next_at_secs: Date.parse("2026-12-15T23:45:00Z") / 1000 };
  const initial = read();
  assert.deepEqual(initial.missions[0].brief.wake, expected);
  assert.equal(initial.missions[0].brief.note, "preserve");
  assert.match(initial.missions[0].brief.instructions, /news:collect/);
  assert.match(initial.missions[0].brief.instructions, /Inspect posts\.json/);
  assert.match(initial.missions[0].brief.instructions, /news:posts -- --check/);
  assert.match(initial.missions[0].brief.instructions, /sibling worktree based on origin\/main/);
  assert.match(initial.missions[0].brief.instructions, /Save the next wake before removing/);
  for (const condition of ["News correction queue", "compare all three feeds", "News-only Search Console",
    "A different agent", "exact final wording", "Repeat after edits", "independent PR review",
    "first unfinished goal", "next daily scan", "quiet day", "Finish the turn immediately"]) {
    assert.ok(initial.missions[0].brief.instructions.includes(condition), condition);
  }
  const drifted = structuredClone(initial);
  drifted.missions[0].brief.instructions = "A stale brief with private notes.";
  write(drifted);
  const drift = run("status");
  assert.equal(drift.status, 2);
  assert.match(drift.stderr, /brief differs/);
  assert.doesNotMatch(drift.stderr + drift.stdout, /private notes/);
  assert.deepEqual(read(), drifted);
  initial.missions[0].brief.wake = { kind: "interval", every_secs: 14400, next_at_secs: 111 };
  write(initial);
  const updated = run(...setup, "--update-only");
  assert.equal(updated.status, 0, updated.stderr);
  assert.deepEqual(read().missions[0].brief.wake, expected);
  assert.equal(read().missions[0].revision, 3);
  assert.match(run(...setup, "--update-only").stdout, /unchanged/);
  assert.equal(read().missions[0].revision, 3);
  assert.equal(run("signal", "news").status, 0);
  const captured = readFileSync(calls, "utf8").trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(captured.at(-1), ["mission", "wake", "vaportown-news"]);
  assert.equal(captured.filter(call => call[1] === "create").length, 1);
  assert.equal(captured.filter(call => call[1] === "edit").length, 2);

  const occupied = read();
  occupied.missions[0].active_run_id = "current";
  occupied.passes = [{ id: "current", state: "running", started_at_secs: Date.parse(before) / 1000 - 120 }];
  const pending = { need: "permission", state: "open", refs: { session: "current" }, body: "private request message" };
  occupied.notifications = [pending, { ...pending, refs: { session: "elsewhere" } }];
  write(occupied);
  const waiting = run("status");
  assert.equal(waiting.status, 2);
  assert.match(waiting.stderr, /permission.*current/);
  assert.doesNotMatch(waiting.stderr + waiting.stdout, /private request message/);
  assert.deepEqual(read(), occupied);
  occupied.notifications[0].state = "resolved";
  write(occupied);
  assert.equal(run("status").status, 0, "ignore closed requests and other sessions");
  for (const need of ["question", "error"]) {
    occupied.notifications = [{ ...pending, need, state: "open" }];
    write(occupied);
    const alert = run("status");
    assert.equal(alert.status, 2);
    assert.match(alert.stderr, new RegExp(need + ".*current"));
    assert.doesNotMatch(alert.stderr + alert.stdout, /private request message/);
    assert.deepEqual(read(), occupied);
  }

  occupied.missions[0].active_run_id = "abandoned";
  occupied.passes = [{ id: "abandoned", state: "checkpointed", started_at_secs: Date.parse(before) / 1000 - 5400 }];
  write(occupied);
  const status = run("status");
  assert.equal(status.status, 2);
  assert.match(status.stderr, /still holds reservation/);
  const refuse = run(...setup, "--update-only");
  assert.notEqual(refuse.status, 0);
  assert.match(refuse.stderr, /active News pass/);
  assert.deepEqual(read(), occupied);
});
