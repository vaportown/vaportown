// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  all, clients, emptyBoard, fileSession, forkSession, matches, moment, searchIndex, shelfOf, shelves, states,
  type Board, type Chapter, type Filters, type Replay, type Session, type Shelf,
} from "../../data/session-replay";
import { SessionGrid } from "./SessionGrid";
import { SessionMark, StateMark } from "./SessionMark";
import { ChapterText, Identity, SessionReader, Sheet } from "./SessionReader";

type Previous = { board: Board; key: string; shelf: Shelf; filters: Filters; message: string };
type Panel = "about" | "reset" | { session: Session; chapter: number };

type Edition = {
  name: string;
  about: ReactNode;
  footer: ReactNode;
  heading: string;
  content?: (chapter: Chapter, expanded: boolean) => ReactNode;
};

function About({ edition, chapters }: { edition: Edition | undefined; chapters: boolean }) {
  return (
    <div className="ss-about">
      <h2>Find the session you want to reopen</h2>
      <p>Choose a tile to see the latest update. Switch to Recent to see the same selection in time order.
        Arrow keys move between sessions. Enter opens the reader. On the map, + and − zoom and 0 fits the grid.</p>
      <p>Colors identify topics. Each session keeps its own mark. Choose a topic to highlight it on the map.</p>
      {edition?.about ?? (
        <>
          <h3>Reading the replay</h3>
          <p>At 14:45 on December 15, 2026 (UTC−4), 94 sessions had reported 735 merged pull requests.
            This replay includes the sessions we could match to public changes in the <a href="/buildlog#day-2026-12-15">buildlog</a>.
            A new chapter begins when a session’s work moves to a different buildlog chapter.</p>
          <p>Last activity is the most recent prompt or report we saw. Recent uses this time.
            Chapters follow merge order. A report can arrive well after a merge.</p>
          <p>In progress means the latest recorded turn spans that moment. Follow-up means a newer request came after the last merge.
            Reported means we saw a delivery with no newer request. Unknown means the recording lacks an end time.
            None of these signals confirms a session was closed.</p>
          <p>The map uses EmbeddingGemma 2 on the name and latest public change. Topic labels also influence placement.
            Related sessions use the three closest matches by text alone. We ran the model locally and used
            {" "}<a href="https://arxiv.org/abs/2612.06808">ShuffleSnap</a> to place the marks on a grid.</p>
        </>
      )}
      <h3>Try it here</h3>
      <p>Use Later for unfinished work and Archive when you’re done. Sessions stay in Working until you move them.
        {chapters && " A fork copies the chapters up to the point you choose."} Changes reset on reload.
        The lab never runs a command or changes a real session.</p>
    </div>
  );
}

