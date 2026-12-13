// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useRef, useState } from "react";
import { number } from "./essay";

export type VelocitySignalId = "tokens" | "lines" | "prs" | "prompts";

export interface VelocitySignalState {
  readonly tokens: boolean;
  readonly lines: boolean;
  readonly prs: boolean;
  readonly prompts: boolean;
}

export const ALL_VELOCITY_SIGNALS: VelocitySignalState = {
  tokens: true,
  lines: true,
  prs: true,
  prompts: true,
};

export interface VelocityComboBucket {
  readonly key: string;
  readonly axisLabel: string;
  readonly axisSubLabel?: string;
  readonly showAxisLabel?: boolean;
  readonly readoutLabel: string;
  readonly tokens: number;
  readonly lines: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly commits: number;
  readonly prs: number;
  readonly prompts: number;
  readonly fuelDollars?: number | null;
}

export interface VelocitySignalMeta {
  readonly id: VelocitySignalId;
  readonly label: string;
  readonly shortLabel: string;
  readonly kind: "bar" | "solid-line" | "dashed-line";
  readonly colorVar: string;
}

export const VELOCITY_SIGNALS: readonly VelocitySignalMeta[] = [
  { id: "tokens", label: "Tokens (Trail)", shortLabel: "Tokens", kind: "bar", colorVar: "var(--bv-sig-tokens)" },
  { id: "lines", label: "Changed lines", shortLabel: "Lines", kind: "bar", colorVar: "var(--bv-sig-lines)" },
  { id: "prs", label: "Commits", shortLabel: "Commits", kind: "solid-line", colorVar: "var(--bv-sig-prs)" },
  { id: "prompts", label: "Prompts", shortLabel: "Prompts", kind: "dashed-line", colorVar: "var(--bv-sig-prompts)" },
];

export function formatCompactCount(value: number): string {
  if (value >= 1_000_000_000) return `${Number((value / 1_000_000_000).toFixed(2))}B`;
  if (value >= 1_000_000) return `${Number((value / 1_000_000).toFixed(2))}M`;
  if (value >= 1_000) return `${Number((value / 1_000).toFixed(1))}K`;
  return number(value);
}

export function formatUsd(dollarsValue: number | null): string {
  if (dollarsValue === null) return "Not priced";
  if (dollarsValue > 0 && dollarsValue < 0.01) return "<$0.01";
  return `$${dollarsValue.toLocaleString("en-US", {
    minimumFractionDigits: dollarsValue < 10 ? 2 : 0,
    maximumFractionDigits: dollarsValue < 10 ? 2 : 0,
  })}`;
}

export function toggleVelocitySignal(
  current: VelocitySignalState,
  signal: VelocitySignalId,
): VelocitySignalState {
  const next = { ...current, [signal]: !current[signal] };
  if (!next.tokens && !next.lines && !next.prs && !next.prompts) {
    return ALL_VELOCITY_SIGNALS;
  }
  return next;
}

function plural(n: number, one: string, many: string): string {
  return `${number(n)} ${n === 1 ? one : many}`;
}

