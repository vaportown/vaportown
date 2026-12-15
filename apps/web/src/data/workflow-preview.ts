// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Renderer } from "marked";
import { diagramLayout, escapeXml as esc } from "../lib/vapor-diagrams/render";
import type { DiagramSpec } from "../lib/vapor-diagrams/types";
import { PACKAGE_SOURCE, workflowStepHref, type Workflow } from "./system-nav";
import { stepRehearsalHtml } from "./workflow-rehearsal";
import { SITE_META } from "./doc-nav";
import { nextLabel, stepNote, workflowMap } from "./workflow-map";
import guide from "./workflow-packages/release-guide.json";
import handoff from "./workflow-packages/software-handoff.json";

interface Projection {
  readonly package: string;
  readonly revision: string;
  readonly grants: Record<string, { kind: string; subject: string; recipient: string }>;
  readonly steps: readonly {
    id: string; label: string; role: string; primitive: string; inputs: readonly string[]; grants: readonly string[];
    on_failure: string; wait: { key?: string }; effects: readonly { operation: string }[];
  }[];
  readonly edges: readonly { from: string; to: string; guard: { field?: string; equals?: unknown } | { status: string } }[];
  readonly mission: { program: { possible_effects: Record<string, string> } | null };
}

const packages: Record<string, Projection> = { "release-guide": guide, "software-handoff": handoff };

export function packageSource(item: Workflow): string | null {
  return item.packageName && `https://github.com/vaportown/vapor-spec/tree/${PACKAGE_SOURCE}/fixtures/workflows/${item.packageName}`;
}

function requirements(projection: Projection, id: string): [string, string][] {
  const node = projection.steps.find(step => step.id === id);
  if (!node) throw new Error("Diagram step missing from pinned package");
  const conditions = projection.edges.filter(edge => edge.to === id).map(edge => {
    const guard = edge.guard;
    const before = projection.steps.find(step => step.id === edge.from)!.label;
    return "status" in guard ? before + " must succeed" : `${before} must succeed with ${guard.field} = ${guard.equals}`;
  });
  const permissions = node.grants.map(key => {
    const grant = projection.grants[key]!;
    return `${grant.kind} ${grant.subject} → ${grant.recipient}`;
  });
  return [
    ["Performer", node.role],
    ["Requires", conditions.join(" and ")],
    ["Inputs", node.inputs.join(", ")],
    ["Permissions requested", permissions.join(" · ")],
    ["Proposed actions", node.effects.map(e => e.operation).join(", ")],
    ["Waits for", node.wait.key ?? ""],
    ["On failure", node.on_failure],
  ];
}

// An excerpt of the package's definition.json, with the same prerequisite
// order, guard types, waits and failure rules as the pinned projection.
export function definitionExcerpt(item: Workflow, id: string) {
  const projection = item.packageName && packages[item.packageName];
  if (!projection) return null;
  const step = projection.steps.find(node => node.id === id);
  if (!step) throw new Error("Unknown workflow step");
  const after = projection.edges.filter(edge => edge.to === id).map(edge => ({
    step: edge.from, guard: edge.guard,
  }));
  return JSON.stringify({ id, role: step.role, after, wait: step.wait, on_failure: step.on_failure }, null, 2);
}

export function definitionSource(item: Workflow) {
  const directory = packageSource(item);
  return directory && directory.replace("/tree/", "/blob/") + "/definition.json";
}

// Render the same escaped code blocks as the Markdown instructions for
// readers without JavaScript. SystemsPage adds highlighting and copying.
function staticCode(text: string, lang: "sh" | "json") {
  return new Renderer().code({ type: "code", raw: text, text, lang });
}

function definitionHtml(item: Workflow, id: string) {
  const excerpt = definitionExcerpt(item, id);
  if (!excerpt) return "";
  const file = definitionSource(item);
  return `<details><summary>Read the JSON rule</summary>
    <p>Each condition in <code>after</code> must hold before this step can start.
    <code>wait</code> names what it waits for. This excerpt comes from the <a href="${file}">full definition</a>.</p>
    ${staticCode(excerpt, "json")}</details>`;
}

// These are the two portable definitions bundled with the released terminal viewer.
export const viewerCommand = (item: Workflow, step: string) =>
  `vapor workflow show '${SITE_META.url}${workflowStepHref(item, step)}'`;

