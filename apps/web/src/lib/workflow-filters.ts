// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { workflowControls } from "../data/workflow-catalog";
import { matchingWorkflows } from "../data/system-nav";

// Links inside a named details group still support GET, modified clicks and
// one open disclosure at a time with scripting disabled.
export function dismissFilters(article: HTMLElement) {
  const current = () => article.querySelector<HTMLDetailsElement>(".wf-filter[open]");
  function close(event: Event) {
    const menu = current();
    if (menu && !menu.contains(event.target as Node)) menu.open = false;
  }
  function escape(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const menu = current();
    if (!menu) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector("summary")?.focus();
  }
  document.addEventListener("pointerdown", close);
  document.addEventListener("focusin", close);
  document.addEventListener("keydown", escape);
  return () => {
    document.removeEventListener("pointerdown", close);
    document.removeEventListener("focusin", close);
    document.removeEventListener("keydown", escape);
  };
}

export function moveInFilter(menu: HTMLDetailsElement, key: string) {
  const links = [...menu.querySelectorAll("a")];
  const current = links.findIndex(link => link === document.activeElement);
  const last = links.length - 1;
  let index: number;
  switch (key) {
    case "ArrowUp": index = current <= 0 ? last : current - 1; break;
    case "ArrowDown": index = current === last ? 0 : current + 1; break;
    case "Home": index = 0; break;
    case "End": index = last; break;
    default: {
      if (!menu.open || key.length !== 1 || key === " ") return false;
      index = links.findIndex(link => link.textContent.trim().toLowerCase().startsWith(key.toLowerCase()));
      if (index < 0) return false;
    }
  }
  menu.open = true;
  links[index]?.focus();
  return true;
}

// Leave the sample run, code selection and list intact while switching filters.
// Restore the originating control for keyboard activation and history changes.
export function filterCatalog(article: HTMLElement, search: string) {
  const controls = article.querySelector<HTMLElement>(".wf-controls")!;
  const focused = document.activeElement;
  const filter = focused?.closest<HTMLElement>(".wf-filter")?.dataset.filter;
  const restore = controls.contains(focused);
  const query = new URLSearchParams(search);
  const matches = matchingWorkflows(query);
  controls.innerHTML = workflowControls(query);
  for (const row of article.querySelectorAll<HTMLElement>("[data-workflow]")) {
    row.hidden = !matches.some(item => item.slug === row.dataset.workflow);
  }
  article.querySelector(".wf-status")!.textContent = matches.length === 1
    ? "1 workflow" : matches.length + " workflows";
  if (restore) {
    const next = filter ? '[data-filter="' + filter + '"] summary' : ".wf-tabs [aria-current]";
    controls.querySelector<HTMLElement>(next)?.focus({ preventScroll: true });
  }
}
