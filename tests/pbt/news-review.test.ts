// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { reviewDraft } from "../../scripts/news-draft.mjs";
import { REVIEWER } from "../../scripts/news-model.mjs";

function example(count: number, block = "opening") {
  const passage = `The benchmark covers ${count} offline Linux builds.`;
  const excerpt = `We measured ${count} Linux builds without network access.`;
  const decision = "Use the offline results only for comparisons on Linux.";
  const sources = ["builds", "tools"].map((name, index) => ({
    id: "src-" + (index + 1), url: "https://river.example/" + name, kind: "report", channel: "primary",
  }));
  // Input documents cannot choose the identifiers used in the article.
  const originals = sources.map(({ url }, i) => ({
    url, id: "src-" + (2 - i), extract: i ? "We used River to compile the modules." : excerpt,
  }));
  const ids = ["src-1"];
  const other = "The team used its River compiler.";
  const draft = {
    title: "River tests offline builds", sources, channels: ["hacker-news"], sourceIds: ids,
    directAnswer: block === "opening" ? passage : other, limits: block === "limits" ? passage : other,
    sections: [{ paragraphs: [block === "paragraph" ? passage : other], sourceIds: ids }],
    faqs: [{ answer: block === "faq" ? passage : other, sourceIds: ids }],
    evidenceTable: { rows: [[block === "cell" ? passage : other]], sourceIds: ids },
  };
  const finding = { kind: "scope", passage, decision, sourceId: "src-1", excerpt };
  const review = (changes: Record<string, unknown> = {}) => reviewDraft(draft, originals,
    async (name: string, _schema: unknown, prompt: string) => {
      assert.equal(name, REVIEWER);
      const input = JSON.parse(prompt.split("\n").at(-1)!);
      assert.equal(input.draft.sources, undefined);
      assert.equal(input.draft.channels, undefined);
      assert.deepEqual(input.documents.map((doc: { id: string }) => doc.id), ["src-1", "src-2"]);
      return { reviewId: input.reviewId, approved: true, issues: [], finding, ...changes };
    });
  return { draft, originals, finding, review };
}

it("allows a documented scope in any cited block and rejects fabricated figures or another block's source", async () => {
  await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 99999 }),
    fc.constantFrom("opening", "paragraph", "faq", "cell", "limits"), async (count, block) => {
      const { review, finding, originals } = example(count, block);
      assert.deepEqual(await review(), []);
      const invented = finding.excerpt.replace(String(count), String(count + 1));
      assert.match((await review({ finding: { ...finding, excerpt: invented } }))[0], /excerpt/);
      originals[1]!.extract = finding.excerpt;
      const issues = await review({ finding: { ...finding, sourceId: "src-2" } });
      if (block === "limits") assert.deepEqual(issues, []);
      else assert.match(issues[0], /passage/);
    }));
});

it("rejects an approval replayed after even an unrelated title or original changes", async () => {
  await fc.assert(fc.asyncProperty(fc.string({ minLength: 1, maxLength: 120 }), async addition => {
    const { draft, originals, finding } = example(42);
    let saved: string;
    const again = () => reviewDraft(draft, originals, async (_name: string, _schema: unknown, prompt: string) => {
      saved ??= JSON.parse(prompt.split("\n").at(-1)!).reviewId;
      return { approved: true, issues: [], reviewId: saved, finding };
    });
    assert.deepEqual(await again(), []);
    const title = draft.title;
    draft.title += addition;
    assert.match((await again())[0], /fresh review/);
    draft.title = title;
    originals[1]!.extract += addition;
    assert.match((await again())[0], /fresh review/);
  }));
});

it("holds incomplete findings, partial words, altered signs, and discovery sources", async () => {
  const { review, originals, finding } = example(82);
  for (const change of [
    { kind: "contradiction" }, { decision: "All good" }, { decision: finding.excerpt },
    { sourceId: "hn" }, { passage: "" }, { excerpt: "Linux" }, { excerpt: " " },
    { excerpt: "offline ".repeat(19).trim() },
  ]) assert.ok((await review({ finding: { ...finding, ...change } })).length);
  for (const [text, excerpt] of [
    ["Only unpaid accounts get the extended trial.", "paid accounts get the extended trial."],
    ["The change was -2 seconds for each build.", "2 seconds for each build."],
  ] as const) {
    originals[0]!.extract = text;
    assert.match((await review({ finding: { ...finding, excerpt } }))[0], /excerpt/);
  }
  originals[0]!.url = "https://news.ycombinator.com/item?id=123";
  assert.match((await review())[0], /primary source/);
});
