// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  FIELD_LIMITS, parseFieldSave, parseHostedBoards, previewField,
  type FieldDelete, type FieldRecord, type FieldSave, type HostedBoard,
} from "@vaportown/contracts";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import "./HostedField.css";

type FieldProps = { userId: string; active: boolean };
type ImportSource = { text: string; original?: HostedBoard };
type Preview = NonNullable<ReturnType<typeof previewField>> & {
  files: number;
  target: FieldDelete;
  original?: HostedBoard;
};

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" });

function Time({ ms }: { ms: number }) {
  return <time dateTime={new Date(ms).toISOString()}>{date.format(ms)} UTC</time>;
}

function Command({ children }: { children: string }) {
  const code = useRef<HTMLElement>(null);
  const [label, setLabel] = useState("Copy");
  async function copy() {
    try {
      await navigator.clipboard.writeText(children);
      setLabel("Copied");
    } catch {
      if (code.current) window.getSelection()?.selectAllChildren(code.current);
      setLabel("Selected");
    }
  }
  return (
    <pre>
      <code ref={code}>{children.split(" ").map((part, i) => (
        <span key={i}>{i > 0 && " "}<span className={!i ? "token function" : part.startsWith("--") ? "token parameter" : undefined}>{part}</span></span>
      ))}</code>
      <button type="button" data-copy="" aria-live="polite" onClick={copy} onBlur={() => setLabel("Copy")}>{label}</button>
    </pre>
  );
}

function ImportBoard({ source, edit, read, pick, cancel, error, busy, first }: {
  source: ImportSource; edit: (text: string) => void; read: () => void; pick: () => void; cancel: () => void;
  error: string; busy: boolean; first: boolean;
}) {
  return (
    <div className="hf-stack hf-import">
      {source.original && <p>Updating <strong>{source.original.name}</strong>, version {source.original.version}.</p>}
      <p>Run <a href="/field#install">Vapor Field</a> in your project, outside a Vapor session.
        {" "}Copy the output to preview up to 25 current decisions.</p>
      <Command>vapor-field --kind decision --json</Command>
      <label>Paste Field JSON
        <textarea rows={3} value={source.text} placeholder="Paste the output here" autoCapitalize="off" autoCorrect="off"
          autoComplete="off" spellCheck={false} aria-describedby="hf-privacy" onChange={event => edit(event.target.value)} />
      </label>
      <p id="hf-privacy">The preview stays in this browser. You choose which records to save.</p>
      {error && <p role="alert">{error}</p>}
      <div className="buttons">
        <button type="button" disabled={busy || !source.text.trim()} onClick={read}>Preview records</button>
        {(!first || source.text || error) && <button type="button" className="plain" disabled={busy} onClick={cancel}>Cancel</button>}
        <button type="button" className="hf-link" disabled={busy} onClick={pick}>Choose JSON files…</button>
      </div>
    </div>
  );
}

function FirstSave() {
  const [result, setResult] = useState("");
  // Sign-in opens the same list. Leave out checkout parameters and board details.
  const url = window.location.origin + window.location.pathname;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setResult("Link copied.");
    } catch {
      setResult(`Copy this address to open your boards on another computer. ${url}`);
    }
  }
  return (
    <div className="hf-first-save">
      <p><strong>Board saved.</strong> Search below or sign in with the same email on another computer.</p>
      <button type="button" className="hf-link" onClick={copy}>Copy link to your boards</button>
      <span>{result}</span>
    </div>
  );
}

function TransferHelp({ saved, update }: { saved: boolean; update: (() => void) | undefined }) {
  return (
    <details className="hf-transfer">
      <summary>{saved ? "Transfer records between computers" : "Include notes or more pages"}</summary>
      <div className="hf-stack">
        {update && <button type="button" className="plain" onClick={update}>Paste an update…</button>}
        <p>To preview notes, copy the output of this command.</p>
        <Command>vapor-field --kind note --json</Command>
        <p>For more pages, add <code>--page 2</code> and increase the number for each page.
          {" "}Save each page to a private JSON file, then choose the files together.</p>
        <p>To collect current decisions and notes across pages, <a href="/field-transfer.py" download="field-transfer.py">download the Python helper</a>.
          {" "}Run it from your project with <code>vapor-field</code> installed, outside a Vapor session. Use the path to the script you downloaded.</p>
        <Command>python3 field-transfer.py export board.json</Command>
        <p>Keep the file private and out of Git. You can preview up to {FIELD_LIMITS.entries} records per board.</p>
        {saved && <>
          <p>To preview a downloaded board or record, use its path in place of <code>board.json</code>.</p>
          <Command>python3 field-transfer.py restore board.json</Command>
          <p>Review the preview before adding <code>--apply</code>. Field writes new records as <code>local:imported</code> with new dates and skips matches. It won’t replace a conflicting decision.</p>
        </>}
      </div>
    </details>
  );
}

