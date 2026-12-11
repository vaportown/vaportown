// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "./NerdGlyph";

export interface VaporSuiteCtaProps {
  readonly kicker?: string;
  readonly title?: string;
  readonly body?: string;
  readonly primaryLabel?: string;
  readonly compact?: boolean;
}

const SUITE_ITEMS = [
  {
    to: "/harness" as const,
    name: "Vapor CLI",
    detail: "Pool Claude Code, Codex, and Antigravity logins and swap rate-limited panes in place.",
  },
  {
    to: "/app" as const,
    hash: "missions",
    name: "Vapor Missions & App",
    detail: "Run scheduled agent passes on Mac, dispatch 2x2 Rex panes, and answer questions from iPhone.",
  },
  {
    to: "/browser" as const,
    name: "Vapor Browser",
    detail: "Share named macOS WebKit sign-ins across concurrent agents with 120 Hz two-factor handoff.",
  },
  {
    to: "/pricing" as const,
    name: "Free local + Vapor Pro",
    detail: "Local Missions and account switching are free. Vapor Pro ($10/mo) links hosts over Cloud Relay.",
  },
] as const;

export function VaporSuiteCta({
  kicker = "Vapor suite",
  title = "Run parallel coding agents without babysitting accounts or disk hygiene",
  body = "Vapor pools Claude Code, Codex, and Antigravity accounts on macOS and Linux, runs scheduled Vapor Missions on spare quota, and isolates shared WebKit browser profiles.",
  primaryLabel = "Download Vapor",
  compact = false,
}: VaporSuiteCtaProps) {
  return (
    <aside
      className="vs-cta"
      aria-label="Try the Vapor suite"
      style={{
        marginTop: compact ? 28 : 40,
        padding: compact ? "18px 20px" : "24px 24px",
        borderRadius: 10,
        border: "1px solid var(--rule-on-light)",
        borderTop: "2px solid var(--ink-dark)",
        background: "var(--surface-sub)",
        color: "var(--ink-dark)",
      }}
    >
      <div className="eyebrow-quiet" style={{ marginBottom: 6 }}>
        {kicker}
      </div>
      <h2
        style={{
          margin: "0 0 8px",
          padding: 0,
          border: 0,
          font: "700 clamp(17px, 2vw, 22px)/1.28 var(--font-mono)",
          letterSpacing: "-0.02em",
          color: "var(--ink-dark)",
        }}
      >
        {title}
      </h2>
      <p
        style={{
          margin: "0 0 16px",
          maxWidth: "74ch",
          font: "400 13.5px/1.65 var(--font-mono)",
          color: "var(--ink-dark-muted)",
        }}
      >
        {body}
      </p>

      <div className="cta-row" style={{ margin: "0 0 18px" }}>
        <Link to="/download" className="btn btn-primary">
          <span>{primaryLabel}</span>
          <NerdGlyph name="arrowRight" size="sm" />
        </Link>
        <Link to="/app" hash="missions" className="btn">
          <span>Explore Missions</span>
        </Link>
        <Link to="/harness" className="btn">
          <span>Vapor CLI</span>
        </Link>
        <Link to="/compare" className="btn">
          <span>Compare tools</span>
        </Link>
      </div>

      {!compact && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 12,
            paddingTop: 16,
            borderTop: "1px solid var(--rule-on-light)",
          }}
        >
          {SUITE_ITEMS.map((item) => (
            <Link
              key={item.name}
              to={item.to}
              {...("hash" in item ? { hash: item.hash } : {})}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                padding: "10px 12px",
                borderRadius: 8,
                border: "1px solid var(--rule-on-light)",
                background: "var(--paper)",
                textDecoration: "none",
                color: "var(--ink-dark)",
                minWidth: 0,
              }}
            >
              <strong style={{ font: "700 12.5px/1.4 var(--font-mono)" }}>
                {item.name}
              </strong>
              <span
                style={{
                  font: "400 11.5px/1.55 var(--font-mono)",
                  color: "var(--ink-dark-muted)",
                }}
              >
                {item.detail}
              </span>
            </Link>
          ))}
        </div>
      )}
    </aside>
  );
}
