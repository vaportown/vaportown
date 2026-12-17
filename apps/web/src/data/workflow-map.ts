// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { escapeXml as esc } from "../lib/vapor-diagrams/render";
import type { DiagramSpec } from "../lib/vapor-diagrams/types";
import { workflowStepHref, type Workflow } from "./system-nav";

// Short captions for the same steps in the library's small, non-interactive maps.
const shortName: Record<string, string> = {
  release: "Release", check: "Check", wait: "Wait", ask: "Ask",
  build: "Build", tests: "Test", review: "Review", summarize: "Summary",
  round: "Start", map: "Map", join: "Collect",
  buildlog: "Changes", prompts: "Prompts", publish: "Publish",
};

// spec[impl workflow.diagram]
// The current corpus has three stages and at most two steps per stage. The
// diagram rotates on narrow screens. Keep real links and one DOM reading order.
export function workflowMap(item: Workflow, graph: DiagramSpec, compact = false) {
  if (graph.columns.length !== 3 || graph.columns.some(c => c.cards.length < 1 || c.cards.length > 2)) {
    throw new Error("Check the layout of " + item.slug);
  }
  const points = graph.columns.flatMap((column, i) => column.cards.map((card, j) => ({
    ...card, stage: i, x: 14 + 36 * i, y: column.cards.length === 1 ? 50 : 25 + 50 * j,
  })));
  const arrows = (vertical: boolean) => {
    const xy = (x: number, y: number) => vertical ? y + " " + x : x + " " + y;
    return (graph.arrows ?? []).map(edge => {
      const start = points.find(p => p.id === edge.from)!;
      const end = points.find(p => p.id === edge.to)!;
      const x = start.x + 14;
      const across = end.stage - start.stage === 2;
      const y = across ? start.y : end.y;
      const final = across ? end.x : end.x - 14;
      const top = start.y < 50;
      const lane = top ? 3 : 97;
      const branch = top ? 33 : 67;
      // The two editorial streams may reach Publish without an owner decision.
      const curve = across
        ? `M${xy(x, start.y)} L${xy(x + 4, start.y)} L${xy(x + 4, lane)} L${xy(final, lane)} L${xy(final, branch)}`
        : `M${xy(x, start.y)} C${xy(x + 5, start.y)} ${xy(final - 5, y)} ${xy(final, y)}`;
      const tip = across
        ? `M${xy(final - 1, branch + (top ? -3 : 3))} L${xy(final, branch)} L${xy(final + 1, branch + (top ? -3 : 3))}`
        : `M${xy(final - .85, y - 2.2)} L${xy(final, y)} L${xy(final - .85, y + 2.2)}`;
      return `<path data-from="${esc(start.id)}" data-to="${esc(end.id)}" d="${curve} ${tip}" vector-effect="non-scaling-stroke"/>`;
    }).join("");
  };
  const links = points.map((card, index) => {
    const style = `--stage:${card.x}%;--lane:${card.y}%`;
    if (compact) {
      const label = shortName[card.id];
      if (!label) throw new Error("Missing workflow caption for " + card.id);
      return `<span class="wf-mini-node" style="${style}">${esc(label)}</span>`;
    }
    const dual = graph.columns[card.stage]!.cards.length > 1;
    return `<a class="wf-node${dual ? " wf-dual" : ""}" data-node="${esc(card.id)}"
      href="${esc(workflowStepHref(item, card.id))}" aria-label="Inspect ${esc(card.title)}" aria-describedby="sample-${esc(card.id)}"
      style="${style}">
      <span class="wf-node-top">0${index + 1}<span class="wf-node-state" id="sample-${esc(card.id)}"></span></span>${esc(card.title)}
    </a>`;
  });
  if (compact) return `<div class="wf-mini" aria-hidden="true">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">${arrows(false)}</svg>${links.join("")}
  </div>`;
  return `<div class="wf-diagram" id="diagram">
    <div class="wf-surface" role="group" aria-label="Inspect a step">
      <svg class="wf-across" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${arrows(false)}</svg>
      <svg class="wf-down" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${arrows(true)}</svg>
      ${links.join("")}
    </div>
    <p>${esc(graph.ariaLabel)}</p>
  </div>`;
}

// The human decision at a fork belongs on its outgoing links. All targets
// still come from the admitted diagram, including the dependency join.
export function nextLabel(item: Workflow, from: string, to: string, title: string) {
  if (item.slug === "check-a-guide" && from === "check") {
    return to === "ask" ? "Needs a decision → Ask" : "Guide works → Wait";
  }
  if (item.slug === "editorial-missions" && from !== "ask") {
    return to === "ask" ? "Ambiguous → Ask" : "Verified → Publish";
  }
  return title + " →";
}

const notes: Record<Workflow["slug"], Record<string, string>> = {
  "check-a-guide": {
    release: "Send one ID per release. Reuse that ID if delivery fails so a retry refers to the same event.",
    check: "The exercise names a preset that disappeared. A typo has one obvious fix. A choice between two new sounds belongs to the author.",
    wait: "Save what passed and the next event to listen for. The Mission can stay idle until the next release.",
    ask: "Save the Forum question with the checkpoint. An answer lets the Mission continue when its host and fuel allow another pass.",
  },
  "review-a-change": {
    build: "Give the test runner and the reviewer the same revision. Each can begin as soon as the build succeeds.",
    tests: "Run the checks on the built revision. A failure blocks the summary even if the reviewer approves.",
    review: "Ask an independent reviewer to assess the same revision. A test result cannot substitute for a review.",
    summarize: "The summary needs both successes. In the recorded example one check fails, so this step is skipped.",
  },
  "compare-items": {
    round: "Give each item a distinct key and each batch a round number. Save the input order.",
    map: "In the sample, y finishes before x. Record each reply once. A reply from an older round belongs to another batch.",
    join: "Wait for all keys before reporting. The example shows x first because x came first in the input.",
  },
  "editorial-missions": {
    buildlog: "A merged change tells you what shipped. Keep its revision and the date with the entry.",
    prompts: "Read what the owner asked for. A passing simulator test alone cannot establish that everyone has access.",
    ask: "Ask whether the promise covers one tested device or every phone. Keep the answer with the source.",
    publish: "Check the generated page against its source. Resolve any open editorial decision before publishing.",
  },
};

export function stepNote(item: Workflow, id: string) {
  const note = notes[item.slug][id];
  if (!note) throw new Error("Missing step explanation for " + id);
  return note;
}
