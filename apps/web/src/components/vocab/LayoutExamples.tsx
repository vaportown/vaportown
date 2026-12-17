// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, useRef, useState } from "react";
import { CodeBlock } from "../CodeBlock";
import { Box, Note, Range, Row, useBoxWidth, type ExampleProps, type Examples } from "./Example";

function Sales({ broken }: ExampleProps) {
  const [long, setLong] = useState(false);
  const [label, setLabel] = useState("");
  const id = useId();
  return (
    <>
      <div className="ve-sales" data-wrong-order={broken}>
        {["Sales", "Orders", "Returns"].map((name, i) => (
          <a className="ve-box" href={"#" + id} key={name} onClick={() => setLabel(name)}>
            {name}
            {!i ? <div style={{ display: "flex", alignItems: "end", gap: 4, height: 80 }} aria-label="Daily sales in dollars">
              {[35, 50, 20, 75, 30, 65, 70].map((n, d) =>
                <span key={d} style={{ flex: 1, background: "var(--ve-accent)", height: n }} aria-hidden="true" />)}
              <span className="ve-visually-hidden">35, 50, 20, 75, 30, 65, 70 dollars</span>
            </div> : <strong>{i === 1 ? long ? "1234567890" : "42" : "3"}</strong>}
          </a>
        ))}
      </div>
      <Row>
        <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Ten-digit order count</label>
        <output id={id}>{label}</output>
      </Row>
      <Note>Sample week. Daily bars share an $80 scale. Resize the window and Tab through the links.</Note>
    </>
  );
}

function Article({ broken }: ExampleProps) {
  const [wide, setWide] = useState(false);
  return (
    <>
      <label><input type="checkbox" checked={wide} onChange={() => setWide(!wide)} /> Add a long line of code</label>
      <div className="ve-article-frame" style={{ overflowX: "auto" }}>
        <strong>Guide to schedules</strong>
        <details><summary>Chapters</summary>Calendar · Reminders</details>
        <div style={{ minWidth: broken ? "auto" : 0 }}>
          <strong>Article</strong>
          <p>Start on Monday.</p>
          {wide && (
            <CodeBlock lang="js" copyable={false}
              code={'const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]'} />
          )}
        </div>
        <details><summary>On this page</summary>Day of the week</details>
        <span>Next chapter · Reminders</span>
      </div>
    </>
  );
}

function Masonry({ broken }: ExampleProps) {
  const [ref, width] = useBoxWidth<HTMLDivElement>();
  const [loaded, setLoaded] = useState(true);
  const [selected, setSelected] = useState(0);
  const id = useId();
  const columns = width >= 480 ? 3 : width >= 280 ? 2 : 1;
  const heights = Array<number>(columns).fill(0);
  const size = (width - (columns - 1) * 10) / columns;
  const cards = [1, loaded ? 1.36 : 0.4, 0.6, 0.5, 0.7, 0.45].map((ratio, i) => {
    const col = broken ? i % columns : heights.indexOf(Math.min(...heights));
    const top = heights[col]!;
    const height = Math.max(44, Math.round(size * ratio));
    heights[col] = top + height + 10;
    return { top, left: col * (size + 10), height };
  });
  return (
    <>
      <div ref={ref} style={{ position: "relative", height: Math.max(...heights) }}>
        {cards.map((rect, i) =>
          <a href={"#" + id} key={i} className="ve-tile" onClick={() => setSelected(i + 1)}
            style={{ position: "absolute", ...rect, width: Math.max(size, 0) }}>{i + 1}</a>)}
      </div>
      <Row>
        <button onClick={() => setLoaded(!loaded)}>{loaded ? "Shrink" : "Load"} tile 2</button>
        <output id={id} data-type={selected ? "ui" : "reading"}>{selected ? "Selected · " + selected : "Tab through the tiles"}</output>
      </Row>
      <Note>Each number is the tile’s position in the document. Changing a height can move later tiles.</Note>
    </>
  );
}

