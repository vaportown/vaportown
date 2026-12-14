// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { renderDocMarkdown } from "@vaportown/domain";
import { ShortcutText } from "@vaportown/ui";
import { withGuideLinks } from "../components/InlineCode";
import { CodeBlock } from "../components/CodeBlock";
import { portableMarkdown } from "../lib/portable-markdown";
import { GuideActions, useGuideFormat } from "../components/GuideActions";
import { MarkdownView } from "../components/MarkdownView";
import { NerdGlyph } from "../components/NerdGlyph";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { VaporWatermark } from "../components/VaporWatermark";
import {
  DOC_GROUPS,
  DOC_PAGES,
  SITE_META,
  getAdjacentDocs,
  getDocBySlug,
} from "../data/docs";

export interface DocsPageProps {
  readonly slug?: string;
}

export function DocsPage({ slug = "getting-started" }: DocsPageProps) {
  const doc = getDocBySlug(slug);
  const [viewMode, setViewMode] = useGuideFormat();

  if (!doc) {
    return (
      <section className="panel t-paper">
        <div className="panel-inner">
          <h1 className="docs-title">Guide not found.</h1>
          <p className="docs-desc">Choose a guide from the documentation index.</p>
          <Link to="/docs/$slug" params={{ slug: "getting-started" }} className="btn btn-primary">
            Browse documentation
          </Link>
        </div>
      </section>
    );
  }

  const { prev, next } = getAdjacentDocs(doc.slug);

  return (
    <section className="panel t-paper">
      <VaporWatermark />
      <div className="panel-inner">
        <div className="docs-shell" style={{ marginTop: 0 }}>
          <article className="docs-article">
            <header className="docs-header">
              <div className="eyebrow-quiet">
                {doc.eyebrow}
              </div>
              <h1 className="docs-title" tabIndex={-1}>{doc.title}</h1>
              <p className="docs-desc"><ShortcutText text={doc.description} /></p>
              <GuideActions index="#vapor-guides" path={doc.mdPath} value={viewMode} onChange={setViewMode} />
            </header>

            {viewMode === "markdown" ? (
              <CodeBlock
                code={portableMarkdown(renderDocMarkdown(doc, SITE_META), SITE_META.url + doc.path)}
                lang="markdown"
                title={doc.slug + ".md"}
              />
            ) : (
              doc.sections.map((section) => (
                <section
                  className="doc-section"
                  id={section.id}
                  key={section.id}
                >
                  <h2 className="anchor-heading">
                    <span className="anchor-heading-text"><ShortcutText text={section.heading} /></span>
                    <a
                      href={`#${section.id}`}
                      className="anchor-link"
                      aria-label={`Direct link to ${section.heading}`}
                    >
                      #
                    </a>
                  </h2>

                  {section.paragraphs.map((paragraph, pIdx) => (
                    <p key={pIdx}>{withGuideLinks(paragraph)}</p>
                  ))}

                  {section.markdown && (
                    <MarkdownView markdown={section.markdown} />
                  )}

                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="doc-bullets">
                      {section.bullets.map((bullet, bIdx) => (
                        <li key={bIdx}>{withGuideLinks(bullet)}</li>
                      ))}
                    </ul>
                  )}

                  {section.table && (
                    <div className="doc-table-wrap">
                      <table className="doc-table cmp-table">
                        <thead>
                          <tr>
                            {section.table.headers.map((header) => (
                              <th key={header} scope="col">{header}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {section.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} data-label={section.table?.headers[cIdx]}>{withGuideLinks(cell)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {section.diagram && (
                    <VaporDiagram
                      diagram={section.diagram.chart}
                      theme="light"
                      title={section.diagram.title}
                    />
                  )}

                  {section.codeBlocks &&
                    section.codeBlocks.map((block, cbIdx) => (
                      <CodeBlock
                        key={cbIdx}
                        title={block.title}
                        lang={block.lang}
                        code={block.code}
                      />
                    ))}

                  {section.terminal && (
                    <TerminalFrame
                      title={section.terminal.title}
                      commands={section.terminal.commands}
                    />
                  )}

                  {section.callout && (
                    <aside className="doc-callout">
                      <NerdGlyph name="info" size="lg" className="glyph-accent" />
                      <span>{withGuideLinks(section.callout)}</span>
                    </aside>
                  )}
                </section>
              ))
            )}

            <VaporSuiteCta
              compact
              kicker="Start with Vapor"
              title="Start a session on macOS or Linux"
              body="Use your own coding subscription. Local routing and Missions are free. Vapor Pro connects hosts through Cloud Relay for $10 a month."
            />

            <nav className="docs-pager" aria-label="Adjacent documentation">
              {prev ? (
                <Link
                  to="/docs/$slug"
                  params={{ slug: prev.slug }}
                  className="pager-card"
                >
                  <span className="pager-dir">
                    <NerdGlyph name="arrowLeft" size="sm" />
                    <span>Previous</span>
                  </span>
                  <span className="pager-title">{prev.navLabel}</span>
                </Link>
              ) : (
                <div />
              )}

              {next && (
                <Link
                  to="/docs/$slug"
                  params={{ slug: next.slug }}
                  className="pager-card pager-card-next"
                >
                  <span className="pager-dir">
                    <span>Next</span>
                    <NerdGlyph name="arrowRight" size="sm" />
                  </span>
                  <span className="pager-title">{next.navLabel}</span>
                </Link>
              )}
            </nav>
          </article>

          <aside id="vapor-guides" tabIndex={-1} className="docs-sidebar" aria-label="Documentation navigation">
            {DOC_GROUPS.map((group) => {
              const items = DOC_PAGES.filter((page) => page.group === group);
              if (items.length === 0) return null;
              return (
                <div className="docs-group" key={group}>
                  <h2 className="docs-group-label">{group}</h2>
                  <ul className="docs-nav-list">
                    {items.map((item) => (
                      <li key={item.slug}>
                        <Link
                          to="/docs/$slug"
                          params={{ slug: item.slug }}
                          className="docs-nav-link"
                          data-active={item.slug === doc.slug}
                          aria-current={item.slug === doc.slug ? "page" : undefined}
                        >
                          <span>{item.navLabel}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}

            <a href="/llms.txt" className="docs-nav-link">/llms.txt</a>
          </aside>
        </div>
      </div>
    </section>
  );
}
