// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, useState } from "react";
import { COLOR_PAIR_PRESETS, parseSwatch, wcagContrastRatio } from "../../lib/theme-contrast";
import { ABOVE_ARTICLE } from "../../data/blog/manifest";
import { Box, Note, Range, Row, useBoxWidth, type ExampleProps, type Examples } from "./Example";

function Tokens({ broken }: ExampleProps) {
  const [mark, setMark] = useState(false);
  const secondary = mark ? "var(--ve-accent)" : "var(--ve-muted)";
  return (
    <>
      <label><input type="checkbox" checked={mark} onChange={() => setMark(!mark)} /> Trace the secondary text token</label>
      <div className="ve-box" style={{ borderColor: broken ? secondary : "var(--ve-rule)" }}>
        <strong>Invoice 38</strong>
        <span style={{ color: secondary }}>May 2</span>
        <strong>Ticket · $16</strong>
        <span style={{ color: secondary }}>Off-peak fare</span>
      </div>
      <Note>The date and caption use the same text role. Watch the border when you trace it.</Note>
    </>
  );
}

function Optical({ broken }: ExampleProps) {
  const [size, setSize] = useState(32);
  const [guide, setGuide] = useState(true);
  const [playing, setPlaying] = useState(false);
  return (
    <>
      <Row>
        {[16, 32].map((n) => <button key={n} aria-pressed={size === n} onClick={() => setSize(n)}>{n}px</button>)}
        <label><input type="checkbox" checked={guide} onChange={() => setGuide(!guide)} /> Show centers</label>
      </Row>
      <Row>
        {["Centered", "Offset", "Pause"].map((label, i) => (
          <button key={label} className="ve-icon-button" style={{ transform: broken && i === 1 ? "translateX(1px)" : undefined }}
            onClick={() => setPlaying(i !== 2)}>
            <span style={{ width: 52, height: 52 }} className={guide ? "ve-crosshair" : ""}>
              <svg aria-hidden="true" viewBox="0 0 32 32" width={size} height={size} fill="currentColor"
                style={{ transform: !broken && i === 1 ? "translateX(1px)" : undefined }}>
                {i === 2 ? <path d="M6 3h7v26H6zm13 0h7v26h-7z" /> : <path d="M5 2L27 16L5 30Z" />}
              </svg>
            </span>
            {label}
          </button>
        ))}
      </Row>
      <output>{playing ? "Playing" : "Paused"} · icon comparison only</output>
      <Note>One pixel toward the tip changes the visual balance. Compare the guide and the button edge too.</Note>
    </>
  );
}

function Timer({ broken }: ExampleProps) {
  const [digits, setDigits] = useState("11:11");
  const [fixed, setFixed] = useState(!broken);
  const [paused, setPaused] = useState(false);
  const [measure, width] = useBoxWidth<HTMLSpanElement>();
  return (
    <>
      <Row>
        <span style={{ minWidth: fixed ? "7ch" : 0, fontFamily: "system-ui, sans-serif", fontSize: 22,
          fontVariantNumeric: fixed ? "tabular-nums" : "proportional-nums" }}>
          <span style={{ display: "inline-block" }} ref={measure}>{digits}</span>
        </span>
        <button onClick={() => setPaused(!paused)}>{paused ? "Resume" : "Pause"}</button>
      </Row>
      <Row>{["11:11", "88:88", "99:59", "100:00"].map((n) =>
        <button disabled={paused} key={n} onClick={() => setDigits(n)}>{n}</button>)}</Row>
      <label><input type="checkbox" checked={fixed} onChange={() => setFixed(!fixed)} /> Tabular figures and a reserved column</label>
      <output>Text width · {width}px</output>
      <Note>The first two strings test digit width. A font can ignore the requested feature.</Note>
    </>
  );
}

function Heading({ broken }: ExampleProps) {
  const [width, setWidth] = useState(360);
  const [wider, setWider] = useState(false);
  return (
    <>
      <Range name="Column limit" min={180} max={620} value={width} onChange={setWidth} />
      <label><input type="checkbox" checked={wider} onChange={() => setWider(!wider)} /> Increase letter spacing</label>
      {["wrap", "balance"].map((value) => (
        <div key={value} style={{ width: "100%", maxWidth: width }}>
          <Note>{value}</Note>
          <strong style={{ fontSize: 22, display: "block", letterSpacing: wider ? ".1em" : "normal", lineHeight: 1.25,
            textWrap: value, width: broken && value === "balance" ? "70%" : "100%" }}>
            How to read a timetable at a busy station
          </strong>
        </div>
      ))}
    </>
  );
}

