// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useId, useRef, useState, type ReactNode } from "react";
import { FilteredMenu } from "./FilteredMenu.js";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";
import { AnchoredPopover } from "./primitives.js";

export interface DropdownItem {
  readonly label: string;
  readonly href?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly description?: string | undefined;
  readonly onAction?: (() => void) | undefined;
  readonly shortcut?: string | undefined;
  readonly glyph?: NerdGlyphName | undefined;
  readonly tone?: "default" | "danger" | undefined;
  readonly id: string;
  readonly active?: boolean | undefined;
  readonly external?: boolean | undefined;
}

export interface DropdownGroup {
  readonly id: string;
  readonly title?: string | undefined;
  readonly items: readonly DropdownItem[];
}

export interface DropdownMenuProps {
  readonly triggerGlyph?: NerdGlyphName | undefined;
  readonly footer?: ReactNode | undefined;
  readonly triggerActive?: boolean | undefined;
  readonly triggerClassName?: string | undefined;
  readonly groups: readonly DropdownGroup[];
  readonly triggerLabel: string;
  readonly onNavigate?: ((href: string) => void) | undefined;
}

export function DropdownMenu({
  triggerLabel,
  triggerGlyph,
  triggerClassName = "nav-link",
  triggerActive = false,
  groups,
  onNavigate,
  footer,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const initialFocus = useRef<"filter" | "first" | "last">("filter");
  const initialQuery = useRef("");
  const menuId = useId();

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${triggerClassName} ui-menu-trigger`}
        data-active={triggerActive}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          initialFocus.current = "filter";
          initialQuery.current = "";
          setOpen((prev) => !prev);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            initialFocus.current = event.key === "ArrowUp" ? "last" : "first";
            initialQuery.current = "";
            setOpen(true);
          } else if (event.key.length === 1 && event.key !== " " && !event.altKey && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            event.stopPropagation();
            initialFocus.current = "filter";
            initialQuery.current = event.key;
            setOpen(true);
          }
        }}
      >
        {triggerGlyph && <NerdGlyph name={triggerGlyph} />}
        <span>{triggerLabel}</span>
        <NerdGlyph name="chevronDown" className="ui-chevron" />
      </button>

      <AnchoredPopover
        isOpen={open}
        onOpenChange={setOpen}
        triggerRef={triggerRef}
        offset={8}
        className="ui-popover"
      >
        <FilteredMenu id={menuId} name={triggerLabel} groups={groups} initialFocus={initialFocus.current}
          initialQuery={initialQuery.current} onClose={close} onNavigate={onNavigate} />
        {footer && <div className="ui-menu-footer">{footer}</div>}
      </AnchoredPopover>
    </>
  );
}