export function SessionBoard({ replay, initial, edition }: { replay: Replay; initial: string; edition?: Edition }) {
  const search = useRef<HTMLInputElement>(null);
  const [board, setBoard] = useState(emptyBoard);
  const [previous, setPrevious] = useState<Previous>();
  const [key, setKey] = useState(initial);
  const [shelf, setShelf] = useState<Shelf>("desk");
  const [filters, setFilters] = useState(all);
  const [zoom, setZoom] = useState(1);
  const [orders, setOrders] = useState<Partial<Record<Shelf, boolean>>>({});
  const [panel, setPanel] = useState<Panel>();
  const rows = useMemo(() => [...board.forks, ...replay.sessions], [board.forks, replay]);
  const index = useMemo(() => new Map(rows.map(s => [s.key, searchIndex(s, replay.topics)])), [rows, replay]);
  const byKey = new Map(rows.map(row => [row.key, row]));
  const here = rows.filter(s => shelfOf(board, s) === shelf);
  const recent = orders[shelf] ?? (shelf !== "desk" && here.length < replay.columns);
  const visible = here.filter(s => matches(s, index.get(s.key)!, filters));
  const selected = visible.find(s => s.key === key) ?? visible[0];
  const chapter = selected?.chapters.at(-1);
  const filtered = !!(filters.search || filters.client || filters.state || filters.topic !== -1);
  const changed = board.forks.length > 0 || Object.keys(board.filed).length > 0;
  const statuses = (Object.keys(states) as Session["state"][]).filter(status => here.some(s => s.state === status));
  const neighbors = (selected?.near ?? []).flatMap(k => byKey.get(k) ?? []);
  const original = selected?.parent && byKey.get(selected.parent);

  function filter(change: Partial<Filters>) {
    const next = { ...filters, ...change };
    const results = here.filter(s => matches(s, index.get(s.key)!, next));
    // When a filter picks the only match, keep that session on screen as
    // the person removes the filter. An empty result retains the last pick.
    if (results.length && !results.some(s => s.key === key)) setKey(results[0]!.key);
    setFilters(next);
  }
  function choose(row: Session) {
    setKey(row.key);
  }
  function setRecent(value: boolean) {
    setOrders(current => ({ ...current, [shelf]: value }));
  }
  function jump(row: Session) {
    setShelf(shelfOf(board, row));
    if (!visible.includes(row)) setFilters(all);
    choose(row);
  }
  function visit(place: Shelf) {
    setShelf(place);
    setFilters(all);
    setZoom(1);
  }
  function remember(message: string) {
    setPrevious({ board, key: selected?.key ?? key, shelf, filters, message });
  }
  function undo(last: Previous) {
    setBoard(last.board);
    setKey(last.key);
    setShelf(last.shelf);
    setFilters(last.filters);
    setPrevious(undefined);
  }
  function move(row: Session, place: Shelf) {
    remember(row.label + " moved to " + shelves[place] + ".");
    setBoard(fileSession(board, row.key, place));
    const position = visible.indexOf(row);
    setKey((visible[position + 1] ?? visible[position - 1])?.key ?? row.key);
  }
  function open(row: Session, chapter = row.chapters.length - 1) {
    choose(row);
    setPanel({ session: row, chapter });
  }
  function fork(row: Session, chapter: number) {
    const next = forkSession(replay, board, row, chapter);
    remember("Forked through chapter " + (chapter + 1) + ".");
    setBoard(next);
    setPanel(undefined);
    visit("desk");
    choose(next.forks[0]!);
  }
  function reset() {
    remember("Replay reset.");
    setBoard(emptyBoard);
    visit("desk");
    setOrders({});
    setKey(initial);
    setPanel(undefined);
  }

  return (
    <section className="panel t-paper ss-board" role="region" aria-label="Session explorer" data-type="ui">
      <div className="panel-inner">
        <div className="ss-head">
          <div>
            <h1>Sessions</h1>
            <button type="button" className="ss-info" onClick={() => setPanel("about")}>
              {edition?.name ?? "Replay"} · {moment(replay.captured)} UTC−4 <span aria-hidden="true">ⓘ</span>
            </button>
          </div>
          <div className="ss-shelves" role="group" aria-label="Session folders">
            {(Object.keys(shelves) as Shelf[]).map(place => (
              <button key={place} type="button" aria-pressed={shelf === place} onClick={() => visit(place)}>
                {shelves[place]} <span>{rows.filter(s => shelfOf(board, s) === place).length}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="ss-layout">
          <div className="ss-work">
            <div className="ss-tools">
              <div className="ss-search">
                <svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <circle cx="7.5" cy="7.5" r="5.5" /><path d="m12 12 4 4" />
                </svg>
                <input type="search" ref={search} value={filters.search} autoComplete="off" spellCheck={false}
                  aria-label="Search sessions" placeholder="Search sessions" onChange={e => filter({ search: e.target.value })} />
                {filters.search && <button type="button" aria-label="Clear search" onClick={() => {
                  filter({ search: "" }); search.current?.focus();
                }}>×</button>}
              </div>
              <select className="ss-select" aria-label="Filter by agent" value={filters.client}
                onChange={e => filter({ client: e.target.value })}>
                <option value="">All agents</option>
                {Object.entries(clients).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              <div className="ss-modes" role="group" aria-label="Order sessions">
                <button type="button" aria-pressed={!recent} onClick={() => setRecent(false)}>Map</button>
                <button type="button" aria-pressed={recent} onClick={() => setRecent(true)}>Recent</button>
              </div>
              {!recent && <div className="ss-zoom" role="group" aria-label="Map zoom">
                <button type="button" aria-label="Zoom out" disabled={!selected || zoom === 1} onClick={() => setZoom(zoom - 1)}>−</button>
                <button type="button" aria-label="Fit map" onClick={() => setZoom(1)}>{zoom}×</button>
                <button type="button" aria-label="Zoom in" disabled={!selected || zoom === 4} onClick={() => setZoom(zoom + 1)}>+</button>
              </div>}
            </div>
            <div className="ss-states" role="group" aria-label="Filter by status">
              {statuses.map(status => (
                <button key={status} type="button" aria-pressed={filters.state === status}
                  onClick={() => filter({ state: filters.state === status ? "" : status })}>
                  <StateMark state={status} /> {states[status]} <span>{here.filter(s => s.state === status).length}</span>
                </button>
              ))}
              {filtered && <button className="ss-link" type="button" onClick={() => filter(all)}>Clear filters</button>}
            </div>
            {selected && <button className="ss-peek" type="button" data-ink={selected.topic % 10} onClick={() => open(selected)}>
              <SessionMark id={selected.key} />
              <span>{selected.title}</span>
              <span>Open →</span>
            </button>}
            {selected ? (
              <SessionGrid rows={rows} members={here} visible={visible} selected={selected} recent={recent} columns={replay.columns}
                zoom={zoom} onZoom={n => setZoom(Math.max(1, Math.min(4, n)))} onPick={choose} onOpen={open} />
            ) : (
              <div className="ss-empty">
                <h2>{here.length ? "No matching sessions" : shelves[shelf] + " is empty"}</h2>
                <p>{here.length ? "Try another term, topic or agent." : shelf === "archive"
                  ? "Sessions stay in Working until you archive them or set them aside."
                  : shelf === "later" ? "Set aside a session you plan to return to." : "Restore a session from Later or Archive."}</p>
                <button className="ss-action" type="button" onClick={() => {
                  if (here.length) { filter(all); search.current?.focus(); }
                  else visit(shelf === "desk" ? (rows.some(s => shelfOf(board, s) === "later") ? "later" : "archive") : "desk");
                }}>{here.length ? "Show all matches" : shelf === "desk" ? "Find a session" : "Back to Working"}</button>
              </div>
            )}
            <div className="ss-topics" role="group" aria-label="Filter by topic">
              {replay.topics.map((topic, i) => (here.some(s => s.topic === i) || filters.topic === i) && (
                <button key={i} type="button" aria-pressed={filters.topic === i} data-ink={i % 10}
                  onClick={() => filter({ topic: filters.topic === i ? -1 : i })}>
                  <span aria-hidden="true" />{topic}
                </button>
              ))}
            </div>
            <select className="ss-select ss-topic-select" value={filters.topic} aria-label="Topic"
              onChange={e => filter({ topic: Number(e.target.value) })}>
              <option value={-1}>All topics</option>
              {replay.topics.map((topic, i) => <option key={i} value={i}>{topic}</option>)}
            </select>
          </div>
          <div className="ss-detail">
            <div className="ss-feedback" role="status">
              <span>{visible.length} of {here.length} {here.length === 1 ? "session" : "sessions"}</span>
              <button type="button" className="ss-link" onClick={() => setPanel("about")}>How it works</button>
            </div>
            {previous && <div className="ss-feedback" role="status"><span data-type="reading">{previous.message}</span>
              <button type="button" className="ss-link" onClick={() => undo(previous)}>Undo</button></div>}
            {selected && (
              <article key={selected.key} data-selection={selected.key} aria-label="Session preview">
                <Identity session={selected} topic={replay.topics[selected.topic]!} />
                <h2>{selected.title}</h2>
                <div className="ss-meta">
                  Last activity · {moment(selected.latest)}
                  {chapter && <div>
                    {selected.turns && selected.turns + (selected.turns === 1 ? " prompt · " : " prompts · ")}
                    {selected.chapters.length}{selected.chapters.length === 1 ? " chapter" : " chapters"}
                  </div>}
                </div>
                {chapter && <div className="ss-current">
                  <h3>{selected.parent ? "Fork point" : edition?.heading ?? "Latest merge · " + moment(chapter.at)}</h3>
                  {edition?.content?.(chapter, false) ?? <ChapterText chapter={chapter} />}
                </div>}
                <div className="ss-actions">
                  <button type="button" className="ss-action ss-primary" onClick={() => open(selected)}>Open session <span aria-hidden="true">→</span></button>
                  {shelf === "desk" ? <button type="button" className="ss-action" onClick={() => move(selected, "later")}>Set aside</button>
                    : <button type="button" className="ss-action" onClick={() => move(selected, "desk")}>Restore</button>}
                  {shelf !== "archive" && <button type="button" className="ss-action" onClick={() => move(selected, "archive")}>Archive</button>}
                </div>
                {selected.chapters.length > 1 && (
                  <button type="button" className="ss-past ss-link" onClick={() => open(selected, selected.chapters.length - 2)}>
                    View earlier chapters <span aria-hidden="true">→</span>
                  </button>
                )}
                {original && <button type="button" className="ss-link ss-past" onClick={() => jump(original)}>Return to original →</button>}
                {neighbors.length > 0 && <div className="ss-near">
                  <h3>Related sessions</h3>
                  {neighbors.map(s => (
                    <button key={s.key} type="button" data-ink={s.topic % 10} onClick={() => jump(s)}>
                      <SessionMark id={s.key} />
                      <span>{s.title}</span>
                      <small>{shelfOf(board, s) !== shelf ? shelves[shelfOf(board, s)] : !visible.includes(s) ? "Clear filters" : "→"}</small>
                    </button>
                  ))}
                </div>}
              </article>
            )}
          </div>
        </div>
        <div className="ss-foot">
          <span data-type="reading">{edition?.footer ?? "Public buildlog replay · Moves and forks reset on reload."}</span>
          {changed && <button type="button" className="ss-link" onClick={() => setPanel("reset")}>Reset replay</button>}
          {!edition && <a href="/buildlog#day-2026-12-15">Open the buildlog ↗</a>}
        </div>
      </div>
      {panel === "about" && <Sheet label="How it works" close={() => setPanel(undefined)}>
        <About edition={edition} chapters={replay.sessions.some(s => s.chapters.length > 1)} />
      </Sheet>}
      {panel === "reset" && <Sheet label="Reset replay" close={() => setPanel(undefined)}>
        <h2>Restore the original grid?</h2>
        <p>This clears the moves and copies you made here.</p>
        <div className="ss-actions">
          <button type="button" className="ss-action ss-primary" onClick={reset}>Restore original grid</button>
          <button type="button" className="ss-action" onClick={() => setPanel(undefined)}>Cancel</button>
        </div>
      </Sheet>}
      {typeof panel === "object" && <SessionReader session={panel.session} topic={replay.topics[panel.session.topic]!}
        initial={panel.chapter} content={edition?.content} onFork={i => fork(panel.session, i)} close={() => setPanel(undefined)} />}
    </section>
  );
}
