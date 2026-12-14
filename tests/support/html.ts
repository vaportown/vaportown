// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { DefaultTreeAdapterMap } from "parse5";

export type Node = DefaultTreeAdapterMap["node"];

export function text(node: Node): string {
  if ("value" in node) return node.value;
  return "childNodes" in node ? node.childNodes.map(text).join("") : "";
}

export function elements(node: Node, tag: string): DefaultTreeAdapterMap["element"][] {
  if ("tagName" in node && node.tagName === tag) return [node];
  return "childNodes" in node ? node.childNodes.flatMap((child) => elements(child, tag)) : [];
}
