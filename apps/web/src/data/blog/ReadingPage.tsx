// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Build-only. The app replaces this reading view when the router loads.
import { harnessText } from "../../components/HarnessText";
import { isNewsDataset, renderDocMarkdown, VOCAB_SKILL_LEAD, VOCAB_SKILL_SETUP } from "@vaportown/domain";
import news from "../news.generated.json";
import { promptDayLink } from "../prompt-day-links";
import { newsBookmarks } from "../../lib/news-bookmarks";
import { NewsByline } from "../../components/NewsByline";
import { buildMarketingMarkdownDocs, renderForumOverviewBody } from "../marketing-markdown";
import { SETUP } from "../guide-setup";
import { MAC_SECTIONS, MAC_TITLE } from "../mac";
import { PRODUCT_COMPARISONS } from "../product-comparisons";
import { VLINT_DOC_PAGES, VLINT_TITLE, VLINT_OVERVIEW, VLINT_SECTIONS, renderVlintSections, vlintHeadingIds } from "../vlint-docs";
import { CompareTable } from "../../components/CompareTable";
import { COMPARE_INDEX_TITLE, COMPARISON_GROUPS } from "../compare-groups";
import { FORUM_THREADS, renderForumThreadMarkdown } from "../forum-threads";
import { TEMPLATE_PAGES, formatTemplatePageMarkdown } from "../templates";
import { MarkdownView } from "../../components/MarkdownView";
import { COMPARE_PAGES, renderComparisonMarkdown } from "../comparisons";
import { DOC_PAGES, SITE_META } from "../docs";
import { ROUTE_PAGE_META } from "../route-meta";
import { PRIVACY_DESCRIPTION, PRIVACY_SECTIONS, PRIVACY_TITLE, renderPrivacyMarkdown } from "../privacy";
import { CHOICE_GUIDES, formatChoiceMarkdown } from "../model-guides";
import { SUBSCRIPTION_PAGES, subscriptionGuideBody } from "../subscription-limits";
import { MODEL_PAGES, formatModelPageMarkdown, formatModelsIndexMarkdown } from "../models";
import { COMPARISON_SNAPSHOT_DATE, MODELS_INDEX_LEAD, MODELS_INDEX_TITLE } from "../model-comparison";
import { TOOL_DIRECTORY_LEAD, TOOL_DIRECTORY_TITLE, TOOL_PAGES, renderToolMarkdown } from "../tools/catalog";
import { reviewNote } from "./provenance";
import type { BlogPostDocument } from "./types";

interface ReadingPageProps {
  readonly path: string;
  readonly download?: string;
  readonly posts: readonly BlogPostDocument[];
}

function newsByPath(data: unknown) {
  if (!isNewsDataset(data)) throw new Error("Invalid News archive for static pages");
  return new Map(data.topics.map(topic => ["/news/" + topic.slug, topic]));
}

const newsTopics = newsByPath(news);

// The download has a canonical URL and other metadata before the body. Keep
// those in the page head. Fail the build if the download format changes.
function afterHeader(markdown: string, delimiter: string) {
  const at = markdown.indexOf(delimiter);
  if (at < 0) throw new Error("Missing page body in " + markdown.split("\n")[0]);
  return markdown.slice(at + delimiter.length).trimStart();
}

function downloadArticle(path: string, markdown: string) {
  const source = path === "/vocab/skill" ? afterHeader(markdown, "\n---\n") : markdown;
  const header = /^# ([^\n]+)\n\n(?:> ([^\n]+)\n\n)?/.exec(source);
  if (!header?.[1]) throw new Error("Missing download title for " + path);
  let body = source.slice(header[0].length);
  if (path === "/buildlog") {
    // Keep the archive on the same origin in previews and on the mirror.
    body = body.replace("](https://vapor.town/prompts)", "](/prompts)");
    // A link to a day should land on the same date with or without the interactive charts.
    const headings = new Map<string, string>();
    body = body.replace(/^### (Day \d+ \((\d{4}-\d{2}-\d{2})\))$/gm, (line, title, date) => {
      headings.set(title, "day-" + date);
      const excerpts = promptDayLink(date);
      return excerpts ? line + "\n\n[" + excerpts.label + "](" + excerpts.href + ")" : line;
    });
    return { title: header[1], description: header[2], body, headings };
  } else if (path === "/vocab" || path.startsWith("/vocab/")) {
    // Keep the reader in the HTML glossary. Only the downloaded copy
    // needs a link back to its own interactive example.
    body = body.replace(/ · \[Interactive example\]\(https:\/\/vapor\.town\/vocab\/[a-z0-9/-]+\)/g, "")
      .replace(/\]\(https:\/\/vapor\.town(\/vocab(?:\/[a-z0-9-]+){0,2})\.md\)/g, "]($1)");
    if (path === "/vocab/skill") {
      body = [
        "[Open SKILL.md](/vocab/skill.md) · [Browse the glossary](/vocab)", "",
        "Review the file, then save a copy at the path for your project.", "",
        ...VOCAB_SKILL_SETUP.map(({ name, docs, path }) => "- [" + name + "](" + docs + ") · `" + path + "`"),
        "", "## What the skill asks the agent to do", "", body,
      ].join("\n");
      return { title: header[1], description: VOCAB_SKILL_LEAD, body };
    }
  } else if (path.startsWith("/browser/")) {
    body = afterHeader(body, "\n---\n");
  } else if (["/app", "/news"].includes(path) || path.startsWith("/news/")) {
    body = afterHeader(body, "\n---\n");
    if (path.startsWith("/news/")) {
      const date = /^- Published: (\d{4}-\d{2}-\d{2})/m.exec(source)?.[1];
      if (!date) throw new Error("Missing News publication date on " + path);
      const topic = newsTopics.get(path);
      if (!topic) throw new Error("Missing News section data for " + path);
      return { title: header[1], description: header[2], body, date, sections: newsBookmarks(topic) };
    }
  }
  return { title: header[1], description: header[2], body };
}

