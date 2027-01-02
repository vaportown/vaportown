// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { parseFragment } from "parse5";
import { elements, text } from "../support/html";
import { harnessNames, harnessRuns, markedHarnessText } from "../../apps/web/src/lib/harness-names";
import { HARNESS_META } from "../../apps/web/src/data/harnesses";

it("keeps the longest product name and leaves punctuation outside its mark", () => {
  const text = "Claude Code’s, Codex CLI, and Antigravity (agy). Claude, Codex, or agy?";
  assert.deepEqual([...harnessNames(text)].map(({ name, mark }) => [name, mark]), [
    ["Claude Code", "claudecode"], ["Codex CLI", "codex"], ["Antigravity", "antigravity"],
    ["Claude", "claude"], ["Codex", "codex"], ["agy", "antigravity"],
  ]);
});

it("leaves paths, commands, model IDs, and unrelated product names alone", () => {
  for (const text of [
    "vapor claude, vapor codex, vapor agy", "agy usage --json", "agy update", "agy --version",
    "Check agy models", "Claude.ai/path", "CLAUDE.md", "workspace/Claude Code", "Codex.json",
    "Claude-User, ClaudeBot, CodexBar, Codex_1, GPT-Codex, 甲Codex", "me@Codex.dev", "@Codex",
    "https://example.org/guide?name=Claude#Codex", "https://example.org/?tag=1&tag=Codex",
    "Claude Code Router", "Claude Code Usage Monitor", "https://example.org:8080/a?topic=Codex&b=Claude",
    "C:\\Users\\Codex", "Codex/README", "Codex@1", "GitHub#Codex", "Codex-like", "OpenAI/Codex",
  ]) assert.deepEqual([...harnessNames(text)], [], text);
});

it("finds each launch card's mark at the exact text range, including after a non-BMP character", () => {
  const clients = Object.values(HARNESS_META);
  fc.assert(fc.property(fc.array(fc.constantFrom(...clients), { minLength: 1, maxLength: 20 }), list => {
    const text = "🔎 " + list.map(client => client.label).join(", ") + ".";
    const matches = [...harnessNames(text)];
    assert.deepEqual(matches.map(({ start, name, mark }) => [text.slice(start, start + name.length), mark]),
      list.map(({ label, mark }) => [label, mark]));
  }));
});

it("preserves selectable text and escaping when a name touches punctuation or markup", () => {
  const token = fc.constantFrom("Claude Code", "Claude", "Codex CLI", "Antigravity", "Grok Build", "agy", "💡", " ", " ‘", "’, ",
    "&", "<aside>", "</span>", "<img>", "&amp;", "https://example.org/?a=Claude", "x.y", " Router");
  fc.assert(fc.property(fc.array(token, { maxLength: 50 }), parts => {
    const source = parts.join("");
    const runs = [...harnessRuns(source)];
    assert.equal(runs.map(run => run.text).join(""), source);
    const escaped = source.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const node = parseFragment(markedHarnessText(escaped));
    assert.equal(text(node), source);
    assert.equal(elements(node, "aside").length, 0);
    const images = elements(node, "img").map(icon => Object.fromEntries(icon.attrs.map(a => [a.name, a.value])));
    assert.deepEqual(images.map(icon => icon.src), runs.flatMap(run => run.src ? [run.src] : []));
    for (const image of images) {
      assert.equal(image.alt, "");
      assert.match(image.src, /^\/marks\/[a-z0-9-]+\.svg$/);
    }
  }));
});

it("marks OpenCode beside the clients that have a subscription, and leaves its file and package names alone", () => {
  assert.deepEqual(Object.keys(HARNESS_META), ["claude-code", "codex", "antigravity", "grok"]);
  assert.equal([...harnessRuns("Grok Build")][0]?.src, "/marks/grok.svg");
  assert.deepEqual([...harnessNames("vapor grok, grok --version, Grok 4.7, and grok-5-beta")], []);
  assert.equal([...harnessRuns("Codex and OpenCode")].find(run => run.text === "OpenCode")?.src, "/marks/opencode.svg");
  assert.deepEqual([...harnessNames("vapor opencode, Oh My OpenCode, OpenCode.json, and openrouter/OpenCode")], []);
});
