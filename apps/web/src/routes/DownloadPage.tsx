// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SETUP } from "../data/guide-setup";
import { ProductSetup } from "../components/AgentSetup";
import { HomeInstall } from "../components/HomeInstall";
import { DOWNLOAD, HOME } from "../data/product";

export function DownloadPage({ interactive = true }: { readonly interactive?: boolean }) {
  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="hero-grid home-grid">
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">macOS and Linux</div>
              <h1 className="hero-claim">{DOWNLOAD.title}</h1>
              <p className="hero-sub">{DOWNLOAD.summary}</p>
              <p className="ps-note">{DOWNLOAD.macRex}</p>
            </div>
            <div className="hero-term-col">
              <HomeInstall download interactive={interactive} />
            </div>
          </div>
          <div className="cols-2">
            <article className="col-card" id="browser">
              <h2>Vapor Browser</h2>
              <p>Give your agents a browser of their own on your Mac.</p>
              <a className="sl-link" href="/browser#install">Install Vapor Browser on its own →</a>
              <ProductSetup request={SETUP.browser} interactive={interactive} />
            </article>
            <article className="col-card" id="trail">
              <h2>Vapor Trail</h2>
              <p>The CLI includes Vapor Trail. See how much a session used and compare it with your subscription.</p>
              <a className="sl-link" href="/docs/coding-agent-pricing-and-quotas#local-audit-and-pooling">Review usage →</a>
              <ProductSetup request={SETUP.trail} interactive={interactive} />
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <h2 className="section-title">Work from another device</h2>
          <div className="cols-2">
            <article className="col-card" id="iphone">
              <h3>iPhone</h3>
              <p>{DOWNLOAD.phone}</p>
              <a href="/app#ios" className="sl-link">See the iPhone app →</a>
            </article>
            <article className="col-card" id="windows">
              <h3>Windows</h3>
              <p>{DOWNLOAD.windows}</p>
              <a href="/docs/remote-and-mobile-coding-agents#ssh-and-tmux" className="sl-link">Connect over SSH →</a>
            </article>
          </div>
          <p className="ps-note">{HOME.planned}</p>
        </div>
      </section>
    </>
  );
}
