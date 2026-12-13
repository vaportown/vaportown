// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Build-only. The app replaces this reading view when the router loads.
import { renderDocMarkdown } from "@vaportown/domain";
import { MarkdownView } from "../../components/MarkdownView";
import { COMPARE_PAGES, renderComparisonMarkdown } from "../comparisons";
import { DOC_PAGES, SITE_META } from "../docs";
import { MODEL_PAGES, formatModelPageMarkdown } from "../models";
import { TOOL_PAGES, renderToolMarkdown } from "../tools/catalog";
import { reviewNote } from "./provenance";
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
    review: post.review,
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

function listing(path: string, posts: readonly BlogPostDocument[]) {
  switch (path) {
    case "/blog":
      return {
        title: "Systems engineering behind coding agents",
        items: posts.filter((post) => post.indexable).map((post) => ({
          path: "/blog/" + post.slug, title: post.title, description: post.dek,
        })),
      };
    case "/compare":
      return { title: "Where Vapor fits in your coding agent stack", items: COMPARE_PAGES };
    case "/tools":
      return { title: "Calculators for coding agent token costs, quotas, and context", items: TOOL_PAGES };
    case "/models":
      return { title: "Coding model API rates and subscription break-even reference", items: MODEL_PAGES };
    default:
      return null;
  }
}

export function ReadingPage({ path, posts }: ReadingPageProps) {
  const index = listing(path, posts);
  const page = index ? null : article(path, posts);
  return (
    <main className="panel t-paper" data-prerendered-route={path}>
      <article className="panel-inner reading-page">
        <nav aria-label="Vapor">
          <a href="/">Vapor</a> · <a href="/blog">Blog</a> · <a href="/docs/getting-started">Docs</a> ·{" "}
          <a href="/compare">Compare</a> · <a href="/tools">Tools</a> · <a href="/models">Models</a> ·{" "}
          <a href={path + ".md"}>Markdown</a>
        </nav>
        {page ? (
          <>
            <h1>{page.title}</h1>
            {page.date && <time dateTime={page.date}>{page.date}</time>}
            <p>{page.description}</p>
            {(path.startsWith("/tools/") || path.startsWith("/models/")) && <p>Enable JavaScript to use the interactive controls.</p>}
            <MarkdownView markdown={page.body} headingIds={page.headings} />
            {page.review && (
              <footer className="vb-provenance">
                <strong>Provenance:</strong> {reviewNote(page.review)}
              </footer>
            )}
          </>
        ) : index && (
          <>
            <h1>{index.title}</h1>
            {path === "/blog" && <a href="/blog/rss.xml">RSS feed</a>}
            {index.items.map((item) => (
              <section key={item.path}>
                <h2><a href={item.path}>{item.title}</a></h2>
                <p>{item.description}</p>
              </section>
            ))}
          </>
        )}
      </article>
    </main>
  );
}
