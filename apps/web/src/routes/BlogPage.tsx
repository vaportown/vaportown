// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText } from "../components/HarnessText";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { NerdGlyph } from "../components/NerdGlyph";
import { PageOutline } from "../components/PageOutline";
import { SUBSCRIPTION_YIELDS_ARTICLE } from "../data/blog/manifest";
import { usageStudy } from "../data/blog/subscription-study";
import { usd } from "../data/blog/weekly-meter";
import { VaporPlume } from "../components/VaporMark";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { readNext } from "../data/blog/read-next";
import { reviewNote } from "../data/blog/provenance";
import type { BlogPostDocument } from "../data/blog/types";
import "../styles/blog.css";
import "../styles/essays.css";

function BlogRouteLink({
  to,
  params,
  className,
  children,
}: {
  readonly to: "/blog" | "/blog/$slug";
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

export interface BlogIndexViewProps {
  readonly posts: readonly BlogPostDocument[];
}

const publicationDate = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

function PublicationDate({ date }: { readonly date: string }) {
  return <time dateTime={date}>{publicationDate.format(new Date(date))}</time>;
}

function UsagePreview() {
  const { dates, mixed, fable } = usageStudy.claude;
  return (
    <figure className="essay-meters">
      <figcaption>Overall weekly usage at each limit</figcaption>
      {[
        { label: "At the Fable limit", used: fable.overallEnd, amount: fable.apiUsd },
        { label: "At the overall limit", used: mixed.end, amount: mixed.apiUsd },
      ].map(({ label, used, amount }) => (
        <div key={label} className="essay-meter">
          <span>{label}</span>
          <strong>{used}%</strong>
          <span className="essay-track" aria-hidden="true"><span style={{ width: used + "%" }} /></span>
          <span>{usd(amount)} at API rates</span>
        </div>
      ))}
      <small>{harnessText("Claude Ultra ·")} {dates}</small>
    </figure>
  );
}

export function BlogIndexView({ posts }: BlogIndexViewProps) {
  useEffect(() => {
    document.title = "Engineering blog · Vapor";
  }, []);

  // Keep the filter with this history entry so Back restores the list.
  const navigate = useNavigate();
  const saved = useRouterState({ select: ({ location }) =>
    "essayFilter" in location.state ? location.state.essayFilter : "" });
  const restored = typeof saved === "string" ? saved : "";
  const [query, setQuery] = useState(restored);
  // Back and Forward can change the visit while this component stays mounted.
  useEffect(() => { setQuery(restored); }, [restored]);
  const search = useRef<HTMLInputElement>(null);
  function filter(value: string) {
    setQuery(value);
    void navigate({ to: "/blog", replace: true, resetScroll: false,
      state: previous => ({ ...previous, essayFilter: value }), search: true });
  }

  const archive = useMemo(() => posts.filter(post => post.indexable)
    .sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.publishedAt.localeCompare(a.publishedAt))
    .map(post => ({
      post,
      text: [post.title, post.category, post.dek, post.markdownBody].join(" ").toLowerCase(),
    })), [posts]);
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visiblePosts = archive.filter(({ text }) => words.every(word => text.includes(word)));

  return (
    <section className="panel t-paper vb-page essay-index" data-no-waves="">
      <div className="vb-shell">
        <header className="essay-index-head">
          <div>
            <div className="reading-kicker"><VaporPlume size={16} /> Engineering blog</div>
            <h1 className="vb-title">How Vapor works</h1>
          </div>
          <div className="essay-filter" role="search" aria-label="Blog">
            <label>
              <NerdGlyph name="search" size="sm" />
              <input type="search" ref={search} value={query} aria-label="Search essays"
                placeholder="Search essays" autoComplete="off" spellCheck={false}
                onChange={event => filter(event.target.value)} />
            </label>
            <span role="status">{visiblePosts.length} {visiblePosts.length === 1 ? "essay" : "essays"}</span>
          </div>
          <a className="reading-link" href="/blog/rss.xml" aria-label="RSS feed">RSS<span>&nbsp;feed</span></a>
        </header>

        {visiblePosts.length === 0 && (
          <div className="essay-empty">
            <p>No essays match your search.</p>
            <button type="button" className="btn btn-compact btn-outline"
              onClick={() => { filter(""); search.current?.focus(); }}>Clear search</button>
          </div>
        )}
        <ol className="vb-index-list" data-type="ui">
          {visiblePosts.map(({ post }, index) => {
            const lead = index === 0 && !words.length && post.pinned === true;
            return (
              <li key={post.slug} className={"vb-index-card essay-row" + (lead ? " essay-lead" : "")}>
                <div className="essay-info">
                  <span>{post.category}</span>
                  {lead && post.updatedAt
                    ? <span>Updated <PublicationDate date={post.updatedAt} /></span>
                    : <PublicationDate date={post.publishedAt} />}
                  <span>{post.readingMinutes} min</span>
                </div>
                <div className="essay-summary">
                  <h2>
                    <BlogRouteLink to="/blog/$slug" params={{ slug: post.slug }}>
                      {harnessText(post.title)}
                    </BlogRouteLink>
                  </h2>
                  <p>{harnessText(post.dek)}</p>
                </div>
                {lead && post.slug === SUBSCRIPTION_YIELDS_ARTICLE.slug && <UsagePreview />}
                <div className="essay-links">
                  {lead && (
                    <BlogRouteLink className="reading-link" to="/blog/$slug" params={{ slug: post.slug }}>
                      Read essay <NerdGlyph name="arrowRight" size="sm" />
                    </BlogRouteLink>
                  )}
                  <a className="reading-link essay-markdown" href={`/blog/${post.slug}.md`}
                    title="Markdown" aria-label={`Markdown for ${post.title}`}>
                    <NerdGlyph name="markdown" size="md" /><span>Markdown</span>
                  </a>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="essay-feed">
          <a className="reading-link" href="/llms.txt">Markdown index</a>
        </div>
        <VaporSuiteCta
          kicker="Vapor suite"
          title="Start a session on your Mac or Linux computer"
          body="Use the coding subscription you already have."
        />
      </div>
    </section>
  );
}

export interface BlogPostViewProps {
  readonly post: BlogPostDocument | undefined;
}

export function BlogPostView({ post }: BlogPostViewProps) {
  useEffect(() => {
    document.title = post ? `${post.title} · Vapor` : "Essay not found · Vapor";
  }, [post]);

  if (!post) {
    return (
      <section className="panel t-paper vb-page">
        <div className="vb-shell">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <span>Engineering</span>
          </div>
          <h1 className="vb-title">Essay not found.</h1>
          <p className="vb-dek" style={{ marginBottom: 22 }}>
            Look for the article in the blog index or open <code>/llms.txt</code> for links to the Markdown editions.
          </p>
          <div className="vb-meta-group">
            <BlogRouteLink to="/blog" className="vb-pill-link">
              Browse all essays
            </BlogRouteLink>
            <a className="vb-pill-link" href="/llms.txt">
              /llms.txt
            </a>
          </div>
        </div>
      </section>
    );
  }

  const next = readNext(post.slug);

  return (
    <article className="panel t-paper vb-page essay-post" data-no-waves="">
      <div className="vb-shell">
        <header className="essay-header">
          <div className="reading-kicker">
            <BlogRouteLink to="/blog" className="reading-link">
              <NerdGlyph name="arrowLeft" size="sm" /> All essays
            </BlogRouteLink>
            <span>{post.category}</span>
            <a className="reading-link essay-markdown" href={`/blog/${post.slug}.md`} aria-label="Markdown" title="Markdown">
              <NerdGlyph name="markdown" size="md" /><span>Markdown</span>
            </a>
          </div>
          <h1 className="vb-title">{harnessText(post.title)}</h1>
          <p className="vb-dek">{harnessText(post.dek)}</p>
          <div className="essay-byline">
            <span>{post.review.author}</span>
            <PublicationDate date={post.publishedAt} />
            {post.updatedAt && post.updatedAt !== post.publishedAt && (
              <span>Updated <PublicationDate date={post.updatedAt} /></span>
            )}
            <span>{post.readingMinutes} min read</span>
          </div>
        </header>
        {post.headings.length > 0 && (
          <PageOutline key={post.slug} headings={post.headings} />
        )}

        <div className="vb-prose">{post.renderBody()}</div>

        <footer className="vb-provenance" aria-label="Provenance and navigation">
          <div className="vb-provenance-card">
            <p>
              <strong>Provenance:</strong> {harnessText(reviewNote(post.review))}
            </p>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href={`/blog/${post.slug}.md`}>
                /blog/{post.slug}.md
              </a>
              <a className="vb-pill-link" href="/blog/rss.xml">
                RSS
              </a>
            </div>
          </div>

          <nav className="vb-sibling-nav" aria-label="Continue reading">
            <a href={next.href} className="vb-sibling-card">
              <span className="vb-sibling-dir">Try it</span>
              <span className="vb-sibling-title">{harnessText(next.title)}</span>
              <span className="vb-sibling-meta">{harnessText(next.description)}</span>
            </a>
            <BlogRouteLink
              to="/blog/$slug"
              params={{ slug: next.article.slug }}
              className="vb-sibling-card"
            >
              <span className="vb-sibling-dir">Related article</span>
              <span className="vb-sibling-title">{harnessText(next.article.title)}</span>
              <span className="vb-sibling-meta">
                {next.article.category} · {next.article.readingMinutes} min read
              </span>
            </BlogRouteLink>
          </nav>
        </footer>
      </div>
    </article>
  );
}

export default BlogIndexView;
