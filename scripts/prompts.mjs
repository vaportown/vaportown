// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { topics, topicOf, mapMethod, mapPaper } from "../apps/web/src/data/prompt-map.ts";
import layout from "../apps/web/src/data/prompt-map.generated.json" with { type: "json" };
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

// Map data may only refer to the reviewed collection. A recent count refresh
// must work offline, without a model, vectors, or a second copy of any prompt.
const covered = new Set();
const topicIds = new Set();
for (const topic of topics) {
  assert.deepEqual(Object.keys(topic).sort(), ["id", "labels", "name", "summary"]);
  assert.match(topic.id, /^[a-z-]+$/);
  assert(!topicIds.has(topic.id));
  topicIds.add(topic.id);
  assert(topic.name.trim() && topic.summary.trim() && Object.keys(topic.labels).length);
  for (const [id, label] of Object.entries(topic.labels)) {
    assert(ids.has(id) && !covered.has(id), "Unknown or repeated topic member " + id);
    covered.add(id);
    assert(label.trim() && label.length <= 8, "Check the map label for " + id);
  }
}
assert.deepEqual(covered, ids, "Each published excerpt needs a topic");
assert.deepEqual(Object.keys(layout).sort(), ["cells", "columns", "inputSha256", "model"]);
assert.match(layout.model, /^mlx-community\/embeddinggemma-2-4bit@[a-f0-9]{40}$/);
const inputs = archive.excerpts.map(p => [p.id, p.change, p.quote, topicOf(p).id]);
assert.equal(layout.inputSha256, createHash("sha256").update(JSON.stringify(inputs)).digest("hex"),
  "Prompt map is stale. Run uv run scripts/prompt-map.py on a host with the pinned model.");
assert(Number.isSafeInteger(layout.columns) && layout.columns > 0);
assert.equal(layout.cells.length, Math.ceil(ids.size / layout.columns) * layout.columns);
const mapped = new Set();
for (const cell of layout.cells) {
  if (cell === null) continue;
  assert.deepEqual(Object.keys(cell).sort(), ["id", "related"]);
  assert(ids.has(cell.id) && !mapped.has(cell.id), "Unknown or repeated map cell " + cell.id);
  mapped.add(cell.id);
  assert(Array.isArray(cell.related) && cell.related.length === 3 && new Set(cell.related).size === 3);
  assert(cell.related.every(id => id !== cell.id && ids.has(id)), "Invalid related link for " + cell.id);
}
assert.deepEqual(mapped, ids, "Each published excerpt needs a cell");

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

const excerptCounts = Object.fromEntries(days.map(day => [day.iso, day.excerpts.length]));
const lines = [
  "# " + archive.title, "", period, "", archive.intro, "", note, "",
  number(totalPrompts) + " prompts studied · " + study.median + " median words · " + archive.excerpts.length + " excerpts", "",
  "[Buildlog](" + origin + "/buildlog) · [JSON](" + origin + "/prompts.json)", "",
];
lines.push("## Prompts by topic", "", mapMethod, "",
  "The [map](" + origin + "/prompts#prompt-map) uses t-SNE and [ShuffleSnap](" + mapPaper + ") to place the excerpts.", "");
for (const topic of topics) {
  lines.push("### " + topic.name + " · " + Object.keys(topic.labels).length, "", topic.summary, "",
    Object.entries(topic.labels).map(([id, label]) => `[${label}](${origin}/prompts#prompt-${id})`).join(" · "), "");
}
for (const day of days) {
  lines.push(
    "## " + day.title + " · " + day.theme, "",
    day.prompts + " prompts studied · " + day.median + " median words", "",
    "[Day in the buildlog](" + origin + buildlogDay(day.iso) + ")", "",
  );
  for (const entry of day.excerpts) {
    lines.push(
      `[${clock(entry)}](${origin}/prompts#prompt-${entry.id}) · ${byline(entry)} · ${topicOf(entry).name}`, "",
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
  ["apps/web/public/prompts.json", JSON.stringify({ ...archive, recent, topics, map: layout }, null, 2) + "\n"],
  ["apps/web/src/data/prompt-days.generated.json", JSON.stringify(excerptCounts, null, 2) + "\n"],
  ["apps/web/src/data/prompt-activity.generated.json", JSON.stringify(recent, null, 2) + "\n"],
]) {
  const url = new URL(file, project);
  if (mode === "build") await writeFile(url, text);
  else assert(await readFile(url, "utf8") === text, file + " differs. Run npm run prompts:build.");
}
console.log(`prompts:${mode} OK (${ids.size} excerpts over ${days.length} days)`);
