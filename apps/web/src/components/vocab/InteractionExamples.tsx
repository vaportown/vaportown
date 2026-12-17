// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Box, Note, Row, type ExampleProps, type Examples } from "./Example";
import { Split } from "./FileExamples";
import { Focus } from "./SurfaceExamples";

function Cues({ broken }: ExampleProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row>
        <a href="https://github.com/vaportown/vapor-spec" style={broken ? { textDecoration: "none", color: "inherit" } : {}}>
          vapor-spec
        </a>
        <span>Updated May 8</span>
        <button aria-label="Actions for vapor-spec" aria-expanded={open}
          style={broken ? { border: 0 } : {}} onClick={() => setOpen(!open)}>
          {broken ? "···" : "Actions"}
        </button>
      </Row>
      {open && <Box><a href="/blog/spec-driven-development-tools">Compare spec tools</a></Box>}
      <Note>Before you move the pointer, predict which words lead somewhere. Use Tab to check.</Note>
    </>
  );
}

function Editor({ broken }: ExampleProps) {
  const [file, setFile] = useState("menu.ts");
  const [removed, setRemoved] = useState(false);
  const [show, setShow] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  return (
    <>
      <h4 ref={heading} tabIndex={-1}>Files</h4>
      {removed ? <button onClick={() => setRemoved(false)}>Restore example</button> :
        <Row>{file}<button onClick={() => {
          flushSync(() => setShow(true));
          dialog.current?.querySelector("form")?.reset();
          if (broken) dialog.current?.show();
          else dialog.current?.showModal();
        }}>Edit</button></Row>}
      <dialog ref={dialog} aria-labelledby={id} onClose={() => { if (removed) heading.current?.focus(); }}>
        <form method="dialog" className="ve-stack" onSubmit={(e) => {
          e.preventDefault();
          const value = new FormData(e.currentTarget).get("filename");
          if (value) setFile(String(value));
          dialog.current?.close();
        }}>
          <strong id={id}>Edit file</strong>
          {show && <label>Name<input key={file} required name="filename" defaultValue={file} /></label>}
          <button type="button" onClick={() => setShow(!show)}>{show ? "Hide name field" : "Show name field"}</button>
          <button type="button" onClick={() => { setRemoved(true); dialog.current?.close(); }}>Remove sample row</button>
          <Row>
            <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
            {show && <button>Save</button>}
          </Row>
        </form>
      </dialog>
      <Note>Try Shift+Tab from the name field. Cancel and check where focus goes.</Note>
    </>
  );
}

const views = ["Files", "Runs", "Settings"];
function Roving({ broken }: ExampleProps) {
  const [names, setNames] = useState(views);
  const [tab, setTab] = useState(views[0]!);
  const [selected, setSelected] = useState(tab);
  const id = useId();
  function focus(next: string) {
    setTab(next);
    document.getElementById(id + next)?.focus();
  }
  return (
    <>
      <div role="tablist" aria-label="Project views" className="ve-row"
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setTab(selected); }}>
        {names.map((name, i) => (
          <button key={name} role="tab" id={id + name} aria-selected={selected === name} aria-controls={id + name + "panel"}
            tabIndex={broken || name === tab ? 0 : -1} onFocus={() => setTab(name)} onClick={() => setSelected(name)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") focus(names[(i + 1) % names.length]!);
              else if (e.key === "ArrowLeft") focus(names[(i + names.length - 1) % names.length]!);
              else if (e.key === "Delete" && names.length > 1) {
                const next = names[(i + 1) % names.length]!;
                setNames(names.filter((n) => n !== name));
                if (selected === name) setSelected(next);
                focus(next);
              } else return;
              e.preventDefault();
            }}>{name}</button>
        ))}
      </div>
      {names.map((name) => <div key={name} role="tabpanel" tabIndex={0} id={id + name + "panel"}
        aria-labelledby={id + name} hidden={name !== selected}>Panel · {name}</div>)}
      <output>Tab stop · {broken ? names.join(", ") : tab}</output>
      <Row>
        <button onClick={() => setNames([...names].reverse())}>Reverse order</button>
        <button onClick={() => setNames(views)}>Restore tabs</button>
      </Row>
      <Note>Move with Left and Right. Press Enter to select or Delete to remove a tab from the example.</Note>
    </>
  );
}

