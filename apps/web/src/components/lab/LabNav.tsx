// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";

export type LabSectionId = "town" | "index" | "icons" | "ripple" | "nanite" | "sessions";

const LAB_ROUTES: readonly {
  readonly id: LabSectionId;
  readonly to: "/lab" | "/lab/icons" | "/lab/ripple" | "/lab/nanite" | "/lab/town" | "/lab/sessions";
  readonly label: string;
}[] = [
  { id: "index", to: "/lab", label: "Index" },
  { id: "icons", to: "/lab/icons", label: "Icons" },
  { id: "ripple", to: "/lab/ripple", label: "Ripple" },
  { id: "nanite", to: "/lab/nanite", label: "Nanite" },
  { id: "town", to: "/lab/town", label: "Town" },
  { id: "sessions", to: "/lab/sessions", label: "Sessions" },
];

export function LabNav({ active }: { readonly active: LabSectionId }) {
  return (
    <nav className="panel t-black lab-anchor-bar" aria-label="Vapor Lab experiments">
      <div className="panel-inner lab-anchor-inner">
        <div className="lab-subnav-left">
          <span className="eyebrow-quiet" style={{ margin: 0 }}>
            Vapor Lab
          </span>
          <span className="lab-unlisted-badge">Internal · Unlisted</span>
        </div>
        <div className="lab-anchor-links">
          {LAB_ROUTES.map((item) => (
            <Link
              key={item.id}
              to={item.to}
              className="lab-anchor-pill"
              data-active={active === item.id ? "true" : undefined}
              aria-current={active === item.id ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
