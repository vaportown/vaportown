// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { INSTALL, REPOS } from "../data/product";

const LiveMockupFrame = lazy(() =>
  import("../components/LiveMockupFrame").then((m) => ({
    default: m.LiveMockupFrame,
  })),
);

const COMMANDS = [
  [
    "vapor claude · vapor codex · vapor agy",
    "Launch a session on your least-used harness. Claude Code and Codex switch in place when a limit hits.",
  ],
  [
    "vapor",
    "Open the full-screen terminal UI showing 5-hour and weekly meters, active sessions, Missions, and Forum (press 3).",
  ],
  [
    "vapor pool import",
    "Discover Claude Code, Codex, and Antigravity harnesses already signed in on this host.",
  ],
  [
    "vapor pool add … --config-dir <dir>",
    "Register an additional harness stored in its own native client configuration folder.",
  ],
  [
    "vapor pool ls · status",
    "List configured harnesses, routing states, and active session counts.",
  ],
  [
    "vapor pool hold · unhold",
    "Hold routing to a harness, then return it to the pool.",
  ],
  [
    "vapor pool claim-reset <harness>",
    "Redeem a banked Codex reset or trigger the Claude reset helper.",
  ],
  [
    "vapor mission setup · list",
    "Create standing work with a brief, triggers, and fuel budget, or inspect active Missions.",
  ],
  [
    "vapor search <query>",
    "Search sessions and Forum threads across your Field from the shell or inside an agent session.",
  ],
  [
    "vapor dispatch",
    "Place a session into a dedicated Rex pane using routing rules or plugins.",
  ],
  [
    "vapor plugin new · ls · reload · test · eject",
    "Scaffold a plugin, list active manifests, hot-reload ~/.config/vapor/plugins/, or send a test event.",
  ],
  [
    "vapor login · vapor cloud status · vapor logout",
    "Pair this host with Vapor Pro or inspect connected machines.",
  ],
  [
    "vapor daemon install · start · stop · status",
    "Manage the background vapord service on macOS (LaunchAgent) and Linux (systemd).",
  ],
  [
    "vapor doctor",
    "Verify vapord, Rex, Vapor Browser, and harness sign-ins. Pass --json for automation.",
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
    how: "Adds vapor dispatch, tab status badges, and 2×2 pane tiling shared with Vapor App.",
  },
  {
    setup: "Several machines",
    where: "Laptop, desktop, and Linux build hosts",
    how: "Link hosts over Vapor Pro with vapor login, or tunnel the local daemon over SSH (port 7845) to share one pool across two machines.",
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
              <div className="eyebrow-quiet">Vapor CLI · Runs anywhere</div>
              <h1 className="hero-claim">
                The open-source engine for parallel coding agents
              </h1>
              <p className="hero-sub">
                Run Claude Code, Codex, and Antigravity in Ghostty, Rex, iTerm2,
                tmux, or SSH. One local daemon pools your harnesses, switches
                stalled sessions in place, runs Missions, and includes Forum and
                Trail out of the box.
              </p>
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
                Runs anywhere. Open-source. Native on macOS and Linux (x86_64,
                ARM64) today · FSL-1.1-MIT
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
                      <TerminalFrame
                        title="macOS and Linux"
                        commands={[
                          INSTALL.cli,
                          '[ "$(uname -s)" = "Darwin" ] && vapor daemon install || (vapord --state ~/.config/vapor/pool.json >/tmp/vapord.log 2>&1 &)',
                          "vapor pool import",
                          "vapor claude   # or vapor codex, vapor agy",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "harnesses",
                    label: "Your harnesses",
                    content: (
                      <TerminalFrame
                        title="Inspect, add, hold, or claim a reset"
                        commands={[
                          "vapor   # full-screen TUI: meters, sessions, Missions, and Forum",
                          "vapor pool add --id claude:work --provider claude --label work --config-dir ~/.config/vapor/profiles/claude/work",
                          'vapor pool hold claude:personal --reason "saving it for tonight"',
                          "vapor pool claim-reset codex:team",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "fleet",
                    label: "Two machines",
                    content: (
                      <TerminalFrame
                        title="Share one pool over an SSH tunnel"
                        commands={[
                          "# Replace pool-host with the machine running vapord",
                          "ssh -fN -L 17845:127.0.0.1:7845 user@pool-host",
                          "export VAPOR_DAEMON_URL=http://127.0.0.1:17845",
                          "vapor pool status",
                        ]}
                      />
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
          <div className="eyebrow-quiet">In-place switching</div>
          <div className="section-head">
            <h2 className="section-title">
              How Vapor switches harnesses when a quota runs out
            </h2>
            <p className="section-lead">
              When Claude Code or Codex hits a 5-hour or weekly quota, Vapor
              moves the session to your next ready harness without closing the
              pane and keeps one continuous trail across the switch.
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
                Watches live terminal output and catches 5-hour or weekly quota
                stops the moment Claude Code or Codex prints them.
              </p>
            </article>
            <article className="col-card">
              <h3>2. Redeem a reset</h3>
              <p>
                When a Codex harness has a free reset banked, Vapor redeems it
                first so the active session stays on the same harness.
              </p>
            </article>
            <article className="col-card">
              <h3>3. Pick the next harness</h3>
              <p>
                Selects the ready harness with the highest remaining 5-hour and
                weekly window, or falls back to another signed-in provider if
                needed.
              </p>
            </article>
            <article className="col-card">
              <h3>4. Hand off the trail</h3>
              <p>
                Confirms the stalled process exited, starts the replacement in
                the same pane, and passes a 20-turn recap plus the transcript
                path.
              </p>
            </article>
          </div>
          <p className="ps-note">
            Antigravity does not print a machine-readable quota stop, so{" "}
            <code>vapor agy</code> selects your least-used harness at launch and
            stays on it.
          </p>

          <div className="section-head" style={{ marginTop: 44 }}>
            <h2 className="section-title">
              Supervise running sessions without stealing control
            </h2>
            <p className="section-lead">
              Vapor handles routine startup prompts and transient network drops
              automatically, and disables auto-actions the moment you type.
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
                When a turn fails on an overloaded or unreachable endpoint,
                Vapor waits and prompts Claude Code or Codex to continue.
                Disable with <code>--no-auto-continue</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>Needs-you tracking</h3>
              <p>
                Marks sessions waiting on an approval, question, or sign-in in
                any terminal. Inspect states in <code>vapor tui</code> or Vapor
                App.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 3. Commands */}
      <section className="panel t-dark" id="commands">
        <div className="panel-inner">
          <div className="eyebrow-quiet">CLI reference</div>
          <div className="section-head">
            <h2 className="section-title">
              Automate every pool, Mission, and Field action from the shell
            </h2>
            <p className="section-lead">
              Every surface in the Vapor suite talks to the same local{" "}
              <code>vapord</code> daemon (<code>127.0.0.1:7845</code>), so your
              shell scripts, agents, and apps stay in sync.
            </p>
          </div>
          <div className="sl-cli-layout">
            <div className="doc-table-wrap" style={{ margin: 0 }}>
              <table className="doc-table">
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
              Each harness authenticates through its vendor&apos;s own CLI and
              leaves credentials in their native directory. Uninstalling Vapor
              requires zero credential cleanup.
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
              The daemon watches <code>~/.config/vapor/plugins/</code> and
              reloads manifests within 1 to 2 seconds (or on{" "}
              <code>vapor plugin reload</code>). Plugins read JSON on stdin and
              write JSON on stdout.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Lifecycle and quota hooks</h3>
              <p>
                Subscribe to session start and end, limit, handoff, and reset
                eligibility events, such as <code>limit_hit</code> or{" "}
                <code>handoff_committed</code>. Scaffold with{" "}
                <code>vapor plugin new &lt;name&gt;</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>Harness and session naming</h3>
              <p>
                Prefer specific harnesses per repository or customize automatic
                session titles. Eject the defaults with{" "}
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
              <p>
                <Link
                  to="/docs/$slug"
                  params={{ slug: "missions" }}
                  hash="route"
                  className="sl-link"
                >
                  Choose models by type of work →
                </Link>
              </p>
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
            <Link to="/suite" className="btn">
              <span>Explore the suite</span>
            </Link>
            <Link
              to="/download"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Download Vapor →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
