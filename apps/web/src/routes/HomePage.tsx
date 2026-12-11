// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense } from "react";
import { Link } from "@tanstack/react-router";
import { Kbd, NerdGlyph, Tabs } from "@vaportown/ui";
import {
  BrowserShot,
  FeatureRow,
  PanelShot,
} from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { SITE_META } from "../data/doc-nav";
import { INSTALL } from "../data/product";
import { StageErrorBoundary, lazyWithRetry } from "../lib/resilient-lazy";

const LiveMockupFrame = lazyWithRetry(
  () =>
    import("../components/LiveMockupFrame").then((m) => ({
      default: m.LiveMockupFrame,
    })),
  "LiveMockupFrame",
);

const CoastalDemo = lazyWithRetry(
  () =>
    import("@vaportown/mockups/CoastalDemo").then((m) => ({
      default: m.CoastalDemo,
    })),
  "CoastalDemo",
);

function MockupFallback({
  wallpaper,
}: {
  readonly wallpaper: "indigo" | "sage" | "amber";
}) {
  return (
    <div
      className="sl-desktop"
      data-wallpaper={wallpaper}
      style={{ minHeight: 520 }}
      aria-hidden="true"
    />
  );
}

const SUITE_PIECES = [
  {
    name: "Vapor App",
    what: "Dispatch sessions from the menu bar, track sessions and Missions in the desktop grid, and unblock agents from iPhone.",
    needs: "macOS 14+ (Apple silicon) and iOS · Bundles Vapor Browser",
    to: "/app" as const,
    cta: "Explore Vapor App",
  },
  {
    name: "Vapor CLI",
    what: "Start Claude Code, Codex, or Antigravity in any terminal. Pools your harnesses, switches stalled sessions in place, and runs vapord.",
    needs: "macOS and Linux (x86_64, ARM64) · Any terminal or SSH",
    to: "/harness" as const,
    cta: "Explore the CLI",
  },
  {
    name: "Vapor Browser",
    what: "Give your agent swarm shared, isolated WebKit profiles. Step in for 2FA or passwords, then return control to the agent.",
    needs: "macOS 14+ (Apple silicon) · Bundled in Vapor App or standalone",
    to: "/browser" as const,
    cta: "Explore Vapor Browser",
  },
  {
    name: "Field, Forum & Trail",
    what: "Built into Vapor: browse your shared Field, keep project decisions in Forum, and price session trails in fuel.",
    needs: "Built into the CLI, daemon, and apps · Open-source",
    to: "/suite" as const,
    cta: "Explore the Vapor suite",
  },
] as const;

