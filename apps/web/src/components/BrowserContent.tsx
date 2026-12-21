// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { Tabs } from "@vaportown/ui";
import { SETUP } from "../data/guide-setup";
import { TerminalFrame } from "./TerminalFrame";
import { BROWSER, BROWSER_COMMANDS, BROWSER_INSTALL_NOTE, BROWSER_SETUP, REPOS } from "../data/product";
import { BROWSER_EXAMPLES } from "../data/terminal-examples";
import { ProductSetup } from "./AgentSetup";
import { ProductComparisons } from "./ProductComparisons";
import { TOUR } from "../data/tour";
import { MacDownload } from "./HomeInstall";
import { BrowserSites } from "./BrowserSites";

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
              <p className="ps-note" data-type="ui">Apple silicon, macOS 14+ · Included with Vapor for Mac</p>
            </div>
          </div>
          {handoff ?? <><p>{TOUR.browserDemo}</p><p>{TOUR.browserPhone}</p><p>{TOUR.sharedTab}</p></>}
        </div>
      </section>

      <BrowserSites />

      <section className="panel t-dark" id="teach">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">Show your agent where to look</h2>
            <p className="section-lead">When a site needs you, take over the tab. Choose Return to agent when you’re done, or Cancel to stop the handoff.</p>
          </div>
          <div className="cols-3">
            <article className="col-card" id="how">
              <h3>Reuse a work sign-in</h3>
              <p>Agents using one profile share its sign-ins. Give separate profiles to agents that use different logins.</p>
            </article>
            <article className="col-card">
              <h3>Point to a button</h3>
              <p>{BROWSER.point}</p>
              <a href="/docs/vapor-browser#point-to-an-element" className="sl-link">How to select an element →</a>
            </article>
            <article className="col-card">
              <h3>Record a workflow</h3>
              <p>Show your agent how to find a deployment. Review each step when you replay it.</p>
              <a href="/docs/vapor-browser#workflows" className="sl-link">How replay works →</a>
            </article>
          </div>
          {workflow ? (
            <details className="product-detail" open={hash === "teach"}>
              <summary>Try recording a workflow</summary>
              <p>Choose <strong>Start teaching</strong>, then <strong>Staging</strong> and <strong>Deployment #184</strong>.
                {" "}Choose <strong>Return to agent</strong> to save your steps or <strong>Cancel</strong> to discard them.</p>
              {workflow}
            </details>
          ) : !interactive && <p>The <a href="/browser#teach">recording example</a> shows how to find Deployment #184 in Staging and save the steps.</p>}
        </div>
      </section>

      <section className="panel t-light" id="install">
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

          <ProductSetup request={SETUP.browser} interactive={interactive} anchor />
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
          </div>
          <div className="cta-row">
            <a href="/docs/vapor-browser" className="sl-link">
              Read the Vapor Browser guide
            </a>
            <a href={REPOS.browser} className="sl-link">View on GitHub ↗</a>
          </div>
        </div>
      </section>
      <ProductComparisons path="/browser" />
    </>
  );
}
