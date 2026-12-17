// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VelocityDailyBucket } from "@vaportown/domain";
import { number } from "./essay";
import {
  VelocityComboChart,
  VelocitySignalToggles,
  formatCompactCount,
  formatUsd,
  type VelocityComboBucket,
  type VelocitySignalId,
  type VelocitySignalState,
} from "./VelocityComboChart";

export { formatCompactCount, formatUsd };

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

export function VelocityDailyChart({
  days,
  timezone,
  repoFilter,
  signals,
  onToggleSignal,
  onJumpDay,
}: {
  readonly days: readonly VelocityDailyBucket[];
  readonly timezone: string;
  readonly repoFilter: string | null;
  readonly signals: VelocitySignalState;
  readonly onToggleSignal: (signal: VelocitySignalId) => void;
  readonly onJumpDay: (date: string) => void;
}) {
  if (days.length === 0) {
    return (
      <div className="bv-chart-card">
        <p className="bv-day-empty">This snapshot has no daily records.</p>
      </div>
    );
  }

  const buckets: VelocityComboBucket[] = days.map((day) => ({
    key: day.date,
    axisLabel: formatShortDate(day.date),
    axisSubLabel: `Day ${day.dayNumber}`,
    readoutLabel: `${formatShortDate(day.date)} · Day ${day.dayNumber}`,
    tokens: day.trailTokens,
    lines: day.changedLines,
    insertions: day.insertions,
    deletions: day.deletions,
    commits: day.commits,
    prs: day.prs,
    prompts: day.prompts,
    fuelDollars: day.trailFuelDollars,
  }));

  return (
    <div className="bv-chart-card">
      <div className="bv-toolbar">
        <VelocitySignalToggles
          signals={signals}
          onToggle={onToggleSignal}
          ariaLabel="Daily measures"
        />
        <span className="bv-toolbar-note" data-type="reading">
          Each measure has its own scale
        </span>
      </div>

      <figure className="bv-combo-figure">
        <VelocityComboChart
          buckets={buckets}
          mode="daily"
          signals={signals}
          showPeakHint
          ariaLabel={`Trail tokens, changed lines, commits, and human prompts across ${days.length} ${days.length === 1 ? "day" : "days"}`}
        />
        <figcaption className="be-caption">
          The bars show Trail tokens and changed lines. The solid line counts commits and the dashed
          line counts prompts. The tallest point for each measure is its own maximum.
          The combined peak adds each visible measure’s share of its maximum.
          Select a day to read the counts ({timezone}).
          {repoFilter
            ? ` The code changes cover ${repoFilter}. Token and prompt counts span all projects.`
            : ""}
        </figcaption>
      </figure>

      <div className="bv-table-wrap">
        <table className="bv-table" aria-label="Daily activity summary">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col" className="bv-num">Commits</th>
              <th scope="col" className="bv-num">PRs</th>
              <th scope="col" className="bv-num">Changed lines</th>
              <th scope="col" className="bv-num">Prompts</th>
              <th scope="col" className="bv-num">Trail tokens</th>
              <th scope="col" className="bv-num">API value</th>
              <th scope="col" className="bv-num">Active hrs</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((day) => (
              <tr key={day.date}>
                <th scope="row">
                  <a
                    href={`#day-${day.date}`}
                    onClick={(event) => {
                      event.preventDefault();
                      onJumpDay(day.date);
                    }}
                  >
                    Day {day.dayNumber} · {formatShortDate(day.date)}
                  </a>
                </th>
                <td className="bv-num">{number(day.commits)}</td>
                <td className="bv-num">{number(day.prs)}</td>
                <td className="bv-num">
                  {formatCompactCount(day.changedLines)}
                  <span className="bv-diff-split">
                    (+{formatCompactCount(day.insertions)}/−{formatCompactCount(day.deletions)})
                  </span>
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