interface ReadingArticle {
  readonly title: string;
  readonly description: string | undefined;
  readonly body: string;
  readonly headings?: ReadonlyMap<string, string>;
  readonly readingColumns?: readonly string[];
  readonly sections?: ReturnType<typeof newsBookmarks>;
  readonly date?: string;
  readonly review?: BlogPostDocument["review"];
}

function article(path: string, posts: readonly BlogPostDocument[], download?: string): ReadingArticle {
  if (download !== undefined) return downloadArticle(path, download);
  const guide = path === "/vlint/docs" ? VLINT_DOC_PAGES[0] : VLINT_DOC_PAGES.find((item) => item.path === path);
  if (guide) return {
    title: guide.title,
    description: guide.lead,
    body: renderVlintSections(guide),
    headings: vlintHeadingIds(guide),
  };
  if (path === "/app" || path === "/vlint") {
    // Keep the public fragments usable on the reading page and after the app loads.
    const titles = { "/app": MAC_TITLE, "/vlint": VLINT_TITLE };
    const sections = path === "/app"
      ? { ...MAC_SECTIONS, "ask-your-agent": SETUP.mac.title, compare: PRODUCT_COMPARISONS["/app"].heading }
      : VLINT_SECTIONS;
    const source = buildMarketingMarkdownDocs(SITE_META.url).find((item) => item.routePath === path);
    if (!source) throw new Error("Missing Markdown for " + path);
    return {
      title: titles[path],
      description: path === "/vlint" ? VLINT_OVERVIEW.description : ROUTE_PAGE_META[path]!.description,
      body: afterHeader(source.content, "\n---\n").replaceAll("](" + SITE_META.url + "/", "](/"),
      headings: new Map(Object.entries(sections).map(([id, heading]) => [heading, id])),
    };
  }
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
  if (path === "/privacy") return {
    title: PRIVACY_TITLE,
    description: PRIVACY_DESCRIPTION,
    body: renderPrivacyMarkdown(),
    headings: new Map(PRIVACY_SECTIONS.map(({ heading, id }) => [heading, id])),
  };
  const comparison = COMPARE_PAGES.find((item) => item.path === path);
  if (comparison) return {
    title: comparison.title,
    description: comparison.description,
    date: comparison.reviewedAt,
    readingColumns: comparison.table.columns,
    body: afterHeader(renderComparisonMarkdown(comparison, SITE_META.url), "\n---\n"),
    headings: new Map(comparison.sections.map(({ heading, id }) => [heading, id])),
  };
  if (path === "/models") return {
    title: MODELS_INDEX_TITLE,
    description: MODELS_INDEX_LEAD,
    body: afterHeader(formatModelsIndexMarkdown(SITE_META.url), "\n---\n").replaceAll("](" + SITE_META.url + "/", "](/"),
    date: COMPARISON_SNAPSHOT_DATE,
  };
  const choice = CHOICE_GUIDES.find((item) => item.path === path);
  if (choice) return {
    title: choice.title,
    description: choice.answer,
    body: afterHeader(formatChoiceMarkdown(choice, SITE_META.url), "\n---\n").replaceAll("](" + SITE_META.url + "/", "](/"),
    date: COMPARISON_SNAPSHOT_DATE,
  };
  const subscription = SUBSCRIPTION_PAGES.find((item) => item.path === path);
  if (subscription) return {
    title: subscription.title,
    description: subscription.answer.replace(/\*\*/g, ""),
    body: subscriptionGuideBody(subscription),
    date: subscription.checkedAt,
    headings: new Map(subscription.sections.map(({ heading, id }) => [heading, id])),
  };
  const model = MODEL_PAGES.find((item) => item.path === path);
  if (model) return {
    title: model.title,
    description: model.description,
    body: afterHeader(formatModelPageMarkdown(model, SITE_META.url), "\n---\n"),
    date: model.verifiedAt,
  };
  if (path === "/forum") return {
    title: "Keep project decisions where agents can find them",
    description: ROUTE_PAGE_META[path]!.description,
    body: renderForumOverviewBody(""),
    headings: new Map([["Open the project’s Forum", "open-forum"], ["Troubleshooting examples", "published-threads"]]),
  };
  const thread = FORUM_THREADS.find((item) => item.path === path);
  if (thread) return {
    title: thread.title,
    description: thread.description,
    body: afterHeader(renderForumThreadMarkdown(thread, SITE_META.url), "\n---\n"),
    date: thread.publishedAt,
  };
  const template = TEMPLATE_PAGES.find((item) => item.path === path);
  if (template) return {
    title: template.title,
    description: template.description,
    body: afterHeader(formatTemplatePageMarkdown(template, SITE_META.url), "\n---\n"),
    date: template.reviewedAt,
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
    case "/compare":
      return { title: COMPARE_INDEX_TITLE, items: COMPARE_PAGES };
    case "/templates":
      return { title: "AGENTS.md, CLAUDE.md, and SKILL.md templates", items: TEMPLATE_PAGES };
    case "/tools":
      return { title: TOOL_DIRECTORY_TITLE, items: TOOL_PAGES };
    default:
      return null;
  }
}

