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
import { CLI_QUICK_HOSTS, CARGO_NEXT, CLI_QUICK_NOTE, CLI_QUICK_SETUP, CLI_RECOVERY, HANDOFF_SUMMARY, INSTALL, HOME, MAC_DMG_URL, MAC_FIRST_RUN, MAC_VERSION, REPOS, ROTATION_CHECK } from "../data/product";
import { WORK } from "../data/work";
import { BOOKING_PATH, BOOKING_REQUIREMENT, ENTERPRISE_PRICE } from "../data/enterprise";
import { trackEvent } from "../lib/analytics";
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

const PIECES = [
  {
    name: "Vapor for Mac",
    what: "Check meters from the menu bar. Open the session window to see what finished and what needs your answer.",
    needs: "Apple silicon Mac, macOS 14+. Local dispatch needs Rex on macOS 15+.",
    to: "/app" as const,
    cta: "See the Mac app",
  },
  {
    name: "Vapor CLI",
    what: "Start Claude Code, Codex, or Antigravity in your terminal. Vapor starts the client you chose and weighs quota, reset time, and active sessions when picking a harness.",
    needs: "macOS (Apple silicon) and Linux (x86_64, ARM64)",
    to: "/harness" as const,
    cta: "Inspect CLI commands",
  },
  {
    name: "Vapor Browser",
    what: "Give agents a browser profile for each account. Step in to sign in, then return the page to the agent.",
    needs: "Apple silicon Mac, macOS 14+ · Bundled or standalone",
    to: "/browser" as const,
    cta: "See browser isolation",
  },
  {
    name: "Vapor Studio",
    what: "Trace usage with Trail, play a score in Vapor Music, or explore a sample Forum thread.",
    needs: "Tools for music, usage, and shared project work",
    to: "/studio" as const,
    cta: "Open Vapor Studio",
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
              <div className="eyebrow-quiet">Mac, iOS, and CLI</div>
              <h1 className="hero-claim">
                {HOME.title}
              </h1>
              <p className="hero-sub">
                {HOME.summary}
              </p>
              <div className="cta-row">
                <Link
                  to="/download"
                  className="btn btn-primary"
                  onClick={() => void trackEvent("download_cta_clicked", { cta_location: "home_hero", cta_target: "download" })}
                >
                  <span>Download Vapor</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/harness" className="btn">
                  <span>Explore the CLI</span>
                </Link>
                <Link to="/app" className="sl-link" style={{ alignSelf: "center", marginLeft: 6 }}>
                  See the Mac app →
                </Link>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                {HOME.terms} ·{" "}
                <Link to="/vision" className="sl-link">
                  Read the manifesto →
                </Link>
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
                      <div style={{ padding: "16px 18px 18px", display: "grid", gap: 10, border: "1px solid var(--rule)", borderRadius: 10, background: "var(--surface-sub)" }}>
                        <div className="ps-note" style={{ margin: 0 }}>
                          Apple silicon, macOS 14+ · v{MAC_VERSION}
                        </div>
                        <div className="cta-row" style={{ margin: 0 }}>
                          <a
                            href={MAC_DMG_URL}
                            className="btn btn-primary"
                            onClick={() =>
                              void trackEvent("download_cta_clicked", {
                                cta_location: "home_hero_mac_card",
                                cta_target: "mac_dmg",
                              })
                            }
                          >
                            <span>Download Vapor for Mac</span>
                            <NerdGlyph name="arrowRight" size="sm" />
                          </a>
                        </div>
                        <p className="ps-note" style={{ margin: 0 }}>
                          {MAC_FIRST_RUN}
                        </p>
                        <div className="ps-note" style={{ margin: 0, display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" }}>
                          <Link to="/download" hash="mac" className="sl-link" style={{ display: "inline-flex", alignItems: "center", minHeight: 28 }}>
                            Install via terminal →
                          </Link>
                          <a
                            href={`${REPOS.mac}/releases`}
                            target="_blank"
                            rel="noreferrer"
                            className="sl-link"
                            style={{ display: "inline-flex", alignItems: "center", minHeight: 28 }}
                          >
                            All releases
                          </a>
                        </div>
                      </div>
                    ),
                  },
                  {
                    id: "cli",
                    label: "CLI only",
                    content: (
                      <>
                        <p className="ps-note">{CLI_QUICK_NOTE}</p>
                        <TerminalFrame title={CLI_QUICK_HOSTS} copyEventTarget="cli" commands={[CLI_QUICK_SETUP]} />
                        <a className="sl-link" href="/docs/getting-started#start-service">{CLI_RECOVERY}</a>
                      </>
                    ),
                  },
                  {
                    id: "cargo",
                    label: "Cargo",
                    content: (
                      <>
                        <TerminalFrame
                          title="Stable Rust · CLI without Trail"
                          copyEventTarget="cargo"
                          commands={[INSTALL.cargo]}
                        />
                        <a className="sl-link" href="/docs/getting-started#start-service">{CARGO_NEXT}</a>
                      </>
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

      <section className="panel t-light" id="mission-introduction">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Missions</div>
          <div className="section-head">
            <h2 className="section-title">Start with one prompt</h2>
            <p className="section-lead">
              {WORK.mission} Ask an agent to check the first exercise in a synth guide.
              Give it a reason to come back when the next sound pack arrives.
            </p>
          </div>
          <Link to="/app" hash="missions" className="btn">Walk through a Mission →</Link>
        </div>
      </section>

      <section className="panel t-paper" id="field">
        <div className="panel-inner">
          <div className="eyebrow-quiet">The Field</div>
          <div className="section-head">
            <h2 className="section-title">Find the decision behind the work</h2>
            <p className="section-lead">
              {WORK.field} When the musician chooses Lantern, keep the answer in the
              project thread. Find it in Forum on your Mac or run{" "}
              <code>vapor search Lantern</code> on the host.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/forum" className="btn btn-primary">See a project discussion</Link>
            <Link to="/vision" className="sl-link">Read the manifesto</Link>
            <Link to="/buildlog" className="sl-link">Inspect the velocity buildlog</Link>
          </div>
        </div>
      </section>

      {/* 2. Vapor for Mac */}
      <section className="panel t-paper" id="menu">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor for Mac</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Dispatch from the menu bar or full desktop window
            </h2>
            <p className="section-lead">
              Press <Kbd keys="cmd+shift+v" platform="mac" /> to open the menu bar panel.
              From there, press <Kbd keys="cmd+o" platform="mac" /> to see all your sessions.
              The app runs on Apple silicon with macOS 14 or later. Launching a pane requires Rex and macOS 15 or later.
            </p>
          </div>

          <FeatureRow
            title={
              <>
                Enter a prompt and press <Kbd keys="cmd+return" platform="mac" />
              </>
            }
            figure={
              <PanelShot
                name="tasks"
                alt="The Vapor menu lists one session waiting for permission under Needs you and two sessions under Working."
              />
            }
          >
            <p>
              Start with <code>@project</code> to name the repository, or let
              Vapor infer it from your prompt. To let Cloud Relay choose a Mac, use{" "}
              <strong>Auto</strong> with Ultra off. If several Macs are listed, choose one before
              using a specific model or Ultra.
              Vapor picks an eligible harness, tiles up
              to four panes per tab in{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>
              , and launches the agent.
            </p>
            <ul>
              <li>
                Sessions waiting on a permission, an answer, or a sign-in appear
                first under <strong>Needs you</strong> and increment the menu
                bar and Dock badge counts.
              </li>
              <li>
                From the menu bar panel, press <Kbd keys="cmd+o" platform="mac" /> to
                open the full window. Press <Kbd keys="cmd+k" platform="mac" /> to filter
                sessions or <Kbd keys="cmd+n" platform="mac" /> to focus the prompt above the grid.
              </li>
              <li>
                Click a session in the menu bar panel to open it in Vapor.
                If the session has a Rex pane, Option-click to open it in Rex.
              </li>
              <li>
                To start a session from a shell, run{" "}
                <code>vapor dispatch --project api &quot;fix the flaky sync test&quot;</code>.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Track 5-hour and weekly quotas"
            figure={
              <PanelShot
                name="accounts"
                alt="Four harnesses in the Vapor menu. A Claude subscription resets in 44 minutes, and the team Codex subscription has a Claim reset button."
              />
            }
          >
            <p>
              Each harness shows the usage windows its provider reports. In Settings,
              look for a countdown if the provider supplies a reset time. The local{" "}
              <code>vapord</code> service checks Claude Code, Codex, and Antigravity.
            </p>
            <ul>
              <li>
                On this Mac, choose Add harness to sign in to another Claude or Codex subscription.
                Choose Sign in and finish in your browser.
              </li>
              <li>
                Pause routing to any harness when you want to reserve its quota
                for later.
              </li>
            </ul>
          </FeatureRow>

          <div className="cta-row" style={{ marginTop: 8 }}>
            <Link to="/app" className="btn btn-primary">
              <span>See the Mac app</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. What happens at a limit */}
      <section className="panel t-dark" id="limits">
        <div className="panel-inner">
          <div className="eyebrow-quiet">In-place rotation</div>
          <div className="section-head">
            <h2 className="section-title">
              Rotate subscriptions in place without closing your pane
            </h2>
            <p className="section-lead">
              When Claude Code or Codex reaches a five-hour or weekly limit,
              Vapor looks for a way to continue. A banked Codex reset can keep
              the current session running.
            </p>
          </div>

          <div data-shot="limit-switch">
            <StageErrorBoundary name="LiveMockupFrame:rotation" fallback={<MockupFallback wallpaper="sage" />}>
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
              <h3>Check before switching</h3>
              <p>{ROTATION_CHECK}</p>
            </article>
            <article className="col-card">
              <h3>What carries over</h3>
              <p>{HANDOFF_SUMMARY}</p>
            </article>
            <article className="col-card">
              <h3>Choose who can take over</h3>
              <p>
                If no harness from the same provider is ready, Vapor can try
                another provider when routing allows it. A native Claude resume
                stays with Claude Code.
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
              Claim a quota reset before switching harnesses
            </h2>
            <p className="section-lead">
              At a Codex limit, Vapor can use a banked reset. On Mac, you
              decide when to request a Claude reset.
            </p>
          </div>

          <div data-shot="reset-claim">
            <StageErrorBoundary name="LiveMockupFrame:reset" fallback={<MockupFallback wallpaper="amber" />}>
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
              <h3>Use a banked Codex reset</h3>
              <p>
                When a Codex session hits a limit, Vapor can redeem one banked
                reset automatically for that window. The session can continue
                on the same harness.
              </p>
            </article>
            <article className="col-card">
              <h3>Review a Claude offer</h3>
              <p>
                Check the usage settings on claude.ai to see an offer. In Vapor
                for Mac, both <strong>Check for reset</strong> and{" "}
                <strong>Claim reset</strong> can redeem it.
              </p>
            </article>
            <article className="col-card">
              <h3>Claim a reset from the terminal</h3>
              <p>
                Run <code>vapor harness claim-reset &lt;id&gt;</code> with the
                harness ID. Check your usage after submitting a request.{" "}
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

      {/* 4b. Multi-forge PR Shepherd & /btw messaging */}
      <section className="panel t-dark" id="pr-shepherd">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Code review</div>
          <div className="section-head">
            <h2 className="section-title">Follow a review after the session ends</h2>
            <p className="section-lead">
              Vapor tracks pull requests, merge requests, and patches across 10 Git forge families.
              If an upstream fix lands after you close the terminal, you can pick up the follow-up on the same host.
            </p>
          </div>

          <div className="cols-3">
            <article className="col-card">
              <h3>Track an upstream fix</h3>
              <p>Use <code>vapor prs</code> to follow a review across restarts. Check pending work when you return to the project.</p>
            </article>
            <article className="col-card">
              <h3>Watch a build</h3>
              <p>Run <code>vapor land --no-merge</code> in a Vapor session to hear about failed checks without authorizing a merge.</p>
            </article>
            <article className="col-card">
              <h3>Ask another session</h3>
              <p>Send a question with <code>vapor msg</code>. Vapor uses <code>/btw</code> where supported and waits if someone is typing.</p>
            </article>
          </div>

          <div className="cta-row" style={{ marginTop: 22 }}>
            <Link to="/harness" hash="forges" className="btn btn-primary">
              <span>Check forge support</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/blog/$slug"
              params={{ slug: "multi-forge-pr-shepherd-and-btw-messaging" }}
              className="btn"
            >
              <span>Read the multi-forge guide</span>
            </Link>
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
              Bundled inside Vapor.app and available standalone for macOS. Any
              agent that runs shell commands or speaks MCP can share its named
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
              work, isolated from Safari and Chrome. When a task
              rotates from one Claude subscription to another, or moves from
              Claude Code to Codex, the profile stays signed in.
            </p>
            <p>
              When a site requests a password, OTP, or CAPTCHA, the agent brings
              the window forward with a one-line prompt. Complete the step and
              click <strong>Return to agent</strong>, or demonstrate a workflow
              with <code>vapor-browser teach</code>.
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

      {/* 6. Modular */}
      <section className="panel t-paper" id="pieces">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Modular tools</div>
          <div className="section-head">
            <h2 className="section-title">
              Run one tool or the full suite
            </h2>
            <p className="section-lead">
              Vapor for Mac dispatches tasks into{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>{" "}
              panes. The <code>vapor</code> CLI runs in Ghostty, iTerm2, tmux,
              VS Code, or an SSH session on Linux.
            </p>
          </div>

          <div className="cols-4">
            {PIECES.map((piece) => (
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
            Vapor.app and the CLI share one local background service (
            <code>vapord</code> on <code>127.0.0.1:7845</code>), so usage
            meters, active sessions, and hot-reloaded plugins stay in sync
            across both.{" "}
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
              Run free locally or connect devices with Vapor Pro
            </h2>
            <p className="section-lead">
              Use Vapor for Mac, the CLI, and Vapor Browser locally for free
              without a Vapor account. Vapor Pro connects Mac and Linux hosts.
              Pairing an iPhone also requires access to the iOS test build.
            </p>
          </div>
          <div className="cols-4">
            <article className="col-card">
              <h3>Free locally</h3>
              <p>
                Run Missions on your own machine, switch between your provider
                accounts, and open sessions in the Mac app or your terminal.
              </p>
            </article>
            <article className="col-card">
              <h3>Vapor Pro</h3>
              <p>
                Check a session on another machine, answer a project question,
                or pause a Mission from a paired device.
              </p>
              <Link to="/pricing" className="sl-link">See pricing</Link>
            </article>
            <article className="col-card">
              <h3>Vapor Enterprise</h3>
              <p>
                {ENTERPRISE_PRICE}. Work with Vapor creator Ben Guo on adoption
                and managing agent swarms. {BOOKING_REQUIREMENT}
              </p>
              <a className="sl-link" href={BOOKING_PATH}>Book a call</a>
            </article>
            <article className="col-card">
              <h3>Credentials stay local</h3>
              <p>
                Each account signs in through its vendor CLI and keeps tokens in
                its own folder or Keychain. Model requests go directly to the
                provider.
              </p>
              <a href={SITE_META.repoUrl} target="_blank" rel="noreferrer" className="sl-link">
                FSL-1.1-MIT on GitHub
              </a>
            </article>
          </div>
        </div>
      </section>

      {/* 8. Install CTA */}
      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Get started</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">Start with the accounts you already use</h2>
            <p className="section-lead">
              Vapor imports the Claude Code, Codex, and Antigravity accounts
              already signed in on your machine.
            </p>
          </div>
          <div className="cta-row">
            <Link
              to="/download"
              className="btn btn-primary"
              onClick={() => void trackEvent("download_cta_clicked", { cta_location: "home_footer_cta", cta_target: "download" })}
            >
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
              to="/vision"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Read the manifesto →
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
