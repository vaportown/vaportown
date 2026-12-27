// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { FieldRecord, HostedBoard } from "@vaportown/contracts";
import { matchingChoices } from "@vaportown/ui/search-select";
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { FieldPicker } from "./FieldPicker";

export const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" });
const day = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function Time({ ms }: { ms: number }) {
  return <time dateTime={new Date(ms).toISOString()}>{date.format(ms)} UTC</time>;
}

export function BoardTitle({ boards, current, choose, disabled }: {
  boards: readonly HostedBoard[]; current: HostedBoard | undefined; choose: (id: string) => void; disabled: boolean;
}) {
  const options = useMemo(() => boards.map(board => ({
    value: board.id, label: board.name, detail: `v${board.version} · ${date.format(board.updatedAtMs)} UTC`,
  })), [boards]);
  return <div className="hf-stack hf-title">
    {boards.length > 1
      ? <FieldPicker name="Board" value={current?.id ?? ""} options={options} change={choose} disabled={disabled} />
      : <strong>{current?.name}</strong>}
    {current && <span className="hf-meta">Version {current.version} · Saved <Time ms={current.updatedAtMs} /></span>}
  </div>;
}

// Imports always show the full path and inert source before a person approves a save.
export function RecordText({ entry }: { entry: FieldRecord }) {
  return <>
    <span className="hf-row hf-meta">
      <strong className={`hf-${entry.kind}`}>{entry.kind === "decision" ? "Decision" : "Note"}</strong>
      <code>{entry.topic}</code>
      <Time ms={entry.at * 1000} />
    </span>
    <span className="hf-text" dir="auto">{entry.text}</span>
    {entry.file && <code className="hf-path">{entry.file}</code>}
    {entry.source && <span className="hf-path">{entry.source}</span>}
  </>;
}

function choices(counts: Map<string, number>) {
  return [...counts.keys()].sort().map(value => ({
    label: value, value, detail: String(counts.get(value)),
  }));
}

const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);

function indexBoards(boards: readonly HostedBoard[]) {
  const topics = new Map<string, number>(), files = new Map<string, number>();
  let decisions = 0;
  const rows = boards.flatMap(board => board.entries.map((entry, index) => {
    topics.set(entry.topic, 1 + (topics.get(entry.topic) ?? 0));
    if (entry.file) files.set(entry.file, 1 + (files.get(entry.file) ?? 0));
    if (entry.kind === "decision") decisions++;
    const text = [entry.text, entry.topic, entry.file, entry.source, board.name].join("\n").toLowerCase();
    return { entry, board, key: `${board.id}:${board.version}:${index}`, text };
  })).sort((a, b) => b.entry.at - a.entry.at);
  const kinds = [
    { value: "decision", label: "Decisions", detail: String(decisions) },
    { value: "note", label: "Notes", detail: String(rows.length - decisions) },
  ];
  return { rows, topics: choices(topics), files: choices(files), kinds };
}

function highlight(value: string, query: string, excerpt = false) {
  if (!query) return value;
  const lower = value.toLowerCase();
  const start = lower.indexOf(query);
  if (start < 0 || lower.length !== value.length) return value;
  const end = start + query.length;
  // Keep a late match inside the collapsed preview. Expanding restores every character.
  const before = value.slice(0, start);
  const context = excerpt && start > 44 ? Array.from(before).slice(-18).join("") : before;
  return <>{context !== before && <>
    <span className="hf-prefix">{before.slice(0, -context.length)}</span><span className="hf-ellipsis">…</span>
  </>}{context}<mark>{value.slice(start, end)}</mark>{value.slice(end)}</>;
}

type Inspect = (entry: FieldRecord) => ReactNode;

function RecordRow({ entry, board, query, openBoard, inspect }: {
  inspect?: Inspect | undefined;
  entry: FieldRecord; board: HostedBoard; query: string; openBoard: (() => void) | undefined;
}) {
  const { kind, topic, at, file, source, text } = entry;
  const ms = at * 1000, iso = new Date(ms).toISOString();
  const name = file && basename(file);
  const github = source && !query && source.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/[^/]+\/(?:[^/]+\/)*([\w.-]+)#L(\d+)-L(\d+)$/);
  return <li>
    <details className="hf-entry">
      <summary>
        <span className="hf-line">
          <strong className={`hf-${kind}`}><span>{kind === "decision" ? "Decision" : "Note"}</span></strong>
          <code>{highlight(topic, query)}</code>
          {openBoard ? <span className="hf-board">{highlight(board.name, query)}</span>
            : name && <span className="hf-file">{highlight(name, query)}</span>}
          <time dateTime={iso} title={date.format(ms) + " UTC"}><span>{day.format(ms)} · </span>{iso.slice(11, 16)}</time>
        </span>
        <span className="hf-excerpt" dir="auto">{highlight(text, query, true)}</span>
      </summary>
      <div className="hf-evidence">
        {file && <code>{highlight(file, query)}</code>}
        {source && <a href={source} title={source} target="_blank" rel="noopener noreferrer">
          {github ? `GitHub · ${github[1]} · ${github[2]}:${github[3]}–${github[4]}` : highlight(source, query)} ↗
        </a>}
        {inspect ? <>
          <span>Recorded <Time ms={ms} /></span>
          <span>Board saved <Time ms={board.updatedAtMs} /></span>
          {inspect(entry)}
        </> : <Time ms={ms} />}
        {openBoard && <button type="button" className="hf-link" onClick={openBoard}>Open {board.name}</button>}
      </div>
    </details>
  </li>;
}

