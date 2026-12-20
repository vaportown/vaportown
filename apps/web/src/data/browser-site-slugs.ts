// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The /browser/<site> slugs, kept free of imports so the Worker can route and
// list the pages without bundling the site copy. A test keeps this list equal
// to BROWSER_SITE_NAV.
export const BROWSER_SITE_SLUGS: readonly string[] = [
  "x",
  "linkedin",
  "instagram",
  "threads",
  "tiktok",
  "bluesky",
  "reddit",
  "hacker-news",
  "substack",
  "telegram",
  "whatsapp",
  "ahrefs",
  "google-search-console",
];

export function browserSitesSitemapPaths(): string[] {
  return BROWSER_SITE_SLUGS.flatMap((slug) => [`/browser/${slug}`, `/browser/${slug}.md`]);
}
