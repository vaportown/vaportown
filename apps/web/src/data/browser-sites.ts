// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Copied from the generated site action catalog in Vapor Browser 0.13.29:
// https://github.com/vaportown/vapor-browser/blob/main/docs/site-actions.md
// Update the counts and labels from that file when a Browser release adds or removes an action.

export const BROWSER_SITES_VERSION = "0.13.29";
export const BROWSER_SITES_CATALOG = "https://github.com/vaportown/vapor-browser/blob/main/docs/site-actions.md";

export interface BrowserSite {
  readonly id: string;
  readonly name: string;
  /** Brand mark ID in /marks (from vapor-ui marks/index.json). */
  readonly mark: string;
  readonly reads: readonly string[];
  readonly writes: readonly string[];
}

// claim[browser.sites]
export const BROWSER_SITES: readonly BrowserSite[] = [
  {
    id: "x", name: "X", mark: "x",
    reads: ["timeline", "threads with replies", "bookmarks", "search", "profiles", "notifications", "message inbox", "conversations", "followers and following", "analytics", "lists", "list timelines"],
    writes: ["post", "reply", "quote", "like", "repost", "bookmark", "delete a post", "direct message", "follow people", "mute and block", "thread", "message requests"],
  },
  {
    id: "linkedin", name: "LinkedIn", mark: "linkedin",
    reads: ["feeds", "posts and comments", "profiles", "search", "notifications", "message inbox", "conversations", "company pages", "page followers", "invitable connections", "connections", "invitations", "analytics", "page posts", "saved items"],
    writes: ["post", "comment", "repost with comment", "like", "repost", "save", "delete a post", "direct message", "invite page followers", "page post", "connect", "answer invitations"],
  },
  {
    id: "instagram", name: "Instagram", mark: "instagram",
    reads: ["feeds", "posts and comments", "profiles", "message inbox", "conversations", "notifications", "saved items", "search"],
    writes: ["direct message", "like", "save", "comment", "follow people"],
  },
  {
    id: "threads", name: "Threads", mark: "threads",
    reads: ["feeds", "posts and comments", "profiles", "search", "notifications"],
    writes: ["post", "comment", "like", "follow people"],
  },
  {
    id: "tiktok", name: "TikTok", mark: "tiktok",
    reads: ["feeds", "posts and comments", "profiles", "search", "notifications"],
    writes: [],
  },
  {
    id: "bluesky", name: "Bluesky", mark: "bluesky",
    reads: ["feeds", "posts and comments", "profiles", "search", "notifications", "message inbox", "conversations"],
    writes: ["post", "thread", "like", "repost", "follow people", "delete a post", "direct message"],
  },
  {
    id: "reddit", name: "Reddit", mark: "reddit",
    reads: ["feeds", "posts and comments", "profiles", "search", "notifications", "saved items", "message inbox", "conversations"],
    writes: ["post", "comment", "upvote", "downvote", "save", "follow people", "direct message"],
  },
  {
    id: "hn", name: "Hacker News", mark: "hackernews",
    reads: ["feeds", "posts and comments", "profiles", "search", "notifications", "saved items"],
    writes: ["comment", "upvote", "favorite", "post"],
  },
  {
    id: "substack", name: "Substack", mark: "substack",
    reads: ["feeds", "saved items", "posts and comments", "profiles", "search", "notifications", "unread count", "subscriptions"],
    writes: ["note", "like", "save"],
  },
  {
    id: "telegram", name: "Telegram", mark: "telegram",
    reads: ["message inbox", "conversations"],
    writes: ["direct message"],
  },
  {
    id: "whatsapp", name: "WhatsApp", mark: "whatsapp",
    reads: ["message inbox", "conversations"],
    writes: ["direct message"],
  },
  {
    id: "ahrefs", name: "Ahrefs", mark: "ahrefs",
    reads: ["keyword overview", "site overview", "backlinks", "referring domains", "organic keywords", "top pages", "competitors", "keyword ideas", "SERP overview", "Rank Tracker", "Site Audit issues"],
    writes: [],
  },
  {
    id: "gsc", name: "Google Search Console", mark: "google-search-console",
    reads: ["search queries"],
    writes: [],
  },
];

/** Package counts per site. Engagement packages cover several verbs, so these differ from the label counts. */
// claim[browser.sites]
export const BROWSER_SITE_COUNTS: Readonly<Record<string, { readonly reads: number; readonly writes: number }>> = {
  x: { reads: 12, writes: 10 },
  linkedin: { reads: 15, writes: 10 },
  instagram: { reads: 8, writes: 4 },
  threads: { reads: 5, writes: 4 },
  tiktok: { reads: 5, writes: 0 },
  bluesky: { reads: 7, writes: 6 },
  reddit: { reads: 8, writes: 5 },
  hn: { reads: 6, writes: 3 },
  substack: { reads: 8, writes: 2 },
  telegram: { reads: 2, writes: 1 },
  whatsapp: { reads: 2, writes: 1 },
  ahrefs: { reads: 11, writes: 0 },
  gsc: { reads: 1, writes: 0 },
};

export const BROWSER_SITE_TOTALS = Object.values(BROWSER_SITE_COUNTS).reduce(
  (sum, count) => ({ reads: sum.reads + count.reads, writes: sum.writes + count.writes }),
  { reads: 0, writes: 0 },
);

export const BROWSER_SITES_TRADEMARKS =
  "Product names and logos belong to their owners and identify the sites these actions work with. Their use does not imply endorsement.";

export function siteCountLabel(id: string): string {
  const count = BROWSER_SITE_COUNTS[id];
  if (!count) throw new Error(`Missing site action counts for ${id}`);
  const reads = `${count.reads} ${count.reads === 1 ? "read" : "reads"}`;
  return count.writes ? `${reads} · ${count.writes} ${count.writes === 1 ? "write" : "writes"}` : reads;
}
