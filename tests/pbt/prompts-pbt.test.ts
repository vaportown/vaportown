// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import fc from "fast-check";
import { archive, byline, clock, days, selectDays, study, totalPrompts, totalWords } from "../../apps/web/src/data/prompt-archive.ts";
import { cells, dayOf, filterPrompts, mapColumns, moveCell, relatedTo, topicFrame, topicOf, topics } from "../../apps/web/src/data/prompt-map.ts";
import layout from "../../apps/web/src/data/prompt-map.generated.json";
import dayCounts from "../../apps/web/src/data/prompt-days.generated.json";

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
  const { recent, map, topics: index, ...publicArchive } = JSON.parse(read("json"));
  assert.deepEqual(publicArchive, archive);
  assert.deepEqual(index, topics);
  assert.deepEqual(map, layout);
  for (const topic of topics) assert.ok(md.includes(topic.summary));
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

test("each excerpt belongs to one topic, cell and day with three distinct published neighbours", () => {
  const ids = archive.excerpts.map(p => p.id).sort();
  assert.deepEqual(topics.flatMap(topic => Object.keys(topic.labels)).sort(), ids);
  assert.deepEqual(cells.flatMap(cell => cell ? [cell.id] : []).sort(), ids);
  assert.deepEqual(dayCounts, Object.fromEntries(days.map(day => [day.iso, day.excerpts.length])));
  for (const entry of archive.excerpts) {
    const cell = cells.find(c => c?.id === entry.id)!;
    assert.equal(cell.topic, topicOf(entry));
    assert.equal(cell.label, cell.topic.labels[entry.id]);
    assert.equal(dayOf(entry).iso, entry.timestamp.slice(0, 10));
    const neighbours = relatedTo(entry);
    assert.equal(neighbours.length, 3);
    assert.equal(new Set(neighbours).size, 3);
    assert.ok(neighbours.every(other => other !== entry && archive.excerpts.includes(other)));
  }
});

test("the map preserves more semantic neighbours than filling the same grid by date", () => {
  function adjacent(order: (string | undefined)[]) {
    return archive.excerpts.filter(entry => {
      const i = order.indexOf(entry.id);
      return relatedTo(entry).some(other => {
        const j = order.indexOf(other.id);
        return Math.abs(i % mapColumns - j % mapColumns) <= 1 &&
          Math.abs(Math.floor(i / mapColumns) - Math.floor(j / mapColumns)) <= 1;
      });
    }).length;
  }
  assert.ok(adjacent(cells.map(cell => cell?.id)) > adjacent(archive.excerpts.map(entry => entry.id)));
});

test("choosing a topic frames all its cells without changing their relative positions", () => {
  assert.deepEqual(topicFrame(""), { slots: cells, columns: mapColumns });
  for (const topic of topics) {
    const { slots, columns } = topicFrame(topic.id);
    assert.equal(slots.length % columns, 0);
    const members = cells.filter(p => p?.topic === topic);
    assert.deepEqual(slots.filter(p => p?.topic === topic), members);
    const start = cells.indexOf(slots[0]!);
    slots.forEach((cell, i) => {
      assert.equal(cell, cells[start + Math.floor(i / columns) * mapColumns + i % columns]);
    });
    assert.ok(slots.slice(0, columns).some(p => p?.topic === topic));
    assert.ok(slots.slice(-columns).some(p => p?.topic === topic));
    for (const column of [0, columns - 1]) assert.ok(slots.some((p, i) => p?.topic === topic && i % columns === column));
  }
});

test("topic counts use the search, then the same intersection drives the map and the calendar", () => {
  fc.assert(fc.property(fc.constantFrom(...archive.excerpts), fc.constantFrom(...topics), (entry, topic) => {
    for (const search of [entry.client, dayOf(entry).short, entry.change, ""]) {
      const hits = selectDays(search).flatMap(day => day.excerpts);
      const expected = hits.filter(p => topicOf(p) === topic);
      const result = filterPrompts(search, topic.id);
      assert.deepEqual(result.entries, expected);
      assert.equal(result.total, hits.length);
      assert.equal(result.counts.get(topic.id) ?? 0, expected.length);
      assert.equal([...result.counts.values()].reduce((a, b) => a + b, 0), hits.length);
      assert.deepEqual(result.visible, new Set(expected.map(p => p.id)));
      assert.ok(result.selection.every(day => day.excerpts.length > 0));
    }
  }));
});

test("the keyboard reaches every result and skips holes in both directions", () => {
  fc.assert(fc.property(fc.array(fc.boolean(), { maxLength: 64 }), fc.integer({ min: 1, max: 8 }), (mask, width) => {
    const ids = mask.map((visible, i) => visible ? String(i) : null);
    const positions = mask.flatMap((visible, i) => visible ? [i] : []);
    assert.equal(moveCell(ids, width, 0, "Home"), positions.at(0));
    assert.equal(moveCell(ids, width, 0, "End"), positions.at(-1));
    positions.forEach((pos, i) => {
      assert.equal(moveCell(ids, width, pos, "ArrowRight"), positions[i + 1]);
      assert.equal(moveCell(ids, width, pos, "ArrowLeft"), positions[i - 1]);
      for (const dir of [-1, 1]) {
        const next = moveCell(ids, width, pos, dir === 1 ? "ArrowDown" : "ArrowUp");
        const valid = positions.filter(n => (Math.floor(n / width) - Math.floor(pos / width)) * dir > 0);
        assert.ok(next === undefined ? valid.length === 0 : valid.includes(next));
      }
    });
  }));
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