function Download({ entries, description }: { entries: readonly FieldRecord[]; description?: string }) {
  function download() {
    const json = new Blob([JSON.stringify({ entries, more: false })], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(json);
    link.download = "board.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <button type="button" className={description ? "hf-link" : "plain"} aria-describedby={description} onClick={download}>
    Download {description ? "record" : "board"}
  </button>;
}

function RecordText({ entry, preview = false, query = "" }: { entry: FieldRecord; preview?: boolean; query?: string }) {
  const { kind, topic, at, file, source, text } = entry;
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
      <strong>{kind === "decision" ? "Decision" : "Note"}</strong>
      <code>{highlight(topic)}</code>
      <Time ms={at * 1000} />
    </span>
    <span className="hf-text" dir="auto">{highlight(text)}</span>
    {file && <code className="hf-path">{highlight(file)}</code>}
    {source && <span className="hf-path">{preview ? source : <a href={source} target="_blank" rel="noopener noreferrer">{highlight(source)}</a>}</span>}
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

function Reader({ boards, current, choose }: {
  boards: readonly HostedBoard[]; current: HostedBoard | undefined; choose: (id: string) => void;
}) {
  const [term, search] = useState("");
  const [topic, setTopic] = useState("");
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
    <div className="hf-filters" onChange={resetPage}>
      <label>Search
        <input type="search" value={term} onChange={event => search(event.target.value)}
          placeholder="Text, path, or topic" autoComplete="off" spellCheck={false} />
      </label>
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
          <li key={`${board.id}:${board.version}:${index}`}>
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

async function openRecords(source: File[] | string) {
  const entries: FieldRecord[] = [];
  let skipped = 0, more = false;
  const paste = typeof source === "string";
  const parts = paste ? [source] : source;
  const limit = 2 * 1024 * 1024;
  if (parts.length > FIELD_LIMITS.entries) return `Choose up to ${FIELD_LIMITS.entries} files at a time.`;
  const tooLarge = paste
    ? source.length > limit || new TextEncoder().encode(source).length > limit
    : source.reduce((size, file) => size + file.size, 0) > limit;
  if (tooLarge) {
    return "The preview reads up to 2 MiB at a time. Try a smaller export.";
  }
  for (const part of parts) {
    try {
      const text = typeof part === "string" ? part : new TextDecoder("utf-8", { fatal: true }).decode(await part.arrayBuffer());
      const page = previewField(JSON.parse(text));
      if (!page) return "Use JSON from the current Field command, the export helper, or a board download.";
      entries.push(...page.entries);
      if (entries.length > FIELD_LIMITS.entries) return `Choose up to ${FIELD_LIMITS.entries} records across all files. Export one topic at a time.`;
      skipped += page.skipped;
      more ||= page.more;
    } catch {
      return paste ? "The browser couldn’t read this JSON. Paste the whole output without the command or terminal prompt."
        : "The browser couldn’t read a JSON file. Export it again and choose the new file.";
    }
  }
  if (!entries.length) return "Field found no current decisions or notes. Check the project folder or try a different export.";
  return { entries, more, skipped, files: paste ? 0 : parts.length };
}

function Review({ draft, boards, cancel, save, busy, active }: {
  draft: Preview; boards: readonly HostedBoard[]; cancel: () => void; save: (value: FieldSave) => void; busy: boolean; active: boolean;
}) {
  const { entries, original, target } = draft;
  const [name, rename] = useState(original?.name ?? "");
  const [chosen, select] = useState<ReadonlySet<number>>(new Set());
  const selected = entries.filter((_, index) => chosen.has(index));
  const value = parseFieldSave({ ...target, name: name.trim(), entries: selected });
  const saved = boards.find(board => board.id === target.id);
  const stale = (saved?.version ?? 0) !== target.version;
  const full = !original && boards.length >= FIELD_LIMITS.boards;
  const decisions = selected.filter(entry => entry.kind === "decision");
  const duplicate = new Set(decisions.map(entry => entry.topic)).size !== decisions.length;
  function toggle(index: number) {
    const next = new Set(chosen);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    select(next);
  }
  return <>
    <label>Board name
      <input autoFocus autoComplete="off" spellCheck={false} value={name} required placeholder="Project name" onChange={event => rename(event.target.value)} />
    </label>
    <p>Select the records to save. Check text, paths, and links for secrets.
      {" "}Only the board name and your selection go to vapor.town.</p>
    {draft.skipped > 0 && <p>Field skipped {count(draft.skipped, "record")} from reservations or earlier versions.</p>}
    {draft.more && <p>{draft.files <= 1 ? "This preview covers one page. Field reports more records." : "One or more files have a next page."}
      {" "}To add pages, cancel and choose the files together.</p>}
    <div className="hf-row hf-meta">
      <span role="status">{chosen.size} of {entries.length} selected</span>
      <button type="button" className="hf-link" onClick={() => select(chosen.size === entries.length ? new Set() : new Set(entries.keys()))}>
        {chosen.size === entries.length ? "Deselect all" : "Select all"}
      </button>
    </div>
    <ul className="hf-list" aria-label="Local preview" tabIndex={0}>
      {entries.map((entry, index) => (
        <li key={index}>
          <label className="hf-pick">
            <input type="checkbox" checked={chosen.has(index)} onChange={() => toggle(index)} />
            <span><RecordText entry={entry} preview /></span>
          </label>
        </li>
      ))}
    </ul>
    {original && <p>Saving replaces {count(original.entries.length, "record")} in “{original.name}”, version {original.version}.
      {" "}You can’t undo this. Local Field stays as it is.</p>}
    {!active ? <p role="alert">Your plan is inactive. Cancel to return to your saved boards.</p>
      : stale ? <p role="alert">This board changed. Cancel and review your saved boards before starting again.</p>
      : full ? <p role="alert">You have {FIELD_LIMITS.boards} boards. Cancel and update or delete a board to make room.</p>
      : duplicate ? <p role="alert">Select only one decision per topic.</p>
      : !value && name.trim() && chosen.size > 0 && <p role="alert">Use a name of up to {FIELD_LIMITS.name} characters and select up to {FIELD_LIMITS.bytes / 1024} KiB of records.</p>}
    <div className="buttons">
      <button type="button" disabled={busy || !active || !value || stale || full} onClick={() => value && save(value)}>
        {original ? "Replace board" : "Save board"}
      </button>
      <button type="button" className="plain" onClick={cancel}>Cancel</button>
    </div>
  </>;
}

type Change = FieldSave | FieldDelete;

class FieldError extends Error {
  constructor(readonly status: number) { super(); }
}

async function request(userId: string, signal: AbortSignal, change?: Change) {
  const method = !change ? "GET" : "entries" in change ? "POST" : "DELETE";
  const response = await fetch("/api/field", {
    method, credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { "x-vapor-user-id": userId, "content-type": "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
    ...(change && { body: JSON.stringify(change) }),
  });
  if (!response.ok) throw new FieldError(response.status);
  const result = await response.json();
  if (result?.userId !== userId) throw new FieldError(403);
  if (result.ok !== true) throw new FieldError(500);
  if (method === "DELETE") return [];
  const boards = parseHostedBoards(change ? [result.board] : result.boards);
  if (!boards || (change && (boards[0]?.id !== change.id || boards[0].version !== change.version + 1))) {
    throw new FieldError(500);
  }
  return boards;
}

// A new sign-in gets a new file input, draft, reader, and request lifetime.
export function HostedField(props: FieldProps) {
  return <Boards key={props.userId} {...props} />;
}

// spec[ref vapor-pro.hosted.required+2]
function Boards({ userId, active }: FieldProps) {
  const [boards, setBoards] = useState<readonly HostedBoard[]>([]);
  const [scope, choose] = useState("");
  const current = boards.length === 1 ? boards[0] : boards.find(board => board.id === scope);
  const [source, setSource] = useState<ImportSource>();
  const [draft, preview] = useState<Preview>();
  const [deleting, confirm] = useState<HostedBoard>();
  const [outcome, setOutcome] = useState<number | "deleted">();
  const [error, fail] = useState("");
  const [access, setAccess] = useState<"pending" | "ready" | "offline" | "blocked">("pending");
  const [busy, setBusy] = useState<"read" | "write" | null>(null);
  const [opening, setOpening] = useState(false);
  const suspended = useRef(false);
  const pending = useRef<{ controller: AbortController; writing: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<HostedBoard | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);

  // A focus refresh must never supersede a write. Recheck after each write, including lost replies.
  const run = useCallback(async function run(change?: Change): Promise<void> {
    if (suspended.current || pending.current?.writing) return;
    pending.current?.controller.abort();
    const controller = new AbortController();
    pending.current = { controller, writing: !!change };
    setBusy(change ? "write" : "read");
    if (change) { fail(""); setOutcome(undefined); }
    let blocked = false;
    try {
      const result = await request(userId, controller.signal, change);
      if (controller.signal.aborted) return;
      if (!change) {
        setBoards(result);
        setAccess("ready");
      } else {
        setBoards(previous => [...result, ...previous.filter(board => board.id !== change.id)]);
        choose(result[0]?.id ?? "");
        setOutcome(result[0]?.version ?? "deleted");
        confirm(undefined);
        preview(undefined);
        if (!suspended.current) heading.current?.focus();
      }
    } catch (reason) {
      if (controller.signal.aborted) return;
      const status = reason instanceof FieldError ? reason.status : 0;
      if (status === 401 || status === 403) {
        blocked = true;
        setAccess("blocked");
        target.current = undefined;
        setBoards([]);
        setSource(undefined);
        preview(undefined);
        confirm(undefined);
      } else if (!change) {
        setAccess("offline");
      } else {
        fail(status === 409 ? "The board changed or you reached the board limit. Review your saved boards before trying again."
          : status === 413 ? "This board is too large. Select fewer records."
          : "Vapor couldn’t confirm the change. Check the saved board before trying again.");
      }
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setBusy(null);
        if (change && !blocked) void run();
      }
    }
  }, [userId]);

  useEffect(() => {
    // A frozen page can be restored after another tab signs out. Hide before the
    // browser takes its snapshot. Only a new owner-matched read can reveal it.
    const conceal = () => {
      suspended.current = true;
      if (!pending.current?.writing) pending.current?.controller.abort();
      flushSync(() => setAccess("pending"));
    };
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      suspended.current = false;
      flushSync(() => setAccess("pending"));
      setOutcome(undefined);
      void run();
    };
    const visibility = () => document.visibilityState === "hidden" ? conceal() : refresh();
    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    suspended.current = document.visibilityState === "hidden";
    void run();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", conceal);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", restore);
    return () => {
      pending.current?.controller.abort();
      pending.current = null;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", conceal);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", restore);
    };
  }, [run]);

  function pick(original?: HostedBoard) {
    target.current = original;
    input.current?.click();
  }

  async function open(data: File[] | string) {
    if (!data.length) return;
    const picker = input.current;
    const original = typeof data === "string" ? source?.original : target.current;
    setOpening(true);
    fail(""); setOutcome(undefined);
    const result = await openRecords(data);
    setOpening(false);
    if (picker !== input.current) return;
    if (typeof result === "string") return fail(result);
    setSource(undefined);
    preview({
      ...result,
      target: original ? { id: original.id, version: original.version } : { id: crypto.randomUUID(), version: 0 },
      ...(original && { original }),
    });
  }

  function cancel() {
    fail(""); setOutcome(undefined);
    setSource(undefined);
    preview(undefined);
    confirm(undefined);
    heading.current?.focus();
  }

  function start(original?: HostedBoard) {
    fail(""); setOutcome(undefined);
    setSource({ text: "", ...(original && { original }) });
    heading.current?.focus();
  }

  const waiting = busy !== null || opening;
  const empty = !boards.length;
  const full = boards.length >= FIELD_LIMITS.boards;
  const importing = active && (source !== undefined || empty);
  const title = draft ? "Local preview" : deleting ? "Delete board" : source?.original ? "Update board"
    : importing ? (empty ? "Your first board" : "New board") : "Your boards";
  const staleDelete = deleting && !boards.some(board => board.id === deleting.id && board.version === deleting.version);

  return (
    <section id="hosted-field" className="hf-stack" aria-labelledby="hf-heading">
      <div className="hf-row">
        <h2 id="hf-heading" tabIndex={-1} ref={heading}>{access === "ready" ? title : "Your boards"}</h2>
        {access !== "blocked" && <button type="button" className="hf-link" disabled={waiting} onClick={() => { setOutcome(undefined); void run(); }}>Refresh</button>}
      </div>
      {access === "pending" && <p role="status">Loading boards…</p>}
      {access === "blocked" && <p role="alert">Your sign-in or plan changed. <button type="button" className="hf-link" onClick={() => window.location.reload()}>Reload page</button></p>}
      {access === "offline" && <p role="alert">Vapor couldn’t load your boards. Check your connection and choose Refresh.</p>}
      <fieldset className="hf-stack" hidden={access !== "ready"} disabled={access !== "ready" || busy === "write"}
        onKeyDown={event => { if (event.key === "Escape" && (draft || deleting || source || error) && !opening && busy !== "write") cancel(); }}>
        <div className="hf-message" role="status">
          {opening ? "Reading records…" : busy === "write" ? "Saving changes…" : outcome === "deleted" ? "Board deleted."
            : outcome === 1 && boards.length === 1 ? <FirstSave /> : outcome && `Saved version ${outcome}.`}
        </div>
        {draft ? (
          <Review draft={draft} boards={boards} cancel={cancel} save={value => void run(value)} busy={waiting} active={active} />
        ) : deleting ? (
          <>
            <p>Delete “{deleting.name}”, version {deleting.version}, from Hosted Field? You can’t undo this. Your local records stay in Field.</p>
            {staleDelete && <p role="alert">The saved board changed. Cancel to review your boards.</p>}
            <div className="buttons">
              <button type="button" autoFocus className="plain" onClick={cancel}>Cancel</button>
              <button type="button" disabled={waiting || staleDelete} onClick={() => void run({ id: deleting.id, version: deleting.version })}>Delete board</button>
            </div>
          </>
        ) : importing ? (
          <>
            <ImportBoard source={source ?? { text: "" }} edit={text => { fail(""); setOutcome(undefined); setSource({ ...source, text }); }}
              read={() => void open(source?.text ?? "")} pick={() => pick(source?.original)} cancel={cancel}
              busy={waiting} first={empty && !source?.original} error={error} />
            <TransferHelp saved={false} update={undefined} />
          </>
        ) : (
          <>
            {empty && <p>You haven’t saved any boards.</p>}
            {boards.length > 1 && <label>Board
              <select value={current?.id ?? ""} onChange={event => { choose(event.target.value); setOutcome(undefined); fail(""); }}>
                <option value="">All boards ({boards.length})</option>
                {boards.map(board => <option key={board.id} value={board.id}>{board.name} · {date.format(board.updatedAtMs)} UTC</option>)}
              </select>
            </label>}
            {current && <div className="hf-stack hf-title">
              <strong>{current.name}</strong>
              <span className="hf-meta">Version {current.version} · Saved <Time ms={current.updatedAtMs} /></span>
            </div>}
            {!empty && <Reader boards={boards} current={current} choose={choose} key={current?.id ?? ""} />}
            {active && full && <p>You have {FIELD_LIMITS.boards} boards. Choose a board to update or delete it.</p>}
            <div className="buttons hf-tools">
              {active && !full && <button type="button" className="plain" disabled={waiting} onClick={() => start()}>New board…</button>}
              {active && current && <button type="button" disabled={waiting} className="plain" onClick={() => pick(current)}>Update board…</button>}
              {current && <Download entries={current.entries} />}
              {current && <button type="button" className="hf-link" disabled={waiting} onClick={() => { confirm(current); setOutcome(undefined); fail(""); }}>Delete board…</button>}
            </div>
            {!empty && <TransferHelp saved update={active && current ? () => start(current) : undefined} />}
          </>
        )}
        {(draft || !importing) && error && <p role="alert">{error}</p>}
      </fieldset>
      {/* A system file chooser can return its selection while the board is hidden. */}
      {active && access !== "blocked" && <input hidden ref={input} type="file" aria-label="Field JSON files" accept=".json,application/json" multiple
        onChange={event => { void open(Array.from(event.target.files ?? [])); event.target.value = ""; }} />}
    </section>
  );
}
