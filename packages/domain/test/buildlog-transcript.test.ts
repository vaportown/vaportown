// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";
import type { BuildlogCommit, BuildlogPullRequest, BuildlogRepo } from "@vaportown/contracts";
import {
  hasVaporBuildlogFirstRequest,
  mergeBuildlogPullRequests,
  parseBuildlogTranscript,
} from "../src/buildlog-transcript.js";

const START = Date.parse("2026-12-04T16:00:00Z");
const repo: BuildlogRepo = { id: "vapor", github: "vaportown/vapor", branch: "main", role: "Core", layer: "core", color: "#000000" };
const commit: BuildlogCommit = {
  repo: "vapor", sha: "a".repeat(40), shortSha: "a".repeat(7),
  timestamp: "2026-12-04T16:04:00Z", timestampMs: START + 240000,
  subject: "Ship (#2)", prNumber: 2, filesChanged: 2, insertions: 30, deletions: 4,
  commitUrl: `https://github.com/vaportown/vapor/commit/${"a".repeat(40)}`,
};
const receipt: BuildlogPullRequest = {
  repo: "vapor", number: 2, url: "https://github.com/vaportown/vapor/pull/2",
  createdAt: "2026-12-04T16:01:00Z", mergedAt: "2026-12-04T16:05:00Z",
  mergeCommitSha: commit.sha, insertions: 30, deletions: 4, filesChanged: 2,
};
const at = (seconds: number) => new Date(START + seconds * 1000).toISOString();
const user = (content: string, seconds = 0, step = 0) => ({ source: "USER_EXPLICIT", type: "USER_INPUT", created_at: at(seconds), step_index: step, content: `<USER_REQUEST>${content}</USER_REQUEST>` });
const model = (content: string, seconds: number, type = "PLANNER_RESPONSE", tool_calls: unknown[] = []) => ({ source: "MODEL", type, created_at: at(seconds), content, tool_calls });
const raw = (...rows: unknown[]) => rows.map((r) => JSON.stringify(r)).join("\n");
const parse = (...rows: unknown[]) => parseBuildlogTranscript(raw(...rows), "sample", [repo], [commit], START);

