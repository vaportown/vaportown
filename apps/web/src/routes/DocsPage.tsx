// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { renderDocMarkdown } from "@vaportown/domain";
import { ShortcutText } from "@vaportown/ui";
import { withGuideLinks } from "../components/InlineCode";
import { CodeBlock } from "../components/CodeBlock";
import { portableMarkdown } from "../lib/portable-markdown";
import { GuideActions, GuideKicker, GuideOutline, GuideSidebar, useGuideFormat } from "../components/GuideActions";
import { MarkdownView } from "../components/MarkdownView";
import { NerdGlyph } from "../components/NerdGlyph";
import { ProductSetup } from "../components/AgentSetup";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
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
    <section className="panel t-paper guide-page" data-no-waves="">
      <div className="panel-inner">
        <div className="docs-shell">
          <article className="docs-article">
            <header className="docs-header">
              <GuideKicker index="#vapor-guides">{doc.eyebrow}</GuideKicker>
              <h1 className="docs-title" tabIndex={-1}>{doc.title}</h1>
              <p className="docs-desc"><ShortcutText text={doc.description} /></p>
              <GuideActions path={doc.mdPath} value={viewMode} onChange={setViewMode} />
            </header>

            {viewMode === "editorial" && <GuideOutline key={doc.slug} sections={doc.sections} />}
            {viewMode === "markdown" ? (
              <CodeBlock
                code={portableMarkdown(renderDocMarkdown(doc, SITE_META), SITE_META.url + doc.path)}
                lang="markdown"
                title={doc.slug + ".md"}
              />
            ) : (
              <div className="docs-content">
                {doc.sections.map((section) => (
                  <section
                    className="doc-section"
                    id={section.id}
                    tabIndex={-1}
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
                                  <td key={cIdx} data-label={section.table?.headers[cIdx]}>
                                    {section.table?.commandColumn === cIdx
                                      ? <CodeBlock code={cell} lang="bash" />
                                      : withGuideLinks(cell)}
                                  </td>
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

                    {section.setup?.map((request) => <ProductSetup key={request.title} request={request} showProduct />)}

                    {section.callout && (
                      <aside className="doc-callout">
                        <NerdGlyph name="info" size="lg" className="glyph-accent" />
                        <span>{withGuideLinks(section.callout)}</span>
                      </aside>
                    )}
                  </section>
                ))}
              </div>
            )}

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

          <GuideSidebar id="vapor-guides" label="Documentation navigation" slug={doc.slug}>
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
          </GuideSidebar>
        </div>
      </div>
    </section>
  );
}
