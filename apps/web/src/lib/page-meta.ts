// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SITE_META } from "../data/doc-nav";

export interface DocumentMetaSpec {
  readonly canonicalPath: string;
  readonly noindex?: boolean;
  readonly markdownHref?: string;
  readonly ogType: string;
  readonly description: string;
  readonly ogImage: string;
  readonly ogVideo?: string;
  readonly publishedAt?: string;
  readonly modifiedAt?: string;
  readonly title: string;
  readonly ogAlt: string;
}

function setMetaAttr(selector: string, attr: string, value: string): void {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

function upsertOgVideoMeta(videoUrl: string | undefined): void {
  if (!videoUrl) {
    document.head.querySelectorAll('meta[property^="og:video"]').forEach(node => node.remove());
    return;
  }
  const selectors = [
    ['meta[property="og:video"]', "og:video", videoUrl],
    ['meta[property="og:video:url"]', "og:video:url", videoUrl],
    ['meta[property="og:video:secure_url"]', "og:video:secure_url", videoUrl],
    ['meta[property="og:video:type"]', "og:video:type", "video/mp4"],
    ['meta[property="og:video:width"]', "og:video:width", "1200"],
    ['meta[property="og:video:height"]', "og:video:height", "630"],
  ] as const;

  for (const [selector, property, content] of selectors) {
    const existing = document.querySelector(selector);
    if (existing) {
      existing.setAttribute("content", content);
    } else {
      const meta = document.createElement("meta");
      meta.setAttribute("property", property);
      meta.setAttribute("content", content);
      document.head.appendChild(meta);
    }
  }
}

function alternate(selector: string, type: string, title: string, href?: string): void {
  const existing = document.head.querySelector<HTMLLinkElement>(selector);
  if (!href) {
    existing?.remove();
    return;
  }
  const link = existing ?? document.createElement("link");
  link.rel = "alternate";
  link.type = type;
  link.title = title;
  link.href = href;
  if (!existing) document.head.append(link);
}

// The app changes pages without loading another HTML document. The original
// article date and structured data only belong to the original canonical URL.
let original: {
  url: string | undefined;
  video: string | undefined;
  published: string | undefined;
  modified: string | undefined;
  nodes: NodeListOf<Element>;
} | undefined;

export function applyDocumentMeta(spec: DocumentMetaSpec): void {
  original ??= {
    url: document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href,
    video: document.head.querySelector<HTMLMetaElement>('meta[property="og:video"]')?.content,
    published: document.head.querySelector<HTMLMetaElement>('meta[property="article:published_time"]')?.content,
    modified: document.head.querySelector<HTMLMetaElement>('meta[property="article:modified_time"]')?.content,
    nodes: document.head.querySelectorAll('script[type="application/ld+json"]'),
  };
  const canonicalUrl = `${SITE_META.url}${spec.canonicalPath}`;
  const imageUrl = `${SITE_META.url}${spec.ogImage}`;
  const atOriginal = original.url === canonicalUrl;
  for (const node of original.nodes) {
    if (!atOriginal) node.remove();
    else if (!node.isConnected) document.head.append(node);
  }
  for (const [property, value] of [
    ["article:published_time", spec.publishedAt ?? (atOriginal ? original.published : undefined)],
    ["article:modified_time", spec.modifiedAt ?? (atOriginal ? original.modified : undefined)],
  ] as const) {
    const prior = document.head.querySelector<HTMLMetaElement>(`meta[property="${property}"]`);
    if (value) {
      const tag = prior ?? document.createElement("meta");
      tag.setAttribute("property", property);
      tag.content = value;
      if (!prior) document.head.append(tag);
    } else prior?.remove();
  }
  const robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (spec.noindex) {
    const tag = robots ?? document.createElement("meta");
    tag.name = "robots";
    tag.content = "noindex, nofollow";
    if (!robots) document.head.append(tag);
  } else robots?.remove();
  const videoUrl = spec.ogVideo ? `${SITE_META.url}${spec.ogVideo}` : atOriginal ? original.video : undefined;
  document.title = spec.title;
  setMetaAttr('meta[name="description"]', "content", spec.description);
  setMetaAttr('link[rel="canonical"]', "href", canonicalUrl);
  setMetaAttr('meta[property="og:type"]', "content", spec.ogType);
  setMetaAttr('meta[property="og:title"]', "content", spec.title);
  setMetaAttr('meta[property="og:description"]', "content", spec.description);
  setMetaAttr('meta[property="og:url"]', "content", canonicalUrl);
  setMetaAttr('meta[property="og:image"]', "content", imageUrl);
  setMetaAttr('meta[property="og:image:alt"]', "content", spec.ogAlt);
  upsertOgVideoMeta(videoUrl);
  setMetaAttr('meta[name="twitter:title"]', "content", spec.title);
  setMetaAttr('meta[name="twitter:description"]', "content", spec.description);
  setMetaAttr('meta[name="twitter:image"]', "content", imageUrl);
  setMetaAttr('meta[name="twitter:image:alt"]', "content", spec.ogAlt);
  alternate('link[rel="alternate"][type="text/markdown"]', "text/markdown", spec.title + " (Markdown)", spec.markdownHref);
  const news = spec.canonicalPath === "/news" || spec.canonicalPath.startsWith("/news/");
  alternate('link[rel="alternate"][href="/news/rss.xml"]', "application/rss+xml", "Vapor News", news ? "/news/rss.xml" : undefined);
}
