// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { isValidElement, type ReactNode } from "react";

export interface EmptyStateAction {
  readonly label: string;
  readonly onClick?: (() => void) | undefined;
  readonly href?: string | undefined;
}

export type EmptyStateActionSlot = EmptyStateAction | ReactNode;

export interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  readonly icon?: ReactNode | undefined;
  readonly primaryAction?: EmptyStateActionSlot | undefined;
  readonly secondaryAction?: EmptyStateActionSlot | undefined;
  readonly className?: string | undefined;
}

function isActionDescriptor(
  action: EmptyStateActionSlot,
): action is EmptyStateAction {
  return (
    typeof action === "object" &&
    action !== null &&
    !isValidElement(action) &&
    "label" in action &&
    typeof (action as EmptyStateAction).label === "string"
  );
}

function renderAction(
  action: EmptyStateActionSlot | undefined,
  variant: "primary" | "secondary",
): ReactNode {
  if (action === undefined || action === null || action === false) return null;
  if (!isActionDescriptor(action)) return action;

  const className =
    variant === "primary"
      ? "ui-prim-btn ui-prim-btn--primary"
      : "ui-prim-btn ui-prim-btn--secondary";

  if (action.href && !action.onClick) {
    return (
      <a className={className} href={action.href}>
        {action.label}
      </a>
    );
  }

  return (
    <button type="button" className={className} onClick={action.onClick}>
      {action.label}
    </button>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  primaryAction,
  secondaryAction,
  className,
}: EmptyStateProps) {
  const hasActions =
    (primaryAction !== undefined && primaryAction !== null && primaryAction !== false) ||
    (secondaryAction !== undefined && secondaryAction !== null && secondaryAction !== false);

  return (
    <div
      className={
        className ? `ui-prim-empty ${className}` : "ui-prim-empty"
      }
    >
      {icon !== undefined && icon !== null && (
        <div className="ui-prim-empty-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <h3 className="ui-prim-empty-title">{title}</h3>
      <p className="ui-prim-empty-desc">{description}</p>
      {hasActions && (
        <div className="ui-prim-empty-actions">
          {renderAction(primaryAction, "primary")}
          {renderAction(secondaryAction, "secondary")}
        </div>
      )}
    </div>
  );
}
