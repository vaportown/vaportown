// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Note, Row, useBoxWidth, type ExampleProps, type Examples } from "./Example";

function Dates({ broken, compact }: ExampleProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState(["2026-05-01", "2026-05-09"]);
  const [draft, setDraft] = useState(range);
  const [filter, setFilter] = useState("All");
  const [applied, setApplied] = useState(filter);
  const edit = (i: number, value: string) => {
    const next = draft.map((d, n) => n === i ? value : d);
    setDraft(next);
    if (broken) setRange(next);
  };
  const invoices = ["01 Paid", "05 Open", "09 Paid"].filter((item) => compact
    ? applied === "All" || item.includes(applied)
    : range[0]! <= "2026-05-" + item.slice(0, 2) && "2026-05-" + item.slice(0, 2) <= range[1]!
  );
  function close() {
    panel.current?.hidePopover();
  }
  return (
    <>
      <Row>
        <button type="button" popoverTarget={id} onClick={() => { setDraft(range); setFilter(applied); }}>
          {compact ? `Filter (${applied === "All" ? 0 : 1})` : "Dates"}
        </button>
        <div popover="auto" id={id} ref={panel} className="ve-popover">
          <form className="ve-stack" onSubmit={(e) => { e.preventDefault(); setRange(draft); setApplied(filter); close(); }}>
            {compact ? (
              <label>Status
                <select value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option>All</option><option>Paid</option><option>Open</option>
                </select>
              </label>
            ) : (
              <>
                <label>Start<input type="date" max="9999-12-31" required value={draft[0]} onChange={(e) => edit(0, e.target.value)} /></label>
                <label>End<input type="date" min={draft[0]} max="9999-12-31" required value={draft[1]} onChange={(e) => edit(1, e.target.value)} /></label>
              </>
            )}
            <Row>
              {compact && <button type="button" onClick={() => setFilter("All")}>Reset</button>}
              <button type="submit" className="ve-primary">Apply</button>
              <button type="button" onClick={close}>Cancel</button>
            </Row>
          </form>
        </div>
        <span>{compact ? applied + " invoices" : range.join(" to ")}</span>
      </Row>
      {!invoices.length && <p>No invoices in this range.</p>}
      {invoices.map((item) => <div className="ve-rule" key={item}>May {item.slice(0, 2)} · {item.slice(3)}</div>)}
      {!compact && <Note>Change the end date to May 5. Press Escape and check the last invoice.</Note>}
    </>
  );
}

function SaveHint({ broken, compact }: ExampleProps) {
  const id = useId();
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState(false);
  const hint = compact ? "Filter the invoice list" : /Mac|iPhone|iPad/.test(navigator.platform) ? "Command + S" : "Ctrl + S";
  useEffect(() => {
    if (!show || broken) return;
    const dismiss = (e: KeyboardEvent) => { if (e.key === "Escape") setShow(false); };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [show, broken]);
  return (
    <>
      <div style={{ paddingBlockStart: 62, textAlign: "center" }}>
        <span style={{ position: "relative", display: "inline-block" }}
          onPointerEnter={(e) => { if (e.pointerType !== "touch") setShow(true); }}
          onPointerLeave={(e) => { if (!e.currentTarget.matches(":focus-within")) setShow(false); }}>
          <button aria-describedby={id} onClick={() => { if (!compact) setSaved(true); else setShow(!show); }}
            onFocus={() => { if (!broken) setShow(true); }} onBlur={() => setShow(false)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "s" && !compact) { e.preventDefault(); setSaved(true); }
            }}>{compact ? "Filter" : "Save"}</button>
          <span role="tooltip" id={id} hidden={!show} className="ve-tooltip">
            <span>{hint}</span>
          </span>
        </span>
      </div>
      {compact ? <Note>Hover over Filter or focus it. A hint has no controls inside.</Note>
        : <Note>{saved ? "Saved in this example." : "Focus Save, hover over the shortcut, and try Escape."}</Note>}
    </>
  );
}

function Discard({ broken }: ExampleProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState("Catch the early train");
  return (
    <>
      <label>Trip notes<textarea data-type="reading" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
      <Row>
        <button onClick={() => broken ? dialog.current?.show() : dialog.current?.showModal()}>Discard draft</button>
        <button onClick={() => setDraft("Catch the early train")}>Reset notes</button>
      </Row>
      <dialog ref={dialog} aria-labelledby={id}>
        <form method="dialog" className="ve-stack">
          <strong id={id}>Discard “Trip notes”?</strong>
          <span>This removes the text from this example.</span>
          <Row>
            <button className="ve-primary">Keep editing</button>
            <button onClick={() => setDraft("")}>Discard</button>
          </Row>
        </form>
      </dialog>
      <Note>Try Tab with the decision open. Then press Escape and check the draft.</Note>
    </>
  );
}

