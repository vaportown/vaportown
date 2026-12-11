// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { INSTALL, REPOS } from "../data/product";
import { trackEvent } from "../lib/analytics";

const LiveMockupFrame = lazy(() =>
  import("../components/LiveMockupFrame").then((m) => ({
    default: m.LiveMockupFrame,
  })),
);

const COMMANDS = [
  [
    "vapor claude · vapor codex · vapor agy",
    "Launch an agent on your least-used subscription. Claude Code and Codex rotate in place when a limit hits.",
  ],
  [
    "vapor",
    "Open the full-screen terminal UI showing 5-hour and weekly usage, reset timers, and active sessions.",
  ],
  [
    "vapor pool import",
    "Discover Claude Code, Codex, and Antigravity accounts already signed in on this machine.",
  ],
  [
    "vapor pool add … --config-dir <dir>",
    "Register an additional subscription stored in its own CLI configuration folder.",
  ],
  [
    "vapor pool ls · status",
    "List configured accounts, routing states, and active session counts.",
  ],
  [
    "vapor pool hold · unhold",
    "Pause routing to an account, then return it to the rotation pool.",
  ],
  [
    "vapor pool claim-reset <account>",
    "Redeem a banked Codex reset or trigger the Claude reset helper.",
  ],
  [
    "vapor dispatch",
    "Place a task into a dedicated Rex pane using deterministic rules or plugins.",
  ],
  [
    "vapor tasks · vapor tasks rename <id> <name>",
    "List dispatched and manual sessions, or rename a session (pass --auto to generate a title from its transcript).",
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
    "Manage the macOS LaunchAgent. On Linux, run vapord --state ~/.config/vapor/pool.json under systemd.",
  ],
  [
    "vapor land [<url>] [--no-merge] · --list · --cancel · --forges",
    "Hand a pushed change request on any of the 10 supported forges to vapord to watch CI, report failures, merge when checks pass, or recall a queued merge.",
  ],
  [
    "vapor prs track · list · forges · sweep · revivals · ack",
    "Shepherd internal and external upstream change requests across days and restarts with post-merge follow-ups and ground-truth revival packets.",
  ],
  [
    "vapor msg send <id> <msg> --mode btw --expect-reply · reply",
    "Send non-interrupting /btw side-chat messages and correlated replies between live sessions without hijacking active turns.",
  ],
  [
    "vapor doctor",
    "Verify vapord, Rex, Vapor Browser, and account sign-ins. Pass --json for automation.",
  ],
] as const;

