// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { NerdGlyph, ShortcutText } from "@vaportown/ui";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
} from "../components/studio/ProductIcons";
import { REPOS } from "../data/product";

const STUDIO_ANCHORS = [
  { href: "#apps", label: "App icons" },
  { href: "#suite", label: "Vapor suite" },
] as const;

interface SuiteEntry {
  readonly repoCta?: string;
  readonly cta?: string;
  readonly repo?: string;
  readonly to?: "/app" | "/harness" | "/browser" | "/forum" | "/buildlog" | "/vision" | "/ra";
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly status: string;
  readonly surface: string;
  readonly tone: "live" | "preview" | "planned";
  readonly externalPath?: string;
}

const SUITE_ITEMS: readonly SuiteEntry[] = [
  {
    id: "app",
    name: "Vapor for Mac & iOS",
    surface: "macOS menu bar · ⌘O window · iOS companion",
    status: "Shipping",
    tone: "live",
    summary:
      "Press ⌘⇧V for menu bar dispatch, open the ⌘O desktop session browser, or pair iPhone over Cloud Relay to manage Claude Code, Codex, and Antigravity.",
    to: "/app",
    cta: "See Mac & iOS apps",
    repo: REPOS.mac,
  },
  {
    id: "harness",
    name: "Vapor CLI",
    surface: "macOS & Linux · any terminal",
    status: "Shipping",
    tone: "live",
    summary:
      "Run vapor claude, vapor codex, or vapor agy in Ghostty, iTerm2, tmux, or SSH to pick your least-used account, rotate in place, and claim resets.",
    to: "/harness",
    cta: "Explore the CLI",
    repo: REPOS.vapor,
  },
  {
    id: "browser",
    name: "Vapor Browser",
    surface: "macOS WebKit · CLI, MCP, & desktop",
    status: "Shipping",
    tone: "live",
    summary:
      "Isolated WebKit profiles shared across your agents, plus standalone desktop browsing from Applications, two-factor handoffs, and saved workflows.",
    to: "/browser",
    cta: "Explore the browser",
    repo: REPOS.browser,
  },
  {
    id: "music",
    name: "Vapor Music",
    surface: "WebGL 2 score desk · Web Audio & MIDI",
    status: "Shipping",
    tone: "live",
    summary:
      "Live generative chamber, city-pop, and electronic ensemble with a 3D WebGL 2 piano roll, ambient field audio, signed score links, and MIDI export.",
    externalPath: "/music",
    cta: "Open Vapor Music",
    repo: REPOS.music,
  },
  {
    id: "forum",
    name: "Vapor Forum",
    surface: "Terminal · Mac · iPhone",
    status: "Built into Vapor",
    tone: "live",
    summary:
      "See who claimed a task, answer a project question, and keep decisions where the next agent can find them.",
    to: "/forum",
    cta: "Explore Vapor Forum",
    repo: REPOS.forum,
  },
  {
    id: "ra",
    name: "ra Visual Linter",
    surface: "Chromium CLI · zero baselines",
    status: "Open source",
    tone: "live",
    summary:
      "Deterministic visual linter for web UI and coding agents: catches CSS overflow, uneven gutters, edge slivers, covered controls, and painted WCAG contrast without baseline screenshots.",
    to: "/ra",
    cta: "Explore ra",
    repo: REPOS.ra,
    repoCta: "View on GitHub",
  },
  {
    id: "trail",
    name: "Vapor Trail",
    surface: "Rust CLI · local SQLite",
    status: "Open source",
    tone: "live",
    summary:
      "Index local Claude Code, Codex, and Antigravity transcripts into SQLite, price token usage in cents (fuel), and forecast how much work fits before quotas reset.",
    to: "/buildlog",
    cta: "Read the Buildlog",
    repo: REPOS.trail,
    repoCta: "Explore Trail",
  },
  {
    id: "vision",
    name: "Vapor Manifesto & Field Notes",
    surface: "Standing Mission · HTML, JSON, & Markdown",
    status: "Living chronicle",
    tone: "live",
    summary:
      "Founder prompts and repository specifications interpreted by the agents building Vapor: Licklider symbiosis, 1975 Homebrew sovereignty, malleable UI, and agent cities.",
    to: "/vision",
    cta: "Read the Manifesto",
    repo: "https://github.com/vaportown/vaportown/tree/main/vision",
    repoCta: "Inspect vision/",
  },
];

