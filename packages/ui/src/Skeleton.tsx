// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { CSSProperties } from "react";

export type SkeletonVariant = "text" | "rect" | "circle";

export interface SkeletonProps {
  readonly width?: string | number | undefined;
  readonly height?: string | number | undefined;
  readonly variant?: SkeletonVariant | undefined;
  readonly lines?: number | undefined;
  readonly className?: string | undefined;
}

export function formatSkeletonSize(
  value: string | number | undefined,
): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === "number" ? `${value}px` : value;
}

export function clampSkeletonLines(lines: number | undefined): number {
  if (lines === undefined || !Number.isFinite(lines)) return 1;
  return Math.max(1, Math.floor(lines));
}

export function Skeleton({
  width,
  height,
  variant = "text",
  lines,
  className,
}: SkeletonProps) {
  const lineCount = variant === "text" ? clampSkeletonLines(lines) : 1;
  const cssWidth = formatSkeletonSize(width);
  const cssHeight = formatSkeletonSize(height);

  if (variant === "text" && lineCount > 1) {
    const groupStyle: CSSProperties | undefined = cssWidth
      ? { width: cssWidth }
      : undefined;
    const lineStyle: CSSProperties | undefined = cssHeight
      ? { height: cssHeight }
      : undefined;

    return (
      <div
        className={
          className
            ? `ui-prim-skeleton-lines ${className}`
            : "ui-prim-skeleton-lines"
        }
        style={groupStyle}
        aria-hidden="true"
      >
        {Array.from({ length: lineCount }, (_, idx) => (
          <span
            key={idx}
            className="ui-prim-skeleton ui-prim-skeleton--text"
            data-last={idx === lineCount - 1 ? "true" : undefined}
            style={lineStyle}
          />
        ))}
      </div>
    );
  }

  const style: CSSProperties = {};
  if (cssWidth !== undefined) style.width = cssWidth;
  if (cssHeight !== undefined) style.height = cssHeight;

  return (
    <span
      className={
        className
          ? `ui-prim-skeleton ui-prim-skeleton--${variant} ${className}`
          : `ui-prim-skeleton ui-prim-skeleton--${variant}`
      }
      style={style}
      aria-hidden="true"
    />
  );
}
