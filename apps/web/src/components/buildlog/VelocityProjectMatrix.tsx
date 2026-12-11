// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useMemo, useState } from "react";
import type { ProjectDailyCell, ProjectDailyMatrix, ProjectDailyRow } from "@vaportown/domain";
import { number } from "./essay";
import { formatCompactCount, formatShortDate } from "./VelocityDailyChart";

export type ProjectMatrixMetric = "changedLines" | "commits" | "prs" | "filesChanged";

const METRICS: readonly { readonly id: ProjectMatrixMetric; readonly label: string }[] = [
  { id: "changedLines", label: "Changed lines" },
  { id: "commits", label: "Commits" },
  { id: "prs", label: "Merged PRs" },
  { id: "filesChanged", label: "Files" },
];

const SERIES_PALETTE = [
  "var(--bv-p0)",
  "var(--bv-p1)",
  "var(--bv-p2)",
  "var(--bv-p3)",
  "var(--bv-p4)",
  "var(--bv-p5)",
] as const;

function cellValue(cell: ProjectDailyCell, metric: ProjectMatrixMetric): number {
  return cell[metric];
}

function rowTotal(row: ProjectDailyRow, metric: ProjectMatrixMetric): number {
  if (metric === "commits") return row.totalCommits;
  if (metric === "prs") return row.totalPrs;
  if (metric === "filesChanged") return row.totalFilesChanged;
  return row.totalChangedLines;
}

function formatMetric(value: number, metric: ProjectMatrixMetric): string {
  if (value === 0) return "·";
  return metric === "changedLines" ? formatCompactCount(value) : number(value);
}

