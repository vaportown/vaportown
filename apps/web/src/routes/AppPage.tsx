// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { Kbd, NerdGlyph, Tabs } from "@vaportown/ui";
import { MissionPreview } from "../components/MissionPreview";
import { CodeBlock } from "../components/CodeBlock";
import { AppDevicesHero, FeatureRow, PanelShot, PhoneShot } from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { MAC_SECTIONS, MAC_TITLE } from "../data/studio";
import { MAC_HOST_SETUP, MAC_INSTALL_NOTE, MAC_OPEN_NOTE, REPOS } from "../data/product";
import { PORTAL_PATH } from "../data/enterprise";
import { PAIRING_ACCESS } from "../data/plan-features";

const NEEDS = [
  [
    "Apple silicon Mac with macOS 14 or later",
    "Developer ID signed, Apple notarized, and updated via Sparkle 2.",
  ],
  [
    "Local vapord service",
    "If the local service is stopped, choose Start Service in setup. If it’s missing, choose Install in Terminal.",
  ],
  [
    "Claude Code, Codex, or Antigravity",
    "Sign in to at least one agent through its vendor CLI.",
  ],
  [
    "Rex on macOS 15 or later for pane dispatch",
    "Vapor opens and tiles panes in Rex for local dispatch. You can check meters, claim a reset, and run a session in your terminal without Rex.",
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
                {MAC_TITLE}
              </h1>
              <p className="hero-sub">
                Press <Kbd keys="cmd+shift+v" platform="mac" /> to open the panel. Enter a prompt
                and press <Kbd keys="cmd+return" platform="mac" /> to start a session in Rex.
                Answer Forum questions on iPhone with Vapor Pro and access to the iOS test build.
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
                Apple silicon, macOS 14+ for meters · Rex requires macOS 15+ · Free locally under FSL-1.1-MIT ·{" "}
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
              Find the session that needs you
            </h2>
            <p className="section-lead">
              Press <Kbd keys="cmd+shift+v" platform="mac" /> from any app to open the menu bar panel.
              Choose <strong>Open App</strong> or press <Kbd keys="cmd+o" platform="mac" /> to open the session grid.
            </p>
          </div>

          <FeatureRow
            wide
            flip
            title="Find an earlier answer"
            figure={
              <PanelShot
                name="window"
                alt="A draft above four sessions. Upgrade the payments SDK asks for permission to run a migration."
              />
            }
          >
            <p>
              Press <Kbd keys="cmd+k" platform="mac" /> and type a few words from the prompt.
              Use the Up and Down arrows to select a session.
              Press <Kbd>Return</Kbd> to read its latest turn or review a request.
            </p>
            <p>
              On this Mac, look for <strong>Reply</strong> or <strong>Queue</strong> in a running session.{" "}
              <a className="sl-link" href="/docs/mac-app#reply">Continue the same session</a>.
            </p>
            <p>
              For older work, open <strong>Workspace</strong> and choose <strong>Session history</strong> or <strong>Archived</strong>.
            </p>
            <p>
              Press <Kbd keys="cmd+n" platform="mac" /> to focus the draft. Click the clock to open{" "}
              <a className="sl-link" href="/docs/mac-app#recent-prompts">Recent prompts</a>{" "}
              and recover a draft or edit a copy of your last prompt.
            </p>
          </FeatureRow>

          <FeatureRow
            title={
              <>
                Start a session with <Kbd keys="cmd+return" platform="mac" />
              </>
            }
            figure={
              <PanelShot
                name="tasks"
                alt="Expand prompt, Recent prompts, and Attach file (+) sit beside the microphone. A Codex permission request says Use terminal."
              />
            }
          >
            <p>
              Type a prompt or click the microphone to dictate. Start with{" "}
              <code>@project</code> to name the repository, or let Vapor infer
              it from your prompt. To let Cloud Relay choose a Mac, use{" "}
              <strong>Auto</strong> with Ultra off. If several Macs are listed, choose one before
              using a specific model or Ultra.
              Press <Kbd keys="cmd+return" platform="mac" /> to send the prompt.
            </p>
            <ul>
              <li>
                Rex shows each window as a tab. By default, the first matching
                keyword picks the tab. For example, “tests” selects <code>ci</code>,
                “css” selects <code>ui</code>, and “login” selects <code>auth</code>.
                Without a match, Vapor uses <code>main</code>. By default, each tab has room for four panes.
              </li>
              <li>
                Sessions waiting on a permission, an answer, or a sign-in appear
                first under <strong>Needs you</strong> and increment the menu
                bar and Dock counts. Click a session in the panel to open it in Vapor.
              </li>
              {/* claim[mac.recovery] */}
              <li>
                For a lost reply on this Mac, choose <strong>Check launch</strong> when it appears.
                It looks up the request without opening another pane.{" "}
                <a className="sl-link" href="/docs/mac-app#check-launch">How to check whether a session started</a>.
              </li>
              <li>
                Connect to the service on this Mac and choose <strong>+</strong> beside the microphone to attach files, folders, or images. The prompt includes their local paths.{" "}
                <a className="sl-link" href="/docs/mac-app#choose-a-mac">Choose the Mac that can read the files</a> before sending.
              </li>
              <li>
                If the session has a Rex pane, Option-click it in the panel or
                select it in the full window and press{" "}
                <Kbd keys="cmd+shift+r" platform="mac" /> to open it in Rex.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="See when quota resets"
            figure={
              <PanelShot
                name="accounts"
                alt="Under Provider logins, Claude personal has 0% left in its five-hour window. Claude work has 66% left."
              />
            }
          >
            <p>
              Under <strong>Provider logins</strong>, each meter shows the percentage left.
              A row shows the session count when at least one session is active.
              Hover over a meter to see when it resets.
            </p>
            <p>
              In <strong>Settings</strong>, choose <strong>Logins</strong> to see the reset times.
              Reset times use your Mac’s time zone.
            </p>
          </FeatureRow>

          <FeatureRow
            title="Tell subscriptions apart"
            figure={
              <PanelShot
                name="add-account"
                alt="The Add login form has Claude selected, an optional name, and a Sign in button."
              />
            }
          >
            <p>
              Connect to the host on this Mac. Choose <strong>Find on this Mac</strong>{" "}
              to import local sign-ins. For another Claude or Codex subscription,
              choose <strong>Add login</strong>. You can give the login a name
              such as <code>work</code>.
            </p>
            <p>
              Antigravity keeps one login per Mac. Signing in again with{" "}
              <code>agy</code> replaces that login. Choose <strong>Find on this Mac</strong>{" "}
              to use it in Vapor.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            title="Claim resets and pause routing"
            figure={
              <PanelShot
                name="account-menu"
                alt="Manage for Claude work offers Use any Claude login, Sign in to claude.ai…, Pause routing, and Remove login."
              />
            }
          >
            <p>
              In the menu bar panel, open <strong>Manage</strong> beside a login.
              Choose <strong>Claim reset</strong> to request an available reset.
              When a session hits a Codex limit, Vapor can redeem one banked
              reset automatically for that window.
            </p>
            <ul>
              <li>
                <strong>Use any Claude login</strong> opens your draft.
                Vapor picks an eligible Claude login when you send.
              </li>
              <li>
                For Claude, choose <strong>Sign in to claude.ai</strong> under{" "}
                <strong>Manage</strong> when available. Sign in through Vapor Browser.
                Both <strong>Check for reset</strong> and{" "}
                <strong>Claim reset</strong> can redeem an offer.{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "reset-claiming" }}
                  className="sl-link"
                >
                  Check whether your quota changed
                </Link>.
              </li>
              <li>
                <strong>Pause routing</strong> keeps a login out of automatic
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
              has open agent tabs, the panel lists each tab with its profile.
              Click a tab to bring it forward or use its close button. To launch
              Vapor Browser from the full window, press{" "}
              <Kbd keys="cmd+shift+b" platform="mac" />. In Settings, choose <strong>Tools</strong> for browser tabs and extensions.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            wide
            title="Manage Vapor Pro from Settings"
            figure={
              <PanelShot
                name="settings"
                alt="Logins, Tools, and General in Settings. General shows Sign in and Explore Vapor Pro above the setup checklist."
              />
            }
          >
            <p>
              In Settings, choose General and sign in to vapor.town.
              The offer can show a trial or a price.{" "}
              <Link to="/pricing" className="sl-link">Compare plans on vapor.town</Link>.
              If you have Pro, choose <strong>Manage plan</strong> to open{" "}
              <Link to={PORTAL_PATH} className="sl-link">billing and devices</Link> in the browser.
            </p>
            <p>
              In <strong>General</strong>, set Vapor to launch at login or check
              for updates. Expand <strong>Local connection, model files, and diagnostics</strong>{" "}
              to choose <strong>Copy diagnostics</strong>.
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
              Follow sessions and answer Forum questions on iPhone
            </h2>
            <p className="section-lead">
              The iOS companion is in testing. If you have access, sign in with
              Vapor Pro and approve the code at <code>vapor.town/device</code>.
              Select a paired host to see which sessions need attention.
              The host runs the agent and connects to Cloud Relay.
            </p>
          </div>

          <FeatureRow
            title="See which sessions need you"
            figure={
              <PhoneShot
                name="tasks"
                alt="Mac Studio is selected on iPhone. The Sessions toolbar shows Missions, Session history (clock), and New session (+)."
              />
            }
          >
            <p>
              In <strong>Sessions</strong>, open a session under <strong>Needs you</strong>{" "}
              to read its latest update. If you have several hosts, select the
              one running the session. The clock opens <strong>Session history</strong>.
              Open <strong>Forum</strong> on that host to answer a project question.
              In a Mission session, look for <strong>Forum question</strong>. If you see{" "}
              <strong>Answer in Mission</strong>, tap it to review the question.
            </p>
            <ul>
              <li>
                Tap <strong>+</strong> above the list or <strong>New session</strong> under <strong>No sessions yet</strong>.
                Choose an online Mac, enter a prompt, and check the project before sending.
              </li>
              <li>
                In the draft, tap <strong>+</strong> (Add attachment) to choose a photo or file.
                To see <strong>Recent prompts</strong> below <strong>Model</strong>, tap <strong>Collapse</strong> if the editor is expanded.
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
            title="Check quota on a paired host"
            figure={
              <PhoneShot
                name="pool"
                alt="Logins on Mac Studio. Codex Work has two active sessions. It has 66% left in its five-hour window and 42% left in its seven-day window."
              />
            }
          >
            <p>
              Open <strong>Logins</strong> to see active sessions, how much quota
              remains, and when it resets. With the host online, pull to refresh its readings.
            </p>
            <p>
              {PAIRING_ACCESS} When you open a Mission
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
              Route a session by project or keyword
            </h2>
            <p className="section-lead">
              The rule below sends a matching request for the api project to Codex in
              the ci window. The plugin uses the prompt to choose a window.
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
                    title="For a project named api"
                    commands={[
                      'vapor dispatch --project api "fix the flaky sync test"',
                      "vapor sessions",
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
            Forum is the discussion view in your Field. In the full window, press{" "}
            <Kbd keys="cmd+3" platform="mac" /> to answer a project question or
            keep a decision for the next session.
          </p>
        </div>
      </section>

      {/* 4. What you need + install */}
      <section className="panel t-light" id="install">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Requirements and install</div>
          <div className="section-head">
            <h2 className="section-title">{MAC_SECTIONS.install}</h2>
            <p className="section-lead">{MAC_INSTALL_NOTE}</p>
          </div>

          <div className="sl-cli-layout" style={{ alignItems: "center" }}>
            <div>
              <TerminalFrame
                title="Apple silicon, macOS 14+"
                commands={[MAC_HOST_SETUP]}
              />
              <p className="ps-note">{MAC_OPEN_NOTE}</p>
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
                alt="Vapor setup has two of three steps complete. Choose Find on this Mac or Add login to finish."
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
