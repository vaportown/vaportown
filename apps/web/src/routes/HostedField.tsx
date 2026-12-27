// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  FIELD_LIMITS, parseFieldSave, parseHostedBoards, previewField,
  type FieldDelete, type FieldRecord, type FieldSave, type HostedBoard,
} from "@vaportown/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { compareSelection, handoffLookup } from "../field-changes";
import { BoardTitle, count, Reader, RecordText, Time } from "./FieldReader";
import "@vaportown/ui/search-select.css";
import "./FieldReader.css";
import "./HostedField.css";

type FieldProps = { userId: string; active: boolean };
type ImportSource = { text: string; original?: HostedBoard };
type Preview = NonNullable<ReturnType<typeof previewField>> & {
  files: number;
  target: FieldDelete;
  original?: HostedBoard;
};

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

function inspectCopy(entry: FieldRecord) {
  const lookup = handoffLookup(entry);
  if (lookup) return <div className="hf-lookup">
    <p>This copy can’t run commands or grant permission. Use SSH or Rex to open the original project.
      Check the live request before taking action.{lookup !== "vapor work" && " If your build lacks find, use vapor work."}</p>
    <Command>{lookup}</Command>
  </div>;
  if (entry.kind !== "decision") return null;
  return <div className="hf-lookup">
    <p>Check the current decision and its number in the original project before relying on this copy.</p>
    <Command>{`vapor field find --topic ${entry.topic} --kind decision`}</Command>
  </div>;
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
      <details className="hf-transfer">
        <summary>Bring a handoff from Vapor</summary>
        <p>In your own terminal, check <code>vapor work --help</code>. If your build lists <code>share</code>, use the request number in <code>vapor work share ID</code> and preview the output here.</p>
        <p>This saves a report as a note. File reservations and live requests stay on your computer.</p>
      </details>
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

function downloadBoard(board: HostedBoard) {
  const json = new Blob([JSON.stringify({ entries: board.entries, more: false })], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(json);
  link.download = "board.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function TransferHelp({ saved, board }: { saved: boolean; board?: HostedBoard | undefined }) {
  return (
    <details className="hf-transfer">
      <summary>{saved ? "Transfer or export" : "Include notes or more pages"}</summary>
      <div className="hf-stack">
        {saved && (board ? <>
          <p>Save all {count(board.entries.length, "record")} from “{board.name}” as JSON for a backup or another computer.</p>
          <button type="button" className="plain" onClick={() => downloadBoard(board)}>Download board</button>
        </> : <p>Choose a board to download it.</p>)}
        <p>To preview notes, copy the output of this command.</p>
        <Command>vapor-field --kind note --json</Command>
        <p>For more pages, add <code>--page 2</code> and increase the number for each page.
          {" "}Save each page to a private JSON file, then choose the files together.</p>
        <p>To collect current decisions and notes across pages, <a href="/field-transfer.py" download="field-transfer.py">download the Python helper</a>.
          {" "}Run it from your project with <code>vapor-field</code> installed, outside a Vapor session. Use the path to the script you downloaded.</p>
        <Command>python3 field-transfer.py export board.json</Command>
        <p>Keep the file private and out of Git. You can preview up to {FIELD_LIMITS.entries} records per board.</p>
        {saved && <>
          <p>To preview a downloaded board, use its path in place of <code>board.json</code>.</p>
          <Command>python3 field-transfer.py restore board.json</Command>
          <p>Review the preview before adding <code>--apply</code>. Field writes new records as <code>local:imported</code> with new dates and skips matches. It won’t replace a conflicting decision.</p>
        </>}
      </div>
    </details>
  );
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
      const data: unknown = JSON.parse(text);
      if (data && typeof data === "object" && "items" in data) {
        return "A request list stays local. If your build supports vapor work share ID, use the request number and preview that copy.";
      }
      const page = previewField(data);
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

function Difference({ change }: { change: ReturnType<typeof compareSelection> }) {
  const { added, changed, kept, removed } = change;
  function rows(title: string, entries: readonly FieldRecord[]) {
    if (!entries.length) return null;
    return <details className="hf-difference" open={title === "Remove"}>
      <summary>{title} {count(entries.length, "record")} · {entries.slice(0, 3).map(row => row.topic).join(", ")}
        {entries.length > 3 && "…"}</summary>
      <ul className="hf-list" aria-label={title} tabIndex={0}>
        {entries.map((entry, i) => <li key={i}><RecordText entry={entry} /></li>)}
      </ul>
    </details>;
  }
  return <div className="hf-changes">
    {rows("Add", added)}
    {changed.length > 0 && <details open className="hf-difference">
      <summary>Change {count(changed.length, "decision")}</summary>
      <ul className="hf-list" aria-label="Change" tabIndex={0}>
        {changed.map(({ before, after }) => <li key={before.topic}>
          <strong>Saved</strong><RecordText entry={before} />
          <strong>Selected{after.at < before.at && " · Older than the saved decision"}</strong><RecordText entry={after} />
        </li>)}
      </ul>
    </details>}
    {rows("Keep", kept)}
    {rows("Remove", removed)}
  </div>;
}

function Review({ draft, boards, cancel, save, busy, active }: {
  draft: Preview; boards: readonly HostedBoard[]; cancel: () => void; save: (value: FieldSave) => void; busy: boolean; active: boolean;
}) {
  const { entries, original, target } = draft;
  const [name, rename] = useState(original?.name ?? "");
  const [chosen, select] = useState<ReadonlySet<number>>(new Set());
  const [replace, setReplace] = useState(false);
  const selected = entries.filter((_, index) => chosen.has(index));
  // Compare against the revision the person chose. A refresh may invalidate
  // that preview but must never rebase an earlier selection onto new records.
  const change = compareSelection(original?.entries ?? [], selected, replace);
  const value = selected.length && parseFieldSave({ ...target, name: name.trim(), entries: change.entries });
  const modified = name.trim() !== original?.name || change.added.length + change.changed.length + change.removed.length > 0;
  function choose(next: ReadonlySet<number>) {
    setReplace(false);
    select(next);
  }
  const saved = boards.find(board => board.id === target.id);
  const stale = (saved?.version ?? 0) !== target.version;
  const full = !original && boards.length >= FIELD_LIMITS.boards;
  const decisions = selected.filter(entry => entry.kind === "decision");
  const duplicate = new Set(decisions.map(entry => entry.topic)).size !== decisions.length;
  function toggle(index: number) {
    const next = new Set(chosen);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    choose(next);
  }
  return <>
    <label>Board name
      <input autoFocus autoComplete="off" spellCheck={false} value={name} required placeholder="Project name" onChange={event => rename(event.target.value)} />
    </label>
    <p>Select the records to save. Check text, paths, and links for secrets.
      {" "}Vapor can read the board name and saved records.</p>
    {entries.some(handoffLookup) && <p>A handoff is a report. Saving it leaves the request, reviews, and permissions on the source computer.</p>}
    {draft.skipped > 0 && <p>Field skipped {count(draft.skipped, "record")} from reservations or earlier versions.</p>}
    {draft.more && <p>{draft.files <= 1 ? "This preview covers one page. Field reports more records." : "One or more files have a next page."}
      {" "}To add pages, cancel and choose the files together.</p>}
    <div className="hf-row hf-meta">
      <span role="status">{chosen.size} of {entries.length} selected</span>
      <button type="button" className="hf-link" onClick={() => choose(chosen.size === entries.length ? new Set() : new Set(entries.keys()))}>
        {chosen.size === entries.length ? "Deselect all" : "Select all"}
      </button>
    </div>
    <ul className="hf-list" aria-label="Local preview" tabIndex={0}>
      {entries.map((entry, index) => (
        <li key={index}>
          <label className="hf-pick">
            <input type="checkbox" checked={chosen.has(index)} onChange={() => toggle(index)} />
            <span><RecordText entry={entry} /></span>
          </label>
        </li>
      ))}
    </ul>
    {original && !stale && !duplicate && <>
      <div className="hf-row hf-meta">
        <span>Version {original.version} · Saved <Time ms={original.updatedAtMs} /></span>
        <button type="button" className="hf-link" onClick={() => downloadBoard(original)}>Download saved board</button>
      </div>
      <p>Missing records may be on another page or outside a filter. Keep them unless you want to remove them from this copy.</p>
      <Difference change={change} />
      {selected.length > 0 && change.entries.length + change.removed.length > selected.length &&
        <label className="hf-pick">
          <input type="checkbox" checked={replace} onChange={event => setReplace(event.target.checked)} />
          <span>Remove unselected records</span>
        </label>}
      {change.removed.length > 0 && <p role="alert">Replacing this board removes {count(change.removed.length, "record")} from the saved copy. You can’t undo this.</p>}
      {selected.length > 0 && !modified && <p>The selection matches the saved board.</p>}
    </>}
    {!active ? <p role="alert">Your plan is inactive. Cancel to return to your saved boards.</p>
      : stale ? <p role="alert">This board changed. Cancel and review your saved boards before starting again.</p>
      : full ? <p role="alert">You have {FIELD_LIMITS.boards} boards. Cancel and update or delete a board to make room.</p>
      : duplicate ? <p role="alert">Select only one decision per topic.</p>
      : change.entries.length > FIELD_LIMITS.entries ? <p role="alert">This would save {change.entries.length} records. Select fewer records or start another board. Each board holds up to {FIELD_LIMITS.entries}.</p>
      : !value && name.trim() && chosen.size > 0 && <p role="alert">Use a name of up to {FIELD_LIMITS.name} characters. The saved board, including records you keep, can use up to {FIELD_LIMITS.bytes / 1024} KiB.</p>}
    <div className="buttons">
      <button type="button" disabled={busy || !active || !value || !modified || stale || full || duplicate} onClick={() => value && save(value)}>
        {!original ? "Save board" : replace ? "Replace board" : "Save changes"}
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
  const [scope, choose] = useState<{ id: string; anchor?: string }>({ id: "" });
  const current = boards.length === 1 ? boards[0] : boards.find(board => board.id === scope.id);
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
        choose({ id: result[0]?.id ?? "" });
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

  async function open(data: File[] | string) {
    if (!data.length) return;
    const picker = input.current;
    const original = source?.original;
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
    <section id="hosted-field" className="hf-surface hf-stack" aria-labelledby="hf-heading">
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
              read={() => void open(source?.text ?? "")} pick={() => input.current?.click()} cancel={cancel}
              busy={waiting} first={empty && !source?.original} error={error} />
            <TransferHelp saved={false} />
          </>
        ) : (
          <>
            {empty && <p>You haven’t saved any boards.</p>}
            {!empty && <>
              <BoardTitle boards={boards} current={current} disabled={access !== "ready"}
                choose={id => { choose({ id }); setOutcome(undefined); fail(""); }} />
              <p className="hint">Refresh reads your saved copies.{active && current && " Choose Update board to compare a new export from your computer."}</p>
              <Reader boards={boards} inspect={inspectCopy} current={current} disabled={access !== "ready"} key={current?.id ?? ""}
                anchor={scope.anchor} choose={(id, anchor) => choose({ id, anchor })} />
            </>}
            {active && full && <p>You have {FIELD_LIMITS.boards} boards. Choose a board to update or delete it.</p>}
            <div className="buttons hf-tools">
              {active && !full && <button type="button" className="plain" disabled={waiting} onClick={() => start()}>New board…</button>}
              {active && current && <button type="button" disabled={waiting} className="plain" onClick={() => start(current)}>Update board…</button>}
              {current && <button type="button" className="hf-link" disabled={waiting} onClick={() => { confirm(current); setOutcome(undefined); fail(""); }}>Delete board…</button>}
            </div>
            {!empty && <TransferHelp saved board={current} />}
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
