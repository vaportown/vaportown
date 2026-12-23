// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Runs after Vite and completes dist/client. Vite leaves the script and the styles of the pages that need an app
// in shell.html. Those pages are News and the account pages. Every other page comes from apps/site as it is.
import { appendFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { newsLlmsSection } from "@vaportown/domain";
import { build as buildSite } from "../../site/build.mjs";
import { escape, layout, SITE } from "../../site/layout.mjs";
import { NEWS_HUB_META, newsArticleMeta } from "../src/data/news-article-meta.ts";
import { NEWS_NAV_ITEMS, NEWS_SITEMAP } from "../src/data/news-nav.ts";
import { musicLlmsSection, musicSitemapPaths } from "../src/music-route.ts";
import { writeNewsCards } from "./news-cards.mjs";
import { newsText } from "./news-text.mjs";

const source = join(import.meta.dirname, "../public");
const out = join(import.meta.dirname, "../dist/client");
const read = (path) => readFile(join(source, path), "utf8");
async function write(path, html) {
  await mkdir(dirname(join(out, path)), { recursive: true });
  await writeFile(join(out, path), html);
}

const shell = await readFile(join(out, "shell.html"), "utf8");
const assets = shell.match(/<script\b[^>]*><\/script>|<link\b[^>]*>/g);
if (!assets?.some((tag) => tag.startsWith("<script"))) throw new Error("Vite left no script in shell.html");
await rm(join(out, "shell.html"));

const { pages, problems } = await buildSite();
if (problems.length) throw new Error(problems.join("\n"));
await cp(join(import.meta.dirname, "../../site/dist"), out, { recursive: true });

// Without its script, an empty page would say nothing at all.
const NO_SCRIPT = '<noscript><p class="page prose">This page needs JavaScript.</p></noscript>';
const app = ({ more = "", ...page }, text) =>
  layout({ ...page, full: true, more: `${more}\n${assets.join("\n")}`, body: `<div id="root">${text ?? ""}</div>${text ? "" : NO_SCRIPT}` });

const account = (path, title, description, more) => write(`${path}.html`, app({ path: `/${path}`, title, description, more, listed: false }));
await account("account", "Account", "The plan, the devices, and the sign-in that belong to earlier versions of Vapor.");
await account("auth", "Sign in", "Sign in to the account that belongs to earlier versions of Vapor.");
await account("auth/verify", "Sign in", "Sign in to the account that belongs to earlier versions of Vapor.");
// Apple allows no way to a price inside the iPhone app, and the header and the footer have one.
await account("device", "Pair a device", "Approve a computer or a phone that runs an earlier version of Vapor.",
  '<script>if (new URLSearchParams(location.search).get("client") === "ios") document.documentElement.dataset.bare = ""</script>');

const words = (text) => text.replace(/`([^`]+)`/g, "$1");
const publisher = {
  "@type": "Organization", "@id": `${SITE}/#organization`, name: "Vapor", url: SITE,
  logo: { "@type": "ImageObject", url: `${SITE}/brand/vapor-mark-tile.svg` }, sameAs: ["https://github.com/vaportown"],
};
const crumbs = (...items) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })),
});
function news(meta, graph, text) {
  const { title, description, canonicalPath: path, ogType: type, ogImage: image, ogAlt, publishedAt, modifiedAt } = meta;
  const property = (name, value) => `<meta property="${name}" content="${escape(value)}">`;
  const twitter = (name, value) => `<meta name="twitter:${name}" content="${escape(value)}">`;
  const more = [
    `<link rel="alternate" type="text/markdown" href="${meta.markdownHref}">`,
    '<link rel="alternate" type="application/rss+xml" title="Vapor News" href="/news/rss.xml">',
    property("og:site_name", "Vapor"), property("og:image:width", "1200"), property("og:image:height", "630"), property("og:image:alt", ogAlt),
    twitter("title", title), twitter("description", description), twitter("image", SITE + image), twitter("image:alt", ogAlt),
    publishedAt && property("article:published_time", publishedAt), modifiedAt && property("article:modified_time", modifiedAt),
    `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replaceAll("<", "\\u003c")}</script>`,
  ];
  return write(`${path.slice(1)}/index.html`, app({ path, tab: title, title, description, type, image, more: more.filter(Boolean).join("\n") }, text));
}

const { topics } = JSON.parse(await read("news.json"));
await writeNewsCards(out, topics);
await news(NEWS_HUB_META, [
  publisher,
  { "@type": "WebSite", "@id": `${SITE}/#website`, name: "Vapor", url: SITE, publisher: { "@id": publisher["@id"] } },
  crumbs(["Vapor", "/"], ["News", "/news"]),
  {
    "@type": "WebPage", "@id": `${SITE}/news#webpage`, name: NEWS_HUB_META.title, description: NEWS_HUB_META.description,
    url: `${SITE}/news`, isPartOf: { "@id": `${SITE}/#website` }, publisher: { "@id": publisher["@id"] }, inLanguage: "en-US",
  },
], newsText(await read("news.md")));
for (const item of NEWS_NAV_ITEMS) {
  const topic = topics.find(({ slug }) => slug === item.slug);
  const meta = newsArticleMeta(item);
  const url = SITE + meta.canonicalPath;
  const article = {
    "@type": "NewsArticle", "@id": `${url}#article`, headline: words(item.title), description: words(item.seoDescription),
    articleSection: item.pillar, datePublished: meta.publishedAt, dateModified: meta.modifiedAt, citation: item.citationUrls,
    url, image: SITE + meta.ogImage, author: { "@type": "Organization", name: "Vapor News", url: `${SITE}/news#reporting` },
    publisher: { "@id": publisher["@id"] }, mainEntityOfPage: url, isAccessibleForFree: true, inLanguage: "en-US",
  };
  const questions = item.faqs.length > 0 && {
    "@type": "FAQPage",
    mainEntity: item.faqs.map((f) => ({ "@type": "Question", name: words(f.question), acceptedAnswer: { "@type": "Answer", text: words(f.answer) } })),
  };
  await news(meta, [publisher, crumbs(["Vapor", "/"], ["News", "/news"], [item.title, meta.canonicalPath]), article, questions].filter(Boolean),
    newsText(await read(`news/${item.slug}.md`), topic));
}

const more = [
  ...[...NEWS_SITEMAP].map(([path, date]) => `<url><loc>${SITE}${path}</loc><lastmod>${date}</lastmod></url>`),
  ...musicSitemapPaths().map((path) => `<url><loc>${SITE}${path}</loc></url>`),
];
await writeFile(join(out, "sitemap.xml"), (await readFile(join(out, "sitemap.xml"), "utf8")).replace("</urlset>", () => `${more.join("\n")}\n</urlset>`));
await appendFile(join(out, "llms.txt"), `\n${musicLlmsSection(SITE)}\n${newsLlmsSection(topics)}\n`);

// vlint and Cumulus show this example to their users. As a .txt in public, no tool here reads it as a page of ours.
await write("examples/receipt/index.html", await read("examples/receipt.html.txt"));

// Without no-transform, Cloudflare adds its analytics script to a page, and /privacy promises that there is none.
// The other pages pass through the Worker, which sets the header itself.
await appendFile(join(out, "_headers"), pages.filter(({ path }) => path !== "/").map(({ path }) => `\n${path}\n  Cache-Control: no-cache, no-transform\n`).join(""));
