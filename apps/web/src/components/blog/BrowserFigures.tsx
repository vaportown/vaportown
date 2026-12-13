// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { ShortcutText } from "@vaportown/ui";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

type ArchitectureId =
  | "mcp-protocol"
  | "cli-cdp"
  | "vapor-browser"
  | "cloud-fleet"
  | "light-engine"
  | "nested-llm"
  | "pixel-cua";

interface ArchitectureNode {
  readonly actionLatency: string;
  readonly y: number;
  readonly x: number;
  readonly schemaTax: string;
  readonly h: number;
  readonly w: number;
  readonly stroke: string;
  readonly toolsLabel: string;
  readonly setup: string;
  readonly fill: string;
  readonly shortTitle: string;
  readonly strengths: string;
  readonly id: ArchitectureId;
  readonly stepTokens: string;
  readonly footprint: string;
  readonly chipLabel: string;
  readonly categoryNumber: string;
  readonly ink: string;
}

const ARCHITECTURES: readonly ArchitectureNode[] = [
  {
    id: "vapor-browser",
    chipLabel: "Vapor Browser (v0.6.0)",
    shortTitle: "vapor-browser v0.6.0",
    toolsLabel: "WebKit · named profiles",
    categoryNumber: "Target architecture",
    x: 662,
    y: 56,
    w: 210,
    h: 54,
    stroke: "var(--vb-teal-ink)",
    fill: "var(--vb-tint-teal)",
    ink: "var(--vb-teal-ink)",
    strengths:
      "Share a staging sign-in across tabs in one named WebKit profile. Ask a person to finish signing in, then return the tab to the agent.",
    setup:
      "Use an Apple silicon Mac with macOS 14 or later. Check a Chrome-specific issue in Chrome.",
    schemaTax: "0 tok (CLI) / ~1.4K (MCP)",
    stepTokens: "200 to 800 tok",
    actionLatency: "35 to 110 ms",
    footprint: "7.3 MB .app (2.7 MB .zip)",
  },
  {
    id: "cli-cdp",
    chipLabel: "1. Browser CLI",
    shortTitle: "1. Browser CLI",
    toolsLabel: "vercel-labs/agent-browser",
    categoryNumber: "Category 1",
    x: 552,
    y: 174,
    w: 196,
    h: 50,
    stroke: "var(--vb-slate-ink)",
    fill: "var(--vb-tint-slate)",
    ink: "var(--vb-slate-ink)",
    strengths:
      "Run a browser from a shell on Linux. A snapshot gives the agent short references for controls on the page.",
    setup:
      "Give each parallel check its own --session. Take a new snapshot after a navigation or page change before using references again.",
    schemaTax: "0 tok (CLI)",
    stepTokens: "300 to 950 tok",
    actionLatency: "120 to 320 ms",
    footprint: "~450 to 730 MB Chromium",
  },
  {
    id: "nested-llm",
    chipLabel: "2. Browser agents",
    shortTitle: "2. Browser agents",
    toolsLabel: "browser-use · Stagehand",
    categoryNumber: "Category 2",
    x: 432,
    y: 304,
    w: 206,
    h: 50,
    stroke: "var(--vb-muted)",
    fill: "var(--vb-tint-neutral)",
    ink: "var(--vb-ink)",
    strengths:
      "Give a browser agent a goal, such as finding the deployed version, and let it choose the next step.",
    setup:
      "If another coding agent directs the work, include both models when you measure cost. Decide which agent can approve a change.",
    schemaTax: "0 to 1.2K tok",
    stepTokens: "5,000 to 25,000+ tok",
    actionLatency: "1,500 to 5,000 ms",
    footprint: "500+ MB Python + Chromium",
  },
  {
    id: "cloud-fleet",
    chipLabel: "3. Remote browsers",
    shortTitle: "3. Remote browsers",
    toolsLabel: "Browserbase · Steel · Anchor",
    categoryNumber: "Category 3",
    x: 194,
    y: 206,
    w: 210,
    h: 50,
    stroke: "var(--vb-slate-ink)",
    fill: "var(--vb-tint-slate)",
    ink: "var(--vb-slate-ink)",
    strengths:
      "Run browsers on remote machines when the development host has too little capacity for the test suite.",
    setup:
      "Check that the remote browser can reach staging. Decide where to keep sign-in data and when the session should end.",
    schemaTax: "0 to 3.5K tok",
    stepTokens: "1,200 to 25,000 tok",
    actionLatency: "1,800 to 5,200 ms",
    footprint: "~65 MB SDK + cloud VM",
  },
  {
    id: "mcp-protocol",
    chipLabel: "4. MCP servers",
    shortTitle: "4. MCP servers",
    toolsLabel: "Playwright · DevTools MCP",
    categoryNumber: "Category 4",
    x: 426,
    y: 232,
    w: 210,
    h: 50,
    stroke: "var(--vb-rust-ink)",
    fill: "var(--vb-tint-rust)",
    ink: "var(--vb-rust-ink)",
    strengths:
      "Use Playwright MCP to drive a browser from a coding agent or Chrome DevTools MCP to collect a performance trace.",
    setup:
      "Decide whether each Playwright client needs its own profile. For the signed-out check, start an isolated browser without saved state.",
    schemaTax: "3,000 to 8,000+ tok",
    stepTokens: "3,800 to 100,000+ tok",
    actionLatency: "180 to 450 ms",
    footprint: "~450 to 730 MB Chromium",
  },
  {
    id: "pixel-cua",
    chipLabel: "5. Screen controls",
    shortTitle: "5. Screen controls",
    toolsLabel: "Operator · Claude ext · Skyvern",
    categoryNumber: "Category 5",
    x: 204,
    y: 342,
    w: 214,
    h: 50,
    stroke: "var(--vb-muted)",
    fill: "var(--vb-tint-neutral)",
    ink: "var(--vb-ink)",
    strengths:
      "Drive an interface by what appears on the screen. This can reach controls painted on a canvas.",
    setup:
      "Check that the target is visible and has stayed in place before acting. A scroll can put a different control at the same coordinates.",
    schemaTax: "1,500 to 4,000 tok",
    stepTokens: "3,000 to 12,000 tok",
    actionLatency: "3,000 to 15,000 ms",
    footprint: "~450 MB host Chrome / VM",
  },
  {
    id: "light-engine",
    chipLabel: "6. Stateless light",
    shortTitle: "6. Headless engines",
    toolsLabel: "Lightpanda (Zig + V8)",
    categoryNumber: "Category 6",
    x: 662,
    y: 232,
    w: 210,
    h: 50,
    stroke: "var(--vb-slate-ink)",
    fill: "var(--vb-tint-slate)",
    ink: "var(--vb-slate-ink)",
    strengths:
      "Use a headless engine to extract page text from a script. Test it on a sample of the pages you need to read.",
    setup:
      "For layout checks, use the browser your visitors use. Finding the version string in the document does not tell you whether a banner hides it.",
    schemaTax: "Depends on client",
    stepTokens: "400 to 4,000 tok",
    actionLatency: "40 to 160 ms",
    footprint: "30 to 50 MB binary",
  },
];

