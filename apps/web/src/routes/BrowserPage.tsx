// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { lazy, Suspense } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { BrowserShot, FeatureRow, PanelShot } from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { BROWSER, BROWSER_COMMANDS, BROWSER_INSTALL_NOTE, BROWSER_SETUP, REPOS } from "../data/product";
import { trackEvent } from "../lib/analytics";

const BrowserHandoffDemo = lazy(() => import("../components/BrowserHandoffDemo"));
const WorkflowDemo = lazy(() => import("../components/WorkflowDemo"));

const SUPPORTED_AGENTS = [
  { agent: "Claude Code", transport: "CLI skill or stdio MCP", cmd: "vapor-browser mcp-config --agent claude" },
  { agent: "Codex CLI", transport: "CLI skill or stdio MCP", cmd: "vapor-browser mcp-config --agent codex" },
  { agent: "Antigravity", transport: "CLI skill or stdio MCP", cmd: "vapor-browser mcp-config --agent antigravity" },
  { agent: "OpenCode", transport: "CLI skill or stdio MCP", cmd: "vapor-browser mcp-config --agent opencode" },
  { agent: "Cursor", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent cursor" },
  { agent: "Windsurf", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent windsurf" },
  { agent: "Zed", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent zed" },
  { agent: "Goose", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent goose" },
  { agent: "Any MCP client", transport: "Streamable HTTP MCP", cmd: "vapor-browser mcp-config --agent generic --url http://127.0.0.1:7846" },
] as const;

const CHROME_PROBLEMS = [
  {
    title: "Attach to your personal Chrome",
    body: "Exposes every signed-in tab to the agent: mail, banking, and production consoles. Google's guide warns that the agent inherits your active session.",
    source: "Chrome DevTools: agent configuration",
    href: "https://developer.chrome.com/docs/devtools/agents/get-started/configuration",
  },
  {
    title: "Open a remote-debugging port",
    body: "Since Chrome 136, remote debugging requires a separate profile because infostealers abused it. Approving Chrome's live-attach dialog still exposes personal tabs.",
    source: "Chrome: remote debugging changes",
    href: "https://developer.chrome.com/blog/remote-debugging-port",
  },
  {
    title: "Per-agent Chromium profiles",
    body: "A Chrome profile locks to one process at a time. Spawning a directory per tool forces repeat sign-ins unless you run a shared browser manually.",
    source: "Playwright MCP: user profile",
    href: "https://github.com/microsoft/playwright-mcp",
  },
  {
    title: "Prompt injection blast radius",
    body: "When an untrusted page embeds instructions aimed at the agent reading it, isolating which accounts the browser holds limits what a tricked run can touch.",
    source: "Anthropic: prompt injection defenses",
    href: "https://www.anthropic.com/research/prompt-injection-defenses",
  },
] as const;

const COMPARISON = [
  ["Isolated from your personal browser sessions", "Yes", "No", "Yes"],
  ["Shared simultaneously across concurrent agents", "Yes", "Yes", "Only if every agent attaches to one process you keep running"],
  ["Stays signed in across account or vendor switches", "Yes", "Depends on the extension or wrapper", "Only if every agent points at the same profile"],
  ["Native window handoff for passwords, OTP, and workflows", "Yes", "Varies by tool", "Varies by tool"],
  ["Standalone desktop browsing in its own isolated store", "Yes (from Applications)", "Shares personal profile", "Manual launch flags"],
  ["Setup", "One install (or bundled in Vapor.app)", "None", "Create, launch, and maintain a separate profile"],
  ["Chromium engine, extensions, and DevTools traces", "No (WebKit)", "Yes", "Yes"],
  ["Supported OS", "Apple silicon Macs, macOS 14+", "macOS, Linux, Windows", "macOS, Linux, Windows"],
] as const;

export function BrowserPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Agent browser for Mac</div>
              <h1 className="hero-claim">{BROWSER.title}</h1>
              <p className="hero-sub">{BROWSER.summary}</p>
              <div className="cta-row">
                <a
                  href="#install"
                  className="btn btn-primary"
                  onClick={() => void trackEvent("download_cta_clicked", { cta_location: "browser_hero", cta_target: "browser_install" })}
                >
                  <span>Install Vapor Browser</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </a>
                <a href="#teach" className="btn">
                  <span>Try workflow recording</span>
                </a>
                <a
                  href={REPOS.browser}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                  style={{ alignSelf: "center", marginLeft: 6 }}
                >
                  GitHub ↗
                </a>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                Free on Apple silicon Macs (macOS 14+) · Bundled in Vapor.app or standalone
              </p>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Vapor Browser examples"
                items={[
                  {
                    id: "signin",
                    label: "Sign in once",
                    content: (
                      <TerminalFrame
                        title="One time per site and profile"
                        copyEventTarget="browser_signin"
                        commands={[
                          "vapor-browser login work https://console.example.com --message \"Sign in to the work console\"",
                          "# Sign in and choose Return to agent.",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "agent",
                    label: "What an agent runs",
                    content: (
                      <TerminalFrame
                        title="Any agent, any subscription"
                        copyEventTarget="browser_agent"
                        commands={[
                          "vapor-browser open https://console.example.com --profile work",
                          "vapor-browser snapshot tab_1        # compact @e1, @e2 refs + epoch",
                          "vapor-browser click tab_1 @e7 --epoch 1",
                          "vapor-browser screenshot tab_1 --out deploy.png",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "handoff",
                    label: "Human handoff & teach",
                    content: (
                      <TerminalFrame
                        title="Handoff a prompt or record a reusable workflow"
                        copyEventTarget="browser_handoff"
                        commands={[
                          'vapor-browser show tab_1 --wait --message "Enter the code from your authenticator"',
                          "vapor-browser teach tab_1 --as check-staging",
                          "vapor-browser run tab_1 check-staging",
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>

          <div style={{ paddingBottom: "var(--pad-y)" }}>
            <Suspense fallback={<p>Opening the example work profile…</p>}>
              <BrowserHandoffDemo />
            </Suspense>
            <p className="ps-note">
              Step through a sample sign-in on Fernhill, verify the example
              code, and return control to the agent.{" "}
              <a href="#teach">Record and replay a workflow below.</a>
            </p>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="teach">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Workflow teaching</div>
          <div className="section-head">
            <h2 className="section-title">
              Record a workflow and review its replay
            </h2>
            <p className="section-lead">
              Run <code>vapor-browser teach &lt;tabId&gt; --as &lt;name&gt;</code>{" "}
              in a persistent profile. Choose <strong>Start teaching</strong> and
              open deployment #184 in Staging. Choose <strong>Return to agent</strong>{" "}
              to save or <strong>Cancel</strong> to discard. On replay, review each
              step and click the indicated control.
            </p>
          </div>
          <Suspense fallback={<p>Loading the example workspace…</p>}><WorkflowDemo /></Suspense>
        </div>
      </section>

      {/* 2. Why */}
      <section className="panel t-paper" id="why">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Why isolate agent browsing</div>
          <div className="section-head">
            <h2 className="section-title">
              Chrome profiles were not built for concurrent agents
            </h2>
            <p className="section-lead">
              Running multiple agents across multiple subscriptions either
              exposes your personal cookies or multiplies locked profile
              directories.
            </p>
          </div>

          <div className="cols-4">
            {CHROME_PROBLEMS.map((item) => (
              <article key={item.title} className="col-card">
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <div className="col-meta">
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="sl-link"
                  >
                    {item.source} ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. What Vapor Browser does instead */}
      <section className="panel t-light" id="how">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Profile isolation</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Persist named profiles and browse standalone
            </h2>
            <p className="section-lead">
              Open Vapor Browser from Applications to see your browsing history.
              Choose a request under <strong>Needs you</strong> to finish a step
              in the agent’s tab. Your desktop browser has separate site storage.
            </p>
          </div>

          <FeatureRow
            wide
            title="Sessions survive account switches and new terminals"
            figure={
              <BrowserShot
                name="returned"
                shot="browser-returned"
                alt="The same window after sign-in, showing a deployments dashboard. The footer now reads: Control returned. Page stays open."
              />
            }
          >
            <p>
              Each named profile (work, staging,{" "}
              docs) keeps its own cookies and site storage in
              macOS, separated from Safari, Chrome, and standalone desktop
              windows.
            </p>
            <p>
              Claude Code on your primary subscription, Claude Code after an
              in-place rotation, and Codex in a second pane can all drive tabs
              in work concurrently without profile-lock errors.
            </p>
          </FeatureRow>

          <FeatureRow
            wide
            flip
            title="Explicit window handoff for passwords, OTP, and CAPTCHAs"
            figure={
              <BrowserShot
                name="sign-in"
                shot="browser-sign-in"
                alt="A Vapor Browser window on a sign-in page. The footer reads: Sign in to Fernhill once. Agents reuse this profile afterwards."
              />
            }
          >
            <p>
              Run <code>vapor-browser show tab_1 --wait</code> with your tab ID.
              Complete the step and choose <strong>Return to agent</strong>.
              Choose <strong>Cancel</strong> to hide the window and tell the agent
              you stopped.{" "}
              <a href="/product/browser-two-factor.webp">View the native two-factor handoff.</a>
            </p>
            <p>
              If the site sends you a sign-in link, choose <strong>Open link</strong>{" "}
              to paste it in the same profile. If a security key or passkey fails,
              you may see <strong>Open externally</strong>. It opens the page in
              another browser with a separate sign-in.
            </p>
          </FeatureRow>

          <FeatureRow
            title="Isolated from personal cookies and cross-site calls"
            figure={
              <PanelShot
                name="browser"
                alt="The Vapor menu showing Vapor Browser running with three open tabs across the work and staging profiles, each with a close button."
              />
            }
          >
            <p>
              Agents using one profile share its sign-ins. Give separate profiles
              to agents that need access to different sites or accounts.
            </p>
            <ul>
              <li>
                Zero browser extensions and zero Chrome remote-debugging ports.
              </li>
              <li>
                Accepts commands only from local CLI and MCP tools on your Mac (
                <code>127.0.0.1:7846</code>), blocking websites open in Safari
                or Chrome from driving your signed-in profiles via
                Origin, Sec-Fetch-Site, and Host header checks.
              </li>
              <li>
                Inspect or close tabs from Vapor for Mac. Hidden tabs expire
                after 30 idle minutes by default. Tabs waiting for you stay open.
              </li>
            </ul>
          </FeatureRow>
        </div>
      </section>

      {/* 4. Comparison */}
      <section className="panel t-paper" id="compare">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Engine trade-offs</div>
          <div className="section-head">
            <h2 className="section-title">
              Compare Vapor Browser with Chrome setups
            </h2>
            <p className="section-lead">
              When a task requires Chrome extensions or Chromium DevTools
              performance traces, use Chrome DevTools MCP or Playwright. For
              authenticated multi-agent workflows, Vapor Browser avoids profile
              sprawl and cookie exposure.
            </p>
          </div>
          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>Vapor Browser</th>
                  <th>Your personal Chrome</th>
                  <th>Separate Chrome profile</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map(([label, vapor, own, perAgent]) => (
                  <tr key={label}>
                    <td data-label="Feature">
                      <strong>{label}</strong>
                    </td>
                    <td data-label="Vapor Browser">{vapor}</td>
                    <td data-label="Your personal Chrome">{own}</td>
                    <td data-label="Separate Chrome profile">{perAgent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ps-note">
            Agent tabs can use a passkey saved to their profile or a passkey on your
            phone. They cannot use iCloud Keychain or a hardware security key directly.{" "}
            <Link to="/docs/$slug" params={{ slug: "vapor-browser" }} hash="limits" className="sl-link">
              Check how passkeys work before saving one.
            </Link>
          </p>
        </div>
      </section>

      {/* 5. For agents */}
      <section className="panel t-dark" id="agents">
        <div className="panel-inner">
          <div className="eyebrow-quiet">CLI and MCP tools</div>
          <div className="section-head">
            <h2 className="section-title">
              Prevent misclicks on changing pages and replay saved workflows
            </h2>
            <p className="section-lead">{BROWSER_COMMANDS}</p>
          </div>

          <div className="sl-cli-layout">
            <div className="sl-cli-list">
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Snapshots label every clickable control with a ref such as{" "}
                  <code>@e1</code> and stamp a page version number (
                  <code>--epoch</code>).
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser snapshot</span>{" "}
                  <span className="sl-code-flag">tab_1</span>
                  {"\n"}
                  <span className="sl-code-out">
                    epoch 3 · @e1 link &quot;Deployments&quot; · @e2 button &quot;Redeploy&quot; …
                  </span>
                </pre>
              </div>
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Navigations and new snapshots bump that version number,
                  rejecting outdated clicks before they hit the wrong button.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser click</span>{" "}
                  <span className="sl-code-flag">tab_1 @e2 --epoch 3</span>
                </pre>
              </div>
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Record a human demonstration once, then list or replay saved
                  workflows in that tab.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser capabilities</span>{" "}
                  <span className="sl-code-flag">tab_1</span>
                  {"\n"}
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser run</span>{" "}
                  <span className="sl-code-flag">tab_1 check-staging</span>
                </pre>
              </div>
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Capture console errors, network failures, and dialog events,
                  or print the CLI skill reference.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser logs</span>{" "}
                  <span className="sl-code-flag">tab_1</span>
                  {"\n"}
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser skill</span>
                </pre>
              </div>
            </div>
            <div>
              <VaporDiagram
                diagram="vapor-browser"
                theme="dark"
                title="Vapor Browser: one daemon, named profiles, many agents"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 6. Install and connect */}
      <section className="panel t-light" id="install">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Install and connect</div>
          <div className="section-head">
            <h2 className="section-title">
              Run bundled inside Vapor.app or install standalone
            </h2>
            <p className="section-lead">
              Vapor for Mac includes Vapor Browser. These commands install the
              standalone app in <code>~/Applications</code>, start its background
              service, and check its status. {BROWSER_INSTALL_NOTE}
            </p>
          </div>

          <TerminalFrame
            title="Apple silicon, macOS 14+"
            copyEventTarget="browser"
            commands={BROWSER_SETUP.split("\n")}
          />

          <p className="section-lead" style={{ marginTop: 24 }}>
            Run the command for your client and add the printed MCP snippet
            to the configuration file it names.
          </p>
          <div className="doc-table-wrap" style={{ marginTop: 24 }}>
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Transport</th>
                  <th>Configuration command</th>
                </tr>
              </thead>
              <tbody>
                {SUPPORTED_AGENTS.map((row) => (
                  <tr key={row.agent}>
                    <td data-label="Agent">
                      <strong>{row.agent}</strong>
                    </td>
                    <td data-label="Transport">{row.transport}</td>
                    <td data-label="Configuration command">
                      <code>{row.cmd}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="cta-row" style={{ marginTop: 24 }}>
            <Link
              to="/docs/$slug"
              params={{ slug: "vapor-browser" }}
              className="btn btn-primary"
            >
              <span>Read browser guide</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/download"
              className="btn"
              onClick={() => void trackEvent("download_cta_clicked", { cta_location: "browser_footer_cta", cta_target: "download" })}
            >
              <span>Download Vapor</span>
            </Link>
            <Link
              to="/app"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              See Mac &amp; iOS apps →
            </Link>
            <Link
              to="/vision"
              hash="thesis-03-malleable"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Self-growing workflows in the manifesto →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
