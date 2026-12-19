// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MAC_BROWSER_VERSION } from "../data/product";
import {
  BROWSER_SITES,
  BROWSER_SITES_TRADEMARKS,
  BROWSER_SITES_VERSION,
  BROWSER_SITE_TOTALS,
  siteCountLabel,
} from "../data/browser-sites";

export function SiteMark({ mark, name }: { readonly mark: string | null; readonly name: string }) {
  if (!mark) return <span className="site-mark site-mark-text" aria-hidden="true">{name.slice(0, 2)}</span>;
  return <span className="site-mark" aria-hidden="true" style={{ ["--site-mark" as string]: `url(/site-icons/${mark}.svg)` }} />;
}

export function BrowserSites() {
  const total = BROWSER_SITE_TOTALS.reads + BROWSER_SITE_TOTALS.writes;
  return (
    <section className="panel t-light" id="sites">
      <div className="panel-inner">
        <div className="section-head">
          <h2 className="section-title">Read and act on sites you sign in to</h2>
          <p className="section-lead">
            Your agent reads feeds, inboxes, and analytics as JSON. It posts, replies, or sends a message after you approve the change in the Browser window.
          </p>
        </div>
        <ul className="site-grid" role="list" aria-label={`${BROWSER_SITES.length} sites with site actions`}>
          {BROWSER_SITES.map(site => (
            <li key={site.id} className="site-tile">
              <SiteMark mark={site.mark} name={site.name} />
              <span className="site-name">{site.name}</span>
              <span className="site-count" data-type="ui">{siteCountLabel(site.id)}</span>
            </li>
          ))}
        </ul>
        <div className="cols-3">
          <article className="col-card">
            {/* claim[browser.sites] */}
            <h3>Uses your sign-in</h3>
            <p>Each action runs in the Vapor Browser profile you signed in to. You need no API key, OAuth app, or third-party server.</p>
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
          {total} site actions in standalone Vapor Browser {BROWSER_SITES_VERSION}: {BROWSER_SITE_TOTALS.reads} reads and {BROWSER_SITE_TOTALS.writes} writes.
          {" "}The Browser {MAC_BROWSER_VERSION} bundled with Vapor for Mac has fewer.
          {" "}<a href="/docs/vapor-browser#site-actions" className="sl-link">See every action →</a>
        </p>
        <p className="ps-note site-footnote">{BROWSER_SITES_TRADEMARKS}</p>
      </div>
    </section>
  );
}
