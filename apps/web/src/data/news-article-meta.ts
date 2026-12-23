// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { NewsTopic } from "@vaportown/contracts";
import { newsPublicationDates } from "@vaportown/domain";
import { NEWS_HUB_CARD_ALT, newsCardAlt } from "./news-card-alt";

export const NEWS_HUB_META = {
  title: "Vapor News · AI tools, open source and systems",
  description: "Read developer news about AI tools, open source and systems. See what changed, who it affects and the original documents behind each story.",
  canonicalPath: "/news",
  markdownHref: "/news.md",
  ogType: "website",
  ogImage: "/og/vapor-news.png",
  ogAlt: NEWS_HUB_CARD_ALT,
};

type Story = Pick<NewsTopic, "slug" | "title" | "seoDescription" | "primaryEntity" |
  "publishedAt" | "updatedAt" | "publishedTime" | "updatedTime">;

export function newsArticleMeta(topic: Story) {
  const { published, modified } = newsPublicationDates(topic);
  return {
    title: topic.title + " · Vapor",
    description: topic.seoDescription,
    canonicalPath: "/news/" + topic.slug,
    markdownHref: "/news/" + topic.slug + ".md",
    ogType: "article",
    ogImage: "/og/news-" + topic.slug + ".png",
    ogAlt: newsCardAlt(topic),
    publishedAt: published,
    modifiedAt: modified,
  };
}
