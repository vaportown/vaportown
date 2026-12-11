// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import type { DailyHourlyRecord, HourlyTrafficCell } from "@vaportown/domain";
import { clock, number } from "./essay";
import { formatCompactCount, formatDayHeading, formatUsd } from "./VelocityDailyChart";

export type HourlyGridMetric = "changedLines" | "commits" | "trailTokens";

const GRID_METRICS: readonly { readonly id: HourlyGridMetric; readonly label: string }[] = [
  { id: "changedLines", label: "Changed lines" },
  { id: "commits", label: "Commits & PRs" },
  { id: "trailTokens", label: "Tokens (Trail)" },
];

function hourMetricValue(cell: HourlyTrafficCell, metric: HourlyGridMetric): number {
  if (metric === "commits") return cell.commits;
  if (metric === "trailTokens") return cell.trailTokens;
  return cell.changedLines;
}

function formatHourCellValue(cell: HourlyTrafficCell, metric: HourlyGridMetric): string {
  const v = hourMetricValue(cell, metric);
  if (v === 0) return "·";
  if (metric === "commits") return String(v);
  return formatCompactCount(v);
}

function plural(n: number, one: string, many: string): string {
  return `${number(n)} ${n === 1 ? one : many}`;
}

function padHour(h: number): string {
  return String(h).padStart(2, "0");
}

