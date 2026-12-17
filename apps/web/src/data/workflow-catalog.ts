// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SITE_META } from "./doc-nav";
import { FACETS, matchingWorkflows, WORKFLOWS, workflowPath, type Workflow } from "./system-nav";
import { loopMarkdown } from "./workflow-loop";
import { WORK } from "./work";

// Each entry says what a reader can actually do with it on the released host.
export const useCases = {
  "check-a-guide": {
    label: "Mission setup", action: "Set up a Mission", link: "Set up a release check",
    rule: "After a release, fix a broken step or ask the author which example to keep.",
    boundary: "Set up an event on your host. Your release script sends the signal for each new version.",
  },
  "review-a-change": {
    label: "Engine example", action: "Replay the test", link: "Try a failed check",
    rule: "Wait for tests and an independent review. A failed check stops the summary.",
    boundary: "This example runs in the program engine’s test suite. The requests use sample results.",
  },
  "compare-items": {
    label: "Engine example", action: "Replay the test", link: "Send sample replies",
    rule: "Collect results in any order. Ignore late or duplicate replies and report in the original order.",
    boundary: "The engine test simulates replies. It makes no requests to a live agent.",
  },
  "editorial-missions": {
    label: "Project guide", action: "Check the files", link: "Trace a publishing decision",
    rule: "Compare what shipped with what the owner asked for. Ask the owner when the evidence leaves a choice.",
    boundary: "Try the file checks in a copy of this website. The buildlog and News Missions require separate setup.",
  },
} as const;

export const workflowIntro = `# Workflows

${WORK.workflow} Decide when to stop, retry, or ask for help.`;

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

const setup: Record<Workflow["host"], string> = {
  "macOS arm64": "Vapor CLI",
  "Program engine": "Rust + Cargo",
  "Host setup guide": "Node.js 24",
};

type Facet = (typeof FACETS)[number][0];
const modes = [["", "All"], ["Standing Mission", "Missions"], ["Program example", "Engine tests"]] as const;
const options = (key: Facet) => [...new Set(WORKFLOWS.map(item => item[key]))];

// A filtered URL can be opened, bookmarked or changed before scripts load.
// Carry forward only known values. Never echo an arbitrary query in the HTML.
export function workflowControls(query: URLSearchParams) {
  const selected = new URLSearchParams();
  for (const [field] of FACETS) {
    const value = query.get(field);
    if (value && options(field).some(option => value === option)) selected.set(field, value);
  }

  function choice(field: Facet, value: string, label: string) {
    const params = new URLSearchParams(selected);
    if (value) params.set(field, value);
    else params.delete(field);
    const active = (query.get(field) || "") === value;
    const url = "/workflows" + (params.size ? "?" + params.toString().replaceAll("&", "&amp;") : "");
    return `<a href="${url}"${active ? ' aria-current="true"' : ""}>${label} <span>${matchingWorkflows(params).length}</span></a>`;
  }

  const menus = FACETS.filter(([field]) => field !== "mode").map(([field, label]) => {
    const display = (value: string) => field === "host" ? setup[value as Workflow["host"]] : value;
    const selectedValue = selected.get(field);
    const value = selectedValue && display(selectedValue);
    return `<details class="wf-filter" name="workflow-filter" data-filter="${field}">
      <summary${value ? ` aria-label="${label}, ${value}"` : ""}>${value || label}</summary>
      <div class="wf-options">${choice(field, "", field === "purpose" ? "All purposes" : "All setups")}
        ${options(field).map(option => choice(field, option, display(option))).join("")}
      </div></details>`;
  });
  const tabs = modes.map(([value, label]) => choice("mode", value, label)).join("");
  const count = matchingWorkflows(query).length;
  return `<nav class="wf-toolbar" aria-label="Filter workflows">
    <div class="wf-tabs">${tabs}</div>
    <div class="wf-menus">${menus.join("")}</div>
    ${count && (selected.has("host") || selected.has("purpose")) ? '<a class="wf-clear" href="/workflows">Clear filters</a>' : ""}
  </nav>
  <p id="workflow-empty"${count ? " hidden" : ""}>No workflows match these filters. <a href="/workflows">Show all workflows</a>.</p>`;
}

// spec[impl workflow.library]
// The Worker only replaces the controls and list visibility. Keep the diagrams
// in the built page, out of the request handler and its bundle.
export function applyWorkflowFilters(html: string, query: URLSearchParams): string {
  const matches = matchingWorkflows(query);
  return html
    .replace(/<!--workflow-controls-->[\s\S]*?<!--\/workflow-controls-->/, () =>
      "<!--workflow-controls-->" + workflowControls(query) + "<!--/workflow-controls-->")
    .replace(/(<li data-workflow="([\w-]+)")(?: hidden)?>/g, (_, tag: string, slug: string) =>
      tag + (matches.some(row => row.slug === slug) ? ">" : " hidden>"));
}

export function workflowCatalogHtml(query: URLSearchParams, preview: (item: Workflow) => string): string {
  const items = WORKFLOWS.map(item => {
    const info = useCases[item.slug];
    return `<li data-workflow="${item.slug}">
      <a class="wf-entry" href="${workflowPath(item)}" aria-label="${item.title}" aria-describedby="rule-${item.slug}">
        ${preview(item)}
        <div class="wf-description">
          <span class="wf-entry-meta">${info.label} <span>· ${setup[item.host]}</span></span>
          <h2>${item.title}</h2>
          <p id="rule-${item.slug}">${info.rule}</p>
        </div>
        <span class="wf-entry-footer">${info.link}<span aria-hidden="true">→</span></span>
      </a></li>`;
  });
  return applyWorkflowFilters(`<div class="wf-catalog">
    <div class="wf-controls"><!--workflow-controls--><!--/workflow-controls--></div>
    <span class="wf-status" role="status"></span>
    <ul class="workflow-list" data-type="ui">${items.join("")}</ul></div>`, query);
}

export function workflowCatalogMarkdown(query: URLSearchParams): string {
  const matches = matchingWorkflows(query);
  const entries = matches.map(item =>
    `## [${item.title}](${SITE_META.url}${workflowPath(item)})\n\n${item.summary}\n\n${useCases[item.slug].boundary}\n\n${item.mode} · ${item.host} · ${item.evidence}`);
  if (!entries.length) entries.push(`No workflows match these filters. [Show all workflows](${SITE_META.url}/workflows).`);
  return [workflowIntro, ...entries, loopMarkdown, workflowConcepts, workflowLimits, ""].join("\n\n")
    .replaceAll("](/", "](" + SITE_META.url + "/");
}