function Months({ broken }: ExampleProps) {
  return (
    <>
      <Note>Scroll the list past May, then scroll the page.</Note>
      <div className="ve-scroll" tabIndex={0} aria-label="Transactions" role="region" style={{ scrollPaddingTop: 54 }}>
        {["May", "June", "July"].map((month) => (
          <section key={month}>
            <strong className="ve-bar" style={{ position: broken ? "static" : "sticky", insetBlockStart: 0 }}>{month}</strong>
            {[1, 2, 3, 4, 5, 6].map((day) => <p style={{ padding: 10 }} key={day}>{month} {day} · Ticket {day + 20}</p>)}
          </section>
        ))}
      </div>
    </>
  );
}

function SaveBar({ broken, safe = false }: ExampleProps & { readonly safe?: boolean }) {
  const [inset, setInset] = useState(34);
  const [saved, setSaved] = useState(false);
  const [bar, width] = useBoxWidth<HTMLDivElement>();
  const [space, setSpace] = useState(0);
  return (
    <>
      {safe && <Range name="Simulated bottom inset" min={0} max={52} value={inset} onChange={setInset} />}
      <div className="ve-editor" ref={bar}>
        <div className="ve-scroll" style={{ padding: 10, paddingBottom: broken ? 0 : space + 10, scrollPaddingBottom: space }}>
          {["Name", "Street", "Town", "Postal code", "Notes"].map((label) =>
            <label key={label}>{label}<input onChange={() => setSaved(false)} /></label>)}
        </div>
        <div className="ve-bar" ref={(node) => {
          if (!node) return;
          const observer = new ResizeObserver(() => setSpace(node.offsetHeight));
          observer.observe(node);
          return () => observer.disconnect();
        }} style={{ position: "fixed", bottom: 1, left: 1, right: 1,
          paddingBottom: safe && !broken ? `max(1rem, ${inset}px)` : 10 }}>
          <button onClick={() => setSaved(true)}>{safe ? "Simulate payment" : "Save"}</button>
          {safe && <div style={{ position: "absolute", height: inset, insetInline: 0, bottom: 0,
            background: "repeating-linear-gradient(45deg,#80808050 0 2px,transparent 2px 6px)", pointerEvents: "none" }} />}
        </div>
      </div>
      <output>{saved ? "Example complete" : `Editor width ${width}px · Bar height ${space}px`}</output>
      <Note>{safe ? "The stripes stand in for the device inset. Try zero, then 34px." :
        "A transform on the editor gives the fixed bar a local reference box. Scroll the fields and check the last one."}</Note>
    </>
  );
}

export function Layers({ broken }: ExampleProps) {
  const [level, setLevel] = useState(1);
  const [child, setChild] = useState(99);
  return (
    <>
      <div style={{ position: "relative", isolation: "isolate" }}>
        <div className="ve-box" style={{ position: "relative", zIndex: broken ? 0 : level }}>
          First card · {broken ? 0 : level}
          <div className="ve-menu-layer" style={{ zIndex: child }}>Menu · {child}</div>
        </div>
        <div className="ve-box" style={{ position: "relative", zIndex: 0, marginTop: 6, minHeight: 110, justifyContent: "end" }}>
          Second card · 0
        </div>
      </div>
      <Row>
        <button disabled={broken} onClick={() => setLevel(1 - level)}>Toggle first card level</button>
        <button onClick={() => setChild(child === 99 ? 999 : 99)}>Toggle menu level</button>
      </Row>
      <Note>{broken ? "The first card stays at 0." : "Set both cards to 0. Try raising the menu, then the first card."}</Note>
    </>
  );
}

function Plans({ broken }: ExampleProps) {
  const [long, setLong] = useState(true);
  const [choice, setChoice] = useState(0);
  return (
    <>
      <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Long plan name</label>
      <div className="ve-plans">
        {["Solo", long ? "Team with a shared editing room and file history" : "Team", "Editor", "Studio"].map((plan, i) =>
          <div className="ve-box" style={{ display: broken ? "flex" : "grid" }} key={i}>
            <strong>{plan}</strong>
            <span>${(i + 1) * 5} per month</span>
            <button aria-label={"Choose " + plan} aria-pressed={choice === i} onClick={() => setChoice(i)}>Choose</button>
          </div>)}
      </div>
      <Note>Fictional plans. Resize the grid to see which prices share a row.</Note>
    </>
  );
}