const pageSize = 40;

export function Reader({ boards, current, choose, anchor, inspect, initialTopic = "", disabled = false }: {
  inspect?: Inspect;
  boards: readonly HostedBoard[]; current: HostedBoard | undefined; choose?: (id: string, anchor: string) => void;
  anchor?: string | undefined; initialTopic?: string; disabled?: boolean;
}) {
  const [term, search] = useState("");
  const [topic, setTopic] = useState(initialTopic);
  const [file, setFile] = useState("");
  const [kind, setKind] = useState("");
  const { rows, topics, files, kinds } = useMemo(() => indexBoards(current ? [current] : boards), [current, boards]);
  // When opening a board from a hit, include that hit's page. Never seek to
  // the same index on refresh, when it may refer to an unrelated record.
  const [start] = useState(() => anchor ? rows.findIndex(row => row.key === anchor) : -1);
  const [limit, show] = useState(pageSize * Math.max(1, Math.ceil((start + 1) / pageSize)));
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const firstNew = useRef<number | null>(null);

  const query = term.trim().toLowerCase();
  const scoped = rows.filter(({ entry }) => (!topic || entry.topic === topic) && (!file || entry.file === file)
    && (!kind || entry.kind === kind));
  let matches = query ? scoped.filter(row => row.text.includes(query)) : scoped;
  // Fuzzy matching entire sentences and URLs makes almost every record a hit.
  // Fall back to short names only, keeping the board's time order intact.
  const fuzzy = !matches.length && query.length >= 3;
  if (fuzzy) {
    const names = new Set(scoped.flatMap(({ entry }) => [entry.topic, basename(entry.file ?? "")]));
    const hits = new Set(matchingChoices([...names].map(label => ({ label, group: "" })), query).map(hit => hit.label));
    matches = scoped.filter(({ entry }) => hits.has(entry.topic) || hits.has(basename(entry.file ?? "")));
  }

  useLayoutEffect(() => {
    if (start < 0) return;
    const hit = list.current?.querySelectorAll("details")[start];
    if (!hit) return;
    hit.open = true;
    hit.querySelector("summary")?.focus();
    hit.scrollIntoView({ block: "nearest" });
  }, [start]);
  useLayoutEffect(() => {
    if (firstNew.current === null) return;
    list.current?.querySelectorAll("summary")[firstNew.current]?.focus();
    firstNew.current = null;
  }, [limit]);
  function resetPage() {
    show(pageSize);
    if (list.current) list.current.scrollTop = 0;
  }
  function reset() {
    search(""); setTopic(""); setFile(""); setKind(""); resetPage();
    input.current?.focus({ preventScroll: true });
  }
  function navigate(event: KeyboardEvent<HTMLUListElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target as HTMLElement;
    if (event.key === "Escape") {
      const entry = target.closest("details");
      if (!entry?.open) return;
      entry.open = false;
      entry.querySelector("summary")?.focus();
    } else {
      if (target !== event.currentTarget && !target.matches("summary, .hf-more")) return;
      const stops = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("summary, .hf-more"));
      const index = stops.indexOf(target);
      const next = event.key === "Home" ? 0 : event.key === "End" ? stops.length - 1
        : event.key === "ArrowDown" ? index + 1 : event.key === "ArrowUp" ? index - 1 : -1;
      if (!stops[next]) return;
      stops[next].focus();
    }
    event.preventDefault();
    event.stopPropagation();
  }

  return <>
    <div className="hf-filters" onInput={resetPage}>
      <label className="hf-search">
        <svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="8" cy="8" r="5.5" /><path d="m12 12 5 5" /></svg>
        <input ref={input} type="search" aria-label="Search records" value={term} onChange={event => search(event.target.value)}
          placeholder="Search records" autoComplete="off" spellCheck={false} />
      </label>
      <FieldPicker name="File" value={file} options={files} change={setFile} disabled={disabled} />
      <FieldPicker name="Topic" value={topic} options={topics} change={setTopic} disabled={disabled} />
      <FieldPicker name="Kind" value={kind} options={kinds} change={setKind} disabled={disabled} />
    </div>
    <div className="hf-results hf-row hf-meta">
      <span role="status">{matches.length === rows.length ? count(rows.length, "record") : `${matches.length} of ${count(rows.length, "record")}`}
        {fuzzy && matches.length > 0 ? " · Similar names" : <span className="hf-order"> · Newest first</span>}
        {matches.length > limit && <span className="unseen"> Showing the first {limit}.</span>}</span>
      {(term || topic || file || kind) && <button type="button" className="hf-link" onClick={reset}>Reset filters</button>}
    </div>
    {!matches.length ? <p className="hf-empty">No matching records. Try a shorter phrase or reset the filters.</p> : (
      <ul className="hf-list hf-feed" aria-label="Decisions and notes" ref={list} tabIndex={0} onKeyDown={navigate}>
        {matches.slice(0, limit).map(({ entry, board, key }) =>
          <RecordRow key={key} entry={entry} board={board} query={query} inspect={inspect}
            openBoard={!current && choose ? () => choose(board.id, key) : undefined} />)}
        {matches.length > limit && <li><button type="button" className="plain hf-more" onClick={() => {
          firstNew.current = limit; show(limit + pageSize);
        }}>Show more records</button></li>}
      </ul>
    )}
  </>;
}
