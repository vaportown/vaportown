// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { marked, Renderer, type Tokens } from "marked";
import { markedHarnessText } from "../lib/harness-names";
import { CLI_SOURCE } from "./product";
import { MAC_SHARE_CARD_ALT, type RouteMetaEntry } from "./route-meta";
import { DIAGRAM_REVISION, SYSTEM_PATHS, WORKFLOWS, workflowPath, workflowStepHref, type SystemPath, type Workflow } from "./system-nav";
import { loopHtml } from "./workflow-loop";
import { nextLabel, stepNote, workflowMap } from "./workflow-map";
import { useCases, workflowCatalogHtml, workflowCatalogMarkdown, workflowIntro, workflowConcepts, workflowLimits } from "./workflow-catalog";
import { stepRehearsalMarkdown } from "./workflow-rehearsal";
import { definitionSource, packageSource, workflowPreview, viewerCommand } from "./workflow-preview";
import guideDiagram from "./workflow-diagrams/release-guide.json";
import reviewDiagram from "./workflow-diagrams/dependency-gate.json";
import batchDiagram from "./workflow-diagrams/compare-items.json";

import editorialDiagram from "./workflow-diagrams/editorial-missions.json";
import { editorialGuide } from "./workflow-editorial";

const diagrams = { "editorial-missions": editorialDiagram, "release-guide": guideDiagram, "dependency-gate": reviewDiagram, "compare-items": batchDiagram };
const description = "See how coding agent workflows branch, wait for approval and keep the best result. Try a local example or set up a recurring Vapor Mission.";
function meta(path: SystemPath, title: string, description: string): RouteMetaEntry {
  return { path, title, description, ogImage: "/og/vapor-app.png", ogVideo: "/og/vapor-app.mp4",
    ogAlt: MAC_SHARE_CARD_ALT, markdownHref: path + ".md" };
}
export function workflowMeta(path: SystemPath): RouteMetaEntry {
  if (path === "/workflows") return meta(path, "AI agent workflows for code review and release checks | Vapor", description);
  const { item } = selection(path);
  return meta(path, item.title + " | Vapor Workflows", item.summary);
}
export const SYSTEM_PAGE_META = Object.fromEntries(SYSTEM_PATHS.map(path => [path, workflowMeta(path)]));
const guide = `# Check a guide after each release

Will the first exercise in last week’s guide still work after a release? Fix a broken command. Ask the author which sound to use if a preset disappeared.`;

const how = `## How it runs

1. Your release script sends a release ID. The same ID can be retried.
2. Vapor starts a pass in the project when its host, subscription and Fuel budget allow.
3. The agent tries the exercise and records what happened. If it needs your judgment, it asks in Forum and saves the question as the next wake. Otherwise it waits for another release.
4. Read the result in Mission detail. Open pass history for measured Fuel and the model evidence available for each pass.`;

// spec[impl workflow.example]
const instructions = `## Try it

On the host, open your project directory. You need Vapor, the running daemon, Rex and an enrolled subscription. [Check the host](/docs/missions#standing-brief) and look for a ready harness. Skip the setup conversation if you use the commands below. Work in a Git checkout the host recognizes, such as \`~/src/synth\`.

\`\`\`sh
vapor doctor
vapor rex status
vapor mission list
\`\`\`

### Create the Mission once

This brief asks the agent to edit the guide. Try it in a disposable checkout first. Pick an unused ID. Here we use \`guide\`. Adjust the daily fuel allowance, capacity and estimate for your project. The example starts with 90 fuel and reserves 30 per pass.

\`\`\`sh
vapor mission create guide \\
  'After a release, try the first exercise. Fix steps you can verify. If a choice needs me, ask in Forum and checkpoint on the question. Otherwise checkpoint on the next release.published event.' \\
  --title 'Check the first exercise' --event release.published \\
  --class routine --daily-fuel 60 --capacity 90 --estimate 30
\`\`\`

Look for \`waiting for event release.published\`. If you see a conflict, run \`vapor mission show guide\` to check the existing Mission before trying a different ID. If you change the ID, replace \`guide\` in the following commands too.

### Signal a release

Sending the signal makes the Mission eligible to run. Use the ID your project shipped. Replace \`v1.8.0\` below. Send this from your release script on the host. A pass uses your AI subscription and fuel.

\`\`\`sh
vapor mission signal guide release.published v1.8.0
\`\`\`

### Inspect the pass

\`\`\`sh
vapor mission show guide
vapor mission passes guide
\`\`\`

If delivery fails, retry with the same release ID. A retry with the same ID won’t schedule another pass. Look for one pass in the history. Answer an open question in the project Forum. If the Mission is waiting for fuel, it keeps the wake until a refill or a grant covers the next pass. [Check what the Mission is waiting for](/docs/missions#return).

To pause future passes, run \`vapor mission pause guide\`. A pass that has already started can reach its checkpoint. Use \`vapor mission resume guide\` when you’re ready.

## Try the recovery case

The macOS arm64 replay for Vapor 0.7.12 uses the published Vapor executables and local stand-ins for Rex and Claude. It exercises a restart, a Forum answer, a repeated event, and a pass whose measured Fuel exceeded its reservation. It runs without a live subscription. [Vapor release](https://github.com/vaportown/vapor/releases/tag/v0.7.12) · [Replay source](https://github.com/vaportown/vapor/blob/35c266f5f6b604c68f6ef58ba058bd35f567330b/scripts/test-mission-lifecycle.py) · [Mission guide](https://github.com/vaportown/vapor/blob/35c266f5f6b604c68f6ef58ba058bd35f567330b/docs/missions.md)`;

