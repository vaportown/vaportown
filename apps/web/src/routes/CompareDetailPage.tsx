// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import { withGuideLinks } from "../components/InlineCode";
import { CompareTable } from "../components/CompareTable";
import { GuideMarks, toolMark } from "../components/CompareMarks";
import { CodeBlock } from "../components/CodeBlock";
import { COMPARE_PAGES, getComparisonBySlug } from "../data/comparisons";
import "../styles/compare.css";

export function CompareDetailPage({ slug }: { readonly slug: string }) {
  const page = getComparisonBySlug(slug);

  if (!page) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">Comparison not found.</h1>
          <p className="docs-desc">
            Browse the comparison index to find another guide.
          </p>
          <Link to="/compare" className="btn btn-primary">
            Browse all comparisons
          </Link>
        </div>
      </section>
    );
  }

  const index = COMPARE_PAGES.indexOf(page);
  const prev = COMPARE_PAGES[index - 1];
  const next = COMPARE_PAGES[index + 1];
  return (
    <>
      <section className="panel t-paper compare">
        <div className="panel-inner">
          <header className="compare-header">
            <div className="compare-meta">
              <Link to="/compare" className="sl-link">
                <NerdGlyph name="arrowLeft" size="sm" /> All comparisons
              </Link>
              <a className="sl-link" href={page.mdPath}>Read Markdown</a>
            </div>
            <div className="compare-heading">
              <GuideMarks slug={page.slug} />
              <div>
                <div className="compare-review">
                  <span>{page.category}</span>
                  <span>Reviewed <time dateTime={page.reviewedAt}>{page.reviewedAt}</time></span>
                </div>
                <h1 className="section-title">{page.title}</h1>
              </div>
            </div>
            <p>{withGuideLinks(page.summary)}</p>
            <nav className="compare-links" aria-label="In this comparison">
              <a href="#matrix" className="sl-link">Compare options</a>
              <a href="#guide" className="sl-link">Read the guide</a>
              <a href="#faq" className="sl-link">Questions</a>
            </nav>
          </header>
          <section id="matrix">
            <h2>{harnessText(page.table.title)}</h2>
            <CompareTable {...page.table} mark={toolMark} />
          </section>
        </div>
      </section>

      <section className="panel t-paper compare" id="guide">
        <div className="panel-inner compare-reading">
          <nav aria-label="Guide sections">
            <a href="#matrix" className="sl-link">{harnessText(page.table.title)}</a>
            {page.sections.map(section => (
              <a key={section.id} href={`#${section.id}`} className="sl-link">{harnessText(section.heading)}</a>
            ))}
            <a href="#faq" className="sl-link">Frequently asked questions</a>
          </nav>
          <div>
            {page.sections.map(section => (
              <section key={section.id} id={section.id}>
                <h2>{harnessText(section.heading)}</h2>
                {section.paragraphs.map((paragraph, i) => (
                  <p key={i}>{withGuideLinks(paragraph)}</p>
                ))}
                {section.codeBlock && <CodeBlock {...section.codeBlock} />}
                {section.references && (
                  <ul className="doc-bullets">
                    {section.references.map(([label, href]) => (
                      <li key={href}><a href={href} className="sl-link">{harnessText(label)}</a></li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
            <section id="faq">
              <h2>Frequently asked questions</h2>
              {page.faqs.map(faq => (
                <article key={faq.question}>
                  <h3>{harnessText(faq.question)}</h3>
                  <p>{withGuideLinks(faq.answer)}</p>
                </article>
              ))}
              <nav className="compare-links" aria-label="Related resources">
                {page.related.map(([label, href]) => (
                  <a key={href} href={href} className="sl-link">{harnessText(label)}</a>
                ))}
              </nav>
            </section>
          </div>
          <nav className="docs-pager" aria-label="Adjacent comparisons">
            {prev ? (
              <Link to="/compare/$slug" params={{ slug: prev.slug }} className="pager-card">
                <span className="pager-dir">
                  <NerdGlyph name="arrowLeft" size="sm" />
                  <span>Previous comparison</span>
                </span>
                <span className="pager-title">{harnessText(prev.navLabel)}</span>
              </Link>
            ) : <div />}
            {next && (
              <Link to="/compare/$slug" params={{ slug: next.slug }} className="pager-card pager-card-next">
                <span className="pager-dir">
                  <span>Next comparison</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </span>
                <span className="pager-title">{harnessText(next.navLabel)}</span>
              </Link>
            )}
          </nav>
        </div>
      </section>
    </>
  );
}
