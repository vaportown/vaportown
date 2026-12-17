// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const states = {
  working: "In progress", followup: "Follow-up", reported: "Reported", unknown: "Unknown",
  attention: "Needs you", ready: "Ready", exited: "Exited", failed: "Failed", draft: "Fork",
};
export const clients = { claude: "Claude Code", antigravity: "Antigravity", codex: "Codex" };
export const shelves = { desk: "Working", later: "Later", archive: "Archive" };
export type Shelf = keyof typeof shelves;

export type Chapter = { at: number; summary: string; changes: string[] };
export type Session = {
  key: string;
  client: keyof typeof clients;
  state: keyof typeof states;
  label: string;
  title: string;
  topic: number;
  cell: number;
  started: number;
  latest: number;
  turns?: number;
  near: string[];
  chapters: Chapter[];
  parent?: string;
};
export type Replay = { captured: number; columns: number; topics: string[]; sessions: Session[] };
export type Filters = { search: string; topic: number; client: string; state: string };
export const all: Filters = { search: "", topic: -1, client: "", state: "" };

const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/Puerto_Rico", month: "short", day: "numeric" });
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Puerto_Rico", hour: "2-digit", minute: "2-digit" });
export const dateLabel = (ms: number) => day.format(ms);
export const timeLabel = (ms: number) => clock.format(ms);
export const moment = (ms: number) => dateLabel(ms) + " · " + timeLabel(ms);

export function searchIndex(session: Session, topics: string[]) {
  return [
    session.title, session.label, topics[session.topic], clients[session.client], states[session.state],
    moment(session.latest), ...session.chapters.flatMap(c => [c.summary, moment(c.at), ...c.changes]),
  ].join("\n").toLowerCase();
}

export function matches(session: Session, text: string, filter: Filters) {
  return (!filter.client || filter.client === session.client)
    && (!filter.state || filter.state === session.state)
    && (filter.topic === -1 || filter.topic === session.topic)
    && filter.search.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}

// spec[ref session.archive.reversible+2] A shelf is just a display choice in the replay.
// The original row and its map position never change.
export type Board = { filed: Record<string, Shelf>; forks: Session[] };
export const emptyBoard: Board = { filed: {}, forks: [] };
export const shelfOf = (board: Board, session: Session): Shelf => board.filed[session.key] ?? "desk";

export function fileSession(board: Board, key: string, shelf: Shelf): Board {
  return { ...board, filed: { ...board.filed, [key]: shelf } };
}

export function forkSession(replay: Replay, board: Board, parent: Session, index: number): Board {
  if (!Number.isInteger(index) || index < 0 || index >= parent.chapters.length - 1) {
    throw new Error("Choose an earlier chapter.");
  }
  const { columns } = replay;
  // Fill the closest empty slot, then extend the map. Never displace a
  // hidden session or carry its later turns or neighbours into the branch.
  const occupied = new Set([...replay.sessions, ...board.forks].map(s => s.cell));
  const slots = Math.ceil((Math.max(...occupied) + 1) / columns) * columns;
  const distance = (i: number) => (parent.cell % columns - i % columns) ** 2 +
    (Math.floor(parent.cell / columns) - Math.floor(i / columns)) ** 2;
  let cell = slots;
  for (let i = 0; i < slots; i++) {
    if (!occupied.has(i) && (cell === slots || distance(i) < distance(cell))) cell = i;
  }
  const number = board.forks.length + 1;
  const branch: Session = {
    key: "branch-" + number, cell, parent: parent.key, topic: parent.topic, client: parent.client,
    label: "Fork " + number, title: "Fork " + number + " · Chapter " + (index + 1),
    started: replay.captured, latest: replay.captured, chapters: parent.chapters.slice(0, index + 1),
    near: [], state: "draft",
  };
  return { ...board, forks: [branch, ...board.forks] };
}

// The two halves of a small, stable mark share a silhouette. Only the ink
// follows the topic. Neither the time order nor the session state is a seed.
export function avatarPath(key: string) {
  let bits = 2166136261;
  for (const char of key) bits = Math.imul(bits ^ char.charCodeAt(0), 16777619);
  let path = "";
  for (let y = 0; y < 9; y++) {
    bits ^= bits << 13;
    bits ^= bits >>> 17;
    bits ^= bits << 5;
    const mask = ((bits >>> 9) & 31) | (1 << (1 + (bits >>> 1) % 4));
    for (let x = 0; x < 9; x++) {
      const col = Math.min(x, 8 - x);
      if (col === 0 && (y === 0 || y === 8)) continue;
      if (mask & (1 << col)) path += "M" + x + " " + y + "h1v1h-1z";
    }
  }
  return path;
}
