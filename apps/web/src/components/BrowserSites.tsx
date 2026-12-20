// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { markSource } from "../data/mark-source";
import { MAC_BROWSER_VERSION } from "../data/product";
import {
  BROWSER_SITES,
  BROWSER_SITES_TRADEMARKS,
  BROWSER_SITES_VERSION,
  BROWSER_SITE_TOTALS,
  siteCountLabel,
} from "../data/browser-sites";
import { BROWSER_SITE_NAV } from "../data/browser-site-nav";

function browserSitePath(id: string): string {
  const item = BROWSER_SITE_NAV.find(nav => nav.id === id);
  if (!item) throw new Error(`Missing page for ${id}`);
  return item.path;
}

export function SiteMark({ mark }: { readonly mark: string }) {
  return (
    <span className="site-mark" aria-hidden="true">
      <img src={markSource(mark)} alt="" width={24} height={24} loading="lazy" />
    </span>
  );
}

export function BrowserSites() {
  const total = BROWSER_SITE_TOTALS.reads + BROWSER_SITE_TOTALS.writes;
  return (
    <section className="panel t-light" id="sites">
      <div className="panel-inner">
        <div className="section-head">
          <h2 className="section-title">Any site works. These {BROWSER_SITES.length} also get Direct mode.</h2>
          <p className="section-lead">
            Your agent can use any site through the page, the way you would. These {BROWSER_SITES.length} also have Direct mode: built-in actions that read feeds, inboxes, and analytics in one step. Posts and messages wait for your approval in the Browser window.
          </p>
        </div>
        <ul className="site-grid" role="list" aria-label={`${BROWSER_SITES.length} sites with Direct mode`}>
          {BROWSER_SITES.map(site => (
            <li key={site.id}>
              <a className="site-tile" href={browserSitePath(site.id)}>
                <SiteMark mark={site.mark} />
                <span className="site-name">{site.name}</span>
                <span className="site-count" data-type="ui">{siteCountLabel(site.id)}</span>
              </a>
            </li>
          ))}
        </ul>
        <div className="cols-3">
          <article className="col-card">
            {/* claim[browser.sites] */}
            <h3>Nothing to switch on</h3>
            <p>Your agent finds these actions on its own through the Vapor Browser skill. Each runs in the profile you signed in to. You need no API key, OAuth app, or third-party server.</p>
          </article>
          <article className="col-card">
            <h3>You approve each write</h3>
            <p>The plan names the signed-in user, the target, and the text. After you approve, Browser checks the signed-in user again before it writes.</p>
          </article>
          <article className="col-card">
            <h3>Read back, never retried</h3>
            <p>After a write, Browser reads the site and reports applied, absent, or unknown. It never retries a write on its own.</p>
          </article>
        </div>
        <p className="ps-note site-footnote">
          Direct mode runs {total} site actions in standalone Vapor Browser {BROWSER_SITES_VERSION}: {BROWSER_SITE_TOTALS.reads} reads and {BROWSER_SITE_TOTALS.writes} writes.
          {" "}The Browser {MAC_BROWSER_VERSION} bundled with Vapor for Mac has fewer.
          {" "}<a href="/docs/vapor-browser#direct-mode" className="sl-link">See every action →</a>
        </p>
        <p className="ps-note site-footnote">{BROWSER_SITES_TRADEMARKS}</p>
      </div>
    </section>
  );
}
