// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { CodeBlock } from "../components/CodeBlock";
import { NerdGlyph } from "@vaportown/ui";
import { CodeCopyButton, useCodeCopy } from "../components/CodeCopyButton";
import { WorkflowPractice } from "../components/WorkflowPractice";
import { dismissFilters, filterCatalog, moveInFilter } from "../lib/workflow-filters";
import { markWorkflowCommands, workflowCodeTitle } from "../lib/workflow-code";
import { takeWorkflowArticle } from "../lib/workflow-prerender";
import { applyDocumentMeta } from "../lib/page-meta";
import { workflowMeta, systemArticleHtml } from "../data/systems";
import type { SystemPath } from "../data/system-nav";

function enhance(article: HTMLElement) {
  const blocks = [...article.querySelectorAll<HTMLElement>("pre > code, [data-workflow-brief]")].map(code => {
    const rendered = code.closest<HTMLElement>(".wf-code");
    const frame = rendered ?? document.createElement("div");
    frame.className = "wf-code";
    const lang = code.closest<HTMLElement>("[data-code-lang]")?.dataset.codeLang
      ?? [...code.classList].find(token => token.startsWith("language-"))?.slice(9) ?? "text";
    const text = code.textContent.trimEnd();
    if (!rendered) (code.closest("pre") ?? code).replaceWith(frame);
    return { frame, text, lang, rendered };
  });
  const samples = [...article.querySelectorAll<HTMLElement>("[data-practice]")];
  // Replace the worked example with its editable version on first mount.
  for (const sample of samples) sample.replaceChildren();
  const shares = [...article.querySelectorAll<HTMLElement>("[data-copy-step]")].map(frame => {
    const link = frame.closest("li")!.querySelector<HTMLAnchorElement>(".wf-step-name")!;
    return { frame, href: link.href };
  });
  return { blocks, samples, shares };
}

function StepLink({ href }: { href: string }) {
  const { copy, copied } = useCodeCopy({ text: href, lang: "text" });
  const fallback = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (copied === false) {
      fallback.current?.focus({ preventScroll: true });
      fallback.current?.select();
    }
  }, [copied]);
  return <>
    <button className="btn wf-share" type="button" onClick={copy} aria-live="polite">
      <NerdGlyph name={copied ? "check" : "copy"} size="sm" />
      {copied ? "Copied" : copied === false ? "Retry copy" : "Copy step link"}
    </button>
    {copied === false && <label className="wf-copy-fallback">
      Select the step link to copy it
      <input ref={fallback} value={href} readOnly onFocus={event => event.target.select()} />
    </label>}
  </>;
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

function returnToDiagram(container: HTMLElement) {
  const node = container.querySelector<HTMLElement>('.wf-node[aria-current="step"]');
  if (!node) return false;
  node.focus({ preventScroll: true });
  node.closest(".wf-diagram")?.scrollIntoView({ block: "center", behavior: "instant" });
  return true;
}

// The map rotates on phones. Move toward the closest step in the requested
// direction at a fork. Keep linear wraparound at the edges of the diagram.
function adjacentStep(nodes: HTMLAnchorElement[], index: number, key: string) {
  if (key === "Home") return nodes[0];
  if (key === "End") return nodes.at(-1);
  const horizontal = key === "ArrowRight" || key === "ArrowLeft";
  if (!horizontal && key !== "ArrowDown" && key !== "ArrowUp") return;
  const sign = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
  // Compare positions in the diagram's 100 × 100 grid. Pixel distances
  // would skip a fork when a vertical map becomes wider than it is tall.
  const map = nodes[index]!.closest(".wf-surface")!.getBoundingClientRect();
  const center = (node: HTMLAnchorElement) => {
    const box = node.getBoundingClientRect();
    return {
      x: Math.round(100 * (box.x + box.width / 2 - map.x) / map.width),
      y: Math.round(100 * (box.y + box.height / 2 - map.y) / map.height),
    };
  };
  const origin = center(nodes[index]!);
  let distance = Infinity;
  let nearest = nodes[(index + sign + nodes.length) % nodes.length];
  for (const node of nodes) {
    const { x, y } = center(node);
    const along = sign * (horizontal ? x - origin.x : y - origin.y);
    const across = Math.abs(horizontal ? y - origin.y : x - origin.x);
    if (along > 0 && along >= across && along + across < distance) {
      nearest = node;
      distance = along + across;
    }
  }
  return nearest;
}