function Targets({ broken, close = false }: ExampleProps & { readonly close?: boolean }) {
  const [result, setResult] = useState("");
  const size = close ? 12 : 16;
  const target = broken ? size + 4 : 44;
  return (
    <>
      <div className="ve-box" onClick={(e) => { if (e.target === e.currentTarget) setResult("Outside both buttons"); }}>
        <Row>
          {[close ? "Close" : "Add", "Remove"].map((name, i) =>
            <button key={name} aria-label={name} onClick={() => setResult(name)}
              style={{ display: "grid", placeItems: "center", width: target, height: target, minHeight: 0, padding: 0 }}>
              <svg width={size} height={size} viewBox="0 0 16 16" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path d={i ? "M1 8H15" : close ? "M2 2L14 14M2 14L14 2" : "M8 1V15M1 8H15"} />
              </svg>
            </button>)}
        </Row>
      </div>
      <output data-type={result ? "ui" : "reading"}>{result || "Try the edge of each button."}</output>
      <Note>Square icon · {size}px. Square button · {target}px. The 44px target is the design choice in this example.</Note>
    </>
  );
}

function Rename({ broken }: ExampleProps) {
  const [names, setNames] = useState(["day.csv", "night.csv"]);
  const [actions, setActions] = useState(-1);
  const [editing, setEditing] = useState(-1);
  const [error, setError] = useState("");
  const id = useId();
  const order = [0, 1].sort((a, b) => names[a]!.localeCompare(names[b]!));
  function done(i: number) {
    setActions(-1); setEditing(-1); setError("");
    document.getElementById(id + i)?.focus();
  }
  return (
    <>
      {order.map((i) =>
        <Box key={i}>
          <Row>
            {names[i]}
            <button id={id + i} aria-expanded={actions === i} aria-label={"Actions for " + names[i]}
              onClick={() => { setActions(actions === i ? -1 : i); setEditing(-1); setError(""); }}>Actions</button>
          </Row>
          {actions === i && editing !== i &&
            <button onClick={() => setEditing(i)}>Rename</button>}
          {editing === i && (
            <form className="ve-stack" onKeyDown={(e) => { if (e.key === "Escape") done(i); }}
              onSubmit={(e) => {
                e.preventDefault();
                const next = String(new FormData(e.currentTarget).get("name")).trim();
                if (!next || next === names[1 - i]) { setError("Choose a different name"); return; }
                flushSync(() => setNames(names.map((name, n) => n === i ? next : name)));
                const first = next.localeCompare(names[1 - i]!) < 0 ? i : 1 - i;
                done(broken ? first : i);
              }}>
              <label>New filename<input name="name" required autoFocus defaultValue={names[i]} /></label>
              {error && <span role="alert">{error}</span>}
              <Row>
                <button>Save</button>
                <button type="button" onClick={() => done(i)}>Cancel</button>
              </Row>
            </form>
          )}
        </Box>)}
      <Note>Rename day.csv to year.csv. Find the focused control after the sort.</Note>
    </>
  );
}

function Announce({ broken }: ExampleProps) {
  const [query, setQuery] = useState("");
  const [summary, setSummary] = useState("");
  const [failure, setFailure] = useState(false);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const active = timers.current;
    return () => { for (const id of active) window.clearTimeout(id); };
  }, []);
  useEffect(() => {
    const active = timers.current;
    if (!query) { setSummary(""); return; }
    const n = ["Atlas", "Alpine", "Aster", "West"].filter((s) => s.toLowerCase().includes(query.toLowerCase())).length;
    const timer = window.setTimeout(() => {
      active.delete(timer);
      setSummary(failure ? "Could not load projects" : `${n} ${n === 1 ? "project" : "projects"} for “${query}”`);
    }, query.length === 1 ? 900 : 120);
    active.add(timer);
    return () => {
      if (!broken) { window.clearTimeout(timer); active.delete(timer); }
    };
  }, [query, failure, broken]);
  return (
    <>
      <label>Project filter<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <div role="status" aria-atomic="true" style={{ minHeight: 26 }}>{summary}</div>
      <label><input type="checkbox" checked={failure} onChange={() => setFailure(!failure)} /> Simulate failure</label>
      <Note>Type A and then t quickly. The reply for A takes 900ms. The reply for At takes 120ms.</Note>
    </>
  );
}

