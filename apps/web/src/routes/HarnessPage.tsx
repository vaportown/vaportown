// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { FORGE_COVERAGE } from "../data/forges";
import { CLI, CLI_HOST_SETUP, CONTINUATION_NOTE, HANDOFF_SUMMARY, REPOS, ROTATION_CHECK } from "../data/product";
import {
  CLI_FIRST_SESSION,
  CLI_LAUNCH_NOTE,
  CLI_STATUS_COMMANDS,
  CLI_VERSION_NOTE,
  HOST_STATUS_EXAMPLES,
  HOST_STATUS_NOTE,
  LAND_MERGE,
  LAND_WATCH,
  REX_DISPATCH,
} from "../data/terminal-examples";
import { trackEvent } from "../lib/analytics";

const LiveMockupFrame = lazy(() =>
  import("../components/LiveMockupFrame").then((m) => ({
    default: m.LiveMockupFrame,
  })),
);

const COMMANDS = [
  [
    "vapor claude · vapor codex · vapor agy",
    CLI_LAUNCH_NOTE,
  ],
  [
    "vapor",
    "Open the full-screen terminal UI showing 5-hour and weekly usage, reset timers, and active sessions.",
  ],
  [
    "vapor harness import",
    "Find local sign-ins for Claude Code, Codex, and Antigravity.",
  ],
  [
    "vapor harness add … --config-dir <dir>",
    "Register an additional subscription stored in its own CLI configuration folder.",
  ],
  [
    "vapor harness ls · status",
    "List harnesses, routing states, and active session counts.",
  ],
  [
    "vapor harness hold · unhold",
    "Pause routing to a harness or return it to the pool.",
  ],
  [
    "vapor harness claim-reset <id>",
    "Redeem a banked Codex reset or trigger the Claude reset helper.",
  ],
  [
    REX_DISPATCH,
    "Start Codex in a Rex pane. Rules and plugins can suggest where to put the pane.",
  ],
  [
    "vapor sessions",
    "List sessions you started in the app or from a terminal.",
  ],
  [
    "vapor plugin new · ls · reload · test · eject",
    "Scaffold a plugin, list active manifests, hot-reload ~/.config/vapor/plugins/, send a test event, or eject builtin:session-namer.",
  ],
  [
    "vapor login · vapor cloud status · vapor logout",
    "Pair this machine with Vapor Pro Cloud Relay or inspect connected hosts.",
  ],
  [
    "vapor daemon install · start · stop · status",
    "Manage the LaunchAgent on macOS or the systemd user service on Linux.",
  ],
  [
    "vapor land --no-merge",
    `${LAND_WATCH} Follow checks without authorizing a merge. Run vapor land --forges to check support.`,
  ],
  [
    "vapor land --merge [--method <strategy>]",
    `${LAND_MERGE} Choose squash (default), merge, or rebase where supported.`,
  ],
  [
    "vapor prs track · list · forges · sweep · revivals · ack",
    "Track reviews across restarts and inspect follow-ups after the original session closes.",
  ],
  [
    "vapor msg send <id> <msg> --mode btw --expect-reply · reply",
    "Ask another session a question. If side chat is unavailable, delivery waits for an idle prompt.",
  ],
  [
    "vapor doctor",
    "Check vapord, Rex, Vapor Browser, and your sign-ins. Pass --json for automation.",
  ],
] as const;

const SETUPS = [
  {
    setup: "Any macOS terminal",
    where: "Ghostty, iTerm2, Kitty, Alacritty, VS Code, Terminal",
    how: "Run vapor claude wherever you normally run claude. Keybindings, themes, and shell aliases stay untouched.",
  },
  {
    setup: "Linux, SSH, and tmux",
    where: "Remote dev boxes, tmux panes, mosh sessions",
    how: "Native static binaries for Linux x86_64 and ARM64. Runs headlessly over SSH without a desktop session.",
  },
  {
    setup: "Paired with Rex",
    where: "Rex terminal",
    how: "Adds vapor dispatch, tab status badges, and 2×2 pane tiling shared with Vapor for Mac.",
  },
  {
    setup: "Several machines",
    where: "Laptop, desktop, and Linux build hosts",
    how: "Sign in on each host where you start clients. Inspect another host over SSH or use vapor login to pair hosts with Vapor Pro Cloud Relay.",
  },
] as const;

