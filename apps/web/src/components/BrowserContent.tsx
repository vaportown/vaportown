// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { Tabs } from "@vaportown/ui";
import { TerminalFrame } from "./TerminalFrame";
import { BROWSER, BROWSER_COMMANDS, BROWSER_INSTALL_NOTE, BROWSER_SETUP, REPOS } from "../data/product";
import { BROWSER_EXAMPLES } from "../data/terminal-examples";
import { MacDownload } from "./HomeInstall";

const COMPARISON = [
  ["Where agents sign in", "A named profile, separate from your personal tabs", "The Chrome profile you connect"],
  ["Best fit", "Share a work sign-in across agents", "Use Chrome extensions or Chromium performance tools"],
  ["Supported OS", "Apple silicon Macs, macOS 14+", "macOS, Linux, Windows"],
] as const;

export function BrowserContent({ hash, handoff, workflow }: {
  readonly hash?: string;
  readonly handoff?: ReactNode;
  readonly workflow?: ReactNode;
}) {
  const interactive = Boolean(handoff);
  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor Browser for Mac</div>
          <div className="section-head browser-intro">
            <div className="hero-claim-col">
              <h1 className="section-title">{BROWSER.title}</h1>
              <p className="hero-sub">{BROWSER.summary}</p>
            </div>
            <div className="hero-term-col">
              <div className="cta-row">
                <MacDownload location="browser_hero" />
                <a href="#install" className="sl-link">Install standalone</a>
              </div>
              <p className="ps-note">Apple silicon, macOS 14+</p>
            </div>
          </div>
          {handoff ?? <p>In the PostHog example, you confirm a sign-in on your phone and return the tab to the agent. It finds the busiest day for the docs.</p>}
          <p className="ps-note">
            This example uses sample data with phone passkeys enabled.{" "}
            <a href="/docs/vapor-browser#limits" className="sl-link">
              Set up phone passkeys
            </a>
          </p>
        </div>
      </section>

      <section className="panel t-light" id="teach">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Record a workflow</div>
          <div className="section-head">
            <h2 className="section-title">Show your agent where to look</h2>
            <p className="section-lead">
              {workflow ? (
                <>
                  Choose <strong>Start teaching</strong>, then <strong>Staging</strong> and <strong>Deployment #184</strong>.{" "}
                  Choose <strong>Return to agent</strong> to save your steps or <strong>Cancel</strong> to discard the recording.
                </>
              ) : (
                <>In this example, you show your agent how to find Deployment #184 in Staging. You decide whether to save the steps.</>
              )}{" "}
              <a href="/docs/vapor-browser#workflows" className="sl-link">
                Learn how replay works
              </a>
            </p>
          </div>
          {workflow}
        </div>
      </section>

      <section className="panel t-dark" id="install">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">Install Vapor Browser on its own</h2>
            <p className="section-lead">
              Vapor for Mac includes Vapor Browser. For a separate install, run this command in Terminal.
              {" "}{BROWSER_INSTALL_NOTE}
            </p>
          </div>
          <TerminalFrame
            title="Apple silicon, macOS 14+"
            interactive={interactive}
            copyEventTarget="browser"
            commands={[BROWSER_SETUP]}
          />

          <div className="browser-guides">
            <details id="agents" open={hash === "agents"}>
              <summary>Try the CLI or connect an MCP client</summary>
              <p>{BROWSER_COMMANDS}{" "}
                <a href="/docs/vapor-browser#connect-agents" className="sl-link">
                  Find your client
                </a>
              </p>
              {interactive ? <Tabs
                ariaLabel="Vapor Browser examples"
                items={BROWSER_EXAMPLES.map(({ id, label, title, note, command, copyEventTarget }) => ({
                  id,
                  label,
                  content: (
                    <>
                      <p className="ps-note" style={{ margin: "0 0 12px" }}>{note}</p>
                      <TerminalFrame title={title} copyEventTarget={copyEventTarget} commands={[command]} />
                    </>
                  ),
                }))}
              /> : BROWSER_EXAMPLES.map(({ id, title, note, command }) => (
                <div key={id}>
                  <p>{note}</p>
                  <TerminalFrame title={title} commands={[command]} interactive={false} />
                </div>
              ))}
            </details>
            <details id="how" open={hash === "how"}>
              <summary>Who can use a sign-in?</summary>
              <p>
                Agents using one profile share its sign-ins. Give separate profiles
                to agents that need different accounts.
              </p>
              <p>
                For a sign-in link from your email, choose <strong>Open link</strong> in the agent’s window.
                Check the site and account, then choose <strong>Return to agent</strong>.
              </p>
            </details>
            <details id="compare" open={hash === "compare" || hash === "why"}>
              <summary>Compare with Chrome</summary>
              <div className="doc-table-wrap" id="why">
                <table className="doc-table cmp-table">
                  <thead>
                    <tr><th>Feature</th><th>Vapor Browser</th><th>Chrome</th></tr>
                  </thead>
                  <tbody>
                    {COMPARISON.map(([label, vapor, chrome]) => (
                      <tr key={label}>
                        <td data-label="Feature"><strong>{label}</strong></td>
                        <td data-label="Vapor Browser">{vapor}</td>
                        <td data-label="Chrome">{chrome}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
          <div className="cta-row">
            <a href="/docs/vapor-browser" className="sl-link">
              Read the Vapor Browser guide
            </a>
            <a href={REPOS.browser} className="sl-link">View on GitHub ↗</a>
          </div>
        </div>
      </section>
    </>
  );
}
