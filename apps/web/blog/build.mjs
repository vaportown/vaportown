// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { strToU8, zipSync } from "fflate";
import sharp from "sharp";
import { renderLandingRouteHtml } from "./landing-prerender.mjs";
import { writeNewsCards } from "./news-cards.mjs";

const require = createRequire(import.meta.url);

const blogDir = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(blogDir, "..");
const publicDir = path.join(webRoot, "public");
const publicBlogDir = path.join(publicDir, "blog");
const publicDocsDir = path.join(publicDir, "docs");
const publicToolsDir = path.join(publicDir, "tools");
const publicModelsDir = path.join(publicDir, "models");
const publicTemplatesDir = path.join(publicDir, "templates");
const publicCompareDir = path.join(publicDir, "compare");
const publicForumDir = path.join(publicDir, "forum");
const publicVlintDir = path.join(publicDir, "vlint");
const publicVlintDocsDir = path.join(publicVlintDir, "docs");
const publicVocabDir = path.join(publicDir, "vocab");
const publicVocabCompareDir = path.join(publicVocabDir, "compare");
const publicVocabDefectsDir = path.join(publicVocabDir, "defects");
const publicVocabOgDir = path.join(publicVocabDir, "og");
const distClientDir = path.join(webRoot, "dist", "client");
const CANONICAL_ORIGIN = "https://vapor.town";
const { marked } = require("marked");
const { monthly } = require("../../../config/public-plans.json");

function renderMarkdownAsFeedHtml(markdownBody) {
  return String(marked.parse(String(markdownBody ?? ""), { async: false })).trim();
}

function escapeCdata(value) {
  return String(value).replaceAll("]]>", "]]]]><![CDATA[>");
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeHtmlAttr(value) {
  return escapeXml(value);
}

function serializeJsonLd(payload) {
  return JSON.stringify(payload).replaceAll("<", "\\u003c");
}

export async function loadBlogBundle() {
  const entry = path.join(webRoot, "src", "data", "blog", "build-entry.ts");
  const bundled = await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    jsx: "automatic",
    // Pre-render the synth lab with the same entry as the browser. The Node
    // entry also loads the optional recording tools through import.meta.url.
    plugins: [{
      name: "music-browser-entry",
      setup(builder) {
        const root = path.dirname(require.resolve("vapor-music/package.json"));
        builder.onResolve({ filter: /^vapor-music$/ }, () => ({ path: path.join(root, "index.mjs") }));
      },
    }],
    external: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "@tanstack/react-router",
      "shiki",
      "marked",
    ],
  });
  const mod = { exports: {} };
  const fn = new Function(
    "module",
    "exports",
    "require",
    bundled.outputFiles[0].text,
  );
  fn(mod, mod.exports, require);
  return mod.exports;
}

function formatPostMarkdown(post, reviewNote) {
  const header = [
    `# ${post.title}`,
    "",
    `> ${post.dek}`,
    "",
    `- **Category:** ${post.category}`,
    `- **Published:** ${post.publishedAt}`,
    `- **Reading time:** ${post.readingMinutes} min`,
    `- **Canonical URL:** ${CANONICAL_ORIGIN}/blog/${post.slug}`,
    `- **Provenance:** ${reviewNote(post.review)}`,
    "",
    "---",
    "",
  ].join("\n");
  return `${header}${post.markdownBody.trim()}\n`;
}

