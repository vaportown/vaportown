// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect } from "react";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { applyDocumentMeta } from "../lib/page-meta";
import { SYSTEM_PAGE_META, systemArticleHtml } from "../data/systems";
import type { SystemPath } from "../data/system-nav";

export function SystemsPage({ path }: { readonly path: SystemPath }) {
  useEffect(() => {
    const meta = SYSTEM_PAGE_META[path];
    applyDocumentMeta({ ...meta, canonicalPath: path, ogType: "website" });
  }, [path]);
  return (
    <>
      <article className="systems-article" dangerouslySetInnerHTML={{ __html: systemArticleHtml(path) }} />
      <div className="panel t-paper" style={{ paddingTop: 0 }}>
        <div className="panel-inner" style={{ maxWidth: 880, marginInline: "auto" }}>
          <VaporSuiteCta
            compact
            kicker="Vapor suite"
            title="Run parallel coding agents and Vapor Missions on your own machines"
            body="Download Vapor for pooled Claude Code, Codex, and Antigravity sessions, scheduled Missions, and isolated WebKit browser profiles."
          />
        </div>
      </div>
    </>
  );
}
