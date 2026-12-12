// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { Kbd, NerdGlyph, Tabs } from "@vaportown/ui";
import { MissionPreview } from "../components/MissionPreview";
import { CodeBlock } from "../components/CodeBlock";
import { AppDevicesHero, FeatureRow, PanelShot, PhoneShot } from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { PORTAL_PATH } from "../data/enterprise";
import { INSTALL, REPOS } from "../data/product";

const NEEDS = [
  [
    "Apple silicon Mac with macOS 14 or later",
    "Developer ID signed, Apple notarized, and updated via Sparkle 2.",
  ],
  [
    "Local vapord service",
    "Click Start Daemon once on first launch, or run vapor daemon install so it starts automatically at login.",
  ],
  [
    "Claude Code, Codex, or Antigravity",
    "Sign in to at least one agent through its vendor CLI.",
  ],
  [
    "Rex for pane dispatch",
    "Vapor opens and tiles panes in Rex when dispatching tasks. Subscription meters, reset claiming, and the CLI work in any terminal.",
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
              <div className="eyebrow-quiet">macOS and iOS apps</div>
              <h1 className="hero-claim">
                Dispatch and unblock agents from Mac and iPhone
              </h1>
              <p className="hero-sub">
                Send a task from the menu bar and follow its session on your Mac.
                When an agent needs a decision, pick it up on your iPhone.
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
                macOS 14+, Apple silicon · Free locally under FSL-1.1-MIT ·{" "}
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

      {/* 2. The whole app, screen by screen */}
      <MissionPreview />

      <section className="panel t-paper" id="tour">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor for Mac</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Dispatch from the menu bar or full desktop window
            </h2>
            <p className="section-lead">
              Use <Kbd keys="cmd+shift+v" platform="mac" /> from any app to dispatch a task without
              leaving your active app, or press <Kbd keys="cmd+o" platform="mac" /> (or Option-click
              the menu bar icon) to open the full desktop window.
            </p>
          </div>

          <div className="cols-3" style={{ marginBottom: 28 }}>
            <article className="col-card">
              <h3>
                Open Vapor <Kbd keys="cmd+o" platform="mac" />
              </h3>
              <p>
                Opens a full macOS window with a Dock badge counting blocked
                sessions across every repository and terminal.
              </p>
            </article>
            <article className="col-card">
              <h3>Keyboard-first triage</h3>
              <p>
                Navigate sessions with the arrow keys or <Kbd>J</Kbd>/<Kbd>K</Kbd> and filter with{" "}
                <Kbd keys="cmd+k" platform="mac" />. Rename inline with{" "}
                <Kbd keys="cmd+r" platform="mac" /> and compose with{" "}
                <Kbd keys="cmd+n" platform="mac" />.
              </p>
            </article>
            <article className="col-card">
              <h3>2×2 Rex pane tiling</h3>
              <p>
                When dispatching tasks, Vapor places up to four panes per Rex
                window, reuses exited panes, and opens an overflow window on the
                fifth task.
              </p>
            </article>
          </div>

          <FeatureRow
            title={
              <>
                Start a session with <Kbd keys="cmd+return" platform="mac" />
              </>
            }
            figure={
              <PanelShot
                name="tasks"
                alt="The Vapor menu offers a microphone for dictation. One session needs permission to run a command, and three are working."
              />
            }
          >
            <p>
              Type a prompt or click the microphone to dictate. Pick a project
              or leave it on Auto so Vapor can infer the repository, then
              press <Kbd keys="cmd+return" platform="mac" />.
            </p>
            <ul>
              <li>
                Groups related tasks automatically into Rex tabs by topic (ci,
                ui, auth, or main), tiling up to four panes per tab in a 2×2
                grid.
              </li>
              <li>
                Sessions waiting on a permission, an answer, or a sign-in appear
                first under <strong>Needs you</strong> and increment the menu
                bar and Dock counts. Click any row to focus its Rex pane.
              </li>
              <li>
                Paste or drop files and images to pass their paths into the
                prompt. <Kbd>↩</Kbd> inserts a newline; <Kbd keys="cmd+return" platform="mac" /> dispatches.
              </li>
              <li>
                Prefix a prompt with <code>@api</code> to target a project
                inline, rename tasks with <Kbd keys="cmd+r" platform="mac" />, or click × to dismiss
                finished runs.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Track every subscription meter"
            figure={
              <PanelShot
                name="accounts"
                alt="Four harnesses in the Vapor menu. A Claude subscription resets in 44 minutes, and the team Codex subscription has a Claim Reset button."
              />
            }
          >
            <p>
              Each row displays 5-hour and weekly usage alongside active session
              counts. When a harness reaches its limit, the row shows the time
              until its quota resets.
            </p>
            <p>
              Vapor queries Claude Code, Codex, and Antigravity directly, so the
              numbers match each vendor&apos;s own usage view.
            </p>
          </FeatureRow>

          <FeatureRow
            title="Add subscriptions without mixing tokens"
            figure={
              <PanelShot
                name="add-account"
                alt="The Add harness form offers Claude, Codex, or Antigravity, an optional nickname, and a Sign In button."
              />
            }
          >
            <p>
              <strong>Sync harnesses</strong> finds subscriptions you use on
              this Mac. Choose <strong>Add harness</strong> to sign in to
              another Claude, Codex, or Antigravity subscription.
            </p>
            <p>
              Credentials stay inside each CLI&apos;s own directory or macOS
              Keychain entry. Use a nickname to distinguish subscriptions.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            title="Claim resets and pause routing"
            figure={
              <PanelShot
                name="account-menu"
                alt="A Claude harness menu offers Sign in to claude.ai, Pause routing, and Remove harness."
              />
            }
          >
            <p>
              When a Codex harness has a banked reset or a Claude harness
              qualifies for one, the row shows{" "}
              <strong>Claim Reset</strong>. Banked Codex resets also redeem
              automatically the moment an active session hits a limit.
            </p>
            <ul>
              <li>
                Choose <strong>Sign in to claude.ai</strong> to connect the{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "reset-claiming" }}
                  className="sl-link"
                >
                  Claude reset helper
                </Link>. Sign in once per harness so Vapor can click
                Claude&apos;s <strong>Reset for free</strong> button on request.
              </li>
              <li>
                <strong>Pause routing</strong> holds a harness out of automatic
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
              inside Vapor.app: press{" "}
              <Kbd keys="cmd+shift+b" platform="mac" /> with Vapor open to launch it.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            wide
            title="Manage Vapor Pro from Settings"
            figure={
              <PanelShot
                name="settings"
                alt="Vapor Settings on Mac with Explore Vapor Pro above setup status, appearance, and typeface choices."
              />
            }
          >
            <p>
              In Settings, choose <strong>Explore Vapor Pro</strong> to{" "}
              <Link to={PORTAL_PATH} className="sl-link">compare plans on vapor.town</Link>.
              If you have Pro, choose <strong>Manage plan</strong> to review
              devices, invoices, and billing.
            </p>
            <p>
              In General, check which harnesses are ready, set Vapor to
              launch at login, check for updates, or copy redacted diagnostics.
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
              Vapor for iOS is free. Sign in with a vapor.town account that
              has Vapor Pro access, then approve the code at{" "}
              <code>vapor.town/device</code>. Your phone reaches the selected
              Mac through its outbound Cloud Relay connection. The app sells
              nothing and has no in-app purchase.
            </p>
          </div>

          <FeatureRow
            title="Blocked sessions first, across every Mac"
            figure={
              <PhoneShot
                name="tasks"
                alt="Vapor for iOS Tasks tab filtered to Mac Studio, listing a Blocked session waiting for input above a Working session, with a + button to dispatch a new task."
              />
            }
          >
            <p>
              Filter between <strong>All Macs</strong>, your desktop, and your
              laptop in one tap. Sessions waiting on a permission or an answer
              appear at the top under <strong>Blocked</strong>. Open a session
              to read its latest update or answer a question.
            </p>
            <ul>
              <li>
                Tap <strong>+</strong> to dispatch a new prompt to any paired
                Mac and repository while away from your desk.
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
                alt="Vapor for iOS Pool tab showing the Work account Ready with 2 active sessions, 5-hour usage at 34%, and 7-day usage at 58%."
              />
            }
          >
            <p>
              Check remaining 5-hour and 7-day capacity per subscription, active
              session counts per Mac, and reset countdowns. Pull to refresh to
              trigger an immediate usage probe on the host.
            </p>
            <p>
              Your provider credentials stay on the host. When you open a Mission
              on your iPhone, the relay forwards its brief, recent passes, and
              Forum answers from the Mac you selected.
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
              Route tasks by project or keyword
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
              to="/forum"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Explore Vapor Forum →
            </Link>
          </div>
          <p className="ps-note">
            <Link to="/forum" className="sl-link">
              Vapor Forum
            </Link>{" "}
            keeps project threads, questions, and task claims on the host. Open
            Forum on your Mac to answer a question or keep a decision.
          </p>
        </div>
      </section>

      {/* 4. What you need + install */}
      <section className="panel t-light" id="install">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Requirements and install</div>
          <div className="section-head">
            <h2 className="section-title">Install Vapor for Mac in one command</h2>
            <p className="section-lead">
              One installer sets up Vapor.app (with Vapor Browser bundled
              inside), the <code>vapor</code> CLI, and the local{" "}
              <code>vapord</code> service. The Claude reset helper is an
              optional standalone install.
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
                alt="Vapor setup has two of three steps complete. Choose Find on This Mac or Add harness to finish."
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
            <Link
              to="/vision"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Read the Vapor Manifesto →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
