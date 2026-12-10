// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";

export interface BreadcrumbItem {
  readonly id?: string | undefined;
  readonly label: string;
  readonly href?: string | undefined;
}

export interface BreadcrumbProps {
  readonly className?: string | undefined;
  readonly onNavigate?: ((href: string, item: BreadcrumbItem) => void) | undefined;
  readonly items: readonly BreadcrumbItem[];
  readonly maxItems?: number | undefined;
}

export type BreadcrumbEntry =
  | {
      readonly kind: "item";
      readonly item: BreadcrumbItem;
      readonly index: number;
    }
  | {
      readonly kind: "ellipsis";
      readonly hiddenCount: number;
    };

export function collapseBreadcrumbItems(
  items: readonly BreadcrumbItem[],
  maxItems?: number,
): readonly BreadcrumbEntry[] {
  if (
    maxItems === undefined ||
    !Number.isFinite(maxItems) ||
    maxItems < 2 ||
    items.length <= maxItems
  ) {
    return items.map((item, index) => ({ kind: "item", item, index }));
  }

  const first = items[0];
  if (!first) return [];

  const tailCount = Math.max(1, Math.floor(maxItems) - 2);
  const tailStart = Math.max(1, items.length - tailCount);
  const hiddenCount = tailStart - 1;

  if (hiddenCount <= 0) {
    return items.map((item, index) => ({ kind: "item", item, index }));
  }

  const entries: BreadcrumbEntry[] = [{ kind: "item", item: first, index: 0 }];
  entries.push({ kind: "ellipsis", hiddenCount });
  for (let i = tailStart; i < items.length; i += 1) {
    const item = items[i];
    if (item) {
      entries.push({ kind: "item", item, index: i });
    }
  }
  return entries;
}

export function Breadcrumb({
  items,
  maxItems,
  onNavigate,
  className,
}: BreadcrumbProps) {
  const [expanded, setExpanded] = useState(false);
  const entries = expanded
    ? items.map<BreadcrumbEntry>((item, index) => ({ kind: "item", item, index }))
    : collapseBreadcrumbItems(items, maxItems);
  const lastIndex = items.length - 1;

  return (
    <nav
      aria-label="Breadcrumb"
      className={
        className ? `ui-prim-breadcrumb ${className}` : "ui-prim-breadcrumb"
      }
    >
      <ol className="ui-prim-breadcrumb-list">
        {entries.map((entry, pos) => {
          const showSep = pos > 0;
          if (entry.kind === "ellipsis") {
            return (
              <li key="ellipsis" className="ui-prim-breadcrumb-item">
                {showSep && (
                  <span className="ui-prim-breadcrumb-sep" aria-hidden="true">
                    /
                  </span>
                )}
                <button
                  type="button"
                  className="ui-prim-breadcrumb-ellipsis"
                  aria-label={`Show ${entry.hiddenCount} hidden breadcrumb levels`}
                  onClick={() => setExpanded(true)}
                >
                  …
                </button>
              </li>
            );
          }

          const { item, index } = entry;
          const isCurrent = index === lastIndex;
          const key = item.id ?? `${index}-${item.label}`;

          return (
            <li key={key} className="ui-prim-breadcrumb-item">
              {showSep && (
                <span className="ui-prim-breadcrumb-sep" aria-hidden="true">
                  /
                </span>
              )}
              {isCurrent ? (
                <span
                  className="ui-prim-breadcrumb-current"
                  aria-current="page"
                >
                  {item.label}
                </span>
              ) : item.href !== undefined ? (
                <a
                  className="ui-prim-breadcrumb-link"
                  href={item.href}
                  onClick={(e) => {
                    if (onNavigate && item.href !== undefined) {
                      e.preventDefault();
                      onNavigate(item.href, item);
                    }
                  }}
                >
                  {item.label}
                </a>
              ) : onNavigate ? (
                <button
                  type="button"
                  className="ui-prim-breadcrumb-link"
                  onClick={() => onNavigate("", item)}
                >
                  {item.label}
                </button>
              ) : (
                <span className="ui-prim-breadcrumb-label">{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