// Keep the links working as ordinary fragments before hydration. On a wide
// screen a map click can leave both the step and the diagram in view.
function selectStep(article: HTMLElement, hash: string, focus: boolean) {
  const steps = [...article.querySelectorAll<HTMLElement>(".workflow-steps > li")];
  const current = steps.find(step => step.id === hash);
  // Jumping to the instructions or diagram leaves the inspected step in place.
  const selected = hash && !hash.startsWith("step-") ? steps.find(step => step.hasAttribute("aria-current")) : null;
  const active = current ?? selected ?? steps[0];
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
    if (article && article.dataset.workflowPath === path) {
      if (article.dataset.workflowSearch !== filters) filterCatalog(article, filters);
    } else {
      article = takeWorkflowArticle(path, location.search);
      if (!article) {
        article = document.createElement("article");
        article.className = "systems-article";
        article.dataset.workflowPath = path;
        article.innerHTML = markWorkflowCommands(systemArticleHtml(path, new URLSearchParams(filters)));
      }
      articleRef.current = article;
      container.current?.replaceChildren(article);
      setContent(enhance(article));
    }
    article.dataset.workflowSearch = filters;
  }, [path, filters]);

  useEffect(() => {
    if (path === "/workflows" && articleRef.current) return dismissFilters(articleRef.current);
  }, [path]);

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
    const choice = event.target.closest<HTMLAnchorElement>(".wf-controls a");
    if (choice) {
      event.preventDefault();
      const menu = choice.closest("details");
      if (menu) {
        menu.open = false;
        menu.querySelector("summary")?.focus({ preventScroll: true });
      }
      void navigate({ to: "/workflows", search: Object.fromEntries(new URL(choice.href).searchParams),
        resetScroll: false, hashScrollIntoView: false });
      return;
    }
    if (event.target.closest(".wf-map-return")) {
      if (returnToDiagram(event.currentTarget)) event.preventDefault();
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
    if (!(event.target instanceof Element)) return;
    const menu = event.target.closest<HTMLDetailsElement>(".wf-filter");
    if (menu && moveInFilter(menu, event.key)) {
      event.preventDefault();
      return;
    }
    if (event.key === "Escape" && event.target.closest(".wf-inspector")) {
      const disclosure = event.target.closest<HTMLDetailsElement>("details[open]");
      if (disclosure) {
        disclosure.open = false;
        disclosure.querySelector("summary")?.focus();
      } else returnToDiagram(event.currentTarget);
      event.preventDefault();
      return;
    }
    if (!event.target.matches("[data-node]")) return;
    const nodes = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>("[data-node]")];
    const next = adjacentStep(nodes, nodes.findIndex(node => node === event.target), event.key);
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  useEffect(() => {
    const meta = workflowMeta(path);
    applyDocumentMeta({ ...meta, canonicalPath: path, ogType: "website" });
  }, [path]);
  return (
    <>
      <link rel="stylesheet" href="/styles/workflows.css?v=3f29bd6a4779" />
      <link rel="stylesheet" href="/styles/workflow-code.css?v=1d7a068a04ed" />
      {/* Result links inside the portals must bubble through the same handler as map links. */}
      <div ref={container} onClick={inspect} onKeyDown={move}>
        {content?.blocks.map(({ frame, text, lang, rendered }, i) => createPortal(
          <>
            {!rendered && <CodeBlock code={text} lang={lang} title={workflowCodeTitle(lang)}
              lineNumbers={false} copyable={false} preserveSelection />}
            <CodeCopyButton text={text} lang={lang}
              label={lang === "text" ? "Copy brief" : lang === "json" ? "Copy JSON" : "Copy"} onCopyError={() => selectCode(frame)} />
          </>,
          frame, String(i),
        ))}
        {content?.shares.map(({ frame, href }) => createPortal(<StepLink href={href} />, frame, href))}
        {content?.samples.map(el => createPortal(<WorkflowPractice name={el.dataset.practice!} />, el, el.dataset.practice))}
      </div>
    </>
  );
}