function Hairline({ broken }: ExampleProps) {
  const [rules, setRules] = useState(true);
  return (
    <>
      <label><input type="checkbox" checked={rules} onChange={() => setRules(!rules)} /> Show dividers</label>
      <div>
        {["Ticket", "Guide", "Map"].map((name, i) =>
          <label key={name} className="ve-row" style={{ justifyContent: "space-between", paddingBlock: 10,
            borderBottom: rules && i !== 2 ? "1px solid var(--ve-rule)" : "none" }}>
            {name}
            <input type="number" min="0" max="99" defaultValue={i + 1} style={{ width: 90, borderColor: broken ? "transparent" : "currentColor" }} />
          </label>)}
      </div>
    </>
  );
}

function Shadow({ broken, editor = false }: ExampleProps & { readonly editor?: boolean }) {
  const [shadow, setShadow] = useState(true);
  const [side, setSide] = useState(false);
  const [selected, setSelected] = useState("");
  return (
    <>
      <Row>
        <button onClick={() => setSide(!side)}>Move panel</button>
        <label><input type="checkbox" checked={shadow} onChange={() => setShadow(!shadow)} /> Shadow</label>
      </Row>
      <div style={{ position: "relative", minHeight: 204 }}>
        <div className="ve-bar">{editor ? "Format" : "Fare table"}</div>
        {["Morning", "Day", "Evening"].map((n) => <p key={n} className="ve-rule" style={{ padding: 10 }}>{n}</p>)}
        <div className="ve-box" style={{ position: "absolute", insetInlineStart: side ? 6 : "auto", insetInlineEnd: side ? "auto" : 6,
          top: 18, background: "var(--ve-paper)", borderColor: broken ? "transparent" : "var(--ve-rule)",
          boxShadow: shadow ? "0 10px 24px #0003" : "none" }}>
          {(editor ? ["Heading", "Paragraph"] : ["Sort by price", "Sort by date"]).map((value) =>
            <button key={value} aria-pressed={selected === value} onClick={() => setSelected(value)}>{value}</button>)}
        </div>
      </div>
      <Note>Move the panel and remove the shadow. Follow the edge where it crosses the bar.</Note>
    </>
  );
}

function Oklch({ broken }: ExampleProps) {
  const [hue, setHue] = useState(250);
  return (
    <>
      <Range name="Hue" min={0} max={360} value={hue} onChange={setHue} unit="°" />
      {["0.15", "0.08"].map((c, i) => {
        const color = `oklch(${broken && i ? 75 : 62}% ${c} ${hue})`;
        return (
          <div className="ve-stack" key={c}>
            <div style={{ backgroundColor: color, height: 78, borderRadius: 6 }} />
            <span>{color}</span>
          </div>
        );
      })}
      <Note>Compare the chroma values. Check the swatches in a browser color picker before using them as text colors.</Note>
    </>
  );
}

function Contrast({ broken }: ExampleProps) {
  const [swap, setSwap] = useState(false);
  return (
    <>
      <Row><button onClick={() => setSwap(!swap)}>Swap foreground and background</button></Row>
      {COLOR_PAIR_PRESETS.slice(0, 2).map(({ text, background }) => {
        const [fg, bg] = swap ? [background, text] : [text, background];
        const ratio = wcagContrastRatio(parseSwatch(fg)!, parseSwatch(bg)!);
        const accepted = (broken ? Number(ratio.toFixed(2)) : ratio) >= 4.5;
        return (
          <div key={text} className="ve-stack">
            <div aria-label={fg + " on " + bg} style={{ background: bg, height: 58, display: "flex", alignItems: "center", paddingInline: 12 }}>
              <span style={{ background: fg, height: 24, width: "50%", borderRadius: 4 }} />
            </div>
            <span>{fg} on {bg}</span>
            <strong>{ratio.toFixed(4)}:1 · {accepted ? "Meets" : "Below"} AA for normal text</strong>
          </div>
        );
      })}
      <Note>{broken ? "Rounding before the comparison misclassifies the second pair." :
        "Four decimals are shown. The result uses the full precision."}</Note>
      <a href="/tools/theme-contrast-checker">Test your colors</a>
    </>
  );
}

