// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import fc from "fast-check";
import { archive, byline, clock, days, selectDays, study, totalPrompts, totalWords } from "../../apps/web/src/data/prompt-archive.ts";

test("the ten-day selection stays in buildlog time across readers’ time zones", () => {
  assert.deepEqual(days.map(d => d.iso), Array.from({ length: 10 }, (_, i) => "2026-12-" + String(i + 4).padStart(2, "0")));
  assert.equal(days[0]?.title, "Friday, December 4");
  assert.ok(days.every(d => d.excerpts.length >= 4));
  assert.deepEqual(days.flatMap(day => day.excerpts), archive.excerpts);
  assert.equal(archive.excerpts.length, 56);
  assert.match(archive.excerpts[0]!.quote, /^ok yeah let's build vapor/);
  assert.equal(archive.excerpts.at(-1)?.id, "vp-19");
  assert.equal(byline(archive.excerpts.at(-1)!), "Conversation in Antigravity");
  assert.equal(clock(archive.excerpts.find(p => p.id === "vp-05")!), "19:22");
});

test("search preserves chronology and clearing restores the entire calendar", () => {
  fc.assert(fc.property(fc.constantFrom(...archive.excerpts), fc.nat(), (target, offset) => {
    const word = target.quote.split(/\s+/);
    const term = word[offset % word.length]!.toUpperCase();
    for (const query of [term, target.client, target.change, clock(target), target.timestamp.slice(0, 10)]) {
      const groups = selectDays("  " + query + " ");
      assert.ok(groups.every(g => g.excerpts.length > 0));
      const matches = groups.flatMap(g => g.excerpts);
      assert.ok(matches.includes(target));
      assert.deepEqual(matches, archive.excerpts.filter(p => matches.includes(p)));
    }
    assert.deepEqual(selectDays("  "), days);
  }));
  assert.deepEqual(selectDays("intentionally absent"), []);
  assert.deepEqual(selectDays("dec 13").map(day => day.iso), ["2026-12-13"]);
});

test("Markdown and JSON carry the same original words and commit links", () => {
  const read = (name: string) => readFileSync("apps/web/public/prompts." + name, "utf8");
  const md = read("md");
  const { recent, ...publicArchive } = JSON.parse(read("json"));
  assert.deepEqual(publicArchive, archive);
  assert.deepEqual(recent, JSON.parse(readFileSync("apps/web/src/data/prompt-activity.generated.json", "utf8")));
  for (const { date } of recent.days) assert.ok(md.includes("/buildlog#day-" + date));
  for (const day of days) {
    assert.ok(md.includes("/buildlog#day-" + day.iso));
    for (const p of day.excerpts) {
      assert.ok(md.includes("> " + p.quote.replaceAll("\n", "\n> ")));
      assert.ok(md.includes("/prompts#prompt-" + p.id));
      assert.ok(md.includes("](" + p.url + ")"));
    }
  }
});

test("the ten-day study totals reconcile across each reading", () => {
  assert.equal(totalPrompts, 949);
  assert.equal(totalWords, 65502);
  assert.equal(study.median, 23);
  assert.equal(study.opening.median, 45);
  assert.equal(study.followUp.median, 20);
  for (const group of [study.days, study.lengths, [study.opening, study.followUp]]) {
    assert.equal(group.reduce((n, row) => n + row.prompts, 0), totalPrompts);
    assert.equal(group.reduce((n, row) => n + row.words, 0), totalWords);
  }
});