class WorkflowRenderer extends Renderer {
  override text(token: Tokens.Text | Tokens.Escape) {
    const text = super.text(token);
    return token.type === "text" && !token.tokens && !token.escaped ? markedHarnessText(text) : text;
  }
}

const article = (text: string) => marked.parse(text, { async: false, renderer: new WorkflowRenderer() })
  .replace(/<h2>(How it runs|Try it|Try the recovery case|Prerequisites and evidence)<\/h2>/g,
    (_, title: string) => `<h2 id="${title.toLowerCase().replaceAll(" ", "-")}">${title}</h2>`);
const source = (item: Workflow) => item.slug === "editorial-missions"
  ? `/system-diagrams/editorial-missions-${item.revision}.json`
  : `https://github.com/vaportown/vapor-diagrams/blob/${DIAGRAM_REVISION}/examples/systems/${item.diagram}.json`;
const program = `${CLI_SOURCE}/crates/vapor-program/tests/engine/tasks.rs`;
function evidence(item: Workflow): string {
  if (item.slug === "check-a-guide") return how + "\n\n" + instructions;
  if (item.slug === "editorial-missions") return editorialGuide;
  const review = item.slug === "review-a-change";
  const fixture = review
    ? `[Read the scheduler replay](${program}#L450)`
    : `[Read the batch replay](${program}#L232)`;
  return `## Prerequisites and evidence\n\nRun this test from a checkout of the same Vapor release. ${review
    ? "The scheduler replay starts two checks after the build. One fails. The other succeeds. The scheduler skips the summary because it requires both checks to succeed."
    : "The batch replay requests sessions without starting them. In the second round, y returns 3 before x returns 4. The report reads `x=4, y=3`. A second result for the same key or a late result from the previous round leaves the report unchanged. Use distinct keys such as x, y, and z. The replay waits for every key, including `constructor`. A live workflow needs a batch limit and a policy for missing results."}\n\nFrom the [Vapor source tree](${CLI_SOURCE.replace("/blob/", "/tree/")}) with Rust and Cargo installed, run the matching fixture. It uses local sample inputs.\n\n\`\`\`sh\ncargo test --locked -p vapor-program --test engine -- ${review ? "t12_" : "t08_"}\n\`\`\`\n\n${fixture} · [Inspect the pinned definition](${source(item)}).`;
}
function selection(path: SystemPath) {
  const item = WORKFLOWS.find(item => workflowPath(item) === path);
  if (!item) throw new RangeError("Unknown workflow");
  return { item, graph: diagrams[item.diagram] };
}
export function systemMarkdown(path: SystemPath): string {
  if (path === "/workflows") return workflowCatalogMarkdown(new URLSearchParams());
  const { item, graph } = selection(path);
  const cards = graph.columns.flatMap(column => column.cards);
  const steps = cards.map(card => {
    const next = graph.arrows.filter(edge => edge.from === card.id).map(({ to }) => {
      const title = cards.find(c => c.id === to)!.title;
      const label = nextLabel(item, card.id, to, title).replace(/ →$/, "");
      return `[${label}](${workflowStepHref(item, to)})`;
    });
    return `- [${card.title}](${workflowStepHref(item, card.id)}) — ${card.subtitle} ${stepNote(item, card.id)}${next.length ? " Next · " + next.join(" · ") + "." : ""}`;
  });
  return [item.slug === "check-a-guide" ? guide : `# ${item.title}\n\n${item.summary}`, useCases[item.slug].boundary, "## Steps", ...steps,
    `![${graph.ariaLabel}](/system-diagrams/${item.diagram}-light.svg)`, `[Diagram definition](${source(item)})`,
    ...(packageSource(item) ? [`[Portable definition and manifest](${packageSource(item)})`] : []),
    ...(item.slug === "check-a-guide" ? ["[Text diagram](/system-diagrams/release-guide.txt)"] : []),
    ...(item.packageName ? [`## Inspect a step offline\n\nIn the [JSON definition](${definitionSource(item)}), each condition in \`after\` must hold before the step can start. \`wait\` names what it waits for. \`on_failure\` says what happens if the step fails.\n\nUse Vapor’s bundled viewer to read the first step. Opening a diagram starts no sessions.\n\n\`\`\`sh\n${viewerCommand(item, cards[0]!.id)}\n\`\`\``] : []),
    ...stepRehearsalMarkdown(item), evidence(item), ""].join("\n\n");
}

