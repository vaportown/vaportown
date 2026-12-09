// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

export interface SplitViewProps {
  readonly left: ReactNode;
  readonly right: ReactNode;
  readonly defaultRatio?: number | undefined;
  readonly minRatio?: number | undefined;
  readonly maxRatio?: number | undefined;
  readonly ariaLabel?: string | undefined;
  readonly className?: string | undefined;
}

export function normalizeSplitBounds(
  minRatio = 0.2,
  maxRatio = 0.8,
): readonly [number, number] {
  const safeMin = Number.isFinite(minRatio) ? minRatio : 0.2;
  const safeMax = Number.isFinite(maxRatio) ? maxRatio : 0.8;
  const lo = Math.min(0.95, Math.max(0.05, safeMin));
  const hi = Math.max(lo, Math.min(0.95, safeMax));
  return [lo, hi] as const;
}

export function clampSplitRatio(
  ratio: number,
  minRatio = 0.2,
  maxRatio = 0.8,
): number {
  const [lo, hi] = normalizeSplitBounds(minRatio, maxRatio);
  if (!Number.isFinite(ratio)) return (lo + hi) / 2;
  return Math.min(hi, Math.max(lo, ratio));
}

export function stepSplitRatio(
  current: number,
  key: string,
  minRatio = 0.2,
  maxRatio = 0.8,
  step = 0.05,
): number | null {
  const [lo, hi] = normalizeSplitBounds(minRatio, maxRatio);
  if (key === "ArrowLeft") return clampSplitRatio(current - step, lo, hi);
  if (key === "ArrowRight") return clampSplitRatio(current + step, lo, hi);
  if (key === "Home") return lo;
  if (key === "End") return hi;
  return null;
}

export function SplitView({
  left,
  right,
  defaultRatio = 0.5,
  minRatio = 0.2,
  maxRatio = 0.8,
  ariaLabel = "Resize panes",
  className,
}: SplitViewProps) {
  const [lo, hi] = normalizeSplitBounds(minRatio, maxRatio);
  const [ratio, setRatio] = useState<number>(() =>
    clampSplitRatio(defaultRatio, lo, hi),
  );
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  function updateFromClientX(clientX: number) {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = (clientX - rect.left) / rect.width;
    setRatio(clampSplitRatio(next, lo, hi));
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable in synthetic events
    }
    setDragging(true);
    updateFromClientX(e.clientX);
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  }

  function handlePointerEnd(e: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 0.1 : 0.05;
    const next = stepSplitRatio(ratio, e.key, lo, hi, step);
    if (next === null) return;
    e.preventDefault();
    setRatio(next);
  }

  const clampedRatio = clampSplitRatio(ratio, lo, hi);
  const percent = Math.round(clampedRatio * 100);
  const style = {
    "--ui-prim-split-left": `${(clampedRatio * 100).toFixed(2)}%`,
  } as CSSProperties;

  return (
    <div
      ref={containerRef}
      style={style}
      data-dragging={dragging ? "true" : undefined}
      className={className ? `ui-prim-split ${className}` : "ui-prim-split"}
    >
      <div className="ui-prim-split-pane ui-prim-split-pane--left">{left}</div>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={ariaLabel}
        aria-valuenow={percent}
        aria-valuemin={Math.round(lo * 100)}
        aria-valuemax={Math.round(hi * 100)}
        aria-valuetext={`${percent}%`}
        className="ui-prim-split-sep"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
      >
        <span className="ui-prim-split-grip" aria-hidden="true" />
      </div>
      <div className="ui-prim-split-pane ui-prim-split-pane--right">{right}</div>
    </div>
  );
}
