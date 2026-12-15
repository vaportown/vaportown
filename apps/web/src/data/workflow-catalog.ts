// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SITE_META } from "./doc-nav";
import { FACETS, matchingWorkflows, WORKFLOWS, workflowPath, type Workflow } from "./system-nav";
import { loopMarkdown } from "./workflow-loop";
import { WORK } from "./work";

// Each entry says what a reader can actually do with it on the released host.
export const useCases = {
  "check-a-guide": {
    label: "Mission setup", action: "Set up a Mission", kind: "fork", link: "Set up a release check",
    rule: "After a release, fix a broken step or ask the author which example to keep.",
    boundary: "Set up an event on your host. Your release script sends the signal for each new version.",
  },
  "review-a-change": {
    label: "Engine example", action: "Replay the test", kind: "join", link: "Try a failed check",
    rule: "Wait for tests and an independent review. A failed check stops the summary.",
    boundary: "This example runs in the program engine’s test suite. The requests use sample results.",
  },
  "compare-items": {
    label: "Engine example", action: "Replay the test", kind: "batch", link: "Send sample replies",
    rule: "Collect results in any order. Ignore late or duplicate replies and report in the original order.",
    boundary: "The engine test simulates replies. It makes no requests to a live agent.",
  },
  "editorial-missions": {
    label: "Project guide", action: "Check the files", kind: "edit", link: "Trace a publishing decision",
    rule: "Separate what shipped from what was promised. Ask the owner when the evidence leaves a choice.",
    boundary: "Try the file checks in a copy of this website. The two standing Missions require separate setup.",
  },
} as const;

export const workflowIntro = `# Workflows

${WORK.workflow} Decide what happens when a test fails, a release arrives, or progress stalls.`;

export const workflowConcepts = `## When does a workflow help?

A **prompt** asks for a result. “Check the first exercise.” A **skill** teaches a method, such as how to load a preset and compare the sound.

A skill can cover many steps. A **workflow** sets the conditions for moving between them. If a preset is missing, pause for the author. If the exercise works, wait for another release.

A **Mission** keeps the goal, history, and fuel allowance for one project. Each visit is a pass. At a checkpoint the agent records what changed and what should bring it back.

For a one-off edit, start with a prompt. Reach for a workflow when you need to reject a change, wait for another result, or hand off a decision. Use a Mission when the work should continue after the session ends.

[Learn how Missions work](/docs/missions#repeat) · [Try a release check](/workflows/check-a-guide)`;

export const workflowLimits = `## Can I run a workflow?

Run \`vapor workflow list\` to find the two bundled examples, the release check and the change review. Copy a full link and pass it to \`vapor workflow show\` to inspect a step offline. Use \`vapor workflow open\` with the same link to explore the branches in a terminal. Opening a diagram starts no sessions.

To run the release check, create a Mission with the supplied brief and send a release event. The macOS arm64 replay for Vapor 0.7.12 uses local stand-ins for Rex and Claude.

The review and batch examples run as tests in the Vapor source tree. The JSON diagrams show how steps connect. Where a package is available, its definition also lists the permissions. The released CLI has no command to install and run those files.`;

