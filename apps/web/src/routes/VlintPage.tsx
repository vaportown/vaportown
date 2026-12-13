// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import "../styles/tools.css";
import { CodeBlock } from "../components/CodeBlock";
import { MarkdownView } from "../components/MarkdownView";
import { TerminalFrame } from "../components/TerminalFrame";
import { REPOS } from "../data/product";
import {
  RECEIPT_FINDING,
  VLINT_COMPARISON,
  renderVlintSections,
  VLINT_DOC_PAGES,
  VLINT_FAQ_ITEMS,
  VLINT_FINDINGS_GROUPS,
  VLINT_INSTALL,
  VLINT_OVERVIEW,
  vlintHeadingIds,
  getAdjacentVlintDocs,
  getVlintDocBySlug,
  renderVlintDocMarkdown,
} from "../data/vlint-docs";
import { SITE_META } from "../data/docs";
import "../styles/studio.css";

const VLINT_DOC_GROUPS = ["Overview", "Guides", "Reference"] as const;

function ReceiptWidth() {
  const [width, setWidth] = useState(320);
  const [fit, setFit] = useState(false);
  const box = fit ? Math.min(340, width - 32) : 340;
  const end = 16 + box;
  const overflow = Math.max(0, end - width);
  const finding = overflow > 1
    ? `page-scroll reports ${overflow}px of extra width.`
    : overflow === 1
      ? "The page overflows by 1px. The rule allows that much."
      : `The receipt fits with ${width - end}px on the right.`;

  return (
    <section className="panel t-paper" id="receipt">
      <div className="panel-inner">
        <div className="eyebrow-quiet">CSS overflow</div>
        <div className="section-head">
          <h2 className="section-title">Where did the cents go?</h2>
          <p className="section-lead">
            A receipt starts 16 pixels from the left and runs 340 pixels across.
            The buyer sees $22.00 on a 390px screen. At 320px the last digits fall off the edge.
            Move the screen edge or let the receipt shrink.
          </p>
        </div>
        <div className="vt-tool-grid">
          <div className="vt-card">
            <div className="vt-field">
              <label className="vt-field-head" htmlFor="receipt-width">
                <span>Screen width</span>
                <span className="vt-field-val">{width}px</span>
              </label>
              <input type="range" className="vt-range" min={320} max={390} step={1}
                id="receipt-width" style={{ height: 28 }} value={width} aria-valuetext={width + " pixels"}
                onChange={(event) => setWidth(Number(event.currentTarget.value))} />
              <div className="vt-preset-row">
                {[320, 355, 356, 372, 390].map((size) => (
                  <button type="button" key={size} className="vt-chip" aria-pressed={size === width}
                    onClick={() => setWidth(size)}>{size}px</button>
                ))}
              </div>
            </div>
            <label style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 36 }}>
              <input type="checkbox" checked={fit} onChange={(event) => setFit(event.currentTarget.checked)} />
              <span>Apply <code>max-width: 100%</code></span>
            </label>
          </div>
          <div className="vt-card-paper">
            <svg viewBox="-2 -2 396 108" width="100%" aria-hidden="true">
              <rect x={0} y={0} width={width} height={103} fill="var(--light)" stroke="currentColor" />
              <rect x={16} y={16} width={box} height={71} fill="var(--paper)" stroke="currentColor" />
              <g fontSize={22} fill="currentColor">
                <text x={33} y={59}>Total</text>
                <text x={end - 17} y={59} textAnchor="end">$22.00</text>
              </g>
              {overflow > 0 && <rect x={width} width={overflow} y={16} height={71} fill="currentColor" opacity={0.18} />}
              <path d={`M${width} 0 v103`} stroke="currentColor" strokeDasharray="4 3" strokeWidth={2} />
            </svg>
            <output htmlFor="receipt-width" style={{ display: "block", marginTop: 12 }}>
              The right edge is at 16 + {box} = {end}px. {finding}
            </output>
          </div>
        </div>
        <p className="section-lead" style={{ marginTop: 20 }}>
          Try 356px. The box fits, but the right margin is gone. At 372px there’s room for both margins.
          {" "}<a className="sl-link" href="/vlint/docs/quickstart">Run this receipt in Chromium</a>.
        </p>
      </div>
    </section>
  );
}

