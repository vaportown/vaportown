// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useRef, type KeyboardEvent } from "react";

export interface SegmentedOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean | undefined;
}

export type SegmentedSize = "sm" | "md";

export interface SegmentedControlProps {
  readonly onChange: (value: string) => void;
  readonly ariaLabel: string;
  readonly className?: string | undefined;
  readonly options: readonly SegmentedOption[];
  readonly value: string;
  readonly size?: SegmentedSize | undefined;
}

export function nextSegmentedIndex(
  options: readonly SegmentedOption[],
  currentIndex: number,
  key: string,
): number | null {
  const total = options.length;
  if (total === 0) return null;

  const enabledIndices: number[] = [];
  for (let i = 0; i < total; i += 1) {
    const opt = options[i];
    if (opt && !opt.disabled) {
      enabledIndices.push(i);
    }
  }
  if (enabledIndices.length === 0) return null;

  if (key === "Home") {
    return enabledIndices[0] ?? null;
  }
  if (key === "End") {
    return enabledIndices[enabledIndices.length - 1] ?? null;
  }
  if (key === "ArrowRight" || key === "ArrowDown") {
    for (let step = 1; step <= total; step += 1) {
      const candidate = (currentIndex + step) % total;
      const opt = options[candidate];
      if (opt && !opt.disabled) return candidate;
    }
    return null;
  }
  if (key === "ArrowLeft" || key === "ArrowUp") {
    for (let step = 1; step <= total; step += 1) {
      const candidate = (currentIndex - step + total) % total;
      const opt = options[candidate];
      if (opt && !opt.disabled) return candidate;
    }
    return null;
  }
  return null;
}

export function SegmentedControl({
  options,
  value,
  onChange,
  ariaLabel,
  size = "md",
  className,
}: SegmentedControlProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedEnabledIndex = options.findIndex(
    (opt) => opt.value === value && !opt.disabled,
  );
  const firstEnabledIndex = options.findIndex((opt) => !opt.disabled);
  const tabbableIndex =
    selectedEnabledIndex >= 0 ? selectedEnabledIndex : firstEnabledIndex;

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    const nextIdx = nextSegmentedIndex(options, idx, e.key);
    if (nextIdx === null) return;
    e.preventDefault();
    const target = options[nextIdx];
    if (target) {
      onChange(target.value);
      buttonRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-size={size}
      className={
        className
          ? `ui-prim-segmented ui-prim-segmented--${size} ${className}`
          : `ui-prim-segmented ui-prim-segmented--${size}`
      }
    >
      {options.map((option, idx) => {
        const isSelected = option.value === value;
        const isTabbable = idx === tabbableIndex;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={option.disabled}
            tabIndex={isTabbable ? 0 : -1}
            data-selected={isSelected ? "true" : undefined}
            className="ui-prim-segmented-option"
            onClick={() => {
              if (!option.disabled) onChange(option.value);
            }}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
