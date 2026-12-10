// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { systemArticleHtml } from "../data/systems";
import type { SystemPath } from "../data/system-nav";

export function SystemsPage({ path }: { readonly path: SystemPath }) {
  return <article className="systems-article" dangerouslySetInnerHTML={{ __html: systemArticleHtml(path) }} />;
}
