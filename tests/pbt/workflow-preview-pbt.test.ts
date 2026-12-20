// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import fc from "fast-check";
import { parseFragment } from "parse5";
import { elements, text } from "../support/html.ts";
import { diagramLayout } from "../../apps/web/src/lib/vapor-diagrams/render.ts";
import { FACETS, WORKFLOWS, matchingWorkflows, workflowStepHref } from "../../apps/web/src/data/system-nav.ts";
import { systemArticleHtml, systemMarkdown, workflowEmbedHtml } from "../../apps/web/src/data/systems.ts";
import { BASELINE_MS, TARGET_MS, samples, scoreAttempts } from "../../apps/web/src/data/workflow-loop.ts";
import { definitionExcerpt } from "../../apps/web/src/data/workflow-preview.ts";
import { applyWorkflowFilters, workflowCatalogMarkdown, workflowControls } from "../../apps/web/src/data/workflow-catalog.ts";
import { workflowPath } from "../../apps/web/src/data/system-nav.ts";

const site = new URL("../../apps/web/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, site), "utf8");

test("the workflow names the released fixture host and distinguishes the sample from the guide", () => {
  const proof = JSON.parse(readFileSync("config/workflow-replay.json", "utf8"));
  const { release, test: replay } = proof;
  const item = WORKFLOWS.find((row) => row.slug === "check-a-guide")!;
  assert.equal(item.host, replay.host);
  assert.equal(item.evidence, "Released host replay");
  const standIns = "local stand-ins for " + replay.clients.join(" and ");
  for (const path of ["/workflows", workflowPath(item)] as const) {
    assert.ok(systemMarkdown(path).includes(standIns));
    assert.ok(text(parseFragment(systemArticleHtml(path))).includes(standIns));
  }
  for (const index of [systemMarkdown("/workflows"), systemArticleHtml("/workflows")]) {
    assert.ok(index.includes(replay.host + " replay for Vapor " + release.version));
  }
  assert.equal(replay.liveSubscription, false);
  const repo = "https://github.com/vaportown/vapor";
  for (const guide of [systemMarkdown(workflowPath(item)), systemArticleHtml(workflowPath(item))]) {
    assert.ok(guide.includes(replay.host + " replay for Vapor " + release.version));
    assert.ok(guide.includes(repo + "/blob/" + release.commit + "/" + replay.script));
    assert.ok(guide.includes(repo + "/releases/tag/v" + release.version));
    assert.ok(guide.includes("without a live subscription"));
    assert.ok(guide.includes("vapor mission signal guide release.published"));
    assert.equal(guide.includes("vapor mission signal " + replay.project + " " + replay.event), false);
  }
});

// spec[verify workflow.diagram]
// spec[verify workflow.library]
test("keyboard and pointer bounds match both published diagram themes", () => {
  for (const item of WORKFLOWS) {
    const graph = JSON.parse(read("src/data/workflow-diagrams/" + item.diagram + ".json"));
    const { cardPlacements } = diagramLayout(graph);
    const page = systemArticleHtml(workflowPath(item));
    const md = systemMarkdown(workflowPath(item));
    const embed = workflowEmbedHtml(workflowPath(item));
    assert.doesNotMatch(embed, /<(script|form|button)\b/);
    assert.equal((page.match(/data-node="/g) ?? []).length, cardPlacements.length);
    assert.equal((page.match(/data-from="/g) ?? []).length, 2 * graph.arrows.length);
    for (const edge of graph.arrows) {
      assert.equal(page.split(`data-from="${edge.from}" data-to="${edge.to}"`).length, 3);
    }
    for (const {card, rect} of cardPlacements) {
      const path = workflowStepHref(item, card.id);
      assert.ok(page.includes(`href="${path}"`) && md.includes(`(${path})`));
      assert.ok(page.includes(`data-node="${card.id}"`) && page.includes(`id="step-${card.id}"`));
      assert.ok(embed.includes(path.replace("#step-", "&amp;view=embed#step-")));
      assert.ok(embed.includes(`<rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}"`));
      if (item.packageName) {
        assert.ok(page.includes("https://vapor.town" + path));
        assert.ok(md.includes("vapor workflow show 'https://vapor.town/workflows/"));
      } else {
        assert.ok(!page.includes("vapor workflow show"));
      }
      for (const theme of ["light", "dark"]) {
        const svg = read(`public/system-diagrams/${item.diagram}-${theme}.svg`);
        assert.ok(svg.includes(`<g data-card-id="${card.id}"><rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}"`), card.id);
      }
    }
    for (const label of ["Guide works → Wait", "Needs a decision → Ask", "Ambiguous → Ask", "Verified → Publish"]) {
      assert.equal(page.includes(label), md.includes("[" + label + "]"));
    }
    for (const format of [page, md]) {
      assert.equal(format.includes("/" + item.packageName + "/definition.json"), Boolean(item.packageName));
    }
    if (item.slug === "editorial-missions") {
      const digest = createHash("sha256")
        .update("4ef2f1335eaff4b1c81550b681e07814ff0fbb53\0")
        .update(read("src/data/workflow-diagrams/editorial-missions.json")).digest("hex");
      assert.equal(item.revision, digest);
      assert.ok(md.includes("once a day at 11:30 UTC") && md.includes("prompts:check"));
      for (const content of [page, md]) {
        assert.ok(content.includes("/prompts"));
        assert.ok(!content.includes("vision.refresh"));
      }
      assert.ok(page.includes("/system-diagrams/editorial-missions-" + digest + ".json"));
    }
    if (item.packageName) {
      const projection = JSON.parse(read("src/data/workflow-packages/" + item.packageName + ".json"));
      assert.equal(projection.package, "vapor-examples/" + item.packageName);
      assert.equal(projection.revision, item.revision);
      assert.deepEqual(projection.steps.map((step: {id: string}) => step.id), cardPlacements.map(p => p.card.id));
      assert.ok(page.includes("Permissions requested"));
      for (const step of projection.steps) {
        const rule = JSON.parse(definitionExcerpt(item, step.id)!);
        const edges = projection.edges.filter((edge: { to: string }) => edge.to === step.id);
        assert.deepEqual(rule.after, edges.map((edge: { from: string; guard: unknown }) => ({ step: edge.from, guard: edge.guard })));
        assert.deepEqual(rule.wait, step.wait);
        assert.equal(rule.on_failure, step.on_failure);
      }
      if (item.packageName === "software-handoff") assert.ok(page.includes("Test must succeed and Review must succeed") && page.includes("notify@1"));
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
    const filtered = applyWorkflowFilters(systemArticleHtml("/workflows"), query);
    assert.equal(filtered, systemArticleHtml("/workflows", query));
    assert.equal(applyWorkflowFilters(filtered, query), filtered);
    assert.equal(applyWorkflowFilters(filtered, new URLSearchParams()), systemArticleHtml("/workflows"));
    const md = workflowCatalogMarkdown(query);
    for (const row of WORKFLOWS) {
      assert.equal(filtered.includes(`data-workflow="${row.slug}">`), expected.includes(row));
      assert.equal(md.includes(`## [${row.title}]`), expected.includes(row));
    }
  }));
});

test("catalog previews follow each diagram and the filter links count their actual results", () => {
  const catalog = parseFragment(systemArticleHtml("/workflows"));
  assert.equal(elements(catalog, "select").length, 0);
  for (const item of WORKFLOWS) {
    const link = elements(catalog, "a").find(a => a.attrs.some(attr => attr.name === "aria-label" && attr.value === item.title))!;
    const diagram = JSON.parse(read("src/data/workflow-diagrams/" + item.diagram + ".json"));
    const nodes = elements(link, "span").filter(span => span.attrs.some(attr => attr.value === "wf-mini-node"));
    assert.equal(nodes.length, diagram.columns.flatMap((column: { cards: unknown[] }) => column.cards).length);
    assert.equal(elements(link, "path").length, diagram.arrows.length);
  }

  for (const item of WORKFLOWS) {
    const query = new URLSearchParams({ mode: item.mode, purpose: item.purpose, host: item.host });
    const controls = parseFragment(workflowControls(query));
    assert.equal(elements(controls, "details").length, 2);
    const options = elements(controls, "a").filter(a => elements(a, "span").length);
    assert.equal(options.filter(a => a.attrs.some(attr => attr.name === "aria-current")).length, FACETS.length);
    for (const option of options) {
      const href = option.attrs.find(attr => attr.name === "href")!.value;
      const target = new URL(href, "https://vapor.town");
      assert.equal(target.pathname, "/workflows");
      assert.ok(FACETS.filter(([key]) => query.get(key) !== target.searchParams.get(key)).length <= 1);
      assert.equal(text(elements(option, "span")[0]!), String(matchingWorkflows(target.searchParams).length));
    }
  }
  const unsupported = workflowControls(new URLSearchParams({ host: "<bad>", mode: "old-mode", extra: "outside" }));
  assert.doesNotMatch(unsupported, /bad|old-mode|outside/);
  assert.match(unsupported, /No workflows match/);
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

// spec[verify workflow.example]
test("the guide keeps setup, Mission creation, a release signal and inspection in separate command blocks", () => {
  const html = systemArticleHtml("/workflows/check-a-guide");
  const commands = Array.from(html.matchAll(/<pre><code class="language-sh">([\s\S]*?)<\/code>/g), match => match[1]!.trim())
    .filter(code => !code.startsWith("vapor workflow show"));
  assert.equal(commands.length, 4);
  assert.equal(commands[0], "vapor doctor\nvapor rex status\nvapor mission list");
  assert.match(commands[1]!, /^vapor mission create guide /);
  assert.doesNotMatch(commands[1]!, /vapor mission signal/);
  assert.equal(commands[2], "vapor mission signal guide release.published v1.8.0");
  assert.equal(commands[3], "vapor mission show guide\nvapor mission passes guide");
});

test("the practice loop keeps a passing improvement and stops at the target or the attempt budget", () => {
  const sample = scoreAttempts(samples);
  assert.deepEqual(sample.rows.map(row => row.best), [205, 205, 205, 146]);
  assert.deepEqual(sample.rows.map(row => row.verdict), ["Kept", "Tests failed", "No improvement", "Kept"]);
  assert.equal(sample.reason, "Target reached");
  for (const ms of [0, -1, NaN, 3.14, 10000, Infinity]) {
    assert.throws(() => scoreAttempts([{ ms, passes: true }]), RangeError);
  }
  fc.assert(fc.property(fc.array(fc.record({
    ms: fc.integer({ min: 1, max: 9999 }), passes: fc.boolean(),
  }), { maxLength: 15 }), attempts => {
    const { rows, reason, best } = scoreAttempts(attempts);
    const hit = attempts.findIndex(row => row.passes && row.ms <= TARGET_MS);
    assert.equal(rows.length, Math.min(samples.length, hit === -1 ? attempts.length : hit + 1));
    const valid = attempts.slice(0, rows.length).filter(row => row.passes).map(row => row.ms);
    assert.equal(best, Math.min(BASELINE_MS, ...valid));
    assert.equal(reason, best <= TARGET_MS ? "Target reached" : rows.length === samples.length ? "Attempt limit reached" : "");
  }));
});

test("filters select known rows without echoing unknown HTML into either response", () => {
  const injected = '<img src="unknown" onerror="alert(1)">';
  const fields = new URLSearchParams({ mode: injected });
  const filtered = systemArticleHtml("/workflows", fields);
  assert.ok(!filtered.includes(injected) && !workflowCatalogMarkdown(fields).includes(injected));
  assert.ok(filtered.includes('<p id="workflow-empty">'));
  for (const version of [filtered, systemMarkdown("/workflows")]) {
    assert.match(version, /Keep the fastest passing change/);
    assert.match(version, /vapor workflow list/);
    assert.match(version, /no command to install/);
  }
});
