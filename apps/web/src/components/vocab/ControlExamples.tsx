// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState } from "react";
import { Box, Note, Row, useExampleTimer, type ExampleProps, type Examples } from "./Example";

function calendarRange(day: string, period: string) {
  if (!day) return "Choose a date";
  const end = new Date(day + "T12:00:00Z");
  if (!Number.isFinite(end.getTime()) || end.getUTCFullYear() > 9999) {
    return "Choose a year from 1 to 9999.";
  }
  if (period === "Day") return day;
  if (period === "Week") end.setUTCDate(end.getUTCDate() + 6);
  if (period === "Month") end.setUTCMonth(end.getUTCMonth() + 1, 0);
  if (end.getUTCFullYear() > 9999) return "Choose a week that ends by December 31, 9999.";
  const start = period === "Month" ? day.slice(0, -2) + "01" : day;
  return start + " to " + end.toISOString().slice(0, 10);
}

function Calendar({ broken }: ExampleProps) {
  const [day, setDay] = useState("2026-05-31");
  const [period, setPeriod] = useState("Week");
  const name = useId();
  return (
    <>
      <label>Selected date<input type="date" min="0001-01-01" max="9999-12-31" value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <div className="ve-segments" role="group" aria-label="Calendar range">
        {["Day", "Week", "Month"].map((p) => (
          <label key={p}>
            <input type="radio" name={name} checked={period === p} onChange={() => {
              setPeriod(p);
              if (broken) setDay("2026-05-01");
            }} />
            <span>{p}</span>
          </label>
        ))}
      </div>
      <output>{calendarRange(day, period)}</output>
      <Note>Use the arrow keys to change the range. Week starts on the selected date.</Note>
    </>
  );
}

const airports = [
  { name: "Porto", code: "OPO" },
  { name: "Portland", code: "PDX" },
  { name: "Madrid", code: "MAD" },
  { name: "Paris", code: "CDG" },
];

function Airport({ broken }: ExampleProps) {
  const id = useId();
  const [chosen, setChosen] = useState(airports[0]!);
  const [text, setText] = useState(chosen.name);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const [submitted, setSubmitted] = useState("");
  const results = airports.filter((a) => (a.name + " " + a.code).toLowerCase().includes(text.toLowerCase()));
  function close(airport = chosen) {
    setChosen(airport);
    setText(airport.name);
    setOpen(false);
    setIndex(-1);
  }
  return (
    <form className="ve-stack" onSubmit={(e) => {
      e.preventDefault();
      setSubmitted(String(new FormData(e.currentTarget).get("airport")));
    }}>
      <input type="hidden" name="airport" value={chosen.code} />
      <label>Airport
        <input type="text" autoComplete="off" role="combobox" aria-autocomplete="list" aria-controls={id}
          aria-expanded={open} aria-activedescendant={open && results[index] ? id + results[index].code : undefined}
          value={text} onFocus={(e) => e.currentTarget.select()} onBlur={() => close()}
          onChange={(e) => { setText(e.target.value); setOpen(true); setIndex(-1); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              if (!results.length) return;
              const next = e.key === "ArrowDown" ? (index + 1) % results.length : index <= 0 ? results.length - 1 : index - 1;
              setIndex(next);
              if (broken) setChosen(results[next]!);
            } else if (e.key === "Escape") {
              e.preventDefault();
              close();
            } else if (e.key === "Enter" && open) {
              e.preventDefault();
              if (results[index]) close(results[index]);
            }
          }} />
      </label>
      <div hidden={!open}>
        <div role="listbox" aria-label="Matching airports" id={id}>
          {results.map((a, i) => <div className="ve-option" role="option" id={id + a.code} key={a.code}
            aria-selected={i === index} onMouseDown={(e) => e.preventDefault()} onClick={() => close(a)}>
            {a.name} · {a.code}
          </div>)}
        </div>
        {!results.length && <span role="status">No matching airports</span>}
      </div>
      <Row><button>Submit</button><span>Selected · {chosen.code}</span></Row>
      <output data-type={submitted ? "ui" : "reading"}>{submitted ? "Submitted locally · " + submitted : "Type Port, then press Down twice and Escape."}</output>
    </form>
  );
}

