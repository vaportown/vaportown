// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Box, Note, Row, useBoxWidth, type ExampleProps, type Examples } from "./Example";

export function Split({ broken }: ExampleProps) {
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const [size, setSize] = useState(40);
  const [file, setFile] = useState("app.ts");
  const [line, setLine] = useState(1);
  const [diff, setDiff] = useState(false);
  const [dragging, setDragging] = useState(false);
  const id = useId();
  const narrow = width < 380;
  const set = (n: number) => setSize(Math.min(60, Math.max(32, n)));
  return (
    <>
      <Row>
        {narrow ? <button onClick={() => setDiff(!diff)}>{diff ? "Show files" : "Show diff"}</button> :
          [32, 50, 60].map((n) => <button key={n} onClick={() => set(n)}>Files {n}%</button>)}
      </Row>
      <div ref={box} style={{ display: "grid", gridTemplateColumns: narrow ? "100%" : `${size}% 28px minmax(0, 1fr)` }}>
        <div id={id} className="ve-stack" hidden={narrow && diff}>
          {["app.ts", "site.css", "docs.md"].map((f) =>
            <button aria-pressed={file === f} key={f} onClick={() => { setFile(f); setDiff(true); }}>{f}</button>)}
        </div>
        {!narrow &&
          <div role="separator" aria-label="Files" aria-orientation="vertical" tabIndex={0} aria-controls={id}
            aria-valuenow={size} aria-valuetext={size + "%"} aria-valuemin={32} aria-valuemax={60} className="ve-divider"
            onPointerDown={(e) => { setDragging(true); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => {
              if (dragging && box.current) set(Math.round(100 * (e.clientX - box.current.getBoundingClientRect().left - 14) / width));
            }}
            onLostPointerCapture={() => setDragging(false)}
            onKeyDown={(e) => {
              if (broken) return;
              if (e.key === "ArrowLeft") set(size - 2);
              if (e.key === "ArrowRight") set(size + 2);
            }}
          />}
        <div className="ve-box" hidden={narrow && !diff}>
          <strong>{file} · line {line}</strong>
          {[1, 2, 3].map((n) => <button key={n} aria-pressed={line === n} onClick={() => setLine(n)}>Line {n}</button>)}
        </div>
      </div>
      <Note>{narrow ? "Switch panes without losing your place." : "Drag the divider or focus it and press Left or Right."}</Note>
    </>
  );
}

const folders = ["src", "docs"];
function Tree({ broken }: ExampleProps) {
  const [open, setOpen] = useState<string[]>([]);
  const [active, setActive] = useState("src");
  const [file, setFile] = useState("");
  const id = useId();
  const visible = folders.flatMap((dir) => open.includes(dir) ? [dir, dir + "/one", dir + "/two"] : [dir]);
  const focus = (name?: string) => { if (name) document.getElementById(id + name)?.focus(); };
  function toggle(name: string) {
    if (folders.includes(name)) {
      setOpen(open.includes(name) ? open.filter((d) => d !== name) : [...(broken ? [] : open), name]);
    } else setFile(name);
  }
  function key(e: KeyboardEvent, name: string) {
    const i = visible.indexOf(name);
    switch (e.key) {
      case "Enter": case " ": toggle(name); break;
      case "ArrowDown": focus(visible[i + 1]); break;
      case "ArrowUp": focus(visible[i - 1]); break;
      case "Home": focus(visible[0]); break;
      case "End": focus(visible.at(-1)); break;
      case "ArrowRight":
        if (folders.includes(name)) {
          if (open.includes(name)) focus(visible[i + 1]);
          else toggle(name);
        }
        break;
      case "ArrowLeft":
        if (open.includes(name)) toggle(name);
        else focus(name.split("/")[0]);
        break;
      default: return;
    }
    e.stopPropagation();
    e.preventDefault();
  }
  function item(name: string) {
    const parts = name.split("/");
    const parent = parts.length === 1;
    return (
      <div key={name} id={id + name} tabIndex={name === active ? 0 : -1}
        role="treeitem" aria-label={parts.at(-1)} aria-expanded={parent ? open.includes(name) : undefined}
        aria-selected={!parent ? file === name : undefined} className="ve-treeitem"
        onClick={(e) => { e.stopPropagation(); focus(name); toggle(name); }}
        onFocus={(e) => { e.stopPropagation(); setActive(name); }} onKeyDown={(e) => key(e, name)}>
        <span aria-hidden="true">{parent ? open.includes(name) ? "− " : "+ " : ""}</span>{parts.at(-1)}
        {parent && open.includes(name) && (
          <div role="group" style={{ paddingInlineStart: 20 }}>{item(name + "/one")}{item(name + "/two")}</div>
        )}
      </div>
    );
  }
  return (
    <>
      <div role="tree" aria-label="Files">{folders.map(item)}</div>
      <output data-type={file ? "ui" : "reading"}>{file || "Expand a folder and press Enter on a file."}</output>
      <button onClick={() => focus(active)}>Return to Files</button>
    </>
  );
}

function Projects({ broken }: ExampleProps) {
  const [asc, setAsc] = useState(false);
  const numbers = [{ name: "vapor", failed: 2, minutes: 4 }, { name: "cumulus", failed: 12, minutes: 6 }];
  numbers.sort((a, b) => (asc ? 1 : -1) * (broken ? String(a.failed).localeCompare(String(b.failed)) : a.failed - b.failed));
  return (
    <>
      <Note>The counts below are sample data. Sort the column and compare 2 with 12.</Note>
      <div style={{ overflowX: "auto" }} tabIndex={0} role="region" aria-label="Scrollable build results">
        <table className="ve-results">
          <caption>Latest run · sample projects</caption>
          <thead><tr>
            <th scope="col">Project</th>
            <th scope="col" aria-sort={asc ? "ascending" : "descending"}>
              <button onClick={() => setAsc(!asc)}>Failed tests {asc ? "↑" : "↓"}</button>
            </th>
            <th scope="col">Minutes</th>
          </tr></thead>
          <tbody>{numbers.map((n) => (
            <tr key={n.name}>
              <th scope="row"><a href={"https://github.com/vaportown/" + n.name}>{n.name}</a></th>
              <td>{n.failed}</td><td>{n.minutes}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

function Actions({ broken, context }: ExampleProps & { readonly context: boolean }) {
  const [files, setFiles] = useState(context ? ["app.ts", "menu.ts"] : ["Invoice 41", "Invoice 42"]);
  const [active, setActive] = useState(0);
  const [menu, setMenu] = useState(-1);
  const [rename, setRename] = useState(-1);
  const [message, setMessage] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const target = broken ? active : menu;
  useEffect(() => {
    if (menu >= 0) document.getElementById(id + "action0")?.focus();
    if (rename >= 0) field.current?.focus();
  }, [menu, rename, id]);
  function openMenu(i: number) {
    setRename(-1);
    setMenu(i);
  }
  function cancel(i: number) {
    setMenu(-1); setRename(-1);
    document.getElementById(id + i)?.focus();
  }
  return (
    <div ref={wrap} className="ve-stack" onKeyDown={(e) => {
      if (e.key === "Escape" && (menu >= 0 || rename >= 0)) cancel(Math.max(menu, rename));
    }} onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget)) setMenu(-1); }}>
      {files.map((file, i) => (
        <div className="ve-stack" key={i} onContextMenu={(e) => {
          if (context) { e.preventDefault(); openMenu(i); }
        }}>
          <Row>
            {context ? <button aria-pressed={active === i} onClick={() => { setActive(i); setMenu(-1); }}>{file}</button> : file}
            <button id={id + i} aria-haspopup="menu" aria-expanded={menu === i} aria-label={"Actions for " + file}
              onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); openMenu(i); } }}
              onClick={() => menu === i ? cancel(i) : openMenu(i)}>
              {context ? "Actions" : "More actions"}
            </button>
          </Row>
          {menu === i && (
            <div role="menu" aria-label={"Actions for " + files[target]} className="ve-box"
              onKeyDown={(e) => {
                if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
                  e.preventDefault();
                  const first = document.activeElement?.id === id + "action0";
                  const index = e.key === "Home" ? 0 : e.key === "End" || first ? 1 : 0;
                  document.getElementById(id + "action" + index)?.focus();
                }
                if (e.key === "Tab") setMenu(-1);
              }}>
              {(context ? ["Rename", "Duplicate"] : ["Duplicate", "Download PDF"]).map((action, j) => (
                <button key={action} id={id + "action" + j} tabIndex={-1} role="menuitem" onClick={() => {
                  if (action === "Rename") { setRename(target); setMenu(-1); return; }
                  if (action === "Duplicate") setFiles([...files, files[target] + " copy"]);
                  setMessage(action + " · " + files[target] + " (simulation)");
                  cancel(i);
                }}>{action}</button>
              ))}
            </div>
          )}
          {rename === i && (
            <form className="ve-stack" onSubmit={(e) => {
              e.preventDefault();
              const name = field.current?.value.trim();
              if (name) { setFiles(files.map((f, n) => i === n ? name : f)); cancel(i); }
            }}>
              <label>Rename {file}<input ref={field} defaultValue={file} required /></label>
              <Row><button>Save</button><button type="button" onClick={() => cancel(i)}>Cancel</button></Row>
            </form>
          )}
        </div>
      ))}
      <output>{message}</output>
      <Note>{context ? "Select one file and right-click the other. Try the same action from its button."
        : "These invoices are examples. The menu reports the action you choose. No file leaves this page."}</Note>
    </div>
  );
}

