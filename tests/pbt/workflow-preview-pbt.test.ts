// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import fc from "fast-check";
import { diagramLayout } from "../../apps/web/src/lib/vapor-diagrams/render.ts";
import { FACETS, WORKFLOWS, matchingWorkflows, workflowStepHref } from "../../apps/web/src/data/system-nav.ts";
import { systemArticleHtml, systemMarkdown, workflowEmbedHtml } from "../../apps/web/src/data/systems.ts";
import { workflowPath } from "../../apps/web/src/data/system-nav.ts";

const site = new URL("../../apps/web/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, site), "utf8");

test("the workflow names the released fixture host and distinguishes the sample from the guide", () => {
  const proof = JSON.parse(readFileSync("config/workflow-replay.json", "utf8"));
  const { release, test: replay } = proof;
  const item = WORKFLOWS.find((row) => row.slug === "check-a-guide")!;
  assert.equal(item.host, replay.host);
  assert.equal(item.evidence, "Released host replay");
  assert.equal(replay.liveSubscription, false);
  const repo = "https://github.com/vaportown/vapor";
  for (const guide of [systemMarkdown(workflowPath(item)), systemArticleHtml(workflowPath(item))]) {
    assert.ok(guide.includes(replay.host + " replay for Vapor " + release.version));
    assert.ok(guide.includes(repo + "/blob/" + release.commit + "/" + replay.script));
    assert.ok(guide.includes(repo + "/releases/tag/v" + release.version));
    assert.ok(guide.includes("local stand-ins for " + replay.clients.join(" and ")));
    assert.ok(guide.includes("without a live subscription"));
    assert.ok(guide.includes("vapor mission signal guide release.published"));
    assert.equal(guide.includes("vapor mission signal " + replay.project + " " + replay.event), false);
  }
});

test("keyboard and pointer bounds match both published diagram themes", () => {
  for (const item of WORKFLOWS) {
    const graph = JSON.parse(read("src/data/workflow-diagrams/" + item.diagram + ".json"));
    const { cardPlacements } = diagramLayout(graph);
    const page = systemArticleHtml(workflowPath(item));
    const md = systemMarkdown(workflowPath(item));
    for (const {card, rect} of cardPlacements) {
      const path = workflowStepHref(item, card.id);
      assert.ok(page.includes(`href="${path}"`) && md.includes(`(${path})`));
      for (const theme of ["light", "dark"]) {
        const svg = read(`public/system-diagrams/${item.diagram}-${theme}.svg`);
        assert.ok(svg.includes(`<g data-card-id="${card.id}"><rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}"`), card.id);
      }
    }
    if (item.slug === "editorial-missions") {
      const digest = createHash("sha256")
        .update("4ef2f1335eaff4b1c81550b681e07814ff0fbb53\0")
        .update(read("src/data/workflow-diagrams/editorial-missions.json")).digest("hex");
      assert.equal(item.revision, digest);
      assert.ok(md.includes("buildlog.refresh") && md.includes("vision.refresh"));
      assert.ok(page.includes("/system-diagrams/editorial-missions-" + digest + ".json"));
    }
    if (item.packageName) {
      const projection = JSON.parse(read("src/data/workflow-packages/" + item.packageName + ".json"));
      assert.equal(projection.package, "vapor-examples/" + item.packageName);
      assert.equal(projection.revision, item.revision);
      assert.deepEqual(projection.steps.map((step: {id: string}) => step.id), cardPlacements.map(p => p.card.id));
      assert.ok(page.includes("Permissions requested"));
      if (item.packageName === "software-handoff") assert.ok(page.includes("tests succeeds and review succeeds") && page.includes("notify@1"));
    }
  }
});

test("GET facets intersect in catalog order across URL round trips", () => {
  const facet = (name: "purpose" | "mode" | "host") => fc.oneof(fc.string({maxLength: 20}), fc.constantFrom("", ...WORKFLOWS.map(item => item[name])));
  fc.assert(fc.property(facet("purpose"), facet("mode"), facet("host"), (purpose, mode, host) => {
    const fields = {purpose, mode, host};
    const query = new URLSearchParams(fields);
    const expected = WORKFLOWS.filter(row => FACETS.every(([key]) => !fields[key] || row[key] === fields[key]));
    assert.deepEqual(matchingWorkflows(new URLSearchParams(query.toString())), expected);
  }));
});

test("the public rehearsal stays on its pinned step and retains the failed check at its source line", () => {
  const pack = JSON.parse(read("src/data/workflow-packages/release-guide-rehearsal.json"));
  const check = WORKFLOWS.find(item => item.slug === "check-a-guide")!;
  const page = workflowPath(check);
  assert.equal(pack.preview.revision, check.revision);
  assert.equal(pack.preview.package, "vapor-examples/" + check.packageName);
  assert.equal(pack.preview.status, "preview");
  assert.equal(pack.preview.observed_model, null);
  assert.equal(pack.preview.fuel.measured, null);
  const passage = pack.preview.inputs["source.guide.exercise"];
  const source = pack.original.map(({kind, text}: {kind: string; text: string}) => ({kind, text}));
  assert.equal(createHash("sha256").update(JSON.stringify(source)).digest("hex"), passage.revision);
  assert.equal(passage.omitted_lines, pack.original.length - passage.lines.length);
  assert.deepEqual(passage.lines.map((row: {line: number}) => pack.original[row.line - 1]), passage.lines);
  for (const html of [systemArticleHtml(page), workflowEmbedHtml(page)]) {
    const start = html.indexOf('id="step-check"');
    const end = html.indexOf('<li tabindex="-1"', start + 1);
    assert.equal(html.split("Rehearse this step").length, 2);
    assert.ok(html.slice(start, end).includes("Rehearse this step"));
    assert.ok(html.includes('value="6"><strong>Failed check</strong>'));
    assert.ok(html.includes("Read all 6 source lines") && html.includes(passage.revision));
  }
  const [compact, original] = systemMarkdown(page).split("### Original exercise");
  assert.ok(compact?.includes("L6  [Failed check]") && !compact.includes("L4  -Run"));
  for (const row of pack.original)
    assert.ok(original?.includes(`    L${row.line}  ${row.kind === "failed_check" ? "[Failed check] " : ""}${row.text}`));
  for (const other of WORKFLOWS.filter(item => item !== check))
    assert.ok(!systemArticleHtml(workflowPath(other)).includes("Rehearse this step"));
});