function Favorite({ broken }: ExampleProps) {
  type Update = { id: number; value: boolean };
  const [confirmed, setConfirmed] = useState<Update>({ id: 0, value: false });
  const [pending, setPending] = useState<Update[]>([]);
  const [retry, setRetry] = useState<Update | null>(null);
  const sequence = useRef(0);
  const latest = pending.filter((p) => p.id > confirmed.id).at(-1);
  const value = latest?.value ?? confirmed.value;
  function send(value: boolean) {
    setPending([...pending, { id: ++sequence.current, value }]);
    setRetry(null);
  }
  function resolve(change: Update, ok: boolean) {
    setPending(pending.filter((p) => p !== change));
    if (ok && (broken || change.id > confirmed.id)) setConfirmed(change);
    if (!ok && change.id === sequence.current) setRetry(change);
  }
  return (
    <>
      <Row>
        <button aria-pressed={value} onClick={() => send(!value)}>{value ? "★" : "☆"} Star</button>
        <span>{latest ? "Pending" : "Settled"}</span>
      </Row>
      <output>Last saved · {confirmed.value ? "Starred" : "Unstarred"}</output>
      {pending.map((p) => <Box key={p.id}>
        <strong>Request {p.id} · {p.value ? "Star" : "Unstar"}</strong>
        <Row>
          <button onClick={() => resolve(p, true)}>Accept {p.id}</button>
          <button onClick={() => resolve(p, false)}>Reject {p.id}</button>
        </Row>
      </Box>)}
      {retry && <Row><span role="alert">Change failed</span><button onClick={() => send(retry.value)}>Retry</button></Row>}
      <Note>Press Star twice. Accept the second request first, then accept the first. The sample server keeps the latest accepted revision.</Note>
    </>
  );
}

function Retention({ broken }: ExampleProps) {
  const [period, setPeriod] = useState(30);
  const [value, setValue] = useState("30");
  const panel = useRef<HTMLDetailsElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  const date = new Date(Date.UTC(2026, 4, 1 + period)).toISOString().slice(0, 10);
  return (
    <form className="ve-stack" onSubmit={(e) => {
      e.preventDefault();
      const n = Number(value);
      const invalid = !Number.isInteger(n) || n < 1 || n > 90;
      setError(invalid);
      if (invalid) {
        panel.current!.open = true;
        input.current?.focus();
      } else {
        setPeriod(n);
        panel.current!.open = false;
      }
    }}>
      <Box>
        <strong>Nightly backup · Local archive</strong>
        <span>Created 2026-05-01</span>
        {!broken && <output>Keep {period} {period === 1 ? "day" : "days"} · Delete {date}</output>}
      </Box>
      <details ref={panel}>
        <summary>Retention policy</summary>
        <label>Days to keep
          <input ref={input} type="number" value={value} step="any" aria-invalid={error} onChange={(e) => setValue(e.target.value)} />
        </label>
        {error && <span role="alert">Enter a whole number from 1 to 90.</span>}
      </details>
      <button>Save example</button>
      <Note>Try 7 days. Change it to 0, collapse the panel, and save again.</Note>
    </form>
  );
}

