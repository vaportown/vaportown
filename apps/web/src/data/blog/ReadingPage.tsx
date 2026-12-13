// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Build-only. The app replaces this reading view when the router loads.
import { renderDocMarkdown } from "@vaportown/domain";
import { buildMarketingMarkdownDocs } from "../marketing-markdown";
import { ROUTE_PAGE_META } from "../route-meta";
import { MAC_TITLE, STUDIO_TITLE, SUITE_ITEMS } from "../studio";
import { VLINT_DOC_PAGES, VLINT_TITLE, renderVlintSections } from "../vlint-docs";
import { CompareTable } from "../../components/CompareTable";
import { COMPARISON_GROUPS } from "../compare-groups";
import { formatDirectoryMarkdown } from "../directory-markdown";
import { FORUM_THREADS, renderForumThreadMarkdown } from "../forum-threads";
import { TEMPLATE_PAGES, formatTemplatePageMarkdown } from "../templates";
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
  const guide = path === "/vlint/docs" ? VLINT_DOC_PAGES[0] : VLINT_DOC_PAGES.find((item) => item.path === path);
  if (guide) return {
    title: guide.title,
    description: guide.lead,
    body: renderVlintSections(guide),
    headings: new Map(guide.sections.map(({ heading, id }) => [heading, id])),
  };
  if (path === "/app" || path === "/studio" || path === "/vlint") {
    // Keep the public fragments usable on the reading page and after the app loads.
    const titles = { "/app": MAC_TITLE, "/studio": STUDIO_TITLE, "/vlint": VLINT_TITLE };
    const headings: Record<string, string> = path === "/app" ? {
      "Find the session that needs you": "tour",
      "Follow a Mission across sessions": "missions",
      "Reply from iPhone": "ios",
      "Choose a Rex window": "routing",
      "Install on a new Mac": "install",
    } : path === "/studio" ? {
      "Where to start": "apps",
      "What each tool does": "suite",
      ...Object.fromEntries(SUITE_ITEMS.map((item) => [item.name, item.id])),
    } : {
      "Where did the cents go?": "receipt",
      "What the 27 findings mean": "findings",
      "Which test would catch the mistake?": "compare",
      "Guides, recipes, and CLI reference": "docs",
    };
    const source = buildMarketingMarkdownDocs(SITE_META.url).find((item) => item.routePath === path);
    if (!source) throw new Error("Missing Markdown for " + path);
    return {
      title: titles[path],
      description: ROUTE_PAGE_META[path]!.description,
      body: afterHeader(source.content, "\n---\n").replaceAll("](" + SITE_META.url + "/", "](/"),
      headings: new Map(Object.entries(headings)),
    };
  }
  if (path === "/directory") return {
    title: "Vapor site directory",
    description: "Find a guide, a comparison, or a tool. Each entry links to the page and its Markdown version.",
    body: afterHeader(formatDirectoryMarkdown(""), "\n---\n"),
  };
  const thread = FORUM_THREADS.find((item) => item.path === path);
  if (thread) return {
    title: thread.title,
    description: thread.description,
    date: thread.publishedAt,
    body: afterHeader(renderForumThreadMarkdown(thread, SITE_META.url), "\n---\n"),
  };
  const template = TEMPLATE_PAGES.find((item) => item.path === path);
  if (template) return {
    title: template.title,
    description: template.description,
    date: template.reviewedAt,
    body: afterHeader(formatTemplatePageMarkdown(template, SITE_META.url), "\n---\n"),
  };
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
        title: "How Vapor works",
        items: posts.filter((post) => post.indexable).map((post) => ({
          path: "/blog/" + post.slug, title: post.title, description: post.dek,
        })),
      };
    case "/templates":
      return { title: "AGENTS.md, CLAUDE.md, and SKILL.md templates", items: TEMPLATE_PAGES };
    case "/forum":
      return { title: "Keep project decisions where agents can find them", items: FORUM_THREADS };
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
          <a href={path === "/vlint/docs" ? VLINT_DOC_PAGES[0]!.mdPath : path + ".md"}>Markdown</a>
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
            {path === "/compare" && <>
              {COMPARISON_GROUPS.map((group) => (
                <section key={group.id} id={group.id}>
                  <h2>{group.title}</h2>
                  <p>{group.scope}</p>
                  <CompareTable {...group} />
                  <a href={group.article[0]}>{group.article[1]}</a>
                </section>
              ))}
              <h2 id="deep-dives">All comparisons</h2>
            </>}
            {path === "/forum" && <>
              <p id="open-forum">Open Forum on your host in Vapor for Mac, or press 3 in <code>vapor tui</code> to read project threads. The questions below are examples.</p>
              <h2 id="published-threads">Troubleshooting examples</h2>
            </>}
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
