// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";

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

it("anchors the buildlog's daily wake to the next 11:30 UTC", () => {
  for (const [input, output] of [
    ["2026-12-19T11:29:59Z", "2026-12-19T11:30:00Z"],
    ["2026-12-19T11:30:00Z", "2026-12-20T11:30:00Z"],
    ["2026-12-31T23:58:00Z", "2027-01-01T11:30:00Z"],
  ] as const) {
    const clock = "data:text/javascript,Date.now=()=>" + Date.parse(input);
    const run = spawnSync(process.execPath, ["--import", clock, script, "next", "buildlog"],
      { encoding: "utf8", timeout: 6000, env: { ...process.env, TZ: "America/Puerto_Rico" } });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), { kind: "interval", every_secs: 86400, next_at_secs: Date.parse(output) / 1000 });
  }
});

function fixture(t: TestContext, target: "news" | "buildlog") {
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
  write({ host: "studio", target: "vaportown-" + target, missions: [] });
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
else if (cmd === "list") {
  if (data.page && !args.includes("--after")) console.log(JSON.stringify(data.page));
  else if (data.failure === "exit") {
    console.log("unrelated private brief");
    console.error("private diagnostic");
    process.exitCode = 1;
  } else if (data.failure === "parse") console.log("private-input");
  else if (data.failure === "buffer") console.log("private-input".repeat(400000));
  else {
    if (data.page && args[args.indexOf("--after") + 1] !== data.page.next_cursor) throw Error("wrong cursor");
    console.log(JSON.stringify(data, null, 2));
  }
}
else if (cmd === "command") {
  if (id !== "--json-stdin") throw Error("expected command");
  const c = JSON.parse(fs.readFileSync(0, "utf8"));
  if (c.mission_id !== data.target || c.host !== data.host || !c.request_id) throw Error("wrong command target");
  const current = data.missions[0];
  if (data.race) {
    current.revision++;
    current.brief.instructions = "another edit";
    fs.writeFileSync("snapshot.json", JSON.stringify(data));
  }
  if (c.expected_revision !== (current?.revision ?? 0)) throw Error("revision conflict");
  if (c.action.kind === "create" && !current) {
    data.missions.push({ id: c.mission_id, revision: 1, status: "active", brief: c.action.brief });
  } else if (c.action.kind === "edit" && current) {
    current.brief = c.action.brief;
    current.revision++;
  } else throw Error("unexpected action");
  console.log(JSON.stringify(data.missions[0]));
}
else if (id !== data.target) throw Error("wrong target");
else if (cmd === "passes") console.log(JSON.stringify({ passes: data.passes }));
else if (cmd !== "wake") throw Error("unexpected subcommand");
fs.writeFileSync("snapshot.json", JSON.stringify(data));
`, { mode: 0o700 });
  const run = (...args: string[]) => spawnSync(process.execPath, ["--import", clock, join(process.cwd(), script), ...args], {
    cwd: home, encoding: "utf8", timeout: 8000, env: { HOME: home, PATH: home },
  });
  return { home, before, calls, read, write, run };
}

it("applies only the intended Mission, preserves unrelated fields and diagnoses an abandoned reservation", t => {
  const { home, before, calls, read, write, run } = fixture(t, "news");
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
  assert.equal(initial.missions[0].revision, 1);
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
  initial.missions[0].brief.note = "preserve";
  write(initial);
  const updated = run(...setup, "--update-only");
  assert.equal(updated.status, 0, updated.stderr);
  assert.deepEqual(read().missions[0].brief.wake, expected);
  assert.equal(read().missions[0].brief.note, "preserve");
  assert.equal(read().missions[0].revision, 2);
  assert.match(run(...setup, "--update-only").stdout, /unchanged/);
  assert.equal(read().missions[0].revision, 2);
  assert.equal(run("signal", "news").status, 0);
  const captured = readFileSync(calls, "utf8").trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(captured.at(-1), ["mission", "wake", "vaportown-news"]);
  assert.equal(captured.filter(call => call[1] === "command").length, 2);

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

it("finds Buildlog after the first page and checks its brief, daily wake, and current pass", t => {
  const { home, before, calls, read, write, run } = fixture(t, "buildlog");
  const data = read();
  data.page = { host: data.host, missions: [], next_cursor: "earlier" };
  data.missions.push({
    id: data.target, status: "paused", revision: 4,
    brief: { cwd: home, instructions: "private notes", note: "preserve", wake: { kind: "interval", every_secs: 43200 } },
  });
  write(data);
  const drift = run("status");
  assert.equal(drift.status, 2, drift.stdout);
  assert.match(drift.stderr, /brief differs.*schedule differs/);
  assert.doesNotMatch(drift.stdout + drift.stderr, /private notes/);
  assert.deepEqual(read(), data);
  const setup = ["setup", "--only", "buildlog", "--cwd", home, "--update-only"];
  const repaired = run(...setup);
  // A daily Mission left paused never runs, so setup reports it after the update.
  assert.equal(repaired.status, 2, repaired.stderr);
  assert.match(repaired.stderr, /Needs attention: inactive/);
  const updated = read();
  const live = updated.missions[0];
  assert.equal(live.revision, 5);
  assert.equal(live.status, "paused");
  assert.equal(live.brief.note, "preserve");
  // Regression: an event-only wake left the buildlog idle for days with nothing sending the event.
  assert.deepEqual(live.brief.wake, { kind: "interval", every_secs: 86400, next_at_secs: Date.parse("2026-12-16T11:30:00Z") / 1000 });
  for (const phrase of ["fresh worktree", "owner approval", "fixed prompt archive", "buildlog:check", "next_wake", "next buildlog", "11:30 UTC"]) {
    assert.ok(live.brief.instructions.includes(phrase), phrase);
  }
  live.status = "active";
  write(updated);
  assert.match(run(...setup).stdout, /unchanged/);
  assert.equal(run("status").status, 0);
  live.brief.wake = { kind: "event", key: "buildlog.refresh" };
  write(updated);
  assert.match(run("status").stderr, /schedule differs/);
  live.active_run_id = "reserved";
  updated.passes = [{ id: "reserved", state: "checkpointed", started_at_secs: Date.parse(before) / 1000 - 5400 }];
  write(updated);
  assert.match(run("status").stderr, /holds reservation/);
  assert.match(run(...setup).stderr, /active Buildlog pass/);
  assert.deepEqual(read(), updated);
  const captured = readFileSync(calls, "utf8").trim().split("\n").map(line => JSON.parse(line));
  assert.ok(captured.every(call => !["resume", "signal", "wake", "grant", "create"].includes(call[1])));
  assert.equal(captured.filter(call => call[1] === "command").length, 1);
});

it("refuses stale setup, repeated cursors, and inventory pages from another host", t => {
  const { home, read, write, run } = fixture(t, "buildlog");
  const data = read();
  const setup = ["setup", "--only", "buildlog", "--cwd", home, "--update-only"];
  data.missions.push({ id: data.target, revision: 6, status: "paused", brief: { cwd: home } });
  data.page = { host: "other", missions: [], next_cursor: "earlier" };
  write(data);
  assert.match(run(...setup).stderr, /host changed/);
  assert.deepEqual(read(), data);
  data.page.host = data.host;
  data.next_cursor = "earlier";
  write(data);
  assert.match(run(...setup).stderr, /repeated cursor/);
  assert.deepEqual(read(), data);
  delete data.next_cursor;
  data.race = true;
  write(data);
  assert.match(run(...setup).stderr, /revision conflict/);
  assert.equal(read().missions[0].brief.instructions, "another edit");
});

it("reads large inventory pages and keeps subprocess and parse failures private", t => {
  const { read, write, run } = fixture(t, "buildlog");
  const data = read();
  data.page = { host: data.host, missions: [], next_cursor: "earlier" };
  const goal = { title: "A".repeat(59), done: false };
  data.missions = Array.from({ length: 64 }, (_, i) => ({
    id: "unrelated-" + i, host: data.host, brief: { instructions: "unrelated private brief" },
    goals: Array(128).fill(goal),
  }));
  assert.ok(JSON.stringify(data).length < 720 * 1024);
  assert.ok(JSON.stringify(data, null, 2).length > 1024 * 1024);
  write(data);
  const list = run("status");
  assert.equal(list.status, 0);
  assert.doesNotMatch(list.stdout + list.stderr, /private brief/);
  data.missions = [];
  for (const failure of ["exit", "parse", "buffer"]) {
    write({ ...data, failure });
    const result = run("status");
    assert.equal(result.status, 1, failure);
    assert.match(result.stderr, /vapor mission list/);
    assert.doesNotMatch(result.stdout + result.stderr, /private brief|private diagnostic|private-input/);
  }
});

it("keeps a pending question or private reply through status and setup", t => {
  const { home, read, write, run } = fixture(t, "news");
  const setup = ["setup", "--only", "news", "--cwd", home];
  assert.equal(run(...setup).status, 0);
  const current = read();
  for (const wake of [{ kind: "question", question_id: "private-id" }, { kind: "event", key: "vapor.request.v1/private-id" }]) {
    current.missions[0].brief.wake = wake;
    current.missions[0].pending_wake = false;
    write(current);
    const status = run("status");
    assert.equal(status.status, 0, status.stderr);
    assert.match(status.stdout, /awaiting reply/);
    assert.doesNotMatch(status.stdout + status.stderr, /private-id/);
    current.missions[0].pending_wake = true;
    write(current);
    const answered = run("status");
    assert.match(answered.stdout, /wake=pending/);
    assert.doesNotMatch(answered.stdout + answered.stderr, /private-id|awaiting reply/);
    const refused = run(...setup, "--update-only");
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /reply/);
    assert.deepEqual(read(), current);
  }
});