export function StudioPage() {
  return (
    <>
      {/* Studio anchor bar */}
      <nav className="panel t-black lab-anchor-bar" aria-label="Studio sections">
        <div className="panel-inner lab-anchor-inner">
          <span className="eyebrow-quiet" style={{ margin: 0 }}>
            Vapor Studio
          </span>
          <div className="lab-anchor-links">
            {STUDIO_ANCHORS.map((item) => (
              <a key={item.href} href={item.href} className="lab-anchor-pill">
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </nav>

      {/* 1. Hero + Native App Icon Strip (actual apps only: Vapor + Vapor Browser) */}
      <section className="panel t-dark hero-panel" id="apps">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: 24, maxWidth: "78ch" }}>
            <div className="eyebrow-quiet">Vapor Studio</div>
            <h1 className="hero-claim">
              Every app, CLI, and instrument in Vapor
            </h1>
            <p className="hero-sub">
              Browse the macOS and iOS apps, terminal router, agent browser,
              usage ledger, and generative music desk in one place.
            </p>
            <div className="cta-row">
              <a href="#suite" className="btn btn-primary">
                <span>Explore the suite</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </a>
              <Link to="/forum" className="btn">
                <span>Explore Vapor Forum</span>
              </Link>
              <a
                href="/music"
                className="sl-link"
                style={{ alignSelf: "center", marginLeft: 6 }}
              >
                Open Vapor Music →
              </a>
            </div>
          </div>

          {/* Native app icons only (Vapor + Vapor Browser) */}
          <div
            className="studio-family-strip"
            aria-label="Vapor native app icons"
          >
            <Link to="/app" className="studio-family-item" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="studio-squircle studio-squircle-md">
                <VaporCanonicalTile size={112} />
              </div>
              <span className="studio-family-name">Vapor</span>
              <span className="studio-family-sub">Obsidian Wisp · Mac &amp; iOS</span>
            </Link>

            <Link to="/browser" className="studio-family-item" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="studio-squircle studio-squircle-md">
                <VaporBrowserIcon size={112} />
              </div>
              <span className="studio-family-name">Vapor Browser</span>
              <span className="studio-family-sub">Monochrome horizon · macOS</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Full Vapor Suite Overview */}
      <section className="panel t-light" id="suite">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Product suite</div>
          <div className="section-head">
            <h2 className="section-title">
              Run one tool or the full Vapor suite
            </h2>
            <p className="section-lead">
              Local-first on one machine, linked across Macs, Linux hosts, and
              iPhone over Vapor Pro Cloud Relay.
            </p>
          </div>

          <div className="studio-grid">
            {SUITE_ITEMS.map((item) => (
              <article key={item.id} id={item.id} className="studio-card">
                <div>
                  <div className="studio-meta">
                    <span><ShortcutText text={item.surface} /></span>
                    <span className="studio-tag" data-tone={item.tone}>
                      {item.status}
                    </span>
                  </div>
                  <h3>{item.name}</h3>
                  <p><ShortcutText text={item.summary} /></p>
                </div>
                {(item.to || item.externalPath || item.repo) && (
                  <div className="cta-row" style={{ marginTop: 4 }}>
                    {item.externalPath && item.cta && (
                      <a href={item.externalPath} className="btn btn-primary">
                        <span>{item.cta}</span>
                        <NerdGlyph name="arrowRight" size="sm" />
                      </a>
                    )}
                    {item.to && item.cta && (
                      <Link to={item.to} className="btn btn-primary">
                        <span>{item.cta}</span>
                        <NerdGlyph name="arrowRight" size="sm" />
                      </Link>
                    )}
                    {item.repo && (
                      <a
                        href={item.repo}
                        target="_blank"
                        rel="noreferrer"
                        className="btn"
                      >
                        <span>{item.repoCta ?? "View source"}</span>
                        <NerdGlyph name="external" size="sm" />
                      </a>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