export function ReadingPage({ path, posts, download }: ReadingPageProps) {
  const index = listing(path, posts);
  const page = index ? null : article(path, posts, download);
  return (
    <main className="panel t-paper" data-prerendered-route={path}>
      {(path === "/vlint" || path.startsWith("/vlint/docs")) && <link rel="stylesheet" href="/styles/developer-tools.css?v=7d73f5a802ba" precedence="page" />}
      <article className="panel-inner reading-page">
        <nav aria-label="Vapor">
          <a href="/">Vapor</a> · <a href="/blog">Blog</a> · <a href="/docs/getting-started">Docs</a> ·{" "}
          <a href="/compare">Compare</a> · <a href="/tools">Tools</a> · <a href="/models">Models</a> ·{" "}
          {path.startsWith("/vocab/") && <><a href="/vocab">Vocabulary</a> · </>}
          {path.startsWith("/news/") && <><a href="/news">Vapor News</a> · </>}
          {path.startsWith("/browser/") && <><a href="/browser">Vapor Browser</a> · </>}
          <a href={path === "/vlint/docs" ? VLINT_DOC_PAGES[0]!.mdPath : path + ".md"}>Markdown</a>
        </nav>
        {page ? (
          <>
            <h1 id={path === "/vlint" ? "start" : undefined}>{harnessText(page.title)}</h1>
            {newsTopics.has(path) ? <p><NewsByline topic={newsTopics.get(path)!} /></p> :
              page.date && <time dateTime={page.date}>{path.startsWith("/compare/") ? "Reviewed " : ""}{page.date}</time>}
            {page.description && <p>{harnessText(page.description)}</p>}
            {(path.startsWith("/tools/") || path === "/models" || path.startsWith("/models/")) && <p>Enable JavaScript to use the interactive controls.</p>}
            <MarkdownView
              markdown={page.body}
              headingIds={page.headings}
              readingColumns={page.readingColumns}
              sections={page.sections}
              className={path === "/vlint/docs/reference" ? "vlint-reference" : ""}
            />
            {page.review && (
              <footer className="vb-provenance" data-type="reading">
                <strong data-type="ui">Provenance:</strong> {harnessText(reviewNote(page.review))}
              </footer>
            )}
          </>
        ) : index && (
          <>
            <h1>{harnessText(index.title)}</h1>
            {path === "/tools" && <p>{TOOL_DIRECTORY_LEAD}</p>}
            {path === "/blog" && <a href="/blog/rss.xml">RSS feed</a>}
            {path === "/compare" && <>
              <a href="#deep-dives">Skip to all guides</a>
              {COMPARISON_GROUPS.map((group) => (
                <section key={group.id} id={group.id}>
                  <h2>{harnessText(group.title)}</h2>
                  <p>{harnessText(group.scope)}</p>
                  <CompareTable {...group} />
                  <a href={group.article[0]}>{harnessText(group.article[1])}</a>
                </section>
              ))}
              <h2 id="deep-dives">All comparisons</h2>
            </>}
            {index.items.map((item) => (
              <section key={item.path}>
                <h2><a href={item.path}>{harnessText(item.title)}</a></h2>
                <p>{harnessText(item.description)}</p>
              </section>
            ))}
          </>
        )}
      </article>
    </main>
  );
}
