// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { marked } from "marked";
import { parseFragment } from "parse5";

function inlineText(node) {
  if (node.nodeName === "#text") return node.value;
  if (node.tagName === "br") return " ";
  return (node.childNodes ?? []).map(inlineText).join("");
}

export function markdownText(text) {
  return inlineText(parseFragment(marked.parseInline(text, { async: false }))).replace(/\s+/gu, " ").trim();
}