function Reminders({ broken }: ExampleProps) {
  const [stored, setStored] = useState(false);
  const [reject, setReject] = useState(false);
  const [error, setError] = useState(false);
  function toggle() {
    setError(reject);
    if (!reject) setStored(!stored);
  }
  const active = broken && error ? !stored : stored;
  return (
    <>
      <label><input type="checkbox" checked={reject} onChange={(e) => setReject(e.target.checked)} /> Reject the save</label>
      <Row>
        <button role="switch" aria-checked={active} onClick={toggle}>
          Email reminders <span className="ve-switch" aria-hidden="true" />
        </button>
        <span>{active ? "On" : "Off"}</span>
      </Row>
      <Box>
        <span>Sample server · {stored ? "On" : "Off"}</span>
        <button onClick={() => setError(false)}>Reload saved value</button>
      </Box>
      {error && <Row><span role="alert">Save failed</span><button onClick={toggle}>Retry</button></Row>}
    </>
  );
}

function News({ broken }: ExampleProps) {
  const [a, setA] = useState(true);
  const [b, setB] = useState(false);
  const [result, setResult] = useState("");
  const all = useRef<HTMLInputElement>(null);
  useEffect(() => { if (all.current) all.current.indeterminate = !broken && a !== b; }, [broken, a, b]);
  return (
    <form className="ve-stack" onSubmit={(e) => {
      e.preventDefault();
      setResult("Selected · " + (new FormData(e.currentTarget).getAll("mail").join(", ") || "neither"));
    }}>
      <fieldset className="ve-stack">
        <legend>Email preferences</legend>
        <label><input type="checkbox" checked={a && b} ref={all}
          onChange={(e) => { setA(e.target.checked); setB(e.target.checked); }} /> Select all</label>
        <label><input type="checkbox" checked={a} name="mail" value="news" onChange={() => setA(!a)} /> Product news</label>
        <label><input type="checkbox" checked={b} name="mail" value="security" onChange={() => setB(!b)} /> Security updates</label>
      </fieldset>
      <button>Show selection</button>
      <output>{result}</output>
    </form>
  );
}