export function miniDiagram(kind: (typeof useCases)[Workflow["slug"]]["kind"]) {
  const middle = kind === "join" ? [[36, 7], [36, 29]] : [[36, 18]];
  const start = kind === "edit" ? [[6, 7], [6, 29]] : [[6, 18]];
  const finish = kind === "fork" ? [[66, 7], [66, 29]] : [[66, 18]];
  const edges = (a: number[][], b: number[][]) => a.flatMap(([x, y]) => b.map(([to, ty]) =>
    `M${x} ${y} L${to} ${ty}`));
  const lines = kind === "batch" ? "M6 18H66 M6 18L36 7L66 18 M6 18L36 29L66 18"
    : [...edges(start, middle), ...edges(middle, finish), ...(kind === "edit" ? ["M6 7H56L66 18 M6 29H56L66 18"] : [])].join(" ");
  const points = kind === "batch" ? [...start, [36, 7], ...middle, [36, 29], ...finish] : [...start, ...middle, ...finish];
  return `<svg class="wf-mini" aria-hidden="true" width="72" height="36" viewBox="0 0 72 36">
    <path d="${lines}" fill="none" stroke="currentColor" stroke-width="1.5"/>
    ${points.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="4" stroke="currentColor" stroke-width="2" fill="${x === 6 ? "currentColor" : "var(--paper)"}"/>`).join("")}</svg>`;
}

// spec[impl workflow.library]
// A GET form works before hydration and without a client. Untrusted filter
// values only select an existing entry, never become part of the response.
export function workflowCatalogHtml(query: URLSearchParams): string {
  const matches = matchingWorkflows(query);
  const advanced = Boolean(query.get("purpose") || query.get("host") || !matches.length);
  const controls = FACETS.map(([field,label]) => {
    const options = [...new Set(WORKFLOWS.map(item => item[field]))];
    return `<label>${label}<select name="${field}"><option value="">All</option>${options.map(value =>
      `<option value="${value}"${query.get(field) === value ? " selected" : ""}>${value}</option>`).join("")}</select></label>`;
  });
  const modes = [["", "All"], ["Standing Mission", "Missions"], ["Program example", "Engine tests"]] as const;
  const tabs = modes.map(([mode,label]) => {
    const active = !advanced && (query.get("mode") || "") === mode;
    return `<a href="/workflows${mode ? "?mode=" + encodeURIComponent(mode) : ""}"${active ? ' aria-current="page"' : ""}>${label} <span>${WORKFLOWS.filter(item => !mode || item.mode === mode).length}</span></a>`;
  }).join("");
  const items = WORKFLOWS.map(item => {
    const info = useCases[item.slug];
    return `<li data-workflow="${item.slug}"${matches.includes(item) ? "" : " hidden"}>
      <a class="wf-entry" href="${workflowPath(item)}" aria-label="${item.title}">
        <div class="wf-entry-meta"><span>${info.label}</span>${miniDiagram(info.kind)}</div>
        <h2>${item.title}</h2><p>${info.rule}</p>
        <span class="wf-entry-footer">${info.link}<span aria-hidden="true">→</span></span>
      </a></li>`;
  });
  return `<div class="wf-catalog">
    <nav class="wf-tabs" aria-label="Workflow type">${tabs}</nav>
    <details class="wf-more"${advanced ? " open" : ""}><summary>Filters</summary>
      <form class="workflow-filters" method="get" action="/workflows">${controls.join("")}<button class="btn btn-primary">Apply</button><a href="/workflows">Reset</a></form>
    </details>
    <ul class="workflow-list">${items.join("")}</ul>
    <p id="workflow-empty"${matches.length ? " hidden" : ""}>No workflows match these filters. <a href="/workflows">Show all workflows</a>.</p></div>`;
}

export function applyWorkflowFilters(html: string, query: URLSearchParams): string {
  return html.replace(/<!--workflow-catalog-->[\s\S]*?<!--\/workflow-catalog-->/, () =>
    "<!--workflow-catalog-->" + workflowCatalogHtml(query) + "<!--/workflow-catalog-->");
}

export function workflowCatalogMarkdown(query: URLSearchParams): string {
  const matches = matchingWorkflows(query);
  const entries = matches.map(item =>
    `## [${item.title}](${SITE_META.url}${workflowPath(item)})\n\n${item.summary}\n\n${useCases[item.slug].boundary}\n\n${item.mode} · ${item.host} · ${item.evidence}`);
  if (!entries.length) entries.push(`No workflows match these filters. [Show all workflows](${SITE_META.url}/workflows).`);
  return [workflowIntro, ...entries, loopMarkdown, workflowConcepts, workflowLimits, ""].join("\n\n")
    .replaceAll("](/", "](" + SITE_META.url + "/");
}
