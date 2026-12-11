// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A visitor can edit the server-rendered form before the application loads.
// Adopt that same article, including its live form controls, on first mount.
let initial: HTMLElement | null = null;
export function rememberWorkflowArticle(root: HTMLElement) {
  initial = root.querySelector("article[data-workflow-path]");
  if (initial) initial.dataset.workflowSearch = new URLSearchParams(location.search).toString();
}
export function takeWorkflowArticle(path: string, search: string): HTMLElement | null {
  const article = initial;
  initial = null;
  return article?.dataset.workflowPath === path && article.dataset.workflowSearch === new URLSearchParams(search).toString()
    ? article : null;
}