function Projects({ broken }: ExampleProps) {
  const [size, setSize] = useState(300);
  const [name, setName] = useState("");
  const [long, setLong] = useState(false);
  return (
    <>
      <Range name="Sidebar limit" min={170} max={680} value={size} onChange={setSize} />
      <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Longer action label</label>
      {["Main", "Sidebar"].map((label, i) => (
        <div key={label} className="ve-query" style={{ maxWidth: i === 1 ? size : "100%" }}>
          <div className="ve-box" style={broken ? { display: "flex" } : undefined}>
            <strong>{label} · Project Atlas</strong>
            <button onClick={() => setName(label)}>{long ? "Open project settings" : "Open"}</button>
          </div>
        </div>
      ))}
      <Note>Each card uses its own container. The action moves at 28rem.</Note>
      {name && <output>Opened from {name}</output>}
    </>
  );
}

export function Filename({ broken }: ExampleProps) {
  const [reset, setReset] = useState(!broken);
  const [long, setLong] = useState(true);
  const name = (long ? "a".repeat(96) : "notes") + ".txt";
  return (
    <>
      <div className="ve-box" style={{ overflowX: "auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ minInlineSize: reset ? 0 : "auto", flex: "1 1 auto", overflowWrap: "normal" }}>
            <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
          </div>
          <a style={{ flexShrink: 0 }} href="data:text/plain,Example" download={name}>Download</a>
        </div>
      </div>
      <Row>
        <label><input type="checkbox" checked={reset} onChange={() => setReset(!reset)} /> min-inline-size: 0</label>
        <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Long name</label>
      </Row>
      <details><summary>Full filename</summary>{name}</details>
      <Note>The local scroller keeps the rest of the page in place. Download saves a one-word sample.</Note>
    </>
  );
}

function Address({ broken }: ExampleProps) {
  return (
    <div className="ve-stack" style={{ gap: broken ? 4 : 16 }}>
      {["Street address", "Town"].map((name, i) =>
        <label key={name} className="ve-stack" style={{ gap: broken ? 16 : 4 }}>
          <strong>{name}</strong>
          <input />
          <span className="ve-note">{i ? "Use the postal name." : "Include an apartment number if several homes share the same street address."}</span>
        </label>)}
    </div>
  );
}

function Deployment({ broken }: ExampleProps) {
  const [log, setLog] = useState(false);
  const [n, setN] = useState(42);
  return (
    <>
      <Note>Example build report</Note>
      <div className="ve-stack" style={{ display: "flex", flexDirection: broken ? "column-reverse" : "column" }}>
        <h4 style={{ fontSize: broken ? 13 : 21 }}>Deployment failed · Atlas</h4>
        <Row>Missing title on Help<button aria-expanded={log} onClick={() => setLog(!log)}>View log</button></Row>
        {log && <span>Help · The document title is empty.</span>}
        <Row><span style={{ fontSize: broken ? 21 : 12 }}>Build {n} · 12:04</span><button onClick={() => setN(n + 1)}>Next build</button></Row>
      </div>
    </>
  );
}

const logo = "/product/vapor-app-icon.png";
function Frame({ broken }: ExampleProps) {
  const [fit, setFit] = useState<"contain" | "cover" | "fill">(broken ? "fill" : "contain");
  return (
    <>
      <div className="ve-frame">
        <img width={100} height={100} src={logo} alt="Square Vapor icon" style={{
          width: "100%", height: "100%", objectFit: fit,
        }} />
      </div>
      <Row>
        {(["contain", "cover", "fill"] as const).map((value) =>
          <button key={value} aria-pressed={fit === value} onClick={() => setFit(value)}>{value}</button>)}
      </Row>
      <Note>Watch the four corners of a square icon in a 16:9 frame.</Note>
    </>
  );
}

function Gallery({ broken }: ExampleProps) {
  const list = useRef<HTMLDivElement>(null);
  const move = (n: number) => {
    const el = list.current;
    if (el) el.scrollBy({ left: n * ((el.firstElementChild?.clientWidth ?? 0) + 12) });
  };
  return (
    <>
      <div className="ve-gallery" ref={list} tabIndex={0} aria-label="Sample gallery" role="region"
        style={{ scrollSnapType: broken ? "none" : "x proximity" }}>
        {["Glossary", "Skill", "Music", "Tools"].map((label, i) =>
          <figure key={label}>
            <img loading="lazy" src={"/og/vapor-" + ["vocab", "vocab-skill", "music", "tools"][i] + ".png"} width={1200} height={630} alt="" />
            <figcaption>{i + 1} · {label}</figcaption>
          </figure>)}
      </div>
      <Row><button onClick={() => move(-1)}>Previous</button><button onClick={() => move(1)}>Next</button></Row>
      <Note>Scroll partway to the next picture, then release.</Note>
    </>
  );
}

function Chain({ broken }: ExampleProps) {
  const [short, setShort] = useState(false);
  return (
    <>
      <label><input type="checkbox" checked={short} onChange={() => setShort(!short)} /> One comment</label>
      <div role="region" aria-label="Comments" className="ve-scroll" tabIndex={0}
        style={{ overscrollBehaviorY: broken ? "auto" : "contain" }}>
        {Array.from({ length: short ? 1 : 14 }, (_, i) => (
          <p className="ve-rule" key={i} style={{ padding: 14 }}>Comment {i + 1}</p>
        ))}
      </div>
      <Note>Scroll past the last comment. Try the same gesture with the pointer outside the panel.</Note>
    </>
  );
}

function Levels({ broken }: ExampleProps) {
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <div style={{ display: "grid", isolation: "isolate" }}>
        {["Annotation", "Toolbar", "Panel"].map((name, i) => (
          <button style={{ gridArea: "1/1", zIndex: broken && !i ? 10 : i + 1,
            marginTop: i * 34, marginInlineStart: i * 16, minHeight: 58, alignSelf: "start",
            textAlign: "start", display: "flex", alignItems: "start", background: i === 1 ? "var(--ve-card)" : "var(--ve-paper)",
          }} onClick={() => setMessage(name)} key={name}>{name} · {broken && !i ? 10 : i + 1}</button>
        ))}
      </div>
      <Row><button onClick={() => dialog.current?.showModal()}>Show dialog</button><output>{message}</output></Row>
      <dialog ref={dialog} aria-label="Layer demonstration">
        A modal dialog enters the browser’s top layer.
        <form method="dialog"><button>Close</button></form>
      </dialog>
      <Note>Click the visible strip of each layer and check which button receives it.</Note>
    </>
  );
}

export function Baselines({ broken }: ExampleProps) {
  const [guide, setGuide] = useState(false);
  const [spacing, setSpacing] = useState(24);
  const [font, setFont] = useState(false);
  return (
    <>
      <Row>
        <label><input type="checkbox" checked={guide} onChange={() => setGuide(!guide)} /> 4px guides</label>
        <label><input type="checkbox" checked={font} onChange={() => setFont(!font)} /> Fallback font</label>
      </Row>
      <Range name="Line height" min={20} max={36} step={4} value={spacing} onChange={setSpacing} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", columnGap: 12, alignItems: broken ? "start" : "baseline",
        backgroundImage: guide ? "repeating-linear-gradient(transparent 0 3px, #8883 3px 4px)" : "none",
        lineHeight: spacing + "px", fontFamily: font ? "serif" : "inherit" }}>
        {["Morning train", "Day ticket", "Baggage", "Priority boarding", "Night ferry"].flatMap((value, i) => [
          <span key={value}>{value}</span>,
          <strong key={i} style={{ fontSize: 19, lineHeight: (broken ? 25 : spacing) + "px" }}>${i + 4}.00</strong>,
        ])}
      </div>
    </>
  );
}

