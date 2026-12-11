// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import type { VelocityDailyBucket } from "@vaportown/domain";
import { number } from "./essay";

export type DailyVelocitySlice = "overview" | "commits" | "diff" | "prompts";

const SLICES: readonly { readonly id: DailyVelocitySlice; readonly label: string }[] = [
  { id: "overview", label: "Tokens & lines" },
  { id: "commits", label: "Commits & PRs" },
  { id: "diff", label: "Lines + / −" },
  { id: "prompts", label: "Prompts & API fuel" },
];

export function formatShortDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function formatDayHeading(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  return parsed.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatCompactCount(value: number): string {
  if (value >= 1_000_000_000) return `${Number((value / 1_000_000_000).toFixed(2))}B`;
  if (value >= 1_000_000) return `${Number((value / 1_000_000).toFixed(2))}M`;
  if (value >= 1_000) return `${Number((value / 1_000).toFixed(1))}K`;
  return number(value);
}

export function formatUsd(dollarsValue: number): string {
  if (dollarsValue <= 0) return "$0";
  return `$${dollarsValue.toLocaleString("en-US", {
    minimumFractionDigits: dollarsValue < 10 ? 2 : 0,
    maximumFractionDigits: dollarsValue < 10 ? 2 : 0,
  })}`;
}

interface SeriesPair {
  readonly leftLabel: string;
  readonly rightLabel: string;
  readonly leftColor: string;
  readonly rightColor: string;
  readonly leftValue: (day: VelocityDailyBucket) => number;
  readonly rightValue: (day: VelocityDailyBucket) => number;
  readonly formatLeft: (n: number) => string;
  readonly formatRight: (n: number) => string;
  readonly caption: string;
}

function getSliceSeries(slice: DailyVelocitySlice): SeriesPair {
  if (slice === "commits") {
    return {
      leftLabel: "Commits",
      rightLabel: "Merged PRs",
      leftColor: "var(--bv-series-a)",
      rightColor: "var(--bv-series-b)",
      leftValue: (d) => d.commits,
      rightValue: (d) => d.prs,
      formatLeft: (n) => number(n),
      formatRight: (n) => number(n),
      caption: "Indexed commits and merged pull requests per local calendar day.",
    };
  }
  if (slice === "diff") {
    return {
      leftLabel: "Lines added (+)",
      rightLabel: "Lines removed (−)",
      leftColor: "var(--bv-series-a)",
      rightColor: "var(--bv-series-b)",
      leftValue: (d) => d.insertions,
      rightValue: (d) => d.deletions,
      formatLeft: (n) => `+${formatCompactCount(n)}`,
      formatRight: (n) => `−${formatCompactCount(n)}`,
      caption: "Lines inserted and deleted per local calendar day (shared linear scale).",
    };
  }
  if (slice === "prompts") {
    return {
      leftLabel: "Human prompts",
      rightLabel: "API fuel ($)",
      leftColor: "var(--bv-series-a)",
      rightColor: "var(--bv-series-b)",
      leftValue: (d) => d.prompts,
      rightValue: (d) => d.trailFuelDollars,
      formatLeft: (n) => number(n),
      formatRight: (n) => formatUsd(n),
      caption: "Captured human prompts alongside Trail reference API fuel per local calendar day (each metric normalized to its own peak).",
    };
  }
  return {
    leftLabel: "Trail tokens",
    rightLabel: "Changed lines",
    leftColor: "var(--bv-series-a)",
    rightColor: "var(--bv-series-b)",
    leftValue: (d) => d.trailTokens,
    rightValue: (d) => d.changedLines,
    formatLeft: (n) => formatCompactCount(n),
    formatRight: (n) => formatCompactCount(n),
    caption: "Timestamped Trail tokens (parent + worker receipts by prompt start day) paired with changed lines (+/−) per day. Each series scales to its own daily peak.",
  };
}

export function VelocityDailyChart({
  days,
  timezone,
  repoFilter,
  onJumpDay,
}: {
  readonly days: readonly VelocityDailyBucket[];
  readonly timezone: string;
  readonly repoFilter: string | null;
  readonly onJumpDay: (date: string) => void;
}) {
  const [slice, setSlice] = useState<DailyVelocitySlice>("overview");
  const series = getSliceSeries(slice);

  const sharedScale = slice === "commits" || slice === "diff";
  const maxLeftRaw = Math.max(1, ...days.map((d) => series.leftValue(d)));
  const maxRightRaw = Math.max(1, ...days.map((d) => series.rightValue(d)));
  const maxLeft = sharedScale ? Math.max(maxLeftRaw, maxRightRaw) : maxLeftRaw;
  const maxRight = sharedScale ? Math.max(maxLeftRaw, maxRightRaw) : maxRightRaw;

  const svgWidth = Math.max(560, days.length * 148);
  const svgHeight = 208;
  const padTop = 34;
  const padBottom = 42;
  const padX = 24;
  const plotHeight = svgHeight - padTop - padBottom;
  const groupWidth = (svgWidth - padX * 2) / Math.max(1, days.length);
  const barWidth = Math.min(44, Math.max(20, Math.floor(groupWidth * 0.28)));
  const barGap = Math.max(12, Math.floor(barWidth * 0.3));
  const minSvgPx = days.length > 4 ? days.length * 116 : 0;

  if (days.length === 0) {
    return (
      <div className="bv-chart-card">
        <p className="bv-day-empty">No daily velocity records are available in this capture.</p>
      </div>
    );
  }

  return (
    <div className="bv-chart-card">
      <div className="bv-toolbar">
        <div className="bv-slice-tabs" role="group" aria-label="Daily velocity metric slice">
          {SLICES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={slice === item.id}
              onClick={() => setSlice(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="bv-legend" aria-label="Chart series legend">
          <span>
            <i className="bv-swatch" style={{ background: series.leftColor }} aria-hidden="true" />
            {series.leftLabel}
          </span>
          <span>
            <i className="bv-swatch" style={{ background: series.rightColor }} aria-hidden="true" />
            {series.rightLabel}
          </span>
        </div>
      </div>

      <figure className="bv-svg-wrap">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="bv-daily-svg"
          style={minSvgPx > 0 ? { minWidth: `${minSvgPx}px` } : undefined}
          role="img"
          aria-label={`Daily velocity chart showing ${series.leftLabel} and ${series.rightLabel} across ${days.length} ${days.length === 1 ? "day" : "days"}`}
        >
          {[0.25, 0.5, 0.75, 1].map((frac) => {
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
            y1={padTop + plotHeight}
            y2={padTop + plotHeight}
            stroke="var(--be-ink)"
            strokeOpacity={0.3}
          />

          {days.map((day, idx) => {
            const cx = padX + groupWidth * idx + groupWidth / 2;
            const lv = series.leftValue(day);
            const rv = series.rightValue(day);
            const lh = lv > 0 ? Math.max(4, (lv / maxLeft) * plotHeight) : 0;
            const rh = rv > 0 ? Math.max(4, (rv / maxRight) * plotHeight) : 0;
            const lx = cx - barGap / 2 - barWidth;
            const rx = cx + barGap / 2;
            const ly = padTop + plotHeight - lh;
            const ry = padTop + plotHeight - rh;

            return (
              <g
                key={day.date}
                className="bv-bar-group"
              >
                <title>
                  {`Day ${day.dayNumber} (${day.date}): ${series.leftLabel} ${series.formatLeft(lv)}, ${series.rightLabel} ${series.formatRight(rv)}`}
                </title>
                <rect
                  x={lx}
                  y={ly}
                  width={barWidth}
                  height={lh}
                  rx={2}
                  fill={series.leftColor}
                />
                <text
                  x={lx + barWidth / 2}
                  y={Math.max(14, ly - 6)}
                  textAnchor="middle"
                  className="bv-bar-val"
                >
                  {series.formatLeft(lv)}
                </text>
                <rect
                  x={rx}
                  y={ry}
                  width={barWidth}
                  height={rh}
                  rx={2}
                  fill={series.rightColor}
                />
                <text
                  x={rx + barWidth / 2}
                  y={Math.max(14, ry - 6)}
                  textAnchor="middle"
                  className="bv-bar-val"
                >
                  {series.formatRight(rv)}
                </text>
                <text
                  x={cx}
                  y={padTop + plotHeight + 17}
                  textAnchor="middle"
                  className="bv-bar-day"
                >
                  {formatShortDate(day.date)}
                </text>
                <text
                  x={cx}
                  y={padTop + plotHeight + 31}
                  textAnchor="middle"
                  className="bv-bar-sub"
                >
                  Day {day.dayNumber}
                </text>
              </g>
            );
          })}
        </svg>
        <figcaption className="be-caption">
          {series.caption} Local calendar days ({timezone}).
          {repoFilter ? ` Commit and line bars reflect ${repoFilter}; token and prompt receipts cover the full capture.` : ""}
        </figcaption>
      </figure>

      <div className="bv-table-wrap">
        <table className="bv-table" aria-label="Daily velocity summary">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col" className="bv-num">Commits</th>
              <th scope="col" className="bv-num">Merged PRs</th>
              <th scope="col" className="bv-num">Changed lines</th>
              <th scope="col" className="bv-num">Prompts</th>
              <th scope="col" className="bv-num">Trail tokens</th>
              <th scope="col" className="bv-num">API fuel</th>
              <th scope="col" className="bv-num">Active hrs</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">
                  <a
                    href={`#day-${day.date}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onJumpDay(day.date);
                    }}
                  >
                    Day {day.dayNumber} · {formatShortDate(day.date)}
                  </a>
                </th>
                <td className="bv-num">{number(day.commits)}</td>
                <td className="bv-num">{number(day.prs)}</td>
                <td className="bv-num">
                  <strong>{formatCompactCount(day.changedLines)}</strong>{" "}
                  <small className="bv-diff-split">
                    +{formatCompactCount(day.insertions)} / −{formatCompactCount(day.deletions)}
                  </small>
                </td>
                <td className="bv-num">{number(day.prompts)}</td>
                <td className="bv-num">{formatCompactCount(day.trailTokens)}</td>
                <td className="bv-num">{formatUsd(day.trailFuelDollars)}</td>
                <td className="bv-num">{day.activeHours}/24</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
