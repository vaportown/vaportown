// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  SvgMonoText,
  TufteChip,
  TufteFigure,
  TufteStatStrip,
  VAPOR_FONT_FAMILY,
} from "./TuftePrimitives";

/* ==========================================================================
   Figure 1: AgentTranscriptMarketMapFigure
   Interactive 2026 market map across 6 coding-agent transcript & usage
   categories + Vapor Trail, plotting transcript residency/privacy (X) against
   token-cost & quota intelligence (Y).
   ========================================================================== */

type TranscriptCategoryId =
  | "vapor-trail"
  | "git-provenance"
  | "letta-trajectory"
  | "atuin-threads"
  | "otel-cloud"
  | "html-publishers"
  | "local-meters";

interface TranscriptArchitectureNode {
  readonly x: number;
  readonly tradeOff: string;
  readonly ink: string;
  readonly shortTitle: string;
  readonly chipLabel: string;
  readonly y: number;
  readonly pricingModel: string;
  readonly strengths: string;
  readonly fill: string;
  readonly categoryBadge: string;
  readonly h: number;
  readonly id: TranscriptCategoryId;
  readonly harnesses: string;
  readonly stroke: string;
  readonly w: number;
  readonly toolsLabel: string;
  readonly promptStorage: string;
  readonly quotaRunway: string;
}

