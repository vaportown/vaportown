// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { VaporPlume } from "../components/VaporMark";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { readNext } from "../data/blog/read-next";
import { reviewNote } from "../data/blog/provenance";
import type { BlogPostDocument, BlogPostMeta } from "../data/blog/types";
import "../styles/blog.css";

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
  readonly posts: readonly BlogPostMeta[];
}

export function BlogIndexView({ posts }: BlogIndexViewProps) {
  useEffect(() => {
    document.title = "Engineering blog · Vapor";
  }, []);

  const visiblePosts = [...posts]
    .filter((post) => post.indexable)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  return (
    <section className="panel t-paper vb-page">
      <div className="vb-shell">
        <header className="vb-masthead">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <span>Engineering</span>
          </div>
          <h1 className="vb-title">How Vapor works</h1>
          <p className="vb-dek">
            Follow a coding session through a quota limit, compare tools for reviewing agent work,
            or try the browser experiments behind Vapor Music.
          </p>
          <div className="vb-meta-bar">
            <div className="vb-meta-group">
              <span>
                {visiblePosts.length}{" "}
                {visiblePosts.length === 1 ? "published essay" : "published essays"}
              </span>
              <span className="vb-meta-sep">·</span>
              <span>Each article includes a Markdown version</span>
            </div>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href="/blog/rss.xml">
                RSS feed
              </a>
              <a className="vb-pill-link" href="/llms.txt">
                /llms.txt
              </a>
            </div>
          </div>
        </header>

        <ol className="vb-index-list">
          {visiblePosts.map((post) => (
            <li key={post.slug} className="vb-index-card">
              <div className="vb-index-card-meta">
                <span className="vb-index-category">{post.category}</span>
                <span className="vb-meta-sep">·</span>
                <time dateTime={post.publishedAt}>{post.publishedAt}</time>
                <span className="vb-meta-sep">·</span>
                <span>{post.readingMinutes} min read</span>
              </div>
              <h2>
                <BlogRouteLink to="/blog/$slug" params={{ slug: post.slug }}>
                  {post.title}
                </BlogRouteLink>
              </h2>
              <p className="vb-index-card-dek">{post.dek}</p>
              {post.highlights.length > 0 && (
                <ul className="vb-highlights" aria-label="Key findings">
                  {post.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
              <div className="vb-index-card-actions">
                <BlogRouteLink
                  to="/blog/$slug"
                  params={{ slug: post.slug }}
                  className="vb-read-link"
                >
                  Read essay
                </BlogRouteLink>
                <a className="vb-pill-link" href={`/blog/${post.slug}.md`}>
                  Raw .md
                </a>
              </div>
            </li>
          ))}
        </ol>

        <VaporSuiteCta
          kicker="Vapor suite"
          title="Try a session on your Mac or Linux host"
          body="Use a subscription you already have. Start with one coding agent and inspect the trail it leaves behind."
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
    <article className="panel t-paper vb-page">
      <div className="vb-shell">
        <header className="vb-masthead">
          <div className="vb-kicker">
            <VaporPlume size={14} />
            <BlogRouteLink to="/blog" className="vb-read-link">
              Engineering
            </BlogRouteLink>
            <span className="vb-meta-sep">·</span>
            <span>{post.category}</span>
          </div>
          <h1 className="vb-title">{post.title}</h1>
          <p className="vb-dek">{post.dek}</p>
          <div className="vb-meta-bar">
            <div className="vb-meta-group">
              <span>{post.review.author}</span>
              <span className="vb-meta-sep">·</span>
              <time dateTime={post.publishedAt}>{post.publishedAt}</time>
              {post.updatedAt && post.updatedAt !== post.publishedAt && (
                <>
                  <span className="vb-meta-sep">·</span>
                  <span>Updated {post.updatedAt}</span>
                </>
              )}
              <span className="vb-meta-sep">·</span>
              <span>{post.readingMinutes} min read</span>
            </div>
            <div className="vb-meta-group">
              <a className="vb-pill-link" href={`/blog/${post.slug}.md`}>
                Raw Markdown (.md)
              </a>
              <BlogRouteLink to="/blog" className="vb-pill-link">
                All essays
              </BlogRouteLink>
            </div>
          </div>
        </header>

        {post.headings.length > 0 && (
          <nav className="vb-toc" aria-label="On this page">
            <span className="vb-toc-label">Contents:</span>
            {post.headings.map((heading) => (
              <a key={heading.id} href={`#${heading.id}`}>
                {heading.label}
              </a>
            ))}
          </nav>
        )}

        <div className="vb-prose">{post.renderBody()}</div>

        <footer className="vb-provenance" aria-label="Provenance and navigation">
          <div className="vb-provenance-card">
            <p>
              <strong>Provenance:</strong> {reviewNote(post.review)}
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
              <span className="vb-sibling-title">{next.title}</span>
              <span className="vb-sibling-meta">{next.description}</span>
            </a>
            <BlogRouteLink
              to="/blog/$slug"
              params={{ slug: next.article.slug }}
              className="vb-sibling-card"
            >
              <span className="vb-sibling-dir">Related article</span>
              <span className="vb-sibling-title">{next.article.title}</span>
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