function ResponsiveGrid({ broken }: ExampleProps) {
  const [count, setCount] = useState(7);
  const [width, setWidth] = useState(33);
  return (
    <>
      <Range name="Width limit" value={width} min={12} max={54} onChange={setWidth} unit="rem" />
      <Row>{[1, 2, 7].map((n) => <button key={n} aria-pressed={n === count} onClick={() => setCount(n)}>{n}</button>)}</Row>
      <div style={{ display: "grid", maxWidth: width + "rem", gap: "1rem", overflowX: "auto",
        gridTemplateColumns: broken ? "repeat(auto-fit, minmax(16rem, 1fr))" : "repeat(auto-fit, minmax(min(16rem, 100%), 1fr))" }}>
        {Array.from({ length: count }, (_, i) => <Box key={i}>{i ? "Card " + (i + 1) : "LongProjectNameWithoutAnySpaces"}</Box>)}
      </div>
      <Note>Two columns need 33rem. Three need 50rem. The surrounding page can limit the space available.</Note>
    </>
  );
}

function Fluid({ broken }: ExampleProps) {
  const [width, setWidth] = useState(800);
  const value = width * 0.03;
  const gap = broken ? value : Math.min(32, Math.max(12, value));
  return (
    <>
      <Range name="Simulated viewport" min={280} max={1440} step={10} value={width} onChange={setWidth} />
      <Row>{[320, 800, 1200].map((n) => <button key={n} aria-pressed={width === n} onClick={() => setWidth(n)}>{n}px</button>)}</Row>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap }}>
        <Box>A</Box><Box>B</Box>
      </div>
      <output>3vw = {Number(value.toFixed(2))}px · Gap = {Number(gap.toFixed(2))}px</output>
      <Note>The slider supplies the width for this calculation. In CSS, vw uses the browser width even inside a sidebar.</Note>
    </>
  );
}