export function VelocityProjectMatrix({
  matrix,
  selectedRepo,
  onSelectRepo,
}: {
  readonly matrix: ProjectDailyMatrix;
  readonly selectedRepo: string | null;
  readonly onSelectRepo: (repoId: string | null) => void;
}) {
  const [metric, setMetric] = useState<ProjectMatrixMetric>("changedLines");

  const sortedRows = useMemo(
    () =>
      [...matrix.rows].sort(
        (a, b) => rowTotal(b, metric) - rowTotal(a, metric) || a.repoId.localeCompare(b.repoId),
      ),
    [matrix.rows, metric],
  );

  const maxCell = useMemo(() => {
    let max = 1;
    for (const row of sortedRows) {
      for (const cell of row.days) {
        const v = cellValue(cell, metric);
        if (v > max) max = v;
      }
    }
    return max;
  }, [sortedRows, metric]);

  const grandTotal = matrix.grandTotal[metric];
  const topRepos = sortedRows.slice(0, 5);
  const colorByRepo = new Map<string, string>();
  topRepos.forEach((row, idx) => {
    colorByRepo.set(row.repoId, SERIES_PALETTE[idx]!);
  });
  const selectedInOther = selectedRepo !== null && !colorByRepo.has(selectedRepo);

  return (
    <div className="bv-project-block">
      <div className="bv-toolbar">
        <div className="bv-slice-tabs" role="group" aria-label="Project traffic metric">
          {METRICS.map((item) => (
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
        {selectedRepo && (
          <div className="bv-filter-pill" role="status">
            <span>Filtered to <strong>{selectedRepo}</strong></span>
            <button type="button" onClick={() => onSelectRepo(null)}>
              All projects
            </button>
          </div>
        )}
      </div>

      <div className="bv-mix-strip" aria-label="Daily traffic share by top projects">
        <div className="bv-mix-legend">
          {topRepos.map((row) => (
            <button
              key={row.repoId}
              type="button"
              className="bv-mix-legend-btn"
              aria-pressed={selectedRepo === row.repoId}
              onClick={() => onSelectRepo(selectedRepo === row.repoId ? null : row.repoId)}
            >
              <i
                className="bv-swatch"
                style={{ background: colorByRepo.get(row.repoId) }}
                aria-hidden="true"
              />
              {row.repoId}
            </button>
          ))}
          {sortedRows.length > 5 && (
            <span className="bv-mix-other">
              <i className="bv-swatch" style={{ background: SERIES_PALETTE[5] }} aria-hidden="true" />
              Other ({sortedRows.length - 5})
            </span>
          )}
        </div>

        <div className="bv-mix-bars">
          {matrix.dates.map((date, dayIdx) => {
            const dayTotal = matrix.totalsByDate[dayIdx]![metric];
            const topSegments = topRepos
              .map((row) => ({
                id: row.repoId,
                value: cellValue(row.days[dayIdx]!, metric),
                color: colorByRepo.get(row.repoId)!,
              }))
              .filter((s) => s.value > 0);
            const topSum = topSegments.reduce((s, seg) => s + seg.value, 0);
            const otherVal = Math.max(0, dayTotal - topSum);
            const segments = otherVal > 0
              ? [...topSegments, { id: "other", value: otherVal, color: SERIES_PALETTE[5] }]
              : topSegments;

            return (
              <div key={date} className="bv-mix-row">
                <span className="bv-mix-date">{formatShortDate(date)}</span>
                <div className="bv-mix-track" aria-hidden="true">
                  {segments.map((seg) => (
                    <span
                      key={seg.id}
                      style={{
                        width: `${dayTotal > 0 ? (seg.value / dayTotal) * 100 : 0}%`,
                        background: seg.color,
                        opacity:
                          selectedRepo &&
                          selectedRepo !== seg.id &&
                          !(seg.id === "other" && selectedInOther)
                            ? 0.25
                            : 1,
                      }}
                      title={`${seg.id}: ${formatMetric(seg.value, metric)}`}
                    />
                  ))}
                </div>
                <span className="bv-mix-total">{formatMetric(dayTotal, metric)}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bv-table-wrap">
        <table className="bv-table bv-matrix-table" aria-label="Project traffic by day">
          <thead>
            <tr>
              <th scope="col">Project</th>
              {matrix.dates.map((date, i) => (
                <th key={date} scope="col" className="bv-num">
                  <span>{formatShortDate(date)}</span>
                  <small className="bv-th-sub">D{i + 1}</small>
                </th>
              ))}
              <th scope="col" className="bv-num">Total</th>
              <th scope="col" className="bv-num">Share</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => {
              const total = rowTotal(row, metric);
              const share = grandTotal > 0 ? (total / grandTotal) * 100 : 0;
              const isSelected = selectedRepo === row.repoId;
              return (
                <tr
                  key={row.repoId}
                  className={isSelected ? "is-selected" : undefined}
                >
                  <th scope="row">
                    <button
                      type="button"
                      className="bv-repo-btn"
                      aria-pressed={isSelected}
                      onClick={() => onSelectRepo(isSelected ? null : row.repoId)}
                    >
                      <span className="bv-repo-name">{row.repoId}</span>
                      <span className="bv-repo-cat">{row.category}</span>
                    </button>
                  </th>
                  {row.days.map((cell) => {
                    const value = cellValue(cell, metric);
                    const ratio = value > 0 ? Math.max(0.08, Math.sqrt(value / maxCell)) : 0;
                    return (
                      <td key={cell.date} className="bv-num bv-heat-cell">
                        <span
                          className="bv-heat-bar"
                          style={{ width: `${Math.round(ratio * 100)}%` }}
                          aria-hidden="true"
                        />
                        <span className={value === 0 ? "bv-zero" : "bv-val"}>
                          {formatMetric(value, metric)}
                        </span>
                      </td>
                    );
                  })}
                  <td className="bv-num">
                    <strong>{formatMetric(total, metric)}</strong>
                  </td>
                  <td className="bv-num bv-share">{share.toFixed(1)}%</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">All {matrix.rows.length} projects</th>
              {matrix.totalsByDate.map((cell) => (
                <td key={cell.date} className="bv-num">
                  <strong>{formatMetric(cellValue(cell, metric), metric)}</strong>
                </td>
              ))}
              <td className="bv-num">
                <strong>{formatMetric(grandTotal, metric)}</strong>
              </td>
              <td className="bv-num bv-share">{grandTotal > 0 ? "100%" : "0%"}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="be-caption">
        Select any project row to filter the daily 24-hour traffic grids and work summaries below.
      </p>
    </div>
  );
}
