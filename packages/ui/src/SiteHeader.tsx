// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppearanceMenu } from "./AppearanceMenu.js";
import { DropdownMenu, type DropdownGroup, type DropdownItem } from "./DropdownMenu.js";
import { FilteredMenu } from "./FilteredMenu.js";
import { Kbd } from "./Kbd.js";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";
import { AnchoredPopover, ModalSheet } from "./primitives.js";
import { Tooltip } from "./Tooltip.js";

export interface HeaderNavLink {
  readonly glyph?: NerdGlyphName | undefined;
  readonly active?: boolean | undefined;
  readonly id: string;
  readonly href: string;
  readonly label: string;
}

export interface HeaderNavDropdown {
  readonly active?: boolean | undefined;
  readonly label: string;
  readonly groups: readonly DropdownGroup[];
  readonly id: string;
  readonly glyph?: NerdGlyphName | undefined;
}

export interface BrandMenuAction {
  readonly label: string;
  readonly onAction: () => void;
  readonly glyph?: NerdGlyphName | undefined;
  readonly id: string;
}

export interface SiteHeaderProps {
  readonly guides?: ReactNode | undefined;
  readonly brandContextActions?: readonly BrandMenuAction[] | undefined;
  readonly brandMark?: ReactNode | undefined;
  readonly brandGlyph?: NerdGlyphName | undefined;
  readonly onOpenShortcuts?: (() => void) | undefined;
  readonly dropdowns?: readonly HeaderNavDropdown[] | undefined;
  readonly links: readonly HeaderNavLink[];
  readonly mobileActions?: readonly DropdownItem[] | undefined;
  readonly onNavigate: (href: string) => void;
  readonly brandName: string;
  readonly brandSub?: string | undefined;
  readonly onBrandClick: () => void;
  readonly showAppearance?: boolean | undefined;
  readonly onOpenCommandPalette: () => void;
  readonly auxContent?: ReactNode | undefined;
}

// Fragment navigation can run before a ResizeObserver sees the attached header.
export function measureSiteHeader(header = document.querySelector<HTMLElement>(".ui-sticky-header")) {
  if (!header?.isConnected) return;
  const railInset = header.parentElement
    ? parseFloat(getComputedStyle(header.parentElement).paddingTop) || 0
    : 0;
  const inset = (parseFloat(getComputedStyle(header).top) || 0) + railInset;
  document.documentElement.style.setProperty("--anchor-offset", `${Math.ceil(header.offsetHeight + inset + 12)}px`);
}

