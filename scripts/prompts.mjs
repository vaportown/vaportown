// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { archive, buildlogDay, byline, clock, days, note, period } from "../apps/web/src/data/prompt-archive.ts";

const origin = "https://vapor.town";
const project = new URL("../", import.meta.url);
const mode = process.argv[2];
assert(["build", "check"].includes(mode), "Usage: npm run prompts:build or npm run prompts:check");

// Read only the short, public selection. Never derive quotations from session logs.
const { commits } = JSON.parse(await readFile(new URL("buildlog/commits.cache.json", project), "utf8"));
const times = new Map(commits.map(c => [c.commitUrl, c.timestampMs]));
const ids = new Set();
let previous = 0;
assert.deepEqual(Object.keys(archive).sort(), ["excerpts", "intro", "title"]);
assert(archive.excerpts.length > 0);
for (const entry of archive.excerpts) {
  const { id, timestamp, client, conversation, quote, change, url } = entry;
  const fields = ["id", "timestamp", "client", "quote", "change", "url"];
  if (conversation === true) fields.push("conversation");
  assert.deepEqual(Object.keys(entry).sort(), fields.sort(), "Unexpected public fields");
  assert.match(id, /^[a-z0-9-]+$/);
  assert(!ids.has(id), "Duplicate excerpt " + id);
  ids.add(id);
  assert(["Antigravity", "Claude Code", "Codex"].includes(client), "Unknown agent for " + id);
  assert.match(timestamp, /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d-04:00$/);
  assert(days.some(day => day.excerpts.includes(entry)), "Outside the first ten days at " + id);
  assert(Date.parse(timestamp) > previous, "Check chronology at " + id);
  previous = Date.parse(timestamp);
  assert(quote.trim() && change.trim(), "Missing excerpt or commit label for " + id);
  assert.match(url, /^https:\/\/github\.com\/vaportown\/[\w.-]+\/commit\/[0-9a-f]{40}$/);
  assert(times.get(url) >= previous, "Expected a related buildlog commit at or after " + id);
}

const lines = [
  "# " + archive.title, "", period, "", archive.intro, "", note, "",
  "[Buildlog](" + origin + "/buildlog) · [JSON](" + origin + "/prompts.json)", "",
];
for (const day of days) {
  lines.push("## " + day.title, "", "[Day in the buildlog](" + origin + buildlogDay(day.iso) + ")", "");
  if (!day.excerpts.length) lines.push("No excerpts selected for this day.", "");
  for (const entry of day.excerpts) {
    lines.push(
      `[${clock(entry)}](${origin}/prompts#prompt-${entry.id}) · ${byline(entry)}`, "",
      "> " + entry.quote.replaceAll("\n", "\n> "), "",
      `[${entry.change}](${entry.url})`, "",
    );
  }
}

for (const [file, text] of [
  ["prompts.md", lines.join("\n")],
  ["prompts.json", JSON.stringify(archive, null, 2) + "\n"],
]) {
  const url = new URL("apps/web/public/" + file, project);
  if (mode === "build") await writeFile(url, text);
  else assert(await readFile(url, "utf8") === text, file + " differs. Run npm run prompts:build.");
}
console.log(`prompts:${mode} OK (${ids.size} excerpts over ${days.length} days)`);
