// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { classifyProseColumns } from "../lib/table-columns";
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useRouterState } from "@tanstack/react-router";
import type { NewsDataset, NewsTopic } from "@vaportown/contracts";
import {
  formatNewsChannelLabel,
  formatNewsProvenanceNote,
  isNewsDataset,
  newsCitationLabel,
  newsCitations,
  newsSourceGroups,
  NEWS_CORRECTIONS_URL,
  NEWS_PUBLISHER_NOTE,
} from "@vaportown/domain";
import { CodeBlock } from "../components/CodeBlock";
import { ROUTE_PAGE_META } from "../data/route-meta";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { applyDocumentMeta } from "../lib/page-meta";
import { newsBookmarks } from "../lib/news-bookmarks";
import { NewsByline } from "../components/NewsByline";
import { newsArticleMeta } from "../data/news-article-meta";
import newsCaptureUrl from "../data/news.generated.json?url";
import "../styles/news.css";

function renderInlineCode(text: string): ReactNode {
  if (!text.includes("`")) return harnessText(text);
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith("`") && part.endsWith("`") && part.length >= 2 ? (
      <code key={idx}>{part.slice(1, -1)}</code>
    ) : (
      harnessText(part)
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

const feedNames = ["tbpn", "hacker-news", "x-feed"] as const;
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

function DateLine({ value }: { value: string }) {
  return <time dateTime={value}>{dateFormat.format(new Date(value + "T00:00:00Z"))}</time>;
}

function NewsFrame({ children }: { children: ReactNode }) {
  return <section className="panel t-paper vn-page"><div className="vn-shell">{children}</div></section>;
}

function Loading({ failed, retry, slug }: { failed: boolean; retry: () => void; slug?: string | undefined }) {
  return (
    <NewsFrame>
      <h1>Vapor News</h1>
      {failed ? (
        <div role="alert" className="vn-retry">
          <p>We couldn’t load the stories. You can try again or read the Markdown edition.</p>
          <button type="button" onClick={retry}>Try again</button>
          <a href={slug ? "/news/" + slug + ".md" : "/news.md"}>Read Markdown</a>
        </div>
      ) : <p role="status">Loading {slug ? "story" : "stories"}…</p>}
    </NewsFrame>
  );
}

type NewsFilters = { q?: string; topic?: string; feed?: string };

function storyResults(dataset: NewsDataset, filters: NewsFilters) {
  const words = filters.q?.toLowerCase().trim().split(/\s+/).filter(Boolean) ?? [];
  return dataset.topics.filter(item => {
    if (filters.topic && item.pillar !== filters.topic) return false;
    if (filters.feed && !item.channels.some(channel => channel === filters.feed)) return false;
    if (!words.length) return true;
    const content = [item.title, item.dek, item.directAnswer, item.primaryEntity, ...item.entities,
      item.post?.author, item.post?.summary,
      item.publishedAt, ...item.channels.map(formatNewsChannelLabel), ...item.sources.flatMap(s => [s.publisher, s.title]),
      ...item.sections.flatMap(s => [s.heading, ...s.paragraphs]), item.limits,
    ].join(" ").toLowerCase();
    return words.every(word => content.includes(word));
  });
}

function Story({ item, dataset, lead = false }: { item: NewsTopic; dataset: NewsDataset; lead?: boolean }) {
  const label = dataset.pillars.find(p => p.id === item.pillar)?.shortLabel;
  const original = newsCitations(item, item.sourceIds)[0]!;
  return (
    <article className={"vn-story" + (lead ? " vn-lead" : "")}>
      <div className="vn-eyebrow">
        <span>{label}</span>
        <span>{item.readingMinutes} min</span>
      </div>
      <h3><Link to="/news/$slug" params={{ slug: item.slug }}>{renderInlineCode(item.title)}</Link></h3>
      <p>{renderInlineCode(item.dek)}</p>
      {lead && (
        <div className="vn-lead-links">
          <Link to="/news/$slug" params={{ slug: item.slug }}>Read story <span aria-hidden="true">→</span></Link>
          <a href={original.url}>Source · {original.publisher}<span aria-hidden="true">&nbsp;↗</span></a>
        </div>
      )}
    </article>
  );
}

function NewsArchive({ dataset }: { dataset: NewsDataset }) {
  // The browser may have followed a byline while the feed was loading.
  useLayoutEffect(() => {
    if (window.location.hash === "#reporting") {
      document.getElementById("reporting")?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, []);
  const search = useRouterState({ select: state => state.location.search }) as Record<string, unknown>;
  const navigate = useNavigate({ from: "/news" });
  const q = typeof search.q === "string" || typeof search.q === "number" ? String(search.q).slice(0, 140) : "";
  const topic = dataset.pillars.find(p => p.id === search.topic)?.id ?? "";
  const feed = feedNames.find(f => f === search.feed) ?? "";
  const filtered = Boolean(q.trim() || topic || feed);
  const stories = useMemo(() => storyResults(dataset, { q, topic, feed }), [dataset, q, topic, feed]);
  const editions = new Map<string, NewsTopic[]>();
  for (const item of stories) {
    let list = editions.get(item.publishedAt);
    if (!list) editions.set(item.publishedAt, list = []);
    list.push(item);
  }
  function update(next: NewsFilters) {
    void navigate({ replace: true, resetScroll: false, search: {
      ...(next.q ? { q: next.q } : {}), ...(next.topic ? { topic: next.topic } : {}), ...(next.feed ? { feed: next.feed } : {}),
    } });
  }

  return (
    <NewsFrame>
      <header className="vn-mast">
        <h1>Vapor News</h1>
        <nav aria-label="News formats">
          <a href="#reporting">About</a>
          <a href="/news/rss.xml" className="vn-rss">
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <circle cx="3" cy="13" r="1.7" fill="currentColor" />
              <path d="M2 7a7 7 0 0 1 7 7M2 2a12 12 0 0 1 12 12" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
            RSS
          </a>
        </nav>
      </header>
      <form role="search" aria-label="News" onSubmit={e => e.preventDefault()} className="vn-filter">
        <label>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="6" /><path d="m13 13 5 5" />
          </svg>
          <input type="search" aria-label="Search stories" placeholder="Search stories" value={q} maxLength={140}
            onChange={e => update({ q: e.target.value, topic, feed })} />
        </label>
        <select aria-label="Topic" value={topic} onChange={e => update({ q, topic: e.target.value, feed })}>
          <option value="">All topics</option>
          {dataset.pillars.filter(p => dataset.stats.pillarCounts[p.id]).map(p =>
            <option key={p.id} value={p.id}>{p.shortLabel}</option>)}
        </select>
        <select aria-label="Discovery feed" value={feed} onChange={e => update({ q, topic, feed: e.target.value })}>
          <option value="">All feeds</option>
          {feedNames.map(f => <option key={f} value={f}>{formatNewsChannelLabel(f)}</option>)}
        </select>
      </form>

      {filtered && (
        <div className="vn-results">
          <span role="status">{stories.length} {stories.length === 1 ? "story" : "stories"}</span>
          <button type="button" onClick={() => update({})}>Clear filters</button>
        </div>
      )}
      {!stories.length && <p className="vn-empty">{filtered
        ? "No matching stories. Try a shorter search or clear the filters."
        : "There are no published stories yet."}</p>}
      {[...editions].map(([date, items], i) => {
        const front = i === 0 && !filtered;
        const [first, ...rest] = items;
        const beside = front ? rest.slice(0, 2) : [];
        const rows = front ? rest.slice(2) : items;
        return (
          <section className="vn-edition" key={date} aria-labelledby={"day-" + date}>
            <h2 id={"day-" + date}><DateLine value={date} /> edition</h2>
            {front && first && (
              <div className={"vn-front" + (beside.length ? " vn-split" : "")}>
                <Story item={first} dataset={dataset} lead />
                {beside.length > 0 && <div className="vn-also">
                  {beside.map(item => <Story key={item.slug} item={item} dataset={dataset} />)}
                </div>}
              </div>
            )}
            {rows.length > 0 && <div className="vn-list">
              {rows.map(item => <Story key={item.slug} item={item} dataset={dataset} />)}
            </div>}
          </section>
        );
      })}
      <section className="vn-method" id="reporting">
        <h2>How we report</h2>
        <p>{dataset.meta.methodNote}</p>
        <p>{NEWS_PUBLISHER_NOTE} <a href={NEWS_CORRECTIONS_URL}>Request a correction on GitHub</a>.</p>
        <nav aria-label="Download news">
          <a href="/news/rss.xml">RSS feed</a>
          <a href="/news.md">Markdown</a>
          <a href="/news.json">JSON</a>
        </nav>
      </section>
      <VaporSuiteCta
        kicker="Missions"
        title="Follow a story on your Mac"
        body="Ask an agent to check the release notes every Friday and tell you what changed."
      />
    </NewsFrame>
  );
}

export function NewsIndexPage() {
  const { dataset, failed, retry } = useNewsDataset();
  useEffect(() => {
    applyDocumentMeta({ ...ROUTE_PAGE_META["/news"]!, canonicalPath: "/news", ogType: "website" });
  }, []);
  if (!dataset) return <Loading failed={failed} retry={retry} />;
  return <NewsArchive dataset={dataset} />;
}

function Citations({ topic, ids }: { topic: NewsTopic; ids?: readonly string[] | undefined }) {
  return (
    <p className="vn-citations" data-type="ui">
      {newsCitations(topic, ids).map(source => (
        <a key={source.id} href={source.url} title={source.title}>
          {harnessText(newsCitationLabel(topic, source))}<span aria-hidden="true">&nbsp;↗</span>
        </a>
      ))}
    </p>
  );
}

function Sources({ topic, aliases }: { topic: NewsTopic; aliases: ReadonlyMap<string, string | undefined> }) {
  return (
    <footer className="vn-sources">
      {newsSourceGroups(topic).map(group => (
        <section id={group.id} key={group.id}>
          <h2 id={aliases.get(group.id)}>{group.label}</h2>
          <ul data-type="ui">
            {group.links.map(src => (
              <li key={src.id}>
                <a href={src.url}>{harnessText(src.title)}</a>
                <span>{harnessText(src.publisher)}{src.publishedAt && <> · <DateLine value={src.publishedAt} /></>}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p data-type="ui">Found via {topic.channels.map(formatNewsChannelLabel).join(" · ")}</p>
      <p>{harnessText(formatNewsProvenanceNote(topic.review))}</p>
    </footer>
  );
}

function NewsTopicDetailView({ topic, dataset }: { topic: NewsTopic; dataset: NewsDataset }) {
  // The route's scroll handler can run while the feed is still loading.
  // Resolve the current fragment once the story (or a retry) first mounts.
  useLayoutEffect(() => {
    if (!window.location.hash) return;
    let id: string;
    try {
      id = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return;
    }
    const target = document.getElementById(id);
    if (target?.closest(".vn-copy")) target.scrollIntoView({ block: "start", behavior: "instant" });
  }, [topic.slug]);
  const bookmarks = newsBookmarks(topic);
  const aliases = new Map(bookmarks.map(({ id, alias }) => [id, alias]));
  const label = dataset.pillars.find(p => p.id === topic.pillar)?.shortLabel;
  const table = topic.evidenceTable;
  const prose = table && classifyProseColumns(table.rows, { headers: table.headers });
  const multiple = newsCitations(topic).length > 1;
  const others = dataset.topics.filter(t => t.slug !== topic.slug);
  const next = others.find(t => t.pillar === topic.pillar) ?? others[0];
  return (
    <NewsFrame>
      <div className="vn-reading">
        <nav className="vn-back" aria-label="Story navigation">
          <Link to="/news"><span aria-hidden="true">←</span> Vapor News</Link>
          <a href={"/news/" + topic.slug + ".md"}>Markdown</a>
        </nav>
        <article>
          <header className="vn-headline">
            <div className="vn-eyebrow">
              <span>{label}</span>
              <NewsByline topic={topic} />
              <span>{topic.readingMinutes} min</span>
            </div>
            <h1 className="vb-title">{renderInlineCode(topic.title)}</h1>
            <p>{renderInlineCode(topic.directAnswer)}</p>
            <Citations topic={topic} ids={topic.sourceIds} />
            {topic.post && (
              <aside className="vn-post" aria-label="Public post">
                <div>
                  <a href={topic.post.url} rel="noreferrer">
                    {topic.post.author} on X<span aria-hidden="true">&nbsp;↗</span>
                  </a>
                  <DateLine value={topic.post.publishedAt} />
                </div>
                <p>{harnessText(topic.post.summary)}</p>
              </aside>
            )}
          </header>
          <div className="vn-body">
            <nav aria-label="In this story" className="vn-toc">
              <span>In this story</span>
              {bookmarks.map(({ id, heading }) => <a key={id} href={"#" + id}>{renderInlineCode(heading)}</a>)}
            </nav>
            <div className="vn-copy">
              {table && (
                <section id="evidence">
                  <h2 id="table-title"><span id={aliases.get("evidence")}>{table.caption}</span></h2>
                  <table aria-labelledby="table-title" className="vn-table">
                    <thead><tr>{table.headers.map((h, i) => <th key={i} scope="col">{renderInlineCode(h)}</th>)}</tr></thead>
                    <tbody>
                      {table.rows.map((row, i) => (
                        <tr key={i}>{row.map((cell, j) => (
                          <td key={j} data-label={table.headers[j]} className={prose?.[j] ? "is-prose" : undefined}>{renderInlineCode(cell)}</td>
                        ))}</tr>
                      ))}
                    </tbody>
                  </table>
                  {multiple && <Citations topic={topic} ids={table.sourceIds} />}
                </section>
              )}
              {topic.sections.map(section => (
                <section id={section.id} key={section.id}>
                  <h2 id={aliases.get(section.id)}>{renderInlineCode(section.heading)}</h2>
                  {section.paragraphs.map((p, i) => <p key={i}>{renderInlineCode(p)}</p>)}
                  {section.codeBlock && <CodeBlock lang={section.codeBlock.language} code={section.codeBlock.code} />}
                  {multiple && <Citations topic={topic} ids={section.sourceIds} />}
                </section>
              ))}
              <section id="limits">
                <h2>Limits</h2>
                <p>{renderInlineCode(topic.limits)}</p>
              </section>
              {topic.faqs.length > 0 && (
                <section id="questions">
                  <h2 id={aliases.get("questions")}>Common questions</h2>
                  {topic.faqs.map((faq, i) => (
                    <div key={i}>
                      <h3>{renderInlineCode(faq.question)}</h3>
                      <p>{renderInlineCode(faq.answer)}</p>
                      {multiple && <Citations topic={topic} ids={faq.sourceIds} />}
                    </div>
                  ))}
                </section>
              )}
              {topic.correction && <section id="correction"><h2>Correction</h2><p>{topic.correction}</p></section>}
              {topic.relatedLinks.length > 0 && (
                <section id="related">
                  <h2 id={aliases.get("related")}>Related on Vapor</h2>
                  {topic.relatedLinks.map(link => <p key={link.href}><a href={link.href}>{harnessText(link.label)}</a> {harnessText(link.reason)}</p>)}
                </section>
              )}
              <Sources topic={topic} aliases={aliases} />
            </div>
          </div>
        </article>
        <nav aria-label="More news" className="vn-next">
          <Link to="/news">All stories</Link>
          {next && <Link to="/news/$slug" params={{ slug: next.slug }}><span>{renderInlineCode(next.title)}</span> <span aria-hidden="true">→</span></Link>}
        </nav>
      </div>
    </NewsFrame>
  );
}

export function NewsTopicPage() {
  const { slug } = useParams({ strict: false });
  const { dataset, failed, retry } = useNewsDataset();
  const topic = dataset?.topics.find(item => item.slug === slug);
  useEffect(() => {
    if (topic) applyDocumentMeta(newsArticleMeta(topic));
    else if (dataset) applyDocumentMeta({
      ...ROUTE_PAGE_META["/news"]!, title: "Story not found · Vapor", canonicalPath: "/news", ogType: "website",
    });
  }, [topic, dataset]);
  if (!dataset) return <Loading failed={failed} retry={retry} slug={slug} />;
  if (!topic) return <NewsFrame><h1>Story not found</h1><Link to="/news">Browse all stories</Link></NewsFrame>;
  return <NewsTopicDetailView topic={topic} dataset={dataset} />;
}

export default NewsIndexPage;
