// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { NewsTopic } from "@vaportown/contracts";
import { newsPublicationDates } from "@vaportown/domain";
import { newsCardAlt } from "./news-card-alt";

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
