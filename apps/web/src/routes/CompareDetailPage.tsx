// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { ShortcutText } from "@vaportown/ui";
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
            Choose a technical comparison from the stack comparison index.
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
          <div className="eyebrow-quiet">{page.eyebrow}</div>
          <div className="section-head">
            <h1 className="section-title">{page.title}</h1>
            <p className="section-lead"><ShortcutText text={page.summary} /></p>
            {page.source && <a className="sl-link" href={page.source.href}>{page.source.label}</a>}
          </div>
          <div className="cta-row">
            <Link to="/compare" className="btn">
              <span>All stack comparisons</span>
            </Link>
            <a href={page.mdPath} className="btn">
              <span>Raw .md</span>
            </a>
            <Link
              to="/tools/$slug"
              params={{ slug: page.relatedToolSlug }}
              className="btn"
            >
              <span>Interactive cost &amp; token calculator</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="matrix">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Decision matrix</div>
          <div className="section-head">
            <h2 className="section-title">Side-by-side architectural trade-offs</h2>
          </div>
          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  {page.matrixHeaders.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.matrixRows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) =>
                      cIdx === 0 ? (
                        <td key={cIdx}>
                          <strong>{cell}</strong>
                        </td>
                      ) : (
                        <td
                          key={cIdx}
                          data-label={page.matrixHeaders[cIdx]}
                        >
                          <ShortcutText text={cell} />
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
            {sec.bullets && sec.bullets.length > 0 && (
              <ul className="doc-bullets" style={{ maxWidth: "74ch", marginBottom: 16 }}>
                {sec.bullets.map((b, bIdx) => (
                  <li key={bIdx}><ShortcutText text={b} /></li>
                ))}
              </ul>
            )}
            {sec.codeBlock && (
              <div style={{ maxWidth: "78ch", marginTop: 14 }}>
                <CodeBlock
                  title={sec.codeBlock.title}
                  lang={sec.codeBlock.lang}
                  code={sec.codeBlock.code}
                />
              </div>
            )}
          </div>
        </section>
      ))}

      <section className="panel t-paper" id="faq">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Common questions</div>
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
            <Link to="/download" className="btn btn-primary">
              <span>Download Vapor</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: page.relatedDocSlug }}
              className="btn"
            >
              <span>Read setup guide</span>
            </Link>
            <Link
              to="/blog/$slug"
              params={{ slug: page.relatedBlogSlug }}
              className="btn"
            >
              <span>Read engineering essay</span>
            </Link>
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