// Both layouts link to the same immutable step. The standalone embed stays passive.
export function workflowPreview(item: Workflow, graph: DiagramSpec, embedded = false): string {
  const { width, height, cardPlacements } = diagramLayout(graph);
  const projection = item.packageName ? packages[item.packageName] : undefined;
  if (projection && projection.revision !== item.revision) throw new Error("Workflow revision mismatch");
  const href = (id: string) => esc(embedded
    ? workflowStepHref(item, id).replace("#step-", "&view=embed#step-")
    : workflowStepHref(item, id));
  const links = cardPlacements.map(({card, rect}) =>
    `<a href="${href(card.id)}" aria-label="Inspect ${esc(card.title)}"><rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}" rx="6"/></a>`
  ).join("");
  const outline = cardPlacements.map(({card}, index) => {
    const next = (graph.arrows ?? []).filter(edge => edge.from === card.id);
    const facts = projection ? requirements(projection, card.id).filter(([,value]) => value) : [];
    const fields = facts.length ? "<dl>" + facts.map(([key,value]) =>
      `<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join("") + "</dl>" : "";
    const nextSteps = next.map(edge => {
      const title = cardPlacements.find(p => p.card.id === edge.to)!.card.title;
      return `<a href="${href(edge.to)}">${esc(embedded ? title : nextLabel(item, card.id, edge.to, title))}</a>`;
    });
    const intro = embedded ? "" : `<span class="wf-kicker">Step ${index + 1} of ${cardPlacements.length}</span>`;
    const details = embedded ? fields : fields && `<details><summary>Inputs and permissions</summary>${fields}${definitionHtml(item, card.id)}</details>`;
    const viewer = !embedded && item.packageName
      ? `<details><summary>Inspect in the CLI</summary>
          <p>Read this step offline. Opening a diagram starts no sessions.</p>
          ${staticCode(viewerCommand(item, card.id), "sh")}
          <p>Revision unavailable? Run <code>vapor workflow list</code> to find the links bundled with your version.</p>
        </details>` : "";
    const onward = nextSteps.length
      ? `<small class="wf-next">${embedded ? "Next · " : ""}${nextSteps.join(embedded ? " · " : "")}</small>`
      : embedded ? "" : `<small class="wf-next"><a href="#instructions">See how to try it ↓</a></small>`;
    return `<li tabindex="-1" id="step-${esc(card.id)}">${intro}<a class="wf-step-name" href="${href(card.id)}">${esc(card.title)}</a>
      <p>${esc(card.subtitle ?? "")}</p>${!embedded ? `<p>${esc(stepNote(item, card.id))}</p>` : ""}
      ${onward}${stepRehearsalHtml(item, card.id)}${details}${viewer}</li>`;
  }).join("");
  const declaration = projection?.mission.program?.possible_effects;
  const scheduler = declaration ? "<details><summary>Scheduler actions</summary><dl>" +
    Object.entries(declaration).map(([when,op]) => `<dt>${esc(when.replaceAll("_", " "))}</dt><dd>${esc(op)}</dd>`).join("") + "</dl></details>" : "";
  const picture = `<picture><source media="(prefers-color-scheme: dark)" srcset="/system-diagrams/${item.diagram}-dark.svg"><img src="/system-diagrams/${item.diagram}-light.svg" alt="${esc(graph.ariaLabel)}"></picture>`;
  const steps = `<h2 id="steps">Steps</h2><ol class="workflow-steps">${outline}</ol>${scheduler}`;
  const layout = embedded
    ? `<figure id="diagram"><div class="workflow-map">${picture}<svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Inspect a step">${links}</svg></div></figure>${steps}`
    : `<div class="wf-workspace">
      <div class="wf-map-col">
        <div class="wf-map-label"><h2>Explore the steps</h2><span>Choose a step to see what happens.</span></div>
        ${workflowMap(item, graph)}
        ${item.slug === "review-a-change" || item.slug === "compare-items"
          ? `<div data-practice="${item.slug}"></div>` : ""}
      </div>
      <section class="wf-inspector" aria-labelledby="steps">${steps}
        <a class="wf-map-return" href="#diagram">↑ Back to diagram</a>
      </section>
    </div>
    <details class="wf-original"><summary>Original diagram</summary><figure>${picture}</figure></details>`;
  return `<div class="workflow-preview" data-workflow-id="${esc(projection?.package ?? graph.id)}" data-revision="${esc(item.revision)}">${layout}</div>`;
}
