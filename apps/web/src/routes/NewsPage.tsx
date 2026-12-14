// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "@tanstack/react-router";
import type { NewsDataset, NewsPillarId, NewsTopic } from "@vaportown/contracts";
import {
  formatNewsChannelLabel,
  formatNewsProvenanceNote,
  isNewsDataset,
  isSafeExternalHttpUrl,
  isSafeSiteRelativeHref,
} from "@vaportown/domain";
import { CodeBlock } from "../components/CodeBlock";
import { VaporPlume } from "../components/VaporMark";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { applyDocumentMeta } from "../lib/page-meta";
import newsCaptureUrl from "../data/news.generated.json?url";
import "../styles/blog.css";
import "../styles/news.css";

function renderInlineCode(text: string): ReactNode {
  if (!text.includes("`")) return text;
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith("`") && part.endsWith("`") && part.length >= 2 ? (
      <code key={idx}>{part.slice(1, -1)}</code>
    ) : (
      part
    ),
  );
}

let cachedNews: NewsDataset | null = null;
let pendingNews: Promise<NewsDataset> | null = null;

function loadNewsCapture(retry = false): Promise<NewsDataset> {
  if (cachedNews && !retry) return Promise.resolve(cachedNews);
  if (!pendingNews || retry) {
    pendingNews = fetch(newsCaptureUrl, { cache: retry ? "reload" : "force-cache" })
      .then(async (res) => {
        if (!res.ok) throw new Error("News dataset unavailable");
        const raw: unknown = await res.json();
        if (!isNewsDataset(raw)) throw new Error("News dataset malformed");
        cachedNews = raw;
        return raw;
      })
      .catch((err) => {
        pendingNews = null;
        throw err;
      });
  }
  return pendingNews;
}