function Fares({ broken }: ExampleProps) {
  const [open, setOpen] = useState<number[]>([]);
  const [fee, setFee] = useState<number | null>(null);
  const id = useId();
  return (
    <>
      {["Saver", "Flex"].map((name, i) => {
        const active = open.includes(i);
        const visible = active && (!broken || open.at(-1) === i);
        return (
          <div key={name} className="ve-rule">
            <h4>
              <button aria-controls={id + i} aria-expanded={active}
                onClick={() => setOpen(active ? open.filter((n) => n !== i) : [...open, i])}>
                {name} {active ? "−" : "+"}
              </button>
            </h4>
            <div id={id + i} hidden={!visible}>
              <p>{i ? "One bag included." : "Your first bag costs $20."}</p>
              <a href={"#" + id} onClick={() => setFee(i ? 0 : 20)}>Bag fee calculator</a>
            </div>
          </div>
        );
      })}
      <div id={id}>
        {fee === null ? <Note>Open both fares and compare baggage fees.</Note> :
          <label>Number of bags
            <select defaultValue="1">
              {[1, 2, 3].map((n) => <option key={n} value={n}>{n} · ${fee + (n - 1) * 30}</option>)}
            </select>
          </label>}
      </div>
    </>
  );
}

function ProjectTabs({ broken }: ExampleProps) {
  const id = useId();
  const [active, setActive] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  const [loads, setLoads] = useState(0);
  const [busy, setBusy] = useState(false);
  const timer = useExampleTimer();
  function activate(index: number) {
    setActive(index);
    if (index === 1) {
      setBusy(true);
      setLoads((n) => n + 1);
      timer(() => setBusy(false), 750);
    }
  }
  return (
    <>
      <div role="tablist" aria-label="Project" className="ve-row"
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setCursor(null); }}>
        {["Files", "Activity"].map((name, i) => (
          <button role="tab" id={id + i} key={i} aria-selected={active === i} aria-controls={id + "panel" + i}
            tabIndex={i === (cursor ?? active) ? 0 : -1} onFocus={() => setCursor(i)} onClick={() => activate(i)}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
              e.preventDefault();
              const next = e.key === "Home" ? 0 : e.key === "End" ? 1 : 1 - i;
              document.getElementById(id + next)?.focus();
              if (broken) activate(next);
            }}>{name}</button>
        ))}
      </div>
      <div role="tabpanel" id={id + "panel0"} aria-labelledby={id + "0"} tabIndex={0} hidden={active !== 0}
        style={{ overflow: "auto", maxHeight: 112 }}>
        {Array.from({ length: 12 }, (_, i) => <p key={i}>day-{i + 1}.md</p>)}
      </div>
      <div role="tabpanel" id={id + "panel1"} aria-labelledby={id + "1"} tabIndex={0} hidden={active !== 1} aria-busy={busy}>
        {busy ? "Loading activity…" : "Lee edited day-4.md"}
      </div>
      <Note>Simulated Activity requests · {loads}. Try Right Arrow before pressing Enter.</Note>
    </>
  );
}

function CopyLink({ broken }: ExampleProps) {
  const [count, setCount] = useState(0);
  const [fail, setFail] = useState(false);
  const [manual, setManual] = useState(false);
  const link = useRef<HTMLInputElement>(null);
  const timer = useExampleTimer();
  async function copy() {
    try {
      if (fail) throw new Error("Example denial");
      await navigator.clipboard.writeText(link.current!.value);
      setManual(false);
      setCount((n) => n + 1);
      timer(() => setCount(0), 2500);
    } catch {
      setManual(true);
      setCount(0);
      link.current?.select();
      if (broken) timer(() => setManual(false), 1500);
    }
  }
  return (
    <>
      <label>Glossary URL<input ref={link} value="https://vapor.town/vocab" readOnly /></label>
      <Row>
        <button onClick={() => void copy()}>Copy link</button>
        <label><input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} /> Simulate denial</label>
      </Row>
      <div role="status" style={{ minHeight: 40, textAlign: "right" }}>
        {count > 0 && <span className="ve-toast" key={count}>Link copied</span>}
        {manual && "Copy the selected URL with your keyboard or context menu."}
      </div>
    </>
  );
}

