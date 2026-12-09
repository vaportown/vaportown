// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface ProgressBarProps {
  readonly value?: number | undefined;
  readonly max?: number | undefined;
  readonly label: string;
  readonly showValue?: boolean | undefined;
  readonly indeterminate?: boolean | undefined;
  readonly className?: string | undefined;
}

export interface ProgressMetrics {
  readonly max: number;
  readonly value: number | undefined;
  readonly percent: number | undefined;
  readonly indeterminate: boolean;
}

export function computeProgressMetrics(
  value: number | undefined,
  max: number | undefined,
  indeterminate: boolean | undefined,
): ProgressMetrics {
  const safeMax =
    max !== undefined && Number.isFinite(max) && max > 0 ? max : 100;
  const isIndeterminate =
    Boolean(indeterminate) || value === undefined || !Number.isFinite(value);

  if (isIndeterminate) {
    return {
      max: safeMax,
      value: undefined,
      percent: undefined,
      indeterminate: true,
    };
  }

  const clamped = Math.min(safeMax, Math.max(0, value));
  const percent = Math.round((clamped / safeMax) * 100);
  return {
    max: safeMax,
    value: clamped,
    percent,
    indeterminate: false,
  };
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showValue = false,
  indeterminate = false,
  className,
}: ProgressBarProps) {
  const metrics = computeProgressMetrics(value, max, indeterminate);

  return (
    <div
      className={
        className ? `ui-prim-progress ${className}` : "ui-prim-progress"
      }
      data-indeterminate={metrics.indeterminate ? "true" : undefined}
    >
      <div className="ui-prim-progress-head">
        <span className="ui-prim-progress-label">{label}</span>
        {showValue && !metrics.indeterminate && metrics.percent !== undefined && (
          <span className="ui-prim-progress-value">{metrics.percent}%</span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={metrics.max}
        aria-valuenow={metrics.indeterminate ? undefined : metrics.value}
        aria-valuetext={
          metrics.indeterminate ? "Loading" : `${metrics.percent ?? 0}%`
        }
        className="ui-prim-progress-track"
      >
        <div
          className="ui-prim-progress-fill"
          style={
            metrics.indeterminate
              ? undefined
              : { width: `${((metrics.value ?? 0) / metrics.max) * 100}%` }
          }
        />
      </div>
    </div>
  );
}