export function HarnessPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8, paddingBottom: "var(--pad-y)" }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Cross-platform CLI</div>
              <h1 className="hero-claim">{CLI.title}</h1>
              <p className="hero-sub">{CLI.summary}</p>
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "getting-started" }}
                  className="btn btn-primary"
                >
                  <span>Read quickstart</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/app" className="btn">
                  <span>Explore the app</span>
                </Link>
                <a
                  href={REPOS.vapor}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                  style={{ alignSelf: "center", marginLeft: 6 }}
                >
                  View on GitHub ↗
                </a>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                Free on macOS (Apple silicon) and Linux (x86_64, ARM64) · FSL-1.1-MIT
              </p>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Vapor CLI examples"
                items={[
                  {
                    id: "wrap",
                    label: "Start an agent",
                    content: (
                      <>
                        <p className="ps-note" style={{ margin: "0 0 12px" }}>
                          Sign in to Claude Code first. If Vapor runs on this host, skip the installer.
                        </p>
                        <TerminalFrame
                          title="New host on macOS or Linux with systemd"
                          copyEventTarget="cli"
                          commands={[...CLI_HOST_SETUP.split("\n"), ...CLI_STATUS_COMMANDS]}
                        />
                        <p className="ps-note" style={{ margin: "12px 0" }}>
                          {CLI_VERSION_NOTE}{" "}
                          <Link to="/docs/$slug" params={{ slug: "getting-started" }} hash="quickstart" className="sl-link">
                            Check the launch settings.
                          </Link>
                        </p>
                        <TerminalFrame
                          title="Start Claude Code with manual approvals"
                          copyEventTarget="cli"
                          commands={[CLI_FIRST_SESSION]}
                        />
                      </>
                    ),
                  },
                  {
                    id: "accounts",
                    label: "Your sign-ins",
                    content: (
                      <TerminalFrame
                        title="Check versions, sign-ins, and quota"
                        copyEventTarget="harness_pool"
                        commands={[...CLI_STATUS_COMMANDS, "vapor harness ls", "vapor harness status"]}
                      />
                    ),
                  },
                  {
                    id: "fleet",
                    label: "Two machines",
                    content: (
                      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)" }}>
                        {HOST_STATUS_EXAMPLES.map(({ title, note, command }) => (
                          <div key={command}>
                            <p className="ps-note" style={{ margin: "0 0 8px" }}>{note}</p>
                            <TerminalFrame title={title} copyEventTarget="harness_fleet" commands={[command]} />
                          </div>
                        ))}
                        <p className="ps-note" style={{ margin: 0 }}>
                          {HOST_STATUS_NOTE}{" "}
                          <Link to="/docs/$slug" params={{ slug: "pool-and-rex" }} hash="two-machines" className="sl-link">
                            Inspect a second host over SSH.
                          </Link>
                        </p>
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. What happens at a limit */}
      <section className="panel t-paper" id="limits">
        <div className="panel-inner">
          <div className="eyebrow-quiet">In-place rotation</div>
          <div className="section-head">
            <h2 className="section-title">
              What happens when a session reaches a limit
            </h2>
            <p className="section-lead">
              When Claude Code or Codex hits a 5-hour or weekly quota, Vapor
              can switch harnesses without closing the pane.
            </p>
          </div>

          <Suspense
            fallback={
              <div
                className="sl-desktop"
                data-wallpaper="sage"
                style={{ minHeight: 520 }}
                aria-hidden="true"
              />
            }
          >
            <LiveMockupFrame
              scenarioId="in-place-rotation"
              initialThemeId="tokyo-night"
              wallpaper="sage"
              startMs={3200}
              menuBarStatus="vapor · switching pro-1 → pro-2"
            />
          </Suspense>

          <div className="cols-4" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>1. Detect the limit</h3>
              <p>
                Vapor reads the terminal screen for a five-hour or weekly
                limit in Claude Code or Codex.
              </p>
            </article>
            <article className="col-card">
              <h3>2. Try a reset</h3>
              <p>
                If Codex has a banked reset, Vapor tries it first. A successful
                reset keeps you on the same harness.
              </p>
            </article>
            <article className="col-card">
              <h3>3. Check the replacement</h3>
              <p>{ROTATION_CHECK}</p>
            </article>
            <article className="col-card">
              <h3>4. Hand off context</h3>
              <p>{HANDOFF_SUMMARY}</p>
            </article>
          </div>
          <p className="ps-note">
            Vapor tries the same provider first. If routing permits a switch to
            another provider, the transcript details depend on the source and
            destination. <Link to="/docs/$slug" params={{ slug: "in-place-rotation" }}>See what carries over</Link>.
          </p>

          <div className="section-head" style={{ marginTop: 44 }}>
            <h2 className="section-title">
              Supervise running sessions without stealing control
            </h2>
            <p className="section-lead">
              Choose who answers startup prompts and when to retry an interrupted turn.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Workspace trust prompt</h3>
              <p>
                Approves the startup directory prompt strictly for the folder
                where you launched the agent (or its git repo in Codex). Disable
                with <code>--no-auto-approve</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>Transient API errors</h3>
              <p>
                {CONTINUATION_NOTE} Use <code>--no-auto-continue</code> to skip retries.
              </p>
            </article>
            <article className="col-card">
              <h3>Blocked-session status</h3>
              <p>
                Check which sessions need permission, an answer, or a sign-in.
                Open Sessions in Vapor for Mac or use the{" "}
                <a href="#commands" className="sl-link">CLI commands</a> below.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 2b. Multi-forge PR Shepherd, landing, and /btw messaging */}
      <section className="panel t-light" id="forges">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Code review</div>
          <div className="section-head">
            <h2 className="section-title">Check support across 10 Git forge families</h2>
            <p className="section-lead">
              A GitHub pull request can merge automatically. A SourceHut patch needs a maintainer.
              Check the row for your host before you give Vapor permission to merge.
            </p>
          </div>

          <div className="cols-3" style={{ marginBottom: 28 }}>
            <article className="col-card">
              <h3>Track an upstream fix</h3>
              <p>Use <code>vapor prs</code> to follow a review across restarts. Check pending work when you return to the project.</p>
            </article>
            <article className="col-card">
              <h3>Watch a build</h3>
              <p>{LAND_WATCH} Run <code>vapor land --no-merge</code> to follow checks without authorizing a merge.</p>
              <p>{LAND_MERGE} To do so, run <code>vapor land --merge</code>.
                Add <code>--method</code> to that command to choose squash (default), merge, or rebase where supported.</p>
            </article>
            <article className="col-card">
              <h3>Ask another session</h3>
              <p>Send a question with <code>vapor msg</code>. Vapor uses <code>/btw</code> where supported and waits if someone is typing.</p>
            </article>
          </div>

          <div className="doc-table-wrap" style={{ marginBottom: 24 }}>
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Forge</th>
                  <th>Item</th>
                  <th>Auth / CLI</th>
                  <th>PR Shepherd (<code>vapor prs</code>)</th>
                  <th>Landing (<code>vapor land</code>)</th>
                  <th>Self-hosted</th>
                </tr>
              </thead>
              <tbody>
                {FORGE_COVERAGE.map((row) => (
                  <tr key={row.forge}>
                    <td>
                      <strong>{row.forge}</strong>
                    </td>
                    <td data-label="Item">{row.term}</td>
                    <td data-label="Auth / CLI">
                      <code>{row.auth}</code>
                    </td>
                    <td data-label="PR Shepherd (vapor prs)">{row.prs}</td>
                    <td data-label="Landing (vapor land)">{row.land}</td>
                    <td data-label="Self-hosted">{row.selfHosted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <TerminalFrame
            title="Inspect forge support and active watches"
            copyEventTarget="harness_forges"
            commands={["vapor land --forges", "vapor land --list"]}
          />

          <div className="cta-row" style={{ marginTop: 22 }}>
            <Link
              to="/blog/$slug"
              params={{ slug: "multi-forge-pr-shepherd-and-btw-messaging" }}
              className="btn btn-primary"
            >
              <span>Read how checks work</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Commands */}
      <section className="panel t-dark" id="commands">
        <div className="panel-inner">
          <div className="eyebrow-quiet">CLI reference</div>
          <div className="section-head">
            <h2 className="section-title">
              Manage subscriptions and sessions from the shell
            </h2>
            <p className="section-lead">
              The CLI and Vapor for Mac share the same local <code>vapord</code>{" "}
              service. {CLI_VERSION_NOTE} Check both versions with{" "}
              <code>vapor --version</code> and <code>vapor daemon status</code>.
            </p>
          </div>
          <div className="sl-cli-layout">
            <div className="doc-table-wrap" style={{ margin: 0 }}>
              <table className="doc-table cmp-table">
                <tbody>
                  {COMMANDS.map(([cmd, what]) => (
                    <tr key={cmd}>
                      <td>
                        <code>{cmd}</code>
                      </td>
                      <td>{what}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <VaporDiagram
                diagram="vapor"
                theme="dark"
                title="How the pieces fit: the CLI, vapord, and each agent's native sign-in"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Where it runs */}
      <section className="panel t-light" id="setups">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Supported terminals</div>
          <div className="section-head">
            <h2 className="section-title">
              Run Vapor in the terminal setup you already use
            </h2>
            <p className="section-lead">
              Each subscription authenticates through its vendor&apos;s own CLI
              and leaves credentials in their native directory. Uninstalling
              Vapor requires zero credential cleanup.
            </p>
          </div>

          <div className="cols-4">
            {SETUPS.map((row) => (
              <article className="col-card" key={row.setup}>
                <h3>{row.setup}</h3>
                <p>
                  <strong>{row.where}</strong>
                </p>
                <p>{row.how}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Extend */}
      <section className="panel t-paper" id="extend">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Rules and plugins</div>
          <div className="section-head">
            <h2 className="section-title">
              Route in TOML and hot-reload plugins in any language
            </h2>
            <p className="section-lead">
              The daemon watches <code>~/.config/vapor/plugins/</code>{" "}
              and reloads manifests within 1 to 2 seconds (or on{" "}
              <code>vapor plugin reload</code>). Plugins read JSON on stdin and
              write JSON on stdout.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Lifecycle and quota hooks</h3>
              <p>
                Subscribe to session start and end, limit, handoff, reset
                eligibility, and task lifecycle events, such as{" "}
                <code>limit_hit</code> or <code>handoff_committed</code>.
                Scaffold with <code>vapor plugin new &lt;name&gt;</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>Account and session naming</h3>
              <p>
                Use <code>select_account</code> to prefer specific subscriptions
                per repository. The local Sessions view can use a topic from{" "}
                <code>name_task</code> until it has a verified chapter title.
                Copy the built-in naming plugin for editing with{" "}
                <code>vapor plugin eject session-namer</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>Programmable dispatch</h3>
              <p>
                Configure <code>routing.toml</code> to assign repos, Rex
                windows, and providers by prompt keywords, or compute placement
                in code with <code>route_dispatch</code>.
              </p>
              <p><Link to="/docs/$slug" params={{ slug: "missions" }} hash="route" className="sl-link">Choose models by type of work →</Link></p>
            </article>
          </div>
          <div className="cta-row" style={{ marginTop: 24 }}>
            <Link
              to="/docs/$slug"
              params={{ slug: "plugins" }}
              className="btn btn-primary"
            >
              <span>Read plugin guide</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/app" className="btn">
              <span>Explore the app</span>
            </Link>
            <Link
              to="/download"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
              onClick={() => void trackEvent("download_cta_clicked", { cta_location: "harness_footer_cta", cta_target: "download" })}
            >
              Download Vapor →
            </Link>
            <Link
              to="/vision"
              hash="thesis-02-homebrew"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Homebrew ethos above the harness →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
