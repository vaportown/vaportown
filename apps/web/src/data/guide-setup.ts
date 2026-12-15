// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The reviewed source is the product README. Regenerate with npm run content:guides.
import guides from "./tool-guides.json";

export const { cumulus, vlint, spec } = guides;

export function fenced(input: string, lang = "sh") {
  return ["```" + lang, input, "```", ""];
}

export function agentMarkdown(prompt: string) {
  return ["## Ask your agent", "", ...fenced(prompt, "text")];
}

export function setupMarkdown(guide: typeof cumulus | typeof vlint) {
  return [
    "## Start", "", guide.requirements, "", ...fenced(guide.command),
    guide.expectation, "", ...fenced(guide.output, "text"), guide.result, "",
  ];
}