function formatRssXml(posts, selfPath = "/blog/rss.xml") {
  const indexable = posts.filter((p) => p.indexable);
  const items = indexable
    .map((post) => {
      const pubDate = new Date(`${post.publishedAt}T12:00:00Z`).toUTCString();
      const url = `${CANONICAL_ORIGIN}/blog/${post.slug}`;
      const htmlContent = renderMarkdownAsFeedHtml(post.markdownBody);
      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <category>${escapeXml(post.category)}</category>`,
        `      <description>${escapeXml(post.dek)}</description>`,
        `      <content:encoded><![CDATA[${escapeCdata(htmlContent)}]]></content:encoded>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    "  <channel>",
    "    <title>Vapor Engineering Blog</title>",
    `    <link>${CANONICAL_ORIGIN}/blog</link>`,
    "    <description>Follow a code review through a quota limit, check a guide against a release, or try a Web Audio example.</description>",
    "    <language>en-us</language>",
    `    <atom:link href="${CANONICAL_ORIGIN}${selfPath}" rel="self" type="application/rss+xml" />`,
    items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

function formatAtomXml(posts) {
  const indexable = posts.filter((p) => p.indexable);
  const latestDate = indexable
    .map((p) => p.updatedAt ?? p.publishedAt)
    .sort()
    .at(-1) ?? "2026-12-07";
  const feedUpdated = `${latestDate}T12:00:00Z`;
  const entries = indexable
    .map((post) => {
      const url = `${CANONICAL_ORIGIN}/blog/${post.slug}`;
      const published = `${post.publishedAt}T12:00:00Z`;
      const updated = `${post.updatedAt ?? post.publishedAt}T12:00:00Z`;
      const htmlContent = renderMarkdownAsFeedHtml(post.markdownBody);
      return [
        "  <entry>",
        `    <title>${escapeXml(post.title)}</title>`,
        `    <link href="${escapeXml(url)}" rel="alternate" type="text/html" />`,
        `    <link href="${escapeXml(url)}.md" rel="alternate" type="text/markdown" />`,
        `    <id>${escapeXml(url)}</id>`,
        `    <published>${escapeXml(published)}</published>`,
        `    <updated>${escapeXml(updated)}</updated>`,
        `    <category term="${escapeXml(post.category)}" />`,
        "    <author>",
        `      <name>${escapeXml(post.review?.author ?? "Vapor Engineering")}</name>`,
        `      <uri>${CANONICAL_ORIGIN}</uri>`,
        "    </author>",
        `    <summary>${escapeXml(post.dek)}</summary>`,
        `    <content type="html"><![CDATA[${escapeCdata(htmlContent)}]]></content>`,
        "  </entry>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    "  <title>Vapor Engineering Blog</title>",
    "  <subtitle>Follow a code review through a quota limit, check a guide against a release, or try a Web Audio example.</subtitle>",
    `  <link href="${CANONICAL_ORIGIN}/blog/atom.xml" rel="self" type="application/atom+xml" />`,
    `  <link href="${CANONICAL_ORIGIN}/blog" rel="alternate" type="text/html" />`,
    `  <id>${CANONICAL_ORIGIN}/blog</id>`,
    `  <updated>${escapeXml(feedUpdated)}</updated>`,
    entries,
    "</feed>",
    "",
  ].join("\n");
}

function formatRobotsTxt(origin) {
  const base = origin.replace(/\/+$/, "");
  const crawlers = [
    "*",
    "GPTBot",
    "OAI-SearchBot",
    "ChatGPT-User",
    "ClaudeBot",
    "Claude-SearchBot",
    "Claude-User",
    "PerplexityBot",
    "Perplexity-User",
    "Google-Extended",
    "Applebot-Extended",
    "Amazonbot",
    "DuckAssistBot",
  ];
  const blocks = crawlers.map((ua) =>
    [
      `User-agent: ${ua}`,
      ...(ua === "*"
        ? ["Content-Signal: search=yes, ai-input=yes, ai-train=yes"]
        : []),
      "Allow: /",
      "Allow: /api/trail/badge.svg",
      "Allow: /api/agents-md/badge.svg",
      "Disallow: /api/",
      "Disallow: /auth",
      "Disallow: /account",
      "Disallow: /device",
      "Disallow: /lab",
      "",
    ].join("\n"),
  );
  return [
    "# Vapor robots.txt and AI search indexing policy",
    "# Machine-readable index: /llms.txt and /llms-full.txt",
    "",
    ...blocks,
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

function buildOrgPublisher() {
  return {
    "@type": "Organization",
    "@id": `${CANONICAL_ORIGIN}/#organization`,
    name: "Vapor",
    url: CANONICAL_ORIGIN,
    logo: {
      "@type": "ImageObject",
      url: `${CANONICAL_ORIGIN}/brand/vapor-mark-tile.svg`,
    },
    sameAs: ["https://github.com/vaportown"],
  };
}

function buildBreadcrumbs(items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function resourceList(entries) {
  return {
    "@type": "ItemList",
    itemListOrder: "https://schema.org/ItemListUnordered",
    numberOfItems: entries.length,
    itemListElement: entries.map(({ path, title }, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: title,
      url: CANONICAL_ORIGIN + path,
    })),
  };
}

function buildRouteJsonLd(routePath, meta, bundle) {
  const org = buildOrgPublisher();
  const fullUrl = meta.canonicalUrl;
  const offers = [
    {
      "@type": "Offer",
      name: "Vapor Free (Local)",
      price: "0",
      priceCurrency: "USD",
      url: `${CANONICAL_ORIGIN}/download`,
    },
    {
      "@type": "Offer",
      name: "Vapor Pro (monthly)",
      price: String(monthly.amountCents / 100),
      priceCurrency: monthly.currency.toUpperCase(),
      url: `${CANONICAL_ORIGIN}/pricing`,
    },
  ];

  if (routePath === "/") {
    return {
      "@context": "https://schema.org",
      "@graph": [
        org,
        {
          "@type": "WebSite",
          "@id": `${CANONICAL_ORIGIN}/#website`,
          name: "Vapor",
          url: CANONICAL_ORIGIN,
          description: meta.description,
          publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
        },
        {
          "@type": "SoftwareApplication",
          "@id": `${CANONICAL_ORIGIN}/#software`,
          name: "Vapor",
          applicationCategory: "DeveloperApplication",
          operatingSystem: "macOS 14+, Linux",
          description: meta.description,
          url: CANONICAL_ORIGIN,
          downloadUrl: `${CANONICAL_ORIGIN}/download`,
          license: "https://github.com/vaportown/vapor/blob/main/LICENSE",
          publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
          offers,
        },
      ],
    };
  }

  const workflow = bundle.WORKFLOWS.find(item => bundle.workflowPath(item) === routePath);
  const crumbName = workflow?.title ?? meta.title.replace(/ (?:·|\|) Vapor$/, "");
  const breadcrumbs = buildBreadcrumbs([
    { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
    ...(workflow ? [{ name: "Workflows", url: CANONICAL_ORIGIN + "/workflows" }] : []),
    { name: crumbName, url: fullUrl },
  ]);

  if (routePath === "/vlint") {
    const faqs = bundle.VLINT_FAQ_ITEMS;
    return {
      "@context": "https://schema.org",
      "@graph": [
        org,
        breadcrumbs,
        {
          "@type": "SoftwareApplication",
          name: "vlint",
          applicationCategory: "DeveloperApplication",
          applicationSubCategory: "Visual Linter",
          operatingSystem: "macOS, Linux",
          description: meta.description,
          url: fullUrl,
          isBasedOn: { "@type": "SoftwareSourceCode", codeRepository: "https://github.com/vaportown/vlint" },
          license: "https://github.com/vaportown/vlint/blob/main/LICENSE",
          publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
          offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "USD",
            url: fullUrl,
          },
        },
        ...(faqs.length > 0
          ? [
              {
                "@type": "FAQPage",
                mainEntity: faqs.map((item) => ({
                  "@type": "Question",
                  name: item.q,
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: item.a,
                  },
                })),
              },
            ]
          : []),
      ],
    };
  }

  if (routePath === "/harness" || routePath === "/app" || routePath === "/browser") {
    const alternatives = bundle.PRODUCT_COMPARISONS[routePath];
    const appSpec =
      routePath === "/harness"
        ? {
            name: "Vapor CLI",
            os: "macOS 14+ (Apple silicon), Linux (x86_64, ARM64)",
            repo: "https://github.com/vaportown/vapor",
          }
        : routePath === "/app"
          ? {
              name: "Vapor for Mac and iOS",
              os: "macOS 14+ (Apple silicon), iOS",
              repo: "https://github.com/vaportown/vapor-mac",
            }
          : {
              name: "Vapor Browser",
              os: "macOS 14+ (Apple silicon)",
              repo: "https://github.com/vaportown/vapor-browser",
            };
    return {
      "@context": "https://schema.org",
      "@graph": [
        org,
        breadcrumbs,
        {
          "@type": "WebPage",
          "@id": fullUrl,
          name: meta.title,
          url: fullUrl,
          description: meta.description,
          mainEntity: { "@id": fullUrl + "#software" },
          relatedLink: CANONICAL_ORIGIN + alternatives.href,
          citation: alternatives.questions.map(item => item.url),
        },
        {
          "@type": "SoftwareApplication",
          "@id": fullUrl + "#software",
          name: appSpec.name,
          applicationCategory: "DeveloperApplication",
          operatingSystem: appSpec.os,
          description: meta.description,
          url: fullUrl,
          downloadUrl: `${CANONICAL_ORIGIN}/download`,
          isBasedOn: { "@type": "SoftwareSourceCode", codeRepository: appSpec.repo },
          publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
          offers: [offers[0]],
        },
      ],
    };
  }

  if (routePath === "/buildlog" || routePath === "/prompts") {
    return {
      "@context": "https://schema.org",
      "@graph": [
        org,
        breadcrumbs,
        {
          "@type": "TechArticle",
          headline: crumbName,
          description: meta.description,
          url: fullUrl,
          image: meta.imageUrl,
          author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
          publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
          mainEntityOfPage: fullUrl,
        },
      ],
    };
  }

  if (routePath === "/blog") {
    return {
      "@context": "https://schema.org",
      "@graph": [
        org,
        breadcrumbs,
        {
          "@type": "Blog",
          name: "Vapor Engineering Blog",
          description: meta.description,
          url: fullUrl,
          publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
        },
      ],
    };
  }

  if (routePath === "/vocab") {
    const terms = bundle.VOCAB_TERMS;
    return {
      "@context": "https://schema.org",
      "@graph": [
        org,
        breadcrumbs,
        {
          "@type": "DefinedTermSet",
          "@id": `${CANONICAL_ORIGIN}/vocab#definedtermset`,
          name: "UI design glossary",
          description: meta.description,
          url: fullUrl,
          publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
          hasDefinedTerm: terms.map((t) => ({
            "@type": "DefinedTerm",
            name: t.term,
            termCode: t.slug,
            description: t.summary,
            url: `${CANONICAL_ORIGIN}${t.pillar === "defects" ? `/vocab/defects/${t.slug}` : `/vocab/${t.slug}`}`,
          })),
        },
      ],
    };
  }

  // Use the same entries and titles as the links in the initial HTML.
  const entries = {
    "/compare": bundle.COMPARE_PAGES,
    "/templates": bundle.TEMPLATE_PAGES,
    "/tools": bundle.TOOL_PAGES,
    "/workflows": bundle.WORKFLOWS.map(item => ({ title: item.title, path: bundle.workflowPath(item) })),
  }[routePath];
  if (routePath === "/directory" || routePath === "/models" || entries) {
    return {
      "@context": "https://schema.org",
      "@graph": [
        org,
        breadcrumbs,
        {
          "@type": "CollectionPage",
          name: crumbName,
          description: meta.description,
          url: fullUrl,
          publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
          ...(entries && { mainEntity: resourceList(entries) }),
          ...(routePath === "/models" && { mainEntity: bundle.modelDatasetJsonLd(CANONICAL_ORIGIN) }),
        },
      ],
    };
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      org,
      {
        "@type": "WebSite",
        "@id": `${CANONICAL_ORIGIN}/#website`,
        name: "Vapor",
        url: CANONICAL_ORIGIN,
        publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      },
      breadcrumbs,
      {
        "@type": "WebPage",
        name: crumbName,
        description: meta.description,
        url: fullUrl,
        isPartOf: { "@id": `${CANONICAL_ORIGIN}/#website` },
      },
    ],
  };
}

function buildBlogPostJsonLd(post, imageUrl, datasets = []) {
  const fullUrl = `${CANONICAL_ORIGIN}/blog/${post.slug}`;
  const graph = [
    buildOrgPublisher(),
    buildBreadcrumbs([
      { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
      { name: "Engineering Blog", url: `${CANONICAL_ORIGIN}/blog` },
      { name: post.title, url: fullUrl },
    ]),
    {
      "@type": "TechArticle",
      headline: post.title,
      description: post.dek,
      articleSection: post.category,
      datePublished: post.publishedAt,
      dateModified: post.updatedAt ?? post.publishedAt,
      url: fullUrl,
      image: imageUrl,
      author: {
        "@type": "Organization",
        name: post.review.author,
        url: CANONICAL_ORIGIN,
      },
      publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      mainEntityOfPage: fullUrl,
      ...(datasets.length > 0 && { isBasedOn: datasets.map((set) => ({ "@id": set["@id"] })) }),
    },
    ...datasets,
  ];
  if (Array.isArray(post.faqs) && post.faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: post.faqs.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    });
  }
  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

function buildDocJsonLd(doc, imageUrl) {
  const fullUrl = `${CANONICAL_ORIGIN}${doc.path}`;
  const graph = [
    buildOrgPublisher(),
    buildBreadcrumbs([
      { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
      { name: "Documentation", url: `${CANONICAL_ORIGIN}/docs/getting-started` },
      { name: doc.title, url: fullUrl },
    ]),
    {
      "@type": "TechArticle",
      headline: doc.title,
      description: doc.description,
      articleSection: doc.group,
      url: fullUrl,
      image: imageUrl,
      author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      mainEntityOfPage: fullUrl,
    },
  ];

  if (doc.slug === "faq" && Array.isArray(doc.sections)) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: doc.sections.map((section) => ({
        "@type": "Question",
        name: section.heading,
        acceptedAnswer: {
          "@type": "Answer",
          // Docs strings mark code with backticks; structured data wants plain text.
          text: section.paragraphs.join(" ").replaceAll("`", ""),
        },
      })),
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

function buildToolJsonLd(tool, imageUrl) {
  const fullUrl = `${CANONICAL_ORIGIN}${tool.path}`;
  const graph = [
    buildOrgPublisher(),
    buildBreadcrumbs([
      { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
      { name: "Interactive Tools", url: `${CANONICAL_ORIGIN}/tools` },
      { name: tool.title, url: fullUrl },
    ]),
    {
      "@type": "WebApplication",
      name: tool.title,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "All",
      description: tool.description,
      url: fullUrl,
      image: imageUrl,
      publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
    },
  ];
  if (Array.isArray(tool.faqs) && tool.faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: tool.faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.answer.replace(/`([^`]+)`/g, "$1"),
        },
      })),
    });
  }
  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

function buildComparisonJsonLd(cmp, imageUrl) {
  const fullUrl = `${CANONICAL_ORIGIN}${cmp.path}`;
  const graph = [
    buildOrgPublisher(),
    buildBreadcrumbs([
      { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
      { name: "Compare", url: `${CANONICAL_ORIGIN}/compare` },
      { name: cmp.title, url: fullUrl },
    ]),
    {
      "@type": "TechArticle",
      headline: cmp.title,
      description: cmp.description,
      articleSection: cmp.category,
      url: fullUrl,
      image: imageUrl,
      author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      mainEntityOfPage: { "@type": "WebPage", "@id": fullUrl, url: fullUrl, lastReviewed: cmp.reviewedAt },
    },
  ];
  if (Array.isArray(cmp.faqs) && cmp.faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: cmp.faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.answer,
        },
      })),
    });
  }
  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

function buildBrowserSiteJsonLd(page, questions, imageUrl) {
  const fullUrl = `${CANONICAL_ORIGIN}${page.path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      buildOrgPublisher(),
      buildBreadcrumbs([
        { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
        { name: "Vapor Browser", url: `${CANONICAL_ORIGIN}/browser` },
        { name: page.name, url: fullUrl },
      ]),
      {
        "@type": "TechArticle",
        headline: page.title,
        description: page.description,
        url: fullUrl,
        image: imageUrl,
        author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
        publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
        about: { "@type": "SoftwareApplication", name: "Vapor Browser", operatingSystem: "macOS 14 or later", applicationCategory: "DeveloperApplication", url: `${CANONICAL_ORIGIN}/browser` },
        mainEntityOfPage: { "@type": "WebPage", "@id": fullUrl, url: fullUrl },
      },
      {
        "@type": "FAQPage",
        mainEntity: questions.map((f) => ({
          "@type": "Question",
          name: f.question,
          acceptedAnswer: { "@type": "Answer", text: f.answer },
        })),
      },
    ],
  };
}

function buildForumThreadJsonLd(thread, imageUrl) {
  const fullUrl = `${CANONICAL_ORIGIN}${thread.path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      buildOrgPublisher(),
      buildBreadcrumbs([
        { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
        { name: "Vapor Forum", url: `${CANONICAL_ORIGIN}/forum` },
        { name: thread.title, url: fullUrl },
      ]),
      {
        "@type": "TechArticle",
        headline: thread.title,
        description: thread.description,
        articleSection: thread.category,
        datePublished: thread.publishedAt,
        dateModified: "2026-12-13",
        url: fullUrl,
        image: imageUrl,
        author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
        publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
        citation: thread.reference.url,
        articleBody: [
          thread.questionHeading, thread.symptom, thread.example, ...thread.steps,
          thread.codeBlock.code, thread.keptDecision,
        ].join("\n\n"),
      },
    ],
  };
}

function buildModelPageJsonLd(model, imageUrl) {
  const fullUrl = `${CANONICAL_ORIGIN}${model.path}`;
  const graph = [
    buildOrgPublisher(),
    buildBreadcrumbs([
      { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
      { name: "Coding models", url: `${CANONICAL_ORIGIN}/models` },
      { name: model.title, url: fullUrl },
    ]),
    ...(model.rateTable ? [{
      "@type": "Dataset",
      name: model.title,
      description: model.description,
      url: fullUrl,
      dateModified: model.verifiedAt,
      creator: { "@id": `${CANONICAL_ORIGIN}/#organization` },
    }] : []),
    {
      "@type": "TechArticle",
      ...(model.rows && {
        about: model.rows.map(row => row.name),
        citation: [...model.rows.map(row => row.terminalBenchSourceUrl), model.source[1]],
        isBasedOn: { "@id": `${CANONICAL_ORIGIN}/models#terminal-bench` },
      }),
      headline: model.title,
      description: model.description,
      articleSection: model.category,
      dateModified: model.verifiedAt,
      url: fullUrl,
      image: imageUrl,
      author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      mainEntityOfPage: fullUrl,
    },
  ];
  if (Array.isArray(model.faqs) && model.faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: model.faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.answer,
        },
      })),
    });
  }
  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