const files = ["ticket.pdf", "map.svg", "menu.txt"];
function Inspector({ broken }: ExampleProps) {
  const [ref, width] = useBoxWidth<HTMLDivElement>();
  const [name, setName] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const narrow = width < 410;
  useEffect(() => {
    if (narrow && name && !panel.current?.open) panel.current?.showModal();
  }, [narrow, name]);
  function close() {
    panel.current?.close();
    setName(null);
    trigger.current?.focus();
  }
  const data = (
    <div className="ve-stack">
      <strong>{name}</strong>
      <span>{["426 KB", "72 KB", "2 KB"][files.indexOf(name ?? "")]} · Private</span>
      <button onClick={close}>Close</button>
    </div>
  );
  return (
    <>
      <div ref={ref} style={{ display: "grid", gridTemplateColumns: !narrow && name ? "1fr 1fr" : "1fr", gap: 16 }}>
        <div className="ve-stack">
          {files.map((file) => (
            <button key={file} aria-pressed={name === file} onClick={(e) => {
              if (!broken || !trigger.current) trigger.current = e.currentTarget;
              setName(file);
            }}>{file}</button>
          ))}
        </div>
        {narrow ? <dialog ref={panel} aria-label="File inspector" onCancel={close}>{data}</dialog>
          : name && <aside aria-label="File inspector" className="ve-box">{data}</aside>}
      </div>
      <Note>{narrow ? "The inspector opens over the list." : "Select another file with the inspector open."} The layout changes at 410px.</Note>
    </>
  );
}

export function Transit({ broken }: ExampleProps) {
  const [position, setPosition] = useState(1);
  const origin = useRef<number | null>(null);
  return (
    <>
      <div className="ve-map">
        <button onClick={() => setPosition(1)} aria-expanded={position > 0}>● Cedar St</button>
        {position > 0 && (
          <div className="ve-sheet">
            <div className="ve-grip"
              onPointerDown={(e) => { origin.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
              onPointerCancel={() => { origin.current = null; }}
              onPointerUp={(e) => {
                if (origin.current !== null && Math.abs(e.clientY - origin.current) > 24) {
                  setPosition(e.clientY < origin.current ? 2 : 1);
                }
                origin.current = null;
              }}
            />
            <div className="ve-stack">
              <strong>Bus 9 · 08:10</strong>
              <Row>
                {!broken && <button onClick={() => setPosition(3 - position)}>{position === 1 ? "Expand" : "Collapse"}</button>}
                <button onClick={() => setPosition(0)}>Close</button>
              </Row>
              {position === 2 && (
                <>
                  <span>08:25 · 08:40 · 08:55</span>
                  <label>Reminder<input placeholder="Leave at 08:00" /></label>
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <Note>Drag the handle up and down. Try reaching the same positions from the keyboard.</Note>
    </>
  );
}

function Palette({ broken }: ExampleProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("station.txt");
  const [value, setValue] = useState("");
  const [index, setIndex] = useState(0);
  const [rename, setRename] = useState(false);
  const [result, setResult] = useState("");
  const id = useId();
  const actions = ["Rename file", "File details", "Duplicate file"];
  const visible = actions.filter((a) => a.toLowerCase().includes(value.toLowerCase()));
  function open() {
    // Mount the search field before showModal chooses the initial focus.
    flushSync(() => {
      setRename(false);
      setIndex(0);
      setValue("");
    });
    dialog.current?.showModal();
  }
  function run(action?: string) {
    if (!action) return;
    if (action === actions[0]) { setRename(true); return; }
    setResult(action === actions[1] ? name + " · 2 KB" : "Created copy of " + name);
    dialog.current?.close();
  }
  return (
    <>
      <Row>
        <span>{name}</span>
        <button onClick={open} onKeyDown={(e) => {
          if (e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
        }} aria-keyshortcuts="Alt+K">Commands</button>
      </Row>
      <Note>With Commands focused, press Alt+K or Enter. Try “file” and then “rename”.</Note>
      <output>{result}</output>
      <dialog ref={dialog} aria-label="File commands">
        {rename ? (
          <form className="ve-stack" onSubmit={(e) => {
            e.preventDefault();
            const next = String(new FormData(e.currentTarget).get("name")).trim();
            if (next) { setName(next); setResult("Renamed to " + next); dialog.current?.close(); }
          }}>
            <label>Rename {name}<input name="name" required defaultValue={name} ref={(input) => { input?.select(); }} /></label>
            <button>Apply</button>
          </form>
        ) : (
          <div className="ve-stack">
            <label>Commands for {name}
              <input type="search" role="combobox" aria-expanded="true" aria-controls={id}
                aria-activedescendant={visible[index] ? id + actions.indexOf(visible[index]) : undefined} autoComplete="off"
                value={value} onChange={(e) => { setValue(e.target.value); setIndex(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    if (visible.length) setIndex((index + visible.length + (e.key === "ArrowDown" ? 1 : -1)) % visible.length);
                  }
                  if (e.key === "Enter") {
                    e.preventDefault();
                    run(visible[index] ?? (broken ? actions[0] : undefined));
                  }
                }} />
            </label>
            <div role="listbox" aria-label="Commands" id={id}>
              {visible.map((action, i) => (
                <div className="ve-option" role="option" key={action} id={id + actions.indexOf(action)}
                  aria-selected={i === index} onClick={() => run(action)}>{action}</div>
              ))}
            </div>
            {!visible.length && <span role="status">No matching commands</span>}
          </div>
        )}
        <button onClick={() => dialog.current?.close()}>Cancel</button>
      </dialog>
    </>
  );
}

export const overlayExamples: Examples = {
  popover: Dates,
  tooltip: SaveHint,
  "modal-dialog": Discard,
  drawer: Inspector,
  "bottom-sheet": Transit,
  "command-palette": Palette,
};