function Uploads({ broken }: ExampleProps) {
  const [offline, setOffline] = useState(true);
  const [pending, setPending] = useState(3);
  const [selected, setSelected] = useState("");
  return (
    <>
      <Row>
        <button onClick={() => setOffline(!offline)}>{offline ? "Reconnect" : "Disconnect"}</button>
        <button onClick={() => setPending(3)}>Reset queue</button>
      </Row>
      <div role="status" className="ve-box">
        {pending ? offline ? "Uploads paused until you reconnect" : "Ready to retry" : "Queue complete"}
        <span>{pending} remaining</span>
      </div>
      <Row>
        <button disabled={offline || !pending} onClick={() => setPending(pending - 1)}>Retry next upload</button>
      </Row>
      <Box>
        {(broken && offline ? [] : ["map.svg", "route.csv", "menu.pdf"].slice(3 - pending)).map((file) =>
          <button key={file} aria-pressed={file === selected} onClick={() => setSelected(file)}>{file}</button>)}
      </Box>
      <Note>This queue uses sample filenames. Reconnect and retry one file at a time.</Note>
    </>
  );
}

function Covers({ broken }: ExampleProps) {
  const [stage, setStage] = useState("loading");
  return (
    <>
      <Row>
        {["Books", "Empty", "Error"].map((name) =>
          <button key={name} onClick={() => setStage(name)}>{name}</button>)}
        <button onClick={() => setStage("loading")}>{stage === "Error" ? "Retry" : "Load again"}</button>
      </Row>
      <div aria-busy={stage === "loading"} className="ve-stack">
        {stage === "Error" ? "The list could not load. Select Retry." : stage === "Empty" ? "No matching books" :
          ["The long road home from the last train of the day", "Station maps"].map((name, i) => (
            <div key={name} style={{ display: "grid", gridTemplateColumns: "52px 1fr", gap: 14, minHeight: broken && stage === "loading" ? 16 : 92 }}>
              <div style={{ background: stage === "loading" ? "var(--ve-rule)" : i ? "#a43f19" : "#3b5961", borderRadius: 3 }} />
              {stage === "loading" ? <div style={{ background: "var(--ve-card)", height: broken ? 12 : 42 }} /> : name}
            </div>
          ))}
      </div>
      <Note>Pick the response. Watch where the second cover begins as the title arrives.</Note>
    </>
  );
}

function Invoices({ broken }: ExampleProps) {
  const [count, setCount] = useState(0);
  const [month, setMonth] = useState("All dates");
  const [failure, setFailure] = useState(false);
  return (
    <>
      <Row>
        <button onClick={() => { setCount(0); setFailure(false); setMonth("All dates"); }}>New workspace</button>
        <button onClick={() => setFailure(true)}>Simulate failure</button>
      </Row>
      <label>Invoices
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          <option>All dates</option><option>May</option><option>June</option>
        </select>
      </label>
      <Box>
        {broken && (!count || failure || month === "June") ? "Nothing here" : failure ? (
          <><span data-type="reading">Could not load invoices</span><button onClick={() => setFailure(false)}>Retry</button></>
        ) : !count ? (
          <><span data-type="reading">Start an invoice for May</span><button onClick={() => { setCount(1); setMonth("May"); }}>Create invoice</button></>
        ) : month === "June" ? (
          <>No invoices for June<button onClick={() => setMonth("All dates")}>Show all dates</button></>
        ) : "Invoice 1 · May"}
      </Box>
      <Note>{broken ? "Simulate a failure and try to recover." : "Create a sample invoice, then choose June."}</Note>
    </>
  );
}

function Crumbs({ broken }: ExampleProps) {
  const levels = ["North", "Atlas", "Builds", "Build 42"];
  const [depth, setDepth] = useState(3);
  const id = useId();
  return (
    <>
      <nav aria-label="Example breadcrumb" className="ve-row">
        {levels.slice(0, depth + 1).map((level, i) => (
          <span key={level}>
            {i > 0 && <span aria-hidden="true">/ </span>}
            {depth === i ? <strong aria-current="page">{level}</strong>
              : <a href={"#" + id} onClick={() => setDepth(broken ? 0 : i)}>{level}</a>}
          </span>
        ))}
      </nav>
      <Box>
        <strong id={id}>{depth === 3 ? "Build 42 · Tests failed" : levels.slice(0, depth + 1).join(" · ")}</strong>
        {depth < 3 && <button onClick={() => setDepth(depth + 1)}>{levels[depth + 1]}</button>}
      </Box>
    </>
  );
}

