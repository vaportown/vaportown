// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CodeBlock } from "./CodeBlock";
import {
  CODING_MODELS,
  COMPARISON_SNAPSHOT_DATE,
  COMPARISON_SOURCES,
  HARNESS_META,
  computeCostFrontier,
  computeWarmTurnUsd,
  filterAndSortModels,
  formatApiPerM,
  formatPct,
  formatShortUsd,
  formatTokenCount,
  formatWarmTurnUsd,
  metricCostUsd,
  type CodingHarnessId,
  type CodingModelRecord,
  type ComparisonCostMetric,
  type ComparisonSortKey,
  type HarnessFilterId,
} from "../data/model-comparison";

const CHART_W = 720;
const CHART_H = 340;
const PAD_LEFT = 56;
const PAD_RIGHT = 28;
const PAD_TOP = 24;
const PAD_BOTTOM = 48;
const PLOT_W = CHART_W - PAD_LEFT - PAD_RIGHT;
const PLOT_H = CHART_H - PAD_TOP - PAD_BOTTOM;

const Y_MAX = 75;
const Y_TICKS = [0, 25, 50, 75] as const;

const X_SPEC: Record<
  ComparisonCostMetric,
  {
    readonly min: number;
    readonly max: number;
    readonly ticks: readonly number[];
    readonly axisLabel: string;
    readonly buttonLabel: string;
  }
> = {
  benchmark: {
    min: 0.16,
    max: 70,
    ticks: [0.2, 0.5, 1, 2, 5, 10, 20, 50],
    axisLabel: "Mean Terminal-Bench API spend per problem (USD, log scale)",
    buttonLabel: "Terminal-Bench cost",
  },
  warmTurn: {
    min: 0.0018,
    max: 0.25,
    ticks: [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2],
    axisLabel: "Warm follow-up turn (100k input @ 90% cache + 1k output, USD, log scale)",
    buttonLabel: "Warm turn (90% cache)",
  },
};

const HARNESS_FILTERS: readonly { readonly id: HarnessFilterId; readonly label: string }[] = [
  { id: "all", label: "All harnesses" },
  { id: "claude-code", label: "Claude Code" },
  { id: "codex", label: "Codex" },
  { id: "antigravity", label: "Antigravity" },
];

const SORT_OPTIONS: readonly { readonly id: ComparisonSortKey; readonly label: string }[] = [
  { id: "score", label: "Score (high to low)" },
  { id: "benchmarkCost", label: "Problem cost (low to high)" },
  { id: "warmTurnCost", label: "Warm turn (low to high)" },
];

function xOf(cost: number, metric: ComparisonCostMetric): number {
  const { min, max } = X_SPEC[metric];
  const clamped = Math.max(min, Math.min(max, cost));
  const ratio = (Math.log10(clamped) - Math.log10(min)) / (Math.log10(max) - Math.log10(min));
  return PAD_LEFT + ratio * PLOT_W;
}

function yOf(scorePct: number): number {
  const clamped = Math.max(0, Math.min(Y_MAX, scorePct));
  return PAD_TOP + PLOT_H * (1 - clamped / Y_MAX);
}

function formatTickUsd(value: number): string {
  if (value < 0.01) return `$${value.toFixed(3)}`;
  if (value < 1) return `$${value.toFixed(2)}`;
  return `$${value}`;
}