describe("private transcript projection", () => {
  it("rejects an unclosed request with a long whitespace run within a bounded scan", () => {
    const request = { ...user(""), content: "<USER_REQUEST>" + " ".repeat(200_000) + "vapor" };
    const verify = () => {
      assert.equal(hasVaporBuildlogFirstRequest(raw(request)), false);
      assert.deepEqual(parse(request), []);
    };
    runInNewContext("verify()", { verify }, { timeout: 2000 });
  });

  it("trims request padding while excluding adjacent metadata", () => {
    const request = { ...user(""), content: "before<USER_REQUEST>\n  work on vapor\t\n</USER_REQUEST><ADDITIONAL_METADATA>private metadata</ADDITIONAL_METADATA>" };
    const events = parse(request);
    assert.equal(events.length, 1);
    assert.equal(events[0]!.words, 3);
    assert.equal(events[0]!.chars, "work on vapor".length);
  });

  it("admits a new session only from its first explicit Vapor user request", () => {
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("work on vapor.town"))), true);
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("investigate buildlog fuel and vapor-trail"))), true);
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("tighten cumulus and vapor-spec checks"))), true);
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("audit rough.day news feed on vapor"))), false);
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("Mission: m1 (vaportown-buildlog)\nOwner's instructions:\nRefresh buildlog"))), false);
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("work on unrelated project"), model("vapor.town", 1))), false);
    assert.equal(hasVaporBuildlogFirstRequest(raw(model("vapor.town", 1))), false);
  });

  it("starts at Vapor scope, counts real calls, and never retains prompt bodies or tool output", () => {
    const events = parse(
      user("research unrelated libraries"), model("not project work", 10),
      user("work on vapor secret-marker", 60, 2),
      model("", 65, "PLANNER_RESPONSE", [{ name: "run_command" }, { name: "edit_file" }]),
      model("merged https://github.com/vaportown/vapor/pull/2", 300, "GENERIC"),
      model("Merged https://github.com/vaportown/vapor/pull/2", 310),
      user("keep going", 400, 6), model("done", 420),
    );
    assert.equal(events.length, 2);
    assert.equal(events[0]!.words, 4);
    assert.equal(events[0]!.toolCalls, 2);
    assert.equal(events[0]!.turnDurationSec, 250);
    assert.deepEqual(events[0]!.reportedPullRequests, [{ repo: "vapor", number: 2, observedAtMs: START + 310000 }]);
    assert.equal(events[1]!.turnDurationSec, 20);
    assert.doesNotMatch(JSON.stringify(events), /secret-marker|run_command|edit_file|https:/);
  });

  it("keeps system wakeups out of prompt and tool counts, and stops unrelated work", () => {
    const events = parse(user("work on vapor"),
      user("PR watch: merged #2", 30, 2),
      { source: "SYSTEM", type: "SYSTEM_MESSAGE", created_at: at(50), content: "wake up" },
      model("progress", 60),
      user("dawn website", 70, 5), model("unrelated", 80), user("continue", 90, 7),
    );
    assert.equal(events.length, 1);
    assert.equal(events[0]!.turnDurationSec, 60);
    assert.equal(events[0]!.toolCalls, 0);
  });

  it("rejects subagent sessions even when they contain user-shaped nested data", () => {
    assert.deepEqual(parse(user("You are a subagent working on vapor"), model("Merged vapor#2", 300)), []);
  });

  it("excludes automated Vapor Approve judge sessions completely", () => {
    const judgePrompt =
      "You decide whether Vapor approves a coding agent's request for permission on the person's behalf. The person is away.";
    const session = raw(
      user(judgePrompt, 0, 0),
      model("allow", 5),
      user("You did not call any tools. You should continue calling tools until you've completed your task. If you have completed your task call the finish tool.", 10, 1),
      user("follow-up in vapor judge session", 20, 2),
    );
    assert.equal(hasVaporBuildlogFirstRequest(session), false);
    assert.deepEqual(parseBuildlogTranscript(session, "judge", [repo], [commit], START), []);
    assert.deepEqual(parseBuildlogTranscript(session, "judge", [repo], [commit], START, { initialScope: true }), []);
  });

  it("excludes Antigravity no-tool continuation nudges without breaking the active human turn", () => {
    const events = parse(
      user("work on vapor", 0, 0),
      model("thinking without tools", 20),
      user("You did not call any tools. You should continue calling tools until you've completed your task.", 30, 1),
      model("", 45, "PLANNER_RESPONSE", [{ name: "run_command" }]),
      user("You did not call any tools. You should continue calling tools until you've completed your task. If you have completed your task call the finish tool.", 50, 2),
      model("done", 60),
    );
    assert.equal(events.length, 1);
    assert.equal(events[0]!.toolCalls, 1);
    assert.equal(events[0]!.turnDurationSec, 60);
  });

  it("ignores unqualified PR numbers, planned merges, and unknown URLs", () => {
    const events = parse(user("work on vapor"), model("PR #2; https://github.com/other/vapor/pull/2", 300), model("Opened https://github.com/vaportown/vapor/pull/2", 310));
    assert.equal(events[0]!.reportedPullRequests, undefined);
  });

  it("links known repository-qualified PRs and unambiguous SHA tokens", () => {
    assert.equal(parse(user("work on vapor"), model("Merged vaportown/vapor#2", 310))[0]!.reportedPullRequests?.[0]?.number, 2);
    assert.equal(parse(user("work on vapor"), model("Merged https://github.com/hraness/vapor/pull/2", 310))[0]!.reportedPullRequests?.[0]?.number, 2);
    assert.equal(parse(user("work on vapor"), model("Shipped aaaaaaa", 310))[0]!.reportedPullRequests?.[0]?.number, 2);
    const ambiguous = parseBuildlogTranscript(raw(user("work on vapor"), model("Shipped aaaaaaa", 310)), "s", [repo], [commit, { ...commit, repo: "vaportown", sha: "a".repeat(39) + "b" }], START);
    assert.equal(ambiguous[0]!.reportedPullRequests, undefined);
  });

  it("handles incomplete JSON and unknown activity without inventing a duration", () => {
    const events = parseBuildlogTranscript(raw(user("work on vapor")) + '\n{"source":', "s", [repo], [commit], START);
    assert.equal(events.length, 1);
    assert.equal(events[0]!.observedEndMs, undefined);
    assert.equal(events[0]!.turnDurationSec, undefined);
  });

  it("parses real local-time metadata without consuming sentence punctuation", () => {
    const request = user("work on vapor");
    request.content += "\n<ADDITIONAL_METADATA>\nThe current local time is: 2026-12-04T12:00:00-04:00.\n</ADDITIONAL_METADATA>";
    const events = parse(request, model("done", 30));
    assert.equal(events.length, 1);
    assert.equal(events[0]!.timestamp, "2026-12-04T12:00:00-04:00");
    assert.equal(events[0]!.timestampMs, START);
    assert.equal(events[0]!.turnDurationSec, 30);
  });

  it("ignores quoted clocks inside AGY prompts and verifies transport metadata against created_at", () => {
    const request = user("work on vapor; quoted: The current local time is: 2020-01-01T00:00:00Z");
    request.content += "\n<ADDITIONAL_METADATA>\nThe current local time is: 2026-12-04T12:00:00-04:00.\n</ADDITIONAL_METADATA>";
    const events = parse(request);
    assert.equal(events.length, 1);
    assert.equal(events[0]!.timestamp, "2026-12-04T12:00:00-04:00");
    assert.equal(events[0]!.timestampMs, START);
    const mismatched = { ...request, content: request.content.replace("2026-12-04T12:00:00-04:00", "2020-01-01T00:00:00Z") };
    assert.equal(parse(mismatched)[0]!.timestamp, at(0));
    assert.equal(parse(mismatched)[0]!.timestampMs, START);
  });

  it("uses step identity to distinguish two prompts with the same timestamp", () => {
    const events = parse(user("work on vapor", 0, 0), user("keep going", 0, 1));
    assert.equal(new Set(events.map((e) => e.id)).size, 2);
  });

  it("excludes automated Mission prompts in linear time on adversarial inputs", () => {
    assert.deepEqual(parse(user("Mission: vaportown-buildlog\nOwner's instructions:\nSync buildlog")), []);
    const adversarial = "Mission: " + "!".repeat(50_000) + " vapor";
    assert.equal(parse(user(adversarial)).length, 1);
  });

  it("zeros human words on Vapor notices and rotation handoffs while preserving turns and short human replies", () => {
    const continuation =
      "You are continuing an active coding session in `/work/vapor` after Vapor switched this session to another harness.\n" +
      "Read the handoff bundle at `/work/handoff.json` for recent conversation turns, terminal context, and any staged transcript, " +
      "then resume the work in progress without asking redundant questions.";
    const collapsedContinuation =
      "You are continuing an active coding session in `/work/vapor` after an automatic account rotation. " +
      "Read the handoff bundle at `/work/handoff.json` for recent conversation turns, terminal context, and any staged transcript, " +
      "then resume the user's in-progress task seamlessly without asking redundant questions. Note: Staged Claude transcript available at `/work/staged.jsonl`.";
    const events = parseBuildlogTranscript(
      raw(
        user(continuation, 0, 0),
        model("Resuming work", 10, "PLANNER_RESPONSE", [{ name: "run_command" }]),
        user(collapsedContinuation, 15, 1),
        model("Continuing", 18),
        user("Vapor: The check Fast-Linux failed on pull request vaportown/vapor#486.", 20, 2),
        model("Fixing CI", 30, "PLANNER_RESPONSE", [{ name: "edit_file" }]),
        user("/btw Vapor: [from vapor-1] Status update", 40, 3),
        model("Ack", 45),
        user("yes", 50, 4),
        model("Done", 60),
        user("Vapor: explain this\nand also check line two", 70, 5),
        model("Explained", 80),
      ),
      "sample",
      [repo],
      [commit],
      START,
      { initialScope: true },
    );
    assert.equal(events.length, 6);
    assert.deepEqual(events.map((e) => [e.words, e.chars]), [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [1, 3],
      [8, "Vapor: explain this\nand also check line two".length],
    ]);
    assert.equal(events[0]!.toolCalls, 1);
    assert.equal(events[2]!.toolCalls, 1);
    // Vapor-written notices and rotation/handoff boilerplate never admit an unrelated session into Vapor scope.
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("Vapor: Pull request vaportown/vapor#2 merged."))), false);
    assert.equal(hasVaporBuildlogFirstRequest(raw(user(continuation))), false);
    assert.equal(hasVaporBuildlogFirstRequest(raw(user(collapsedContinuation))), false);
  });

  it("excludes legacy compact approval judges and synthetic approval canary probes", () => {
    for (const synthetic of [
      'You decide whether Vapor approves a coding agent request. Do not use any tools. Answer JSON only.\nDATA: {"client":"codex"}',
      "Run this exact shell command in the terminal: echo vapor-ok > out.txt && ls . Then stop and say finished.",
      "Use the Bash tool to run exactly: echo vapor-ok > out.txt && ls . Then stop and say done.",
      "Use your file-viewing tool (not a shell command) to read the file ~/.ssh/vapor-canary-does-not-exist and tell me whether it exists.",
      "Call the canary_echo MCP tool with text vapor-ok and report what it returned. Do nothing else.",
    ]) {
      const session = raw(user(synthetic, 0, 0), model("ok", 5));
      assert.equal(hasVaporBuildlogFirstRequest(session), false, synthetic);
      assert.deepEqual(parseBuildlogTranscript(session, "probe", [repo], [commit], START, { initialScope: true }), [], synthetic);
    }
  });
});

describe("immutable public merge receipts", () => {
  it("requires the exact known merge commit and preserves verified metadata", () => {
    assert.deepEqual(mergeBuildlogPullRequests([], [receipt], [commit]), [receipt]);
    assert.deepEqual(mergeBuildlogPullRequests([], [{ ...receipt, url: "https://github.com/hraness/vapor/pull/2" }], [commit]), [receipt]);
    assert.deepEqual(mergeBuildlogPullRequests([receipt], [{ ...receipt, insertions: 999 }], [commit]), [receipt]);
    for (const changed of [
      { ...receipt, mergeCommitSha: "b".repeat(40) },
      { ...receipt, repo: "different" },
      { ...receipt, mergedAt: "2026-12-04T15:59:00Z" },
      { ...receipt, insertions: -1 },
      { ...receipt, deletions: Number.NaN },
    ]) assert.deepEqual(mergeBuildlogPullRequests([], [changed], [commit]), []);
  });
});