export function workflowEmbedHtml(path: SystemPath): string {
  const { item, graph } = selection(path);
  return `<!doctype html><html lang="en" data-theme="system"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${item.title} | Vapor Workflows</title><link rel="canonical" href="https://vapor.town${path}"><link rel="stylesheet" href="/styles/vapor-foundation.css?v=9eec8038a2f1"><link rel="stylesheet" href="/styles/workflows.css?v=3f29bd6a4779"><link rel="stylesheet" href="/styles/workflow-code.css?v=1d7a068a04ed"></head><body class="workflow-embed"><main><h1>${item.title}</h1>${workflowPreview(item, graph, true)}<a href="${path}?rev=${item.revision}">Open full workflow</a></main></body></html>`;
}

// Only checked-in catalog values enter the HTML. Query values select existing rows.
export function systemArticleHtml(path: SystemPath, query = new URLSearchParams()): string {
  if (path === "/workflows") {
    return [
      `<header class="wf-head"><div>${article(workflowIntro)}</div>
        <nav aria-label="Workflow resources"><a href="#improve">Try a sample</a><a href="/docs/missions#repeat">Mission guide</a><a href="/workflows.md">Markdown</a></nav>
      </header>`,
      workflowCatalogHtml(query, item => workflowMap(item, diagrams[item.diagram], true)),
      loopHtml(),
      `<div class="wf-learn"><section>${article(workflowConcepts)}</section><section>${article(workflowLimits)}</section></div>`,
    ].join("\n");
  }
  const { item, graph } = selection(path);
  const packageUrl = packageSource(item);
  const sources = [`<a href="${path}?rev=${item.revision}&amp;view=embed">Open diagram</a>`,
    `<a href="${source(item)}">Diagram definition</a>`];
  if (packageUrl) sources.push(`<a href="${packageUrl}">Portable definition and manifest</a>`);
  if (item.slug === "check-a-guide") sources.push('<a href="/system-diagrams/release-guide.txt">Text diagram</a>');
  const intro = item.slug === "check-a-guide" ? guide : `# ${item.title}\n\n${item.summary}`;
  const info = useCases[item.slug];
  return [
    `<nav class="wf-crumbs" aria-label="Workflow resources">
      <a class="system-back" href="/workflows" aria-label="Back to Workflows">← Workflows</a>
      <span class="wf-kicker">${info.label}</span><a href="${path}.md">Markdown</a>
    </nav>`,
    `<header class="wf-head"><div>${article(intro)}</div>
      <a class="btn btn-primary wf-action" href="#instructions">${info.action} ↓</a></header>`,
    workflowPreview(item, graph),
    `<nav class="wf-sources" aria-label="Workflow files">${sources.join(" ")}</nav>`,
    `<div class="wf-instructions" id="instructions"><aside><h2>${info.action}</h2>
      <p>${info.boundary}</p><p class="wf-proof" data-type="ui">${item.evidence} · ${item.host}</p><a href="/docs/missions#repeat">When to use a Mission →</a></aside>
      <div>${article(evidence(item))}</div></div>`,
  ].join("\n");
}
