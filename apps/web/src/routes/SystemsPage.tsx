// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useLayoutEffect, useRef } from "react";
import { VaporSuiteCta } from "../components/VaporSuiteCta";
import { takeWorkflowArticle } from "../lib/workflow-prerender";
import { applyDocumentMeta } from "../lib/page-meta";
import { workflowMeta, systemArticleHtml } from "../data/systems";
import type { SystemPath } from "../data/system-nav";

export function SystemsPage({ path }: { readonly path: SystemPath }) {
  const container = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    let article = articleRef.current;
    if (!article || article.dataset.workflowPath !== path) {
      article = takeWorkflowArticle(path);
      if (!article) {
        article = document.createElement("article");
        article.className = "systems-article";
        article.dataset.workflowPath = path;
        article.innerHTML = systemArticleHtml(path, new URLSearchParams(window.location.search));
      }
      articleRef.current = article;
    }
    container.current?.replaceChildren(article);
  }, [path]);
  useEffect(() => {
    function selectStep() {
      const article = articleRef.current;
      article?.querySelector('[aria-current="location"]')?.removeAttribute("aria-current");
      const step = document.getElementById(location.hash.slice(1));
      if (step?.matches(".workflow-steps > li") && article?.contains(step)) {
        step.setAttribute("aria-current", "location");
        step.focus({ preventScroll: true });
        step.scrollIntoView({ block: "start", behavior: "instant" });
      }
    }
    selectStep();
    window.addEventListener("hashchange", selectStep);
    return () => window.removeEventListener("hashchange", selectStep);
  }, [path]);
  useEffect(() => {
    const meta = workflowMeta(path);
    applyDocumentMeta({ ...meta, canonicalPath: path, ogType: "website" });
  }, [path]);
  return (
    <>
      <link rel="stylesheet" href="/styles/workflows.css" />
      <div ref={container} />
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
