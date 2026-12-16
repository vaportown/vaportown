// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { archive, buildlogDay, byline, clock, days, dayTitle, method, note, number, period, share, study, totalPrompts, totalWords } from "../apps/web/src/data/prompt-archive.ts";

import { isHumanBuildlogPrompt } from "../packages/domain/src/buildlog-transcript.ts";

const origin = "https://vapor.town";
const project = new URL("../", import.meta.url);
const mode = process.argv[2];
assert(["build", "check"].includes(mode), "Usage: npm run prompts:build or npm run prompts:check");

// Publish only checked-in excerpts and aggregate summaries. The build never reads session logs.
const { commits } = JSON.parse(await readFile(new URL("buildlog/commits.cache.json", project), "utf8"));
const times = new Map(commits.map(c => [c.commitUrl, c.timestampMs]));
const ids = new Set();
let previous = 0;
assert.deepEqual(Object.keys(archive).sort(), ["excerpts", "intro", "study", "title"]);
assert(archive.excerpts.length >= days.length * 4);
assert.deepEqual(Object.keys(study).sort(), ["days", "followUp", "lengths", "median", "opening"]);
const expectedDates = Array.from({ length: 10 }, (_, i) => "2026-12-" + String(i + 4).padStart(2, "0"));
assert.deepEqual(days.map(day => day.date), expectedDates);
for (const day of study.days) {
  assert.deepEqual(Object.keys(day).sort(), ["date", "median", "prompts", "theme", "words"]);
  assert(day.theme.trim());
}
for (const group of [study.days, study.lengths, [study.opening, study.followUp]]) {
  assert(group.every(row => Number.isSafeInteger(row.prompts) && row.prompts > 0 &&
    Number.isSafeInteger(row.words) && row.words >= 0));
  assert.equal(group.reduce((sum, row) => sum + row.prompts, 0), totalPrompts);
  assert.equal(group.reduce((sum, row) => sum + row.words, 0), totalWords);
}
for (const row of study.lengths) assert.deepEqual(Object.keys(row).sort(), ["label", "prompts", "words"]);
for (const row of [study.opening, study.followUp]) {
  assert.deepEqual(Object.keys(row).sort(), ["median", "prompts", "words"]);
}
assert(days.every(day => day.excerpts.length >= 4));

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

const { operator } = JSON.parse(await readFile(new URL("apps/web/src/data/buildlog.generated.json", project), "utf8"));
const counts = new Map();
const studyEnd = study.days.at(-1).date;
let latest = "";
for (const event of operator.events.filter(isHumanBuildlogPrompt)) {
  const local = new Date(event.timestampMs - 4 * 60 * 60 * 1000).toISOString();
  const date = local.slice(0, 10);
  if (date <= studyEnd) continue;
  counts.set(date, (counts.get(date) ?? 0) + 1);
  if (local > latest) latest = local;
}
const recent = {
  latestPromptAt: latest ? latest.slice(0, 19) + "-04:00" : null,
  days: [...counts].sort(([a], [b]) => b.localeCompare(a)).map(([date, prompts]) => ({ date, prompts })),
};

const lines = [
  "# " + archive.title, "", period, "", archive.intro, "", note, "",
  number(totalPrompts) + " prompts studied · " + study.median + " median words · " + archive.excerpts.length + " excerpts", "",
  "[Buildlog](" + origin + "/buildlog) · [JSON](" + origin + "/prompts.json)", "",
];
for (const day of days) {
  lines.push(
    "## " + day.title + " · " + day.theme, "",
    day.prompts + " prompts studied · " + day.median + " median words", "",
    "[Day in the buildlog](" + origin + buildlogDay(day.iso) + ")", "",
  );
  for (const entry of day.excerpts) {
    lines.push(
      `[${clock(entry)}](${origin}/prompts#prompt-${entry.id}) · ${byline(entry)}`, "",
      "> " + entry.quote.replaceAll("\n", "\n> "), "",
      `[${entry.change}](${entry.url})`, "",
    );
  }
}

if (recent.latestPromptAt) {
  lines.push("## Recent prompt activity", "",
    "Daily human-prompt counts from the buildlog after December 13. Latest recorded prompt " +
      dayTitle(recent.latestPromptAt.slice(0, 10)) + " at " + recent.latestPromptAt.slice(11, 16) + " (UTC−4).", "",
    "| Day | Recorded prompts |", "| --- | ---: |");
  for (const { date, prompts } of recent.days) {
    lines.push("| [" + dayTitle(date) + "](" + origin + buildlogDay(date) + ") | " + number(prompts) + " |");
  }
  lines.push("");
}

lines.push("## How long were the prompts?", "",
  "The " + study.opening.prompts + " openings had a median of " + study.opening.median +
    " words. The " + study.followUp.prompts + " follow-ups had a median of " + study.followUp.median + ".", "",
  "| Words | Prompts | Share of prompts | Total words | Share of words |",
  "| --- | ---: | ---: | ---: | ---: |");
for (const row of study.lengths) {
  lines.push("| " + [row.label, row.prompts, share(row.prompts, totalPrompts), row.words, share(row.words, totalWords)].join(" | ") + " |");
}
lines.push("", "### How the study counted prompts", "", method, "");

for (const [file, text] of [
  ["apps/web/public/prompts.md", lines.join("\n")],
  ["apps/web/public/prompts.json", JSON.stringify({ ...archive, recent }, null, 2) + "\n"],
  ["apps/web/src/data/prompt-activity.generated.json", JSON.stringify(recent, null, 2) + "\n"],
]) {
  const url = new URL(file, project);
  if (mode === "build") await writeFile(url, text);
  else assert(await readFile(url, "utf8") === text, file + " differs. Run npm run prompts:build.");
}
console.log(`prompts:${mode} OK (${ids.size} excerpts over ${days.length} days)`);
