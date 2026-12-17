// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  compileNewsDataset, renderNewsIndexMarkdown, renderNewsRssXml, renderNewsTopicMarkdown,
} from "../packages/domain/src/news.ts";

// Use the same publication list for news:build, news:check, and the final site review.
// Validate slugs before using them in a file name.
export function newsFiles(config, archive) {
  const { dataset, errors } = compileNewsDataset(config, archive);
  if (errors.length) throw new Error("News dataset compilation failed.\n" + errors.join("\n"));
  const rss = renderNewsRssXml(dataset);
  const files = new Map([
    ["news.json", JSON.stringify(dataset, null, 2) + "\n"],
    ["news.md", renderNewsIndexMarkdown(dataset)],
    ["news/rss.xml", rss],
    ["news/feed.xml", rss],
  ]);
  for (const topic of dataset.topics) {
    files.set("news/" + topic.slug + ".md", renderNewsTopicMarkdown(topic));
  }
  return { dataset, files };
}