function NewsRouteLink({
  to,
  params,
  className,
  children,
}: {
  readonly to: "/news" | "/news/$slug";
  readonly params?: { readonly slug: string };
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const linkProps = (params ? { to, params } : { to }) as unknown as {
    readonly to: "/";
  };
  return (
    <Link {...linkProps} className={className}>
      {children}
    </Link>
  );
}

function useNewsDataset() {
  const [dataset, setDataset] = useState<NewsDataset | null>(cachedNews);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadNewsCapture()
      .then((val) => {
        if (active) setDataset(val);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const retry = () => {
    setFailed(false);
    loadNewsCapture(true)
      .then(setDataset)
      .catch(() => setFailed(true));
  };

  return { dataset, failed, retry };
}

export function NewsIndexPage() {
  const { dataset, failed, retry } = useNewsDataset();
  const [selectedPillar, setSelectedPillar] = useState<NewsPillarId | "exploration" | null>(null);

  useEffect(() => {
    document.title = "Technical news & primary-source briefs · Vapor";
  }, []);

  const filteredTopics = useMemo(() => {
    if (!dataset) return [];
    if (selectedPillar === null) return dataset.topics;
    if (selectedPillar === "exploration") {
      return dataset.topics.filter((t) => t.isSerendipity || t.pillar === "serendipity");
    }
    return dataset.topics.filter((t) => t.pillar === selectedPillar);
  }, [dataset, selectedPillar]);

  if (!dataset) {
    return (
      <section className="panel t-paper vb-page">
        <div className="vb-shell">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <span>Vapor News</span>
          </div>
          <h1 className="vb-title">Technical news & primary-source briefs</h1>
          {failed ? (
            <div role="alert">
              <p className="vb-dek">The compiled news archive could not be loaded.</p>
              <div className="vb-meta-group" style={{ marginTop: 16 }}>
                <button type="button" className="vn-filter-btn" onClick={retry}>
                  Retry loading briefs
                </button>
                <a className="vb-pill-link" href="/news.md">
                  Read Markdown edition
                </a>
              </div>
            </div>
          ) : (
            <p className="vb-dek" role="status">
              Opening primary-source briefs…
            </p>
          )}
        </div>
      </section>
    );
  }

  const populatedPillars = dataset.pillars.filter(
    (p) => p.id !== "serendipity" && (dataset.stats.pillarCounts[p.id] ?? 0) > 0,
  );

  return (
    <section className="panel t-paper vb-page">
      <div className="vb-shell">
        <header className="vb-masthead">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <span>Multi-source briefs</span>
          </div>
          <h1 className="vb-title">{dataset.meta.title}</h1>
          <p className="vb-dek">{dataset.meta.subtitle}</p>
          <div className="vb-meta-bar">
            <div className="vb-meta-group">
              <span>
                {dataset.stats.totalTopics}{" "}
                {dataset.stats.totalTopics === 1 ? "published brief" : "published briefs"}
              </span>
              <span className="vb-meta-sep">·</span>
              <span>
                {dataset.stats.totalPrimarySources}{" "}
                {dataset.stats.totalPrimarySources === 1 ? "primary source" : "primary sources"}
              </span>
              <span className="vb-meta-sep">·</span>
              <span>25% exploration quota</span>
            </div>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href="/news.md">
                /news.md
              </a>
              <a className="vb-pill-link" href="/news.json">
                /news.json
              </a>
              <a className="vb-pill-link" href="/news/rss.xml">
                RSS feed
              </a>
            </div>
          </div>
        </header>

        <div className="vn-filters" role="group" aria-label="Filter briefs by topic pillar">
          <button
            type="button"
            className="vn-filter-btn"
            aria-pressed={selectedPillar === null}
            onClick={() => setSelectedPillar(null)}
          >
            All briefs ({dataset.stats.totalTopics})
          </button>
          {populatedPillars.map((p) => (
            <button
              key={p.id}
              type="button"
              className="vn-filter-btn"
              aria-pressed={selectedPillar === p.id}
              onClick={() => setSelectedPillar(p.id)}
            >
              {p.shortLabel} ({dataset.stats.pillarCounts[p.id] ?? 0})
            </button>
          ))}
          {dataset.stats.serendipityTopics > 0 && (
            <button
              type="button"
              className="vn-filter-btn"
              aria-pressed={selectedPillar === "exploration"}
              onClick={() => setSelectedPillar("exploration")}
            >
              Exploration ({dataset.stats.serendipityTopics})
            </button>
          )}
        </div>

        <ol className="vb-index-list">
          {filteredTopics.map((topic) => {
            const pillarLabel =
              dataset.pillars.find((p) => p.id === topic.pillar)?.shortLabel ?? topic.pillar;
            return (
              <li key={topic.slug} className="vb-index-card">
                <div className="vb-index-card-meta">
                  <span className="vb-index-category">{pillarLabel}</span>
                  <span className="vb-meta-sep">·</span>
                  <time dateTime={topic.publishedAt}>{topic.publishedAt}</time>
                  <span className="vb-meta-sep">·</span>
                  <span>{topic.readingMinutes} min read</span>
                  <div className="vn-badges">
                    {topic.channels.map((ch) => (
                      <span key={ch} className="vn-badge">
                        {formatNewsChannelLabel(ch)}
                      </span>
                    ))}
                    {(topic.isSerendipity || topic.pillar === "serendipity") && (
                      <span className="vn-badge vn-badge-explore">Exploration</span>
                    )}
                  </div>
                </div>
                <h2>
                  <NewsRouteLink to="/news/$slug" params={{ slug: topic.slug }}>
                    {renderInlineCode(topic.title)}
                  </NewsRouteLink>
                </h2>
                <p className="vb-index-card-dek">{renderInlineCode(topic.directAnswer)}</p>
                <div className="vb-index-card-actions">
                  <NewsRouteLink
                    to="/news/$slug"
                    params={{ slug: topic.slug }}
                    className="vb-read-link"
                  >
                    Read brief
                  </NewsRouteLink>
                  <a className="vb-pill-link" href={`/news/${topic.slug}.md`}>
                    Raw .md
                  </a>
                </div>
              </li>
            );
          })}
        </ol>

        <VaporSuiteCta
          kicker="Standing Missions"
          title="Run multi-source research loops on your own Mac"
          body="Vapor Missions combine isolated Vapor Browser sign-ins, local fuel budgets, and multi-subscription routing across Claude Code, Codex, and Antigravity."
        />
      </div>
    </section>
  );
}

function NewsTopicDetailView({
  topic,
  dataset,
}: {
  readonly topic: NewsTopic;
  readonly dataset: NewsDataset;
}) {
  const pillarLabel =
    dataset.pillars.find((p) => p.id === topic.pillar)?.shortLabel ?? topic.pillar;

  return (
    <article className="panel t-paper vb-page">
      <div className="vb-shell">
        <header className="vb-masthead">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <NewsRouteLink to="/news" className="vb-read-link">
              News
            </NewsRouteLink>
            <span className="vb-meta-sep">·</span>
            <span>{pillarLabel}</span>
          </div>
          <h1 className="vb-title">{renderInlineCode(topic.title)}</h1>
          <p className="vb-dek">{renderInlineCode(topic.dek)}</p>
          <div className="vb-meta-bar">
            <div className="vb-meta-group">
              <time dateTime={topic.publishedAt}>{topic.publishedAt}</time>
              {topic.updatedAt !== topic.publishedAt && (
                <>
                  <span className="vb-meta-sep">·</span>
                  <span>Updated {topic.updatedAt}</span>
                </>
              )}
              <span className="vb-meta-sep">·</span>
              <span>{topic.readingMinutes} min read</span>
              <div className="vn-badges">
                {topic.channels.map((ch) => (
                  <span key={ch} className="vn-badge">
                    {formatNewsChannelLabel(ch)}
                  </span>
                ))}
                {(topic.isSerendipity || topic.pillar === "serendipity") && (
                  <span className="vn-badge vn-badge-explore">Exploration</span>
                )}
              </div>
            </div>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href={`/news/${topic.slug}.md`}>
                Raw Markdown (.md)
              </a>
              <NewsRouteLink to="/news" className="vb-pill-link">
                All briefs
              </NewsRouteLink>
            </div>
          </div>
        </header>

        <nav className="vb-toc" aria-label="On this page">
          <span className="vb-toc-label">Contents:</span>
          <a href="#summary">Summary</a>
          <a href="#evidence">Evidence</a>
          {topic.sections.map((sec) => (
            <a key={sec.id} href={`#${sec.id}`}>
              {renderInlineCode(sec.heading)}
            </a>
          ))}
          <a href="#limits">Limits</a>
          <a href="#questions">Common questions</a>
          <a href="#sources">Primary sources</a>
        </nav>

        <div className="vb-prose">
          <section id="summary" className="vn-answer-card" aria-labelledby="summary-label">
            <span id="summary-label" className="vn-answer-label">
              Summary
            </span>
            <p>{renderInlineCode(topic.directAnswer)}</p>
          </section>

          <section id="evidence" className="vn-table-section" aria-labelledby="evidence-heading">
            <h2 id="evidence-heading">{renderInlineCode(topic.evidenceTable.caption)}</h2>
            <div className="vn-table-wrap" tabIndex={0} role="region" aria-labelledby="evidence-heading">
              <table className="vn-table">
                <thead>
                  <tr>
                    {topic.evidenceTable.headers.map((header) => (
                      <th key={header} scope="col">
                        {renderInlineCode(header)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {topic.evidenceTable.rows.map((row, rowIdx) => (
                    <tr key={`${topic.slug}-r-${rowIdx}`}>
                      {row.map((cell, cellIdx) => (
                        <td key={`${topic.slug}-c-${rowIdx}-${cellIdx}`}>{renderInlineCode(cell)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {topic.sections.map((sec) => (
            <section key={sec.id} id={sec.id}>
              <h2>{renderInlineCode(sec.heading)}</h2>
              {sec.paragraphs.map((p, idx) => (
                <p key={`${sec.id}-p-${idx}`}>{renderInlineCode(p)}</p>
              ))}
              {sec.codeBlock && (
                <CodeBlock lang={sec.codeBlock.language} code={sec.codeBlock.code} />
              )}
            </section>
          ))}

          <section id="limits">
            <h2>Limits</h2>
            <p>{renderInlineCode(topic.limits)}</p>
          </section>

          <section id="questions">
            <h2>Common questions</h2>
            <div className="vn-faq-list">
              {topic.faqs.map((faq) => (
                <details key={faq.question} className="vn-faq-item" open>
                  <summary>{renderInlineCode(faq.question)}</summary>
                  <p>{renderInlineCode(faq.answer)}</p>
                </details>
              ))}
            </div>
          </section>

          <section id="sources">
            <h2>Primary sources</h2>
            <ul className="vn-source-list">
              {topic.sources.map((src) => (
                <li key={src.id} className="vn-source-item">
                  {isSafeExternalHttpUrl(src.url) ? (
                    <a href={src.url} target="_blank" rel="noopener noreferrer">
                      {src.title}
                    </a>
                  ) : (
                    <span>{src.title}</span>
                  )}
                  <span className="vn-source-meta">
                    {src.publisher} · {src.publishedAt} · {formatNewsChannelLabel(src.channel)} ({src.kind})
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {topic.relatedLinks.length > 0 && (
            <section id="related">
              <h2>Related on Vapor</h2>
              <ul className="vn-related-list">
                {topic.relatedLinks
                  .filter((rel) => isSafeSiteRelativeHref(rel.href))
                  .map((rel) => (
                    <li key={rel.href} className="vn-source-item">
                      <a href={rel.href}>{rel.label}</a>
                      <span className="vn-source-meta">{renderInlineCode(rel.reason)}</span>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </div>

        <footer className="vb-provenance" aria-label="Provenance and feeds">
          <div className="vb-provenance-card">
            <p>
              <strong>Provenance:</strong> {formatNewsProvenanceNote(topic.review)}
            </p>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href={`/news/${topic.slug}.md`}>
                /news/{topic.slug}.md
              </a>
              <a className="vb-pill-link" href="/news/rss.xml">
                RSS
              </a>
              <NewsRouteLink to="/news" className="vb-pill-link">
                All briefs
              </NewsRouteLink>
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}

export function NewsTopicPage() {
  const { slug } = useParams({ strict: false }) as { slug?: string };
  const { dataset, failed, retry } = useNewsDataset();
  const topic = useMemo(
    () => dataset?.topics.find((t) => t.slug === slug),
    [dataset, slug],
  );

  useEffect(() => {
    if (topic) {
      applyDocumentMeta({
        title: `${topic.title} · Vapor`,
        description: topic.seoDescription,
        canonicalPath: `/news/${topic.slug}`,
        ogImage: "/og/vapor-blog.png",
        ogAlt: `${topic.title} technical brief on Vapor News`.slice(0, 125),
        ogType: "article",
        markdownHref: `/news/${topic.slug}.md`,
      });
    } else if (dataset) {
      applyDocumentMeta({
        title: "Brief not found · Vapor",
        description:
          "Browse primary-source technical briefs across agents, harnesses, local models, and systems on Vapor.",
        canonicalPath: slug ? `/news/${slug}` : "/news",
        ogImage: "/og/vapor-default.png",
        ogAlt: "Vapor News primary-source technical briefs",
        ogType: "website",
      });
    }
  }, [topic, dataset, slug]);

  if (!dataset) {
    return (
      <section className="panel t-paper vb-page">
        <div className="vb-shell">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <span>Vapor News</span>
          </div>
          <h1 className="vb-title">Opening brief…</h1>
          {failed && (
            <div role="alert">
              <p className="vb-dek">The compiled news archive could not be loaded.</p>
              <div className="vb-meta-group" style={{ marginTop: 16 }}>
                <button type="button" className="vn-filter-btn" onClick={retry}>
                  Retry loading archive
                </button>
                {slug && (
                  <a className="vb-pill-link" href={`/news/${slug}.md`}>
                    Read Markdown edition
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (!topic) {
    return (
      <section className="panel t-paper vb-page">
        <div className="vb-shell">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <span>Vapor News</span>
          </div>
          <h1 className="vb-title">Brief not found</h1>
          <p className="vb-dek" style={{ marginBottom: 22 }}>
            Browse the published primary-source briefs on <code>/news</code> or inspect{" "}
            <code>/llms.txt</code> for every Markdown edition.
          </p>
          <div className="vb-meta-group">
            <NewsRouteLink to="/news" className="vb-pill-link">
              Browse all briefs
            </NewsRouteLink>
            <a className="vb-pill-link" href="/llms.txt">
              /llms.txt
            </a>
          </div>
        </div>
      </section>
    );
  }

  return <NewsTopicDetailView topic={topic} dataset={dataset} />;
}

export default NewsIndexPage;
