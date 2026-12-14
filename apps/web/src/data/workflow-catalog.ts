// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SITE_META } from "./doc-nav";
import { FACETS, matchingWorkflows, WORKFLOWS, workflowPath } from "./system-nav";
import { WORK } from "./work";

// Only checked-in labels enter the page. A GET form works with or without JavaScript.
export function workflowCatalogHtml(query: URLSearchParams): string {
  const matches = matchingWorkflows(query);
  const controls = FACETS.map(([field,label]) => {
    const options = [...new Set(WORKFLOWS.map(item => item[field]))];
    return `<label>${label}<select name="${field}"><option value="">All</option>${options.map(value =>
      `<option value="${value}"${query.get(field) === value ? " selected" : ""}>${value}</option>`).join("")}</select></label>`;
  });
  return `<form class="workflow-filters" method="get" action="/workflows">${controls.join("")}<button>Apply</button><a href="/workflows">Reset</a></form>
    <ul class="workflow-list">${WORKFLOWS.map(item => `<li data-workflow="${item.slug}"${matches.includes(item) ? "" : " hidden"}>
      <h2><a href="${workflowPath(item)}">${item.title}</a></h2><p>${item.summary}</p>
      <small>${item.mode} · ${item.host} · ${item.evidence}</small></li>`).join("")}</ul>
    <p id="workflow-empty"${matches.length ? " hidden" : ""}>No workflows match these filters. <a href="/workflows">Show all workflows</a>.</p>`;
}

export function applyWorkflowFilters(html: string, query: URLSearchParams): string {
  return html.replace(/<!--workflow-catalog-->[\s\S]*?<!--\/workflow-catalog-->/, () => workflowCatalogHtml(query));
}

export const workflowIntro = `# Workflows\n\n${WORK.workflow} Open a Workflow to inspect its steps, prerequisites, and recorded evidence.`;

export function workflowCatalogMarkdown(query: URLSearchParams): string {
  const matches = matchingWorkflows(query);
  const entries = matches.map(item =>
    `## [${item.title}](${SITE_META.url}${workflowPath(item)})\n\n${item.summary}\n\n${item.mode} · ${item.host} · ${item.evidence}`);
  if (!entries.length) entries.push(`No workflows match these filters. [Show all workflows](${SITE_META.url}/workflows).`);
  return [workflowIntro, ...entries, ""].join("\n\n");
}
