// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { MarkdownView } from "../components/MarkdownView";
import { TerminalFrame } from "../components/TerminalFrame";
import { REPOS } from "../data/product";
import {
  RA_COMPARISON_ROWS,
  RA_DOC_PAGES,
  RA_FAQ_ITEMS,
  RA_FINDINGS_GROUPS,
  RA_INSTALL,
  getAdjacentRaDocs,
  getRaDocBySlug,
  renderRaDocMarkdown,
} from "../data/ra-docs";
import { SITE_META } from "../data/docs";

const RA_DOC_GROUPS = ["Overview", "Guides", "Reference"] as const;

export function RaLandingPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Open-source visual linter · MIT</div>
              <h1 className="hero-claim">
                Visual linting for web UI without baseline screenshots
              </h1>
              <p className="hero-sub">
                ra renders your app in Chromium inside a closed network fixture and
                measures layout geometry, vertical gutters, full-bleed edge slivers,
                hit targets, and painted WCAG contrast, reporting one plain-English
                sentence per bug on the first run.
              </p>
              <div className="cta-row">
                <Link
                  to="/ra/docs/$slug"
                  params={{ slug: "quickstart" }}
                  className="btn btn-primary"
                >
                  <span>Read the quickstart</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link
                  to="/blog/$slug"
                  params={{ slug: "visual-linting-without-screenshots" }}
                  className="btn"
                >
                  <span>Engineering deep dive</span>
                </Link>
                <a
                  href={REPOS.ra}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                  style={{ alignSelf: "center", marginLeft: 6 }}
                >
                  GitHub ↗
                </a>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                Node 22.18+ · macOS &amp; Linux · Zero runtime dependencies ·{" "}
                <a href="/ra.md" className="sl-link">
                  Markdown
                </a>{" "}
                ·{" "}
                <a href="/ra/llms.txt" className="sl-link">
                  llms.txt
                </a>
              </p>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Install and run ra"
                items={[
                  {
                    id: "npm",
                    label: "npm",
                    content: (
                      <TerminalFrame
                        title="Zero-config first look"
                        commands={RA_INSTALL.npm.split("\n")}
                      />
                    ),
                  },
                  {
                    id: "bun",
                    label: "bun",
                    content: (
                      <TerminalFrame
                        title="With Bun package install"
                        commands={RA_INSTALL.bun.split("\n")}
                      />
                    ),
                  },
                  {
                    id: "output",
                    label: "Example output",
                    content: (
                      <TerminalFrame
                        title="ra look / --at desktop,phone"
                        commands={[
                          'uneven-gutter  div.sl-footer-bar has uneven vertical gutters: 20px below section.panel and 10px above section.home-showcase-stage.',
                          'edge-sliver    Full-bleed section.home-showcase-stage stops 10px short of the bottom of the page.',
                          'cut-off        "Subscribe to updates" is cut off on the right by its own box (84px hidden).',
                          'contrast       "Sign in" has 2.1:1 contrast (#ffffff on #b2b2b2); text this size needs 4.5:1.',
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Why deterministic visual linting beats screenshot diffs and vision models */}
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Why visual linting</div>
          <div className="section-head">
            <h2 className="section-title">
              Catch real CSS layout bugs on the first run, with zero baseline flake
            </h2>
            <p className="section-lead">
              Traditional visual regression testing (Playwright{" "}
              <code>toHaveScreenshot</code>, Percy, Chromatic, Applitools) diffs pixels
              against an approved baseline: it breaks across macOS and Linux fonts and
              cannot tell if a brand-new screen is broken. Vision LLMs average{" "}
              <strong>50.04% accuracy on text overflow</strong> and{" "}
              <strong>54.14% on container overlap</strong> (UI-Lens, CVPR 2026). ra
              measures Chromium&apos;s layout engine and painted pixels directly.
            </p>
          </div>

          <div className="cols-3" style={{ marginTop: 24 }}>
            <article className="col-card">
              <h3>Zero baselines to store or approve</h3>
              <p>
                Lint new pull requests and first-run screens immediately in CI without
                maintaining OS-specific PNG snapshots or reviewing noisy 1px font diffs.
              </p>
            </article>
            <article className="col-card">
              <h3>Two-picture painted contrast</h3>
              <p>
                Photographs the page normally and with transparent glyphs to compute exact
                WCAG AA contrast over gradients, photos, translucent scrims, and WebGL.
              </p>
            </article>
            <article className="col-card">
              <h3>Fail-closed network world</h3>
              <p>
                Mock browser replies, SSR upstreams, storage, cookies, and clocks per
                state, and report any unanswered external request as an{" "}
                <code>outside</code> finding.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 3. All 21 finding kinds */}
      <section className="panel t-light" id="findings">
        <div className="panel-inner">
          <div className="eyebrow-quiet">21 deterministic rules</div>
          <div className="section-head">
            <h2 className="section-title">What ra catches, and what it leaves alone</h2>
            <p className="section-lead">
              Every rule prefers silence over a guess. ra&apos;s test suite fails if any
              check triggers a false alarm on <code>tricky.html</code> (deliberate
              ellipses, line clamps, scrollers, off-screen drawers, wide section breaks,
              and inset bottom cards).
            </p>
          </div>

          <div className="studio-grid" style={{ marginTop: 22 }}>
            {RA_FINDINGS_GROUPS.map((grp) => (
              <div key={grp.group} className="studio-card">
                <div>
                  <div className="studio-meta">
                    <span>{grp.group}</span>
                    <span>{grp.items.length} rules</span>
                  </div>
                  <ul style={{ margin: "12px 0 0", paddingLeft: 18, fontSize: 13.5, lineHeight: 1.65 }}>
                    {grp.items.map((item) => (
                      <li key={item.kind} style={{ marginBottom: 6 }}>
                        <code>{item.kind}</code>: {item.summary}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          <div className="cta-row" style={{ marginTop: 20 }}>
            <Link
              to="/ra/docs/$slug"
              params={{ slug: "findings" }}
              className="btn btn-primary"
            >
              <span>Full findings reference</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. Comparison table */}
      <section className="panel t-paper" id="compare">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Tool comparison</div>
          <div className="section-head">
            <h2 className="section-title">
              How ra compares to screenshot diffing, vision models, and axe-core
            </h2>
            <p className="section-lead">
              Use ra alongside Playwright, axe-core, and human screenshot review where
              each tool is strongest.
            </p>
          </div>

          <div style={{ overflowX: "auto", marginTop: 20 }}>
            <table className="compare-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "10px 12px", borderBottom: "1px solid var(--rule)" }}>Tool</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", borderBottom: "1px solid var(--rule)" }}>Baselines</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", borderBottom: "1px solid var(--rule)" }}>What it catches</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", borderBottom: "1px solid var(--rule)" }}>State &amp; mocks</th>
                  <th style={{ textAlign: "left", padding: "10px 12px", borderBottom: "1px solid var(--rule)" }}>Output</th>
                </tr>
              </thead>
              <tbody>
                {RA_COMPARISON_ROWS.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, idx) => (
                      <td
                        key={idx}
                        style={{
                          padding: "10px 12px",
                          borderBottom: "1px solid var(--rule)",
                          verticalAlign: "top",
                          fontWeight: idx === 0 ? 700 : 400,
                        }}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="cta-row" style={{ marginTop: 18 }}>
            <Link
              to="/compare/$slug"
              params={{ slug: "playwright-tohavescreenshot-vs-visual-linting" }}
              className="sl-link"
            >
              Playwright toHaveScreenshot vs. ra →
            </Link>
            <Link
              to="/compare/$slug"
              params={{ slug: "applitools-percy-chromatic-alternatives" }}
              className="sl-link"
            >
              Applitools, Percy, Chromatic &amp; Argos CI alternatives →
            </Link>
            <Link
              to="/compare/$slug"
              params={{ slug: "user-journey-verification-vs-visual-regression" }}
              className="sl-link"
            >
              User journeys vs. pixel diffs →
            </Link>
          </div>
        </div>
      </section>

      {/* 5. Documentation index */}
      <section className="panel t-dark" id="docs">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Documentation</div>
          <div className="section-head">
            <h2 className="section-title">Guides, recipes, and CLI reference</h2>
            <p className="section-lead">
              Every page is also published as clean Markdown for coding agents and
              indexed at <code>/ra/llms.txt</code>.
            </p>
          </div>

          <div className="studio-grid" style={{ marginTop: 22 }}>
            {RA_DOC_PAGES.map((doc) => (
              <div key={doc.slug} className="studio-card">
                <div>
                  <div className="studio-meta">
                    <span>{doc.group}</span>
                    <span>
                      <a href={doc.mdPath} className="sl-link">
                        .md
                      </a>
                    </span>
                  </div>
                  <h3>{doc.title}</h3>
                  <p>{doc.description}</p>
                </div>
                <div className="cta-row" style={{ marginTop: 6 }}>
                  <Link
                    to="/ra/docs/$slug"
                    params={{ slug: doc.slug }}
                    className="sl-link"
                  >
                    Read guide →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. FAQ (paired with FAQPage JSON-LD) */}
      <section className="panel t-light" id="faq">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Frequently asked questions</div>
          <div className="section-head">
            <h2 className="section-title">Visual linting FAQ</h2>
          </div>

          <div style={{ display: "grid", gap: 16, marginTop: 20 }}>
            {RA_FAQ_ITEMS.map((item) => (
              <article
                key={item.q}
                style={{
                  padding: "18px 20px",
                  borderRadius: "var(--radius)",
                  border: "1px solid var(--rule)",
                  background: "var(--surface-sub)",
                }}
              >
                <h3 style={{ margin: "0 0 8px", fontSize: 16, lineHeight: 1.3 }}>{item.q}</h3>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.68, color: "var(--muted)" }}>
                  {item.a}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function RaDocPage({ slug = "quickstart" }: { readonly slug?: string }) {
  const doc = getRaDocBySlug(slug);
  const [viewMode, setViewMode] = useState<"editorial" | "markdown">("editorial");

  if (!doc) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">ra guide not found.</h1>
          <p className="docs-desc">Choose a guide from the ra documentation hub.</p>
          <Link to="/ra" className="btn btn-primary">
            Back to ra
          </Link>
        </div>
      </section>
    );
  }

  const { prev, next } = getAdjacentRaDocs(doc.slug);
  const fullMarkdown = renderRaDocMarkdown(doc, SITE_META.url);

  return (
    <section className="panel t-paper">
      <div className="panel-inner">
        <div className="docs-shell" style={{ marginTop: 0 }}>
          <aside className="docs-sidebar" aria-label="ra documentation navigation">
            <div className="docs-group">
              <div className="docs-group-label">ra Visual Linter</div>
              <Link to="/ra" className="docs-nav-link">
                ← Overview
              </Link>
            </div>
            {RA_DOC_GROUPS.map((group) => (
              <div key={group} className="docs-group">
                <div className="docs-group-label">{group}</div>
                {RA_DOC_PAGES.filter((d) => d.group === group).map((item) => (
                  <Link
                    key={item.slug}
                    to="/ra/docs/$slug"
                    params={{ slug: item.slug }}
                    className={`docs-nav-link${item.slug === doc.slug ? " active" : ""}`}
                  >
                    {item.title}
                  </Link>
                ))}
              </div>
            ))}
          </aside>

          <article className="docs-article">
            <div className="docs-header">
              <div className="eyebrow-quiet">ra · {doc.group}</div>
              <h1 className="docs-title">{doc.title}</h1>
              <p className="docs-desc">{doc.lead}</p>
              <div className="docs-meta-row" style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={viewMode === "editorial"}
                  onClick={() => setViewMode("editorial")}
                >
                  Formatted
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={viewMode === "markdown"}
                  onClick={() => setViewMode("markdown")}
                >
                  Markdown
                </button>
                <a href={doc.mdPath} className="sl-chip-btn">
                  Raw .md
                </a>
                <Link
                  to="/blog/$slug"
                  params={{ slug: "visual-linting-without-screenshots" }}
                  className="sl-chip-btn"
                >
                  Engineering essay →
                </Link>
              </div>
            </div>

            {viewMode === "markdown" ? (
              <MarkdownView markdown={fullMarkdown} />
            ) : (
              <div className="sl-article" style={{ marginTop: 24 }}>
                {doc.sections.map((section) => (
                  <section key={section.heading} id={section.id} style={{ marginBottom: 32 }}>
                    <h2>{section.heading}</h2>
                    {section.paragraphs.map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                    {section.bullets && (
                      <ul>
                        {section.bullets.map((b, idx) => (
                          <li key={idx}>{b}</li>
                        ))}
                      </ul>
                    )}
                    {section.code && (
                      <CodeBlock
                        code={section.code.body}
                        lang={section.code.language}
                        title={section.code.title}
                      />
                    )}
                    {section.table && (
                      <div style={{ overflowX: "auto", marginTop: 14 }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                          <thead>
                            <tr>
                              {section.table.headers.map((h) => (
                                <th
                                  key={h}
                                  style={{
                                    textAlign: "left",
                                    padding: "8px 10px",
                                    borderBottom: "1px solid var(--rule)",
                                  }}
                                >
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {section.table.rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    style={{
                                      padding: "8px 10px",
                                      borderBottom: "1px solid var(--rule)",
                                      verticalAlign: "top",
                                      fontWeight: cIdx === 0 ? 700 : 400,
                                    }}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}

            <nav
              aria-label="Adjacent ra guides"
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                marginTop: 36,
                paddingTop: 18,
                borderTop: "1px solid var(--rule)",
              }}
            >
              <div>
                {prev && (
                  <Link
                    to="/ra/docs/$slug"
                    params={{ slug: prev.slug }}
                    className="sl-link"
                  >
                    ← {prev.title}
                  </Link>
                )}
              </div>
              <div>
                {next && (
                  <Link
                    to="/ra/docs/$slug"
                    params={{ slug: next.slug }}
                    className="sl-link"
                  >
                    {next.title} →
                  </Link>
                )}
              </div>
            </nav>
          </article>
        </div>
      </div>
    </section>
  );
}
