// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  auditVisionAuthoredProse,
  compileVisionDataset,
  filterVisionLineage,
  filterVisionPrompts,
  isVisionDataset,
  renderVisionMarkdown,
} from "../src/vision.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function loadArchive() {
  const manifesto = JSON.parse(readFileSync(path.join(ROOT, "vision/manifesto.json"), "utf8"));
  const prompts = JSON.parse(readFileSync(path.join(ROOT, "vision/prompts.json"), "utf8")).prompts;
  const sources = JSON.parse(readFileSync(path.join(ROOT, "vision/sources.json"), "utf8")).sources;
  const lineage = JSON.parse(readFileSync(path.join(ROOT, "vision/lineage.json"), "utf8")).lineage;
  return { manifesto, prompts, sources, lineage };
}

describe("vision domain compiler & editorial gates", () => {
  it("compiles the checked-in vision archive with zero errors and complete stats", () => {
    const { manifesto, prompts, sources, lineage } = loadArchive();
    const { dataset, errors } = compileVisionDataset(manifesto, prompts, sources, lineage);
    assert.deepEqual(errors, []);
    assert.ok(isVisionDataset(dataset));
    assert.equal(dataset.stats.totalTheses, 6);
    assert.ok(dataset.stats.totalPrompts >= 16);
    assert.ok(dataset.stats.totalSources >= 16);
    assert.ok(dataset.stats.totalLineageNodes >= 15);
    assert.equal(dataset.stats.totalMissions, 2);
  });

  it("rejects em dashes, exclamation marks, private paths, and banned STYLE.md words in authored prose", () => {
    assert.ok(auditVisionAuthoredProse("test", "Good direct builder sentence.").length === 0);
    assert.ok(auditVisionAuthoredProse("test", "Clause one \u2014 clause two.").length > 0);
    assert.ok(auditVisionAuthoredProse("test", "Clause one - clause two.").length > 0);
    assert.ok(auditVisionAuthoredProse("test", "Too excited!").length > 0);
    assert.ok(auditVisionAuthoredProse("test", "Read /Users/alice/secret.txt first.").length > 0);
    assert.ok(auditVisionAuthoredProse("test", "This unlocks seamless workflows.").length > 0);
    assert.ok(auditVisionAuthoredProse("test", "Never write VaporTown in prose.").length > 0);
  });

  it("keeps a damaged note or missing record out of the reading view", () => {
    const { manifesto, prompts, sources, lineage } = loadArchive();
    const { dataset } = compileVisionDataset(manifesto, prompts, sources, lineage);
    const [first, ...others] = dataset.prompts;
    for (const broken of [null, { ...first, timestamp: 42 }, { ...first, linkedSourceIds: null }, { ...first, linkedSourceIds: [{}] }]) {
      assert.equal(isVisionDataset({ ...dataset, prompts: [broken, ...others] }), false);
    }
    assert.equal(isVisionDataset({ ...dataset, sources: dataset.sources.slice(1) }), false);
    assert.equal(isVisionDataset({ ...dataset, stats: { ...dataset.stats, totalSources: undefined } }), false);
    for (const [name, fields] of Object.entries({
      ledger: ["status", "todayDetail", "sourceId"],
      lineage: ["coreIdea", "vaporInheritance", "horizonExtension", "url"],
      missionSubstrate: ["summary", "forumEscalation", "wakeEventKey", "workClass", "estimateFuel"],
      prompts: ["words", "verbatimQuote", "timestamp", "linkedThesisIds"],
      sources: ["repo", "summary", "lastSeenSha"],
    })) {
      for (const field of fields) {
        const copy = JSON.parse(JSON.stringify(dataset));
        copy[name][0][field] = { broken: true };
        assert.equal(isVisionDataset(copy), false, name + "." + field);
      }
    }
    const copy = JSON.parse(JSON.stringify(dataset));
    copy.missionSubstrate[0].stages[0].actor = {};
    assert.equal(isVisionDataset(copy), false);
  });

  it("rejects a one-way citation from either side of the prompt archive", () => {
    const { manifesto, prompts, sources, lineage } = loadArchive();
    const chapter = manifesto.theses[0];
    const prompt = prompts.find((p: { id: string }) => p.id === chapter.linkedPromptIds[0]);
    chapter.linkedPromptIds.shift();
    const compile = () => compileVisionDataset(manifesto, prompts, sources, lineage).errors;
    assert.ok(compile().includes(`Thesis ${chapter.id} needs a link back to prompt ${prompt.id}`));
    chapter.linkedPromptIds.push(prompt.id);
    prompt.linkedThesisIds = prompt.linkedThesisIds.filter((id: string) => id !== chapter.id);
    assert.ok(compile().includes(`Prompt ${prompt.id} needs a link back to thesis ${chapter.id}`));
  });

  it("renders a self-contained Markdown twin with all six parts and example Missions", () => {
    const { manifesto, prompts, sources, lineage } = loadArchive();
    const { dataset } = compileVisionDataset(manifesto, prompts, sources, lineage);
    const md = renderVisionMarkdown(dataset, "https://vapor.town");
    assert.equal(md.split("\n")[0], "# The Vapor Manifesto");
    assert.ok(md.includes("https://vapor.town/examples/loan_dates.py"));
    assert.ok(md.includes("python3 loan_dates.py"));
    for (const item of dataset.lineage) {
      assert.match(item.url ?? "", /^https:\/\//);
      assert.ok(md.includes(`[${item.work}](${item.url})`));
    }
    assert.ok(md.includes("J. C. R. Licklider"));
    assert.ok(md.includes("Homebrew Computer Club"));
    assert.ok(md.includes("Mission `vaportown-buildlog` (/buildlog)"));
    assert.ok(md.includes("Mission `vaportown-vision` (/vision)"));
    assert.equal(filterVisionPrompts(dataset.prompts, { query: "Gastown" }).length, 1);
    assert.ok(filterVisionLineage(dataset.lineage, "pioneers").length >= 5);
  });
});