const FORGE_COVERAGE = [
  {
    forge: "GitHub / Enterprise",
    term: "Pull request",
    auth: "gh CLI (GH_HOST for Enterprise)",
    prs: "Full (owner & author discovery, revivals, follow-ups)",
    land: "Full (Actions job log tails, native auto-merge + recall)",
    selfHosted: "Full (GHE)",
  },
  {
    forge: "GitLab",
    term: "Merge request",
    auth: "glab CLI or GITLAB_TOKEN / GL_TOKEN",
    prs: "Full (nested subgroups, group & author discovery, revivals)",
    land: "Full (CI pipelines, job trace link, MWPS auto-merge + recall)",
    selfHosted: "Full (self-managed)",
  },
  {
    forge: "Bitbucket",
    term: "Pull request",
    auth: "BITBUCKET_TOKEN or BITBUCKET_USERNAME + BITBUCKET_APP_PASSWORD",
    prs: "Full (Cloud REST 2.0 + DC REST 1.0, explicit track, revivals)",
    land: "Full (commit statuses, SHA check, squash merge on green)",
    selfHosted: "Full (Data Center)",
  },
  {
    forge: "Forgejo / Gitea / Codeberg",
    term: "Pull request",
    auth: "FORGEJO_TOKEN / GITEA_TOKEN (optional for public repos)",
    prs: "Full (explicit track, revivals, follow-ups)",
    land: "Full (commit statuses, check link, squash merge on green)",
    selfHosted: "Full (any instance)",
  },
  {
    forge: "Azure DevOps Repos",
    term: "Pull request",
    auth: "az CLI or AZURE_DEVOPS_EXT_PAT / AZDO_PAT",
    prs: "Full (explicit track, revivals, follow-ups)",
    land: "Full (PR statuses, check link, native auto-complete + recall)",
    selfHosted: "Full (Azure DevOps Server)",
  },
  {
    forge: "SourceHut (sr.ht)",
    term: "Patchset",
    auth: "SRHT_TOKEN / SOURCEHUT_TOKEN or hut CLI",
    prs: "Full (lists.sr.ht GraphQL, explicit track, revivals)",
    land: "Watch patchset status (--no-merge); patch apply via hut/git am",
    selfHosted: "Full (custom sr.ht)",
  },
  {
    forge: "Gerrit Code Review",
    term: "Change",
    auth: "GERRIT_TOKEN or GERRIT_USER + GERRIT_PASSWORD (optional for public)",
    prs: "Full (REST + XSSI guard, owner & project discovery, revivals)",
    land: "Full (Checks API + Verified label, revision-pinned Submit API)",
    selfHosted: "Full (GoogleSource / any host)",
  },
  {
    forge: "Phabricator / Phorge",
    term: "Revision",
    auth: "CONDUIT_TOKEN / PHABRICATOR_TOKEN",
    prs: "Full (Conduit Differential, explicit track, revivals)",
    land: "Full (Harbormaster buildables); local arc land",
    selfHosted: "Full (any instance)",
  },
  {
    forge: "Tangled (ATProto)",
    term: "Pull request",
    auth: "TANGLED_TOKEN (optional for public repos)",
    prs: "Full (XRPC / appview, explicit track, revivals)",
    land: "Spindle checks (watch-only); manual / knot merge",
    selfHosted: "Full (custom knot/appview)",
  },
  {
    forge: "AWS CodeCommit",
    term: "Pull request",
    auth: "aws CLI (IAM / AWS_PROFILE)",
    prs: "Full (aws codecommit, explicit track, revivals)",
    land: "Approval rule evaluation, squash merge via aws CLI",
    selfHosted: "AWS commercial & GovCloud regions",
  },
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
    how: "Link hosts over Vapor Pro Cloud Relay with vapor login, or tunnel the local pool service over SSH (port 7845) to share accounts across two machines.",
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
              <h1 className="hero-claim">
                Rotate rate-limited agents live in the same pane
              </h1>
              <p className="hero-sub">
                Wrap Claude Code, Codex, or Antigravity (agy) in Ghostty, Rex,
                iTerm2, tmux, or SSH. Vapor picks your least-used login and swaps stalled sessions in place.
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
                      <TerminalFrame
                        title="macOS and Linux"
                        copyEventTarget="cli"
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
                    id: "accounts",
                    label: "Your accounts",
                    content: (
                      <TerminalFrame
                        title="Inspect, add, pause, or claim a reset"
                        copyEventTarget="harness_accounts"
                        commands={[
                          "vapor   # full-screen TUI: usage and resets per account",
                          "vapor pool add --id claude:work --provider claude --label work --config-dir ~/.config/vapor/profiles/claude/work",
                          "vapor pool hold claude:personal --reason \"saving it for tonight\"",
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
                        title="Share one account pool over an SSH tunnel"
                        copyEventTarget="harness_fleet"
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
          <div className="eyebrow-quiet">In-place rotation</div>
          <div className="section-head">
            <h2 className="section-title">
              How Vapor rotates accounts when a quota runs out
            </h2>
            <p className="section-lead">
              When Claude Code or Codex hits a 5-hour or weekly quota, Vapor
              hands the work to your next subscription without closing the pane.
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
                When a Codex account has a free reset banked, Vapor redeems it
                first so the active session stays on the same account.
              </p>
            </article>
            <article className="col-card">
              <h3>3. Pick the next account</h3>
              <p>
                Selects the ready account with the highest remaining 5h/7d
                window, or falls back to another signed-in provider if needed.
              </p>
            </article>
            <article className="col-card">
              <h3>4. Hand off context</h3>
              <p>
                Confirms the stalled process exited, starts the replacement in
                the same pane, and passes the last 20 turns plus transcript
                path.
              </p>
            </article>
          </div>
          <p className="ps-note">
            Antigravity does not print a machine-readable quota stop, so{" "}
            <code>vapor agy</code> selects your least-used account at launch and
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
                When an API turn fails on an overloaded or unreachable endpoint,
                Vapor waits and prompts Claude Code or Codex to continue.
                Disable with <code>--no-auto-continue</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>Blocked-session status</h3>
              <p>
                Marks sessions waiting on a permission, question, or sign-in in
                any terminal. Run <code>vapor tasks</code> to inspect states or
                view them in Vapor.app.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 2b. Multi-forge PR Shepherd, landing, and /btw messaging */}
      <section className="panel t-light" id="forges">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Multi-forge PRs &amp; /btw</div>
          <div className="section-head">
            <h2 className="section-title">
              Ship change requests across 10 Git forge families
            </h2>
            <p className="section-lead">
              Both <code>vapor prs</code> (durable PR Shepherd) and <code>vapor land</code>{" "}
              (short-lived CI watcher and merge automation) share one multi-forge core in{" "}
              <code>vapord</code> across GitHub/GHE, GitLab (nested subgroups), Bitbucket
              (Cloud &amp; Data Center), Forgejo / Gitea / Codeberg, Azure DevOps Repos,
              SourceHut (<code>sr.ht</code>), Gerrit Code Review, Phabricator / Phorge, Tangled,
              and AWS CodeCommit. Run <code>vapor prs forges</code> or{" "}
              <code>vapor land --forges</code> in your terminal to inspect the same matrix.
            </p>
          </div>

          <div className="cols-3" style={{ marginBottom: 28 }}>
            <article className="col-card">
              <h3>PR Shepherd (<code>vapor prs</code>)</h3>
              <p>
                Tracks internal and upstream PRs or MRs across restarts, saves SQLite ground-truth
                revival packets, and triggers post-merge follow-up work.
              </p>
            </article>
            <article className="col-card">
              <h3>CI Landing (<code>vapor land</code>)</h3>
              <p>
                Ends your turn after pushing instead of polling CI. Reports failed checks and
                conflicts, merges on green, and recalls queued merges on <code>--cancel</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>Courteous <code>/btw</code> (<code>vapor msg</code>)</h3>
              <p>
                Delivers reviewer alerts and correlated replies over <code>/btw</code> side chat
                without hijacking active turns or typing raw reviewer text.
              </p>
            </article>
          </div>

          <div className="doc-table-wrap" style={{ marginBottom: 24 }}>
            <table className="doc-table">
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
                    <td>{row.term}</td>
                    <td>
                      <code>{row.auth}</code>
                    </td>
                    <td>{row.prs}</td>
                    <td>{row.land}</td>
                    <td>{row.selfHosted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <TerminalFrame
            title="Track any forge URL, hand off CI, and message another live session via /btw"
            copyEventTarget="harness_forges"
            commands={[
              "vapor prs forges     # print the 10-forge coverage matrix (--json supported)",
              "vapor prs track https://lists.sr.ht/~sircmpwn/sr.ht-dev/patches/54321 --external",
              "vapor land https://go-review.googlesource.com/c/go/+/612345 --no-merge",
              "vapor msg send <session-id> \"Did the forge parser suite pass?\" --mode btw --expect-reply",
            ]}
          />

          <div className="cta-row" style={{ marginTop: 22 }}>
            <Link
              to="/blog/$slug"
              params={{ slug: "multi-forge-pr-shepherd-and-btw-messaging" }}
              className="btn btn-primary"
            >
              <span>Read the multi-forge PR shepherd guide</span>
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
              Automate every pool and task action from the shell
            </h2>
            <p className="section-lead">
              Every action in Vapor.app is also a shell command backed by the
              same local <code>vapord</code> service (<code>127.0.0.1:7845</code>
              ), so scripts and agents can automate accounts, tasks, and
              plugins.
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
                per repo, or <code>name_task</code> to title sessions. Eject
                the defaults with{" "}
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
