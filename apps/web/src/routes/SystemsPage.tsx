// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { CodeBlock } from "../components/CodeBlock";
import { CodeCopyButton } from "../components/CodeCopyButton";
import { WorkflowPractice } from "../components/WorkflowPractice";
import { takeWorkflowArticle } from "../lib/workflow-prerender";
import { applyDocumentMeta } from "../lib/page-meta";
import { workflowMeta, systemArticleHtml } from "../data/systems";
import type { SystemPath } from "../data/system-nav";

function enhance(article: HTMLElement) {
  const blocks = [...article.querySelectorAll<HTMLElement>("pre > code, [data-workflow-brief]")].map(code => {
    const frame = document.createElement("div");
    frame.className = "wf-code";
    const lang = code.classList.contains("language-sh") ? "sh" : code.classList.contains("language-json") ? "json" : "text";
    const text = code.textContent.trimEnd();
    (code.closest("pre") ?? code).replaceWith(frame);
    return { frame, text, lang };
  });
  const samples = [...article.querySelectorAll<HTMLElement>("[data-practice]")];
  return { blocks, samples };
}

function selectCode(frame: HTMLElement) {
  const code = frame.querySelector("code");
  if (!code) return;
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(code);
  selection?.removeAllRanges();
  selection?.addRange(range);
}

// Keep the links working as ordinary fragments before hydration. On a wide
// screen a map click can leave both the step and the diagram in view.
function selectStep(article: HTMLElement, hash: string, focus: boolean) {
  const steps = [...article.querySelectorAll<HTMLElement>(".workflow-steps > li")];
  const current = steps.find(step => step.id === hash);
  const active = current ?? steps[0];
  if (!active) return;
  const name = active.id.slice("step-".length);
  for (const step of steps) {
    step.hidden = step !== active;
    if (step === active) step.setAttribute("aria-current", "location");
    else step.removeAttribute("aria-current");
  }
  for (const node of article.querySelectorAll<HTMLElement>("[data-node]")) {
    if (node.dataset.node === name) node.setAttribute("aria-current", "step");
    else node.removeAttribute("aria-current");
  }
  for (const edge of article.querySelectorAll("[data-from]")) {
    edge.toggleAttribute("data-active", edge.getAttribute("data-from") === name || edge.getAttribute("data-to") === name);
  }
  if (!current || !focus) return;
  current.focus({ preventScroll: true });
  const { top, bottom } = current.getBoundingClientRect();
  if (top < 100 || bottom > window.innerHeight) {
    current.scrollIntoView({ block: "start", behavior: "instant" });
  }
}

export function SystemsPage({ path }: { readonly path: SystemPath }) {
  const navigate = useNavigate();
  const search = useRouterState({ select: state => state.location.searchStr });
  const hash = useRouterState({ select: state => state.location.hash });
  const container = useRef<HTMLDivElement>(null);
  const [content, setContent] = useState<ReturnType<typeof enhance>>();
  const articleRef = useRef<HTMLElement>(null);
  const filters = path === "/workflows" ? search : "";
  const focus = useRef(false);
  useLayoutEffect(() => {
    let article = articleRef.current;
    if (!article || article.dataset.workflowPath !== path || article.dataset.workflowSearch !== filters) {
      article = takeWorkflowArticle(path, location.search);
      if (!article) {
        article = document.createElement("article");
        article.className = "systems-article";
        article.dataset.workflowPath = path;
        article.innerHTML = systemArticleHtml(path, new URLSearchParams(filters));
      }
      article.dataset.workflowSearch = filters;
      articleRef.current = article;
      container.current?.replaceChildren(article);
      setContent(enhance(article));
    }
  }, [path, filters]);

  useLayoutEffect(() => {
    const article = articleRef.current;
    if (!article) return;
    const update = () => {
      selectStep(article, location.hash.slice(1), focus.current);
      focus.current = false;
    };
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [path, hash]);

  function inspect(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (!(event.target instanceof Element)) return;
    if (event.target.closest(".wf-map-return")) {
      const node = event.currentTarget.querySelector<HTMLElement>('[aria-current="step"]');
      if (!node) return;
      event.preventDefault();
      node.focus({ preventScroll: true });
      node.closest(".wf-diagram")?.scrollIntoView({ block: "center", behavior: "instant" });
      return;
    }
    const link = event.target.closest<HTMLAnchorElement>('a[href*="#step-"]');
    if (!link || link.pathname !== path || link.origin !== location.origin) return;
    const rev = new URL(link.href).searchParams.get("rev");
    if (!rev || !link.hash.startsWith("#step-")) return;
    const target = link.hash.slice(1);
    event.preventDefault();
    if (target === hash && articleRef.current) {
      selectStep(articleRef.current, target, true);
      return;
    }
    focus.current = true;
    void navigate({ to: path, search: { rev }, hash: target, resetScroll: false, hashScrollIntoView: false });
  }

  function move(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const nodes = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>("[data-node]")];
    const i = nodes.findIndex(node => node === event.target);
    if (i < 0) return;
    const offsets: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowDown: i + 1, Home: 0, End: nodes.length - 1 };
    const next = offsets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    nodes[(next + nodes.length) % nodes.length]?.focus();
  }

  useEffect(() => {
    const meta = workflowMeta(path);
    applyDocumentMeta({ ...meta, canonicalPath: path, ogType: "website" });
  }, [path]);
  return (
    <>
      <link rel="stylesheet" href="/styles/workflows.css" />
      <div ref={container} onClick={inspect} onKeyDown={move} />
      {content?.blocks.map(({ frame, text, lang }, i) => createPortal(
        <>
          <CodeBlock code={text} lang={lang} lineNumbers={false} copyable={false} />
          <CodeCopyButton text={text} lang={lang}
            label={lang === "text" ? "Copy brief" : lang === "json" ? "Copy JSON" : "Copy"} onCopyError={() => selectCode(frame)} />
        </>,
        frame, String(i),
      ))}
      {content?.samples.map(el => createPortal(<WorkflowPractice name={el.dataset.practice!} />, el, el.dataset.practice))}
    </>
  );
}
