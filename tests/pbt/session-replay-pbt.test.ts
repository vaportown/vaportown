// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import fc from "fast-check";
import type { BuildlogDataset, BuildlogPromptEvent } from "@vaportown/contracts";
import edition from "../../buildlog/session-map.json";
import map from "../../apps/web/src/data/session-map.generated.json";
import prompts from "../../apps/web/src/data/prompt-map.generated.json";
import {
  all, avatarPath, emptyBoard, fileSession, forkSession, matches, moment, searchIndex, shelfOf,
  type Chapter, type Replay,
} from "../../apps/web/src/data/session-replay.ts";
import { moveCell } from "../../apps/web/src/lib/grid-navigation.ts";

const replay = map as Replay;
const { captured, columns, sessions, topics } = replay;
const keys = sessions.map(s => s.key);

test("only unambiguous deliveries reported by the cutoff supply the public replay", () => {
  const log: BuildlogDataset = JSON.parse(readFileSync("apps/web/public/buildlog.json", "utf8"));
  const { events, attribution } = log.operator!;
  const turns = events.filter(e => e.words > 0 && e.timestampMs <= captured);
  const owner = (e: BuildlogPromptEvent) => (e.provider ?? "antigravity") + ":" + e.sessionKey;
  const commits = log.chapters.flatMap((chapter, i) => chapter.commits.map(c => ({ ...c, chapter: i })));
  const receipts = attribution.deliveries.flatMap(d => {
    const { repo, number, mergedAt, mergeCommitSha } = d.pullRequest;
    const merged = Date.parse(mergedAt);
    if (merged > captured) return [];
    const candidates = turns.filter(e => e.timestampMs <= merged && e.reportedPullRequests?.some(r =>
      r.repo === repo && r.number === number && merged <= r.observedAtMs &&
      r.observedAtMs <= Math.min(captured, e.observedEndMs ?? e.timestampMs)));
    if (!candidates.length) return [];
    assert.deepEqual(candidates.map(e => [e.id, e.sessionKey]), [[d.promptId, d.sessionKey]]);
    const event = candidates[0]!;
    const observed = Math.min(...event.reportedPullRequests!.filter(r =>
      r.repo === repo && r.number === number && r.observedAtMs >= merged).map(r => r.observedAtMs));
    const found = commits.filter(c => c.repo === repo && c.prNumber === number && c.sha === mergeCommitSha);
    assert.equal(found.length, 1);
    const { chapter, subject } = found[0]!;
    const ref = repo + "#" + number;
    const text = subject.replace(/ \(#\d+\)$/, "").replace(/^[a-z]+(?:\([^)]*\))?!?: /, "");
    const summary = (edition.edits as Record<string, string>)[ref] ?? text[0]!.toUpperCase() + text.slice(1);
    return [{ owner: owner(event), ref, merged, observed, chapter, summary }];
  });
  assert.equal(captured, Date.parse(edition.cutoff));
  assert.equal(moment(captured), "Dec 15 · 14:45");
  assert.equal(receipts.length, 735);
  assert.equal(new Set(receipts.map(r => r.ref)).size, 735);
  assert.equal(sessions.length, 94);
  assert.equal(sessions.flatMap(s => s.chapters).length, 264);
  assert.equal(sessions.reduce((n, s) => n + s.turns!, 0), 756);
  assert.deepEqual(keys.toSorted(), Object.keys(edition.labels).sort());
  assert.deepEqual(topics, [...new Set(Object.values(edition.labels).map(s => s.topic))]);
  assert.deepEqual(sessions, sessions.toSorted((a, b) => b.latest - a.latest || a.key.localeCompare(b.key)));
  const groups = Map.groupBy(receipts, r => r.owner);
  assert.equal(groups.size, sessions.length);
  for (const [id, rows] of groups) {
    const key = rows[0]!.ref.replace("#", "-");
    const { label, title, topic, last } = edition.labels[key as keyof typeof edition.labels];
    assert.equal(rows.at(-1)!.ref, last);
    const history = turns.filter(e => owner(e) === id).sort((a, b) => a.timestampMs - b.timestampMs);
    const latest = history.at(-1)!;
    const state = !latest.observedEndMs ? "unknown" : latest.observedEndMs > captured ? "working"
      : latest.timestampMs > rows.at(-1)!.merged ? "followup" : "reported";
    const chapters: Chapter[] = [];
    let changes: string[] = [];
    for (const [i, row] of rows.entries()) {
      changes.push(row.ref);
      if (rows[i + 1]?.chapter === row.chapter) continue;
      chapters.push({ at: row.merged, summary: row.summary, changes });
      changes = [];
    }
    const session = sessions.find(s => s.key === key)!;
    // Exact shape keeps prompt IDs, session keys and raw event fields out of the public asset.
    assert.deepEqual(session, {
      key, title, label, topic: topics.indexOf(topic), state, client: latest.provider ?? "antigravity",
      started: history[0]!.timestampMs, latest: Math.max(latest.timestampMs, ...rows.map(r => r.observed)),
      turns: history.length, chapters, cell: session.cell, near: session.near,
    });
  }
});

test("each mark and cell is unique and the grid keeps more cosine neighbours together than Recent", () => {
  assert.deepEqual(Object.keys(map).sort(), ["captured", "columns", "model", "sessions", "topics"]);
  assert.equal(map.model, prompts.model);
  assert.equal(columns, 11);
  assert.equal(new Set(keys.map(avatarPath)).size, keys.length);
  assert.equal(new Set(sessions.map(s => s.cell)).size, sessions.length);
  for (const { key, cell, near } of sessions) {
    assert.ok(Number.isInteger(cell) && cell >= 0 && cell < columns * Math.ceil(keys.length / columns));
    assert.equal(near.length, 3);
    assert.equal(new Set([key, ...near]).size, 4);
    assert.ok(near.every(k => keys.includes(k)));
  }
  function adjacent(cells: number[]) {
    return sessions.flatMap(({ near }, i) => near.filter(k => {
      const a = cells[i]!, b = cells[keys.indexOf(k)]!;
      return Math.abs(a % columns - b % columns) <= 1 && Math.abs(Math.floor(a / columns) - Math.floor(b / columns)) <= 1;
    })).length;
  }
  assert.ok(adjacent(sessions.map(s => s.cell)) > adjacent(sessions.map((_, i) => i)));
});

test("search finds older changes and keyboard navigation skips filtered sessions in both orders", () => {
  fc.assert(fc.property(fc.constantFrom(...sessions), fc.nat(), (target, offset) => {
    const chapter = target.chapters[offset % target.chapters.length]!;
    const search = "  " + chapter.changes[0]!.toUpperCase() + "  " + target.label;
    const text = searchIndex(target, topics);
    const { topic, state, client } = target;
    assert.ok(matches(target, text, { topic, state, client, search }));
    for (const different of [{ topic: topic + 1 }, { client: "other" }, { state: "other" }, { search: "absent#0" }]) {
      assert.ok(!matches(target, text, { ...all, ...different }));
    }
    const visible = sessions.filter(s => s.topic === topic);
    for (const width of [1, columns]) {
      const order = width === 1 ? visible : visible.toSorted((a, b) => a.cell - b.cell);
      const grid = Array<string | null>(columns * Math.ceil(keys.length / columns)).fill(null);
      const positions = order.map((s, i) => width === 1 ? i : s.cell);
      positions.forEach((cell, i) => { grid[cell] = order[i]!.key; });
      assert.equal(moveCell(grid, width, 0, "Home"), positions[0]);
      assert.equal(moveCell(grid, width, 0, "End"), positions.at(-1));
      positions.forEach((cell, i) => {
        assert.equal(moveCell(grid, width, cell, "ArrowLeft"), positions[i - 1]);
        assert.equal(moveCell(grid, width, cell, "ArrowRight"), positions[i + 1]);
        if (width === 1) {
          assert.equal(moveCell(grid, width, cell, "ArrowUp"), positions[i - 1]);
          assert.equal(moveCell(grid, width, cell, "ArrowDown"), positions[i + 1]);
        }
      });
    }
  }));
});

// spec[ref session.archive.reversible+2]
test("filing affects only the chosen session and leaves each previous board available for undo", () => {
  const move = fc.tuple(fc.constantFrom(...sessions), fc.constantFrom("desk", "later", "archive"));
  fc.assert(fc.property(fc.array(move, { maxLength: 16 }), moves => {
    let board = emptyBoard;
    for (const [target, shelf] of moves) {
      const before = structuredClone(board);
      const next = fileSession(board, target.key, shelf);
      assert.deepEqual(board, before);
      for (const s of sessions) assert.equal(shelfOf(next, s), s === target ? shelf : shelfOf(before, s));
      board = next;
    }
  }));
});

// spec[ref session.timeline.chapter-reader]
test("forks retain only the chosen prefix and never displace an archived session or another fork", () => {
  const occupied = new Set(sessions.map(s => s.cell));
  let board = emptyBoard;
  for (const parent of sessions) {
    board = fileSession(board, parent.key, "archive");
    const original = structuredClone(parent);
    const last = parent.chapters.length - 1;
    for (const invalid of [-1, 0.5, last, last + 1, NaN, Infinity]) {
      assert.throws(() => forkSession(replay, board, parent, invalid), /earlier chapter/);
    }
    for (let index = 0; index < last; index++) {
      const next = forkSession(replay, board, parent, index);
      const branch = next.forks[0]!;
      assert.equal(next.forks.length, board.forks.length + 1);
      assert.equal(branch.parent, parent.key);
      assert.equal(branch.state, "draft");
      assert.equal(branch.turns, undefined);
      assert.deepEqual(branch.near, []);
      assert.deepEqual(branch.chapters, original.chapters.slice(0, index + 1));
      assert.ok(!branch.title.includes(parent.title));
      assert.equal(branch.latest, captured);
      assert.equal(shelfOf(next, parent), "archive");
      assert.equal(shelfOf(next, branch), "desk");
      assert.ok(!occupied.has(branch.cell));
      occupied.add(branch.cell);
      board = next;
    }
    assert.deepEqual(parent, original);
  }
  assert.equal(new Set([...keys, ...board.forks.map(s => s.key)]).size, occupied.size);
});
