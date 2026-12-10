// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect } from "react";
import { applyDocumentMeta } from "../lib/page-meta";
import { SYSTEM_PAGE_META, systemArticleHtml } from "../data/systems";
import type { SystemPath } from "../data/system-nav";

export function SystemsPage({ path }: { readonly path: SystemPath }) {
  useEffect(() => {
    const meta = SYSTEM_PAGE_META[path];
    applyDocumentMeta({ ...meta, canonicalPath: path, ogType: "website" });
  }, [path]);
  return <article className="systems-article" dangerouslySetInnerHTML={{ __html: systemArticleHtml(path) }} />;
}
