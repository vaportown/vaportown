// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { harnessText } from "../components/HarnessText";
import { MarkdownView } from "../components/MarkdownView";
import { getBrowserSitePage, renderBrowserSiteMarkdown } from "../data/browser-site-pages";
import { SITE_META } from "../data/doc-nav";

// The prerendered HTML shows the same Markdown through ReadingPage. Match its
// markup here without importing ReadingPage, which carries every other
// reading page's data into this chunk.
export function BrowserSitePage({ slug }: { readonly slug: string }) {
  const page = getBrowserSitePage(slug);
  if (!page) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">No Direct mode page for this site.</h1>
          <p className="docs-desc">Vapor Browser works on any site through the page. See the sites with Direct mode.</p>
          <Link to="/browser" hash="sites" className="btn btn-primary">See the sites</Link>
        </div>
      </section>
    );
  }
  const markdown = renderBrowserSiteMarkdown(page, SITE_META.url);
  const body = markdown.slice(markdown.indexOf("\n---\n") + "\n---\n".length).trimStart();
  return (
    <main className="panel t-paper" data-prerendered-route={page.path}>
      <article className="panel-inner reading-page">
        <nav aria-label="Vapor">
          <a href="/">Vapor</a> · <a href="/blog">Blog</a> · <a href="/docs/getting-started">Docs</a> ·{" "}
          <a href="/compare">Compare</a> · <a href="/tools">Tools</a> · <a href="/models">Models</a> ·{" "}
          <a href="/browser">Vapor Browser</a> · <a href={page.mdPath}>Markdown</a>
        </nav>
        <h1>{harnessText(page.title)}</h1>
        <p>{harnessText(page.description)}</p>
        <MarkdownView markdown={body} />
      </article>
    </main>
  );
}
