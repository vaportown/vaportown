// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "./NerdGlyph";

export interface VaporSuiteCtaProps {
  readonly kicker: string;
  readonly title: string;
  readonly body: string;
  readonly compact?: boolean;
}

export function VaporSuiteCta({ kicker, title, body, compact }: VaporSuiteCtaProps) {
  return (
    <aside className={compact ? "vs-cta vs-cta-compact" : "vs-cta"} aria-label={kicker}>
      <div>
        <h2>{title}</h2>
        <p>{body}</p>
      </div>
      <Link to="/download" className="btn btn-primary">
        <span>Download Vapor</span>
        <NerdGlyph name="arrowRight" size="sm" />
      </Link>
    </aside>
  );
}
