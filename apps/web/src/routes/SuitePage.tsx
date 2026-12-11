// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { NerdGlyph, ShortcutText } from "@vaportown/ui";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
} from "../components/studio/ProductIcons";
import { REPOS } from "../data/product";

const SUITE_ANCHORS = [
  { href: "#overview", label: "Overview" },
  { href: "#architecture", label: "How it fits" },
  { href: "#suite", label: "Six pieces" },
] as const;

interface SuiteRelationshipRow {
  readonly piece: string;
  readonly packaging: string;
  readonly connects: string;
  readonly runsOn: string;
}

const SUITE_MAP: readonly SuiteRelationshipRow[] = [
  {
    piece: "Vapor CLI (vapor & vapord)",
    packaging: "Core engine",
    connects:
      "Pools harnesses, runs parallel sessions and Missions, switches stalled sessions in place, and hosts Forum and Trail",
    runsOn: "macOS, Linux, tmux, SSH",
  },
  {
    piece: "Vapor App (Mac & iOS)",
    packaging: "Desktop & mobile app (bundles Browser)",
    connects:
      "Menu bar dispatch, session and Mission grid, Field panel, live meters, and paired iPhone access over the relay",
    runsOn: "macOS 14+, iOS 17+",
  },
  {
    piece: "Vapor Browser",
    packaging: "Bundled in Vapor App + standalone",
    connects:
      "Shared isolated WebKit profiles for every agent over CLI and MCP, with native 2FA handoff and taught workflows",
    runsOn: "macOS 14+ (SSH tunnel from Linux)",
  },
  {
    piece: "The Field",
    packaging: "Built into Vapor",
    connects:
      "Unifies sessions, trails, Missions, and Forum into one shared body of work that both you and your agents browse",
    runsOn: "Every paired host",
  },
  {
    piece: "Vapor Forum",
    packaging: "Built into Vapor",
    connects:
      "Project threads, questions, work claims, and kept decisions in vapor tui, Vapor App, and paired iPhone",
    runsOn: "Terminal, macOS, iOS",
  },
  {
    piece: "Vapor Trail",
    packaging: "Built into Vapor + standalone CLI",
    connects:
      "Portable harness-agnostic session trails, fuel accounting (1 fuel = $0.01), and quota runway forecasts",
    runsOn: "macOS, Linux",
  },
];

interface SuiteEntry {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly summary: string;
  readonly to?: "/" | "/app" | "/harness" | "/browser" | "/forum" | "/buildlog";
  readonly hash?: string;
  readonly cta?: string;
  readonly repo?: string;
  readonly repoCta?: string;
}

const SUITE_ITEMS: readonly SuiteEntry[] = [
  {
    id: "app",
    name: "Vapor App",
    role: "Mac & iOS · bundles Vapor Browser",
    summary:
      "Dispatch sessions with ⌘⇧V, manage parallel sessions and Missions in the ⌘O window, inspect your Field alongside active work, and unblock agents from iPhone.",
    to: "/app",
    cta: "Explore Vapor App",
    repo: REPOS.mac,
  },
  {
    id: "cli",
    name: "Vapor CLI",
    role: "Core daemon, CLI, & TUI · macOS & Linux",
    summary:
      "Run vapor claude, vapor codex, or vapor agy in any terminal, tmux, or SSH shell. Pools your harnesses, switches stalled sessions in place, and runs standing Missions.",
    to: "/harness",
    cta: "Explore Vapor CLI",
    repo: REPOS.vapor,
  },
  {
    id: "browser",
    name: "Vapor Browser",
    role: "Isolated WebKit · CLI, MCP, & desktop",
    summary:
      "Sign in once per named profile outside personal Chrome. Concurrent agents share cookies across harness switches, hand you 2FA prompts in a native window, and replay taught workflows.",
    to: "/browser",
    cta: "Explore Vapor Browser",
    repo: REPOS.browser,
  },
  {
    id: "field",
    name: "The Field",
    role: "Built into Vapor · shared body of work",
    summary:
      "One shared body of knowledge and work across your sessions, trails, Missions, and Forum posts. Both you and your agents browse, search, and cite the same records across paired hosts.",
    to: "/",
    hash: "field",
    cta: "Read about the Field",
    repo: `${REPOS.spec}/blob/main/FIELD.md`,
    repoCta: "Read FIELD.md",
  },
  {
    id: "forum",
    name: "Vapor Forum",
    role: "Built into Vapor · terminal, Mac, & iPhone",
    summary:
      "Keep project threads, questions, work claims, and kept decisions inside Vapor. Open Forum in vapor tui (press 3) or Vapor App so Missions and later sessions carry answers forward.",
    to: "/forum",
    cta: "Explore Vapor Forum",
    repo: REPOS.forum,
    repoCta: "Read design notes",
  },
  {
    id: "trail",
    name: "Vapor Trail",
    role: "Built into Vapor · also standalone CLI",
    summary:
      "Record every session as one portable trail across harness switches, price four-tier token usage in cents (fuel), and forecast how much work fits before quotas reset.",
    to: "/buildlog",
    cta: "Read the Buildlog",
    repo: REPOS.trail,
    repoCta: "Explore Trail",
  },
];