function Review({ broken }: ExampleProps) {
  const [file, setFile] = useState("map.svg");
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  return (
    <>
      <ol className="ve-row">
        {["Choose files", "Review changes", "Publish"].map((label, i) =>
          <li key={label} aria-current={i === step ? "step" : undefined}>
            {i < step && !done ? <button onClick={() => { setStep(i); if (broken) setFile("map.svg"); }}>{label}</button>
              : <span>{i + 1}. {label}</span>}
          </li>)}
      </ol>
      {step === 0 && <label>Choose a sample file
        <select value={file} onChange={(e) => setFile(e.target.value)}>
          <option>map.svg</option><option>fee.csv</option>
        </select>
      </label>}
      {step > 0 && <output>{done ? "Simulated publication of " : "Selected · "}{file}</output>}
      <Row>
        {step < 2 ? <button onClick={() => setStep(step + 1)}>{step === 0 ? "Review" : "Finish review"}</button>
          : done ? <button onClick={() => { setStep(0); setDone(false); }}>Start over</button>
          : <button onClick={() => setDone(true)}>Simulate publishing</button>}
      </Row>
    </>
  );
}

function FilterChips({ broken }: ExampleProps) {
  const initial = ["Owner Lee", "State Open", "Type Bug"];
  const [values, setValues] = useState(initial);
  const [query, setQuery] = useState("checkout");
  const id = useId();
  const next = useRef<string | null>(null);
  useEffect(() => {
    if (next.current) document.getElementById(next.current)?.focus();
    next.current = null;
  }, [values]);
  return (
    <>
      <label>Query<input id={id} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <Row>
        {values.map((item, i) => (
          <button key={item} id={id + i} style={{ borderRadius: 24 }} aria-label={"Remove " + item}
            onClick={() => {
              const rest = values.filter((v) => v !== item);
              if (!broken) next.current = rest.length ? id + Math.min(i, rest.length - 1) : id;
              if (broken && !rest.length) setQuery("");
              setValues(rest);
            }}>{item} ×</button>
        ))}
        <button onClick={() => { setValues(initial); setQuery("checkout"); }}>Reset filters</button>
      </Row>
      <output>{query || "All issues"} · {values.length} filters</output>
    </>
  );
}

function Inbox({ broken }: ExampleProps) {
  const [count, setCount] = useState(107);
  const id = useId();
  return (
    <>
      <Row>
        <a aria-label={broken ? "Inbox" : `Inbox, ${count} unread`} href={"#" + id}>
          Inbox {count > 0 && <span className="ve-badge" aria-hidden="true">{count > 99 ? "99+" : count}</span>}
        </a>
        <span>Sent</span>
      </Row>
      <Row>
        {[0, 1, 107].map((n) => <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}
      </Row>
      <span id={id}>Unread messages · {count}</span>
    </>
  );
}

function Categories({ broken }: ExampleProps) {
  const [tag, setTag] = useState("");
  const id = useId();
  return (
    <>
      <Row>
        {["Accessibility", "Build tools", "Release engineering", "Search", "Localization"].map((name) =>
          <a key={name} href={"#" + id} onClick={() => setTag(broken ? "Search" : name)} className="ve-tag">{name}</a>)}
      </Row>
      <span>May 6</span>
      <div id={id} aria-live="polite">{tag ? `Release notes · ${tag}` : "All release notes"}</div>
    </>
  );
}

export const controlExamples: Examples = {
  "segmented-control": Calendar, combobox: Airport, accordion: Fares, tabs: ProjectTabs,
  "toast-notification": CopyLink, "alert-banner": Uploads, "skeleton-loader": Covers,
  "empty-state": Invoices, breadcrumb: Crumbs, stepper: Review, chip: FilterChips, badge: Inbox, tag: Categories,
};
