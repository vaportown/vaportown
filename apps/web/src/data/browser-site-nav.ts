// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Light index of the /browser/<site> pages for the Worker, sitemap, and page
// metadata. The page bodies live in browser-site-pages.ts.

import { BROWSER_SITES } from "./browser-sites";

export interface BrowserSiteNavItem {
  /** Site id in BROWSER_SITES and the site action prefix. */
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly mark: string;
  readonly path: string;
  readonly mdPath: string;
  readonly title: string;
  readonly description: string;
}

const SLUGS: Readonly<Record<string, string>> = { hn: "hacker-news", gsc: "google-search-console" };

/** Search result text for each page: 110 to 160 characters. */
const DESCRIPTIONS: Readonly<Record<string, string>> = {
  x: "Let Claude Code, Codex, or any MCP agent read your X timeline, mentions, and messages, then post or reply after you approve. No API key.",
  linkedin: "Let Claude Code, Codex, or any MCP agent read your LinkedIn feed, inbox, and page analytics, then post or message after you approve. No API key.",
  instagram: "Let Claude Code, Codex, or any MCP agent read your Instagram feed, messages, and saved posts, then reply after you approve. No API key.",
  threads: "Let Claude Code, Codex, or any MCP agent read your Threads feed, replies, and search, then post or comment after you approve. No API key.",
  tiktok: "Let Claude Code, Codex, or any MCP agent read your TikTok feed, search results, and notifications in your own signed-in profile. No API key.",
  bluesky: "Let Claude Code, Codex, or any MCP agent read your Bluesky feed, mentions, and messages, then post or reply after you approve. No app password.",
  reddit: "Let Claude Code, Codex, or any MCP agent read your Reddit feeds, inbox, and saved posts, then post or comment after you approve. No API key.",
  hn: "Let Claude Code, Codex, or any MCP agent read Hacker News, your threads, and replies, then comment or submit after you approve. No API key.",
  substack: "Let Claude Code, Codex, or any MCP agent read your Substack inbox, Notes, and subscriptions, then post a Note after you approve. No API key.",
  telegram: "Let Claude Code, Codex, or any MCP agent read your Telegram chats and send a message after you approve, as yourself rather than a bot.",
  whatsapp: "Let Claude Code, Codex, or any MCP agent read your WhatsApp chats and send a message after you approve, from your own number. No Business API.",
  ahrefs: "Let Claude Code, Codex, or any MCP agent read Ahrefs keyword, backlink, and Site Audit reports from your own signed-in profile. No API units.",
  gsc: "Let Claude Code, Codex, or any MCP agent read Google Search Console queries for your sites in your signed-in profile. No Cloud project or OAuth app.",
};

function description(id: string): string {
  const text = DESCRIPTIONS[id];
  if (!text) throw new Error(`Missing page description for ${id}`);
  return text;
}

export const BROWSER_SITE_NAV: readonly BrowserSiteNavItem[] = BROWSER_SITES.map(({ id, name, mark }) => {
  const slug = SLUGS[id] ?? id;
  return {
    id,
    slug,
    name,
    mark,
    path: `/browser/${slug}`,
    mdPath: `/browser/${slug}.md`,
    title: `${name} MCP for Claude Code, Codex, and other agents`,
    description: description(id),
  };
});

export function getBrowserSiteNavItem(slug: string): BrowserSiteNavItem | undefined {
  return BROWSER_SITE_NAV.find((item) => item.slug === slug);
}

export function browserSitesSitemapPaths(): string[] {
  return BROWSER_SITE_NAV.flatMap((item) => [item.path, item.mdPath]);
}

export function browserSitesLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  return [
    "## Vapor Browser sites with Direct mode",
    "",
    "Vapor Browser works on any site through the page. These sites also have Direct mode: built-in site actions that read as JSON and write after the person approves.",
    "",
    ...BROWSER_SITE_NAV.map((item) => `- [${item.title}](${base}${item.mdPath}): ${item.description}`),
    "",
  ].join("\n");
}
