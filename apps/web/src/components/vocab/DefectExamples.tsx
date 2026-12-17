// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, useRef, useState } from "react";
import { Box, Note, Row, useBoxWidth, useExampleTimer, type ExampleProps, type Examples } from "./Example";
import { Layers } from "./LayoutExamples";

function Receipt({ broken }: ExampleProps) {
  const [width, setWidth] = useState(320);
  const [ref, outer] = useBoxWidth<HTMLDivElement>();
  return (
    <>
      <Row>
        {[320, 390].map((n) => <button key={n} aria-pressed={width === n} onClick={() => setWidth(n)}>{n}px</button>)}
      </Row>
      <div ref={ref} style={{ maxWidth: "100%", width, paddingInline: 16, background: "var(--ve-card)" }}>
        <div className="ve-box" style={{ width: 340, maxWidth: broken ? "none" : "100%",
          boxSizing: "border-box", background: "var(--ve-paper)" }}>
          <strong>Receipt</strong>
          <div className="ve-row" style={{ justifyContent: "space-between" }}>
            <span>Total</span><strong>$22.00</strong>
          </div>
        </div>
      </div>
      <output>Frame {outer + 32}px · Receipt {broken ? 340 : Math.min(340, outer)}px</output>
      <Note>The frame has 16px of padding on each side. A narrow screen can limit its width.</Note>
    </>
  );
}