function Speed({ broken }: ExampleProps) {
  const [value, setValue] = useState("");
  const [review, setReview] = useState(false);
  return (
    <form className="ve-stack" onSubmit={(e) => { e.preventDefault(); setReview(true); }}>
      <fieldset hidden={review} className="ve-stack">
        <legend>Delivery speed</legend>
        {["Standard · $4", "Express · $9"].map((option) => (
          <label key={option}>
            <input type="radio" required name="speed" value={option} checked={option === value} onChange={() => setValue(option)} />
            {" "}{option}
          </label>
        ))}
      </fieldset>
      <button hidden={review}>Review delivery</button>
      {review && <>
        <output>Delivery · {value}</output>
        <button type="button" onClick={() => { setReview(false); if (broken) setValue(""); }}>Edit</button>
      </>}
    </form>
  );
}

function Transfer({ broken }: ExampleProps) {
  const [bytes, setBytes] = useState(12000);
  const [state, setState] = useState("sending");
  const ready = state === "ready" || (broken && bytes === 20000);
  return (
    <>
      {state === "sending" && (
        <label className="ve-stack">
          {bytes} of 20000 bytes sent<progress value={bytes} max={20000} style={{ width: "100%" }} />
        </label>
      )}
      <output>{ready ? "Ready" : state === "processing" ? "Processing" : state === "error" ? "Processing failed" : "Sending"}</output>
      <Row>
        {state === "sending" && <button onClick={() => {
          setBytes(bytes + 4000);
          if (bytes === 16000) setState("processing");
        }}>Send 4000 bytes</button>}
        {state === "processing" && <>
          <button onClick={() => setState("ready")}>Confirm</button>
          <button onClick={() => setState("error")}>Fail</button>
        </>}
        {ready && <a href="/examples/receipt.html.txt">Open sample file</a>}
        <button onClick={() => { setBytes(12000); setState("sending"); }}>{state === "error" ? "Retry" : "Restart"}</button>
      </Row>
      <Note>Simulate an upload and choose the server response.</Note>
    </>
  );
}