function Ids({ broken }: ExampleProps) {
  const [fallback, setFallback] = useState(false);
  const [id, setId] = useState("");
  const rows = ["III", "WWW", "000", "été", "北"];
  return (
    <>
      <label><input type="checkbox" checked={fallback} onChange={() => setFallback(!fallback)} /> Fallback font</label>
      {rows.map((text, i) => {
        const hash = ["720cc29e2bf9050caf75", "518f780b1403704a0cdf", "a110eb22fccc217db9ec"][i % 3]! + i;
        return (
          <Row key={text}>
            <span style={{ fontFamily: broken ? "Arial, sans-serif" : fallback ? "monospace" : "var(--font-mono)" }}>{text}</span>
            <button onClick={() => setId(hash)}>{hash.slice(0, 7)}</button>
            <span style={{ fontFamily: "system-ui" }}>Update fare {i + 1}</span>
          </Row>
        );
      })}
      <label>Full sample identifier<input value={id} readOnly onFocus={(e) => e.target.select()} /></label>
      <Note>Choose an abbreviated identifier. Compare the width of the first column when the font changes.</Note>
    </>
  );
}

function Excerpt({ broken }: ExampleProps) {
  const [more, setMore] = useState(false);
  const [short, setShort] = useState(false);
  const id = useId();
  return (
    <>
      <label><input type="checkbox" checked={short} onChange={() => setShort(!short)} /> Short excerpt</label>
      <Box>
        <a href={"/blog/" + ABOVE_ARTICLE.slug}>{ABOVE_ARTICLE.title}</a>
        <time dateTime={ABOVE_ARTICLE.publishedAt}>{ABOVE_ARTICLE.publishedAt}</time>
        <p id={id} style={{ display: "-webkit-box", WebkitBoxOrient: "vertical",
          WebkitLineClamp: more && !broken ? "unset" : 3, overflow: "hidden", maxWidth: "28ch" }}>
          {short ? "Who ran the test?" :
            ABOVE_ARTICLE.dek}
        </p>
        {!short && <button aria-expanded={more} aria-controls={id} onClick={() => setMore(!more)}>{more ? "Show less" : "Show more"}</button>}
      </Box>
    </>
  );
}

function Spacing({ broken }: ExampleProps) {
  const [line, setLine] = useState(1.4);
  const [tracking, setTracking] = useState(0);
  const [test, setTest] = useState(false);
  return (
    <>
      <Range name="Line height" min={1.2} max={2} value={line} step={0.1} onChange={setLine} unit="" />
      <Range name="Heading spacing" min={0} max={0.15} value={tracking} step={0.01} onChange={setTracking} unit="em" />
      <label><input type="checkbox" checked={test} onChange={() => setTest(!test)} /> Apply WCAG text spacing values</label>
      <div className="ve-box" style={{ maxWidth: "42ch", height: broken ? 124 : "auto", overflow: "hidden",
        lineHeight: test ? Math.max(1.5, line) : line, wordSpacing: test ? "0.16em" : "normal",
        letterSpacing: test ? "0.12em" : "normal", gap: test ? "2em" : 12 }}>
        <strong style={{ letterSpacing: (test ? Math.max(tracking, .12) : tracking) + "em" }}>Change your ticket</strong>
        <p>Choose a new date before your original train departs.</p>
        <p>Keep the confirmation number. You will need it at the station.</p>
      </div>
      <a href="https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html">WCAG text spacing test</a>
    </>
  );
}

function Glass({ broken }: ExampleProps) {
  const [opaque, setOpaque] = useState(false);
  const [blur, setBlur] = useState(true);
  const [x, setX] = useState(30);
  return (
    <>
      <div className="ve-glass-map" style={{ backgroundPositionX: x + "%" }}>
        <div className="ve-glass" data-opaque={opaque} data-blur={blur} data-faint={broken}>
          <strong>Waterfront stop</strong>
          <span>Bus 9 · 08:10</span>
        </div>
      </div>
      <Range name="Map position" min={0} max={100} unit="%" value={x} onChange={setX} />
      <Row>
        <label><input type="checkbox" checked={blur} disabled={opaque} onChange={() => setBlur(!blur)} /> Blur</label>
        <label><input type="checkbox" checked={opaque} onChange={() => setOpaque(!opaque)} /> Solid fill</label>
      </Row>
      <Note>Move the map between water and streets. Turn off blur and read the stop name again.</Note>
    </>
  );
}

