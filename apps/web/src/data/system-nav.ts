// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const DIAGRAM_REVISION = "fc2dfebcc6308a9178d0d678798b729f803c483b";
export const PACKAGE_SOURCE = "75e8a9abccd1df9ece16f3446c53cf3e5e7f12f7";
export const WORKFLOWS = [
  { slug: "check-a-guide", title: "Check a guide after each release", diagram: "release-guide",
    packageName: "release-guide", revision: "1cad9c42b556bca1b446eb54de8f2602ef2a7e3412d56d906942e0023d375626",
    summary: "Try the first exercise after a release. Record a fix or pause for an editorial decision.",
    purpose: "Documentation", mode: "Standing Mission", host: "macOS arm64", evidence: "Released host replay" },
  { slug: "review-a-change", title: "Review a change", diagram: "dependency-gate",
    packageName: "software-handoff", revision: "f90992d54b63112be830b17e1f7dfdf5627a9dfbb6e1928622d33752dcd5a17d",
    summary: "Run tests and an independent review after a build. Summarize when both checks succeed.",
    purpose: "Code review", mode: "Program example", host: "Program engine", evidence: "Engine fixture" },
  { slug: "compare-items", title: "Compare items in a batch", diagram: "compare-items",
    packageName: null, revision: DIAGRAM_REVISION,
    summary: "Request one session per item. Collect each result once and report in input order.",
    purpose: "Research", mode: "Program example", host: "Program engine", evidence: "Engine fixture" },
  { slug: "editorial-missions", title: "Maintain a buildlog and vision manifesto", diagram: "editorial-missions",
    packageName: null, revision: "809c52fe757df5e22c4437254ac8ad78487cb3543ff96a16968bbff5f552daf4",
    summary: "Track shipped changes and vision sources. Ask for an editorial decision when the evidence leaves a choice.",
    purpose: "Publishing", mode: "Standing Mission", host: "Host setup guide", evidence: "Editorial playbooks" },
] as const;
export type Workflow = typeof WORKFLOWS[number];
export type SystemPath = "/workflows" | `/workflows/${Workflow["slug"]}`;
export const workflowPath = (item: Workflow): SystemPath => `/workflows/${item.slug}`;
export const workflowStepHref = (item: Workflow, id: string) =>
  `${workflowPath(item)}?rev=${item.revision}#step-${encodeURIComponent(id)}`;
export const SYSTEM_PATHS: readonly SystemPath[] = ["/workflows", ...WORKFLOWS.map(workflowPath)];
export const FACETS = [
  ["purpose", "Purpose"], ["mode", "Adoption"], ["host", "Verified on"],
] as const;

export function matchingWorkflows(query: URLSearchParams): readonly Workflow[] {
  return WORKFLOWS.filter(item => FACETS.every(([field]) => !query.get(field) || item[field] === query.get(field)));
}

export function systemsLlmsSection(origin: string): string {
  return ["## Workflows", `- [Workflows](${origin}/workflows.md)`,
    ...WORKFLOWS.map(item => `- [${item.title}](${origin}${workflowPath(item)}.md)`)].join("\n");
}
