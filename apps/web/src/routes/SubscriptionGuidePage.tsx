// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { harnessText } from "../components/HarnessText";
import { MarkdownView } from "../components/MarkdownView";
import { SUBSCRIPTION_PAGES, subscriptionGuideBody, type SubscriptionGuide } from "../data/subscription-limits";

// The page renders the same Markdown as its download and its script-free HTML.
// spec[impl ui.design.site-and-app]
export function SubscriptionGuidePage({ guide }: { readonly guide: SubscriptionGuide }) {
  const others = SUBSCRIPTION_PAGES.filter(page => page.slug !== guide.slug);
  return (
    <article>
      <section className="panel t-dark">
        <div className="panel-inner">
          <nav aria-label="Breadcrumb" className="eyebrow-quiet" style={{ marginBottom: 8 }}>
            <Link to="/" className="sl-link">Vapor</Link> /{" "}
            <Link to="/models" className="sl-link">Models</Link> / <span>{harnessText(guide.navLabel)}</span>
          </nav>
          <div className="section-head">
            <h1 className="section-title">{harnessText(guide.title)}</h1>
            <div className="section-lead"><MarkdownView markdown={guide.answer} /></div>
          </div>
          <div className="cta-row">
            <Link to="/blog/$slug" params={{ slug: "subscription-yield-measured-locally" }} className="btn btn-primary">
              Read the full study
            </Link>
            <a href={guide.mdPath} className="btn">Raw .md</a>
          </div>
        </div>
      </section>
      <section className="panel t-paper">
        <div className="panel-inner reading-page">
          <div className="eyebrow-quiet">
            {guide.category} · Data checked <time dateTime={guide.checkedAt}>{guide.checkedAt}</time>
          </div>
          <MarkdownView
            markdown={subscriptionGuideBody(guide)}
            headingIds={new Map(guide.sections.map(({ heading, id }) => [heading, id]))}
          />
          <nav aria-label="Other providers" className="ps-note" style={{ marginTop: 24 }}>
            {others.map((page, i) => (
              <span key={page.slug}>
                {i > 0 && " · "}
                <Link to="/models/$slug" params={{ slug: page.slug }} className="sl-link">{harnessText(page.title)}</Link>
              </span>
            ))}
          </nav>
        </div>
      </section>
    </article>
  );
}
