// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { marked } from "marked";
import { CLI_SOURCE } from "./product";
import { MAC_SHARE_CARD_ALT, type RouteMetaEntry } from "./route-meta";
import { DIAGRAM_REVISION, SYSTEM_PATHS, WORKFLOWS, workflowPath, workflowStepHref, type SystemPath, type Workflow } from "./system-nav";
import { workflowCatalogHtml, workflowCatalogMarkdown, workflowIntro } from "./workflow-catalog";
import { stepRehearsalMarkdown } from "./workflow-rehearsal";
import { packageSource, workflowPreview } from "./workflow-preview";
import guideDiagram from "./workflow-diagrams/release-guide.json";
import reviewDiagram from "./workflow-diagrams/dependency-gate.json";
import batchDiagram from "./workflow-diagrams/compare-items.json";

import editorialDiagram from "./workflow-diagrams/editorial-missions.json";
import { editorialGuide } from "./workflow-editorial";

const diagrams = { "editorial-missions": editorialDiagram, "release-guide": guideDiagram, "dependency-gate": reviewDiagram, "compare-items": batchDiagram };
const description = "Browse reusable agent workflows, inspect their steps and see which parts have run on a released Vapor host.";
function meta(path: SystemPath, title: string, description: string): RouteMetaEntry {
  return { path, title, description, ogImage: "/og/vapor-app.png", ogVideo: "/og/vapor-app.mp4",
    ogAlt: MAC_SHARE_CARD_ALT, markdownHref: path + ".md" };
}
export function workflowMeta(path: SystemPath): RouteMetaEntry {
  if (path === "/workflows") return meta(path, "Workflows | Vapor", description);
  const { item } = selection(path);
  return meta(path, item.title + " | Vapor Workflows", item.summary);
}
export const SYSTEM_PAGE_META = Object.fromEntries(SYSTEM_PATHS.map(path => [path, workflowMeta(path)]));
const guide = `# Check a guide after each release

You ship a new version. Can someone following last week's guide still finish the first exercise? Give that question to a mission. It can fix a broken command, ask you whether an example still sounds right, and come back for the next release.

## How it runs

1. Your release script sends a release ID. The same ID can be retried.
2. Vapor starts a pass in the project when its host, subscription and Fuel budget allow.
3. The agent tries the exercise and records what happened. If it needs your judgment, it asks in Forum and saves the question as the next wake. Otherwise it waits for another release.
4. Read the result in Mission detail. Open pass history for measured Fuel and the model evidence available for each pass.`;

const instructions = `## Try it

Run this from the project directory on a computer with Vapor, a running daemon, Rex and an enrolled subscription.

\`\`\`sh
vapor mission create guide \\
  'After a release, try the first exercise. Fix steps you can verify. If a choice needs me, ask in Forum and checkpoint on the question. Otherwise checkpoint on the next release.published event.' \\
  --title 'Check the first exercise' --event release.published \\
  --class routine --daily-fuel 60 --capacity 90 --estimate 30

vapor mission signal guide release.published v1.8.0
vapor mission show guide
vapor mission passes guide
\`\`\`

Use the release ID your project actually shipped. If the check ends at a question, answer it in the project Forum. When you want the mission to take a break, run \`vapor mission pause guide\`.

## Try the recovery case

The macOS arm64 replay for Vapor 0.7.12 uses the published Vapor executables and local stand-ins for Rex and Claude. It exercises a restart, a Forum answer, a repeated event, and a pass whose measured Fuel exceeded its reservation. It runs without a live subscription. [Vapor release](https://github.com/vaportown/vapor/releases/tag/v0.7.12) · [Replay source](https://github.com/vaportown/vapor/blob/35c266f5f6b604c68f6ef58ba058bd35f567330b/scripts/test-mission-lifecycle.py) · [Mission guide](https://github.com/vaportown/vapor/blob/35c266f5f6b604c68f6ef58ba058bd35f567330b/docs/missions.md)`;

const article = (text: string) => marked.parse(text, { async: false })
  .replace(/<h2>(How it runs|Try it|Try the recovery case|Prerequisites and evidence)<\/h2>/g,
    (_, title: string) => `<h2 id="${title.toLowerCase().replaceAll(" ", "-")}">${title}</h2>`);