const TRANSCRIPT_ARCHITECTURES: readonly TranscriptArchitectureNode[] = [
  {
    id: "vapor-trail",
    chipLabel: "Vapor Trail (v0.2.0)",
    shortTitle: "Vapor Trail v0.2.0",
    toolsLabel: "0 B text · cents · runway",
    categoryBadge: "Target architecture",
    x: 662,
    y: 66,
    w: 210,
    h: 56,
    stroke: "var(--vb-teal-ink)",
    fill: "var(--vb-tint-teal)",
    ink: "var(--vb-teal-ink)",
    strengths:
      "Deduplicates Claude Code, Codex, and Antigravity logs into local SQLite with 0 prompt bytes on disk, prices 4 cache classes in cents, and forecasts quota runway.",
    tradeOff:
      "Omits cross-machine prompt sync, Git commit trailers, and fine-tuning exports; reads local CLI files rather than remote web chats.",
    harnesses: "Claude Code, Codex, Antigravity",
    promptStorage: "0 B on disk (NULL by default)",
    pricingModel: "4-bucket cents (models.dev)",
    quotaRunway: "Calibrated P10 to P90 hours",
  },
  {
    id: "atuin-threads",
    chipLabel: "1. Atuin Threads",
    shortTitle: "1. Shell & session sync",
    toolsLabel: "Atuin Threads (MIT)",
    categoryBadge: "Category 1",
    x: 428,
    y: 296,
    w: 210,
    h: 48,
    stroke: "var(--vb-slate-ink)",
    fill: "var(--vb-tint-slate)",
    ink: "var(--vb-slate-ink)",
    strengths:
      "Unifies shell history with agent threads in local SQLite, adds end-to-end encrypted sync, resumes or forks threads across hosts, and exposes an MCP history server.",
    tradeOff:
      "Stores full conversational text for resumption and search; does not price 4-tier prompt caches in cents or calibrate 5-hour and weekly quota bars.",
    harnesses: "Claude Code, Codex, OpenCode + shell",
    promptStorage: "Local SQLite + optional E2EE sync",
    pricingModel: "None (session & shell history)",
    quotaRunway: "None",
  },
  {
    id: "letta-trajectory",
    chipLabel: "2. Letta Trajectory",
    shortTitle: "2. Trajectory schemas",
    toolsLabel: "@letta-ai/trajectory",
    categoryBadge: "Category 2",
    x: 428,
    y: 352,
    w: 210,
    h: 48,
    stroke: "var(--vb-muted)",
    fill: "var(--vb-tint-neutral)",
    ink: "var(--vb-ink)",
    strengths:
      "Normalizes logs from a dozen+ harnesses into typed trajectory-v1 JSON records, shrinking raw session payloads for agent memory reflection, evals, and offline training.",
    tradeOff:
      "Stripping system wrappers and truncating tool payloads discards native billing receipts, so normalized text length cannot reconstruct API cost.",
    harnesses: "12+ CLIs & IDEs (Claude, Codex, Cursor)",
    promptStorage: "Normalized JSON record arrays",
    pricingModel: "None (memory & training format)",
    quotaRunway: "None",
  },
  {
    id: "git-provenance",
    chipLabel: "3. Entire & SpecStory",
    shortTitle: "3. Git & repo provenance",
    toolsLabel: "Entire · SpecStory",
    categoryBadge: "Category 3",
    x: 194,
    y: 296,
    w: 210,
    h: 48,
    stroke: "var(--vb-slate-ink)",
    fill: "var(--vb-tint-slate)",
    ink: "var(--vb-slate-ink)",
    strengths:
      "Binds prompts and tool traces to Git commits via Entire shadow refs (with rewind) or commits readable Markdown journals into .specstory/history/ alongside pull requests.",
    tradeOff:
      "Designed to publish or version full prompt histories with repository code rather than keep a private zero-text ledger or forecast subscription limits.",
    harnesses: "Claude Code, Cursor, Codex, Gemini CLI",
    promptStorage: "Git shadow refs or repo .md files",
    pricingModel: "None (code provenance)",
    quotaRunway: "None",
  },
  {
    id: "html-publishers",
    chipLabel: "4. HTML publishers",
    shortTitle: "4. HTML & Gist viewers",
    toolsLabel: "claude-code-transcripts",
    categoryBadge: "Category 4",
    x: 194,
    y: 352,
    w: 210,
    h: 48,
    stroke: "var(--vb-muted)",
    fill: "var(--vb-tint-neutral)",
    ink: "var(--vb-ink)",
    strengths:
      "Turns dense Claude Code JSONL sessions into readable multi-page HTML archives with rendered tool calls and one-flag GitHub Gist publishing.",
    tradeOff:
      "Single-vendor static publishing tool for human reading; does not maintain a cross-harness SQLite index, price cache tiers, or track quotas.",
    harnesses: "Claude Code (CLI & web sessions)",
    promptStorage: "Rendered HTML pages / GitHub Gists",
    pricingModel: "None (human transcript reader)",
    quotaRunway: "None",
  },
  {
    id: "local-meters",
    chipLabel: "5. ccusage & CodexBar",
    shortTitle: "5. Cost CLIs & menu bars",
    toolsLabel: "ccusage · CodexBar",
    categoryBadge: "Category 5",
    x: 428,
    y: 194,
    w: 210,
    h: 52,
    stroke: "var(--vb-rust-ink)",
    fill: "var(--vb-tint-rust)",
    ink: "var(--vb-rust-ink)",
    strengths:
      "npx ccusage prints daily and session USD tables across 6+ CLIs with zero setup; CodexBar displays live reset timers in the macOS menu bar.",
    tradeOff:
      "ccusage scans logs without joining live 0 to 100% quota bars into runway hours, while CodexBar shows current meters without task budgets or subagent fork deduplication.",
    harnesses: "Claude, Codex, Cursor, OpenCode, Gemini",
    promptStorage: "On-demand local JSONL / meter read",
    pricingModel: "List-rate tables (ccusage) / % bar",
    quotaRunway: "Reset clock only (uncalibrated)",
  },
  {
    id: "otel-cloud",
    chipLabel: "6. Langfuse & OTel",
    shortTitle: "6. OTLP & cloud tracing",
    toolsLabel: "Langfuse · Helicone · OTel",
    categoryBadge: "Category 6",
    x: 194,
    y: 194,
    w: 210,
    h: 52,
    stroke: "var(--vb-rust-ink)",
    fill: "var(--vb-tint-rust)",
    ink: "var(--vb-rust-ink)",
    strengths:
      "Streams OpenTelemetry metrics (claude_code.token.usage) and spans into centralized team dashboards for org-wide fleet spend, latency, and security auditing.",
    tradeOff:
      "Requires configuring OTLP endpoints before sessions run (cannot backfill past local JSONL folders), ships telemetry off-device by default, and misses consumer quota runway.",
    harnesses: "OTel-enabled CLIs & API gateways",
    promptStorage: "Collector or cloud trace store",
    pricingModel: "Streamed USD counters / gateway bill",
    quotaRunway: "API spend caps (not CLI % bars)",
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

export function AgentTranscriptMarketMapFigure() {
  const [selected, setSelected] = useState<TranscriptCategoryId | "all">("all");

  const inspected: TranscriptArchitectureNode =
    TRANSCRIPT_ARCHITECTURES.find((item) => item.id === selected) ??
    TRANSCRIPT_ARCHITECTURES[0]!;

  function handleNodeKey(
    event: KeyboardEvent<SVGGElement>,
    id: TranscriptCategoryId,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelected((prev) => (prev === id ? "all" : id));
    }
  }

  return (
    <figure className="vb-figure" id="fig-transcript-market-map">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <div className="vb-fig-kicker">Figure 1 · 2026 transcript &amp; usage map</div>
          <h3 className="vb-fig-title">
            Transcript privacy versus token-cost and quota intelligence across six categories
          </h3>
          <p className="vb-fig-sub">
            Select a category chip or click any plotted node to compare what it stores, where it wins, and how it handles token pricing and subscription limits.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>0 bytes</strong>
          <span>prompt text stored by default</span>
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Filter coding agent transcript categories"
      >
        <button
          type="button"
          className="vb-chip"
          aria-pressed={selected === "all"}
          onClick={() => setSelected("all")}
        >
          All 6 categories + Vapor Trail
        </button>
        {TRANSCRIPT_ARCHITECTURES.map((arch) => (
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
            viewBox="0 0 900 442"
            role="img"
            aria-label="Two-dimensional architecture map plotting transcript residency and prompt privacy on the horizontal axis against token-cost and quota intelligence on the vertical axis"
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
              Cloud, Git repo, or shared HTML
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
              Local full-text or ad-hoc logs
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
              Local zero-text SQLite ledger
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
              Priced cache tiers
            </text>
            <text
              x={170}
              y={106}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="var(--vb-muted)"
            >
              + task budgets
            </text>
            <text
              x={170}
              y={121}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="var(--vb-muted)"
            >
              + quota runway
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
              Token cost tables
            </text>
            <text
              x={170}
              y={232}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="var(--vb-muted)"
            >
              or live % bars
            </text>
            <text
              x={170}
              y={247}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="var(--vb-muted)"
            >
              (uncalibrated runway)
            </text>

            <text
              x={170}
              y={338}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="var(--vb-ink)"
            >
              Session replay,
            </text>
            <text
              x={170}
              y={354}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="var(--vb-muted)"
            >
              Git provenance,
            </text>
            <text
              x={170}
              y={369}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="var(--vb-muted)"
            >
              or eval schemas
            </text>

            {/* Subtle zone notes */}
            <text
              x={194}
              y={58}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="var(--vb-muted)"
            >
              Team dashboards, PR review, &amp; Gists
            </text>
            <text
              x={428}
              y={58}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="var(--vb-muted)"
            >
              Cross-host resume, memory, &amp; CLI tables
            </text>
            <text
              x={662}
              y={400}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="var(--vb-muted)"
            >
              Owner-only 0600 SQLite · on-demand text read
            </text>

            {/* Plotted nodes */}
            {TRANSCRIPT_ARCHITECTURES.map((node) => {
              const isSelected = selected === "all" || selected === node.id;
              const isFocused = selected === node.id;
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.shortTitle}: ${node.toolsLabel}`}
                  onClick={() =>
                    setSelected((prev) => (prev === node.id ? "all" : node.id))
                  }
                  onKeyDown={(e) => handleNodeKey(e, node.id)}
                  style={{ cursor: "pointer" }}
                  opacity={isSelected ? 1 : 0.34}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={5}
                    fill={node.fill}
                    stroke={node.stroke}
                    strokeWidth={isFocused ? 2.4 : 1.4}
                  />
                  <text
                    x={node.x + 10}
                    y={node.y + 19}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={10.5}
                    fontWeight={700}
                    fill={node.ink}
                  >
                    {node.shortTitle}
                  </text>
                  <text
                    x={node.x + 10}
                    y={node.y + 36}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={9.5}
                    fill="var(--vb-muted)"
                  >
                    {node.toolsLabel}
                  </text>
                </g>
              );
            })}

            <text
              x={533}
              y={432}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fontWeight={700}
              fill="var(--vb-muted)"
            >
              Transcript residency and prompt privacy (left: shared / cloud · right: local zero-text ledger) →
            </text>
          </svg>
        </div>

        <div style={DETAIL_CARD_STYLE}>
          <div className="vb-fig-kicker">{inspected.categoryBadge}</div>
          <h4 style={{ margin: "4px 0 6px", fontSize: "14px" }}>
            {inspected.shortTitle} ·{" "}
            <span style={{ fontWeight: 400, color: "var(--vb-muted)" }}>
              {inspected.toolsLabel}
            </span>
          </h4>
          <p style={{ margin: "0 0 6px", fontSize: "12.5px", lineHeight: 1.55 }}>
            <strong>Where it wins:</strong> {inspected.strengths}
          </p>
          <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--vb-muted)" }}>
            <strong>Boundary:</strong> {inspected.tradeOff}
          </p>
          <dl style={METRIC_STRIP_STYLE}>
            <div>
              <dt style={{ fontSize: "10px", fontWeight: 700, color: "var(--vb-muted)" }}>
                Supported sources
              </dt>
              <dd style={{ margin: "2px 0 0", fontSize: "11.5px", fontWeight: 600 }}>
                {inspected.harnesses}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: "10px", fontWeight: 700, color: "var(--vb-muted)" }}>
                Prompt &amp; payload storage
              </dt>
              <dd style={{ margin: "2px 0 0", fontSize: "11.5px", fontWeight: 600 }}>
                {inspected.promptStorage}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: "10px", fontWeight: 700, color: "var(--vb-muted)" }}>
                Token pricing model
              </dt>
              <dd style={{ margin: "2px 0 0", fontSize: "11.5px", fontWeight: 600 }}>
                {inspected.pricingModel}
              </dd>
            </div>
            <div>
              <dt style={{ fontSize: "10px", fontWeight: 700, color: "var(--vb-muted)" }}>
                Subscription runway
              </dt>
              <dd style={{ margin: "2px 0 0", fontSize: "11.5px", fontWeight: 600 }}>
                {inspected.quotaRunway}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        <strong>How to read the axes:</strong> Horizontal position tracks where prompts and tool outputs live (from cloud collectors, Git branches, and public Gists on the left to local metadata-only SQLite on the right). Vertical position tracks economic depth (from text replay and trajectory formatting at the bottom to four-bucket cache pricing and calibrated quota runway at the top).
      </figcaption>
    </figure>
  );
}

/* ==========================================================================
   Figure 2: TokenToFuelPrismFigure
   Interactive 2-mode comparison:
   (A) Same 110k-token turn across cache states & models ($0.11 to $1.40)
   (B) Published $200/mo full-use ceilings (SemiAnalysis, 2026-12-03)
   ========================================================================== */

type PrismMode = "turn" | "ceilings";
type CacheFocus = "seed" | "all" | "cold" | "warm";

interface TurnModelRate {
  readonly freshRateUsdPerM: number;
  readonly coldFuel: number;
  readonly outRateUsdPerM: number;
  readonly seedFuel: number;
  readonly id: string;
  readonly provider: string;
  readonly warmFuel: number;
}

const TURN_MODELS: readonly TurnModelRate[] = [
  {
    id: "gpt-6.2-sol",
    provider: "OpenAI",
    freshRateUsdPerM: 2.0,
    outRateUsdPerM: 10.0,
    warmFuel: 11,
    coldFuel: 30,
    seedFuel: 35,
  },
  {
    id: "claude-opus-5-5",
    provider: "Anthropic",
    freshRateUsdPerM: 4.0,
    outRateUsdPerM: 20.0,
    warmFuel: 22,
    coldFuel: 60,
    seedFuel: 70,
  },
  {
    id: "claude-fable-5-2",
    provider: "Anthropic",
    freshRateUsdPerM: 8.0,
    outRateUsdPerM: 40.0,
    warmFuel: 42,
    coldFuel: 120,
    seedFuel: 140,
  },
  {
    id: "gpt-6.2-astra",
    provider: "OpenAI",
    freshRateUsdPerM: 8.0,
    outRateUsdPerM: 40.0,
    warmFuel: 44,
    coldFuel: 120,
    seedFuel: 140,
  },
];

interface CeilingBenchmarkRow {
  readonly capNote: string;
  readonly id: string;
  readonly multiple: number;
  readonly monthlyApiUsd: number;
  readonly model: string;
  readonly provider: string;
  readonly plan: string;
}

const CEILING_ROWS: readonly CeilingBenchmarkRow[] = [
  {
    id: "claude-opus",
    plan: "Claude Ultra",
    provider: "Anthropic",
    model: "claude-opus-5-5",
    monthlyApiUsd: 11726,
    multiple: 58.63,
    capNote: "Full weekly and 5h utilization on Opus 5.5",
  },
  {
    id: "google-neon",
    plan: "Google AI Ultra 20x",
    provider: "Google",
    model: "gemini-4-neon",
    monthlyApiUsd: 10436,
    multiple: 52.18,
    capNote: "Full-utilization ceiling on Gemini 4 Neon",
  },
  {
    id: "openai-sol",
    plan: "ChatGPT Pro 200",
    provider: "OpenAI",
    model: "gpt-6.2-sol",
    monthlyApiUsd: 4484,
    multiple: 22.42,
    capNote: "Cut ~25% from $5,980 on 2026-11-26 behind the same 0 to 100% bar",
  },
  {
    id: "openai-astra",
    plan: "ChatGPT Pro 200",
    provider: "OpenAI",
    model: "gpt-6.2-astra",
    monthlyApiUsd: 3538,
    multiple: 17.69,
    capNote: "Higher per-token rate exhausts the weekly bar faster",
  },
  {
    id: "google-carbon",
    plan: "Google AI Ultra 20x",
    provider: "Google",
    model: "gemini-4-carbon",
    monthlyApiUsd: 3477,
    multiple: 17.39,
    capNote: "3.0x lower dollar ceiling than Neon on the same $200 plan",
  },
  {
    id: "claude-fable",
    plan: "Claude Ultra",
    provider: "Anthropic",
    model: "claude-fable-5-2",
    monthlyApiUsd: 2460,
    multiple: 12.3,
    capNote: "Capped by a separate 0.50 weekly share ceiling on Fable 5.2",
  },
];

export function TokenToFuelPrismFigure() {
  const [mode, setMode] = useState<PrismMode>("turn");
  const [cacheFocus, setCacheFocus] = useState<CacheFocus>("all");

  const readingValue =
    mode === "turn" ? "$0.11 to $1.40" : "12.3x to 58.6x";

  const readingLabel =
    mode === "turn"
      ? "Same 110k tokens (11 to 140 fuel)"
      : "$200/mo API ceiling (SemiAnalysis)",
    turnBarMaxW = 300;

  return (
    <TufteFigure
      id="fig-token-to-fuel-prism"
      kicker="Figure 2 · Cache-tier cost & subscription ceilings"
      title="Why raw token totals and 0 to 100% bars hide API cost"
      subtitle="Compare one 110,000-token coding step across cache states against published $200/month subscription ceilings. Every bar starts at zero (Lie Factor = 1.0; 1 fuel = $0.01 USD)."
      readingValue={readingValue}
      readingLabel={readingLabel}
      controls={
        <>
          <TufteChip active={mode === "turn"} onClick={() => setMode("turn")}>
            A · One 110k-token coding step ($0.11 to $1.40)
          </TufteChip>
          <TufteChip
            active={mode === "ceilings"}
            onClick={() => setMode("ceilings")}
          >
            B · $200/mo plan ceilings (SemiAnalysis)
          </TufteChip>
        </>
      }
      caption={
        mode === "turn" ? (
          <>
            <strong>Basis and denominator:</strong> Reference prices come from the
            models.dev 2026-12-06 standard-text catalog, bundled with Vapor
            Trail. Each bar prices one 100,000-input, 10,000-output call below
            each model’s long-context threshold. The write lasts five
            minutes for Claude and 30 minutes for GPT. On{" "}
            <code>claude-fable-5-2</code>, a 1-hour cache TTL raises the write step
            to $2.00 (200 fuel).
          </>
        ) : (
          <>
            <strong>Benchmark denominator:</strong> SemiAnalysis (2026-12-03, bundled with Vapor Trail) measured full-utilization
            monthly API ceilings across $200/month individual plans at standard
            list rates. Your realized multiple depends on model mix, cache hit rate,
            and utilization before 5-hour and weekly resets.
          </>
        )
      }
    >
      {mode === "turn" ? (
        <>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 6,
              marginBottom: 12,
            }}
            role="group"
            aria-label="Filter cache state"
          >
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                color: "var(--vb-muted)",
                marginRight: 4,
              }}
            >
              Highlight state:
            </span>
            <TufteChip
              active={cacheFocus === "all"}
              onClick={() => setCacheFocus("all")}
            >
              All 3 states
            </TufteChip>
            <TufteChip
              active={cacheFocus === "warm"}
              onClick={() => setCacheFocus("warm")}
            >
              Warm step: 100k cache read + 10k out
            </TufteChip>
            <TufteChip
              active={cacheFocus === "cold"}
              onClick={() => setCacheFocus("cold")}
            >
              Cold step: 100k fresh + 10k out
            </TufteChip>
            <TufteChip
              active={cacheFocus === "seed"}
              onClick={() => setCacheFocus("seed")}
            >
              Write 100k, generate 10k
            </TufteChip>
          </div>

          <TufteStatStrip
            ariaLabel="110,000-token step valuation summary"
            items={[
              {
                label: "Lowest warm step",
                value: "$0.11 (11 fuel)",
                detail: "gpt-6.2-sol · 100k read + 10k out",
              },
              {
                label: "Opus 5.5 warm step",
                value: "$0.22 (22 fuel)",
                detail: "claude-opus-5-5 · 2.7x cheaper than cold",
              },
              {
                label: "Highest short write",
                value: "$1.40 (140 fuel)",
                detail: "gpt-6.2-astra & claude-fable-5-2",
              },
              {
                label: "Model and cache spread",
                value: "12.7x",
                detail: "$0.11 to $1.40 ($2 for one hour on Fable)",
              },
            ]}
          />

          <div className="vb-scroll">
            <svg
              viewBox="0 0 700 284"
              role="img"
              aria-label="Zero-baseline bar chart comparing API cost of one 110,000-token call across four models and three cache states, spanning $0.11 to $1.40."
            >
              <SvgMonoText
                x={8}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="var(--vb-muted)"
              >
                Model (100k in + 10k out)
              </SvgMonoText>
              <SvgMonoText
                x={204}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="var(--vb-muted)"
              >
                Priced API cost on locked $0.00 to $1.40 scale (0 to 140 fuel)
              </SvgMonoText>

              {[0, 35, 70, 105, 140].map((tick) => {
                const x = 204 + (tick / 140) * turnBarMaxW;
                return (
                  <g key={tick}>
                    <line
                      x1={x}
                      y1={24}
                      x2={x}
                      y2={252}
                      stroke={
                        tick === 0
                          ? "var(--vb-border-strong)"
                          : "var(--vb-hairline)"
                      }
                      strokeWidth={1}
                    />
                    <SvgMonoText
                      x={x}
                      y={268}
                      fontSize={9.5}
                      fill="var(--vb-muted)"
                      textAnchor="middle"
                    >
                      {`$${(tick / 100).toFixed(2)}`}
                    </SvgMonoText>
                  </g>
                );
              })}

              {TURN_MODELS.map((row, idx) => {
                const baseY = 34 + idx * 55;
                const scale = turnBarMaxW / 140;
                const warmW = row.warmFuel * scale;
                const coldW = row.coldFuel * scale;
                const seedW = row.seedFuel * scale;
                const dimWarm = cacheFocus !== "all" && cacheFocus !== "warm";
                const dimCold = cacheFocus !== "all" && cacheFocus !== "cold";
                const dimSeed = cacheFocus !== "all" && cacheFocus !== "seed";

                return (
                  <g key={row.id}>
                    {idx > 0 && (
                      <line
                        x1={8}
                        y1={baseY - 6}
                        x2={692}
                        y2={baseY - 6}
                        stroke="var(--vb-track)"
                      />
                    )}
                    <text
                      x={8}
                      y={baseY + 13}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={11}
                      fontWeight={700}
                      fill="var(--vb-ink)"
                    >
                      {row.id}
                    </text>
                    <text
                      x={8}
                      y={baseY + 28}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fill="var(--vb-muted)"
                    >
                      {`${row.provider} · $${row.freshRateUsdPerM}/$${row.outRateUsdPerM} per M`}
                    </text>

                    <rect
                      x={204}
                      y={baseY + 1}
                      width={warmW}
                      height={11}
                      rx={2}
                      fill="var(--vb-teal-ink)"
                      opacity={dimWarm ? 0.22 : 1}
                    />
                    <text
                      x={204 + warmW + 6}
                      y={baseY + 10}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fontWeight={700}
                      fill="var(--vb-teal-ink)"
                      opacity={dimWarm ? 0.38 : 1}
                    >
                      {`Warm read: $${(row.warmFuel / 100).toFixed(2)} (${row.warmFuel} fuel)`}
                    </text>

                    <rect
                      x={204}
                      y={baseY + 15}
                      width={coldW}
                      height={11}
                      rx={2}
                      fill="var(--vb-ink)"
                      opacity={dimCold ? 0.22 : 0.85}
                    />
                    <text
                      x={204 + coldW + 6}
                      y={baseY + 24}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fontWeight={600}
                      fill="var(--vb-ink)"
                      opacity={dimCold ? 0.38 : 1}
                    >
                      {`Cold fresh: $${(row.coldFuel / 100).toFixed(2)} (${row.coldFuel} fuel)`}
                    </text>

                    <rect
                      x={204}
                      y={baseY + 29}
                      width={seedW}
                      height={11}
                      rx={2}
                      fill="var(--vb-rust-ink)"
                      opacity={dimSeed ? 0.22 : 1}
                    />
                    <text
                      x={204 + seedW + 6}
                      y={baseY + 38}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fontWeight={700}
                      fill="var(--vb-rust-ink)"
                      opacity={dimSeed ? 0.38 : 1}
                    >
                      {`${row.provider === "OpenAI" ? "30m" : "5m"} write: $${(row.seedFuel / 100).toFixed(2)} (${row.seedFuel} fuel)`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </>
      ) : (
        <>
          <TufteStatStrip
            ariaLabel="$200/month subscription ceiling summary"
            items={[
              {
                label: "Highest $200 ceiling",
                value: "$11,726 / mo",
                detail: "Claude Ultra on claude-opus-5-5 (58.63x)",
              },
              {
                label: "Same-plan model spread",
                value: "4.77x",
                detail: "$11,726 Opus vs. $2,460 Fable on Claude Ultra",
              },
              {
                label: "Google Ultra spread",
                value: "3.00x",
                detail: "$10,436 Neon vs. $3,477 Carbon",
              },
              {
                label: "Silent Nov 26 re-meter",
                value: "-25%",
                detail: "ChatGPT Pro 200 Sol cut $5,980 to $4,484",
              },
            ]}
          />

          <div className="vb-scroll">
            <svg
              viewBox="0 0 700 286"
              role="img"
              aria-label="Zero-baseline bar chart of SemiAnalysis December 3, 2026 full-utilization monthly API ceilings across $200 subscriptions, from $2,460 to $11,726."
            >
              <SvgMonoText
                x={8}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="var(--vb-muted)"
              >
                $200/mo tier &amp; model
              </SvgMonoText>
              <SvgMonoText
                x={230}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="var(--vb-muted)"
              >
                Monthly full-use API ceiling ($0 to $12,000 scale)
              </SvgMonoText>

              {[0, 3000, 6000, 9000, 12000].map((tick) => {
                const x = 230 + (tick / 12000) * 320;
                return (
                  <g key={tick}>
                    <line
                      x1={x}
                      y1={24}
                      x2={x}
                      y2={254}
                      stroke={
                        tick === 0
                          ? "var(--vb-border-strong)"
                          : "var(--vb-hairline)"
                      }
                      strokeWidth={1}
                    />
                    <SvgMonoText
                      x={x}
                      y={270}
                      fontSize={9.5}
                      fill="var(--vb-muted)"
                      textAnchor="middle"
                    >
                      {`$${(tick / 1000).toFixed(0)}k`}
                    </SvgMonoText>
                  </g>
                );
              })}

              {CEILING_ROWS.map((row, idx) => {
                const y = 34 + idx * 37;
                const barW = (row.monthlyApiUsd / 12000) * 320;
                return (
                  <g key={row.id}>
                    <text
                      x={8}
                      y={y + 11}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={700}
                      fill="var(--vb-ink)"
                    >
                      {row.plan}
                    </text>
                    <text
                      x={8}
                      y={y + 24}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fill="var(--vb-muted)"
                    >
                      {row.model}
                    </text>
                    <rect
                      x={230}
                      y={y + 5}
                      width={barW}
                      height={16}
                      rx={2}
                      fill={row.multiple >= 40 ? "var(--vb-teal-ink)" : "var(--vb-muted)"}
                    />
                    <text
                      x={230 + barW + 7}
                      y={y + 17}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10}
                      fontWeight={700}
                      fill="var(--vb-ink)"
                    >
                      {`$${row.monthlyApiUsd.toLocaleString()} (${row.multiple.toFixed(1)}x)`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </>
      )}
    </TufteFigure>
  );
}

/* ==========================================================================
   Figure 3: QuotaForecastStatesFigure
   Interactive horizon & P10-P90 pace-cone plot across all 3 runway states.
   ========================================================================== */

type ForecastStateId = "hours-range" | "reset-first" | "unavailable";

interface SpanSegment {
  readonly t0: number;
  readonly t1: number;
  readonly u0: number;
  readonly u1: number;
}

interface ForecastScenarioSpec {
  readonly remainingPct: number;
  readonly spansCount: number;
  readonly macCopy: string;
  readonly guardExplanation: string;
  readonly highHours: number | null;
  readonly historySegments: readonly SpanSegment[];
  readonly medianHours: number | null;
  readonly tuiCopy: string;
  readonly resetHours: number;
  readonly usedPct: number;
  readonly lowHours: number | null;
  readonly chipLabel: string;
  readonly coverageLabel: string;
  readonly id: ForecastStateId;
  readonly heldOutCount: number;
}

const FORECAST_SCENARIOS: readonly ForecastScenarioSpec[] = [
  {
    id: "hours-range",
    chipLabel: "State 1 · Hours range (1 to 4.5h)",
    usedPct: 82,
    remainingPct: 18,
    resetHours: 21.5,
    spansCount: 8,
    heldOutCount: 5,
    coverageLabel: "80% (>= 60% required)",
    lowHours: 1.0,
    medianHours: 2.2,
    highHours: 4.5,
    macCopy: "Trail · Weekly quota had 1–4.5h left at the last observed pace.",
    tuiCopy: "weekly meter · 1.0–4.5h at recent pace",
    guardExplanation:
      "Eight >= 2pp drawdown spans across the rolling 28-day plan history pass walk-forward calibration. At 82% used, fast burn (P90) hits 100% in 1.0h and light burn (P10) hits 100% in 4.5h.",
    historySegments: [
      { t0: -6.0, u0: 44, t1: -4.6, u1: 52 },
      { t0: -4.6, u0: 52, t1: -3.2, u1: 60 },
      { t0: -3.2, u0: 60, t1: -1.7, u1: 73 },
      { t0: -1.7, u0: 73, t1: 0.0, u1: 82 },
    ],
  },
  {
    id: "reset-first",
    chipLabel: "State 2 · Reset before exhaustion",
    usedPct: 38,
    remainingPct: 62,
    resetHours: 1.0,
    spansCount: 7,
    heldOutCount: 4,
    coverageLabel: "75% (>= 60% required)",
    lowHours: 1.4,
    medianHours: 2.6,
    highHours: 4.8,
    macCopy: "Trail · Primary quota should reset before it runs out.",
    tuiCopy: "primary meter resets before projected exhaustion",
    guardExplanation:
      "Even at the fastest observed pace (P90 = 1.4h to exhaustion), the window reaches its +1.0h reset timer first at roughly 82% used and drops back to 0%.",
    historySegments: [
      { t0: -4.5, u0: 4, t1: -3.1, u1: 14 },
      { t0: -3.1, u0: 14, t1: -1.6, u1: 25 },
      { t0: -1.6, u0: 25, t1: 0.0, u1: 38 },
    ],
  },
  {
    id: "unavailable",
    chipLabel: "State 3 · Estimate unavailable",
    usedPct: 14,
    remainingPct: 86,
    resetHours: 18.0,
    spansCount: 2,
    heldOutCount: 0,
    coverageLabel: "n/a (< 3 spans)",
    lowHours: null,
    medianHours: null,
    highHours: null,
    macCopy: "Trail estimate unavailable",
    tuiCopy: "runway unknown",
    guardExplanation:
      "Fewer than three >= 2 percentage-point spans exist in the rolling 28-day plan history (or the latest meter reading is older than 15 minutes), so Trail withholds a guess.",
    historySegments: [
      { t0: -4.2, u0: 6, t1: -2.0, u1: 10 },
      { t0: -2.0, u0: 10, t1: 0.0, u1: 14 },
    ],
  },
];

export function QuotaForecastStatesFigure() {
  const [stateId, setStateId] = useState<ForecastStateId>("hours-range");
  const scenario =
    FORECAST_SCENARIOS.find((item) => item.id === stateId) ??
    FORECAST_SCENARIOS[0]!;

  const xForHour = (h: number) => 56 + ((h + 6) / 30) * 600;
  const yForUsed = (pct: number) => 186 - (pct / 100) * 160;

  const nowX = xForHour(0);
  const nowY = yForUsed(scenario.usedPct);
  const resetX = xForHour(scenario.resetHours);

  return (
    <TufteFigure
      id="fig-quota-forecast-states"
      kicker="Figure 3 · Calibrated pace cone & runway states"
      title="Converting a 0 to 100% meter into remaining hours of work"
      subtitle="Select a state to inspect observed >= 2 percentage-point drawdown spans (t < 0h) and the projected P10 to P90 exhaustion cone against the next reset."
      readingValue={`${scenario.usedPct}% used`}
      readingLabel={`Resets in +${scenario.resetHours}h · ${scenario.spansCount} spans`}
      controls={
        <>
          {FORECAST_SCENARIOS.map((item) => (
            <TufteChip
              key={item.id}
              active={item.id === scenario.id}
              onClick={() => setStateId(item.id)}
            >
              {item.chipLabel}
            </TufteChip>
          ))}
        </>
      }
      caption={
        <>
          <strong>Calibration rules:</strong> <code>trail forecast</code> groups
          28-day meter readings into spans of at least 2 percentage points and
          requires at least three spans before projecting a P10 to P90 runway
          band. Stale readings (older than 15 minutes in Vapor.app{" "}
          or 1 hour in Vapor Trail) report an unknown runway rather than
          extrapolating.
        </>
      }
    >
      <div className="vb-scroll" style={{ marginBottom: 14 }}>
        <svg
          viewBox="0 0 680 218"
          role="img"
          aria-label={`Quota drawdown horizon plot on locked -6h to +24h and 0% to 100% axes for ${scenario.chipLabel}, showing ${scenario.macCopy}`}
        >
          {[0, 50, 100].map((pct) => {
            const y = yForUsed(pct);
            return (
              <g key={pct}>
                <line
                  x1={56}
                  y1={y}
                  x2={656}
                  y2={y}
                  stroke={
                    pct === 100
                      ? "var(--vb-range-rust)"
                      : pct === 0
                        ? "var(--vb-border-strong)"
                        : "var(--vb-hairline)"
                  }
                  strokeDasharray={pct === 100 ? "4 3" : undefined}
                />
                <SvgMonoText
                  x={48}
                  y={y + 4}
                  fontSize={9.5}
                  fontWeight={pct === 100 ? 700 : 400}
                  fill={pct === 100 ? "var(--vb-rust-ink)" : "var(--vb-muted)"}
                  textAnchor="end"
                >
                  {`${pct}%`}
                </SvgMonoText>
              </g>
            );
          })}

          <SvgMonoText x={62} y={20} fontSize={9.5} fontWeight={700} fill="var(--vb-rust-ink)">
            100% quota exhaustion ceiling
          </SvgMonoText>

          {[-6, 0, 6, 12, 18, 24].map((h) => {
            const x = xForHour(h);
            return (
              <g key={h}>
                <line
                  x1={x}
                  y1={26}
                  x2={x}
                  y2={186}
                  stroke={
                    h === 0 ? "var(--vb-border-strong)" : "var(--vb-track)"
                  }
                />
                <SvgMonoText
                  x={x}
                  y={204}
                  fontSize={9.5}
                  fontWeight={h === 0 ? 700 : 400}
                  fill={h === 0 ? "var(--vb-ink)" : "var(--vb-muted)"}
                  textAnchor="middle"
                >
                  {h === 0 ? "Now (0h)" : h > 0 ? `+${h}h` : `${h}h`}
                </SvgMonoText>
              </g>
            );
          })}

          <rect
            x={56}
            y={26}
            width={nowX - 56}
            height={160}
            fill="var(--vb-surface)"
          />

          {scenario.historySegments.map((seg, idx) => (
            <g key={idx}>
              <line
                x1={xForHour(seg.t0)}
                y1={yForUsed(seg.u0)}
                x2={xForHour(seg.t1)}
                y2={yForUsed(seg.u1)}
                stroke="var(--vb-ink)"
                strokeWidth={2}
              />
              <circle
                cx={xForHour(seg.t0)}
                cy={yForUsed(seg.u0)}
                r={3}
                fill="var(--vb-ink)"
              />
            </g>
          ))}

          <line
            x1={resetX}
            y1={26}
            x2={resetX}
            y2={186}
            stroke="var(--vb-teal-ink)"
            strokeWidth={2}
            strokeDasharray="5 3"
          />
          <SvgMonoText
            x={scenario.resetHours > 19 ? resetX - 6 : resetX + 6}
            y={42}
            fontSize={9.5}
            fontWeight={700}
            fill="var(--vb-teal-ink)"
            textAnchor={scenario.resetHours > 19 ? "end" : "start"}
          >
            {`Reset (+${scenario.resetHours}h)`}
          </SvgMonoText>

          {scenario.id === "hours-range" &&
            scenario.lowHours !== null &&
            scenario.highHours !== null &&
            scenario.medianHours !== null && (
              <g>
                <polygon
                  points={`${nowX},${nowY} ${xForHour(scenario.lowHours)},${yForUsed(100)} ${xForHour(scenario.highHours)},${yForUsed(100)}`}
                  fill="var(--vb-tint-rust)"
                  stroke="var(--vb-range-rust)"
                  strokeWidth={1}
                />
                <line
                  x1={nowX}
                  y1={nowY}
                  x2={xForHour(scenario.medianHours)}
                  y2={yForUsed(100)}
                  stroke="var(--vb-rust-ink)"
                  strokeWidth={2}
                />
                <line
                  x1={xForHour(scenario.lowHours)}
                  y1={yForUsed(100)}
                  x2={xForHour(scenario.highHours)}
                  y2={yForUsed(100)}
                  stroke="var(--vb-rust-ink)"
                  strokeWidth={3.5}
                />
                <SvgMonoText
                  x={xForHour(scenario.highHours) + 8}
                  y={yForUsed(96)}
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--vb-rust-ink)"
                >
                  P90 to P10 hits 100% in 1.0 to 4.5h
                </SvgMonoText>
              </g>
            )}

          {scenario.id === "reset-first" &&
            scenario.lowHours !== null &&
            scenario.highHours !== null &&
            scenario.medianHours !== null &&
            (() => {
              const fastUsedAtReset =
                scenario.usedPct +
                (scenario.remainingPct / scenario.lowHours) *
                  scenario.resetHours;
              const slowUsedAtReset =
                scenario.usedPct +
                (scenario.remainingPct / scenario.highHours) *
                  scenario.resetHours;
              const medUsedAtReset =
                scenario.usedPct +
                (scenario.remainingPct / scenario.medianHours) *
                  scenario.resetHours;
              return (
                <g>
                  <polygon
                    points={`${nowX},${nowY} ${resetX},${yForUsed(fastUsedAtReset)} ${resetX},${yForUsed(slowUsedAtReset)}`}
                    fill="var(--vb-tint-teal)"
                    stroke="var(--vb-range-teal)"
                    strokeWidth={1}
                  />
                  <line
                    x1={nowX}
                    y1={nowY}
                    x2={resetX}
                    y2={yForUsed(medUsedAtReset)}
                    stroke="var(--vb-teal-ink)"
                    strokeWidth={2}
                  />
                  <line
                    x1={resetX}
                    y1={yForUsed(medUsedAtReset)}
                    x2={resetX}
                    y2={yForUsed(0)}
                    stroke="var(--vb-teal-ink)"
                    strokeWidth={2}
                  />
                  <circle
                    cx={resetX}
                    cy={yForUsed(0)}
                    r={3.5}
                    fill="var(--vb-teal-ink)"
                  />
                  <SvgMonoText
                    x={resetX + 8}
                    y={yForUsed(fastUsedAtReset) + 4}
                    fontSize={10}
                    fontWeight={700}
                    fill="var(--vb-teal-ink)"
                  >
                    Fast bound reaches +1.0h reset at 82% used, then resets to 0%
                  </SvgMonoText>
                </g>
              );
            })()}

          {scenario.id === "unavailable" && (
            <g>
              <rect
                x={nowX + 14}
                y={114}
                width={318}
                height={42}
                rx={4}
                fill="var(--vb-surface-elevated)"
                stroke="var(--vb-border-strong)"
              />
              <SvgMonoText
                x={nowX + 24}
                y={132}
                fontSize={10}
                fontWeight={700}
                fill="var(--vb-ink)"
              >
                No cone drawn: only 2 spans &gt;= 2pp
              </SvgMonoText>
              <SvgMonoText
                x={nowX + 24}
                y={147}
                fontSize={9.5}
                fill="var(--vb-muted)"
              >
                Requires &gt;= 3 spans and a fresh meter (&lt;= 15m)
              </SvgMonoText>
            </g>
          )}

          <circle
            cx={nowX}
            cy={nowY}
            r={4.5}
            fill="var(--vb-rust-ink)"
            stroke="var(--vb-surface-elevated)"
            strokeWidth={1.5}
          />
          <SvgMonoText
            x={nowX - 8}
            y={nowY - 8}
            fontSize={9.5}
            fontWeight={700}
            fill="var(--vb-ink)"
            textAnchor="end"
          >
            {`${scenario.usedPct}%`}
          </SvgMonoText>
        </svg>
      </div>

      <div className="vb-state-readout">
        <div className="vb-detail-card">
          <div className="vb-fig-kicker">Rendered status in Vapor</div>
          <div style={{ marginTop: 8, marginBottom: 10 }}>
            <div
              style={{
                fontSize: "10.5px",
                fontWeight: 700,
                color: "var(--vb-muted)",
                marginBottom: 3,
              }}
            >
              Vapor.app account row:
            </div>
            <code
              style={{
                display: "block",
                padding: "7px 10px",
                borderRadius: 5,
                background: "var(--vb-surface)",
                border: "1px solid var(--vb-border-strong)",
                fontSize: "11.5px",
                fontWeight: 600,
                overflowWrap: "anywhere",
              }}
            >
              {scenario.macCopy}
            </code>
          </div>
          <div>
            <div
              style={{
                fontSize: "10.5px",
                fontWeight: 700,
                color: "var(--vb-muted)",
                marginBottom: 3,
              }}
            >
              vapor tui pool table:
            </div>
            <code
              style={{
                display: "block",
                padding: "7px 10px",
                borderRadius: 5,
                background: "var(--code-surface)",
                color: "var(--vb-code-ink)",
                fontSize: "11.5px",
                overflowWrap: "anywhere",
              }}
            >
              {scenario.tuiCopy}
            </code>
          </div>
        </div>

        <div className="vb-detail-card">
          <div className="vb-fig-kicker">Walk-forward pace check</div>
          <p style={{ marginTop: 6 }}>{scenario.guardExplanation}</p>
          <dl className="vb-kv-grid" style={{ marginBottom: 0 }}>
            <div>
              <dt>Observed &gt;= 2pp spans</dt>
              <dd>
                {scenario.spansCount} spans ({scenario.heldOutCount} held out)
              </dd>
            </div>
            <div>
              <dt>Held-out P10 to P90 coverage</dt>
              <dd>{scenario.coverageLabel}</dd>
            </div>
          </dl>
        </div>
      </div>
    </TufteFigure>
  );
}