function buildSubscriptionGuideJsonLd(guide, imageUrl, bundle) {
  const fullUrl = `${CANONICAL_ORIGIN}${guide.path}`;
  const plain = (text) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\*\*/g, "");
  return {
    "@context": "https://schema.org",
    "@graph": [
      buildOrgPublisher(),
      buildBreadcrumbs([
        { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
        { name: "Coding models", url: `${CANONICAL_ORIGIN}/models` },
        { name: guide.title, url: fullUrl },
      ]),
      {
        "@type": "TechArticle",
        headline: guide.title,
        description: guide.description,
        abstract: plain(guide.answer),
        articleSection: guide.category,
        datePublished: guide.publishedAt,
        dateModified: guide.checkedAt,
        url: fullUrl,
        image: imageUrl,
        author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
        publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
        mainEntityOfPage: fullUrl,
        citation: guide.sources.map(([, href]) => href),
        isBasedOn: bundle.subscriptionDatasetJsonLd(CANONICAL_ORIGIN).map((set) => ({ "@id": set["@id"] })),
      },
      ...bundle.subscriptionDatasetJsonLd(CANONICAL_ORIGIN),
      {
        "@type": "FAQPage",
        mainEntity: guide.faqs.map((f) => ({
          "@type": "Question",
          name: f.question,
          acceptedAnswer: { "@type": "Answer", text: plain(f.answer) },
        })),
      },
    ],
  };
}

function buildTemplatePageJsonLd(tmpl, imageUrl) {
  const fullUrl = `${CANONICAL_ORIGIN}${tmpl.path}`;
  const graph = [
    buildOrgPublisher(),
    buildBreadcrumbs([
      { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
      { name: "Project templates", url: `${CANONICAL_ORIGIN}/templates` },
      { name: tmpl.title, url: fullUrl },
    ]),
    {
      "@type": "SoftwareSourceCode",
      name: tmpl.title,
      description: tmpl.description,
      programmingLanguage: [...new Set(tmpl.files.map((file) => file.lang))],
      url: fullUrl,
      codeSampleType: "snippet",
      author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
    },
    {
      "@type": "TechArticle",
      headline: tmpl.title,
      description: tmpl.description,
      articleSection: tmpl.category,
      dateModified: tmpl.reviewedAt,
      citation: tmpl.reference.url,
      url: fullUrl,
      image: imageUrl,
      author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
      mainEntityOfPage: fullUrl,
    },
  ];
  if (Array.isArray(tmpl.faqs) && tmpl.faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: tmpl.faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.answer,
        },
      })),
    });
  }
  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

const SEO_START_MARKER = "<!-- vapor-seo:start -->";
const SEO_END_MARKER = "<!-- vapor-seo:end -->";

