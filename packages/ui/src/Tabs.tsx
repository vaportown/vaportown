// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";

export interface TabItem {
  /** A stable fragment for a tab that has its own public link. */
  readonly anchorId?: string | undefined;
  readonly badge?: string | undefined;
  /** Keep a local draft when the user switches to another panel. */
  readonly keepMounted?: boolean;
  readonly glyph?: NerdGlyphName | undefined;
  readonly id: string;
  readonly content: ReactNode;
  readonly label: ReactNode;
}

export interface TabsProps {
  readonly defaultSelectedKey?: string | undefined;
  readonly selectedKey?: string | undefined;
  readonly onSelectionChange?: ((id: string) => void) | undefined;
  readonly ariaLabel: string;
  readonly className?: string | undefined;
  readonly items: readonly TabItem[];
}

export function Tabs({
  ariaLabel,
  items,
  defaultSelectedKey,
  selectedKey,
  onSelectionChange,
  className,
}: TabsProps) {
  const baseId = useId();
  const tabId = (item: TabItem) => item.anchorId ?? `${baseId}-tab-${item.id}`;
  const [localId, setLocalId] = useState<string>(
    () => defaultSelectedKey ?? items[0]?.id ?? "",
  );
  const selectedId = selectedKey ?? localId;
  function select(id: string) {
    if (selectedKey === undefined) setLocalId(id);
    onSelectionChange?.(id);
  }
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(e: KeyboardEvent, idx: number) {
    if (items.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = items.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const target = items[nextIdx];
      if (target) {
        select(target.id);
        tabRefs.current[nextIdx]?.focus();
      }
    }
  }

  return (
    <div className={className ? `ui-tabs ${className}` : "ui-tabs"}>
      <div role="tablist" aria-label={ariaLabel} className="ui-tab-list">
        {items.map((item, idx) => {
          const isSelected = item.id === selectedId;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={tabId(item)}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={isSelected ? 0 : -1}
              data-selected={isSelected ? "true" : undefined}
              className="ui-tab"
              onClick={() => select(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              {item.glyph && <NerdGlyph name={item.glyph} />}
              <span>{item.label}</span>
              {item.badge && <span className="ui-tab-badge">{item.badge}</span>}
            </button>
          );
        })}
      </div>

      {items.map((item) => (
        <div
          key={item.id}
          id={`${baseId}-panel-${item.id}`}
          role="tabpanel"
          aria-labelledby={tabId(item)}
          className="ui-tab-panel"
          hidden={item.id !== selectedId}
        >
          {(item.id === selectedId || item.keepMounted) && item.content}
        </div>
      ))}
    </div>
  );
}