export function SiteHeader({
  brandName,
  brandSub,
  brandGlyph = "terminal",
  brandMark,
  onBrandClick,
  brandContextActions = [],
  links,
  dropdowns = [],
  onNavigate,
  onOpenCommandPalette,
  onOpenShortcuts,
  showAppearance = true,
  auxContent,
  mobileActions,
  guides,
}: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const brandTriggerRef = useRef<HTMLButtonElement | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  // At phone widths the controls can wrap. Keep anchors below the actual sticky bar.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const updateOffset = () => measureSiteHeader(header);
    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--anchor-offset");
    };
  }, []);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 12);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function handleBrandContextMenu(e: React.MouseEvent) {
    if (brandContextActions.length === 0) return;
    e.preventDefault();
    setBrandMenuOpen(true);
  }

  function handleBrandKeyDown(e: React.KeyboardEvent) {
    if (
      brandContextActions.length > 0 &&
      ((e.shiftKey && e.key === "F10") || e.key === "ContextMenu")
    ) {
      e.preventDefault();
      setBrandMenuOpen(true);
    }
  }

  return (
    <div className="ui-sticky-header-rail">
      <header
        ref={headerRef}
        className="panel t-black nav-panel ui-sticky-header"
        data-scrolled={scrolled}
      >
      {guides}
      <div className="panel-inner nav-bar">
        <div className="ui-brand-wrap">
          <Tooltip
            label={
              brandContextActions.length > 0
                ? "Home · Right-click or Shift+F10 for brand menu"
                : "Go to index"
            }
          >
            <button
              ref={brandTriggerRef}
              type="button"
              className="nav-brand ui-brand-btn"
              onClick={onBrandClick}
              onContextMenu={handleBrandContextMenu}
              onKeyDown={handleBrandKeyDown}
            >
              <span className="nav-mark" aria-hidden="true">
                {brandMark ?? <NerdGlyph name={brandGlyph} />}
              </span>
              <span>{brandName}</span>
              {brandSub && <span className="nav-sub">{brandSub}</span>}
            </button>
          </Tooltip>

          {brandContextActions.length > 0 && (
            <AnchoredPopover
              triggerRef={brandTriggerRef}
              isOpen={brandMenuOpen}
              onOpenChange={setBrandMenuOpen}
              offset={10}
              className="ui-popover"
            >
              <FilteredMenu name="Brand actions" initialFocus="filter"
                groups={[{ id: "brand", title: "Brand & Quick Copy", items: brandContextActions }]}
                onClose={() => { setBrandMenuOpen(false); brandTriggerRef.current?.focus(); }} />
            </AnchoredPopover>
          )}
        </div>

        <nav className="nav-links ui-desktop-nav" aria-label="Primary navigation">
          {links.map((link) => (
            <button
              key={link.id}
              type="button"
              className="nav-link ui-nav-btn"
              data-active={link.active ?? false}
              onClick={() => onNavigate(link.href)}
            >
              {link.glyph && <NerdGlyph name={link.glyph} />}
              <span>{link.label}</span>
            </button>
          ))}

          {dropdowns.map((dd) => (
            <DropdownMenu
              key={dd.id}
              triggerLabel={dd.label}
              triggerGlyph={dd.glyph}
              triggerActive={dd.active}
              groups={dd.groups}
              onNavigate={onNavigate}
            />
          ))}
        </nav>

        <div className="nav-aux">
          <Tooltip label="Open command palette" shortcut="mod+k">
            <button
              type="button"
              className="pill ui-cmd-trigger"
              aria-label="Open command palette"
              onClick={onOpenCommandPalette}
            >
              <NerdGlyph name="search" />
              <span className="ui-cmd-label">Search</span>
              <Kbd keys="mod+k" />
            </button>
          </Tooltip>

          {showAppearance && <AppearanceMenu />}

          {onOpenShortcuts && (
            <Tooltip label="Keyboard shortcuts" shortcut="?">
              <button
                type="button"
                className="pill ui-desktop-only"
                aria-label="Keyboard shortcuts"
                onClick={onOpenShortcuts}
              >
                <NerdGlyph name="keyboard" />
              </button>
            </Tooltip>
          )}

          <div className="ui-desktop-only ui-aux-slot">{auxContent}</div>

          <button
            type="button"
            className="pill ui-mobile-only"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
          >
            <NerdGlyph name="menu" />
            <span>Menu</span>
          </button>
        </div>
      </div>

      <ModalSheet
        isOpen={mobileOpen}
        onOpenChange={setMobileOpen}
        overlayClassName="ui-modal-overlay ui-drawer-overlay"
        modalClassName="ui-drawer"
        dialogClassName="ui-drawer-dialog"
        ariaLabel="Mobile navigation"
      >
        <div className="ui-shortcuts-head">
          <h2 className="ui-shortcuts-title">
            <NerdGlyph name={brandGlyph} className="glyph-accent" />
            <span>{brandName}</span>
          </h2>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
          >
            <NerdGlyph name="close" />
          </button>
        </div>

        <div className="ui-drawer-body">
          {auxContent && !mobileActions && (
            <div className="ui-drawer-aux" onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("button, a[href]")) {
                setMobileOpen(false);
              }
            }}>{auxContent}</div>
          )}
          <FilteredMenu name="navigation" drawer onClose={() => setMobileOpen(false)} onNavigate={onNavigate}
            groups={[
              { id: "navigation", title: "Navigation", items: [...(mobileActions ?? []), ...links] },
              ...dropdowns.flatMap(dd => dd.groups.map(group => ({
                id: `${dd.id}-${group.id}`, title: group.title ? `${dd.label} · ${group.title}` : dd.label, items: group.items,
              }))),
              { id: "brand", title: "Brand actions", items: brandContextActions },
            ]} />
        </div>
      </ModalSheet>
      </header>
    </div>
  );
}