function injectHeadMetadata(baseHtml, meta) {
  const startIdx = baseHtml.indexOf(SEO_START_MARKER);
  const endIdx =
    startIdx === -1 ? -1 : baseHtml.indexOf(SEO_END_MARKER, startIdx);
  if (startIdx === -1 || endIdx === -1) {
    throw new Error(
      "apps/web/index.html is missing <!-- vapor-seo:start --> / <!-- vapor-seo:end --> markers.",
    );
  }

  const imageUrl = meta.imageUrl || `${CANONICAL_ORIGIN}/og/vapor-default.png`;
  const imageAlt =
    meta.imageAlt ||
    "Vapor suite card showing pooled coding agent subscriptions, live pane rotation, and WebKit browser isolation";

  const headTags = [
    `    <title>${escapeXml(meta.title)}</title>`,
    `    <meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `    <link rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    ...(meta.markdownHref === "/news.md" || meta.markdownHref?.startsWith("/news/") ? [
      '    <link rel="alternate" type="application/rss+xml" title="Vapor News" href="/news/rss.xml" />',
    ] : []),
    `    <link rel="alternate" type="application/rss+xml" title="Vapor Engineering Blog (RSS)" href="/blog/rss.xml" />`,
    `    <link rel="alternate" type="application/atom+xml" title="Vapor Engineering Blog (Atom)" href="/blog/atom.xml" />`,
    ...(meta.markdownHref
      ? [
          `    <link rel="alternate" type="text/markdown" title="${escapeHtmlAttr(meta.title)} (Markdown)" href="${escapeHtmlAttr(meta.markdownHref)}" />`,
        ]
      : []),
    `    <meta property="og:site_name" content="Vapor" />`,
    `    <meta property="og:type" content="${escapeHtmlAttr(meta.ogType)}" />`,
    `    <meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `    <meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `    <meta property="og:url" content="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    `    <meta property="og:image" content="${escapeHtmlAttr(imageUrl)}" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta property="og:image:alt" content="${escapeHtmlAttr(imageAlt)}" />`,
    ...(meta.videoUrl
      ? [
          `    <meta property="og:video" content="${escapeHtmlAttr(meta.videoUrl)}" />`,
          `    <meta property="og:video:url" content="${escapeHtmlAttr(meta.videoUrl)}" />`,
          `    <meta property="og:video:secure_url" content="${escapeHtmlAttr(meta.videoUrl)}" />`,
          `    <meta property="og:video:type" content="video/mp4" />`,
          `    <meta property="og:video:width" content="1200" />`,
          `    <meta property="og:video:height" content="630" />`,
        ]
      : []),
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtmlAttr(imageUrl)}" />`,
    `    <meta name="twitter:image:alt" content="${escapeHtmlAttr(imageAlt)}" />`,
  ];
  if (meta.noindex) {
    headTags.push('    <meta name="robots" content="noindex, nofollow" />');
  }
  if (meta.publishedAt) {
    headTags.push(
      `    <meta property="article:published_time" content="${escapeHtmlAttr(meta.publishedAt)}" />`,
    );
  }
  if (meta.modifiedAt) {
    headTags.push(`    <meta property="article:modified_time" content="${escapeHtmlAttr(meta.modifiedAt)}" />`);
  }
  if (meta.jsonLd) {
    headTags.push(
      `    <script type="application/ld+json">${serializeJsonLd(meta.jsonLd)}</script>`,
    );
  }

  return `${baseHtml.slice(0, startIdx)}${SEO_START_MARKER}\n${headTags.join("\n")}\n    ${baseHtml.slice(endIdx)}`;
}

let cachedBundle = null;