export function VlintLandingPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet"><a className="sl-link" href="/developers">Developer tools</a> · vlint</div>
              <h1 className="hero-claim">
                {VLINT_OVERVIEW.title}
              </h1>
              <p className="hero-sub">
                {VLINT_OVERVIEW.description}
                {" "}Start with your own app on port 3000 or try a sample receipt.
              </p>
              <div className="cta-row">
                <Link
                  to="/vlint/docs/$slug"
                  params={{ slug: "quickstart" }}
                  className="btn btn-primary"
                >
                  <span>Run the receipt example</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link
                  to="/blog/$slug"
                  params={{ slug: "visual-linting-without-screenshots" }}
                  className="btn"
                >
                  <span>How the checks work</span>
                </Link>
                <a
                  href={REPOS.vlint}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                  style={{ alignSelf: "center", marginLeft: 6 }}
                >
                  GitHub ↗
                </a>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                Node 22.18+ · macOS and Linux · Playwright and Chromium for web checks ·{" "}
                <a href="/vlint.md" className="sl-link">
                  Markdown
                </a>{" "}
                ·{" "}
                <a href="/vlint/llms.txt" className="sl-link">
                  llms.txt
                </a>
              </p>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Install and run vlint"
                items={[
                  {
                    id: "npm",
                    label: "npm",
                    content: (
                      <TerminalFrame
                        title="Check a local page with npm"
                        commands={VLINT_INSTALL.npm.split("\n")}
                      />
                    ),
                  },
                  {
                    id: "bun",
                    label: "bun",
                    content: (
                      <TerminalFrame
                        title="Check a local page with Bun"
                        commands={VLINT_INSTALL.bun.split("\n")}
                      />
                    ),
                  },
                  {
                    id: "output",
                    label: "Example output",
                    content: (
                      <figure className="term-frame code-frame has-caption">
                        <figcaption className="code-caption">vlint look receipt --at narrow,phone</figcaption>
                        <samp className="term-body" style={{ display: "block", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                          {["receipt at narrow (320×640)", RECEIPT_FINDING, "", "receipt at phone (390×844)", "no findings"].join("\n")}
                        </samp>
                      </figure>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      <ReceiptWidth />

      {/* 3. Finding kinds */}
      <section className="panel t-light" id="findings">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Visual lint rules</div>
          <div className="section-head">
            <h2 className="section-title">What the 27 findings mean</h2>
            <p className="section-lead">
              Start with the finding and its view. A clipped control may need more space.
              An intentional ellipsis may need a way to read the full label. The reference
              explains when a rule stays silent.
            </p>
          </div>

          <div className="studio-grid" style={{ marginTop: 22 }}>
            {VLINT_FINDINGS_GROUPS.map((grp) => (
              <div key={grp.group} className="studio-card">
                <div>
                  <div className="studio-meta">
                    <span>{grp.group}</span>
                    <span>{grp.items.length} rules</span>
                  </div>
                  <ul style={{ margin: "12px 0 0", paddingLeft: 18, fontSize: 13.5, lineHeight: 1.65 }}>
                    {grp.items.map((item) => (
                      <li key={item.kind} style={{ marginBottom: 6 }}>
                        <code>{item.kind}</code> {item.summary}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          <div className="cta-row" style={{ marginTop: 20 }}>
            <Link
              to="/vlint/docs/$slug"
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
              Which test would catch the mistake?
            </h2>
            <p className="section-lead">
              A wrong total can fit perfectly. A correct total can disappear off the screen.
              Test the amount, the layout, and the buyer’s path through the page separately.
            </p>
          </div>
          <MarkdownView markdown={VLINT_COMPARISON} />

          <div className="cta-row" style={{ marginTop: 18 }}>
            <Link
              to="/compare/$slug"
              params={{ slug: "playwright-tohavescreenshot-vs-visual-linting" }}
              className="sl-link"
            >
              Playwright toHaveScreenshot vs. vlint →
            </Link>
            <Link
              to="/compare/$slug"
              params={{ slug: "applitools-percy-chromatic-alternatives" }}
              className="sl-link"
            >
              Compare screenshot services →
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
              Run an example, look up a command, or browse the{" "}
              <a href="/vlint/llms.txt" className="sl-link">Markdown index</a>.
            </p>
          </div>

          <div className="studio-grid" style={{ marginTop: 22 }}>
            {VLINT_DOC_PAGES.map((doc) => (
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
                    to="/vlint/docs/$slug"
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
            {VLINT_FAQ_ITEMS.map((item) => (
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

export function VlintDocPage({ slug = "quickstart" }: { readonly slug?: string }) {
  const doc = getVlintDocBySlug(slug);
  const [viewMode, setViewMode] = useState<"editorial" | "markdown">("editorial");

  if (!doc) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">vlint guide not found.</h1>
          <p className="docs-desc">Choose a guide from the vlint documentation hub.</p>
          <Link to="/vlint" className="btn btn-primary">
            Back to vlint
          </Link>
        </div>
      </section>
    );
  }

  const { prev, next } = getAdjacentVlintDocs(doc.slug);
  const fullMarkdown = renderVlintDocMarkdown(doc, SITE_META.url);

  return (
    <section className="panel t-paper">
      <link rel="stylesheet" href="/styles/developer-tools.css" precedence="page" />
      <div className="panel-inner">
        <div className="docs-shell vlint-docs" style={{ marginTop: 0 }}>
          <article className={doc.slug === "reference" ? "docs-article vlint-reference" : "docs-article"}>
            <div className="docs-header">
              <div className="eyebrow-quiet">vlint · {doc.group}</div>
              <h1 className="docs-title">{doc.title}</h1>
              <p className="docs-desc">{doc.lead}</p>
              <div className="docs-meta-row" style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
                <a href="#vlint-guides" className="sl-chip-btn guide-jump">All guides</a>
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={viewMode === "editorial"}
                  aria-pressed={viewMode === "editorial"}
                  onClick={() => setViewMode("editorial")}
                >
                  Formatted
                </button>
                <button
                  type="button"
                  className="sl-chip-btn"
                  data-active={viewMode === "markdown"}
                  aria-pressed={viewMode === "markdown"}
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
              <CodeBlock code={fullMarkdown} lang="markdown" title={doc.slug + ".md"} />
            ) : (
              <MarkdownView
                markdown={renderVlintSections(doc)}
                headingIds={vlintHeadingIds(doc)}
              />
            )}

            <nav
              aria-label="Adjacent vlint guides"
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
                    to="/vlint/docs/$slug"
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
                    to="/vlint/docs/$slug"
                    params={{ slug: next.slug }}
                    className="sl-link"
                  >
                    {next.title} →
                  </Link>
                )}
              </div>
            </nav>
          </article>

          <aside id="vlint-guides" className="docs-sidebar" aria-label="vlint documentation navigation">
            <div className="docs-group">
              <div className="docs-group-label">vlint guides</div>
              <Link to="/vlint" className="docs-nav-link">
                ← Overview
              </Link>
            </div>
            {VLINT_DOC_GROUPS.map((group) => (
              <div key={group} className="docs-group">
                <div className="docs-group-label">{group}</div>
                {VLINT_DOC_PAGES.filter((d) => d.group === group).map((item) => (
                  <Link
                    key={item.slug}
                    to="/vlint/docs/$slug"
                    params={{ slug: item.slug }}
                    className="docs-nav-link"
                    data-active={item.slug === doc.slug}
                    aria-current={item.slug === doc.slug ? "page" : undefined}
                  >
                    {item.title}
                  </Link>
                ))}
              </div>
            ))}
          </aside>
        </div>
      </div>
    </section>
  );
}
