// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useId, useRef, useState } from "react";
import {
  APPEARANCE_MODES,
  APPEARANCE_PALETTES,
  useAppearance,
  type AppearanceMode,
} from "./appearance.js";
import { AnchoredPopover } from "./primitives.js";
import { Tooltip } from "./Tooltip.js";

function ModeIcon({ mode }: { readonly mode: AppearanceMode }) {
  if (mode === "light") {
    return (
      <svg className="ui-appearance-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M17 12C17 14.7614 14.7614 17 12 17C9.23858 17 7 14.7614 7 12C7 9.23858 9.23858 7 12 7C14.7614 7 17 9.23858 17 12Z" />
        <path d="M12 2V3.5M12 20.5V22M19.0708 19.0713L18.0101 18.0106M5.98926 5.98926L4.9286 4.9286M22 12H20.5M3.5 12H2M19.0713 4.92871L18.0106 5.98937M5.98975 18.0107L4.92909 19.0714" />
      </svg>
    );
  }
  if (mode === "dark") {
    return (
      <svg className="ui-appearance-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M21.5 14.0784C20.3003 14.7189 18.9301 15.0821 17.4751 15.0821C12.7491 15.0821 8.91792 11.2509 8.91792 6.52485C8.91792 5.06986 9.28105 3.69968 9.92163 2.5C5.66765 3.49698 2.5 7.31513 2.5 11.8731C2.5 17.1899 6.8101 21.5 12.1269 21.5C16.6849 21.5 20.503 18.3324 21.5 14.0784Z" />
      </svg>
    );
  }
  return (
    <svg className="ui-appearance-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14 21H16M14 21C13.1716 21 12.5 20.3284 12.5 19.5V17L12 17M14 21H10M10 21H8M10 21C10.8284 21 11.5 20.3284 11.5 19.5V17L12 17M12 17V21" />
      <path d="M16 3H8C5.17157 3 3.75736 3 2.87868 3.87868C2 4.75736 2 6.17157 2 9V11C2 13.8284 2 15.2426 2.87868 16.1213C3.75736 17 5.17157 17 8 17H16C18.8284 17 20.2426 17 21.1213 16.1213C22 15.2426 22 13.8284 22 11V9C22 6.17157 22 4.75736 21.1213 3.87868C20.2426 3 18.8284 3 16 3Z" />
    </svg>
  );
}

export function AppearanceMenu() {
  const { palette, mode, resolvedMode, label, setPalette, setMode } = useAppearance();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const paletteGroupName = useId();
  const modeGroupName = useId();

  useEffect(() => {
    if (!open) return;
    const checked = panelRef.current?.querySelector<HTMLInputElement>("input[type='radio']:checked");
    checked?.focus();
  }, [open]);

  return (
    <>
      <Tooltip label={label}>
        <button
          ref={triggerRef}
          type="button"
          className="pill ui-appearance-trigger"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-open={open || undefined}
          onClick={() => setOpen((was) => !was)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
            }
          }}
        >
          <ModeIcon mode={mode} />
        </button>
      </Tooltip>

      <AnchoredPopover
        isOpen={open}
        onOpenChange={setOpen}
        triggerRef={triggerRef}
        offset={10}
        align="end"
        className="ui-popover ui-appearance-popover"
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Appearance"
          className="ui-appearance-panel"
        >
          <fieldset className="ui-appearance-group">
            <legend className="ui-appearance-legend">Theme</legend>
            {APPEARANCE_PALETTES.map((item) => {
              const checked = palette === item.id;
              const bg = resolvedMode === "dark" ? item.darkBg : item.lightBg;
              const accent = resolvedMode === "dark" ? item.darkAccent : item.lightAccent;
              return (
                <label
                  key={item.id}
                  className="ui-appearance-option"
                  data-selected={checked || undefined}
                >
                  <input
                    type="radio"
                    name={paletteGroupName}
                    value={item.id}
                    checked={checked}
                    onChange={() => setPalette(item.id)}
                  />
                  <span className="ui-appearance-label">{item.label}</span>
                  <span
                    className="ui-appearance-swatch"
                    aria-hidden="true"
                    style={{
                      background: `linear-gradient(135deg, ${bg} 52%, ${accent} 52%)`,
                    }}
                  />
                </label>
              );
            })}
          </fieldset>

          <div className="ui-menu-sep" aria-hidden="true" />

          <fieldset className="ui-appearance-group">
            <legend className="ui-appearance-legend">Appearance</legend>
            {APPEARANCE_MODES.map((item) => {
              const checked = mode === item.id;
              return (
                <label
                  key={item.id}
                  className="ui-appearance-option"
                  data-selected={checked || undefined}
                >
                  <input
                    type="radio"
                    name={modeGroupName}
                    value={item.id}
                    checked={checked}
                    onChange={() => setMode(item.id)}
                  />
                  <span className="ui-appearance-label">{item.label}</span>
                </label>
              );
            })}
          </fieldset>
        </div>
      </AnchoredPopover>
    </>
  );
}
