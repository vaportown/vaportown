// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Build-only. The app replaces this reading view when the router loads.
import { renderDocMarkdown } from "@vaportown/domain";
import { MarkdownView } from "../../components/MarkdownView";
import { COMPARE_PAGES, renderComparisonMarkdown } from "../comparisons";
import { DOC_PAGES, SITE_META } from "../docs";
import { MODEL_PAGES, formatModelPageMarkdown } from "../models";
import { TOOL_PAGES, renderToolMarkdown } from "../tools/catalog";
import type { BlogPostDocument } from "./types";

interface ReadingPageProps {
  readonly path: string;
  readonly posts: readonly BlogPostDocument[];
}

// The download has a canonical URL and other metadata before the body. Keep
// those in the page head. Fail the build if the download format changes.
function afterHeader(markdown: string, delimiter: string) {
  const at = markdown.indexOf(delimiter);
  if (at < 0) throw new Error("Missing page body in " + markdown.split("\n")[0]);
  return markdown.slice(at + delimiter.length).trimStart();
}

function article(path: string, posts: readonly BlogPostDocument[]) {
  const post = posts.find((item) => "/blog/" + item.slug === path);
  if (post) return {
    title: post.title,
    description: post.dek,
    body: post.markdownBody,
    headings: new Map(post.headings.map(({ label, id }) => [label, id])),
    date: post.publishedAt,
  };
  const doc = DOC_PAGES.find((item) => item.path === path);
  if (doc) return {
    title: doc.title,
    description: doc.description,
    body: afterHeader(renderDocMarkdown(doc, SITE_META), `- Section: ${doc.group}\n`),
    headings: new Map(doc.sections.map(({ heading, id }) => [heading, id])),
  };
  const comparison = COMPARE_PAGES.find((item) => item.path === path);
  if (comparison) return {
    title: comparison.title,
    description: comparison.description,
    body: afterHeader(renderComparisonMarkdown(comparison, SITE_META.url), "\n---\n"),
    headings: new Map(comparison.sections.map(({ heading, id }) => [heading, id])),
  };
  const model = MODEL_PAGES.find((item) => item.path === path);
  if (model) return {
    title: model.title,
    description: model.description,
    body: afterHeader(formatModelPageMarkdown(model, SITE_META.url), "\n---\n"),
    date: model.verifiedAt,
  };
  const tool = TOOL_PAGES.find((item) => item.path === path);
  if (tool) return {
    title: tool.title,
    description: tool.description,
    body: afterHeader(renderToolMarkdown(tool, SITE_META.url), "\n---\n"),
  };
  throw new Error("No reading view for " + path);
}

export function ReadingPage({ path, posts }: ReadingPageProps) {
  const page = path === "/blog" ? null : article(path, posts);
  return (
    <main className="panel t-paper" data-prerendered-route={path}>
      <article className="panel-inner reading-page">
        <nav aria-label="Vapor">
          <a href="/">Vapor</a> · <a href="/blog">Blog</a> · <a href="/docs/getting-started">Docs</a> ·{" "}
          <a href="/compare">Compare</a> · <a href="/tools">Tools</a> · <a href={path + ".md"}>Markdown</a>
        </nav>
        {page ? (
          <>
            <h1>{page.title}</h1>
            {page.date && <time dateTime={page.date}>{page.date}</time>}
            <p>{page.description}</p>
            {(path.startsWith("/tools/") || path.startsWith("/models/")) && <p>Enable JavaScript to use the interactive controls.</p>}
            <MarkdownView markdown={page.body} headingIds={page.headings} />
          </>
        ) : (
          <>
            <h1>Systems engineering behind coding agents</h1>
            <a href="/blog/rss.xml">RSS feed</a>
            {posts.filter((post) => post.indexable).map((post) => (
              <section key={post.slug}>
                <h2><a href={"/blog/" + post.slug}>{post.title}</a></h2>
                <p>{post.dek}</p>
              </section>
            ))}
          </>
        )}
      </article>
    </main>
  );
}