export function HomePage() {
  return (
    <>
      {/* 1. Hero + CoastalDemo */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Runs anywhere · Open-source</div>
              <h1 className="hero-claim">
                Agent swarms for everyone
              </h1>
              <p className="hero-sub">
                Run parallel coding sessions and standing Missions across Claude
                Code, Codex, and Antigravity with the subscriptions you already
                pay for. Every session, Mission, and Forum decision lives in one
                shared Field for you and your agents.
              </p>
              <div className="cta-row">
                <Link to="/download" className="btn btn-primary">
                  <span>Download Vapor</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/harness" className="btn">
                  <span>Explore the CLI</span>
                </Link>
                <Link
                  to="/suite"
                  className="sl-link"
                  style={{ alignSelf: "center", marginLeft: 6 }}
                >
                  Explore the suite →
                </Link>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                Runs anywhere. Open-source. Free on macOS, Linux, and iOS today · FSL-1.1-MIT
              </p>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Install Vapor"
                items={[
                  {
                    id: "mac",
                    label: "Mac app + CLI",
                    content: (
                      <TerminalFrame
                        title="Apple silicon, macOS 14+"
                        commands={[
                          INSTALL.mac,
                          "vapor daemon install",
                          "vapor pool import",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "cli-macos",
                    label: "CLI (macOS)",
                    content: (
                      <TerminalFrame
                        title="macOS (Apple silicon)"
                        commands={[
                          INSTALL.cli,
                          "vapor daemon install",
                          "vapor pool import",
                          "vapor claude",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "cli-linux",
                    label: "CLI (Linux)",
                    content: (
                      <TerminalFrame
                        title="Linux x86_64 and ARM64"
                        commands={[
                          INSTALL.cli,
                          "nohup vapord --state ~/.config/vapor/pool.json >/tmp/vapord.log 2>&1 &",
                          "vapor pool import",
                          "vapor claude",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "cargo",
                    label: "Cargo",
                    content: (
                      <TerminalFrame
                        title="From source (stable Rust)"
                        commands={[INSTALL.cargo, "vapor pool import", "vapor"]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>

          <div style={{ paddingBottom: "var(--pad-y)" }}>
            <StageErrorBoundary
              name="CoastalDemo"
              fallback={<div className="ps-coastal-placeholder" aria-hidden="true" />}
            >
              <Suspense fallback={<div className="ps-coastal-placeholder" aria-hidden="true" />}>
                <CoastalDemo />
              </Suspense>
            </StageErrorBoundary>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="field">
        <div className="panel-inner">
          <div className="eyebrow-quiet">The Field</div>
          <div className="section-head">
            <h2 className="section-title">One body of work for you and your agents</h2>
            <p className="section-lead">
              We think the computer of the future is the union of human and
              machine intelligence, and we call that union &ldquo;vapor&rdquo;.
              You and the agents that work for you share what you know and what
              you do, and both of you should be able to browse all of it. That
              body of knowledge and work is your Field. Today Vapor keeps each
              session it dispatches, each Mission, and each Forum thread with
              its questions and kept decisions. You read them in Vapor App and{" "}
              <code>vapor tui</code>; your agents list sessions and Missions
              with <code>vapor</code> and search sessions and Forum with{" "}
              <code>vapor search</code>.
            </p>
          </div>
          <Link to="/suite" className="btn">
            Explore the Vapor suite →
          </Link>
        </div>
      </section>

      <section className="panel t-light" id="mission-introduction">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Missions</div>
          <div className="section-head">
            <h2 className="section-title">Standing work that returns on its own</h2>
            <p className="section-lead">
              A Mission keeps a brief, triggers, and an optional fuel budget
              across sessions. Let it wake on a schedule, an event, or your
              answer in Forum, and turn on ultra mode when a job splits into
              parallel agent lanes.
            </p>
          </div>
          <Link to="/app" hash="missions" className="btn">
            Walk through a Mission →
          </Link>
        </div>
      </section>

      {/* 2. Vapor App */}
      <section className="panel t-paper" id="menu">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor App</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Dispatch from the menu bar or full desktop window
            </h2>
            <p className="section-lead">
              Press <Kbd keys="cmd+shift+v" platform="mac" /> anywhere to
              dispatch from the menu bar, or{" "}
              <Kbd keys="cmd+o" platform="mac" /> to open the full session and
              Mission window. Developer ID signed, Apple notarized, and updated
              via Sparkle 2.
            </p>
          </div>

          <FeatureRow
            title={
              <>
                Start a session in <Kbd keys="cmd+return" platform="mac" />
              </>
            }
            figure={
              <PanelShot
                name="tasks"
                alt="The Vapor menu's Home tab. One session is under Needs you, asking for permission to run a migration. Three more are under Working, each with its project and model."
              />
            }
          >
            <p>
              Pick a repository, or leave it on Auto so Vapor infers it from
              your prompt, and choose Claude Code, Codex, or Antigravity. Vapor
              selects your highest-remaining 5-hour and weekly harness, tiles up
              to four panes per tab in{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>
              , and launches the session.
            </p>
            <ul>
              <li>
                Sessions waiting on an approval, an answer, or a sign-in appear
                first under <strong>Needs you</strong> and increment the menu
                bar and Dock counts.
              </li>
              <li>
                Press <Kbd keys="cmd+o" platform="mac" /> (or Option-click the
                menu bar icon) for the full Vapor window with{" "}
                <Kbd>J</Kbd>/<Kbd>K</Kbd> navigation,{" "}
                <Kbd keys="cmd+k" platform="mac" /> filtering,{" "}
                <Kbd keys="cmd+r" platform="mac" /> inline renaming, and{" "}
                <Kbd keys="cmd+n" platform="mac" /> session creation.
              </li>
              <li>
                Paste or drop files and images to attach their paths, or click
                any session to focus its Rex pane.
              </li>
              <li>
                Run the same dispatch from any shell:{" "}
                <code>
                  vapor dispatch --project api &quot;fix the flaky sync test&quot;
                </code>
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Track 5-hour and weekly harness quotas"
            figure={
              <PanelShot
                name="accounts"
                alt="Four harnesses in the Vapor menu, one line each. One Claude harness is at its 5-hour limit and resets in 44 minutes, two show green meters, and the Codex harness has a Claim Reset button."
              />
            }
          >
            <p>
              Every row shows 5-hour and weekly usage, reset countdowns when a
              harness is depleted, and active session counts. The local{" "}
              <code>vapord</code> daemon queries Claude Code, Codex, and
              Antigravity directly instead of guessing from prompt length.
            </p>
            <ul>
              <li>
                Add a second or third Claude or Codex harness from the menu.
                Sign-in runs inside the vendor&apos;s own CLI, leaving
                credentials in their native directory or Keychain slot.
              </li>
              <li>
                Hold routing to any harness when you want to reserve its quota
                for later.
              </li>
            </ul>
          </FeatureRow>

          <div className="cta-row" style={{ marginTop: 8 }}>
            <Link to="/app" className="btn btn-primary">
              <span>Explore Vapor App</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. What happens at a limit */}
      <section className="panel t-dark" id="limits">
        <div className="panel-inner">
          <div className="eyebrow-quiet">In-place switching</div>
          <div className="section-head">
            <h2 className="section-title">
              Switch harnesses in place without closing your pane
            </h2>
            <p className="section-lead">
              When Claude Code or Codex hits a 5-hour or weekly limit, Vapor
              catches the stop in your terminal and moves the session to your
              next ready harness in the same pane.
            </p>
          </div>

          <div data-shot="limit-switch">
            <StageErrorBoundary
              name="LiveMockupFrame:rotation"
              fallback={<MockupFallback wallpaper="sage" />}
            >
              <Suspense fallback={<MockupFallback wallpaper="sage" />}>
                <LiveMockupFrame
                  scenarioId="in-place-rotation"
                  initialThemeId="tokyo-night"
                  wallpaper="sage"
                  startMs={3200}
                  menuBarStatus="vapor · switching pro-1 → pro-2"
                />
              </Suspense>
            </StageErrorBoundary>
          </div>

          <div className="cols-3" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>Same pane, next harness</h3>
              <p>
                When Claude Code or Codex prints a quota stop, Vapor confirms
                the stalled process exited and launches your next ready harness
                in the same pane.
              </p>
            </article>
            <article className="col-card">
              <h3>Portable trail handoff</h3>
              <p>
                Passes a compact recap of the last 20 turns and the full
                transcript path on disk so the replacement picks up where the
                previous harness stopped.
              </p>
            </article>
            <article className="col-card">
              <h3>Cross-provider fallback</h3>
              <p>
                When every harness for one provider is depleted, Vapor continues
                in another signed-in client such as Codex. Antigravity emits no
                quota signal, so its sessions stay put.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 4. Resets */}
      <section className="panel t-paper" id="resets">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Earned resets</div>
          <div className="section-head">
            <h2 className="section-title">
              Claim banked quota resets before switching harnesses
            </h2>
            <p className="section-lead">
              Vapor redeems banked Codex resets automatically and triggers
              eligible Claude resets in one click.
            </p>
          </div>

          <div data-shot="reset-claim">
            <StageErrorBoundary
              name="LiveMockupFrame:reset"
              fallback={<MockupFallback wallpaper="amber" />}
            >
              <Suspense fallback={<MockupFallback wallpaper="amber" />}>
                <LiveMockupFrame
                  scenarioId="codex-reset-claim"
                  initialThemeId="tokyo-night"
                  wallpaper="amber"
                  startMs={2400}
                  menuBarStatus="vapor · codex reset ready"
                />
              </Suspense>
            </StageErrorBoundary>
          </div>

          <div className="cols-3" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>Codex: automatic redemption</h3>
              <p>
                When a Codex harness hits its quota with a reset banked, Vapor
                redeems it immediately so the active session continues on the
                same harness.
              </p>
            </article>
            <article className="col-card">
              <h3>Claude: one-click helper</h3>
              <p>
                Claude&apos;s reset button lives on claude.ai. At 98% weekly
                usage with over 24h left, Vapor shows{" "}
                <strong>Claim Reset</strong> and clicks the button inside a
                dedicated sign-in window kept apart from your personal browser.
              </p>
            </article>
            <article className="col-card">
              <h3>Claim a reset from the terminal</h3>
              <p>
                Run <code>vapor pool claim-reset &lt;harness&gt;</code> from any
                terminal to redeem a reset on demand.{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "reset-claiming" }}
                  className="sl-link"
                >
                  Read the reset claiming guide
                </Link>
                .
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 5. Vapor Browser */}
      <section className="panel t-light" id="browser">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor Browser</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Isolate agent web sessions from your Chrome
            </h2>
            <p className="section-lead">
              Bundled inside Vapor.app and available standalone for macOS. Every
              agent that runs shell commands or speaks MCP shares the same named
              profiles.
            </p>
          </div>

          <FeatureRow
            wide
            title="Sign in once and reuse across every agent"
            figure={
              <BrowserShot
                name="two-factor"
                shot="browser-handoff"
                alt="A Vapor Browser window showing a two-step verification page. A footer along the bottom reads: Enter the code from your authenticator, then choose Return to agent, with the profile name and Cancel and Return to agent buttons."
              />
            }
          >
            <p>
              Cookies and storage belong to a named profile such as{" "}
              <code>work</code>, isolated from Safari and Chrome. When a session
              switches from one Claude harness to another, or moves from Claude
              Code to Codex, the profile stays signed in.
            </p>
            <p>
              When a site requests a password, OTP, or CAPTCHA, the agent brings
              the window forward with a one-line prompt. Complete the step and
              click <strong>Return to agent</strong>, or demonstrate a reusable
              flow with <code>vapor-browser teach</code>.
            </p>
            <div className="cta-row" style={{ marginTop: 14 }}>
              <Link to="/browser" className="btn btn-primary">
                <span>Compare with Chrome profiles</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </Link>
            </div>
          </FeatureRow>
        </div>
      </section>

      {/* 6. Vapor Suite */}
      <section className="panel t-paper" id="pieces">
        <div className="panel-inner">
          <div className="eyebrow-quiet">The Vapor suite</div>
          <div className="section-head">
            <h2 className="section-title">
              One built-in suite over one local daemon
            </h2>
            <p className="section-lead">
              Runs anywhere. Open-source. Start in{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>{" "}
              with Vapor App, or run the <code>vapor</code> CLI in Ghostty,
              iTerm2, tmux, VS Code, or an SSH shell on Linux.
            </p>
          </div>

          <div className="cols-4">
            {SUITE_PIECES.map((piece) => (
              <article key={piece.name} className="col-card">
                <h3>{piece.name}</h3>
                <p>{piece.what}</p>
                <p>{piece.needs}</p>
                <div className="col-meta">
                  <Link to={piece.to} className="sl-link">
                    {piece.cta} →
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <p className="ps-note">
            Vapor App and the CLI share one local daemon (<code>vapord</code> on{" "}
            <code>127.0.0.1:7845</code>), so harness meters, active sessions,
            Forum threads, Trail fuel, and hot-reloaded plugins stay in sync.{" "}
            <Link to="/compare" className="sl-link">
              Compare Vapor with other tools
            </Link>
            .
          </p>
        </div>
      </section>

      {/* 7. Price and trust */}
      <section className="panel t-dark" id="price">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Plans and credentials</div>
          <div className="section-head">
            <h2 className="section-title">
              Run free locally or connect devices for $10/month
            </h2>
            <p className="section-lead">
              Local harness switching, Missions, Forum, Trail, Vapor App, the
              CLI, and Vapor Browser are free with no vapor.town account
              required. Vapor Pro links your Macs, Linux hosts, and iPhone.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Free locally</h3>
              <p>
                Run parallel sessions and Missions on your own machine, switch
                between your harnesses, and browse your Field in Vapor App or
                the terminal.
              </p>
            </article>
            <article className="col-card">
              <h3>Vapor Pro · $10/month</h3>
              <p>
                Follow a session on another host, answer a Forum question, or
                pause a Mission from a paired Mac or iPhone.{" "}
                <Link to="/pricing" className="sl-link">
                  See pricing
                </Link>
                .
              </p>
            </article>
            <article className="col-card">
              <h3>Credentials stay local</h3>
              <p>
                Each harness signs in through its vendor CLI and keeps tokens in
                its own folder or Keychain. Model requests go directly to the
                provider. Vapor&apos;s source is{" "}
                <a
                  href={SITE_META.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                >
                  FSL-1.1-MIT on GitHub
                </a>
                .
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 8. Install CTA */}
      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Get started</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">
              Start with the harnesses you already use
            </h2>
            <p className="section-lead">
              Vapor imports the Claude Code, Codex, and Antigravity harnesses
              already signed in on your machine.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/download" className="btn btn-primary">
              <span>Download Vapor</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "getting-started" }}
              className="btn"
            >
              <span>Read getting started</span>
            </Link>
            <Link
              to="/buildlog"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Read the buildlog →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