const DETAIL_CARD_STYLE: CSSProperties = {
  marginTop: "14px",
  padding: "14px 16px",
  border: "1px solid var(--vb-border-strong)",
  borderRadius: "6px",
  background: "var(--vb-surface-elevated)",
  color: "var(--vb-ink)",
};

const METRIC_STRIP_STYLE: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 165px), 1fr))",
  gap: "10px",
  marginTop: "12px",
  paddingTop: "10px",
  borderTop: "1px solid var(--vb-hairline)",
};

export function AgentBrowserMarketMapFigure() {
  const [selected, setSelected] = useState<ArchitectureId | "all">("all");

  const inspected: ArchitectureNode =
    ARCHITECTURES.find((item) => item.id === selected) ?? ARCHITECTURES[0]!;

  function handleNodeKey(event: KeyboardEvent<SVGGElement>, id: ArchitectureId) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelected((prev) => (prev === id ? "all" : id));
    }
  }

  return (
    <figure className="vb-figure" id="fig-agent-browser-market-map">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <div className="vb-fig-kicker">Figure 1 · 2026 architecture map</div>
          <h3 className="vb-fig-title">
            Where does the browser run and how does the agent find a button?
          </h3>
          <p className="vb-fig-sub">
            Select a tool to inspect its approach. The token counts and timing ranges are assumptions for the staging example.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>200 to 800</strong>
          <span>assumed tokens per snapshot</span>
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Filter agent browser architecture categories"
      >
        <button
          type="button"
          className="vb-chip"
          aria-pressed={selected === "all"}
          onClick={() => setSelected("all")}
        >
          All 6 categories + Vapor Browser
        </button>
        {ARCHITECTURES.map((arch) => (
          <button
            key={arch.id}
            type="button"
            className="vb-chip"
            aria-pressed={selected === arch.id}
            onClick={() => setSelected(arch.id)}
          >
            {arch.chipLabel}
          </button>
        ))}
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 900 472"
            role="img"
            aria-label="Two-dimensional architecture map plotting session and network residency on the horizontal axis against control plane and state safety on the vertical axis"
            style={{
              width: "100%",
              minWidth: "740px",
              height: "auto",
              display: "block",
            }}
          >
            {/* Plot background: x=182..884 (3 columns of 234px), y=40..412 (3 rows of 124px) */}
            <rect
              x={182}
              y={40}
              width={702}
              height={372}
              fill="var(--vb-surface-elevated)"
              stroke="var(--vb-ink)"
              strokeOpacity={0.22}
              strokeWidth={1}
            />

            {/* Target top-right zone tint */}
            <rect
              x={650}
              y={40}
              width={234}
              height={124}
              fill="var(--vb-tint-teal)"
              fillOpacity={0.55}
            />

            {/* 3x3 Grid dividers */}
            <line
              x1={416}
              y1={40}
              x2={416}
              y2={412}
              stroke="var(--vb-ink)"
              strokeOpacity={0.16}
              strokeDasharray="4 4"
            />
            <line
              x1={650}
              y1={40}
              x2={650}
              y2={412}
              stroke="var(--vb-ink)"
              strokeOpacity={0.16}
              strokeDasharray="4 4"
            />
            <line
              x1={182}
              y1={164}
              x2={884}
              y2={164}
              stroke="var(--vb-ink)"
              strokeOpacity={0.16}
              strokeDasharray="4 4"
            />
            <line
              x1={182}
              y1={288}
              x2={884}
              y2={288}
              stroke="var(--vb-ink)"
              strokeOpacity={0.16}
              strokeDasharray="4 4"
            />

            {/* Column headers (sentence case) */}
            <text
              x={299}
              y={25}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-muted)"
            >
              Remote cloud datacenter
            </text>
            <text
              x={533}
              y={25}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-muted)"
            >
              Local browser profile
            </text>
            <text
              x={767}
              y={25}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-teal-ink)"
            >
              Local browser service
            </text>

            {/* Row labels (Y axis zones) */}
            <text
              x={170}
              y={90}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-teal-ink)"
            >
              Snapshot version
            </text>
            <text
              x={170}
              y={106}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="var(--vb-muted)"
            >
              + native handoff
            </text>
            <text
              x={170}
              y={121}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="var(--vb-muted)"
            >
              (200 to 800 tok/step)
            </text>

            <text
              x={170}
              y={216}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-ink)"
            >
              Page snapshot
            </text>
            <text
              x={170}
              y={232}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="var(--vb-muted)"
            >
              and references
            </text>
            <text
              x={170}
              y={247}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="var(--vb-muted)"
            >
              (read after changes)
            </text>

            <text
              x={170}
              y={340}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-ink)"
            >
              Screen or agent
            </text>
            <text
              x={170}
              y={356}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="var(--vb-muted)"
            >
              chooses the action
            </text>
            <text
              x={170}
              y={371}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="var(--vb-muted)"
            >
              (1.5 to 15 s / action)
            </text>

            {/* Non-overlapping column zone annotations */}
            <text
              x={192}
              y={56}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="var(--vb-muted)"
            >
              Check access to the staging site
            </text>
            <text
              x={426}
              y={56}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="var(--vb-muted)"
            >
              Choose which tabs share cookies
            </text>
            <text
              x={660}
              y={402}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="var(--vb-muted)"
            >
              Can open a local test server
            </text>

            {/* Plotted architecture boxes (WCAG >= 4.5:1 even when unselected) */}
            {ARCHITECTURES.map((node) => {
              const isSelected = selected === node.id;
              const isDimmed = selected !== "all" && !isSelected;
              const isVapor = node.id === "vapor-browser";
              const rectFill = isDimmed ? "var(--vb-tint-neutral)" : node.fill;
              const rectStroke = isDimmed ? "var(--vb-muted)" : node.stroke;
              const titleInk = isDimmed ? "var(--vb-muted)" : node.ink;
              const subInk = isDimmed ? "var(--vb-muted)" : "var(--vb-muted)";

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.shortTitle}: ${node.toolsLabel}`}
                  onClick={() =>
                    setSelected((prev) => (prev === node.id ? "all" : node.id))
                  }
                  onKeyDown={(event) => handleNodeKey(event, node.id)}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    fill={rectFill}
                    stroke={rectStroke}
                    strokeWidth={isSelected || (selected === "all" && isVapor) ? 2.2 : 1.25}
                  />
                  <circle
                    cx={node.x + 13}
                    cy={node.y + 18}
                    r={3.8}
                    fill={rectStroke}
                  />
                  <text
                    x={node.x + 23}
                    y={node.y + 22}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={11}
                    fontWeight={700}
                    fill={titleInk}
                  >
                    {node.shortTitle}
                  </text>
                  <text
                    x={node.x + 13}
                    y={node.y + 39}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={9.5}
                    fill={subInk}
                  >
                    {node.toolsLabel}
                  </text>
                </g>
              );
            })}

            {/* Axis titles centered inside plot width */}
            <text
              x={533}
              y={438}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-ink)"
            >
              X-axis: Session residency (cloud VM -&gt; personal or locked Chrome -&gt; local multi-agent daemon)
            </text>
            <text
              x={533}
              y={456}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.8}
              fill="var(--vb-muted)"
            >
              Y-axis: State safety (VLM / inner-LLM loop -&gt; unguarded ARIA or refs -&gt; DOM ref + epoch CAS)
            </text>
          </svg>
        </div>

        <div style={DETAIL_CARD_STYLE} aria-live="polite">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: "6px 12px",
              marginBottom: "8px",
            }}
          >
            <strong style={{ fontSize: "13px", color: "var(--vb-ink)" }}>
              {inspected.categoryNumber} · {inspected.shortTitle} ({inspected.toolsLabel})
            </strong>
            <span style={{ fontSize: "11.5px", color: "var(--vb-muted)" }}>
              {selected === "all"
                ? "Default reference card (click any node to inspect)"
                : "Filtered selection active"}
            </span>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))",
              gap: "10px 18px",
              fontSize: "12.5px",
              lineHeight: 1.55,
            }}
          >
            <div>
              <div style={{ fontWeight: 700, color: "var(--vb-teal-ink)", marginBottom: "2px" }}>
                When to use it
              </div>
              <div style={{ color: "var(--vb-ink)" }}>{inspected.strengths}</div>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: "var(--vb-rust-ink)", marginBottom: "2px" }}>
                What to check
              </div>
              <div style={{ color: "var(--vb-ink)" }}>{inspected.setup}</div>
            </div>
          </div>
          <div style={METRIC_STRIP_STYLE}>
            <div>
              <div style={{ fontSize: "10.5px", color: "var(--vb-muted)" }}>Turn-1 schema tax</div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--vb-ink)" }}>
                {inspected.schemaTax}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10.5px", color: "var(--vb-muted)" }}>Tokens per observation</div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--vb-ink)" }}>
                {inspected.stepTokens}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10.5px", color: "var(--vb-muted)" }}>Tool-call wall time</div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--vb-ink)" }}>
                {inspected.actionLatency}
              </div>
            </div>
            <div>
              <div style={{ fontWeight: 400, fontSize: "10.5px", color: "var(--vb-muted)" }}>
                Local disk footprint
              </div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--vb-ink)" }}>
                {inspected.footprint}
              </div>
            </div>
          </div>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        Read left to right for the location of the browser session. Read bottom to top for the checks an action can make against a page. Positions are qualitative.
      </figcaption>
    </figure>
  );
}

type BenchmarkFocus = "all" | "latency" | "footprint" | "tokens" | "safety";

const TOKENS_AXIS_MAX_K = 180;
const LATENCY_AXIS_MAX_MS = 15000;
const FOOTPRINT_AXIS_MAX_MB = 730;

interface BenchmarkRow {
  readonly isVapor?: boolean;
  readonly footprintLabel: string;
  readonly tokensLabel: string;
  readonly footprintRangeMb: readonly [number, number];
  readonly name: string;
  readonly sublabel: string;
  readonly tokensRangeK: readonly [number, number];
  readonly staleGuard: string;
  readonly latencyLabel: string;
  readonly id: string;
  readonly swapSurvival: string;
  readonly latencyRangeMs: readonly [number, number];
}

const BENCHMARK_ROWS: readonly BenchmarkRow[] = [
  {
    id: "playwright-mcp",
    name: "Playwright MCP",
    sublabel: "MCP + ARIA snapshots",
    tokensRangeK: [48, 120],
    tokensLabel: "48K to 120K+ tok",
    latencyRangeMs: [180, 450],
    latencyLabel: "180 to 450 ms",
    footprintRangeMb: [450, 730],
    footprintLabel: "~450 to 730 MB",
    staleGuard: "Read snapshot",
    swapSurvival: "Check profile",
  },
  {
    id: "agent-browser",
    name: "agent-browser",
    sublabel: "CLI + CDP @eN wrapper",
    tokensRangeK: [4.5, 8.5],
    tokensLabel: "4.5K to 8.5K tok",
    latencyRangeMs: [120, 320],
    latencyLabel: "120 to 320 ms",
    footprintRangeMb: [450, 730],
    footprintLabel: "~450 to 730 MB",
    staleGuard: "Refresh refs",
    swapSurvival: "Pick session",
  },
  {
    id: "browserbase-stagehand",
    name: "Browserbase + Stagehand",
    sublabel: "Cloud VM + inner LLM",
    tokensRangeK: [65, 180],
    tokensLabel: "65K to 180K tok",
    latencyRangeMs: [1800, 5200],
    latencyLabel: "1,800 to 5,200 ms",
    footprintRangeMb: [65, 65],
    footprintLabel: "~65 MB + cloud VM",
    staleGuard: "Read page",
    swapSurvival: "Check access",
  },
  {
    id: "claude-chrome-cua",
    name: "Claude in Chrome / CUA",
    sublabel: "Extension / VLM (x, y)",
    tokensRangeK: [32, 90],
    tokensLabel: "32K to 90K tok",
    latencyRangeMs: [3000, 15000],
    latencyLabel: "3,000 to 15,000 ms",
    footprintRangeMb: [450, 450],
    footprintLabel: "~450 MB host app",
    staleGuard: "Find target",
    swapSurvival: "Check window",
  },
  {
    id: "vapor-browser",
    name: "vapor-browser v0.6.0",
    sublabel: "CLI @eN + WKWebView",
    tokensRangeK: [3.8, 6.8],
    tokensLabel: "3.8K to 6.8K tok",
    latencyRangeMs: [35, 110],
    latencyLabel: "35 to 110 ms",
    footprintRangeMb: [7.3, 7.3],
    footprintLabel: "7.3 MB .app",
    staleGuard: "Check epoch",
    swapSurvival: "Show tab",
    isVapor: true,
  },
];

function linearPx(value: number, axisMax: number, trackWidth: number): number {
  return (Math.min(value, axisMax) / axisMax) * trackWidth;
}

const FOCUS_DESCRIPTIONS: Readonly<Record<BenchmarkFocus, string>> = {
  all: "The example begins after sign-in. Compare three navigations, three field edits, and four clicks. One banner moves and one page refreshes.",
  tokens:
    "Count the setup instructions once and a page observation for each of the ten steps. The result depends on which controls the agent needs to inspect.",
  latency:
    "Use these times as sample inputs. Measure the interval between the tool call and its result separately from navigation and model time on your own site.",
  footprint:
    "The December 6 Mac archive of Vapor Browser contained 7.3 MB of files. The other sizes are planning assumptions. Count browser dependencies separately when the system supplies the engine.",
  safety:
    "After a refresh, check the page again. If a sign-in expires, ask the person who controls the staging profile to finish signing in. The last two columns give steps to try for each setup.",
};

export function StagingVerificationBenchmarkFigure() {
  const [focus, setFocus] = useState<BenchmarkFocus>("all");

  const isColActive = (col: Exclude<BenchmarkFocus, "all">) =>
    focus === "all" || focus === col;

  return (
    <figure className="vb-figure" id="fig-staging-verification-benchmark">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <div className="vb-fig-kicker">Figure 2 · Illustrative workload</div>
          <h3 className="vb-fig-title">
            What would ten actions cost?
          </h3>
          <p className="vb-fig-sub">
            The token counts and timings are examples. Use a consistent starting page when measuring your own workflow.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>35 to 110 ms</strong>
          <span>sample time per local call</span>
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Highlight workload model dimension"
      >
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "all"}
          onClick={() => setFocus("all")}
        >
          All 5 dimensions
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "tokens"}
          onClick={() => setFocus("tokens")}
        >
          Context tokens
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "latency"}
          onClick={() => setFocus("latency")}
        >
          Tool wall time
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "footprint"}
          onClick={() => setFocus("footprint")}
        >
          Disk footprint
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "safety"}
          onClick={() => setFocus("safety")}
        >
          Refresh and sign-in
        </button>
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 948 366"
            role="img"
            aria-label="Small-multiples chart comparing Playwright MCP, agent-browser, Browserbase plus Stagehand, Claude in Chrome or CUA, and vapor-browser across five linearly scaled operational dimensions"
            style={{
              width: "100%",
              minWidth: "780px",
              height: "auto",
              display: "block",
            }}
          >
            <rect
              x={0}
              y={0}
              width={948}
              height={366}
              fill="var(--vb-surface-elevated)"
              stroke="var(--vb-ink)"
              strokeOpacity={0.2}
              strokeWidth={1}
            />

            {/* Header band */}
            <rect x={1} y={1} width={946} height={48} fill="var(--vb-tint-neutral)" />
            <line
              x1={0}
              y1={49}
              x2={948}
              y2={49}
              stroke="var(--vb-ink)"
              strokeOpacity={0.22}
            />

            <text
              x={16}
              y={23}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-ink)"
            >
              Browser stack
            </text>
            <text
              x={16}
              y={38}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="var(--vb-muted)"
            >
              Control transport
            </text>

            <g>
              <text
                x={208}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("tokens") ? "var(--vb-ink)" : "var(--vb-muted)"}
              >
                10-step context
              </text>
              <text
                x={208}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("tokens") ? "var(--vb-muted)" : "var(--vb-muted)"}
              >
                0 to 180K tok scale
              </text>
            </g>

            <g>
              <text
                x={376}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("latency") ? "var(--vb-ink)" : "var(--vb-muted)"}
              >
                Tool wall time
              </text>
              <text
                x={376}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("latency") ? "var(--vb-muted)" : "var(--vb-muted)"}
              >
                0 to 15,000 ms scale
              </text>
            </g>

            <g>
              <text
                x={544}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("footprint") ? "var(--vb-ink)" : "var(--vb-muted)"}
              >
                Disk footprint
              </text>
              <text
                x={544}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("footprint") ? "var(--vb-muted)" : "var(--vb-muted)"}
              >
                0 to 730 MB scale
              </text>
            </g>

            <g>
              <text
                x={690}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("safety") ? "var(--vb-ink)" : "var(--vb-muted)"}
              >
                After a change
              </text>
              <text
                x={690}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("safety") ? "var(--vb-muted)" : "var(--vb-muted)"}
              >
                Before clicking
              </text>

              <text
                x={818}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("safety") ? "var(--vb-ink)" : "var(--vb-muted)"}
              >
                Sign-in
              </text>
              <text
                x={818}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("safety") ? "var(--vb-muted)" : "var(--vb-muted)"}
              >
                What to check
              </text>
            </g>

            {BENCHMARK_ROWS.map((row, idx) => {
              const rowTop = 50 + idx * 63;
              const trackColor = "var(--vb-tint-neutral)";
              const tokW = 148;
              const latW = 148;
              const diskW = 130;

              const tokMinPx = linearPx(row.tokensRangeK[0], TOKENS_AXIS_MAX_K, tokW);
              const tokMaxPx = linearPx(row.tokensRangeK[1], TOKENS_AXIS_MAX_K, tokW);
              const latMinPx = linearPx(row.latencyRangeMs[0], LATENCY_AXIS_MAX_MS, latW);
              const latMaxPx = linearPx(row.latencyRangeMs[1], LATENCY_AXIS_MAX_MS, latW);
              const diskMinPx = linearPx(row.footprintRangeMb[0], FOOTPRINT_AXIS_MAX_MB, diskW);
              const diskMaxPx = linearPx(row.footprintRangeMb[1], FOOTPRINT_AXIS_MAX_MB, diskW);

              const activeFill = row.isVapor ? "var(--vb-teal-ink)" : "var(--vb-rust-ink)";
              const activeRangeFill = row.isVapor ? "var(--vb-range-teal)" : "var(--vb-range-rust)";
              const mutedBarFill = "var(--vb-muted)";
              const mutedRangeFill = "var(--vb-border-strong)";

              return (
                <g key={row.id}>
                  {row.isVapor && (
                    <rect
                      x={1}
                      y={rowTop}
                      width={946}
                      height={62}
                      fill="var(--vb-tint-teal)"
                      fillOpacity={0.55}
                    />
                  )}
                  {idx > 0 && (
                    <line
                      x1={0}
                      y1={rowTop}
                      x2={948}
                      y2={rowTop}
                      stroke="var(--vb-ink)"
                      strokeOpacity={0.12}
                    />
                  )}

                  {/* Row label */}
                  <text
                    x={16}
                    y={rowTop + 26}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={11.5}
                    fontWeight={700}
                    fill={row.isVapor ? "var(--vb-teal-ink)" : "var(--vb-ink)"}
                  >
                    {row.name}
                  </text>
                  <text
                    x={16}
                    y={rowTop + 44}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={9.8}
                    fill="var(--vb-muted)"
                  >
                    {row.sublabel}
                  </text>

                  {/* Col 1: Tokens (Lie Factor = 1.0 against 180K max) */}
                  <g>
                    <rect
                      x={208}
                      y={rowTop + 15}
                      width={tokW}
                      height={10}
                      rx={2}
                      fill={trackColor}
                    />
                    <rect
                      x={208}
                      y={rowTop + 15}
                      width={tokMaxPx}
                      height={10}
                      rx={2}
                      fill={isColActive("tokens") ? activeRangeFill : mutedRangeFill}
                    />
                    <rect
                      x={208}
                      y={rowTop + 15}
                      width={tokMinPx}
                      height={10}
                      rx={2}
                      fill={isColActive("tokens") ? activeFill : mutedBarFill}
                    />
                    <text
                      x={208}
                      y={rowTop + 44}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={row.isVapor ? 700 : 500}
                      fill={
                        !isColActive("tokens")
                          ? "var(--vb-muted)"
                          : row.isVapor
                            ? "var(--vb-teal-ink)"
                            : "var(--vb-ink)"
                      }
                    >
                      {row.tokensLabel}
                    </text>
                  </g>

                  {/* Col 2: Tool wall time (Lie Factor = 1.0 against 15,000 ms max) */}
                  <g>
                    <rect
                      x={376}
                      y={rowTop + 15}
                      width={latW}
                      height={10}
                      rx={2}
                      fill={trackColor}
                    />
                    <rect
                      x={376}
                      y={rowTop + 15}
                      width={latMaxPx}
                      height={10}
                      rx={2}
                      fill={isColActive("latency") ? activeRangeFill : mutedRangeFill}
                    />
                    <rect
                      x={376}
                      y={rowTop + 15}
                      width={latMinPx}
                      height={10}
                      rx={2}
                      fill={isColActive("latency") ? activeFill : mutedBarFill}
                    />
                    <text
                      x={376}
                      y={rowTop + 44}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={row.isVapor ? 700 : 500}
                      fill={
                        !isColActive("latency")
                          ? "var(--vb-muted)"
                          : row.isVapor
                            ? "var(--vb-teal-ink)"
                            : "var(--vb-ink)"
                      }
                    >
                      {row.latencyLabel}
                    </text>
                  </g>

                  {/* Col 3: Disk footprint (Lie Factor = 1.0 against 730 MB max) */}
                  <g>
                    <rect
                      x={544}
                      y={rowTop + 15}
                      width={diskW}
                      height={10}
                      rx={2}
                      fill={trackColor}
                    />
                    <rect
                      x={544}
                      y={rowTop + 15}
                      width={diskMaxPx}
                      height={10}
                      rx={2}
                      fill={isColActive("footprint") ? activeRangeFill : mutedRangeFill}
                    />
                    <rect
                      x={544}
                      y={rowTop + 15}
                      width={diskMinPx}
                      height={10}
                      rx={2}
                      fill={isColActive("footprint") ? activeFill : mutedBarFill}
                    />
                    <text
                      x={544}
                      y={rowTop + 44}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={row.isVapor ? 700 : 500}
                      fill={
                        !isColActive("footprint")
                          ? "var(--vb-muted)"
                          : row.isVapor
                            ? "var(--vb-teal-ink)"
                            : "var(--vb-ink)"
                      }
                    >
                      {row.footprintLabel}
                    </text>
                  </g>

                  {/* Col 4 & 5: Safety & Handoff badges */}
                  <g>
                    <rect
                      x={690}
                      y={rowTop + 16}
                      width={114}
                      height={28}
                      rx={4}
                      fill={
                        !isColActive("safety")
                          ? "var(--vb-tint-neutral)"
                          : "var(--vb-tint-teal)"
                      }
                      stroke={
                        !isColActive("safety")
                          ? "var(--vb-muted)"
                          : "var(--vb-teal-ink)"
                      }
                      strokeWidth={1.1}
                    />
                    <text
                      x={747}
                      y={rowTop + 34}
                      textAnchor="middle"
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.6}
                      fontWeight={700}
                      fill={
                        !isColActive("safety")
                          ? "var(--vb-muted)"
                          : "var(--vb-teal-ink)"
                      }
                    >
                      {row.staleGuard}
                    </text>

                    <rect
                      x={818}
                      y={rowTop + 16}
                      width={114}
                      height={28}
                      rx={4}
                      fill={
                        !isColActive("safety")
                          ? "var(--vb-tint-neutral)"
                          : "var(--vb-tint-teal)"
                      }
                      stroke={
                        !isColActive("safety")
                          ? "var(--vb-muted)"
                          : "var(--vb-teal-ink)"
                      }
                      strokeWidth={1.1}
                    />
                    <text
                      x={875}
                      y={rowTop + 34}
                      textAnchor="middle"
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.6}
                      fontWeight={700}
                      fill={
                        !isColActive("safety")
                          ? "var(--vb-muted)"
                          : "var(--vb-teal-ink)"
                      }
                    >
                      {row.swapSurvival}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>

        <div style={DETAIL_CARD_STYLE} aria-live="polite">
          <div style={{ fontSize: "12.5px", lineHeight: 1.55, color: "var(--vb-ink)" }}>
            {FOCUS_DESCRIPTIONS[focus]}
          </div>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        The axes start at zero. Each column uses one scale across tools, up to 180,000 tokens, 15,000 milliseconds per call, or 730 MB on disk. Read the labels for small values.
      </figcaption>
    </figure>
  );
}

type MatrixFilter = "all" | "tradeoffs" | "cloud-vision" | "local";

interface MatrixColumn {
  readonly group: "local" | "cloud-vision" | "vapor";
  readonly subheader: string;
  readonly id: ArchitectureId;
  readonly header: string;
}

const MATRIX_COLUMNS: readonly MatrixColumn[] = [
  {
    id: "cli-cdp",
    header: "Browser CLI",
    subheader: "agent-browser",
    group: "local",
  },
  {
    id: "nested-llm",
    header: "Browser agents",
    subheader: "browser-use, Stagehand",
    group: "cloud-vision",
  },
  {
    id: "cloud-fleet",
    header: "Remote browsers",
    subheader: "Browserbase, Steel, Anchor",
    group: "cloud-vision",
  },
  {
    id: "mcp-protocol",
    header: "MCP servers",
    subheader: "Playwright & DevTools MCP",
    group: "local",
  },
  {
    id: "pixel-cua",
    header: "Screen controls",
    subheader: "Computer use, Skyvern",
    group: "cloud-vision",
  },
  {
    id: "light-engine",
    header: "Headless engines",
    subheader: "Lightpanda (Zig + V8)",
    group: "local",
  },
  {
    id: "vapor-browser",
    header: "Vapor Browser",
    subheader: "vapor-browser v0.6.0",
    group: "vapor",
  },
];

interface MatrixRow {
  readonly dimension: string;
  readonly isBuyerGuideRow?: boolean;
  readonly cells: Readonly<Record<ArchitectureId, string>>;
}

const MATRIX_ROWS: readonly MatrixRow[] = [
  {
    dimension: "Where the example runs",
    cells: {
      "cli-cdp": "Chromium on Linux",
      "nested-llm": "An agent running a browser on its host",
      "cloud-fleet": "A browser on a remote machine",
      "mcp-protocol": "A browser connected to a local MCP server",
      "pixel-cua": "The desktop shown to the agent",
      "light-engine": "A headless process on Linux",
      "vapor-browser": "WebKit on an Apple silicon Mac",
    },
  },
  {
    dimension: "Local disk footprint",
    cells: {
      "cli-cdp": "~450 to 730 MB Chromium bundle + Node runtime",
      "nested-llm": "500+ MB Python/Node + Playwright Chromium",
      "cloud-fleet": "~65 MB local SDK (1 GB+ container in cloud)",
      "mcp-protocol": "~450 to 730 MB Chromium + Node MCP server",
      "pixel-cua": "~450 MB host Chrome (or 0 MB local for cloud CUA)",
      "light-engine": "30 to 50 MB static binary",
      "vapor-browser": "7.3 MB .app (2.8 MB daemon + 1.1 MB worker + Sparkle; 2.7 MB .zip)",
    },
  },
  {
    dimension: "Tool definitions at startup",
    cells: {
      "cli-cdp": "0 tokens (concise shell skill file)",
      "nested-llm": "0 to 1,200 tokens (SDK wrapper call)",
      "cloud-fleet": "0 to 3,500 tokens (SDK or hosted MCP)",
      "mcp-protocol": "3,000 to 8,000+ tokens (20 to 60 tool definitions)",
      "pixel-cua": "1,500 to 4,000 tokens (computer-use or extension tools)",
      "light-engine": "Depends on attached CDP or Playwright client",
      "vapor-browser": "0 tokens via CLI (68-line SKILL.md); 18 concise MCP tools",
    },
  },
  {
    dimension: "Tokens per page observation",
    cells: {
      "cli-cdp": "300 to 950 tokens (@eN interactive list)",
      "nested-llm": "5,000 to 25,000+ tokens (outer + inner LLM prompts)",
      "cloud-fleet": "1,200 to 25,000 tokens (ARIA or Stagehand inner loop)",
      "mcp-protocol": "3,800 to 100,000+ tokens (unpruned ARIA tree)",
      "pixel-cua": "3,000 to 12,000 tokens (viewport image tiles or SoM overlay)",
      "light-engine": "400 to 4,000 tokens (extracted HTML or text)",
      "vapor-browser": "200 to 800 tokens (@e1..@e150 + 1,000-char preview)",
    },
  },
  {
    dimension: "Tool-call wall time",
    cells: {
      "cli-cdp": "120 to 320 ms",
      "nested-llm": "1,500 to 5,000 ms (inner LLM round-trip)",
      "cloud-fleet": "2,500 to 3,600 ms cold start + WAN RTT per step",
      "mcp-protocol": "180 to 450 ms",
      "pixel-cua": "3,000 to 15,000 ms (screenshot + VLM + dispatch)",
      "light-engine": "40 to 160 ms",
      "vapor-browser": "35 to 110 ms over loopback HTTP",
    },
  },
  {
    dimension: "After the release list refreshes",
    cells: {
      "cli-cdp": "Take a new snapshot before using a reference",
      "nested-llm": "Ask the agent to check the new build number",
      "cloud-fleet": "Read the list again in the same remote session",
      "mcp-protocol": "Locate the target again and check its label",
      "pixel-cua": "Find the target in a new image",
      "light-engine": "Fetch the updated document",
      "vapor-browser": "Use the reference and epoch from a new snapshot",
    },
  },
  {
    dimension: "Separate the visitor from the signed-in user",
    cells: {
      "cli-cdp": "Give the visitor a separate --session",
      "nested-llm": "Start a fresh browser context for the visitor",
      "cloud-fleet": "Start a session without saved cookies",
      "mcp-protocol": "Start Playwright MCP with --isolated and no saved state",
      "pixel-cua": "Use a separate browser profile on the desktop",
      "light-engine": "Start with a fresh cookie store",
      "vapor-browser": "Choose a new named profile for the visitor",
    },
  },
  {
    dimension: "When sign-in needs a person",
    cells: {
      "cli-cdp": "Open the test browser in headed mode",
      "nested-llm": "Provide a point where the agent waits for a person",
      "cloud-fleet": "Check whether a person can connect to the running browser",
      "mcp-protocol": "Pause the test and bring the browser window forward",
      "pixel-cua": "Pause the agent before someone uses the keyboard",
      "light-engine": "Use an interactive browser for this step",
      "vapor-browser": "Show the tab and wait for Return to agent",
    },
  },
  {
    dimension: "What to save after the run",
    cells: {
      "cli-cdp": "The final URL and snapshot",
      "nested-llm": "The answer and the observation that supports it",
      "cloud-fleet": "The session reference and the result",
      "mcp-protocol": "A trace of the failing step",
      "pixel-cua": "An image of the failing screen",
      "light-engine": "The response text",
      "vapor-browser": "The release number and the result from the visitor profile",
    },
  },
  {
    dimension: "Better than Vapor at",
    isBuyerGuideRow: true,
    cells: {
      "cli-cdp": "Running a browser CLI on Linux",
      "nested-llm": "Planning a browsing job without an outer coding agent",
      "cloud-fleet": "Running tests away from the developer’s computer",
      "mcp-protocol": "Collecting Chrome traces or testing across browser engines",
      "pixel-cua": "Interacting with a canvas through visible controls",
      "light-engine": "Extracting text on a Linux server",
      "vapor-browser": "Choose Vapor Browser to share a named WebKit profile on a Mac",
    },
  },
];

const TABLE_STYLE: CSSProperties = {
  width: "100%",
  minWidth: "960px",
  borderCollapse: "collapse",
  fontSize: "12px",
  lineHeight: 1.5,
  color: "var(--vb-ink)",
};

const TH_STYLE: CSSProperties = {
  textAlign: "left",
  verticalAlign: "bottom",
  whiteSpace: "normal",
  padding: "10px 11px",
  borderBottom: "2px solid var(--vb-border-strong)",
  background: "var(--vb-track)",
  color: "var(--vb-ink)",
  fontWeight: 700,
};

const TD_STYLE: CSSProperties = {
  textAlign: "left",
  verticalAlign: "top",
  padding: "9px 11px",
  borderBottom: "1px solid var(--vb-hairline)",
  color: "var(--vb-ink)",
};

export function AgentBrowserComparisonMatrixFigure() {
  const [filter, setFilter] = useState<MatrixFilter>("all");

  const visibleColumns = MATRIX_COLUMNS.filter((col) => {
    if (filter === "all" || filter === "tradeoffs") return true;
    if (col.group === "vapor") return true;
    return col.group === filter;
  });

  const visibleRows =
    filter === "tradeoffs"
      ? MATRIX_ROWS.filter(
          (row) =>
            row.isBuyerGuideRow ||
            row.dimension === "Where the example runs" ||
            row.dimension === "After the release list refreshes" ||
            row.dimension === "Separate the visitor from the signed-in user" ||
            row.dimension === "When sign-in needs a person",
        )
      : MATRIX_ROWS;

  return (
    <figure className="vb-figure" id="fig-agent-browser-comparison-matrix">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <div className="vb-fig-kicker">Figure 3 · Choosing a browser</div>
          <h3 className="vb-fig-title">
            Which parts of the workflow need a different tool?
          </h3>
          <p className="vb-fig-sub">
            Choose where the browser runs or focus on the cases where another tool fits better. Sizes, timings, and token counts are assumptions for the staging example unless a release is cited.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>{visibleColumns.length} approaches</strong>
          <span>{visibleRows.length} questions</span>
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Filter comparison matrix columns and trade-off rows"
      >
        <button
          type="button"
          className="vb-chip"
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          Compare all 7 columns
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={filter === "local"}
          onClick={() => setFilter("local")}
        >
          Local CLI &amp; MCP tools
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={filter === "cloud-vision"}
          onClick={() => setFilter("cloud-vision")}
        >
          Cloud &amp; VLM loops
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={filter === "tradeoffs"}
          onClick={() => setFilter("tradeoffs")}
        >
          Highlight where alternatives win
        </button>
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <table
            className="vb-table"
            style={{
              ...TABLE_STYLE,
              minWidth: filter === "local" || filter === "cloud-vision" ? "680px" : "980px",
            }}
          >
            <thead>
              <tr>
                <th scope="col" style={{ ...TH_STYLE, width: "170px" }}>
                  What to check
                </th>
                {visibleColumns.map((col) => {
                  const isVapor = col.id === "vapor-browser";
                  return (
                    <th
                      key={col.id}
                      scope="col"
                      style={{
                        ...TH_STYLE,
                        background: isVapor
                          ? "var(--vb-tint-teal)"
                          : TH_STYLE.background,
                        color: isVapor ? "var(--vb-teal-ink)" : "var(--vb-ink)",
                      }}
                    >
                      <div>{col.header}</div>
                      <div
                        style={{
                          fontSize: "10.5px",
                          fontWeight: 400,
                          color: "var(--vb-muted)",
                          marginTop: "2px",
                        }}
                      >
                        {col.subheader}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const highlightRow = Boolean(row.isBuyerGuideRow);
                return (
                  <tr
                    key={row.dimension}
                    style={{
                      background: highlightRow
                        ? "var(--vb-tint-rust)"
                        : "transparent",
                    }}
                  >
                    <th
                      scope="row"
                      style={{
                        ...TD_STYLE,
                        fontWeight: 700,
                        color: highlightRow ? "var(--vb-rust-ink)" : "var(--vb-ink)",
                      }}
                    >
                      {row.dimension}
                    </th>
                    {visibleColumns.map((col) => {
                      const isVapor = col.id === "vapor-browser";
                      return (
                        <td
                          key={col.id}
                          style={{
                            ...TD_STYLE,
                            background: isVapor
                              ? highlightRow
                                ? "var(--vb-tint-rust)"
                                : "var(--vb-tint-teal)"
                              : "transparent",
                            fontWeight: highlightRow || isVapor ? 600 : 400,
                            color: highlightRow
                              ? "var(--vb-ink)"
                              : isVapor
                                ? "var(--vb-ink)"
                                : "var(--vb-muted)",
                          }}
                        >
                          <ShortcutText text={row.cells[col.id]} />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        Each column shows one way to set up the same test. A tool may support several configurations. Repeat the test in the browser your visitors use.
      </figcaption>
    </figure>
  );
}