function DayVelocityCard({
  day,
  metric,
  maxHourValue,
  tzOffsetMinutes,
  repoFilter,
}: {
  readonly day: DailyHourlyRecord;
  readonly metric: HourlyGridMetric;
  readonly maxHourValue: number;
  readonly tzOffsetMinutes: number;
  readonly repoFilter: string | null;
}) {
  const defaultHour = day.summary.busiestHour?.hour ?? null;
  const [selectedHour, setSelectedHour] = useState<number | null>(defaultHour);
  const [expandedHour, setExpandedHour] = useState<boolean>(false);

  const activeCell =
    selectedHour !== null ? day.hours[selectedHour] ?? null : null;

  function selectHour(h: number) {
    if (selectedHour === h) {
      setExpandedHour((prev) => !prev);
    } else {
      setSelectedHour(h);
      setExpandedHour(true);
    }
  }

  return (
    <article className="bv-day-card" id={`day-${day.date}`} tabIndex={-1}>
      <header className="bv-day-header">
        <div>
          <span className="bv-day-kicker">Day {day.dayNumber}</span>
          <h3>{formatDayHeading(day.date)}</h3>
        </div>
        <dl className="bv-day-kpis" aria-label={`Summary for ${day.date}`}>
          <div>
            <dt>Commits</dt>
            <dd>{number(day.summary.commits)}</dd>
          </div>
          <div>
            <dt>PRs</dt>
            <dd>{number(day.summary.prs)}</dd>
          </div>
          <div>
            <dt>Changed lines</dt>
            <dd>
              {formatCompactCount(day.summary.changedLines)}
              <small>
                +{formatCompactCount(day.summary.insertions)} / −{formatCompactCount(day.summary.deletions)}
              </small>
            </dd>
          </div>
          <div>
            <dt>Prompts</dt>
            <dd>{number(day.summary.prompts)}</dd>
          </div>
          <div>
            <dt>Trail tokens</dt>
            <dd>
              {formatCompactCount(day.summary.trailTokens)}
              <small>{formatUsd(day.summary.trailFuelDollars)} API fuel</small>
            </dd>
          </div>
          <div>
            <dt>Active hrs</dt>
            <dd>
              {day.summary.activeHours}/24
              {day.summary.busiestHour && (
                <small>peak {padHour(day.summary.busiestHour.hour)}:00</small>
              )}
            </dd>
          </div>
        </dl>
      </header>

      <div className="bv-hour-section">
        <div className="bv-hour-heading">
          <span>24-hour traffic grid ({padHour(0)}:00 to {padHour(23)}:00)</span>
          <span>
            {metric === "trailTokens" && repoFilter
              ? "Trail tokens are capture-wide"
              : "Select any hour to inspect commits"}
          </span>
        </div>

        <div className="bv-hour-grid" role="group" aria-label={`24-hour traffic grid for ${day.date}`}>
          {day.hours.map((cell) => {
            const val = hourMetricValue(cell, metric);
            const intensity = val > 0 ? Math.max(0.14, Math.sqrt(val / Math.max(1, maxHourValue))) : 0;
            const isSelected = selectedHour === cell.hour;
            const isPeak = day.summary.busiestHour?.hour === cell.hour;
            return (
              <button
                key={cell.hour}
                type="button"
                className={`bv-hour-cell${val === 0 ? " is-quiet" : ""}${isPeak ? " is-peak" : ""}`}
                aria-pressed={isSelected}
                aria-label={`${day.date} ${padHour(cell.hour)}:00, ${plural(cell.commits, "commit", "commits")}, ${plural(cell.prs, "PR", "PRs")}, ${formatCompactCount(cell.changedLines)} changed lines, ${formatCompactCount(cell.trailTokens)} Trail tokens`}
                onClick={() => selectHour(cell.hour)}
              >
                <span className="bv-hour-label">{padHour(cell.hour)}</span>
                <span className="bv-hour-val">{formatHourCellValue(cell, metric)}</span>
                <span
                  className="bv-hour-bar"
                  style={{ height: `${Math.round(intensity * 100)}%` }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>

        {activeCell && (
          <div className="bv-hour-strip">
            <div className="bv-hour-strip-summary">
              <strong>
                {padHour(activeCell.hour)}:00–{padHour(activeCell.hour)}:59
                {day.summary.busiestHour?.hour === activeCell.hour ? " · busiest hour" : ""}
              </strong>
              <span>
                {plural(activeCell.commits, "commit", "commits")} ·{" "}
                {plural(activeCell.prs, "PR", "PRs")} · +
                {formatCompactCount(activeCell.insertions)} / −
                {formatCompactCount(activeCell.deletions)} ·{" "}
                {plural(activeCell.prompts, "prompt", "prompts")} ·{" "}
                {formatCompactCount(activeCell.trailTokens)} Trail tokens
              </span>
              {activeCell.commits > 0 && (
                <button
                  type="button"
                  className="bv-hour-toggle"
                  aria-expanded={expandedHour}
                  onClick={() => setExpandedHour((prev) => !prev)}
                >
                  {expandedHour
                    ? "Hide hour receipts"
                    : `Inspect ${plural(activeCell.commits, "commit", "commits")}`}
                </button>
              )}
            </div>

            {expandedHour && activeCell.commits > 0 && (
              <div className="bv-hour-detail">
                <div className="bv-hour-repos">
                  {activeCell.repos.map((r) => (
                    <span key={r.repoId} className="bv-repo-chip">
                      <strong>{r.repoId}</strong> {r.commits}c · {r.prs} PR ·{" "}
                      +{formatCompactCount(r.insertions)}/−{formatCompactCount(r.deletions)}
                    </span>
                  ))}
                </div>
                <div className="bv-hour-commits">
                  {activeCell.commitsList.map((c) => (
                    <a
                      key={`${c.repo}-${c.sha}`}
                      className="be-commit-link"
                      href={c.prUrl ?? c.commitUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <time>{clock(c.timestampMs, tzOffsetMinutes)}</time>
                      <span>{c.repo}</span>
                      <strong>{c.subject}</strong>
                      <small>
                        +{formatCompactCount(c.insertions)}/−{formatCompactCount(c.deletions)}
                        {c.prNumber ? ` · #${c.prNumber}` : ""}
                      </small>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bv-day-work">
        <div className="bv-day-work-head">
          <h4>Work shipped on {formatDayHeading(day.date)}</h4>
          <span>
            {day.chapters.length} {day.chapters.length === 1 ? "wave" : "waves"}
            {repoFilter ? ` touching ${repoFilter}` : ""}
          </span>
        </div>

        {day.chapters.length === 0 ? (
          <p className="bv-day-empty">
            No indexed commits landed for {repoFilter ?? "this capture"} on {day.date}.
          </p>
        ) : (
          <div className="bv-wave-list">
            {day.chapters.map((ch) => (
              <div key={`${day.date}-${ch.id}`} className="bv-wave-item">
                <div className="bv-wave-top">
                  <span className="bv-wave-index">W{ch.index}</span>
                  <h5>{ch.title}</h5>
                  <span className="bv-wave-stats">
                    {plural(ch.commitsOnDay, "commit", "commits")} ·{" "}
                    {plural(ch.prsOnDay, "PR", "PRs")} · +
                    {formatCompactCount(ch.insertionsOnDay)} / −
                    {formatCompactCount(ch.deletionsOnDay)}
                  </span>
                </div>
                <p className="bv-wave-strategy">{ch.strategy}</p>
                <div className="bv-wave-meta">
                  <div className="bv-wave-repos">
                    {ch.reposTouched.map((repoId) => (
                      <span key={repoId} className="bv-repo-pill">
                        {repoId}
                      </span>
                    ))}
                  </div>
                  <details className="bv-wave-details">
                    <summary>
                      Notes &amp; {plural(ch.commitsOnDay, "commit receipt", "commit receipts")}
                    </summary>
                    <div className="bv-wave-narrative">
                      {ch.narrative.map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                    </div>
                    <div className="bv-wave-commits">
                      {ch.commits.map((c) => (
                        <a
                          key={`${c.repo}-${c.sha}`}
                          className="be-commit-link"
                          href={c.prUrl ?? c.commitUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <time>{clock(c.timestampMs, tzOffsetMinutes)}</time>
                          <span>{c.repo}</span>
                          <strong>{c.subject}</strong>
                          <small>
                            +{formatCompactCount(c.insertions)}/−{formatCompactCount(c.deletions)}
                            {c.prNumber ? ` · #${c.prNumber}` : ""}
                          </small>
                        </a>
                      ))}
                    </div>
                  </details>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function VelocityDailyLog({
  days,
  tzOffsetMinutes,
  repoFilter,
  onClearRepo,
}: {
  readonly days: readonly DailyHourlyRecord[];
  readonly tzOffsetMinutes: number;
  readonly repoFilter: string | null;
  readonly onClearRepo: () => void;
}) {
  const [metric, setMetric] = useState<HourlyGridMetric>("changedLines");
  const [order, setOrder] = useState<"chronological" | "newest">("chronological");

  const maxHourValue = Math.max(
    1,
    ...days.flatMap((d) => d.hours.map((h) => hourMetricValue(h, metric))),
  );

  const orderedDays = order === "newest" ? [...days].reverse() : days;

  return (
    <div className="bv-daily-log">
      <div className="bv-toolbar">
        <div className="bv-slice-tabs" role="group" aria-label="24-hour grid metric">
          {GRID_METRICS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={metric === item.id}
              onClick={() => setMetric(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="bv-slice-tabs" role="group" aria-label="Day sort order">
          <button
            type="button"
            aria-pressed={order === "chronological"}
            onClick={() => setOrder("chronological")}
          >
            Beginning → now
          </button>
          <button
            type="button"
            aria-pressed={order === "newest"}
            onClick={() => setOrder("newest")}
          >
            Newest first
          </button>
        </div>

        {repoFilter && (
          <div className="bv-filter-pill" role="status">
            <span>Project: <strong>{repoFilter}</strong></span>
            <button type="button" onClick={onClearRepo}>
              Show all
            </button>
          </div>
        )}
      </div>

      <div className="bv-days-stack">
        {orderedDays.length === 0 ? (
          <p className="bv-day-empty">No daily commit or prompt activity is recorded in this capture.</p>
        ) : (
          orderedDays.map((day) => (
            <DayVelocityCard
              key={`${day.date}-${repoFilter ?? "all"}`}
              day={day}
              metric={metric}
              maxHourValue={maxHourValue}
              tzOffsetMinutes={tzOffsetMinutes}
              repoFilter={repoFilter}
            />
          ))
        )}
      </div>
    </div>
  );
}
