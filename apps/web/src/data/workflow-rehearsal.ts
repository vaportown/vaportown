// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { escapeXml as esc } from "../lib/vapor-diagrams/render";
import { diffStyle } from "../lib/highlighter";
import type { Workflow } from "./system-nav";
import example from "./workflow-packages/release-guide-rehearsal.json";

const preview = example.preview;
const passage = preview.inputs["source.guide.exercise"];
const source = `https://github.com/vaportown/vapor-spec/blob/${example.spec_commit}/fixtures/workflows/rehearsal-case.json`;

function matches(item: Workflow) {
  return item.packageName != null && preview.package === "vapor-examples/" + item.packageName
    && item.revision === preview.revision;
}

const facts: [string, string][] = [
  ["Recipient", preview.recipient],
  ["Routing profile", `${preview.profile}, revision ${preview.profile_revision}`],
  ["Candidates", preview.candidates.map(c => `${c.model} (${c.available ? "available" : "unavailable"})`).join(", ")],
  ["Proposed model", preview.proposed_model],
  ["Proposed reservation", `${preview.fuel.would_reserve} Fuel`],
  ["Release", preview.inputs["source.release.id"]],
];

function linesHtml(lines: typeof passage.lines) {
  return `<ol class="rehearsal-lines" data-type="code" aria-label="Source lines">${lines.map(row => {
    const failed = row.kind === "failed_check";
    const style = failed ? "wf-failed" : diffStyle(row.text);
    return `<li${style ? ` class="${style}"` : ""} value="${row.line}">${failed ? "<strong>Failed check</strong> " : ""}<code>${esc(row.text)}</code></li>`;
  }).join("")}</ol>`;
}

// This is a public example from the pinned spec. Rendering needs neither a session nor a host.
export function stepRehearsalHtml(item: Workflow, step: string): string {
  if (!matches(item) || step !== preview.step) return "";
  return `<details class="workflow-rehearsal"><summary>Rehearse this step</summary>
    <p>Public example using a simulated host. Opening it runs no Mission and spends no Fuel.</p>
    <dl>${facts.map(([name, value]) => `<dt>${esc(name)}</dt><dd>${esc(value)}</dd>`).join("")}</dl>
    <h3>Proposed passage</h3>${linesHtml(passage.lines)}
    <p>${passage.omitted_lines} context lines omitted. Line numbers refer to the original exercise.</p>
    <details><summary>Read all ${example.original.length} source lines</summary>${linesHtml(example.original)}
      <p>Exercise revision <code>${esc(passage.revision)}</code></p><a href="${esc(source)}">Public source fixture</a>
    </details></details>`;
}

function linesMarkdown(lines: typeof passage.lines) {
  return lines.map(row => `    L${row.line}  ${row.kind === "failed_check" ? "[Failed check] " : ""}${row.text}`).join("\n");
}

export function stepRehearsalMarkdown(item: Workflow): string[] {
  if (!matches(item)) return [];
  return ["## Rehearse the guide check", "Public example using a simulated host. Opening it runs no Mission and spends no Fuel.",
    facts.map(([name, value]) => `- **${name}** · ${value}`).join("\n"),
    "### Proposed passage", linesMarkdown(passage.lines),
    `${passage.omitted_lines} context lines omitted.`, "### Original exercise", linesMarkdown(example.original),
    `Exercise revision \`${passage.revision}\`. [Public source fixture](${source}).`];
}
