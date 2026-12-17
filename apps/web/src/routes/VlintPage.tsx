// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import "../styles/tools.css";
import { CodeBlock } from "../components/CodeBlock";
import { portableMarkdown } from "../lib/portable-markdown";
import { GuideActions, GuideKicker, GuideOutline, GuideSidebar, useGuideFormat } from "../components/GuideActions";
import { MarkdownView } from "../components/MarkdownView";
import { GuideHero } from "../components/GuideHero";
import { AgentSetup } from "../components/AgentSetup";
import { vlint, VLINT_SETUP } from "../data/guide-setup";
import {
  VLINT_COMPARISON,
  VLINT_SECTIONS,
  VLINT_STATUS,
  renderVlintSections,
  VLINT_DOC_PAGES,
  VLINT_FAQ_ITEMS,
  VLINT_FINDINGS_GROUPS,
  VLINT_EXAMPLES,
  VLINT_EXAMPLE_HINT,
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
    <figure className="dev-example receipt-demo" id="receipt">
      <figcaption>{VLINT_SECTIONS.receipt} <span>{width}px</span></figcaption>
      <svg viewBox="-2 -2 396 168" width="100%" aria-hidden="true">
        <rect x="0" y="0" width={width} height="163" rx="4" fill="var(--light)" stroke="currentColor" />
        <rect x="16" y="16" width={box} height="131" fill="var(--paper)" stroke="currentColor" />
        <g fill="currentColor" fontSize="16">
          <text x="33" y="44" fontWeight="bold">Order receipt</text>
          <text x="33" y="73">Two notebooks</text>
          <text x={end - 17} y="73" textAnchor="end">$18.00</text>
          <text x="33" y="96">Shipping</text>
          <text x={end - 17} y="96" textAnchor="end">$4.00</text>
          <path d={`M33 106 H${end - 17}`} stroke="currentColor" opacity="0.3" />
          <text x="33" y="132" fontWeight="bold">Total</text>
          <text x={end - 17} y="132" textAnchor="end" fontWeight="bold">$22.00</text>
        </g>
        {overflow > 0 && <rect x={width} width={overflow} y={16} height={131} fill="var(--paper)" opacity={0.88} />}
        <path d={`M${width} 0 v163`} stroke="currentColor" strokeDasharray="4 3" strokeWidth={2} />
      </svg>
      <div className="receipt-controls">
        <label htmlFor="receipt-width">Screen width</label>
        <input type="range" className="vt-range" min={320} max={390} step={1}
          id="receipt-width" value={width} aria-valuetext={width + " pixels"}
          onChange={(event) => setWidth(Number(event.currentTarget.value))} />
        <div className="dev-options" role="group" aria-label="Screen widths">
          {[320, 355, 356, 372, 390].map((size) => (
            <button type="button" className="btn" key={size} aria-pressed={size === width}
              onClick={() => setWidth(size)}>{size}px</button>
          ))}
        </div>
        <label className="guide-fit">
          <input type="checkbox" checked={fit} onChange={(event) => setFit(event.currentTarget.checked)} />
          <span>Apply <code>max-width: 100%</code></span>
        </label>
      </div>
      <output htmlFor="receipt-width" data-type="reading">The right edge is at 16 + {box} = {end}px. {finding}</output>
      <p>Try 356px. The box fits, but the right margin is gone. At 372px there’s room for both margins.</p>
      <a className="sl-link" href="/vlint/docs/quickstart">Run the receipt locally</a>
    </figure>
  );
}