function Products({ broken }: ExampleProps) {
  const [long, setLong] = useState(true);
  return (
    <>
      <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Long title</label>
      <div style={{ maxWidth: 320 }}>
        {["Ticket", "Guide"].map((name, i) => (
          <div key={name} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, minHeight: 24,
            lineHeight: "22px", height: broken ? 24 : "auto" }}>
            <span>{!i && long ? "Weekend return ticket with a free bicycle reservation" : name}</span>
            <span>{i ? "1 × $3" : "2 × $8"}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function Branch({ broken }: ExampleProps) {
  const [copied, setCopied] = useState(false);
  const branch = "feature-" + "faretable".repeat(10) + "01";
  return (
    <>
      <div style={{ display: "flex", width: "100%", maxWidth: 300, border: "1px solid var(--ve-rule)", padding: 10, gap: 10 }}>
        <span style={{ minInlineSize: broken ? "auto" : 0, overflowWrap: broken ? "normal" : "anywhere" }}>{branch}</span>
        <button style={{ flex: "none", alignSelf: "start" }} onClick={async () => {
          try { await navigator.clipboard.writeText(branch); setCopied(true); }
          catch { setCopied(false); }
        }}>Copy</button>
      </div>
      <output data-type={copied ? "ui" : "reading"}>{copied ? "Copied " + branch.length + " characters" : "Select the text to copy it manually."}</output>
    </>
  );
}

function ErrorText({ broken }: ExampleProps) {
  const [long, setLong] = useState(true);
  return (
    <>
      <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Detailed validation message</label>
      <div style={{ width: "100%", maxWidth: 240 }}>
        <strong>Arrival</strong>
        <div data-type={long ? "reading" : "ui"} style={{ height: broken ? 22 : "auto", overflow: "hidden", border: "1px solid var(--ve-accent)",
          padding: "2px 6px", whiteSpace: broken ? "nowrap" : "normal", lineHeight: "20px" }}>
          {long ? "Enter a date after September 30, 2026." : "Date required"}
        </div>
        <label>Departure<input type="date" /></label>
      </div>
    </>
  );
}

function CoverShift({ broken }: ExampleProps) {
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const target = useRef<HTMLButtonElement>(null);
  const timer = useExampleTimer();
  const y = useRef(0);
  function load() {
    y.current = target.current!.getBoundingClientRect().top + scrollY;
    setPending(true);
    timer(() => setLoaded(true), 850);
  }
  return (
    <>
      <Row>
        <button disabled={pending} onClick={() => {
          if (loaded) { setLoaded(false); setDistance(null); }
          else load();
        }}>{loaded ? "Reset" : pending ? "Loading…" : "Load cover after 850ms"}</button>
      </Row>
      <div style={{ width: "min(100%, 230px)", aspectRatio: broken ? "auto" : "1200/630" }}>
        {loaded && <img alt="UI design glossary" src="/og/vapor-vocab.png" width={1200} height={630}
          style={{ display: "block", width: "100%", height: "auto" }}
          onLoad={() => {
            setDistance(Math.round(target.current!.getBoundingClientRect().top + scrollY - y.current));
            setPending(false);
          }}
          onError={() => { setPending(false); setMessage("Image unavailable"); }} />}
      </div>
      <Row><button ref={target} onClick={() => setMessage("Sample button activated")}>Buy</button>{message}</Row>
      <output data-type={distance !== null ? "ui" : "reading"}>{distance === null ? "Watch the Buy button." : `Buy moved ${distance}px vertically.`}</output>
      <Note>This measures one button’s displacement. A CLS score also takes affected area, timing, and other movements into account.</Note>
    </>
  );
}

function Archive({ broken }: ExampleProps) {
  const [show, setShow] = useState(false);
  const [result, setResult] = useState("");
  const style = { width: 16, height: 16, padding: 0, minHeight: 0, fontSize: 11 };
  return (
    <>
      <strong>Atlas</strong>
      <div className="ve-row" style={{ gap: broken ? 2 : 12 }}>
        <button aria-label="Archive Atlas" style={broken ? style : { minHeight: 44 }}
          onClick={() => setResult("Archive Atlas")}>{broken ? "A" : "Archive"}</button>
        {broken ? <button style={style} aria-label="Delete Atlas" onClick={() => setResult("Delete Atlas")}>D</button> :
          <button aria-expanded={show} style={{ minHeight: 44 }} onClick={() => setShow(!show)}>Actions</button>}
      </div>
      {show && <button onClick={() => setResult("Delete Atlas")}>Delete Atlas</button>}
      <output data-type={result ? "ui" : "reading"}>{result ? "Sample action · " + result : "Try tapping near the edge of each button."}</output>
    </>
  );
}

function Gutters({ broken }: ExampleProps) {
  const [extra, setExtra] = useState(broken);
  return (
    <>
      <label><input type="checkbox" checked={extra} onChange={() => setExtra(!extra)} /> Add a second 10px above the bar</label>
      <div style={{ display: "grid", gap: 10 }}>
        <Box>Order · 42</Box>
        <div className="ve-box" style={{ marginTop: extra ? 10 : 0 }}><strong>Total · $22.00</strong></div>
        <Box>Delivery · Monday</Box>
      </div>
      <output>Above {extra ? 20 : 10}px · Below 10px</output>
    </>
  );
}

function Sliver({ broken }: ExampleProps) {
  return (
    <>
      <div className="ve-scroll" tabIndex={0} role="region" aria-label="Page with footer">
        <div className="ve-rule" style={{ minHeight: 202 }}>Orders</div>
        <div style={{ background: "var(--ve-fill)", paddingBottom: broken ? 8 : 0 }}>
          <div style={{ padding: 20, paddingBottom: broken ? 20 : 28, background: "var(--ve-ink)", color: "var(--ve-paper)" }}>
            Delivery and returns
          </div>
        </div>
      </div>
      <Note>Scroll to the bottom of the sample. A colored strip means the last 8px are outside the footer.</Note>
    </>
  );
}

function Backdrop({ broken }: ExampleProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [count, setCount] = useState(0);
  return (
    <>
      <Row>
        <button onClick={() => dialog.current?.showModal()}>Filter</button>
        <dialog ref={dialog} aria-label="Sample filter">
          <form method="dialog"><button>Close filter</button></form>
        </dialog>
        <div style={{ position: "relative" }}>
          <button onClick={() => setCount(count + 1)}>Subscribe</button>
          {broken && <div style={{ position: "absolute", inset: 0, background: "#c6502225" }} />}
        </div>
      </Row>
      <output>Sample activations · {count}</output>
      <Note>Close the filter. Compare a click in the middle of Subscribe with pressing Enter on it.</Note>
    </>
  );
}

function Caption({ broken }: ExampleProps) {
  const [dark, setDark] = useState(true);
  return (
    <>
      <label><input type="checkbox" checked={dark} onChange={() => setDark(!dark)} /> Dark chart</label>
      <div style={{ color: dark ? "#efede8" : "#141414", background: dark ? "#191916" : "#efede8", padding: 16 }}>
        <svg width="100%" height={72} role="img" aria-label="Tickets · 12">
          <rect width="80%" height={18} fill="#d77042" />
          <text x={0} y={50} fontSize={16} fill={broken ? "#141414" : "currentColor"}>Tickets · 12</text>
        </svg>
        <div style={{ color: broken && dark ? "#595955" : "inherit" }}>May ticket count</div>
      </div>
      <Note>Switch the chart background. Inspect the SVG fill separately from the caption below it.</Note>
    </>
  );
}

function Arrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M8 1v10m-5-5 5 5 5-5M2 14h12" />
    </svg>
  );
}

function Align({ broken }: ExampleProps) {
  const [long, setLong] = useState(false);
  const [note, setNote] = useState("");
  return (
    <>
      <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Longer label</label>
      <button style={{ display: "inline-grid", gridTemplateColumns: "16px 1fr", textAlign: "left", gap: 8, maxWidth: 186,
        lineHeight: "20px", paddingBlock: 13 }} onClick={() => setNote("Sample download selected")}>
        <span style={{ display: "block", marginTop: broken ? -7 : 2 }}><Arrow /></span>
        <span>{long ? "Download the May ticket report" : "Download"}</span>
      </button>
      <output>{note}</output>
    </>
  );
}

function Names({ broken }: ExampleProps) {
  const [reverse, setReverse] = useState(false);
  const [report, setReport] = useState("");
  return (
    <>
      <button onClick={() => setReverse(!reverse)}>Reverse order</button>
      {(reverse ? ["June", "May"] : ["May", "June"]).map((month) =>
        <Row key={month}>
          <span>{month} report</span>
          <button onClick={() => setReport(month)} aria-label={broken ? undefined : "Download " + month + " report"}>
            <Arrow />
          </button>
        </Row>)}
      <output data-type={report ? "ui" : "reading"}>{report ? "Sample selection · " + report : "Inspect the name of each arrow button."}</output>
    </>
  );
}

function Diagram({ broken }: ExampleProps) {
  const [fit, setFit] = useState<"cover" | "contain" | "fill">(broken ? "fill" : "contain");
  return (
    <>
      <img width={400} height={200} alt="A circle between labels A, B, C, and D" src="/vocab/aspect-diagram.png"
        style={{ width: "min(100%, 200px)", height: "auto", aspectRatio: 1, objectFit: fit, background: "var(--ve-card)" }} />
      <Row>{(["contain", "cover", "fill"] as const).map((name) =>
        <button aria-pressed={fit === name} key={name} onClick={() => setFit(name)}>{name}</button>)}</Row>
      <Note>Compare the circle’s shape and all four corner labels in the square preview.</Note>
    </>
  );
}

function AirportPopup({ broken }: ExampleProps) {
  const [query, setQuery] = useState("Port");
  const [value, setValue] = useState("OPO");
  const [expanded, setExpanded] = useState(true);
  const [active, setActive] = useState("PDX");
  const id = useId();
  const ports = [{ code: "OPO", name: "Porto" }, { code: "PDX", name: "Portland" }];
  const options = ports.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  const missing = broken && expanded;
  const target = missing ? "deleted" : active;
  function choose(code: string) {
    const airport = ports.find((p) => p.code === code)!;
    setValue(code); setQuery(airport.name); setActive(""); setExpanded(false);
  }
  return (
    <>
      <label>Airport
        <input role="combobox" type="text" value={query} autoComplete="off" aria-autocomplete="list"
          aria-controls={id} aria-expanded={expanded} aria-activedescendant={target && expanded ? id + target : undefined}
          onChange={(e) => { setQuery(e.target.value); setActive(""); setExpanded(true); }}
          onKeyDown={(e) => {
            const i = options.findIndex((p) => p.code === active);
            const n = options.length;
            if (["ArrowUp", "ArrowDown"].includes(e.key) && n) {
              e.preventDefault(); setExpanded(true);
              const next = e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1;
              setActive(options[next]!.code);
            }
            if (e.key === "Enter" && expanded && i >= 0) choose(active);
            if (e.key === "Escape") choose(value);
          }} />
      </label>
      <div hidden={!expanded}>
        <div role="listbox" aria-label="Airports" id={id}>
          {options.map((p) =>
            <div key={p.code} className="ve-option" role="option" id={id + p.code} aria-selected={active === p.code}
              onMouseDown={(e) => e.preventDefault()} onClick={() => choose(p.code)}>{p.name} · {p.code}</div>)}
        </div>
        {!options.length && "No matching airports"}
      </div>
      <output>Active ID · {expanded && target ? id + target : "none"} · Saved airport · {value}</output>
      <Note>Type Porto to remove Portland. Compare the highlighted row with the field’s active reference.</Note>
    </>
  );
}

export const defectExamples: Examples = {
  "horizontal-overflow": Receipt, "element-overlap": Products,
  "flex-blowout": Branch, "stacking-context-bleed": Layers, "text-clipping": ErrorText,
  "cumulative-layout-shift": CoverShift, "cramped-touch-target": Archive, "uneven-gutter": Gutters,
  "edge-sliver": Sliver, "occluded-control": Backdrop, "low-contrast-surface": Caption,
  "off-center-alignment": Align, "missing-accessible-name": Names,
  "stretched-image": Diagram, "broken-combobox-popup": AirportPopup,
};