function Footer({ broken }: ExampleProps) {
  const [long, setLong] = useState(false);
  return (
    <>
      <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Add twenty items</label>
      <div className="ve-scroll" tabIndex={0} aria-label="Cart page" role="region">
        <div style={{ minHeight: "100%", display: "grid", gridTemplateRows: broken ? "auto auto 1fr" : "auto 1fr auto" }}>
          <div className="ve-bar">Cart</div>
          <div style={{ padding: 12 }}>
            {long ? Array.from({ length: 20 }, (_, i) => <p key={i}>Item {i + 1}</p>) : "Empty cart"}
          </div>
          <div className="ve-bar" style={{ alignSelf: "start" }}>Delivery and returns</div>
        </div>
      </div>
    </>
  );
}

function Clip({ broken }: ExampleProps) {
  const [x, setX] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  return (
    <>
      <div className="ve-box" style={{ position: "relative", isolation: "isolate" }}>
        <div ref={ref} style={{ position: "absolute", inset: 0, zIndex: -1, overflow: broken ? "hidden" : "clip" }}>
          <div style={{ width: "150%", height: "100%", background: "linear-gradient(110deg, transparent 50%, var(--ve-fill) 50%)" }} />
        </div>
        <strong>Spring departures</strong>
        <a href="/vocab/scroll-margin">Read about scroll margin</a>
      </div>
      <button onClick={() => {
        if (!ref.current) return;
        ref.current.scrollLeft = x ? 0 : 60;
        setX(ref.current.scrollLeft);
      }}>Request {x ? "0" : "60"}px of scrolling</button>
      <output>overflow: {broken ? "hidden" : "clip"} · scrollLeft = {x}</output>
    </>
  );
}