export function VlintLandingPage() {
  return (
    <>
      <GuideHero tool="vlint">
        <ReceiptWidth />
      </GuideHero>
      <section className="panel t-paper">
        <div className="panel-inner">
          <AgentSetup prompt={vlint.prompt}>
            Paste this into a coding agent to check the receipt first, then a page of your own.
            The request asks for the findings and pictures before you decide what to change.
          </AgentSetup>
          <div className="dev-row guide-code" id="first-look">
            <div>
              <h2 className="section-title">{VLINT_SECTIONS["first-look"]}</h2>
              <p className="section-lead">{vlint.result}</p>
              <MarkdownView markdown={VLINT_STATUS} />
              <p className="guide-links" data-type="ui">
                <a href="/examples/receipt/">Open receipt</a>
                <a href="/examples/receipt/#fit">Open fitted receipt</a>
                <a href="/blog/visual-linting-without-screenshots">How the checks work</a>
              </p>
            </div>
            <div>
              <CodeBlock title={vlint.expectation} code={vlint.output} copyable={false} />
              <CodeBlock title="Check the fitted receipt" lang="bash" code={vlint.fit} />
              <MarkdownView markdown={vlint.fitted} />
            </div>
          </div>
          {VLINT_SETUP.map(({ id, heading, body, caption, command }) => (
            <div className="dev-row guide-code" id={id} key={id}>
              <div>
                <h2 className="section-title">{heading}</h2>
                <MarkdownView markdown={body} />
              </div>
              <CodeBlock title={caption} lang="bash" code={command} />
            </div>
          ))}
        </div>
      </section>

      <section className="panel t-light" id="findings">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Visual lint rules</div>
          <div className="section-head">
            <h2 className="section-title">{VLINT_SECTIONS.findings}</h2>
            <p className="section-lead">
              Start with the finding and its view. A clipped control may need more space.
              An intentional ellipsis may need a way to read the full label. The reference
              explains when a rule stays silent. {VLINT_EXAMPLE_HINT}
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
                    {grp.items.map(({ kind, summary }) => {
                      const example = VLINT_EXAMPLES[kind];
                      const name = <code>{kind}</code>;
                      return (
                        <li key={kind} style={{ marginBottom: 6 }}>
                          {example ? <Link className="sl-link" to={example}>{name}</Link> : name} {summary}
                        </li>
                      );
                    })}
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

      <section className="panel t-paper guide-compare" id="compare">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Tool comparison</div>
          <div className="section-head">
            <h2 className="section-title">{VLINT_SECTIONS.compare}</h2>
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

      <section className="panel t-dark" id="docs">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Documentation</div>
          <div className="section-head">
            <h2 className="section-title">{VLINT_SECTIONS.docs}</h2>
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

      {/* Matches the FAQPage JSON-LD. */}
      <section className="panel t-light" id="faq">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Frequently asked questions</div>
          <div className="section-head">
            <h2 className="section-title">{VLINT_SECTIONS.faq}</h2>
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
  const [viewMode, setViewMode] = useGuideFormat();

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

  return (
    <section className="panel t-paper guide-page" data-no-waves="">
      <link rel="stylesheet" href="/styles/developer-tools.css?v=7d73f5a802ba" precedence="page" />
      <div className="panel-inner">
        <div className="docs-shell vlint-docs">
          <article className={doc.slug === "reference" ? "docs-article vlint-reference" : "docs-article"}>
            <div className="docs-header">
              <GuideKicker index="#vlint-guides">vlint · {doc.group}</GuideKicker>
              <h1 className="docs-title" tabIndex={-1}>{doc.title}</h1>
              <p className="docs-desc">{doc.lead}</p>
              <GuideActions path={doc.mdPath} value={viewMode} onChange={setViewMode}>
                <Link
                  to="/blog/$slug"
                  params={{ slug: "visual-linting-without-screenshots" }}
                  className="reading-link"
                >
                  Engineering essay →
                </Link>
              </GuideActions>
            </div>

            {viewMode === "editorial" && <GuideOutline key={doc.slug} sections={doc.sections} />}
            {viewMode === "markdown" ? (
              <CodeBlock
                code={portableMarkdown(renderVlintDocMarkdown(doc, SITE_META.url), SITE_META.url + doc.path)}
                lang="markdown"
                title={doc.slug + ".md"}
              />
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

          <GuideSidebar id="vlint-guides" label="vlint documentation navigation" slug={doc.slug}>
            <div className="docs-group">
              <div className="docs-group-label">vlint guides</div>
              <Link to="/vlint" activeOptions={{ exact: true }} className="docs-nav-link">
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
          </GuideSidebar>
        </div>
      </div>
    </section>
  );
}