const source = (item: Workflow) => item.slug === "editorial-missions"
  ? `/system-diagrams/editorial-missions-${item.revision}.json`
  : `https://github.com/vaportown/vapor-diagrams/blob/${DIAGRAM_REVISION}/examples/systems/${item.diagram}.json`;
const program = `${CLI_SOURCE}/crates/vapor-program/tests/engine/tasks.rs`;
function evidence(item: Workflow): string {
  if (item.slug === "check-a-guide") return instructions;
  if (item.slug === "editorial-missions") return editorialGuide;
  const review = item.slug === "review-a-change";
  const fixture = review
    ? `[Read the scheduler replay](${program}#L450)`
    : `[Read the batch replay](${program}#L232)`;
  return `## Prerequisites and evidence\n\nUse the pinned Vapor program engine and its checked-in inputs. ${review
    ? "The scheduler replay starts two checks after the build. One fails. The other succeeds. The scheduler skips the summary because it requires both checks to succeed."
    : "The batch replay requests sessions without starting them. In the second round, y returns 3 before x returns 4. The report reads `x=4, y=3`. A second result for the same key or a late result from the previous round leaves the report unchanged. Use distinct keys such as x, y, and z. In this revision, a key like `constructor` can count as complete before its result arrives. A live workflow needs a batch limit and a policy for missing results."}\n\n${fixture} · [Inspect the pinned definition](${source(item)}).`;
}
function selection(path: SystemPath) {
  const item = WORKFLOWS.find(item => workflowPath(item) === path);
  if (!item) throw new RangeError("Unknown workflow");
  return { item, graph: diagrams[item.diagram] };
}
export function systemMarkdown(path: SystemPath): string {
  if (path === "/workflows") return workflowCatalogMarkdown(new URLSearchParams());
  const { item, graph } = selection(path);
  const steps = graph.columns.flatMap(column => column.cards).map(card => {
    const next = graph.arrows.filter(edge => edge.from === card.id).map(edge => edge.to);
    return `- [${card.title}](${workflowStepHref(item,card.id)}) — ${card.subtitle}${next.length ? " Next: " + next.join(", ") + "." : ""}`;
  });
  return [item.slug === "check-a-guide" ? guide : `# ${item.title}\n\n${item.summary}`, "## Steps", ...steps,
    `![${graph.ariaLabel}](/system-diagrams/${item.diagram}-light.svg)`, `[Diagram definition](${source(item)})`,
    ...(packageSource(item) ? [`[Portable definition and manifest](${packageSource(item)})`] : []),
    ...(item.slug === "check-a-guide" ? ["[Text diagram](/system-diagrams/release-guide.txt)"] : []), ...stepRehearsalMarkdown(item), evidence(item), ""].join("\n\n");
}

export function workflowEmbedHtml(path: SystemPath): string {
  const { item, graph } = selection(path);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${item.title} | Vapor Workflows</title><link rel="canonical" href="https://vapor.town${path}"><link rel="stylesheet" href="/styles/vapor-foundation.css"><link rel="stylesheet" href="/styles/workflows.css"></head><body class="workflow-embed"><main><h1>${item.title}</h1>${workflowPreview(item, graph, true)}<a href="${path}?rev=${item.revision}">Open full workflow</a></main></body></html>`;
}

// Only checked-in catalog values enter the HTML. Query values select existing rows.
export function systemArticleHtml(path: SystemPath, query = new URLSearchParams()): string {
  if (path === "/workflows") {
    return article(workflowIntro) + "<!--workflow-catalog-->" + workflowCatalogHtml(query) + "<!--/workflow-catalog-->";
  }
  const { item, graph } = selection(path);
  const packageUrl = packageSource(item);
  const sources = [`<a href="${path}?rev=${item.revision}&amp;view=embed">Open diagram</a>`,
    `<a href="${source(item)}">Diagram definition</a>`];
  if (packageUrl) sources.push(`<a href="${packageUrl}">Portable definition and manifest</a>`);
  if (item.slug === "check-a-guide") sources.push('<a href="/system-diagrams/release-guide.txt">Text diagram</a>');
  const intro = item.slug === "check-a-guide" ? guide : `# ${item.title}\n\n${item.summary}`;
  return [`<a class="system-back" href="/workflows" aria-label="Back to Workflows">‹ Back to Workflows</a>`,
    article(intro), workflowPreview(item, graph), `<p>${sources.join(" · ")}</p>`, article(evidence(item))
  ].join("\n");
}
