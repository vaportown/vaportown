// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect } from "react";
import { ProductComparisons } from "../components/ProductComparisons";
import { REX_GUIDE } from "../data/doc-nav";
import { SETUP } from "../data/guide-setup";
import { ProductSetup } from "../components/AgentSetup";
import { CliInstall, MacInstall } from "../components/HomeInstall";
import { DOWNLOAD, HOME, REPOS } from "../data/product";
import { IPHONE_BETA_PATH } from "../lib/auth-return";
import { trackEvent } from "../lib/analytics";

export function DownloadPage({ interactive = true }: { readonly interactive?: boolean }) {
  // Keep bookmarked setup instructions visible on a direct load and on Back.
  useEffect(() => {
    function openGuide() {
      if (location.hash !== "#browser" && location.hash !== "#trail") return;
      const guide = document.getElementById(location.hash.slice(1));
      if (guide instanceof HTMLDetailsElement) guide.open = true;
    }
    openGuide();
    window.addEventListener("hashchange", openGuide);
    return () => window.removeEventListener("hashchange", openGuide);
  }, []);

  return (
    <>
      <section className="panel t-paper dl-page">
        <link rel="stylesheet" href="/styles/download.css?v=14ea063df3cf" precedence="page" />
        <div className="panel-inner">
          <header className="dl-heading">
            <h1>{DOWNLOAD.title}</h1>
            <nav aria-label="Download options">
              <a href="#mac">Mac</a>
              <a href="#cli">CLI</a>
              <a href="#iphone">iPhone</a>
              <a href="#windows">Windows</a>
            </nav>
          </header>
          <p className="dl-intro">{DOWNLOAD.local}</p>

          <div className="dl-grid dl-hosts">
            <article id="mac" aria-labelledby="mac-title" tabIndex={-1}>
              <h2 id="mac-title">Vapor for Mac</h2>
              <MacInstall location="download_mac_option" interactive={interactive}>
                <div className="dl-guide">
                  <p>{DOWNLOAD.mac}</p>
                  <p>{DOWNLOAD.macRex}</p>
                  <a className="sl-link" href="/docs/mac-app">Mac app guide →</a>
                  <a className="sl-link" href={REX_GUIDE.path}>Choose a Rex tab →</a>
                </div>
              </MacInstall>
            </article>

            <article id="cli" aria-labelledby="cli-title" tabIndex={-1}>
              <h2 id="cli-title">Vapor CLI</h2>
              <p data-type="ui">{DOWNLOAD.cliHosts}</p>
              <CliInstall interactive={interactive} title="Install and open">
                <div className="dl-guide">
                  <p>{DOWNLOAD.cli}</p>
                </div>
              </CliInstall>
            </article>
          </div>

          <aside className="dl-hosting" aria-label="Cloud Relay hosting">
            <p>{DOWNLOAD.hosting}</p>
            <a className="sl-link" href="/pricing#cloud-relay">Cloud Relay pricing →</a>
          </aside>

          <div className="dl-grid dl-remote">
            <article id="iphone" aria-labelledby="iphone-title" tabIndex={-1}>
              <h2 id="iphone-title">iPhone beta</h2>
              <p>{DOWNLOAD.beta}</p>
              <a
                className="btn btn-primary"
                href={IPHONE_BETA_PATH}
                onClick={() => void trackEvent("download_cta_clicked", { cta_location: "download_iphone_section", cta_target: "iphone_beta" })}
              >
                {DOWNLOAD.betaLabel}
              </a>
              <p>{DOWNLOAD.phone}</p>
              <a className="sl-link" href="/docs/remote-and-mobile-coding-agents">Pair an iPhone →</a>
            </article>

            <article id="windows" aria-labelledby="windows-title" tabIndex={-1}>
              <h2 id="windows-title">Windows</h2>
              <p>{DOWNLOAD.windows}</p>
              <a href="/docs/remote-and-mobile-coding-agents#ssh-and-tmux" className="sl-link">Connect over SSH →</a>
              <p>{HOME.planned}</p>
            </article>
          </div>

          <section className="dl-guides" aria-labelledby="included-title">
            <h2 id="included-title">Included tools</h2>
            <details id="browser" open={!interactive}>
              <summary>Vapor Browser <span>Included with Vapor for Mac</span></summary>
              <p>Give your agents a browser of their own on your Mac.</p>
              <a className="sl-link" href="/browser#install">Install Vapor Browser on its own →</a>
              <ProductSetup request={SETUP.browser} interactive={interactive} />
            </details>
            <details id="trail" open={!interactive}>
              <summary>Vapor Trail <span>Included with the CLI</span></summary>
              <p>{DOWNLOAD.trail}</p>
              <div>
                <a className="sl-link" href="/docs/coding-agent-pricing-and-quotas#local-audit-and-pooling">Review usage →</a>
                <a className="sl-link" href={REPOS.trail + "#install"}>Use Trail without the CLI →</a>
              </div>
              <ProductSetup request={SETUP.trail} interactive={interactive} />
            </details>
          </section>
        </div>
      </section>
      <ProductComparisons path="/download" />
    </>
  );
}