export async function prepareBlog() {
  const bundle = await loadBlogBundle();
  const {
    BLOG_POSTS,
    BLOG_NAV_ITEMS,
    COMPARE_PAGES,
    DOC_NAV_ITEMS,
    DOC_PAGES,
    FORUM_THREADS,
    MODEL_PAGES,
    NEWS_NAV_ITEMS,
    VLINT_DOC_PAGES,
    SITE_META,
    TEMPLATE_PAGES,
    TOOL_PAGES,
    VOCAB_COMPARISONS,
    VOCAB_TERMS,
    VOCAB_TERM_MAP,
    blogLastModified,
    blogLlmsSection,
    blogSitemapPaths,
    buildMarketingMarkdownDocs,
    SETUP,
    renderSetupPrompt,
    compareLlmsSection,
    compareSitemapPaths,
    BROWSER_SITE_PAGES,
    browserSitesLlmsSection,
    browserSitesSitemapPaths,
    renderBrowserSiteMarkdown,
    formatModelPageMarkdown,
    CHOICE_GUIDES, formatChoiceMarkdown,
    SUBSCRIPTION_PAGES, formatSubscriptionMarkdown, subscriptionLastModified,
    MODEL_DOWNLOADS, modelDatasetFile, modelLastModified,
    formatTemplatePageMarkdown,
    forumLlmsSection,
    forumSitemapPaths,
    modelsLlmsSection,
    modelsSitemapPaths,
    musicLlmsSection,
    musicSitemapPaths,
    newsLlmsSection,
    NEWS_SITEMAP,
    vlintLlmsSection,
    vlintSitemapPaths,
    portableMarkdown,
    renderComparisonMarkdown,
    renderDocMarkdown,
    renderForumThreadMarkdown,
    renderLlmsTxt,
    renderVlintDocMarkdown,
    renderVlintStandaloneLlmsTxt,
    renderSitemapXml,
    renderToolMarkdown,
    renderVocabComparisonDiagramSvg,
    renderVocabComparisonMarkdown,
    renderVocabDiagramSvg,
    renderVocabIndexMarkdown,
    renderVocabLlmsTxt,
    renderVocabSkillMarkdown,
    renderVocabTermMarkdown,
    suiteLlmsSection,
    SYSTEM_PATHS,
    systemsLlmsSection,
    templatesLlmsSection,
    templatesSitemapPaths,
    toolsLlmsSection,
    toolsSitemapPaths,
    vocabLlmsSection,
    vocabSitemapPaths,
  } = bundle;

  if (BLOG_NAV_ITEMS.length !== BLOG_POSTS.length) {
    throw new Error(
      `BLOG_NAV_ITEMS (${BLOG_NAV_ITEMS.length}) out of sync with BLOG_POSTS (${BLOG_POSTS.length})`,
    );
  }
  for (let i = 0; i < BLOG_POSTS.length; i++) {
    const post = BLOG_POSTS[i];
    const nav = BLOG_NAV_ITEMS[i];
    for (const key of [
      "slug",
      "title",
      "dek",
      "category",
      "publishedAt",
      "readingMinutes",
      "indexable",
    ]) {
      if (post[key] !== nav[key]) {
        throw new Error(
          `Blog manifest mismatch on "${post.slug}" field "${key}": "${nav[key]}" !== "${post[key]}"`,
        );
      }
    }
  }

  cachedBundle = bundle;
  await rm(publicBlogDir, { recursive: true, force: true });
  await mkdir(publicBlogDir, { recursive: true });

  await mkdir(path.join(publicDir, "examples"), { recursive: true });
  await writeFile(path.join(publicDir, "examples", "subscription-usage.json"),
    JSON.stringify(bundle.usageStudy, null, 2) + "\n", "utf8");
  await writeFile(path.join(publicDir, "examples", "harness-windows.json"),
    JSON.stringify(bundle.harnessWindows, null, 2) + "\n", "utf8");
  // Package the exact sample strings. Keep both ZIPs independent of build time.
  for (const [folder, files] of [["documentation-drift", bundle.RELEASE_EXAMPLE], ["vendor-notice", bundle.NOTICE_FILES]]) {
    const archive = Object.fromEntries(Object.entries(files).map(([name, code]) =>
      [folder + "/" + name, strToU8(code + "\n")]));
    await writeFile(path.join(publicDir, "examples", folder + ".zip"),
      zipSync(archive, { level: 0, mtime: new Date(2000, 0, 1) }));
  }

  // Readers can save any page or copy it out of the combined reference.
  // Resolve links against that page before assembling the feeds and index.
  const download = (page, text) => portableMarkdown(text, SITE_META.url + page);
  const portablePosts = BLOG_POSTS.map((post) => ({
    ...post,
    markdownBody: download("/blog/" + post.slug, post.markdownBody),
  }));
  const postMarkdownList = [];
  for (const post of portablePosts) {
    const md = formatPostMarkdown(post, bundle.reviewNote);
    postMarkdownList.push({ post, md });
    await writeFile(path.join(publicBlogDir, `${post.slug}.md`), md, "utf8");
  }
  await writeFile(
    path.join(publicBlogDir, "rss.xml"),
    formatRssXml(portablePosts, "/blog/rss.xml"),
    "utf8",
  );
  await writeFile(
    path.join(publicBlogDir, "feed.xml"),
    formatRssXml(portablePosts, "/blog/feed.xml"),
    "utf8",
  );
  await writeFile(
    path.join(publicBlogDir, "atom.xml"),
    formatAtomXml(portablePosts),
    "utf8",
  );

  await rm(publicDocsDir, { recursive: true, force: true });
  await mkdir(publicDocsDir, { recursive: true });
  const docMarkdownList = [];
  for (const doc of DOC_PAGES) {
    const md = download(doc.path, renderDocMarkdown(doc, SITE_META));
    docMarkdownList.push({ doc, md });
    await writeFile(path.join(publicDocsDir, `${doc.slug}.md`), md, "utf8");
  }

  await rm(publicToolsDir, { recursive: true, force: true });
  await mkdir(publicToolsDir, { recursive: true });
  const toolMarkdownList = [];
  for (const tool of TOOL_PAGES) {
    const md = download(tool.path, renderToolMarkdown(tool, SITE_META.url));
    toolMarkdownList.push({ tool, md });
    await writeFile(path.join(publicToolsDir, `${tool.slug}.md`), md, "utf8");
  }

  await rm(publicCompareDir, { recursive: true, force: true });
  await mkdir(publicCompareDir, { recursive: true });
  const compareMarkdownList = [];
  for (const cmp of COMPARE_PAGES) {
    const md = download(cmp.path, renderComparisonMarkdown(cmp, SITE_META.url));
    compareMarkdownList.push({ cmp, md });
    await writeFile(path.join(publicCompareDir, `${cmp.slug}.md`), md, "utf8");
  }

  const publicBrowserDir = path.join(publicDir, "browser");
  await rm(publicBrowserDir, { recursive: true, force: true });
  await mkdir(publicBrowserDir, { recursive: true });
  const browserSiteMarkdownList = [];
  for (const page of BROWSER_SITE_PAGES) {
    const md = download(page.path, renderBrowserSiteMarkdown(page, SITE_META.url));
    browserSiteMarkdownList.push(md);
    await writeFile(path.join(publicBrowserDir, `${page.slug}.md`), md, "utf8");
  }

  await rm(publicForumDir, { recursive: true, force: true });
  await mkdir(publicForumDir, { recursive: true });
  const forumMarkdownList = [];
  for (const thread of FORUM_THREADS) {
    const md = download(thread.path, renderForumThreadMarkdown(thread, SITE_META.url));
    forumMarkdownList.push({ thread, md });
    await writeFile(path.join(publicForumDir, `${thread.slug}.md`), md, "utf8");
  }

  await rm(publicVlintDir, { recursive: true, force: true });
  await mkdir(publicVlintDocsDir, { recursive: true });
  const vlintDocMarkdownList = [];
  for (const doc of VLINT_DOC_PAGES) {
    const md = download(doc.path, renderVlintDocMarkdown(doc, SITE_META.url));
    vlintDocMarkdownList.push({ doc, md });
    await writeFile(path.join(publicVlintDocsDir, `${doc.slug}.md`), md, "utf8");
  }
  await writeFile(
    path.join(publicVlintDir, "llms.txt"),
    renderVlintStandaloneLlmsTxt(SITE_META.url),
    "utf8",
  );

  await rm(publicModelsDir, { recursive: true, force: true });
  await mkdir(publicModelsDir, { recursive: true });
  for (const file of MODEL_DOWNLOADS) {
    await writeFile(path.join(publicDir, file.path), modelDatasetFile(file.label), "utf8");
  }
  const modelMarkdownList = [];
  for (const model of [...CHOICE_GUIDES, ...MODEL_PAGES]) {
    const format = model.rows ? formatChoiceMarkdown : formatModelPageMarkdown;
    const md = download(model.path, format(model, SITE_META.url));
    modelMarkdownList.push({ model, md });
    await writeFile(path.join(publicModelsDir, `${model.slug}.md`), md, "utf8");
  }
  for (const guide of SUBSCRIPTION_PAGES) {
    const md = download(guide.path, formatSubscriptionMarkdown(guide, SITE_META.url));
    modelMarkdownList.push({ model: guide, md });
    await writeFile(path.join(publicModelsDir, `${guide.slug}.md`), md, "utf8");
  }

  await rm(publicTemplatesDir, { recursive: true, force: true });
  await mkdir(publicTemplatesDir, { recursive: true });
  const templateMarkdownList = [];
  for (const tmpl of TEMPLATE_PAGES) {
    const md = download(tmpl.path, formatTemplatePageMarkdown(tmpl, SITE_META.url));
    templateMarkdownList.push({ tmpl, md });
    await writeFile(path.join(publicTemplatesDir, `${tmpl.slug}.md`), md, "utf8");
  }

  await rm(publicVocabDir, { recursive: true, force: true });
  await mkdir(publicVocabCompareDir, { recursive: true });
  await mkdir(publicVocabDefectsDir, { recursive: true });
  await mkdir(publicVocabOgDir, { recursive: true });

  // The stretch check uses the proportions of a decoded bitmap.
  const diagram =
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#f5ddbe"/>' +
    '<circle cx="200" cy="100" r="76" fill="#973613"/><g font-size="30" fill="#222">' +
    '<text x="8" y="34">A</text><text x="367" y="34">B</text><text x="8" y="188">C</text><text x="367" y="188">D</text></g></svg>';
  await sharp(Buffer.from(diagram)).png().toFile(path.join(publicVocabDir, "aspect-diagram.png"));

  const vocabIndexMd = renderVocabIndexMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, SITE_META.url);
  const vocabSkillMd = renderVocabSkillMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, SITE_META.url);
  const vocabLlmsTxt = renderVocabLlmsTxt(VOCAB_TERMS, VOCAB_COMPARISONS, SITE_META.url);
  await writeFile(path.join(publicDir, "vocab.md"), vocabIndexMd, "utf8");
  await writeFile(path.join(publicVocabDir, "skill.md"), vocabSkillMd, "utf8");
  await writeFile(path.join(publicVocabDir, "llms.txt"), vocabLlmsTxt, "utf8");

  // Keep the SVG reference and serve a 1200 × 630 PNG to link previews.
  const cards = [];
  for (const term of VOCAB_TERMS) {
    const md = renderVocabTermMarkdown(term, SITE_META.url, VOCAB_TERM_MAP, VOCAB_COMPARISONS);
    const mdTarget =
      term.pillar === "defects"
        ? path.join(publicVocabDefectsDir, `${term.slug}.md`)
        : path.join(publicVocabDir, `${term.slug}.md`);
    await writeFile(mdTarget, md, "utf8");
    cards.push([term.slug, renderVocabDiagramSvg(term)]);
  }
  for (const cmp of VOCAB_COMPARISONS) {
    const md = renderVocabComparisonMarkdown(cmp, SITE_META.url, VOCAB_TERM_MAP);
    await writeFile(path.join(publicVocabCompareDir, `${cmp.slug}.md`), md, "utf8");
    cards.push([`compare-${cmp.slug}`, renderVocabComparisonDiagramSvg(cmp)]);
  }
  for (let i = 0; i < cards.length; i += 4) {
    await Promise.all(cards.slice(i, i + 4).map(async ([name, svg]) => {
      const stem = path.join(publicVocabOgDir, name);
      await writeFile(stem + ".svg", svg, "utf8");
      await sharp(Buffer.from(svg)).png({ compressionLevel: 2 }).toFile(stem + ".png");
    }));
  }

  // A data-backed article moves its date with each refresh.
  const postModified = blogLastModified(BLOG_POSTS);
  const sitemapXml = renderSitemapXml(
    DOC_NAV_ITEMS,
    SITE_META,
    [
      "/",
      "/index.md",
      "/pricing",
      "/pricing.md",
      "/privacy",
      "/privacy.md",
      "/harness",
      "/harness.md",
      "/app",
      "/app.md",
      "/forum",
      "/forum.md",
      ...forumSitemapPaths(),
      ...musicSitemapPaths(),
      "/browser",
      "/browser.md",
      ...browserSitesSitemapPaths(),
      "/developers", "/developers.md", "/cumulus", "/cumulus.md", "/vapor-spec", "/vapor-spec.md",
      ...vlintSitemapPaths(),
      ...vocabSitemapPaths(),
      "/compare",
      "/compare.md",
      ...compareSitemapPaths(),
      ...toolsSitemapPaths(),
      ...modelsSitemapPaths(),
      ...SYSTEM_PATHS,
      ...templatesSitemapPaths(),
      "/directory",
      "/directory.md",
      "/download",
      "/download.md",
      "/buildlog",
      "/buildlog.md",
      "/prompts",
      "/prompts.md",
      ...NEWS_SITEMAP.keys(),
      "/blog.md",
      ...blogSitemapPaths(),
      "/llms.txt",
      "/llms-full.txt",
    ],
    "2026-12-11",
    (path) => NEWS_SITEMAP.get(path) ?? postModified(path) ?? subscriptionLastModified(path) ?? modelLastModified(path),
  );
  await writeFile(path.join(publicDir, "sitemap.xml"), sitemapXml, "utf8");

  // An earlier build may have left this generated page in Vite's public directory.
  // Let the Worker redirect both HTML and Markdown requests to Getting started.
  await rm(path.join(publicDir, "studio.md"), { force: true });
  const marketingDocs = buildMarketingMarkdownDocs(SITE_META.url).map((doc) => ({
    ...doc, content: download(doc.routePath, doc.content),
  }));
  for (const mdoc of marketingDocs) {
    await mkdir(path.dirname(path.join(publicDir, mdoc.fileName)), { recursive: true });
    await writeFile(path.join(publicDir, mdoc.fileName), mdoc.content, "utf8");
  }

  const llmsBody = [
    renderLlmsTxt(DOC_NAV_ITEMS, SITE_META).trimEnd(),
    "",
    suiteLlmsSection(SITE_META.url).trimEnd(),
    "",
    browserSitesLlmsSection(SITE_META.url).trimEnd(),
    "",
    vlintLlmsSection(SITE_META.url).trimEnd(),
    "",
    vocabLlmsSection(SITE_META.url).trimEnd(),
    "",
    toolsLlmsSection(SITE_META.url).trimEnd(),
    "",
    modelsLlmsSection(SITE_META.url).trimEnd(),
    "",
    systemsLlmsSection(SITE_META.url),
    "",
    templatesLlmsSection(SITE_META.url).trimEnd(),
    "",
    compareLlmsSection(SITE_META.url).trimEnd(),
    "",
    forumLlmsSection(SITE_META.url).trimEnd(),
    "",
    blogLlmsSection(SITE_META.url).trimEnd(),
    "",
    newsLlmsSection(NEWS_NAV_ITEMS, SITE_META.url).trimEnd(),
    "",
    musicLlmsSection(SITE_META.url).trimEnd(),
    "",
  ].join("\n");
  await writeFile(path.join(publicDir, "llms.txt"), llmsBody, "utf8");

  // Each standalone page includes the full request. Keep one copy per
  // product in the combined reference, including the Music HTML guide.
  const prompts = Object.values(SETUP).map(setup => renderSetupPrompt(setup).join("\n").trimEnd());
  const withoutPrompts = md => prompts.reduce((text, prompt) => text.replaceAll("\n\n" + prompt, ""), md).trim();
  const fullSections = [
    [
      "# VAPOR.TOWN · Complete LLM Reference (llms-full.txt)",
      `> ${SITE_META.tagline}`,
      SITE_META.description,
    ].join("\n\n"),
    ["## Agent setup prompts", ...prompts].join("\n\n"),
    ...marketingDocs.map((m) => withoutPrompts(m.content)),
    ...(existsSync(path.join(publicDir, "prompts.md"))
      ? [(await readFile(path.join(publicDir, "prompts.md"), "utf8")).trim()]
      : []),
    ...(existsSync(path.join(publicDir, "news.md"))
      ? [(await readFile(path.join(publicDir, "news.md"), "utf8")).trim()]
      : []),
    ...(await Promise.all(
      NEWS_NAV_ITEMS.map(async (n) => {
        const p = path.join(publicDir, "news", `${n.slug}.md`);
        return existsSync(p) ? (await readFile(p, "utf8")).trim() : "";
      }),
    )).filter(Boolean),
    vocabIndexMd.trim(),
    vocabSkillMd.trim(),
    ...vlintDocMarkdownList.map((r) => r.md.trim()),
    ...toolMarkdownList.map((t) => t.md.trim()),
    ...modelMarkdownList.map((m) => m.md.trim()),
    ...templateMarkdownList.map((t) => t.md.trim()),
    ...compareMarkdownList.map((c) => c.md.trim()),
    ...browserSiteMarkdownList.map((md) => md.trim()),
    ...forumMarkdownList.map((f) => f.md.trim()),
    ...docMarkdownList.map((d) => withoutPrompts(d.md)),
    ...postMarkdownList
      .filter((p) => p.post.indexable)
      .map((p) => p.md.trim()),
  ].join("\n\n---\n\n");
  await writeFile(
    path.join(publicDir, "llms-full.txt"),
    `${fullSections}\n`,
    "utf8",
  );

  await writeFile(
    path.join(publicDir, "robots.txt"),
    formatRobotsTxt(SITE_META.url),
    "utf8",
  );
}