function ScrollMargin({ broken }: ExampleProps) {
  const id = useId();
  const [head, setHead] = useState(64);
  return (
    <>
      <button onClick={() => setHead(head === 64 ? 86 : 64)}>Change header height</button>
      <div className="ve-scroll" style={{ height: 280 }}>
        <nav className="ve-bar ve-row" aria-label="Sample sections" style={{ position: "sticky", top: 0, height: head }}>
          {["A", "B", "C"].map((key) => <a key={key} href={"#" + id + key} style={{ paddingInline: 10 }}>{key}</a>)}
        </nav>
        {["A", "B", "C"].map((key) => (
          <div key={key} style={{ minHeight: 220, padding: "16px 12px 0" }}>
            <h4 tabIndex={-1} id={id + key} style={{ scrollMarginBlockStart: broken ? 0 : head + 16 }}>Section {key}</h4>
          </div>
        ))}
      </div>
      <Note>Follow B and look for a 16px gap below the header. The outer page can scroll too.</Note>
    </>
  );
}

function Units({ broken }: ExampleProps) {
  const [toolbar, setToolbar] = useState(true);
  const [unit, setUnit] = useState("svh");
  const [long, setLong] = useState(false);
  const height = toolbar ? 180 : 250;
  const size = broken ? 250 : unit === "svh" ? 180 : unit === "lvh" ? 250 : height;
  return (
    <>
      <Row>
        {["svh", "lvh", "dvh"].map((n) => <button key={n} aria-pressed={n === unit} onClick={() => setUnit(n)}>{n}</button>)}
      </Row>
      <Row>
        <label><input type="checkbox" checked={toolbar} onChange={() => setToolbar(!toolbar)} /> Browser controls</label>
        <label><input type="checkbox" checked={long} onChange={() => setLong(!long)} /> Long copy</label>
      </Row>
      <div>
        {toolbar && <div className="ve-bar" style={{ height: 70 }}>Address bar</div>}
        <div style={{ height, overflow: "auto" }} tabIndex={0} role="region" aria-label="Phone viewport">
          <div className="ve-box" style={{ minHeight: size, justifyContent: "space-between" }}>
            <span>Minimum height · {size}px</span>
            {long && <span>{"The train leaves from the main station on Monday morning. ".repeat(5)}</span>}
            <button onClick={() => setLong(true)}>Continue</button>
          </div>
        </div>
      </div>
      <Note>Model of a browser with 180px or 250px of space. Test the browser and keyboard on your device.</Note>
    </>
  );
}

function Intrinsic({ broken }: ExampleProps) {
  const [spaces, setSpaces] = useState(true);
  const [limit, setLimit] = useState(170);
  return (
    <>
      <Range name="Parent width" min={80} max={260} value={limit} onChange={setLimit} />
      <label><input type="checkbox" checked={spaces} onChange={() => setSpaces(!spaces)} /> Ordinary spaces</label>
      {["min-content", "max-content", "fit-content"].map((size) => (
        <div key={size}>
          <strong>{size}</strong>
          <div style={{ width: limit, maxWidth: "100%", background: "var(--ve-card)", overflow: "auto" }}>
            <div style={{ width: size, border: "1px solid currentColor", padding: 6, overflowWrap: broken ? "anywhere" : "normal" }}>
              {spaces ? "New York City" : "New\u00a0York\u00a0City"}
            </div>
          </div>
        </div>
      ))}
      <Note>Compare the outlined label with the shaded parent. Breaking anywhere can shrink the intrinsic minimum.</Note>
    </>
  );
}

export const layoutExamples: Examples = {
  "bento-grid": Sales, "holy-grail-layout": Article, "masonry-layout": Masonry,
  "sticky-positioning": Months, "fixed-positioning": SaveBar, "stacking-context": Layers,
  "css-subgrid": Plans, "container-queries": Projects, "flex-truncation": Filename,
  "safe-area-inset": (props) => <SaveBar {...props} safe />, "negative-space": Address,
  "visual-hierarchy": Deployment, "aspect-ratio": Frame, "scroll-snap": Gallery,
  "scroll-chaining": Chain, "z-index-scale": Levels, "baseline-grid": Baselines,
  "responsive-grid": ResponsiveGrid, "fluid-spacing": Fluid, "sticky-footer": Footer,
  "overflow-clipping": Clip, "scroll-margin": ScrollMargin, "viewport-units": Units,
  "intrinsic-sizing": Intrinsic,
};
