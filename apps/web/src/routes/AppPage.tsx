// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { Kbd, NerdGlyph, Tabs } from "@vaportown/ui";
import { MissionPreview } from "../components/MissionPreview";
import { CodeBlock } from "../components/CodeBlock";
import { AppDevicesHero, FeatureRow, PanelShot, PhoneShot } from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { INSTALL, REPOS } from "../data/product";

const NEEDS = [
  [
    "Apple silicon Mac with macOS 14 or later",
    "Developer ID signed, Apple notarized, and updated via Sparkle 2.",
  ],
  [
    "Local vapord daemon",
    "Click Start Daemon once on first launch, or run vapor daemon install so it starts at login.",
  ],
  [
    "Claude Code, Codex, or Antigravity",
    "Sign in to at least one harness through its vendor CLI.",
  ],
  [
    "Rex for pane dispatch",
    "Vapor opens and tiles panes in Rex when dispatching sessions. Harness meters, reset claiming, Forum, Trail, and the CLI work in any terminal.",
  ],
] as const;

const ROUTING_TOML_SAMPLE = [
  "max_panes_per_window = 4",
  "[buckets]",
  'network = ["WS", "backoff", "socket"]',
  "[[rules]]",
  'project = "api"',
  'prompt_contains = ["test", "lint"]',
  'set_provider = "codex"',
  'set_window = "ci"',
].join("\n");

const ROUTING_PLUGIN_SAMPLE = [
  "#!/usr/bin/env node",
  'import { readFileSync } from "node:fs";',
  'const { prompt } = JSON.parse(readFileSync(0, "utf8"));',
  'const window_label = /ui/i.test(prompt) ? "ui" : "core";',
  'console.log(JSON.stringify({ window_label, provider: "codex" }));',
].join("\n");

