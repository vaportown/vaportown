// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../HarnessText";
import { useState } from "react";
import type { DailyHourlyRecord } from "@vaportown/domain";
import { promptDayLink } from "../../data/prompt-day-links";
import { clock, number } from "./essay";
import {
  VelocityComboChart,
  VelocitySignalToggles,
  type VelocityComboBucket,
  type VelocitySignalId,
  type VelocitySignalState,
} from "./VelocityComboChart";
import { formatCompactCount, formatDayHeading, formatUsd } from "./VelocityDailyChart";

function plural(n: number, one: string, many: string): string {
  return `${number(n)} ${n === 1 ? one : many}`;
}

function padHour(h: number): string {
  return String(h).padStart(2, "0");
}

function DayVelocityCard({
  day,
  signals,
  tzOffsetMinutes,
  repoFilter,
}: {
  readonly day: DailyHourlyRecord;
  readonly signals: VelocitySignalState;
  readonly tzOffsetMinutes: number;
  readonly repoFilter: string | null;
}) {
  const hourBuckets: VelocityComboBucket[] = day.hours.map((cell) => ({
    key: `${day.date}-${padHour(cell.hour)}`,
    axisLabel: padHour(cell.hour),
    showAxisLabel: cell.hour % 2 === 0,
    readoutLabel: `${padHour(cell.hour)}:00–${padHour(cell.hour)}:59`,
    tokens: cell.trailTokens,
    lines: cell.changedLines,
    insertions: cell.insertions,
    deletions: cell.deletions,
    commits: cell.commits,
    prs: cell.prs,
    prompts: cell.prompts,
    fuelDollars: cell.trailFuelDollars,
  }));

  // Excerpt counts cover the complete day in the archive's UTC−4 calendar.
  const excerpts = !repoFilter && tzOffsetMinutes === -240 ? promptDayLink(day.date) : undefined;
  const peak = day.summary.busiestHour;
  const peakMeasure = peak?.changedLines ? "changed lines"
    : peak?.commits ? "commits" : peak?.trailTokens ? "tokens" : "prompts";

  return (
    <article className="bv-day-card" id={`day-${day.date}`} tabIndex={-1}>
      <header className="bv-day-header">
        <div>
          <span className="bv-day-kicker">Day {day.dayNumber}</span>
          <h3>{formatDayHeading(day.date)}</h3>
          {excerpts && <a className="bv-excerpts" data-type="ui" href={excerpts.href}>{excerpts.label} →</a>}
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
              <small>{day.summary.trailFuelDollars === null ? "Not priced" : `${formatUsd(day.summary.trailFuelDollars)} at API rates`}</small>
            </dd>
          </div>
          <div>
            <dt>Active hrs</dt>
            <dd>
              {day.summary.activeHours}/24
              {peak && (
                <small>Most {peakMeasure} at {padHour(peak.hour)}:00</small>
              )}
            </dd>
          </div>
        </dl>
      </header>

      <div className="bv-hour-section">
        <div className="bv-hour-heading">
          <span>Activity by hour (00:00–23:00)</span>
          <span data-type={repoFilter ? "ui" : "reading"}>
            {repoFilter
              ? `Commits in ${repoFilter} · Tokens and prompts across projects`
              : "Select an hour to see its counts"}
          </span>
        </div>

        <VelocityComboChart
          buckets={hourBuckets}
          mode="hourly"
          signals={signals}
          defaultIndex={peak?.hour ?? null}
          ariaLabel={`Hourly tokens, changed lines, commits, and prompts on ${day.date}`}
        />
      </div>

      <div className="bv-day-work">
        <div className="bv-day-work-head">
          <h4>Commits on {formatDayHeading(day.date)}</h4>
          <span>
            {day.chapters.length} {day.chapters.length === 1 ? "wave" : "waves"}
            {repoFilter ? ` touching ${repoFilter}` : ""}
          </span>
        </div>

        {day.chapters.length === 0 ? (
          <p className="bv-day-empty">
            No commits in {repoFilter ?? "this snapshot"} have an author date of {day.date}.
          </p>
        ) : (
          <div className="bv-wave-list">
            {day.chapters.map((ch) => (
              <div key={`${day.date}-${ch.id}`} className="bv-wave-item">
                <div className="bv-wave-top">
                  <span className="bv-wave-index">W{ch.index}</span>
                  <h5>{harnessText(ch.title)}</h5>
                  <span className="bv-wave-stats">
                    {plural(ch.commitsOnDay, "commit", "commits")} ·{" "}
                    {plural(ch.prsOnDay, "PR", "PRs")} · +
                    {formatCompactCount(ch.insertionsOnDay)} / −
                    {formatCompactCount(ch.deletionsOnDay)}
                  </span>
                </div>
                <p className="bv-wave-strategy">{harnessText(ch.strategy)}</p>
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
                        <p key={idx}>{harnessText(para)}</p>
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
                          <strong>{harnessText(c.subject)}</strong>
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
  signals,
  onToggleSignal,
  onClearRepo,
}: {
  readonly days: readonly DailyHourlyRecord[];
  readonly tzOffsetMinutes: number;
  readonly repoFilter: string | null;
  readonly signals: VelocitySignalState;
  readonly onToggleSignal: (signal: VelocitySignalId) => void;
  readonly onClearRepo: () => void;
}) {
  const [order, setOrder] = useState<"chronological" | "newest">("newest");

  const orderedDays = order === "chronological" ? days : [...days].reverse();

  return (
    <div className="bv-daily-log">
      <div className="bv-toolbar">
        <VelocitySignalToggles
          signals={signals}
          onToggle={onToggleSignal}
          ariaLabel="Hourly measures"
          compact
        />
        <div className="bv-slice-tabs" role="group" aria-label="Day sort order">
          <button
            type="button"
            aria-pressed={order === "newest"}
            onClick={() => setOrder("newest")}
          >
            Newest first
          </button>
          <button
            type="button"
            aria-pressed={order === "chronological"}
            onClick={() => setOrder("chronological")}
          >
            Oldest first
          </button>
        </div>
        {repoFilter && (
          <div className="bv-filter-pill" role="status">
            <span>Filtered to <strong>{repoFilter}</strong></span>
            <button type="button" onClick={onClearRepo}>
              Show all
            </button>
          </div>
        )}
      </div>

      <div className="bv-days-stack">
        {orderedDays.map((day) => (
          <DayVelocityCard
            key={day.date}
            day={day}
            signals={signals}
            tzOffsetMinutes={tzOffsetMinutes}
            repoFilter={repoFilter}
          />
        ))}
      </div>
    </div>
  );
}