export function Focus({ broken, keyboard = false }: ExampleProps & { readonly keyboard?: boolean }) {
  const [file, setFile] = useState("");
  const [event, setEvent] = useState("");
  return (
    <>
      <div className="ve-focus-row" data-keyboard={keyboard} data-faint={broken}>
        {["map.pdf", "timetable.pdf", "fares.pdf"].map((name) =>
          <button key={name} onClick={() => setFile(name)}
            onFocus={(e) => setEvent(e.currentTarget.matches(":focus-visible") ? "Matches :focus-visible" : "Matches :focus")}>
            Open {name}
          </button>)}
      </div>
      <output>{event}{file && " · Selected " + file}</output>
      <Note>Click one file, then Tab to the next. The buttons select sample files here.</Note>
    </>
  );
}

function Warnings({ broken }: ExampleProps) {
  const [gray, setGray] = useState(false);
  return (
    <>
      <label><input type="checkbox" checked={gray} onChange={() => setGray(!gray)} /> Grayscale</label>
      <div className="ve-stack" style={{ filter: gray ? "grayscale(1)" : undefined }}>
        <span className="ve-warning">◆ {broken ? "Payment" : "Renews tomorrow"}</span>
        <span className="ve-error">◆ {broken ? "Payment" : "Payment failed"}</span>
      </div>
      <Note>Remove the color and compare the meaning of the two labels.</Note>
    </>
  );
}

function Chart({ broken }: ExampleProps) {
  return (
    <>
      <Row>
        <div className="ve-chart" data-invert={broken}>
          <img src="/brand/vapor-mark-tile.svg" width={44} height={44} alt="Vapor" />
          <svg viewBox="0 0 160 100" width={160} role="img" aria-label="Sample tickets. Monday 10 and Tuesday 20.">
            <rect x="4" y="2" width="70" height="16" fill="#d36f34" />
            <text x="4" y="39" fontSize="15" fill="currentColor">Monday · 10</text>
            <rect x="4" y="52" width="140" height="16" fill="#d36f34" />
            <text x="4" y="90" fontSize="15" fill="currentColor">Tuesday · 20</text>
          </svg>
        </div>
      </Row>
      <Note>Sample tickets. Both bars start at zero. Switch between Paper and Dark and watch the icon, labels, and bars.</Note>
    </>
  );
}

function Radius({ broken }: ExampleProps) {
  const [radius, setRadius] = useState(20);
  const [gap, setGap] = useState(4);
  const inner = broken ? radius : Math.max(0, radius - 2 - gap);
  return (
    <>
      <div style={{ width: "min(220px, 100%)", border: "2px solid currentColor", borderRadius: radius, padding: gap }}>
        <div style={{ borderRadius: inner, background: "var(--ve-accent)", height: 108 }} />
      </div>
      <Range name="Outer radius" min={12} max={56} value={radius} onChange={setRadius} />
      <Range name="Padding" min={0} max={12} value={gap} onChange={setGap} />
      <output>Outer {radius}px · Border 2px · Padding {gap}px · Inner {inner}px</output>
    </>
  );
}

function Density({ broken }: ExampleProps) {
  const [tight, setTight] = useState(false);
  const [selection, setSelection] = useState("");
  return (
    <>
      <Row>
        {[8, 4].map((n) =>
          <button key={n} aria-pressed={tight === (n === 4)} onClick={() => setTight(n === 4)}>{n}px padding</button>)}
      </Row>
      <div className="ve-scroll" tabIndex={0} role="region" aria-label="Sample projects">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="ve-rule" style={{ padding: tight ? 4 : 8 }}>
            <button style={{ fontSize: broken && tight ? 11 : 14, width: "100%" }} onClick={() => setSelection("Project " + (i + 1))}>
              Project {i + 1}
            </button>
          </div>
        ))}
      </div>
      <output data-type={selection ? "ui" : "reading"}>{selection || "Select project 5 in both views."}</output>
    </>
  );
}

export const surfaceExamples: Examples = {
  "design-tokens": Tokens, "optical-alignment": Optical, "tabular-numerals": Timer,
  "text-wrap-balance": Heading, "hairline-border": Hairline, "elevation-and-shadow": Shadow,
  "oklch-color": Oklch, "wcag-contrast-ratio": Contrast,
  "surface-hierarchy": (props) => <Shadow {...props} editor />,
  "monospace-rhythm": Ids, "line-clamp": Excerpt, "tracking-and-leading": Spacing,
  glassmorphism: Glass, "focus-ring": Focus, "color-semantic-roles": Warnings,
  "dark-mode-inversion": Chart, "border-radius-nesting": Radius, "visual-density": Density,
};