export function AppPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div
            className="hero-grid"
            style={{ marginTop: 8, paddingBottom: "var(--pad-y)", alignItems: "center" }}
          >
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Vapor App · Mac &amp; iOS</div>
              <h1 className="hero-claim">
                Control your agent swarm from Mac and iPhone
              </h1>
              <p className="hero-sub">
                Dispatch parallel sessions from the menu bar, follow Missions
                and your Field in the desktop window, and answer Forum questions
                from a paired iPhone. Vapor Browser ships bundled inside.
              </p>
              <div className="cta-row">
                <Link to="/download" className="btn btn-primary">
                  <span>Download for macOS</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/harness" className="btn">
                  <span>Explore the CLI</span>
                </Link>
                <a
                  href="#ios"
                  className="sl-link"
                  style={{ alignSelf: "center", marginLeft: 6 }}
                >
                  See iOS companion ↓
                </a>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                Open-source (FSL-1.1-MIT) · macOS 14+ and iOS today, broader
                desktop support in progress ·{" "}
                <a
                  href={REPOS.mac}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                >
                  GitHub ↗
                </a>
              </p>
            </div>

            <div className="hero-term-col">
              <AppDevicesHero shot="app-dispatch" />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Missions preview */}
      <MissionPreview />

      <section className="panel t-paper" id="tour">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor for Mac</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Dispatch from the menu bar or full desktop window
            </h2>
            <p className="section-lead">
              Press <Kbd keys="cmd+shift+v" platform="mac" /> from any app to
              start a session without switching context, or press{" "}
              <Kbd keys="cmd+o" platform="mac" /> (or Option-click the menu bar
              icon) to open the full session, Mission, and Field window.
            </p>
          </div>

          <div className="cols-3" style={{ marginBottom: 28 }}>
            <article className="col-card">
              <h3>
                Open Vapor <Kbd keys="cmd+o" platform="mac" />
              </h3>
              <p>
                Shows Missions and sessions across every project with a Dock
                badge counting sessions that need your answer, plus Forum and
                the Field panel beside active work.
              </p>
            </article>
            <article className="col-card">
              <h3>Keyboard-first triage</h3>
              <p>
                Move through sessions with the arrow keys or{" "}
                <Kbd>J</Kbd>/<Kbd>K</Kbd> and filter with{" "}
                <Kbd keys="cmd+k" platform="mac" />. Rename inline with{" "}
                <Kbd keys="cmd+r" platform="mac" /> and compose with{" "}
                <Kbd keys="cmd+n" platform="mac" />.
              </p>
            </article>
            <article className="col-card">
              <h3>2×2 Rex pane tiling</h3>
              <p>
                When dispatching sessions, Vapor places up to four panes per Rex
                window, reuses exited panes first, and opens an overflow window
                for parallel runs.
              </p>
            </article>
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
              Type a prompt, pick a project (or leave it on Auto so Vapor infers
              the repository from your prompt), choose Claude Code, Codex, or
              Antigravity, and press <Kbd keys="cmd+return" platform="mac" />.
            </p>
            <ul>
              <li>
                Groups related sessions into Rex tabs by topic (ci, ui, auth, or
                main), tiling up to four panes per tab in a 2×2 grid.
              </li>
              <li>
                Sessions waiting on an approval, an answer, or a sign-in appear
                first under <strong>Needs you</strong> and increment the menu
                bar and Dock counts. Click any row to focus its Rex pane.
              </li>
              <li>
                Paste or drop files and images to pass their paths into the
                prompt. <Kbd>↩</Kbd> inserts a newline;{" "}
                <Kbd keys="cmd+return" platform="mac" /> dispatches.
              </li>
              <li>
                Prefix a prompt with <code>@api</code> to target a project
                inline, rename sessions with{" "}
                <Kbd keys="cmd+r" platform="mac" />, or dismiss finished runs.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Track every harness meter and fuel runway"
            figure={
              <PanelShot
                name="accounts"
                alt="Four harnesses, one line each, with 5-hour and weekly usage meters. One Claude harness is at its 5-hour limit and resets in 44 minutes."
              />
            }
          >
            <p>
              Each row displays 5-hour and weekly usage alongside active session
              counts and Vapor Trail runway estimates. Usage percentages turn
              red at 90%, and depleted harnesses show an amber dot with the reset
              countdown.
            </p>
            <p>
              Vapor queries Claude Code, Codex, and Antigravity directly, so the
              numbers match each provider&apos;s own usage view.
            </p>
          </FeatureRow>

          <FeatureRow
            title="Add harnesses without mixing tokens"
            figure={
              <PanelShot
                name="add-account"
                alt="The add-harness form inside the menu: a choice of Claude or Codex, an optional nickname, and a Sign In button."
              />
            }
          >
            <p>
              <strong>Sync local</strong> imports harnesses already signed in on
              your Mac. <strong>Add harness</strong> creates an isolated
              configuration directory for an additional Claude or Codex
              subscription and launches the vendor&apos;s native sign-in flow.
            </p>
            <p>
              Credentials stay inside each client&apos;s own directory or macOS
              Keychain entry. Vapor reads only the profile email to label the
              row.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            title="Claim resets and hold routing"
            figure={
              <PanelShot
                name="account-menu"
                alt="A harness menu open in Vapor, with Connect Reset Browser, Pause Routing, and Remove options. Another harness shows a Claim Reset button."
              />
            }
          >
            <p>
              When a Codex harness has a banked reset or a Claude harness meets
              reset eligibility criteria, the row shows{" "}
              <strong>Claim Reset</strong>. Banked Codex resets also redeem
              automatically the moment an active session hits a limit.
            </p>
            <ul>
              <li>
                <strong>Connect Reset Browser</strong> appears when the{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "reset-claiming" }}
                  className="sl-link"
                >
                  Claude reset helper
                </Link>{" "}
                is installed. Sign in to claude.ai once per harness in a
                dedicated WebKit sign-in window so Vapor can click Claude&apos;s{" "}
                <strong>Reset for free</strong> button on request.
              </li>
              <li>
                <strong>Pause Routing</strong> holds a harness out of automatic
                rotation without deleting its configuration.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            title="Inspect and close Vapor Browser tabs"
            figure={
              <PanelShot
                name="browser"
                alt="The Vapor Browser section of the menu showing three open tabs across the work and staging profiles."
              />
            }
          >
            <p>
              When{" "}
              <Link to="/browser" className="sl-link">
                Vapor Browser
              </Link>{" "}
              is running, the menu lists open agent tabs grouped by profile so
              you can focus or close any tab immediately. Vapor Browser ships
              bundled inside Vapor.app: press{" "}
              <Kbd keys="cmd+shift+b" platform="mac" /> with Vapor open to
              launch it.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            title="Settings, relay pairing, and diagnostics"
            figure={
              <PanelShot
                name="settings"
                alt="Vapor settings: a Local Daemon and Cloud Relay switch with a Sign in to vapor.town button, the daemon endpoint, Launch at Login, Notifications, Import Local Logins, Copy Diagnostics, Check for Updates, and Quit."
              />
            }
          >
            <p>
              Configure launch at login, notifications, and Sparkle updates, or
              copy a redacted diagnostics bundle in one click. Sign in to your
              vapor.town account with Vapor Pro to switch between paired Macs
              and Linux hosts, or point the daemon URL at an SSH tunnel.
            </p>
          </FeatureRow>
        </div>
      </section>

      {/* 2b. Vapor for iOS */}
      <section className="panel t-light" id="ios">
        <div className="panel-inner">
          <div className="eyebrow-quiet">iOS companion app</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Monitor pools and unblock sessions from iPhone
            </h2>
            <p className="section-lead">
              Vapor for iOS is free. Sign in with a vapor.town account that has
              Vapor Pro access, then approve the code at{" "}
              <code>vapor.town/device</code>. Your phone reaches the selected
              host through its outbound relay connection. The app sells nothing
              and has no in-app purchase.
            </p>
          </div>

          <FeatureRow
            title="Sessions that need you first, across every host"
            figure={
              <PhoneShot
                name="tasks"
                alt="Vapor for iOS Sessions tab filtered to Mac Studio, listing a session waiting for input above a Working session, with a + button to dispatch a new session."
              />
            }
          >
            <p>
              Filter between <strong>All Macs</strong>, your desktop, and your
              laptop in one tap. Sessions waiting on an approval or an answer
              appear at the top so you can read the latest update or reply in
              Forum without opening a laptop.
            </p>
            <ul>
              <li>
                Tap <strong>+</strong> to start a new session on any paired host
                and repository while away from your desk.
              </li>
              <li>
                Approve devices with an 8-character code and revoke access
                immediately from{" "}
                <Link to="/account" className="sl-link">
                  Account
                </Link>
                .
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Live 5-hour and weekly pools away from your desk"
            figure={
              <PhoneShot
                name="pool"
                alt="Vapor for iOS Pool tab showing the Work harness Ready with 2 active sessions, 5-hour usage at 34%, and 7-day usage at 58%."
              />
            }
          >
            <p>
              Check remaining 5-hour and 7-day capacity per harness, active
              session counts per host, and reset countdowns. Pull to refresh to
              trigger an immediate usage probe on the host.
            </p>
            <p>
              Your provider credentials stay on the host. When you open a Mission
              on your iPhone, the relay forwards its brief, recent sessions, and
              Forum answers from the host you selected.
            </p>
          </FeatureRow>
        </div>
      </section>

      {/* 3. Routing rules & UI plugins */}
      <section className="panel t-dark" id="routing">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Programmable routing</div>
          <div className="section-head">
            <h2 className="section-title">
              Route sessions by project, model set, or keyword
            </h2>
            <p className="section-lead">
              Optional rules send test suites to Codex, cap panes per window, or
              place UI work in its own Rex tab.
            </p>
          </div>
          <Tabs
            ariaLabel="Routing examples"
            items={[
              {
                id: "cli",
                label: "From a terminal",
                content: (
                  <TerminalFrame
                    title="Dispatch from any shell"
                    commands={[
                      'vapor dispatch --project api "fix the flaky sync test"',
                      "vapor tasks",
                    ]}
                  />
                ),
              },
              {
                id: "routing",
                label: "routing.toml",
                content: (
                  <CodeBlock
                    title="~/.config/vapor/routing.toml"
                    lang="toml"
                    code={ROUTING_TOML_SAMPLE}
                  />
                ),
              },
              {
                id: "plugin",
                label: "A routing plugin",
                content: (
                  <CodeBlock
                    title="router.mjs"
                    lang="js"
                    code={ROUTING_PLUGIN_SAMPLE}
                  />
                ),
              },
            ]}
          />
          <div className="cta-row" style={{ marginTop: 22 }}>
            <Link
              to="/docs/$slug"
              params={{ slug: "rex-task-dispatch" }}
              className="btn btn-primary"
            >
              <span>Read dispatch guide</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "plugins" }}
              className="btn"
            >
              <span>Read plugin guide</span>
            </Link>
            <Link
              to="/suite"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Explore the Vapor suite →
            </Link>
          </div>
          <p className="ps-note">
            <Link to="/forum" className="sl-link">
              Vapor Forum
            </Link>{" "}
            is built right into Vapor to keep project threads, questions, and
            work claims on the host. Open Forum on your Mac to answer a question
            or keep a decision for your Field.
          </p>
        </div>
      </section>

      {/* 4. What you need + install */}
      <section className="panel t-light" id="install">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Requirements and install</div>
          <div className="section-head">
            <h2 className="section-title">Install Vapor App in one command</h2>
            <p className="section-lead">
              One installer sets up Vapor.app (with Vapor Browser bundled
              inside), the <code>vapor</code> CLI, the local <code>vapord</code>{" "}
              daemon, and built-in Forum and Trail accounting. The Claude reset
              helper is an optional standalone install.
            </p>
          </div>

          <div className="sl-cli-layout" style={{ alignItems: "center" }}>
            <div>
              <TerminalFrame
                title="Apple silicon, macOS 14+"
                commands={[INSTALL.mac, "open -a Vapor"]}
              />
              <div className="ps-copy" style={{ marginTop: 22 }}>
                <ul>
                  {NEEDS.map(([title, body]) => (
                    <li key={title}>
                      <strong>{title}.</strong> {body}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div>
              <PanelShot
                name="first-run"
                alt="Vapor before any harness is added: Sync Local Logins and Add Harness buttons, and Vapor Browser shown as stopped with a button to start it."
              />
            </div>
          </div>

          <div className="cta-row" style={{ marginTop: 26 }}>
            <Link to="/download" className="btn btn-primary">
              <span>Download Vapor</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "mac-app" }}
              className="btn"
            >
              <span>Read Mac app guide</span>
            </Link>
            <Link
              to="/pricing"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              See Vapor Pro pricing →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
