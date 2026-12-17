// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useState } from "react";
import { SETUP } from "../data/guide-setup";
import { MacDownload } from "../components/HomeInstall";
import { MacTour } from "../components/MacTour";
import { PhoneTour, type Reply } from "../components/PhoneTour";
import { ProductSetup } from "../components/AgentSetup";
import { ProductComparisons } from "../components/ProductComparisons";
import { MAC_SECTIONS, MAC_SUMMARY, MAC_TITLE } from "../data/mac";
import { DOWNLOAD, MAC_VERSION } from "../data/product";
import { TOUR } from "../data/tour";
import { IPHONE_BETA_PATH } from "../lib/auth-return";
import "./app-page.css";

export function AppPage() {
  const [reply, setReply] = useState<Reply>();
  const [visit, setVisit] = useState(0);
  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor for Mac</div>
          <div className="hero-grid home-grid">
            <div className="hero-claim-col">
              <h1 className="hero-claim">{MAC_TITLE}</h1>
              <p className="hero-sub">{harnessText(MAC_SUMMARY)}</p>
            </div>
            <div className="hero-term-col home-install-mac">
              <p data-type="ui">Apple silicon, macOS 14+ · v{MAC_VERSION}</p>
              <MacDownload location="app_hero" />
              <ProductSetup request={SETUP.mac} anchor />
            </div>
          </div>
          <div id="tour" tabIndex={-1} className="session-tour" aria-label={MAC_SECTIONS.tour} role="region">
            <MacTour key={`${reply}-${visit}`} reply={reply} />
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="install">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">{MAC_SECTIONS.install}</h2>
            <p className="section-lead">{harnessText("Send a prompt to Claude Code, Codex, or Antigravity without leaving the app you’re in.")}</p>
          </div>
          <div className="cols-3">
            <article className="col-card" id="routing">
              <h3>{MAC_SECTIONS.routing}</h3>
              <p>Pick the Mac with your project files. Starting a session from the Mac app uses Rex on macOS 15 or later.</p>
            </article>
            <article className="col-card">
              <h3>See who needs you</h3>
              <p>Open a session to see its latest message. If an agent needs your permission, go straight to its terminal.</p>
            </article>
            <article className="col-card">
              <h3>Check usage at a glance</h3>
              <p>{TOUR.usage}</p>
            </article>
          </div>
          <nav className="tour-links" aria-label="Mac guides">
            <a className="sl-link" href="/docs/mac-app">Mac app guide →</a>
            <a className="sl-link" href="/docs/rex-task-dispatch">Choose a Rex tab →</a>
          </nav>
        </div>
      </section>

      <section className="panel t-light" id="ios">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor for iPhone · Beta</div>
          <div className="section-head app-beta">
            <h2 className="section-title">{MAC_SECTIONS.ios}</h2>
            <p className="section-lead">{DOWNLOAD.beta}</p>
            <a className="btn btn-primary" href={IPHONE_BETA_PATH}>{DOWNLOAD.betaLabel}</a>
            <p className="ps-note">{TOUR.phone}</p>
          </div>
          <div className="session-tour" role="region" aria-label="iPhone demo">
            <PhoneTour onReply={setReply} onViewMac={() => setVisit(v => v + 1)} />
          </div>
          <nav className="tour-links" aria-label="iPhone guides">
            <a className="sl-link" href="/docs/remote-and-mobile-coding-agents">Pair an iPhone →</a>
            <a className="sl-link" href="/pricing#cloud-relay">Cloud Relay pricing →</a>
          </nav>
        </div>
      </section>
      <ProductComparisons path="/app" />
    </>
  );
}
