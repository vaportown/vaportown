// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { ReadingPage } from "../data/blog/ReadingPage";
import { getBrowserSitePage, renderBrowserSiteMarkdown } from "../data/browser-site-pages";
import { SITE_META } from "../data/doc-nav";

// The prerendered HTML reads the Markdown download. Render the same text here
// so the page does not change when the app takes over.
export function BrowserSitePage({ slug }: { readonly slug: string }) {
  const page = getBrowserSitePage(slug);
  if (!page) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">No Direct mode page for this site.</h1>
          <p className="docs-desc">Vapor Browser works on any site through the page. See the sites with Direct mode.</p>
          <Link to="/browser" hash="direct-mode" className="btn btn-primary">See the sites</Link>
        </div>
      </section>
    );
  }
  return <ReadingPage path={page.path} posts={[]} download={renderBrowserSiteMarkdown(page, SITE_META.url)} />;
}
