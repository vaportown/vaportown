// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { markSource } from "../data/mark-source";
import { HARNESS_META, OPENCODE_CLIENT } from "../data/harnesses";

const names = new Map<string, string>([
  ...Object.values(HARNESS_META).map(({ label, mark }) => [label, mark] as const),
  [OPENCODE_CLIENT.label, OPENCODE_CLIENT.mark],
  ["Claude", "claude"],
  ["Codex CLI", HARNESS_META.codex.mark],
  ["Antigravity CLI", HARNESS_META.antigravity.mark],
  [HARNESS_META.antigravity.binary, HARNESS_META.antigravity.mark],
]);

// Match the longest registered name before testing its surroundings. In
// particular, a rejected wrapper name must not fall back to a shorter brand.
const alternatives = [...names.keys()]
  .sort((a, b) => b.length - a.length)
  .map(name => name.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&"))
  .join("|");
const mentions = new RegExp(String.raw`https?://\S+|(?<![\p{L}\p{N}_.@/\\=#-])(${alternatives})`, "gu");

// Call on visible text runs, after parsing links and setting code aside.
export function* harnessNames(text: string) {
  for (const match of text.matchAll(mentions)) {
    const name = match[1];
    if (!name) continue;
    const start = match.index;
    const after = text.slice(start + name.length);
    if (/^(?:[\p{L}\p{N}_@\\-]|[./]\w)/u.test(after)) continue;
    if (name === "Claude Code" && /^ (?:Router|Usage Monitor)\b/.test(after)) continue;
    if (name === OPENCODE_CLIENT.label && text.endsWith("Oh My ", start)) continue;
    // Avoid a second icon in "Antigravity (agy)" and keep CLI examples literal.
    if (name === "agy" && (text.endsWith("vapor ", start) || text.endsWith("Antigravity (", start)
      || /^ (?:-|usage\b|models\b|update\b)/.test(after))) continue;
    yield { start, name, mark: names.get(name)! };
  }
}

// Share the same boundaries across React, the static Markdown renderer, and
// enhanced selects. Only the registry can supply an image source.
export function* harnessRuns(text: string) {
  let cursor = 0;
  for (const { start, name, mark } of harnessNames(text)) {
    if (start > cursor) yield { start: cursor, text: text.slice(cursor, start) };
    yield { start, text: name, src: markSource(mark) };
    cursor = start + name.length;
  }
  if (!cursor || cursor < text.length) yield { start: cursor, text: text.slice(cursor) };
}

// Only use on an escaped leaf text token, before the renderer adds HTML.
export function markedHarnessText(escapedText: string) {
  let result = "";
  for (const { text, src } of harnessRuns(escapedText)) {
    result += src ? '<span class="harness-name" data-type="ui"><img src="' + src +
      '" width="16" height="16" alt="" fetchpriority="low">' + text + '</span>' : text;
  }
  return result;
}

export function harnessOption(text: string, doc: Document) {
  const fragment = doc.createDocumentFragment();
  for (const run of harnessRuns(text)) {
    if (!run.src) {
      fragment.append(run.text);
      continue;
    }
    const span = doc.createElement("span");
    span.className = "harness-name";
    span.dataset.type = "ui";
    const icon = doc.createElement("img");
    icon.fetchPriority = "low";
    icon.src = run.src;
    icon.width = icon.height = 16;
    icon.alt = "";
    span.append(icon, run.text);
    fragment.append(span);
  }
  return fragment;
}
