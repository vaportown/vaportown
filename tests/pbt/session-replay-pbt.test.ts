// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import edition from "../../buildlog/session-map.json";
import map from "../../apps/web/src/data/session-map.generated.json";
import {
  all, avatarPath, emptyBoard, fileSession, forkSession, matches, moment, searchIndex, shelfOf,
  type Replay,
} from "../../apps/web/src/data/session-replay.ts";
import { moveCell } from "../../apps/web/src/lib/grid-navigation.ts";

const replay = map as Replay;
const { captured, columns, sessions, topics } = replay;
const keys = sessions.map(s => s.key);

test("the frozen public session replay matches its editorial labels, counts, and sanitized shape", () => {
  assert.equal(captured, Date.parse(edition.cutoff));
  assert.equal(moment(captured), "Dec 15 · 14:45");
  assert.equal(sessions.length, 94);
  assert.equal(sessions.flatMap(s => s.chapters).length, 264);
  const refs = sessions.flatMap(s => s.chapters.flatMap(c => c.changes));
  assert.equal(refs.length, 735);
  assert.equal(new Set(refs).size, 735);
  assert.equal(sessions.reduce((n, s) => n + s.turns!, 0), 756);
  assert.deepEqual(keys.toSorted(), Object.keys(edition.labels).sort());
  assert.deepEqual(topics, [...new Set(Object.values(edition.labels).map(s => s.topic))]);
  assert.deepEqual(sessions, sessions.toSorted((a, b) => b.latest - a.latest || a.key.localeCompare(b.key)));
  for (const session of sessions) {
    const { label, title, topic, last } = edition.labels[session.key as keyof typeof edition.labels];
    assert.equal(session.label, label);
    assert.equal(session.title, title);
    assert.equal(topics[session.topic], topic);
    assert.equal(session.chapters.at(-1)!.changes.at(-1), last);
    assert.deepEqual(
      Object.keys(session).sort(),
      ["cell", "chapters", "client", "key", "label", "latest", "near", "started", "state", "title", "topic", "turns"],
    );
  }
});

test("each mark and cell is unique and the grid keeps more cosine neighbours together than Recent", () => {
  assert.deepEqual(Object.keys(map).sort(), ["captured", "columns", "model", "sessions", "topics"]);
  assert.equal(typeof map.model, "string");
  assert.ok(map.model.length > 0);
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
