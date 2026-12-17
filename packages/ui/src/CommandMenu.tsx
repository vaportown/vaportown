// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Kbd, ShortcutText } from "./Kbd.js";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";
import { matchingChoices } from "./match-choices.js";
import { ModalSheet } from "./primitives.js";

export interface CommandItem {
  readonly searchOnly?: boolean | undefined;
  readonly onSelect: () => void;
  readonly shortcut?: string | undefined;
  readonly glyph?: NerdGlyphName | undefined;
  readonly group: string;
  readonly keywords?: readonly string[] | undefined;
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
}

export interface CommandMenuProps {
  readonly items: readonly CommandItem[];
  readonly renderText?: (text: string) => ReactNode;
  readonly onOpenChange: (open: boolean) => void;
  readonly isOpen: boolean;
  readonly placeholder?: string | undefined;
}

export function CommandMenu({
  isOpen,
  onOpenChange,
  items,
  renderText,
  placeholder = "Jump to docs, commands, or actions...",
}: CommandMenuProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const grouped = useMemo(() => {
    const trimmed = query.trim();
    const visibleItems = trimmed ? items : items.filter(item => !item.searchOnly);
    const choices = visibleItems.map(item => ({
      label: item.label, group: [item.group, item.description, ...(item.keywords ?? [])].filter(Boolean).join(" "), item,
    }));
    const sections = new Map<string, CommandItem[]>();
    for (const { item } of matchingChoices(choices, query)) {
      const section = sections.get(item.group);
      if (section) section.push(item);
      else sections.set(item.group, [item]);
    }
    return [...sections];
  }, [items, query]);
  // Follow the rendered group order when a search interleaves results from several groups.
  const filtered = useMemo(() => grouped.flatMap(([, rows]) => rows), [grouped]);

  const active = filtered[Math.min(activeIndex, filtered.length - 1)];
  const optionId = (id: string) => `${listId}-${id}`;

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setActiveIndex(0);
    inputRef.current?.focus();
  }, [isOpen]);

  function runItem(item: CommandItem | undefined) {
    if (!item) return;
    onOpenChange(false);
    item.onSelect();
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!filtered.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next = (Math.min(activeIndex, filtered.length - 1) + direction + filtered.length) % filtered.length;
      setActiveIndex(next);
      listRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[next]?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      runItem(active);
    }
  }

  let runningIndex = 0;

  return (
    <ModalSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      overlayClassName="ui-modal-overlay"
      modalClassName="ui-modal ui-command-modal"
      dialogClassName="ui-command-dialog"
      ariaLabel="Command Palette"
    >
      <div>
        <h2 className="ui-sr-only">Command Palette</h2>
        <div className="ui-command-input-row">
          <NerdGlyph name="search" className="glyph-accent" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-autocomplete="list"
            aria-controls={listId}
            aria-activedescendant={active ? optionId(active.id) : undefined}
            className="ui-command-input"
            placeholder={placeholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
              if (listRef.current) listRef.current.scrollTop = 0;
            }}
            onKeyDown={handleKeyDown}
            aria-label="Search commands"
          />
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Close command palette"
            onClick={() => onOpenChange(false)}
          >
            <Kbd>Esc</Kbd>
          </button>
        </div>

          <div className="ui-command-list" ref={listRef} id={listId} role="listbox" aria-label="Results">
            {grouped.map(([groupName, groupItems]) => (
                <div key={groupName} role="group" aria-label={groupName} className="ui-command-group">
                  <div className="ui-command-group-label">{groupName}</div>
                  {groupItems.map((item) => {
                    const idx = runningIndex++;
                    const isActive = item === active;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        id={optionId(item.id)}
                        role="option"
                        tabIndex={-1}
                        aria-selected={isActive}
                        data-active={isActive}
                        className="ui-command-item"
                        onPointerMove={event => { if (event.pointerType === "mouse") setActiveIndex(idx); }}
                        onFocus={() => setActiveIndex(idx)}
                        onClick={() => runItem(item)}
                      >
                        <div className="ui-command-item-main">
                          <NerdGlyph
                            name={item.glyph ?? "arrowRight"}
                            className="ui-menu-glyph"
                          />
                          <div className="ui-menu-item-text">
                            <span className="ui-menu-item-label">
                              {renderText ? <span>{renderText(item.label)}</span> : item.label}
                            </span>
                            {item.description && (
                              <span className="ui-menu-item-desc">
                                {renderText ? renderText(item.description) : <ShortcutText text={item.description} />}
                              </span>
                            )}
                          </div>
                        </div>
                        {item.shortcut && <Kbd keys={item.shortcut} />}
                      </button>
                    );
                  })}
                </div>
              ))}
          </div>
          {filtered.length === 0 && <div role="status" className="ui-command-empty">
            <NerdGlyph name="search" />
            <span>No commands match &ldquo;{query}&rdquo;</span>
          </div>}

          <div className="ui-command-footer">
            <span>
              <Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate
            </span>
            <span>
              <Kbd>↵</Kbd> select
            </span>
            <span>
              <Kbd>Esc</Kbd> close
            </span>
          </div>
          </div>
    </ModalSheet>
  );
}
