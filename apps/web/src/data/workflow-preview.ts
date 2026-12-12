// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { diagramLayout, escapeXml as esc } from "../lib/vapor-diagrams/render";
import type { DiagramSpec } from "../lib/vapor-diagrams/types";
import { PACKAGE_SOURCE, workflowStepHref, type Workflow } from "./system-nav";
import { stepRehearsalHtml } from "./workflow-rehearsal";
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
    return "status" in guard ? edge.from + " succeeds" : `${edge.from} succeeds with ${guard.field} = ${guard.equals}`;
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

// The browser, embedded documents and static HTML share this passive view.
// All geometry and step identities come from the same admitted diagram.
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
  const outline = cardPlacements.map(({card}) => {
    const next = (graph.arrows ?? []).filter(edge => edge.from === card.id);
    const facts = projection ? requirements(projection, card.id).filter(([,value]) => value) : [];
    return `<li tabindex="-1" id="step-${esc(card.id)}"><a href="${href(card.id)}">${esc(card.title)}</a><p>${esc(card.subtitle ?? "")}</p>${facts.length
      ? "<dl>" + facts.map(([key,value]) => `<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join("") + "</dl>" : ""}${stepRehearsalHtml(item, card.id)}${next.length
      ? "<small>Next · " + next.map(edge => `<a href="${href(edge.to)}">${esc(cardPlacements.find(p => p.card.id === edge.to)!.card.title)}</a>`).join(" · ") + "</small>" : ""}</li>`;
  }).join("");
  const declaration = projection?.mission.program?.possible_effects;
  const scheduler = declaration ? "<details><summary>Scheduler actions</summary><dl>" +
    Object.entries(declaration).map(([when,op]) => `<dt>${esc(when.replaceAll("_", " "))}</dt><dd>${esc(op)}</dd>`).join("") + "</dl></details>" : "";
  return `<div class="workflow-preview" data-workflow-id="${esc(projection?.package ?? graph.id)}" data-revision="${esc(item.revision)}">
    <figure id="diagram"><div class="workflow-map"><picture><source media="(prefers-color-scheme: dark)" srcset="/system-diagrams/${item.diagram}-dark.svg"><img src="/system-diagrams/${item.diagram}-light.svg" alt="${esc(graph.ariaLabel)}"></picture><svg viewBox="0 0 ${width} ${height}" role="group" aria-label="Inspect a step">${links}</svg></div></figure>
    <h2 id="steps">Steps</h2><ol class="workflow-steps">${outline}</ol>${scheduler}</div>`;
}