export function emitStaticBlogHtmlPlugin() {
  return {
    name: "vaportown:static-site-html",
    apply: "build",
    async closeBundle() {
      if (this.environment && this.environment.name !== "client") return;
      const indexHtmlPath = path.join(distClientDir, "index.html");
      if (!existsSync(indexHtmlPath)) return;
      const bundle = cachedBundle ?? (await loadBlogBundle());
      const {
        BLOG_POSTS,
        BROWSER_SITE_PAGES,
        browserSiteQuestions,
        COMPARE_PAGES,
        DOC_PAGES,
        FORUM_THREADS,
        MODEL_PAGES,
        NEWS_NAV_ITEMS,
        VLINT_DOC_PAGES,
        ROUTE_PAGE_META,
        TEMPLATE_PAGES,
        TOOL_PAGES,
        VOCAB_COMPARISONS,
        VOCAB_TERMS,
        pickOgSceneVideoPath,
      } = bundle;
      const baseHtml = await readFile(indexHtmlPath, "utf8");

      // Serve the downloadable vlint exercise without the site shell or its styles.
      const examples = path.join(distClientDir, "examples");
      await mkdir(path.join(examples, "receipt"), { recursive: true });
      await copyFile(path.join(examples, "receipt.html.txt"), path.join(examples, "receipt", "index.html"));

      const writeRouteHtml = async (routePath, meta) => {
        const targetPath =
          routePath === "/"
            ? indexHtmlPath
            : path.join(distClientDir, routePath.replace(/^\/+/, ""), "index.html");
        await mkdir(path.dirname(targetPath), { recursive: true });
        let html = injectHeadMetadata(baseHtml, meta);
        if (routePath === "/prompts") {
          // A late font swap can shift a bookmarked date by several lines
          // across the long archive, especially on a script-free phone.
          html = html.replace("<head>", '<head>\n    <link rel="preload" href="/fonts/IBMPlexSans-Regular-Latin1.woff2" as="font" type="font/woff2" crossorigin>');
        }
        let landingBody = renderLandingRouteHtml(routePath, bundle);
        // For public pages without a custom reading view, use the exact download
        // shipped with this build. Skip account pages and interactive labs.
        if (!landingBody && !meta.noindex && meta.markdownHref === routePath + ".md" &&
            !bundle.SYSTEM_PATHS.includes(routePath)) {
          const download = await readFile(path.join(distClientDir, routePath.slice(1) + ".md"), "utf8");
          landingBody = renderLandingRouteHtml(routePath, bundle, download);
        }
        if (landingBody) {
          // React hoists a link with precedence ahead of the fragment. Keep
          // it outside the root so mounting the app never drops the grid.
          const style = landingBody.match(/^<link rel="stylesheet" [^>]*data-precedence="page"[^>]*>/)?.[0];
          if (style) {
            html = html.replace("</head>", () => style + "</head>");
            landingBody = landingBody.slice(style.length);
          }
          html = html.replace('<div id="root"></div>', () => `<div id="root">${landingBody}</div>`);
        } else if (bundle.SYSTEM_PATHS.includes(routePath)) {
          if (routePath !== "/workflows") {
            if (routePath === "/workflows/editorial-missions") {
              const name = "editorial-missions";
              const definition = await readFile(path.join(webRoot, "src/data/workflow-diagrams", name + ".json"));
              const revision = bundle.WORKFLOWS.find(item => item.slug === name).revision;
              await writeFile(path.join(distClientDir, "system-diagrams", name + "-" + revision + ".json"), definition);
            }
            await writeFile(path.join(path.dirname(targetPath), "diagram.txt"), bundle.workflowEmbedHtml(routePath), "utf8");
          }
          const article = await bundle.highlightWorkflowHtml(bundle.systemArticleHtml(routePath));
          html = html.replace("</head>", '<link rel="stylesheet" href="/styles/workflows.css?v=3f29bd6a4779"><link rel="stylesheet" href="/styles/workflow-code.css?v=1d7a068a04ed"></head>');
          html = html.replace('<div id="root"></div>', () => `<div id="root"><main><article class="systems-article" data-workflow-path="${routePath}">${article}</article></main></div>`);
        }
        await writeFile(targetPath, html, "utf8");
      };

      // 1. All static marketing, app, and blog-index routes from ROUTE_PAGE_META
      for (const entry of Object.values(ROUTE_PAGE_META)) {
        const canonicalUrl =
          entry.path === "/"
            ? `${CANONICAL_ORIGIN}/`
            : `${CANONICAL_ORIGIN}${entry.path}`;
        const imageUrl = `${CANONICAL_ORIGIN}${entry.ogImage}`;
        const videoUrl = entry.ogVideo
          ? `${CANONICAL_ORIGIN}${entry.ogVideo}`
          : `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(entry.title)}`;
        const meta = {
          title: entry.title,
          description: entry.description,
          canonicalUrl,
          markdownHref: entry.markdownHref,
          ogType: entry.path === "/buildlog" || entry.path === "/prompts" ? "article" : "website",
          imageUrl,
          videoUrl: entry.path.startsWith("/vocab") || entry.path === "/news" ? undefined : videoUrl,
          imageAlt: entry.ogAlt,
          noindex: Boolean(entry.noindex),
          jsonLd: null,
        };
        if (!entry.noindex) {
          meta.jsonLd = buildRouteJsonLd(entry.path, meta, bundle);
        }
        await writeRouteHtml(entry.path, meta);
      }

      // 2. Documentation index (/docs -> canonical /docs/getting-started) + all /docs/<slug>
      const defaultDoc = DOC_PAGES[0];
      if (defaultDoc) {
        const docImg = `${CANONICAL_ORIGIN}/og/vapor-default.png`;
        await writeRouteHtml("/docs", {
          title: `${defaultDoc.title} · Vapor`,
          description: defaultDoc.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${defaultDoc.path}`,
          markdownHref: defaultDoc.mdPath,
          ogType: "article",
          imageUrl: docImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(defaultDoc.title)}`,
          imageAlt: `${defaultDoc.title} documentation guide on Vapor`,
          noindex: false,
          jsonLd: buildDocJsonLd(defaultDoc, docImg),
        });
      }

      for (const doc of DOC_PAGES) {
        const docImg =
          doc.slug === "vapor-browser"
            ? `${CANONICAL_ORIGIN}/og/vapor-browser.png`
            : doc.slug === "mac-app"
              ? `${CANONICAL_ORIGIN}/og/vapor-app.png`
              : `${CANONICAL_ORIGIN}/og/vapor-default.png`;
        const docVideo =
          doc.slug === "vapor-browser"
            ? `${CANONICAL_ORIGIN}/og/vapor-browser.mp4`
            : doc.slug === "mac-app"
              ? `${CANONICAL_ORIGIN}/og/vapor-app.mp4`
              : `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(doc.title)}`;
        await writeRouteHtml(doc.path, {
          title: `${doc.title} · Vapor`,
          description: doc.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${doc.path}`,
          markdownHref: doc.mdPath,
          ogType: "article",
          imageUrl: docImg,
          videoUrl: docVideo,
          imageAlt: doc.slug === "mac-app" ? ROUTE_PAGE_META["/app"].ogAlt : `${doc.title} documentation guide on Vapor`,
          noindex: false,
          jsonLd: buildDocJsonLd(doc, docImg),
        });
      }

      // 3. Individual Engineering Blog essays (/blog/<slug>)
      for (const post of BLOG_POSTS) {
        const postImg = `${CANONICAL_ORIGIN}/og/blog-${post.slug}.png`;
        const postVideoPath = path.join(publicDir, "og", `blog-${post.slug}.mp4`);
        const postVideoUrl = existsSync(postVideoPath)
          ? `${CANONICAL_ORIGIN}/og/blog-${post.slug}.mp4`
          : `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(post.title)}`;
        await writeRouteHtml(`/blog/${post.slug}`, {
          title: `${post.title} · Vapor`,
          description: post.dek,
          canonicalUrl: `${CANONICAL_ORIGIN}/blog/${post.slug}`,
          markdownHref: `/blog/${post.slug}.md`,
          ogType: "article",
          publishedAt: post.publishedAt,
          imageUrl: postImg,
          videoUrl: postVideoUrl,
          imageAlt: `${post.title} (${post.category} essay on Vapor)`,
          noindex: !post.indexable,
          jsonLd: post.indexable ? buildBlogPostJsonLd(post, postImg,
            post.slug === bundle.SUBSCRIPTION_YIELDS_ARTICLE.slug ? bundle.subscriptionDatasetJsonLd(CANONICAL_ORIGIN) : []) : null,
        });
      }

      // 3b. Primary-source technical news briefs (/news/<slug>)
      const archive = JSON.parse(await readFile(path.join(distClientDir, "news.json"), "utf8"));
      await writeNewsCards(distClientDir, archive.topics);
      for (const item of NEWS_NAV_ITEMS) {
        const meta = bundle.newsArticleMeta(item);
        const newsUrl = CANONICAL_ORIGIN + meta.canonicalPath;
        const newsImg = CANONICAL_ORIGIN + meta.ogImage;
        await writeRouteHtml(meta.canonicalPath, {
          ...meta,
          canonicalUrl: newsUrl,
          imageUrl: newsImg,
          imageAlt: meta.ogAlt,
          noindex: false,
          jsonLd: {
            "@context": "https://schema.org",
            "@graph": [
              buildOrgPublisher(),
              buildBreadcrumbs([
                { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
                { name: "News", url: `${CANONICAL_ORIGIN}/news` },
                { name: item.title, url: newsUrl },
              ]),
              {
                "@type": "NewsArticle",
                "@id": `${newsUrl}#article`,
                headline: item.title.replace(/`([^`]+)`/g, "$1"),
                description: item.seoDescription.replace(/`([^`]+)`/g, "$1"),
                articleSection: item.pillar,
                datePublished: meta.publishedAt,
                dateModified: meta.modifiedAt,
                citation: item.citationUrls,
                url: newsUrl,
                image: newsImg,
                author: { "@type": "Organization", name: "Vapor News", url: CANONICAL_ORIGIN + "/news#reporting" },
                publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
                mainEntityOfPage: newsUrl,
                isAccessibleForFree: true,
                inLanguage: "en-US",
              },
              ...(item.faqs.length > 0
                ? [
                    {
                      "@type": "FAQPage",
                      mainEntity: item.faqs.map((f) => ({
                        "@type": "Question",
                        name: f.question.replace(/`([^`]+)`/g, "$1"),
                        acceptedAnswer: {
                          "@type": "Answer",
                          text: f.answer.replace(/`([^`]+)`/g, "$1"),
                        },
                      })),
                    },
                  ]
                : []),
            ],
          },
        });
      }

      // 4. Interactive Tools (/tools/<slug>)
      for (const tool of TOOL_PAGES) {
        const toolImg = `${CANONICAL_ORIGIN}/og/tool-${tool.slug}.png`;
        await writeRouteHtml(tool.path, {
          title: `${tool.title} · Vapor`,
          description: tool.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${tool.path}`,
          markdownHref: tool.mdPath,
          ogType: "website",
          imageUrl: toolImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(tool.title)}`,
          imageAlt: `${tool.title} interactive calculator card on Vapor`,
          noindex: false,
          jsonLd: buildToolJsonLd(tool, toolImg),
        });
      }

      // 5. Head-to-head Comparisons (/compare/<slug>)
      for (const cmp of COMPARE_PAGES) {
        const cmpImg = `${CANONICAL_ORIGIN}/og/compare-${cmp.slug}.png`;
        await writeRouteHtml(cmp.path, {
          title: `${cmp.title} · Vapor`,
          description: cmp.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${cmp.path}`,
          markdownHref: cmp.mdPath,
          ogType: "article",
          imageUrl: cmpImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(cmp.title)}`,
          imageAlt: `${cmp.title} comparison card on Vapor`,
          noindex: false,
          jsonLd: buildComparisonJsonLd(cmp, cmpImg),
        });
      }

      // 5b. Direct mode sites (/browser/<site>)
      for (const page of BROWSER_SITE_PAGES) {
        const siteImg = `${CANONICAL_ORIGIN}/og/vapor-browser.png`;
        await writeRouteHtml(page.path, {
          title: `${page.title} · Vapor Browser`,
          description: page.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${page.path}`,
          markdownHref: page.mdPath,
          ogType: "article",
          imageUrl: siteImg,
          videoUrl: `${CANONICAL_ORIGIN}/og/vapor-browser.mp4`,
          imageAlt: `Vapor Browser with ${page.name} in Direct mode`,
          noindex: false,
          jsonLd: buildBrowserSiteJsonLd(page, browserSiteQuestions(page), siteImg),
        });
      }

      // 6. Published Forum Troubleshooting & Architecture Q&A Threads (/forum/<slug>)
      for (const thread of FORUM_THREADS) {
        const forumImg = `${CANONICAL_ORIGIN}/og/forum-${thread.slug}.png`;
        await writeRouteHtml(thread.path, {
          title: `${thread.title} · Vapor Forum`,
          description: thread.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${thread.path}`,
          markdownHref: thread.mdPath,
          ogType: "article",
          publishedAt: thread.publishedAt,
          imageUrl: forumImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(thread.title)}`,
          imageAlt: `${thread.title} Example discussion in Vapor Forum`,
          noindex: false,
          jsonLd: buildForumThreadJsonLd(thread, forumImg),
        });
      }
      // 7. vlint Visual Linter documentation guides (/vlint/docs and /vlint/docs/<slug>)
      const vlintOgImg = `${CANONICAL_ORIGIN}/og/vapor-vlint.png`;
      const defaultVlintDoc = VLINT_DOC_PAGES[0];
      if (defaultVlintDoc) {
        await writeRouteHtml("/vlint/docs", {
          title: `${defaultVlintDoc.searchTitle} · Vapor`,
          description: defaultVlintDoc.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${defaultVlintDoc.path}`,
          markdownHref: defaultVlintDoc.mdPath,
          ogType: "article",
          imageUrl: vlintOgImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(defaultVlintDoc.title)}`,
          imageAlt: `${defaultVlintDoc.title} · vlint documentation`,
          noindex: false,
          jsonLd: {
            "@context": "https://schema.org",
            "@graph": [
              buildOrgPublisher(),
              buildBreadcrumbs([
                { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
                { name: "vlint", url: `${CANONICAL_ORIGIN}/vlint` },
                { name: defaultVlintDoc.title, url: `${CANONICAL_ORIGIN}${defaultVlintDoc.path}` },
              ]),
              {
                "@type": "TechArticle",
                headline: defaultVlintDoc.title,
                description: defaultVlintDoc.description,
                url: `${CANONICAL_ORIGIN}${defaultVlintDoc.path}`,
                image: vlintOgImg,
                publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
              },
            ],
          },
        });
      }
      for (const vlintDoc of VLINT_DOC_PAGES) {
        const vlintDocUrl = `${CANONICAL_ORIGIN}${vlintDoc.path}`;
        await writeRouteHtml(vlintDoc.path, {
          title: `${vlintDoc.searchTitle} · Vapor`,
          description: vlintDoc.description,
          canonicalUrl: vlintDocUrl,
          markdownHref: vlintDoc.mdPath,
          ogType: "article",
          imageUrl: vlintOgImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(vlintDoc.title)}`,
          imageAlt: `${vlintDoc.title} · vlint documentation`,
          noindex: false,
          jsonLd: {
            "@context": "https://schema.org",
            "@graph": [
              buildOrgPublisher(),
              buildBreadcrumbs([
                { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
                { name: "vlint", url: `${CANONICAL_ORIGIN}/vlint` },
                { name: vlintDoc.title, url: vlintDocUrl },
              ]),
              {
                "@type": "TechArticle",
                headline: vlintDoc.title,
                description: vlintDoc.description,
                url: vlintDocUrl,
                image: vlintOgImg,
                publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
              },
            ],
          },
        });
      }

      // 8. Coding model guides and pricing (/models/<slug>)
      for (const model of [...bundle.CHOICE_GUIDES, ...MODEL_PAGES]) {
        const modelImg = `${CANONICAL_ORIGIN}/og/model-${model.slug}.png`;
        await writeRouteHtml(model.path, {
          title: `${model.title} · Vapor`,
          description: model.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${model.path}`,
          markdownHref: model.mdPath,
          ogType: "article",
          imageUrl: modelImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(model.title)}`,
          imageAlt: model.rows ? model.title : `${model.title} token pricing card on Vapor`,
          noindex: false,
          jsonLd: buildModelPageJsonLd(model, modelImg),
        });
      }

      // 8b. Measured subscription limits by provider (/models/<slug>)
      for (const guide of bundle.SUBSCRIPTION_PAGES) {
        const guideImg = `${CANONICAL_ORIGIN}/og/model-${guide.slug}.png`;
        await writeRouteHtml(guide.path, {
          title: `${guide.title} · Vapor`,
          description: guide.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${guide.path}`,
          markdownHref: guide.mdPath,
          ogType: "article",
          imageUrl: guideImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(guide.title)}`,
          imageAlt: `${guide.title} card on Vapor`,
          noindex: false,
          jsonLd: buildSubscriptionGuideJsonLd(guide, guideImg, bundle),
        });
      }

      // 9. Portable AGENTS.md, CLAUDE.md & SKILL.md Stack Blueprints (/templates/<slug>)
      for (const tmpl of TEMPLATE_PAGES) {
        const tmplImg = `${CANONICAL_ORIGIN}/og/template-${tmpl.slug}.png`;
        await writeRouteHtml(tmpl.path, {
          title: `${tmpl.title} · Vapor`,
          description: tmpl.description,
          canonicalUrl: `${CANONICAL_ORIGIN}${tmpl.path}`,
          markdownHref: tmpl.mdPath,
          ogType: "article",
          imageUrl: tmplImg,
          videoUrl: `${CANONICAL_ORIGIN}${pickOgSceneVideoPath(tmpl.title)}`,
          imageAlt: `${tmpl.title} project template on Vapor`,
          noindex: false,
          jsonLd: buildTemplatePageJsonLd(tmpl, tmplImg),
        });
      }

      // 10. UI design glossary (/vocab/<slug>, /vocab/defects/<slug>, /vocab/compare/<slug>)
      for (const term of VOCAB_TERMS) {
        const routePath =
          term.pillar === "defects" ? `/vocab/defects/${term.slug}` : `/vocab/${term.slug}`;
        const fullUrl = `${CANONICAL_ORIGIN}${routePath}`;
        const imgUrl = `${CANONICAL_ORIGIN}/vocab/og/${term.slug}.png`;
        await writeRouteHtml(routePath, {
          title: `${term.term} · UI design · Vapor`,
          description: term.summary,
          canonicalUrl: fullUrl,
          markdownHref: `${routePath}.md`,
          ogType: "article",
          imageUrl: imgUrl,
          imageAlt: `${term.term} and a manual test`,
          noindex: false,
          jsonLd: {
            "@context": "https://schema.org",
            "@graph": [
              buildOrgPublisher(),
              buildBreadcrumbs([
                { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
                { name: "Vocabulary", url: `${CANONICAL_ORIGIN}/vocab` },
                { name: term.term, url: fullUrl },
              ]),
              {
                "@type": "DefinedTerm",
                name: term.term,
                alternateName: term.aka,
                termCode: term.slug,
                description: term.summary,
                url: fullUrl,
                inDefinedTermSet: `${CANONICAL_ORIGIN}/vocab#definedtermset`,
              },
              {
                "@type": "TechArticle",
                headline: term.term,
                citation: term.sources.map((source) => source.href),
                description: term.summary,
                url: fullUrl,
                image: imgUrl,
                author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
                publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
                mainEntityOfPage: fullUrl,
              },
              ...(term.faq.length > 0
                ? [
                    {
                      "@type": "FAQPage",
                      mainEntity: term.faq.map((f) => ({
                        "@type": "Question",
                        name: f.q,
                        acceptedAnswer: { "@type": "Answer", text: f.a },
                      })),
                    },
                  ]
                : []),
            ],
          },
        });
      }

      for (const cmp of VOCAB_COMPARISONS) {
        const routePath = `/vocab/compare/${cmp.slug}`;
        const fullUrl = `${CANONICAL_ORIGIN}${routePath}`;
        const imgUrl = `${CANONICAL_ORIGIN}/vocab/og/compare-${cmp.slug}.png`;
        await writeRouteHtml(routePath, {
          title: `${cmp.title} · UI design · Vapor`,
          description: cmp.summary,
          canonicalUrl: fullUrl,
          markdownHref: `${routePath}.md`,
          ogType: "article",
          imageUrl: imgUrl,
          imageAlt: `${cmp.title} and how to choose`,
          noindex: false,
          jsonLd: {
            "@context": "https://schema.org",
            "@graph": [
              buildOrgPublisher(),
              buildBreadcrumbs([
                { name: "Vapor", url: `${CANONICAL_ORIGIN}/` },
                { name: "Vocabulary", url: `${CANONICAL_ORIGIN}/vocab` },
                { name: cmp.title, url: fullUrl },
              ]),
              {
                "@type": "TechArticle",
                headline: cmp.title,
                citation: bundle.vocabSources(
                  bundle.VOCAB_TERM_MAP.get(cmp.leftSlug), bundle.VOCAB_TERM_MAP.get(cmp.rightSlug),
                ).map((source) => source.href),
                description: cmp.summary,
                url: fullUrl,
                image: imgUrl,
                author: { "@id": `${CANONICAL_ORIGIN}/#organization` },
                publisher: { "@id": `${CANONICAL_ORIGIN}/#organization` },
                mainEntityOfPage: fullUrl,
              },
              ...(cmp.faq.length > 0
                ? [
                    {
                      "@type": "FAQPage",
                      mainEntity: cmp.faq.map((f) => ({
                        "@type": "Question",
                        name: f.q,
                        acceptedAnswer: { "@type": "Answer", text: f.a },
                      })),
                    },
                  ]
                : []),
            ],
          },
        });
      }
    },
  };
}