function Pages({ broken }: ExampleProps) {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const sync = () => setHash(location.hash);
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const result = /^#issues-(lee|pat)-(new|old)-([123])(?:-([1-9]))?$/.exec(hash);
  const [, owner = "lee", sort = "new", page = "1", issue] = result ?? [];
  const href = (n: number) => `#issues-${broken ? "lee" : owner}-${sort}-${n}`;
  const entries = [1,2,3,4,5,6,7,8,9];
  if (sort === "new") entries.reverse();
  const p = Number(page);
  return (
    <>
      <Row>
        <label>Owner<select value={owner} onChange={(e) => { location.hash = `issues-${e.target.value}-${sort}-1`; }}>
          <option value="lee">Lee</option><option value="pat">Pat</option>
        </select></label>
        <label>Sort<select value={sort} onChange={(e) => { location.hash = `issues-${owner}-${e.target.value}-1`; }}>
          <option value="new">Newest</option><option value="old">Oldest</option>
        </select></label>
      </Row>
      <strong>Issues · {owner} · page {p}</strong>
      {issue ? (
        <Box>Issue {issue} · {owner}<a href={href(p)}>All issues</a></Box>
      ) : (
        <>
          {entries.slice((p - 1) * 3, p * 3).map((n) => <a href={href(p) + "-" + n} key={n}>Issue {n}</a>)}
          <nav className="ve-row ve-pagination" aria-label="Issue pages">
            {p > 1 && <a href={href(p - 1)}>Previous</a>}
            {[1, 2, 3].map((n) => <a href={href(n)} aria-current={n === p ? "page" : undefined} key={n}>{n}</a>)}
            {p < 3 && <a href={href(p + 1)}>Next</a>}
          </nav>
        </>
      )}
      <Note>Each selection changes the URL fragment. Try Back or open a numbered link in a new tab.</Note>
    </>
  );
}

function Avatars({ broken }: ExampleProps) {
  const [available, setAvailable] = useState(true);
  const [person, setPerson] = useState("");
  const id = useId();
  return (
    <>
      <label><input type="checkbox" checked={!available} onChange={() => setAvailable(!available)} /> Simulate missing images</label>
      {["Sam Lee", "Sol Lin"].map((name) => <Row key={name}>
        <a aria-label={broken ? "SL" : name} href={"#" + id} onClick={() => setPerson(name)} className="ve-avatar">
          {available ? <img src="/og/vapor-vocab.png" alt="" width={48} height={48}
            onError={() => setAvailable(false)} style={{ objectFit: broken ? "fill" : "cover", objectPosition: "10% 50%" }} /> : "SL"}
        </a>
        {name}
      </Row>)}
      <output id={id} data-type={person ? "ui" : "reading"}>{person || "Both reviewers use the same picture and initials. Inspect their link names."}</output>
    </>
  );
}

function Attachments({ broken }: ExampleProps) {
  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  function add(list: FileList | null) {
    const problems: string[] = [];
    const selection = [...files];
    for (const file of Array.from(list ?? [])) {
      if (!file.name.toLowerCase().endsWith(".pdf")) problems.push(file.name + " needs a PDF extension.");
      else if (file.size > 2_000_000) problems.push(file.name + " exceeds 2 MB.");
      else if (selection.some((f) => f.name === file.name)) problems.push(file.name + " is already in the list.");
      else selection.push({ name: file.name, size: file.size });
    }
    setFiles(broken && problems.length ? [] : selection);
    setErrors(problems);
  }
  return (
    <>
      <div className="ve-box" style={{ borderStyle: "dashed" }} onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}>
        <label>Drop or choose PDFs up to 2 MB each
          <input ref={picker} type="file" multiple accept=".pdf" style={{ padding: 6, width: "100%" }}
            onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        </label>
        <Note>This example reads names and sizes locally. It does not upload or validate the contents.</Note>
      </div>
      <div role="status">{errors.join(" ")} {files.length} selected</div>
      {files.map((f) => <Row key={f.name}>
        {f.name} · {f.size} bytes
        <button aria-label={"Remove " + f.name} onClick={() => {
          setFiles(files.filter((x) => x.name !== f.name)); setErrors([]); picker.current?.focus();
        }}>Remove</button>
      </Row>)}
    </>
  );
}

function Cards({ broken }: ExampleProps) {
  const [pin, setPin] = useState("");
  return (
    <>
      <Note>Sample build numbers. Pin a project or open its repository.</Note>
      {["vapor", "vapor-spec", "cumulus"].map((name, i) => (
        <Box key={name}>
          <Row>
            <h4><a href={"https://github.com/vaportown/" + name}>{name}</a></h4>
            <button aria-label={"Pin " + name} aria-pressed={pin === name}
              onClick={() => setPin(pin === name ? "" : broken ? "vapor" : name)}>Pin</button>
          </Row>
          <span>Build {42 + i}</span>
        </Box>
      ))}
    </>
  );
}

export const fileExamples: Examples = {
  "split-view": Split, "tree-view": Tree, "data-table": Projects,
  "context-menu": (props) => <Actions {...props} context />,
  "dropdown-menu": (props) => <Actions {...props} context={false} />,
  "switch-toggle": Reminders, checkbox: News, "radio-group": Speed,
  "progress-bar": Transfer, pagination: Pages, avatar: Avatars, "file-dropzone": Attachments, card: Cards,
};