function Trash({ broken, workspace = false }: ExampleProps & { readonly workspace?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState("active");
  const [revised, setRevised] = useState(false);
  const [review, setReview] = useState(false);
  const id = useId();
  const name = workspace ? "Atlas workspace" : "Trip notes";
  const changed = workspace && review !== revised;
  function confirm() {
    setReview(revised);
    dialog.current?.showModal();
  }
  return (
    <>
      <strong>{name}</strong>
      {status === "active" && !workspace &&
        <Row>One attachment · Shared with Lee<button onClick={() => setStatus("trash")}>Move to Trash</button></Row>}
      {status === "active" && workspace &&
        <Row>{revised ? 3 : 2} projects<button onClick={confirm}>Delete workspace</button></Row>}
      {status === "trash" &&
        <Row>In Trash
          <button onClick={() => setStatus("active")}>Undo</button>
          <button onClick={() => setStatus("active")}>Restore</button>
          <button onClick={confirm}>Delete permanently</button>
        </Row>}
      {status === "removed" &&
        <Box>{workspace ? "Workspace removed · 30 days to restore" : "Sample draft removed"}
          <button onClick={() => setStatus("active")}>{workspace ? "Restore workspace" : "Restart example"}</button>
        </Box>}
      <dialog ref={dialog} aria-labelledby={id}>
        <form className="ve-stack" method="dialog">
          <strong id={id}>Delete {broken && !workspace ? "this item" : name}?</strong>
          <span>{workspace ? `${review ? 3 : 2} projects. You have 30 days to restore them in this example.` :
            "The draft, its attachment, and the shared link will be lost."}</span>
          <Row>
            <button>Cancel</button>
            <button disabled={changed && !broken} onClick={() => setStatus("removed")}>
              {workspace ? "Delete workspace" : "Delete permanently"}
            </button>
          </Row>
          {workspace && (!changed ?
            <button type="button" onClick={() => setRevised(!revised)}>Simulate a project change</button>
            : <button type="button" onClick={() => setReview(revised)}>Review updated count</button>)}
        </form>
      </dialog>
      <Note>This example uses temporary data. Reloading the page resets it.</Note>
    </>
  );
}

function Nested({ broken }: ExampleProps) {
  const outer = useRef<HTMLDialogElement>(null);
  const inner = useRef<HTMLDialogElement>(null);
  const [locked, setLocked] = useState(true);
  return (
    <>
      <Row>
        <button onClick={() => outer.current?.showModal()}>Open settings</button>
        <div inert={locked}><button>Locked panel</button></div>
      </Row>
      <dialog ref={outer} aria-label="Settings" onClose={() => { if (broken) setLocked(false); }}>
        <form method="dialog" className="ve-stack">
          <strong>Settings</strong>
          <button type="button" onClick={() => inner.current?.showModal()}>Open help</button>
          <button>Close settings</button>
        </form>
        <dialog ref={inner} aria-label="Help">
          <form method="dialog" className="ve-stack">
            <strong>Help</strong>
            <span>Only this dialog should receive input.</span>
            <button>Close help</button>
          </form>
        </dialog>
      </dialog>
      <Note>Open both dialogs. Close each with Escape. The locked panel has a separate inert attribute.</Note>
    </>
  );
}

function Dismiss({ broken }: ExampleProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("Porto");
  const [draft, setDraft] = useState(value);
  const [popup, setPopup] = useState(false);
  return (
    <>
      <Row>
        <span>City · {value}</span>
        <button onClick={() => {
          setDraft(value); setPopup(false); dialog.current?.showModal();
        }}>Edit city</button>
      </Row>
      <dialog ref={dialog} aria-label="Edit city" onCancel={(e) => {
        if (popup && !broken) { e.preventDefault(); setPopup(false); setDraft(value); field.current?.focus(); }
      }}>
        <form className="ve-stack" method="dialog">
          <label>City<input ref={field} value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
          <button type="button" aria-expanded={popup} onClick={() => setPopup(!popup)}>
            {popup ? "Hide suggestions" : "Show suggestions"}
          </button>
          {popup && <Box>
            {["Porto", "Portland"].map((city) =>
              <button key={city} type="button" onClick={() => { setDraft(city); setPopup(false); field.current?.focus(); }}>{city}</button>)}
          </Box>}
          <Row><button>Cancel</button><button onClick={() => setValue(draft)}>Apply</button></Row>
        </form>
      </dialog>
      <Note>Open the suggestions inside the dialog and press Escape twice.</Note>
    </>
  );
}

export const interactionExamples: Examples = {
  affordance: Split, signifier: Cues, "focus-trap": Editor, "roving-tabindex": Roving, "touch-target-size": Targets,
  "keyboard-navigation": Rename, "aria-live-region": Announce, "optimistic-ui": Favorite,
  "progressive-disclosure": Retention, "undo-vs-confirm": Trash,
  "destructive-action-guard": (props) => <Trash {...props} workspace />,
  "focus-visible": (props) => <Focus {...props} keyboard />,
  "inert-background": Nested, "escape-to-dismiss": Dismiss,
  "hit-slop": (props) => <Targets {...props} close />,
};
