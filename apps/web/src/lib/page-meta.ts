// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SITE_META } from "../data/doc-nav";

export interface DocumentMetaSpec {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
  readonly ogImage: string;
  readonly ogAlt: string;
  readonly ogType: string;
  readonly markdownHref?: string;
}

function setMetaAttr(selector: string, attr: string, value: string): void {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

export function applyDocumentMeta(spec: DocumentMetaSpec): void {
  const canonicalUrl = `${SITE_META.url}${spec.canonicalPath}`;
  const imageUrl = `${SITE_META.url}${spec.ogImage}`;
  document.title = spec.title;
  setMetaAttr('meta[name="description"]', "content", spec.description);
  setMetaAttr('link[rel="canonical"]', "href", canonicalUrl);
  setMetaAttr('meta[property="og:type"]', "content", spec.ogType);
  setMetaAttr('meta[property="og:title"]', "content", spec.title);
  setMetaAttr('meta[property="og:description"]', "content", spec.description);
  setMetaAttr('meta[property="og:url"]', "content", canonicalUrl);
  setMetaAttr('meta[property="og:image"]', "content", imageUrl);
  setMetaAttr('meta[property="og:image:alt"]', "content", spec.ogAlt);
  setMetaAttr('meta[name="twitter:title"]', "content", spec.title);
  setMetaAttr('meta[name="twitter:description"]', "content", spec.description);
  setMetaAttr('meta[name="twitter:image"]', "content", imageUrl);
  setMetaAttr('meta[name="twitter:image:alt"]', "content", spec.ogAlt);
  if (spec.markdownHref) {
    setMetaAttr('link[rel="alternate"][type="text/markdown"]', "href", spec.markdownHref);
  }
}
