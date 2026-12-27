// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { FieldRecord, HostedBoard } from "@vaportown/contracts";
import { memo, useMemo, useRef, useState } from "react";

export const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
export const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" });

export function Time({ ms }: { ms: number }) {
  return <time dateTime={new Date(ms).toISOString()}>{date.format(ms)} UTC</time>;
}

export function BoardTitle({ current }: { current: HostedBoard }) {
  return <div className="hf-stack hf-title">
    <strong>{current.name}</strong>
    <span className="hf-meta">Version {current.version} · Saved <Time ms={current.updatedAtMs} /></span>
  </div>;
}

export function Download({ entries, description }: { entries: readonly FieldRecord[]; description?: string }) {
  function download() {
    const json = new Blob([JSON.stringify({ entries, more: false })], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(json);
    link.download = "board.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <button type="button" title={description ? "Download record" : undefined} className={description ? "hf-link hf-download" : "plain"} aria-describedby={description} onClick={download}>
    {description ? <>
      <span className="unseen">Download record</span>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M10 2v11m-5-5 5 5 5-5M3 13v4h14v-4" />
      </svg>
    </> : "Download board"}
  </button>;
}

export function RecordText({ entry, preview = false, query = "" }: { entry: FieldRecord; preview?: boolean; query?: string }) {
  const { kind, topic, at, file, source, text } = entry;
  // Shorten code references in the list only. Keep the entire URL during review and search.
  const github = !preview && !query && source?.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/blob\/[^/]+\/(?:[^/]+\/)*([\w.-]+)#L(\d+)-L(\d+)$/);
  function highlight(value: string) {
    if (!query) return value;
    const lower = value.toLowerCase();
    const start = lower.indexOf(query);
    if (start < 0 || lower.length !== value.length) return value;
    const end = start + query.length;
    return <>{value.slice(0, start)}<mark>{value.slice(start, end)}</mark>{value.slice(end)}</>;
  }
  return <>
    <span className="hf-row hf-meta">
      <strong className={`hf-${kind}`}>{kind === "decision" ? "Decision" : "Note"}</strong>
      <code>{highlight(topic)}</code>
      <Time ms={at * 1000} />
    </span>
    <span className="hf-text" dir="auto">{highlight(text)}</span>
    {file && <code className="hf-path">{highlight(file)}</code>}
    {source && <span className="hf-path">{preview ? source : <a href={source} title={source} target="_blank" rel="noopener noreferrer">
      {github ? `GitHub · ${github[1]} · ${github[2]}:${github[3]}–${github[4]} ↗` : highlight(source)}
    </a>}</span>}
  </>;
}

// Across boards the two menus can hold thousands of paths and topics. Keep them stable as the search changes.
const Filter = memo(function Filter({ name, value, values, change }: {
  name: string; value: string; values: readonly string[]; change: (value: string) => void;
}) {
  return (
    <label>{name}
      <select value={value} onChange={event => change(event.target.value)}>
        <option value="">All {name.toLowerCase()}s</option>
        {values.map(item => <option key={item}>{item}</option>)}
        {value && !values.includes(value) && <option value={value}>{value} (missing)</option>}
      </select>
    </label>
  );
});

const pageSize = 12;

export function Reader({ boards, current, choose, initialTopic = "" }: {
  boards: readonly HostedBoard[]; current: HostedBoard | undefined; choose: (id: string) => void; initialTopic?: string;
}) {
  const [term, search] = useState("");
  const [topic, setTopic] = useState(initialTopic);
  const [expanded, expand] = useState(false);
  const [file, setFile] = useState("");
  const [kind, setKind] = useState("");
  const [limit, show] = useState(pageSize);
  const list = useRef<HTMLUListElement>(null);
  const { rows, topics, files } = useMemo(() => {
    const topics = new Set<string>();
    const files = new Set<string>();
    const rows = (current ? [current] : boards).flatMap(board => board.entries.map((entry, index) => {
      topics.add(entry.topic);
      if (entry.file) files.add(entry.file);
      const text = [entry.text, entry.topic, entry.file, entry.source, board.name].join("\n").toLowerCase();
      return { entry, board, index, text };
    })).sort((a, b) => b.entry.at - a.entry.at);
    return { rows, topics: [...topics].sort(), files: [...files].sort() };
  }, [current, boards]);

  const query = term.trim().toLowerCase();
  const matches = rows.filter(({ entry, text }) => (!topic || entry.topic === topic) && (!file || entry.file === file)
    && (!kind || entry.kind === kind) && (!query || text.includes(query)));

  function resetPage() {
    show(pageSize);
    if (list.current) list.current.scrollTop = 0;
  }
  function reset() {
    search(""); setTopic(""); setFile(""); setKind(""); resetPage();
  }
  return <>
    <div className="hf-filters" onInput={resetPage}>
      <label>Search
        <input type="search" value={term} onChange={event => search(event.target.value)}
          placeholder="Search records" autoComplete="off" spellCheck={false} />
      </label>
      <button type="button" className="plain hf-expand" aria-expanded={expanded} onClick={() => expand(!expanded)}>
        Filters{(file || kind || topic) && ` (${[file, kind, topic].filter(Boolean).length})`}
      </button>
      <Filter name="File" value={file} values={files} change={setFile} />
      <Filter name="Topic" value={topic} values={topics} change={setTopic} />
      <label>Kind
        <select value={kind} onChange={event => setKind(event.target.value)}>
          <option value="">All kinds</option><option value="decision">Decisions</option><option value="note">Notes</option>
        </select>
      </label>
    </div>
    <div className="hf-row hf-meta">
      <span role="status">{matches.length} of {count(rows.length, "record")} · Newest first</span>
      {(term || topic || file || kind) && <button type="button" className="hf-link" onClick={reset}>Reset filters</button>}
    </div>
    {!matches.length ? <p>No matching records. Try a shorter phrase or reset the filters.</p> : (
      <ul className="hf-list" aria-label="Decisions and notes" ref={list} tabIndex={0}>
        {matches.slice(0, limit).map(({ entry, board, index }) => (
          <li className={current ? "hf-single" : undefined} key={`${board.id}:${board.version}:${index}`}>
            <div id={`hf-record-${board.id}-${index}`}><RecordText entry={entry} query={query} /></div>
            <div className="hf-row">
              {!current && <button type="button" className="hf-link" onClick={() => choose(board.id)}>{board.name}</button>}
              <Download description={`hf-record-${board.id}-${index}`} entries={[entry]} />
            </div>
          </li>
        ))}
        {matches.length > limit && <li><button type="button" className="plain" onClick={() => show(limit + pageSize)}>Show more records</button></li>}
      </ul>
    )}
  </>;
}