function HarnessGlyph({
  harnessId,
  cx,
  cy,
  r,
  selected,
}: {
  readonly harnessId: CodingHarnessId;
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly selected: boolean;
}) {
  const color = HARNESS_META[harnessId].token;
  const stroke = selected ? "var(--ink-dark)" : "var(--paper)";
  const strokeWidth = selected ? 2.2 : 1.4;
  const shape = HARNESS_META[harnessId].shape;
  if (shape === "square") {
    return (
      <rect
        x={cx - r}
        y={cy - r}
        width={r * 2}
        height={r * 2}
        rx={1.5}
        fill={color}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    );
  }
  if (shape === "diamond") {
    const d = r * 1.25;
    return (
      <polygon
        points={`${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`}
        fill={color}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    );
  }
  return (
    <circle
      cx={cx}
      cy={cy}
      r={r}
      fill={color}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

interface PlacedLabel {
  readonly slug: string;
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "end";
}

function placeChartLabels(
  candidates: readonly { readonly model: CodingModelRecord; readonly cx: number; readonly cy: number }[],
  allPoints: readonly { readonly model: CodingModelRecord; readonly cx: number; readonly cy: number }[],
  metric: ComparisonCostMetric,
): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  const sorted = [...candidates].sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  for (const item of sorted) {
    const [dxHint, dyHint] = item.model.labelOffset;
    const width = item.model.shortLabel.length * 6.8 + 8;
    const defaultLeft =
      metric === "benchmark"
        ? dxHint < 0 || item.cx > PAD_LEFT + PLOT_W * 0.72
        : item.cx > PAD_LEFT + PLOT_W * 0.62;
    const proposals: readonly (readonly [boolean, number])[] = [
      [defaultLeft, metric === "benchmark" ? dyHint : -10],
      [defaultLeft, 15],
      [!defaultLeft, -10],
      [!defaultLeft, 15],
      [defaultLeft, -22],
      [defaultLeft, 26],
      [!defaultLeft, -22],
      [!defaultLeft, 26],
    ];
    let best: { x: number; y: number; anchor: "start" | "end"; penalty: number } | null = null;
    for (const [left, dy] of proposals) {
      const anchor: "start" | "end" = left ? "end" : "start";
      const x = left ? item.cx - 11 : item.cx + 11;
      const x0 = left ? x - width : x;
      const x1 = left ? x : x + width;
      const y = Math.max(PAD_TOP + 12, Math.min(PAD_TOP + PLOT_H - 6, item.cy + dy));
      let penalty = 0;
      if (x0 < PAD_LEFT + 2 || x1 > CHART_W - 6) penalty += 100;
      for (const other of placed) {
        const ow = other.text.length * 6.8 + 8;
        const ox0 = other.anchor === "end" ? other.x - ow : other.x;
        const ox1 = other.anchor === "end" ? other.x : other.x + ow;
        if (Math.abs(other.y - y) < 15 && x0 < ox1 + 4 && x1 + 4 > ox0) penalty += 40;
      }
      for (const pt of allPoints) {
        if (pt.model.slug === item.model.slug) continue;
        if (pt.cx >= x0 - 9 && pt.cx <= x1 + 9 && pt.cy >= y - 15 && pt.cy <= y + 9) penalty += 25;
      }
      if (!best || penalty < best.penalty) {
        best = { x, y, anchor, penalty };
        if (penalty === 0) break;
      }
    }
    placed.push({
      slug: item.model.slug,
      text: item.model.shortLabel,
      x: best!.x,
      y: best!.y,
      anchor: best!.anchor,
    });
  }
  return placed;
}

export function ModelsComparisonExplorer() {
  const [harness, setHarness] = useState<HarnessFilterId>("all");
  const [metric, setMetric] = useState<ComparisonCostMetric>("benchmark");
  const [sortBy, setSortBy] = useState<ComparisonSortKey>("score");
  const [selectedSlug, setSelectedSlug] = useState<string>("gpt-6-3-astra");

  const visibleModels = useMemo(
    () => filterAndSortModels(harness, sortBy),
    [harness, sortBy],
  );
  const frontier = useMemo(
    () => computeCostFrontier(visibleModels, metric),
    [visibleModels, metric],
  );
  const frontierSlugs = useMemo(
    () => new Set(frontier.map((m) => m.slug)),
    [frontier],
  );

  const selectedModel =
    visibleModels.find((m) => m.slug === selectedSlug) ??
    visibleModels[0] ??
    CODING_MODELS[0]!;

  const plotted = useMemo(
    () =>
      visibleModels.map((model) => {
        const cost = metricCostUsd(model, metric);
        return {
          model,
          cost,
          cx: xOf(cost, metric),
          cy: yOf(model.terminalBenchPct),
          onFrontier: frontierSlugs.has(model.slug),
        };
      }),
    [visibleModels, metric, frontierSlugs],
  );

  const frontierPointsAttr = useMemo(
    () =>
      frontier
        .map((m) => `${xOf(metricCostUsd(m, metric), metric).toFixed(1)},${yOf(m.terminalBenchPct).toFixed(1)}`)
        .join(" "),
    [frontier, metric],
  );

  const labels = useMemo(() => {
    const labeledPoints = plotted.filter(
      (p) => p.onFrontier || p.model.slug === selectedModel.slug,
    );
    return placeChartLabels(labeledPoints, plotted, metric);
  }, [plotted, selectedModel.slug, metric]);

  const orderedPoints = useMemo(() => {
    const rank = (p: (typeof plotted)[number]) =>
      p.model.slug === selectedModel.slug ? 2 : p.onFrontier ? 1 : 0;
    return [...plotted].sort((a, b) => rank(a) - rank(b));
  }, [plotted, selectedModel.slug]);

  const xSpec = X_SPEC[metric];
  const selectedWarmUsd = computeWarmTurnUsd(selectedModel);
  const selectedOnFrontier = frontierSlugs.has(selectedModel.slug);

  return (
    <div className="vt-models-explorer">
      <div className="vt-control-bar">
        <div className="vt-control-group" role="group" aria-label="Filter by harness">
          {HARNESS_FILTERS.map((opt) => {
            const count =
              opt.id === "all"
                ? CODING_MODELS.length
                : CODING_MODELS.filter((m) => m.harnessId === opt.id).length;
            const active = harness === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className="vt-chip"
                aria-pressed={active}
                onClick={() => {
                  setHarness(opt.id);
                  if (opt.id !== "all") {
                    const firstInHarness = CODING_MODELS.find((m) => m.harnessId === opt.id);
                    if (firstInHarness) setSelectedSlug(firstInHarness.slug);
                  }
                }}
              >
                {opt.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="vt-control-group" role="group" aria-label="Chart cost metric">
          {(["benchmark", "warmTurn"] as const).map((id) => (
            <button
              key={id}
              type="button"
              className="vt-chip"
              aria-pressed={metric === id}
              onClick={() => setMetric(id)}
            >
              {X_SPEC[id].buttonLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="vt-chart-shell">
        <figure className="vt-chart-card">
          <div className="vt-chart-legend" aria-label="Chart key">
            {(["claude-code", "codex", "antigravity"] as const).map((id) => (
              <span key={id} className="vt-legend-item">
                <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden="true">
                  <HarnessGlyph harnessId={id} cx={7} cy={7} r={4.5} selected={false} />
                </svg>
                <span>{HARNESS_META[id].label}</span>
              </span>
            ))}
            <span className="vt-legend-item">
              <svg width={20} height={12} viewBox="0 0 20 12" aria-hidden="true">
                <line
                  x1={1}
                  y1={6}
                  x2={19}
                  y2={6}
                  stroke="var(--ink-dark-muted)"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                />
              </svg>
              <span>Cost frontier</span>
            </span>
          </div>

          <svg
            className="vt-chart-svg"
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            role="img"
            aria-label={`Scatter plot of Terminal-Bench pass rate against ${xSpec.axisLabel} for ${visibleModels.length} coding models.`}
          >
            {Y_TICKS.map((tick) => {
              const y = yOf(tick);
              return (
                <g key={`y-${tick}`}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={PAD_LEFT + PLOT_W}
                    y2={y}
                    stroke="var(--rule-on-light)"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD_LEFT - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize={11}
                    fill="var(--ink-dark-muted)"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {xSpec.ticks.map((tick) => {
              const x = xOf(tick, metric);
              return (
                <g key={`x-${tick}`}>
                  <line
                    x1={x}
                    y1={PAD_TOP}
                    x2={x}
                    y2={PAD_TOP + PLOT_H}
                    stroke="var(--rule-on-light)"
                    strokeWidth={1}
                    strokeDasharray="2 4"
                  />
                  <text
                    x={x}
                    y={PAD_TOP + PLOT_H + 18}
                    textAnchor="middle"
                    fontSize={11}
                    fill="var(--ink-dark-muted)"
                  >
                    {formatTickUsd(tick)}
                  </text>
                </g>
              );
            })}

            <line
              x1={PAD_LEFT}
              y1={PAD_TOP + PLOT_H}
              x2={PAD_LEFT + PLOT_W}
              y2={PAD_TOP + PLOT_H}
              stroke="var(--ink-dark-muted)"
              strokeWidth={1}
            />
            <line
              x1={PAD_LEFT}
              y1={PAD_TOP}
              x2={PAD_LEFT}
              y2={PAD_TOP + PLOT_H}
              stroke="var(--ink-dark-muted)"
              strokeWidth={1}
            />

            <text
              x={PAD_LEFT + PLOT_W / 2}
              y={CHART_H - 8}
              textAnchor="middle"
              fontSize={11}
              fill="var(--ink-dark-muted)"
            >
              {xSpec.axisLabel}
            </text>
            <text
              x={14}
              y={PAD_TOP + PLOT_H / 2}
              textAnchor="middle"
              fontSize={11}
              fill="var(--ink-dark-muted)"
              transform={`rotate(-90 14 ${PAD_TOP + PLOT_H / 2})`}
            >
              Terminal-Bench pass rate
            </text>

            {frontier.length >= 2 && (
              <polyline
                fill="none"
                stroke="var(--ink-dark-muted)"
                strokeWidth={1.6}
                strokeDasharray="5 4"
                points={frontierPointsAttr}
              />
            )}

            {labels.map((label) => {
              const isSelected = label.slug === selectedModel.slug;
              return (
                <text
                  key={`label-${label.slug}`}
                  x={label.x}
                  y={label.y}
                  textAnchor={label.anchor}
                  fontSize={11}
                  fontWeight={isSelected ? 700 : 500}
                  fill={isSelected ? "var(--ink-dark)" : "var(--ink-dark-muted)"}
                  stroke="var(--light)"
                  strokeWidth={3.5}
                  strokeLinejoin="round"
                  style={{ paintOrder: "stroke" }}
                >
                  {label.text}
                </text>
              );
            })}

            {orderedPoints.map(({ model, cost, cx, cy, onFrontier }) => {
              const isSelected = model.slug === selectedModel.slug;
              const radius = isSelected ? 7 : onFrontier ? 6 : 5;
              return (
                <g
                  key={model.slug}
                  className="vt-chart-point"
                  onClick={() => setSelectedSlug(model.slug)}
                >
                  <title>
                    {`${model.name} · ${model.harnessLabel} · ${formatPct(model.terminalBenchPct)} Terminal-Bench · ${formatShortUsd(cost)}`}
                  </title>
                  {onFrontier && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius + 4}
                      fill="none"
                      stroke={HARNESS_META[model.harnessId].token}
                      strokeWidth={1.2}
                      opacity={0.7}
                    />
                  )}
                  <circle cx={cx} cy={cy} r={14} fill="transparent" />
                  <HarnessGlyph
                    harnessId={model.harnessId}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    selected={isSelected}
                  />
                </g>
              );
            })}
          </svg>
          <figcaption className="vt-chart-caption">
            Snapshot {COMPARISON_SNAPSHOT_DATE} from Terminal-Bench submissions (66 problems, 330
            trials). Select any marker or table row to inspect launch flags and API rates.
          </figcaption>
        </figure>

        <aside className="vt-card vt-model-readout" aria-live="polite" aria-label="Selected model summary">
          <div className="vt-field" style={{ marginBottom: 4 }}>
            <label htmlFor="vt-inspect-model" className="eyebrow-quiet">
              Inspect model ({visibleModels.length} in view)
            </label>
            <select
              id="vt-inspect-model"
              className="vt-select"
              value={selectedModel.slug}
              onChange={(e) => setSelectedSlug(e.target.value)}
            >
              {visibleModels.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.name} ({m.harnessLabel} · {formatPct(m.terminalBenchPct)})
                </option>
              ))}
            </select>
          </div>

          <div className="vt-readout-head">
            <span className="eyebrow-quiet">
              {selectedModel.harnessLabel} · Released {selectedModel.releaseDate}
            </span>
            {selectedOnFrontier && <span className="vt-frontier-tag">Cost frontier</span>}
          </div>
          <h3 className="vt-readout-title">{selectedModel.name}</h3>

          <dl className="vt-readout-stats">
            <div>
              <dt>Terminal-Bench</dt>
              <dd>
                {formatPct(selectedModel.terminalBenchPct)} (±{selectedModel.terminalBenchCi95.toFixed(1)})
              </dd>
              <dd className="vt-readout-sub">
                v{selectedModel.terminalBenchVersion} · {selectedModel.terminalBenchEffort} effort ·{" "}
                {selectedModel.terminalBenchTrials} trials
              </dd>
            </div>
            <div>
              <dt>Mean problem spend</dt>
              <dd>{formatShortUsd(selectedModel.costPerProblemUsd)}</dd>
              <dd className="vt-readout-sub">
                {formatTokenCount(selectedModel.outputTokensPerProblem)} output tokens
              </dd>
            </div>
            <div>
              <dt>Warm follow-up turn</dt>
              <dd>{formatWarmTurnUsd(selectedWarmUsd)}</dd>
              <dd className="vt-readout-sub">100k input at 90% cache + 1k output</dd>
            </div>
            <div>
              <dt>API per 1M tokens</dt>
              <dd>
                {formatApiPerM(selectedModel.inputUsdPerM)}/{formatApiPerM(selectedModel.cacheReadUsdPerM)}/
                {formatApiPerM(selectedModel.outputUsdPerM)}
              </dd>
              <dd className="vt-readout-sub">
                Fresh / cache read / output · {formatTokenCount(selectedModel.maxInputTokens)} context
              </dd>
            </div>
          </dl>

          <p className="vt-readout-plan">
            <strong>Subscription:</strong> {selectedModel.planNote}.
            {selectedModel.mirrorCodePct !== null && (
              <>
                {" "}
                <strong>MirrorCode:</strong> {formatPct(selectedModel.mirrorCodePct)}.
              </>
            )}
          </p>

          {selectedModel.cliCommand && selectedModel.vaporCommand ? (
            <CodeBlock
              title="Launch command"
              lang="bash"
              code={`${selectedModel.cliCommand}\n${selectedModel.vaporCommand}`}
            />
          ) : (
            <p className="vt-readout-plan">
              Run <code>agy models</code> to verify model availability on your sign-in.
            </p>
          )}

          <div className="vt-readout-links">
            <Link
              to="/models/$slug"
              params={{ slug: selectedModel.pricingGuideSlug }}
              className="sl-link"
            >
              Read pricing guide
            </Link>
            <a
              href={selectedModel.aichartsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="sl-link"
            >
              Inspect on aicharts
            </a>
            <a
              href={selectedModel.terminalBenchSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="sl-link"
            >
              Terminal-Bench run
            </a>
          </div>
        </aside>
      </div>

      <div className="vt-table-toolbar">
        <span className="eyebrow-quiet">
          Showing {visibleModels.length} of {CODING_MODELS.length} models · {frontier.length} on{" "}
          {metric === "benchmark" ? "problem-cost" : "warm-turn"} frontier
        </span>
        <div className="vt-control-group" role="group" aria-label="Sort models table">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="vt-chip"
              aria-pressed={sortBy === opt.id}
              onClick={() => setSortBy(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="doc-table-wrap">
        <table className="doc-table cmp-table">
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Harness</th>
              <th scope="col">Terminal-Bench</th>
              <th scope="col">Cost per problem</th>
              <th scope="col">Warm turn</th>
              <th scope="col">API per 1M</th>
              <th scope="col">CLI model flag</th>
            </tr>
          </thead>
          <tbody>
            {visibleModels.map((model) => {
              const isSelected = model.slug === selectedModel.slug;
              const onFrontier = frontierSlugs.has(model.slug);
              const warmUsd = computeWarmTurnUsd(model);
              return (
                <tr
                  key={model.slug}
                  className={isSelected ? "vt-row-selected" : undefined}
                  onClick={() => setSelectedSlug(model.slug)}
                >
                  <td data-label="Model">
                    <span className="vt-model-cell">
                      <button
                        type="button"
                        className="vt-row-select-btn"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSlug(model.slug)}
                      >
                        <strong>{model.name}</strong>
                      </button>
                      {onFrontier && <span className="vt-frontier-tag">Frontier</span>}
                    </span>
                  </td>
                  <td data-label="Harness">{model.harnessLabel}</td>
                  <td data-label="Terminal-Bench">
                    {formatPct(model.terminalBenchPct)}{" "}
                    <span className="vt-cell-sub">
                      (v{model.terminalBenchVersion}, {model.terminalBenchEffort})
                    </span>
                  </td>
                  <td data-label="Cost per problem">{formatShortUsd(model.costPerProblemUsd)}</td>
                  <td data-label="Warm turn">{formatWarmTurnUsd(warmUsd)}</td>
                  <td data-label="API per 1M" className="vt-nowrap">
                    {formatApiPerM(model.inputUsdPerM)}/{formatApiPerM(model.cacheReadUsdPerM)}/
                    {formatApiPerM(model.outputUsdPerM)}
                  </td>
                  <td data-label="CLI model flag" className="vt-cli-cell">
                    {model.cliCommand ? <code>{model.cliCommand}</code> : <>Run <code>agy models</code></>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="vt-methodology-note">
        Terminal-Bench runs use each provider&apos;s own coding agent and submission version (v4.0 or
        v4.1); subscription plans bill by allowance window rather than per API token. Sources:{" "}
        {COMPARISON_SOURCES.map(([label, href], index) => (
          <span key={href}>
            {index > 0 && " · "}
            <a href={href} target="_blank" rel="noopener noreferrer" className="sl-link">
              {label}
            </a>
          </span>
        ))}
        .
      </p>
    </div>
  );
}
