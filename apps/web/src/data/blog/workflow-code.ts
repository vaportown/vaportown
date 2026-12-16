// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CodeFrame } from "../../components/CodeBlock";
import { highlightToHtmlAsync } from "../../lib/highlighter";
import { markWorkflowCommands, workflowCodeTitle } from "../../lib/workflow-code";

// Only the build needs an HTML parser. Read the decoded text and replace each
// fence in place so comments, fragment links and the catalog stay byte intact.
export async function highlightWorkflowHtml(article: string): Promise<string> {
  const html = markWorkflowCommands(article);
  if (!html.includes('class="language-')) return html;
  const pieces: (string | Promise<string>)[] = [];
  let offset = 0;
  function visit(node: DefaultTreeAdapterTypes.Node) {
    if (!("childNodes" in node)) return;
    if (node.nodeName !== "pre") {
      node.childNodes.forEach(visit);
      return;
    }
    const code = node.childNodes[0];
    if (!code || !("tagName" in code) || code.tagName !== "code") return;
    const lang = code.attrs.find(attr => attr.name === "class")?.value.match(/^language-(sh|json)$/)?.[1];
    if (!lang) throw new Error("Expected a shell or JSON workflow example");
    const text = code.childNodes.map(child => {
      if (!("value" in child)) throw new Error("Expected escaped workflow code");
      return child.value;
    }).join("");
    const { startOffset, endOffset } = node.sourceCodeLocation!;
    pieces.push(html.slice(offset, startOffset), renderExample(text, lang));
    offset = endOffset;
  }
  visit(parseFragment(html, { sourceCodeLocationInfo: true }));
  pieces.push(html.slice(offset));
  return (await Promise.all(pieces)).join("");
}

async function renderExample(text: string, lang: string) {
  // Shiki silently returns partial tokens after 500 ms, including time waiting
  // for CPU on a busy builder. Finish these fixed, checked-in examples offline.
  // Interactive highlighting keeps the browser's normal per-line limit.
  const highlightedHtml = await highlightToHtmlAsync(text, lang, 0);
  const frame = createElement(CodeFrame, {
    lang, title: workflowCodeTitle(lang), highlightedHtml, highlightState: "ready",
  });
  return '<div class="wf-code">' + renderToStaticMarkup(frame) + "</div>";
}
