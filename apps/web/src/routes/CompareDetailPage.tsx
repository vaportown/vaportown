// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { ShortcutText } from "@vaportown/ui";
import { CompareTable } from "../components/CompareTable";
import { CodeBlock } from "../components/CodeBlock";
import { NerdGlyph } from "../components/NerdGlyph";
import { COMPARE_PAGES, getComparisonBySlug } from "../data/comparisons";
import "../styles/tools.css";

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

  const idx = COMPARE_PAGES.findIndex((c) => c.slug === page.slug);
  const prev = idx > 0 ? COMPARE_PAGES[idx - 1] : undefined;
  const next =
    idx >= 0 && idx < COMPARE_PAGES.length - 1
      ? COMPARE_PAGES[idx + 1]
      : undefined;

  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">{page.category} · Reviewed {page.reviewedAt}</div>
          <div className="section-head">
            <h1 className="section-title">{page.title}</h1>
            <p className="section-lead"><ShortcutText text={page.summary} /></p>
          </div>
          <div className="cta-row">
            <Link to="/compare" className="btn">
              <span>All comparisons</span>
            </Link>
            <a href={page.mdPath} className="btn">
              <span>Read Markdown</span>
            </a>
            <a className="btn" href="#matrix">Compare options</a>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="matrix">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">{page.table.title}</h2>
          </div>
          <CompareTable {...page.table} />
        </div>
      </section>

      {page.sections.map((sec, sIdx) => (
        <section
          key={sec.id}
          id={sec.id}
          className={sIdx % 2 === 0 ? "panel t-light" : "panel t-paper"}
        >
          <div className="panel-inner">
            <div className="section-head" style={{ marginBottom: 16 }}>
              <h2 className="section-title">{sec.heading}</h2>
            </div>
            {sec.paragraphs.map((p, pIdx) => (
              <p
                key={pIdx}
                style={{
                  maxWidth: "74ch",
                  fontSize: 15,
                  lineHeight: 1.7,
                  marginBottom: 14,
                }}
              >
                {p && <ShortcutText text={p} />}
              </p>
            ))}
            {sec.codeBlock && (
              <div style={{ maxWidth: "78ch", marginTop: 14 }}>
                <CodeBlock
                  title={sec.codeBlock.title}
                  lang={sec.codeBlock.lang}
                  code={sec.codeBlock.code}
                />
              </div>
            )}
            {sec.references && (
              <ul className="doc-bullets" style={{ marginTop: 16 }}>
                {sec.references.map(([label, href]) => (
                  <li key={href}><a href={href} className="sl-link">{label}</a></li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ))}

      <section className="panel t-paper" id="faq">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">Frequently asked questions</h2>
          </div>
          <div className="vt-faq-list">
            {page.faqs.map((f) => (
              <article className="vt-faq-item" key={f.question}>
                <h3>{f.question}</h3>
                <p><ShortcutText text={f.answer} /></p>
              </article>
            ))}
          </div>

          <div className="cta-row" style={{ marginTop: 26 }}>
            {page.related.map(([label, href]) => (
              <a key={href} href={href} className="btn">{label}</a>
            ))}
          </div>

          <nav
            className="docs-pager"
            aria-label="Adjacent comparisons"
            style={{ marginTop: 28 }}
          >
            {prev ? (
              <Link
                to="/compare/$slug"
                params={{ slug: prev.slug }}
                className="pager-card"
              >
                <span className="pager-dir">
                  <NerdGlyph name="arrowLeft" size="sm" />
                  <span>Previous comparison</span>
                </span>
                <span className="pager-title">{prev.navLabel}</span>
              </Link>
            ) : (
              <div />
            )}
            {next && (
              <Link
                to="/compare/$slug"
                params={{ slug: next.slug }}
                className="pager-card pager-card-next"
              >
                <span className="pager-dir">
                  <span>Next comparison</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </span>
                <span className="pager-title">{next.navLabel}</span>
              </Link>
            )}
          </nav>
        </div>
      </section>
    </>
  );
}