function SignalGlyph({ kind, colorVar }: { readonly kind: VelocitySignalMeta["kind"]; readonly colorVar: string }) {
  if (kind === "bar") {
    return (
      <svg className="bv-sig-glyph" viewBox="0 0 14 10" width="14" height="10" aria-hidden="true">
        <rect x="2" y="1" width="10" height="8" rx="1.5" fill={colorVar} />
      </svg>
    );
  }
  if (kind === "solid-line") {
    return (
      <svg className="bv-sig-glyph" viewBox="0 0 16 10" width="16" height="10" aria-hidden="true">
        <line x1="1" y1="5" x2="15" y2="5" stroke={colorVar} strokeWidth="2" />
        <circle cx="8" cy="5" r="3" fill={colorVar} stroke="var(--be-paper)" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg className="bv-sig-glyph" viewBox="0 0 16 10" width="16" height="10" aria-hidden="true">
      <line x1="1" y1="5" x2="15" y2="5" stroke={colorVar} strokeWidth="1.8" strokeDasharray="3 2" />
      <polygon points="8,1.5 11.5,5 8,8.5 4.5,5" fill={colorVar} stroke="var(--be-paper)" strokeWidth="1" />
    </svg>
  );
}

export function VelocitySignalToggles({
  signals,
  onToggle,
  ariaLabel = "Chart measures",
  compact = false,
}: {
  readonly signals: VelocitySignalState;
  readonly onToggle: (signal: VelocitySignalId) => void;
  readonly ariaLabel?: string;
  readonly compact?: boolean;
}) {
  return (
    <div className="bv-signal-toggles" role="group" aria-label={ariaLabel}>
      {VELOCITY_SIGNALS.map((sig) => (
        <button
          key={sig.id}
          type="button"
          className="bv-signal-btn"
          data-signal={sig.id}
          aria-pressed={signals[sig.id]}
          onClick={() => onToggle(sig.id)}
        >
          <SignalGlyph kind={sig.kind} colorVar={sig.colorVar} />
          <span className="bv-sig-label">{compact ? sig.shortLabel : sig.label}</span>
        </button>
      ))}
    </div>
  );
}

function defaultActiveIndex(
  buckets: readonly VelocityComboBucket[],
  signals: VelocitySignalState,
  maxTokens: number,
  maxLines: number,
  maxCommits: number,
  maxPrompts: number,
): number {
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < buckets.length; i += 1) {
    const b = buckets[i]!;
    const score =
      (signals.tokens && b.tokens > 0 ? b.tokens / maxTokens : 0) +
      (signals.lines && b.lines > 0 ? b.lines / maxLines : 0) +
      (signals.prs && b.commits > 0 ? b.commits / maxCommits : 0) +
      (signals.prompts && b.prompts > 0 ? b.prompts / maxPrompts : 0);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function isBucketQuietForSignals(
  bucket: VelocityComboBucket,
  signals: VelocitySignalState,
): boolean {
  return (
    (!signals.tokens || bucket.tokens === 0) &&
    (!signals.lines || bucket.lines === 0) &&
    (!signals.prs || bucket.commits === 0) &&
    (!signals.prompts || bucket.prompts === 0)
  );
}

function buildPolyline(points: readonly { readonly x: number; readonly y: number }[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

function formatBucketAriaLabel(bucket: VelocityComboBucket): string {
  return `${bucket.readoutLabel}: ${formatCompactCount(bucket.tokens)} tokens, ${formatCompactCount(bucket.lines)} changed lines, ${plural(bucket.commits, "commit", "commits")} (${plural(bucket.prs, "PR", "PRs")}), ${plural(bucket.prompts, "prompt", "prompts")}`;
}

export function VelocityComboChart({
  buckets,
  mode,
  signals,
  ariaLabel,
  defaultIndex,
  showPeakHint = false,
}: {
  readonly buckets: readonly VelocityComboBucket[];
  readonly mode: "daily" | "hourly";
  readonly signals: VelocitySignalState;
  readonly ariaLabel: string;
  readonly defaultIndex?: number | null;
  readonly showPeakHint?: boolean;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  const hitRefs = useRef<(SVGRectElement | null)[]>([]);

  if (buckets.length === 0) {
    return <p className="bv-day-empty">This snapshot has no activity records.</p>;
  }

  const maxTokens = Math.max(1, ...buckets.map((b) => b.tokens));
  const maxLines = Math.max(1, ...buckets.map((b) => b.lines));
  const maxCommits = Math.max(1, ...buckets.map((b) => b.commits));
  const maxPrompts = Math.max(1, ...buckets.map((b) => b.prompts));

  const isDaily = mode === "daily";
  const svgWidth = isDaily ? Math.max(920, buckets.length * 116) : 960;
  const svgHeight = isDaily ? 186 : 102;
  const padTop = isDaily ? 18 : 11;
  const padBottom = isDaily ? 38 : 22;
  const padX = isDaily ? 16 : 12;
  const plotHeight = svgHeight - padTop - padBottom;
  const baselineY = padTop + plotHeight;
  const stepWidth = (svgWidth - padX * 2) / Math.max(1, buckets.length);

  const barWidth = isDaily
    ? Math.min(28, Math.max(14, Math.floor(stepWidth * 0.24)))
    : Math.max(7, Math.floor(stepWidth * 0.34));
  const barGap = isDaily ? 4 : 2;
  const minSvgPx = isDaily ? Math.max(520, buckets.length * 76) : 648;

  const hasExplicitPeak =
    defaultIndex !== undefined &&
    defaultIndex !== null &&
    defaultIndex >= 0 &&
    defaultIndex < buckets.length;
  const fallbackIdx = hasExplicitPeak
    ? defaultIndex
    : defaultActiveIndex(buckets, signals, maxTokens, maxLines, maxCommits, maxPrompts);

  const validPinned =
    pinnedIndex !== null && pinnedIndex >= 0 && pinnedIndex < buckets.length ? pinnedIndex : null;
  const validHovered =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < buckets.length ? hoveredIndex : null;
  const activeIdx = validHovered ?? validPinned ?? fallbackIdx;
  const activeBucket = buckets[activeIdx]!;

  const commitPoints = buckets.map((b, i) => {
    const cx = padX + stepWidth * i + stepWidth / 2;
    const h = b.commits > 0 ? Math.max(isDaily ? 6 : 4, (b.commits / maxCommits) * plotHeight) : 0;
    return { x: cx, y: baselineY - h, value: b.commits };
  });

  const promptPoints = buckets.map((b, i) => {
    const cx = padX + stepWidth * i + stepWidth / 2;
    const h = b.prompts > 0 ? Math.max(isDaily ? 6 : 4, (b.prompts / maxPrompts) * plotHeight) : 0;
    return { x: cx, y: baselineY - h, value: b.prompts };
  });

  const hasAnyCommit = buckets.some((b) => b.commits > 0);
  const hasAnyPrompt = buckets.some((b) => b.prompts > 0);
  const isQuiet = isBucketQuietForSignals(activeBucket, signals);

  const peakTokens = Math.max(...buckets.map((b) => b.tokens));
  const peakLines = Math.max(...buckets.map((b) => b.lines));
  const peakCommits = Math.max(...buckets.map((b) => b.commits));
  const peakPrompts = Math.max(...buckets.map((b) => b.prompts));

  const showPinnedTag = validPinned !== null && activeIdx === validPinned;
  const peakLabel = isDaily ? "combined peak"
    : activeBucket.lines ? "line peak"
    : activeBucket.commits ? "commit peak" : activeBucket.tokens ? "token peak" : "prompt peak";
  const showPeakTag =
    !showPinnedTag &&
    validHovered === null &&
    !isQuiet &&
    (defaultIndex === undefined || hasExplicitPeak);

  const highlightIdx = validHovered ?? validPinned;

  function focusColumn(nextIdx: number) {
    const clamped = Math.max(0, Math.min(buckets.length - 1, nextIdx));
    setHoveredIndex(clamped);
    hitRefs.current[clamped]?.focus();
  }

  return (
    <div className={`bv-combo bv-combo-${mode}`}>
      <div className="bv-combo-readout" aria-live="polite">
        <span className="bv-combo-readout-label">
          <strong>{activeBucket.readoutLabel}</strong>
          {showPinnedTag && <span className="bv-combo-tag">pinned</span>}
          {showPeakTag && <span className="bv-combo-tag">{peakLabel}</span>}
        </span>
        {isQuiet ? (
          <span className="bv-combo-quiet">No activity for the selected measures</span>
        ) : (
          <span className="bv-combo-metrics">
            {signals.tokens && (
              <span className="bv-metric-item">
                <i className="bv-dot" style={{ background: "var(--bv-sig-tokens)" }} aria-hidden="true" />
                {formatCompactCount(activeBucket.tokens)} tok
              </span>
            )}
            {signals.lines && (
              <span className="bv-metric-item">
                <i className="bv-dot" style={{ background: "var(--bv-sig-lines)" }} aria-hidden="true" />
                {formatCompactCount(activeBucket.lines)} lines
                {isDaily && (
                  <small className="bv-metric-sub">
                    (+{formatCompactCount(activeBucket.insertions)}/−{formatCompactCount(activeBucket.deletions)})
                  </small>
                )}
              </span>
            )}
            {signals.prs && (
              <span className="bv-metric-item">
                <i className="bv-dot bv-dot-circle" style={{ background: "var(--bv-sig-prs)" }} aria-hidden="true" />
                {plural(activeBucket.commits, "commit", "commits")} · {plural(activeBucket.prs, "PR", "PRs")}
              </span>
            )}
            {signals.prompts && (
              <span className="bv-metric-item">
                <i className="bv-dot bv-dot-diamond" style={{ background: "var(--bv-sig-prompts)" }} aria-hidden="true" />
                {plural(activeBucket.prompts, "prompt", "prompts")}
              </span>
            )}
            {isDaily && activeBucket.fuelDollars != null && (
              <span className="bv-metric-item bv-metric-fuel">
                {formatUsd(activeBucket.fuelDollars)} at API rates
              </span>
            )}
          </span>
        )}
      </div>

      <div className="bv-svg-wrap bv-combo-wrap">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className={isDaily ? "bv-combo-svg bv-combo-svg-daily" : "bv-combo-svg bv-combo-svg-hourly"}
          style={{ minWidth: `${minSvgPx}px` }}
          role="group"
          aria-label={ariaLabel}
          onMouseLeave={() => setHoveredIndex(null)}
        >
          {[0.5, 1].map((frac) => {
            const y = padTop + plotHeight * (1 - frac);
            return (
              <line
                key={frac}
                x1={padX}
                x2={svgWidth - padX}
                y1={y}
                y2={y}
                className="be-grid"
                strokeDasharray={frac === 1 ? undefined : "2 4"}
              />
            );
          })}
          <line
            x1={padX}
            x2={svgWidth - padX}
            y1={baselineY}
            y2={baselineY}
            stroke="var(--be-ink)"
            strokeOpacity={0.32}
          />

          {/* Active column highlight */}
          {highlightIdx !== null && (
            <rect
              x={padX + stepWidth * highlightIdx + 1}
              y={padTop}
              width={Math.max(2, stepWidth - 2)}
              height={plotHeight}
              fill="var(--be-ink)"
              fillOpacity={0.06}
              rx={2}
              pointerEvents="none"
            />
          )}

          {/* Paired bars: Tokens (clay) + Changed lines (teal) */}
          {buckets.map((bucket, idx) => {
            const cx = padX + stepWidth * idx + stepWidth / 2;
            const isHighlighted = highlightIdx === idx;
            const barOpacity = isHighlighted ? 0.96 : 0.72;
            const bothBars = signals.tokens && signals.lines;
            const tokH =
              signals.tokens && bucket.tokens > 0
                ? Math.max(3, (bucket.tokens / maxTokens) * plotHeight)
                : 0;
            const lineH =
              signals.lines && bucket.lines > 0
                ? Math.max(3, (bucket.lines / maxLines) * plotHeight)
                : 0;

            const tokX = bothBars ? cx - barGap / 2 - barWidth : cx - barWidth / 2;
            const lineX = bothBars ? cx + barGap / 2 : cx - barWidth / 2;

            return (
              <g key={bucket.key} className="bv-combo-bars" pointerEvents="none">
                {tokH > 0 && (
                  <rect
                    x={tokX}
                    y={baselineY - tokH}
                    width={barWidth}
                    height={tokH}
                    rx={isDaily ? 2 : 1.5}
                    fill="var(--bv-sig-tokens)"
                    fillOpacity={barOpacity}
                  />
                )}
                {lineH > 0 && (
                  <rect
                    x={lineX}
                    y={baselineY - lineH}
                    width={barWidth}
                    height={lineH}
                    rx={isDaily ? 2 : 1.5}
                    fill="var(--bv-sig-lines)"
                    fillOpacity={barOpacity}
                  />
                )}
              </g>
            );
          })}

          {/* Overlay line 1: Commits (solid + circles) */}
          {signals.prs && hasAnyCommit && (
            <g className="bv-combo-line-prs" pointerEvents="none">
              <polyline
                fill="none"
                stroke="var(--bv-sig-prs)"
                strokeWidth={isDaily ? 2.1 : 1.65}
                strokeLinejoin="round"
                strokeLinecap="round"
                points={buildPolyline(commitPoints)}
              />
              {commitPoints.map((pt, idx) =>
                pt.value > 0 ? (
                  <circle
                    key={buckets[idx]!.key}
                    cx={pt.x}
                    cy={pt.y}
                    r={highlightIdx === idx ? (isDaily ? 5 : 4) : isDaily ? 3.8 : 2.7}
                    fill="var(--bv-sig-prs)"
                    stroke="var(--be-paper)"
                    strokeWidth={isDaily ? 1.5 : 1.1}
                  />
                ) : null,
              )}
            </g>
          )}

          {/* Overlay line 2: Prompts (dashed + diamonds) */}
          {signals.prompts && hasAnyPrompt && (
            <g className="bv-combo-line-prompts" pointerEvents="none">
              <polyline
                fill="none"
                stroke="var(--bv-sig-prompts)"
                strokeWidth={isDaily ? 2 : 1.55}
                strokeDasharray={isDaily ? "5 3" : "4 2.5"}
                strokeLinejoin="round"
                strokeLinecap="round"
                points={buildPolyline(promptPoints)}
              />
              {promptPoints.map((pt, idx) => {
                if (pt.value <= 0) return null;
                const r = highlightIdx === idx ? (isDaily ? 5.2 : 4.2) : isDaily ? 4 : 3;
                return (
                  <polygon
                    key={buckets[idx]!.key}
                    points={`${pt.x},${pt.y - r} ${pt.x + r},${pt.y} ${pt.x},${pt.y + r} ${pt.x - r},${pt.y}`}
                    fill="var(--bv-sig-prompts)"
                    stroke="var(--be-paper)"
                    strokeWidth={isDaily ? 1.4 : 1}
                  />
                );
              })}
            </g>
          )}

          {/* X-axis labels */}
          {buckets.map((bucket, idx) => {
            if (bucket.showAxisLabel === false) return null;
            const cx = padX + stepWidth * idx + stepWidth / 2;
            return (
              <g key={`axis-${bucket.key}`} pointerEvents="none">
                <text
                  x={cx}
                  y={baselineY + (isDaily ? 16 : 14)}
                  textAnchor="middle"
                  className={isDaily ? "bv-bar-day" : "bv-hour-axis"}
                >
                  {bucket.axisLabel}
                </text>
                {isDaily && bucket.axisSubLabel && (
                  <text
                    x={cx}
                    y={baselineY + 30}
                    textAnchor="middle"
                    className="bv-bar-sub"
                  >
                    {bucket.axisSubLabel}
                  </text>
                )}
              </g>
            );
          })}

          {/* Interactive columns with roving tabindex + arrow keys + click-to-pin */}
          {buckets.map((bucket, idx) => {
            const x = padX + stepWidth * idx;
            const summaryLabel = formatBucketAriaLabel(bucket);
            return (
              <rect
                key={`hit-${bucket.key}`}
                ref={(el) => {
                  hitRefs.current[idx] = el;
                }}
                x={x}
                y={0}
                width={stepWidth}
                height={svgHeight}
                fill="transparent"
                className="bv-combo-hit"
                role="button"
                tabIndex={idx === activeIdx ? 0 : -1}
                aria-pressed={validPinned === idx}
                aria-label={summaryLabel}
                onMouseEnter={() => setHoveredIndex(idx)}
                onFocus={() => setHoveredIndex(idx)}
                onBlur={() => setHoveredIndex(null)}
                onClick={() => {
                  setPinnedIndex((prev) => (prev === idx ? null : idx));
                  setHoveredIndex(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight") {
                    event.preventDefault();
                    focusColumn(idx + 1);
                  } else if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    focusColumn(idx - 1);
                  } else if (event.key === "Home") {
                    event.preventDefault();
                    focusColumn(0);
                  } else if (event.key === "End") {
                    event.preventDefault();
                    focusColumn(buckets.length - 1);
                  } else if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setPinnedIndex((prev) => (prev === idx ? null : idx));
                  } else if (event.key === "Escape") {
                    setPinnedIndex(null);
                    setHoveredIndex(null);
                  }
                }}
              >
                <title>{summaryLabel}</title>
              </rect>
            );
          })}
        </svg>
      </div>

      {showPeakHint && (
        <div className="bv-combo-scale-note">
          <span>
            Peaks by {isDaily ? "day" : "hour"} · {formatCompactCount(peakTokens)} tok ·{" "}
            {formatCompactCount(peakLines)} lines · {plural(peakCommits, "commit", "commits")} · {plural(peakPrompts, "prompt", "prompts")}
          </span>
        </div>
      )}
    </div>
  );
}
