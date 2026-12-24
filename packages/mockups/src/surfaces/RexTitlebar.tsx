// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { RexTab } from "../types.js";
import { MacWindowLights } from "./MacWindowLights.js";

export function formatTabLabel(tab: RexTab): string {
  return tab.label.replace(/^\d+:\s*/, "");
}

interface RexTitlebarProps {
  readonly tabs: readonly RexTab[];
  readonly time?: string;
  readonly sidebarOpen?: boolean;
  readonly onToggle?: () => void;
}

// A captured terminal has the same chrome, without a focusable sidebar control.
export function RexTitlebar({ tabs, time, sidebarOpen, onToggle }: RexTitlebarProps) {
  const Toggle = onToggle ? "button" : "span";
  return (
    <div className="mk-rex-titlebar">
      <div className="mk-rex-titlebar-left">
        <MacWindowLights />

        <Toggle
          {...(onToggle && { type: "button" as const })}
          className="mk-rex-sidebar-toggle"
          onClick={onToggle}
          aria-label={onToggle && (sidebarOpen ? "Collapse Rex sidebar" : "Expand Rex sidebar")}
          aria-pressed={sidebarOpen}
          title={onToggle && "Toggle sidebar"}
        >
          <svg
            width="14"
            height="11"
            viewBox="0 0 14 11"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="0.75"
              y="0.75"
              width="12.5"
              height="9.5"
              rx="2"
              stroke="currentColor"
              strokeWidth="1.1"
            />
            <line
              x1="4.75"
              y1="1"
              x2="4.75"
              y2="10"
              stroke="currentColor"
              strokeWidth="1.1"
            />
          </svg>
        </Toggle>

        <div className="mk-rex-tabs" role="tablist" aria-label="Rex tabs">
          {tabs.map((tab) => {
            const isActive = tab.active === true;
            return (
              <div
                key={tab.id}
                className="mk-rex-tab"
                role="tab"
                aria-selected={isActive}
                data-active={isActive ? "true" : undefined}
                data-osc={tab.osc7501}
              >
                {isActive ? (
                  <svg
                    className="mk-rex-tab-icon"
                    width="11"
                    height="11"
                    viewBox="0 0 11 11"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="1.2"
                      y="2.4"
                      width="6.4"
                      height="6.4"
                      rx="1.2"
                      stroke="currentColor"
                      strokeWidth="1.05"
                    />
                    <path
                      d="M3.4 2.4V1.8C3.4 1.35 3.75 1 4.2 1H8.8C9.25 1 9.6 1.35 9.6 1.8V6.4C9.6 6.85 9.25 7.2 8.8 7.2H7.6"
                      stroke="currentColor"
                      strokeWidth="1.05"
                    />
                  </svg>
                ) : null}
                <span className="mk-rex-tab-label">{formatTabLabel(tab)}</span>
                {isActive ? (
                  <span
                    className="mk-rex-tab-status"
                    data-osc={tab.osc7501}
                    aria-hidden="true"
                  >
                    ···
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mk-rex-titlebar-right" aria-hidden="true">
        {time && <time>{time}</time>}
        <span className="mk-rex-tb-icon" title="Search">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <circle
              cx="5.3"
              cy="5.3"
              r="3.4"
              stroke="currentColor"
              strokeWidth="1.15"
            />
            <path
              d="M7.9 7.9L10.3 10.3"
              stroke="currentColor"
              strokeWidth="1.15"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <span className="mk-rex-tb-icon mk-rex-tb-cmd" title="Command palette">
          ⌘
        </span>
        <span className="mk-rex-tb-icon" title="New tab">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M6 2.2V9.8M2.2 6H9.8"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </div>
    </div>
  );
}
