// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "node:test";
import fc from "fast-check";
import { confirmedFocus, confirmedFocusResult } from "../../packages/contracts/src/confirmed-focus.js";

const bytes = (source: string) => new TextEncoder().encode(source);
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const receipt = {
  host_id: "studio", task_id: "chat", created_at_secs: 30, provider: "codex",
  account_id: null, pid: null, session_id: null, rex_session: "chat", rex_window: null, rex_block: "left",
  prompt_sha256: digest("e\u0301?"), cwd_sha256: digest("/app"), project_sha256: digest("app"),
};
const query = new URLSearchParams({ host_id: "studio" });
const raw = JSON.stringify(receipt);
const read = (body: string) => confirmedFocus(query, "chat", bytes(body));

// spec[verify mission.reader.target]
it("keeps one dispatch on its selected host, escaping the task as exactly one path component", () => {
  const id = fc.string({ unit: "grapheme", minLength: 1, maxLength: 14 })
    .filter(s => !/[\p{Cc}\p{Cs}\/\\]/u.test(s) && s.trim() === s && s !== "." && s !== "..");
  fc.assert(fc.property(id, id, fc.option(id), fc.option(fc.integer({ min: 1, max: 0xffffffff })),
    (host, task, window, pid) => {
      const row = { ...receipt, host_id: host, task_id: task, rex_window: window, pid };
      const hostQuery = new URLSearchParams({ host_id: host });
      const readTask = (key: string) => confirmedFocus(hostQuery, encodeURIComponent(key), bytes(JSON.stringify(row)));
      const selection = readTask(task);
      assert.equal(selection?.host, host);
      assert.deepEqual(selection?.input, row);
      const url = new URL(selection!.path, "https://relay.example");
      assert.deepEqual(url.pathname.split("/").map(decodeURIComponent), ["", "v1", "tasks", task, "focus-confirmed"]);
      assert.equal(url.search + url.hash, "");
      assert.equal(readTask(task + "+"), null);
      hostQuery.append("host_id", host);
      assert.equal(readTask(task), null);
    }), { numRuns: 200 });
});

it("requires every member once, including the absent wrapper fields, before forwarding", () => {
  assert.deepEqual(read(raw)?.input, receipt);
  for (const [name, value] of Object.entries(receipt)) {
    assert.equal(read(JSON.stringify({ ...receipt, [name]: undefined })), null);
    assert.equal(read('{"' + name + '":' + JSON.stringify(value) + "," + raw.slice(1)), null);
  }
  for (const bad of ['{"\\u0070id":42,' + raw.slice(1), raw.replace("30", "30.00000000000000001"),
    raw.replace("30", "3e1"), raw.replace("30", "-0"), raw.replace("30", "9007199254740992"),
    raw.replace("null", "{}"), raw.replace('"chat"', '"\\ud800"'), " ".repeat(8192) + raw]) {
    assert.equal(read(bad), null);
  }
  for (const invalid of [{ pid: 0 }, { pid: 0x100000000 }, { session_id: "" }, { rex_block: "left\n" },
    { provider: "other" }, { prompt_sha256: "F".repeat(64) }, { cwd_sha256: null }, { prompt: "private" }]) {
    assert.equal(read(JSON.stringify({ ...receipt, ...invalid })), null);
  }
  for (const task of [".", "..", "x/y", "x\\y", ""]) {
    assert.equal(confirmedFocus(query, encodeURIComponent(task), bytes(JSON.stringify({ ...receipt, task_id: task }))), null);
  }
  const invalid = bytes(raw);
  invalid[raw.indexOf("left")] = 255;
  assert.equal(confirmedFocus(query, "chat", invalid), null);
  assert.equal(confirmedFocus(query, "%f", bytes(raw)), null);
});

it("returns only the confirmed pane, allowing a window to appear during launch", () => {
  const reply = { focused_block: true, needs_app_activate: false, rex_block: "left", rex_session: "chat", rex_window: "view" };
  for (const window of [null, "view"]) {
    const pane = read(JSON.stringify({ ...receipt, rex_window: window }))!.pane;
    assert.deepEqual(confirmedFocusResult({ ...reply, rex_session_label: "private" }, pane), reply);
    for (const invalid of [{ focused_block: false }, { rex_block: "right" }, { rex_session: "other" },
      { needs_app_activate: "false" }, { rex_window: "" }]) {
      assert.equal(confirmedFocusResult({ ...reply, ...invalid }, pane), null);
    }
    if (window) assert.equal(confirmedFocusResult({ ...reply, rex_window: "other" }, pane), null);
  }
});
