// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { Renderer } from "marked";
import { parseFragment, type DefaultTreeAdapterTypes as Tree } from "parse5";
import { highlightWorkflowHtml } from "../../apps/web/src/data/blog/workflow-code.ts";
import { SYSTEM_PATHS } from "../../apps/web/src/data/system-nav.ts";
import { systemArticleHtml, workflowEmbedHtml } from "../../apps/web/src/data/systems.ts";
import { markWorkflowCommands } from "../../apps/web/src/lib/workflow-code.ts";

function elements(root: Tree.ParentNode, tag: string): Tree.Element[] {
  return root.childNodes.flatMap(node => !("tagName" in node) ? []
    : node.tagName === tag ? [node, ...elements(node, tag)] : elements(node, tag));
}
function text(node: Tree.Node): string {
  if ("value" in node) return node.value;
  return "childNodes" in node ? node.childNodes.map(text).join("") : "";
}
function attr(element: Tree.Element, name: string) {
  return element.attrs.find(row => row.name === name)?.value;
}

// spec[verify workflow.example]
test("the first paint preserves every workflow command and JSON rule with its syntax colors", async () => {
  for (const path of SYSTEM_PATHS) {
    const article = systemArticleHtml(path);
    const before = elements(parseFragment(article), "pre");
    const after = await highlightWorkflowHtml(article);
    const frames = elements(parseFragment(after), "figure").filter(node => attr(node, "data-code-lang"));
    assert.equal(frames.length, before.length, path);
    if (path !== "/workflows") assert.ok(frames.length, path);
    for (const [index, frame] of frames.entries()) {
      const lang = attr(frame, "data-code-lang");
      const example = elements(frame, "pre")[0]!;
      assert.equal(attr(frame, "data-highlight-state"), "ready");
      assert.equal(attr(frame, "data-code-resolved-lang"), lang === "json" ? "json" : "bash");
      assert.equal(text(elements(frame, "figcaption")[0]!), lang === "json" ? "JSON" : "Shell");
      assert.equal(text(example), text(before[index]!).replace(/\n$/, ""));
      const colors = elements(example, "span").map(span => attr(span, "style"));
      assert.ok(new Set(colors.filter(Boolean)).size >= 2, path + " " + index);
      assert.equal(elements(frame, "button").length, 0);
    }
    assert.equal(await highlightWorkflowHtml(after), after);
  }
});

test("a slow build cannot publish a half-highlighted command as ready", async t => {
  const command = "vapor workflow show 'https://vapor.town/workflows/check-a-guide'";
  const fenced = new Renderer().code({ type: "code", lang: "sh", raw: command, text: command });
  const expected = await highlightWorkflowHtml(fenced);
  // The TextMate timer checks wall time between tokens.
  let now = Date.now();
  const clock = t.mock.method(Date, "now", () => now += 501);
  try {
    assert.equal(await highlightWorkflowHtml(fenced), expected);
  } finally {
    clock.mock.restore();
  }
});

test("escaped arguments stay literal in highlighted examples", async () => {
  await fc.assert(fc.asyncProperty(fc.string({ maxLength: 40 }), async arg => {
    const command = `vapor example '<b>& "${arg}"</b>'`;
    const fenced = new Renderer().code({ type: "code", lang: "sh", raw: command, text: command });
    const result = parseFragment(await highlightWorkflowHtml(fenced));
    assert.equal(text(elements(result, "pre")[0]!), command);
    assert.equal(elements(result, "b").length, 0);
  }), { numRuns: 20 });
});

test("inline commands distinguish the executable and preserve the original words", () => {
  const sample = "<code>vapor workflow list</code> and <code>npm run prompts:check</code> or <code>vapor</code>";
  const html = markWorkflowCommands(sample);
  assert.equal(text(parseFragment(html)), text(parseFragment(sample)));
  assert.deepEqual(elements(parseFragment(html), "span").map(text), ["vapor", "npm"]);
  assert.equal(markWorkflowCommands(html), html);
});

test("the rehearsal marks edits and the failure in both the article and its static diagram", () => {
  for (const render of [systemArticleHtml, workflowEmbedHtml]) {
    const lines = elements(parseFragment(render("/workflows/check-a-guide")), "ol")
      .filter(node => attr(node, "class") === "rehearsal-lines");
    assert.deepEqual(lines.map(list => elements(list, "li").map(row => [
      attr(row, "value"), attr(row, "class"),
    ])), [
      [["1", undefined], ["2", undefined], ["6", "wf-failed"]],
      [["1", undefined], ["2", undefined], ["3", undefined], ["4", "diff-removed"],
        ["5", "diff-added"], ["6", "wf-failed"]],
    ]);
  }
});
