// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId } from "react";

export interface SwitchProps {
  readonly label: string;
  readonly className?: string | undefined;
  readonly id?: string | undefined;
  readonly description?: string | undefined;
  readonly checked: boolean;
  readonly disabled?: boolean | undefined;
  readonly onCheckedChange: (checked: boolean) => void;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  id,
  className,
}: SwitchProps) {
  const autoId = useId();
  const switchId = id ?? autoId;
  const labelId = `${switchId}-label`;
  const descId = description ? `${switchId}-desc` : undefined;

  return (
    <div
      className={className ? `ui-prim-switch ${className}` : "ui-prim-switch"}
      data-checked={checked ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
    >
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={descId}
        disabled={disabled}
        className="ui-prim-switch-control"
        onClick={() => {
          if (!disabled) onCheckedChange(!checked);
        }}
      >
        <span className="ui-prim-switch-track" aria-hidden="true">
          <span className="ui-prim-switch-thumb" />
        </span>
      </button>
      <div className="ui-prim-switch-text">
        <label id={labelId} htmlFor={switchId} className="ui-prim-switch-label">
          {label}
        </label>
        {description && (
          <span id={descId} className="ui-prim-switch-desc">
            {description}
          </span>
        )}
      </div>
    </div>
  );
}