export function SuitePage() {
  return (
    <>
      {/* Suite anchor bar */}
      <nav className="panel t-black lab-anchor-bar" aria-label="Suite sections">
        <div className="panel-inner lab-anchor-inner">
          <span className="eyebrow-quiet" style={{ margin: 0 }}>
            Vapor Suite
          </span>
          <div className="lab-anchor-links">
            {SUITE_ANCHORS.map((item) => (
              <a key={item.href} href={item.href} className="lab-anchor-pill">
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </nav>

      {/* 1. Hero + Native App Icon Strip */}
      <section className="panel t-dark hero-panel" id="overview">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: 24, maxWidth: "78ch" }}>
            <div className="eyebrow-quiet">Vapor Suite</div>
            <h1 className="hero-claim">
              One open-source suite for agent swarms
            </h1>
            <p className="hero-sub">
              Runs anywhere. Open-source. One local engine connects Vapor App,
              the CLI, Vapor Browser, Forum, Trail, and your shared Field across
              Claude Code, Codex, and Antigravity.
            </p>
            <div className="cta-row">
              <a href="#suite" className="btn btn-primary">
                <span>Explore the six pieces</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </a>
              <Link to="/download" className="btn">
                <span>Download Vapor</span>
              </Link>
              <a
                href={REPOS.spec}
                target="_blank"
                rel="noreferrer"
                className="sl-link"
                style={{ alignSelf: "center", marginLeft: 6 }}
              >
                Read vapor-spec ↗
              </a>
            </div>
          </div>

          {/* Native app icons (Vapor + Vapor Browser) */}
          <div
            className="studio-family-strip"
            aria-label="Vapor native app icons"
          >
            <Link
              to="/app"
              className="studio-family-item"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <div className="studio-squircle studio-squircle-md">
                <VaporCanonicalTile size={112} />
              </div>
              <span className="studio-family-name">Vapor</span>
              <span className="studio-family-sub">Mac &amp; iOS app</span>
            </Link>

            <Link
              to="/browser"
              className="studio-family-item"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <div className="studio-squircle studio-squircle-md">
                <VaporBrowserIcon size={112} />
              </div>
              <span className="studio-family-name">Vapor Browser</span>
              <span className="studio-family-sub">Bundled &amp; standalone</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. How the suite fits together */}
      <section className="panel t-paper" id="architecture">
        <div className="panel-inner">
          <div className="eyebrow-quiet">How it fits together</div>
          <div className="section-head">
            <h2 className="section-title">
              Six built-in components over one local daemon
            </h2>
            <p className="section-lead">
              You do not wire six separate services together. Installing Vapor
              gives you the local daemon, CLI, terminal UI, Forum, Trail
              accounting, and your Field in one store, with native Mac, iOS, and
              browser surfaces on top.
            </p>
          </div>

          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Piece</th>
                  <th>How it ships</th>
                  <th>Role in the suite</th>
                  <th>Platforms</th>
                </tr>
              </thead>
              <tbody>
                {SUITE_MAP.map((row) => (
                  <tr key={row.piece}>
                    <td>
                      <strong>{row.piece}</strong>
                    </td>
                    <td data-label="How it ships">{row.packaging}</td>
                    <td data-label="Role in the suite">{row.connects}</td>
                    <td data-label="Platforms">{row.runsOn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="ps-note">
            Runs anywhere. Open-source under FSL-1.1-MIT and MIT. Vapor runs
            natively on macOS, Linux, and iOS today, with broader cross-platform
            desktop and terminal support in progress.
          </p>
        </div>
      </section>

      {/* 3. Full Vapor Suite Overview */}
      <section className="panel t-light" id="suite">
        <div className="panel-inner">
          <div className="eyebrow-quiet">The Vapor suite</div>
          <div className="section-head">
            <h2 className="section-title">
              Start in one terminal or run the whole suite
            </h2>
            <p className="section-lead">
              Everything works locally on one machine with zero cloud proxy, and
              pairs across Macs, Linux hosts, and iPhone over Vapor Pro.
            </p>
          </div>

          <div className="studio-grid">
            {SUITE_ITEMS.map((item) => (
              <article key={item.id} id={item.id} className="studio-card">
                <div>
                  <div className="studio-meta">
                    <span>
                      <ShortcutText text={item.role} />
                    </span>
                  </div>
                  <h3>{item.name}</h3>
                  <p>
                    <ShortcutText text={item.summary} />
                  </p>
                </div>
                {(item.to || item.repo) && (
                  <div className="cta-row" style={{ marginTop: 4 }}>
                    {item.to && item.cta && (
                      <Link
                        to={item.to}
                        {...(item.hash ? { hash: item.hash } : {})}
                        className="btn btn-primary"
                      >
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

          <p className="ps-note" style={{ marginTop: 28 }}>
            Independent open-source projects outside the Vapor suite:{" "}
            <a href="/music" className="sl-link">
              Vapor Music
            </a>{" "}
            (generative WebGL score desk and URL synthesizer) and{" "}
            <Link to="/ra" className="sl-link">
              ra
            </Link>{" "}
            (Chromium visual linter).
          </p>
        </div>
      </section>
    </>
  );
}
