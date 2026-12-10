// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { NerdGlyph } from "./NerdGlyph.js";

export type ChipTone = "neutral" | "accent" | "ok" | "warn";

export interface ChipProps {
  readonly label: string;
  readonly selected?: boolean | undefined;
  readonly onToggle?: ((selected: boolean) => void) | undefined;
  readonly onRemove?: (() => void) | undefined;
  readonly tone?: ChipTone | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

export function Chip({
  label,
  selected = false,
  onToggle,
  onRemove,
  tone = "neutral",
  disabled = false,
  className,
}: ChipProps) {
  const baseClass = className ? `ui-prim-chip ${className}` : "ui-prim-chip";

  if (onToggle && onRemove) {
    return (
      <span
        className={`${baseClass} ui-prim-chip--split`}
        data-tone={tone}
        data-selected={selected ? "true" : undefined}
        data-disabled={disabled ? "true" : undefined}
      >
        <button
          type="button"
          className="ui-prim-chip-toggle"
          aria-pressed={selected}
          disabled={disabled}
          onClick={() => onToggle(!selected)}
        >
          <span className="ui-prim-chip-label">{label}</span>
        </button>
        <button
          type="button"
          className="ui-prim-chip-remove"
          aria-label={`Remove ${label}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <NerdGlyph name="close" size="sm" />
        </button>
      </span>
    );
  }

  if (onToggle) {
    return (
      <button
        type="button"
        className={`${baseClass} ui-prim-chip--interactive`}
        data-tone={tone}
        data-selected={selected ? "true" : undefined}
        aria-pressed={selected}
        disabled={disabled}
        onClick={() => onToggle(!selected)}
      >
        <span className="ui-prim-chip-label">{label}</span>
      </button>
    );
  }

  if (onRemove) {
    return (
      <span
        className={`${baseClass} ui-prim-chip--removable`}
        data-tone={tone}
        data-selected={selected ? "true" : undefined}
        data-disabled={disabled ? "true" : undefined}
      >
        <span className="ui-prim-chip-label">{label}</span>
        <button
          type="button"
          className="ui-prim-chip-remove"
          aria-label={`Remove ${label}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <NerdGlyph name="close" size="sm" />
        </button>
      </span>
    );
  }

  return (
    <span
      className={baseClass}
      data-tone={tone}
      data-selected={selected ? "true" : undefined}
    >
      <span className="ui-prim-chip-label">{label}</span>
    </span>
  );
}
